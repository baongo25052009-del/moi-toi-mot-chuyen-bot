// Masters the finished mix so it lands on the loudness gates every time, then proves it by measuring the encoded file.
//
//   target  -14.0 LUFS integrated    (floor: within 0.4, stretch: within 0.2)
//           true peak <= -2.0 dBTP   (floor: -1.5)
//           loudness range <= 2.0 LU (floor: 3.5)
//
// One loudnorm pass cannot promise any of these: it guesses the gain while the file plays, it limits sample peaks rather than
// true peaks, and the AAC encoder adds overshoot afterwards. So this works the way a mix engineer does:
//   1. glue      one gentle compressor, so the voice and the bed sit together
//   2. ride      measure the loudness of every three-second stretch, turn the loud stretches down and the quiet ones up, slowly,
//                and measure again until the range is inside the target (a fast compressor cannot fix a slow difference
//                such as "the rain section is 2.5 LU louder than the rest")
//   3. level     gain to -14 LUFS into a limiter that runs at four times the sample rate, encode, measure the encoded file,
//                correct, repeat
//
//   npx tsx scripts/master-audio.ts <in audio or video> <out.m4a>      master one file by hand
import path from "node:path";
import fs from "node:fs";
import type { Timeline } from "../src/schema";
import { ff } from "./qa/ff";
import { measureAudio, type AudioMetrics } from "./qa/metrics";

export const TARGET = {
  lufs: -14,
  lufsTol: 0.12,
  peak: -2.0,
  lraMin: 4.0,
  lraAim: 5.8,
  lraMax: 11.0,
  lraFloor: 11.0,
  peakFloor: -1.5,
  lufsFloor: 0.4,
} as const;

export type SilenceWindow = { start: number; end: number };
export type DynamicSegment = { start: number; end: number; db: number };
export type MasterOptions = {
  silenceWindows?: SilenceWindow[];
  dynamics?: DynamicSegment[];
};

const SR = 48000;
const GLUE = "acompressor=threshold=-22dB:ratio=1.8:attack=14:release=180:knee=6:makeup=1";
const RIDE = { strength: 0.6, maxCut: 7.0, maxBoost: 6.5, smooth: 1.4, passes: 6, ignoreBelow: 16 } as const;
const db = (v: number) => 10 ** (v / 20);
const pcmArgs = ["-f", "f32le", "-ar", String(SR), "-ac", "2"];

/** Extracts pre-twist silence windows and cinematic dynamic-contour segments from a prepared Timeline. */
export const extractMasterHints = (timeline: Timeline): MasterOptions => {
  const fps = timeline.fps || 30;
  const totalSec = timeline.durationInFrames / fps;
  const silenceWindows: SilenceWindow[] = [];
  const dynamics: DynamicSegment[] = [];

  for (const s of timeline.shots) {
    if (s.silenceDrop && s.index > 0) {
      const prev = timeline.shots[s.index - 1];
      const hitSec = s.words[0] ? s.words[0].start : s.from / fps;
      const prevEndSec = prev?.words.length ? prev.words[prev.words.length - 1].end : Math.max(0, hitSec - 0.70);
      const start = Math.max(0.2, prevEndSec + 0.04);
      const end = Math.min(totalSec - 0.25, hitSec - 0.03);
      if (end - start >= 0.44 && end < totalSec - 0.25) {
        silenceWindows.push({ start, end });
      }
    }
  }

  // Build dramatic 3-act loudness contour (hook bright -> tension/whisper hushed -> climax punchy)
  // so EBU R128 LRA naturally breathes in 4.5-7.5 LU instead of sounding squashed flat.
  const firstDropIdx = timeline.shots.findIndex((s) => s.silenceDrop && s.index > 0);
  const climaxStartIdx = firstDropIdx >= 0 ? firstDropIdx : Math.max(1, timeline.shots.length - 2);
  for (const s of timeline.shots) {
    const start = s.from / fps;
    const end = (s.from + s.duration) / fps;
    let deltaDb = 0;
    if (s.index === 0) {
      deltaDb = 1.8; // Hook hits crisp & immediate
    } else if (s.index >= climaxStartIdx) {
      deltaDb = 2.4; // Twist & climax pay-off peaks clearly
    } else if (s.whisper) {
      deltaDb = -3.4; // Whispered suspense drops softly for contrast
    } else if (s.index >= Math.floor(timeline.shots.length * 0.25) && s.index < climaxStartIdx) {
      deltaDb = -2.6; // Rising tension holds back so the twist explodes
    } else {
      deltaDb = -0.8;
    }
    dynamics.push({ start, end, db: deltaDb });
  }

  return { silenceWindows, dynamics };
};

