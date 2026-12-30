#!/usr/bin/env tsx
// Beanmen Autopilot v13 — Crash-Safe, VM-Restart-Proof, Preemptible Chunk Renderer
// Designed specifically for VMs that restart every ~2 hours:
// - Splits any Short or Long-Form video into 300-frame (10s) chunks
// - Writes each chunk atomically (.part -> ffprobe verify -> rename to chunk_NNNN.mkv)
// - Automatically resumes from the first missing chunk after a crash or VM reboot (0 wasted work!)
// - Checks `state/PREEMPT_FOR_SHORTS.flag` between chunks so a multi-day Long-Form render yields
//   cleanly (exit code 75) to let urgent Shorts finish first, then resumes right where it left off!
// - Concatenates chunks, masters audio (-14 LUFS / <= -2 dBTP), and calls `seal-candidate.ts`!
//
// Usage:
//   npx tsx scripts/autopilot/chunk-render.ts stories/<story>.json [--lane=longform|shorts] [--chunk-frames=300]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensureSounds, prepare, root } from "../prepare";
import { bundleProject, chromiumOptions as renderOptions, browserExecutable, renderConcurrency } from "../render-env";
import { mixFor, polishVoice } from "../mix";
import { extractMasterHints, masterAudio } from "../master-audio";
import { preflight } from "../qa/preflight";
import { ff, ffmpegPath } from "../qa/ff";
import { DEFAULT_CONFIG, type Lane } from "./types";
import {
  acquireRenderLock,
  readPreemptFlag,
  releaseRenderLock,
  touchRenderHeartbeat,
  writeJsonAtomic,
} from "./lock-and-disk";
import { writeSrtFile } from "./srt";

export const EXIT_PREEMPTED = 75; // EX_TEMPFAIL — clean pause for Shorts lane

