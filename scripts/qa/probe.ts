// Round 4 probe (evidence tool, no pixels): plans every shot of a story and reports, per sampled frame,
// the camera, the near-prop screen boxes and how much of a bean they cover.
//
//   npx tsx scripts/qa/probe.ts <story.json> [--near locations/desert-nonear.json] [--json out.json] [--no-tts]
//
// --near swaps the location file for `locations/` under its own name: run the same probe twice (with and without
// the near props) and diff the JSON to prove the plan does not change.
// Exit code 0. Prints a human table; --json also writes the full numbers for diffing.
import path from "node:path";
import fs from "node:fs";
import { actorXAt, planShot, projector, shotView, worldOf, type Plan } from "../../src/location3d/stage";
import { LocationSchema, type LocationData, type Objects } from "../../src/location3d/schema";
import type { ResolvedShot } from "../../src/schema";
import { prepare } from "../prepare";

const args = process.argv.slice(2);
const story = args.find((a) => !a.startsWith("--"));
const opt = (k: string) => { const f = args.find((a) => a.startsWith(`--${k}=`)); return f ? f.slice(f.indexOf("=") + 1) : undefined; };
if (!story) { console.error("usage: npx tsx scripts/qa/probe.ts <story.json> [--near=locations/x.json] [--json=out.json] [--no-tts]"); process.exit(1); }

const p = prepare(path.resolve(story), { tts: !args.includes("--no-tts"), log: () => {} });
const objects: Objects = p.objects;
const swap = opt("near");
if (swap) { // same name, other content: the probe is run in a fresh process per variant, so the plan cache is cold
  const raw = JSON.parse(fs.readFileSync(path.resolve(swap), "utf8"));
  p.locations[raw.name] = LocationSchema.parse(raw) as LocationData;
}

const UNITS = 362, W = 1080, H = 1920;
type Box = [number, number, number, number];
const overlap = (a: Box, b: Box) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};

// A near part as its real world boxes: every solid sub-part's extent, so the screen box is the silhouette's
// box and not the object's bounding circle (which is twice as wide as the rock looks).
type NearPart = { boxes: { min: [number, number, number]; max: [number, number, number] }[]; label: string };
const rad = (d: number) => (d * Math.PI) / 180;
const extentOf = (p: Record<string, unknown>): { min: [number, number, number]; max: [number, number, number] } | null => {
  const box = (w: number, h: number, d: number) => ({ min: [-w / 2, 0, -d / 2] as [number, number, number], max: [w / 2, h, d / 2] as [number, number, number] });
  if (p.box) return box(...(p.box as [number, number, number]));
  if (p.cyl) { const c = p.cyl as number[], [a, b, h] = c.length === 2 ? [c[0], c[0], c[1]] : c; return box(Math.max(a, b) * 2, h, Math.max(a, b) * 2); }
  if (p.cone) return box((p.cone as number[])[0] * 2, (p.cone as number[])[1], (p.cone as number[])[0] * 2);
  if (p.ball !== undefined) { const r = p.ball as number; return box(r * 2, r * 2, r * 2); }
  if (p.rock !== undefined) { const r = p.rock as number; return box(r * 1.8, r * 1.5, r * 1.8); }
  if (p.blob !== undefined) { const r = p.blob as number; return box(r * 1.8, r * 1.8, r * 1.8); }
  if (p.leaf) { const l = (p.leaf as number[])[0]; return { min: [0, 0, 0], max: [0, l * 0.6, l] }; }
  if (p.profile) { const xs = (p.profile as number[][]).map((q) => q[0]), ys = (p.profile as number[][]).map((q) => q[1]), d = (p.depth as number) ?? 0.1; return { min: [Math.min(...xs), Math.min(...ys), -d / 2], max: [Math.max(...xs), Math.max(...ys), d / 2] }; }
  return null;
};
const nearPartsOf = (loc: LocationData): NearPart[] => loc.parts.filter((q) => q.near).map((q, i) => {
  const boxes: NearPart["boxes"] = [];
  const visit = (parts: typeof loc.parts, parent: number[][]): void => {
    for (const p of parts as Record<string, unknown>[]) {
      const at = (p.at as [number, number, number]) ?? [0, 0, 0], turn = p.turn as number | [number, number, number] | undefined, sc = p.scale as number | [number, number, number] | undefined;
      const t = typeof turn === "number" ? [0, turn, 0] : (turn ?? [0, 0, 0]), s = typeof sc === "number" ? [sc, sc, sc] : (sc ?? [1, 1, 1]);
      const local = mul(parent, compose(at, t, s));
      if (p.use && objects[p.use as string]) { visit((objects[p.use as string] as { parts: typeof loc.parts }).parts, local); continue; }
      const e = extentOf(p);
      if (!e) continue;
      for (const cx of [e.min[0], e.max[0]]) for (const cy of [e.min[1], e.max[1]]) for (const cz of [e.min[2], e.max[2]]) {
        const v = apply(local, [cx, cy, cz]);
        const last = boxes[boxes.length - 1];
        if (!last) boxes.push({ min: [...v], max: [...v] });
        else { for (let k = 0; k < 3; k++) { last.min[k] = Math.min(last.min[k], v[k]); last.max[k] = Math.max(last.max[k], v[k]); } }
      }
    }
  };
  visit([q] as unknown as typeof loc.parts, [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]);
  return { boxes, label: `${q.use ?? "?"}#${i}@${q.at.join(",")}` };
});
// minimal 4x4 (row-major) helpers: translate * eulerY * scale, matching stage.ts's compose
const compose = (at: number[], t: number[], s: number[]): number[][] => {
  const cy = Math.cos(rad(t[1])), sy = Math.sin(rad(t[1]));
  return [
    [cy * s[0], 0, sy * s[2], at[0]],
    [0, s[1], 0, at[1]],
    [-sy * s[0], 0, cy * s[2], at[2]],
    [0, 0, 0, 1],
  ];
};
const mul = (a: number[][], b: number[][]): number[][] => a.map((row, i) => [0, 1, 2, 3].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j] + row[3] * b[3][j]));
const apply = (m: number[][] | undefined, v: number[]): [number, number, number] =>
  m ? [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2] + m[0][3], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2] + m[1][3], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2] + m[2][3]] : [v[0], v[1], v[2]];
