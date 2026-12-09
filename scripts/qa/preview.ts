// Renders a small video preview of a frame range (used for the round-4 evidence: moving-camera checks).
//
//   npx tsx scripts/qa/preview.ts <story> <from> <to-exclusive> <out.mp4> [--scale=0.5] [--no-tts]
//
// Writes an .mp4 at 540x960 when scale is 0.5 (the in-sandbox preview size).
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject, chromiumOptions as renderOptions } from "../render-env";
import { prepare } from "../prepare";

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2), opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  const [storyPath, fromS, toS, out] = args.filter((a) => !a.startsWith("--"));
  if (!storyPath || !fromS || !toS || !out) { console.error("usage: npx tsx scripts/qa/preview.ts <story> <from> <to-exclusive> <out.mp4> [--scale=0.5] [--no-tts]"); process.exit(1); }
  const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log: (s) => console.log(`▸ ${s}`) });
  const chromiumOptions = renderOptions(p.uses3d);
  const serveUrl = await bundleProject();
  const inputProps = { ...p.timeline, qa: undefined } as unknown as Record<string, unknown>;
  const composition = await selectComposition({ serveUrl, id: "Story", inputProps, chromiumOptions });
  const scale = Number(opt("scale") ?? 0.5);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const t0 = Date.now();
  await renderMedia({
    composition, serveUrl, codec: "h264", outputLocation: out, inputProps, chromiumOptions, scale,
    frameRange: [Number(fromS), Number(toS)] as [number, number],
    onProgress: ({ progress }) => { if (Math.round(progress * 100) % 20 === 0) console.log(`  ${Math.round(progress * 100)}%`); },
  });
  console.log(`wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(0);
}
