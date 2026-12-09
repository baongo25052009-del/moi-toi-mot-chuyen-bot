// Survey: for E22 shot idx 1 (first knock, millstreet), is there ANY camera
// (az/el/dist) that both keeps the subject in frame AND sees an existing
// light (moon / streetlamp / lit window)? Fresh process, read-only.
// Usage: npx tsx scripts/qa/probe-shot1-light.ts <timeline.json>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { axesOf, projector, worldOf, type V3 } from "../../src/location3d/stage";
import { sceneryOf } from "../../src/location3d/bounds";

const [tlPath] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot: any = tl.shots[1];
const loc: any = tl.locations![shot.location!];
const objects = tl.objects ?? {};
const sc = sceneryOf(loc, objects);
const axes: any = axesOf(loc);
const rad = (d: number) => (d * Math.PI) / 180;
const W = 1080, H = 1920;
const tan = Math.tan(rad(loc.camera.fov) / 2);
// knocker aim point: ground + chest height
const ground = worldOf(axes, 0.3, 0.5);
const at: V3 = [ground[0], ground[1] + 1.2, ground[2]];
console.log("at (knocker chest) =", at.map((v) => v.toFixed(2)).join(","));
console.log("sun dir =", sc.sun.map((v: number) => v.toFixed(2)).join(","));
console.log("emitters:", sc.emitters.map((e: any) => `${e.kind}@(${e.at.map((v: number) => v.toFixed(1)).join(",")})`).join(" | "));
// replicate eyeOf/lookOf from stage.ts
const eyeOf = (c: { at: V3; dist: number; az: number; el: number }): V3 => {
  const az = rad(c.az), el = rad(c.el);
  const hx = axes.back[0] * Math.cos(az) + axes.right[0] * Math.sin(az);
  const hz = axes.back[2] * Math.cos(az) + axes.right[2] * Math.sin(az);
  return [c.at[0] + hx * Math.cos(el) * c.dist, c.at[1] + Math.sin(el) * c.dist, c.at[2] + hz * Math.cos(el) * c.dist];
};
// Use the real projector (same math as the renderer) for in-frame tests.
const windowC: V3 = [-2.6, 3.18, -4.88];
const headP: V3 = [ground[0], ground[1] + 1.55, ground[2]];
// Virtual-lamp test: would a streetlamp moved from x=-6 to x=-4.5 (same
// existing prop, repositioned — no new prop) be visible from the GOOD-AIM
// camera (az 15, el -7, dist 3.88, aimErr 6) that the planner already picks?
// If yes, moving the lamp is a viable VIỆC 4 fix; if no, report it.
const virtualLamp: V3 = [-4.5, 3.2, -3.5];
{
  const comp = { at, dist: 3.88, az: 15, el: -7, lift: 0 };
  const eye = eyeOf(comp);
  const look: V3 = [at[0], at[1], at[2]];
  const view = { from: eye, look, fov: loc.camera.fov, roll: 0 };
  const proj = projector(view);
  const eq = proj(virtualLamp);
  const nx = (eq.x - W / 2) / (W / 2), ny = (H / 2 - eq.y) / (H / 2);
  const inOk = eq.depth > 0.3 && Math.abs(nx) < 0.9 && ny > -0.35 && ny < 0.98;
  const reachOk = sc.reach(eye, virtualLamp) > 0.9;
  console.log(`VIRTUAL LAMP x=-4.5 from az15/el-7/dist3.88: screen=(${eq.x.toFixed(0)},${eq.y.toFixed(0)}) nx=${nx.toFixed(2)} ny=${ny.toFixed(2)} inFrame=${inOk} reach=${sc.reach(eye, virtualLamp).toFixed(2)} reachOk=${reachOk} => VISIBLE=${inOk && reachOk}`);
  // and the current lamp at x=-6 for comparison
  const cur: V3 = [-6, 3.2, -3.5];
  const cq = proj(cur);
  const cnx = (cq.x - W / 2) / (W / 2), cny = (H / 2 - cq.y) / (H / 2);
  console.log(`CURRENT LAMP x=-6 from same camera: screen=(${cq.x.toFixed(0)},${cq.y.toFixed(0)}) nx=${cnx.toFixed(2)} ny=${cny.toFixed(2)} inFrame=${Math.abs(cnx) < 0.9 && cny > -0.35 && cny < 0.98}`);
}
for (const az of [-30, -15, 0, 15, 30]) {
  for (const el of [-7, -1, 4, 9, 17, 25]) {
    for (const dist of [3.88, 5.36, 7, 10]) {
      const comp = { at, dist, az, el, lift: 0 };
      const eye = eyeOf(comp);
      const look: V3 = [at[0], at[1] - 0 * 2 * tan * dist, at[2]]; // lift 0
      const view = { from: eye, look, fov: loc.camera.fov, roll: 0 };
      const proj = projector(view);
      const q = (p: V3) => proj(p);
      const head = q(headP), win = q(windowC);
      const subjOk = head.depth > 0.3 && head.x > 150 && head.x < W - 150 && head.y > 110 && head.y < H - 150
        && win.depth > 0.3 && win.x > 60 && win.x < W - 60 && win.y > 60 && win.y < H - 60;
      if (!subjOk) continue;
      // moon: far point along sun dir; in-frame if |nx|<0.9 and -0.35<ny<0.98 (same ok() as lightFrom)
      const sunFar: V3 = [eye[0] + sc.sun[0] * 1000, eye[1] + sc.sun[1] * 1000, eye[2] + sc.sun[2] * 1000];
      const sq = q(sunFar);
      const sunNx = ((sq.x - W / 2) / (W / 2)), sunNy = ((H / 2 - sq.y) / (H / 2));
      const moonOk = Math.abs(sunNx) < 0.9 && sunNy > -0.35 && sunNy < 0.98 && sc.seesSun(eye);
      const litEmitters = sc.emitters.filter((e: any) => {
        const eq = q(e.at);
        const nx = (eq.x - W / 2) / (W / 2), ny = (H / 2 - eq.y) / (H / 2);
        return eq.depth > 0.3 && Math.abs(nx) < 0.9 && ny > -0.35 && ny < 0.98 && sc.reach(eye, e.at) > 0.9;
      }).map((e: any) => e.kind);
      if (moonOk || litEmitters.length) {
        console.log(`LIT az=${az} el=${el} dist=${dist} moon=${moonOk} emitters=[${litEmitters.join(",")}] head=(${head.x.toFixed(0)},${head.y.toFixed(0)}) win=(${win.x.toFixed(0)},${win.y.toFixed(0)})`);
      }
    }
  }
}
console.log("survey done (only LIT + subject-ok combos printed)");
