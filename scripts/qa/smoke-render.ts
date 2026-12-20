#!/usr/bin/env tsx
// 5-second Smoke Render + SSIM Golden-Frame Snapshot Verification
// Renders frames 0..149 (5s @ 30fps) of a reference story to verify end-to-end WebGL + Remotion + FFmpeg BT.709 encode,
// and computes FFmpeg SSIM against an approved golden frame (saving it on first run if absent).
//
// Usage:
//   npx tsx scripts/qa/smoke-render.ts [stories/<story>.json] [--update-golden]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensureSounds, prepare, root } from "../prepare";
import { bundleProject, browserExecutable, chromiumOptions as renderOptions, renderConcurrency } from "../render-env";
import { ff, ffmpegPath } from "./ff";

async function main() {
  const args = process.argv.slice(2);
  const storyPath = args.find((a) => !a.startsWith("--")) ?? "stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json";
  const updateGolden = args.includes("--update-golden");
  const t0 = Date.now();
  const log = (s: string) => console.log(`[smoke ${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`);

  ensureSounds(log);
  const p = prepare(storyPath, { tts: false, log });
  const outDir = path.join(root, "out", "_smoke");
  fs.mkdirSync(outDir, { recursive: true });
  const rawMkv = path.join(outDir, "smoke-5s-raw.mkv");
  const mp4 = path.join(outDir, "smoke-5s.mp4");
  const framePng = path.join(outDir, "smoke-f45.png");
  const goldenDir = path.join(root, "tests", "golden");
  fs.mkdirSync(goldenDir, { recursive: true });
  const goldenPng = path.join(goldenDir, `${p.slug}-f45.png`);

  const serveUrl = await bundleProject();
  const inputProps = p.timeline as unknown as Record<string, unknown>;
  const chromiumOptions = renderOptions(p.uses3d);
  const composition = await selectComposition({ serveUrl, id: "Story", inputProps, chromiumOptions, browserExecutable, timeoutInMilliseconds: 180_000 });

  const endFrame = Math.min(149, p.timeline.durationInFrames - 1);
  log(`Rendering 5s smoke clip [0..${endFrame}] (scale=0.333)...`);
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264-mkv",
    audioCodec: "pcm-16",
    frameRange: [0, endFrame],
    outputLocation: rawMkv,
    inputProps,
    chromiumOptions,
    browserExecutable,
    scale: 1 / 3,
    crf: 20,
    concurrency: renderConcurrency(p.uses3d),
    timeoutInMilliseconds: 180_000,
  });

  // Encode to strict BT.709 limited-range yuv420p MP4
  await ff([
    "-y", "-v", "error", "-i", rawMkv,
    "-vf", "scale=1080:1920:flags=lanczos,scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
    "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    mp4,
  ]);
  fs.rmSync(rawMkv, { force: true });

  // Verify ffprobe BT.709 yuv420p
  const probe = execFileSync(
    process.env.BEAN_FFPROBE ?? "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,pix_fmt,color_range,color_space", "-of", "json", mp4],
    { encoding: "utf8" },
  );
  const vs = (JSON.parse(probe) as { streams: Array<Record<string, unknown>> }).streams[0];
  if (vs.pix_fmt !== "yuv420p" || vs.color_range !== "tv" || vs.color_space !== "bt709") {
    throw new Error(`Smoke encode failed BT.709 check: ${JSON.stringify(vs)}`);
  }
  log(`Codec PASS: ${vs.width}x${vs.height} ${vs.pix_fmt} ${vs.color_space}/${vs.color_range}`);

  // Extract frame 45 (t=1.5s) and compare SSIM against golden frame
  execFileSync(ffmpegPath(), ["-y", "-v", "error", "-i", mp4, "-vf", "select=eq(n\\,45)", "-vframes", "1", framePng]);
  if (updateGolden || !fs.existsSync(goldenPng)) {
    fs.copyFileSync(framePng, goldenPng);
    log(`Saved golden snapshot: ${path.relative(root, goldenPng)}`);
  } else {
    const ssimRes = await ff(["-i", framePng, "-i", goldenPng, "-lavfi", "ssim", "-f", "null", "-"]);
    const m = ssimRes.stderr.match(/All:([\d.]+)/);
    const ssim = m ? Number(m[1]) : 0;
    log(`SSIM vs golden frame = ${ssim.toFixed(4)} (threshold >= 0.88)`);
    if (ssim < 0.88) {
      throw new Error(`SSIM regression detected (${ssim.toFixed(4)} < 0.88) against ${goldenPng}`);
    }
  }
  log("✅ 5s Smoke Render + Codec + SSIM check PASSED!");
}

main().catch((err) => {
  console.error("❌ SMOKE RENDER FAILED:", err);
  process.exit(1);
});
