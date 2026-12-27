#!/usr/bin/env tsx
// Beanmen Autopilot v13 — 24/7 Autonomous 2-Lane Production Orchestrator ("Mỗi Tối Một Chuyện")
//
// Commands:
//   npm run autopilot -- init
//   npm run autopilot -- tick [--dry-run]
//   npm run autopilot -- status
//   npm run autopilot -- schedule
//   npm run autopilot -- sound-audit stories/tieng-dan-luc-nua-dem-tang-tren.json
//   npm run autopilot -- gate-check <slug> <story.json>
//   npm run autopilot -- mark-published <slug> <video_id>
//   npm run autopilot -- drop <slug> "<reason>"
//   npm run autopilot -- install-cron

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { StorySchema } from "../../src/schema";
import { ALL_100_EPISODES, episodeToStory } from "../script-bank-100";
import {
  DEFAULT_CONFIG,
  type AutopilotConfig,
  type Lane,
  type PublishedMarker,
  type QueueJob,
  type QueueState,
} from "./types";
import { computeBufferCoverage, pickNextGoldenSlot, preview14DayCalendar } from "./vn-schedule";
import {
  cleanPublishedArtifacts,
  clearPreemptFlag,
  getFreeDiskMB,
  inspectRenderLock,
  readJsonSafe,
  readPreemptFlag,
  reclaimDeadOrFrozenLock,
  reconcileAllFromDisk,
  requestPreemptForShorts,
  writeJsonAtomic,
} from "./lock-and-disk";
import { auditStoryAudio, checkPublishEligibility, emitOwnerNotification } from "./sound-and-publish-gate";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const queuePathOf = (cfg: AutopilotConfig) => path.join(cfg.stateDir, "queue.json");

export function loadOrCreateQueue(cfg: AutopilotConfig): QueueState {
  const qp = queuePathOf(cfg);
  const existing = readJsonSafe<QueueState>(qp);
  if (existing && existing.version === 1 && Array.isArray(existing.jobs)) return existing;
  const fresh: QueueState = {
    version: 1,
    channel: "Mỗi Tối Một Chuyện",
    timezone: "Asia/Ho_Chi_Minh",
    bufferTargetDays: cfg.bufferTargetDays,
    usedEpisodeIds: [],
    jobs: [],
  };
  writeJsonAtomic(qp, fresh);
  return fresh;
}

/** Generates a minimal valid .actions.json contract aligned with story shots so Beanmen's action gate works cleanly. */
function buildActionsManifest(story: ReturnType<typeof episodeToStory>, slug: string) {
  return {
    story: slug,
    rows: story.shots.map((s, idx) => ({
      sentence: idx + 1,
      text: s.say,
      shot: idx,
      action: s.actors[0]?.pose ?? "stand",
      actor: s.actors[0]?.id ?? "ban",
    })),
  };
}

