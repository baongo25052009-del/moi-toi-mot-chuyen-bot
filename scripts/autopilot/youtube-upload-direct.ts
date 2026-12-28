#!/usr/bin/env tsx
// Direct crash-safe YouTube Data API v3 uploader for verified Beanmen deliverables.
// Reuses OAuth2 + daily Pacific-Time quota ledger from youtube-publish.ts.
// Usage:
//   npx tsx scripts/autopilot/youtube-upload-direct.ts --config=path/to/upload-job.json

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_CONFIG } from "./types";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import { consumeQuota, getAccessToken, hasQuotaFor, loadQuota, QUOTA_COSTS } from "./youtube-publish";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHUNK_SIZE = 8 * 1024 * 1024;

type DirectUploadConfig = {
  slug: string;
  mp4Path: string;
  thumbPath?: string;
  srtPath?: string;
  title: string;
  description: string;
  tags: string[];
  categoryId?: string;
  privacyStatus?: "public" | "unlisted" | "private";
  publishAt?: string;
  publishAtVN?: string;
  playlistIds?: string[];
  ownerComment?: string;
};

type DirectUploadReceipt = {
  slug: string;
  videoId: string;
  watchUrl: string;
  shortsUrl: string;
  studioUrl: string;
  uploadedAt: string;
  requestedPrivacy: string;
  requestedPublishAt?: string;
  requestedPublishAtVN?: string;
  actualPrivacy?: string;
  actualPublishAt?: string;
  uploadStatus?: string;
  processingStatus?: string;
  rejectionReason?: string;
  scheduleNote?: string;
  thumbnailAttached: boolean;
  thumbnailNote?: string;
  captionsAttached: boolean;
  captionsNote?: string;
  playlistsAdded: string[];
  playlistWarnings: string[];
  commentId?: string;
  commentNote?: string;
};

async function uploadResumable(
  accessToken: string,
  mp4Path: string,
  cfg: DirectUploadConfig,
): Promise<{ videoId: string; scheduleNote?: string }> {
  const totalBytes = fs.statSync(mp4Path).size;
  const wantSchedule = Boolean(cfg.publishAt);
  const buildStatus = (withSchedule: boolean) => ({
    privacyStatus: withSchedule ? "private" : (cfg.privacyStatus ?? "public"),
    ...(withSchedule && cfg.publishAt ? { publishAt: cfg.publishAt } : {}),
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: false,
    embeddable: true,
    publicStatsViewable: true,
  });

  const startSession = (withSchedule: boolean) =>
    fetch(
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
            title: cfg.title.slice(0, 100),
            description: cfg.description,
            tags: cfg.tags,
            categoryId: cfg.categoryId ?? "1",
            defaultLanguage: "vi",
            defaultAudioLanguage: "vi",
          },
          status: buildStatus(withSchedule),
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );

  let scheduleNote: string | undefined;
  let initResp = await startSession(wantSchedule);
  if (!initResp.ok && wantSchedule) {
    const errText = (await initResp.text()).slice(0, 400);
    scheduleNote = `YouTube API rejected publishAt during init (${initResp.status}): ${errText}. Uploaded as private without schedule.`;
    console.warn(`⚠️ ${scheduleNote}`);
    initResp = await startSession(false);
  }
  if (!initResp.ok) {
    throw new Error(`videos.insert init failed (${initResp.status}): ${(await initResp.text()).slice(0, 400)}`);
  }
  const uploadUrl = initResp.headers.get("location");
  if (!uploadUrl) throw new Error("Missing resumable upload Location header");

  const fd = fs.openSync(mp4Path, "r");
  try {
    let offset = 0;
    while (offset < totalBytes) {
      const len = Math.min(CHUNK_SIZE, totalBytes - offset);
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, offset);
      const endByte = offset + len - 1;
      let putResp: Response | undefined;
      for (let attempt = 1; attempt <= 3; attempt++) {
        putResp = await fetch(uploadUrl, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "video/mp4",
            "Content-Length": String(len),
            "Content-Range": `bytes ${offset}-${endByte}/${totalBytes}`,
          },
          body: buf,
          signal: AbortSignal.timeout(120_000),
        });
        if (putResp.status < 500 || attempt === 3) break;
        console.warn(`⚠️ Chunk upload HTTP ${putResp.status} @ ${offset}, retrying (${attempt}/3)...`);
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
      if (!putResp) throw new Error("Chunk upload failed without HTTP response");
      if (putResp.status === 308) {
        const range = putResp.headers.get("range");
        const m = range?.match(/bytes=0-(\d+)/);
        offset = m ? Number(m[1]) + 1 : offset + len;
        continue;
      }
      if (putResp.ok) {
        const created = (await putResp.json()) as { id?: string };
        if (!created.id) throw new Error("Upload succeeded without video id");
        return { videoId: created.id, scheduleNote };
      }
      throw new Error(`Chunk upload failed (${putResp.status} @ ${offset}): ${(await putResp.text()).slice(0, 400)}`);
    }
    throw new Error("Resumable upload ended without completion response");
  } finally {
    fs.closeSync(fd);
  }
}

