// The quality gates. One table, used by the gate checker, by `npm run make`, and printed into QUALITY_GATES.md.
//
// FLOOR   = the level of the reference channel (Ricks Clips). A video that misses one floor is not published.
// STRETCH = above the reference channel. The aim of every video. Missing one is reported, and fails the run only with --strict.
// "ricks" = what the nine reference shorts in references/ measured with this same code (min .. max, median).
import type { AudioMetrics, VideoMetrics } from "./metrics";

/** What the storyboard itself says, before anything is rendered. Filled in by scripts/qa/preflight.ts. */
export type BoardFacts = {
  words: number; seconds: number; shots: number; places: number;
  hookProblems: string[]; // empty = the opening passes every hook rule a program can check
  hookFirstWord: number; // seconds until the narrator's first word
  hookSetups: number; // camera set-ups inside the first two seconds
  vastShots: number; // shots that hold the lead at 10% of the frame height or less for 0.8 s or more
  smallestLead: number; // the smallest the lead ever is, in % of the frame height
  envMin: number; envMedian: number; // % of the frame that is world, predicted from the layout
  lightless: number[]; // shots where no light source lands inside the frame
  shadowless: number[]; // shots whose sun cannot throw a shadow where the camera looks
  flat: number[]; // shots with no 3D location (no real light, no real shadow)
  longestHold: number; // longest time, in seconds, without a new set-up, beat or cut
  setupsPerMin: number;
  cuesPerMin: number; distinctSounds: number; ambienceShots: number; // sound design
  beatsPerShot: number;
  storyProblems: string[]; // structure lints: missing turn, call to action at the end, ...
  /** Signs: lettering in the picture that must be readable (see scripts/qa/signs.ts). */
  signs: number; // sign appearances (a sign counts once per shot it stands in)
  signBadFrames: number; // frames in which a sign is cut by the frame edge, outside the safe zone, or covered
  signsNeverShown: number; // signs of the story that are not once whole and uncovered in their shot
  signsLeftOut: number; // set-ups that leave a sign of the story out of the picture, because no camera could show it whole there
  beanCutFrames: number; // held frames in which the edge of the frame runs through the head or the trunk of a bean
  offscreenProps?: number; // v32: focal story props cropped or off-screen in their shot's primary setup
  syncIssues?: number; // v32: 1:1 narration-to-visual semantic mismatches detected pre-render
};

/** What low-resolution test renders measured before the real render. Filled in by scripts/qa/proxy.ts. */
export type ProxyFacts = {
  perSecond: number[]; medianChange: number; p10Change: number; minChange: number; deadSeconds: number[];
  envMin: number; envMedian: number; envWorstShot: number;
  lightless: number[]; shadowless: number[]; shadowMedian: number; lightMedian: number;
};

export type Facts = { video?: VideoMetrics; audio?: AudioMetrics; board?: BoardFacts; proxy?: ProxyFacts };

type Op = ">=" | "<=" | "==" | "+-";
type Bound = [Op, number, number?]; // "+-" is [op, centre, tolerance]
export type Gate = {
  id: string;
  group: "Motion" | "Picture" | "Sound" | "World" | "Light" | "Hook" | "Story";
  name: string;
  unit: string;
  from: "mp4" | "storyboard" | "proxy";
  value: (f: Facts) => number | undefined;
  floor?: Bound;
  stretch?: Bound;
  ricks?: string;
  /** What a program cannot judge here, so a person has to. */
  human?: string;
};

const first = <T,>(...v: (T | undefined)[]) => v.find((x) => x !== undefined);