// The near part as its real silhouettes: one convex hull of the projected corners per solid sub-part (a projected box's
// silhouette IS the hull of its projected corners), so the coverage below is the true overlap, not a bounding-rect guess.
type Poly = { pts: [number, number][]; depth: number };
const hull = (pts: [number, number][]): [number, number][] => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return [...lo, ...up];
};
const polysOf = (project: (p: [number, number, number]) => { x: number; y: number; depth: number }, n: NearPart): Poly[] => {
  const out: Poly[] = [];
  for (const b of n.boxes) {
    const pts: [number, number][] = [], depths: number[] = [];
    for (const cx of [b.min[0], b.max[0]]) for (const cy of [b.min[1], b.max[1]]) for (const cz of [b.min[2], b.max[2]]) {
      const q = project([cx, cy, cz]);
      if (q.depth <= 0.15) { pts.length = 0; break; } // part behind the lens: unusable
      pts.push([q.x, q.y]); depths.push(q.depth);
    }
    if (pts.length === 8) out.push({ pts: hull(pts), depth: depths.reduce((s, d) => s + d, 0) / 8 });
  }
  return out;
};
const boxOf = (project: (p: [number, number, number]) => { x: number; y: number; depth: number }, n: NearPart): (Box & { depth: number }) | null => {
  const polys = polysOf(project, n);
  if (!polys.length) return null;
  const pts = polys.flatMap((q) => q.pts);
  const box: Box = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
  return Object.assign(box, { depth: polys.reduce((s, q) => s + q.depth, 0) / polys.length });
};
/** Area of polygon ∩ rect, by clipping the (convex) polygon to each half-plane of the rect. */
const polyRectArea = (poly: Poly, r: Box): number => {
  let pts = poly.pts;
  const planes: [number, number, number][] = [[1, 0, -r[0]], [-1, 0, r[2]], [0, 1, -r[1]], [0, -1, r[3]]]; // x>=r0, x<=r2, y>=r1, y<=r3
  for (const [a, b, c] of planes) {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], dp = a * p[0] + b * p[1] + c, dq = a * q[0] + b * q[1] + c;
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    pts = out;
    if (pts.length < 3) return 0;
  }
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(area) / 2;
};
const clip = (b: Box): Box => [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(W, b[2]), Math.min(H, b[3])];

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
/** The whole drawing of each story prop, in drawing units (feet origin, y up): the box the gate keeps clear. */
const PROP_BOX: Record<string, [number, number, number, number]> = {
  board: [-196, -346, 196, -94], // the lettered face (stage.ts LABEL_FACE)
  car: [-170, -250, 170, 0], // the planner's own big-flat size (stage.ts BIG_FLAT)
  bucket: [-60, -230, 60, 0], // the drawing's extent (scene/props/Props.tsx, handle included)
};
/** A story prop counts as visible while less than this fraction of its box is behind a near part. */
const PROP_VISIBLE = 0.15;
const rows: unknown[] = [];
let gateFailed = false;
for (const s of p.timeline.shots) {
  const loc = p.locations[s.location ?? ""];
  if (!loc || loc.name !== "desert") continue;
  const plan: Plan = planShot(s, loc, objects, p.timeline.story.cast);
  const near = nearPartsOf(loc);
  const planOf = (q: ResolvedShot | undefined) => (q?.location && p.locations[q.location] ? planShot(q, p.locations[q.location], objects, p.timeline.story.cast) : null);
  const before = p.timeline.shots[s.index - 1], after = p.timeline.shots[s.index + 1];
  const nb = before && { plan: planOf(before), samePlace: before.location === s.location, duration: before.duration, shot: before };
  const na = after && { plan: planOf(after), samePlace: after.location === s.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after };
  const setups = plan.setups.map((u) => ({ from: u.from, to: u.to, a: [u.a.az, u.a.el, u.a.dist].map((x) => round(x, 1)), b: [u.b.az, u.b.el, u.b.dist].map((x) => round(x, 1)), cut: u.cut, size: round(u.size, 3), world: round(u.world, 3) }));
  // sampled frames: every set-up's start/middle/end, plus the exact frame the stills sheet renders (0.6 of the set-up)
  const frames = [...new Set(plan.setups.flatMap((u) => [u.from, Math.floor((u.from + u.to) / 2), u.to - 1, u.from + Math.floor((u.to - u.from) * 0.6)]).map((f) => Math.max(0, Math.min(s.duration - 1, f))))];
  let minCamGap = 999, best: { shot: number; frame: number; cover: number; rock: string; bean: string; rockBox: number[]; shinBox: number[] } | null = null;
  const perFrame: unknown[] = [];
  // HARD GATE (round 4 fix): near props may cover legs and ground only — never the focus actor's head+trunk, never a story prop.
  // Head+trunk: drawing box from 471 units above the feet (tall-pose head top) down to 130 units (the waist), generous width.
  // Story props: their whole drawing box; "visible" = less than 15 % of that box hidden by a near part.
  let maxHeadTrunk = 0, headTrunkAt = "";
  const propWorst: Record<number, { type: string; cover: number; frame: number }> = {};
  for (const f of frames) {
    const view = shotView(s, plan, f, nb, na), project = projector(view);
    const eye = view.from;
    let frameCover = 0; // shin-band coverage of this exact frame (the stills sheet frames are in `frames`)
    // camera clearance from every near part's world boxes (0 = the lens is inside the rock)
    for (const n of near) for (const b of n.boxes) {
      const dx = Math.max(b.min[0] - eye[0], eye[0] - b.max[0], 0);
      const dy = Math.max(b.min[1] - eye[1], eye[1] - b.max[1], 0);
      const dz = Math.max(b.min[2] - eye[2], eye[2] - b.max[2], 0);
      minCamGap = Math.min(minCamGap, Math.hypot(dx, dy, dz));
    }
    // beans: foot/shin band vs every near part's screen box (in front of the bean, clipped to the frame)
    for (const a of s.actors) {
      if (a.flip) continue;
      const q = project(worldOf(plan.axes, actorXAt(s, a, f), a.z));
      if (q.depth < 0.3) continue;
      const k = q.s * a.scale;
      const shin: Box = clip([q.x - 105 * k, q.y - 150 * k, q.x + 105 * k, q.y + 8]); // shoes to shins: what a low rock hides
      const beanArea = (210 * k) * (158 * k);
      if (shin[2] <= shin[0] || shin[3] <= shin[1]) continue; // the bean is not in the picture
      for (const n of near) {
        const polys = polysOf(project, n).filter((poly) => poly.depth < q.depth - 0.05); // only what stands NEARER than the bean
        if (!polys.length) continue;
        const cover = polys.reduce((s, poly) => s + polyRectArea(poly, shin), 0) / Math.max(1, beanArea);
        if (cover > frameCover) frameCover = cover;
        if (cover > 0.04 && (!best || cover > best.cover)) {
          const rb = boxOf(project, n);
          best = { shot: s.index, frame: f, cover: round(cover, 3), rock: n.label, bean: a.id, rockBox: rb ? clip(rb).map((x) => Math.round(x)) : [], shinBox: shin.map((x) => Math.round(x)) };
          if (process.env.BEAN_DEBUG) console.error("DEBUG", JSON.stringify({ shot: s.index, f, bean: a.id, beanDepth: round(q.depth, 2), shin, polys: polys.map((poly) => ({ d: round(poly.depth, 2), pts: poly.pts.map((q2) => q2.map((x) => Math.round(x))) })) }));
        }
      }
    }
    const focusActor = s.actors.find((a) => a.id === (s.focus ?? s.actors[0]?.id) && !a.flip);
    if (focusActor) {
      const q = project(worldOf(plan.axes, actorXAt(s, focusActor, f), focusActor.z));
      if (q.depth >= 0.3) {
        const k = q.s * focusActor.scale;
        const trunk: Box = clip([q.x - 122 * k, q.y - 471 * k, q.x + 122 * k, q.y - 130 * k]);
        if (trunk[2] > trunk[0] && trunk[3] > trunk[1]) {
          const area = 244 * k * 341 * k;
          for (const n of near) {
            const polys = polysOf(project, n).filter((poly) => poly.depth < q.depth - 0.05);
            const cov = polys.reduce((t, poly) => t + polyRectArea(poly, trunk), 0) / Math.max(1, area);
            if (cov > maxHeadTrunk) { maxHeadTrunk = cov; headTrunkAt = `frame ${f} (${n.label})`; }
          }
        }
      }
    }
    s.props.forEach((pr, pi) => {
      const box = PROP_BOX[pr.type] ?? [-170, -250, 170, 0];
      const at = worldOf(plan.axes, plan.props[pi]?.x ?? pr.x, plan.props[pi]?.z ?? pr.z);
      const q = project(at);
      if (q.depth < 0.3) return;
      const k = q.s * (pr.scale ?? 1);
      const rect: Box = clip([q.x + box[0] * k, q.y + box[1] * k, q.x + box[2] * k, q.y + box[3] * k]);
      if (rect[2] <= rect[0] || rect[3] <= rect[1]) return; // not in this picture at this frame
      const area = (rect[2] - rect[0]) * (rect[3] - rect[1]);
      const polys = near.flatMap((n) => polysOf(project, n).map((poly) => ({ poly, n }))).filter((x) => x.poly.depth < q.depth - 0.05);
      const cov = polys.reduce((t, x) => t + polyRectArea(x.poly, rect), 0) / Math.max(1, area);
      const worst = propWorst[pi];
      if (!worst || cov > worst.cover) propWorst[pi] = { type: pr.type, cover: cov, frame: f };
      if (process.env.BEAN_DEBUG && cov > 0.1) console.error("PRODEBUG", JSON.stringify({ shot: s.index, f, type: pr.type, cov: round(cov, 3), rect: rect.map((x) => Math.round(x)), depth: round(q.depth, 2), from: polys.map((x) => ({ n: x.n.label, d: round(x.poly.depth, 2), pts: x.poly.pts.map((q2) => q2.map((v) => Math.round(v))) })) }));
    });
    perFrame.push({ f, cover: round(frameCover, 3), eye: eye.map((x) => round(x, 1)) });
  }
  const propGates = Object.entries(propWorst).map(([pi, w]) => ({ prop: Number(pi), type: w.type, worstCover: round(w.cover, 3), at: w.frame }));
  const headFail = maxHeadTrunk > 0.001, propFail = propGates.some((g) => g.worstCover >= PROP_VISIBLE);
  const fail = headFail || propFail;
  if (fail) gateFailed = true;
  rows.push({ shot: s.index, camera: s.camera, framing: s.framing, setups, minCamGap: round(minCamGap, 2), bestCover: best, gate: { focusHeadTrunk: round(maxHeadTrunk, 4), headTrunkAt, props: propGates, fail }, frames: perFrame });
  console.log(`shot ${String(s.index).padStart(2)} ${s.camera.padEnd(8)} ${s.framing.padEnd(7)} setups=${JSON.stringify(setups)} camGap=${round(minCamGap, 2)}m cover=${best ? JSON.stringify(best) : "none"}`);
  console.log(`  GATE shot ${s.index}: focus head+trunk ${maxHeadTrunk.toFixed(3)} ${headTrunkAt ? headTrunkAt : "clear"} -> ${headFail ? "FAIL" : "PASS"}` +
    (propGates.length ? ` | props: ${propGates.map((g) => `${g.type} ${g.worstCover.toFixed(3)} -> ${g.worstCover >= PROP_VISIBLE ? "HIDDEN" : "visible"}`).join(", ")}` : " | no story props") +
    ` -> ${fail ? "GATE FAIL" : "GATE PASS"}`);
}
if (opt("json")) fs.writeFileSync(path.resolve(opt("json")!), JSON.stringify(rows, null, 1));
if (gateFailed) {
  console.error("GATE FAILED: a near part covers the focus actor's head+trunk or hides a story prop on some desert shot.");
  process.exit(1);
}
console.log("GATE PASS: focus head+trunk clear and every story prop visible on every desert shot (sampled frames).");
