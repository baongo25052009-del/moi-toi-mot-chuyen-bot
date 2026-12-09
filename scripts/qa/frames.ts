// Draws single frames of a story, small and fast. The test renders and the look-at-it-yourself stills both come from here.
//
//   npx tsx scripts/qa/frames.ts stories/<story>.json 0,15,30 [--scale=0.25] [--pass=matte|lights|noshadow] [--out=dir]
//   npx tsx scripts/qa/frames.ts stories/<story>.json shots        one frame per camera set-up
import path from "node:path";
import fs from "node:fs";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import type { QaPass, Timeline } from "../../src/schema";
import { bundleProject, chromiumOptions as renderOptions, browserExecutable } from "../render-env";
import { prepare } from "../prepare";

export type Studio = { serveUrl: string; close: () => Promise<void>; draw: (timeline: Timeline, frame: number, output: string, scale: number, pass?: QaPass) => Promise<void> };

/** Bundles the project once and keeps one browser open, so each further frame costs only its own drawing time. */
export const openStudio = async (uses3d: boolean, serveUrl?: string): Promise<Studio> => {
  const chromiumOptions = renderOptions(uses3d);
  const url = serveUrl ?? await bundleProject();
  const browser = await openBrowser("chrome", { chromiumOptions, browserExecutable }); // B03 R5: without the fontserver wrapper the font fetch fails (ERR_SSL_PROTOCOL_ERROR) and stills time out
  const comps = new WeakMap<Timeline, Map<string, Awaited<ReturnType<typeof selectComposition>>>>();
  return {
    serveUrl: url,
    close: () => browser.close({ silent: true }),
    draw: async (timeline, frame, output, scale, pass) => {
      if (!Number.isInteger(frame) || frame < 0 || frame >= timeline.durationInFrames || !Number.isFinite(scale) || scale <= 0) throw new Error("invalid still frame or scale");
      fs.mkdirSync(path.dirname(output), { recursive: true });
      const inputProps = { ...timeline, qa: pass } as unknown as Record<string, unknown>;
      const key = pass ?? "picture";
      if (!comps.has(timeline)) comps.set(timeline, new Map());
      const byPass = comps.get(timeline)!;
      if (!byPass.has(key)) byPass.set(key, await selectComposition({ serveUrl: url, id: "Story", inputProps, puppeteerInstance: browser, chromiumOptions }));
      await renderStill({ composition: byPass.get(key)!, serveUrl: url, frame, output, inputProps, scale, puppeteerInstance: browser, chromiumOptions, imageFormat: output.endsWith(".png") ? "png" : "jpeg", jpegQuality: 90 });
    },
  };
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2), opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  const [storyPath, which = "shots"] = args.filter((a) => !a.startsWith("--"));
  if (!storyPath) { console.error("usage: npx tsx scripts/qa/frames.ts stories/<story>.json <frames|shots> [--scale=0.25] [--pass=matte|lights|noshadow] [--out=dir]"); process.exit(1); }
  const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log: (s) => console.log(`▸ ${s}`) });
  const frames = which === "shots" ? p.timeline.shots.flatMap((s) => s.setups.map((f, k) => s.from + Math.round((f + (s.setups[k + 1] ?? s.duration)) / 2))) : which.split(",").map(Number);
  const outDir = opt("out") ?? path.join(p.outDir, "frames"), pass = opt("pass") as QaPass | undefined, scale = Number(opt("scale") ?? 0.25);
  fs.mkdirSync(outDir, { recursive: true });
  const studio = await openStudio(p.uses3d);
  const t0 = Date.now();
  for (const f of frames) {
    const out = path.join(outDir, `f${String(f).padStart(5, "0")}${pass ? `_${pass}` : ""}.jpg`);
    await studio.draw(p.timeline, f, out, scale, pass);
    console.log(out);
  }
  console.log(`${frames.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await studio.close();
  process.exit(0);
}
