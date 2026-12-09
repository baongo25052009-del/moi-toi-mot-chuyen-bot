// Matrix probe for shot 10 #12: find a camera variant where the guest head is
// >=120px for EVERY frame f831..f855, curtain/arm centres stay in frame during
// their animation windows, and the knocker's head is in frame after he walks (f858+).
// Usage: npx tsx scripts/qa/probe-s10-matrix.ts <timeline.json>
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

type V = { label: string; framing: string; focus?: string; camera?: string; setups?: number[]; kz?: number };
const variants: V[] = [
  { label: "1 close/none/drift/[0]", framing: "close", camera: "drift", setups: [0] },
  { label: "2 extreme/none/drift/[0]", framing: "extreme", camera: "drift", setups: [0] },
  { label: "3 close/none/static/[0]", framing: "close", camera: "static", setups: [0] },
  { label: "4 extreme/none/static/[0]", framing: "extreme", camera: "static", setups: [0] },
  { label: "5 medium/head/static/[0,78]", framing: "medium", focus: "part:guest-head", camera: "static", setups: [0, 78] },
  { label: "6 full/head/static/[0,78]", framing: "full", focus: "part:guest-head", camera: "static", setups: [0, 78] },
  { label: "7 medium/head/drift/[0,78]", framing: "medium", focus: "part:guest-head", camera: "drift", setups: [0, 78] },
  { label: "8 close/head/static/[0,78]", framing: "close", focus: "part:guest-head", camera: "static", setups: [0, 78] },
  { label: "9 medium/none/drift/[0] kz=0.2", framing: "medium", camera: "drift", setups: [0], kz: 0.2 },
  { label: "10 close/none/drift/[0] kz=0.2", framing: "close", camera: "drift", setups: [0], kz: 0.2 },
  { label: "11 medium/none/drift/[0] kz=0.0", framing: "medium", camera: "drift", setups: [0], kz: 0.0 },
  { label: "12 close/none/drift/[0] kz=0.0", framing: "close", camera: "drift", setups: [0], kz: 0.0 },
  { label: "13 medium/head/static/[0] kz=0.0", framing: "medium", focus: "part:guest-head", camera: "static", setups: [0], kz: 0.0 },
  { label: "14 full/none/pushIn/[0]", framing: "full", camera: "pushIn", setups: [0] },
  { label: "15 medium/head/static/[0]", framing: "medium", focus: "part:guest-head", camera: "static", setups: [0] },
  { label: "16 full/head/static/[0]", framing: "full", focus: "part:guest-head", camera: "static", setups: [0] },
];

for (const v of variants) {
  const shot = JSON.parse(JSON.stringify(base)) as typeof base;
  (shot as { framing: string }).framing = v.framing;
  if (v.focus) (shot as { focus?: string }).focus = v.focus;
  if (v.camera) (shot as { camera: string }).camera = v.camera;
  (shot as { setups?: number[] }).setups = v.setups;
  if (v.kz !== undefined) (shot as { actors: { z: number }[] }).actors[0].z = v.kz;
  const plan = planShot(shot, loc, tl.objects ?? {}, tl.story.cast);
  const setupStr = plan.setups.map((s) => `${s.from}-${s.to}:${s.framing}/sz${s.size.toFixed(2)}/d${s.a.dist.toFixed(2)}->${s.b.dist.toFixed(2)}/az${s.a.az.toFixed(0)}->${s.b.az.toFixed(0)}`).join(" | ");
  // head extent over f831..f855 (wave window)
  let minHead = Infinity, headOut = 0, worstF = 0;
  for (let f = 831; f <= 855; f++) {
    const rel = f - shot.from, t = f / 30;
    const view = shotView(shot, plan, rel, nb(shot), na(shot));
    const project = projector(view);
    const q = resolvePart(loc, tl.objects ?? {}, "part:guest-head", t);
    const pts = subjectCorners(q).map(project);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const extent = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const out = pts.some((p) => p.x < 0 || p.x > 1080 || p.y < 0 || p.y > 1920 || p.depth <= 0.2);
    if (out) headOut++;
    if (extent < minHead) { minHead = extent; worstF = f; }
  }
  // curtain centre visible f799..f828, arm centre visible f831..f855
  let curOut = 0, armOut = 0;
  for (let f = 799; f <= 828; f++) {
    const view = shotView(shot, plan, f - shot.from, nb(shot), na(shot));
    const c = projector(view)(surfaceOf(resolvePart(loc, tl.objects ?? {}, "part:guest-curtain", f / 30)).center);
    if (c.depth <= 0.2 || c.x < 0 || c.x > 1080 || c.y < 0 || c.y > 1920) curOut++;
  }
  for (let f = 831; f <= 855; f++) {
    const view = shotView(shot, plan, f - shot.from, nb(shot), na(shot));
    const a = projector(view)(surfaceOf(resolvePart(loc, tl.objects ?? {}, "part:guest-arm", f / 30)).center);
    if (a.depth <= 0.2 || a.x < 0 || a.x > 1080 || a.y < 0 || a.y > 1920) armOut++;
  }
  // knocker bean state after walk f858..f881
  let knockOut = 0;
  for (const f of [858, 865, 870, 881]) {
    const view = shotView(shot, plan, f - shot.from, nb(shot), na(shot));
    const beans = plan.beans(view, f - shot.from);
    if (beans[0] !== "in") knockOut++;
  }
  const ok = minHead >= 120 && headOut === 0 && curOut === 0 && armOut === 0 && knockOut === 0;
  console.log(`${ok ? "PASS " : "fail "}${v.label} lit=${plan.lit} | ${setupStr}`);
  console.log(`      headMin=${minHead.toFixed(1)}px @f${worstF} headOut=${headOut}/25 curOut=${curOut}/30 armOut=${armOut}/25 knockOut=${knockOut}/4`);
}
