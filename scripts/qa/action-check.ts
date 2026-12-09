// Structural evidence, never a claim that pixels or sound have been reviewed.
// Every final candidate also needs the render-bound visual/audio review.
import path from "node:path";
import fs from "node:fs";
import { z } from "zod";
import type { ResolvedShot, Timeline } from "../../src/schema";
import { resolveActors } from "../../src/scene/actorState";
import { propMoveAt } from "../../src/scene/propMoves";
import { BLANKET_GEOMETRY, blanketEdgeDistance } from "../../src/scene/props/geometry";
import { CONTACT_HAND } from "../../src/character/contactGeometry";
import { circleInFrame, pointsInFrame, type ScreenPoint } from "../../src/scene/readability";
import { H, W } from "../../src/theme";
import { METRE, planShot, shotView, projector, worldOf, sceneryOf } from "../../src/location3d/stage";
import { sampleRig, samplePoleAim } from "../../src/location3d/rigFrame";
import { headCircleFromState } from "../../src/location3d/rigGeometry";
import { poleTipLocal, toScreen, type V2 } from "../../src/location3d/aim";
import { animatedPointDisplacement, pointInPolygon, resolvePart, surfaceOf } from "../../src/location3d/targets";
import { animOffset } from "../../src/location3d/partMotion";
import { inspectSubject, SUBJECT_MIN_PIXELS, COVER_MIN_PIXELS } from "./subject-view";

export const ActionRowSchema = z.object({
  sentence: z.number().int().positive(), text: z.string().trim().min(1),
  tIn: z.number().finite().min(0), tOut: z.number().finite().positive(), shot: z.number().int().min(0),
  actor: z.string().min(1).optional(), action: z.enum(["stand", "knock", "walk", "handover", "listen", "pull-blanket", "wait", "pull-curtain", "sleep", "sweep-pole", "yawn", "lower-pole"]),
  target: z.string().min(1).optional(), count: z.number().int().positive().optional(),
  giver: z.string().optional(), prop: z.string().optional(), signalTarget: z.string().optional(),
  subjectTarget: z.string().min(1).optional(), coverTarget: z.string().min(1).optional(),
  cueWords: z.array(z.string().min(1)).optional(), sfx: z.array(z.string()).optional(), order: z.array(z.string()).optional(),
  before: z.string().optional(), after: z.string().optional(), camera: z.string().optional(),
}).strict().superRefine((r, ctx) => {
  if (r.tOut <= r.tIn) ctx.addIssue({ code: "custom", message: "tOut must be after tIn" });
  if (r.action === "knock" && r.count === undefined) ctx.addIssue({ code: "custom", message: "knock requires an independent expected count" });
  if (["knock", "sweep-pole", "handover", "pull-curtain", "pull-blanket"].includes(r.action) && !r.target) ctx.addIssue({ code: "custom", message: "interaction requires a bound target" });
});
export type ActionRow = z.infer<typeof ActionRowSchema>;
export type CheckRow = { sentence: number; action: string; status: "PASS" | "FAIL" | "PARTIAL"; evidence: string[]; frames?: number[] };
export type CheckResult = { rows: CheckRow[]; ok: boolean; structuralOk: boolean; visualReviewRequired: true };
export const normalize = (s: string) => s.normalize("NFC").toLocaleLowerCase("vi").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const TOL = 0.15;
const distance = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Share of circle A (centre/radius) covered by circle B: 0 = apart, 1 = A fully inside B. */
const headCover = (a: V2, ra: number, b: V2, rb: number): number => {
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (d >= ra + rb) return 0;
  if (d <= Math.abs(ra - rb)) return Math.min(1, (Math.min(ra, rb) / ra) ** 2);
  if (d < 1e-9) return 1;
  const clamp01 = (v: number) => Math.max(-1, Math.min(1, v));
  const area = ra * ra * Math.acos(clamp01((d * d + ra * ra - rb * rb) / (2 * d * ra)))
    + rb * rb * Math.acos(clamp01((d * d + rb * rb - ra * ra) / (2 * d * rb)))
    - 0.5 * Math.sqrt(Math.max(0, (-d + ra + rb) * (d + ra - rb) * (d - ra + rb) * (d + ra + rb)));
  return Math.max(0, Math.min(1, area / (Math.PI * ra * ra)));
};
const visible = (p: V2) => p.every(Number.isFinite) && p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H;
const resultOf = (rows: CheckRow[]): CheckResult => ({ rows, ok: rows.length > 0 && rows.every((r) => r.status === "PASS"), structuralOk: rows.length > 0 && rows.every((r) => r.status !== "FAIL"), visualReviewRequired: true });

