// Shared head/rig geometry — the exact transforms the renderer draws, factored pure
// so the camera scorer (stage.ts), the probes and the action QC all use the SAME
// numbers. Nothing here guesses: pose blend, build, facing, scale, entrance,
// lying transform and expression pop all come from the resolved actor state.
//
// Head envelope (Character.tsx): the head is a circle r=68 inside
// <g transform="translate(0 headY) rotate(...) scale(b.head * pop)"> with
// strokeWidth SW=6.5 (line 139), so the stroke is scaled by the group too and the
// drawn envelope is (68 + 6.5/2) * head * pop in rig units — NOT a constant 72 at
// every frame. pop = 1 + 0.07*sin(exprAge/8 * PI) while exprAge < 8 (line 129),
// 1 otherwise; exprAge is frames since the expression changed (actorState).
// The centre is rightHand().head through characterPoint (facing mirror +
// lie/liePull rotate(-90)+translate(0,-60)), projected with the view's lean.
import { BUILD } from "../character/build";
import type { Character, ResolvedShot } from "../schema";
import { aimForFrame, characterPoint, hashSeed, rightHand, toScreen, type AimFrameInput, type HandOpts, type V2 } from "./aim";
import type { ActorState } from "../scene/actorState";
import type { LocationData, Objects } from "./schema";
import { resolvePart, surfaceOf } from "./targets";

export const HEAD_R = 58; // Character.tsx — v31 rounded bean head half-width, rig units
export const HEAD_OUTLINE_HALF = 4.6 / 2; // Character.tsx — SW=4.6, half on each side

export type HeadCircleInput = {
  pose: string;
  prevPose?: string;
  poseAge?: number;
  seated?: boolean;
  prevSeated?: boolean;
  seatedDrop?: number;
  build: { bw: number; bh: number; leg: number; head?: number; scale?: number };
  seed?: number;
  t?: number;
  walking?: number;
  strikeTimes?: number[];
  facing?: "left" | "right" | "front";
  /** Frames since the expression changed (actorState.exprAge, 999 = settled). */
  exprAge?: number;
  /** Foot point on screen, from the view being tried. */
  footScreen: { x: number; y: number; s: number };
  leanDeg?: number;
  actorScale?: number;
  sMul?: number;
};

/** Expression pop exactly as Character.tsx:129 draws it. */
export const headPop = (exprAge: number | undefined): number =>
  exprAge !== undefined && exprAge < 8 ? 1 + 0.07 * Math.sin((exprAge / 8) * Math.PI) : 1;

/** Drawn head envelope: centre + outer radius (circle + pop + outline), screen px. */
export function headCircle(o: HeadCircleInput): { centre: V2; radius: number } {
  const rig = rightHand({
    pose: o.pose as never,
    prevPose: o.prevPose as never,
    poseAge: o.poseAge ?? 999,
    seated: o.seated,
    prevSeated: o.prevSeated,
    seatedDrop: o.seatedDrop,
    build: o.build,
    seed: o.seed ?? 0,
    t: o.t ?? 0,
    walking: o.walking ?? 0,
    strikeTimes: o.strikeTimes ?? [],
    facing: o.facing,
  });
  const cardS = o.footScreen.s * (o.actorScale ?? 1) * (o.sMul ?? 1);
  const centre = toScreen(
    { x: o.footScreen.x, y: o.footScreen.y, s: cardS },
    o.leanDeg ?? 0,
    characterPoint(rig.head, o.pose as never, o.facing),
  );
  const radius = (HEAD_R + HEAD_OUTLINE_HALF) * (o.build.head ?? 1) * headPop(o.exprAge) * cardS;
  return { centre, radius };
}

export const buildOf = (cast: Record<string, Character> | undefined, id: string) => {
  const b = cast?.[id]?.build;
  return (b ? BUILD[b] : undefined) ?? BUILD.normal;
};

/** Head circle from a resolved actor state — the same state the renderer samples. */
export function headCircleFromState(
  state: ActorState,
  cast: Record<string, Character> | undefined,
  footScreen: { x: number; y: number; s: number },
  leanDeg: number,
  frame: number,
  fps: number,
  strikeTimes: number[],
): { centre: V2; radius: number } {
  return headCircle({
    pose: state.pose,
    prevPose: state.prevPose,
    poseAge: state.poseAge,
    seated: state.seated,
    prevSeated: state.prevSeated,
    seatedDrop: state.seatedDrop,
    build: buildOf(cast, state.a.id),
    seed: hashSeed(state.a.id),
    t: frame / fps,
    walking: state.walking,
    strikeTimes,
    facing: state.facing,
    exprAge: state.exprAge,
    footScreen,
    leanDeg,
    actorScale: state.a.scale,
    sMul: state.sMul,
  });
}

