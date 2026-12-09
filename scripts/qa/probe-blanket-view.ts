// Probe blanket bounds + head/wrist screen positions across shot 7 (pull-blanket).
// Same polygon math as the action-check's pull-blanket branch.
// Usage: npx tsx scripts/qa/probe-blanket-view.ts <timeline.json> <shotIdx> <relFrame...>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector, worldOf, METRE } from "../../src/location3d/stage";
import { sampleRig } from "../../src/location3d/rigFrame";
import { resolveActors } from "../../src/scene/actorState";
import { propMoveAt } from "../../src/scene/propMoves";
import { BLANKET_GEOMETRY } from "../../src/scene/props/geometry";
import { headCircleFromState } from "../../src/location3d/rigGeometry";
import { toScreen, type V2 } from "../../src/location3d/aim";

const [tlPath, shotIdxS, ...frames] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
const pi = 1, p = shot.props[pi];
for (const relS of frames) {
  const rel = Number(relS);
  const before = tl.shots[shot.index - 1], after = tl.shots[shot.index + 1];
  const nb = before?.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
  const na = after?.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
  const view = shotView(shot, plan, rel, nb, na);
  const project = projector(view);
  const state = resolveActors(shot, { horizon: 1000 }, rel, shot.duration, 30)[0];
  const rig = sampleRig(shot, tl.story.cast, state, rel, 30, plan.axes, project, plan, tl.objects ?? {});
  const stand = plan.props[pi] ?? p, mv = propMoveAt(p.moves, rel / 30);
  const wp = worldOf(plan.axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE);
  const q = rig.project(wp), up = rig.project([wp[0], wp[1] + 0.6, wp[2]]);
  const lean = Math.atan2(up.x - q.x, q.y - up.y) * 180 / Math.PI;
  const poly = (shape: readonly (readonly [number, number])[]): V2[] => shape.map(([x, y]) => toScreen({ ...q, s: q.s * p.scale * mv.scaleMul }, lean + p.rotate + mv.rot, [x, y]));
  const b = poly(BLANKET_GEOMETRY.bounds);
  const xs = b.map((v) => v[0]), ys = b.map((v) => v[1]);
  const hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, rel, 30, rig.strikes);
  console.log(`rel ${rel}: blanket x ${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)} y ${Math.min(...ys).toFixed(0)}..${Math.max(...ys).toFixed(0)} | head (${hc.centre[0].toFixed(0)},${hc.centre[1].toFixed(0)}) r=${hc.radius.toFixed(0)} | wrist (${rig.wrist[0].toFixed(0)},${rig.wrist[1].toFixed(0)}) | move dx=${mv.dx.toFixed(2)} scaleMul=${mv.scaleMul}`);
}