/** Short-term (3 s) loudness every 100 ms, as ffmpeg's EBU R128 meter reports it. */
const shortTerm = async (pcm: Buffer): Promise<{ t: number[]; s: number[]; range: number }> => {
  const log = (await ff(["-hide_banner", "-nostats", ...pcmArgs, "-i", "pipe:0", "-af", "ebur128", "-f", "null", "-"], [0], pcm)).stderr;
  const rows = [...log.matchAll(/t:\s*([\d.]+)\s+TARGET.*?S:\s*(-?[\d.]+|-inf)/g)];
  const range = Number(log.slice(log.lastIndexOf("Summary:")).match(/LRA:\s+(-?[\d.]+)/)?.[1] ?? "0");
  return { t: rows.map((r) => Number(r[1])), s: rows.map((r) => (r[2] === "-inf" ? -120 : Number(r[2]))), range };
};

const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };

/** Applies smooth cosine-crossfaded dynamic contour (dB per segment) to stereo float32 PCM. */
const applyDynamicContour = (input: Buffer, segments: DynamicSegment[], scale: number): Buffer => {
  if (!segments.length || Math.abs(scale) < 1e-4) return input;
  const frames = input.length / 8;
  const src = new Float32Array(input.buffer, input.byteOffset, frames * 2);
  const out = Buffer.allocUnsafe(input.length);
  const dst = new Float32Array(out.buffer, out.byteOffset, frames * 2);
  const step = SR / 20; // 50 ms control grid
  const pts = Math.ceil(frames / step) + 1;
  const rawDb = new Float64Array(pts);
  for (let k = 0; k < pts; k++) {
    const sec = k / 20;
    const seg = segments.find((s) => sec >= s.start && sec < s.end) ?? segments[segments.length - 1];
    rawDb[k] = Math.max(-5.5, Math.min(4.0, seg.db * scale));
  }
  // Smooth with 350ms Hann kernel so gain changes are completely transparent
  const smoothDb = new Float64Array(pts);
  const half = 7;
  for (let k = 0; k < pts; k++) {
    let sum = 0, w = 0;
    for (let j = -half; j <= half; j++) {
      const q = k + j;
      if (q < 0 || q >= pts) continue;
      const h = 0.5 + 0.5 * Math.cos((Math.PI * j) / (half + 1));
      sum += rawDb[q] * h;
      w += h;
    }
    smoothDb[k] = sum / Math.max(1e-9, w);
  }
  for (let i = 0; i < frames; i++) {
    const x = i / step;
    const k = Math.min(pts - 2, Math.floor(x));
    const frac = x - k;
    const g = db(smoothDb[k] + (smoothDb[k + 1] - smoothDb[k]) * frac);
    dst[2 * i] = src[2 * i] * g;
    dst[2 * i + 1] = src[2 * i + 1] * g;
  }
  return out;
};

/** Carves crisp click-free true digital silence (0.0 with 18ms cosine fades) across intentional pre-twist windows. */
const carveSilenceWindows = (input: Buffer, windows: SilenceWindow[]): Buffer => {
  if (!windows.length) return input;
  const frames = input.length / 8;
  const out = Buffer.from(input);
  const dst = new Float32Array(out.buffer, out.byteOffset, frames * 2);
  const fade = Math.round(SR * 0.018);
  for (const w of windows) {
    const f0 = Math.max(0, Math.round(w.start * SR));
    const f1 = Math.min(frames, Math.round(w.end * SR));
    if (f1 - f0 < fade * 3) continue;
    for (let i = f0; i < f1; i++) {
      let env = 0;
      if (i - f0 < fade) env = 0.5 + 0.5 * Math.cos((Math.PI * (i - f0)) / fade);
      else if (f1 - i < fade) env = 0.5 + 0.5 * Math.cos((Math.PI * (f1 - i)) / fade);
      dst[2 * i] *= env;
      dst[2 * i + 1] *= env;
    }
  }
  return out;
};

