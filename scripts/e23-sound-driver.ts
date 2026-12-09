// SCRATCH LANE DRIVER (not engine code): E23 --sound via the engine's own code
// paths, but with the fontserver chrome-wrapper as the browser.
// WHY: make.ts --sound calls renderMedia with the DEFAULT browser, which cannot
// fetch Montserrat from fonts.gstatic.com through the egress proxy
// (ERR_SSL_PROTOCOL_ERROR) -> the font delayRender handle never clears ->
// "Timeout (30000ms) exceeded rendering the component initially" (failed twice:
// e23_sound.log, e23_sound2.log). The render driver recipe already uses this
// wrapper + --ignore-certificate-errors for video renders; this applies the
// same to the audio-only render. Modifies NO engine file.
// Run from engine-test/new4-followup: npx tsx scripts/e23-sound-driver.ts
import path from "node:path";
import fs from "node:fs";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { bundleProject } from "./render-env";
import { masterAudio } from "./master-audio";
import { measureAudio } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "out/tau-rotor-flettner");
const slug = "tau-rotor-flettner";
const wrapper = path.resolve(root, "../fontserver/chrome-wrapper.sh");
const log = (s: string) => console.log(`  ${s}`);

const timeline = JSON.parse(fs.readFileSync(path.join(outDir, "timeline.json"), "utf8"));
const serveUrl = await bundleProject();
const inputProps = { ...timeline, qa: "sound" } as unknown as Record<string, unknown>;
const composition = await selectComposition({ serveUrl, id: "Story", inputProps, browserExecutable: wrapper, chromiumOptions: { gl: "swangle", ignoreCertificateErrors: true } });
const wav = path.join(outDir, "sound.wav");
const out = path.join(outDir, `${slug}-sound.m4a`);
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
fs.rmSync(wav, { force: true });
const m = await measureAudio(out);
console.log("AUDIO", JSON.stringify(m));
console.log(`MASTER ${JSON.stringify(res)}`);
console.log(`sound → ${path.relative(root, out)}`);