/** HandOpts from a resolved actor state — the same state the renderer samples:
 * real pose blend, real build, real facing (incl. walk-direction override),
 * real walking flag, real strike schedule. Never guess walking from moveTo. */
export function handOptsFromState(
  state: ActorState,
  cast: Record<string, Character> | undefined,
  frame: number,
  fps: number,
  strikeTimes: number[],
): HandOpts {
  return {
    pose: state.pose,
    prevPose: state.prevPose,
    poseAge: state.poseAge,
    seated: state.seated,
    prevSeated: state.prevSeated,
    seatedDrop: state.seatedDrop,
    build: buildOf(cast, state.a.id),
    seed: hashSeed(state.a.id),
    t: frame / fps,
    walking: state.walking,
    strikeTimes,
    facing: state.facing,
  };
}

type PoleViewSample = {
  state: ActorState;
  frame: number;
  project: AimFrameInput["project"];
  /** Raw projected foot scale. Actor scale and entrance are applied here once. */
  footScreen: AimFrameInput["footScreen"];
  leanDeg: number;
  /** Renderer may supply its resolved cloth-grip hand constraint. */
  hand?: HandOpts;
};

/** Rendered pole length for a shot: the aim frame's fixed scale when the shot
 * aims, else the shot's own declared poleScale (or its aim's), else 1. A no-aim
 * shot must NOT silently shrink the pole back to 1 across a cut from a longer
 * pole — the length is a property of the tool, not of having an aim target. */
export function poleLengthFor(shot: ResolvedShot, af: { lenCorrected: number } | undefined): number {
  return af?.lenCorrected ?? shot.poleScale ?? shot.aim?.poleScale ?? 1;
}

/** One pole calculation for camera scoring, renderer, QC and probes. The
 * closure caches only the bound surface per frame in this shot/plan; every
 * camera still projects it afresh. It never calls planShot or imports stage. */
export function createPoleAimSampler(shot: ResolvedShot, location: LocationData, objects: Objects, cast: Record<string, Character> | undefined, fps: number) {
  if (!Number.isFinite(fps) || fps <= 0) throw new Error("invalid pole sampler fps");
  const actorId = shot.aim?.actor ?? shot.actors[0]?.id;
  const beats = shot.beatsResolved.filter((b) => (b.actor ?? shot.actors[0]?.id) === actorId);
  const strikes = beats.filter((b) => b.sfx === "knock").map((b) => b.frame / fps);
  const contacts = beats.filter((b) => b.sfx === "knock" || b.aim).map((b) => b.frame / fps);
  const surfaces = new Map<number, ReturnType<typeof surfaceOf>>();
  return ({ state, frame, project, footScreen, leanDeg, hand }: PoleViewSample) => {
    if (!shot.aim || state.a.id !== actorId || state.holding !== "knockpole") return undefined;
    if (!Number.isFinite(frame)) throw new Error("invalid pole sampler frame");
    if (state.pose === "lie" || state.pose === "liePull" || state.a.flip) throw new Error("pole aim does not support a lying or tumbling actor");
    const grip = state.a.grip;
    if (!hand && grip && frame / fps >= grip.from && frame / fps <= grip.to) throw new Error("pole scorer needs a resolved hand constraint for an active prop grip");
    let surface: ReturnType<typeof surfaceOf> | undefined;
    if (shot.aim.surface) {
      surface = surfaces.get(frame);
      if (!surface) {
        surface = surfaceOf(resolvePart(location, objects, shot.aim.surface, (shot.from + frame) / fps));
        surfaces.set(frame, surface);
      }
    }
    return aimForFrame({
      project, footScreen: { ...footScreen, s: footScreen.s * state.a.scale * state.sMul }, leanDeg,
      mirror: state.facing === "left" ? -1 : 1,
      hand: hand ?? handOptsFromState(state, cast, frame, fps, strikes),
      targetWorld: surface?.center ?? shot.aim.target, surfaceCorners: surface?.corners,
      contactsSec: contacts, frameRel: frame, fps, poleScale: shot.poleScale ?? shot.aim?.poleScale,
    });
  };
}
