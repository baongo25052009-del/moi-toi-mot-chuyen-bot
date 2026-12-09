// Probe grip reach for the blanket pull: for shot 7, try a grid of grip points
// (prop drawing coords) and report which are within arm reach, using the same
// sampleRig the checker/renderer uses. Also prints the actor card + blanket
// screen geometry so a reachable point can be reasoned about.
// Usage: npx tsx scripts/qa/probe-grip.ts <timeline.json> <shotIdx> <relFrame>
import fs from "node:fs";
import type { Timeline, ResolvedShot } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolveActors } from "../../src/scene/actorState";
import { sampleRig } from "../../src/location3d/rigFrame";

const [tlPath, shotIdxS, relS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const rel = Number(relS);
const plans = new Map<number, ReturnType<typeof planShot>>();
const planFor = (s: ResolvedShot) => {
  if (!plans.has(s.index)) plans.set(s.index, planShot(s, tl.locations![s.location!], tl.objects ?? {}, tl.story.cast));
  return plans.get(s.index)!;
};
const viewFor = (s: ResolvedShot, f: number) => {
  const i = tl.shots.indexOf(s), before = tl.shots[i - 1], after = tl.shots[i + 1];
  const neighbour = (n: ResolvedShot | undefined) => n?.location && tl.locations?.[n.location] ? { plan: planFor(n), samePlace: n.location === s.location, duration: n.duration, shot: n } : undefined;
  return shotView(s, planFor(s), f, neighbour(before), neighbour(after) && { ...neighbour(after)!, flies: after.transition === "fly" || after.transition === "whip" });
};
const base = resolveActors(shot, { horizon: 1000 }, rel, shot.duration, tl.fps).find((x) => x.a.id === "worker")!;
const plan = planFor(shot);
const project = projector(viewFor(shot, rel));
let rig0: ReturnType<typeof sampleRig> | undefined;
try { rig0 = sampleRig(shot, tl.story.cast, base, rel, tl.fps, plan.axes, project, plan, tl.objects ?? {}); } catch (e) { console.log(`base grip throws: ${(e as Error).message}`); }
if (rig0) console.log(`shot ${shot.index} rel=${rel} pose=${base.pose} card=(${rig0.card.x.toFixed(0)},${rig0.card.y.toFixed(0)}) s=${rig0.card.s.toFixed(2)} lean=${rig0.lean.toFixed(1)} gripPoint=${rig0.gripPoint ? `(${rig0.gripPoint[0].toFixed(0)},${rig0.gripPoint[1].toFixed(0)})` : "none"}`);
else console.log(`shot ${shot.index} rel=${rel} pose=${base.pose} (base grip unreachable)`);
// The blanket prop (index 1) screen anchor + scale, from the same math rigFrame uses.
const p = shot.props[1];
console.log(`blanket prop: x=${p.x} z=${p.z} scale=${p.scale} y=${p.y ?? 0}`);
// Try a grid of grip points (prop drawing coords). A point is reachable if
// sampleRig does not throw "out of arm reach".
const tryPoint = (gx: number, gy: number): string => {
  const st = JSON.parse(JSON.stringify(base)) as typeof base;
  st.a = { ...base.a, grip: { ...(base.a.grip as object), point: [gx, gy] } as never };
  try {
    const r = sampleRig(shot, tl.story.cast, st, rel, tl.fps, plan.axes, project, plan, tl.objects ?? {});
    return `OK grip=(${r.gripPoint![0].toFixed(0)},${r.gripPoint![1].toFixed(0)}) wrist=(${r.wrist[0].toFixed(0)},${r.wrist[1].toFixed(0)})`;
  } catch (e) { return `FAIL ${(e as Error).message}`; }
};
for (const gy of [0, -40, -80, -120, -160, -200]) {
  const row: string[] = [];
  for (const gx of [-140, -110, -80, -50, -20, 0, 20, 50, 80, 110, 140]) row.push(`${gx},${gy}:${tryPoint(gx, gy).startsWith("OK") ? "OK " : "  . "}`);
  console.log(`y=${gy}: ${row.join(" ")}`);
}
console.log("current [-110,-140]:", tryPoint(-110, -140));
