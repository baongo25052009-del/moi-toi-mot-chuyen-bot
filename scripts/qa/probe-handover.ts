// Probe the handover held points: for one shot, print each actor's pose and held
// screen position around the swap frame, replicating the checker's rigAt.
// Usage: npx tsx scripts/qa/probe-handover.ts <timeline.json> <shotIdx> <swapAbsFrame>
import fs from "node:fs";
import type { Timeline, ResolvedShot } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolveActors } from "../../src/scene/actorState";
import { sampleRig } from "../../src/location3d/rigFrame";

const [tlPath, shotIdxS, swapS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const swap = Number(swapS);
const rel = swap - shot.from;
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
const rigAt = (s: ResolvedShot, id: string, f: number) => {
  const state = resolveActors(s, { horizon: 1000 }, f, s.duration, tl.fps).find((x) => x.a.id === id)!;
  return sampleRig(s, tl.story.cast, state, f, tl.fps, planFor(s).axes, projector(viewFor(s, f)), planFor(s), tl.objects ?? {});
};
console.log(`shot ${shot.index} from=${shot.from} dur=${shot.duration} swap abs=${swap} rel=${rel}`);
console.log(`beats: ${JSON.stringify(shot.beatsResolved.map((b) => ({ actor: b.actor, frame: b.frame, pose: b.pose, drop: b.dropHolding, holding: b.holding })))}`);
for (const f of [rel - 2, rel - 1, rel, rel + 1, rel + 2]) {
  if (f < 0 || f >= shot.duration) continue;
  for (const a of shot.actors) {
    const rig = rigAt(shot, a.id, f);
    console.log(`  f${shot.from + f} ${a.id} pose=${rig.state.pose} holding=${rig.state.holding ?? "-"} held=(${rig.held[0].toFixed(0)},${rig.held[1].toFixed(0)}) wrist=(${rig.wrist[0].toFixed(0)},${rig.wrist[1].toFixed(0)}) head=(${rig.head[0].toFixed(0)},${rig.head[1].toFixed(0)}) card.s=${rig.card.s.toFixed(2)}`);
  }
}
const w = rigAt(shot, "worker", rel), k = rigAt(shot, "knocker", rel);
console.log(`gap at swap: ${Math.hypot(w.held[0] - k.held[0], w.held[1] - k.held[1]).toFixed(1)}px`);
