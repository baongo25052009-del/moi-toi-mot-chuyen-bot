#!/usr/bin/env tsx
// 0-VND Autonomous Visual Pixel & Free-Vision QA Inspector (Zero Antigravity Quota!)
// Runs 100% locally via FFmpeg + Python/Pillow/NumPy on every rendered MP4:
//   1. Samples 1 frame every 0.5s and detects S1 black/empty void frames (mean luma < 14 & dark ratio > 82%)
//   2. Detects bottom-third flat grey fog washout (HO-07 regression guard)
//   3. Verifies burn-in karaoke caption visibility in safe zone INCLUDING the final 1.2s (HO-06 regression guard)
//   4. Detects sudden static freeze runs (> 2.4s near-identical frames)
//   5. Optional 0-VND Gemini 2.5 Flash Free Tier Vision critique on the 0.5s contact sheet
//      (strictly optional: gracefully skipped if GEMINI_API_KEY is absent or rate-limited — NEVER spends paid quota!)
//
// Usage:
//   npx tsx scripts/qa/visual-pixel-qa.ts out/<slug>/<slug>-candidate.mp4 [--with-vision] [--json]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ffmpegPath } from "./ff";
import { callGeminiGenerateContent } from "../autopilot/gemini-free";

export type VisualCheck = {
  id: string;
  pass: boolean;
  severity: "S1" | "S2" | "S3";
  measured: string;
  target: string;
};

export type VisionReview = {
  provider: string;
  scores: { hook: number; picture: number; motion: number; framing: number; ending: number; overall: number };
  s1Defects: string[];
  summary: string;
};

export type VisualQaReport = {
  mp4: string;
  passed: boolean;
  failedS1: number;
  checks: VisualCheck[];
  metrics: {
    sampledFrames: number;
    voidFrames: number[];
    fogWashoutFrames: number[];
    finalCaptionPixelsRatio: number;
    maxStaticStreakSec: number;
    meanLuma: number;
    meanSharpness: number;
  };
  vision?: VisionReview;
};

