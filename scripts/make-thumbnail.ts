#!/usr/bin/env tsx
// v11 Auto-Thumbnail Renderer (1280x720 / 16:9 YouTube Thumbnail)
// Renders a ready-to-upload high-CTR thumbnail directly from any story JSON
// using REAL Rick's Clips 3D biomes + White-Head Stickmen + Giáo Sư Bút layout rules.
//
// Usage:
//   npm run thumb -- stories/whatif-giaosubut-16x9-demo.json
//   npm run thumb -- stories/my-whatif.json --out=out/my-thumb.png
import fs from "node:fs";
import path from "node:path";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { StorySchema, type Story } from "../src/schema";
import { loadLibrary } from "./location-lib";
import { bundleProject, chromiumOptions as renderOptions, browserExecutable } from "./render-env";

export const resolveThumbnailLocation = (story: Story) => {
  const lib = loadLibrary();
  const locName = story.thumbnail?.location ?? story.shots.find((s) => s.location)?.location;
  const location = locName ? lib.locations.find((l) => l.name === locName) ?? null : null;
  return { location, objects: lib.objects, locName };
};

const main = async () => {
  const args = process.argv.slice(2);
  const storyPath = args.find((a) => !a.startsWith("--"));
  const outArg = args.find((a) => a.startsWith("--out="))?.slice(6);
  if (!storyPath) {
    console.error("Usage: npm run thumb -- stories/<story>.json [--out=out/thumb.png]");
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(storyPath, "utf8"));
  const story = StorySchema.parse(raw);
  const slug = path.basename(storyPath, path.extname(storyPath));
  const outPath = path.resolve(outArg ?? path.join("out", `${slug}-thumbnail-1280x720.png`));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const { location, objects, locName } = resolveThumbnailLocation(story);
  console.log(`\x1b[36m▸\x1b[0m Rendering 1280x720 viral thumbnail for "${story.title}" (backdrop: ${locName ?? "gradient"})...`);

  const uses3d = !!location;
  const chromiumOptions = renderOptions(uses3d);
  const serveUrl = await bundleProject();
  const browser = await openBrowser("chrome", { chromiumOptions, browserExecutable });
  try {
    const inputProps = { story, location, objects } as unknown as Record<string, unknown>;
    const composition = await selectComposition({ serveUrl, id: "Thumbnail", inputProps, puppeteerInstance: browser, chromiumOptions });
    await renderStill({
      composition: { ...composition, props: inputProps },
      serveUrl,
      frame: 0,
      output: outPath,
      inputProps,
      imageFormat: "png",
      puppeteerInstance: browser,
      chromiumOptions,
    });
    console.log(`\x1b[32m✓\x1b[0m Saved 1280x720 YouTube thumbnail -> ${outPath}`);
  } finally {
    await browser.close({ silent: true }).catch(() => {});
  }
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  await main();
}
