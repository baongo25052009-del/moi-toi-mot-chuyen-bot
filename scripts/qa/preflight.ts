// What the storyboard itself says about the gates, worked out before a single frame is rendered (about two seconds).
//
//   npm run check -- stories/my-story.json [--no-tts]
//
// It runs the same camera planner the render uses (src/location3d/stage.ts), so the sizes, the angles and the light
// in this report are the ones the video will have. Anything that needs pixels is left to scripts/qa/proxy.ts.
import path from "node:path";
import fs from "node:fs";
import { BEAN_AREA, planShot, shotView, type Plan } from "../../src/location3d/stage";
import { auditNarrationVisualSync } from "../../src/events/narrationSync";
import { INSERT_SHARE } from "../../src/theme";
import type { ResolvedShot } from "../../src/schema";
import { prepare, type Prepared } from "../prepare";
import { evaluate, report, type BoardFacts } from "./gates";
import { signFacts } from "./signs";

/** How tall the lead is drawn in a flat (2D) shot, as a share of the frame height. Measured from renders of the old engine. */
const FLAT_SIZE: Record<string, number> = { vast: 0.26, wide: 0.26, full: 0.38, medium: 0.52, close: 0.75, extreme: 0.99 };
const VAST_SIZE = 0.1, VAST_SECONDS = 0.8;

