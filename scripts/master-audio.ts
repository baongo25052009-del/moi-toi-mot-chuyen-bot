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
import { ff } from "./qa/ff";
import { measureAudio, type AudioMetrics } from "./qa/metrics";

export const TARGET = { lufs: -14, lufsTol: 0.08, peak: -2.0, lra: 2.0, lraAim: 1.7, lraFloor: 3.5, peakFloor: -1.5, lufsFloor: 0.4 } as const;

const SR = 48000;
const GLUE = "acompressor=threshold=-20dB:ratio=2.5:attack=12:release=180:knee=6:makeup=1";
const RIDE = { strength: 0.85, maxCut: 7, maxBoost: 6, smooth: 1.2, passes: 6, ignoreBelow: 12 } as const; // dB, seconds
const db = (v: number) => 10 ** (v / 20);
const pcmArgs = ["-f", "f32le", "-ar", String(SR), "-ac", "2"];

/** Short-term (3 s) loudness every 100 ms, as ffmpeg's EBU R128 meter reports it. */
const shortTerm = async (pcm: Buffer): Promise<{ t: number[]; s: number[]; range: number }> => {
  const log = (await ff(["-hide_banner", "-nostats", ...pcmArgs, "-i", "pipe:0", "-af", "ebur128", "-f", "null", "-"], [0], pcm)).stderr;
  const rows = [...log.matchAll(/t:\s*([\d.]+)\s+TARGET.*?S:\s*(-?[\d.]+|-inf)/g)];
  const range = Number(log.slice(log.lastIndexOf("Summary:")).match(/LRA:\s+(-?[\d.]+)/)?.[1] ?? "0");
  return { t: rows.map((r) => Number(r[1])), s: rows.map((r) => (r[2] === "-inf" ? -120 : Number(r[2]))), range };
};

const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };

/** Slow fader rides. Returns the corrected samples and how far the fader had to move. */
const ride = async (input: Buffer, log: (s: string) => void): Promise<{ pcm: Buffer; range: number; moved: number; passes: number }> => {
  const frames = input.length / 8; // two float32 channels
  const step = SR / 10; // one gain point every 100 ms
  const points = Math.ceil(frames / step) + 1;
  const gain = new Float64Array(points); // dB, accumulated over the passes
  const src = new Float32Array(input.buffer, input.byteOffset, frames * 2);
  let pcm = input, range = Infinity, passes = 0;

  const apply = (): Buffer => {
    const out = Buffer.allocUnsafe(input.length);
    const dst = new Float32Array(out.buffer, out.byteOffset, frames * 2);
    for (let i = 0; i < frames; i++) {
      const x = i / step, k = Math.min(points - 2, Math.floor(x)), f = x - k;
      const g = db(gain[k] + (gain[k + 1] - gain[k]) * f);
      dst[2 * i] = src[2 * i] * g; dst[2 * i + 1] = src[2 * i + 1] * g;
    }
    return out;
  };

  for (let pass = 0; pass <= RIDE.passes; pass++) {
    const m = await shortTerm(pcm);
    range = m.range; passes = pass;
    if (range <= TARGET.lraAim || pass === RIDE.passes) break;
    // a window that ends at t describes the three seconds before it, so it belongs to the moment 1.5 s earlier
    const usable = m.s.filter((_, i) => m.t[i] >= 3);
    const ref = median(usable.filter((v) => v > -70));
    const want = new Float64Array(points);
    const at = (sec: number) => { // short-term loudness centred on `sec`
      const i = Math.min(m.s.length - 1, Math.max(0, Math.round((sec + 1.5) * 10) - 1));
      return m.t[i] >= 3 ? m.s[i] : m.s.find((_, j) => m.t[j] >= 3) ?? ref;
    };
    for (let k = 0; k < points; k++) {
      const s = at(k / 10);
      want[k] = s < ref - RIDE.ignoreBelow ? 0 : -(s - ref) * RIDE.strength; // a deliberate silence is left alone, not pumped up
    }
    // smooth so the fader never moves faster than a hand would
    const half = Math.round((RIDE.smooth * 10) / 2);
    for (let k = 0; k < points; k++) {
      let sum = 0, w = 0;
      for (let j = -half; j <= half; j++) { const q = k + j; if (q < 0 || q >= points) continue; const h = 0.5 + 0.5 * Math.cos((Math.PI * j) / (half + 1)); sum += want[q] * h; w += h; }
      gain[k] = Math.max(-RIDE.maxCut, Math.min(RIDE.maxBoost, gain[k] + sum / w));
    }
    pcm = apply();
  }
  let moved = 0;
  for (const g of gain) moved = Math.max(moved, Math.abs(g));
  log(`  ride: range ${range.toFixed(1)} LU after ${passes} pass(es), fader moved at most ${moved.toFixed(1)} dB`);
  return { pcm, range, moved, passes };
};

