// The voice chain, and mix levels worked out from how loud the files really are.
//
// The old mix used fixed numbers (voice 1, music 0.18), so a quiet narration or a loud track changed the balance.
// Here every layer is measured (EBU R128, integrated) and set relative to the voice:
//   voice      -18 LUFS after its chain (high-pass, a little less mud, a little more presence, compression, limiter)
//   music      11.5 LU under the voice while it speaks, 4.5 LU under it in the gaps (src/Video.tsx rides between the two)
//   ambience   12 LU under the voice, for the loudest bed in the story
//   effects    at the level the sound library was balanced for, against a -18 LUFS voice
// The master (scripts/master-audio.ts) then takes the whole mix to -14 LUFS.
import path from "node:path";
import fs from "node:fs";
import type { Mix } from "../src/schema";
import { ff } from "./qa/ff";
import { measureAudio } from "./qa/metrics";
import { root, type Prepared } from "./prepare";

export const VOICE_LUFS = -18;
export const UNDER_VOICE = { music: 15.0, musicGap: 8.5, ambience: 28.0 } as const;
const CHAIN_VERSION = "3";
const CHAIN = [
  "highpass=f=80",                                  // clean low-end rumble
  "equalizer=f=240:t=q:w=1.1:g=-1.5",               // remove chest boxiness while keeping warmth
  "equalizer=f=2800:t=q:w=1.4:g=1.2",               // silky natural presence without harsh metallic bite
  "equalizer=f=6800:t=q:w=1.6:g=-1.5",              // gentle de-ess so Vietnamese s/x/ch stay smooth
  "acompressor=threshold=-22dB:ratio=1.8:attack=10:release=140:knee=6:makeup=1", // transparent studio glue
].join(",");
const db = (v: number) => 10 ** (v / 20);
const stamp = (file: string) => { const s = fs.statSync(file); return `${s.size}:${Math.round(s.mtimeMs)}`; };

/** Narration mp3 -> a processed 48 kHz wav at VOICE_LUFS. Reused while the mp3 is unchanged. Returns the loudness it measured. */
export const polishVoice = async (mp3: string, wav: string, log: (s: string) => void): Promise<number> => {
  const keyFile = `${wav}.key`, key = `${CHAIN_VERSION}|${stamp(mp3)}`;
  if (fs.existsSync(wav) && fs.existsSync(keyFile)) {
    const [k, lufs] = fs.readFileSync(keyFile, "utf8").split("\n");
    if (k === key && Number.isFinite(Number(lufs))) return Number(lufs);
  }
  const tmp = `${wav}.tmp.wav`, pcm = ["-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le"];
  await ff(["-y", "-v", "error", "-i", mp3, "-af", CHAIN, ...pcm, tmp]);
  const gain = VOICE_LUFS - (await measureAudio(tmp)).integrated;
  await ff(["-y", "-v", "error", "-i", tmp, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${db(-1.5).toFixed(4)}:attack=3:release=40:level=false`, ...pcm, wav]);
  fs.rmSync(tmp, { force: true });
  const lufs = (await measureAudio(wav)).integrated;
  fs.writeFileSync(keyFile, `${key}\n${lufs}`);
  log(`voice: cleaned, compressed and set to ${lufs.toFixed(1)} LUFS (${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB)`);
  return lufs;
};

/** Integrated loudness of a file under public/, remembered between runs. */
const levelOf = async (rel: string): Promise<number> => {
  const file = path.join(root, "public", rel), cacheFile = path.join(root, "out", ".levels.json");
  const cache: Record<string, { stamp: string; lufs: number }> = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : {};
  const s = stamp(file);
  if (cache[rel]?.stamp === s) return cache[rel].lufs;
  const lufs = (await measureAudio(file)).integrated;
  cache[rel] = { stamp: s, lufs };
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
  return lufs;
};

/** The gains for this story's layers. */
export const mixFor = async (p: Prepared, voiceLufs: number | null, log: (s: string) => void): Promise<Mix> => {
  const t = p.timeline, v = voiceLufs ?? VOICE_LUFS;
  const music = t.musicSrc ? await levelOf(t.musicSrc) : null;
  const beds = await Promise.all([...new Set((t.ambience ?? []).map((a) => a.name))].map((n) => levelOf(`ambience/${n}.wav`)));
  const loudestBed = beds.length ? Math.max(...beds) : null;
  const mix: Mix = {
    voice: 1,
    music: music === null ? 0 : db(v - UNDER_VOICE.music - music),
    musicGap: music === null ? 0 : db(v - UNDER_VOICE.musicGap - music),
    ambience: loudestBed === null ? 0 : db(v - UNDER_VOICE.ambience - loudestBed),
    sfx: 0.46,
  };
  log(`mix: voice ${v.toFixed(1)} LUFS${music === null ? "" : `, music ${music.toFixed(1)} → ×${mix.music.toFixed(2)} under words, ×${mix.musicGap.toFixed(2)} in gaps`}${loudestBed === null ? "" : `, ambience ${loudestBed.toFixed(1)} → ×${mix.ambience.toFixed(2)}`}`);
  return mix;
};
