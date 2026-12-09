// Sweep knock placements: for a shot (real or hypothetical), try actor x/z,
// framing and transition, and report at each contact frame: glass rect in-frame?,
// natural tip vs glass centre, ratio |hand->glass| / pole screen length, and the
// aim correction (angle delta + length factor) needed to put the tip on centre.
// Usage: npx tsx scripts/qa/sweep-knock.ts <timeline.json>
import fs from "node:fs";
import type { ResolvedShot, Timeline } from "../../src/schema";
import { axesOf, worldOf, planShot, shotView, projector, actorXAt, type V3 } from "../../src/location3d/stage";
import { aimSolve, poleTipLocal, rightHand, toScreen, hashSeed, POLE_TIP_LOCAL } from "../../src/location3d/aim";

const tl = JSON.parse(fs.readFileSync(process.argv[2], "utf8")) as Timeline;
// TRUE glass centre of mill_window_dark at x=-2.6: glass box [1.3,1.4] at local
// (0,0.08,0.05), object at (-2.6,2.4,-4.93) -> centre (-2.6, 3.18, -4.88).
// (The first sweep used y=2.48, the BOTTOM edge of the glass — wrong target.)
const WIN: V3 = [-2.6, 3.18, -4.88];

const evalShot = (shot: ResolvedShot, relFrames: number[], label: string) => {
  const loc = tl.locations![shot.location!];
  const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
  const axes = plan.axes;
  const before = tl.shots[shot.index - 1];
  const after = tl.shots[shot.index + 1];
  const nb = before && before.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
  const na = after && after.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
  for (const rel of relFrames) {
    const view = shotView(shot, plan, rel, nb, na);
    const project = projector(view);
    const g = project(WIN);
    const gTL = project([WIN[0] - 0.65, WIN[1] + 0.7, WIN[2]]);
    const gBR = project([WIN[0] + 0.65, WIN[1] - 0.7, WIN[2]]);
    const inFrame = gTL.x >= 30 && gBR.x <= 1050 && gTL.y >= 30 && gBR.y <= 1890;
    const a = shot.actors[0];
    const x = actorXAt(shot, a, rel);
    const foot = worldOf(axes, x, a.z);
    const fs2 = project(foot);
    const up = project([foot[0], foot[1] + 0.6, foot[2]]);
    const lean = (Math.atan2(up.x - fs2.x, fs2.y - up.y) * 180) / Math.PI;
    const t = rel / 30;
    const strikeTimes = shot.beatsResolved.filter((b) => b.sfx === "knock").map((b) => b.frame / 30);
    const { hand, tilt, swing } = rightHand({ pose: a.pose as never, t, seed: hashSeed(a.id), strikeTimes });
    const tipL = poleTipLocal(hand, tilt, swing);
    const tipS = toScreen(fs2, lean, tipL);
    const handS = toScreen(fs2, lean, hand);
    const poleLen = Math.hypot(POLE_TIP_LOCAL[0], POLE_TIP_LOCAL[1]) * fs2.s;
    const aim = aimSolve(handS, [g.x, g.y], poleLen, lean);
    const natAngle = (tilt + swing * 50);
    const dAngle = aim.angle - natAngle;
    const dTip = Math.hypot(tipS[0] - g.x, tipS[1] - g.y);
    console.log(`${label} rel=${rel} glass=(${g.x.toFixed(0)},${g.y.toFixed(0)}) rect=[${gTL.x.toFixed(0)}..${gBR.x.toFixed(0)}]x[${gTL.y.toFixed(0)}..${gBR.y.toFixed(0)}] inFrame=${inFrame} tip=(${tipS[0].toFixed(0)},${tipS[1].toFixed(0)}) dTip=${dTip.toFixed(0)}px lenF=${aim.lenFactor.toFixed(2)} dAng=${dAngle.toFixed(1)}deg swing=${swing.toFixed(2)}`);
  }
};

// --- shot 1 (real, v3): sweep x/z/framing/transition
const s1 = tl.shots[1];
for (const framing of ["medium", "full"] as const) {
  for (const x of [0.2, 0.3, 0.4]) {
    for (const z of [0.4, 0.5]) {
      for (const tr of ["cut"] as const) {
        const sh = JSON.parse(JSON.stringify(s1)) as ResolvedShot;
        sh.framing = framing; sh.transition = tr;
        sh.actors = [{ ...sh.actors[0], x, z }];
        evalShot(sh, [6, 27], `S1 ${framing} x=${x} z=${z} ${tr}`);
      }
    }
  }
}
// --- shot 7b hypothetical: from=750 dur=30, contacts rel 5
const s7 = tl.shots[7];
for (const framing of ["medium", "full"] as const) {
  for (const x of [0.2, 0.3, 0.4]) {
    const sh = JSON.parse(JSON.stringify(s7)) as ResolvedShot;
    sh.from = 750; sh.duration = 30; sh.framing = framing; sh.transition = "cut";
    sh.say = "Ông gõ lần nữa.";
    sh.actors = [{ ...sh.actors[0], x, z: 0.5, pose: "hammer" as never }];
    sh.beats = []; sh.beatsResolved = []; sh.setups = [0];
    evalShot(sh, [5], `S7b ${framing} x=${x} z=0.5 cut`);
  }
}
