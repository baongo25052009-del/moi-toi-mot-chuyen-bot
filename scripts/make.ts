// One command: story JSON -> narrated, sound-designed 1080x1920 MP4 that has been checked against QUALITY_GATES.md.
// Nothing is burned into the picture: captions are published as a separate SRT file (channel rule).
//
//   npm run make -- stories/my-story.json [flags]
//
//   --preview   render at half resolution (fast check of timing and framing)
//   --check     stop after the checks: the storyboard report and the small test renders, with motion measured. No video
//   --stills    only render one still per camera set-up to out/<slug>/stills (no video)
//   --sound     only mix and master the sound to out/<slug>/<slug>-sound.m4a and check the sound gates (seconds, no picture)
//   --no-tts    skip narration (estimated timings, no voice) for offline work
//   --no-proxy  skip the small test renders (world share, light, shadow are then predicted, not measured)
//   --quick     test renders on half as many frames
//   --draft     full-quality inspection candidate, even with action failures (never final)
//   --force     inspect despite technical floor failures; never bypass action/final gates
//   --strict    a missed stretch target fails the run too
//
// Steps: validate → narration → voice chain → measured mix → storyboard check → test renders → render → audio master → gate.
// Exit code: 0 = every floor gate passed, 2 = a floor gate failed, 3 = --strict and a stretch target was missed.
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensureSounds, prepare, root } from "./prepare";
import { bundleProject, chromiumOptions as renderOptions, browserExecutable, glBackend, renderConcurrency } from "./render-env";
import { mixFor, polishVoice } from "./mix";
import { extractMasterHints, masterAudio } from "./master-audio";
import { boardTable, preflight } from "./qa/preflight";
import { checkActions } from "./qa/action-check";
import { loadActionManifest, mayRenderCandidate, actionExitCode } from "./qa/action-policy";
import { fileHash, engineHash, type CandidateProof } from "./qa/render-proof";
import { W, H } from "../src/theme";
import { proxy, proxyTable } from "./qa/proxy";
import { openStudio } from "./qa/frames";
import { evaluate, report, verdict, type Facts, type ProxyFacts } from "./qa/gates";
import { gateFile } from "./quality-gate";
import { ff } from "./qa/ff";
import { measureAudio } from "./qa/metrics";

const args = process.argv.slice(2);
const storyPath = args.find((a) => !a.startsWith("--"));
const flag = (f: string) => args.includes(f);
if (!storyPath) {
  console.error("usage: npm run make -- stories/<story>.json [--preview] [--check] [--stills] [--sound] [--no-tts] [--no-proxy] [--quick] [--force] [--strict]");
  process.exit(1);
}
const log = (s: string) => console.log(`\x1b[36m▸\x1b[0m ${s}`);
const warn = (s: string) => console.log(`\x1b[33m  ⚠ ${s}\x1b[0m`);
const tty = process.stdout.isTTY ?? false;
// Read the mandatory contract before TTS/mixing/rendering consumes resources.
const actionsPath = storyPath.replace(/\.json$/, ".actions.json");
let actions: unknown;
try { actions = loadActionManifest(actionsPath); }
catch (e) { console.error(String(e)); process.exit(2); }
const draft = flag("--draft"), previewRequested = flag("--preview");

// ---------------------------------------------------------------- 1-3. validate, narration, timeline
ensureSounds(log);
const p = prepare(storyPath, { tts: !flag("--no-tts"), log });
const { slug, outDir, timeline } = p;

// ---------------------------------------------------------------- 4. voice chain and mix levels
let voiceLufs: number | null = null;
if (timeline.voiceSrc) {
  const wav = `voice/${slug}.wav`;
  voiceLufs = await polishVoice(path.join(root, "public", timeline.voiceSrc), path.join(root, "public", wav), log);
  timeline.voiceSrc = wav;
}
timeline.mix = await mixFor(p, voiceLufs, log);
fs.writeFileSync(path.join(outDir, "timeline.json"), JSON.stringify(timeline, null, 1));
log(`timeline: ${(timeline.durationInFrames / timeline.fps).toFixed(1)} s, ${timeline.shots.reduce((n, s) => n + (s.setups?.length ?? 1), 0)} camera set-ups, ${timeline.sfx.length} sound cues, ${timeline.ambience?.length ?? 0} ambience bed(s)`);

