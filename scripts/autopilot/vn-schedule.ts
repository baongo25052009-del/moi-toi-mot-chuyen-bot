// Beanmen Autopilot v13 — Vietnam Golden-Hour Scheduler (Asia/Ho_Chi_Minh, UTC+7)
// Guarantees optimal Vietnamese audience upload times and zero same-evening cannibalization
// between Shorts and Long-Form episodes.

import type { AutopilotConfig, Lane, QueueJob } from "./types";

const VN_OFFSET_MS = 7 * 3600 * 1000; // Asia/Ho_Chi_Minh is fixed UTC+7 (no DST)
const DAY_MS = 24 * 3600 * 1000;

export type VnDateParts = {
  year: number;
  month: number; // 1..12
  day: number;   // 1..31
  hour: number;
  minute: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  dateKey: string;   // YYYY-MM-DD in VN time
};

/** Converts any UTC Date to Vietnam local date parts (UTC+7). */
export function toVnParts(utcDate: Date): VnDateParts {
  const shifted = new Date(utcDate.getTime() + VN_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const dayOfWeek = shifted.getUTCDay();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfWeek,
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
  };
}

/** Builds both VN ISO (+07:00) and UTC ISO strings from VN wall-clock date/time. */
export function makeVnSlot(year: number, month: number, day: number, hour: number, minute = 0): {
  vnIso: string;
  utcIso: string;
  utcMs: number;
  dateKey: string;
} {
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateKey = `${year}-${pad(month)}-${pad(day)}`;
  const vnIso = `${dateKey}T${pad(hour)}:${pad(minute)}:00+07:00`;
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0) - VN_OFFSET_MS;
  return { vnIso, utcIso: new Date(utcMs).toISOString(), utcMs, dateKey };
}

/**
 * Picks the next open Vietnam Golden-Hour publish slot for a lane:
 * - Long-form (16:9, < 10 min): 20:00 Asia/Ho_Chi_Minh on Wed (3) & Sat (6) — peak evening storytelling window!
 * - Shorts (9:16): 21:00 Asia/Ho_Chi_Minh daily (bedtime Shorts surge) — AUTOMATICALLY shifts to 11:45 AM VN
 *   on days that already have a Long-Form scheduled so both videos never cannibalize impressions!
 * - Always leaves >= leadHours (default 3h) before publishAt so YouTube finishes HD + Content ID checks!
 */
export function pickNextGoldenSlot(
  lane: Lane,
  existingJobs: QueueJob[],
  cfg: AutopilotConfig,
  now: Date = new Date(),
  leadHours = 3,
): { vnIso: string; utcIso: string; dateKey: string } {
  const minUtcMs = now.getTime() + leadHours * 3600 * 1000;
  const takenSameLane = new Set(
    existingJobs
      .filter((j) => j.lane === lane && j.scheduledAtVN && j.status !== "DROPPED")
      .map((j) => j.scheduledAtVN!.slice(0, 10)),
  );
  const takenLongformDays = new Set(
    existingJobs
      .filter((j) => j.lane === "longform" && j.scheduledAtVN && j.status !== "DROPPED")
      .map((j) => j.scheduledAtVN!.slice(0, 10)),
  );

  const startParts = toVnParts(now);
  for (let offsetDays = 0; offsetDays < 120; offsetDays++) {
    const probe = new Date(Date.UTC(startParts.year, startParts.month - 1, startParts.day + offsetDays, 12, 0, 0) - VN_OFFSET_MS);
    const p = toVnParts(probe);

    if (lane === "longform") {
      if (!cfg.longformDaysOfWeekVN.includes(p.dayOfWeek)) continue;
      if (takenSameLane.has(p.dateKey)) continue;
      const slot = makeVnSlot(p.year, p.month, p.day, cfg.longformHourVN, 0);
      if (slot.utcMs < minUtcMs) continue;
      return { vnIso: slot.vnIso, utcIso: slot.utcIso, dateKey: slot.dateKey };
    }

    // Lane: shorts
    if (takenSameLane.has(p.dateKey)) continue;
    const isLongformDay = cfg.longformDaysOfWeekVN.includes(p.dayOfWeek) || takenLongformDays.has(p.dateKey);
    const hour = isLongformDay ? cfg.shortsAltHourVN : cfg.shortsMainHourVN;
    const minute = isLongformDay ? cfg.shortsAltMinuteVN : 0;
    const slot = makeVnSlot(p.year, p.month, p.day, hour, minute);
    if (slot.utcMs < minUtcMs) continue;
    return { vnIso: slot.vnIso, utcIso: slot.utcIso, dateKey: slot.dateKey };
  }
  throw new Error(`Could not find an open VN golden slot for lane=${lane} within 120 days`);
}

