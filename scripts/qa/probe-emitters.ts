// Focused: from the good-aim camera (az15/el-7/dist3.88) for shot idx 1,
// where does EVERY millstreet emitter land, and why does it fail ok()?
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
const ground = worldOf(axes, 0.3, 0.5);
const at: V3 = [ground[0], ground[1] + 1.2, ground[2]];
const eyeOf = (c: { at: V3; dist: number; az: number; el: number }): V3 => {
  const az = rad(c.az), el = rad(c.el);
  const hx = axes.back[0] * Math.cos(az) + axes.right[0] * Math.sin(az);
  const hz = axes.back[2] * Math.cos(az) + axes.right[2] * Math.sin(az);
  return [c.at[0] + hx * Math.cos(el) * c.dist, c.at[1] + Math.sin(el) * c.dist, c.at[2] + hz * Math.cos(el) * c.dist];
};
const comp = { at, dist: 3.88, az: 15, el: -7, lift: 0 };
const eye = eyeOf(comp);
const look: V3 = [at[0], at[1], at[2]];
const proj = projector({ from: eye, look, fov: loc.camera.fov, roll: 0 });
console.log("eye =", eye.map((v: number) => v.toFixed(2)).join(","));
for (const e of sc.emitters) {
  const q = proj(e.at);
  const nx = (q.x - W / 2) / (W / 2), ny = (H / 2 - q.y) / (H / 2);
  const inOk = q.depth > 0.3 && Math.abs(nx) < 0.9 && ny > -0.35 && ny < 0.98;
  const r = sc.reach(eye, e.at);
  console.log(`${e.kind} @(${e.at.map((v: number) => v.toFixed(1)).join(",")}) screen=(${q.x.toFixed(0)},${q.y.toFixed(0)}) nx=${nx.toFixed(2)} ny=${ny.toFixed(2)} depth=${q.depth.toFixed(1)} reach=${r.toFixed(2)} inOk=${inOk}`);
}
