// B01 v1 --sound: master audio v4 from the CURRENT (B01) timeline, with the
// Bệ Hạ-ordered mix (voice 100% / music 50%) applied IN MEMORY only.
// The video timeline on disk keeps its computed mix and its SHA
// 6b93b9d1... (B01 R7) — the video chunks are rendered from that timeline.
// The master replaces the chunks' embedded audio at mux time, so the final
// MP4's audio is this master, not the chunk audio.
// Modelled on f03_sound_v1.ts. Run ONLY when no video render is running.
//   cd engine-test/new4-followup && npx tsx scripts/b01_sound_v1.ts
// Outputs (B01 out dir): b01_sound_v1.wav (KEPT for stem measurement) + b01_master_v1.m4a.
// Voice v1: public/voice/ba-tu-va-cai-can-thieu-100-gam.wav (Ngoc Huyen 1.05x, 42.384s).
// NOTE 30/11: ffmpeg 8.1.2 on this machine does NOT render ass/subtitles (libass) —
// dynamic subtitles are PIL PNG overlays instead (see gen_sub_images.py / b01_burn_subs.sh).
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject } from "./render-env";
import { masterAudio } from "./master-audio";
import { measureAudio } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out/ba-tu-va-cai-can-thieu-100-gam");
const wrapper = path.resolve(root, "../fontserver/chrome-wrapper.sh");
const log = (s: string) => console.log(`  ${s}`);

const timeline = JSON.parse(fs.readFileSync(path.join(outDir, "timeline.json"), "utf8"));
const mix = timeline.mix ?? {};
console.log(`DISK MIX voice=${mix.voice} music=${mix.music} musicGap=${mix.musicGap} ambience=${mix.ambience} sfx=${mix.sfx}`);
if (!(mix.voice === 1)) { console.error("MIX MISMATCH: disk timeline voice is not 1 — refusing to render."); process.exit(3); }
// Bệ Hạ order: voice 100%, music 50%. Applied in memory only —
// timeline.json on disk is NOT rewritten, so the video SHA stays as-is.
// B01 v2 (QC v1 §6): sfx 0.5→0.8 — the 20ms click at "xoay núm" and the
// footsteps at "rẽ sang" measured as absent (too quiet under music); the
// cue volumes stay 0.5, the mix lift makes them audible.
const patched = { ...timeline, mix: { voice: 1, music: 0.5, musicGap: 0.5, ambience: 0.5, sfx: 0.8 } };
console.log(`PATCHED MIX (in-memory only) voice=1 music=0.5 musicGap=0.5 ambience=0.5 sfx=0.8`);
const serveUrl = await bundleProject();
const inputProps = { ...patched, qa: "sound" } as unknown as Record<string, unknown>;
const composition = await selectComposition({ serveUrl, id: "Story", inputProps, browserExecutable: wrapper, chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true } });
const wav = path.join(outDir, "b01_sound_v1.wav");
const out = path.join(outDir, "b01_master_v1.m4a");
await renderMedia({
  composition,
  serveUrl,
  codec: "wav",
  outputLocation: wav,
  inputProps,
  concurrency: 1,
  browserExecutable: wrapper,
  chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true },
});
const res = await masterAudio(wav, out, log);
const m = await measureAudio(out);
console.log("AUDIO", JSON.stringify(m));
console.log(`MASTER ${JSON.stringify(res)}`);
console.log(`sound → ${path.relative(root, out)} (wav kept: ${path.relative(root, wav)})`);
