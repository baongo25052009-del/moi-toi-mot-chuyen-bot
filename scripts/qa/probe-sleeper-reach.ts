// Prove (or refute) the part-focus reach diagnosis for E22 shot 11:
// is scenery.reach() from the sleeper-head front-face centre (= target.chest)
// blocked by the head solid itself, so settle() returns null for every
// candidate and planOne falls back? Usage:
//   npx tsx scripts/qa/probe-sleeper-reach.ts <timeline.json> [shotIdx=11]
// Prints reach(chest -> eye) and reach(chest+5cm along the face normal -> eye)
// for a few straight-on candidate cameras. If the first is 0 and the second is 1,
// the chest sits exactly on the solid's face and the fix belongs in targetOf
// (offset the sightline origin just outside the part), not in mustLight.
import fs from "node:fs";
import * as THREE from "three";
import type { Timeline } from "../../src/schema";
import { axesOf } from "../../src/location3d/stage";
import { sceneryOf } from "../../src/location3d/bounds";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";

const [tlPath, shotIdxS] = process.argv.slice(2);
const shotIdx = Number(shotIdxS ?? 11);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[shotIdx];
const loc = tl.locations![shot.location!];
const objects = tl.objects ?? {};
const sc = sceneryOf(loc, objects);
const q = resolvePart(loc, objects, "part:sleeper-head", (shot.from + 57) / 30);
const chest = surfaceOf(q).center;
// Face normal: local +z through the part matrix rotation.
const n = new THREE.Vector3(0, 0, 1).transformDirection(q.matrix);
const chestOut: [number, number, number] = [
  chest[0] + n.x * 0.05,
  chest[1] + n.y * 0.05,
  chest[2] + n.z * 0.05,
];
console.log(`chest=(${chest.map((v) => v.toFixed(2)).join(",")}) normal=(${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)})`);
const axes = axesOf(loc);
const rad = (d: number) => (d * Math.PI) / 180;
for (const [az, el, dist] of [[0, 4, 5.36], [0, 8, 5.36], [-15, 8, 5.36], [15, 3, 4], [-25, 14, 4]] as const) {
  const hx = axes.back[0] * Math.cos(rad(az)) + axes.right[0] * Math.sin(rad(az));
  const hz = axes.back[2] * Math.cos(rad(az)) + axes.right[2] * Math.sin(rad(az));
  const eye: [number, number, number] = [
    chest[0] + hx * Math.cos(rad(el)) * dist,
    chest[1] + Math.sin(rad(el)) * dist,
    chest[2] + hz * Math.cos(rad(el)) * dist,
  ];
  const r0 = sc.reach(chest, eye);
  const r1 = sc.reach(chestOut, eye);
  console.log(`az=${az} el=${el} dist=${dist} eye=(${eye.map((v) => v.toFixed(2)).join(",")}) reach(chest)=${r0.toFixed(3)} reach(chest+5cm)=${r1.toFixed(3)}`);
}
