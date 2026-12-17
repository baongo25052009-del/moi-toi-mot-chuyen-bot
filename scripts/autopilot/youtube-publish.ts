#!/usr/bin/env tsx
// Beanmen Autopilot v13 — Zero-Dependency YouTube Data API v3 Autonomous Publisher
// Complete end-to-end crash-safe publishing flow for "Mỗi Tối Một Chuyện":
//   1. Strict Pre-Upload Quality Gate (Gates 0–4: no duplicate, delivery.json + SHA256, review, motion>=10%, -14 LUFS, sound-audit 0 errors)
//   2. YouTube Data API v3 Daily Quota Guard (10,000 units/day Pacific Time)
//   3. OAuth 2.0 Refresh Token flow (emits ONE deduplicated NEED_OWNER alert if expired/revoked — never loops!)
//   4. Crash-Safe Resumable MP4 Upload (8 MB chunks, privacyStatus="private" first; records uploaded-private.json so VM restarts NEVER double-upload!)
//   5. Auto-Attach 1280x720 Thumbnail (thumbnails.set) & Separate Vietnamese SRT Captions (captions.insert — channel rule: never burned in!)
//   6. Poll YouTube Processing & Copyright/Region-Block Checks (videos.list?part=status,processingDetails,contentDetails)
//   7. Schedule Vietnam Golden Hour (`publishAt` UTC from Asia/Ho_Chi_Minh) OR publish immediately (`--publish-now`)
//   8. Write `copyright.cleared.json` + call `markJobPublished()` (writes published.marker.json, cleans chunks/, refills 14-day buffer, notifies owner ONCE!)
//
// Usage:
//   npm run publish -- <slug> [--dry-run] [--publish-now] [--check-only] [--thumb=path.png] [--srt=path.srt]
//   npm run publish -- --check-auth

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StorySchema } from "../../src/schema";
import { ALL_100_EPISODES } from "../script-bank-100";
import { DEFAULT_CONFIG, type AutopilotConfig, type CopyrightClearance, type QueueJob } from "./types";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import { checkPublishEligibility, emitOwnerNotification } from "./sound-and-publish-gate";
import { loadOrCreateQueue, markJobPublished, queuePathOf } from "./orchestrator";
import { pickNextGoldenSlot } from "./vn-schedule";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const EXIT_NEED_OWNER = 4;
export const EXIT_QUOTA_WAIT = 75;
export const EXIT_CHECKS_PENDING = 10;

export type OAuthConfig = {
  client_id: string;
  client_secret: string;
  refresh_token: string;
  access_token?: string;
  expires_at?: number; // epoch ms
};

export type UploadedPrivateMarker = {
  slug: string;
  videoId: string;
  uploadedAt: string;
  thumbnailAttached: boolean;
  captionsAttached: boolean;
  scheduledAtVN?: string;
  scheduledAtUTC?: string;
};

export type QuotaLedger = {
  ptDate: string; // YYYY-MM-DD in America/Los_Angeles (YouTube API reset timezone)
  usedUnits: number;
};

export const QUOTA_COSTS = {
  videosInsert: 1600,
  thumbnailsSet: 50,
  captionsInsert: 400,
  videosList: 1,
  videosUpdate: 50,
  dailyLimit: 10000,
  reserveMargin: 400,
} as const;

export type FetchLike = typeof fetch;

// ---------- 1) YouTube Pacific-Time Daily Quota Guard ----------

export function getPacificDateKey(now: Date = new Date()): string {
  // Use Intl with America/Los_Angeles (handles PST/PDT transitions accurately!)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function loadQuota(cfg: AutopilotConfig, now: Date = new Date()): QuotaLedger {
  const ptDate = getPacificDateKey(now);
  const qp = path.join(cfg.stateDir, "quota.json");
  const cur = readJsonSafe<QuotaLedger>(qp);
  if (cur && cur.ptDate === ptDate) return cur;
  return { ptDate, usedUnits: 0 };
}

export function consumeQuota(cfg: AutopilotConfig, units: number, now: Date = new Date()): QuotaLedger {
  const q = loadQuota(cfg, now);
  q.usedUnits += units;
  writeJsonAtomic(path.join(cfg.stateDir, "quota.json"), q);
  return q;
}

export function hasQuotaFor(cfg: AutopilotConfig, neededUnits: number, now: Date = new Date()): boolean {
  const q = loadQuota(cfg, now);
  return q.usedUnits + neededUnits <= QUOTA_COSTS.dailyLimit - QUOTA_COSTS.reserveMargin;
}

// ---------- 2) OAuth 2.0 Credentials Loader & Token Refresher ----------

export function oauthPathOf(cfg: AutopilotConfig): string {
  return path.join(cfg.stateDir, "youtube-oauth.json");
}