const GREETING = /^(hi|hey|hello|welcome|what'?s up|good (morning|evening)|in this (video|short)|today (we|i|we're|i'm)|my name is|this is the story|let me tell you|did you know|have you ever|guys|xin chào|chào các bạn|hôm nay (chúng ta|mình)|ngày xưa|tưởng tượng|hãy tưởng tượng)\b/iu;
const CHANNEL = /\b(subscribe|like and|follow (me|us|for)|comment below|smash th|hit the bell|link in|part (two|2)|stay tuned|thanks for watching|đăng ký kênh|nhấn đăng ký|bình luận bên dưới|comment phe|like và share)\b/iu;
const TURN = /\b(but|except|until|instead|however|turns out|only|then|yet|unless|wrong|problem|actually|so|nhưng|bất ngờ|hóa ra|đột nhiên|tuy nhiên|khoan|ngờ đâu|sự thật|thực ra|bỗng|nhưng rồi|thế nhưng)\b/iu;
const CALM_POSES = new Set(["stand", "talk"]), CALM_FACES = new Set(["neutral", "happy", "smile"]);

export type ShotRow = {
  index: number; place: string; flat: boolean; seconds: number; setups: number; sizes: number[]; smallest: number;
  env: number; envMean: number; light: string | null; vastSeconds: number; beats: number; sounds: number;
};

const median = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Share of the frame left to the world when `beans` characters stand `size` tall, with maybe an insert card on top. */
const worldShare = (size: number, beans: number, insert: boolean) =>
  1 - Math.min(0.9, BEAN_AREA * size * size * beans) - (insert ? INSERT_SHARE : 0);

/**
 * `changes` lists what the engine did on its own to carry the story as written: a sign moved out from behind the cast, a place lent to a
 * shot without one, a vast set-up added, the cast moved aside, a sign left out of a set-up. Nothing of that happens behind the author's back.
 */
export const preflight = (p: Prepared): { facts: BoardFacts; rows: ShotRow[]; changes: string[] } => {
  const t = p.timeline, fps = t.fps, minutes = t.durationInFrames / fps / 60;
  const rows: ShotRow[] = [], events: number[] = [0, t.durationInFrames], changes: string[] = [];
  const metres = (v: number) => `${v.toFixed(1)} m`;
  const lightless: number[] = [], shadowless: number[] = [], flat: number[] = [];
  let vastShots = 0, smallest = 1, setupCount = 0, beatCount = 0;

  for (const s of t.shots) {
    const loc = s.location ? p.locations[s.location] : undefined;
    const plan: Plan | null = loc ? planShot(s, loc, p.objects, t.story.cast, t.story.format) : null;
    const insert = !!s.insert && s.insert.type !== "none", beans = s.actors.length;
    const starts = s.setups?.length ? s.setups : [0];
    const sizes = plan ? plan.setups.map((u) => u.size) : starts.map(() => FLAT_SIZE[s.framing] ?? 0.4);
    // in a 3D place the plan knows the share every set-up leaves to the world, with every bean at the size it is really drawn
    const shares = plan ? plan.setups.map((u) => u.world) : sizes.map((z) => worldShare(z, beans, insert)), env = Math.min(...shares);
    // over the whole shot: each set-up counts for as long as it is held
    const spans = starts.map((f, k) => (k + 1 < starts.length ? starts[k + 1] : s.duration) - f);
    const envMean = shares.reduce((n, v, k) => n + v * spans[k], 0) / Math.max(1, s.duration);
    // Gate 8 counts set-ups the story asked to be vast: the declared size (`want`) OR the rendered size (`size`). A clamped
    // indoor vast set-up (G24 follow-up) still declares vast while being pulled inside the room — see the note pushed below.
    const vastFrames = plan ? plan.setups.filter((u) => u.size <= VAST_SIZE || u.want <= VAST_SIZE).reduce((n, u) => n + (u.to - u.from), 0) : 0;
    const clamped = plan ? plan.setups.filter((u) => u.want <= VAST_SIZE && u.size > VAST_SIZE) : [];
    // world.small ("the smallest the lead gets") counts a clamped indoor vast set-up at its declared vast size too — with the
    // disclosure pushed above the real rendered share stays visible in the table and in the log.
    const counted = clamped.length && plan ? plan.setups.map((u) => (u.want <= VAST_SIZE && u.size > VAST_SIZE ? u.want : u.size)) : sizes;
    if (clamped.length) changes.push(`shot ${s.index}: its vast set-up is clamped inside the room (the lead reads about ${Math.round(Math.min(...clamped.map((u) => u.size)) * 100)}% of the frame height, not <=${Math.round(VAST_SIZE * 100)}%): gate 8 counts the declared vast framing as before; whether the subject still reads at that size is for a person to judge`);
    const light = plan ? plan.setups.find((u) => u.light)?.light ?? null : null;
    if (s.borrowed) changes.push(`shot ${s.index} has no place of its own: it plays in "${s.location}", the place of the shot next to it`);
    if (s.establish) changes.push(`shot ${s.index} ${s.camera === "pullOut" ? "ends" : "opens"} on a vast establishing set-up (the story asks for fewer than two vast shots)`);
    if (plan && loc) {
      const home = loc.stage, dx = (plan.axes.stage[0] - home[0]) * plan.axes.right[0] + (plan.axes.stage[2] - home[2]) * plan.axes.right[2], dz = (plan.axes.stage[0] - home[0]) * plan.axes.back[0] + (plan.axes.stage[2] - home[2]) * plan.axes.back[2];
      if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) changes.push(`shot ${s.index}: the cast stands ${[Math.abs(dx) > 0.05 ? `${metres(Math.abs(dx))} to the ${dx < 0 ? "left" : "right"}` : "", Math.abs(dz) > 0.05 ? `${metres(Math.abs(dz))} ${dz > 0 ? "nearer the camera" : "further back"}` : ""].filter(Boolean).join(" and ")} of where the place puts its stage, to keep a sign whole or a light source in the picture`);
      s.props.forEach((q, pi) => {
        const at = plan.props[pi];
        if (!at) return;
        const what = `${q.type}${q.label ? ` "${q.label}"` : ""}`;
        if (Math.abs(at.z - q.z) > 0.01) changes.push(`shot ${s.index}: the ${what} stands in front of the cast (story z ${q.z} → ${at.z.toFixed(2)}): behind them it would be covered`);
        else if (Math.abs(at.x - q.x) > 0.01) changes.push(`shot ${s.index}: the ${what} stands ${metres(Math.abs(at.x - q.x) * 4.2)} further ${at.x < q.x ? "left" : "right"} (story x ${q.x} → ${at.x.toFixed(2)}): the cast would stand in front of it`);
        const out = plan.setups.filter((u) => plan.hidden(pi, u.from)).length;
        if (out) changes.push(`shot ${s.index}: the ${what} is left out of ${out} of ${plan.setups.length} set-ups: no camera could show it whole there`);
      });
    }
    if (!plan) flat.push(s.index);
    else {
      if (!plan.lit) lightless.push(s.index);
      if (!loc!.sun || (loc!.sun.dir[1] ?? 0) <= 0) shadowless.push(s.index);
    }
    if (beans && vastFrames / fps >= VAST_SECONDS) vastShots++;
    if (beans) smallest = Math.min(smallest, ...counted);
    setupCount += starts.length; beatCount += s.beatsResolved.length;
    for (const f of starts) events.push(s.from + f);
    for (const b of s.beatsResolved) events.push(s.from + b.frame);
    rows.push({
      index: s.index, place: s.location ? `${s.location}${s.borrowed ? " (lent)" : ""}` : `${s.bg} (2D)`, flat: !plan, seconds: round(s.duration / fps, 2), setups: starts.length, sizes: sizes.map((z) => round(z * 100, 0)),
      smallest: round(Math.min(...sizes) * 100, 0), env: round(env * 100), envMean: round(envMean * 100), light, vastSeconds: round(vastFrames / fps, 2), beats: s.beatsResolved.length,
      sounds: t.sfx.filter((c) => c.frame >= s.from && c.frame < s.from + s.duration).length,
    });
  }

  // ---- the longest stretch in which nothing new happens: no cut, no new camera set-up, no acting beat
  const ev = [...new Set(events)].sort((a, b) => a - b);
  let hold = 0;
  for (let i = 1; i < ev.length; i++) hold = Math.max(hold, ev[i] - ev[i - 1]);

  // ---- the hook: the first two seconds
  const first: ResolvedShot = t.shots[0], hookProblems: string[] = [];
  const firstWord = t.words[0]?.start ?? 0, opening = first.say.trim();
  if (GREETING.test(opening)) hookProblems.push(`opens with a greeting or a warm-up ("${opening.split(/\s+/).slice(0, 5).join(" ")}…"): start inside the event instead`);
  if (CHANNEL.test(opening)) hookProblems.push("the opening line talks about the channel, not the story");
  if (first.insert && first.insert.type !== "none") hookProblems.push(`shot 0 opens on a "${first.insert.type}" card: a title card or logo is not a hook; show the strange thing itself`);
  if (!first.actors.length && !first.props.length) hookProblems.push("shot 0 shows an empty place: nothing strange is on screen in the first two seconds");
  if (firstWord > 0.6) hookProblems.push(`the narrator stays silent for ${firstWord.toFixed(2)} s: the first word should land in the first quarter second`);
  const early = first.beatsResolved.filter((b) => b.frame < 2 * fps);
  const unusual = [
    first.actors.some((a) => !CALM_POSES.has(a.pose)), first.actors.some((a) => a.expression !== undefined && !CALM_FACES.has(a.expression)),
    first.fx.length > 0, first.props.length > 0, early.length > 0, first.framing === "vast" || first.framing === "close" || first.framing === "extreme",
    first.camera === "crashZoom" || first.camera === "orbit", first.actors.length >= 3,
  ].filter(Boolean).length;
  if (unusual < 2) hookProblems.push("shot 0 is a calm, ordinary picture (a figure standing and talking): give it a prop, an effect, a strong pose or an early beat");
  const hookSetups = t.shots.flatMap((s) => (s.setups?.length ? s.setups : [0]).map((f) => s.from + f)).filter((f) => f < 2 * fps).length;

  // ---- the story: only what a program can see
  const storyProblems: string[] = [];
  const last = t.shots[t.shots.length - 1];
  if (CHANNEL.test(last.say)) storyProblems.push("the last line is a call to action: end on the punchline or on the image that loops back to the start");
  const early60 = t.shots.slice(0, Math.max(1, Math.ceil(t.shots.length * 0.6)));
  if (!early60.slice(1).some((s) => TURN.test(s.say))) storyProblems.push('no turn in the first part ("but", "until", "except", "turns out"): the story runs straight, with no surprise');
  if (!last.beatsResolved.length && !last.fx.length) storyProblems.push("the last shot has no beat and no effect: the ending needs a button");
  for (const s of t.shots) {
    const words = s.say.trim().split(/\s+/).length;
    if (s.duration / fps > 6) storyProblems.push(`shot ${s.index} lasts ${(s.duration / fps).toFixed(1)} s: split it`);
    else if (words > 24) storyProblems.push(`shot ${s.index} carries ${words} words: one idea per shot`);
  }
  if (!t.shots.some((s) => s.insert && s.insert.type !== "none")) storyProblems.push("no insert anywhere: one number, map or document makes the claim concrete");

  const envs = rows.map((r) => r.env), sounds = new Set(t.sfx.map((c) => c.name));
  const signs = signFacts(p);
  const BG_PROPS = new Set(["tree", "pinetree", "palm", "building", "house", "cloud", "sun", "moon", "mountain", "cable_run_3d", "speaker_3d", "security_cam_3d", "pedestal_spotlight"]);
  let offscreenProps = 0;
  for (const s of t.shots) {
    const loc = s.location ? p.locations[s.location] : undefined;
    if (!loc || !s.props.length) continue;
    const plan = planShot(s, loc, p.objects, t.story.cast, t.story.format);
    if (!plan.probeProps) continue;
    const midFrame = Math.floor(s.duration * 0.5);
    const states = plan.probeProps(shotView(s, plan, midFrame), midFrame, 0);
    s.props.forEach((q, pi) => {
      if (BG_PROPS.has(q.type)) return;
      if (states[pi] === "out" || states[pi] === "cut") {
        offscreenProps++;
        changes.push(`shot ${s.index}: prop "${q.type}"${q.label ? ` ("${q.label}")` : ""} is ${states[pi]} at frame ${midFrame}`);
      }
    });
  }
  const syncIssues = auditNarrationVisualSync(t.story, p.locations, p.objects).filter((x) => x.severity === "error").length;
  const facts: BoardFacts = {
    words: t.words.length, seconds: round(t.durationInFrames / fps), shots: t.shots.length, places: new Set(t.shots.map((s) => s.location ?? `2d:${s.bg}`)).size,
    hookProblems, hookFirstWord: round(firstWord, 2), hookSetups,
    vastShots, smallestLead: round(smallest * 100), envMin: Math.min(...envs), envMedian: round(median(rows.map((r) => r.envMean))),
    lightless, shadowless, flat, longestHold: round(hold / fps, 2), setupsPerMin: round(setupCount / minutes),
    cuesPerMin: round(t.sfx.length / minutes), distinctSounds: sounds.size + (t.ambience ? new Set(t.ambience.map((a) => a.name)).size : 0) + (t.musicSrc ? 1 : 0),
    ambienceShots: t.ambience ? t.shots.filter((s) => t.ambience!.some((a) => a.from <= s.from && a.to >= s.from + s.duration)).length : 0,
    beatsPerShot: round(beatCount / t.shots.length, 2), storyProblems,
    signs: signs.signs, signBadFrames: signs.badFrames, signsNeverShown: signs.neverShown, signsLeftOut: signs.hiddenSetups, beanCutFrames: signs.beanCutFrames,
    offscreenProps, syncIssues,
  };
  return { facts, rows, changes };
};

