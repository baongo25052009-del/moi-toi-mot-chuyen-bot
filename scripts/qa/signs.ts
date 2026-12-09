// Checks every sign and every bean of a story in every frame, with the same camera the render uses (no pixels needed, seconds).
//
//   npx tsx scripts/qa/signs.ts stories/my-story.json [--no-tts] [--all]
//
// A sign is lettering the viewer must be able to read: a 3D sign of the location, a sign prop, a labelled board.
// In every frame it must be either not in the picture at all, or whole, inside the safe zone (the central 860 x 1200,
// clear of the right 200 px and the bottom 420 px) and with no bean, prop or card in front of it. See QUALITY_GATES.md.
//
// A bean is in the picture or out of it too: in a held picture the edge of the frame never runs through a head or a trunk.
// (While the camera travels between two pictures, and while a bean walks in or out, the edge may cut it.)
import path from "node:path";
import { badSign, planShot, shotView, travelling, type Plan, type SignState } from "../../src/location3d/stage";
import type { ResolvedShot } from "../../src/schema";
import { prepare, type Prepared } from "../prepare";

export type SignRow = { shot: number; text: string; own: boolean; frames: number; safe: number; out: number; cut: number; unsafe: number; covered: number; firstBad: number | null };
export type BeanRow = { shot: number; id: string; frames: number; cut: number; firstCut: number | null };
export type SignFacts = {
  rows: SignRow[];
  /** beans that the frame edge cuts in a held picture, by shot and bean */
  beans: BeanRow[];
  /** held frames of the whole video in which the edge of the frame runs through the head or the trunk of a bean */
  beanCutFrames: number;
  /** signs of the story that are left out of a set-up because no camera could show them whole there (the last resort) */
  hiddenSetups: number;
  /** frames of the whole video in which at least one sign is cut by the frame edge, outside the safe zone, or covered */
  badFrames: number;
  /** signs the story itself put up (props) that are never once whole, safe and uncovered in their shot */
  neverShown: number;
  /** signs in the story (counted once per shot they appear in) */
  signs: number;
};

export const signFacts = (p: Prepared): SignFacts => {
  const shots = p.timeline.shots, rows: SignRow[] = [], beans: BeanRow[] = [];
  let beanCutFrames = 0, hiddenSetups = 0;
  const planOf = (s: ResolvedShot | undefined): Plan | null => (s?.location && p.locations[s.location] ? planShot(s, p.locations[s.location], p.objects, p.timeline.story.cast, p.timeline.story.format) : null);
  let badFrames = 0;
  for (const s of shots) {
    const plan = planOf(s);
    if (!plan) continue;
    const before = shots[s.index - 1], after = shots[s.index + 1];
    const nb = before && { plan: planOf(before), samePlace: before.location === s.location, duration: before.duration, shot: before };
    const na = after && { plan: planOf(after), samePlace: after.location === s.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after };
    const mine: SignRow[] = plan.signTexts.map((text, i) => ({ shot: s.index, text, own: plan.signOwn[i], frames: s.duration, safe: 0, out: 0, cut: 0, unsafe: 0, covered: 0, firstBad: null }));
    const cast: BeanRow[] = s.actors.map((a) => ({ shot: s.index, id: a.id, frames: s.duration, cut: 0, firstCut: null }));
    for (let f = 0; f < s.duration; f++) {
      const view = shotView(s, plan, f, nb, na);
      const states: SignState[] = plan.probe(view, f);
      states.forEach((st, i) => { mine[i][st]++; if (badSign(st) && mine[i].firstBad === null) mine[i].firstBad = s.from + f; });
      if (states.some(badSign)) badFrames++;
      if (!travelling(s, plan, f, nb, na)) {
        const bs = plan.beans(view, f);
        bs.forEach((b, i) => { if (b === "cut") { cast[i].cut++; if (cast[i].firstCut === null) cast[i].firstCut = s.from + f; } });
        if (bs.includes("cut")) beanCutFrames++;
      }
    }
    for (const u of plan.setups) s.props.forEach((_, pi) => { if (plan.hidden(pi, u.from)) hiddenSetups++; });
    rows.push(...mine); beans.push(...cast.filter((b) => b.cut > 0));
  }
  return { rows, beans, beanCutFrames, hiddenSetups, badFrames, neverShown: rows.filter((r) => r.own && r.safe === 0).length, signs: rows.length };
};

if (path.resolve(process.argv[1] ?? "") === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2), story = args.find((a) => !a.startsWith("--"));
  if (!story) { console.error("usage: npx tsx scripts/qa/signs.ts stories/<story>.json [--no-tts] [--all]"); process.exit(1); }
  const p = prepare(path.resolve(story), { tts: !args.includes("--no-tts"), log: () => {} });
  const facts = signFacts(p);
  console.log("  shot  sign                      from    frames   safe    out    cut  unsafe covered  first bad frame");
  for (const r of facts.rows) if (args.includes("--all") || r.cut + r.unsafe + r.covered > 0 || r.own)
    console.log(`  ${String(r.shot).padStart(4)}  ${r.text.replace("|", " ").slice(0, 24).padEnd(24)}  ${r.own ? "story" : "place"} ${String(r.frames).padStart(6)} ${String(r.safe).padStart(6)} ${String(r.out).padStart(6)} ${String(r.cut).padStart(6)} ${String(r.unsafe).padStart(7)} ${String(r.covered).padStart(7)}  ${r.firstBad ?? ""}`);
  console.log(`\n${facts.signs} sign appearance(s). Frames with a spoiled sign: ${facts.badFrames}. Signs of the story never shown whole: ${facts.neverShown}. Set-ups that leave a sign of the story out: ${facts.hiddenSetups}.`);
  for (const b of facts.beans) console.log(`  shot ${String(b.shot).padStart(2)}  bean ${b.id.padEnd(12)} cut by the frame edge in ${b.cut} of ${b.frames} frames, first at frame ${b.firstCut}`);
  console.log(`Held frames with a bean cut by the frame edge: ${facts.beanCutFrames}.`);
  process.exit(facts.badFrames || facts.beanCutFrames ? 2 : 0);
}
