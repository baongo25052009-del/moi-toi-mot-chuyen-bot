// Beanmen Autopilot v13 — Automated Sound Guard, Strict 6-Gate Autopublish Checker,
// and Silent-by-Default Reporter (ONLY reports PUBLISHED or NEED_OWNER — zero spam!).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { StorySchema, type Story } from "../../src/schema";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import type { AlertLedger, AutopilotConfig, CopyrightClearance, OwnerNotification, PublishedMarker } from "./types";

// ---------- 1) Automated Sound Guard (Blocks game-show/cartoon SFX in late-night stories!) ----------

export const NIGHT_MOODY_BLACKLIST_SFX = new Set([
  "ding", "shimmer", "success", "fail", "boing", "squeak", "blip", "pop", "slide", "magic", "sparkle", "chime", "zap",
]);
export const NIGHT_MOODY_TRAP_FX = new Set(["question", "stars", "confetti", "exclaim", "zzz", "glow"]);
export const LATE_NIGHT_STORY_RE = /(đêm|khuya|nửa đêm|tầng 13|mất ngủ|người chết|người đã khuất|(?<![\p{L}])con ma\b|(?<![\p{L}])bóng ma\b|kinh dị|truyện đêm|mất trí nhớ|lặng người|tâm sự)/iu;

export type SoundAuditResult = {
  passed: boolean;
  isLateNightMood: boolean;
  errors: string[];
  warnings: string[];
};

export function auditStoryAudio(story: Story): SoundAuditResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const allText = `${story.title} ${story.shots.map((s) => s.say).join(" ")}`;
  const isLateNightMood =
    story.music === "sad" ||
    story.music === "mystery" ||
    story.music === "none" ||
    LATE_NIGHT_STORY_RE.test(allText) ||
    story.shots.some((s) => s.light === "horror_moon" || s.light === "night" || s.light === "noir_detective");

  story.shots.forEach((shot, idx) => {
    const usedSfx = [...shot.sfx, ...shot.beats.map((b) => b.sfx).filter(Boolean) as string[]];
    if (isLateNightMood) {
      for (const sfx of usedSfx) {
        if (NIGHT_MOODY_BLACKLIST_SFX.has(sfx)) {
          errors.push(`Shot ${idx}: CẤM SFX lạc tông "${sfx}" trong video đêm khuya/tâm sự! (Hãy thay bằng foley đời thực hoặc file acoustic riêng).`);
        }
      }
      for (const fx of shot.fx) {
        if (NIGHT_MOODY_TRAP_FX.has(fx)) {
          errors.push(`Shot ${idx}: Bẫy AUTO_FX_SFX — fx "${fx}" sẽ tự bơm tiếng hoạt hình/chuông game trong timeline.ts!`);
        }
      }
      if (shot.insert?.type === "counter") {
        errors.push(`Shot ${idx}: insert.type="counter" sẽ tự chèn tiếng "ding" đố vui trong timeline.ts!`);
      }
      for (const b of shot.beats) {
        if (!b.sfx && !b.pose && b.expression) {
          warnings.push(`Shot ${idx} @ "${b.at}": beat chỉ đổi expression "${b.expression}" không có pose/sfx -> timeline.ts sẽ tự chèn "pop"/"blip"!`);
        }
      }
    }
    if (/gõ cửa/i.test(shot.say) && usedSfx.includes("thud") && !usedSfx.includes("knock")) {
      errors.push(`Shot ${idx}: Lời nói "gõ cửa" nhưng dùng SFX "thud" (vật rơi bịch) -> phải đổi sang "knock"!`);
    }
    if (/(cửa.*mở|mở cửa)/i.test(shot.say) && !usedSfx.includes("door") && !usedSfx.includes("creak")) {
      warnings.push(`Shot ${idx}: Có hành động mở cửa nhưng thiếu SFX "door" hoặc "creak".`);
    }
  });

  if (isLateNightMood && story.music === "upbeat") {
    errors.push(`music="upbeat" (118 BPM trống đầy) hoàn toàn lạc tông với video đêm khuya/tâm sự!`);
  }
  if (isLateNightMood && story.noTransitionSfx !== true) {
    warnings.push(`Khuyên bật "noTransitionSfx": true cho truyện đêm khuya để tắt tiếng vút whip/swoosh chuyển cảnh.`);
  }

  return { passed: errors.length === 0, isLateNightMood, errors, warnings };
}

// ---------- 2) Strict 6-Gate Autopublish Blocker (NEVER publish a bad video!) ----------