function coverage(tl: Timeline, actions: ActionRow[]): CheckRow[] {
  const errors: CheckRow[] = [];
  tl.shots.forEach((shot, index) => {
    const tokens = normalize(shot.say).split(" "), used = tokens.map(() => false), assigned = new Map<string, number>();
    const words = shot.words.flatMap((w) => normalize(w.text).split(" ").filter(Boolean).map((text) => ({ ...w, text })));
    const aligned = words.length === tokens.length && words.every((w, i) => w.text === tokens[i]);
    if (tl.voiceSrc && (!aligned || tl.alignment === "approximate" || tl.alignment === "estimated")) errors.push({ sentence: 0, action: "alignment", status: "PARTIAL", frames: [shot.from, shot.from + Math.floor(shot.duration / 2), shot.from + shot.duration - 1], evidence: [`shot ${index}: voice words and written narration do not align exactly; verify original audio and clause times, never infer alignment from loudness`] });
    for (const r of actions.filter((a) => a.shot === index)) {
      const clause = normalize(r.text).split(" "), candidates: number[] = [];
      for (let i = 0; i <= tokens.length - clause.length; i++) if (clause.every((w, j) => tokens[i + j] === w)) candidates.push(i);
      const key = `${normalize(r.text)}:${r.tIn}:${r.tOut}`;
      let start = assigned.get(key);
      if (start === undefined && aligned) start = candidates.find((i) => Math.abs(words[i].start - r.tIn) <= TOL && Math.abs(words[i + clause.length - 1].end - r.tOut) <= TOL);
      else if (start === undefined) start = candidates.find((i) => !used.slice(i, i + clause.length).some(Boolean));
      if (start === undefined) errors.push({ sentence: r.sentence, action: r.action, status: "FAIL", evidence: [`clause missing, repeated without its own occurrence, or word-aligned times disagree in shot ${index}`] });
      else { assigned.set(key, start); used.fill(true, start, start + clause.length); }
    }
    if (used.some((v) => !v)) errors.push({ sentence: 0, action: "coverage", status: "FAIL", evidence: [`shot ${index}: narration without actions: ${tokens.filter((_, i) => !used[i]).join(" ")}`] });
  });
  return errors;
}