/** Auto-refills a lane until it holds a full 14-day buffer (14 Shorts / 4 Long-Form), never duplicating episode IDs. */
export function refillLaneBuffer(
  state: QueueState,
  lane: Lane,
  cfg: AutopilotConfig,
  now: Date = new Date(),
  writeFiles = true,
): QueueJob[] {
  const cov = computeBufferCoverage(lane, state.jobs, cfg, now);
  if (cov.deficitItems <= 0) return [];

  const added: QueueJob[] = [];
  const used = new Set(state.usedEpisodeIds);
  const available = ALL_100_EPISODES.filter((ep) => !used.has(ep.id));

  for (let i = 0; i < cov.deficitItems && i < available.length; i++) {
    const ep = available[i];
    used.add(ep.id);
    state.usedEpisodeIds.push(ep.id);

    const slug = `${lane === "shorts" ? "sh" : "lf"}_${ep.id.toLowerCase()}`;
    const storyDir = path.join(cfg.stateDir, "stories");
    const storyPath = path.join(storyDir, `${slug}.json`);
    const actionsPath = path.join(storyDir, `${slug}.actions.json`);
    const outDir = path.join(cfg.rootDir, "out", slug);
    const slot = pickNextGoldenSlot(lane, state.jobs, cfg, now);

    if (writeFiles) {
      fs.mkdirSync(storyDir, { recursive: true });
      const story = episodeToStory(ep);
      if (lane === "shorts") {
        story.format = "9:16";
        if (story.shots.length > 15) {
          story.shots = story.shots.slice(0, 15); // preserve complete 4-act arc (45-59s), never hack to 4 shots!
        }
      }
      writeJsonAtomic(storyPath, story);
      writeJsonAtomic(actionsPath, buildActionsManifest(story, slug));
    }

    const nowIso = now.toISOString();
    const job: QueueJob = {
      slug,
      lane,
      title: ep.title,
      episodeId: ep.id,
      storyPath,
      actionsPath,
      outDir,
      status: writeFiles ? "SCRIPTED" : "PLANNED",
      createdAt: nowIso,
      updatedAt: nowIso,
      scheduledAtVN: slot.vnIso,
      scheduledAtUTC: slot.utcIso,
      attempts: 0,
    };
    state.jobs.push(job);
    added.push(job);
  }
  return added;
}

export type DispatchDecision =
  | { action: "NONE"; reason: string }
  | { action: "PREEMPT_LONGFORM"; forShortSlug: string; longSlug: string; reason: string }
  | { action: "START_RENDER"; job: QueueJob; reason: string };

/**
 * Pure 2-lane scheduling brain:
 * - Max 1 heavy render across both lanes (guarded by render.lock).
 * - Preempts Long-Form cleanly (at next 10s chunk boundary) when Shorts buffer <= 3 days
 *   OR Long-Form has occupied the VM >= 4 hours while a Short is waiting.
 * - Never starves either lane; always resumes interrupted renders before starting new ones!
 */
export function decideDispatch(state: QueueState, cfg: AutopilotConfig, now: Date = new Date()): DispatchDecision {
  const nowMs = now.getTime();
  const isRenderable = (j: QueueJob) =>
    ["SCRIPTED", "AUDIO_CHECKED", "RENDERING", "PAUSED_FOR_SHORTS"].includes(j.status) &&
    j.attempts < cfg.maxAttempts &&
    (!j.nextRetryAt || Date.parse(j.nextRetryAt) <= nowMs);

  const waitingShorts = state.jobs
    .filter((j) => j.lane === "shorts" && isRenderable(j))
    .sort((a, b) => (a.scheduledAtUTC ?? "").localeCompare(b.scheduledAtUTC ?? ""));
  const waitingLongs = state.jobs
    .filter((j) => j.lane === "longform" && isRenderable(j))
    .sort((a, b) => (a.scheduledAtUTC ?? "").localeCompare(b.scheduledAtUTC ?? ""));

  const shortsCov = computeBufferCoverage("shorts", state.jobs, cfg, now);
  const lockInfo = inspectRenderLock(cfg, now);

  if (lockInfo.state === "ACTIVE") {
    const running = lockInfo.lock;
    if (running.lane === "longform" && waitingShorts.length > 0) {
      const urgentShorts = shortsCov.readyDays <= cfg.shortsUrgentBufferDays;
      const longOccupiedTooLong = lockInfo.ageMinutes >= cfg.longformPreemptHours * 60;
      if (urgentShorts || longOccupiedTooLong) {
        return {
          action: "PREEMPT_LONGFORM",
          forShortSlug: waitingShorts[0].slug,
          longSlug: running.slug,
          reason: urgentShorts
            ? `Shorts buffer low (${shortsCov.readyDays}d <= ${cfg.shortsUrgentBufferDays}d)`
            : `Long-form held render slot ${Math.round(lockInfo.ageMinutes)} min (>= ${cfg.longformPreemptHours}h)`,
        };
      }
    }
    return { action: "NONE", reason: `Active render lock held by ${running.slug} (${running.lane}, ${Math.round(lockInfo.ageMinutes)}m)` };
  }

  // Lock is FREE -> choose next heavy render!
  // Priority 1: If Shorts buffer is urgent (<= 3 days) or a Short was waiting on preempt, render Short first!
  const preempt = readPreemptFlag(cfg);
  if (waitingShorts.length > 0 && (shortsCov.readyDays <= cfg.shortsUrgentBufferDays || !!preempt)) {
    const resumableShort = waitingShorts.find((j) => j.status === "RENDERING") ?? waitingShorts[0];
    return {
      action: "START_RENDER",
      job: resumableShort,
      reason: preempt ? `Preempt slot reserved for Short ${resumableShort.slug}` : `Shorts buffer urgent (${shortsCov.readyDays}d)`,
    };
  }

  // Priority 2: Resume an interrupted/paused Long-Form or Short (prefer existing disk chunks to avoid waste!)
  const resumable = [...waitingShorts, ...waitingLongs].find(
    (j) => j.status === "RENDERING" || j.status === "PAUSED_FOR_SHORTS",
  );
  if (resumable) {
    return { action: "START_RENDER", job: resumable, reason: `Resuming checkpointed ${resumable.lane} from disk (${resumable.renderChunksDone ?? 0} chunks)` };
  }

  // Priority 3: Fill whichever lane has fewer ready runway days
  const longCov = computeBufferCoverage("longform", state.jobs, cfg, now);
  if (waitingShorts.length > 0 && (waitingLongs.length === 0 || shortsCov.readyDays <= longCov.readyDays)) {
    return { action: "START_RENDER", job: waitingShorts[0], reason: `Shorts runway (${shortsCov.readyDays}d) <= Long-Form (${longCov.readyDays}d)` };
  }
  if (waitingLongs.length > 0) {
    return { action: "START_RENDER", job: waitingLongs[0], reason: `Filling Long-Form 14-day runway (${longCov.readyDays}d)` };
  }

  return { action: "NONE", reason: "Both lanes have full 14-day buffers ready!" };
}

