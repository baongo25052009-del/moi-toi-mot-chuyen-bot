#!/usr/bin/env tsx
// Self-QA tool for Mỗi Tối Một Chuyện v24:
// 1. Extracts frames every 0.5s (fps=2) into a single high-resolution contact sheet (<slug>-qa-sheet.png)
// 2. Runs FFmpeg motion, sharpness, audio loudness (EBU R128), and audio/video sync diagnostics
// 3. Evaluates all Floor & Stretch gates from scripts/qa/gates.ts
// 4. Computes an objective 1–10 scorecard across Hình / Động / Âm / Nhịp / Hook and flags any score < 8.
//
// Usage:
//   npx tsx scripts/qa/self-check.ts out/<slug>/<slug>-candidate.mp4 [--strict-score]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ff, ffmpegPath } from "./ff";
import { evaluate, report, verdict, type BoardFacts, type Facts } from "./gates";
import { measureAudio, measureVideo } from "./metrics";

type ScoreBreakdown = {
  hinh: number;
  dong: number;
  am: number;
  nhip: number;
  hook: number;
  overall: number;
  below8: string[];
  notes: string[];
};

const clampScore = (v: number) => Math.max(1, Math.min(10, Math.round(v * 10) / 10));

function readStreamDurations(mp4Path: string): { videoSec: number; audioSec: number; driftSec: number } {
  try {
    const out = execFileSync(
      process.env.BEAN_FFPROBE ?? "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,duration",
        "-of",
        "json",
        mp4Path,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const parsed = JSON.parse(out) as { streams?: Array<{ codec_type?: string; duration?: string }> };
    const v = Number(parsed.streams?.find((s) => s.codec_type === "video")?.duration ?? 0);
    const a = Number(parsed.streams?.find((s) => s.codec_type === "audio")?.duration ?? 0);
    return { videoSec: v, audioSec: a, driftSec: Math.abs(v - a) };
  } catch {
    return { videoSec: 0, audioSec: 0, driftSec: 0 };
  }
}

async function extractHalfSecondContactSheet(mp4Path: string, durationSec: number, outSheetPath: string): Promise<number> {
  const expectedTiles = Math.max(4, Math.ceil(durationSec * 2));
  const cols = expectedTiles <= 36 ? 6 : 8;
  const rows = Math.ceil(expectedTiles / cols);
  const tileW = cols === 6 ? 216 : 180;
  const tileH = cols === 6 ? 384 : 320;

  // Draw crisp 0.5s grid (prefer drawtext timestamp if available, fall back to clean tile without drawtext)
  const filterWithTime = `fps=2,scale=${tileW}:${tileH}:flags=lanczos,drawbox=x=4:y=4:w=74:h=24:color=black@0.72:t=fill,drawtext=text='%{pts\\:hms}':x=8:y=9:fontsize=14:fontcolor=white,tile=${cols}x${rows}:padding=4:margin=4:color=0x111318`;
  const filterPlain = `fps=2,scale=${tileW}:${tileH}:flags=lanczos,tile=${cols}x${rows}:padding=4:margin=4:color=0x111318`;

  try {
    await ff(["-y", "-v", "error", "-i", mp4Path, "-vf", filterWithTime, "-frames:v", "1", outSheetPath]);
  } catch {
    await ff(["-y", "-v", "error", "-i", mp4Path, "-vf", filterPlain, "-frames:v", "1", outSheetPath]);
  }
  return expectedTiles;
}

function scoreVideo(facts: Facts, avSyncDriftSec: number, hasCaptions: boolean): ScoreBreakdown {
  const v = facts.video!;
  const a = facts.audio!;
  const b = facts.board;
  const notes: string[] = [];

  // 1. Hình (Visuals): sharpness, detail, color richness, world framing, lighting & shadows, safe captions
  let hinh = 9.0;
  if (v.softFrames > 0) {
    hinh -= Math.min(3.5, v.softFrames * 0.6);
    notes.push(`Hình: có ${v.softFrames} khung bị mềm/mờ.`);
  }
  if (v.detail < 2.2) {
    hinh -= 1.2;
    notes.push(`Hình: mật độ chi tiết thấp (${v.detail}% < 2.2%).`);
  } else if (v.detail >= 3.2) {
    hinh += 0.4;
  }
  if (v.colorfulness < 35) {
    hinh -= 0.8;
    notes.push(`Hình: bảng màu hơi nhạt (colorfulness=${v.colorfulness}).`);
  } else if (v.colorfulness >= 55) {
    hinh += 0.3;
  }
  if (b) {
    if (b.beanCutFrames > 0) {
      hinh -= 2.0;
      notes.push(`Hình: ${b.beanCutFrames} khung nhân vật bị cắt mép.`);
    }
    if (b.lightless.length > 0 || b.shadowless.length > 0) {
      hinh -= 1.5;
      notes.push(`Hình: thiếu nguồn sáng (${b.lightless.length}) hoặc thiếu bóng (${b.shadowless.length}).`);
    }
    if (b.places >= 3) hinh += 0.3;
  }
  if (hasCaptions) hinh += 0.2;

  // 2. Động (Motion): zero dead seconds/windows, healthy median change & frame-to-frame flow, low still %
  let dong = 9.0;
  if (v.deadSeconds.length > 0) {
    dong -= Math.min(4.0, v.deadSeconds.length * 1.5);
    notes.push(`Động: có ${v.deadSeconds.length} giây tĩnh (<1% biến thiên).`);
  }
  if (v.deadWindows > 0) {
    dong -= Math.min(3.0, v.deadWindows * 0.8);
    notes.push(`Động: có ${v.deadWindows} cửa sổ 1s dưới 1% chuyển động.`);
  }
  if (v.medianChange < 10) {
    dong -= 2.0;
    notes.push(`Động: median change thấp (${v.medianChange}% < 10%).`);
  } else if (v.medianChange >= 15) {
    dong += 0.5;
  }
  if (v.flowMedian < 1.5) {
    dong -= 1.0;
    notes.push(`Động: chuyển động giữa các cắt hơi chậm (flow=${v.flowMedian}%).`);
  } else if (v.flowMedian >= 2.5) {
    dong += 0.3;
  }
  if (v.stillPct > 2.5) {
    dong -= 1.2;
    notes.push(`Động: tỷ lệ khung đóng băng cao (${v.stillPct}%).`);
  }

  // 3. Âm (Audio): -14 LUFS target, true peak <= -1.5 dBTP, cinematic LRA 4.0..12.0 LU, stereo width, zero A/V drift
  let am = 9.2;
  const lufsErr = Math.abs(a.integrated - -14);
  if (lufsErr > 0.4) {
    am -= Math.min(3.0, lufsErr * 1.5);
    notes.push(`Âm: độ ồn tích hợp lệch chuẩn -14 LUFS (${a.integrated} LUFS).`);
  } else if (lufsErr <= 0.2) {
    am += 0.4;
  }
  if (a.truePeak > -1.5) {
    am -= 2.0;
    notes.push(`Âm: True Peak vượt -1.5 dBTP (${a.truePeak} dBTP).`);
  }
  if (a.range < 4.0) {
    am -= 1.6;
    notes.push(`Âm: LRA quá phẳng (${a.range} LU < 4.0 LU — thiếu tương phản động trước cao trào).`);
  } else if (a.range > 12.0) {
    am -= 1.2;
    notes.push(`Âm: LRA quá rộng (${a.range} LU > 12.0 LU).`);
  }
  if (avSyncDriftSec > 0.25) {
    am -= 1.5;
    notes.push(`Âm: lệch thời lượng hình-tiếng ${avSyncDriftSec.toFixed(2)}s.`);
  }
  if (a.momentaryP5 >= -22) am += 0.2;

  // 4. Nhịp (Pacing): Shorts full-story sweet spot 45–60s, hard cuts/min, longest hold <= 2.5s, beats per shot
  let nhip = 8.8;
  if (v.duration >= 45 && v.duration <= 60) {
    nhip += 0.6;
  } else if (v.duration < 44.5) {
    nhip -= 1.6;
    notes.push(`Nhịp: video Shorts quá ngắn (${v.duration}s < 45s — dễ bị cụt, thiếu diễn biến rõ ràng).`);
  } else if (v.duration > 65) {
    nhip -= 1.0;
    notes.push(`Nhịp: video Shorts vượt 65s (${v.duration}s).`);
  }
  if (b) {
    if (b.longestHold > 3.2) {
      nhip -= 1.2;
      notes.push(`Nhịp: có đoạn giữ khung không đổi beat/góc quá lâu (${b.longestHold}s).`);
    } else if (b.longestHold <= 2.5) {
      nhip += 0.4;
    }
    if (b.beatsPerShot >= 1.0) nhip += 0.2;
    if (b.shots >= 9) nhip += 0.2;
  }

  // 5. Hook (0-2s): motion in s0 & s1, zero hook problems, fast first spoken word
  let hook = 9.0;
  if (v.hook[0] < 1.5 || v.hook[1] < 1.5) {
    hook -= 2.5;
    notes.push(`Hook: 2 giây đầu chuyển động yếu (s0=${v.hook[0]}%, s1=${v.hook[1]}%).`);
  } else if (v.hook[0] >= 8 && v.hook[1] >= 8) {
    hook += 0.6;
  }
  if (b) {
    if (b.hookProblems.length > 0) {
      hook -= Math.min(3.5, b.hookProblems.length * 1.5);
      notes.push(`Hook: vi phạm quy tắc mở đầu (${b.hookProblems.join("; ")}).`);
    }
    if (b.hookFirstWord <= 0.35) hook += 0.3;
  }

  const res: ScoreBreakdown = {
    hinh: clampScore(hinh),
    dong: clampScore(dong),
    am: clampScore(am),
    nhip: clampScore(nhip),
    hook: clampScore(hook),
    overall: 0,
    below8: [],
    notes,
  };
  res.overall = clampScore((res.hinh + res.dong + res.am + res.nhip + res.hook) / 5);
  const labels: Array<[string, number]> = [
    ["Hình", res.hinh],
    ["Động", res.dong],
    ["Âm", res.am],
    ["Nhịp", res.nhip],
    ["Hook", res.hook],
  ];
  res.below8 = labels.filter(([, score]) => score < 8).map(([name, score]) => `${name} (${score}/10)`);
  return res;
}

async function main() {
  const args = process.argv.slice(2);
  const mp4Arg = args.find((a) => !a.startsWith("--"));
  const strictScore = args.includes("--strict-score");
  if (!mp4Arg) {
    console.error("usage: npx tsx scripts/qa/self-check.ts out/<slug>/<slug>-candidate.mp4 [--strict-score]");
    process.exit(1);
  }
  const mp4Path = path.resolve(mp4Arg);
  if (!fs.existsSync(mp4Path)) {
    throw new Error(`MP4 not found: ${mp4Path}`);
  }
  const outDir = path.dirname(mp4Path);
  const slug = path.basename(mp4Path).replace(/-candidate\.mp4$|\.mp4$/i, "");
  const sheetPath = path.join(outDir, `${slug}-qa-sheet.png`);
  const reportPath = path.join(outDir, `${slug}-qa-report.json`);

  console.log(`\n🔎 SELF-QA v24: ${path.relative(process.cwd(), mp4Path)} (ffmpeg: ${path.basename(ffmpegPath())})`);

  const [video, audio] = await Promise.all([measureVideo(mp4Path), measureAudio(mp4Path)]);
  const sync = readStreamDurations(mp4Path);
  const boardPath = path.join(outDir, "board.json");
  const timelinePath = path.join(outDir, "timeline.json");
  const board = fs.existsSync(boardPath) ? (JSON.parse(fs.readFileSync(boardPath, "utf8")) as BoardFacts) : undefined;
  const timeline = fs.existsSync(timelinePath) ? (JSON.parse(fs.readFileSync(timelinePath, "utf8")) as { story?: { burnCaptions?: boolean; voice?: string } }) : undefined;

  const tiles = await extractHalfSecondContactSheet(mp4Path, video.duration, sheetPath);
  const facts: Facts = { video, audio, board };
  const gateResults = evaluate(facts).filter((r) => r.value !== undefined);
  const gateVerdict = verdict(gateResults);
  const scores = scoreVideo(facts, sync.driftSec, Boolean(timeline?.story?.burnCaptions));

  console.log(`🖼️ Đã trích bảng kiểm khung mỗi 0.5s (${tiles} khung) -> ${path.relative(process.cwd(), sheetPath)}`);
  console.log(`⏱️ Thời lượng: video=${sync.videoSec ? sync.videoSec.toFixed(2) : video.duration}s | audio=${sync.audioSec ? sync.audioSec.toFixed(2) : "?"}s | lệch=${sync.driftSec.toFixed(3)}s`);
  console.log(`🎙️ Giọng đọc: ${timeline?.story?.voice ?? "Ngọc Huyền"} | Phụ đề burn-in: ${timeline?.story?.burnCaptions ? "BẬT" : "TẮT"}`);
  console.log(report(gateResults));
  console.log("\n📊 CHẤM ĐIỂM TỰ ĐỘNG (1–10):");
  console.log(`   • Hình (Visuals): ${scores.hinh}/10`);
  console.log(`   • Động (Motion):  ${scores.dong}/10`);
  console.log(`   • Âm (Audio):     ${scores.am}/10`);
  console.log(`   • Nhịp (Pacing):  ${scores.nhip}/10`);
  console.log(`   • Hook (0–2s):    ${scores.hook}/10`);
  console.log(`   ⇒ TỔNG QUAN:      ${scores.overall}/10 ${scores.below8.length === 0 ? "✅ TẤT CẢ >= 8/10" : `⚠️ CẦN SỬA: ${scores.below8.join(", ")}`}`);
  if (scores.notes.length > 0) {
    console.log("   Ghi chú:");
    for (const n of scores.notes) console.log(`     - ${n}`);
  }

  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        slug,
        mp4: path.basename(mp4Path),
        qaSheet: path.basename(sheetPath),
        tiles,
        sync,
        video,
        audio,
        board,
        floorFailed: gateVerdict.floorFailed.map((f) => f.gate.id),
        stretchMet: `${gateVerdict.stretchMet.length}/${gateVerdict.stretchTotal}`,
        scores,
        checkedAt: new Date().toISOString(),
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  if (gateVerdict.floorFailed.length > 0) {
    process.exit(2);
  }
  if (strictScore && scores.below8.length > 0) {
    process.exit(3);
  }
}

main().catch((err) => {
  console.error("❌ SELF-QA FAILED:", err);
  process.exit(1);
});
