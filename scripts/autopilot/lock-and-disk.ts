// Beanmen Autopilot v13 — Crash-Safe Atomic IO, Linux /proc PID-Reuse-Safe Lockfile,
// Preemption Markers, Disk-Truth Reconciler, and Automatic Disk Janitor.
// Golden Rule: NEVER trust stale worklogs after a 2-hour VM restart — ALWAYS reconcile from live PIDs + disk artifacts!

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import type { AutopilotConfig, PreemptFlag, PublishedMarker, QueueJob, QueueState, RenderLock } from "./types";

/** Atomic JSON write with backup (.bak) so sudden VM power-off can never corrupt queue.json. */
export function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  const body = JSON.stringify(data, null, 2) + "\n";
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeFileSync(fd, body, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, `${filePath}.bak`);
  }
  fs.renameSync(tmp, filePath);
}

/** Reads JSON safely, falling back to .bak if the main file was truncated. */
export function readJsonSafe<T>(filePath: string): T | null {
  for (const candidate of [filePath, `${filePath}.bak`]) {
    if (!fs.existsSync(candidate)) continue;
    try {
      return JSON.parse(fs.readFileSync(candidate, "utf8")) as T;
    } catch {
      // try fallback
    }
  }
  return null;
}

/** Reads Linux /proc/<pid>/stat field 22 (process start time in clock ticks) to prevent PID-reuse bugs after VM reboot. */
export function getProcessStartTicks(pid: number): string | null {
  if (!Number.isInteger(pid) || pid <= 1) return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    // Field 2 is comm in parentheses (may contain spaces), so split after the LAST ')'
    const closeIdx = stat.lastIndexOf(")");
    if (closeIdx < 0) return null;
    const fields = stat.slice(closeIdx + 2).trim().split(/\s+/);
    // After field 2 (comm), index 0 is field 3 (state), so field 22 (starttime) is index 19
    return fields[19] ?? null;
  } catch {
    return null;
  }
}

export function isProcessTrulyAlive(pid: number, expectedStartTicks: string): boolean {
  const actual = getProcessStartTicks(pid);
  return actual !== null && actual === expectedStartTicks;
}

// ---------- Single Heavy Render Lock ----------

export const lockPathOf = (cfg: AutopilotConfig) => path.join(cfg.stateDir, "render.lock");
export const preemptPathOf = (cfg: AutopilotConfig) => path.join(cfg.stateDir, "PREEMPT_FOR_SHORTS.flag");

export type LockInspection =
  | { state: "FREE" }
  | { state: "ACTIVE"; lock: RenderLock; ageMinutes: number; silentMinutes: number }
  | { state: "STALE_DEAD_PID"; lock: RenderLock }
  | { state: "STALE_FROZEN_HEARTBEAT"; lock: RenderLock; silentMinutes: number };

export function inspectRenderLock(cfg: AutopilotConfig, now: Date = new Date()): LockInspection {
  const lp = lockPathOf(cfg);
  if (!fs.existsSync(lp)) return { state: "FREE" };
  const lock = readJsonSafe<RenderLock>(lp);
  if (!lock) return { state: "FREE" };
  if (!isProcessTrulyAlive(lock.pid, lock.startTimeTicks)) {
    return { state: "STALE_DEAD_PID", lock };
  }
  const nowMs = now.getTime();
  const silentMinutes = (nowMs - Date.parse(lock.heartbeatAt)) / 60000;
  const ageMinutes = (nowMs - Date.parse(lock.startedAt)) / 60000;
  if (silentMinutes > cfg.staleHeartbeatMinutes) {
    return { state: "STALE_FROZEN_HEARTBEAT", lock, silentMinutes };
  }
  return { state: "ACTIVE", lock, ageMinutes, silentMinutes };
}