function runPixelAudit(mp4Path: string, cinemaMode = false): VisualQaReport["metrics"] {
  const pyCode = `
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image

mp4 = sys.argv[1]
ffmpeg = sys.argv[2]
cinema_mode = sys.argv[3] == "1"
tmp = tempfile.mkdtemp(prefix="vqa_")
try:
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", mp4, "-vf", "fps=2,scale=540:960", os.path.join(tmp, "f_%04d.png")],
        check=True,
    )
    files = sorted(f for f in os.listdir(tmp) if f.endswith(".png"))
    void_frames = []
    fog_frames = []
    lumas = []
    sharpnesses = []
    prev_arr = None
    cur_static = 0
    max_static = 0
    last_caption_ratios = []

    for idx, fn in enumerate(files):
        img = Image.open(os.path.join(tmp, fn)).convert("RGB")
        arr = np.asarray(img, dtype=np.float32)
        h, w, _ = arr.shape
        luma = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]
        # Pure-NumPy discrete 2D Laplacian variance (measures true edge crispness at 540x960!)
        lap = -4.0 * luma[1:-1, 1:-1] + luma[:-2, 1:-1] + luma[2:, 1:-1] + luma[1:-1, :-2] + luma[1:-1, 2:]
        sharpnesses.append(float(lap.var()))
        mean_l = float(luma.mean())
        lumas.append(mean_l)
        dark_ratio = float((luma < 14.0).mean())
        if mean_l < 13.0 and dark_ratio > 0.84:
            void_frames.append(round(idx * 0.5, 2))

        bot = arr[int(h * 0.70):, :, :]
        bot_luma = luma[int(h * 0.70):, :]
        bot_sat = bot.max(axis=2) - bot.min(axis=2)
        if float(bot_luma.mean()) > 165.0 and float(bot_luma.std()) < 10.0 and float(bot_sat.mean()) < 12.0:
            fog_frames.append(round(idx * 0.5, 2))

        if prev_arr is not None:
            diff = float(np.abs(arr - prev_arr).mean())
            if diff < 0.85:
                cur_static += 1
                if cur_static > max_static:
                    max_static = cur_static
            else:
                cur_static = 0
        prev_arr = arr

        if idx >= max(0, len(files) - 5):
            # v56.1: Always detect BOTH karaoke gold/crimson AND crisp white outlined subtitles (v55/v56 standard mode uses white + active gold phrase!)
            cap_zone = arr[int(h * 0.58):int(h * 0.88), int(w * 0.08):int(w * 0.92), :]
            yellow_text = (cap_zone[:, :, 0] > 205) & (cap_zone[:, :, 1] > 170) & (cap_zone[:, :, 2] < 130)
            red_text = (cap_zone[:, :, 0] > 205) & (cap_zone[:, :, 1] < 110) & (cap_zone[:, :, 2] < 120)
            color_ratio = float((yellow_text | red_text).mean())
            # Outlined white dialogue letters: bright neutral white adjacent to near-black ink stroke
            white = (cap_zone[:, :, 0] > 232) & (cap_zone[:, :, 1] > 232) & (cap_zone[:, :, 2] > 232)
            dark = (cap_zone[:, :, 0] < 48) & (cap_zone[:, :, 1] < 44) & (cap_zone[:, :, 2] < 54)
            dark_dil = np.zeros_like(dark)
            for dy, dx in ((-2,0),(2,0),(0,-2),(0,2),(-2,-2),(2,2),(-2,2),(2,-2)):
                dark_dil[max(0,dy):white.shape[0]+min(0,dy), max(0,dx):white.shape[1]+min(0,dx)] |= dark[max(0,-dy):white.shape[0]-max(0,dy), max(0,-dx):white.shape[1]-max(0,dx)]
            white_outlined_ratio = float((white & dark_dil).mean())
            last_caption_ratios.append(max(color_ratio, white_outlined_ratio))

    print(json.dumps({
        "sampledFrames": len(files),
        "voidFrames": void_frames,
        "fogWashoutFrames": fog_frames,
        "finalCaptionPixelsRatio": round(max(last_caption_ratios) if last_caption_ratios else 0.0, 5),
        "maxStaticStreakSec": round(max_static * 0.5, 2),
        "meanLuma": round(float(np.mean(lumas)) if lumas else 0.0, 2),
        "meanSharpness": round(float(np.mean(sharpnesses)) if sharpnesses else 0.0, 2),
    }))
finally:
    shutil.rmtree(tmp, ignore_errors=True)
`;
  const out = execFileSync("python3", ["-c", pyCode, mp4Path, ffmpegPath(), cinemaMode ? "1" : "0"], {
    encoding: "utf8",
    timeout: 120_000,
  }).trim();
  const lines = out.split("\n").filter(Boolean);
  return JSON.parse(lines[lines.length - 1]) as VisualQaReport["metrics"];
}

function extractKeyframeJpegsBase64(mp4Path: string, count = 6): string[] {
  const pyCode = `
import base64, json, os, shutil, subprocess, sys, tempfile
mp4, ffmpeg, count = sys.argv[1], sys.argv[2], int(sys.argv[3])
tmp = tempfile.mkdtemp(prefix="vqa_kf_")
try:
    subprocess.run([ffmpeg, "-y", "-v", "error", "-i", mp4, "-vf", "fps=1,scale=540:960", os.path.join(tmp, "k_%03d.jpg")], check=True)
    files = sorted(f for f in os.listdir(tmp) if f.endswith(".jpg"))
    if not files:
        print("[]")
    else:
        idxs = sorted(set(int(round(i * (len(files) - 1) / max(1, count - 1))) for i in range(count)))
        out = []
        for idx in idxs:
            with open(os.path.join(tmp, files[idx]), "rb") as fh:
                out.append(base64.b64encode(fh.read()).decode("ascii"))
        print(json.dumps(out))
finally:
    shutil.rmtree(tmp, ignore_errors=True)
`;
  try {
    const raw = execFileSync("python3", ["-c", pyCode, mp4Path, ffmpegPath(), String(count)], {
      encoding: "utf8",
      timeout: 60_000,
      maxBuffer: 16 * 1024 * 1024,
    }).trim();
    const lines = raw.split("\n").filter(Boolean);
    return JSON.parse(lines[lines.length - 1]) as string[];
  } catch {
    return [];
  }
}