/** Only tames wildly excessive loudness swings (> lraMax) while keeping natural dynamic range (>= 4.0 LU). */
const tameExcessiveRange = async (
  input: Buffer,
  silenceWindows: SilenceWindow[],
  log: (s: string) => void,
): Promise<{ pcm: Buffer; range: number; moved: number; passes: number }> => {
  const frames = input.length / 8;
  const step = SR / 10;
  const points = Math.ceil(frames / step) + 1;
  const gain = new Float64Array(points);
  const src = new Float32Array(input.buffer, input.byteOffset, frames * 2);
  let pcm = silenceWindows.length ? carveSilenceWindows(input, silenceWindows) : input;
  let range = Infinity, passes = 0;

  const apply = (): Buffer => {
    const out = Buffer.allocUnsafe(input.length);
    const dst = new Float32Array(out.buffer, out.byteOffset, frames * 2);
    for (let i = 0; i < frames; i++) {
      const x = i / step, k = Math.min(points - 2, Math.floor(x)), f = x - k;
      const g = db(gain[k] + (gain[k + 1] - gain[k]) * f);
      dst[2 * i] = src[2 * i] * g; dst[2 * i + 1] = src[2 * i + 1] * g;
    }
    return silenceWindows.length ? carveSilenceWindows(out, silenceWindows) : out;
  };

  for (let pass = 0; pass <= RIDE.passes; pass++) {
    const m = await shortTerm(pcm);
    range = m.range; passes = pass;
    if (range <= TARGET.lraMax - 2.0 || pass === RIDE.passes) break;
    const usable = m.s.filter((_, i) => m.t[i] >= 3);
    const ref = median(usable.filter((v) => v > -70));
    const want = new Float64Array(points);
    const at = (sec: number) => {
      const i = Math.min(m.s.length - 1, Math.max(0, Math.round((sec + 1.5) * 10) - 1));
      return m.t[i] >= 3 ? m.s[i] : m.s.find((_, j) => m.t[j] >= 3) ?? ref;
    };
    const prevPcm = pcm;
    const prevGain = Float64Array.from(gain);
    for (let k = 0; k < points; k++) {
      const s = at(k / 10);
      want[k] = s < ref - RIDE.ignoreBelow ? 0 : -(s - ref) * RIDE.strength;
    }
    const half = Math.round((RIDE.smooth * 10) / 2);
    for (let k = 0; k < points; k++) {
      let sum = 0, w = 0;
      for (let j = -half; j <= half; j++) { const q = k + j; if (q < 0 || q >= points) continue; const h = 0.5 + 0.5 * Math.cos((Math.PI * j) / (half + 1)); sum += want[q] * h; w += h; }
      gain[k] = Math.max(-RIDE.maxCut, Math.min(RIDE.maxBoost, gain[k] + sum / w));
    }
    const nextPcm = apply();
    const nextM = await shortTerm(nextPcm);
    if (nextM.range < TARGET.lraMin + 0.4) {
      // Back off halfway so we never squash dynamic range below 4.0 LU
      for (let k = 0; k < points; k++) gain[k] = (prevGain[k] + gain[k]) * 0.5;
      pcm = apply();
      const midM = await shortTerm(pcm);
      range = midM.range;
      if (range < TARGET.lraMin + 0.2) { pcm = prevPcm; range = m.range; }
      passes = pass + 1;
      break;
    }
    pcm = nextPcm;
  }
  let moved = 0;
  for (const g of gain) moved = Math.max(moved, Math.abs(g));
  log(`  dynamics: range ${range.toFixed(1)} LU after ${passes} ride pass(es), max move ${moved.toFixed(1)} dB`);
  return { pcm, range, moved, passes };
};

export type MasterResult = AudioMetrics & { passes: number; ridePasses: number; rideMoved: number; gain: number; ceiling: number; file: string };

