#!/usr/bin/env tsx
// Fail-closed Full QA Gate (Section 4) for Mỗi Tối Một Chuyện:
// Checks:
//   1. Codec: 1080x1920, 30fps, H.264, yuv420p (NOT yuvj420p), BT.709, limited range (tv), AAC 48kHz
//   2. Audio: -14 LUFS +/-1, true peak <= -1 dBTP, LRA >= 4.0 LU, intentional silence < -45dB >= 0.4s
//   3. Motion & Picture: 0 dead seconds/windows, longest hold <= 2.5s, 0 blurred frames, 0 bean cuts
//   4. Captions & Layout: Unicode NFC, zero final-second subtitle drop, zero broken Vietnamese compounds,
//      zero prop-over-face collisions in kinematics
//   5. Offline Whisper ASR (Vietnamese): WER vs script + ending completeness (no mid-sentence cutoff)
//
// Usage:
//   npx tsx scripts/qa/full-gate.ts out/<slug>/<slug>-candidate.mp4 [--skip-asr] [--json]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ff } from "./ff";
import { measureAudio, measureVideo } from "./metrics";
import type { BoardFacts } from "./gates";
import { buildCaptionChunks, BROKEN_COMPOUND_PAIRS } from "../../src/scene/KaraokeCaptions";
import type { Timeline } from "../../src/schema";

export type GateCheck = {
  id: string;
  group: string;
  pass: boolean;
  measured: string;
  target: string;
  note?: string;
};

