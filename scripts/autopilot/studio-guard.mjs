#!/usr/bin/env node
// Fast (<1s, zero-dependency) 24/24 scheduler guard for GitHub Actions.
// Decides whether this 3-hour 24/24 heartbeat should immediately produce & schedule the next video.
// Modes:
// - continuous_24_7 (default): keeps producing every 3-hour cycle 24/24 until `targetBufferVideos`
//   upcoming scheduled videos are queued on YouTube (or non-stop forever when targetBufferVideos >= 999).
// - daily_quota: produces `videosPerDay` videos per VN calendar day (auto-retrying on failure).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CONFIG_PATH = path.join(REPO_ROOT, "state", "studio-config.json");
const HISTORY_PATH = path.join(REPO_ROOT, "state", "published-history.json");

function readJson(p, fallback) {
  try {
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return fallback;
  }
}

function vnDateKey(date = new Date()) {
  const vn = new Date(date.getTime() + 7 * 3600 * 1000);
  const y = vn.getUTCFullYear();
  const m = String(vn.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vn.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function writeOutput(outputs) {
  const outFile = process.env.GITHUB_OUTPUT;
  const lines = Object.entries(outputs).map(([k, v]) => `${k}=${String(v).replace(/\r?\n/g, " ")}`);
  for (const l of lines) console.log(l);
  if (outFile) {
    fs.appendFileSync(outFile, lines.join("\n") + "\n", "utf8");
  }
}

export function evaluateGuard({
  eventName = process.env.GITHUB_EVENT_NAME || "schedule",
  inputGenre = process.env.INPUT_GENRE || "auto",
  inputSlot = process.env.INPUT_SLOT || "auto",
  inputTopic = process.env.INPUT_TOPIC || "",
  inputRenderProfile = process.env.INPUT_RENDER_PROFILE || "auto",
  inputCancelId = process.env.INPUT_CANCEL_VIDEO_ID || "",
  inputCancelOnly = process.env.INPUT_CANCEL_ONLY || "false",
  config = readJson(CONFIG_PATH, {}),
  history = readJson(HISTORY_PATH, { entries: [] }),
  now = new Date(),
} = {}) {
  const cfg = {
    enabled: true,
    productionMode: "continuous_24_7",
    targetBufferVideos: 14,
    videosPerDay: 2,
    renderProfile: "balanced_1080p",
    autoRetryOnFail: true,
    queue: [],
    ...config,
  };

  const resolvedProfile =
    inputRenderProfile && inputRenderProfile !== "auto"
      ? inputRenderProfile
      : cfg.renderProfile || "balanced_1080p";

  // 1. Manual trigger from Web Studio -> always run immediately!
  if (eventName === "workflow_dispatch") {
    return {
      should_run: "true",
      reason:
        inputCancelId && inputCancelOnly === "true"
          ? `Hủy lịch video ${inputCancelId} theo yêu cầu từ Web Studio`
          : inputTopic
            ? `Chạy ngay theo ý tưởng từ Web Studio: ${inputTopic.slice(0, 60)}`
            : "Chạy ngay theo lệnh từ Web Studio",
      genre: inputGenre || "auto",
      slot: inputSlot || "auto",
      topic: inputTopic || "",
      queue_id: "",
      render_profile: resolvedProfile,
    };
  }

  // 2. Scheduled 24/24 heartbeat: respect master switch
  if (cfg.enabled === false) {
    return {
      should_run: "false",
      reason: "Chế độ tự động 24/24 đang tạm dừng trên Web Studio",
      genre: "auto",
      slot: "auto",
      topic: "",
      queue_id: "",
      render_profile: resolvedProfile,
    };
  }

  const entries = Array.isArray(history.entries) ? history.entries : [];
  const todayVN = vnDateKey(now);
  const targetPerDay = Math.max(1, Math.min(3, Number(cfg.videosPerDay) || 1));
  const targetBuffer = Math.max(1, Number(cfg.targetBufferVideos) || 7);
  const mode = cfg.productionMode === "daily_quota" ? "daily_quota" : "continuous_24_7";

  const createdToday = entries.filter((e) => {
    if (!e || !e.videoId || !e.createdAt) return false;
    return vnDateKey(new Date(e.createdAt)) === todayVN;
  }).length;

  const nowMs = now.getTime();
  const upcomingScheduled = entries.filter((e) => {
    if (!e || !e.videoId || !e.scheduledAtUTC) return false;
    return new Date(e.scheduledAtUTC).getTime() > nowMs + 15 * 60 * 1000;
  }).length;

  const pendingQueue = Array.isArray(cfg.queue)
    ? cfg.queue.filter((q) => q && q.status === "pending" && typeof q.topic === "string" && q.topic.trim().length > 0)
    : [];
  const urgentQueueItem = pendingQueue.find((q) => q.priority === "now");
  const nextQueueItem = urgentQueueItem || pendingQueue[0];

  let shouldRun = false;
  let reason = "";

  if (urgentQueueItem) {
    shouldRun = true;
    reason = `Ưu tiên sản xuất ý tưởng từ hàng chờ: ${urgentQueueItem.topic.slice(0, 60)}`;
  } else if (mode === "continuous_24_7") {
    if (targetBuffer >= 999) {
      shouldRun = true;
      reason = `Chế độ 24/24 chạy liên tục không giới hạn (hiện có ${upcomingScheduled} video chờ lên sóng) — tiếp tục sản xuất`;
    } else if (upcomingScheduled < targetBuffer) {
      shouldRun = true;
      reason = `Chế độ 24/24: kho chờ lên sóng đang có ${upcomingScheduled}/${targetBuffer} video — tự động sản xuất thêm`;
    } else {
      shouldRun = false;
      reason = `Kho hẹn giờ đã đủ ${upcomingScheduled}/${targetBuffer} video — tạm nghỉ chờ đến khi có video công khai`;
    }
  } else if (createdToday < targetPerDay) {
    shouldRun = true;
    reason = `Chưa đủ chỉ tiêu hôm nay (${createdToday}/${targetPerDay} video ngày ${todayVN}) — tự động sản xuất & hẹn lịch`;
  } else if (upcomingScheduled === 0) {
    shouldRun = true;
    reason = `Kho hẹn giờ YouTube đang trống (0 video chờ lên sóng) — tự động sản xuất dự phòng`;
  } else {
    shouldRun = false;
    reason = `Hôm nay đã hoàn thành ${createdToday}/${targetPerDay} video và đang có ${upcomingScheduled} video chờ lên sóng`;
  }

  return {
    should_run: shouldRun ? "true" : "false",
    reason,
    genre: shouldRun && nextQueueItem?.genre ? nextQueueItem.genre : "auto",
    slot: shouldRun && nextQueueItem?.slot ? nextQueueItem.slot : "auto",
    topic: shouldRun && nextQueueItem?.topic ? nextQueueItem.topic : "",
    queue_id: shouldRun && nextQueueItem?.id ? String(nextQueueItem.id) : "",
    render_profile: resolvedProfile,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const result = evaluateGuard();
  writeOutput(result);
}