// ---------------------------------------------------------------- 5. the storyboard against the gates (no rendering)
const board = preflight(p);
fs.writeFileSync(path.join(outDir, "board.json"), JSON.stringify(board.facts, null, 1));
console.log(`\n${boardTable(board.rows)}\n`);
if (board.changes.length) console.log(`  What the engine did on its own to carry the story as written:\n${board.changes.map((c) => `    • ${c}`).join("\n")}\n`);
for (const h of board.facts.hookProblems) console.log(`\x1b[31m  hook:\x1b[0m ${h}`);
for (const h of board.facts.storyProblems) console.log(`\x1b[33m  story:\x1b[0m ${h}`);
if (board.facts.flat.length) warn(`shots ${board.facts.flat.join(", ")} use a flat 2D background: no real light, shadow or distance there. Give them a "location".`);
// ---------------------------------------------------------------- clause/action contract
const actionCheck = checkActions(timeline, actions);
fs.writeFileSync(path.join(outDir, "actions-check.json"), JSON.stringify(actionCheck, null, 2));
for (const row of actionCheck.rows) {
  console.log(`  ${row.status} #${row.sentence} ${row.action}`);
  for (const e of row.evidence) console.log(`      ${e}`);
}
if (!mayRenderCandidate(actionCheck, { draft, preview: previewRequested, force: flag("--force"), diagnostic: flag("--sound") || flag("--stills") })) {
  console.error("Action contract failed. --force cannot bypass it. Fix it, or use --draft for an explicitly unapproved inspection candidate.");
  process.exit(2);
}
if (!actionCheck.ok) warn("Some actions are failed or unverified. This run cannot deliver a final until the failures and visual review are resolved.");
const facts: Facts = { board: board.facts };
const stopIfFloorFails = (stage: string) => {
  const failed = verdict(evaluate(facts)).floorFailed;
  if (!failed.length) return;
  console.log(report(evaluate(facts).filter((r) => r.value !== undefined), tty));
  if (draft || previewRequested || flag("--force")) { warn(`${stage}: ${failed.length} floor gate(s) fail, rendering anyway because of --force`); return; }
  console.error(`\n\x1b[31m${stage}: ${failed.length} floor gate(s) fail (${failed.map((r) => r.gate.id).join(", ")}). Fix the story, or pass --force to render anyway.\x1b[0m`);
  process.exit(2);
};
if (!flag("--sound") && !flag("--stills")) stopIfFloorFails("storyboard check"); // stills and sound are tools for fixing a story, so they always run

// ---------------------------------------------------------------- sound only: the whole mix without a picture, mastered and measured
if (flag("--sound")) {
  const serveUrl = await bundleProject(), inputProps = { ...timeline, qa: "sound" } as unknown as Record<string, unknown>;
  const composition = await selectComposition({ serveUrl, id: "Story", inputProps });
  const wav = path.join(outDir, "sound.wav"), out = path.join(outDir, `${slug}-sound.m4a`);
  await renderMedia({ composition, serveUrl, codec: "wav", outputLocation: wav, inputProps, concurrency: 1 });
  await masterAudio(wav, out, log, extractMasterHints(timeline));
  fs.rmSync(wav, { force: true });
  const results = evaluate({ audio: await measureAudio(out), board: board.facts }).filter((r) => r.gate.group === "Sound");
  console.log(report(results, tty));
  log(`sound → ${path.relative(root, out)}`);
  process.exit(results.some((r) => r.floor === "fail") ? 2 : 0);
}

// ---------------------------------------------------------------- stills only
if (flag("--stills")) {
  const dir = path.join(outDir, "stills");
  fs.rmSync(dir, { recursive: true, force: true });
  const studio = await openStudio(p.uses3d);
  for (const s of timeline.shots) {
    const starts = s.setups?.length ? s.setups : [0];
    for (const [k, from] of starts.entries()) {
      const to = k + 1 < starts.length ? starts[k + 1] : s.duration;
      await studio.draw(timeline, s.from + Math.floor(from + (to - from) * 0.6), path.join(dir, `shot${String(s.index).padStart(2, "0")}-${k + 1}.jpg`), 0.5);
    }
  }
  await studio.close();
  log(`stills → ${path.relative(root, dir)}`);
  process.exit(0);
}

// ---------------------------------------------------------------- 6. small test renders: world share, light, shadow (and motion with --check)
const cached = path.join(outDir, "proxy.json");
if (!flag("--no-proxy")) {
  const run = await proxy(p, { motion: flag("--check"), quick: flag("--quick"), log });
  facts.proxy = run.facts;
  console.log(`\n${proxyTable(run.shots)}\n`);
  log(`contact sheet for the eye checks → ${path.relative(root, path.join(outDir, "proxy-sheet.jpg"))}`);
  stopIfFloorFails("test renders");
} else {
  fs.rmSync(cached, { force: true }); // an old measurement must not vouch for a new cut
  warn("test renders skipped: world share, light and shadow are predicted from the layout, not measured");
}
if (flag("--check")) {
  const results = evaluate(facts).filter((r) => r.value !== undefined);
  console.log(report(results, tty));
  const v = verdict(results);
  process.exit(!actionCheck.ok || v.floorFailed.length ? 2 : flag("--strict") && v.stretchMissed.length ? 3 : 0);
}

