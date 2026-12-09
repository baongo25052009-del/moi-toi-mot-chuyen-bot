// Probe planShot for E22 shot 11 (sleeper window): is the planner finding a real
// lit set-up, or the az0/el4/dist3 fallback?
// Usage: npx tsx scripts/qa/probe-sleeper-plan.ts <timeline.json> [shotIdx=11]
// Prints the chosen set-up (az/el/dist/size/want/lit/light) + FALLBACK vs REAL verdict,
// the lamp emitter (if any) near the sleeper window, and the projected centres of
// sleeper-head / sleeper-blanket / sleeper-lamp at the shot's middle frame.
// A REAL best must be lit AND differ from the fallback signature
// (az 0, el 4, dist 3, size >> want). Run in a fresh process: planShot caches per process.
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { sceneryOf } from "../../src/location3d/bounds";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";

const [tlPath, shotIdxS] = process.argv.slice(2);
const shotIdx = Number(shotIdxS ?? 11);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[shotIdx];
const loc = tl.locations![shot.location!];
const objects = tl.objects ?? {};
const plan = planShot(shot, loc, objects, tl.story.cast);
const s = plan.setups[0];
const isFallback =
  Math.abs(s.a.az) < 0.6 && Math.abs(s.a.el - 4) < 0.6 && Math.abs(s.a.dist - 3) < 0.06;
console.log(
  `shot ${shot.index} loc=${shot.location} framing=${shot.framing} focus=${(shot as any).focus ?? "-"} setups=${plan.setups.length}`,
);
console.log(
  `setup0: az=${s.a.az.toFixed(1)} el=${s.a.el.toFixed(1)} dist=${s.a.dist.toFixed(2)} ` +
    `size=${s.size.toFixed(3)} want=${s.want.toFixed(3)} lit=${s.lit} light=${s.light ?? "null"} world=${s.world.toFixed(2)}`,
);
console.log(
  `end b: az=${s.b.az.toFixed(1)} el=${s.b.el.toFixed(1)} dist=${s.b.dist.toFixed(2)}`,
);
console.log(
  `VERDICT: ${!s.lit || isFallback ? "FALLBACK (planner found no lit set-up; centre is az0/el4/dist3)" : "REAL BEST (lit set-up found)"}`,
);
// Lamp emitters near the sleeper window (world x -4..0, y 2..3.5, z -5.5..-4).
const sc = sceneryOf(loc, objects);
const near = sc.emitters.filter(
  (e) => e.at[0] > -4 && e.at[0] < 0 && e.at[1] > 2 && e.at[1] < 3.5 && e.at[2] > -5.5 && e.at[2] < -4,
);
console.log(`emitters total=${sc.emitters.length} near-sleeper-window=${near.length}`);
for (const e of near)
  console.log(`  lamp emitter at=(${e.at.map((v) => v.toFixed(2)).join(",")}) kind=${e.kind} size=${e.size.toFixed(2)}`);
// Project the sleeper parts at the shot's middle frame through the planned view.
const mid = Math.floor(shot.duration / 2);
const before = tl.shots[shot.index - 1], after = tl.shots[shot.index + 1];
const nb = before?.location
  ? { plan: planShot(before, tl.locations![before.location!], objects, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before }
  : undefined;
const na = after?.location
  ? { plan: planShot(after, tl.locations![after.location!], objects, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after }
  : undefined;
const view = shotView(shot, plan, mid, nb, na);
const project = projector(view);
const t = (shot.from + mid) / 30;
for (const ref of ["part:sleeper-head", "part:sleeper-blanket", "part:sleeper-lamp"]) {
  try {
    const q = resolvePart(loc, objects, ref, t);
    const c = surfaceOf(q).center;
    const p = project(c);
    console.log(
      `${ref} centre world=(${c.map((v) => v.toFixed(2)).join(",")}) screen=(${p.x.toFixed(0)},${p.y.toFixed(0)}) depth=${p.depth.toFixed(2)}${p.x < 0 || p.x > 1080 || p.y < 0 || p.y > 1920 ? " OUT" : ""}`,
    );
  } catch (e) {
    console.log(`${ref}: UNRESOLVED (${(e as Error).message})`);
  }
}