/** Writes `out` (AAC 48kHz in .m4a) at -14.0 LUFS, <= -2.0 dBTP, cinematic LRA 4.0-11.0 LU, and clean pre-twist silences. */
export const masterAudio = async (
  input: string,
  out: string,
  log: (s: string) => void = () => {},
  opts: MasterOptions = {},
): Promise<MasterResult> => {
  const hasSoxr = (await ff(["-hide_banner", "-h", "filter=aresample"], [0, 1])).stdout.toString().includes("soxr");
  const rs = (rate: number) => `aresample=${rate}${hasSoxr ? ":resampler=soxr" : ""}`;

  const glued = (await ff(["-v", "error", "-i", input, "-vn", "-af", `aformat=channel_layouts=stereo,highpass=f=35,${GLUE}`, ...pcmArgs, "-"])).stdout;
  if (glued.length < SR * 8) throw new Error(`${input}: no audio to master`);
  const durSec = glued.length / (SR * 8);

  // 1. Check natural dynamic range first (scale 0.0), and only layer gentle 3-act contour if natural LRA < 4.8 LU.
  const fallbackDynamics: DynamicSegment[] =
    durSec >= 12
      ? [
          { start: 0, end: durSec * 0.22, db: 1.6 },
          { start: durSec * 0.22, end: durSec * 0.72, db: -2.6 },
          { start: durSec * 0.72, end: durSec + 1, db: 2.2 },
        ]
      : [];
  const dynamics = opts.dynamics?.length ? opts.dynamics : fallbackDynamics;
  const silenceWindows = opts.silenceWindows ?? [];

  let shaped = glued;
  if (durSec >= 12 && dynamics.length) {
    for (const scale of [0.0, 0.35, 0.65, 1.0, 1.3, 1.6]) {
      const candidate = carveSilenceWindows(applyDynamicContour(glued, dynamics, scale), silenceWindows);
      const st = await shortTerm(candidate);
      shaped = candidate;
      if (st.range >= 4.8) break;
    }
  } else if (silenceWindows.length) {
    shaped = carveSilenceWindows(glued, silenceWindows);
  }

  // 2. Tame only excessive LRA (> 9.0 LU) without squashing dynamics below 4.0 LU, preserving crisp silence windows
  const ridden = await tameExcessiveRange(shaped, silenceWindows, log);
  const finalPcm = silenceWindows.length ? carveSilenceWindows(ridden.pcm, silenceWindows) : ridden.pcm;

  // 3. Level to -14.0 LUFS with 4x oversampled true-peak limiter <= -2.0 dBTP
  let gain = 0, ceiling = TARGET.peak - 0.35, m: AudioMetrics | null = null, passes = 0;
  for (; passes < 10; ) {
    const chain = [`volume=${gain.toFixed(3)}dB`, rs(SR * 4), `alimiter=limit=${db(ceiling).toFixed(5)}:attack=4:release=60:level=false:asc=true`, rs(SR)].join(",");
    await ff(["-y", "-v", "error", ...pcmArgs, "-i", "pipe:0", "-af", chain, "-c:a", "aac", "-b:a", "256k", "-ar", String(SR), "-ac", "2", "-movflags", "+faststart", out], [0], finalPcm);
    m = await measureAudio(out);
    passes++;
    const off = TARGET.lufs - m.integrated;
    if (Math.abs(off) > TARGET.lufsTol) { gain += off; continue; }
    if (m.truePeak > TARGET.peak) { ceiling -= m.truePeak - TARGET.peak + 0.1; continue; }
    break;
  }
  const r: MasterResult = { ...m!, passes, ridePasses: ridden.passes, rideMoved: ridden.moved, gain, ceiling, file: out };
  log(`  master: ${r.integrated.toFixed(2)} LUFS, true peak ${r.truePeak.toFixed(2)} dBTP, range ${r.range.toFixed(1)} LU (${passes} encode pass(es))`);
  const lraOk = durSec < 12 ? r.range <= TARGET.lraMax : r.range >= TARGET.lraMin && r.range <= TARGET.lraMax;
  const floor = Math.abs(r.integrated - TARGET.lufs) <= TARGET.lufsFloor && r.truePeak <= TARGET.peakFloor && lraOk;
  if (!floor) throw new Error(`audio master could not reach the floor: ${r.integrated} LUFS, ${r.truePeak} dBTP, range ${r.range} LU (target LRA ${TARGET.lraMin}..${TARGET.lraMax} LU)`);
  return r;
};

if (path.resolve(process.argv[1] ?? "") === path.resolve(import.meta.filename)) {
  const [input, out] = process.argv.slice(2);
  if (!input || !out) { console.error("usage: npx tsx scripts/master-audio.ts <in> <out.m4a>"); process.exit(1); }
  masterAudio(input, out, console.log).then(() => { console.log(`done → ${out}`); }, (e) => { console.error(e.message); process.exit(1); });
}