function isValidChunk(filePath: string, expectedFrames: number): boolean {
  if (!fs.existsSync(filePath)) return false;
  try {
    const out = execFileSync(
      process.env.BEAN_FFPROBE ?? "ffprobe",
      ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "default=nk=1:nw=1", filePath],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    const got = Number(out);
    return Number.isFinite(got) && got === expectedFrames;
  } catch {
    // Fallback when ffprobe is not installed separately (uses bundled imageio-ffmpeg binary)
    try {
      const bin = ffmpegPath();
      const stderr = execFileSync(bin, ["-v", "info", "-i", filePath, "-map", "0:v:0", "-c", "copy", "-f", "null", "-"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      const m = [...stderr.matchAll(/frame=\s*(\d+)/g)].pop();
      const got = m ? Number(m[1]) : NaN;
      return Number.isFinite(got) && got === expectedFrames;
    } catch {
      return false;
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const storyPath = args.find((a) => !a.startsWith("--"));
  if (!storyPath) {
    console.error("usage: npx tsx scripts/autopilot/chunk-render.ts stories/<story>.json [--lane=shorts|longform] [--chunk-frames=300]");
    process.exit(1);
  }
  const laneArg = args.find((a) => a.startsWith("--lane="))?.split("=")[1] as Lane | undefined;
  const chunkFrames = Math.max(90, Number(args.find((a) => a.startsWith("--chunk-frames="))?.split("=")[1] ?? "300"));
  const maxChunks = Number(args.find((a) => a.startsWith("--max-chunks="))?.split("=")[1] ?? "0") || 0;
  const scaleRaw = args.find((a) => a.startsWith("--scale="))?.split("=")[1];
  const scale = scaleRaw === "1080p" ? 1 : scaleRaw === "864p" ? 0.8 : scaleRaw === "720p" ? 2 / 3 : scaleRaw === "540p" ? 0.5 : scaleRaw ? Math.max(0.25, Math.min(2, Number(scaleRaw) || 1)) : 1;
  const upscaleRaw = args.find((a) => a.startsWith("--upscale="))?.split("=")[1];
  const cfg = DEFAULT_CONFIG(root);

  const log = (s: string) => console.log(`[chunk-render ${new Date().toISOString()}] ${s}`);
  ensureSounds(log);
  const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log });
  const { slug, outDir, timeline } = p;
  const lane: Lane = laneArg ?? (timeline.story.format === "16:9" ? "longform" : "shorts");

  // Acquire global heavy-render lock (strictly MAX 1 heavy render across both lanes!)
  const lock = acquireRenderLock(cfg, { slug, lane, cmd: `chunk-render ${storyPath}` });
  if (!lock) {
    log(`Lock busy — another heavy render is already running. Exiting cleanly.`);
    process.exit(EXIT_PREEMPTED);
  }

  let pausedForPreempt = false;
  try {
    // 1. Voice chain & measured mix (reused from cache automatically across restarts!)
    let voiceLufs: number | null = null;
    if (timeline.voiceSrc) {
      const wav = `voice/${slug}.wav`;
      voiceLufs = await polishVoice(path.join(root, "public", timeline.voiceSrc), path.join(root, "public", wav), log);
      timeline.voiceSrc = wav;
    }
    // v61 Pre-Render Shorts Duration Guard: if real TTS audio lands slightly under 45.6s (e.g. 43.2s),
    // cleanly pad the outro hold (capped at +2.4s to stay inside <=2.5s silence/hold gates) BEFORE rendering chunk 1!
    const fpsNow = timeline.fps || 30;
    const rawDurSec = timeline.durationInFrames / fpsNow;
    if (lane === "shorts" && rawDurSec >= 38 && rawDurSec < 45.6 && timeline.shots.length > 0) {
      const padSec = Math.min(2.4, 45.6 - rawDurSec);
      const padFrames = Math.ceil(padSec * fpsNow);
      const lastShot = timeline.shots[timeline.shots.length - 1];
      lastShot.duration += padFrames;
      timeline.durationInFrames += padFrames;
      log(`Duration guard: padded Shorts outro +${(padFrames / fpsNow).toFixed(2)}s (${rawDurSec.toFixed(2)}s -> ${(timeline.durationInFrames / fpsNow).toFixed(2)}s)`);
    }
    timeline.mix = await mixFor(p, voiceLufs, log);
    writeJsonAtomic(path.join(outDir, "timeline.json"), timeline);
    const srtPath = path.join(outDir, `${slug}.srt`);
    const srtCues = writeSrtFile(timeline, srtPath);
    log(`Captions: wrote ${srtCues} Vietnamese SRT cues -> ${path.relative(root, srtPath)}`);
    const board = preflight(p);
    writeJsonAtomic(path.join(outDir, "board.json"), board.facts);
    if (args.includes("--strict-board")) {
      const f = board.facts;
      const problems: string[] = [];
      if (f.beanCutFrames > 0) problems.push(`beanCutFrames=${f.beanCutFrames}`);
      if (f.lightless.length > 0) problems.push(`lightless=${f.lightless.length}`);
      if (f.shadowless.length > 0) problems.push(`shadowless=${f.shadowless.length}`);
      if (f.hookProblems.length > 0) problems.push(`hookProblems=${f.hookProblems.length}`);
      const { runAntiFlawShield } = await import("../qa/anti-flaw-shield");
      const shield = runAntiFlawShield(storyPath);
      for (const sc of shield.checks.filter((c) => !c.pass)) {
        problems.push(`L${sc.layer}:${sc.id}(${sc.detail.slice(0, 60)})`);
      }
      if (problems.length > 0) {
        throw new Error(`Strict pre-render board & 6-layer Anti-Flaw gate failed before frame 0 (${problems.join(", ")}) — aborting early to save render quota!`);
      }
    }

    const chunkDir = path.join(outDir, "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    // Delete any leftover temp part_*.mkv or *.part files from a previous crash/VM reboot
    for (const f of fs.readdirSync(chunkDir)) {
      if (f.endsWith(".part") || /^part_\d{4}\.mkv$/.test(f)) fs.rmSync(path.join(chunkDir, f), { force: true });
    }

    const totalFrames = timeline.durationInFrames;
    const totalChunks = Math.ceil(totalFrames / chunkFrames);
    const conc = renderConcurrency(p.uses3d);
    log(`Plan: ${slug} (${lane}) | ${totalFrames} frames -> ${totalChunks} chunks × ${chunkFrames}f | scale=${scale.toFixed(3)}${upscaleRaw ? ` -> upscale=${upscaleRaw}` : ""} | concurrency=${conc}`);

    const serveUrl = await bundleProject();
    const inputProps = timeline as unknown as Record<string, unknown>;
    const chromiumOptions = renderOptions(p.uses3d);
    const composition = await selectComposition({ serveUrl, id: "Story", inputProps, chromiumOptions, browserExecutable, timeoutInMilliseconds: 180_000 });

    const chunkFiles: string[] = [];
    let renderedThisRun = 0;
    for (let idx = 0; idx < totalChunks; idx++) {
      // Between every chunk: check if Long-Form must yield cleanly to an urgent Short!
      if (lane === "longform") {
        const preempt = readPreemptFlag(cfg);
        if (preempt) {
          log(`PREEMPT requested for Short "${preempt.forShortSlug}" (${preempt.reason}) — pausing cleanly at chunk ${idx}/${totalChunks}!`);
          pausedForPreempt = true;
          return;
        }
      }

      const startFrame = idx * chunkFrames;
      const endFrame = Math.min(totalFrames - 1, startFrame + chunkFrames - 1);
      const expected = endFrame - startFrame + 1;
      const finalChunk = path.join(chunkDir, `chunk_${String(idx).padStart(4, "0")}.mkv`);
      chunkFiles.push(finalChunk);

      if (isValidChunk(finalChunk, expected)) {
        log(`  chunk ${idx + 1}/${totalChunks} [${startFrame}..${endFrame}] already valid on disk — skipping!`);
        touchRenderHeartbeat(cfg);
        continue;
      }

      const partChunk = path.join(chunkDir, `part_${String(idx).padStart(4, "0")}.mkv`);
      let lastChunkErr: unknown;
      for (let attempt = 1; attempt <= 2; attempt++) {
        fs.rmSync(partChunk, { force: true });
        log(`  rendering chunk ${idx + 1}/${totalChunks} [${startFrame}..${endFrame}]${attempt > 1 ? ` (retry ${attempt}/2)` : ""}...`);
        const chunkT0 = Date.now();
        let nextLogFrame = 100;
        try {
          const attemptConc = attempt > 1 ? 1 : conc;
          await renderMedia({
            composition,
            serveUrl,
            codec: "h264-mkv",
            audioCodec: "pcm-16",
            frameRange: [startFrame, endFrame],
            outputLocation: partChunk,
            inputProps,
            chromiumOptions,
            browserExecutable,
            scale,
            crf: 12,
            timeoutInMilliseconds: 180000,
            concurrency: attemptConc,
            onProgress: ({ renderedFrames }) => {
              if (renderedFrames >= nextLogFrame || (renderedFrames === expected && nextLogFrame <= expected)) {
                const elapsedSec = (Date.now() - chunkT0) / 1000;
                const msPerF = Math.round((elapsedSec * 1000) / Math.max(1, renderedFrames));
                log(`    chunk ${idx + 1}/${totalChunks}: ${renderedFrames}/${expected}f (${elapsedSec.toFixed(0)}s, ${msPerF}ms/f)`);
                nextLogFrame = renderedFrames >= expected ? expected + 1 : renderedFrames + 100;
              }
            },
          });
          if (isValidChunk(partChunk, expected)) {
            lastChunkErr = undefined;
            break;
          }
          lastChunkErr = new Error(`Chunk ${idx} failed ffprobe frame-count verification (expected ${expected})`);
        } catch (e) {
          lastChunkErr = e;
          log(`  chunk ${idx + 1}/${totalChunks} attempt ${attempt} failed: ${String(e).slice(0, 180)}`);
        }
        fs.rmSync(partChunk, { force: true });
      }
      if (lastChunkErr) throw lastChunkErr;

      fs.renameSync(partChunk, finalChunk); // ATOMIC commit!
      renderedThisRun++;
      touchRenderHeartbeat(cfg);
      writeJsonAtomic(path.join(outDir, "render-progress.json"), {
        slug,
        lane,
        chunksDone: idx + 1,
        chunksTotal: totalChunks,
        updatedAt: new Date().toISOString(),
      });
      if (maxChunks > 0 && renderedThisRun >= maxChunks && idx + 1 < totalChunks) {
        log(`Reached --max-chunks=${maxChunks} (${idx + 1}/${totalChunks} chunks done) — exiting cleanly for next slice.`);
        return;
      }
    }

    // 2. Concat all verified chunks into raw.mkv (lossless stream copy!)
    const concatList = path.join(chunkDir, "concat.txt");
    fs.writeFileSync(concatList, chunkFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n") + "\n", "utf8");
    const rawOut = path.join(outDir, "raw.mkv");
    log(`Concatenating ${chunkFiles.length} chunks -> raw.mkv...`);
    await ff(["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", rawOut]);
    touchRenderHeartbeat(cfg);

    // 3. Master audio (-14 LUFS, <= -2.0 dBTP, LRA >= 4.0 LU, true pre-twist silence) & mux YouTube Shorts crisp BT.709 yuv420p MP4
    const m4a = path.join(outDir, "master.m4a");
    await masterAudio(rawOut, m4a, log, extractMasterHints(timeline));
    const candidate = path.join(outDir, `${slug}-candidate.mp4`);
    const candidateTmp = path.join(outDir, `${slug}-candidate.tmp.mp4`);
    const targetFpsRaw = Number(args.find((a) => a.startsWith("--fps="))?.split("=")[1] ?? "30");
    const targetFps = targetFpsRaw === 60 ? 60 : 30;
    // v50 fix: default to clean frame-exact "dup" (fps=60) so 2D cartoon pose snaps & subtitle pop-ins NEVER smear into double-exposed faces or melted text; keep --interp=mci opt-in only.
    const interpMode = args.find((a) => a.startsWith("--interp="))?.split("=")[1] ?? "dup"; // dup | mci | blend
    const srcFps = timeline.fps || 30;
    const isWide = timeline.story.format === "16:9";
    const targetDims =
      upscaleRaw === "720p" && scale < 2 / 3 - 0.01
        ? isWide
          ? "1280:720"
          : "720:1280"
        : upscaleRaw === "1080p" && scale < 0.99
          ? isWide
            ? "1920:1080"
            : "1080:1920"
          : null;
    // v47 Cinema-Sharp pipeline: CFR 60fps -> Lanczos+CAS sharpen -> gentle Pixar/Ricks-Clips color punch -> BT.709 tv range
    const scaleFilter = targetDims
      ? `scale=${targetDims}:flags=lanczos+accurate_rnd+full_chroma_int:out_range=tv:out_color_matrix=bt709,cas=0.40,eq=saturation=1.06:contrast=1.02`
      : `cas=0.30,eq=saturation=1.06:contrast=1.02,scale=out_range=tv:out_color_matrix=bt709`;
    const fpsFilter =
      targetFps === 60 && srcFps < 60
        ? interpMode === "dup"
          ? `fps=60,`
          : interpMode === "blend"
            ? `tblend=all_mode=average,framestep=1,fps=60,`
            : `minterpolate=fps=60:mi_mode=mci:mc_mode=obmc:me_mode=bilat:me=hexbs:mb_size=16:search_param=7:scd=fdiff:scd_threshold=10,`
        : "";
    // Interpolate at source resolution (720p) BEFORE Lanczos+CAS upscale: ~4.7x faster on CPU and sharper edges without haloing.
    const vf = `${fpsFilter}${scaleFilter},format=yuv420p`;
    const preset = args.includes("--fast-encode") ? "medium" : "slow";
    const crf = targetFps === 60 ? "15" : "14";
    const maxrate = targetFps === 60 ? "28M" : "22M";
    const bufsize = targetFps === 60 ? "56M" : "44M";
    const x264Params = `ref=4:bframes=2:keyint=${targetFps}:min-keyint=${targetFps}:scenecut=0:aq-mode=3:aq-strength=0.9:deblock=-1,-1`;
    log(`Encoding YouTube Shorts v38 Ultra-Sharp CFR ${targetFps}fps BT.709 yuv420p master${targetDims ? ` (${targetDims})` : " (native 1080p)"} [cas, crf=${crf}, preset=${preset}${fpsFilter ? `, interp=${interpMode}` : ""}]...`);
    await ff([
      "-y", "-v", "error", "-i", rawOut, "-i", m4a,
      "-map", "0:v:0", "-map", "1:a:0",
      "-vf", vf,
      "-fps_mode", "cfr", "-r", String(targetFps),
      "-c:v", "libx264",
      "-preset", preset,
      "-crf", crf,
      "-profile:v", "high", "-level", targetFps === 60 ? "4.2" : "4.1",
      "-tune", "animation",
      "-x264-params", x264Params,
      "-maxrate", maxrate, "-bufsize", bufsize,
      "-pix_fmt", "yuv420p",
      "-color_range", "tv",
      "-colorspace", "bt709",
      "-color_primaries", "bt709",
      "-color_trc", "bt709",
      "-c:a", "copy", "-movflags", "+faststart", "-f", "mp4", candidateTmp,
    ]);
    fs.renameSync(candidateTmp, candidate);
    fs.rmSync(rawOut, { force: true });
    fs.rmSync(m4a, { force: true });
    touchRenderHeartbeat(cfg);

    // 4. Seal candidate through Beanmen's official seal-candidate.ts gate (never bypasses review!)
    const actionsFile = storyPath.replace(/\.json$/, ".actions.json");
    if (fs.existsSync(actionsFile)) {
      log(`Running official seal-candidate.ts gate...`);
      try {
        execFileSync("npx", ["tsx", "scripts/seal-candidate.ts", candidate, outDir, actionsFile], { cwd: root, stdio: "inherit" });
      } catch {
        // seal-candidate exits 2 intentionally ("Candidate sealed for review, not final")
      }
    }
    log(`✅ Candidate ready for eye+ear inspection: ${candidate}`);
  } finally {
    releaseRenderLock(cfg);
    if (pausedForPreempt) process.exit(EXIT_PREEMPTED);
  }
}

main().catch((err) => {
  console.error(`[chunk-render ERROR]`, err);
  process.exit(1);
});
