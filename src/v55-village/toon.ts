// Built directly on mromidev/claude-animated-shorts (MIT) toon.ts:
// Superellipse bean heads (H/W 0.94, pointed crown 1.75, fuller jaw 2.3, chin taper -0.12),
// thick-thin plum inkRing (#241726) weighted away from light, soft painted crescents,
// lidded eyes + 4-frame blinks, single-stroke thin tapered limbs with ink-dot hands,
// planted cycloid 2-bone IK stride (bodySide) + Vietnamese harvest village cast & props.
// Design space: 600 x 1000 units (soles at y = 975).

export const INK = "#241726";
export const SKIN = "#ffe4c6";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.96, 0.87, 0.85];
const SH_CLOTH: C3 = [0.66, 0.68, 0.76];
const SH_FELT: C3 = [0.64, 0.64, 0.72];

export type Build = "adult" | "stout" | "kid";
export type HatKind = null | "straw" | "conical" | "bunWhite" | "bunDark" | "baldSide";
export type Outfit = {
  jacket: string;
  shirt?: string;
  pants: string;
  boots: string;
  hat?: HatKind;
  overalls?: boolean;
  vest?: string;
  buttons?: string;
  moustache?: string;
  skin?: string;
  glassesLow?: boolean;   // dark glasses perched LOW on nose bridge BELOW eyes throughout film
  glassesRound?: boolean; // thin clear round granny glasses (eyes 100% visible)
  lashes?: boolean;
  build?: Build;
};

type P2 = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
const rnd = (seed: number, k: number) => {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2];
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

// ---------------- Village Cast ----------------
export const TI: Outfit = {
  jacket: "#2d5ea8",
  shirt: "#f4cd56",
  pants: "#233c6e",
  boots: "#b98948",
  hat: "straw",
  overalls: true,
  buttons: "#f5cf58",
  skin: "#ffe4c6",
  build: "kid",
};
export const ONG_CHU: Outfit = {
  jacket: "#a35e22",
  vest: "#f6ecd6",
  pants: "#323442",
  boots: "#8f552a",
  hat: "baldSide",
  buttons: "#e8be4a",
  moustache: "#462b1c",
  glassesLow: true, // KEPT perched low on nose bridge throughout EVERY shot so eyes are always visible!
  skin: "#fce0c0",
  build: "stout",
};
export const CU_BA: Outfit = {
  jacket: "#7d4ca8",
  pants: "#3a3548",
  boots: "#5c4234",
  hat: "bunWhite",
  buttons: "#d8c4eb",
  glassesRound: true,
  lashes: true,
  skin: "#fbe1c4",
  build: "adult",
};
export const VILLAGER_1: Outfit = {
  jacket: "#5b7c47",
  pants: "#333a30",
  boots: "#5b412c",
  hat: "conical",
  buttons: "#d7c99f",
  moustache: "#4a3829",
  skin: "#f3cba6",
  build: "adult",
};
export const VILLAGER_2: Outfit = {
  jacket: "#2e7f85",
  pants: "#2e3945",
  boots: "#4e392d",
  hat: "bunDark",
  buttons: "#cde6e8",
  lashes: true,
  skin: "#fae0c2",
  build: "adult",
};

// ---------------- Pen (canvas helper from claude-animated-shorts) ----------------
export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2];
    const dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0;
    const c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((pt, i) => { const [x, y] = this.P(pt[0], pt[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) {
      const ang = rad(a0 + ((a1 - a0) * i) / 24);
      pts.push([cx + rx * Math.cos(ang), cy + ry * Math.sin(ang)]);
    }
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc));
    const [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]);
      inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};
const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};
const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- Bean Head Contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };
export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};
export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.06 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.25 * (rnd(seed, 2) - 0.5),
  nBot: 2.3 + 0.25 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.05 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.03 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(5 * (rnd(seed, 7) - 0.5)),
  noise: 0.007,
  seed,
});
export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- Faces & Perched-Low Glasses ----------------
export type Expr =
  | "neutral" | "stern" | "angry" | "smug" | "suspicious" | "gentleSmile"
  | "grin" | "laugh" | "nervous" | "shock" | "dazed" | "pained" | "cry" | "smile" | "smile_closed" | "wink";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral" | "sad";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "shout" | "cry";