export type MasterResult = AudioMetrics & { passes: number; ridePasses: number; rideMoved: number; gain: number; ceiling: number; file: string };

/** Writes `out` (AAC in an .m4a) and returns what the encoded file measures. Throws if it cannot reach the floor. */
export const masterAudio = async (input: string, out: string, log: (s: string) => void = () => {}): Promise<MasterResult> => {
  const hasSoxr = (await ff(["-hide_banner", "-h", "filter=aresample"], [0, 1])).stdout.toString().includes("soxr");
  const rs = (rate: number) => `aresample=${rate}${hasSoxr ? ":resampler=soxr" : ""}`;

  const glued = (await ff(["-v", "error", "-i", input, "-vn", "-af", `aformat=channel_layouts=stereo,highpass=f=35,${GLUE}`, ...pcmArgs, "-"])).stdout;
  if (glued.length < SR * 8) throw new Error(`${input}: no audio to master`);
  const ridden = await ride(glued, log);

  let gain = 0, ceiling = TARGET.peak - 0.4, m: AudioMetrics | null = null, passes = 0;
  for (; passes < 10; ) {
    const chain = [`volume=${gain.toFixed(3)}dB`, rs(SR * 4), `alimiter=limit=${db(ceiling).toFixed(5)}:attack=4:release=60:level=false:asc=true`, rs(SR)].join(",");
    await ff(["-y", "-v", "error", ...pcmArgs, "-i", "pipe:0", "-af", chain, "-c:a", "aac", "-b:a", "256k", "-ar", String(SR), "-ac", "2", "-movflags", "+faststart", out], [0], ridden.pcm);
    m = await measureAudio(out);
    passes++;
    const off = TARGET.lufs - m.integrated;
    if (Math.abs(off) > TARGET.lufsTol) { gain += off; continue; } // loudness first; the limiter makes this slightly less than linear
    if (m.truePeak > TARGET.peak) { ceiling -= m.truePeak - TARGET.peak + 0.1; continue; } // then pull the ceiling down by what the encoder added
    break;
  }
  const r: MasterResult = { ...m!, passes, ridePasses: ridden.passes, rideMoved: ridden.moved, gain, ceiling, file: out };
  log(`  master: ${r.integrated.toFixed(2)} LUFS, true peak ${r.truePeak.toFixed(2)} dBTP, range ${r.range.toFixed(1)} LU (${passes} encode pass(es))`);
  const floor = Math.abs(r.integrated - TARGET.lufs) <= TARGET.lufsFloor && r.truePeak <= TARGET.peakFloor && r.range <= TARGET.lraFloor;
  if (!floor) throw new Error(`audio master could not reach the floor: ${r.integrated} LUFS, ${r.truePeak} dBTP, range ${r.range} LU`);
  return r;
};

if (path.resolve(process.argv[1] ?? "") === path.resolve(import.meta.filename)) {
  const [input, out] = process.argv.slice(2);
  if (!input || !out) { console.error("usage: npx tsx scripts/master-audio.ts <in> <out.m4a>"); process.exit(1); }
  masterAudio(input, out, console.log).then(() => { console.log(`done → ${out}`); }, (e) => { console.error(e.message); process.exit(1); });
}