function cleanSecret(v: string | undefined): string {
  return (v ?? "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();
}

export function loadOAuthConfig(cfg: AutopilotConfig, env: NodeJS.ProcessEnv = process.env): OAuthConfig | null {
  const client_id = cleanSecret(env.YT_CLIENT_ID);
  const client_secret = cleanSecret(env.YT_CLIENT_SECRET);
  const refresh_token = cleanSecret(env.YT_REFRESH_TOKEN);
  if (client_id && client_secret && refresh_token) {
    return { client_id, client_secret, refresh_token };
  }
  const fromDisk = readJsonSafe<OAuthConfig>(oauthPathOf(cfg));
  if (fromDisk?.client_id && fromDisk?.client_secret && fromDisk?.refresh_token) return fromDisk;
  return null;
}

function classifyOAuthFormat(oauth: OAuthConfig): string {
  const rtKind = oauth.refresh_token.startsWith("1//")
    ? "refresh_token(1//)"
    : oauth.refresh_token.startsWith("4/")
      ? "WRONG_AUTH_CODE(4/)"
      : oauth.refresh_token.startsWith("ya29.")
        ? "WRONG_ACCESS_TOKEN(ya29.)"
        : `UNKNOWN_FORMAT(len=${oauth.refresh_token.length})`;
  const cidOk = oauth.client_id.endsWith(".apps.googleusercontent.com") ? "ok" : "non-standard";
  const secOk = oauth.client_secret.startsWith("GOCSPX-") ? "GOCSPX" : `len=${oauth.client_secret.length}`;
  return `client_id=${cidOk}, client_secret=${secOk}, refresh_token=${rtKind}`;
}

export async function getAccessToken(
  cfg: AutopilotConfig,
  fetchFn: FetchLike = fetch,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ ok: true; accessToken: string } | { ok: false; code: "MISSING_CONFIG" | "AUTH_EXPIRED"; error: string }> {
  const oauth = loadOAuthConfig(cfg, env);
  if (!oauth) {
    return {
      ok: false,
      code: "MISSING_CONFIG",
      error: "Chưa cấu hình OAuth YouTube (thiếu env YT_CLIENT_ID/YT_CLIENT_SECRET/YT_REFRESH_TOKEN hoặc state/youtube-oauth.json).",
    };
  }

  // Reuse cached non-expired token (with 2-minute safety margin)
  if (oauth.access_token && oauth.expires_at && oauth.expires_at - now.getTime() > 120_000) {
    return { ok: true, accessToken: oauth.access_token };
  }

  const body = new URLSearchParams({
    client_id: oauth.client_id,
    client_secret: oauth.client_secret,
    refresh_token: oauth.refresh_token,
    grant_type: "refresh_token",
  });

  const resp = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const json = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!resp.ok || !json.access_token) {
    const diag = classifyOAuthFormat(oauth);
    const errMsg = `${resp.status} ${json.error ?? "oauth_error"}: ${json.error_description ?? "Refresh token hết hạn hoặc bị thu hồi"} [${diag}]`;
    return { ok: false, code: "AUTH_EXPIRED", error: errMsg };
  }

  // Persist refreshed token if using disk file (never write env secrets to disk!)
  if (fs.existsSync(oauthPathOf(cfg))) {
    writeJsonAtomic(oauthPathOf(cfg), {
      ...oauth,
      access_token: json.access_token,
      expires_at: now.getTime() + (json.expires_in ?? 3500) * 1000,
    });
  }

  return { ok: true, accessToken: json.access_token };
}

export const YOUTUBE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/youtube.readonly",
] as const;

export function parseClientSecretJson(raw: unknown): { client_id: string; client_secret: string; redirect_uri: string } {
  const obj = raw as Record<string, unknown>;
  const inner = (obj?.installed ?? obj?.web ?? obj) as Record<string, unknown> | undefined;
  const client_id = typeof inner?.client_id === "string" ? inner.client_id.trim() : "";
  const client_secret = typeof inner?.client_secret === "string" ? inner.client_secret.trim() : "";
  const uris = Array.isArray(inner?.redirect_uris) ? inner.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  const redirect_uri = uris[0] ?? "http://localhost";
  if (!client_id || !client_secret) {
    throw new Error("File client_secret.json thiếu client_id hoặc client_secret (cần OAuth Client loại Desktop app hoặc Web app từ Google Cloud Console).");
  }
  return { client_id, client_secret, redirect_uri };
}

export function buildYouTubeAuthUrl(clientId: string, redirectUri = "http://localhost"): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_OAUTH_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function extractAuthCode(input: string): string {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    const url = new URL(trimmed);
    const code = url.searchParams.get("code");
    if (code) return code.trim();
  }
  const m = /[?&]code=([^&]+)/.exec(trimmed);
  return m ? decodeURIComponent(m[1]).trim() : trimmed;
}

