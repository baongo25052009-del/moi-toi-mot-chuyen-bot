// Depth of every scattered/placed object as seen from one frame, so the parallax evidence can state exact distances.
// usage: npx tsx scripts/qa/depths.ts <story> <globalFrame>
import { prepare } from "../prepare";
import { scatterPlacements } from "../../src/location3d/layout";
import { planShot, shotView, projector } from "../../src/location3d/stage";

const [story, frameS] = process.argv.slice(2);
const f = Number(frameS);
const p = prepare(story, { tts: false, log: () => {} });
const shots = p.timeline.shots;
const i = shots.findIndex((s) => f >= s.from && f < s.from + s.duration);
const shot = shots[i], local = f - shot.from;
const planOf = (q: typeof shot | undefined) => (q?.location && p.locations[q.location] ? planShot(q, p.locations[q.location], p.objects, p.timeline.story.cast) : null);
const myPlan = planOf(shot)!;
const before = shots[shot.index - 1], after = shots[shot.index + 1];
const nb = before && { plan: planOf(before), samePlace: before.location === shot.location, duration: before.duration, shot: before };
const na = after && { plan: planOf(after), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after };
const view = shotView(shot, myPlan, local, nb, na);
const project = projector(view);
console.log("shot", shot.index, "local frame", local, "eye", view.from.map((x) => x.toFixed(2)).join(", "));

const rows: { label: string; x: number; y: number; depth: number }[] = [];
const loc = p.locations[shot.location!];
for (const s of loc.scatter) {
  for (const q of scatterPlacements(s, loc.terrain)) {
    const r = project([q.x, q.y + 0.4, q.z]);
    if (r.depth > 0.3 && r.x > -40 && r.x < 1120 && r.y > -40 && r.y < 1960) rows.push({ label: `${s.use ?? "scatter"} @(${q.x.toFixed(1)},${q.z.toFixed(1)})`, x: Math.round(r.x / 2), y: Math.round(r.y / 2), depth: r.depth });
  }
}
for (const part of loc.parts) {
  const r = project([part.at[0], part.box ? 10 : 0.5, part.at[2]]);
  if (r.depth > 0.3) rows.push({ label: `part ${part.use ?? "box@top"} @(${part.at[0]},${part.at[2]})${part.near ? " [NEAR]" : ""}`, x: Math.round(r.x / 2), y: Math.round(r.y / 2), depth: r.depth });
}
rows.sort((a, b) => a.depth - b.depth);
for (const r of rows.filter((q) => !q.label.includes("[NEAR]"))) console.log(`  ${r.depth.toFixed(1).padStart(6)} m  screen(${r.x},${r.y})  ${r.label}`);
