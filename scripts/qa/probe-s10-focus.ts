// Probe shot 10 camera variants with a part:guest-head focus (fresh process).
// Reports guest-head extent (V6 signal window f831..f855), curtain/arm centres,
// and the knocker bean state — same math as the pull-curtain check.
// Usage: npx tsx scripts/qa/probe-s10-focus.ts <timeline.json>
import fs from "node:fs";
import type { Timeline } from "../../src/schema";
import { planShot, shotView, projector } from "../../src/location3d/stage";
import { resolvePart, surfaceOf } from "../../src/location3d/targets";
import { subjectCorners } from "./subject-view";

const [tlPath] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const base = tl.shots[10];
const loc = tl.locations![base.location!];
const before = tl.shots[9], after = tl.shots[11];
const nb = (shot: typeof base) => ({ plan: planShot(before, tl.locations![before.location!], tl.objects ?? {}, tl.story.cast), samePlace: before.location === shot.location, duration: before.duration, shot: before });
const na = (shot: typeof base) => ({ plan: planShot(after, tl.locations![after.location!], tl.objects ?? {}, tl.story.cast), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after });

const variants: { label: string; framing: string; focus?: string; setups?: number[] }[] = [
  { label: "D focus=head framing=medium setups=[0,78]", framing: "medium", focus: "part:guest-head", setups: [0, 78] },
  { label: "F focus=head framing=medium setups=[0,66]", framing: "medium", focus: "part:guest-head", setups: [0, 66] },
  { label: "F76 focus=head framing=medium setups=[0,76]", framing: "medium", focus: "part:guest-head", setups: [0, 76] },
  { label: "F77 focus=head framing=medium setups=[0,77]", framing: "medium", focus: "part:guest-head", setups: [0, 77] },
];

for (const v of variants) {
  const shot = JSON.parse(JSON.stringify(base)) as typeof base;
  (shot as { framing: string }).framing = v.framing;
  (shot as { focus?: string }).focus = v.focus;
  (shot as { setups?: number[] }).setups = v.setups;
  const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
  console.log(`\n== ${v.label} plan.lit=${plan.lit} setups=${plan.setups.length} signTexts=${JSON.stringify(plan.signTexts)}`);
  for (const s of plan.setups) console.log(`   setup ${s.from}-${s.to} cut=${s.cut} signs=${JSON.stringify(s.signs)}`);
  for (const s of plan.setups) {
    console.log(`   setup ${s.from}-${s.to} framing=${s.framing} size=${s.size.toFixed(3)} want=${s.want.toFixed(3)} world=${s.world.toFixed(2)} lit=${s.lit} light=${s.light} a(dist=${s.a.dist.toFixed(2)},az=${s.a.az.toFixed(1)},el=${s.a.el.toFixed(1)}) b(dist=${s.b.dist.toFixed(2)},az=${s.b.az.toFixed(1)},el=${s.b.el.toFixed(1)})`);
  }
  for (const rel of [19, 30, 40, 48, 51, 55, 60, 66, 72, 75, 78, 81, 85, 90, 101]) {
    const f = shot.from + rel, t = f / 30;
    const view = shotView(shot, plan, rel, nb(shot), na(shot));
    const project = projector(view);
    const q = resolvePart(loc, tl.objects ?? {}, "part:guest-head", t);
    const pts = subjectCorners(q).map(project);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const extent = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const inF = pts.every((p) => p.x >= 0 && p.x <= 1080 && p.y >= 0 && p.y <= 1920 && p.depth > 0.2);
    const cur = project(surfaceOf(resolvePart(loc, tl.objects ?? {}, "part:guest-curtain", t)).center);
    const arm = project(surfaceOf(resolvePart(loc, tl.objects ?? {}, "part:guest-arm", t)).center);
    const beans = plan.beans(view, rel);
    console.log(`   f${f} head=${extent.toFixed(1)}px centre=(${cx.toFixed(0)},${cy.toFixed(0)}) inFrame=${inF} curtain=(${cur.x.toFixed(0)},${cur.y.toFixed(0)})${cur.x < 0 || cur.x > 1080 || cur.y < 0 || cur.y > 1920 ? " OUT" : ""} arm=(${arm.x.toFixed(0)},${arm.y.toFixed(0)})${arm.x < 0 || arm.x > 1080 || arm.y < 0 || arm.y > 1920 ? " OUT" : ""} knocker=${beans[0]}`);
  }
}
