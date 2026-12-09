// Geometry probe: can ANY camera see the guest head (>=120px) AND the lamp AND
// curtain/arm AND the knocker at f831? Replicates eyeOf/lookOf/inFrame + settle
// sightline with exported helpers only. Fresh process.
// Usage: npx tsx scripts/qa/probe-s10-geometry.ts <timeline.json>
import fs from "node:fs";
import * as THREE from "three";
import type { Timeline } from "../../src/schema";
import { axesOf, projector, sceneryOf, worldOf, actorXAt, type V3, type View } from "../../src/location3d/stage";
import { resolvePart, surfaceOf, transformPoint } from "../../src/location3d/targets";
import { subjectCorners } from "./subject-view";

const W = 1080, H = 1920;
const rad = (d: number) => (d * Math.PI) / 180;
const [tlPath] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[10];
const loc = tl.locations![shot.location!];
const objects = tl.objects ?? {};
const axes = axesOf(loc);
const sc = sceneryOf(loc, objects);
const fov = loc.camera.fov, tan = Math.tan(rad(fov) / 2);
console.log(`fov=${fov} tan=${tan.toFixed(3)} emitters=${sc.emitters.length}`);
for (const e of sc.emitters) console.log(`  emitter kind=${e.kind} at=(${e.at.map((v) => v.toFixed(2)).join(",")}) size=${e.size.toFixed(2)}`);

const t831 = 831 / 30;
const headQ = resolvePart(loc, objects, "part:guest-head", t831);
const headC = surfaceOf(headQ).center;
const n = new THREE.Vector3(0, 0, 1).transformDirection(headQ.matrix);
const chest: V3 = [headC[0] + n.x * 0.05, headC[1] + n.y * 0.05, headC[2] + n.z * 0.05];
console.log(`head centre world=(${headC.map((v) => v.toFixed(2)).join(",")}) chest=(${chest.map((v) => v.toFixed(2)).join(",")}) normal=(${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)})`);
const knockerX = actorXAt(shot, shot.actors[0], 51);
const knockGround = worldOf(axes, knockerX, shot.actors[0].z);
console.log(`knocker f831 x=${knockerX.toFixed(3)} ground world=(${knockGround.map((v) => v.toFixed(2)).join(",")})`);

// aim point for a head-focused camera: the head surface centre at its height
const at: V3 = [headC[0], headC[1], headC[2]];
const eyeOf = (dist: number, az: number, el: number): V3 => {
  const a = rad(az), e = rad(el);
  const hx = axes.back[0] * Math.cos(a) + axes.right[0] * Math.sin(a);
  const hz = axes.back[2] * Math.cos(a) + axes.right[2] * Math.sin(a);
  return [at[0] + hx * Math.cos(e) * dist, at[1] + Math.sin(e) * dist, at[2] + hz * Math.cos(e) * dist];
};
const inFrameN = (eye: V3, look: V3, p: V3) => {
  const f = new THREE.Vector3(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]).normalize();
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
  const u = new THREE.Vector3().crossVectors(r, f);
  const d = new THREE.Vector3(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
  const depth = d.dot(f);
  if (depth <= 1e-3) return null;
  return { x: d.dot(r) / depth / (tan * (W / H)), y: d.dot(u) / depth / tan, depth };
};
const lamp = sc.emitters[0];
const curC = surfaceOf(resolvePart(loc, objects, "part:guest-curtain", t831)).center;
const armC = surfaceOf(resolvePart(loc, objects, "part:guest-arm", t831)).center;