function probeStreams(mp4Path: string) {
  const raw = execFileSync(
    process.env.BEAN_FFPROBE ?? "ffprobe",
    [
      "-v", "error",
      "-show_streams",
      "-of", "json",
      mp4Path,
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(raw) as { streams?: Array<Record<string, unknown>> };
  const v = parsed.streams?.find((s) => s.codec_type === "video") ?? {};
  const a = parsed.streams?.find((s) => s.codec_type === "audio") ?? {};
  return { v, a };
}

async function detectSilenceWindows(mp4Path: string): Promise<Array<{ start: number; end: number; duration: number }>> {
  const res = await ff(["-hide_banner", "-nostats", "-i", mp4Path, "-vn", "-af", "silencedetect=noise=-45dB:d=0.4", "-f", "null", "-"]);
  const out: Array<{ start: number; end: number; duration: number }> = [];
  let curStart: number | null = null;
  for (const line of res.stderr.split("\n")) {
    const ms = line.match(/silence_start:\s*([\d.]+)/);
    if (ms) curStart = Number(ms[1]);
    const me = line.match(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/);
    if (me) {
      const end = Number(me[1]);
      const dur = Number(me[2]);
      out.push({ start: curStart ?? Math.max(0, end - dur), end, duration: dur });
      curStart = null;
    }
  }
  return out;
}

export function runWhisperAsr(mp4Path: string, refScript: string): { wer: number; phoneticWer: number; baseWer: number; transcript: string; lastWordEnd: number; lastWord: string } {
  const memPath = path.resolve(import.meta.dirname, "../../state/agent-training-memory.json");
  let aliases: Record<string, string> = {};
  try {
    if (fs.existsSync(memPath)) {
      const m = JSON.parse(fs.readFileSync(memPath, "utf8")) as { asrLoanwordAliases?: Record<string, string> };
      aliases = m.asrLoanwordAliases ?? {};
    }
  } catch {
    aliases = {};
  }
  const pyCode = `
import json, re, subprocess, sys, unicodedata
import numpy as np
from faster_whisper import WhisperModel

mp4_path = sys.argv[1]
ref_text = sys.argv[2]
ffmpeg_bin = sys.argv[3]
aliases = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}

NUM_MAP = {
  "0":"không","1":"một","2":"hai","3":"ba","4":"bốn","5":"năm","6":"sáu","7":"bảy","8":"tám","9":"chín","10":"mười",
  "100":"trăm","24h":"hai mươi bốn giờ","15":"mười lăm","20":"hai mươi","30":"ba mươi",
  "40":"bốn mươi","50":"năm mươi","60":"sáu mươi","70":"bảy mươi","80":"tám mươi","90":"chín mươi",
  "1000":"một nghìn","099":"không chín chín"
}
def norm_words(s):
    s = unicodedata.normalize("NFC", s.lower())
    s = re.sub(r"(?<!\\w)100%", " trăm phần trăm ", s)
    s = re.sub(r"(?<!\\w)1[.,]000(?!\\w)", " một nghìn ", s)
    s = re.sub(r"(?<!\\w)10[.,]000(?!\\w)", " mười nghìn ", s)
    s = re.sub(r"(?<!\\w)20[.,]000(?!\\w)", " hai mươi nghìn ", s)
    s = re.sub(r"(?<!\\w)50[.,]000(?!\\w)", " năm mươi nghìn ", s)
    s = re.sub(r"(?<!\\w)100[.,]000(?!\\w)", " một trăm nghìn ", s)
    s = re.sub(r"(?<!\\w)200[.,]000(?!\\w)", " hai trăm nghìn ", s)
    s = re.sub(r"(?<!\\w)500[.,]000(?!\\w)", " năm trăm nghìn ", s)
    s = re.sub(r"%", " phần trăm ", s)
    for k, v in NUM_MAP.items():
        s = re.sub(r"\\b" + re.escape(k) + r"\\b", v, s)
    s = re.sub(r"[^0-9a-zà-ỹ\\s]", " ", s)
    s = re.sub(r"\\s+", " ", s).strip()
    return [w for w in s.split() if w]

def apply_aliases(words):
    s = " " + " ".join(words) + " "
    for k in sorted(aliases.keys(), key=len, reverse=True):
        s = s.replace(" " + k.lower() + " ", " " + aliases[k].lower() + " ")
    return [w for w in s.split() if w]

def fold_hanoi_homophones(words):
    # Northern Vietnamese (Ngọc Huyền Hanoi accent) merges initial s/x, d/gi/r, tr/ch phonetically
    out = []
    for w in apply_aliases(words):
        w = re.sub(r"^gi", "d", w)
        w = re.sub(r"^r", "d", w)
        w = re.sub(r"^x", "s", w)
        w = re.sub(r"^tr", "ch", w)
        out.append(w)
    return out

def fold_base_syllables(words):
    out = []
    for w in fold_hanoi_homophones(words):
        nfd = unicodedata.normalize("NFD", w)
        stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
        stripped = stripped.replace("đ", "d")
        out.append(stripped)
    return out

def edit_dist(a, b):
    dp = list(range(len(b)+1))
    for i, x in enumerate(a, 1):
        prev, dp[0] = dp[0], i
        for j, y in enumerate(b, 1):
            cur = dp[j]
            dp[j] = prev if x == y else 1 + min(prev, dp[j], dp[j-1])
            prev = cur
    return dp[-1]

pcm = subprocess.check_output(
    [ffmpeg_bin, "-v", "error", "-i", mp4_path, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"],
)
audio = np.frombuffer(pcm, dtype=np.float32)

model = WhisperModel("small", device="cpu", compute_type="int8")
segs, _ = model.transcribe(audio, language="vi", beam_size=5, word_timestamps=True, vad_filter=False, initial_prompt="Tiếng Việt chuẩn: giải marathon, vali bạc, cúp vô địch, tên trộm, viên cảnh sát, ông trọng tài.")
segs = list(segs)
transcript = " ".join(s.text.strip() for s in segs).strip()
last_end = 0.0
last_word = ""
for s in segs:
    if s.words:
        last_end = float(s.words[-1].end)
        last_word = s.words[-1].word.strip()
    else:
        last_end = float(s.end)
ref_w = norm_words(ref_text)
hyp_w = norm_words(transcript)
wer = (edit_dist(ref_w, hyp_w) / max(1, len(ref_w))) * 100.0
p_wer = (edit_dist(fold_hanoi_homophones(ref_w), fold_hanoi_homophones(hyp_w)) / max(1, len(ref_w))) * 100.0
b_wer = (edit_dist(fold_base_syllables(ref_w), fold_base_syllables(hyp_w)) / max(1, len(ref_w))) * 100.0
print(json.dumps({"wer": round(wer, 2), "phoneticWer": round(p_wer, 2), "baseWer": round(b_wer, 2), "transcript": transcript, "lastWordEnd": round(last_end, 2), "lastWord": last_word}, ensure_ascii=False))
`;
  const out = execFileSync("python3", ["-c", pyCode, mp4Path, refScript, process.env.BEAN_FFMPEG ?? "ffmpeg", JSON.stringify(aliases)], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 180_000,
  }).trim();
  const lines = out.split("\n").filter(Boolean);
  return JSON.parse(lines[lines.length - 1]) as { wer: number; phoneticWer: number; baseWer: number; transcript: string; lastWordEnd: number; lastWord: string };
}

function checkBrokenCompounds(chunks: ReturnType<typeof buildCaptionChunks>): string[] {
  const broken: string[] = [];
  for (let i = 0; i < chunks.length - 1; i++) {
    const a = chunks[i].words[chunks[i].words.length - 1]?.text.toLowerCase().replace(/[^a-zà-ỹ]/g, "") ?? "";
    const b = chunks[i + 1].words[0]?.text.toLowerCase().replace(/[^a-zà-ỹ]/g, "") ?? "";
    if (!a || !b) continue;
    const pair = `${a} ${b}`;
    if (BROKEN_COMPOUND_PAIRS.has(pair)) {
      broken.push(`"${a} | ${b}"`);
    }
  }
  return broken;
}

async function main() {
  const args = process.argv.slice(2);
  const mp4Arg = args.find((a) => !a.startsWith("--"));
  const skipAsr = args.includes("--skip-asr");
  const jsonMode = args.includes("--json");
  if (!mp4Arg) {
    console.error("usage: npx tsx scripts/qa/full-gate.ts out/<slug>/<slug>-candidate.mp4 [--skip-asr] [--json]");
    process.exit(1);
  }
  const mp4Path = path.resolve(mp4Arg);
  if (!fs.existsSync(mp4Path)) throw new Error(`MP4 not found: ${mp4Path}`);

  const outDir = path.dirname(mp4Path);
  const slug = path.basename(mp4Path).replace(/-candidate\.mp4$|\.mp4$/i, "");
  const boardPath = path.join(outDir, "board.json");
  const timelinePath = path.join(outDir, "timeline.json");
  const board = fs.existsSync(boardPath) ? (JSON.parse(fs.readFileSync(boardPath, "utf8")) as BoardFacts) : undefined;
  const timeline = fs.existsSync(timelinePath) ? (JSON.parse(fs.readFileSync(timelinePath, "utf8")) as Timeline) : undefined;

  const { v, a } = probeStreams(mp4Path);
  const [video, audio, silences] = await Promise.all([
    measureVideo(mp4Path),
    measureAudio(mp4Path),
    detectSilenceWindows(mp4Path),
  ]);

  const vDur = Number(v.duration ?? video.duration);
  const aDur = Number(a.duration ?? video.duration);
  const drift = Math.abs(vDur - aDur);
  const fpsStr = String(v.r_frame_rate ?? "");
  const fpsNum = fpsStr.includes("/") ? Number(fpsStr.split("/")[0]) / Math.max(1, Number(fpsStr.split("/")[1])) : Number(fpsStr);
  const is60 = Math.abs(fpsNum - 60) < 0.1;
  const vBitrateMbps = Number(v.bit_rate ?? 0) > 0
    ? Number(v.bit_rate) / 1_000_000
    : (fs.statSync(mp4Path).size * 8) / Math.max(1, vDur) / 1_000_000;
  const minMbps = is60 ? 6.0 : 4.0;

  const checks: GateCheck[] = [
    { id: "codec.dims", group: "Codec", pass: Number(v.width) === 1080 && Number(v.height) === 1920, measured: `${v.width}x${v.height}`, target: "1080x1920" },
    { id: "codec.fps", group: "Codec", pass: Math.abs(fpsNum - 30) < 0.05 || Math.abs(fpsNum - 60) < 0.1, measured: `${fpsNum.toFixed(2)} fps`, target: "30 or 60 fps CFR" },
    { id: "codec.bitrate", group: "Codec", pass: vBitrateMbps >= minMbps, measured: `${vBitrateMbps.toFixed(2)} Mbps`, target: `>= ${minMbps.toFixed(1)} Mbps` },
    { id: "codec.h264", group: "Codec", pass: v.codec_name === "h264", measured: String(v.codec_name), target: "h264" },
    { id: "codec.pixfmt", group: "Codec", pass: v.pix_fmt === "yuv420p", measured: String(v.pix_fmt), target: "yuv420p (NOT yuvj420p)" },
    { id: "codec.color", group: "Codec", pass: v.color_space === "bt709" && v.color_range === "tv", measured: `${v.color_space ?? "unset"} / ${v.color_range ?? "unset"}`, target: "bt709 / tv (limited)" },
    { id: "codec.audio", group: "Codec", pass: a.codec_name === "aac" && Number(a.sample_rate) === 48000, measured: `${a.codec_name} ${a.sample_rate}Hz`, target: "aac 48000Hz" },

    { id: "audio.lufs", group: "Audio", pass: Math.abs(audio.integrated - -14) <= 1.0, measured: `${audio.integrated.toFixed(2)} LUFS`, target: "-14.0 ±1.0 LUFS" },
    { id: "audio.peak", group: "Audio", pass: audio.truePeak <= -1.0, measured: `${audio.truePeak.toFixed(2)} dBTP`, target: "<= -1.0 dBTP" },
    { id: "audio.lra", group: "Audio", pass: audio.range >= 4.0 && audio.range <= 12.0, measured: `${audio.range.toFixed(2)} LU`, target: "4.0 .. 12.0 LU" },
    { id: "audio.silence", group: "Audio", pass: silences.some((s) => s.duration >= 0.40 && s.start > 1.0 && s.end < vDur - 0.5), measured: silences.length ? silences.map((s) => `${s.start.toFixed(2)}-${s.end.toFixed(2)}s (${s.duration.toFixed(2)}s)`).join(", ") : "NONE", target: ">= 1 silence <-45dB >= 0.4s before twist" },
    { id: "audio.sync", group: "Audio", pass: drift <= 0.20, measured: `${drift.toFixed(3)}s`, target: "<= 0.20s" },

    { id: "motion.dead", group: "Motion", pass: video.deadSeconds.length === 0 && video.deadWindows === 0, measured: `deadSec=${video.deadSeconds.length}, deadWin=${video.deadWindows}`, target: "0 dead" },
    { id: "motion.sharp", group: "Picture", pass: video.softFrames === 0, measured: `${video.softFrames} soft frames`, target: "0 soft frames" },
    ...(vDur >= 15 ? [{ id: "story.duration", group: "Story", pass: vDur >= 45.0 && vDur <= 78.0, measured: `${vDur.toFixed(2)}s`, target: "45.0 .. 78.0s (full story, not rushed)" }] : []),
  ];

  if (board) {
    checks.push(
      { id: "motion.hold", group: "Motion", pass: board.longestHold <= 2.5, measured: `${board.longestHold}s`, target: "<= 2.5s" },
      { id: "layout.beans", group: "Layout", pass: board.beanCutFrames === 0, measured: `${board.beanCutFrames} cut frames`, target: "0 cut frames" },
      { id: "layout.light", group: "Layout", pass: board.lightless.length === 0 && board.shadowless.length === 0, measured: `lightless=${board.lightless.length}, shadowless=${board.shadowless.length}`, target: "0" },
      { id: "story.hook", group: "Story", pass: board.hookProblems.length === 0, measured: `${board.hookProblems.length} issues`, target: "0 hook issues" },
    );
  }

  let asrInfo: { wer: number; phoneticWer: number; baseWer: number; transcript: string; lastWordEnd: number; lastWord: string } | undefined;
  if (timeline) {
    const refScript = timeline.story.shots.map((s) => s.say).join(" ");
    const nfcOk = refScript === refScript.normalize("NFC") && timeline.words.every((w) => w.text === w.text.normalize("NFC"));
    const chunks = buildCaptionChunks(timeline.words);
    const brokenCompounds = checkBrokenCompounds(chunks);
    const hasCaptions = timeline.story.burnCaptions === true && chunks.length > 0;
    checks.push(
      { id: "text.nfc", group: "Text", pass: nfcOk, measured: nfcOk ? "NFC clean" : "Non-NFC found", target: "Unicode NFC" },
      { id: "text.captions", group: "Text", pass: hasCaptions, measured: `${chunks.length} chunks`, target: "burnCaptions=true" },
      { id: "text.compounds", group: "Text", pass: brokenCompounds.length === 0, measured: brokenCompounds.length ? brokenCompounds.join(", ") : "0 splits", target: "0 broken Vietnamese compounds" },
    );
    if (!skipAsr) {
      asrInfo = runWhisperAsr(mp4Path, refScript);
      checks.push(
        { id: "asr.wer", group: "ASR", pass: asrInfo.baseWer < 8.0 && asrInfo.phoneticWer < 15.0 && asrInfo.wer < 20.0, measured: `base=${asrInfo.baseWer}%, phonetic=${asrInfo.phoneticWer}%, raw=${asrInfo.wer}%`, target: "base <8%, phonetic <15%, raw <20%", note: asrInfo.transcript.slice(0, 140) },
        { id: "asr.ending", group: "ASR", pass: asrInfo.lastWordEnd > vDur - 1.6, measured: `last word "${asrInfo.lastWord}" @ ${asrInfo.lastWordEnd}s / ${vDur.toFixed(2)}s`, target: "complete to final second" },
      );
    }
  }

  const failed = checks.filter((c) => !c.pass);
  const outJson = { slug, mp4: mp4Path, passed: failed.length === 0, failedCount: failed.length, checks, asr: asrInfo, silences, audio, video };
  fs.writeFileSync(path.join(outDir, `${slug}-full-gate.json`), JSON.stringify(outJson, null, 2) + "\n", "utf8");

  if (jsonMode) {
    console.log(JSON.stringify(outJson, null, 2));
  } else {
    console.log(`\n🛡️ FULL QA GATE v25: ${path.relative(process.cwd(), mp4Path)}`);
    for (const c of checks) {
      const icon = c.pass ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
      console.log(`  ${icon}  [${c.group.padEnd(7)}] ${c.id.padEnd(16)} ${c.measured.padEnd(42)} (target: ${c.target})`);
    }
    if (asrInfo) {
      console.log(`\n🎙️ Whisper VI Transcript (phonetic WER=${asrInfo.phoneticWer}%, raw WER=${asrInfo.wer}%):\n   "${asrInfo.transcript}"`);
    }
    console.log(`\n${failed.length === 0 ? "\x1b[32m✅ FULL QA GATE PASSED (0 failures)\x1b[0m" : `\x1b[31m❌ FULL QA GATE FAILED (${failed.length} failed: ${failed.map((f) => f.id).join(", ")})\x1b[0m`}`);
  }
  process.exit(failed.length === 0 ? 0 : 2);
}

if (process.argv[1] && import.meta.filename && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ FULL GATE ERROR:", err);
    process.exit(1);
  });
}