export type TickSummary = {
  reclaimedLock?: string;
  reconciled: string[];
  refilledShorts: number;
  refilledLongform: number;
  decision: DispatchDecision;
  readyToPublish: string[];
  cleanedArtifacts: number;
  freeDiskMB: number;
  ownerAlertsEmitted: number;
};

/** Single idempotent 5-minute cron heartbeat. Safe to run repeatedly or right after VM reboot! */
export function runTick(cfg: AutopilotConfig, opts: { dryRun?: boolean; now?: Date; writeFiles?: boolean } = {}): TickSummary {
  const now = opts.now ?? new Date();
  const state = loadOrCreateQueue(cfg);

  // 1. Reclaim dead-PID or frozen-heartbeat lock from VM restart/crash
  const reclaimed = reclaimDeadOrFrozenLock(cfg, now);
  if (reclaimed.reclaimed && reclaimed.lock) {
    const crashedJob = state.jobs.find((j) => j.slug === reclaimed.lock!.slug);
    if (crashedJob && crashedJob.status === "RENDERING") {
      crashedJob.lastError = reclaimed.reason;
      crashedJob.updatedAt = now.toISOString();
    }
  }

  // 2. Reconcile ALL jobs strictly from real files on disk (NEVER trust stale worklogs!)
  const reconciled = reconcileAllFromDisk(state, cfg);

  // 3. Auto-clean temp chunks of already-published videos to keep VM disk healthy
  let cleanedArtifacts = 0;
  for (const job of state.jobs) {
    if (job.status === "PUBLISHED") {
      cleanedArtifacts += cleanPublishedArtifacts(job.outDir);
    }
  }

  // 4. Auto-refill 14-day buffer on BOTH lanes (zero empty queue ever!)
  const addedShorts = refillLaneBuffer(state, "shorts", cfg, now, opts.writeFiles ?? !opts.dryRun);
  const addedLongs = refillLaneBuffer(state, "longform", cfg, now, opts.writeFiles ?? !opts.dryRun);

  // 5. Evaluate 2-lane heavy-render dispatch & preemption
  const decision = decideDispatch(state, cfg, now);
  if (!opts.dryRun) {
    if (decision.action === "PREEMPT_LONGFORM") {
      requestPreemptForShorts(cfg, {
        requestedAt: now.toISOString(),
        reason: decision.reason,
        forShortSlug: decision.forShortSlug,
        pausedLongSlug: decision.longSlug,
      });
    } else if (decision.action === "START_RENDER") {
      if (decision.job.lane === "shorts") clearPreemptFlag(cfg);
      decision.job.status = "RENDERING";
      decision.job.renderStartedAt = now.toISOString();
      decision.job.updatedAt = now.toISOString();
      // Spawn detached chunk renderer (nice -n 10, BEAN_CONCURRENCY=1)
      const child = spawn(
        "nice",
        ["-n", "10", "npx", "tsx", "scripts/autopilot/chunk-render.ts", decision.job.storyPath, `--lane=${decision.job.lane}`],
        {
          cwd: cfg.rootDir,
          detached: true,
          stdio: "ignore",
          env: { ...process.env, BEAN_CONCURRENCY: "1", TZ: "Asia/Ho_Chi_Minh" },
        },
      );
      child.unref();
    }
  }

  // 6. Check FINALIZED items against the strict quality gates & trigger YouTube auto-publisher (lightweight, runs alongside render!)
  const readyToPublish: string[] = [];
  const hasYtAuth =
    Boolean(process.env.YT_REFRESH_TOKEN) || fs.existsSync(path.join(cfg.stateDir, "youtube-oauth.json"));
  for (const job of state.jobs) {
    if (job.status === "FINALIZED") {
      const check = checkPublishEligibility(job.outDir, job.storyPath, { preUploadOnly: true });
      if (check.eligible) readyToPublish.push(job.slug);
    }
  }
  if (!opts.dryRun && hasYtAuth && readyToPublish.length > 0) {
    // Dispatch at most 1 upload/check per 5-minute tick (preserves YouTube daily quota & avoids races)
    const nextSlug = readyToPublish[0];
    const pubChild = spawn(
      "npx",
      ["tsx", "scripts/autopilot/youtube-publish.ts", nextSlug, "--check-only"],
      {
        cwd: cfg.rootDir,
        detached: true,
        stdio: "ignore",
        env: { ...process.env, TZ: "Asia/Ho_Chi_Minh" },
      },
    );
    pubChild.unref();
  }

  // 7. Disk space safety check — emit NEED_OWNER ONLY if disk stays critical after cleanup!
  const freeDiskMB = getFreeDiskMB(cfg.rootDir);
  let ownerAlertsEmitted = 0;
  if (freeDiskMB < cfg.minFreeDiskMB) {
    const res = emitOwnerNotification(
      cfg,
      {
        kind: "NEED_OWNER",
        dedupKey: "disk_low",
        headline: `[CẦN BỆ HẠ] Ổ đĩa VM còn ${freeDiskMB} MB (< ${cfg.minFreeDiskMB} MB)`,
        body: `Thần đã tự dọn toàn bộ chunks/raw.mkv của các video đã đăng nhưng dung lượng vẫn dưới ngưỡng an toàn. Kính mong Bệ Hạ mở rộng ổ đĩa hoặc cho phép xóa video cũ đã xuất bản.`,
      },
      now,
    );
    if (res.emitted) ownerAlertsEmitted++;
  }

  writeJsonAtomic(queuePathOf(cfg), state);

  return {
    reclaimedLock: reclaimed.reclaimed ? reclaimed.reason : undefined,
    reconciled,
    refilledShorts: addedShorts.length,
    refilledLongform: addedLongs.length,
    decision,
    readyToPublish,
    cleanedArtifacts,
    freeDiskMB,
    ownerAlertsEmitted,
  };
}