// debug: chest offset sweep — is the +5cm chest inside the rest-pose curtain solid?
for (const off of [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.40]) {
  const c: V3 = [headC[0] + n.x * off, headC[1] + n.y * off, headC[2] + n.z * off];
  const eye: V3 = [c[0], c[1] + 0.3, c[2] + 6.5];
  console.log(`OFFSET ${off.toFixed(2)} chest=(${c.map((v) => v.toFixed(2)).join(",")}) reach(chest,eye)=${sc.reach(c, eye).toFixed(3)} reach(chest,chest+1mN)=${sc.reach(c, [c[0] + n.x, c[1] + n.y, c[2] + n.z]).toFixed(3)}`);
}
// debug: single cameras
for (const [dist, az, el] of [[6.5,0,3],[4.4,0,3],[8,0,3],[6.5,20,3],[5,0,8]] as const) {
  const eye = eyeOf(dist, az, el);
  const look: V3 = [at[0], at[1], at[2]];
  const view: View = { from: eye, look, fov, roll: 0 };
  const project = projector(view);
  const pts = subjectCorners(headQ).map(project);
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  const extent = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const cur = project(curC), arm = project(armC);
  console.log(`DBG dist=${dist} az=${az} el=${el} eye=(${eye.map((v) => v.toFixed(2)).join(",")}) floor=${sc.floorFor(eye[0], eye[2]).toFixed(2)} reach=${sc.reach(chest, eye).toFixed(3)} head=${extent.toFixed(1)}px centre=(${((Math.max(...xs)+Math.min(...xs))/2).toFixed(0)},${((Math.max(...ys)+Math.min(...ys))/2).toFixed(0)}) cur=(${cur.x.toFixed(0)},${cur.y.toFixed(0)},d${cur.depth.toFixed(1)}) arm=(${arm.x.toFixed(0)},${arm.y.toFixed(0)},d${arm.depth.toFixed(1)})`);
}
let found = 0;
for (const dist of [3, 3.5, 4, 4.4, 5, 5.8, 6.5, 7, 8, 10]) {
  for (let az = -65; az <= 65; az += 5) {
    for (const el of [-7, -2, 3, 8, 14]) {
      const eye = eyeOf(dist, az, el);
      // sightline chest->eye must be clear (settle), eye above floor
      if (sc.floorFor(eye[0], eye[2]) > eye[1]) continue;
      if (sc.reach(chest, eye) < 0.999) continue;
      const look: V3 = [at[0], at[1], at[2]];
      const view: View = { from: eye, look, fov, roll: 0 };
      const project = projector(view);
      const pts = subjectCorners(headQ).map(project);
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      const extent = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (extent < 120) continue;
      const lampN = lamp ? inFrameN(eye, look, lamp.at) : null;
      const lampIn = lampN !== null && Math.abs(lampN.x) < 0.9 && lampN.y > -0.35 && lampN.y < 0.98 && sc.reach(eye, lamp.at) > 0.9;
      const cur = project(curC), arm = project(armC);
      const curIn = cur.depth > 0.2 && cur.x >= 0 && cur.x <= W && cur.y >= 0 && cur.y <= H;
      const armIn = arm.depth > 0.2 && arm.x >= 0 && arm.x <= W && arm.y >= 0 && arm.y <= H;
      const kg = project(knockGround), kh = project([knockGround[0], knockGround[1] + 1.55, knockGround[2]]);
      const knockIn = kg.depth > 0.2 && kh.depth > 0.2 && kh.x >= 12 && kh.x <= W - 12 && kh.y >= 12 && kh.y <= H - 12;
      // lamp check per lightFrom ok(): |x|<0.9, -0.35<y<0.98, sightline>0.9 — report the NEAREST lamp
      let lampY = 999, lampX = 999;
      for (const e of sc.emitters) {
        const q = inFrameN(eye, look, e.at);
        if (q && Math.abs(q.x) < 0.9 && q.y > -0.35 && q.y < 0.98 && sc.reach(eye, e.at) > 0.9) { lampY = q.y; lampX = q.x; break; }
      }
      const lampOk = lampY < 900;
      if (curIn && armIn) {
        found++;
        if (found <= 40) console.log(`  CANDIDATE dist=${dist} az=${az} el=${el} head=${extent.toFixed(1)}px lampOk=${lampOk} lampXY=(${lampX.toFixed(2)},${lampY.toFixed(2)}) cur=(${cur.x.toFixed(0)},${cur.y.toFixed(0)}) arm=(${arm.x.toFixed(0)},${arm.y.toFixed(0)}) knockerHeadIn=${knockIn}`);
      }
    }
  }
}
console.log(`candidates found: ${found}`);
