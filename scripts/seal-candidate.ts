// Use after an external checkpoint/chunk renderer has muxed the whole episode.
// This gives that path the same action/technical/review gates as make.ts.
import fs from "node:fs";
import path from "node:path";
import { checkActions } from "./qa/action-check";
import { loadActionManifest } from "./qa/action-policy";
import { engineHash, fileHash, type CandidateProof } from "./qa/render-proof";
import { verifyMedia } from "./finalize";
import { gateFile } from "./quality-gate";
import { verdict } from "./qa/gates";
import type { Timeline } from "../src/schema";

try {
  const [candidate, outDir, actionsFile] = process.argv.slice(2);
  if (!candidate || !outDir || !actionsFile || !/^[a-zA-Z0-9_-]+-candidate\.mp4$/.test(path.basename(candidate))) throw new Error("usage: npm run seal -- <slug-candidate.mp4> <outDir> <actions.json>");
  if (path.dirname(path.resolve(candidate)) !== path.resolve(outDir)) throw new Error("candidate must be inside outDir");
  const timelineFile = path.join(outDir, "timeline.json"), tl: Timeline = JSON.parse(fs.readFileSync(timelineFile, "utf8"));
  const actionCheck = checkActions(tl, loadActionManifest(actionsFile));
  fs.writeFileSync(path.join(outDir, "actions-check.json"), JSON.stringify(actionCheck, null, 2));
  if (!actionCheck.structuralOk) throw new Error("structural actions failed; inspect actions-check.json, no force bypass");
  const root = path.resolve(import.meta.dirname, ".."), proof: CandidateProof = { version: 1, candidate: path.basename(candidate), candidateSha256: fileHash(candidate), timelineSha256: fileHash(timelineFile), actionsSha256: fileHash(actionsFile), engineSha256: engineHash(root), technicalPassed: false, width: 1080, height: 1920, fps: tl.fps, durationInFrames: tl.durationInFrames };
  verifyMedia(candidate, proof);
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(outDir, name), "utf8"));
  const proxyFile = path.join(outDir, "proxy.json");
  const gate = await gateFile(candidate, { board: read("board.json"), proxy: fs.existsSync(proxyFile) ? read("proxy.json") : undefined });
  proof.technicalPassed = verdict(gate.results).floorFailed.length === 0;
  fs.writeFileSync(path.join(outDir, "gate.json"), JSON.stringify({ technicalPassed: proof.technicalPassed, readyForDelivery: false, actionCheck, results: gate.results, facts: gate.facts }, null, 2));
  fs.writeFileSync(path.join(outDir, "candidate.json"), JSON.stringify(proof, null, 2));
  fs.writeFileSync(path.join(outDir, "review-template.json"), JSON.stringify({ ...proof, reviewer: "", watchedFullVideo: false, listenedFullAudio: false, checks: actionCheck.rows.map((r) => ({ sentence: r.sentence, action: r.action, passed: false, frames: r.frames ?? [], observations: "" })) }, null, 2));
  console.log("Candidate sealed for review, not final. Inspect this exact MP4 and all required frames/audio before finalize.");
  process.exitCode = 2;
} catch (e) { console.error(`BLOCKED: ${(e as Error).message}`); process.exitCode = 2; }