/** Marks a video published atomically, emits ONE concise report to owner, cleans temp chunks, and refills queue. */
export function markJobPublished(
  cfg: AutopilotConfig,
  slug: string,
  videoId: string,
  now: Date = new Date(),
): { marker: PublishedMarker; notified: boolean; cleaned: number; refilled: number } {
  const state = loadOrCreateQueue(cfg);
  const job = state.jobs.find((j) => j.slug === slug);
  if (!job) throw new Error(`Job '${slug}' not found in queue`);

  const youtubeUrl = job.lane === "shorts"
    ? `https://youtube.com/shorts/${videoId}`
    : `https://www.youtube.com/watch?v=${videoId}`;

  const gateCheck = checkPublishEligibility(job.outDir, job.storyPath);
  const marker: PublishedMarker = {
    slug,
    lane: job.lane,
    title: job.title,
    videoId,
    youtubeUrl,
    publishedAt: now.toISOString(),
    scheduledAtVN: job.scheduledAtVN,
    motionMedian: gateCheck.metrics.motionMedian,
    lufs: gateCheck.metrics.lufs,
    truePeak: gateCheck.metrics.truePeak,
  };
  writeJsonAtomic(path.join(job.outDir, "published.marker.json"), marker);

  job.status = "PUBLISHED";
  job.videoId = videoId;
  job.youtubeUrl = youtubeUrl;
  job.updatedAt = now.toISOString();

  const cleaned = cleanPublishedArtifacts(job.outDir);
  const refilled = refillLaneBuffer(state, job.lane, cfg, now, true).length;
  const sCov = computeBufferCoverage("shorts", state.jobs, cfg, now);
  const lCov = computeBufferCoverage("longform", state.jobs, cfg, now);
  writeJsonAtomic(queuePathOf(cfg), state);

  const note = emitOwnerNotification(
    cfg,
    {
      kind: "PUBLISHED",
      dedupKey: `published:${slug}:${videoId}`,
      slug,
      videoId,
      youtubeUrl,
      headline: `[ĐÃ ĐĂNG ${job.lane === "shorts" ? "SHORTS" : "VIDEO DÀI"}] ${job.title}`,
      body: [
        `• Link: ${youtubeUrl}`,
        `• video_id: ${videoId}`,
        `• Lịch phát (VN): ${job.scheduledAtVN ?? "Công khai ngay"}`,
        `• Chất lượng: motion ${marker.motionMedian ?? "OK"}% | ${marker.lufs ?? -14} LUFS | peak ${marker.truePeak ?? -2} dBTP`,
        `• Bộ đệm còn lại: Shorts ${sCov.readyCount} tập (${sCov.readyDays} ngày) | Video dài ${lCov.readyCount} tập (${lCov.readyDays} ngày)`,
      ].join("\n"),
    },
    now,
  );

  return { marker, notified: note.emitted, cleaned, refilled };
}

