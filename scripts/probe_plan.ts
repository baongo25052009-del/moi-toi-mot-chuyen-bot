// Dev probe (REF2, test copy only): print the planned camera for given shots.
// usage: npx tsx scripts/probe_plan.ts <timelineJson> <shotIdx,...>
// Prints per shot: framing, setups[0] {size, a{dist,az,el}, b{dist,az,el}} + all setups.
import fs from "node:fs";
import { planShot } from "../src/location3d/stage";
import type { Timeline } from "../src/schema";

const [tlPath, shotsS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const objects = tl.objects ?? {};
const cast = tl.story.cast;
for (const idx of shotsS.split(",").map(Number)) {
  const shot = tl.shots[idx];
  if (!shot) { console.log(`shot ${idx}: MISSING`); continue; }
  const location = tl.locations?.[shot.location ?? ""];
  if (!location) { console.log(`shot ${idx}: NO LOCATION ${shot.location}`); continue; }
  const plan = planShot(shot, location, objects, cast);
  const s0 = plan.setups[0];
  console.log(JSON.stringify({
    shot: idx, framing: shot.framing, location: shot.location,
    setups: plan.setups.map((s) => ({
      from: s.from, framing: s.framing, size: +s.size.toFixed(3),
      a: { dist: +s.a.dist.toFixed(2), az: +s.a.az.toFixed(1), el: +s.a.el.toFixed(1) },
      b: { dist: +s.b.dist.toFixed(2), az: +s.b.az.toFixed(1), el: +s.b.el.toFixed(1) },
    })),
  }));
}
