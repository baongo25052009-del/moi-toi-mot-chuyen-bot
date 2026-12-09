// F05 v1 --sound: master audio v1 from the CURRENT timeline, with the
// Bệ Hạ-ordered mix (voice 100% / music 50%) applied IN MEMORY only.
// The video timeline on disk keeps its computed mix and its SHA
// 1e81a6b9... — the video chunks are rendered from that timeline.
// The master replaces the chunks' embedded audio at mux time, so the final
// MP4's audio is this master, not the chunk audio.
// Modelled on f04_sound_v4.ts. Run ONLY when no video render is running.
//   cd engine-test/new4-followup && npx tsx scripts/f05_sound_v1.ts
// Outputs (F05 out dir): f05_sound_v1.wav (KEPT for stem measurement) + f05_master_v1.m4a.
// Voice v1: tieng-chuong-duoi-mo.mp3 (59.108s, Hai Dang 1.05x).
// Mix note (F05 differs from F04): F04's timeline had sfx 0.5 and its cues
// measured as absent, so v4 lifted sfx to 0.8. F05's timeline already
// computes sfx 1.5 (the grave-bell cues are meant to ring out), so the
// patch keeps the timeline's sfx and only overrides voice/music/musicGap/
// ambience to the standing order. If the master measures the bells too
// loud/quiet, adjust sfx in v2 — do not guess here.
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject } from "./render-env";
import { masterAudio } from "./master-audio";
import { measureAudio } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out/tieng-chuong-duoi-mo");
const wrapper = path.resolve(root, "../fontserver/chrome-wrapper.sh");
const log = (s: string) => console.log(`  ${s}`);

const timeline = JSON.parse(fs.readFileSync(path.join(outDir, "timeline.json"), "utf8"));
const mix = timeline.mix ?? {};
console.log(`DISK MIX voice=${mix.voice} music=${mix.music} musicGap=${mix.musicGap} ambience=${mix.ambience} sfx=${mix.sfx}`);
if (!(mix.voice === 1)) { console.error("MIX MISMATCH: disk timeline voice is not 1 — refusing to render."); process.exit(3); }
// Bệ Hạ order: voice 100%, music 50%. Applied in memory only —
// timeline.json on disk is NOT rewritten, so the video SHA stays as-is.
// sfx keeps the timeline's computed value (F05: 1.5) — see header note.
const patched = { ...timeline, mix: { voice: 1, music: 0.5, musicGap: 0.5, ambience: 0.5, sfx: mix.sfx ?? 1 } };
console.log(`PATCHED MIX (in-memory only) voice=1 music=0.5 musicGap=0.5 ambience=0.5 sfx=${patched.mix.sfx}`);
const serveUrl = await bundleProject();
const inputProps = { ...patched, qa: "sound" } as unknown as Record<string, unknown>;
const composition = await selectComposition({ serveUrl, id: "Story", inputProps, browserExecutable: wrapper, chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true } });
const wav = path.join(outDir, "f05_sound_v1.wav");
const out = path.join(outDir, "f05_master_v1.m4a");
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