// ---------- CLI Entrypoint ----------

function printUsage() {
  console.log(`
🤖 BEANMEN AUTOPILOT v13 — VẬN HÀNH TỰ ĐỘNG 24/7 ("MỖI TỐI MỘT CHUYỆN")
════════════════════════════════════════════════════════════════════════
Lệnh sử dụng:
  npm run autopilot -- init                              Khởi tạo bộ đệm 14 ngày (2 làn Shorts + Dài)
  npm run autopilot -- tick [--dry-run]                  Chạy 1 nhịp tự động (cron gọi mỗi 5 phút)
  npm run autopilot -- status                            Xem bảng trạng thái 2 làn, bộ đệm 14 ngày & lock
  npm run autopilot -- schedule                          Xem lịch khung giờ vàng VN 14 ngày tới
  npm run autopilot -- sound-audit <story.json>          Rà SFX bảng đen & bẫy âm thanh trước khi render
  npm run autopilot -- gate-check <slug> <story.json>    Kiểm tra đủ 6 cổng cứng trước khi tự đăng
  npm run autopilot -- mark-published <slug> <video_id>  Ghi marker đã đăng, báo Bệ Hạ, dọn rác & nối tập mới
  npm run autopilot -- drop <slug> "<lý do>"             Bỏ tập lỗi, tự nối ngay tập tiếp theo
  npm run autopilot -- install-cron                      Xuất cấu hình crontab & systemd cho VM này
`);
}

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === "--help" || cmd === "-h") {
    printUsage();
    return;
  }

  const cfg = DEFAULT_CONFIG(REPO_ROOT);

  if (cmd === "init") {
    const res = runTick(cfg, { dryRun: true, writeFiles: true });
    console.log(`✅ Khởi tạo Autopilot hoàn tất! Đã nạp +${res.refilledShorts} Shorts & +${res.refilledLongform} Video Dài vào bộ đệm 14 ngày.`);
    console.log(`   Tiếp theo: chạy 'npm run autopilot -- status' hoặc 'npm run autopilot -- install-cron'.`);
    return;
  }

  if (cmd === "tick") {
    const dryRun = args.includes("--dry-run");
    const res = runTick(cfg, { dryRun });
    console.log(
      `[tick ${new Date().toISOString()}] dryRun=${dryRun} | reclaimed=${res.reclaimedLock ?? "no"} | reconciled=${res.reconciled.length} | refilled=+${res.refilledShorts}S/+${res.refilledLongform}L | decision=${res.decision.action} (${res.decision.reason}) | readyToPublish=${res.readyToPublish.length} | disk=${res.freeDiskMB}MB`,
    );
    return;
  }

  if (cmd === "status") {
    const state = loadOrCreateQueue(cfg);
    reconcileAllFromDisk(state, cfg);
    const sCov = computeBufferCoverage("shorts", state.jobs, cfg);
    const lCov = computeBufferCoverage("longform", state.jobs, cfg);
    const lock = inspectRenderLock(cfg);
    const preempt = readPreemptFlag(cfg);
    console.log(`\n🤖 AUTOPILOT STATUS — Kênh "${state.channel}" (${state.timezone})`);
    console.log("═".repeat(82));
    console.log(`📱 Làn SHORTS (9:16):    Sẵn sàng ${sCov.readyCount}/${sCov.targetItems} (${sCov.readyDays} ngày) | Đang làm: ${sCov.pipelineCount} | Thiếu: ${sCov.deficitItems}`);
    console.log(`🎬 Làn VIDEO DÀI (16:9): Sẵn sàng ${lCov.readyCount}/${lCov.targetItems} (${lCov.readyDays} ngày) | Đang làm: ${lCov.pipelineCount} | Thiếu: ${lCov.deficitItems}`);
    console.log(`🔒 Khóa Render Nặng:     ${lock.state}${lock.state === "ACTIVE" ? ` — ${lock.lock.slug} (${lock.lock.lane}, ${Math.round(lock.ageMinutes)}p, PID ${lock.lock.pid})` : ""}`);
    console.log(`⚡ Cờ Ưu Tiên Shorts:    ${preempt ? `BẬT cho ${preempt.forShortSlug} (${preempt.reason})` : "Không"}`);
    console.log(`💾 Ổ đĩa trống:          ${getFreeDiskMB(cfg.rootDir)} MB\n`);
    return;
  }

  if (cmd === "schedule") {
    const cal = preview14DayCalendar(cfg);
    console.log(`\n📅 LỊCH KHUNG GIỜ VÀNG VIỆT NAM 14 NGÀY TỚI (Asia/Ho_Chi_Minh, UTC+7)`);
    console.log("═".repeat(86));
    for (const row of cal) {
      console.log(`  ${row.dateKey} (${row.weekdayVN}) | Shorts: ${row.shortsSlot.padEnd(36)} | Video dài: ${row.longformSlot ?? "—"}`);
    }
    console.log("");
    return;
  }

  if (cmd === "sound-audit") {
    const storyFile = args[1];
    if (!storyFile) { console.error("usage: npm run autopilot -- sound-audit <story.json>"); process.exit(1); }
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(path.resolve(storyFile), "utf8")));
    const res = auditStoryAudio(story);
    console.log(`\n🎧 SOUND AUDIT — "${story.title}" (Đêm khuya/tâm sự: ${res.isLateNightMood ? "CÓ" : "KHÔNG"})`);
    console.log("═".repeat(78));
    if (res.errors.length === 0) console.log("✅ 0 lỗi âm thanh lạc tông / bảng đen!");
    res.errors.forEach((e) => console.log("❌ " + e));
    res.warnings.forEach((w) => console.log("⚠️  " + w));
    console.log("");
    if (!res.passed) process.exitCode = 2;
    return;
  }

  if (cmd === "gate-check") {
    const [slug, storyFile] = args.slice(1);
    if (!slug || !storyFile) { console.error("usage: npm run autopilot -- gate-check <slug> <story.json>"); process.exit(1); }
    const res = checkPublishEligibility(path.join(cfg.rootDir, "out", slug), path.resolve(storyFile));
    console.log(`\n🛡️ 6-GATE AUTOPUBLISH CHECK — ${slug}`);
    console.log("═".repeat(74));
    if (res.eligible) {
      console.log(`✅ ĐỦ ĐIỀU KIỆN TỰ ĐĂNG CÔNG KHAI! (motion=${res.metrics.motionMedian}%, ${res.metrics.lufs} LUFS, peak=${res.metrics.truePeak} dBTP)`);
    } else {
      console.log(`🚫 CHẶN ĐĂNG (${res.reasons.length} lỗi):`);
      res.reasons.forEach((r) => console.log("   • " + r));
      process.exitCode = 2;
    }
    console.log("");
    return;
  }

  if (cmd === "mark-published") {
    const [slug, videoId] = args.slice(1);
    if (!slug || !videoId) { console.error("usage: npm run autopilot -- mark-published <slug> <video_id>"); process.exit(1); }
    const res = markJobPublished(cfg, slug, videoId);
    console.log(`✅ Đã ghi published.marker.json (${res.marker.youtubeUrl}), dọn ${res.cleaned} file nặng, nạp thêm +${res.refilled} tập mới, thông báo Bệ Hạ=${res.notified}`);
    return;
  }

  if (cmd === "drop") {
    const [slug, ...reasonParts] = args.slice(1);
    if (!slug) { console.error("usage: npm run autopilot -- drop <slug> \"<reason>\""); process.exit(1); }
    const state = loadOrCreateQueue(cfg);
    const job = state.jobs.find((j) => j.slug === slug);
    if (!job) { console.error(`Không thấy job '${slug}'`); process.exit(1); }
    job.status = "DROPPED";
    job.lastError = reasonParts.join(" ") || "Dropped by autopilot quality guard";
    job.updatedAt = new Date().toISOString();
    const added = refillLaneBuffer(state, job.lane, cfg, new Date(), true);
    writeJsonAtomic(queuePathOf(cfg), state);
    console.log(`🗑️ Đã bỏ '${slug}' (${job.lastError}) và tự nối ngay +${added.length} tập mới vào hàng đợi!`);
    return;
  }

  if (cmd === "install-cron") {
    const watchdog = path.join(cfg.rootDir, "scripts/autopilot/watchdog.sh");
    console.log(`
🔧 CÀI ĐẶT TỰ KHỞI ĐỘNG SAU KHI VM RESTART (~2H/LẦN) & WATCHDOG 5 PHÚT:
═══════════════════════════════════════════════════════════════════════════
1) Cấp quyền chạy cho watchdog:
   chmod +x ${watchdog}

2) Cài vào crontab (chạy ngay sau @reboot + kiểm tra mỗi 5 phút):
   (crontab -l 2>/dev/null | grep -v "scripts/autopilot/watchdog.sh"; echo "@reboot ${watchdog}"; echo "*/5 * * * * ${watchdog}") | crontab -

3) Xác nhận cron đã nhận:
   crontab -l
`);
    return;
  }

  console.error(`❌ Lệnh không hợp lệ: '${cmd}'. Chạy 'npm run autopilot -- --help'.`);
  process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
