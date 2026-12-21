#!/usr/bin/env tsx
// Fast 15-second studio sound preview & audio QA: mixes + masters the exact Remotion soundtrack
// (Ngọc Huyền 48kHz voice + Studio Acoustic v5 music + ambience + 1:1 SFX + 0.72s silenceDrop)
// without rendering video frames, and reports exact duration, LUFS, true peak, LRA & silence windows.
//
// Usage: npx tsx scripts/qa/sound-preview.ts stories/<story>.json

import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ensureSounds, prepare, root } from "../prepare";
import { mixFor, polishVoice } from "../mix";
import { extractMasterHints, masterAudio } from "../master-audio";
import { bundleProject, chromiumOptions, browserExecutable } from "../render-env";
import { measureAudio } from "./metrics";
import { runWhisperAsr } from "./full-gate";
import { ff } from "./ff";

async function main() {
  const args = process.argv.slice(2);
  const runAsr = args.includes("--asr");
  const stories = args.filter((a) => !a.startsWith("--"));
  if (!stories.length) {
    console.error("Usage: npx tsx scripts/qa/sound-preview.ts stories/<story>.json [...] [--asr]");
    process.exit(1);
  }
  const log = (s: string) => console.log(`  ${s}`);
  ensureSounds(log);

  // 1. Prepare timelines & polish voices BEFORE bundling so public/voice/<slug>.wav exists in bundle
  const items = [];
  for (const sp of stories) {
    console.log(`\n🎙️ PREPARE AUDIO: ${sp}`);
    const p = prepare(sp, { tts: true, log });
    const rawVoice = path.join(root, "public", p.timeline.voiceSrc!);
    const cleanVoice = path.join(root, "public/voice", `${p.slug}.wav`);
    const voiceLufs = await polishVoice(rawVoice, cleanVoice, log);
    p.timeline.voiceSrc = `voice/${p.slug}.wav`;
    p.timeline.mix = await mixFor(p, voiceLufs, log);
    items.push({ sp, p });
  }

  // 2. Bundle once after all public/voice/*.wav files are materialized
  const serveUrl = await bundleProject();

  // 3. Render sound-only WAV -> master AAC 48kHz -> measure LUFS/Peak/LRA/silence (+ optional Whisper VI ASR)
  let failed = 0;
  for (const { sp, p } of items) {
    console.log(`\n🎧 SOUND PREVIEW v26: ${sp}`);
    const inputProps = { ...p.timeline, qa: "sound" } as unknown as Record<string, unknown>;
    const comp = await selectComposition({
      serveUrl,
      id: "Story",
      inputProps,
      chromiumOptions: chromiumOptions(false),
      browserExecutable,
    });
    const wav = path.join(p.outDir, "sound-preview-raw.wav");
    const m4a = path.join(p.outDir, `${p.slug}-sound.m4a`);
    await renderMedia({
      composition: { ...comp, props: inputProps },
      serveUrl,
      codec: "wav",
      outputLocation: wav,
      inputProps,
      chromiumOptions: chromiumOptions(false),
      browserExecutable,
    });
    await masterAudio(wav, m4a, log, extractMasterHints(p.timeline));
    fs.rmSync(wav, { force: true });
    const a = await measureAudio(m4a);
    const silRes = await ff(["-hide_banner", "-nostats", "-i", m4a, "-af", "silencedetect=noise=-45dB:d=0.4", "-f", "null", "-"]);
    const sils = [...silRes.stderr.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)].map(
      (m) => `${(Number(m[1]) - Number(m[2])).toFixed(2)}-${Number(m[1]).toFixed(2)}s (${Number(m[2]).toFixed(2)}s)`,
    );
    const dur = p.timeline.durationInFrames / p.timeline.fps;
    const durOk = dur >= 45.0 && dur <= 65.0;
    const lraOk = a.range >= 4.0 && a.range <= 11.0;
    const silOk = sils.length >= 1;
    if (!durOk || !lraOk || !silOk) failed++;
    console.log(
      `  ${durOk && lraOk && silOk ? "✅" : "❌"} dur=${dur.toFixed(2)}s | sfx=${p.timeline.sfx.length} | ${a.integrated.toFixed(2)} LUFS | Peak ${a.truePeak.toFixed(2)} dBTP | LRA ${a.range.toFixed(2)} LU | silence=[${sils.join(", ") || "NONE"}] -> ${path.relative(root, m4a)}`,
    );
    if (runAsr) {
      const refScript = p.timeline.story.shots.map((s) => s.say).join(" ");
      const asr = runWhisperAsr(m4a, refScript);
      const endingOk = asr.lastWordEnd > dur - 1.6;
      const werOk = asr.baseWer < 8.0 && asr.phoneticWer < 15.0 && asr.wer < 20.0;
      console.log(
        `  🎙️ Whisper VI ASR: base WER=${asr.baseWer}%, phonetic WER=${asr.phoneticWer}%, raw WER=${asr.wer}% ${werOk ? "✅" : "❌"} | last="${asr.lastWord}" @ ${asr.lastWordEnd}s/${dur.toFixed(2)}s ${endingOk ? "✅" : "❌"}`,
      );
      console.log(`     "${asr.transcript}"`);
      if (!endingOk || !werOk) failed++;
    }
  }
  if (failed > 0) process.exit(2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
