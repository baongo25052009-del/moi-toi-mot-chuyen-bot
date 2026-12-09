// Probe curtain/arm surface centres across shot 10 (same math as the pull-curtain check).
// Usage: npx tsx scripts/qa/probe-curtain-view.ts <timeline.json> <shotIdx>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";

const [tlPath, shotIdxS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
const loc = tl.locations![shot.location!];
const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
const before = tl.shots[shot.index - 1], after = tl.shots[shot.index + 1];
const nb = before?.location ? { plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before } : undefined;
const na = after?.location ? { plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after } : undefined;
for (let rel = 0; rel < shot.duration; rel += 6) {
  const t = (shot.from + rel) / 30;
  const view = shotView(shot, plan, rel, nb, na);
  const project = projector(view);
  const out: string[] = [];
  for (const ref of ["part:guest-curtain", "part:guest-arm"]) {
    const q = resolvePart(loc, tl.objects ?? {}, ref, t);
    const s = surfaceOf(q), p = project(s.center);
    out.push(`${ref}=(${p.x.toFixed(0)},${p.y.toFixed(0)})${p.x < 0 || p.x > 1080 || p.y < 0 || p.y > 1920 ? " OUT" : ""}`);
  }
  const actor = shot.actors[0];
  console.log(`rel ${rel} t=${t.toFixed(2)} ${out.join(" ")} actorX=${actor.x}`);
}
