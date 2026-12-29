// Measures a finished MP4: how much the picture changes, how loud the sound is.
// Every number in QUALITY_GATES.md that says "measured" comes from this file.
import { ff, ffFrames } from "./ff";

/** The picture is shrunk to this before any motion number is taken, so film grain and codec noise do not count as motion. */
export const ANALYSIS = { w: 90, h: 160, fps: 30 } as const;
const DEAD = 1; // a second whose picture changes less than this many percent is "dead"
const STILL = 0.15; // a frame that differs from the one before it by less than this is "frozen"
const SOFT = 0.5; // a frame less than this sharp against the frames around it is "soft" (blurred)
const FLASH = 12; // ...unless it is this much brighter than the pictures on both sides of it, or darker than both (of 255): a flash, a fade
const FLASH_CLIFF = FLASH * 2.5; // single-frame step >= 30 luma confirms a hard flash overlay switching on/off on a bright↔dark cut

/** True when frame `i` is a flash/fade rather than a blurred frame (also catches flashes landing right on a bright↔dark cut). */
export function isFlashFrame(luma: number[], i: number, lb: number, la: number): boolean {
  const v = luma[i];
  if (v > Math.max(lb, la) + FLASH || v < Math.min(lb, la) - FLASH) return true;
  // Flash on the start of a darker/brighter shot after a cut: luma diverges from `la` AND drops/jumps abruptly within 5 frames
  const postEnd = Math.min(luma.length - 1, i + 5);
  if (v > la + FLASH) {
    for (let k = i; k < postEnd; k++) if (luma[k] - luma[k + 1] >= FLASH_CLIFF) return true;
  }
  if (v < la - FLASH) {
    for (let k = i; k < postEnd; k++) if (luma[k + 1] - luma[k] >= FLASH_CLIFF) return true;
  }
  // Symmetric: flash on the tail of a shot right before a cut
  const preStart = Math.max(0, i - 5);
  if (v > lb + FLASH) {
    for (let k = i; k > preStart; k--) if (luma[k] - luma[k - 1] >= FLASH_CLIFF) return true;
  }
  if (v < lb - FLASH) {
    for (let k = i; k > preStart; k--) if (luma[k - 1] - luma[k] >= FLASH_CLIFF) return true;
  }
  return false;
}

/** Keeps only sustained blurred runs (`>= minRun` consecutive frames) so 1-2 isolated cut/motion dips never false-fail crisp videos. */
export function filterBlurredRuns(indices: number[], minRun = 3): number[] {
  if (indices.length < minRun) return [];
  const out: number[] = [];
  let start = 0;
  for (let i = 1; i <= indices.length; i++) {
    if (i === indices.length || indices[i] !== indices[i - 1] + 1) {
      if (i - start >= minRun) {
        for (let k = start; k < i; k++) out.push(indices[k]);
      }
      start = i;
    }
  }
  return out;
}

export type VideoMetrics = {
  duration: number;
  /** % change between the frame at second k and the frame at second k+1. This is "per-second image change". */
  perSecond: number[];
  medianChange: number;
  p10Change: number;
  minChange: number;
  deadSeconds: number[]; // start times, in seconds
  /** The same test, but for windows that start on any sixth of a second, so a dead second cannot hide between samples. */
  worstWindow: number;
  deadWindows: number;
  /** % change in second 0-1 and second 1-2: the hook. */
  hook: [number, number];
  /** Median % change from one frame to the next, cuts left out: how much the camera and the cast move between cuts. */
  flowMedian: number;
  flowP10: number;
  /** % of frames that are frozen. */
  stillPct: number;
  hardCutsPerMin: number;
  /** Mean brightness step between neighbouring pixels, in %: how much there is to look at. */
  detail: number;
  /** Hasler-Suesstrunk colourfulness, median over the video. */
  colorfulness: number;
  /**
   * Frames that are soft: less than half as sharp as the frames a moment before AND a moment after them. A blurred transition is
   * exactly that, a dip between two sharp pictures. A cut is not (one side matches), nor a calm picture (both sides match), nor a
   * white flash or a fade to black (brighter than the pictures on both sides, or darker than both).
   */
  softFrames: number;
  /** Where the soft frames are, in seconds (the first 12). */
  softAt: number[];
  /** The softest frame against its surroundings: 1 = as sharp as them, 0.5 = half. */
  sharpestDip: number;
};

