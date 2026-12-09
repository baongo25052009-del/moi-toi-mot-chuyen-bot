// Dry-run of the #12 pull-curtain check for a shot-10 camera variant, using the
// checker's own functions (inspectSubject, sampleRig, headCircleFromState).
// Usage: npx tsx scripts/qa/probe-s10-12.ts <timeline.json> <framing> <setupsCSV>
// e.g. npx tsx scripts/qa/probe-s10-12.ts out/.../timeline.json medium 0,77
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";
import { inspectSubject } from "./subject-view";
import { resolveActors } from "../../src/scene/actorState";
import { sampleRig } from "../../src/location3d/rigFrame";
import { headCircleFromState } from "../../src/location3d/rigGeometry";
import { circleInFrame } from "../../src/scene/readability";

const [tlPath, framing, setupsCSV] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const fps = 30;
const shot = JSON.parse(JSON.stringify(tl.shots[10])) as (typeof tl.shots)[10];
(shot as { framing: string }).framing = framing;
(shot as { focus?: string }).focus = "part:guest-head";
(shot as { setups?: number[] }).setups = setupsCSV.split(",").map(Number);
const loc = tl.locations![shot.location!];
const objects = tl.objects ?? {};
const plan = planShot(shot, loc, objects, tl.story.cast);
const plans = new Map<number, ReturnType<typeof planShot>>();
plans.set(10, plan);
const planFor = (s: (typeof tl.shots)[number]) => {
  if (!plans.has(s.index)) plans.set(s.index, planShot(s, tl.locations![s.location!], objects, tl.story.cast));
  return plans.get(s.index)!;
};
const viewFor = (f: number) => {
  const i = 10, before = tl.shots[i - 1], after = tl.shots[i + 1];
  const nb = before?.location ? { plan: planFor(before), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
  const na = after?.location ? { plan: planFor(after), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
  return shotView(shot, plan, f, nb, na);
};

// 1. curtain visible every frame of its slide window f799..f828 (ca.t0=26.64, t1=27.6)
let curBad = 0, curMinX = 1e9;
for (let f = 799; f <= 828; f++) {
  const t = f / fps;
  const s = projector(viewFor(f - shot.from))(surfaceOf(resolvePart(loc, objects, "part:guest-curtain", t)).center);
  curMinX = Math.min(curMinX, s.x);
  if (s.depth <= 0.2 || s.x < 0 || s.x > 1080 || s.y < 0 || s.y > 1920) curBad++;
}
console.log(`curtain f799-828: bad=${curBad} minX=${curMinX.toFixed(1)}`);
// 2. head extent every frame of the wave window f831..f855 (wa.t0=27.7, t1=28.5)
const sub = inspectSubject({ location: loc, objects, ref: "part:guest-head", from: 831, to: 855, fps, projectAt: (f) => projector(viewFor(f - shot.from)) });
console.log(`head f831-855: problems=${JSON.stringify(sub.problems)} smallest=${sub.smallest.toFixed(1)}px checked=${sub.checked}`);
// 3. knocker head circle every frame of the walk window f858..f865 (walkStart 28.6s, tOut 28.84s)
const actor = shot.actors[0];
for (let f = 858; f <= 865; f++) {
  const rel = f - shot.from;
  const state = resolveActors(shot, { horizon: 1000 }, rel, shot.duration, fps).find((x) => x.a.id === actor.id)!;
  const rig = sampleRig(shot, tl.story.cast, state, rel, fps, plan.axes, projector(viewFor(rel)), plan, objects);
  const hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, rel, fps, rig.strikes);
  const ok = rig.screen.depth > 0.2 && circleInFrame(hc.centre, hc.radius, 1080, 1920);
  console.log(`walk f${f}: knockerHead centre=(${hc.centre[0].toFixed(0)},${hc.centre[1].toFixed(0)}) r=${hc.radius.toFixed(1)} depth=${rig.screen.depth.toFixed(2)} inFrame=${ok}`);
}