async function withTransientRetry<T>(label: string, fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      const msg = String(e);
      const transient = /\b(500|502|503|504|429)\b|timeout|ECONNRESET|fetch failed/i.test(msg);
      if (!transient || attempt === maxAttempts) break;
      console.warn(`⚠️ ${label} lỗi tạm (${msg.slice(0, 120)}) -> thử lại (${attempt + 1}/${maxAttempts})...`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastErr;
}

async function applyScheduleViaUpdate(accessToken: string, videoId: string, publishAt: string): Promise<void> {
  const resp = await fetch("https://www.googleapis.com/youtube/v3/videos?part=status", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      id: videoId,
      status: {
        privacyStatus: "private",
        publishAt,
        selfDeclaredMadeForKids: false,
        containsSyntheticMedia: false,
        embeddable: true,
        publicStatsViewable: true,
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!resp.ok) {
    throw new Error(`videos.update schedule (${resp.status}): ${(await resp.text()).slice(0, 300)}`);
  }
}

async function setThumbnail(accessToken: string, videoId: string, thumbPath: string): Promise<void> {
  const bytes = fs.readFileSync(thumbPath);
  if (bytes.length > 2 * 1024 * 1024) {
    throw new Error(`Thumbnail exceeds 2MB (${bytes.length} bytes)`);
  }
  const mime = /\.jpe?g$/i.test(thumbPath) ? "image/jpeg" : "image/png";
  await withTransientRetry("thumbnails.set", async () => {
    const resp = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": mime,
          "Content-Length": String(bytes.length),
        },
        body: bytes,
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!resp.ok) {
      throw new Error(`thumbnails.set (${resp.status}): ${(await resp.text()).slice(0, 300)}`);
    }
  });
}