export function checkActions(tl: Timeline, input: unknown): CheckResult {
  const parsed = z.array(ActionRowSchema).min(1).safeParse(input);
  if (!parsed.success) return resultOf([{ sentence: 0, action: "contract", status: "FAIL", evidence: parsed.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`) }]);
  if (!Number.isFinite(tl.fps) || tl.fps <= 0 || !Number.isInteger(tl.durationInFrames) || tl.durationInFrames <= 0 || !Array.isArray(tl.shots) || !tl.shots.length) return resultOf([{ sentence: 0, action: "timeline", status: "FAIL", evidence: ["invalid timeline clock or empty shots"] }]);
  const actions = parsed.data, rows = coverage(tl, actions), fps = tl.fps;
  for (const [i, shot] of tl.shots.entries()) {
    if (!Number.isInteger(shot.from) || !Number.isInteger(shot.duration) || shot.duration <= 0 || shot.from < 0 || shot.from + shot.duration > tl.durationInFrames || (i > 0 && shot.from < tl.shots[i - 1].from + tl.shots[i - 1].duration)) rows.push({ sentence: 0, action: "timeline", status: "FAIL", evidence: [`shot ${i}: invalid, overlapping or truncated frame range`] });
  }
  if (tl.words.some((w, i) => !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end < w.start || w.end * fps > tl.durationInFrames + 1 || (i > 0 && w.start < tl.words[i - 1].start))) rows.push({ sentence: 0, action: "alignment", status: "FAIL", evidence: ["word clock is invalid, unsorted or cut off by video duration"] });
  const frameCache = new Map<string, ReturnType<typeof sampleRig>>(), plans = new Map<number, ReturnType<typeof planShot>>();
  const planFor = (s: ResolvedShot) => {
    if (!s.location || !tl.locations?.[s.location]) throw new Error(`shot ${s.index} has no loaded 3D location`);
    if (!plans.has(s.index)) plans.set(s.index, planShot(s, tl.locations[s.location], tl.objects ?? {}, tl.story.cast));
    return plans.get(s.index)!;
  };
  const viewFor = (s: ResolvedShot, f: number) => {
    const i = tl.shots.indexOf(s), before = tl.shots[i - 1], after = tl.shots[i + 1];
    const neighbour = (n: ResolvedShot | undefined) => n?.location && tl.locations?.[n.location] ? { plan: planFor(n), samePlace: n.location === s.location, duration: n.duration, shot: n } : undefined;
    const nb = neighbour(before), na = neighbour(after);
    return shotView(s, planFor(s), f, nb, na && { ...na, flies: after.transition === "fly" || after.transition === "whip" });
  };
  const rigAt = (s: ResolvedShot, id: string, f: number) => {
    const key = `${s.index}:${id}:${f}`;
    if (!frameCache.has(key)) {
      const state = resolveActors(s, { horizon: 1000 }, f, s.duration, fps).find((x) => x.a.id === id);
      if (!state) throw new Error(`actor ${id} is absent`);
      frameCache.set(key, sampleRig(s, tl.story.cast, state, f, fps, planFor(s).axes, projector(viewFor(s, f)), planFor(s), tl.objects ?? {}));
    }
    return frameCache.get(key)!;
  };
  for (const r of actions) {
    const ev: string[] = [], bad: string[] = [], partial: string[] = [], frames: number[] = [];
    const extras = () => {
      if (r.before || r.after || r.order?.length || r.camera) partial.push("extra order/camera wording requires visual review");
      for (const name of r.sfx ?? []) if (!tl.sfx.some((s) => s.name === name && s.frame / fps >= r.tIn - TOL && s.frame / fps <= r.tOut + TOL)) bad.push(`missing ${name} SFX in clause`);
    };
    const subject = (shot: ResolvedShot, ref: string, t0: number, t1: number, minimum = SUBJECT_MIN_PIXELS) => {
      if (!shot.location || !tl.locations?.[shot.location]) throw new Error("subject needs its actual loaded location");
      const first = Math.max(shot.from, Math.ceil(t0 * fps)), last = Math.min(shot.from + shot.duration - 1, Math.floor(t1 * fps));
      const result = inspectSubject({ location: tl.locations[shot.location], objects: tl.objects ?? {}, ref, from: first, to: last, fps, minimum, projectAt: (f) => projector(viewFor(shot, f - shot.from)) });
      bad.push(...result.problems); frames.push(...result.frames);
      if (!result.problems.length) ev.push(`${ref}: ${result.checked} actual frames, minimum subject extent ${result.smallest.toFixed(1)}px; pixels/occlusion still need review`);
    };
    try {
      const shot = tl.shots[r.shot];
      if (!shot) throw new Error(`shot ${r.shot} does not exist`);
      if (shot.index !== r.shot) throw new Error("shot index disagrees with timeline order");
      if (r.tIn < shot.from / fps - TOL || r.tOut > (shot.from + shot.duration) / fps + TOL) throw new Error("action window leaves its shot");
      if (shot.beatsResolved.some((b, i, bs) => !Number.isInteger(b.frame) || b.frame < 0 || b.frame >= shot.duration || (i > 0 && b.frame < bs[i - 1].frame))) bad.push("beats need sorted, in-shot integer frames");
      if (r.action === "sleep" && r.target) {
        if (!r.coverTarget) throw new Error("scenery sleep requires a separately bound head target and coverTarget blanket/bed");
        if (!shot.location || !tl.locations?.[shot.location]) throw new Error("scenery sleep needs its actual loaded location");
        const loc = tl.locations[shot.location], head = resolvePart(loc, tl.objects ?? {}, r.target, r.tIn), cover = resolvePart(loc, tl.objects ?? {}, r.coverTarget, r.tIn);
        if (head.path === cover.path) throw new Error("sleep head and cover cannot be the same instantiated part");
        subject(shot, r.target, r.tIn, r.tOut);
        subject(shot, r.coverTarget, r.tIn, r.tOut, COVER_MIN_PIXELS);
        partial.push("inspect the bound sleeper head, cover, actual lying person, closed eyes, bed and occlusion throughout this rendered clause; bounds alone do not prove those pixels");
        extras(); continue;
      }
      const actorId = r.actor ?? shot.actors[0]?.id, actor = shot.actors.find((a) => a.id === actorId);
      if (!actor || !tl.story.cast[actor.id]) throw new Error(`actor ${actorId ?? "(missing)"} is absent from shot or cast`);
      if (shot.actors.filter((a) => a.id === actor.id).length !== 1) throw new Error(`ambiguous actor ${actor.id}`);
      const start = Math.max(0, Math.ceil(r.tIn * fps - shot.from)), end = Math.min(shot.duration - 1, Math.floor(r.tOut * fps - shot.from));
      if (end < start) throw new Error("action has no rendered frame");
      const mid = Math.round((start + end) / 2), sampleFrames = [...new Set([start, mid, end])];
      frames.push(...sampleFrames.map((f) => shot.from + f));
      const stateAt = (f: number) => resolveActors(shot, { horizon: 1000 }, f, shot.duration, fps).find((a) => a.a.id === actor.id)!;
      if (sampleFrames.some((f) => stateAt(f).opacity < 0.5 || stateAt(f).sMul < 0.3)) bad.push("actor is hidden/entering/leaving during action");
      const beats = shot.beatsResolved.filter((b) => (b.actor ?? shot.actors[0]?.id) === actor.id);
      const inWindow = (f: number) => (shot.from + f) / fps >= r.tIn - TOL && (shot.from + f) / fps <= r.tOut + TOL;
      const contacts = beats.filter((b) => (r.action === "knock" ? b.sfx === "knock" : b.aim) && inWindow(b.frame));
      if (r.action === "knock" || (r.action === "walk" && r.cueWords?.some((w) => normalize(w) === "chạm"))) {
        if (!shot.aim?.surface || r.target !== shot.aim.surface || (shot.aim.actor ?? shot.actors[0]?.id) !== actor.id) throw new Error("target must match aim.surface bound to the actual actor and instantiated glass");
        if (contacts.length !== (r.count ?? 1)) bad.push(`${contacts.length} contacts in this clause, expected ${r.count ?? 1}`);
        const unique = [...new Set(contacts.map((b) => b.frame))].sort((a, b) => a - b);
        if (unique.length !== contacts.length || unique.some((f, i) => i > 0 && f - unique[i - 1] < 4)) bad.push("duplicate/adjacent contacts cannot be separate readable strikes");
        for (const beat of contacts) {
          for (const delta of [-2, -1, 0, 1, 2]) if (beat.frame + delta >= 0 && beat.frame + delta < shot.duration) frames.push(shot.from + beat.frame + delta);
          const rig = rigAt(shot, actor.id, beat.frame), af = samplePoleAim(shot, tl.locations![shot.location!], tl.objects ?? {}, rig, beat.frame, fps);
          if (!af) throw new Error("actor does not hold a rendered knockpole at contact");
          if (r.action === "knock" && rig.state.pose !== "hammer") bad.push("contact has no hammer pose");
          if (r.action === "knock" && !tl.sfx.some((s) => s.name === "knock" && Math.abs(s.frame - shot.from - beat.frame) <= 1)) bad.push("contact has no matching audio cue");
          if (af.targetDepth <= 0.2 || !af.glassPolygon.every(visible)) bad.push("actual glass is behind camera/out of frame");
          const error = distance(af.tipCorrected, af.glassScreen);
          if (!pointInPolygon(af.tipCorrected, af.glassPolygon) || error > 6) bad.push(`pole misses glass centre by ${error.toFixed(1)}px; fix placement instead of stretching`);
          const surface = surfaceOf(resolvePart(tl.locations![shot.location!], tl.objects ?? {}, r.target!, (shot.from + beat.frame) / fps));
          if (sceneryOf(tl.locations![shot.location!], tl.objects ?? {}).reach(viewFor(shot, beat.frame).from, surface.center) < 0.98) bad.push("glass is occluded by scenery");
          ev.push(`f${shot.from + beat.frame}: ${r.target}, tip error ${error.toFixed(1)}px, fixed pole scale ${af.lenCorrected}`);
        }
        for (let i = 1; i < unique.length; i++) {
          const f = Math.floor((unique[i - 1] + unique[i]) / 2), rig = rigAt(shot, actor.id, f);
          const af = samplePoleAim(shot, tl.locations![shot.location!], tl.objects ?? {}, rig, f, fps)!;
          if (distance(af.tipCorrected, af.glassScreen) < 12) bad.push(`no visible retraction between contacts at f${shot.from + f}`);
          frames.push(shot.from + f);
        }
      }
      if (r.action === "walk") {
        const d = Math.abs(stateAt(end).x - stateAt(start).x) / W;
        if (d < 0.08 || !stateAt(mid).walking) bad.push(`no readable walk inside this clause (${d.toFixed(3)} stage-x)`);
        ev.push(`clause displacement ${d.toFixed(3)} stage-x, walking=${stateAt(mid).walking}`);
      } else if (r.action === "sweep-pole") {
        // "Lướt qua" is a pass-by, NOT a contact: no aim, no contact beat, no
        // knock SFX. The pole must travel past the window continuously while
        // the neighbour stays asleep; the target binds DIRECTLY to the surface
        // for the pass/occlusion check (r.target, never shot.aim).
        const d = Math.abs(stateAt(end).x - stateAt(start).x) / W;
        if (d < 0.08 || !stateAt(mid).walking) bad.push(`no readable walk inside this clause (${d.toFixed(3)} stage-x)`);
        ev.push(`clause displacement ${d.toFixed(3)} stage-x, walking=${stateAt(mid).walking}`);
        if (beats.some((b) => b.sfx === "knock" && inWindow(b.frame)) || beats.some((b) => b.aim && inWindow(b.frame))) bad.push("sweep must not strike or aim at the glass like a knock");
        if (tl.sfx.some((s) => s.name === "knock" && s.frame >= shot.from + start && s.frame <= shot.from + end)) bad.push("knock audio during a sweep");
        const loc = tl.locations![shot.location!];
        const glass = surfaceOf(resolvePart(loc, tl.objects ?? {}, r.target!, (shot.from + mid) / fps));
        const project = projector(viewFor(shot, mid));
        const corners = glass.corners.map((q) => project(q));
        const gx0 = Math.min(...corners.map((q) => q.x)), gx1 = Math.max(...corners.map((q) => q.x));
        const gy0 = Math.min(...corners.map((q) => q.y)), gy1 = Math.max(...corners.map((q) => q.y));
        if (gx0 < 0 || gx1 > W || gy0 < 0 || gy1 > H) bad.push("sweep window is not fully in frame at mid clause");
        // The pass itself is measured in WORLD x (camera-independent: the drift
        // camera follows the walker, so the glass rect slides on screen): the
        // actor's foot must travel past the glass centre between clause start
        // and end. Screen space only proves the pass stays visible (below).
        const glassCentreX = glass.center[0];
        const footWorldX = (f: number) => rigAt(shot, actor.id, f).foot[0];
        const crosses = (footWorldX(start) < glassCentreX && footWorldX(end) > glassCentreX) || (footWorldX(start) > glassCentreX && footWorldX(end) < glassCentreX);
        if (!crosses) bad.push(`actor does not pass the window (foot world x ${footWorldX(start).toFixed(2)} -> ${footWorldX(end).toFixed(2)}, glass centre ${glassCentreX.toFixed(2)})`);
        const poleScale = shot.poleScale ?? shot.aim?.poleScale ?? 1;
        for (const f of sampleFrames) {
          const rig = rigAt(shot, actor.id, f);
          const mirror = rig.state.facing === "left" ? -1 : 1;
          const handM: V2 = [mirror * rig.rig.hand[0], rig.rig.hand[1]];
          const tipLocal = poleTipLocal(handM, rig.rig.tilt, rig.rig.swing, mirror);
          const tip: V2 = [handM[0] + (tipLocal[0] - handM[0]) * poleScale, handM[1] + (tipLocal[1] - handM[1]) * poleScale];
          const tipScreen = toScreen(rig.card, rig.lean, tip);
          if (!visible(tipScreen)) { bad.push(`pole tip leaves the frame at f${shot.from + f}`); break; }
          if (!visible(rig.head)) { bad.push(`actor head leaves the frame at f${shot.from + f}`); break; }
          frames.push(shot.from + f);
        }
        ev.push(`sweep past glass centre x=${glassCentreX.toFixed(2)}, foot world x ${footWorldX(start).toFixed(2)} -> ${footWorldX(end).toFixed(2)}, glass ${gx0.toFixed(0)}..${gx1.toFixed(0)}px at mid`);
        partial.push("inspect pole sweep past window and sleeper still asleep in rendered sequence");
      } else if (r.action === "lower-pole") {
        // stand/wait alone never proves a retraction (E22 #16): the pole must
        // visibly travel from a raised/working pose to a lowered/carry pose
        // inside the clause, driven by a pose beat at/after the cue word.
        if (stateAt(start).holding !== "knockpole" && stateAt(end).holding !== "knockpole") bad.push("actor is not holding a knockpole to lower");
        const RAISED = ["hammer", "holdUp", "reach", "point"], LOWERED = ["carryPole", "stand", "walk", "hold"];
        if (!RAISED.includes(stateAt(start).pose)) bad.push(`pole is not raised at clause start (pose ${stateAt(start).pose})`);
        if (!LOWERED.includes(stateAt(end).pose)) bad.push(`pole is not lowered at clause end (pose ${stateAt(end).pose})`);
        const change = beats.filter((b) => b.pose && inWindow(b.frame) && b.frame > start && b.frame <= end);
        if (!change.length) bad.push("no pose change lowers the pole inside clause");
        if (r.cueWords?.length) {
          const cue = shot.words.find((w) => r.cueWords!.some((c) => normalize(w.text) === normalize(c)) && w.start >= r.tIn - TOL && w.end <= r.tOut + TOL);
          if (!cue) bad.push(`cue word ${r.cueWords.join("/")} not found in clause`);
          else {
            const cueFrame = Math.round(cue.start * fps - shot.from);
            if (!change.some((b) => b.frame >= cueFrame - 1)) bad.push(`pole lowering starts before cue word ${cue.text} (f${shot.from + cueFrame})`);
          }
        }
        if (beats.some((b) => b.sfx === "knock" && inWindow(b.frame))) bad.push("knock during pole lowering");
        // A pose-name change alone is not a lowering (E22 #16, Bệ Hạ verdict on
        // image: the pole stayed in front of the face). Measure the real rig:
        // wrist and pole tip must both drop >=60px relative to the head between
        // clause start and end (camera-invariant). No drop = FAIL, not PARTIAL.
        const poleScale = shot.poleScale ?? shot.aim?.poleScale ?? 1;
        const dropOf = (f: number): { wrist: number; tip: number } => {
          const rig = rigAt(shot, actor.id, f);
          const mirror = rig.state.facing === "left" ? -1 : 1;
          const handM: V2 = [mirror * rig.rig.hand[0], rig.rig.hand[1]];
          const tipLocal = poleTipLocal(handM, rig.rig.tilt, rig.rig.swing, mirror);
          const tip: V2 = [handM[0] + (tipLocal[0] - handM[0]) * poleScale, handM[1] + (tipLocal[1] - handM[1]) * poleScale];
          const tipScreen = toScreen(rig.card, rig.lean, tip);
          return { wrist: rig.wrist[1] - rig.head[1], tip: tipScreen[1] - rig.head[1] };
        };
        const d0 = dropOf(start), d1 = dropOf(end);
        if (d1.wrist - d0.wrist < 60) bad.push(`wrist does not drop when lowering the pole (${(d1.wrist - d0.wrist).toFixed(0)}px vs head, need >=60px)`);
        if (d1.tip - d0.tip < 60) bad.push(`pole tip does not drop when lowering the pole (${(d1.tip - d0.tip).toFixed(0)}px vs head, need >=60px)`);
        ev.push(`pole ${stateAt(start).pose} -> ${stateAt(end).pose} inside clause, wrist drop ${(d1.wrist - d0.wrist).toFixed(0)}px, tip drop ${(d1.tip - d0.tip).toFixed(0)}px vs head`);
        partial.push("inspect pole lowering in rendered sequence");
      } else if (r.action === "handover") {
        if (!r.giver || r.giver === actor.id || !r.prop || r.target !== `actor:${actor.id}`) throw new Error("handover needs giver, receiver actor, prop, target actor:<receiver>");
        const drop = shot.beatsResolved.filter((b) => (b.actor ?? shot.actors[0]?.id) === r.giver && b.dropHolding && inWindow(b.frame));
        const take = beats.filter((b) => b.holding === r.prop && inWindow(b.frame));
        if (drop.length !== 1 || take.length !== 1 || drop[0]?.frame !== take[0]?.frame) bad.push("need one simultaneous give/take inside clause");
        else {
          const f = take[0].frame, giver = rigAt(shot, r.giver, Math.max(0, f - 1)), now = rigAt(shot, r.giver, f), receiver = rigAt(shot, actor.id, f);
          if (!f || giver.state.holding !== r.prop || receiver.state.holding !== r.prop || now.state.holding !== undefined) bad.push("prop ownership is not conserved");
          const gap = distance(now.held, receiver.held);
          if (gap > 18 || !visible(now.held) || !visible(receiver.held)) bad.push(`handover hands hidden/separated (${gap.toFixed(1)}px); metadata swap teleports prop`);
          frames.push(shot.from + f - 1, shot.from + f, Math.min(shot.from + shot.duration - 1, shot.from + f + 1));
          ev.push(`transfer f${shot.from + f}, grip gap ${gap.toFixed(1)}px`);
        }
      } else if (["listen", "wait", "stand"].includes(r.action)) {
        if (beats.some((b) => b.sfx === "knock" && inWindow(b.frame))) bad.push("knock during quiet state");
        for (let f = start; f <= end; f++) if (stateAt(f).pose === "hammer" || stateAt(f).walking) { bad.push(`actor swings/walks during ${r.action} at f${shot.from + f}`); break; }
        ev.push(`quiet state checked throughout f${shot.from + start}..${shot.from + end}`);
      } else if (r.action === "pull-blanket") {
        const match = /^prop:(\d+)$/.exec(r.target!), pi = match ? Number(match[1]) : -1, p = shot.props[pi];
        if (!p || p.type !== "blanket" || p.count !== 1) throw new Error("target needs one instantiated prop:N blanket");
        if (!p.moves || p.moves.length < 2) throw new Error("blanket is static");
        if (!actor.grip || actor.grip.prop !== pi || actor.grip.from > start / fps || actor.grip.to < end / fps) bad.push("right hand is not constrained to this blanket for the pull interval");
        if (actor.grip && blanketEdgeDistance(actor.grip.point) > 12) bad.push("grip is inside the blanket instead of on its curved pulling edge");
        const a = propMoveAt(p.moves, start / fps), b = propMoveAt(p.moves, end / fps);
        if (Math.abs(a.dx - b.dx) < 0.05 && Math.abs(a.dy - b.dy) < 5) bad.push("blanket does not move inside clause");
        if (stateAt(start).pose !== "lie" || stateAt(end).pose !== "liePull") bad.push("pull needs change from lie to liePull inside clause");
        const polygon = (f: number, shape: readonly ScreenPoint[] = BLANKET_GEOMETRY.interior): V2[] => {
          const rig = rigAt(shot, actor.id, f), stand = planFor(shot).props[pi] ?? p, mv = propMoveAt(p.moves, f / fps);
          const wp = worldOf(planFor(shot).axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE), q = rig.project(wp), up = rig.project([wp[0], wp[1] + 0.6, wp[2]]);
          const lean = Math.atan2(up.x - q.x, q.y - up.y) * 180 / Math.PI;
          return shape.map(([x, y]) => toScreen({ ...q, s: q.s * p.scale * mv.scaleMul }, lean + p.rotate + mv.rot, [x, y]));
        };
        if (pointInPolygon(rigAt(shot, actor.id, start).head, polygon(start))) bad.push("head already covered before pull");
        if (!pointInPolygon(rigAt(shot, actor.id, end).head, polygon(end))) bad.push("blanket never covers real head");
        const endRig = rigAt(shot, actor.id, end), stand = planFor(shot).props[pi] ?? p, mv = propMoveAt(p.moves, end / fps);
        const clothDepth = endRig.project(worldOf(planFor(shot).axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE)).depth;
        if (clothDepth >= endRig.screen.depth - 1e-4) bad.push("blanket is drawn behind the head; 2D overlap alone is not occlusion");
        for (let f = start; f <= end; f++) {
          const rig = rigAt(shot, actor.id, f);
          if (!rig.gripPoint || distance(rig.wrist, rig.gripPoint) > 1) { bad.push(`hand slips off blanket at f${shot.from + f}`); frames.push(shot.from + f); break; }
          const hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, f, fps, rig.strikes);
          if (rig.screen.depth <= 0.2 || !circleInFrame(hc.centre, hc.radius, W, H) || !circleInFrame(rig.wrist, CONTACT_HAND.radius * rig.card.s, W, H) || !pointsInFrame([rig.rightArm.start, rig.rightArm.control, rig.rightArm.end], W, H) || !pointsInFrame(polygon(f, BLANKET_GEOMETRY.bounds), W, H)) {
            bad.push(`pull cropped at f${shot.from + f}: keep head location, grip and whole blanket in frame even after the face is covered`);
            frames.push(shot.from + f); break;
          }
        }
        ev.push("actual lying head and transformed blanket checked before/after clause");
        partial.push("inspect hand grip and blanket occlusion in rendered sequence");
      } else if (r.action === "pull-curtain") {
        if (!r.signalTarget || !shot.location) throw new Error("needs curtain target and signalTarget in actual location");
        const loc = tl.locations![shot.location], curtain = resolvePart(loc, tl.objects ?? {}, r.target!, r.tIn), arm = resolvePart(loc, tl.objects ?? {}, r.signalTarget, r.tIn);
        const ca = curtain.part.anim, wa = arm.part.anim;
        if (!ca || ca.kind !== "slideX" || Math.abs(ca.dx ?? 0) < 0.5 || !wa || wa.kind !== "waveZ" || Math.abs(wa.amp ?? 20) < 10 || (wa.freq ?? 2) <= 0) throw new Error("curtain/signal lacks readable slide and wave");
        if (ca.t0 < r.tIn - TOL || ca.t1 > r.tOut + TOL || wa.t0 < ca.t1 || wa.t1 > r.tOut + TOL) bad.push("required order: open curtain, signal, walk");
        const walkStart = shot.from / fps + (actor.moveDelay ?? 0);
        if (actor.moveTo === undefined || Math.abs(actor.moveTo - actor.x) < 0.08 || walkStart < wa.t1 || walkStart > r.tOut + TOL) bad.push("actor never walks after signal inside clause");
        if (Math.abs(animOffset(curtain.part, ca.t1 + 0.1).dx - (ca.dx ?? 0)) > 1e-6) bad.push("curtain resets after opening");
        for (const [ref, t0, t1] of [[r.target!, ca.t0, ca.t1], [r.signalTarget, wa.t0, wa.t1]] as const) {
          let motion = 0;
          const first = Math.ceil(t0 * fps), last = Math.floor(t1 * fps);
          for (let absolute = first; absolute <= last; absolute++) {
            const t = absolute / fps, f = Math.max(0, Math.min(shot.duration - 1, absolute - shot.from)), q = resolvePart(loc, tl.objects ?? {}, ref, t);
            const surface = surfaceOf(q), project = projector(viewFor(shot, f)), s = project(surface.center);
            if (s.depth <= 0.2 || !visible([s.x, s.y])) bad.push(`${ref} is outside picture`);
            motion = Math.max(motion, animatedPointDisplacement(q, [q.part.box ? q.part.box[0] / 2 : 0.3, q.part.box?.[1] ?? 0.5, 0], t, project, t0));
            if (absolute === first || absolute === last || absolute % 3 === 0) frames.push(shot.from + f);
          }
          const minimum = ref === r.signalTarget ? 24 : 12;
          if (motion < minimum) bad.push(`${ref} moves only ${motion.toFixed(1)}px from its resting pose through the same camera (<${minimum}px); camera pan does not count as a signal`);
          ev.push(`${ref}: animation-only projected displacement ${motion.toFixed(1)}px`);
        }
        if (!r.subjectTarget) bad.push("pull-curtain requires subjectTarget bound to the revealed guest head; a waving arm alone is not a readable person");
        else {
          const head = resolvePart(loc, tl.objects ?? {}, r.subjectTarget, wa.t0);
          if (head.path === curtain.path || head.path === arm.path) bad.push("guest head must be distinct from curtain and signal arm");
          else subject(shot, r.subjectTarget, wa.t0, wa.t1);
        }
        // The street actor is needed when he walks AFTER the signal, not while
        // the camera is legitimately framing the upstairs guest.
        for (let f = Math.max(0, Math.ceil(walkStart * fps - shot.from)); f <= end; f++) {
          const rig = rigAt(shot, actor.id, f), hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, f, fps, rig.strikes);
          if (rig.screen.depth <= 0.2 || !circleInFrame(hc.centre, hc.radius, W, H)) { bad.push(`walking actor head cropped after guest signal at f${shot.from + f}`); frames.push(shot.from + f); break; }
        }
        ev.push(`bound curtain ${r.target}, signal ${r.signalTarget}, walk ${walkStart.toFixed(2)}s`);
        partial.push("inspect revealed guest, signal and occlusion in rendered sequence");
      } else if (r.action === "sleep") {
        for (let f = start; f <= end; f++) {
          if (!["lie", "liePull"].includes(stateAt(f).pose) || stateAt(f).expression !== "sleepy") { bad.push("sleep needs the actual lying sleepy actor, or a bound scenery head target plus coverTarget; a street walker cannot represent the sleeper"); break; }
          if (shot.location) {
            const rig = rigAt(shot, actor.id, f), hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, f, fps, rig.strikes);
            if (rig.screen.depth <= 0.2 || !circleInFrame(hc.centre, hc.radius, W, H) || 2 * hc.radius < SUBJECT_MIN_PIXELS) { bad.push(`sleeping actor head too small/cropped at f${shot.from + f}`); frames.push(shot.from + f); break; }
          }
        }
        if (!bad.length) ev.push("actual sleeping actor checked throughout clause");
        partial.push("inspect the actual lying face, bed and occlusion throughout this rendered clause");
      } else if (r.action === "yawn") {
        if (!sampleFrames.some((f) => stateAt(f).expression === "yawn")) bad.push("armsUp alone is not a yawn: use animated yawn face");
        else ev.push("animated open-mouth yawn face in clause");
        if (r.count !== undefined) {
          // A yawner counts only when their face is actually readable on
          // screen. A hidden actor — off-frame, faded out, behind scenery,
          // or with their head mostly covered by an actor drawn in front —
          // never counts toward the plural (E22 #17: the check used to count
          // 3 yawners while the picture clearly shows 2; the third one's
          // face is half covered by the worker in front of them).
          const visibleYawn = (id: string, f: number): boolean => {
            const st = resolveActors(shot, { horizon: 1000 }, f, shot.duration, fps).find((s) => s.a.id === id);
            if (!st || st.expression !== "yawn" || st.opacity < 0.5 || st.sMul < 0.3) return false;
            const rig = rigAt(shot, id, f);
            const hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, f, fps, rig.strikes);
            if (!(rig.screen.depth > 0.2 && circleInFrame(hc.centre, hc.radius, W, H))) return false;
            if (shot.location && tl.locations?.[shot.location]) {
              const eye = viewFor(shot, f).from;
              const headW: [number, number, number] = [rig.foot[0], rig.foot[1] + 1.5, rig.foot[2]];
              if (sceneryOf(tl.locations[shot.location]!, tl.objects ?? {}).reach(eye, headW) < 0.98) return false;
            }
            for (const other of shot.actors) {
              if (other.id === id) continue;
              const oRig = rigAt(shot, other.id, f);
              if (!(oRig.screen.depth < rig.screen.depth - 0.05)) continue; // only actors drawn in front can cover
              const oHc = headCircleFromState(oRig.state, tl.story.cast, oRig.screen, oRig.lean, f, fps, oRig.strikes);
              if (headCover(hc.centre, hc.radius, oHc.centre, oHc.radius) >= 0.1) return false;
            }
            return true;
          };
          const yawners = new Set<string>();
          for (const a of shot.actors) for (const f of sampleFrames) if (visibleYawn(a.id, f)) yawners.add(a.id);
          if (yawners.size < r.count) bad.push(`${yawners.size} visible actor(s) yawning in clause, expected ${r.count} (hidden actors do not count)`);
          else ev.push(`${yawners.size} visible actors yawning`);
        }
      }
      if (shot.location && tl.locations?.[shot.location] && r.action !== "pull-blanket" && r.action !== "pull-curtain") {
        // Head in frame means the whole drawn head — circle + expression pop +
        // outline from the shared helper — not just its centre point.
        if (!sampleFrames.every((f) => { const rig = rigAt(shot, actor.id, f); const hc = headCircleFromState(rig.state, tl.story.cast, rig.screen, rig.lean, f, fps, rig.strikes); return rig.screen.depth > 0.2 && circleInFrame(hc.centre, hc.radius, W, H); })) bad.push("actor head out of frame/behind camera");
      } else if (!shot.location) partial.push("inspect actual 2D camera/occlusion");
      extras();
    } catch (e) { bad.push((e as Error).message); }
    finally { rows.push({ sentence: r.sentence, action: r.action, status: bad.length ? "FAIL" : partial.length ? "PARTIAL" : "PASS", evidence: [...ev, ...bad, ...partial], frames: [...new Set(frames)].sort((a, b) => a - b) }); }
  }
  tl.shots.forEach((shot, si) => shot.beatsResolved.filter((b) => b.sfx === "knock").forEach((beat) => {
    const t = (shot.from + beat.frame) / fps, id = beat.actor ?? shot.actors[0]?.id;
    const owners = actions.filter((r) => r.action === "knock" && r.shot === si && (r.actor ?? shot.actors[0]?.id) === id && t >= r.tIn - TOL && t <= r.tOut + TOL);
    if (owners.length !== 1) rows.push({ sentence: 0, action: "stray-knock", status: "FAIL", evidence: [`f${shot.from + beat.frame}: knock belongs to ${owners.length} clauses`] });
  }));
  for (const cue of tl.sfx.filter((s) => s.name === "knock")) if (!tl.shots.some((s) => s.beatsResolved.some((b) => b.sfx === "knock" && Math.abs(s.from + b.frame - cue.frame) <= 1))) rows.push({ sentence: 0, action: "stray-sfx", status: "FAIL", evidence: [`f${cue.frame}: knock audio without visual event`] });
  return resultOf(rows);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try {
    const [tlPath, actPath] = process.argv.slice(2);
    if (!tlPath || !actPath) throw new Error("usage: tsx scripts/qa/action-check.ts <timeline.json> <actions.json>");
    const res = checkActions(JSON.parse(fs.readFileSync(tlPath, "utf8")), JSON.parse(fs.readFileSync(actPath, "utf8")).actions);
    console.log(JSON.stringify(res, null, 2));
    console.log("Structural checks only. Visual/audio review of this render is still required.");
    process.exitCode = res.ok ? 0 : 1;
  } catch (e) { console.error((e as Error).message); process.exitCode = 2; }
}