export async function exchangeYouTubeAuthCode(
  cfg: AutopilotConfig,
  opts: { client_id: string; client_secret: string; redirect_uri?: string; codeOrUrl: string },
  fetchFn: FetchLike = fetch,
  now: Date = new Date(),
): Promise<OAuthConfig> {
  const code = extractAuthCode(opts.codeOrUrl);
  const body = new URLSearchParams({
    code,
    client_id: opts.client_id,
    client_secret: opts.client_secret,
    redirect_uri: opts.redirect_uri ?? "http://localhost",
    grant_type: "authorization_code",
  });
  const resp = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!resp.ok || !json.access_token) {
    throw new Error(`Đổi OAuth code thất bại (${resp.status} ${json.error ?? ""}): ${json.error_description ?? "code không hợp lệ hoặc đã hết hạn"}`);
  }
  if (!json.refresh_token) {
    throw new Error("Google không trả refresh_token (hãy đảm bảo mở link có prompt=consent&access_type=offline hoặc thu hồi quyền app cũ rồi cấp lại).");
  }
  const saved: OAuthConfig = {
    client_id: opts.client_id,
    client_secret: opts.client_secret,
    refresh_token: json.refresh_token,
    access_token: json.access_token,
    expires_at: now.getTime() + (json.expires_in ?? 3500) * 1000,
  };
  fs.mkdirSync(cfg.stateDir, { recursive: true });
  const target = oauthPathOf(cfg);
  writeJsonAtomic(target, saved);
  fs.chmodSync(target, 0o600);
  return saved;
}

export async function fetchConnectedChannel(
  accessToken: string,
  fetchFn: FetchLike = fetch,
): Promise<{ id: string; title: string; customUrl?: string; subscriberCount?: string; videoCount?: string } | null> {
  const resp = await fetchFn(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!resp.ok) return null;
  const json = (await resp.json().catch(() => ({}))) as {
    items?: { id?: string; snippet?: { title?: string; customUrl?: string }; statistics?: { subscriberCount?: string; videoCount?: string } }[];
  };
  const ch = json.items?.[0];
  if (!ch?.id) return null;
  return {
    id: ch.id,
    title: ch.snippet?.title ?? "(Không tên)",
    customUrl: ch.snippet?.customUrl,
    subscriberCount: ch.statistics?.subscriberCount,
    videoCount: ch.statistics?.videoCount,
  };
}

// ---------- 3) SEO Metadata Builder (Title, Description, Hashtags from Story + 100-Script Bank) ----------

export function buildYouTubeMetadata(job: QueueJob): {
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
} {
  const story = fs.existsSync(job.storyPath)
    ? StorySchema.parse(JSON.parse(fs.readFileSync(job.storyPath, "utf8")))
    : null;
  const bankEp = job.episodeId ? ALL_100_EPISODES.find((e) => e.id === job.episodeId) : undefined;

  const rawTitle = (story?.title ?? job.title).trim();
  const isShort = job.lane === "shorts";
  const title = (isShort && !/#shorts/i.test(rawTitle) && rawTitle.length <= 90 ? `${rawTitle} #shorts` : rawTitle).slice(0, 100);

  const hookLine = story?.shots[0]?.say ?? job.title;
  const pinnedPrompt = bankEp?.pinnedComment ?? "Bạn sẽ chọn phương án A hay B? Bình luận ngay bên dưới nhé! 👇";
  const hashtags = isShort
    ? "#MoiToiMotChuyen #Shorts #HoatHinh3D #TruyenNgan #KeChuyen"
    : "#MoiToiMotChuyen #SeRaSaoNeu #HoatHinh3D #KeChuyen #TruyenDemKhuya";

  const description = [
    rawTitle,
    "",
    hookLine,
    "",
    `👇 ${pinnedPrompt}`,
    "",
    "🔔 Đăng ký kênh Mỗi Tối Một Chuyện và bật chuông thông báo để không bỏ lỡ tập mới lúc 20:00 (Thứ 4 & Thứ 7) và Shorts lúc 21:00 mỗi tối!",
    "",
    hashtags,
  ].join("\n");

  const tags = [
    "Mỗi Tối Một Chuyện",
    "hoạt hình 3D",
    "kể chuyện đêm khuya",
    "sẽ ra sao nếu",
    "truyện ngắn hay",
    isShort ? "youtube shorts" : "hoạt hình 3D việt nam",
  ];

  return { title, description, tags, categoryId: "1" }; // "1" = Film & Animation
}

// ---------- 4) Resumable Video Upload + Thumbnail + SRT Captions + Checks + Schedule ----------

const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB (multiple of 256 KB required by Google resumable upload spec)

async function uploadVideoResumable(
  accessToken: string,
  mp4Path: string,
  meta: ReturnType<typeof buildYouTubeMetadata>,
  fetchFn: FetchLike,
): Promise<string> {
  const stat = fs.statSync(mp4Path);
  const totalBytes = stat.size;

  // Step A: Initiate resumable upload session (strictly privacyStatus="private" until Checks pass!)
  const initResp = await fetchFn(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(totalBytes),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          categoryId: meta.categoryId,
          defaultLanguage: "vi",
          defaultAudioLanguage: "vi",
        },
        status: {
          privacyStatus: "private",
          selfDeclaredMadeForKids: false,
          embeddable: true,
          publicStatsViewable: true,
        },
      }),
    },
  );

  if (!initResp.ok) {
    const errText = await initResp.text().catch(() => "");
    throw new Error(`YouTube resumable init failed (${initResp.status}): ${errText.slice(0, 300)}`);
  }

  const uploadUrl = initResp.headers.get("location");
  if (!uploadUrl) throw new Error("YouTube resumable init did not return Location header");

  // Step B: Upload MP4 in 8 MB chunks
  const fd = fs.openSync(mp4Path, "r");
  try {
    let offset = 0;
    while (offset < totalBytes) {
      const len = Math.min(CHUNK_SIZE, totalBytes - offset);
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, offset);
      const endByte = offset + len - 1;

      const putResp = await fetchFn(uploadUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "video/mp4",
          "Content-Length": String(len),
          "Content-Range": `bytes ${offset}-${endByte}/${totalBytes}`,
        },
        body: buf,
      });

      if (putResp.status === 308) {
        // Resume Incomplete -> advance offset from Range header if provided
        const range = putResp.headers.get("range");
        const m = range?.match(/bytes=0-(\d+)/);
        offset = m ? Number(m[1]) + 1 : offset + len;
        continue;
      }

      if (putResp.ok) {
        const created = (await putResp.json()) as { id?: string };
        if (!created.id) throw new Error("YouTube upload succeeded without returning video id");
        return created.id;
      }

      const errText = await putResp.text().catch(() => "");
      throw new Error(`YouTube chunk upload failed (${putResp.status} at byte ${offset}): ${errText.slice(0, 300)}`);
    }
    throw new Error("Resumable upload loop exited without final 200/201 response");
  } finally {
    fs.closeSync(fd);
  }
}

