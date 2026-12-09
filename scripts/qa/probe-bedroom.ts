// Probe bedroom shot 6 geometry (no GPU): where are the sleeper's head/hand,
// the bed and the blanket on screen, per frame? Used to design the blanket pull.
// Usage: npx tsx scripts/qa/probe-bedroom.ts <timeline.json> <shotIndex>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { axesOf, worldOf, planShot, shotView, projector, actorXAt } from "../../src/location3d/stage";
import { rightHand, toScreen, hashSeed } from "../../src/location3d/aim";

const tl = JSON.parse(fs.readFileSync(process.argv[2], "utf8")) as Timeline;
const si = Number(process.argv[3] ?? 6);
const shot = tl.shots[si];
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
const axes = plan.axes;
const before = tl.shots[si - 1], after = tl.shots[si + 1];
const nb = before?.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
const na = after?.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;

// lie pose: the whole card is translate(0 -60) rotate(-90): standing point (x,y) -> (y, -x-60) in card coords
const lieMap = (p: [number, number]): [number, number] => [p[1], -p[0] - 60];

for (const rel of [0, 15, 30, 45, 59]) {
  if (rel >= shot.duration) continue;
  const view = shotView(shot, plan, rel, nb, na);
  const project = projector(view);
  const a = shot.actors[0];
  const foot = worldOf(axes, actorXAt(shot, a, rel), a.z);
  const fs2 = project(foot);
  const up = project([foot[0], foot[1] + 0.6, foot[2]]);
  const lean = (Math.atan2(up.x - fs2.x, fs2.y - up.y) * 180) / Math.PI;
  const headLocal = lieMap([0, -350]); // head in standing coords ~(0,-350)
  const headS = toScreen(fs2, lean, headLocal);
  // right hand in liePull pose (standing coords) -> card coords
  const { hand } = rightHand({ pose: "liePull", t: rel / 30, seed: hashSeed(a.id) });
  const handS = toScreen(fs2, lean, lieMap(hand));
  const { hand: handLie } = rightHand({ pose: "lie", t: rel / 30, seed: hashSeed(a.id) });
  const handLieS = toScreen(fs2, lean, lieMap(handLie));
  console.log(`rel=${rel} foot=(${fs2.x.toFixed(0)},${fs2.y.toFixed(0)}) s=${fs2.s.toFixed(2)} lean=${lean.toFixed(1)} head=(${headS[0].toFixed(0)},${headS[1].toFixed(0)}) handLiePull=(${handS[0].toFixed(0)},${handS[1].toFixed(0)}) handLie=(${handLieS[0].toFixed(0)},${handLieS[1].toFixed(0)})`);
  shot.props.forEach((p, pi) => {
    const stand = plan.props[pi] ?? p;
    const at = worldOf(axes, stand.x, stand.z, (p.y ?? 0) / 213);
    const s = project(at);
    console.log(`  prop[${pi}] ${p.type} stand=(${stand.x.toFixed(2)},${stand.z.toFixed(2)}) screen=(${s.x.toFixed(0)},${s.y.toFixed(0)}) s=${s.s.toFixed(2)} scale=${p.scale}`);
  });
}
