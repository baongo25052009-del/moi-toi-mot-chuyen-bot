#!/usr/bin/env tsx
// One-command visual review sheet generator for any story JSON:
//   npx tsx scripts/qa/story-stills.ts stories/<story>.json
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepare, root } from "../prepare";
import { ffmpegPath } from "./ff";

const storyPath = process.argv[2];
if (!storyPath) {
  console.error("usage: npx tsx scripts/qa/story-stills.ts stories/<story>.json");
  process.exit(1);
}

const p = prepare(storyPath, { tts: true, log: console.log });
const tlPath = path.join(p.outDir, "timeline.json");
const stillsDir = path.join(p.outDir, "stills");
fs.writeFileSync(tlPath, JSON.stringify(p.timeline));
fs.rmSync(stillsDir, { recursive: true, force: true });
fs.mkdirSync(stillsDir, { recursive: true });

execFileSync("npx", ["tsx", "scripts/stills.ts", "Story", stillsDir, "shots", "0.5", tlPath], { cwd: root, stdio: "inherit" });
const files = fs.readdirSync(stillsDir).filter((f) => f.endsWith(".png")).sort();
const cols = Math.min(5, Math.max(2, files.length));
const rows = Math.ceil(files.length / cols);
const sheetPath = path.join(p.outDir, "stills-sheet.png");
execFileSync(
  ffmpegPath(),
  [
    "-y", "-v", "error",
    "-pattern_type", "glob", "-i", path.join(stillsDir, "s*.png"),
    "-vf", `scale=270:480,tile=${cols}x${rows}:padding=6:margin=6:color=0x111318`,
    sheetPath,
  ],
  { stdio: "inherit" },
);
console.log(`✅ Stills comparison sheet ready: ${path.relative(root, sheetPath)}`);
