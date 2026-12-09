// Dev probe 2: planShot Plan diagnostics (sign texts + setup sign states/sizes).
import fs from "node:fs";
import { planShot } from "../src/location3d/stage";
import type { Timeline } from "../src/schema";
const [tlPath, shotsS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const objects = tl.objects ?? {};
const cast = tl.story.cast;
for (const idx of shotsS.split(",").map(Number)) {
  const shot = tl.shots[idx];
  const location = tl.locations?.[shot.location ?? ""];
  if (!location) { console.log(`shot ${idx}: NO LOCATION ${shot.location}`); continue; }
  const plan = planShot(shot, location, objects, cast);
  console.log(JSON.stringify({ shot: idx, framing: shot.framing, lit: plan.lit,
    smallest: +plan.smallest.toFixed(3), signTexts: plan.signTexts, signOwn: plan.signOwn,
    setups: plan.setups.map((s) => ({ size: +s.size.toFixed(3), want: +s.want.toFixed(3), distA: +s.a.dist.toFixed(2), distB: +s.b.dist.toFixed(2), azA: +s.a.az.toFixed(1), signs: s.signs, lit: s.lit, light: s.light ?? null })),
  }));
}
