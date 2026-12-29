#!/usr/bin/env tsx
// Beanmen v48 — Post-Publish YouTube Growth Optimizer (0-VND, ~15s runtime)
// Runs automatically every 2 hours (and on demand via Web Studio / workflow_dispatch):
//   1. Polls live privacyStatus & stats (viewCount, likeCount, commentCount) in a single 1-unit videos.list call.
//   2. Immediately posts pending replay/A-B owner comments on videos that just flipped from scheduled -> public.
//   3. Appends view/like/comment snapshots into state/published-history.json to measure real velocity.
//   4. When autoAbTitle is ON, conservatively rotates underperforming titles A -> B (24h) -> C (+36h)
//      while NEVER touching videos that are already winning or still < 24h old.
//   5. Writes a plain-Vietnamese status report to state/growth-log.json for the Web Studio dashboard.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_CONFIG } from "./types";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import { consumeQuota, getAccessToken, hasQuotaFor, QUOTA_COSTS } from "./youtube-publish";
import {
  evaluateTitleAbTest,
  upgradeOwnerComment,
  type AbTitleHistoryEntry,
  type GrowthGenre,
  type TitleAbStatus,
  type VideoStatPoint,
} from "./youtube-growth";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE_DIR = path.join(REPO_ROOT, "state");
const HISTORY_PATH = path.join(STATE_DIR, "published-history.json");
const STUDIO_CONFIG_PATH = path.join(STATE_DIR, "studio-config.json");
const GROWTH_LOG_PATH = path.join(STATE_DIR, "growth-log.json");

type HistoryEntryLike = AbTitleHistoryEntry & {
  id: string;
  slug: string;
  genre: GrowthGenre;
  pendingComment?: string;
  commentPosted?: boolean;
  commentId?: string;
  privacyStatus?: string;
};

type PublishedHistoryLike = { entries: HistoryEntryLike[] };

type StudioConfigLike = {
  autoCommentAfterPublish?: boolean;
  autoAbTitle?: boolean;
};

type GrowthLogEntry = {
  at: string;
  videoId?: string;
  action: "comment_posted" | "title_swapped" | "marked_winning" | "stats_checked" | "skipped";
  summary: string;
};

type GrowthLog = {
  version: string;
  updatedAt: string;
  lastRunSummary: string;
  medianViews: number;
  videosChecked: number;
  commentsPostedThisRun: number;
  titlesSwappedThisRun: number;
  trackedVideos: Array<{
    videoId: string;
    title: string;
    privacyStatus: string;
    views: number;
    likes: number;
    comments: number;
    commentPosted: boolean;
    abStatus: TitleAbStatus | "none";
    activeTitleLabel: string;
    scheduledAtVN?: string;
  }>;
  entries: GrowthLogEntry[];
};

type LiveVideoInfo = {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    tags?: string[];
    categoryId?: string;
    defaultLanguage?: string;
    defaultAudioLanguage?: string;
    publishedAt?: string;
  };
  status?: { privacyStatus?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
};

function computeMedian(nums: number[]): number {
  const valid = nums.filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : Math.round((valid[mid - 1] + valid[mid]) / 2);
}

