// Probe: replicate the engine's own projection + Character hand/pole math for a
// given global frame, and print where the pole tip lands vs every mill_window.
// Usage: npx tsx scripts/qa/probe-contact.ts <timeline.json> <shotIndex> <relFrame...>
import fs from "node:fs";
import type { ResolvedShot, Timeline } from "../../src/schema";
import { POSE_DEFS, lerpPose } from "../../src/character/poses";
import { axesOf, worldOf, planShot, shotView, projector, actorXAt, type V3 } from "../../src/location3d/stage";
import { W, H, clamp, easeOut } from "../../src/theme";

const [tlPath, shotIdxS, ...frames] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)] as ResolvedShot;
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
const axes = plan.axes;
const before = tl.shots[shot.index - 1];
const after = tl.shots[shot.index + 1];

const R = (deg: number) => { const a = (deg * Math.PI) / 180; return { c: Math.cos(a), s: Math.sin(a) }; };
// rotate (x,y) by deg clockwise in screen coords (y down) — same as SVG rotate()
const rot = (x: number, y: number, deg: number) => { const { c, s } = R(deg); return [x * c - y * s, x * s + y * c] as const; };

for (const relS of frames) {
  const rel = Number(relS);
  const global = shot.from + rel;
  const view = shotView(shot, plan, rel, before ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined,
    after ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined);
  const project = projector(view);
  console.log(`\n== shot ${shot.index} rel ${rel} global ${global} view from=[${view.from.map((v) => v.toFixed(2))}] look=[${view.look.map((v) => v.toFixed(2))}] fov=${view.fov}`);
  // windows in this location
  for (const p of loc.parts ?? []) {
    if (typeof p.use === "string" && p.use.startsWith("mill_window")) {
      const [wx, wy, wz] = p.at as V3;
      const c = project([wx, wy + 0.08, wz + 0.06]);
      const tl2 = project([wx - 0.65, wy + 0.78, wz + 0.06]);
      const br = project([wx + 0.65, wy - 0.62, wz + 0.06]);
      console.log(`  window ${p.use} at=[${wx},${wy},${wz}] glassCenter screen=(${c.x.toFixed(0)},${c.y.toFixed(0)}) s=${c.s.toFixed(2)} depth=${c.depth.toFixed(1)} rect x[${tl2.x.toFixed(0)}..${br.x.toFixed(0)}] y[${tl2.y.toFixed(0)}..${br.y.toFixed(0)}]`);
    }
  }
  for (const a of shot.actors) {
    const x = actorXAt(shot, a, rel);
    const foot = worldOf(axes, x, a.z);
    const fs2 = project(foot);
    // lean like Scene3D
    const up = project([foot[0], foot[1] + 0.6, foot[2]]);
    const lean = (Math.atan2(up.x - fs2.x, fs2.y - up.y) * 180) / Math.PI;
    // pose at this frame (beats)
    let pose: any = a.pose, prevPose: any = undefined, poseAge = 999;
    for (const b of shot.beatsResolved) {
      if ((b.actor ?? shot.actors[0]?.id) !== a.id || b.frame > rel) continue;
      if (b.pose && b.pose !== pose) { prevPose = pose; pose = b.pose; poseAge = rel - b.frame; }
    }
    const t = rel / 30;
    const target = POSE_DEFS[pose as keyof typeof POSE_DEFS] ?? POSE_DEFS.stand;
    const from = prevPose ? POSE_DEFS[prevPose as keyof typeof POSE_DEFS] : target;
    const pt = easeOut(clamp(poseAge / 7));
    const pd = lerpPose(from, target, pt);
    const walking = a.moveTo !== undefined && Math.abs(a.moveTo - a.x) > 0.02 ? 1 : a.pose === "walk" ? 1 : 0;
    const swing = pose === "hammer" ? (Math.sin(t * 9) + 1) / 2 : 0;
    // right hand local (mirror=1 facing front; knocker faces front in knock shots)
    const sx = 106 * 0.4;
    const shoulderY = -100 + 8 + pd.drop - 0 - 148 + 34; // yB=-leg+8+drop-bob; yT=yB-148; shoulderY=yT+34
    // recompute properly: leg=100,bh=148
    const yB = -100 + 8 + pd.drop;
    const yT = yB - 148;
    const shY = yT + 34;
    const swingR = walking ? -Math.sin(t * Math.PI * 2 * 1.7) * 24 : 0;
    const rh: [number, number] = [sx + target.r.out + swingR + swing * 70, shY + target.r.dy + swing * 120];
    const tilt = pd.tilt;
    const poleRot = (tilt + swing * 50);
    const tipLocal: [number, number] = [rh[0] + rot(0, -205.7, poleRot)[0], rh[1] + rot(0, -205.7, poleRot)[1]];
    const tipScreen = [fs2.x + fs2.s * rot(tipLocal[0], tipLocal[1], lean)[0], fs2.y + fs2.s * rot(tipLocal[0], tipLocal[1], lean)[1]];
    const handScreen = [fs2.x + fs2.s * rot(rh[0], rh[1], lean)[0], fs2.y + fs2.s * rot(rh[0], rh[1], lean)[1]];
    console.log(`  actor ${a.id} x=${x.toFixed(3)} pose=${pose} swing=${swing.toFixed(3)} foot=(${fs2.x.toFixed(0)},${fs2.y.toFixed(0)}) s=${fs2.s.toFixed(2)} lean=${lean.toFixed(1)} hand=(${handScreen[0].toFixed(0)},${handScreen[1].toFixed(0)}) tip=(${tipScreen[0].toFixed(0)},${tipScreen[1].toFixed(0)}) poleRot=${poleRot.toFixed(1)}`);
  }
}
console.log(`\nframe ${W}x${H}`);