export type PublishGateCheck = {
  eligible: boolean;
  alreadyPublished: boolean;
  reasons: string[];
  metrics: {
    motionMedian?: number;
    deadSeconds?: number;
    lufs?: number;
    truePeak?: number;
    lra?: number;
  };
};

type GateJson = {
  technicalPassed?: boolean;
  results?: Array<{ id: string; value?: number; floor?: string }>;
  facts?: {
    video?: { medianChange?: number; deadSeconds?: number[] };
    audio?: { integrated?: number; truePeak?: number; range?: number };
  };
};

type DeliveryJson = {
  readyForDelivery?: boolean;
  file?: string;
  proof?: { candidateSha256?: string };
  review?: { watchedFullVideo?: boolean; listenedFullAudio?: boolean; checks?: Array<{ passed?: boolean }> };
};

export function checkPublishEligibility(
  outDir: string,
  storyPath: string,
  opts: { preUploadOnly?: boolean } = {},
): PublishGateCheck {
  const reasons: string[] = [];
  const metrics: PublishGateCheck["metrics"] = {};

  // Gate 0: Anti-duplicate idempotency check
  const pubMarker = readJsonSafe<PublishedMarker>(path.join(outDir, "published.marker.json"));
  if (pubMarker?.videoId) {
    return {
      eligible: false,
      alreadyPublished: true,
      reasons: [`Video đã được đăng trước đó (video_id=${pubMarker.videoId}) — chặn đăng trùng!`],
      metrics,
    };
  }

  // Gate 1: delivery.json from genuine `npm run finalize` + matching final MP4
  const delivery = readJsonSafe<DeliveryJson>(path.join(outDir, "delivery.json"));
  if (!delivery || delivery.readyForDelivery !== true || !delivery.file) {
    reasons.push("GATE 1 FAIL: Thiếu out/<slug>/delivery.json (readyForDelivery: true) từ `npm run finalize`.");
  } else {
    const finalMp4 = path.join(outDir, delivery.file);
    if (!fs.existsSync(finalMp4)) {
      reasons.push(`GATE 1 FAIL: Không thấy file MP4 cuối cùng: ${delivery.file}`);
    } else if (delivery.proof?.candidateSha256) {
      const sha = crypto.createHash("sha256").update(fs.readFileSync(finalMp4)).digest("hex");
      if (sha !== delivery.proof.candidateSha256) {
        reasons.push("GATE 1 FAIL: SHA256 của file MP4 cuối không khớp delivery.json (file bị sửa sau khi duyệt!).");
      }
    }
    // Gate 2: Real eye + ear inspection recorded in review
    if (delivery.review?.watchedFullVideo !== true || delivery.review?.listenedFullAudio !== true) {
      reasons.push("GATE 2 FAIL: Review chưa xác nhận đã soi mắt đủ khung hình (watchedFullVideo) & nghe đủ âm thanh (listenedFullAudio).");
    }
    if (delivery.review?.checks?.some((c) => c.passed !== true)) {
      reasons.push("GATE 2 FAIL: Còn câu/shot trong review.checks chưa đạt passed=true.");
    }
  }

  // Gate 3: Technical quality gates (motion >= 10%, deadSeconds == 0, sound -14 LUFS, peak <= -1.5 dBTP)
  const gate = readJsonSafe<GateJson>(path.join(outDir, "gate.json"));
  if (!gate || gate.technicalPassed !== true) {
    reasons.push("GATE 3 FAIL: gate.json không tồn tại hoặc technicalPassed !== true.");
  } else {
    const findVal = (id: string) => gate.results?.find((r) => r.id === id)?.value;
    const motionMedian = findVal("motion.median") ?? gate.facts?.video?.medianChange;
    const deadSecs = findVal("motion.dead") ?? gate.facts?.video?.deadSeconds?.length;
    const lufs = findVal("sound.lufs") ?? gate.facts?.audio?.integrated;
    const peak = findVal("sound.peak") ?? gate.facts?.audio?.truePeak;
    const lra = findVal("sound.lra") ?? gate.facts?.audio?.range;
    Object.assign(metrics, { motionMedian, deadSeconds: deadSecs, lufs, truePeak: peak, lra });

    if (motionMedian === undefined || motionMedian < 10) {
      reasons.push(`GATE 3 FAIL: motion.median = ${motionMedian ?? "N/A"}% (< 10% sàn tối thiểu!).`);
    }
    if (deadSecs !== undefined && deadSecs > 0) {
      reasons.push(`GATE 3 FAIL: Có ${deadSecs} giây chết (deadSeconds > 0).`);
    }
    if (lufs === undefined || Math.abs(lufs - -14) > 0.4) {
      reasons.push(`GATE 3 FAIL: Âm lượng tổng ${lufs ?? "N/A"} LUFS lệch khỏi chuẩn -14.0 ± 0.4 LUFS.`);
    }
    if (peak === undefined || peak > -1.5) {
      reasons.push(`GATE 3 FAIL: True peak ${peak ?? "N/A"} dBTP vượt trần -1.5 dBTP (nguy cơ rè tiếng!).`);
    }
  }

  // Gate 4: Automated Story Sound Blacklist Audit
  if (!fs.existsSync(storyPath)) {
    reasons.push(`GATE 4 FAIL: Không tìm thấy file kịch bản ${storyPath}`);
  } else {
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(storyPath, "utf8")));
    const sa = auditStoryAudio(story);
    if (!sa.passed) {
      reasons.push(...sa.errors.map((e) => `GATE 4 FAIL [SOUND]: ${e}`));
    }
  }

  // Gate 5: Copyright & Content ID Clearance Marker (checked before going public/scheduled; skipped only during initial private upload to run YouTube Checks)
  if (!opts.preUploadOnly) {
    const clearance = readJsonSafe<CopyrightClearance>(path.join(outDir, "copyright.cleared.json"));
    if (!clearance || clearance.contentIdClean !== true || clearance.allTracksLicensed !== true) {
      reasons.push("GATE 5 FAIL: Thiếu out/<slug>/copyright.cleared.json xác nhận bản quyền sạch & đã qua kiểm tra Content ID (contentIdClean=true).");
    }
  }

  return { eligible: reasons.length === 0, alreadyPublished: false, reasons, metrics };
}