const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK; asymBrow?: boolean }> = {
  neutral:      { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern:        { eye: ["lid", "lid"], brow: [4, -3], mouth: "frown" },
  angry:        { eye: ["lid", "lid"], brow: [6, -5], mouth: "shout" },
  smug:         { eye: ["lid", "lid"], brow: [1, -4], mouth: "smirk", asymBrow: true },
  suspicious:   { eye: ["slit", "slit"], brow: [3, -2], mouth: "dash", asymBrow: true },
  gentleSmile:  { eye: ["dot", "dot"], brow: [-2, -2], mouth: "smile" },
  grin:         { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh:        { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  nervous:      { eye: ["small", "small"], brow: [-3, 3], mouth: "wave" },
  shock:        { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  dazed:        { eye: ["spiral", "spiral"], brow: [-3, 3], mouth: "wave" },
  pained:       { eye: ["squeeze", "lid"], brow: [-3, 2], mouth: "teeth" },
  cry:          { eye: ["sad", "sad"], brow: [-4, 5], mouth: "cry" },
  smile:        { eye: ["dot", "dot"], brow: [-1, -1], mouth: "smile" },
  smile_closed: { eye: ["happy", "happy"], brow: [-1, -1], mouth: "smileWide" },
  wink:         { eye: ["dot", "happy"], brow: [-2, -2], mouth: "smile" },
};

const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string) => {
  const lx = x + look * 3 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ey, 4.2 * u, 5.8 * u, INK, 0); break;
    case "small": p.ell(lx, ey, 3.2 * u, 4.6 * u, INK, 0); break;
    case "lid": p.ell(lx, ey - u, 7.2 * u, 6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw); break;
    case "slit": p.ell(lx, ey, 7 * u, 2.8 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "sad":
      p.ell(x, ey, 8.5 * u, 8.5 * u, WHITE, 2.5 * u);
      p.dot(lx, ey + 1.5 * u, 3.4 * u);
      // shimmering tears streaming down cheek
      p.ell(x + side * 3 * u, ey + 13 * u, 3.2 * u, 5.2 * u, "#8ad4ff", 1.8 * u);
      p.ell(x + side * 5 * u, ey + 24 * u, 2.4 * u, 3.8 * u, "#8ad4ff", 1.5 * u);
      break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3.1 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3.2 * u], [mx - rx, y + 3.2 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1, openTalk = 0) => {
  const mw = 4 * u;
  if (openTalk > 0.35) {
    // Dynamic syllable lip-sync mouth for spoken dialogue
    const ry = (5.5 + openTalk * 6.5) * u;
    const rx = (9.5 + openTalk * 4.0) * u * k;
    dmouth(p, mx, my - 2 * u, rx, ry, u, openTalk > 0.75);
    return;
  }
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 4 * u, 7.5 * u * k, 4.2 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7.5 * u * k, 4.2 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8.5 * u * k, 4.8 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11.5 * u * k, 6.2 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "shout": dmouth(p, mx, my - 2 * u, 13 * u * k, 10.5 * u, u, true); break;
    case "o": p.ell(mx + 3 * u, my, 3.8 * u, 4.4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "cry": p.arc(mx, my + 7 * u, 10 * u * k, 7.5 * u, 195, 345, mw); break;
    case "wave": {
      const s: P2[] = [];
      for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.8 * u * Math.sin(i * 1.3)]);
      p.stroke(s, 3 * u);
      break;
    }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
  }
};

/** Perched-low dark sunglasses sitting low on nose bridge BELOW eyes so ông chủ's eyes are ALWAYS 100% visible! */
const drawGlassesLowFront = (p: Pen, fx: number, ey: number, u: number) => {
  const gy = ey + 11.5 * u; // sits clearly below eye level (ey) and above moustache (ey + 19u)!
  const lw = 11.5 * u, lh = 5.4 * u, gx = 13.5 * u;
  // Rim bridge & temples
  p.stroke([[fx - gx - lw, gy - 2 * u], [fx - gx - lw - 7 * u, gy - 5 * u]], 2.6 * u, "#1f1d24");
  p.stroke([[fx + gx + lw, gy - 2 * u], [fx + gx + lw + 7 * u, gy - 5 * u]], 2.6 * u, "#1f1d24");
  p.stroke([[fx - gx + lw, gy - 1.5 * u], [fx + gx - lw, gy - 1.5 * u]], 3.0 * u, "#1f1d24");
  for (const s of [-1, 1]) {
    const cx = fx + s * gx;
    p.poly(rrect(cx - lw, gy - lh, cx + lw, gy + lh, 3.2 * u, 4), "#2b2a34", 2.6 * u);
    // subtle white specular slash on lowered dark lens
    p.stroke([[cx - lw * 0.45, gy - lh * 0.45], [cx - lw * 0.1, gy + lh * 0.45]], 1.8 * u, "rgba(255,255,255,0.45)");
  }
};

const drawGlassesLowSide = (p: Pen, hx: number, ey: number, u: number) => {
  const gx = hx + 33 * u, gy = ey + 10.5 * u;
  p.stroke([[hx + 5 * u, ey + 2 * u], [gx - 6 * u, gy - 2 * u]], 2.8 * u, "#1f1d24");
  p.poly(rrect(gx - 8 * u, gy - 5 * u, gx + 10 * u, gy + 5.5 * u, 3 * u, 4), "#2b2a34", 2.6 * u);
  p.stroke([[gx - 2 * u, gy - 2.5 * u], [gx + 3 * u, gy + 2.5 * u]], 1.8 * u, "rgba(255,255,255,0.45)");
};

const drawGlassesRoundFront = (p: Pen, fx: number, ey: number, u: number) => {
  const gx = 13.5 * u, r = 10.2 * u;
  p.stroke([[fx - gx + r, ey], [fx + gx - r, ey]], 2.4 * u, "#3c3048");
  for (const s of [-1, 1]) {
    p.ell(fx + s * gx, ey, r, r, "rgba(255,255,255,0.12)", 2.5 * u);
  }
};

const faceFront = (
  p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number,
  brim: boolean, skin: string, o: Outfit, talkOpen = 0,
) => {
  const u = W / 100, F = FACE[expr];
  const fx = cx + 7 * u * facing;
  const ex = (F.eye[0] === "shock" ? 12.5 : 13.5) * u;
  // Slightly raise eyes on glassesLow so eyes sit cleanly above the perched-low lenses!
  const ey = cy - (o.glassesLow ? 5 * u : 0);
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, look, skin);
    const [dI, dO] = F.brow;
    const asym = F.asymBrow && side === 1 ? -4.5 : 0;
    const by = ey - (brim ? 16 : 19) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 5 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    else taper(p, [x - side * 8.5 * u, by + (dI + asym) * u], [x + side * 8.5 * u, by + (dO + asym) * u], 5 * u, 2.5 * u);
    if (o.lashes && kind !== "shock") {
      p.stroke([[x + side * 8 * u, ey - 2 * u], [x + side * 12 * u, ey - 5 * u]], 2.2 * u);
    }
  }
  if (o.glassesRound) drawGlassesRoundFront(p, fx, ey, u);
  if (o.glassesLow) drawGlassesLowFront(p, fx, ey, u);
  const mx = cx + 8 * u * facing;
  const my = cy + (o.glassesLow ? 25 : 21) * u;
  mouth(p, F.mouth, mx, my, u, 1, talkOpen);
  if (o.moustache) {
    const st = o.build === "stout";
    const musY = o.glassesLow ? cy + 17.5 * u : cy + 13 * u;
    for (const s of [-1, 1])
      taper(p, [mx + s * 1.5 * u, musY], [mx + s * (st ? 18 : 14) * u, musY + (st ? -1.5 : 2) * u], st ? 5.2 * u : 4.2 * u, 1.6 * u, o.moustache);
  }
  if (expr === "nervous" || expr === "shock") {
    p.ell(cx + 39 * u * (facing || 1), cy - 22 * u, 3.2 * u, 5.4 * u, "#8ad4ff", 2 * u);
  }
};