async function fetchVideosBatch(accessToken: string, ids: string[]): Promise<Map<string, LiveVideoInfo>> {
  const map = new Map<string, LiveVideoInfo>();
  for (let i = 0; i < ids.length; i += 45) {
    const slice = ids.slice(i, i + 45);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,status,statistics&id=${encodeURIComponent(slice.join(","))}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(25_000),
    });
    if (!resp.ok) {
      console.warn(`⚠️ videos.list HTTP ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
      continue;
    }
    const json = (await resp.json()) as { items?: LiveVideoInfo[] };
    for (const item of json.items ?? []) {
      if (item.id) map.set(item.id, item);
    }
  }
  return map;
}

async function postOwnerComment(accessToken: string, videoId: string, textOriginal: string): Promise<string> {
  const resp = await fetch("https://www.googleapis.com/youtube/v3/commentThreads?part=snippet", {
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
    signal: AbortSignal.timeout(20_000),
  });
  if (!resp.ok) {
    throw new Error(`commentThreads.insert HTTP ${resp.status}: ${(await resp.text()).slice(0, 220)}`);
  }
  const data = (await resp.json()) as { id?: string };
  return data.id ?? "posted";
}

async function updateVideoTitlePreservingSnippet(
  accessToken: string,
  info: LiveVideoInfo,
  newTitle: string,
): Promise<void> {
  const sn = info.snippet ?? {};
  const resp = await fetch("https://www.googleapis.com/youtube/v3/videos?part=snippet", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      id: info.id,
      snippet: {
        title: newTitle.slice(0, 100),
        description: sn.description ?? "",
        tags: Array.isArray(sn.tags) ? sn.tags : [],
        categoryId: sn.categoryId ?? "1",
        defaultLanguage: sn.defaultLanguage ?? "vi",
        defaultAudioLanguage: sn.defaultAudioLanguage ?? "vi",
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!resp.ok) {
    throw new Error(`videos.update HTTP ${resp.status}: ${(await resp.text()).slice(0, 220)}`);
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const cfg = readJsonSafe<StudioConfigLike>(STUDIO_CONFIG_PATH) ?? {};
  const allowComment = cfg.autoCommentAfterPublish !== false;
  const allowAbTitle = cfg.autoAbTitle !== false;

  const history = readJsonSafe<PublishedHistoryLike>(HISTORY_PATH) ?? { entries: [] };
  const prevLog = readJsonSafe<GrowthLog>(GROWTH_LOG_PATH);
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const newEvents: GrowthLogEntry[] = [];

  const withVid = history.entries.filter((e) => Boolean(e.videoId));
  if (withVid.length === 0) {
    console.log("ℹ️ Chưa có video nào có videoId trong lịch sử.");
    return;
  }

  const autopilotCfg = DEFAULT_CONFIG(REPO_ROOT);
  const auth = await getAccessToken(autopilotCfg);
  if (!auth.ok) {
    const msg = `Chưa có quyền YouTube OAuth (${auth.code}) — bỏ qua kiểm tra sau khi đăng.`;
    console.warn(`⚠️ ${msg}`);
    if (!dryRun) {
      writeJsonAtomic(GROWTH_LOG_PATH, {
        version: "v48",
        updatedAt: nowIso,
        lastRunSummary: msg,
        medianViews: prevLog?.medianViews ?? 0,
        videosChecked: 0,
        commentsPostedThisRun: 0,
        titlesSwappedThisRun: 0,
        trackedVideos: prevLog?.trackedVideos ?? [],
        entries: [...(prevLog?.entries ?? []), { at: nowIso, action: "skipped" as const, summary: msg }].slice(-24),
      } satisfies GrowthLog);
    }
    return;
  }

  const ids = withVid.map((e) => e.videoId!);
  const liveMap = await fetchVideosBatch(auth.accessToken, ids);
  consumeQuota(autopilotCfg, Math.ceil(ids.length / 45) * QUOTA_COSTS.videosList);

  const publicViews: number[] = [];
  for (const e of withVid) {
    const info = liveMap.get(e.videoId!);
    if (info?.status?.privacyStatus === "public") {
      publicViews.push(Number(info.statistics?.viewCount ?? 0));
    }
  }
  const medianViews = computeMedian(publicViews);

  let commentsPosted = 0;
  let titlesSwapped = 0;
  let historyDirty = false;
  const trackedVideos: GrowthLog["trackedVideos"] = [];

  for (const entry of withVid.slice(-16).reverse()) {
    const vid = entry.videoId!;
    const info = liveMap.get(vid);
    if (!info) continue;

    const privacy = info.status?.privacyStatus ?? "unknown";
    const views = Number(info.statistics?.viewCount ?? 0);
    const likes = Number(info.statistics?.likeCount ?? 0);
    const comments = Number(info.statistics?.commentCount ?? 0);
    const liveTitle = info.snippet?.title ?? entry.title;

    if (entry.privacyStatus !== privacy) {
      entry.privacyStatus = privacy;
      historyDirty = true;
    }
    if (privacy === "public" && info.snippet?.publishedAt && !entry.publishedAt) {
      entry.publishedAt = info.snippet.publishedAt;
      historyDirty = true;
    }

    // Track view/like/comment snapshots (at most 1 point per 90m so history stays tiny)
    const histPts: VideoStatPoint[] = Array.isArray(entry.statsHistory) ? entry.statsHistory : [];
    const lastPtMs = histPts.length ? Date.parse(histPts[histPts.length - 1].at) : 0;
    if (privacy === "public" && (!lastPtMs || nowMs - lastPtMs >= 90 * 60 * 1000)) {
      histPts.push({ at: nowIso, views, likes, comments });
      entry.statsHistory = histPts.slice(-20);
      historyDirty = true;
    }

    // 1. Auto-post owner replay / A-B engagement comment immediately once public!
    if (allowComment && privacy === "public" && entry.pendingComment && !entry.commentPosted) {
      const upgraded = upgradeOwnerComment(entry.pendingComment, entry.genre);
      if (dryRun) {
        console.log(`💬 [DRY-RUN] Sẽ đăng bình luận lên ${vid}: ${upgraded}`);
      } else if (hasQuotaFor(autopilotCfg, 50)) {
        try {
          const cid = await postOwnerComment(auth.accessToken, vid, upgraded);
          consumeQuota(autopilotCfg, 50);
          entry.commentPosted = true;
          entry.commentId = cid;
          entry.pendingComment = upgraded;
          historyDirty = true;
          commentsPosted++;
          const msg = `Đã đăng bình luận mở màn kéo tương tác cho "${liveTitle.replace(/\s*#shorts\s*$/i, "").trim().slice(0, 48)}"`;
          console.log(`✅ ${msg}`);
          newEvents.push({ at: nowIso, videoId: vid, action: "comment_posted", summary: msg });
        } catch (err) {
          console.warn(`⚠️ Không đăng được bình luận cho ${vid}: ${String(err)}`);
        }
      }
    }

    // 2. Conservative A/B/C title optimizer for public videos with backup titleVariants
    if (allowAbTitle && privacy === "public" && entry.titleVariants && entry.titleVariants.length >= 2) {
      const evalRes = evaluateTitleAbTest(entry, views, medianViews, nowMs);
      if (evalRes.action === "mark_winning" || evalRes.action === "mark_done") {
        if (entry.abStatus !== evalRes.nextStatus) {
          entry.abStatus = evalRes.nextStatus;
          historyDirty = true;
          newEvents.push({
            at: nowIso,
            videoId: vid,
            action: "marked_winning",
            summary: `${liveTitle.slice(0, 44)}: ${evalRes.reason}`,
          });
        }
      } else if (evalRes.action === "swap_title" && evalRes.nextTitle && typeof evalRes.nextIndex === "number") {
        if (dryRun) {
          console.log(`🧪 [DRY-RUN] Sẽ đổi tiêu đề ${vid} -> "${evalRes.nextTitle}" (${evalRes.reason})`);
        } else if (hasQuotaFor(autopilotCfg, QUOTA_COSTS.videosUpdate)) {
          try {
            await updateVideoTitlePreservingSnippet(auth.accessToken, info, evalRes.nextTitle);
            consumeQuota(autopilotCfg, QUOTA_COSTS.videosUpdate);
            const changes = Array.isArray(entry.titleChanges) ? entry.titleChanges : [];
            changes.push({
              at: nowIso,
              fromTitle: liveTitle,
              toTitle: evalRes.nextTitle,
              reason: evalRes.reason,
              viewsAtChange: views,
            });
            entry.titleChanges = changes;
            entry.title = evalRes.nextTitle;
            entry.activeTitleIndex = evalRes.nextIndex;
            entry.abStatus = evalRes.nextStatus;
            historyDirty = true;
            titlesSwapped++;
            const msg = `Đổi tiêu đề sang bản ${String.fromCharCode(65 + evalRes.nextIndex)}: "${evalRes.nextTitle.slice(0, 52)}" (${evalRes.reason})`;
            console.log(`🧪 ${msg}`);
            newEvents.push({ at: nowIso, videoId: vid, action: "title_swapped", summary: msg });
          } catch (err) {
            console.warn(`⚠️ Không đổi được tiêu đề ${vid}: ${String(err)}`);
          }
        }
      }
    }

    const activeIdx = entry.activeTitleIndex ?? 0;
    trackedVideos.push({
      videoId: vid,
      title: entry.title.replace(/\s*#shorts\s*$/i, ""),
      privacyStatus: privacy,
      views,
      likes,
      comments,
      commentPosted: Boolean(entry.commentPosted),
      abStatus: entry.titleVariants?.length ? (entry.abStatus ?? "testing_a") : "none",
      activeTitleLabel: entry.titleVariants?.length ? `Bản ${String.fromCharCode(65 + activeIdx)}` : "Tiêu đề gốc",
      scheduledAtVN: (entry as { scheduledAtVN?: string }).scheduledAtVN,
    });
  }

  if (historyDirty && !dryRun) {
    writeJsonAtomic(HISTORY_PATH, history);
  }

  const lastRunSummary =
    `Đã kiểm tra ${trackedVideos.length} video (trung vị ${medianViews.toLocaleString("vi-VN")} lượt xem)` +
    (commentsPosted > 0 ? ` · đăng ${commentsPosted} bình luận mới` : "") +
    (titlesSwapped > 0 ? ` · đổi thử ${titlesSwapped} tiêu đề mới` : "");

  const mergedEntries =
    newEvents.length > 0
      ? [...(prevLog?.entries ?? []), ...newEvents].slice(-30)
      : [...(prevLog?.entries ?? []), { at: nowIso, action: "stats_checked" as const, summary: lastRunSummary }].slice(-30);

  if (!dryRun) {
    writeJsonAtomic(GROWTH_LOG_PATH, {
      version: "v48",
      updatedAt: nowIso,
      lastRunSummary,
      medianViews,
      videosChecked: trackedVideos.length,
      commentsPostedThisRun: commentsPosted,
      titlesSwappedThisRun: titlesSwapped,
      trackedVideos: trackedVideos.slice(0, 12),
      entries: mergedEntries,
    } satisfies GrowthLog);
  }

  console.log(`\n📈 ${lastRunSummary}`);
}

main().catch((err) => {
  console.error("❌ POST-PUBLISH OPTIMIZER FAILED:", err);
  process.exit(1);
});