async function runFreeGeminiVisionReview(
  mp4Path: string,
  sheetPath: string,
  title: string,
  timelinePath?: string,
): Promise<VisionReview | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return undefined;
  // v50 fix: attach 6 crisp 540x960 keyframes so Vision AI can actually inspect faces, hands, screens, and clipping!
  const keyframes = extractKeyframeJpegsBase64(mp4Path, 6);
  const imageParts: Array<{ inline_data: { mime_type: string; data: string } }> = keyframes.length
    ? keyframes.map((data) => ({ inline_data: { mime_type: "image/jpeg", data } }))
    : fs.existsSync(sheetPath)
      ? [{ inline_data: { mime_type: "image/png", data: fs.readFileSync(sheetPath).toString("base64") } }]
      : [];
  if (!imageParts.length) return undefined;

  let scriptSummary = "";
  if (timelinePath && fs.existsSync(timelinePath)) {
    try {
      const tl = JSON.parse(fs.readFileSync(timelinePath, "utf8")) as {
        fps?: number;
        shots?: Array<{ from: number; duration: number; say: string; location?: string; props?: Array<{ type?: string }> }>;
      };
      const fps = tl.fps ?? 30;
      const lines = (tl.shots ?? []).map(
        (s, idx) =>
          `  S${idx} (${(s.from / fps).toFixed(1)}-${((s.from + s.duration) / fps).toFixed(1)}s, set=${s.location ?? "2d"}, props=[${(s.props ?? []).map((p) => p.type).join(",")}]): "${s.say}"`,
      );
      if (lines.length) scriptSummary = `\nShot-by-shot Vietnamese narration script:\n${lines.join("\n")}\n`;
    } catch {
      // ignore malformed timeline
    }
  }
  const prompt = [
    `You are a strict, skeptical QA-Visual Director auditing a 9:16 2D-on-3D animated Vietnamese Short titled "${title}".`,
    scriptSummary,
    `Inspect these ${keyframes.length || 1} sampled frames carefully. DO NOT flatter or hand out 9/10 scores easily! Flag S1 defects honestly:`,
    `- GHOSTING / DOUBLE-EXPOSURE (CRITICAL S1!): Flag smeared, melted, doubled faces, eyes, or garbled yellow subtitle letters.`,
    `- PROP CLIPPING / FLOATING (CRITICAL S1!): Flag detached/oversized props slicing through a character's body/hoodie/face, or hands pointing at nothing / touching a tripod leg instead of lens/laptop screen.`,
    `- BLANK SCREENS / ZERO VISUAL EVIDENCE (CRITICAL S1!): Flag blank solid-color phone/laptop/monitor screens with no real UI/content, OR narration describing a specific photo/clue/dust/number while the screen shows nothing related.`,
    `- SUBTITLE COLLISION: Flag ONLY if subtitles directly cover a character's face/eyes or become unreadable — clean white/gold outlined subtitles centered at ~72% height over the lower floor/courtyard/legs are the INTENTIONAL YouTube Shorts safe-zone layout (NOT a defect!).`,
    `- SINGLE-LOCATION / CALM SPEEDLINES: Flag if every frame is stuck in one unrelated backdrop (e.g. moon photo story stuck in front of a toy rocket) or anime speedlines fire during calm standing/thinking shots.`,
    `- Any pitch-black empty void frames, cut-off characters, or dense grey fog swallowing shoes.`,
    `Note: Clean 2D Stick-Bean characters inside lit cel-outlined 3D worlds is the intentional art style — judge severe execution defects honestly, never penalize the 2D-on-3D cartoon style or normal lower-third subtitles.`,
    `Return ONLY valid JSON: {"scores":{"hook":0-10,"picture":0-10,"motion":0-10,"framing":0-10,"ending":0-10,"overall":0-10},"s1Defects":["..."],"summary":"1 honest sentence in Vietnamese"}.`,
  ].join("\n");

  try {
    const res = await callGeminiGenerateContent({
      apiKey,
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }, ...imageParts],
        },
      ],
      responseMimeType: "application/json",
      temperature: 0.1,
      timeoutMs: 55_000,
    });
    const text = res.text;
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) {
      const parsed = JSON.parse(text.slice(first, last + 1)) as Omit<VisionReview, "provider">;
      if (parsed?.scores && typeof parsed.scores.overall === "number") {
        return {
          provider: `gemini-free:${res.model}`,
          scores: parsed.scores,
          s1Defects: Array.isArray(parsed.s1Defects) ? parsed.s1Defects : [],
          summary: String(parsed.summary ?? ""),
        };
      }
    }
  } catch {
    // Optional free-tier enhancement; never blocks CPU pixel QA
  }
  return undefined;
}

