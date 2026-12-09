// E25 v2: story JSON -> timeline.json WITHOUT the action manifest.
//
// make.ts requires stories/<name>.actions.json and runs the E22 action
// contract (checkActions). That contract cannot apply to E25: its "knock"
// is the pump's own sound, not a pole strike — there is no pole, no aim
// surface and no hammer pose, so a knock action row would fail
// structurally, and the shot-start knock sfx would fail as "stray" too.
// The dense QC (an independent subagent, >=1 fps + 5 fps around the
// extremes + 405px + listening by ear) is the gate for E25, not the
// action contract.
//
// This script runs the SAME code path as make steps 1-4 (validate,
// narration reuse, voice chain, measured mix, timeline write) plus the
// board preflight for information only. It never renders video.
//
//   npx tsx scripts/build_e25_v2_timeline.ts stories/bom-va.json
import path from "node:path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { ensureSounds, prepare, root } from "./prepare";
import { mixFor, polishVoice } from "./mix";
import { boardTable, preflight } from "./qa/preflight";

const storyPath = process.argv[2];
if (!storyPath) { console.error("usage: npx tsx scripts/build_e25_v2_timeline.ts stories/<story>.json"); process.exit(1); }
const log = (s: string) => console.log(`\x1b[36m▸\x1b[0m ${s}`);

ensureSounds(log);
const p = prepare(storyPath, { tts: true, log });
const { slug, outDir, timeline } = p;

let voiceLufs: number | null = null;
if (timeline.voiceSrc) {
  const wav = `voice/${slug}.wav`;
  voiceLufs = await polishVoice(path.join(root, "public", timeline.voiceSrc), path.join(root, "public", wav), log);
  timeline.voiceSrc = wav;
}
timeline.mix = await mixFor(p, voiceLufs, log);
const tlPath = path.join(outDir, "timeline.json");
fs.writeFileSync(tlPath, JSON.stringify(timeline, null, 1));
const sha = createHash("sha256").update(fs.readFileSync(tlPath)).digest("hex");
log(`timeline: ${(timeline.durationInFrames / timeline.fps).toFixed(1)} s, ${timeline.shots.reduce((n, s) => n + (s.setups?.length ?? 1), 0)} camera set-ups, ${timeline.sfx.length} sound cues, ${timeline.ambience?.length ?? 0} ambience bed(s)`);
console.log(`timeline SHA: ${sha}`);
console.log("shots (from/duration/frames):");
for (const s of timeline.shots) console.log(`  shot ${s.index + 1}: from=${s.from} dur=${s.duration} say=${JSON.stringify(s.say.slice(0, 40))}`);
console.log("knock cues (frame / s):");
for (const c of timeline.sfx.filter((s) => s.name === "knock")) console.log(`  frame ${c.frame} (${(c.frame / 30).toFixed(2)}s)`);
console.log("splash cues (frame / s):");
for (const c of timeline.sfx.filter((s) => s.name === "splash")) console.log(`  frame ${c.frame} (${(c.frame / 30).toFixed(2)}s)`);
console.log("beat knocks (shot/frame):");
for (const s of timeline.shots) for (const b of s.beatsResolved) if (b.sfx === "knock") console.log(`  shot ${s.index + 1} beat at=${JSON.stringify(b.at)} frame=${s.from + b.frame} (${((s.from + b.frame) / 30).toFixed(2)}s)`);

const board = preflight(p);
fs.writeFileSync(path.join(outDir, "board.json"), JSON.stringify(board.facts, null, 1));
console.log(`\n${boardTable(board.rows)}\n`);
if (board.changes.length) console.log(`  What the engine did on its own to carry the story as written:\n${board.changes.map((c) => `    • ${c}`).join("\n")}\n`);
for (const h of board.facts.hookProblems) console.log(`\x1b[31m  hook:\x1b[0m ${h}`);
for (const h of board.facts.storyProblems) console.log(`\x1b[33m  story:\x1b[0m ${h}`);
if (board.facts.flat.length) console.log(`  ⚠ shots ${board.facts.flat.join(", ")} use a flat 2D background`);
