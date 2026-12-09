import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { CheckResult } from "./action-check";

export const fileHash = (file: string): string => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
export function engineHash(root: string): string {
  const files: string[] = [];
  const visit = (dir: string) => { for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) visit(p); else if (/\.(tsx?|json|py)$/.test(e.name)) files.push(p); } };
  visit("src"); visit("scripts");
  files.push("package.json", "package-lock.json", "remotion.config.ts");
  const hash = crypto.createHash("sha256");
  for (const p of files.sort()) hash.update(p).update("\0").update(fs.readFileSync(path.join(root, p))).update("\0");
  return hash.digest("hex");
}
export type CandidateProof = {
  version: 1; candidate: string; candidateSha256: string; timelineSha256: string; actionsSha256: string; engineSha256: string;
  technicalPassed: boolean; width: number; height: number; fps: number; durationInFrames: number;
};
export type VisualReview = {
  candidateSha256: string; timelineSha256: string; actionsSha256: string; engineSha256: string;
  reviewer: string; watchedFullVideo: boolean; listenedFullAudio: boolean;
  checks: { sentence: number; action: string; passed: boolean; frames: number[]; observations: string }[];
};
export function validateReview(proof: CandidateProof, result: CheckResult, review: VisualReview): string[] {
  const problems: string[] = [];
  if (!result.structuralOk) problems.push("structural action FAIL cannot be overridden by review or --force");
  if (!proof.technicalPassed) problems.push("technical quality gates failed");
  if (proof.width !== 1080 || proof.height !== 1920) problems.push("final must be 1080x1920; previews cannot be promoted");
  for (const key of ["candidateSha256", "timelineSha256", "actionsSha256", "engineSha256"] as const) if (!review || review[key] !== proof[key]) problems.push(`review is stale: ${key} mismatch`);
  if (!review?.reviewer?.trim() || review.watchedFullVideo !== true || review.listenedFullAudio !== true) problems.push("named reviewer must watch full video and listen to full audio");
  const expected = result.rows;
  if (!Array.isArray(review?.checks) || review.checks.length !== expected.length) problems.push("one visual review per action row is required");
  expected.forEach((row, i) => {
    const check = review?.checks?.[i];
    if (!check || check.sentence !== row.sentence || check.action !== row.action || check.passed !== true || typeof check.observations !== "string" || check.observations.trim().length < 20 || !Array.isArray(check.frames) || !check.frames.every((f) => Number.isInteger(f) && f >= 0 && f < proof.durationInFrames) || !row.frames?.every((f) => check.frames.includes(f))) problems.push(`row ${i} #${row.sentence} ${row.action}: inspect required frames and record concrete visual/audio findings`);
  });
  return problems;
}
