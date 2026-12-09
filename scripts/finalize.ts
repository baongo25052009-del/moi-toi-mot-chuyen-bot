import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { checkActions } from "./qa/action-check";
import { loadActionManifest } from "./qa/action-policy";
import { engineHash, fileHash, validateReview, type CandidateProof, type VisualReview } from "./qa/render-proof";

export function verifyMedia(candidate: string, proof: CandidateProof): void {
  const data = JSON.parse(execFileSync(process.env.BEAN_FFPROBE ?? "ffprobe", ["-v", "error", "-count_frames", "-show_streams", "-of", "json", candidate], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  const video = data.streams?.find((s: { codec_type: string }) => s.codec_type === "video"), audio = data.streams?.find((s: { codec_type: string }) => s.codec_type === "audio");
  const fraction = String(video?.r_frame_rate ?? "0/1").split("/").map(Number), fps = fraction[0] / fraction[1];
  if (!video || video.width !== proof.width || video.height !== proof.height || Math.abs(fps - proof.fps) > 1e-5 || Number(video.nb_read_frames) !== proof.durationInFrames || !audio) throw new Error("actual MP4 dimensions/fps/frame count/audio disagree with render proof");
}

export function finalize(outDir: string, actionsFile: string, reviewFile: string, root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")): string {
  const proof: CandidateProof = JSON.parse(fs.readFileSync(path.join(outDir, "candidate.json"), "utf8"));
  if (proof.version !== 1 || !/^[a-zA-Z0-9_-]+-candidate\.mp4$/.test(proof.candidate)) throw new Error("invalid candidate name; preview/draft cannot be mistaken for final");
  const candidate = path.join(outDir, proof.candidate), timelineFile = path.join(outDir, "timeline.json");
  if (proof.candidateSha256 !== fileHash(candidate) || proof.timelineSha256 !== fileHash(timelineFile) || proof.actionsSha256 !== fileHash(actionsFile) || proof.engineSha256 !== engineHash(root)) throw new Error("candidate/timeline/actions/code changed after render; re-render and re-review");
  const tl = JSON.parse(fs.readFileSync(timelineFile, "utf8"));
  if (!tl.voiceSrc || !tl.words?.length || proof.fps !== tl.fps || proof.durationInFrames !== tl.durationInFrames) throw new Error("final needs real narration and word clock, never estimated --no-tts timings");
  const result = checkActions(tl, loadActionManifest(actionsFile));
  const review: VisualReview = JSON.parse(fs.readFileSync(reviewFile, "utf8"));
  const problems = validateReview(proof, result, review);
  if (problems.length) throw new Error(problems.join("\n"));
  verifyMedia(candidate, proof);
  const final = path.join(outDir, proof.candidate.replace(/-candidate\.mp4$/, ".mp4"));
  if (fs.existsSync(final)) fs.copyFileSync(final, `${final}.previous-${Date.now()}`);
  const temp = `${final}.approving-${process.pid}`;
  fs.copyFileSync(candidate, temp); fs.renameSync(temp, final);
  fs.writeFileSync(path.join(outDir, "delivery.json"), JSON.stringify({ readyForDelivery: true, file: path.basename(final), proof, actionCheck: result, review }, null, 2));
  return final;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [outDir, actionsFile, reviewFile] = process.argv.slice(2);
    if (!outDir || !actionsFile || !reviewFile) throw new Error("usage: npm run finalize -- <outDir> <actions.json> <review.json>");
    console.log(`Reviewed final: ${finalize(outDir, actionsFile, reviewFile)}`);
  } catch (e) { console.error(`BLOCKED: ${(e as Error).message}`); process.exitCode = 2; }
}
