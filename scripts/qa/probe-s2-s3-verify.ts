// SỬA 2(c) + SỬA 3(c) verification for E22 (fresh process, read-only, no
// mutation — the 3 cache keys in bounds.ts/stage.ts are NOT touched).
// Usage: npx tsx scripts/qa/probe-s2-s3-verify.ts <timeline.json> <actions.json>
// Part 1: resolve EVERY path:/part: target (manifest rows + shot aim.surface)
// with resolvePart/surfaceOf in its own location and print what it really is
// (glass vs bottom bar). Part 2: project the porch canopy (house part 12) and
// the sleeper sill through (a) the OLD f939 fallback view (window at x=-1.6)
// and (b) the CURRENT planShot view for the sleeper shot, and print screen
// bboxes. If (a) lands on the grey slab region (x 780-1080, y 880-1130) the
// canopy is confirmed as the grey box in f939.
import fs from "node:fs";
import * as THREE from "three";
import type { Timeline } from "../../src/schema";
import { axesOf, planShot, projector, shotView, type V3 } from "../../src/location3d/stage";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";

const [tlPath, actPath] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const actions = JSON.parse(fs.readFileSync(actPath, "utf8")).actions as any[];
const objects = tl.objects ?? {};
const rad = (d: number) => (d * Math.PI) / 180;

// ---- Part 1: resolve every target --------------------------------------
console.log("=== manifest targets (resolvePart + surfaceOf) ===");
for (const r of actions) {
  if (!r.target) continue;
  const shot = tl.shots[r.shot] ?? tl.shots[r.shot - 1];
  if (!shot) { console.log(`#${r.sentence} ${r.action}: shot ${r.shot} NOT FOUND`); continue; }
  const loc = tl.locations![shot.location!];
  try {
    const inst = resolvePart(loc, objects, r.target, (shot.from + 30) / 30);
    const s = surfaceOf(inst);
    const part: any = (inst as any).part ?? inst;
    console.log(`#${r.sentence} ${r.action} shot ${r.shot} loc ${shot.location} target ${r.target} -> use=${part.use ?? ""} box=${JSON.stringify(part.box ?? part.ball ?? part.profile ?? "")} at=${JSON.stringify(part.at)} color=${part.color} id=${part.id ?? ""} | surface centre=(${s.center.map((v: number) => v.toFixed(2)).join(",")})`);
  } catch (e: any) { console.log(`#${r.sentence} ${r.action} target ${r.target}: RESOLVE FAILED: ${e.message}`); }
}
console.log("=== shot aim.surface ===");
tl.shots.forEach((shot: any, i: number) => {
  if (!shot.aim?.surface) return;
  const loc = tl.locations![shot.location!];
  try {
    const inst = resolvePart(loc, objects, shot.aim.surface, shot.from / 30);
    const s = surfaceOf(inst);
    const part: any = (inst as any).part ?? inst;
    console.log(`timeline idx ${i} loc ${shot.location} surface ${shot.aim.surface} target=${JSON.stringify(shot.aim.target)} -> box=${JSON.stringify(part.box ?? "")} at=${JSON.stringify(part.at)} color=${part.color} id=${part.id ?? ""} | surface centre=(${s.center.map((v: number) => v.toFixed(2)).join(",")})`);
  } catch (e: any) { console.log(`timeline idx ${i} surface ${shot.aim.surface}: RESOLVE FAILED: ${e.message}`); }
});

// ---- Part 2: canopy + sill projection ----------------------------------
// Replicate eyeOf/lookOf from stage.ts (internal, not exported) for the OLD view.
const eyeOf = (c: { at: V3; dist: number; az: number; el: number }, axes: { right: V3; back: V3 }): V3 => {
  const az = rad(c.az), el = rad(c.el);
  const hx = axes.back[0] * Math.cos(az) + axes.right[0] * Math.sin(az);
  const hz = axes.back[2] * Math.cos(az) + axes.right[2] * Math.sin(az);
  return [c.at[0] + hx * Math.cos(el) * c.dist, c.at[1] + Math.sin(el) * c.dist, c.at[2] + hz * Math.cos(el) * c.dist];
};
const lookOf = (c: { at: V3; lift: number; dist: number }, tan: number): V3 => [c.at[0], c.at[1] - c.lift * 2 * tan * c.dist, c.at[2]];

const sleeperLoc = tl.locations!["millstreet-sleeper"];
const axes = axesOf(sleeperLoc as any);
const fov = (sleeperLoc as any).camera.fov;
const tan = Math.tan(rad(fov) / 2);
// corners of a resolved surface (box) in world space
const cornersOf = (ref: string, t: number): V3[] => {
  const s = surfaceOf(resolvePart(sleeperLoc as any, objects, ref, t));
  return s.corners as V3[];
};
const bbox = (pts: { x: number; y: number }[]) => {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return `x ${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)}  y ${Math.min(...ys).toFixed(0)}..${Math.max(...ys).toFixed(0)}`;
};
// (a) OLD f939 fallback view: window was at x=-1.6, head face centre
// (-1.9, 2.91, -4.48), fallback comp az 0 / el 4 / dist 3 / lift 0.
const oldAt: V3 = [-1.9, 2.91, -4.48];
const oldComp = { at: oldAt, dist: 3, az: 0, el: 4, lift: 0 };
const oldView = { from: eyeOf(oldComp, axes), look: lookOf(oldComp, tan), fov, roll: 0 };
const oldProj = projector(oldView);
console.log("=== (a) OLD f939 fallback view (window x=-1.6) ===");
console.log("canopy path:5/12 bbox:", bbox(cornersOf("path:5/12", 31.3).map(oldProj)));
console.log("sill   path:20/15 bbox:", bbox(cornersOf("path:20/15", 31.3).map(oldProj)));
console.log("head   part:sleeper-head bbox:", bbox(cornersOf("part:sleeper-head", 31.3).map(oldProj)));
// (b) CURRENT planShot view for the sleeper shot (timeline idx 11) at f939.
const shot11: any = tl.shots[11];
const plan = planShot(shot11, sleeperLoc as any, objects);
const view = shotView(shot11, plan, 939 - shot11.from);
const proj = projector(view);
console.log("=== (b) CURRENT planShot view, shot idx 11, f939 ===");
console.log("plan setups:", plan.setups.map((s: any) => `${s.framing} az${s.az} el${s.el} dist${s.dist?.toFixed(2)} size${s.size?.toFixed(3)}`).join(" | "), "lit:", plan.lit);
console.log("canopy path:5/12 bbox:", bbox(cornersOf("path:5/12", 31.3).map(proj)));
console.log("sill   path:20/15 bbox:", bbox(cornersOf("path:20/15", 31.3).map(proj)));
console.log("head   part:sleeper-head bbox:", bbox(cornersOf("part:sleeper-head", 31.3).map(proj)));
console.log("blanket part:sleeper-blanket bbox:", bbox(cornersOf("part:sleeper-blanket", 31.3).map(proj)));
console.log("lamp   part:sleeper-lamp bbox:", bbox(cornersOf("part:sleeper-lamp", 31.3).map(proj)));
