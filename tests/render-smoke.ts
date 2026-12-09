// Optional real Story/WebGL integration check. Only synthetic code fixtures;
// no voice, story transcript, fonts or private project assets are exported.
import fs from "node:fs";
import path from "node:path";
import { openBrowser, renderFrames, renderStill, selectComposition } from "@remotion/renderer";
import { bundleProject, chromiumOptions, browserExecutable as defaultBrowser } from "../scripts/render-env";
import { PropSchema } from "../src/schema";
import { fixture } from "./fixtures";

const out = path.resolve(process.argv[2] ?? "out/regression-smoke");
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync("public", { recursive: true });
const tl = fixture(), shot = tl.shots[0];
shot.from = 30; tl.durationInFrames = 150;
shot.actors[0].pose = "lie"; shot.actors[0].expression = "sleepy";
shot.actors[0].grip = { prop: 0, point: [-140, 0], from: 0, to: 4 };
shot.beatsResolved = [{ at: 1.5, frame: 45, actor: "worker", pose: "liePull" }];
shot.props = [PropSchema.parse({ type: "blanket", x: 0.5, z: 0.5, scale: 1.2, moves: [{ at: 0, x: 0 }, { at: 1, x: 0 }, { at: 2.5, x: -0.17 }] })];
const inputProps = tl as unknown as Record<string, unknown>, serveUrl = await bundleProject(), options = chromiumOptions(true);
const browser = await openBrowser("chrome", { browserExecutable: process.env.BEAN_CHROME ?? defaultBrowser, chromiumOptions: options });
try {
  const composition = await selectComposition({ serveUrl, id: "Story", inputProps, puppeteerInstance: browser, chromiumOptions: options });
  for (const frame of [31, 60, 90, 148]) {
    const output = path.join(out, `still-${frame}.png`);
    await renderStill({ serveUrl, composition, inputProps, frame, output, imageFormat: "png", scale: 1, puppeteerInstance: browser, chromiumOptions: options });
    console.log(output);
  }
  await renderFrames({ serveUrl, composition, inputProps, frameRange: [89, 91], outputDir: path.join(out, "chunk"), imageFormat: "png", scale: 1, concurrency: 1, puppeteerInstance: browser, chromiumOptions: options, onStart: () => {}, onFrameUpdate: () => {} });
  fs.writeFileSync(path.join(out, "fixture-timeline.json"), JSON.stringify(tl, null, 2));
  console.log("Compare decoded PNG pixels: still-90.png versus frame 90 from chunk. Both must use root frame 90; do not add 89 again.");
} finally { await browser.close({ silent: true }); }
