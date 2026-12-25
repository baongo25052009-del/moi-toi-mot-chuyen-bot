export const W = 1080;
export const H = 1920;
export const FPS = 30;

export const INK = "#271724"; // CHAR round 2: plum-black outline (was warm dark-brown #2a1c15) — matches Ricks ink
export const LINE = 7; // base outline width at scale 1

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeOutBack = (t: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  t = clamp(t);
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
/** Ricks Clips minimum-jerk 0..1 curve: single smooth bell velocity profile for camera moves. */
export const minJerk = (t: number) => {
  const x = clamp(t);
  return x * x * x * (10 - 15 * x + 6 * x * x);
};
/** Ricks Clips acting hit curve (30fps): anticipation dip -> fast 2f snap -> overshoot -> damped spring settle. */
export const hitCurve = (
  ageFrames: number,
  o: { antic?: number; act?: number; settle?: number; dip?: number; over?: number } = {},
) => {
  const antic = o.antic ?? 2.2;
  const act = o.act ?? 2.2;
  const settle = o.settle ?? 7.5;
  const dip = o.dip ?? 0.12;
  const over = o.over ?? 0.20;
  if (ageFrames <= 0) return 0;
  if (ageFrames < antic) return -dip * Math.sin((ageFrames / antic) * Math.PI * 0.5);
  if (ageFrames < antic + act) return lerp(-dip, 1 + over, (ageFrames - antic) / act);
  const s = ageFrames - antic - act;
  if (s > settle * 2.4) return 1;
  return 1 + over * Math.exp(-s / (settle * 0.38)) * Math.cos((s / settle) * Math.PI * 1.5);
};

// deterministic pseudo-random
export const rand = (seed: number) => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
export const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
};

// color helpers
const hex = (c: string) => {
  let h = c.replace("#", "");
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b);
  return toHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
};
export const shade = (c: string, amt: number) => (amt < 0 ? mix(c, "#000000", -amt) : mix(c, "#ffffff", amt));
export const darkInk = (c: string) => mix(c, INK, 0.75);
export const rgba = (c: string, a: number) => {
  const [r, g, b] = hex(c);
  return `rgba(${r},${g},${b},${a})`;
};

/** How much of the picture an insert card may cover. The world behind it is never dimmed or hidden (see QUALITY_GATES.md). */
export const INSERT_SHARE = 0.17;
/**
 * Where everything that must be read sits: signs, boards, labels and cards. The central 860 x 1200 of the frame,
 * minus the bottom 420 px and the right 200 px, where the platform draws its own text and buttons over the video.
 */
export const SAFE = { left: 110, right: 880, top: 360, bottom: 1500 };
/** How high the face of a flat sign prop starts above the ground, in drawing units (a bean is 362 tall): above every head and hat. */
export const SIGN_LIFT = 470;

/** v11 Dual-Format Engine: 9:16 vertical Shorts (1080x1920) OR 16:9 horizontal YouTube Long-Form < 10 min (1920x1080). */
export type VideoFormat = "9:16" | "16:9";
export const canvasSize = (format: VideoFormat = "9:16"): { w: number; h: number } =>
  format === "16:9" ? { w: 1920, h: 1080 } : { w: W, h: H };
export const safeZoneFor = (format: VideoFormat = "9:16") =>
  format === "16:9"
    ? { left: 120, right: 1800, top: 96, bottom: 950 }
    : SAFE;
