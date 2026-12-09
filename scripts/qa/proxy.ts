// The checks that need pixels, done on small test renders before the real one.
//
//   npm run proxy -- stories/my-story.json [--motion] [--quick] [--no-tts]
//
// Four small renders of the same frames:
//   picture   the video as it will look
//   matte     everything that is not world (characters, captions, inserts, effects) in white, the world in black
//   lights    only what gives off light: the sun's disc, lamps, windows, screens. Everything else is black
//   noshadow  the picture with the sun's shadows turned off
// From them:
//   world share   = black part of the matte                        (gate: world.env)
//   light source  = bright pixels in the lights pass               (gate: light.source)
//   shadow        = where picture and noshadow differ              (gate: light.shadow)
//   motion        = change between frames one second apart (--motion; the gate on the finished MP4 measures it again)
import path from "node:path";
import fs from "node:fs";
import { openBrowser, renderFrames, renderStill, selectComposition } from "@remotion/renderer";
import { bundleProject, chromiumOptions as renderOptions, browserExecutable, renderConcurrency } from "../render-env";
import { prepare, type Prepared } from "../prepare";
import type { QaPass } from "../../src/schema";
import { ff } from "./ff";
import { ANALYSIS, changeBetween, summarise } from "./metrics";
import { evaluate, report, type ProxyFacts } from "./gates";
import { canvasSize } from "../../src/theme";

const MASK = { w: 135, h: 240 } as const;
/** A light source counts as visible when it covers at least this share of the frame (about 10 pixels of a 135x240 picture). */
export const LIGHT_MIN = 0.03;
/** Shadows count as visible when they change at least this share of the frame. */
export const SHADOW_MIN = 0.3;

export type ProxyOptions = { motion: boolean; quick: boolean; log: (s: string) => void; keep?: boolean };
/** One shot, measured: world = its emptiest sampled frame, worldMean = the average over its samples, light and shadow = the best sampled frame. */
export type ProxyShot = { index: number; samples: number; world: number; worldMean: number; light: number; shadow: number };

