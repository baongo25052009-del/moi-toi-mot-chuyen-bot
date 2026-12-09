// Layout maths with no rendering in it: how high the ground is, and where scattered objects land.
// The renderer draws from these, and the camera planner asks the same questions, so both always agree.
import type { LocationData } from "./schema";

export const RNG = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x: number, y: number, s: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const fbm = (x: number, y: number, s: number) => (noise(x, y, s) * 4 + noise(x * 2.1, y * 2.1, s + 5) * 2 + noise(x * 4.3, y * 4.3, s + 9)) / 7;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export type Terrain = NonNullable<LocationData["terrain"]>;
export const groundHeight = (t: Terrain, x: number, z: number) => {
  const k = smooth(t.flat, t.flat + t.rise, Math.abs(x));
  return k * t.height * 1.9 * Math.max(0, fbm(x * t.noise + t.seed * 3, z * t.noise, t.seed) - 0.28);
};
/** Height of the actual facet at x,z, so things sit exactly on the ground. */
export const heightOnFacet = (t: Terrain, x: number, z: number) => {
  const gx = Math.floor(x / t.cell), gz = Math.floor(z / t.cell), fx = x / t.cell - gx, fz = z / t.cell - gz;
  const h = (i: number, j: number) => groundHeight(t, (gx + i) * t.cell, (gz + j) * t.cell);
  return fx + fz < 1 ? h(0, 0) + (h(1, 0) - h(0, 0)) * fx + (h(0, 1) - h(0, 0)) * fz : h(1, 1) + (h(0, 1) - h(1, 1)) * (1 - fx) + (h(1, 0) - h(1, 1)) * (1 - fz);
};

export type Placement = { x: number; y: number; z: number; turn: number; scale: number };
/** Where every copy of a scattered object stands. Same seed, same answer, in the renderer and in the planner. */
export const scatterPlacements = (s: LocationData["scatter"][number], terrain?: Terrain): Placement[] => {
  const r = RNG(s.seed + 7), [x1, z1, x2, z2] = s.area, out: Placement[] = [];
  for (let i = 0; i < s.count; i++) {
    let x = x1 + r() * (x2 - x1);
    if (Math.abs(x) < s.keepOut) x = Math.sign(x || 1) * (s.keepOut + r() * 2);
    const z = z1 + r() * (z2 - z1), scale = s.scale[0] + r() * (s.scale[1] - s.scale[0]);
    out.push({ x, y: terrain ? heightOnFacet(terrain, x, z) - 0.03 : 0, z, turn: r() * 6.28, scale });
  }
  return out;
};