const faceSide = (
  p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, o: Outfit, talkOpen = 0,
) => {
  const u = W / 100, F = FACE[expr];
  const ex = hx + 27 * u;
  const ey = hy - (o.glassesLow ? 4.5 * u : 0);
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin);
  const by = ey - (brim ? 16 : 19) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 5 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  if (o.glassesLow) drawGlassesLowSide(p, hx, ey, u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  const my = hy + (o.glassesLow ? 25 : 21) * u;
  mouth(p, F.mouth, hx + 33 * u, my, u, 0.65, talkOpen);
  if (o.moustache) {
    taper(p, [hx + 41 * u, hy + 17 * u], [hx + 25 * u, hy + 15 * u], 5 * u, 1.6 * u, o.moustache);
  }
  if (expr === "nervous" || expr === "shock") p.ell(hx - 28 * u, hy - 22 * u, 3.2 * u, 5.4 * u, "#8ad4ff", 2 * u);
};

// ---------------- Vietnamese Hats & Hair ----------------
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  if (o.hat === "bunWhite" || o.hat === "bunDark") {
    const col = o.hat === "bunWhite" ? "#dce2ec" : "#3a2a24";
    const bx = cx, by = hc - H.b - 13 * u;
    const bp = ellPts(bx, by, 24 * u, 19 * u);
    p.shadedFill(bp, col, mul(col, SH_FELT), light, 24 * u);
    p.inkRing(bp, ow * 0.82, thick);
  }
  if (o.hat === "straw") {
    // Back half of wide woven straw brim (perched cleanly above eyebrows!)
    const brim = ellPts(cx, hc - H.b * 0.72, 82 * u, 13 * u);
    p.shadedFill(brim, "#f2cf72", "#d4a948", light, 82 * u);
    p.inkRing(brim, ow * 0.85, thick);
  }
  if (o.hat === "conical") {
    const by = hc - H.b * 0.66;
    const cone: P2[] = [[cx - 88 * u, by + 6 * u], [cx, by - 58 * u], [cx + 88 * u, by + 6 * u]];
    p.shadedFill(cone, "#edd48c", "#c9aa5c", light, 88 * u);
    p.inkRing(cone, ow * 0.85, thick);
  }
  if (o.hat === "baldSide") {
    for (const s of [-1, 1]) {
      const tuft = ellPts(cx + s * (H.a + 4 * u), hc - 4 * u, 12 * u, 17 * u);
      p.shadedFill(tuft, "#5c3d2a", "#3a2518", light, 14 * u);
      p.inkRing(tuft, ow * 0.72, thick);
    }
  }
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b;
  if (o.hat === "straw") {
    const yb = hc - H.b * 0.72;
    const dom = rrect(cx - 46 * u, yb - 36 * u, cx + 46 * u, yb + 2 * u, 18 * u, 6);
    p.shadedFill(dom, "#f6d87e", "#d4aa48", light, 48 * u);
    p.clip(dom, () => {
      p.band([[cx - 52 * u, yb - 7 * u], [cx + 52 * u, yb - 7 * u]], "#2563eb", 11 * u, 2 * u);
    });
    p.poly(dom, null, ow * 0.88);
    // Front rim curve cleanly above eyebrows
    p.arc(cx, yb, 82 * u, 13 * u, 0, 180, ow * 0.85, INK);
  } else if (o.hat === "conical") {
    const by = hc - H.b * 0.66;
    const cone: P2[] = [[cx - 88 * u, by + 6 * u], [cx, by - 58 * u], [cx + 88 * u, by + 6 * u]];
    p.shadedFill(cone, "#f0d992", "#cbb063", light, 88 * u);
    // Palm leaf rings
    for (const k of [0.35, 0.65]) {
      p.stroke([[cx - 86 * u * k, by + 6 * u - 56 * u * (1 - k)], [cx + 86 * u * k, by + 6 * u - 56 * u * (1 - k)]], 2.2 * u, "#9e8142");
    }
    p.poly(cone, null, ow * 0.88);
  } else if (o.hat === "bunWhite" || o.hat === "bunDark") {
    const col = o.hat === "bunWhite" ? "#dce2ec" : "#3a2a24";
    const cut = crown + 0.34 * HH;
    const keep = (x: number, y: number) => y < cut || (side && x < cx - 8 * u && y < hc + 0.3 * H.b);
    const n = hp.length;
    const si = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(si), ...hp.slice(0, si)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length >= 3) {
      p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
      p.poly(arc, null, ow * 0.88);
    }
  }
};

// ---------------- Handheld Props Attached Strictly to Wrist (hx, hy) ----------------
export type Prop = null | "contract" | "cash";

const drawHeldProp = (p: Pen, prop: Prop, hx: number, hy: number, u: number) => {
  if (!prop) return;
  if (prop === "contract") {
    // Crimson hardcover "HỢP ĐỒNG" ledger with cream plate & red official seal stamp (compact, NEVER covers face!)
    const w = 44 * u, h = 54 * u;
    const x0 = hx - w * 0.5, y0 = hy - h * 0.55;
    p.poly(rrect(x0, y0, x0 + w, y0 + h, 5 * u, 4), "#8f2c24", 3.6 * u);
    p.poly(rrect(x0, y0, x0 + 9 * u, y0 + h, 3 * u, 3), "#5e1a15", 2.8 * u);
    // White page edge along bottom
    p.poly(rrect(x0 + 4 * u, y0 + h - 7 * u, x0 + w - 2 * u, y0 + h - 1 * u, 2 * u, 2), "#f8f2e2", 2.2 * u);
    // Cream title plaque
    p.poly(rrect(x0 + 13 * u, y0 + 8 * u, x0 + w - 5 * u, y0 + 23 * u, 2.5 * u, 2), "#fff7e0", 2 * u);
    p.stroke([[x0 + 16 * u, y0 + 14 * u], [x0 + w - 9 * u, y0 + 14 * u]], 2.2 * u, "#3c2018");
    p.stroke([[x0 + 16 * u, y0 + 19 * u], [x0 + w - 13 * u, y0 + 19 * u]], 2.0 * u, "#3c2018");
    // Bold official red round seal stamp!
    p.ell(x0 + w - 13 * u, y0 + 35 * u, 7.5 * u, 7.5 * u, "#dc2626", 2.2 * u);
    p.ell(x0 + w - 13 * u, y0 + 35 * u, 3.2 * u, 3.2 * u, "#fca5a5", 0);
  } else if (prop === "cash") {
    // Crisp fan/bundle of green VND bills wrapped with cream band (held cleanly off to side/chest!)
    const bw = 46 * u, bh = 24 * u;
    const bx = hx - bw * 0.15, by = hy - bh * 0.5;
    // Slight back bill
    p.poly(rotPts(rrect(bx, by - 5 * u, bx + bw, by + bh - 5 * u, 4 * u, 3), rad(-10), hx, hy), "#1d8a4e", 3 * u);
    // Front bill
    p.poly(rrect(bx, by, bx + bw, by + bh, 4 * u, 3), "#26ad62", 3.4 * u);
    p.poly(rrect(bx + 4 * u, by + 4 * u, bx + bw - 4 * u, by + bh - 4 * u, 2.5 * u, 2), null, 1.6 * u);
    p.poly(rrect(bx + bw * 0.36, by, bx + bw * 0.64, by + bh, 1.5 * u, 2), "#f8ebd0", 2.2 * u);
    p.ell(bx + bw * 0.5, by + bh * 0.5, 4.5 * u, 4.5 * u, "#15803d", 0);
  }
};