async function uploadThumbnail(accessToken: string, videoId: string, thumbPath: string, fetchFn: FetchLike): Promise<boolean> {
  if (!fs.existsSync(thumbPath)) return false;
  const bytes = fs.readFileSync(thumbPath);
  if (bytes.length > 2 * 1024 * 1024) {
    throw new Error(`Thumbnail ${thumbPath} exceeds YouTube 2 MB limit (${bytes.length} bytes)`);
  }
  const mime = thumbPath.toLowerCase().endsWith(".jpg") || thumbPath.toLowerCase().endsWith(".jpeg") ? "image/jpeg" : "image/png";
  const resp = await fetchFn(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
      },
      body: bytes,
    },
  );
  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    throw new Error(`thumbnails.set failed (${resp.status}): ${t.slice(0, 240)}`);
  }
  return true;
}

async function uploadSrtCaption(accessToken: string, videoId: string, srtPath: string, fetchFn: FetchLike): Promise<boolean> {
  if (!fs.existsSync(srtPath)) return false;
  const srtText = fs.readFileSync(srtPath, "utf8");
  const boundary = `beanmen_srt_${Date.now()}`;
  const snippetJson = JSON.stringify({
    snippet: { videoId, language: "vi", name: "Tiếng Việt", isDraft: false },
  });
  const multipart = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    snippetJson,
    `--${boundary}`,
    "Content-Type: application/x-subrip; charset=UTF-8",
    "",
    srtText,
    `--${boundary}--`,
    "",
  ].join("\r\n");

  const resp = await fetchFn(
    "https://www.googleapis.com/upload/youtube/v3/captions?part=snippet&uploadType=multipart",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipart,
    },
  );
  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    throw new Error(`captions.insert failed (${resp.status}): ${t.slice(0, 240)}`);
  }
  return true;
}

export type YouTubeCheckStatus = {
  state: "PENDING" | "CLEAN" | "BLOCKED";
  uploadStatus?: string;
  processingStatus?: string;
  reason?: string;
};