// ---------- 3) Silent-by-Default Reporter (ONLY PUBLISHED or NEED_OWNER, with 24h dedup!) ----------

export function emitOwnerNotification(
  cfg: AutopilotConfig,
  payload: Omit<OwnerNotification, "id" | "createdAt">,
  now: Date = new Date(),
): { emitted: boolean; filePath?: string; suppressedReason?: string } {
  const ledgerPath = path.join(cfg.stateDir, "alerts_sent.json");
  const ledger: AlertLedger = readJsonSafe<AlertLedger>(ledgerPath) ?? { sent: {} };

  const prevIso = ledger.sent[payload.dedupKey];
  if (prevIso) {
    const hoursSince = (now.getTime() - Date.parse(prevIso)) / 3600000;
    if (payload.kind === "PUBLISHED") {
      return { emitted: false, suppressedReason: `already notified PUBLISHED for ${payload.dedupKey}` };
    }
    if (hoursSince < cfg.alertCooldownHours) {
      return { emitted: false, suppressedReason: `cooldown active (${hoursSince.toFixed(1)}h / ${cfg.alertCooldownHours}h)` };
    }
  }

  const outboxDir = path.join(cfg.stateDir, "outbox");
  fs.mkdirSync(outboxDir, { recursive: true });
  const id = `${payload.kind.toLowerCase()}_${now.toISOString().replace(/[:.]/g, "-")}_${Math.random().toString(36).slice(2, 6)}`;
  const note: OwnerNotification = { ...payload, id, createdAt: now.toISOString() };
  const filePath = path.join(outboxDir, `${id}.json`);
  writeJsonAtomic(filePath, note);

  ledger.sent[payload.dedupKey] = now.toISOString();
  writeJsonAtomic(ledgerPath, ledger);
  return { emitted: true, filePath };
}

// ---------- 4) Direct CLI Entrypoint (`npx tsx scripts/autopilot/sound-and-publish-gate.ts sound-audit <story.json>`) ----------

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const [cmd, storyFile] = process.argv.slice(2);
  if (cmd === "sound-audit" && storyFile) {
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(path.resolve(storyFile), "utf8")));
    const res = auditStoryAudio(story);
    console.log(`\n🎧 SOUND AUDIT — "${story.title}" (Đêm khuya/tâm sự: ${res.isLateNightMood ? "CÓ" : "KHÔNG"})`);
    if (res.errors.length === 0) console.log("✅ 0 lỗi âm thanh lạc tông / bảng đen!");
    for (const e of res.errors) console.log(`❌ ${e}`);
    for (const w of res.warnings) console.log(`⚠️  ${w}`);
    if (!res.passed) process.exit(2);
  } else {
    console.error("Usage: npx tsx scripts/autopilot/sound-and-publish-gate.ts sound-audit <story.json>");
    process.exit(1);
  }
}