export type AudioMetrics = {
  integrated: number; // LUFS
  range: number; // LRA, in LU
  truePeak: number; // dBTP
  /** Momentary loudness (400 ms) between second 1 and one second before the end: the quietest moment, and the 5th percentile. */
  momentaryMin: number;
  momentaryP5: number;
  /** Side energy over mid energy, in dB. -inf is mono. */
  stereoWidth: number;
};

const median = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const percentile = (v: number[], p: number) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Per-second change of a list of equally sized grey frames, `step` frames apart. Shared with the proxy preflight. */
export const changeBetween = (a: Uint8Array, b: Uint8Array): number => {
  let s = 0;
  for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]);
  return (s / a.length / 255) * 100;
};

export const summarise = (perSecond: number[]) => ({
  medianChange: round(median(perSecond)),
  p10Change: round(percentile(perSecond, 0.1)),
  minChange: round(perSecond.length ? Math.min(...perSecond) : 0),
  deadSeconds: perSecond.flatMap((v, i) => (v < DEAD ? [i] : [])),
});

export const measureVideo = async (file: string): Promise<VideoMetrics> => {
  const { w, h, fps } = ANALYSIS, size = w * h;
  const grey = (await ff(["-v", "error", "-i", file, "-an", "-vf", `fps=${fps},scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"])).stdout;
  const n = Math.floor(grey.length / size);
  if (n < fps * 2) throw new Error(`${file}: too short to measure (${n} frames)`);
  const frame = (i: number) => grey.subarray(i * size, (i + 1) * size);

  const windows = (phase: number) => { const out: number[] = []; for (let i = phase; i + fps < n; i += fps) out.push(changeBetween(frame(i), frame(i + fps))); return out; };
  const perSecond = windows(0);
  const phases = [0, 5, 10, 15, 20, 25].map(windows);
  const everyWindow = phases.flat();

  // frame to frame
  const step: number[] = [];
  for (let i = 0; i + 1 < n; i++) step.push(changeBetween(frame(i), frame(i + 1)));
  // a hard cut is one frame that jumps far above the frames around it; a whip or a fast move is not
  const cuts: number[] = [];
  for (let i = 0; i < step.length; i++) {
    const around = step.slice(Math.max(0, i - 4), i).concat(step.slice(i + 1, i + 5));
    if (step[i] > 6 && step[i] > 3 * median(around) + 1.5 && (!cuts.length || i - cuts[cuts.length - 1] >= 6)) cuts.push(i);
  }
  const nearCut = new Set(cuts.flatMap((c) => [c - 1, c, c + 1]));
  const flow = step.filter((_, i) => !nearCut.has(i));

  // detail and colour, once a second, at a size where single objects still show
  const cw = 180, ch = 320, csize = cw * ch * 3;
  const rgb = (await ff(["-v", "error", "-i", file, "-an", "-vf", `fps=1,scale=${cw}:${ch}:flags=area,format=rgb24`, "-f", "rawvideo", "-"])).stdout;
  const details: number[] = [], colours: number[] = [];
  for (let f = 0; (f + 1) * csize <= rgb.length; f++) {
    const p = rgb.subarray(f * csize, (f + 1) * csize);
    const lum = new Float32Array(cw * ch);
    let srg = 0, syb = 0, srg2 = 0, syb2 = 0;
    for (let i = 0; i < cw * ch; i++) {
      const r = p[i * 3], g = p[i * 3 + 1], b = p[i * 3 + 2];
      lum[i] = (r + g + b) / 3;
      const rg = r - g, yb = 0.5 * (r + g) - b;
      srg += rg; syb += yb; srg2 += rg * rg; syb2 += yb * yb;
    }
    let gx = 0, gy = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x + 1 < cw; x++) gx += Math.abs(lum[y * cw + x + 1] - lum[y * cw + x]);
    for (let y = 0; y + 1 < ch; y++) for (let x = 0; x < cw; x++) gy += Math.abs(lum[(y + 1) * cw + x] - lum[y * cw + x]);
    details.push(((gx / (ch * (cw - 1)) + gy / ((ch - 1) * cw)) / 2 / 255) * 100);
    const N = cw * ch, mrg = srg / N, myb = syb / N;
    colours.push(Math.sqrt(Math.max(0, srg2 / N - mrg * mrg) + Math.max(0, syb2 / N - myb * myb)) + 0.3 * Math.sqrt(mrg * mrg + myb * myb));
  }

  // Sharpness of every frame: the mean strength of its fine detail (a Laplacian), at 270 x 480, read as a stream. With it, the mean
  // brightness of the frame: a white flash or a fade to black also loses its fine detail, but it is not a blur. It shows as a frame
  // brighter than the pictures on both sides of it, or darker than both; a blurred frame is as bright as its neighbours, and a
  // blurred cross-fade lies between them.
  const sw = 270, sh = 480, sharp: number[] = [], luma: number[] = [];
  await ffFrames(["-v", "error", "-i", file, "-an", "-vf", `fps=${fps},scale=${sw}:${sh}:flags=area,format=gray`, "-f", "rawvideo", "-"], sw * sh, (g) => {
    let sum = 0, light = 0;
    for (let y = 1; y + 1 < sh; y += 1) { const row = y * sw; for (let x = 1; x + 1 < sw; x += 1) { const i = row + x; sum += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - sw] - g[i + sw]); light += g[i]; } }
    sharp.push(sum / ((sw - 2) * (sh - 2))); luma.push(light / ((sw - 2) * (sh - 2)));
  });
  const softRaw: number[] = []; let dip = 1;
  for (let i = 0; i < sharp.length; i++) {
    if (nearCut.has(i)) continue; // single hard-cut boundary frame is not a blurred run
    const b0 = Math.max(0, i - 14), b1 = Math.max(0, i - 3), a0 = i + 4, a1 = i + 15;
    const before = sharp.slice(b0, b1), after = sharp.slice(a0, a1);
    if (before.length < 4 || after.length < 4) continue;
    const ref = Math.min(median(before), median(after));
    if (ref <= 0.5) continue; // a picture with nothing in it (a fade from black) has no sharpness to lose
    const lb = median(luma.slice(b0, b1)), la = median(luma.slice(a0, a1));
    if (isFlashFrame(luma, i, lb, la)) continue; // a flash or a fade (including flash right on a bright↔dark cut), not a blur
    const ratio = sharp[i] / ref;
    dip = Math.min(dip, ratio);
    if (ratio < SOFT) softRaw.push(i);
  }
  const soft = filterBlurredRuns(softRaw, 3);

  return {
    softFrames: soft.length, softAt: soft.slice(0, 12).map((i) => round(i / fps, 2)), sharpestDip: round(dip, 2),
    duration: round(n / fps),
    perSecond: perSecond.map((v) => round(v)),
    ...summarise(perSecond),
    worstWindow: round(Math.min(...everyWindow)),
    deadWindows: everyWindow.filter((v) => v < DEAD).length,
    hook: [round(perSecond[0] ?? 0), round(perSecond[1] ?? 0)],
    flowMedian: round(median(flow)),
    flowP10: round(percentile(flow, 0.1)),
    stillPct: round((flow.filter((v) => v < STILL).length / Math.max(1, flow.length)) * 100, 1),
    hardCutsPerMin: round((cuts.length / (n / fps)) * 60, 1),
    detail: round(median(details)),
    colorfulness: round(median(colours), 1),
  };
};

/** Loudness the way YouTube and EBU R128 measure it. Works on an MP4 or on any audio file. */
export const measureAudio = async (file: string): Promise<AudioMetrics> => {
  const log = (await ff(["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"])).stderr;
  const summary = log.slice(log.lastIndexOf("Summary:"));
  const num = (re: RegExp) => { const m = summary.match(re); if (!m) throw new Error(`${file}: could not read loudness (no audio track?)`); return m[1] === "-inf" ? -Infinity : Number(m[1]); };
  const momentary = [...log.matchAll(/ M:\s*(-?[\d.]+) S:/g)].map((m) => Number(m[1]));
  const core = momentary.slice(10, Math.max(11, momentary.length - 10)); // one line every 100 ms
  // stereo width from the decoded samples
  const pcm = (await ff(["-v", "error", "-i", file, "-vn", "-ac", "2", "-ar", "16000", "-f", "s16le", "-"])).stdout;
  let mid = 0, side = 0;
  for (let i = 0; i + 3 < pcm.length; i += 4) { const l = pcm.readInt16LE(i), r = pcm.readInt16LE(i + 2); mid += ((l + r) / 2) ** 2; side += ((l - r) / 2) ** 2; }
  return {
    integrated: num(/I:\s+(-?[\d.]+|-inf) LUFS/),
    range: num(/LRA:\s+(-?[\d.]+|-inf) LU/),
    truePeak: num(/Peak:\s+(-?[\d.]+|-inf) dBFS/),
    momentaryMin: round(core.length ? Math.min(...core) : -Infinity, 1),
    momentaryP5: round(percentile(core, 0.05), 1),
    stereoWidth: side > 0 && mid > 0 ? round(10 * Math.log10(side / mid), 1) : -Infinity,
  };
};
