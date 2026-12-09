// Probe the real rig + pole tip (same code the renderer and checker use) for one shot/frame.
// Usage: npx tsx /tmp/probe-rig-tip.ts <timeline.json> <shotIdx> <relFrame...>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolveActors } from "../../src/scene/actorState";
import { sampleRig, samplePoleAim } from "../../src/location3d/rigFrame";
import { poleTipLocal, toScreen } from "../../src/location3d/aim";

const [tlPath, shotIdxS, ...frames] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
for (const relS of frames) {
  const rel = Number(relS);
  const before = tl.shots[shot.index - 1], after = tl.shots[shot.index + 1];
  const nb = before?.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
  const na = after?.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
  const view = shotView(shot, plan, rel, nb, na);
  const project = projector(view);
  for (const actor of shot.actors) {
    const state = resolveActors(shot, { horizon: 1000 }, rel, shot.duration, 30).find((s) => s.a.id === actor.id)!;
    const rig = sampleRig(shot, tl.story.cast, state, rel, 30, plan.axes, project, plan, tl.objects ?? {});
    const af = samplePoleAim(shot, loc, tl.objects ?? {}, rig, rel, 30);
    const p = (v: readonly number[]) => `(${v[0].toFixed(0)},${v[1].toFixed(0)})`;
    if (!af && state.holding === "knockpole") {
      const mirror = state.facing === "left" ? -1 : 1;
      const tipLocal = poleTipLocal([mirror * rig.rig.hand[0], rig.rig.hand[1]], rig.rig.tilt, rig.rig.swing, mirror);
      const tip = toScreen(rig.card, rig.lean, tipLocal);
      console.log(`   no-aim pole tip=${p(tip)} naturalRot=${((rig.rig.tilt + rig.rig.swing * 50) * mirror).toFixed(1)}`);
    }
    console.log(`shot ${shot.index} rel ${rel} ${actor.id} pose=${state.pose} facing=${state.facing} walking=${state.walking} foot=(${rig.screen.x.toFixed(0)},${rig.screen.y.toFixed(0)}) s=${rig.card.s.toFixed(2)} lean=${rig.lean.toFixed(1)} head=${p(rig.head)} wrist=${p(rig.wrist)} held=${p(rig.held)}`);
    if (af) console.log(`   aim weight=${af.weight.toFixed(2)} naturalRot=${af.naturalRot.toFixed(1)} correctedRot=${af.correctedRot.toFixed(1)} tipNat=${p(af.tipNatural)} tipCorr=${p(af.tipCorrected)} glass=${p(af.glassScreen)} lenF=${af.lenFactor.toFixed(3)} dist=${af.dist.toFixed(0)}`);
  }
}