async function uploadSrt(accessToken: string, videoId: string, srtPath: string): Promise<void> {
  const srtText = fs.readFileSync(srtPath, "utf8");
  const boundary = `beanmen_srt_${Date.now()}`;
  const snippetJson = JSON.stringify({
    snippet: { videoId, language: "vi", name: "Tiếng Việt", isDraft: false },
  });
  const body = [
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
  await withTransientRetry("captions.insert", async () => {
    const resp = await fetch(
      "https://www.googleapis.com/upload/youtube/v3/captions?part=snippet&uploadType=multipart",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!resp.ok) {
      throw new Error(`captions.insert (${resp.status}): ${(await resp.text()).slice(0, 300)}`);
    }
  });
}

async function isVideoInPlaylist(accessToken: string, playlistId: string, videoId: string): Promise<boolean> {
  try {
    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=id&playlistId=${encodeURIComponent(playlistId)}&videoId=${encodeURIComponent(videoId)}&maxResults=1`,
      { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) },
    );
    if (!resp.ok) return false;
    const json = (await resp.json()) as { items?: unknown[] };
    return Array.isArray(json.items) && json.items.length > 0;
  } catch {
    return false;
  }
}

async function addToPlaylist(accessToken: string, playlistId: string, videoId: string): Promise<void> {
  if (await isVideoInPlaylist(accessToken, playlistId, videoId)) return;
  await withTransientRetry(`playlistItems.insert ${playlistId}`, async () => {
    const resp = await fetch(
      "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: JSON.stringify({
          snippet: {
            playlistId,
            resourceId: { kind: "youtube#video", videoId },
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!resp.ok) {
      throw new Error(`playlistItems.insert ${playlistId} (${resp.status}): ${(await resp.text()).slice(0, 300)}`);
    }
  });
}

async function postComment(accessToken: string, videoId: string, textOriginal: string): Promise<string> {
  const resp = await fetch(
    "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        snippet: {
          videoId,
          topLevelComment: { snippet: { textOriginal } },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!resp.ok) {
    throw new Error(`commentThreads.insert (${resp.status}): ${(await resp.text()).slice(0, 300)}`);
  }
  const data = (await resp.json()) as { id?: string };
  return data.id ?? "posted";
}

async function fetchVideoStatus(accessToken: string, videoId: string) {
  const resp = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=status,processingDetails&id=${encodeURIComponent(videoId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(30_000) },
  );
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    items?: Array<{
      status?: { privacyStatus?: string; publishAt?: string; uploadStatus?: string; rejectionReason?: string; failureReason?: string };
      processingDetails?: { processingStatus?: string };
    }>;
  };
  return json.items?.[0] ?? null;
}

async function main() {
  const cfgArg = process.argv.slice(2).find((a) => a.startsWith("--config="))?.split("=")[1];
  if (!cfgArg) {
    console.error("Usage: npx tsx scripts/autopilot/youtube-upload-direct.ts --config=path/to/upload.json");
    process.exit(1);
  }
  const job = JSON.parse(fs.readFileSync(cfgArg, "utf8")) as DirectUploadConfig;
  if (!fs.existsSync(job.mp4Path)) {
    throw new Error(`MP4 not found: ${job.mp4Path}`);
  }

  const autopilotCfg = DEFAULT_CONFIG(REPO_ROOT);
  const receiptPath = path.join(autopilotCfg.stateDir, `direct-upload-${job.slug}.json`);
  const existing = readJsonSafe<DirectUploadReceipt>(receiptPath);

  const auth = await getAccessToken(autopilotCfg);
  if (!auth.ok) {
    console.error(`❌ OAuth error (${auth.code}): ${auth.error}`);
    process.exit(4);
  }

  const neededQuota = existing ? 600 : 2250;
  if (!hasQuotaFor(autopilotCfg, neededQuota)) {
    const q = loadQuota(autopilotCfg);
    console.error(`❌ Insufficient daily YouTube API quota: used=${q.usedUnits}/10000, need=${neededQuota}`);
    process.exit(75);
  }

  if (job.publishAt) {
    const parsedTs = Date.parse(job.publishAt);
    const minFutureMs = Date.now() + 20 * 60 * 1000;
    if (Number.isFinite(parsedTs) && parsedTs < minFutureMs) {
      const bumped = new Date(Date.now() + 25 * 60 * 1000);
      bumped.setSeconds(0, 0);
      console.warn(`⏰ publishAt (${job.publishAt}) fell within 20m of now after render -> bumping safely to ${bumped.toISOString()}`);
      job.publishAt = bumped.toISOString();
    }
  }

  let receipt: DirectUploadReceipt;
  if (existing?.videoId) {
    console.log(`♻️ Resuming existing upload receipt for ${job.slug}: videoId=${existing.videoId}`);
    receipt = existing;
  } else {
    console.log(`⬆️ Uploading MP4 (${(fs.statSync(job.mp4Path).size / (1024 * 1024)).toFixed(2)} MB) to YouTube${job.publishAt ? ` [Scheduled: ${job.publishAtVN ?? job.publishAt}]` : ""}...`);
    const uploaded = await uploadResumable(auth.accessToken, job.mp4Path, job);
    consumeQuota(autopilotCfg, QUOTA_COSTS.videosInsert);
    receipt = {
      slug: job.slug,
      videoId: uploaded.videoId,
      watchUrl: `https://www.youtube.com/watch?v=${uploaded.videoId}`,
      shortsUrl: `https://www.youtube.com/shorts/${uploaded.videoId}`,
      studioUrl: `https://studio.youtube.com/video/${uploaded.videoId}/edit`,
      uploadedAt: new Date().toISOString(),
      requestedPrivacy: job.publishAt ? "scheduled (private -> public)" : (job.privacyStatus ?? "public"),
      requestedPublishAt: job.publishAt,
      requestedPublishAtVN: job.publishAtVN,
      scheduleNote: uploaded.scheduleNote,
      thumbnailAttached: false,
      captionsAttached: false,
      playlistsAdded: [],
      playlistWarnings: [],
    };
    writeJsonAtomic(receiptPath, receipt);
    console.log(`✅ Video uploaded! videoId=${uploaded.videoId}`);
  }

  // Wait briefly for YouTube ingestion to register videoId before thumbnail/captions/status
  await new Promise((r) => setTimeout(r, 5000));

  if (job.thumbPath && fs.existsSync(job.thumbPath) && !receipt.thumbnailAttached) {
    try {
      await setThumbnail(auth.accessToken, receipt.videoId, job.thumbPath);
      consumeQuota(autopilotCfg, QUOTA_COSTS.thumbnailsSet);
      receipt.thumbnailAttached = true;
      receipt.thumbnailNote = "Custom thumbnail attached";
      console.log(`✅ Thumbnail attached: ${path.basename(job.thumbPath)}`);
    } catch (e) {
      receipt.thumbnailNote = String(e);
      console.warn(`⚠️ Thumbnail warning: ${receipt.thumbnailNote}`);
    }
    writeJsonAtomic(receiptPath, receipt);
  }

  if (job.srtPath && fs.existsSync(job.srtPath) && !receipt.captionsAttached) {
    try {
      await uploadSrt(auth.accessToken, receipt.videoId, job.srtPath);
      consumeQuota(autopilotCfg, QUOTA_COSTS.captionsInsert);
      receipt.captionsAttached = true;
      receipt.captionsNote = "Vietnamese SRT uploaded";
      console.log(`✅ Vietnamese SRT captions uploaded`);
    } catch (e) {
      receipt.captionsNote = String(e);
      console.warn(`⚠️ Captions warning: ${receipt.captionsNote}`);
    }
    writeJsonAtomic(receiptPath, receipt);
  }

  for (const pid of job.playlistIds ?? []) {
    if (receipt.playlistsAdded.includes(pid)) continue;
    try {
      await addToPlaylist(auth.accessToken, pid, receipt.videoId);
      consumeQuota(autopilotCfg, 50);
      receipt.playlistsAdded.push(pid);
      console.log(`✅ Added to playlist: ${pid}`);
    } catch (e) {
      const msg = `${pid}: ${String(e)}`;
      receipt.playlistWarnings.push(msg);
      console.warn(`⚠️ Playlist warning: ${msg}`);
    }
    writeJsonAtomic(receiptPath, receipt);
  }

  // Inspect actual video status & privacy/schedule from YouTube API
  await new Promise((r) => setTimeout(r, 8000));
  let statusInfo = await fetchVideoStatus(auth.accessToken, receipt.videoId);
  consumeQuota(autopilotCfg, QUOTA_COSTS.videosList);

  // If schedule was requested but not yet attached on YouTube, explicitly apply via videos.update!
  if (job.publishAt && !statusInfo?.status?.publishAt) {
    try {
      console.log(`⏰ Applying schedule via videos.update (${job.publishAtVN ?? job.publishAt})...`);
      await applyScheduleViaUpdate(auth.accessToken, receipt.videoId, job.publishAt);
      consumeQuota(autopilotCfg, QUOTA_COSTS.videosUpdate);
      statusInfo = await fetchVideoStatus(auth.accessToken, receipt.videoId);
      consumeQuota(autopilotCfg, QUOTA_COSTS.videosList);
      if (statusInfo?.status?.publishAt) {
        receipt.scheduleNote = "Scheduled via videos.update fallback";
        console.log(`✅ Schedule confirmed on YouTube: ${statusInfo.status.publishAt}`);
      }
    } catch (e) {
      receipt.scheduleNote = `${receipt.scheduleNote ? `${receipt.scheduleNote} | ` : ""}videos.update failed: ${String(e)}`;
      console.warn(`⚠️ Could not apply schedule via videos.update: ${String(e)}`);
    }
  }

  if (statusInfo) {
    receipt.actualPrivacy = statusInfo.status?.privacyStatus;
    receipt.actualPublishAt = statusInfo.status?.publishAt;
    receipt.uploadStatus = statusInfo.status?.uploadStatus;
    receipt.processingStatus = statusInfo.processingDetails?.processingStatus;
    receipt.rejectionReason = statusInfo.status?.rejectionReason ?? statusInfo.status?.failureReason;
  }

  // Only post owner comment immediately if video is already Public/Unlisted (private scheduled videos ALWAYS 403 & waste 50 quota!)
  const isCommentableNow = receipt.actualPrivacy === "public" || receipt.actualPrivacy === "unlisted";
  if (job.ownerComment && !receipt.commentId) {
    if (isCommentableNow) {
      try {
        receipt.commentId = await postComment(auth.accessToken, receipt.videoId, job.ownerComment);
        consumeQuota(autopilotCfg, 50);
        receipt.commentNote = "Owner engagement comment posted";
        console.log(`✅ Owner engagement comment posted (${receipt.commentId})`);
      } catch (e) {
        receipt.commentNote = String(e);
        console.warn(`⚠️ Comment warning: ${receipt.commentNote}`);
      }
    } else {
      receipt.commentNote = `Deferred until public (current privacyStatus=${receipt.actualPrivacy ?? "private"})`;
      console.log(`💬 Video đang ở chế độ hẹn lịch (${receipt.actualPrivacy ?? "private"}) — bot Post-Publish sẽ tự đăng bình luận ngay sau khi công khai.`);
    }
  }

  writeJsonAtomic(receiptPath, receipt);
  const q = loadQuota(autopilotCfg);
  console.log("\n📊 UPLOAD RECEIPT:");
  console.log(JSON.stringify({ ...receipt, quotaUsedToday: q.usedUnits, quotaRemainingToday: QUOTA_COSTS.dailyLimit - q.usedUnits }, null, 2));
}

main().catch((err) => {
  console.error("❌ Direct upload failed:", err);
  process.exit(1);
});