/** Acquires the global heavy-render lock atomically (O_EXCL) — guarantees MAX 1 heavy render across both lanes. */
export function acquireRenderLock(cfg: AutopilotConfig, info: { slug: string; lane: RenderLock["lane"]; cmd: string }): RenderLock | null {
  fs.mkdirSync(cfg.stateDir, { recursive: true });
  const lp = lockPathOf(cfg);
  const startTicks = getProcessStartTicks(process.pid) ?? String(process.pid);
  const nowIso = new Date().toISOString();
  const lock: RenderLock = {
    pid: process.pid,
    startTimeTicks: startTicks,
    slug: info.slug,
    lane: info.lane,
    cmd: info.cmd,
    startedAt: nowIso,
    heartbeatAt: nowIso,
  };
  try {
    const fd = fs.openSync(lp, "wx"); // atomic create-if-not-exists
    try {
      fs.writeFileSync(fd, JSON.stringify(lock, null, 2) + "\n", "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    return lock;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return null;
    throw e;
  }
}

export function touchRenderHeartbeat(cfg: AutopilotConfig): void {
  const lp = lockPathOf(cfg);
  const lock = readJsonSafe<RenderLock>(lp);
  if (!lock || lock.pid !== process.pid) return;
  lock.heartbeatAt = new Date().toISOString();
  writeJsonAtomic(lp, lock);
}

export function releaseRenderLock(cfg: AutopilotConfig, force = false): void {
  const lp = lockPathOf(cfg);
  if (!fs.existsSync(lp)) return;
  if (!force) {
    const lock = readJsonSafe<RenderLock>(lp);
    if (lock && lock.pid !== process.pid) return;
  }
  fs.rmSync(lp, { force: true });
  fs.rmSync(`${lp}.bak`, { force: true });
}

/** Reclaims a dead or frozen render lock safely (terminates frozen PID cleanly). */
export function reclaimDeadOrFrozenLock(cfg: AutopilotConfig, now: Date = new Date()): { reclaimed: boolean; reason?: string; lock?: RenderLock } {
  const status = inspectRenderLock(cfg, now);
  if (status.state === "FREE" || status.state === "ACTIVE") return { reclaimed: false };
  if (status.state === "STALE_FROZEN_HEARTBEAT") {
    try {
      process.kill(status.lock.pid, "SIGTERM");
    } catch {
      // already dead
    }
  }
  releaseRenderLock(cfg, true);
  return {
    reclaimed: true,
    reason: status.state === "STALE_DEAD_PID"
      ? `Dead PID ${status.lock.pid} (VM restart or crash) for ${status.lock.slug}`
      : `Frozen heartbeat (${Math.round(status.silentMinutes)} min silent) PID ${status.lock.pid} for ${status.lock.slug}`,
    lock: status.lock,
  };
}

// ---------- Preemption Markers (Pause Long-Form cleanly for urgent Shorts) ----------

export function readPreemptFlag(cfg: AutopilotConfig): PreemptFlag | null {
  return readJsonSafe<PreemptFlag>(preemptPathOf(cfg));
}

export function requestPreemptForShorts(cfg: AutopilotConfig, flag: PreemptFlag): void {
  writeJsonAtomic(preemptPathOf(cfg), flag);
}

export function clearPreemptFlag(cfg: AutopilotConfig): void {
  fs.rmSync(preemptPathOf(cfg), { force: true });
  fs.rmSync(`${preemptPathOf(cfg)}.bak`, { force: true });
}

// ---------- Disk-Truth Reconciler (Overrides Stale Worklogs!) ----------

export function listCompletedChunks(outDir: string): string[] {
  const chunkDir = path.join(outDir, "chunks");
  if (!fs.existsSync(chunkDir)) return [];
  return fs
    .readdirSync(chunkDir)
    .filter((f) => /^chunk_\d{4}\.mkv$/.test(f)) // strictly ignores .part incomplete files!
    .sort();
}

export function reconcileJobFromDisk(job: QueueJob, activeLockSlug: string | null): { changed: boolean; from: string; to: string; note?: string } {
  const prev = job.status;
  if (prev === "DROPPED" || prev === "BLOCKED_NEED_OWNER") return { changed: false, from: prev, to: prev };

  const outDir = job.outDir;
  const pubMarker = readJsonSafe<PublishedMarker>(path.join(outDir, "published.marker.json"));
  if (pubMarker && pubMarker.videoId) {
    job.videoId = pubMarker.videoId;
    job.youtubeUrl = pubMarker.youtubeUrl;
    job.status = "PUBLISHED";
    return { changed: prev !== job.status, from: prev, to: job.status, note: `disk marker videoId=${pubMarker.videoId}` };
  }

  const delivery = readJsonSafe<{ readyForDelivery?: boolean }>(path.join(outDir, "delivery.json"));
  if (delivery?.readyForDelivery === true && prev !== "SCHEDULED") {
    job.status = "FINALIZED";
    return { changed: prev !== job.status, from: prev, to: job.status, note: "delivery.json readyForDelivery=true" };
  }

  const cand = readJsonSafe<{ candidate?: string; technicalPassed?: boolean }>(path.join(outDir, "candidate.json"));
  if (cand?.candidate && fs.existsSync(path.join(outDir, cand.candidate)) && prev !== "REVIEWED" && prev !== "FINALIZED" && prev !== "SCHEDULED") {
    job.status = "SEALED";
    return { changed: prev !== job.status, from: prev, to: job.status, note: `candidate ${cand.candidate} on disk` };
  }

  const chunks = listCompletedChunks(outDir);
  if (chunks.length > 0) {
    job.renderChunksDone = chunks.length;
    if (prev === "RENDERING" && activeLockSlug !== job.slug) {
      // Render died (e.g., 2-hour VM restart) — stays RENDERING ready for automatic resume from chunk N!
      return { changed: false, from: prev, to: prev, note: `resumable from ${chunks.length} valid chunk(s)` };
    }
    if (prev === "PLANNED" || prev === "SCRIPTED" || prev === "AUDIO_CHECKED") {
      job.status = "RENDERING";
      return { changed: true, from: prev, to: job.status, note: `found ${chunks.length} chunk(s) on disk` };
    }
  } else if (fs.existsSync(job.storyPath) && prev === "PLANNED") {
    job.status = "SCRIPTED";
    return { changed: true, from: prev, to: job.status, note: "story JSON exists on disk" };
  }

  return { changed: false, from: prev, to: prev };
}

export function reconcileAllFromDisk(state: QueueState, cfg: AutopilotConfig): string[] {
  const lockInfo = inspectRenderLock(cfg);
  const activeSlug = lockInfo.state === "ACTIVE" ? lockInfo.lock.slug : null;
  const changes: string[] = [];
  for (const job of state.jobs) {
    const r = reconcileJobFromDisk(job, activeSlug);
    if (r.changed) {
      job.updatedAt = new Date().toISOString();
      changes.push(`${job.slug}: ${r.from} -> ${r.to} (${r.note ?? "disk"})`);
    }
  }
  return changes;
}

// ---------- Disk Space Check & Safe Post-Publish Janitor ----------

export function getFreeDiskMB(dir: string): number {
  try {
    const out = execFileSync("df", ["-Pm", dir], { encoding: "utf8" });
    const line = out.trim().split("\n")[1] ?? "";
    const parts = line.trim().split(/\s+/);
    const avail = Number(parts[3]);
    return Number.isFinite(avail) ? avail : 999999;
  } catch {
    return 999999;
  }
}

/** Removes heavy temporary render files (chunks/, raw.mkv, *-candidate.mp4) ONLY AFTER published.marker.json confirms upload! */
export function cleanPublishedArtifacts(outDir: string): number {
  if (!fs.existsSync(path.join(outDir, "published.marker.json"))) return 0;
  let removed = 0;
  const chunkDir = path.join(outDir, "chunks");
  if (fs.existsSync(chunkDir)) {
    fs.rmSync(chunkDir, { recursive: true, force: true });
    removed++;
  }
  for (const name of fs.readdirSync(outDir)) {
    if (name === "raw.mkv" || name.endsWith("-candidate.mp4") || name.endsWith(".part") || name === "sound.wav") {
      fs.rmSync(path.join(outDir, name), { force: true });
      removed++;
    }
  }
  return removed;
}