/** Counts how many ready/scheduled/in-pipeline buffer days remain for a lane. */
export function computeBufferCoverage(
  lane: Lane,
  jobs: QueueJob[],
  cfg: AutopilotConfig,
  now: Date = new Date(),
): {
  readyCount: number;    // FINALIZED + SCHEDULED (future)
  pipelineCount: number; // PLANNED .. REVIEWED (in production)
  targetItems: number;   // items required for 14-day buffer
  readyDays: number;     // estimated runway covered by ready/scheduled items
  deficitItems: number;  // how many new items must be enqueued immediately
} {
  const nowMs = now.getTime();
  const isFutureScheduled = (j: QueueJob) =>
    j.status === "SCHEDULED" && (!j.scheduledAtUTC || Date.parse(j.scheduledAtUTC) > nowMs);
  const readyCount = jobs.filter(
    (j) => j.lane === lane && (j.status === "FINALIZED" || isFutureScheduled(j)),
  ).length;
  const pipelineCount = jobs.filter(
    (j) =>
      j.lane === lane &&
      ["PLANNED", "SCRIPTED", "AUDIO_CHECKED", "RENDERING", "PAUSED_FOR_SHORTS", "SEALED", "REVIEWED"].includes(j.status),
  ).length;

  const itemsPerWeek = lane === "shorts" ? cfg.shortsPerDay * 7 : cfg.longformDaysOfWeekVN.length;
  const targetItems = Math.ceil((cfg.bufferTargetDays / 7) * itemsPerWeek);
  const daysPerItem = 7 / Math.max(1, itemsPerWeek);
  const readyDays = Math.round(readyCount * daysPerItem * 10) / 10;
  const deficitItems = Math.max(0, targetItems - (readyCount + pipelineCount));
  return { readyCount, pipelineCount, targetItems, readyDays, deficitItems };
}

/** Generates a 14-day Vietnam Golden-Hour calendar preview for documentation and CLI display. */
export function preview14DayCalendar(cfg: AutopilotConfig, now: Date = new Date()): Array<{
  dateKey: string;
  weekdayVN: string;
  shortsSlot: string;
  longformSlot: string | null;
}> {
  const names = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const start = toVnParts(now);
  const out = [];
  for (let d = 0; d < 14; d++) {
    const probe = new Date(Date.UTC(start.year, start.month - 1, start.day + d, 12, 0, 0) - VN_OFFSET_MS);
    const p = toVnParts(probe);
    const isLong = cfg.longformDaysOfWeekVN.includes(p.dayOfWeek);
    const pad = (n: number) => String(n).padStart(2, "0");
    out.push({
      dateKey: p.dateKey,
      weekdayVN: names[p.dayOfWeek],
      shortsSlot: isLong
        ? `${pad(cfg.shortsAltHourVN)}:${pad(cfg.shortsAltMinuteVN)} (tránh đụng video dài tối)`
        : `${pad(cfg.shortsMainHourVN)}:00 (đỉnh đêm khuya)`,
      longformSlot: isLong ? `${pad(cfg.longformHourVN)}:00 (giờ vàng truyện dài)` : null,
    });
  }
  return out;
}

export { DAY_MS };