export const GATES: Gate[] = [
  // ------------------------------------------------------------------ motion
  { id: "motion.median", group: "Motion", name: "Median per-second image change", unit: "%", from: "mp4",
    value: (f) => first(f.video?.medianChange, f.proxy?.medianChange), floor: [">=", 10], stretch: [">=", 17], ricks: "13.5 .. 19.3, median 16.5" },
  { id: "motion.dead", group: "Motion", name: "Seconds below 1% change", unit: "s", from: "mp4",
    value: (f) => first(f.video?.deadSeconds.length, f.proxy?.deadSeconds.length), floor: ["==", 0], ricks: "0" },
  { id: "motion.window", group: "Motion", name: "One-second windows below 1%, starting on any sixth of a second", unit: "", from: "mp4",
    value: (f) => f.video?.deadWindows, floor: ["==", 0], ricks: "0" },
  { id: "motion.min", group: "Motion", name: "Quietest second", unit: "%", from: "mp4",
    value: (f) => first(f.video?.minChange, f.proxy?.minChange), stretch: [">=", 4], ricks: "2.3 .. 4.7, median 3.9" },
  { id: "motion.p10", group: "Motion", name: "10th-percentile second", unit: "%", from: "mp4",
    value: (f) => first(f.video?.p10Change, f.proxy?.p10Change), stretch: [">=", 9], ricks: "6.6 .. 10.7, median 8.6" },
  { id: "motion.flow", group: "Motion", name: "Median frame-to-frame change between cuts", unit: "%", from: "mp4",
    value: (f) => f.video?.flowMedian, stretch: [">=", 2.7], ricks: "1.8 .. 3.4, median 2.6" },
  { id: "motion.still", group: "Motion", name: "Frozen frames", unit: "%", from: "mp4",
    value: (f) => f.video?.stillPct, stretch: ["<=", 1], ricks: "0.3 .. 6.8, median 1.3" },
  { id: "motion.hold", group: "Motion", name: "Longest time without a new set-up, beat or cut", unit: "s", from: "storyboard",
    value: (f) => f.board?.longestHold, stretch: ["<=", 2.5] },

  // ------------------------------------------------------------------ picture: sharp, and readable where there is something to read
  { id: "picture.sharp", group: "Picture", name: "Blurred frames (less than half as sharp as the frames before and after)", unit: "", from: "mp4",
    value: (f) => f.video?.softFrames, floor: ["==", 0], ricks: "0 .. 15, median 2 on 19 animated videos, with the first version of this measure, which counted white flashes too",
    human: "that every transition is sharp when stepped through frame by frame: the measure finds a blurred run, a single slightly soft frame can slip past it" },
  { id: "picture.signs", group: "Picture", name: "Frames with a sign cut by the frame edge, outside the safe zone or covered", unit: "", from: "storyboard",
    value: (f) => f.board?.signBadFrames, floor: ["==", 0],
    human: "that every sign can actually be read at the size it is shown: the check knows where a sign is, not how legible it is" },
  { id: "picture.signsShown", group: "Picture", name: "Signs of the story never shown whole in their shot", unit: "", from: "storyboard",
    value: (f) => f.board?.signsNeverShown, stretch: ["==", 0] },
  { id: "picture.signsLeftOut", group: "Picture", name: "Set-ups that leave a sign of the story out (no camera could show it whole)", unit: "", from: "storyboard",
    value: (f) => f.board?.signsLeftOut, stretch: ["==", 0] },
  { id: "picture.beans", group: "Picture", name: "Held frames with a bean cut by the frame edge (head or trunk)", unit: "", from: "storyboard",
    value: (f) => f.board?.beanCutFrames, floor: ["==", 0],
    human: "that no bean looks cut off in a held picture: the check uses boxes (head and trunk; the whole reach of the pose), not the drawing itself" },

  // ------------------------------------------------------------------ sound
  { id: "sound.lufs", group: "Sound", name: "Integrated loudness", unit: "LUFS", from: "mp4",
    value: (f) => f.audio?.integrated, floor: ["+-", -14, 0.4], stretch: ["+-", -14, 0.2], ricks: "-14.2 .. -14.0" },
  { id: "sound.peak", group: "Sound", name: "True peak", unit: "dBTP", from: "mp4",
    value: (f) => f.audio?.truePeak, floor: ["<=", -1.5], stretch: ["<=", -2], ricks: "-2.4 .. -1.9" },
  { id: "sound.lra", group: "Sound", name: "Loudness range (LRA)", unit: "LU", from: "mp4",
    value: (f) => f.audio?.range, floor: [">=", 4.0], stretch: [">=", 4.5], ricks: "4.0 .. 11.0 LU (cinematic dynamic range)" },
  { id: "sound.bed", group: "Sound", name: "Bed under the voice (5th-percentile momentary loudness)", unit: "LUFS", from: "mp4",
    value: (f) => f.audio?.momentaryP5, stretch: [">=", -18], ricks: "-18.6 .. -17.5, median -18.2" },
  { id: "sound.air", group: "Sound", name: "Quietest moment (no dead air)", unit: "LUFS", from: "mp4",
    value: (f) => f.audio?.momentaryMin, stretch: [">=", -22], ricks: "-27.9 .. -22.4, median -24.3" },
  { id: "sound.width", group: "Sound", name: "Stereo width (side over mid)", unit: "dB", from: "mp4",
    value: (f) => f.audio?.stereoWidth, stretch: [">=", -22], ricks: "-32.2 .. -22.7, median -27.9" },
  { id: "sound.cues", group: "Sound", name: "Sound cues per minute", unit: "/min", from: "storyboard",
    value: (f) => f.board?.cuesPerMin, stretch: [">=", 45], human: "that each sound fits what is on screen" },
  { id: "sound.palette", group: "Sound", name: "Different sounds used", unit: "", from: "storyboard",
    value: (f) => f.board?.distinctSounds, stretch: [">=", 14] },

  // ------------------------------------------------------------------ world
  { id: "world.env", group: "World", name: "World share of the frame, emptiest moment of the emptiest shot", unit: "%", from: "proxy",
    value: (f) => first(f.proxy?.envMin, f.board?.envMin), floor: [">=", 70], stretch: [">=", 75] },
  { id: "world.envMedian", group: "World", name: "World share of the frame, median shot (average over the shot)", unit: "%", from: "proxy",
    value: (f) => first(f.proxy?.envMedian, f.board?.envMedian), stretch: [">=", 85] },
  { id: "world.vast", group: "World", name: "Shots with the lead small inside a vast world", unit: "", from: "storyboard",
    value: (f) => f.board?.vastShots, floor: [">=", 1], stretch: [">=", 2], human: "that the world in that shot reads as vast, not just far away" },
  { id: "world.small", group: "World", name: "Smallest the lead gets, of the frame height", unit: "%", from: "storyboard",
    value: (f) => f.board?.smallestLead, floor: ["<=", 10], stretch: ["<=", 6] },
  { id: "world.places", group: "World", name: "Different places", unit: "", from: "storyboard",
    value: (f) => f.board?.places, stretch: [">=", 3] },
  { id: "world.detail", group: "World", name: "Picture detail", unit: "%", from: "mp4",
    value: (f) => f.video?.detail, stretch: [">=", 3.2], ricks: "2.2 .. 3.7, median 3.1" },
  { id: "world.colour", group: "World", name: "Colourfulness", unit: "", from: "mp4",
    value: (f) => f.video?.colorfulness, stretch: [">=", 75], ricks: "56 .. 91, median 75" },

  // ------------------------------------------------------------------ light
  { id: "light.source", group: "Light", name: "Shots with no visible light source", unit: "", from: "proxy",
    value: (f) => first(f.proxy?.lightless.length, f.board ? f.board.lightless.length + f.board.flat.length : undefined), floor: ["==", 0], human: "that the light source reads as one (a sun, a lamp, a window), not as a white blob" },
  { id: "light.shadow", group: "Light", name: "Shots with no visible shadow", unit: "", from: "proxy",
    value: (f) => first(f.proxy?.shadowless.length, f.board ? f.board.shadowless.length + f.board.flat.length : undefined), floor: ["==", 0] },
  { id: "light.shadowShare", group: "Light", name: "Shadow share of the frame, median shot", unit: "%", from: "proxy",
    value: (f) => f.proxy?.shadowMedian, stretch: [">=", 6] },

  // ------------------------------------------------------------------ hook
  { id: "hook.rules", group: "Hook", name: "Hook rules broken (greeting, logo, title card, nothing happening)", unit: "", from: "storyboard",
    value: (f) => f.board?.hookProblems.length, floor: ["==", 0], human: "that the first image is actually strange. A program can only check that something unusual is happening, not that it makes a viewer stop" },
  { id: "hook.second0", group: "Hook", name: "Image change in second 0-1", unit: "%", from: "mp4",
    value: (f) => first(f.video?.hook[0], f.proxy?.perSecond[0]), floor: [">=", 1], stretch: [">=", 12], ricks: "4.3 .. 32, median 10.1" },
  { id: "hook.second1", group: "Hook", name: "Image change in second 1-2", unit: "%", from: "mp4",
    value: (f) => first(f.video?.hook[1], f.proxy?.perSecond[1]), floor: [">=", 1], stretch: [">=", 15], ricks: "4.6 .. 34, median 14.4" },
  { id: "hook.voice", group: "Hook", name: "Time until the first spoken word", unit: "s", from: "storyboard",
    value: (f) => f.board?.hookFirstWord, stretch: ["<=", 0.25] },
  { id: "hook.setups", group: "Hook", name: "Camera set-ups in the first two seconds", unit: "", from: "storyboard",
    value: (f) => f.board?.hookSetups, stretch: [">=", 2] },

  // ------------------------------------------------------------------ story
  { id: "story.rules", group: "Story", name: "Story rules broken (no turn, no explanation, call to action, soft ending)", unit: "", from: "storyboard",
    value: (f) => f.board?.storyProblems.length, stretch: ["==", 0], human: "that the story is surprising, clear and funny. Structure can be checked, taste cannot" },
  { id: "story.beats", group: "Story", name: "Acting beats per shot", unit: "", from: "storyboard",
    value: (f) => f.board?.beatsPerShot, stretch: [">=", 1] },
  { id: "story.setups", group: "Story", name: "Camera set-ups per minute", unit: "/min", from: "storyboard",
    value: (f) => f.board?.setupsPerMin, stretch: [">=", 36] },
];