// ---------------- Bodies (built directly on claude-animated-shorts bodyFront & bodySide) ----------------
const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.38, tw: 0.8 },
  stout: { a: 118, torso: 1.14, legs: 1.32, tw: 0.94 },
  kid:   { a: 112, torso: 0.86, legs: 1.02, tw: 0.72 },
};

export type Gesture =
  | "none" | "hips" | "crossed" | "pointLeft" | "pointRight" | "gentleSignal"
  | "shrug" | "clap" | "wave" | "shockBack" | "handOverRight" | "handOverLeft"
  | "receiveLeft" | "receiveRight" | "cheerSide" | "rubHead" | "reachRight";

export type FrontOpts = {
  phase?: number;
  expr?: Expr;
  mode?: "march" | "stroll" | "stand" | "sit" | "sitDazed" | "splat" | "hopOneFoot" | "brake" | "fall";
  gesture?: Gesture;
  look?: number;
  blink?: boolean | number;
  lift?: number;
  prop?: Prop;
  tilt?: number;
  headTilt?: number;
  light?: number;
  facing?: -1 | 0 | 1;
  seed?: number;
  talkOpen?: number;
  barefootLeft?: boolean; // true on ông chủ after left sandal flies off in Shot 11!
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const {
    phase = 0, expr = "neutral", mode = "stand", gesture = "none", look = 0, blink = false, lift = 55,
    prop = null, tilt = 0, headTilt = 0, light = DEF_LIGHT, facing = 0, seed = 1, talkOpen = 0, barefootLeft = false,
  } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  const bob = mode === "march" ? 0.025 * tall * Math.cos(2 * two * phase) : mode === "stroll" ? 0.015 * tall * Math.cos(2 * two * phase) : 0;

  // Special sprawled flat on brick ground ("ngã lăn kềnh" impact/settle — 100% ON TOP of bricks, zero clipping!)
  if (mode === "splat") {
    // Rotate -86° around body center (300, 640) and drop cleanly to y=905 so head lies left (x~30), feet right (x~605), belly on bricks!
    p.rot = [rad(-86), 300, 640, 20, 255];
    const innerOpts: FrontOpts = { ...opts, mode: "fall", tilt: 0, headTilt: 8, gesture: "shockBack" };
    drawStandingBody(p, o, innerOpts, Bd, skin, lid, H, W, HH, u, sole, 0, talkOpen, barefootLeft, light, facing, seed);
    p.rot = null;
    return;
  }

  drawStandingBody(p, o, { ...opts, phase, expr, mode, gesture, look, blink, lift, prop, tilt, headTilt }, Bd, skin, lid, H, W, HH, u, sole, bob, talkOpen, barefootLeft, light, facing, seed);
};

