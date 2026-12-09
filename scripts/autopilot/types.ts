// Beanmen Autopilot v13 — Core Types for 24/7 Autonomous 2-Lane YouTube Production ("Mỗi Tối Một Chuyện")

export type Lane = "shorts" | "longform";

export type JobStatus =
  | "PLANNED"
  | "SCRIPTED"
  | "AUDIO_CHECKED"
  | "RENDERING"
  | "PAUSED_FOR_SHORTS"
  | "SEALED"
  | "REVIEWED"
  | "FINALIZED"
  | "SCHEDULED"
  | "PUBLISHED"
  | "DROPPED"
  | "BLOCKED_NEED_OWNER";

export type QueueJob = {
  slug: string;
  lane: Lane;
  title: string;
  episodeId?: string;
  storyPath: string;
  actionsPath: string;
  outDir: string;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  scheduledAtVN?: string;   // e.g. "2026-12-05T20:00:00+07:00"
  scheduledAtUTC?: string;  // ISO UTC string for YouTube publishAt
  videoId?: string;
  youtubeUrl?: string;
  attempts: number;
  nextRetryAt?: string;
  lastError?: string;
  renderStartedAt?: string;
  renderChunksDone?: number;
  renderChunksTotal?: number;
};

export type QueueState = {
  version: 1;
  channel: string;
  timezone: "Asia/Ho_Chi_Minh";
  bufferTargetDays: number; // default 14
  usedEpisodeIds: string[];
  jobs: QueueJob[];
};

export type RenderLock = {
  pid: number;
  startTimeTicks: string; // field 22 of /proc/<pid>/stat — prevents PID-reuse false positives after VM reboot
  slug: string;
  lane: Lane;
  cmd: string;
  startedAt: string;
  heartbeatAt: string;
};

export type PreemptFlag = {
  requestedAt: string;
  reason: string;
  forShortSlug: string;
  pausedLongSlug?: string;
};

export type PublishedMarker = {
  slug: string;
  lane: Lane;
  title: string;
  videoId: string;
  youtubeUrl: string;
  publishedAt: string;
  scheduledAtVN?: string;
  motionMedian?: number;
  lufs?: number;
  truePeak?: number;
};

export type CopyrightClearance = {
  slug: string;
  checkedAt: string;
  unlistedTestVideoId?: string;
  contentIdClean: boolean; // must be true ("No issues found")
  allTracksLicensed: boolean;
  ledgerPath?: string;
  notes?: string;
};

export type OwnerNotification = {
  id: string;
  kind: "PUBLISHED" | "NEED_OWNER";
  dedupKey: string;
  createdAt: string;
  headline: string;
  body: string;
  slug?: string;
  videoId?: string;
  youtubeUrl?: string;
};

export type AlertLedger = {
  sent: Record<string, string>; // dedupKey -> lastSentISO
};

export type AutopilotConfig = {
  rootDir: string;
  stateDir: string;
  bufferTargetDays: number;
  shortsPerDay: number;
  longformDaysOfWeekVN: number[]; // 0=Sun..6=Sat -> default [3, 6] (Wed & Sat)
  longformHourVN: number;         // 20 (20:00 Asia/Ho_Chi_Minh)
  shortsMainHourVN: number;       // 21 (21:00 Asia/Ho_Chi_Minh)
  shortsAltHourVN: number;        // 11 (11:45 Asia/Ho_Chi_Minh on longform days)
  shortsAltMinuteVN: number;      // 45
  longformPreemptHours: number;   // preempt longform after 4h if Shorts waiting
  shortsUrgentBufferDays: number; // preempt immediately if Shorts buffer <= 3 days
  staleHeartbeatMinutes: number;  // kill/reclaim lock if silent > 20 min
  maxAttempts: number;            // drop after 3 technical failures
  minFreeDiskMB: number;          // warn/clean below 2048 MB
  alertCooldownHours: number;     // 24h dedup for NEED_OWNER alerts
};

export const DEFAULT_CONFIG = (rootDir: string, stateDir?: string): AutopilotConfig => ({
  rootDir,
  stateDir: stateDir ?? `${rootDir}/state`,
  bufferTargetDays: 14,
  shortsPerDay: 1,
  longformDaysOfWeekVN: [3, 6], // Thứ 4 & Thứ 7 (2 tập dài/tuần = 4 tập cho bộ đệm 14 ngày)
  longformHourVN: 20,           // 20:00 tối giờ Việt Nam (đỉnh xem truyện dài buổi tối)
  shortsMainHourVN: 21,         // 21:00 tối giờ Việt Nam (đỉnh lướt Shorts trước khi ngủ)
  shortsAltHourVN: 11,          // 11:45 trưa giờ Việt Nam vào ngày có video dài (tránh tự cắn view!)
  shortsAltMinuteVN: 45,
  longformPreemptHours: 4,
  shortsUrgentBufferDays: 3,
  staleHeartbeatMinutes: 20,
  maxAttempts: 3,
  minFreeDiskMB: 2048,
  alertCooldownHours: 24,
});
