// E22 v4r1 --sound: master audio v4 from the CURRENT timeline, with the
// Bệ Hạ-ordered mix (voice 100% / music 50%) applied IN MEMORY only.
// The video timeline on disk keeps its computed mix (music 0.263) and its
// SHA 247076fb... — the video chunks are rendered from that timeline.
// The master replaces the chunks' embedded audio at mux time, so the final
// MP4's audio is this master, not the chunk audio.
// Modelled on e22_sound_v3.ts. Run ONLY when no video render is running.
//   cd engine-test/new4-followup && npx tsx scripts/e22_sound_v4.ts
// Outputs (v4r1 dir): e22_sound_v4.wav (KEPT for stem measurement) + e22_master_v4.m4a.
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject } from "./render-env";
import { masterAudio } from "./master-audio";
import { measureAudio } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out/nguoi-kiem-tien-bang-cach-go-cua-so-luc-ca-pho-ngu");
const v4r1Dir = path.join(root, "out/nguoi-kiem-tien-bang-cach-go-cua-so-luc-ca-pho-ngu-v4r1");
const wrapper = path.resolve(root, "../fontserver/chrome-wrapper.sh");
const log = (s: string) => console.log(`  ${s}`);

const timeline = JSON.parse(fs.readFileSync(path.join(outDir, "timeline.json"), "utf8"));
const mix = timeline.mix ?? {};
console.log(`DISK MIX voice=${mix.voice} music=${mix.music} musicGap=${mix.musicGap} ambience=${mix.ambience} sfx=${mix.sfx}`);
if (!(mix.voice === 1)) { console.error("MIX MISMATCH: disk timeline voice is not 1 — refusing to render."); process.exit(3); }
// Bệ Hạ order (13/11): voice 100%, music 50%. Applied in memory only —
// timeline.json on disk is NOT rewritten, so the video SHA stays 247076fb...
const patched = { ...timeline, mix: { voice: 1, music: 0.5, musicGap: 0.5, ambience: 0.5, sfx: 0.5 } };
console.log(`PATCHED MIX (in-memory only) voice=1 music=0.5 musicGap=0.5 ambience=0.5 sfx=0.5`);
const serveUrl = await bundleProject();
const inputProps = { ...patched, qa: "sound" } as unknown as Record<string, unknown>;
const composition = await selectComposition({ serveUrl, id: "Story", inputProps, browserExecutable: wrapper, chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true } });
const wav = path.join(v4r1Dir, "e22_sound_v4.wav");
const out = path.join(v4r1Dir, "e22_master_v4.m4a");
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
