// SCRATCH LANE DRIVER (not engine code): E22 v3 --sound via the engine's own code
// paths, reading the PATCHED timeline.json as-is (mix voice 1 / music 0.5 /
// musicGap 0.5 / ambience 0.5 / sfx 0.5). DO NOT run `make --sound`: make.ts
// recomputes timeline.mix via mixFor() (music 0.26/0.59, sfx 1.5) and would
// overwrite the v3 patch in timeline.json + change its SHA (60ef2046).
// WHY the chrome-wrapper: plain make --sound failed twice for E23 (font fetch
// through the egress proxy, 30 s timeout); the render-driver recipe uses this
// wrapper + --ignore-certificate-errors. Same pattern as e23-sound-driver.ts.
// Outputs: e22_sound_v3.wav (KEPT for stem measurement) + e22_master_v3.m4a.
// The old e22_master.m4a (Nov 12, computed mix) is NOT reused for v3.
// Run from engine-test/new4-followup: npx tsx scripts/e22_sound_v3.ts
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject } from "./render-env";
import { masterAudio } from "./master-audio";
import { measureAudio } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out/nguoi-kiem-tien-bang-cach-go-cua-so-luc-ca-pho-ngu");
const wrapper = path.resolve(root, "../fontserver/chrome-wrapper.sh");
const log = (s: string) => console.log(`  ${s}`);

const timeline = JSON.parse(fs.readFileSync(path.join(outDir, "timeline.json"), "utf8"));
const mix = timeline.mix ?? {};
console.log(`MIX voice=${mix.voice} music=${mix.music} musicGap=${mix.musicGap} ambience=${mix.ambience} sfx=${mix.sfx}`);
if (!(mix.voice === 1 && mix.music === 0.5 && mix.musicGap === 0.5 && mix.ambience === 0.5 && mix.sfx === 0.5)) {
  console.error("MIX MISMATCH: timeline.json is not the v3 patch (voice 1 / music 0.5 / musicGap 0.5 / ambience 0.5 / sfx 0.5). Refusing to render.");
  process.exit(3);
}
const serveUrl = await bundleProject();
const inputProps = { ...timeline, qa: "sound" } as unknown as Record<string, unknown>;
const composition = await selectComposition({ serveUrl, id: "Story", inputProps, browserExecutable: wrapper, chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true } });
const wav = path.join(outDir, "e22_sound_v3.wav");
const out = path.join(outDir, "e22_master_v3.m4a");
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