const holds = (v: number, [op, a, tol]: Bound) => (op === ">=" ? v >= a : op === "<=" ? v <= a : op === "==" ? v === a : Math.abs(v - a) <= (tol ?? 0) + 1e-9);
export const boundText = (b: Bound | undefined, unit: string) => {
  if (!b) return "";
  const u = unit === "/min" ? unit : unit ? ` ${unit}` : "";
  return b[0] === "+-" ? `${b[1]} ±${b[2]}${u}` : b[0] === "==" ? `${b[1]}${u}` : `${b[0] === ">=" ? "≥" : "≤"} ${b[1]}${u}`;
};

export type Result = { gate: Gate; value: number | undefined; floor: "pass" | "fail" | "none" | "unknown"; stretch: "pass" | "miss" | "none" | "unknown" };

export const evaluate = (facts: Facts): Result[] =>
  GATES.map((gate) => {
    const value = gate.value(facts);
    const known = value !== undefined && !Number.isNaN(value);
    return {
      gate, value: known ? value : undefined,
      floor: !gate.floor ? "none" : !known ? "unknown" : holds(value!, gate.floor) ? "pass" : "fail",
      stretch: !gate.stretch ? "none" : !known ? "unknown" : holds(value!, gate.stretch) ? "pass" : "miss",
    };
  });