const median = (v: number[]) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Reads a folder of numbered JPEGs as raw frames of w by h. */
const load = async (dir: string, w: number, h: number, gray: boolean): Promise<Uint8Array[]> => {
  const files = fs.readdirSync(dir).filter((f) => /^element-\d+\.jpe?g$/.test(f)).sort();
  if (!files.length) return [];
  const digits = files[0].match(/\d+/)![0].length, ext = path.extname(files[0]);
  const { stdout } = await ff(["-loglevel", "error", "-framerate", "1", "-start_number", "0", "-i", path.join(dir, `element-%0${digits}d${ext}`),
    "-vf", `scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", gray ? "gray" : "rgb24", "-"]);
  const size = w * h * (gray ? 1 : 3), out: Uint8Array[] = [];
  for (let i = 0; i + size <= stdout.length; i += size) out.push(new Uint8Array(stdout.buffer, stdout.byteOffset + i, size));
  return out;
};

export const proxy = async (p: Prepared, opts: ProxyOptions): Promise<{ facts: ProxyFacts; shots: ProxyShot[]; dir: string }> => {
  const { log } = opts, t = p.timeline, total = t.durationInFrames, fps = t.fps;
  const { w: cw, h: ch } = canvasSize(t.story.format);
  const mask = t.story.format === "16:9" ? { w: 240, h: 135 } : MASK;
  const analysis = t.story.format === "16:9" ? { w: 160, h: 90 } : ANALYSIS;
  const maskStep = opts.quick ? 30 : 15, pictureStep = opts.motion ? (opts.quick ? 10 : 5) : maskStep, scale = 0.25;
  const dir = path.join(p.outDir, "proxy");
  fs.rmSync(dir, { recursive: true, force: true });
  const chromiumOptions = renderOptions(p.uses3d), concurrency = renderConcurrency(p.uses3d);
  const serveUrl = await bundleProject();
  const browser = await openBrowser("chrome", { chromiumOptions, browserExecutable });
  const started = Date.now();
  try {
    const base = t as unknown as Record<string, unknown>;
    const composition = await selectComposition({ serveUrl, id: "Story", inputProps: base, puppeteerInstance: browser, chromiumOptions });
    const pass = async (name: "picture" | QaPass, step: number) => {
      const outputDir = path.join(dir, name), inputProps = name === "picture" ? base : { ...base, qa: name };
      fs.mkdirSync(outputDir, { recursive: true });
      let last = -1;
      await renderFrames({
        // the composition carries its own copy of the props, and that copy is what the page receives: the pass has to go in there too
        composition: { ...composition, props: inputProps }, serveUrl, inputProps, outputDir, imageFormat: "jpeg", jpegQuality: 88, frameRange: [0, total - 1], everyNthFrame: step, scale,
        concurrency, chromiumOptions, puppeteerInstance: browser, muted: true, onStart: () => {},
        onFrameUpdate: (done) => { const n = Math.ceil(total / step), q = Math.floor((done / n) * 20); if (q !== last) { last = q; process.stdout.write(`\r  ${name.padEnd(8)} ${"█".repeat(q)}${"░".repeat(20 - q)} ${done}/${n}`); } },
      });
      process.stdout.write("\n");
      return outputDir;
    };
    log(`test renders at ${Math.round(cw * scale)}x${Math.round(ch * scale)}: every ${maskStep}th frame for the masks${opts.motion ? `, every ${pictureStep}th for motion` : ""}`);
    const dirs = { picture: await pass("picture", pictureStep), matte: await pass("matte", maskStep), lights: await pass("lights", maskStep), noshadow: await pass("noshadow", maskStep) };

    // ---- masks
    const every = maskStep / pictureStep;
    const [picture, matte, lights, plain] = await Promise.all([load(dirs.picture, mask.w, mask.h, true), load(dirs.matte, mask.w, mask.h, false), load(dirs.lights, mask.w, mask.h, false), load(dirs.noshadow, mask.w, mask.h, true)]);
    const px = mask.w * mask.h;
    const sample = (k: number) => {
      const m = matte[k], l = lights[k], a = picture[k * every], b = plain[k];
      let white = 0, bright = 0, shade = 0;
      for (let i = 0; i < px; i++) {
        if (Math.min(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) >= 200) white++;
        if (Math.max(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]) >= 140) bright++;
        if (a && Math.abs(a[i] - b[i]) >= 10) shade++;
      }
      return { world: 100 * (1 - white / px), light: (100 * bright) / px, shadow: (100 * shade) / px };
    };
    const n = Math.min(matte.length, lights.length, plain.length), samples = Array.from({ length: n }, (_, k) => ({ ...sample(k), frame: k * maskStep }));

    // ---- Every camera set-up is measured. The stride above misses a set-up shorter than the stride, and the one set-up of a shot
    //      that shows the light source may be exactly that one. Each set-up without a sample of its own gets one, in its middle.
    const extra: number[] = [];
    for (const s of t.shots) {
      const starts = s.setups?.length ? s.setups : [0];
      starts.forEach((a, k) => {
        const b = starts[k + 1] ?? s.duration, lo = s.from + a + 3, hi = s.from + b - 3;
        if (!samples.some((x) => x.frame >= lo && x.frame < hi)) extra.push(s.from + Math.floor((a + b) / 2));
      });
    }
    if (extra.length) {
      const still = async (name: "picture" | QaPass) => {
        const outputDir = path.join(dir, `${name}-setups`), inputProps = name === "picture" ? base : { ...base, qa: name };
        fs.mkdirSync(outputDir, { recursive: true });
        for (const [i, frame] of extra.entries()) {
          await renderStill({ composition: { ...composition, props: inputProps }, serveUrl, frame, output: path.join(outputDir, `element-${String(i).padStart(4, "0")}.jpeg`), inputProps, scale, imageFormat: "jpeg", jpegQuality: 88, puppeteerInstance: browser, chromiumOptions });
          process.stdout.write(`\r  ${name.padEnd(8)} set-ups ${i + 1}/${extra.length}`);
        }
        process.stdout.write("\n");
        return outputDir;
      };
      log(`${extra.length} camera set-up(s) fall between those frames: one more test frame for each`);
      const more = { picture: await still("picture"), matte: await still("matte"), lights: await still("lights"), noshadow: await still("noshadow") };
      const [pic2, matte2, lights2, plain2] = await Promise.all([load(more.picture, mask.w, mask.h, true), load(more.matte, mask.w, mask.h, false), load(more.lights, mask.w, mask.h, false), load(more.noshadow, mask.w, mask.h, true)]);
      for (let k = 0; k < Math.min(extra.length, matte2.length, lights2.length, plain2.length, pic2.length); k++) {
        const m = matte2[k], l = lights2[k], a = pic2[k], b = plain2[k];
        let white = 0, bright = 0, shade = 0;
        for (let i = 0; i < px; i++) {
          if (Math.min(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]) >= 200) white++;
          if (Math.max(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]) >= 140) bright++;
          if (Math.abs(a[i] - b[i]) >= 10) shade++;
        }
        samples.push({ world: 100 * (1 - white / px), light: (100 * bright) / px, shadow: (100 * shade) / px, frame: extra[k] });
      }
      if (!opts.keep) for (const d of Object.values(more)) fs.rmSync(d, { recursive: true, force: true });
    }
    const shots: ProxyShot[] = [];
    for (const s of t.shots) {
      // the first and last few frames of a shot can show its neighbour through a transition
      const inside = (edge: number) => samples.filter((x) => x.frame >= s.from + edge && x.frame < s.from + s.duration - edge);
      const mine = inside(4).length ? inside(4) : inside(0);
      if (!mine.length) { shots.push({ index: s.index, samples: 0, world: NaN, worldMean: NaN, light: NaN, shadow: NaN }); continue; }
      shots.push({ index: s.index, samples: mine.length, world: round(Math.min(...mine.map((x) => x.world))), worldMean: round(mine.reduce((a, x) => a + x.world, 0) / mine.length), light: round(Math.max(...mine.map((x) => x.light)), 2), shadow: round(Math.max(...mine.map((x) => x.shadow)), 2) });
    }
    const seen = shots.filter((s) => s.samples > 0);
    const worst = seen.reduce((a, b) => (b.world < a.world ? b : a), seen[0]);

    // ---- motion
    let motion = { perSecond: [] as number[], medianChange: NaN, p10Change: NaN, minChange: NaN, deadSeconds: [] as number[] };
    if (opts.motion) {
      const small = await load(dirs.picture, analysis.w, analysis.h, true), per = Math.round(fps / pictureStep), perSecond: number[] = [];
      for (let k = 0; (k + 1) * per < small.length; k++) perSecond.push(changeBetween(small[k * per], small[(k + 1) * per]));
      const sum = summarise(perSecond);
      motion = { perSecond: perSecond.map((v) => round(v, 2)), medianChange: sum.medianChange, p10Change: sum.p10Change, minChange: sum.minChange, deadSeconds: sum.deadSeconds };
    }

    // ---- a contact sheet of the picture pass, for the checks only a person can make
    const pics = fs.readdirSync(dirs.picture).filter((f) => f.startsWith("element-")).sort();
    if (pics.length) {
      const digits = pics[0].match(/\d+/)![0].length, skip = Math.max(1, Math.round(15 / pictureStep)), cols = 12, count = Math.ceil(pics.length / skip);
      await ff(["-y", "-loglevel", "error", "-framerate", "1", "-start_number", "0", "-i", path.join(dirs.picture, `element-%0${digits}d${path.extname(pics[0])}`),
        "-vf", `select='not(mod(n\\,${skip}))',scale=150:-1,tile=${cols}x${Math.ceil(count / cols)}:padding=3:color=white`, "-frames:v", "1", "-q:v", "4", path.join(p.outDir, "proxy-sheet.jpg")]);
    }
    if (!opts.keep) for (const d of [dirs.matte, dirs.lights, dirs.noshadow]) fs.rmSync(d, { recursive: true, force: true });

    const facts: ProxyFacts = {
      ...motion,
      envMin: worst ? worst.world : NaN, envMedian: round(median(seen.map((s) => s.worldMean))), envWorstShot: worst ? worst.index : -1,
      lightless: seen.filter((s) => s.light < LIGHT_MIN).map((s) => s.index), shadowless: seen.filter((s) => s.shadow < SHADOW_MIN).map((s) => s.index),
      shadowMedian: round(median(seen.map((s) => s.shadow))), lightMedian: round(median(seen.map((s) => s.light)), 2),
    };
    fs.writeFileSync(path.join(p.outDir, "proxy.json"), JSON.stringify({ ...facts, shots }, null, 1));
    log(`test renders done in ${((Date.now() - started) / 1000).toFixed(0)} s: world ${facts.envMin}% in the emptiest shot (${facts.envWorstShot}), ${facts.lightless.length} shot(s) without a light, ${facts.shadowless.length} without a shadow`);
    return { facts, shots, dir };
  } finally {
    await browser.close({ silent: true }).catch(() => {});
  }
};

export const proxyTable = (shots: ProxyShot[]): string =>
  ["  shot  samples  world %  light %  shadow %", ...shots.map((s) => `  ${String(s.index).padStart(3)}   ${String(s.samples).padStart(4)}    ${s.samples ? s.world.toFixed(0).padStart(5) : "    —"}    ${s.samples ? s.light.toFixed(2).padStart(5) : "    —"}    ${s.samples ? s.shadow.toFixed(1).padStart(5) : "    —"}${s.samples && s.light < LIGHT_MIN ? "   NO LIGHT IN FRAME" : ""}${s.samples && s.shadow < SHADOW_MIN ? "   NO SHADOW" : ""}`)].join("\n");

const main = async () => {
  const args = process.argv.slice(2), storyPath = args.find((a) => !a.startsWith("--"));
  if (!storyPath) { console.error("usage: npm run proxy -- stories/<story>.json [--motion] [--quick] [--keep] [--no-tts]"); process.exit(1); }
  const log = (s: string) => console.log(`\x1b[36m▸\x1b[0m ${s}`);
  const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log });
  const { facts, shots } = await proxy(p, { motion: args.includes("--motion"), quick: args.includes("--quick"), keep: args.includes("--keep"), log });
  console.log(`\n${proxyTable(shots)}`);
  const results = evaluate({ proxy: facts }).filter((r) => r.value !== undefined);
  console.log(report(results));
  process.exit(results.some((r) => r.floor === "fail") ? 2 : 0);
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) await main();