function drawStandingBody(
  p: Pen, o: Outfit, opts: FrontOpts,
  Bd: { a: number; torso: number; legs: number; tw: number },
  skin: string, lid: number, H: Blob, W: number, HH: number, u: number, sole: number, bob: number,
  talkOpen: number, barefootLeft: boolean, light: number, facing: -1 | 0 | 1, seed: number,
) {
  const { phase = 0, expr = "neutral", mode = "stand", gesture = "none", look = 0, lift = 55, prop = null, tilt = 0, headTilt = 0 } = opts;
  const two = Math.PI * 2;
  const torsoBot = (mode === "sit" || mode === "sitDazed") ? sole - 0.22 * HH : sole - Bd.legs * HH + bob;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, 0.55), armCol = mix(o.jacket, INK, 0.5), footCol = o.boots;
  const legW = 5.8 * u, footW = 7.6 * u;
  const leftFootCol = barefootLeft ? skin : footCol;

  // ---- legs + feet ----
  const prevRot = p.rot;
  if (!prevRot) p.rot = null;
  if (mode === "sit" || mode === "sitDazed") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY];
      const k: P2 = [300 + side * 42 * u, hipY + 0.14 * HH];
      const f: P2 = [300 + side * 56 * u, sole - 7 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      const fc = side === -1 ? leftFootCol : footCol;
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 12 * u, f[1] - 5 * u], footW, fc);
    }
  } else if (mode === "hopOneFoot") {
    // Right leg planted firmly on ground (wearing remaining brown sandal), LEFT BARE FOOT lifted bent high up!
    const hopBob = Math.abs(Math.sin(phase * two)) * 18 * u;
    const rh: P2 = [300 + 13 * u, hipY - hopBob], rf: P2 = [300 + 15 * u, sole - 4 * u - hopBob];
    p.stroke(curve(rh, [300 + 17 * u, (rh[1] + rf[1]) * 0.5], rf), legW, legCol);
    footStroke(p, [rf[0] - 3 * u, rf[1]], [rf[0] + 15 * u, rf[1] + 0.5 * u], footW, footCol);
    // Lifted bare left foot!
    const lh: P2 = [300 - 15 * u, hipY - hopBob];
    const lk: P2 = [300 - 46 * u, hipY + 0.42 * HH - hopBob];
    const lf: P2 = [300 - 24 * u, hipY + 0.72 * HH - hopBob];
    p.stroke(curve(lh, lk, lf), legW, legCol);
    footStroke(p, [lf[0] + 2 * u, lf[1]], [lf[0] - 13 * u, lf[1] + 4 * u], footW, skin);
  } else if (mode === "brake") {
    // Heels dug forward firmly stopping abruptly before cat & dog!
    const legs: [P2, P2, P2, number][] = [
      [[300 - 14 * u, hipY], [300 - 28 * u, hipY + 0.55 * HH], [300 - 44 * u, sole - 4 * u], -1],
      [[300 + 14 * u, hipY], [300 + 4 * u, hipY + 0.55 * HH], [300 + 12 * u, sole - 4 * u], 1],
    ];
    for (const [h, k, f, side] of legs) {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - 4 * u, f[1]], [f[0] + side * 14 * u, f[1] - 4 * u], footW, side === -1 ? leftFootCol : footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2, number][] = [
      [[300 - 15 * u, hipY], [300 - 44 * u, hipY + 0.52 * HH], [300 - 66 * u, hipY + 0.76 * HH], -1],
      [[300 + 15 * u, hipY], [300 + 48 * u, hipY + 0.46 * HH], [300 + 70 * u, hipY + 0.28 * HH], 1],
    ];
    for (const [h, k, f, side] of legs) {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, f, [f[0] + side * 14 * u, f[1] + (side > 0 ? -6 : 4) * u], footW, side === -1 ? leftFootCol : footCol);
    }
  } else {
    const L = mode === "march" ? lift * 1.2 : mode === "stroll" ? lift * 0.55 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * L;
      const hx = 300 + side * 15 * u, fx = 300 + side * 22 * u, fy = sole - 4 * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (1.5 * u + up * 0.16), (hipY + fy) / 2 - up * 0.08];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u, fy + 0.5 * u], footW, side === -1 ? leftFootCol : footCol);
    }
  }

  // ---- upper body ----
  const sway = mode === "march" ? 1.6 * Math.sin(two * phase) : mode === "stroll" ? 1.0 * Math.sin(two * phase) : mode === "hopOneFoot" ? 4.5 * Math.sin(two * phase) : 0;
  const A = tilt + sway + (mode === "brake" ? 13 : 0);
  if (!prevRot) p.rot = A ? [rad(A), 300, hipY] : null;

  const T: Blob = {
    a: ((Bd.tw / 2) * W) / 1.06,
    b: 0.5 * (torsoBot - (chin - 0.25 * HH)),
    nTop: 2.2, nBot: 2.6,
    egg: o.build === "stout" ? 0.18 : 0.12,
    asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7,
  };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.14 * HH];
  const hang = (side: number, fwd = 0): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 8 * u]];
  };

  type Arm = { pts: [P2, P2, P2]; front: boolean; holds?: boolean };
  const arms: Arm[] = [];
  const sw = mode === "march" || mode === "stroll" ? Math.sin(two * phase) : 0;

  if (mode === "fall" || gesture === "shockBack") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.2 * T.a + 12 * u), S[1] - 0.18 * HH], [tcx + side * (1.32 * T.a + 24 * u), S[1] - 0.58 * HH]], front: false });
    }
  } else if (gesture === "hips") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.42 * T.a + 12 * u), S[1] + 0.36 * HH], [tcx + side * (0.88 * T.a), torsoBot - 0.12 * HH]], front: true });
    }
  } else if (gesture === "crossed") {
    arms.push({ pts: [sh(-1), [tcx - 1.2 * T.a, chin + 0.54 * HH], [tcx + 0.52 * T.a, chin + 0.56 * HH]], front: true });
    arms.push({ pts: [sh(1), [tcx + 1.2 * T.a, chin + 0.58 * HH], [tcx - 0.52 * T.a, chin + 0.52 * HH]], front: true });
  } else if (gesture === "pointLeft") {
    // Bent elbow pointing diagonally forward-left so hand stays 100% INSIDE tight close-up frames (Req #3!)
    const S = sh(-1);
    const jab = Math.sin(phase * two) * 6 * u;
    arms.push({ pts: [S, [S[0] - 0.34 * HH, S[1] + 0.24 * HH], [S[0] - 0.54 * HH - jab, S[1] - 0.02 * HH + jab * 0.4]], front: true, holds: !!prop });
    arms.push({ pts: [sh(1), [tcx + 1.35 * T.a + 10 * u, sh(1)[1] + 0.36 * HH], [tcx + 0.88 * T.a, torsoBot - 0.14 * HH]], front: true });
  } else if (gesture === "pointRight" || gesture === "gentleSignal") {
    const S = sh(1);
    const jab = Math.sin(phase * two) * (gesture === "gentleSignal" ? 3 : 6) * u;
    const liftY = gesture === "gentleSignal" ? 0.14 * HH : -0.04 * HH;
    arms.push({ pts: hang(-1, 0), front: false });
    arms.push({ pts: [S, [S[0] + 0.44 * HH, S[1] + 0.22 * HH], [S[0] + 0.84 * HH + jab, S[1] + liftY - jab * 0.4]], front: true, holds: !!prop });
  } else if (gesture === "shrug") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.28 * T.a + 10 * u), S[1] + 0.42 * HH], [tcx + side * (1.46 * T.a + 18 * u), S[1] + 0.14 * HH]], front: false });
    }
  } else if (gesture === "clap") {
    const c = 4 * u * Math.sin(phase * two * 2);
    arms.push({ pts: [sh(-1), [tcx - 1.05 * T.a, chin + 0.58 * HH], [tcx - 5 * u - c, chin + 0.48 * HH]], front: true });
    arms.push({ pts: [sh(1), [tcx + 1.05 * T.a, chin + 0.58 * HH], [tcx + 5 * u + c, chin + 0.48 * HH]], front: true });
  } else if (gesture === "rubHead" || mode === "sitDazed") {
    arms.push({ pts: [sh(-1), [tcx - 1.2 * T.a, chin + 0.46 * HH], [tcx - 0.95 * T.a, torsoBot]], front: false });
    arms.push({ pts: [sh(1), [tcx + 1.25 * T.a + 14 * u, chin - 0.16 * HH], [tcx + 28 * u, hc - H.b * 0.78]], front: true });
  } else if (gesture === "handOverRight") {
    const S = sh(1);
    arms.push({ pts: hang(-1, 0), front: false });
    arms.push({ pts: [S, [S[0] + 0.44 * HH, S[1] + 0.26 * HH], [S[0] + 0.88 * HH, S[1] + 0.22 * HH]], front: true, holds: true });
  } else if (gesture === "handOverLeft") {
    const S = sh(-1);
    arms.push({ pts: [S, [S[0] - 0.44 * HH, S[1] + 0.26 * HH], [S[0] - 0.88 * HH, S[1] + 0.22 * HH]], front: true, holds: true });
    arms.push({ pts: hang(1, 0), front: false });
  } else if (gesture === "receiveLeft") {
    const S = sh(-1);
    arms.push({ pts: [S, [S[0] - 0.42 * HH, S[1] + 0.3 * HH], [S[0] - 0.82 * HH, S[1] + 0.22 * HH]], front: true, holds: !!prop });
    arms.push({ pts: hang(1, 0), front: false });
  } else if (gesture === "receiveRight") {
    const S = sh(1);
    arms.push({ pts: hang(-1, 0), front: false });
    arms.push({ pts: [S, [S[0] + 0.42 * HH, S[1] + 0.3 * HH], [S[0] + 0.82 * HH, S[1] + 0.22 * HH]], front: true, holds: !!prop });
  } else if (gesture === "cheerSide") {
    // Holds cash bundle CLEARLY OUT TO THE RIGHT SIDE at shoulder height — NEVER covers face!
    const SL = sh(-1), SR = sh(1);
    arms.push({ pts: [SL, [tcx - 1.3 * T.a - 8 * u, SL[1] - 0.12 * HH], [tcx - 1.42 * T.a - 16 * u, SL[1] - 0.42 * HH]], front: false });
    arms.push({ pts: [SR, [SR[0] + 0.48 * HH, SR[1] + 0.08 * HH], [SR[0] + 0.88 * HH, SR[1] - 0.08 * HH]], front: true, holds: true });
  } else if (gesture === "reachRight" || mode === "hopOneFoot") {
    const SL = sh(-1), SR = sh(1);
    arms.push({ pts: [SL, [SL[0] + 0.28 * HH, SL[1] + 0.18 * HH], [SL[0] + 0.72 * HH, SL[1] + 0.02 * HH]], front: false });
    arms.push({ pts: [SR, [SR[0] + 0.52 * HH, SR[1] + 0.04 * HH], [SR[0] + 1.02 * HH, SR[1] - 0.1 * HH]], front: true });
  } else if (prop) {
    // Clean chest-side hold (NEVER covering face!)
    const SR = sh(1);
    arms.push({ pts: hang(-1, -sw), front: false });
    arms.push({ pts: [SR, [SR[0] + 0.36 * HH, SR[1] + 0.38 * HH], [SR[0] + 0.52 * HH, SR[1] + 0.26 * HH]], front: true, holds: true });
  } else {
    arms.push({ pts: hang(-1, -sw), front: false });
    arms.push({ pts: hang(1, sw), front: false });
  }

  const drawArm = (a: Arm) => {
    p.stroke(curve(a.pts[0], a.pts[1], a.pts[2]), 5.2 * u, armCol);
    p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u);
  };
  for (const a of arms) if (!a.front) drawArm(a);

  // ---- torso & Vietnamese outfits ----
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.overalls && o.shirt) {
      // Yellow tee top + blue overall bib & straps
      p.poly([[tcx - 1.4 * T.a, chin - 0.2 * HH], [tcx + 1.4 * T.a, chin - 0.2 * HH], [tcx + 1.4 * T.a, chin + 0.32 * HH], [tcx - 1.4 * T.a, chin + 0.32 * HH]], o.shirt, 0);
      p.band([[tcx - 0.44 * T.a, chin - 0.05 * HH], [tcx - 0.44 * T.a, chin + 0.38 * HH]], o.jacket, 11 * u, 2 * u);
      p.band([[tcx + 0.44 * T.a, chin - 0.05 * HH], [tcx + 0.44 * T.a, chin + 0.38 * HH]], o.jacket, 11 * u, 2 * u);
      p.poly(rrect(tcx - 0.54 * T.a, chin + 0.26 * HH, tcx + 0.54 * T.a, chin + 0.52 * HH, 5 * u, 3), o.jacket, 2.2 * u);
      p.dot(tcx - 0.44 * T.a, chin + 0.31 * HH, 3.2 * u, o.buttons ?? "#f5cf58");
      p.dot(tcx + 0.44 * T.a, chin + 0.31 * HH, 3.2 * u, o.buttons ?? "#f5cf58");
    } else if (o.vest) {
      // Landlord open brown jacket over cream buttoned waistcoat!
      p.poly([[tcx - 0.32 * T.a, chin - 0.1 * HH], [tcx + 0.32 * T.a, chin - 0.1 * HH], [tcx + 0.36 * T.a, torsoBot + 0.1 * HH], [tcx - 0.36 * T.a, torsoBot + 0.1 * HH]], o.vest, 2.6 * u);
      for (let i = 0; i < 3; i++) {
        const y = chin + 0.24 * HH + i * 0.24 * HH;
        p.dot(tcx + 2 * u * facing, y, 2.8 * u, INK);
        p.dot(tcx + 2 * u * facing, y, 2 * u, o.buttons ?? "#e8be4a");
      }
      // Jacket pockets
      for (const s of [-1, 1]) {
        p.poly(rrect(tcx + s * 0.58 * T.a - 11 * u, torsoBot - 0.38 * HH, tcx + s * 0.58 * T.a + 11 * u, torsoBot - 0.16 * HH, 3 * u, 2), shade(o.jacket, 0.85), 2 * u);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const y = chin + 0.16 * HH + i * 0.21 * HH;
        p.dot(tcx + 2 * u * facing, y, 2.6 * u, INK);
        p.dot(tcx + 2 * u * facing, y, 1.8 * u, o.buttons ?? shade(o.jacket, 0.7));
      }
    }
    // Dark trouser hem cap
    p.poly([[tcx - 1.3 * T.a, torsoBot - 0.12 * HH], [tcx + 1.3 * T.a, torsoBot - 0.12 * HH], [tcx + 1.3 * T.a, torsoBot + 0.2 * HH], [tcx - 1.3 * T.a, torsoBot + 0.2 * HH]], o.pants, 2 * u);
  });
  p.inkRing(tp, ow, thick);

  for (const a of arms) if (a.front) {
    drawArm(a);
    if (a.holds && prop) {
      drawHeldProp(p, prop, a.pts[2][0], a.pts[2][1], u);
      p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u);
    }
  }

  // ---- head ----
  const Ah = A + headTilt;
  const [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  if (!prevRot) p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow);
  const hp = blobPts(300, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc, light, thick, ow, false);
  const brim = o.hat === "straw" || o.hat === "conical";
  faceFront(p, 300, hc, W, expr, facing, look, lid, brim, skin, o, talkOpen);
  if (mode === "sitDazed") {
    // Comic red bump on top of ông chủ's head after crashing!
    p.ell(300 + 20 * u, hc - H.b - 6 * u, 16 * u, 13 * u, "#ef6b6b", 3.2 * u);
  }
  if (!prevRot) p.rot = null;
}