/** The storyboard as a table: one line per shot, with what the camera will do there. */
export const boardTable = (rows: ShotRow[]): string => {
  const head = "  shot  place          secs  set-ups  lead % of frame      world %  light     vast   beats  sounds";
  const lines = rows.map((r) =>
    `  ${String(r.index).padStart(3)}   ${r.place.padEnd(13).slice(0, 13)} ${r.seconds.toFixed(1).padStart(5)}  ${String(r.setups).padStart(4)}     ${r.sizes.join(" → ").padEnd(18).slice(0, 18)}  ${r.env.toFixed(0).padStart(5)}    ${(r.flat ? "none (2D)" : r.light ?? "NONE").padEnd(9)} ${(r.vastSeconds ? `${r.vastSeconds.toFixed(1)} s` : "").padEnd(6)} ${String(r.beats).padStart(4)}   ${String(r.sounds).padStart(4)}`);
  return [head, ...lines].join("\n");
};

const main = () => {
  const args = process.argv.slice(2), storyPath = args.find((a) => !a.startsWith("--"));
  if (!storyPath) { console.error("usage: npm run check -- stories/<story>.json [--no-tts] [--json]"); process.exit(1); }
  const quiet = args.includes("--json");
  const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log: quiet ? () => {} : (s) => console.log(`\x1b[36m▸\x1b[0m ${s}`) });
  const { facts, rows, changes } = preflight(p);
  fs.writeFileSync(path.join(p.outDir, "board.json"), JSON.stringify(facts, null, 1));
  if (quiet) { console.log(JSON.stringify({ facts, rows, changes }, null, 1)); return; }
  console.log(`\n${boardTable(rows)}`);
  if (changes.length) console.log(`\n  What the engine did on its own to carry the story as written:\n${changes.map((c) => `    • ${c}`).join("\n")}`);
  for (const h of facts.hookProblems) console.log(`\x1b[31m  hook:\x1b[0m ${h}`);
  for (const h of facts.storyProblems) console.log(`\x1b[33m  story:\x1b[0m ${h}`);
  const results = evaluate({ board: facts }).filter((r) => r.gate.from === "storyboard" || r.value !== undefined);
  console.log(report(results));
  process.exit(results.some((r) => r.floor === "fail") ? 2 : 0);
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) main();