// ---------------------------------------------------------------- 7. render
log(`bundling… (WebGL: ${p.uses3d ? glBackend() : "not needed"})`);
const serveUrl = await bundleProject();
const inputProps = timeline as unknown as Record<string, unknown>;
const chromiumOptions = renderOptions(p.uses3d);
// The picture typeface (signs, cards, shirt numbers) is a web font, so one dropped connection shouldn't end the run.
const withRetry = async <T>(job: () => Promise<T>, tries = 3): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try { return await job(); } catch (e) {
      if (attempt >= tries) throw e;
      log(`render failed (${(e as Error).message.slice(0, 80)}), retrying…`);
    }
  }
};
const composition = await withRetry(() => selectComposition({ serveUrl, id: "Story", inputProps, chromiumOptions, browserExecutable }));
const preview = flag("--preview");
const rawOut = path.join(outDir, "raw.mkv"); // H.264 with uncompressed sound: the master below is the only lossy audio step
let last = -1;
await withRetry(() => renderMedia({
  composition, serveUrl, codec: "h264-mkv", audioCodec: "pcm-16", outputLocation: rawOut, inputProps, chromiumOptions, browserExecutable,
  scale: preview ? 0.5 : 1, crf: preview ? 26 : 12, concurrency: renderConcurrency(p.uses3d),
  onProgress: ({ progress }) => {
    const q = Math.floor(progress * 20);
    if (q !== last) { last = q; process.stdout.write(`\r  rendering ${"█".repeat(q)}${"░".repeat(20 - q)} ${Math.round(progress * 100)}%`); }
  },
}));
process.stdout.write("\n");

// ---------------------------------------------------------------- 8. audio master: -14 LUFS, <= -2 dBTP, dynamic LRA >= 4 LU & YouTube Shorts crisp BT.709 yuv420p
log("mastering the sound…");
const m4a = path.join(outDir, "master.m4a");
await masterAudio(rawOut, m4a, log, extractMasterHints(timeline));
const final = path.join(outDir, `${slug}${preview ? "-preview" : "-candidate"}.mp4`);
const vf = preview
  ? "scale=out_range=tv:out_color_matrix=bt709,format=yuv420p"
  : "unsharp=3:3:0.26:3:3:0.0,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p";
await ff([
  "-y", "-v", "error", "-i", rawOut, "-i", m4a,
  "-map", "0:v:0", "-map", "1:a:0",
  "-vf", vf,
  "-fps_mode", "cfr", "-r", "30",
  "-c:v", "libx264",
  "-preset", preview ? "fast" : "medium",
  "-crf", preview ? "24" : "15",
  "-profile:v", "high", "-level", "4.2",
  "-tune", "animation",
  "-x264-params", "ref=4:bframes=2:keyint=15:min-keyint=15:scenecut=0:deblock=0,0",
  "-maxrate", "18M", "-bufsize", "36M",
  "-pix_fmt", "yuv420p",
  "-color_range", "tv",
  "-colorspace", "bt709",
  "-color_primaries", "bt709",
  "-color_trc", "bt709",
  "-c:a", "copy", "-movflags", "+faststart", final,
]);
fs.rmSync(rawOut, { force: true });
fs.rmSync(m4a, { force: true });

// ---------------------------------------------------------------- 9. the gate
const gate = await gateFile(final, { board: board.facts, proxy: facts.proxy as ProxyFacts | undefined });
console.log(`\n${path.relative(root, final)}`);
console.log(report(gate.results, tty));
const v = verdict(gate.results);
const technicalPassed = v.floorFailed.length === 0;
fs.writeFileSync(path.join(outDir, "gate.json"), JSON.stringify({ file: path.basename(final), technicalPassed, readyForDelivery: false, actionCheck, floorFailed: v.floorFailed.map((r) => r.gate.id), results: gate.results.map((r) => ({ id: r.gate.id, value: r.value, floor: r.floor, stretch: r.stretch })), facts: gate.facts }, null, 2));
const proof: CandidateProof = { version: 1, candidate: path.basename(final), candidateSha256: fileHash(final), timelineSha256: fileHash(path.join(outDir, "timeline.json")), actionsSha256: fileHash(actionsPath), engineSha256: engineHash(root), technicalPassed, width: preview ? W / 2 : W, height: preview ? H / 2 : H, fps: timeline.fps, durationInFrames: timeline.durationInFrames };
fs.writeFileSync(path.join(outDir, "candidate.json"), JSON.stringify(proof, null, 2));
fs.writeFileSync(path.join(outDir, "review-template.json"), JSON.stringify({ ...proof, reviewer: "", watchedFullVideo: false, listenedFullAudio: false, checks: actionCheck.rows.map((r) => ({ sentence: r.sentence, action: r.action, passed: false, frames: r.frames ?? [], observations: "" })) }, null, 2));

if (v.floorFailed.length) {
  console.error(`\n\x1b[31mNOT READY TO PUBLISH: ${v.floorFailed.map((r) => r.gate.id).join(", ")}\x1b[0m  (the file is kept for inspection: ${path.relative(root, final)})`);
  process.exit(2);
}
log(`candidate → ${path.relative(root, final)}`);
warn("Visual/audio review required. Inspect the actual candidate, complete review-template.json honestly, then npm run finalize -- <outDir> <actions.json> <review.json>.");
process.exit(actionExitCode(actionCheck) || (flag("--strict") && v.stretchMissed.length ? 3 : 2));
