import { StorySchema, type ResolvedShot, type SfxCue, type Story, type StoryInput, type Timeline, type Word } from "./schema";
import { resolveKeyAtSec, resolveShotEvents } from "./events/resolver";

export const FPS = 30;
const TAIL = 0.6; // seconds held after the last word

/** How long the camera stays in one set-up, in seconds. The opening two seconds use the shorter numbers. */
export const SETUP = { ideal: 2.0, min: 1.5, max: 2.6, hookIdeal: 1.1, hookMin: 0.9, vastMin: 1.0 } as const; // v10 KINETIC CINEMA: keeps motion.median >= 10% while keeping smooth cubic inOut flights (no rapid micro-cuts)

// Vietnamese-aware normalisation: fold diacritics (đ→d, ó→o) instead of deleting
// them — the old version turned "đó"/"đã"/"ở"/"để"/"đủ" into "" and tokenize()
// dropped them, so the story counted 223 words against the voice's 232 and a
// shot starting with "Ở" aligned to its second word. Both sides (script tokens
// and words.json) go through this same norm, so the match is unchanged for
// ASCII text and now correct for Vietnamese.
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9']/g, "");
export const tokenize = (s: string) => s.split(/\s+/).map((w) => w.trim()).filter((w) => norm(w).length > 0);

// Fake word timings (used for previews before TTS exists): ~3.7 words/sec, pauses on punctuation.
export const estimateWords = (story: Story): Word[] => {
  const out: Word[] = [];
  let t = 0.05;
  for (const shot of story.shots) {
    for (const w of tokenize(shot.say)) {
      const d = 0.16 + Math.min(0.28, norm(w).length * 0.035);
      out.push({ text: w, start: t, end: t + d });
      t += d + (/[.!?]$/.test(w) ? 0.22 : /[,;:]$/.test(w) ? 0.1 : 0.02);
    }
  }
  return out;
};

// Match TTS words to the script tokens in order, so every shot knows which spoken words are its own.
// TTS word boundaries can split/merge tokens ("don't" vs "don" "'t", numbers spoken as words),
// so exact token sequences win; imperfect ASR is marked approximate. Missing
// shot starts fail explicitly rather than inventing proportional timestamps.
const alignShots = (story: Story, words: Word[]) => {
  const tokens = story.shots.map((s) => tokenize(s.say));
  const flat = tokens.flat();
  if (flat.length === words.length && flat.every((w, i) => norm(w) === norm(words[i].text))) {
    let cursor = 0;
    return tokens.map((t) => { const start = cursor; cursor += t.length; return start; });
  }
  const total = tokens.reduce((n, t) => n + t.length, 0);
  const starts: number[] = [];
  let wi = 0;
  let consumed = 0;
  for (let si = 0; si < tokens.length; si++) {
    const first = norm(tokens[si][0] ?? ""), second = norm(tokens[si][1] ?? "");
    // expected position by proportion
    const expected = Math.round((consumed / Math.max(1, total)) * words.length);
    const lo = Math.max(wi, expected - 6), hi = Math.min(words.length, expected + 10);
    let found = -1;
    // two words first, so a shot starting with a common word like "The" can't match too early
    if (second) for (let k = lo; k < hi && found < 0; k++) if (norm(words[k].text) === first && norm(words[k + 1]?.text ?? "") === second) found = k;
    for (let k = lo; k < hi && found < 0; k++) if (norm(words[k].text) === first) found = k;
    if (found < 0) throw new Error(`shot ${si}: cannot align narration start to voice words; verify the word clock instead of proportional timing`);
    starts.push(found);
    wi = found + 1;
    consumed += tokens[si].length;
  }
  return starts;
};

const findBeatTime = (shotWords: Word[], at: string | number, shotStart: number): number => {
  if (typeof at === "number") return shotStart + at;
  const target = tokenize(at).map(norm);
  const i = shotWords.findIndex((_, i) => target.length > 0 && target.every((w, j) => norm(shotWords[i + j]?.text ?? "") === w));
  if (i < 0) throw new Error(`beat cue "${at}" is absent from the shot word clock; use verified phrase or explicit seconds`);
  return shotWords[i].start;
};

/**
 * When the camera takes a new set-up inside a shot. A set-up change lands on an acting beat if one is near,
 * otherwise on the first word of a clause, otherwise on any word: the picture moves when the story does.
 */
