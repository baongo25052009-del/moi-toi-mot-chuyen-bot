// Reproduce the carry-pole / head clearance snapshot (ChatGPT 20:24 +07):
// carryPole, walking=1, seed=0.3, t=f/30, f=0..119, every build.
// The pole shaft is the segment held+rot2(0,102,tilt) -> held+rot2(0,-205.7,tilt);
// clearance = distance(head centre, segment) - 71.25*build.head (head radius + outline).
// Negative = the shaft crosses the head circle.
import { rightHand, rot2, type V2 } from "../../src/location3d/aim";
import { BUILD } from "../../src/character/build";

const segDist = (p: V2, a: V2, b: V2): number => {
  const vx = b[0] - a[0], vy = b[1] - a[1], wx = p[0] - a[0], wy = p[1] - a[1];
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vy));
};

for (const name of Object.keys(BUILD) as (keyof typeof BUILD)[]) {
  const build = BUILD[name];
  let worst = { f: -1, c: Infinity };
  for (let f = 0; f <= 119; f++) {
    const rig = rightHand({ pose: "carryPole", t: f / 30, walking: 1, seed: 0.3, build });
    const a: V2 = [rig.held[0] + rot2(0, 102, rig.tilt)[0], rig.held[1] + rot2(0, 102, rig.tilt)[1]];
    const b: V2 = [rig.held[0] + rot2(0, -205.7, rig.tilt)[0], rig.held[1] + rot2(0, -205.7, rig.tilt)[1]];
    const c = segDist(rig.head, a, b) - 71.25 * (build.head ?? 1);
    if (c < worst.c) worst = { f, c };
  }
  console.log(`${name}: worst clearance ${worst.c.toFixed(2)} at f${worst.f} (radius ${71.25 * (build.head ?? 1)})`);
}
