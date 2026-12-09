// Diagnose the aim viewpoint for one shot: for each azimuth, clone the real plan,
// set the contact setup's a/b comps to that azimuth (same at/dist/el), and print
// the aim numbers the action checker would see at the contact frame.
// Approximate diagnosis only — it never replaces an actual frame check.
// Usage: npx tsx scripts/qa/probe-aim-view.ts <timeline.json> <shotIdx> <contactRelFrame>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { worldOf, planShot, shotView, projector, METRE, type V3 } from "../../src/location3d/stage";
import { resolveActors } from "../../src/scene/actorState";
import { createPoleAimSampler } from "../../src/location3d/rigGeometry";
import { W } from "../../src/theme";

const [tlPath, shotIdxS, relS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const rel = Number(relS);
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
const axes = plan.axes;
const poleAt = createPoleAimSampler(shot, loc, tl.objects ?? {}, tl.story.cast, tl.fps);
const aimActor = shot.actors.find((a) => a.id === (shot.aim!.actor ?? shot.actors[0]?.id)) ?? shot.actors[0];
// Resolved actor state — the same state the renderer samples — not the actor's
// declared facing/moveTo (the old probe guessed walking=1 from moveTo and used
// BUILD_NORMAL for every build, so it could praise a viewpoint the rig fails).
const st = resolveActors(shot, { horizon: 1000 }, rel, shot.duration, tl.fps).find((s) => s.a.id === aimActor.id)!;
const leanDeg = (project: ReturnType<typeof projector>, p: V3, s: { x: number; y: number }) => { const u = project([p[0], p[1] + 0.6, p[2]]); return (Math.atan2(u.x - s.x, s.y - u.y) * 180) / Math.PI; };
const before = tl.shots[shot.index - 1], after = tl.shots[shot.index + 1];
const nb = before?.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
const na = after?.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
const evalAz = (az: number | null) => {
  const p2 = { ...plan, setups: plan.setups.map((s) => ({ ...s, a: { ...s.a }, b: { ...s.b } })) } as typeof plan;
  if (az !== null) {
    for (const s of p2.setups) if (rel >= s.from && rel < s.to) { s.a = { ...s.a, az }; s.b = { ...s.b, az }; }
  }
  const view = shotView(shot, p2, rel, nb, na);
  const project = projector(view);
  const footW = worldOf(axes, st.x / W, st.a.z, -st.yOff / METRE);
  const foot = project(footW);
  const af = poleAt({ state: st, frame: rel, project, footScreen: foot, leanDeg: leanDeg(project, footW, foot) });
  if (!af) throw new Error("the resolved actor does not hold the aimed pole at this frame");
  const [x0, y0, x1, y1] = af.glassRect;
  const inFrame = x0 >= 0 && y0 >= 0 && x1 <= 1080 && y1 <= 1920;
  const d = Math.hypot(af.tipNatural[0] - af.glassScreen[0], af.tipNatural[1] - af.glassScreen[1]);
  const dCorr = Math.hypot(af.tipCorrected[0] - af.glassScreen[0], af.tipCorrected[1] - af.glassScreen[1]);
  console.log(`  az=${az === null ? "chosen" : az} tipNat=(${af.tipNatural[0].toFixed(0)},${af.tipNatural[1].toFixed(0)}) tipCorr=(${af.tipCorrected[0].toFixed(0)},${af.tipCorrected[1].toFixed(0)}) glass=[${x0.toFixed(0)}..${x1.toFixed(0)}]x[${y0.toFixed(0)}..${y1.toFixed(0)}] inFrame=${inFrame} lenF=${af.lenFactor.toFixed(2)} dNat=${d.toFixed(0)} dCorr=${dCorr.toFixed(0)} err=${(dCorr + 250 * Math.abs(af.lenFactor - 1) + (inFrame ? 0 : 600)).toFixed(0)}`);
};
console.log(`shot ${shot.index} rel=${rel} framing=${shot.framing} setups=${plan.setups.map((s) => `[${s.from}..${s.to}) a.az=${s.a.az.toFixed(1)} b.az=${s.b.az.toFixed(1)} dist=${s.a.dist.toFixed(2)}`).join(" ")}`);
evalAz(null);
for (const az of [-30, -20, -10, -5, 0, 5, 10, 20, 30]) evalAz(az);