// ---------------- Side View (Planted 2-Bone IK Sprint / Walk / Trip / Tumble!) ----------------
export type SideOpts = {
  phase?: number;
  expr?: Expr;
  mode?: "march" | "run" | "stand" | "trip" | "tumble";
  blink?: boolean | number;
  stride?: number;
  light?: number;
  seed?: number;
  talkOpen?: number;
  barefootLeft?: boolean;
  tiltExtra?: number;
};

const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const {
    phase = 0, expr = "neutral", mode = "march", blink = false, stride = 1,
    light = DEF_LIGHT, seed = 1, talkOpen = 0, barefootLeft = false, tiltExtra = 0,
  } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 2 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  const farFootCol = barefootLeft ? skin : shade(footCol, 0.85);

  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;

  if (mode === "march" || mode === "run") {
    const isRun = mode === "run";
    const S = (isRun ? 440 : 350) * stride;
    const liftH = isRun ? 115 : 44;
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) {
        const s = c / 0.5;
        return { x: S / 2 - S * s, h: 0, stance: true, s };
      }
      const s = (c - 0.5) / 0.5;
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - (isRun ? 0.08 : 0.035) * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const) {
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(42 * Math.sin(Math.PI * L.s) * (1 - 1.5 * L.s)), near });
    }
    lean = (isRun ? 15 : 4) + (isRun ? 4 : 2.5) * Math.cos(2 * two * phase);
    nearFwd = nL.x / (S / 2);
  } else if (mode === "trip") {
    // Front foot hooked over pig's back, rear leg pushing off, pitching sharply forward!
    hipY = ankY - legLen * 0.88;
    legs.push({ ank: [300 - 110, ankY - 22], pitch: rad(-34), near: false });
    legs.push({ ank: [300 + 82, ankY - 82], pitch: rad(28), near: true });
    lean = 36 + tiltExtra;
    nearFwd = 1;
  } else if (mode === "tumble") {
    // Mid-air low parabolic dive with flailing legs
    hipY = ankY - legLen * 0.92;
    legs.push({ ank: [300 - 125, hipY + 95], pitch: rad(-45), near: false });
    legs.push({ ank: [300 - 45, hipY + 145], pitch: rad(-20), near: true });
    lean = 68 + tiltExtra;
    nearFwd = -1;
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
  }

  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, hip: P2 = [300, hipY];
  const fullSpin = mode === "tumble" ? rad(tiltExtra * 0.5) : 0;
  p.rot = fullSpin ? [fullSpin, 300, hipY] : null;

  for (const L of legs) {
    const knee = ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u], 7.6 * u, L.near ? footCol : farFootCol);
  }

  // ---- upper body ----
  p.rot = [rad(lean) + fullSpin, 300, hipY];
  const T: Blob = {
    a: (o.build === "stout" ? 0.37 : 0.31) * W,
    b: 0.5 * (torsoBot - (chin - 0.25 * HH)),
    nTop: 2.2, nBot: 2.5, egg: 0.12, asym: 0.06, rot: 0, noise: 0.006, seed: seed + 7,
  };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.5), farArm = mix(o.jacket, INK, 0.68);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.94 * HH;
  const swingArm = (ang: number, bend = 18): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5];
    const a2 = ang + rad(bend) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };

  let nearA: [P2, P2, P2], farA: [P2, P2, P2] | null;
  if (mode === "trip" || mode === "tumble") {
    nearA = [S, [S[0] + 45 * u, S[1] - 25 * u], [S[0] + 88 * u, S[1] - 10 * u]];
    farA = [S, [S[0] + 35 * u, S[1] - 42 * u], [S[0] + 74 * u, S[1] - 48 * u]];
  } else if (mode === "run") {
    nearA = swingArm(rad(-52) * nearFwd, 55);
    farA = swingArm(rad(52) * nearFwd, 55);
  } else {
    nearA = swingArm(rad(-30) * nearFwd);
    farA = mode === "march" ? swingArm(rad(30) * nearFwd) : null;
  }

  if (farA) { p.stroke(curve(farA[0], farA[1], farA[2]), 5.2 * u, farArm); p.dot(farA[2][0], farA[2][1], 5.5 * u); }
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.vest) p.poly([[tcx + 0.25 * T.a, chin - 0.1 * HH], [tcx + 1.2 * T.a, chin - 0.1 * HH], [tcx + 1.2 * T.a, torsoBot], [tcx + 0.25 * T.a, torsoBot]], o.vest, 2.2 * u);
    for (let i = 0; i < 3; i++) {
      const y = chin + 0.18 * HH + i * 0.24 * HH;
      p.dot(tcx + 0.8 * T.a, y, 2.8 * u, INK);
      p.dot(tcx + 0.8 * T.a, y, 2 * u, o.buttons ?? shade(o.jacket, 0.7));
    }
    p.poly([[tcx - 1.2 * T.a, torsoBot - 0.12 * HH], [tcx + 1.2 * T.a, torsoBot - 0.12 * HH], [tcx + 1.2 * T.a, torsoBot + 0.2 * HH], [tcx - 1.2 * T.a, torsoBot + 0.2 * HH]], o.pants, 2 * u);
  });
  p.inkRing(tp, ow, thick);
  p.stroke(curve(nearA[0], nearA[1], nearA[2]), 5.2 * u, armCol);
  p.dot(nearA[2][0], nearA[2][1], 5.5 * u);

  // ---- head ----
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, thick, ow, true);
  const brim = o.hat === "straw" || o.hat === "conical";
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o, talkOpen);
  p.rot = null;
};