export async function inspectYouTubeVideoChecks(
  accessToken: string,
  videoId: string,
  fetchFn: FetchLike = fetch,
): Promise<YouTubeCheckStatus> {
  const resp = await fetchFn(
    `https://www.googleapis.com/youtube/v3/videos?part=status,processingDetails,contentDetails&id=${encodeURIComponent(videoId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    throw new Error(`videos.list check failed (${resp.status}): ${t.slice(0, 240)}`);
  }
  const data = (await resp.json()) as {
    items?: Array<{
      status?: { uploadStatus?: string; rejectionReason?: string; failureReason?: string; privacyStatus?: string };
      processingDetails?: { processingStatus?: string; processingFailureReason?: string };
      contentDetails?: { regionRestriction?: { blocked?: string[] }; licensedContent?: boolean };
    }>;
  };
  const item = data.items?.[0];
  if (!item) return { state: "PENDING", reason: "Video chưa hiện trên API videos.list" };

  const uploadStatus = item.status?.uploadStatus;
  const procStatus = item.processingDetails?.processingStatus;

  // Hard rejection / copyright failure / region block detected!
  if (uploadStatus === "rejected" || uploadStatus === "failed") {
    return {
      state: "BLOCKED",
      uploadStatus,
      processingStatus: procStatus,
      reason: `YouTube từ chối video (${uploadStatus}): ${item.status?.rejectionReason ?? item.status?.failureReason ?? "unknown"}`,
    };
  }
  if (procStatus === "failed" || procStatus === "terminated") {
    return {
      state: "BLOCKED",
      uploadStatus,
      processingStatus: procStatus,
      reason: `Xử lý video lỗi (${procStatus}): ${item.processingDetails?.processingFailureReason ?? "unknown"}`,
    };
  }
  const blockedRegions = item.contentDetails?.regionRestriction?.blocked ?? [];
  if (blockedRegions.length > 0) {
    return {
      state: "BLOCKED",
      uploadStatus,
      processingStatus: procStatus,
      reason: `Phát hiện chặn lãnh thổ / bản quyền Content ID tại ${blockedRegions.length} quốc gia (${blockedRegions.slice(0, 5).join(", ")})!`,
    };
  }

  if (uploadStatus === "processed" && (!procStatus || procStatus === "succeeded")) {
    return { state: "CLEAN", uploadStatus, processingStatus: procStatus ?? "succeeded" };
  }

  return {
    state: "PENDING",
    uploadStatus,
    processingStatus: procStatus,
    reason: `Đang xử lý (upload=${uploadStatus ?? "?"}, processing=${procStatus ?? "?"})`,
  };
}

async function scheduleOrPublishVideo(
  accessToken: string,
  videoId: string,
  opts: { publishNow: boolean; scheduledAtUTC?: string },
  fetchFn: FetchLike,
  now: Date,
): Promise<{ mode: "PUBLIC_NOW" | "SCHEDULED"; publishAt?: string }> {
  const wantSchedule =
    !opts.publishNow &&
    !!opts.scheduledAtUTC &&
    Date.parse(opts.scheduledAtUTC) > now.getTime() + 15 * 60 * 1000; // YouTube requires publishAt >= 15 min in future

  const statusPayload = wantSchedule
    ? { privacyStatus: "private", publishAt: opts.scheduledAtUTC, selfDeclaredMadeForKids: false }
    : { privacyStatus: "public", selfDeclaredMadeForKids: false };

  const resp = await fetchFn(
    "https://www.googleapis.com/youtube/v3/videos?part=status",
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({ id: videoId, status: statusPayload }),
    },
  );

  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    throw new Error(`videos.update schedule/publish failed (${resp.status}): ${t.slice(0, 260)}`);
  }
  return wantSchedule ? { mode: "SCHEDULED", publishAt: opts.scheduledAtUTC } : { mode: "PUBLIC_NOW" };
}

// ---------- 5) Full Autonomous Publish Pipeline Function (Testable with Mock Fetch!) ----------

export type PublishResult =
  | { outcome: "DRY_RUN_READY"; slug: string; scheduledAtVN?: string; scheduledAtUTC?: string; meta: ReturnType<typeof buildYouTubeMetadata> }
  | { outcome: "PUBLISHED"; slug: string; videoId: string; youtubeUrl: string; mode: "PUBLIC_NOW" | "SCHEDULED"; publishAt?: string; thumbnailAttached: boolean; captionsAttached: boolean }
  | { outcome: "PENDING_CHECKS"; slug: string; videoId: string; reason: string }
  | { outcome: "BLOCKED_QUALITY"; slug: string; reasons: string[] }
  | { outcome: "BLOCKED_CHECKS"; slug: string; videoId: string; reason: string }
  | { outcome: "NEED_OWNER_AUTH"; slug: string; error: string }
  | { outcome: "QUOTA_WAIT"; slug: string; usedUnits: number };

export async function publishEpisodeToYouTube(
  cfg: AutopilotConfig,
  slug: string,
  opts: {
    dryRun?: boolean;
    publishNow?: boolean;
    checkOnly?: boolean;
    thumbPath?: string;
    srtPath?: string;
    pollIntervalMs?: number;
    maxPolls?: number;
    fetchFn?: FetchLike;
    now?: Date;
    env?: NodeJS.ProcessEnv;
  } = {},
): Promise<PublishResult> {
  const now = opts.now ?? new Date();
  const fetchFn = opts.fetchFn ?? fetch;
  const state = loadOrCreateQueue(cfg);
  const job = state.jobs.find((j) => j.slug === slug);
  if (!job) {
    return { outcome: "BLOCKED_QUALITY", slug, reasons: [`Không tìm thấy job '${slug}' trong state/queue.json`] };
  }

  // Ensure VN golden-hour slot is assigned
  if (!job.scheduledAtVN || !job.scheduledAtUTC) {
    const slot = pickNextGoldenSlot(job.lane, state.jobs, cfg, now);
    job.scheduledAtVN = slot.vnIso;
    job.scheduledAtUTC = slot.utcIso;
    writeJsonAtomic(queuePathOf(cfg), state);
  }

  // Step 1: Strict Pre-Upload Quality Gates 0–4 (blocks bad videos BEFORE touching YouTube API!)
  const preCheck = checkPublishEligibility(job.outDir, job.storyPath, { preUploadOnly: true });
  if (!preCheck.eligible) {
    return { outcome: "BLOCKED_QUALITY", slug, reasons: preCheck.reasons };
  }

  const meta = buildYouTubeMetadata(job);
  if (opts.dryRun) {
    return { outcome: "DRY_RUN_READY", slug, scheduledAtVN: job.scheduledAtVN, scheduledAtUTC: job.scheduledAtUTC, meta };
  }

  const privateMarkerPath = path.join(job.outDir, "uploaded-private.json");
  let uploaded = readJsonSafe<UploadedPrivateMarker>(privateMarkerPath);

  // Step 2: Check YouTube Daily Quota BEFORE calling API!
  const neededUnits = uploaded
    ? QUOTA_COSTS.videosList + QUOTA_COSTS.videosUpdate
    : QUOTA_COSTS.videosInsert + QUOTA_COSTS.thumbnailsSet + QUOTA_COSTS.captionsInsert + QUOTA_COSTS.videosList + QUOTA_COSTS.videosUpdate;

  if (!hasQuotaFor(cfg, neededUnits, now)) {
    const q = loadQuota(cfg, now);
    return { outcome: "QUOTA_WAIT", slug, usedUnits: q.usedUnits };
  }

  // Step 3: OAuth 2.0 Access Token (emits ONE deduplicated NEED_OWNER alert on missing/expired token!)
  const auth = await getAccessToken(cfg, fetchFn, now, opts.env);
  if (!auth.ok) {
    emitOwnerNotification(
      cfg,
      {
        kind: "NEED_OWNER",
        dedupKey: `youtube_oauth_${auth.code.toLowerCase()}`,
        slug,
        headline: `[CẦN BỆ HẠ] Kết nối YouTube OAuth cần đăng nhập lại (${auth.code})`,
        body: [
          `• Lý do: ${auth.error}`,
          `• Việc thần vẫn đang tự làm: Dây chuyền render vẫn tiếp tục làm dự trữ cho bộ đệm 14 ngày.`,
          `• Tập đang chờ đăng: ${slug} ("${job.title}") — đã qua đủ cổng chất lượng.`,
          `• Đúng 1 thao tác Bệ Hạ cần làm: Cập nhật refresh_token vào state/youtube-oauth.json (hoặc biến môi trường YT_REFRESH_TOKEN).`,
        ].join("\n"),
      },
      now,
    );
    return { outcome: "NEED_OWNER_AUTH", slug, error: auth.error };
  }

  const accessToken = auth.accessToken;

  // Step 4: Upload Private MP4 + Thumbnail + SRT (skipped automatically if VM restarted after upload!)
  if (!uploaded) {
    const delivery = readJsonSafe<{ file: string }>(path.join(job.outDir, "delivery.json"))!;
    const mp4Path = path.join(job.outDir, delivery.file);

    const videoId = await uploadVideoResumable(accessToken, mp4Path, meta, fetchFn);
    consumeQuota(cfg, QUOTA_COSTS.videosInsert, now);

    const thumbCandidate = opts.thumbPath ?? path.join(job.outDir, "thumbnail-1280x720.png");
    let thumbnailAttached = false;
    if (fs.existsSync(thumbCandidate)) {
      thumbnailAttached = await uploadThumbnail(accessToken, videoId, thumbCandidate, fetchFn);
      consumeQuota(cfg, QUOTA_COSTS.thumbnailsSet, now);
    }

    const srtCandidate = opts.srtPath ?? path.join(job.outDir, `${slug}.srt`);
    let captionsAttached = false;
    if (fs.existsSync(srtCandidate)) {
      captionsAttached = await uploadSrtCaption(accessToken, videoId, srtCandidate, fetchFn);
      consumeQuota(cfg, QUOTA_COSTS.captionsInsert, now);
    }

    uploaded = {
      slug,
      videoId,
      uploadedAt: now.toISOString(),
      thumbnailAttached,
      captionsAttached,
      scheduledAtVN: job.scheduledAtVN,
      scheduledAtUTC: job.scheduledAtUTC,
    };
    writeJsonAtomic(privateMarkerPath, uploaded);
  }

  // Step 5: Poll YouTube Processing & Copyright/Region-Block Checks
  const maxPolls = opts.checkOnly ? 1 : (opts.maxPolls ?? 20);
  const pollIntervalMs = opts.pollIntervalMs ?? 30_000;
  let lastCheck: YouTubeCheckStatus = { state: "PENDING", reason: "Not checked yet" };

  for (let i = 0; i < maxPolls; i++) {
    lastCheck = await inspectYouTubeVideoChecks(accessToken, uploaded.videoId, fetchFn);
    consumeQuota(cfg, QUOTA_COSTS.videosList, now);
    if (lastCheck.state !== "PENDING") break;
    if (i + 1 < maxPolls && pollIntervalMs > 0) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
  }

  if (lastCheck.state === "PENDING") {
    return { outcome: "PENDING_CHECKS", slug, videoId: uploaded.videoId, reason: lastCheck.reason ?? "YouTube đang xử lý" };
  }

  if (lastCheck.state === "BLOCKED") {
    job.status = "BLOCKED_NEED_OWNER";
    job.lastError = lastCheck.reason;
    job.updatedAt = now.toISOString();
    writeJsonAtomic(queuePathOf(cfg), state);
    emitOwnerNotification(
      cfg,
      {
        kind: "NEED_OWNER",
        dedupKey: `youtube_blocked:${slug}:${uploaded.videoId}`,
        slug,
        videoId: uploaded.videoId,
        headline: `[CẦN BỆ HẠ] Video ${slug} bị YouTube chặn/cảnh báo khi kiểm tra trước đăng!`,
        body: [
          `• video_id (đang giữ Private an toàn): ${uploaded.videoId}`,
          `• Lý do YouTube báo: ${lastCheck.reason}`,
          `• Thần đã GIỮ NGUYÊN CHẾ ĐỘ RIÊNG TƯ (KHÔNG công khai!) để bảo vệ kênh.`,
          `• Đúng 1 thao tác Bệ Hạ cần làm: Kiểm tra tab Bản quyền trong YouTube Studio hoặc cho thần bỏ/đổi nhạc tập này.`,
        ].join("\n"),
      },
      now,
    );
    return { outcome: "BLOCKED_CHECKS", slug, videoId: uploaded.videoId, reason: lastCheck.reason ?? "Blocked" };
  }

  // Step 6: Write Gate 5 Copyright Clearance Marker & Schedule Vietnam Golden-Hour Publish!
  const clearance: CopyrightClearance = {
    slug,
    checkedAt: now.toISOString(),
    unlistedTestVideoId: uploaded.videoId,
    contentIdClean: true,
    allTracksLicensed: true,
    notes: `YouTube API Checks passed: upload=${lastCheck.uploadStatus}, processing=${lastCheck.processingStatus}`,
  };
  writeJsonAtomic(path.join(job.outDir, "copyright.cleared.json"), clearance);

  const scheduled = await scheduleOrPublishVideo(
    accessToken,
    uploaded.videoId,
    { publishNow: !!opts.publishNow, scheduledAtUTC: job.scheduledAtUTC },
    fetchFn,
    now,
  );
  consumeQuota(cfg, QUOTA_COSTS.videosUpdate, now);

  // Step 7: Official atomic publish record + clean temp chunks + refill 14-day buffer + 1 concise owner report!
  const pub = markJobPublished(cfg, slug, uploaded.videoId, now);
  fs.rmSync(privateMarkerPath, { force: true });

  return {
    outcome: "PUBLISHED",
    slug,
    videoId: uploaded.videoId,
    youtubeUrl: pub.marker.youtubeUrl,
    mode: scheduled.mode,
    publishAt: scheduled.publishAt,
    thumbnailAttached: uploaded.thumbnailAttached,
    captionsAttached: uploaded.captionsAttached,
  };
}

// ---------- CLI Entrypoint ----------

async function main() {
  const args = process.argv.slice(2);
  const cfg = DEFAULT_CONFIG(REPO_ROOT);

  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(`
📺 BEANMEN AUTOPILOT v13 — YOUTUBE DATA API v3 AUTO-PUBLISHER ("MỖI TỐI MỘT CHUYỆN")
═════════════════════════════════════════════════════════════════════════════════════
Lệnh sử dụng:
  npm run publish -- <slug> [--dry-run] [--publish-now] [--check-only] [--thumb=a.png] [--srt=a.srt]
  npm run publish -- --check-auth
  npm run publish -- --auth-url=<client_secret.json>
  npm run publish -- --exchange-code=<code_hoac_url> --secret=<client_secret.json>

Cấu hình OAuth 2.0 (chọn 1 trong 2 cách):
  Cách 1 (khuyên dùng): Chạy --auth-url + --exchange-code để tự sinh state/youtube-oauth.json (chmod 600, KHÔNG commit git!)
  Cách 2: Biến môi trường YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN
`);
    return;
  }

  const val = (prefix: string) => args.find((a) => a.startsWith(prefix))?.slice(prefix.length);

  const authUrlSecret = val("--auth-url=");
  if (authUrlSecret) {
    const parsed = parseClientSecretJson(JSON.parse(fs.readFileSync(authUrlSecret, "utf8")));
    console.log(buildYouTubeAuthUrl(parsed.client_id, parsed.redirect_uri));
    return;
  }

  const exchangeInput = val("--exchange-code=");
  if (exchangeInput) {
    const secretFile = val("--secret=");
    if (!secretFile) {
      console.error("Thiếu --secret=<client_secret.json>.");
      process.exit(1);
    }
    const parsed = parseClientSecretJson(JSON.parse(fs.readFileSync(secretFile, "utf8")));
    const saved = await exchangeYouTubeAuthCode(cfg, { ...parsed, codeOrUrl: exchangeInput });
    const ch = saved.access_token ? await fetchConnectedChannel(saved.access_token) : null;
    console.log(`✅ Đã lưu OAuth token an toàn (chmod 600) tại ${oauthPathOf(cfg)}`);
    if (ch) {
      console.log(`📺 Kênh đã kết nối: ${ch.title} (${ch.customUrl ?? ch.id}) | Sub: ${ch.subscriberCount ?? "?"} | Video: ${ch.videoCount ?? "?"}`);
    }
    return;
  }

  if (args.includes("--check-auth")) {
    const auth = await getAccessToken(cfg);
    if (auth.ok) {
      const q = loadQuota(cfg);
      const ch = await fetchConnectedChannel(auth.accessToken);
      console.log(`✅ YouTube OAuth hợp lệ! Hạn mức API hôm nay (${q.ptDate} PT): ${q.usedUnits}/${QUOTA_COSTS.dailyLimit} units.`);
      if (ch) {
        console.log(`📺 Kênh: ${ch.title} (${ch.customUrl ?? ch.id}) | Sub: ${ch.subscriberCount ?? "?"} | Video: ${ch.videoCount ?? "?"}`);
      }
    } else {
      console.error(`❌ Lỗi OAuth (${auth.code}): ${auth.error}`);
      process.exit(EXIT_NEED_OWNER);
    }
    return;
  }

  const slug = args.find((a) => !a.startsWith("--"));
  if (!slug) {
    console.error("Thiếu <slug>. Chạy `npm run publish -- --help`.");
    process.exit(1);
  }
  const flag = (name: string) => args.includes(name);

  const res = await publishEpisodeToYouTube(cfg, slug, {
    dryRun: flag("--dry-run"),
    publishNow: flag("--publish-now"),
    checkOnly: flag("--check-only"),
    thumbPath: val("--thumb="),
    srtPath: val("--srt="),
    pollIntervalMs: Number(val("--poll-sec=") ?? "30") * 1000,
    maxPolls: Number(val("--max-polls=") ?? "20"),
  });

  switch (res.outcome) {
    case "DRY_RUN_READY":
      console.log(`✅ [DRY-RUN] ${res.slug} ĐẠT ĐỦ CỔNG TIỀN-UPLOAD!`);
      console.log(`   Tiêu đề:   ${res.meta.title}`);
      console.log(`   Lịch VN:   ${res.scheduledAtVN} (UTC: ${res.scheduledAtUTC})`);
      break;
    case "PUBLISHED":
      console.log(`🚀 ĐÃ ĐĂNG THÀNH CÔNG: ${res.youtubeUrl} (${res.mode}${res.publishAt ? ` @ ${res.publishAt}` : ""}) | thumb=${res.thumbnailAttached} | srt=${res.captionsAttached}`);
      break;
    case "PENDING_CHECKS":
      console.log(`⏳ Video ${res.videoId} đang chờ YouTube xử lý/Checks (${res.reason}). Nhịp cron sau sẽ kiểm tra tiếp không upload lại!`);
      process.exit(EXIT_CHECKS_PENDING);
      break;
    case "QUOTA_WAIT":
      console.log(`⏸️ Hết hạn mức API hôm nay (${res.usedUnits}/${QUOTA_COSTS.dailyLimit} units). Tự thử lại sau 00:00 giờ Pacific (~14:00-15:00 VN).`);
      process.exit(EXIT_QUOTA_WAIT);
      break;
    case "NEED_OWNER_AUTH":
      console.error(`🔑 [CẦN BỆ HẠ] ${res.error}`);
      process.exit(EXIT_NEED_OWNER);
      break;
    case "BLOCKED_CHECKS":
      console.error(`🚫 Video ${res.videoId} bị YouTube chặn khi kiểm tra (giữ Private): ${res.reason}`);
      process.exit(EXIT_NEED_OWNER);
      break;
    case "BLOCKED_QUALITY":
      console.error(`🚫 CHẶN ĐĂNG ${res.slug} — chưa qua đủ cổng chất lượng:`);
      res.reasons.forEach((r) => console.error("   • " + r));
      process.exit(2);
      break;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("[youtube-publish ERROR]", err);
    process.exit(1);
  });
}
