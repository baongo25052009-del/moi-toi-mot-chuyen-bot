// Which frames is the knocker out, for focus=head setups [0,78] variants?
// Usage: npx tsx scripts/qa/probe-s10-knockout.ts <timeline.json>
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

for (const v of [
  { label: "5 medium/head/static/[0,78]", framing: "medium", focus: "part:guest-head", camera: "static", setups: [0, 78] },
  { label: "6 full/head/static/[0,78]", framing: "full", focus: "part:guest-head", camera: "static", setups: [0, 78] },
  { label: "7 medium/head/drift/[0,78]", framing: "medium", focus: "part:guest-head", camera: "drift", setups: [0, 78] },
] as const) {
  const shot = JSON.parse(JSON.stringify(base)) as typeof base;
  (shot as { framing: string }).framing = v.framing;
  (shot as { focus?: string }).focus = v.focus;
  (shot as { camera: string }).camera = v.camera;
  (shot as { setups?: number[] }).setups = [...v.setups];
  const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
  console.log(`\n== ${v.label} lit=${plan.lit}`);
  for (const s of plan.setups) console.log(`   setup ${s.from}-${s.to} ${s.framing} sz${s.size.toFixed(2)} lit=${s.lit} a(d${s.a.dist.toFixed(2)},az${s.a.az.toFixed(1)},el${s.a.el.toFixed(1)}) b(d${s.b.dist.toFixed(2)},az${s.b.az.toFixed(1)},el${s.b.el.toFixed(1)})`);
  for (let f = 850; f <= 881; f++) {
    const rel = f - shot.from;
    const view = shotView(shot, plan, rel, nb(shot), na(shot));
    const beans = plan.beans(view, rel);
    const project = projector(view);
    const q = resolvePart(loc, tl.objects ?? {}, "part:guest-head", f / 30);
    const pts = subjectCorners(q).map(project);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const extent = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    console.log(`   f${f} knocker=${beans[0]} head=${extent.toFixed(0)}px camFrom=(${view.from.map((n) => n.toFixed(1)).join(",")})`);
  }
}