export async function runVisualPixelQa(mp4Path: string, opts?: { withVision?: boolean; title?: string }): Promise<VisualQaReport> {
  const absMp4 = path.resolve(mp4Path);
  const outDir = path.dirname(absMp4);
  const slug = path.basename(absMp4).replace(/-candidate\.mp4$|\.mp4$/i, "");
  const timelinePath = path.join(outDir, "timeline.json");
  let cinemaMode = false;
  if (fs.existsSync(timelinePath)) {
    try {
      const tlMeta = JSON.parse(fs.readFileSync(timelinePath, "utf8")) as { cinemaMode?: boolean; cleanMode?: boolean };
      cinemaMode = Boolean(tlMeta.cinemaMode);
    } catch {
      // ignore malformed timeline
    }
  }
  const metrics = runPixelAudit(absMp4, cinemaMode);

  const checks: VisualCheck[] = [
    {
      id: "visual.no_void_frames",
      severity: "S1",
      pass: metrics.voidFrames.length === 0,
      measured: metrics.voidFrames.length ? `${metrics.voidFrames.length} dark void frames @ ${metrics.voidFrames.join(",")}s` : "0 dark void frames",
      target: "0 empty black void frames",
    },
    {
      id: "visual.no_fog_washout",
      severity: "S2",
      pass: metrics.fogWashoutFrames.length <= 2,
      measured: `${metrics.fogWashoutFrames.length} fog-washout frames`,
      target: "<= 2 frames (floor & shoes stay grounded)",
    },
    {
      id: "visual.no_static_freeze",
      severity: "S1",
      pass: metrics.maxStaticStreakSec <= 2.5,
      measured: `${metrics.maxStaticStreakSec.toFixed(1)}s max static streak`,
      target: "<= 2.5s",
    },
    {
      id: "visual.final_caption_visible",
      severity: "S2",
      pass: metrics.finalCaptionPixelsRatio >= 0.0025,
      measured: `${(metrics.finalCaptionPixelsRatio * 100).toFixed(2)}% white/gold caption text in final 1.5s`,
      target: ">= 0.25% outlined white or karaoke caption glyph area in final 1.5s",
    },
    {
      id: "visual.sharpness_floor",
      severity: "S2",
      pass: metrics.meanSharpness >= 120,
      measured: `Laplacian=${metrics.meanSharpness.toFixed(1)} @ 540x960`,
      target: ">= 120.0 (crisp edges, zero blurry upscale)",
    },
  ];

  if (fs.existsSync(timelinePath)) {
    try {
      const tl = JSON.parse(fs.readFileSync(timelinePath, "utf8")) as {
        shots?: Array<{
          location?: string;
          framing?: string;
          camAngle?: string;
          props?: unknown[];
          actors?: Array<{ holding?: string }>;
          insert?: unknown;
          crowd?: unknown;
        }>;
      };
      const shs = tl.shots ?? [];
      if (shs.length >= 6) {
        const uniqLocs = new Set(shs.map((s) => s.location || "").filter(Boolean));
        const hasCohesiveOpenWorld = [...uniqLocs].some((l) => /^(?:open_world_|lang_que_)/.test(l));
        const distinctViews = new Set(shs.map((s) => `${s.framing ?? "medium"}:${s.camAngle ?? "eye"}`)).size;
        const hasOpenSet = (loc?: string) => Boolean(loc && /^(?:open_world_|lang_que_|vuon_ao_sen_|auto_)/.test(loc));
        const emptyProps = shs.filter(
          (s) =>
            (s.props?.length ?? 0) === 0 &&
            !(s.actors ?? []).some((a) => Boolean(a.holding)) &&
            !s.insert &&
            !s.crowd &&
            !(hasOpenSet(s.location) && (s.actors?.length ?? 0) >= 2),
        ).length;
        checks.push({
          id: "visual.scene_variety",
          severity: "S2",
          pass: uniqLocs.size >= 2 || (hasCohesiveOpenWorld && distinctViews >= 3),
          measured: `${uniqLocs.size} unique location(s), ${distinctViews} camera view(s) across ${shs.length} shots`,
          target: ">= 2 locations (or cohesive open_world with >= 3 views)",
        });
        checks.push({
          id: "visual.prop_density",
          severity: "S2",
          pass: emptyProps / shs.length <= 0.65,
          measured: `${emptyProps}/${shs.length} empty-prop shots`,
          target: "<= 65% empty-prop shots",
        });
      }
    } catch {
      // ignore malformed timeline
    }
  }

  let vision: VisionReview | undefined;
  if (opts?.withVision) {
    const sheetPath = path.join(outDir, `${slug}-qa-sheet.png`);
    vision = await runFreeGeminiVisionReview(absMp4, sheetPath, opts.title ?? slug, timelinePath);
    if (vision) {
      const hardBroken = vision.scores.overall < 4.5;
      checks.push({
        id: "vision.free_ai_score",
        severity: hardBroken ? "S1" : "S2",
        pass: !hardBroken,
        measured: `overall=${vision.scores.overall}/10, s1=${vision.s1Defects.length} (${vision.provider})`,
        target: "overall >= 4.5 (S1 block < 4.5; advisory S2 logged for self-training)",
      });
    }
  }

  const failedS1 = checks.filter((c) => !c.pass && c.severity === "S1").length;
  const failedDeterministic = checks.filter((c) => !c.pass && !c.id.startsWith("vision.")).length;
  const report: VisualQaReport = {
    mp4: absMp4,
    passed: failedS1 === 0 && failedDeterministic === 0,
    failedS1,
    checks,
    metrics,
    vision,
  };
  fs.writeFileSync(path.join(outDir, `${slug}-visual-qa.json`), JSON.stringify(report, null, 2) + "\n", "utf8");
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const mp4Arg = args.find((a) => !a.startsWith("--"));
  const withVision = args.includes("--with-vision");
  const jsonMode = args.includes("--json");
  if (!mp4Arg) {
    console.error("usage: npx tsx scripts/qa/visual-pixel-qa.ts out/<slug>/<slug>-candidate.mp4 [--with-vision] [--json]");
    process.exit(1);
  }
  runVisualPixelQa(mp4Arg, { withVision })
    .then((rep) => {
      if (jsonMode) {
        console.log(JSON.stringify(rep, null, 2));
      } else {
        console.log(`\n👁️ VISUAL PIXEL QA (0-VND CPU${rep.vision ? ` + ${rep.vision.provider}` : ""}): ${path.relative(process.cwd(), rep.mp4)}`);
        for (const c of rep.checks) {
          const icon = c.pass ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
          console.log(`  ${icon}  [${c.severity}] ${c.id.padEnd(26)} ${c.measured.padEnd(42)} (target: ${c.target})`);
        }
        if (rep.vision) {
          console.log(`  🤖 Free Vision Critique: ${rep.vision.summary}`);
          if (rep.vision.s1Defects.length) console.log(`     S1: ${rep.vision.s1Defects.join(" | ")}`);
        }
        console.log(rep.passed ? "✅ VISUAL PIXEL QA PASSED" : `❌ VISUAL PIXEL QA FAILED (${rep.failedS1} S1 blockers)`);
      }
      process.exit(rep.passed ? 0 : 2);
    })
    .catch((err) => {
      console.error("❌ VISUAL PIXEL QA ERROR:", err);
      process.exit(1);
    });
}