// ---------------- 2D FX Cards (grounded shadows + buffalo snort steam + crash dust + water rings + stars!) ----------------
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.32)); lg.addColorStop(1, mix(col, WHITE, 0.86));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.34, 0.03], [0.52, 0.24], [0.68, 0.6], [0.84, 0.89], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** Dramatic dual smooth round cartoon white steam clouds blasting from the buffalo's nostrils — ZERO stripes/lines! (640 x 420) */
export const fxSnortSteam = (p: Pen, t: number) => {
  const e = Math.sin(clamp(t, 0, 1) * Math.PI);
  const grow = 0.48 + 0.56 * clamp(t * 1.45, 0, 1);
  const shrink = t < 0.74 ? 1.0 : Math.max(0, 1.0 - (t - 0.74) / 0.26);
  if (shrink <= 0.02) return;
  const g = p.g;
  g.save();
  const drawCircle = (cx: number, cy: number, r: number, fill: string) => {
    g.beginPath();
    g.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  // Two fluffy billowing round cloud clusters (upper & lower nostril!) — 100% opaque crisp clouds, ZERO bleed-through lines!
  const puffs: [number, number, number][] = [];
  for (const [oy, angDeg] of [[-44, -12], [44, 12]] as const) {
    const a = rad(angDeg);
    const dx = Math.cos(a), dy = Math.sin(a);
    const x0 = 66, y0 = 210 + oy * 0.45;
    const len = 365 * grow;
    const steps: [number, number, number][] = [
      [0.06, 0, 22], [0.20, -6, 36], [0.36, 8, 48], [0.54, -10, 58], [0.72, 12, 66], [0.88, -6, 60], [0.96, 8, 46],
    ];
    for (const [u, perp, r0] of steps) {
      const cx = x0 + dx * len * u - dy * perp;
      const cy = y0 + dy * len * u + dx * perp;
      const r = r0 * (0.72 + 0.34 * e) * shrink;
      puffs.push([cx, cy, r]);
    }
  }
  for (const [cx, cy, r] of puffs) drawCircle(cx, cy, r + 6.5 * shrink, INK);
  for (const [cx, cy, r] of puffs) drawCircle(cx, cy, r, "#ddebf7");
  for (const [cx, cy, r] of puffs) drawCircle(cx - r * 0.08, cy - r * 0.14, r * 0.86, "#ffffff");
  g.restore();
};

/** Big dramatic billowing ground-impact warm dust burst peaking 5-14 frames AFTER ông chủ hits the bricks! (760 x 460) */
export const fxDustBurst = (p: Pen, t: number) => {
  const bloom = Math.sin(clamp(t * 2.1, 0, 1) * (Math.PI / 2));
  const spread = 1 - (1 - clamp(t, 0, 1)) ** 2.4;
  const shrink = t < 0.62 ? 1.0 : Math.max(0, 1.0 - (t - 0.62) / 0.38);
  if (shrink <= 0.02) return;
  const g = p.g;
  g.save();
  const drawBall = (cx: number, cy: number, rx: number, ry: number, fill: string) => {
    g.beginPath();
    g.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  const puffs: [number, number, number, string, string][] = [
    [-250, -35, 84, "#dcc39f", "#f7ecda"],
    [-165, -115, 102, "#d8bc94", "#f5e7d0"],
    [-45, -155, 114, "#e2caa6", "#fbf3e4"],
    [75, -148, 108, "#dabf96", "#f8eedc"],
    [185, -108, 98, "#d4b488", "#f3e2c6"],
    [255, -32, 82, "#dcc39f", "#f7ecda"],
    [-110, -45, 86, "#cfa87c", "#eed9b8"],
    [15, -62, 96, "#d7b48a", "#f5e5cb"],
    [125, -42, 84, "#cfa87c", "#eed9b8"],
  ];
  const computed = puffs.map(([dx, dy, r0, sh, hi]) => {
    const cx = 380 + dx * (0.38 + 0.72 * spread);
    const cy = 375 + dy * (0.32 + 0.78 * spread);
    const r = r0 * (0.45 + 0.75 * bloom) * shrink;
    return { cx, cy, rx: r * 1.14, ry: r * 0.90, sh, hi };
  });
  for (const c of computed) drawBall(c.cx, c.cy, c.rx + 6.5 * shrink, c.ry + 6.5 * shrink, INK);
  for (const c of computed) drawBall(c.cx, c.cy, c.rx, c.ry, c.sh);
  for (const c of computed) drawBall(c.cx - c.rx * 0.06, c.cy - c.ry * 0.14, c.rx * 0.85, c.ry * 0.78, c.hi);
  for (let i = 0; i < 10; i++) {
    const a = rad(190 + i * 18);
    const d = 115 + 245 * spread;
    const px = 380 + Math.cos(a) * d;
    const py = 355 + Math.sin(a) * d * 0.85 + 110 * t * t;
    p.ell(px, py, 11 * shrink, 8 * shrink, "#b66c54", 4 * shrink);
  }
  g.restore();
};

export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2;
    const x = 210 + 148 * Math.cos(a), y = 105 + 38 * Math.sin(a);
    const pts: P2[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90);
      pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]);
    }
    p.poly(pts, "#ffd84a", 6);
  }
};

export const fxRing = (p: Pen, t: number) => {
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = ((t - k * 0.28) % 1 + 1) % 1;
    g.beginPath();
    g.ellipse(300, 300, 50 + 230 * u, 50 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "rgba(255,255,255,0.88)" : "rgba(207,232,250,0.68)";
    g.lineWidth = Math.max(2, 9 * (1 - u) + 2);
    g.stroke();
  }
};

export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10) => {
  const c = 250, e = 1 - (1 - clamp(t, 0, 1)) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2));
    const ra = 40 + 190 * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + 20 * Math.cos(a + 0.18), c + 20 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + 20 * Math.cos(a - 0.18), c + 20 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, 40 * (1.4 - t), 40 * (1.4 - t), WHITE, 8);
};