export const planSetups = (shot: Pick<ResolvedShot, "from" | "duration" | "words" | "beatsResolved" | "framing" | "camera" | "establish">, hook: boolean): number[] => {
  const out = [0], dur = shot.duration;
  // a vast shot needs time to be read: its vast set-up (the first one, or the last one when the camera pulls out) holds for SETUP.vastMin at least
  const vast = shot.framing === "vast" || !!shot.establish;
  const vastFirst = vast && shot.camera !== "pullOut", vastLast = vast && shot.camera === "pullOut";
  const cands: { f: number; w: number }[] = shot.beatsResolved.map((b) => ({ f: b.frame, w: 3 }));
  shot.words.forEach((w, i) => {
    if (i === 0) return;
    cands.push({ f: Math.round(w.start * FPS) - shot.from - 1, w: /[.!?,;:]["')]*$/.test(shot.words[i - 1].text) ? 2 : 1 });
  });
  for (;;) {
    const last = out[out.length - 1], inHook = hook && last < 2 * FPS;
    const ideal = (inHook ? SETUP.hookIdeal : SETUP.ideal) * FPS;
    const min = (vastFirst && last === 0 ? SETUP.vastMin : inHook ? SETUP.hookMin : SETUP.min) * FPS, max = SETUP.max * FPS;
    const tail = (vastLast ? SETUP.vastMin : inHook ? SETUP.hookMin : SETUP.min) * FPS; // what must be left for the last set-up
    if (dur - last < Math.max(min + tail, ideal * 1.35)) break; // what is left is one set-up
    let best = last + ideal, score = -Infinity;
    for (const c of cands) {
      if (c.f < last + min || c.f > last + max || dur - c.f < tail) continue;
      const s = c.w - Math.abs(c.f - (last + ideal)) / (ideal * 0.45);
      if (s > score) { score = s; best = c.f; }
    }
    out.push(Math.round(Math.min(dur - tail, Math.max(last + min, best))));
  }
  return out;
};

// automatic sound design so every video sounds produced even if the story lists no sfx
const AUTO_FX_SFX: Record<string, string> = {
  sparkle: "sparkle", glow: "chime", flash: "whoosh", explosion: "boom", debris: "crash", cracks: "glass", rage: "rumble",
  confetti: "success", money: "cash", lightning: "thunder", rain: "rain", speedlines: "swoosh", exclaim: "pop", question: "boing",
  hearts: "chime", zzz: "squeak", stars: "boing", ripples: "water", fire: "fire", smoke: "wind", shake: "impact",
  fogCrawl: "wind", bloodVignette: "heartbeat", magicCircle: "magic", portalSwirl: "shimmer", comicBam: "impact", spotlightScan: "suspense",
};

/** How many shots of a story show the lead small inside a vast world. The story may ask for them; if it asks for fewer, the engine adds them. */
export const VAST_SHOTS = 2;

/**
 * `roomy` tells whether a place has room for a vast picture (the camera stands 30 m back): an open place has, a room has not.
 * Without it every place counts as roomy.
 */
export const buildTimeline = (input: StoryInput | Story, words: Word[] | null, voiceSrc: string | null, musicSrc: string | null, roomy: (location: string) => boolean = () => true): Timeline => {
  const story = StorySchema.parse(input);
  // G23 (Bệ Hạ 23:44 +07 11/11): no transition sounds — skip every cut/flight cue.
  const noTransSfx = story.noTransitionSfx === true;
  if (voiceSrc && (!words || !words.length)) throw new Error("real narration requires measured word timings; estimated previews cannot impersonate alignment");
  const w = words && words.length ? words : estimateWords(story);
  if (w.some((word, i) => !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.start < 0 || word.end < word.start || (i > 0 && word.start < w[i - 1].start))) throw new Error("word clock must be finite, ordered and non-negative");
  const spoken = story.shots.flatMap((s) => tokenize(s.say));
  const alignment: Timeline["alignment"] = !words?.length ? "estimated" : spoken.length === w.length && spoken.every((s, i) => norm(s) === norm(w[i].text)) ? "exact" : "approximate";
  const starts = alignShots(story, w);
  const lastEnd = w[w.length - 1]?.end ?? 1;
  const totalFrames = Math.ceil((lastEnd + TAIL) * FPS);

  const shots: ResolvedShot[] = story.shots.map((s, i) => {
    const startSec = i === 0 ? 0 : w[starts[i]]?.start ?? 0;
    const from = i === 0 ? 0 : Math.round(startSec * FPS) - 2; // cut a hair before the first word
    return { ...s, from, duration: 0, words: [], beatsResolved: [], index: i, setups: s.setups?.length ? [...s.setups] : [0] };
  });
  const eventSfx: SfxCue[] = [];
  for (let i = 0; i < shots.length; i++) {
    const end = i < shots.length - 1 ? shots[i + 1].from : totalFrames;
    shots[i].duration = Math.max(8, end - shots[i].from);
    const wEnd = i < shots.length - 1 ? starts[i + 1] : w.length;
    shots[i].words = w.slice(starts[i], wEnd);
    const shotStart = shots[i].from / FPS;
    // v15: resolve any word-clock string cues in actor.moves, prop.moves, prop.showAt, prop.hideAt!
    shots[i].actors = shots[i].actors.map((a) =>
      a.moves?.some((m) => typeof m.at === "string")
        ? { ...a, moves: a.moves.map((m) => ({ ...m, at: resolveKeyAtSec(shots[i].words, m.at, shotStart) })) }
        : a,
    );
    shots[i].props = shots[i].props.map((p) => ({
      ...p,
      showAt: p.showAt !== undefined ? resolveKeyAtSec(shots[i].words, p.showAt, shotStart) : undefined,
      hideAt: p.hideAt !== undefined ? resolveKeyAtSec(shots[i].words, p.hideAt, shotStart) : undefined,
      moves: p.moves?.some((m) => typeof m.at === "string")
        ? p.moves.map((m) => ({ ...m, at: resolveKeyAtSec(shots[i].words, m.at, shotStart) }))
        : p.moves,
    }));
    shots[i].beatsResolved = shots[i].beats.map((b) => {
      const frame = Math.round((findBeatTime(shots[i].words, b.at, shotStart) - shotStart) * FPS);
      if (frame < 0 || frame >= shots[i].duration) throw new Error(`shot ${i}: beat ${String(b.at)} falls outside its shot`);
      return { ...b, frame };
    }).sort((a, b) => a.frame - b.frame);
    // v15: resolve structured causal events against exact TTS word clock!
    const evRes = resolveShotEvents(shots[i].events, shots[i].words, shots[i].from, shots[i].duration, FPS);
    shots[i].eventsResolved = evRes.resolved;
    eventSfx.push(...evRes.sfx);
  }

  // ---- A shot without a place of its own (no `location`, and the plain `void` background) plays in the place of the shot before it,
  //      or of the shot after it when it opens the story. Its card, its text or its figures then stand in a lit world with shadows,
  //      not on a flat backdrop: gates 6 and 7 of QUALITY_GATES.md hold for it like for every other shot.
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (s.location || s.bg !== "void") continue;
    let place = i > 0 ? shots[i - 1].location : undefined;
    if (!place) for (let j = i + 1; j < shots.length; j++) { if (shots[j].location) { place = shots[j].location; break; } if (shots[j].bg !== "void") break; }
    if (place) { s.location = place; s.borrowed = true; }
  }

  // ---- Every story shows its lead small inside a vast world (gate 8), twice if it can. A story asks for that with `"framing": "vast"`.
  //      When it asks for fewer than two, the engine gives the job to shots of its own choice: such a shot opens on a vast establishing
  //      set-up (or ends on it, when its camera pulls out) and then goes on exactly as written. Wide shots first, the first wide shot of
  //      each open place before the others, long shots before short ones. The opening shot is left alone when there is another choice:
  //      its first picture belongs to the hook.
  const hasBeans = (s: ResolvedShot) => !!s.location && s.actors.length > 0;
  let lacking = VAST_SHOTS - shots.filter((s) => s.framing === "vast" && hasBeans(s)).length;
  if (lacking > 0) {
    const room = (SETUP.vastMin + SETUP.min) * FPS, firstWide = new Map<string, number>();
    for (const s of shots) if (s.index > 0 && hasBeans(s) && s.framing === "wide" && s.duration >= room && !firstWide.has(s.location!)) firstWide.set(s.location!, s.index);
    const rank = (s: ResolvedShot) =>
      (roomy(s.location!) ? 0 : 1000) + (s.silenceDrop ? 800 : 0) + (s.insert && s.insert.type !== "none" ? 400 : 0) + (s.index === 0 ? 200 : 0)
      + ((s.events?.length ?? 0) > 0 ? 500 : 0)
      + (s.framing === "wide" ? 0 : s.framing === "full" ? 40 : 80) + (firstWide.get(s.location!) === s.index ? 0 : 20) - Math.min(19, s.duration / FPS)
      + (s.props.some((q) => q.label) ? 30 : 0); // a shot with a sign of the story in it is not the first choice: in a vast picture the sign is too small to read
    const candidates = shots
      .filter((s) => hasBeans(s) && s.framing !== "vast" && s.duration >= room && !((s.events?.length ?? 0) > 0 && (s.framing === "full" || s.framing === "medium" || s.framing === "close")))
      .sort((a, b) => rank(a) - rank(b) || a.index - b.index);
    for (const s of candidates) { if (lacking-- <= 0) break; s.establish = true; }
  }
  for (let i = 0; i < shots.length; i++) {
    // A story may pin the camera set-ups (see ShotSchema.setups). The split
    // must fall inside the shot; anything else is a story error, not a hint
    // to plan around silently. Otherwise the engine plans them as before.
    const ex = shots[i].setups;
    if (ex.length > 1) {
      if (ex.some((f) => f >= shots[i].duration)) throw new Error(`shot ${i}: setups ${JSON.stringify(ex)} leave the shot (duration ${shots[i].duration})`);
    } else shots[i].setups = planSetups(shots[i], i === 0);

    // Guarantee cinematic pacing (motion.hold <= 2.30s) regardless of TTS duration variance on CI:
    // if any span between visual events (cut / camera setup / beat) exceeds 2.25s on a captioned story shot,
    // insert a gentle living reaction micro-beat at the span midpoint without altering pose/props.
    const s = shots[i];
    if (story.burnCaptions === true && s.actors.length > 0 && s.duration > Math.round(FPS * 2.35)) {
      const maxSpan = Math.round(FPS * 2.25);
      const lead = s.actors.find((a) => a.id === s.focus) ?? s.actors[0];
      const isDark = story.music === "mystery" || story.music === "tense" || story.music === "sad";
      for (let guard = 0; guard < 4; guard++) {
        const marks = [...new Set([0, ...s.setups, ...s.beatsResolved.map((b) => b.frame), s.duration])].sort((a, b) => a - b);
        let added = false;
        for (let k = 1; k < marks.length; k++) {
          const span = marks[k] - marks[k - 1];
          if (span > maxSpan) {
            const mid = Math.floor((marks[k - 1] + marks[k]) / 2);
            if (mid > 2 && mid < s.duration - 2) {
              const nextExpr = isDark
                ? (lead.expression === "scared" ? "worried" : "scared")
                : (lead.expression === "surprised" ? "determined" : "surprised");
              s.beatsResolved.push({
                at: Number((mid / FPS).toFixed(2)),
                frame: mid,
                actor: lead.id,
                expression: nextExpr,
              });
              s.beatsResolved.sort((a, b) => a.frame - b.frame);
              added = true;
              break;
            }
          }
        }
        if (!added) break;
      }
    }
  }

  const sfx: SfxCue[] = [];
  const isMoodyStory = story.music === "mystery" || story.music === "sad" || story.music === "none";
  // Never inject unrequested opening bass drone ("sub") or buzzing alarm at 0.00s in clean/noTransitionSfx mode!
  if (!noTransSfx) {
    sfx.push({ name: "sub", frame: 0, volume: 0.30 });
    sfx.push({ name: "whoosh", frame: 0, volume: 0.22 });
  }
  shots.forEach((s, i) => {
    if (i > 0 && !noTransSfx) {
      const tr = s.transition;
      if (tr === "fly" || tr === "whip" || tr === "whipLeft" || tr === "whipRight" || tr === "whipUp") sfx.push({ name: "whip", frame: s.from - 4, volume: 0.3 });
      else if (tr === "zoom" || tr === "wipePass") sfx.push({ name: "swoosh", frame: s.from - 3, volume: 0.35 });
      else if (tr === "matchCut") sfx.push({ name: "click", frame: s.from, volume: 0.28 });
      else if (tr === "flash") sfx.push({ name: "impact", frame: s.from, volume: 0.4 });
      else if (tr === "iris") sfx.push({ name: "magic", frame: s.from, volume: 0.3 });
      else if (tr === "dissolve") sfx.push({ name: "whoosh", frame: s.from - 4, volume: 0.14 });
    }
    if (!noTransSfx) s.setups.forEach((f, k) => { if (k > 0) sfx.push({ name: k % 3 === 2 ? "swoosh" : "swish", frame: s.from + f - 4, volume: k % 3 === 2 ? 0.11 : 0.15 }); });
    if (!noTransSfx && s.camera === "crashZoom") sfx.push({ name: "drop", frame: s.from, volume: 0.3 });
    // Deliberate script-authored SFX always play cleanly (skip buzzing alarm/buzz at exact 0.00s opening frame!)
    s.sfx.forEach((n) => {
      if (i === 0 && (n === "alarm" || n === "buzz")) return;
      sfx.push({ name: n, frame: s.from, volume: 0.46 });
    });
    // Only auto-attach FX sounds when NOT in clean/noTransitionSfx mode (NEVER auto-blast alarm at frame 0/3!)
    if (!noTransSfx) {
      s.fx.forEach((f) => {
        const n = AUTO_FX_SFX[f];
        if (!n || s.sfx.includes(n as never)) return;
        if (isMoodyStory && ["pop", "boing", "squeak", "chime", "sparkle", "success"].includes(n)) return;
        sfx.push({ name: n, frame: s.from + 2, volume: 0.26 });
      });
    }
    s.beatsResolved.forEach((b) => {
      if (b.sfx) sfx.push({ name: b.sfx, frame: s.from + b.frame, volume: 0.50 });
      else if (!noTransSfx && b.fx && AUTO_FX_SFX[b.fx]) {
        const n = AUTO_FX_SFX[b.fx];
        if (!isMoodyStory || !["pop", "boing", "squeak", "chime", "sparkle"].includes(n)) {
          sfx.push({ name: n, frame: s.from + b.frame, volume: 0.30 });
        }
      } else if (!noTransSfx && !isMoodyStory && b.expression && ["shocked", "surprised"].includes(b.expression)) {
        sfx.push({ name: "pop", frame: s.from + b.frame, volume: 0.18 });
      }
      if (!noTransSfx && b.zoom) sfx.push({ name: "swoosh", frame: s.from + b.frame - 1, volume: 0.18 });
    });
    s.actors.forEach((a, ai) => {
      if (a.enter === "pop" && !isMoodyStory) sfx.push({ name: "pop", frame: s.from, volume: 0.24 });
      if (a.enter === "drop") sfx.push({ name: "thud", frame: s.from + 11, volume: 0.34 });
      // Subtle footsteps ONLY when an actor physically walks/runs across a meaningful distance (never 25 thumps/video!)
      const hasExplicitFootsteps = s.sfx.includes("footsteps") || s.beatsResolved.some((b) => b.sfx === "footsteps");
      if (!hasExplicitFootsteps) {
        const stride = a.pose === "run" ? 9 : 13;
        const steps: number[] = [];
        if (a.moveTo !== undefined && Math.abs(a.moveTo - a.x) >= 0.12) {
          for (let f = 6 + Math.round((a.moveDelay ?? 0) * 30); f < s.duration - 4 && steps.length < 4; f += stride) steps.push(f);
        } else if ((a.pose === "run" || a.pose === "sprintRace") && !noTransSfx) {
          for (let f = 6; f < s.duration - 4 && steps.length < 3; f += stride) steps.push(f);
        }
        steps.forEach((f, k) => sfx.push({ name: "step", frame: s.from + f + ai * 2, volume: k % 2 ? 0.11 : 0.14 }));
      }
    });
    s.props.forEach((p) => {
      if (p.enter === "pop" && !isMoodyStory) sfx.push({ name: "pop", frame: s.from, volume: 0.20 });
      if (p.enter === "drop") sfx.push({ name: "thud", frame: s.from + 11, volume: 0.30 });
      if (p.enter === "left" || p.enter === "right") sfx.push({ name: "slide", frame: s.from, volume: 0.14 });
    });
    if (s.insert && s.insert.type !== "none") {
      sfx.push({ name: s.insert.type === "counter" ? "riser" : s.insert.type === "bigtext" || s.insert.type === "versus" ? "impact" : "paper", frame: s.from, volume: 0.26 });
      if (s.insert.type === "counter" && !isMoodyStory) sfx.push({ name: "ding", frame: s.from + Math.min(s.duration - 4, 34), volume: 0.20 });
    }
  });
  sfx.push(...eventSfx);
  // de-duplicate cues that land on (almost) the same frame — but never a cue the
  // story itself asked for: a beat's sound or v15 event contact sound is deliberate!
  sfx.sort((a, b) => a.frame - b.frame);
  const beatCues = new Set([
    ...shots.flatMap((s) => s.beatsResolved.filter((b) => b.sfx).map((b) => `${b.sfx}@${s.from + b.frame}`)),
    ...eventSfx.map((e) => `${e.name}@${e.frame}`),
  ]);
  const dedup = sfx.filter((c, i) => beatCues.has(`${c.name}@${c.frame}`) || !sfx.slice(0, i).some((d) => d.name === c.name && Math.abs(d.frame - c.frame) < 4));

  return { story, fps: FPS, alignment, durationInFrames: totalFrames, voiceSrc, musicSrc, words: w, shots, sfx: dedup.filter((c) => c.frame < totalFrames) };
};