export const verdict = (results: Result[]) => ({
  floorFailed: results.filter((r) => r.floor === "fail"),
  floorUnknown: results.filter((r) => r.floor === "unknown"),
  stretchMissed: results.filter((r) => r.stretch === "miss"),
  stretchMet: results.filter((r) => r.stretch === "pass"),
  stretchTotal: results.filter((r) => r.stretch !== "none").length,
});

const fmt = (v: number | undefined) => (v === undefined ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1));

/** The report printed after a render and by `npm run gate`. */
export const report = (results: Result[], color = true): string => {
  const c = (code: number, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const lines: string[] = [];
  let group = "";
  for (const r of results) {
    if (r.gate.group !== group) { group = r.gate.group; lines.push("", c(1, group.toUpperCase())); }
    const floor = r.floor === "pass" ? c(32, "PASS") : r.floor === "fail" ? c(31, "FAIL") : r.floor === "unknown" ? c(33, " ?? ") : "    ";
    const stretch = r.stretch === "pass" ? c(36, "★ stretch met") : r.stretch === "miss" ? c(33, "· below stretch") : r.stretch === "unknown" ? c(33, "· not measured") : "";
    const bounds = [r.gate.floor ? `floor ${boundText(r.gate.floor, r.gate.unit)}` : "", r.gate.stretch ? `stretch ${boundText(r.gate.stretch, r.gate.unit)}` : ""].filter(Boolean).join(", ");
    lines.push(`  ${floor}  ${r.gate.name.padEnd(64)} ${fmt(r.value).padStart(7)} ${r.gate.unit.padEnd(5)} ${stretch.padEnd(color ? 25 : 16)} ${c(2, bounds)}`);
  }
  const v = verdict(results);
  lines.push("");
  lines.push(v.floorFailed.length ? c(31, `FLOOR: ${v.floorFailed.length} gate(s) failed — ${v.floorFailed.map((r) => r.gate.id).join(", ")}`) : v.floorUnknown.length ? c(33, `FLOOR: passed what was measured; not measured: ${v.floorUnknown.map((r) => r.gate.id).join(", ")}`) : c(32, "FLOOR: every gate passed"));
  lines.push(c(36, `STRETCH: ${v.stretchMet.length} of ${v.stretchTotal} targets met`) + (v.stretchMissed.length ? c(2, ` — below: ${v.stretchMissed.map((r) => r.gate.id).join(", ")}`) : ""));
  const human = results.filter((r) => r.gate.human);
  if (human.length) { lines.push("", c(1, "STILL NEEDS A PERSON")); for (const r of human) lines.push(`  • ${r.gate.name}: ${r.gate.human}`); }
  return lines.join("\n");
};

/** The same table as markdown, for QUALITY_GATES.md (`npm run gate -- --doc`). */
export const markdownTable = (): string => {
  const rows = ["| Gate | Measured from | Floor (minimum, Ricks level) | Stretch (target, above Ricks) | Ricks, measured |", "|---|---|---|---|---|"];
  let group = "";
  for (const g of GATES) {
    if (g.group !== group) { group = g.group; rows.push(`| **${group}** | | | | |`); }
    rows.push(`| ${g.name} \`${g.id}\` | ${g.from} | ${boundText(g.floor, g.unit) || "—"} | ${boundText(g.stretch, g.unit) || "—"} | ${g.ricks ?? "cannot be measured from an MP4"} |`);
  }
  return rows.join("\n");
};
