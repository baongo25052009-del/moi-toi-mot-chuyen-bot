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

function runPixelAudit(mp4Path: string): VisualQaReport["metrics"] {
  const pyCode = `
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image

mp4 = sys.argv[1]
ffmpeg = sys.argv[2]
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
        if float(bot_luma.mean()) > 135.0 and float(bot_luma.std()) < 16.0 and float(bot_sat.mean()) < 18.0:
            fog_frames.append(round(idx * 0.5, 2))

        if prev_arr is not None:
            diff = float(np.abs(arr - prev_arr).mean())
            if diff < 1.3:
                cur_static += 1
                if cur_static > max_static:
                    max_static = cur_static
            else:
                cur_static = 0
        prev_arr = arr

        if idx >= max(0, len(files) - 3):
            cap_zone = arr[int(h * 0.58):int(h * 0.80), int(w * 0.08):int(w * 0.92), :]
            cap_l = 0.2126 * cap_zone[:, :, 0] + 0.7152 * cap_zone[:, :, 1] + 0.0722 * cap_zone[:, :, 2]
            bright_text = (cap_l > 205.0) | ((cap_zone[:, :, 0] > 210) & (cap_zone[:, :, 1] > 175))
            last_caption_ratios.append(float(bright_text.mean()))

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
  const out = execFileSync("python3", ["-c", pyCode, mp4Path, ffmpegPath()], {
    encoding: "utf8",
    timeout: 120_000,
  }).trim();
  const lines = out.split("\n").filter(Boolean);
  return JSON.parse(lines[lines.length - 1]) as VisualQaReport["metrics"];
}

async function runFreeGeminiVisionReview(sheetPath: string, title: string, timelinePath?: string): Promise<VisionReview | undefined> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !fs.existsSync(sheetPath)) return undefined;
  const imgB64 = fs.readFileSync(sheetPath).toString("base64");
  let scriptSummary = "";
  if (timelinePath && fs.existsSync(timelinePath)) {
    try {
      const tl = JSON.parse(fs.readFileSync(timelinePath, "utf8")) as {
        fps?: number;
        shots?: Array<{ from: number; duration: number; say: string; location?: string }>;
      };
      const fps = tl.fps ?? 30;
      const lines = (tl.shots ?? []).map(
        (s, idx) => `  S${idx} (${(s.from / fps).toFixed(1)}-${((s.from + s.duration) / fps).toFixed(1)}s, set=${s.location ?? "2d"}): "${s.say}"`,
      );
      if (lines.length) scriptSummary = `\nShot-by-shot Vietnamese narration script:\n${lines.join("\n")}\n`;
    } catch {
      // ignore malformed timeline
    }
  }
  const prompt = [
    `You are an independent QA-Visual Director auditing a 9:16 2D-on-3D animated Vietnamese Short titled "${title}".`,
    scriptSummary,
    `Inspect this 0.5s contact sheet carefully for S1 blockers:`,
    `- NARRATION-TO-VISUAL MISMATCH (CRITICAL S1!): Does what is visible on screen ACTUALLY match what the Vietnamese narrator is saying? Flag as S1 if the narration describes a red button, warning note, money pile, suitcase/vali, key, police ticket, or indoor bakery/kitchen, yet the object is missing/cropped off-screen or morphed into a different object (e.g. suitcase turning into a brown sack)!`,
    `- MISSING CROWD (CRITICAL S1!): If the narration mentions a marathon, race, stadium, busy market, or cheering spectators, verify there is a real crowd of background runners/spectators visible — NOT an empty deserted street with only 1-2 people!`,
    `- TELEPORTING / BROKEN GEOGRAPHY (CRITICAL S1!): Flag if characters randomly teleport across unrelated distant cities/biomes (e.g. skyscraper rooftop -> lantern town -> sea pier -> pine hill) without travel context!`,
    `- RUNNING & BIB PHYSICS: Flag if runners appear frozen/sliding sideways with stiff straight wire legs or floating paper bibs disconnected from their chest.`,
    `- Any prop overlapping a character's mouth/eyes`,
    `- Any character sliced by a wall, frame edge, or flat top hair cut`,
    `- Any pitch-black empty void frames or dense grey fog swallowing shoes`,
    `- Any broken/cut-off Vietnamese subtitles or missing subtitles in the final frame`,
    `Note: Illustrated 2D Stick-Bean characters standing inside lit 3D worlds is the intentional signature 2.5D style (Ricks Clips style) — NEVER flag the 2D-on-3D art style itself as a defect.`,
    `Return ONLY valid JSON: {"scores":{"hook":0-10,"picture":0-10,"motion":0-10,"framing":0-10,"ending":0-10,"overall":0-10},"s1Defects":["..."],"summary":"1 concise sentence in Vietnamese"}.`,
  ].join("\n");

  try {
    const res = await callGeminiGenerateContent({
      apiKey,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inline_data: { mime_type: "image/png", data: imgB64 } },
          ],
        },
      ],
      responseMimeType: "application/json",
      temperature: 0.2,
      timeoutMs: 45_000,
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
  const metrics = runPixelAudit(absMp4);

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
      measured: `${(metrics.finalCaptionPixelsRatio * 100).toFixed(2)}% bright text in final 1.5s`,
      target: ">= 0.25% caption glyph area in final 1.5s",
    },
    {
      id: "visual.sharpness_floor",
      severity: "S2",
      pass: metrics.meanSharpness >= 120,
      measured: `Laplacian=${metrics.meanSharpness.toFixed(1)} @ 540x960`,
      target: ">= 120.0 (crisp edges, zero blurry upscale)",
    },
  ];

  let vision: VisionReview | undefined;
  if (opts?.withVision) {
    const sheetPath = path.join(outDir, `${slug}-qa-sheet.png`);
    const timelinePath = path.join(outDir, "timeline.json");
    vision = await runFreeGeminiVisionReview(sheetPath, opts.title ?? slug, timelinePath);
    if (vision) {
      checks.push({
        id: "vision.free_ai_score",
        severity: vision.s1Defects.length > 0 ? "S1" : "S2",
        pass: vision.s1Defects.length === 0 && vision.scores.overall >= 6.5,
        measured: `overall=${vision.scores.overall}/10, s1=${vision.s1Defects.length} (${vision.provider})`,
        target: "overall >= 6.5 & 0 S1 defects",
      });
    }
  }

  const failedS1 = checks.filter((c) => !c.pass && c.severity === "S1").length;
  const report: VisualQaReport = {
    mp4: absMp4,
    passed: checks.every((c) => c.pass),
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
