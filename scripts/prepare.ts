// Everything that happens before a single frame is drawn: read and check the story, get the narration,
// lay out the timeline, attach the 3D locations and the sound beds. Shared by make, the storyboard check and the test renders.
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { StorySchema, type AmbienceCue, type Story, type Timeline, type Word } from "../src/schema";
import { buildTimeline, tokenize } from "../src/timeline";
import { AMBIENCE, MUSIC, PROPS, SFX } from "../src/catalog";
import { sceneryOf } from "../src/location3d/bounds";
import type { LocationData, Objects } from "../src/location3d/schema";
import { auditTimelineEvents, type AuditIssue } from "../src/events/validator";
import { loadLibrary } from "./location-lib";

export const root = path.resolve(import.meta.dirname, "..");
export const python = process.platform === "win32" ? "python" : "python3";
/** Must equal VERSION in scripts/gen_audio_assets.py. A different stamp on disk means the sound library is rebuilt. */
export const AUDIO_VERSION = "6";

export type Prepared = {
  story: Story; slug: string; outDir: string; timeline: Timeline; uses3d: boolean;
  locations: Record<string, LocationData>; objects: Objects; narrated: boolean;
  eventAudit: { issues: AuditIssue[]; checkedEvents: number; maxSyncErrorMs: number };
};

const stop = (lines: string[]): never => { for (const l of lines) console.error(l); process.exit(1); };

/** Builds the sound library when it is missing or older than the generator. */
export const ensureSounds = (log: (s: string) => void) => {
  const stamp = path.join(root, "public/.audio-version");
  const have = fs.existsSync(stamp) ? fs.readFileSync(stamp, "utf8").trim() : "";
  const need = [...SFX.map((n) => `sfx/${n}.wav`), ...AMBIENCE.map((n) => `ambience/${n}.wav`), ...MUSIC.filter((m) => m !== "none").map((m) => `music/${m}.wav`)];
  if (have === AUDIO_VERSION && need.every((f) => fs.existsSync(path.join(root, "public", f)))) return;
  log(have ? "sound library is out of date: rebuilding it (about 10 seconds)…" : "sound library missing: generating it (one time, about 10 seconds)…");
  execFileSync(python, [path.join(root, "scripts/gen_audio_assets.py")], { stdio: "inherit" });
  const stillMissing = need.filter((f) => !fs.existsSync(path.join(root, "public", f)));
  if (stillMissing.length) {
    throw new Error(`Sound library incomplete after gen_audio_assets.py — missing: ${stillMissing.join(", ")}`);
  }
};

export const slugOf = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "story";

export const prepare = (storyPath: string, opts: { tts: boolean; log: (s: string) => void }): Prepared => {
  const { log } = opts;
  // ---------------------------------------------------------------- 1. validate
  const parsed = StorySchema.safeParse(JSON.parse(fs.readFileSync(storyPath, "utf8")));
  if (!parsed.success) stop(["\x1b[31mStory JSON is invalid:\x1b[0m", ...parsed.error.issues.map((i) => `  • ${i.path.join(".")}: ${i.message}`)]);
  const story = parsed.data!;
  for (const [i, s] of story.shots.entries()) {
    for (const a of s.actors) if (!story.cast[a.id]) stop([`shot ${i}: actor "${a.id}" is not in cast`]);
    if (s.quote && !story.cast[s.quote]) stop([`shot ${i}: quote "${s.quote}" is not in cast`]);
  }
  // 3D locations: only what this story uses goes into the render
  const used = [...new Set(story.shots.flatMap((s) => (s.location ? [s.location] : [])))];
  const library = loadLibrary();
  if (library.errors.length) stop(["\x1b[31mlocations/ has errors:\x1b[0m", ...library.errors.map((e) => `  • ${e}`)]);
  for (const name of used) if (!library.locations.some((l) => l.name === name)) stop([`no location called "${name}". Have: ${library.locations.map((l) => l.name).join(", ")}`]);
  for (const name of used) if (library.notes[name]) log(`note: ${library.notes[name]}`);
  for (const [i, s] of story.shots.entries()) {
    for (const p of s.props) {
      if ((PROPS as readonly string[]).includes(p.type) || (s.location && library.objects[p.type])) continue;
      stop([`shot ${i}: no prop or object called "${p.type}". See: npx tsx scripts/locations.ts --list`, ...(!s.location && library.objects[p.type] ? ['  It is a 3D object, so this shot needs a "location".'] : [])]);
    }
  }
  const slug = slugOf(story.title), outDir = path.join(root, "out", slug);
  fs.mkdirSync(outDir, { recursive: true });
  const words = story.shots.reduce((n, s) => n + tokenize(s.say).length, 0);
  log(`"${story.title}": ${story.shots.length} shots, ${words} words (about ${Math.round(words / 3.2)} s)`);

  // ---------------------------------------------------------------- 2. narration
  let wordTimes: Word[] | null = null, voiceSrc: string | null = null;
  if (opts.tts) {
    const voiceDir = path.join(root, "public/voice");
    fs.mkdirSync(voiceDir, { recursive: true });
    const textFile = path.join(outDir, "script.txt");
    const metaFile = path.join(outDir, "tts-meta.json");
    fs.writeFileSync(textFile, story.shots.map((s) => s.say.trim()).join("\n"));
    const ttsMeta = story.shots.map((s) => ({
      ...(s.voiceOverride ? { voice: s.voiceOverride } : {}),
      ...(s.whisper ? { whisper: true } : {}),
      ...(s.silenceDrop ? { prePauseSec: 0.72 } : {}),
    }));
    fs.writeFileSync(metaFile, JSON.stringify(ttsMeta, null, 2));
    const mp3 = path.join(voiceDir, `${slug}.mp3`), wj = path.join(outDir, "words.json"), keyFile = path.join(outDir, "narration.key");
    // the same words in the same voice don't need the network again, and keep their exact timing
    const key = JSON.stringify([fs.readFileSync(textFile, "utf8"), story.voice, story.rate, ttsMeta]);
    const reusable = fs.existsSync(keyFile) && fs.readFileSync(keyFile, "utf8") === key && fs.existsSync(wj) && fs.existsSync(mp3) && fs.statSync(mp3).size > 0;
    if (reusable) log("narration: unchanged, reusing it");
    else {
      log(`narration: ${story.voice} @ ${story.rate}`);
      execFileSync(python, [path.join(root, "scripts/tts.py"), textFile, mp3, wj, story.voice, story.rate], { stdio: "inherit" });
      fs.writeFileSync(keyFile, key);
    }
    wordTimes = JSON.parse(fs.readFileSync(wj, "utf8"));
    voiceSrc = `voice/${slug}.mp3`;
  }

  // ---------------------------------------------------------------- 3. timeline
  const locations = Object.fromEntries(library.locations.filter((l) => used.includes(l.name)).map((l) => [l.name, l]));
  const base = buildTimeline(story, wordTimes, voiceSrc, story.music === "none" ? null : `music/${story.music}.wav`, (name) => !!locations[name] && !sceneryOf(locations[name], library.objects).indoor);
  // the sound of each place, under every shot set there; neighbours in the same kind of place share one bed
  const ambience: AmbienceCue[] = [];
  for (const s of base.shots) {
    const l = s.location ? locations[s.location] : undefined;
    const name = l ? l.ambience ?? (sceneryOf(l, library.objects).indoor ? "room" : "field") : "room";
    const last = ambience[ambience.length - 1];
    if (last && last.name === name) last.to = s.from + s.duration;
    else ambience.push({ name, from: s.from, to: s.from + s.duration });
  }
  const timeline: Timeline = { ...base, ambience, ...(used.length ? { locations, objects: library.objects } : {}) };

  // ---------------------------------------------------------------- 4. v15 causal event & clipping audit
  const eventAudit = auditTimelineEvents(timeline, locations);
  const auditErrors = eventAudit.issues.filter((it) => it.severity === "error");
  const auditWarns = eventAudit.issues.filter((it) => it.severity === "warn");
  const auditReview = eventAudit.issues.filter((it) => it.needsReview);
  fs.writeFileSync(
    path.join(outDir, "event-audit.json"),
    JSON.stringify({
      checkedEvents: eventAudit.checkedEvents,
      maxSyncErrorMs: eventAudit.maxSyncErrorMs,
      errorCount: auditErrors.length,
      warnCount: auditWarns.length,
      needsReviewCount: auditReview.length,
      issues: eventAudit.issues,
    }, null, 2),
  );
  if (eventAudit.checkedEvents > 0 || eventAudit.issues.length > 0) {
    log(`events: ${eventAudit.checkedEvents} causal events, maxSyncError=${eventAudit.maxSyncErrorMs}ms, errors=${auditErrors.length}, warns=${auditWarns.length}, needsReview=${auditReview.length}`);
    for (const it of auditErrors) log(`  [EVENT ERROR:${it.code}] ${it.message}`);
    for (const it of auditReview.filter((x) => x.severity !== "error").slice(0, 6)) {
      log(`  [NEEDS REVIEW:${it.code}] ${it.message}`);
    }
  }
  return { story, slug, outDir, timeline, uses3d: used.length > 0, locations, objects: library.objects, narrated: opts.tts, eventAudit };
};
