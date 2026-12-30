// Puts a story shot into a 3D location: where the stage is, where the camera flies, and how a point in the world lands on the screen.
//
// The camera is never parked. Every shot is split into set-ups (the timeline decides when, on words and beats).
// For each set-up this file picks an angle that (1) keeps the lead in view, (2) stays out of walls, trees and the ground,
// (3) differs from the set-up before it, and (4) for at least one set-up per shot has a light source in the picture.
// Inside a set-up the camera keeps drifting; between set-ups it flies. Between shots in the same place it flies as well,
// so the picture is one continuous move instead of a row of cuts.
import * as THREE from "three";
import { PROPS } from "../catalog";
import { H, INSERT_SHARE, SAFE, SIGN_LIFT, W, clamp, ease, easeOut, hashStr, lerp, minJerk, rand, canvasSize, safeZoneFor, type VideoFormat } from "../theme";
export { INSERT_SHARE };
import type { Character, ResolvedShot } from "../schema";
import { resolveActors, type ActorState } from "../scene/actorState";
import { actorMoveAt } from "../scene/propMoves";
import { circleInFrame, pointsInFrame } from "../scene/readability";
import { headCircleFromState, createPoleAimSampler } from "./rigGeometry";
import { partInstances, resolvePart, surfaceOf } from "./targets";
import { cardBox } from "../fx/insertLayout";
import type { LocationData, Objects } from "./schema";
import { objectSize, sceneryOf, signsOfObject, type Scenery, type Sign } from "./bounds";

export type V3 = [number, number, number];
export type View = { from: V3; look: V3; fov: number; roll: number };
export type Extra = {
  use: string;
  at: V3;
  turn: number | [number, number, number];
  scale: number;
  color?: string;
  state?: import("../events/schema").PropRenderState;
};

const HEIGHT = 1.7; // a stickman in metres
export const METRE = 362 / HEIGHT; // character drawing units per metre
export const STAGE_W = 4.2; // metres from x=0 to x=1 in a story
const STAGE_D = 3; // metres from z=0 to z=1 in a story
/** The 3D picture is drawn at exactly the frame size, pixel for pixel. (It used to be enlarged by 3 % to hide the edges of a blur. Nothing is blurred any more, and the enlargement itself softened every frame.) */
export const OVERSCAN = 1;
/** Frames a re-framing takes. Half of it lies before the word it lands on, half after. */
export const MOVE = 18; // v10 KINETIC CINEMA: 0.60s smooth cubic inOut flights (smooth for eye, raises motion.median >= 10%)
/** Frames the opening dive of the video takes (see `opening` in planShot). */
export const OPENING = 14;

export type Axes = { stage: V3; right: V3; back: V3 };

export const axesOf = (l: LocationData): Axes => {
  const c = l.camera;
  const bx = (c.from[0] + c.to[0]) / 2 - c.look[0], bz = (c.from[2] + c.to[2]) / 2 - c.look[2], n = Math.hypot(bx, bz) || 1;
  return { stage: l.stage, right: [bz / n, 0, -bx / n], back: [bx / n, 0, bz / n] };
};

/** Story coordinates (x 0..1, z 0..1) to metres. */
export const worldOf = ({ stage, right, back }: Axes, x: number, z: number, y = 0): V3 => {
  const a = (x - 0.5) * STAGE_W, b = (z - 0.45) * STAGE_D;
  return [stage[0] + right[0] * a + back[0] * b, stage[1] + y, stage[2] + right[2] * a + back[2] * b];
};

// ---------------------------------------------------------------- framing
export const LADDER = ["vast", "wide", "full", "medium", "close", "extreme"] as const;
export type Framing = (typeof LADDER)[number];
/** Stickman height as a share of the frame height. "vast" is the bean small inside a big world. v55: medium=0.55 (55-65% target) for bold portrait framing while preserving dutch/ots camera clearances. */
export const SIZE: Record<Framing, number> = { vast: 0.088, wide: 0.30, full: 0.44, medium: 0.55, close: 0.70, extreme: 0.80 };
const AIM: Record<Framing, number> = { vast: 0.5, wide: 0.5, full: 0.54, medium: 0.64, close: 0.84, extreme: 0.87 }; // which part of the body the camera frames

/** Share of the frame one bean covers when it stands `size` tall (0.44 = its drawn area over its height squared, for a 9:16 frame). */
export const BEAN_AREA = 0.44;
export const beanAreaFor = (format: VideoFormat = "9:16") => (format === "16:9" ? BEAN_AREA * ((9 / 16) / (16 / 9)) : BEAN_AREA);
/** The world must keep this share of the frame. The floor is 0.70; the planner aims above it. */
export const WORLD_TARGET = 0.74;
/** The least of the frame the planner leaves to the world in any picture. Above the floor of 0.70: the test renders measure a little less than the plan predicts (effects, held things). */
const WORLD_PLAN = 0.735;
/** The biggest a bean may be drawn so that the world still keeps its share of the frame. */
export const sizeCap = (beans: number, insertShare: number, format: VideoFormat = "9:16") =>
  Math.min(format === "16:9" ? 0.82 : 1, Math.sqrt(Math.max(0.0004, 1 - WORLD_TARGET - insertShare) / (beanAreaFor(format) * Math.max(1, beans))));

// ---------------------------------------------------------------- a camera position, described the way a camera operator would
/** Aim point, distance to it, compass angle around it (0 = the location's front), height angle, tilt of the horizon. Degrees. */
/** One camera position: what it aims at, from how far, from which side (az) and height (el), tilted by roll; lift is how far above the middle of the frame the subject sits. */
export type Comp = { at: V3; dist: number; az: number; el: number; roll: number; lift: number };
export type Setup = {
  from: number; to: number; a: Comp; b: Comp; framing: Framing; size: number; lit: boolean; light: string | null;
  /** The size the framing asked for. `size` is smaller when the camera had to step back for a sign or a group. */
  want: number;
  /** The share of the frame the world keeps in this set-up, worked out from where every bean, flat prop and card lands in it (0 to 1). */
  world: number;
  /** The camera jumps to this set-up instead of flying to it: a flight would have dragged a sign across the edge of the frame or behind a bean. */
  cut: boolean;
  /** After such a jump the camera arrives still moving (it settles over ARRIVE frames), when there is room for that. */
  arrive?: boolean;
  /** What becomes of every sign of the shot in this set-up. */
  signs: SignState[];
};
export type Plan = {
  setups: Setup[]; fov: number; axes: Axes; lit: boolean; smallest: number; vastFrames: number;
  /** where the camera dives in from at the start of the video (shot 0 only) */ opening?: Comp;
  /** The lettering of every sign that belongs to this shot. */
  signTexts: string[];
  /** For each of them: true when the story itself put the sign up in this shot (a prop), false when it is part of the place. */
  signOwn: boolean[];
  /** Where every prop of the shot stands (story x and z). A sign the story's own cast would cover has been moved (see planShot). */
  props: { x: number; z: number }[];
  /** True when a prop is left out of the picture at this frame: a sign of the story that no camera of its set-up can show whole (the last resort). */
  hidden: (prop: number, frame: number) => boolean;
  /** What becomes of every sign of the shot from a given camera at a given frame of the shot. `slack` makes the test stricter by that many px. */
  probe: (view: View, frame: number, slack?: number) => SignState[];
  /** What becomes of every bean of the shot from a given camera at a given frame. */
  beans: (view: View, frame: number, slack?: number) => BeanState[];
  /** What becomes of every active story prop of the shot from a given camera at a given frame. */
  probeProps?: (view: View, frame: number, slack?: number) => PropVisState[];
  /** How much stricter than the check the planner was for this shot, in px (see SLACK). */
  slack: number;
  /** The number of the shot in its story. */
  shotIndex: number;
  /** True when a camera here is above the ground, sees the lead, and spoils no sign. */
  ok: (c: Comp, frame: number) => boolean;
  /** True when the camera eye is above the floor with an unobstructed line of sight to the lead (no wall/tree clipping mid-flight). */
  clearEye: (c: Comp) => boolean;
  /** Active canvas dimensions & video format for this plan (default 1080x1920 9:16; 1920x1080 for 16:9). */
  w?: number;
  h?: number;
  format?: VideoFormat;
};

// ---------------------------------------------------------------- signs: lettering the viewer must be able to read
/**
 * In a finished frame a sign is either not in the picture at all ("out"), or whole, inside the safe zone and with nothing
 * in front of it ("safe"). The other three are defects: cut by the edge of the frame, outside the safe zone, covered.
 */
export type SignState = "out" | "safe" | "cut" | "unsafe" | "covered";
export const badSign = (s: SignState) => s === "cut" || s === "unsafe" || s === "covered";
/**
 * A bean is in the picture or out of it too. "cut": the edge of the frame runs through its head or its trunk.
 * "free": it is walking in, walking out or tumbling, and the edge may cut it on its way.
 */
export type BeanState = "in" | "out" | "cut" | "free";
/** Visibility of a story prop inside the rendered camera frame. */
export type PropVisState = "in" | "cut" | "out" | "hidden";
/** Clear space a sign keeps around itself, in px of the 1080 x 1920 frame. */
const SIGN_AIR = 12;
/**
 * The planner is stricter than the check by this many px: a sign it calls "out" is at least this far outside the frame, a sign it
 * calls "safe" at least this far inside the safe zone and away from any bean. The hand-held wobble and the shake of an impact
 * move the finished picture by up to about 20 px, and must not push a sign over a line.
 */
const SLACK = 26;
/** In a shot without an impact (no shake), only the hand-held wobble moves the picture, by 5 px at most: the planner is stricter by this much. */
const SLACK_CALM = 14;
type Box = [number, number, number, number]; // x0, y0, x1, y1 in frame px
const touches = (a: Box, b: Box, air = 0) => a[0] - air < b[2] && a[2] + air > b[0] && a[1] - air < b[3] && a[3] + air > b[1];

const UNITS = 362; // a standing bean, in drawing units
const WIDE_POSES = new Set(["armsUp", "wave", "point", "reach", "push", "holdUp", "shrug", "hips", "fall", "hammer", "cheer", "shockJump", "punch", "kick", "accuse", "dance", "hero", "holdUmbrella", "flashlight", "flex", "castSpell", "swordSlash", "shieldBlock", "summon", "levitate", "backAway", "selfie", "handSign", "barricade", "reachGlass", "protect", "dropMoney"]);
const TALL_POSES = new Set(["armsUp", "wave", "holdUp", "reach", "point", "cheer", "shockJump", "pointUp", "holdUmbrella", "summon", "levitate", "selfie", "dropMoney"]);
/** The room a bean takes, in its own drawing units (x to the right, y down, origin at the feet). Generous: hat, hair and raised arms included. */
const beanBox = (pose: string): Box => {
  if (pose === "lie" || pose === "liePull") return [-UNITS * 1.1, -180, 45, 8];
  const half = WIDE_POSES.has(pose) ? 160 : pose === "run" || pose === "walk" ? 122 : 108, top = TALL_POSES.has(pose) ? 1.3 : 1.16;
  return [-half, -UNITS * top, half, 8];
};
/** The lettered face of a labelled flat prop, in its drawing units. Only real signage is tracked: the label on a cup is not a sign. */
const LABEL_FACE: Record<string, Box> = { sign: [-136, -SIGN_LIFT - 146, 136, -SIGN_LIFT + 6], board: [-196, -346, 196, -94], arrowsign: [-104, -292, 104, -228], flag: [-4, -322, 128, -230], door: [-64, -324, 64, -276] };
/** Flat props big enough to hide a sign behind them. */
const BIG_FLAT = new Set(["car", "truck", "train", "ship", "boat", "rocket", "bed", "couch", "desk", "table", "shelf", "door", "tv", "board", "sign", "chart", "map"]);

const evSmooth = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};

type EventShotLike = Pick<ResolvedShot, "duration"> & Partial<Pick<ResolvedShot, "eventsResolved" | "props" | "actors">>;

/** Deterministic stage (dx, dz) contributed by causal events so camera planning tracks animated actors accurately. */
const actorEventPos = (shot: EventShotLike, a: ResolvedShot["actors"][number], frame: number): { dx: number; dz: number } => {
  const events = shot.eventsResolved;
  if (!events || events.length === 0) return { dx: 0, dz: 0 };
  const props = shot.props ?? [];
  const actors = shot.actors ?? [];
  const findProp = (ref?: string) => {
    if (!ref || ref === "ground" || ref.startsWith("actor:")) return undefined;
    const id = ref.split(".")[0];
    return props.find((p) => p.id === id) ?? props.find((p) => p.type === id);
  };
  let dx = 0, dz = 0;
  for (const ev of events) {
    if (frame < ev.prepareFrame) continue;
    const prepF = ev.prepareFrame, contF = ev.contactFrame, endF = ev.endFrame;
    const approachU = contF > prepF ? evSmooth((frame - prepF) / (contF - prepF)) : 1;
    const resU = endF > contF ? evSmooth((frame - contF) / (endF - contF)) : frame >= endF ? 1 : 0;
    const curX = a.x + dx;
    const curZ = clamp(a.z + dz, 0, 1);

    if (ev.actor === a.id && (ev.action === "walk" || ev.action === "step")) {
      const dirSign = ev.direction === "left" ? -1 : ev.direction === "right" ? 1 : a.facing === "left" ? -1 : 1;
      const targetX = ev.targetX ?? (curX + dirSign * (ev.distance ?? 0.22));
      const targetZ = ev.targetZ ?? curZ;
      const u = endF > prepF ? evSmooth((frame - prepF) / (endF - prepF)) : 1;
      dx += (targetX - curX) * u;
      dz += (targetZ - curZ) * u;
    } else if (ev.actor === a.id && ev.action === "pressButton") {
      const p = findProp(ev.target);
      if (p) {
        const sideSign = a.x <= p.x ? -1 : 1;
        const standX = ev.targetX ?? clamp(p.x + sideSign * 0.17, 0.08, 0.92);
        const standZ = ev.targetZ ?? clamp(p.z + 0.05, 0.05, 0.95);
        dx += (standX - curX) * approachU;
        dz += (standZ - curZ) * approachU;
      }
    } else if (ev.actor === a.id && (ev.action === "openDoor" || ev.action === "closeDoor")) {
      const p = findProp(ev.target);
      if (p) {
        const clearX = ev.targetX ?? clamp(p.x - 0.16, 0.08, 0.92);
        const clearZ = ev.targetZ ?? clamp(p.z + 0.14, 0.14, 0.95);
        dx += (clearX - curX) * approachU;
        dz += (clearZ - curZ) * approachU;
      }
    } else if (ev.actor === a.id && ev.action === "pickUp") {
      const p = findProp(ev.target);
      if (p && Math.abs(curX - p.x) > 0.15) {
        const sideSign = curX <= p.x ? -1 : 1;
        const standX = clamp(p.x + sideSign * 0.12, 0.08, 0.92);
        const standZ = clamp(p.z + 0.03, 0.08, 0.92);
        dx += (standX - curX) * approachU;
        dz += (standZ - curZ) * approachU;
      }
    } else if (ev.action === "pullCollar" || (ev.action === "pull" && ev.target?.startsWith("actor:"))) {
      const vicId = ev.target?.startsWith("actor:") ? ev.target.slice(6).split(".")[0] : undefined;
      const vic = vicId ? actors.find((x) => x.id === vicId) : undefined;
      if (vic) {
        const dirSign = ev.direction === "left" ? -1 : ev.direction === "right" ? 1 : a.facing === "left" ? -1 : 1;
        const pullDx = ev.targetX !== undefined ? ev.targetX - vic.x : dirSign * (ev.distance ?? 0.24);
        const pullDz = ev.targetZ !== undefined ? ev.targetZ - vic.z : 0;
        if (ev.actor === a.id) {
          const meetGap = 0.095;
          const approachX = vic.x - (pullDx >= 0 ? -meetGap : meetGap);
          dx += (approachX - curX) * approachU;
          if (frame >= contF) {
            dx += pullDx * resU;
            dz += pullDz * resU;
          }
        } else if (vic.id === a.id && frame >= contF) {
          dx += pullDx * resU;
          dz += pullDz * resU;
        }
      }
    }
  }
  return { dx, dz };
};

/** Where an actor stands (story x) at a frame of its shot: includes moves[], walk-in, moveTo (with sprint cruise), walk-out, and v16 causal events. */
export const actorXAt = (shot: EventShotLike, a: ResolvedShot["actors"][number], frame: number): number => {
  let x = a.x;
  if (a.moves && a.moves.length > 0) {
    const mv = actorMoveAt(a.moves, { x: a.x, y: 0, z: a.z, rotate: a.rotate ?? 0, facing: a.facing }, frame / 30);
    x = mv.x;
  } else if (a.moveTo !== undefined) {
    // moveDelay (E22 v4): the walk to moveTo starts this many seconds into the shot, not at frame 0
    const delayF = (a.moveDelay ?? 0) * 30;
    const q = clamp((frame - delayF) / Math.max(1, shot.duration - delayF));
    const isSprintMove = (a.pose === "run" || a.pose === "sprintRace") && Math.abs(a.moveTo - a.x) >= 0.45;
    let progress: number;
    if (isSprintMove) {
      const ramp = 0.12;
      if (q <= 0) progress = 0;
      else if (q >= 1) progress = 1;
      else if (q < ramp) { const u = q / ramp; progress = (0.5 * u * u * ramp) / (1 - ramp); }
      else if (q > 1 - ramp) { const u = (1 - q) / ramp; progress = 1 - (0.5 * u * u * ramp) / (1 - ramp); }
      else progress = (q - 0.5 * ramp) / (1 - ramp);
    } else {
      progress = ease(q);
    }
    x = lerp(a.x, a.moveTo, progress);
  }
  if (a.enter === "left" || a.enter === "right") x = lerp(a.enter === "left" ? -0.35 : 1.35, x, easeOut(clamp(frame / 16)));
  if ((a.exit === "left" || a.exit === "right") && frame > shot.duration - 16) { const q = clamp((frame - (shot.duration - 16)) / 16); x = lerp(x, a.exit === "left" ? -0.4 : 1.4, q * q); }
  return x + actorEventPos(shot, a, frame).dx;
};

/** Where an actor stands (story z) at a frame of its shot: includes moves[], base z, plus any causal event depth shift. */
export const actorZAt = (shot: EventShotLike, a: ResolvedShot["actors"][number], frame: number): number => {
  let z = a.z;
  if (a.moves && a.moves.length > 0) {
    const mv = actorMoveAt(a.moves, { x: a.x, y: 0, z: a.z, rotate: a.rotate ?? 0, facing: a.facing }, frame / 30);
    z = mv.z;
  }
  return clamp(z + actorEventPos(shot, a, frame).dz, 0, 1);
};

/**
 * v35 True Cinematic Tracking Dolly: shared between planShot() and shotView().
 * Follows the moving focus actor smoothly along stage right & depth (up to 88% of displacement)
 * so runners can tear 10-20 metres across vast 3D worlds with full parallax while staying cleanly framed!
 */
export const trackingDeltaFor = (shot: ResolvedShot, frame: number): { dxM: number; dzM: number } => {
  if (shot.camera !== "tracking") return { dxM: 0, dzM: 0 };
  const focusActor = shot.actors.find((a) => a.id === shot.focus) ?? shot.actors[0];
  if (!focusActor) return { dxM: 0, dzM: 0 };
  const endF = Math.max(0, shot.duration - 1);
  const x0 = actorXAt(shot, focusActor, 0), x1 = actorXAt(shot, focusActor, endF);
  const z0 = actorZAt(shot, focusActor, 0), z1 = actorZAt(shot, focusActor, endF);
  const spanX = Math.abs(x1 - x0), spanZ = Math.abs(z1 - z0);
  if (spanX <= 0.02 && spanZ <= 0.02) return { dxM: 0, dzM: 0 };
  const midX = (x0 + x1) * 0.5, midZ = (z0 + z1) * 0.5;
  const curX = actorXAt(shot, focusActor, frame), curZ = actorZAt(shot, focusActor, frame);
  const gain = spanX >= 0.55 || spanZ >= 0.35 ? 0.98 : 0.85;
  return {
    dxM: (curX - midX) * STAGE_W * gain,
    dzM: (curZ - midZ) * STAGE_D * gain,
  };
};

const rad = (d: number) => (d * Math.PI) / 180;
const mixComp = (a: Comp, b: Comp, t: number): Comp => ({
  at: [lerp(a.at[0], b.at[0], t), lerp(a.at[1], b.at[1], t), lerp(a.at[2], b.at[2], t)],
  dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)), az: lerp(a.az, b.az, t), el: lerp(a.el, b.el, t), roll: lerp(a.roll, b.roll, t), lift: lerp(a.lift, b.lift, t),
});
const eyeOf = (c: Comp, { right, back }: Axes): V3 => {
  const az = rad(c.az), el = rad(c.el), hx = back[0] * Math.cos(az) + right[0] * Math.sin(az), hz = back[2] * Math.cos(az) + right[2] * Math.sin(az);
  return [c.at[0] + hx * Math.cos(el) * c.dist, c.at[1] + Math.sin(el) * c.dist, c.at[2] + hz * Math.cos(el) * c.dist];
};
/**
 * How far down the frame the top of the lead's head sits (share of the frame height, from the top), by how tall the lead is drawn.
 * A small figure stands low, just above the bottom 420 px that the platform covers with its own text: the place and the sky get
 * the upper part, and no bare ground is left under its feet. A big figure has its face in the upper middle, where a face is read.
 */
const HEAD_TOP: [number, number][] = [[0.05, 0.56], [0.2, 0.48], [0.34, 0.34], [0.47, 0.26], [0.66, 0.18], [0.8, 0.13]];
const HEAD_TOP_WIDE: [number, number][] = [[0.05, 0.52], [0.2, 0.42], [0.34, 0.32], [0.47, 0.23], [0.66, 0.16], [0.8, 0.12]];
const headTop = (size: number, wide = false): number => {
  const tbl = wide ? HEAD_TOP_WIDE : HEAD_TOP;
  if (size <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) if (size <= tbl[i][0]) return lerp(tbl[i - 1][1], tbl[i][1], (size - tbl[i - 1][0]) / (tbl[i][0] - tbl[i - 1][0]));
  return tbl[tbl.length - 1][1];
};
/** The lift (see Comp) that puts the head of a figure of this size there. `aim` is the part of the body the camera aims at; `under` keeps the head below a card. */
const liftFor = (size: number, aim: number, under = 0, wide = false): number => 0.5 - (Math.max(headTop(size, wide), under) + (1 - aim) * size);
/**
 * A lying figure is all at floor level. Its body (`axis`, as a share of a standing figure's height) is kept `below` the middle
 * of the frame by that share of the frame height, at any size and under an insert card too: clear of the platform's text at the bottom.
 * The line of sight is checked to the body, 35 cm up, not to a standing chest.
 */
const LIE = { axis: 0.165, below: 0.02, chest: 0.35 };
const lookOf = (c: Comp, tan: number): V3 => [c.at[0], c.at[1] - c.lift * 2 * tan * c.dist, c.at[2]];

/** Where a world point lands in the frame: x and y from -1 to 1 (y up), or null when it is behind the camera. */
const inFrame = (eye: V3, look: V3, p: V3, tan: number, isDirection = false, aspect = W / H) => {
  const f = new THREE.Vector3(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]).normalize();
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
  const d = isDirection ? new THREE.Vector3(...p) : new THREE.Vector3(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
  const depth = d.dot(f);
  if (depth <= 1e-3) return null;
  return { x: d.dot(r) / depth / (tan * aspect), y: d.dot(u) / depth / tan };
};

/**
 * A plain camera on the middle of a location's stage: a figure `size` tall (a share of the frame height) standing there, seen from
 * `az` degrees round and `el` degrees up, framed the way the planner frames a lead. For tools that judge a place before a story is set in it.
 */
export const stageView = (l: LocationData, size: number, az: number, el: number): View => {
  const axes = axesOf(l), tan = Math.tan(rad(l.camera.fov) / 2), aim = size < 0.4 ? AIM.full : size < 0.6 ? AIM.medium : AIM.close;
  const g = worldOf(axes, 0.5, 0.45), c: Comp = { at: [g[0], g[1] + HEIGHT * aim, g[2]], dist: HEIGHT / (size * 2 * tan), az, el, roll: 0, lift: liftFor(size, aim) };
  return { from: eyeOf(c, axes), look: lookOf(c, tan), fov: l.camera.fov, roll: 0 };
};

// ---------------------------------------------------------------- who the camera looks at
type Target = { ground: V3; aim: number; chest: V3; lying: boolean; lift?: number; isPart?: boolean };

/** The pose an actor is in at a frame of the shot: a beat can change it on the way. */
const poseAt = (shot: ResolvedShot, actor: ResolvedShot["actors"][number], frame: number) => {
  let pose = actor.pose;
  for (const b of shot.beatsResolved) if (b.pose && b.frame <= frame && (b.actor ?? shot.actors[0]?.id) === actor.id) pose = b.pose;
  return pose;
};

/** `when`: the frame of the shot the set-up is planned for (its last one, so a figure that drops to the floor is framed where it ends up).
 * A `part:<id>` focus aims the camera at a real location part (resolved with
 * resolvePart/surfaceOf, never an invented actor): the look-at point is the
 * part's front-face centre, so a window sleeper — not the walker on the
 * street — can be the subject of a shot (E22 #13). */
const targetOf = (shot: ResolvedShot, axes: Axes, framing: Framing, who: string | undefined, when = 0, location?: LocationData, objects?: Objects): Target => {
  const aim = AIM[framing];
  const id = who ?? shot.focus ?? shot.actors[0]?.id ?? (shot.props.length ? "prop:0" : undefined);
  const make = (x: number, z: number, a: number, lying = false): Target => { const g = worldOf(axes, x, z); return { ground: g, aim: a, chest: [g[0], g[1] + (lying ? LIE.chest : 1.1), g[2]], lying }; };
  if (id?.startsWith("part:") && location && objects) {
    const inst = resolvePart(location, objects, id, (shot.from + when) / 30);
    const c = surfaceOf(inst).center;
    const groundY = axes.stage[1];
    // lift 0: the part itself is the frame centre. A raw height fraction
    // (here ~1.7) would make liftFor() — calibrated for a body fraction in
    // [0,1] — push the look-at ~2m down to street level and the part off the
    // top of the frame.
    // The sightline origin (chest) must sit just OUTSIDE the part's front
    // face: the face centre is exactly ON the solid, so scenery.reach() from
    // it returns 0 (a ray starting on a solid's boundary counts as inside)
    // and settle() rejects every camera, leaving planShot with no best and
    // the fallback. Step out along the face normal, the way an actor's
    // chest stands in open air (E22 #13). The aim point stays on the face.
    // 5 cm is not always enough: another solid can stand in front of the
    // part — the guest window's curtain at rest covers the head, its front
    // 8 cm out from the face, so a 5 cm chest sits INSIDE the curtain solid
    // and every camera is rejected (E22 #12: focus=head fell back to az0/el4/
    // dist3). Step out in 5 cm steps until a metre ahead is clear, capped
    // at 50 cm; a part with nothing in front keeps the 5 cm step (#13).
    const n = new THREE.Vector3(0, 0, 1).transformDirection(inst.matrix);
    const sc = sceneryOf(location, objects);
    let step = 0.05;
    let chest: V3 = [c[0] + n.x * step, c[1] + n.y * step, c[2] + n.z * step];
    while (step < 0.5 && sc.reach(chest, [chest[0] + n.x, chest[1] + n.y, chest[2] + n.z]) < 1) {
      step += 0.05;
      chest = [c[0] + n.x * step, c[1] + n.y * step, c[2] + n.z * step];
    }
    return { ground: [c[0], groundY, c[2]], aim: (c[1] - groundY) / HEIGHT, chest, lying: false, lift: 0, isPart: true };
  }
  if (id?.startsWith("prop:")) {
    const key = id.slice(5);
    const idx = /^\d+$/.test(key) ? parseInt(key, 10) : shot.props.findIndex((q) => q.id === key || q.type === key);
    const p = shot.props[idx >= 0 ? idx : 0];
    if (p) {
      const obj = objects ? object3dFor(p.type, objects, !p.label && !p.glow) : null;
      const objH = obj && objects ? objectSize(objects, obj).top * p.scale : 0.72 * p.scale;
      const aimProp = clamp(((p.y ?? 0) / METRE + Math.max(0.38, objH * 0.62)) / HEIGHT, 0.22, 0.92);
      return make(p.x, p.z, aimProp);
    }
  }
  const midX = (a: ResolvedShot["actors"][number]) => (actorXAt(shot, a, 0) + actorXAt(shot, a, Math.max(0, shot.duration - 1))) * 0.5;
  const midZ = (a: ResolvedShot["actors"][number]) => (actorZAt(shot, a, 0) + actorZAt(shot, a, Math.max(0, shot.duration - 1))) * 0.5;
  const actor = shot.actors.find((a) => a.id === id) ?? shot.actors[0];
  if (!actor) return make(0.5, 0.45, aim);
  let x = midX(actor);
  const z = midZ(actor);
  const lying = ["lie", "liePull"].includes(poseAt(shot, actor, when));
  if (lying) x -= 0.2; // a lying figure stretches to the left of its feet
  const group = framing === "vast" || framing === "wide" || framing === "full" || framing === "medium";
  if (shot.actors.length > 1 && group) {
    const xs = shot.actors.map(midX);
    x = lerp(x, (Math.min(...xs) + Math.max(...xs)) / 2, who ? 0.25 : 0.85); // keep the pair in frame, unless this set-up is one person's reaction
  } else if (!lying && shot.actors.length === 1 && !who && !shot.aim && framing !== "extreme" && framing !== "vast" && shot.props.length > 0) {
    // v32: frame 1-actor + nearby focal story prop (button, note, table, money, door) together instead of cropping the prop off the 9:16 edge!
    const nearProps = shot.props.filter(
      (p) =>
        p.x >= 0.05 &&
        p.x <= 0.95 &&
        Math.abs(p.x - x) <= 0.48 &&
        !["tree", "pinetree", "palm", "building", "house", "cloud", "sun", "moon", "mountain", "cable_run_3d", "speaker_3d", "security_cam_3d", "pedestal_spotlight"].includes(p.type),
    );
    if (nearProps.length > 0) {
      const xs = [x, ...nearProps.map((p) => p.x)];
      x = lerp(x, (Math.min(...xs) + Math.max(...xs)) / 2, 0.78);
    }
  }
  if ((framing === "wide" || framing === "vast") && shot.camera !== "tracking") x = lerp(0.5, x, 0.35);
  return make(x, z, aim, lying);
};

// ---------------------------------------------------------------- the plan for one shot
const DRAMA = new Set(["shake", "explosion", "lightning", "rage", "cracks", "debris", "speedlines"]);
const TENSE = new Set(["shocked", "scared", "angry", "furious", "surprised", "panic", "crying"]);

/** Focal-length lens presets (vertical FOV in degrees). */
export const LENS_FOV: Record<string, number> = {
  ultraWide: 72, // ~18mm expansive epic space
  wide: 60, // ~24mm dynamic action & deep focus
  standard: 48, // ~35mm natural cinema
  portrait: 36, // ~50mm flattering close-up
  telephoto: 26, // ~85mm intense compressed background
};

export const effectiveFov = (shot: Pick<ResolvedShot, "camFov" | "lens">, location: LocationData): number =>
  shot.camFov ?? (shot.lens ? LENS_FOV[shot.lens] : undefined) ?? location.camera.fov;

/** How fast the camera drifts inside a set-up, per second: [degrees around, degrees up, distance factor]. */
const DRIFT: Record<ResolvedShot["camera"], [number, number, number]> = {
  // v10 KINETIC CINEMA: strong lateral parallax & smooth sweeps targeting motion.median 12–18% without clipping tall props
  pushIn: [22, 3.2, -0.25], pullOut: [18, 4.2, 0.27], panLeft: [-36, 0, -0.06], panRight: [36, 0, -0.06], panUp: [9, 16, -0.06], panDown: [9, -16, -0.06],
  drift: [26, 4.0, -0.12], static: [16, 2.2, -0.09], crashZoom: [28, 2.2, -0.18], orbit: [44, 2.2, -0.06],
  // v9/v10 Hollywood Cinematography Moves
  locked: [0, 0, 0],
  arcLeft: [-44, 1.4, -0.04],
  arcRight: [44, 1.4, -0.04],
  craneUp: [11, 20, 0.18],
  craneDown: [11, -19, -0.16],
  dollyZoom: [5, 0.6, 0.38],
  flyThrough: [6, -1.8, -0.36],
  tracking: [14, 1.2, -0.06],
};

const PLANS = new Map<string, Plan>();

/** A sign whose face ends this low (its top edge, in metres above the ground) may stand in front of the cast: it hides legs, not bodies. */
const LOW_SIGN = 0.66;
/** A sign drawn smaller than this (the height of its face, in px of the frame) is a speck, not lettering: there is nothing to spoil. */
const SIGN_SPECK = 12;
/** Clear ground a sign keeps between itself and the cast when the engine moves it, in metres. */
const SIGN_GAP = 0.14;

export const planShot = (shot: ResolvedShot, location: LocationData, objects: Objects, cast?: Record<string, Character>, format: VideoFormat = "9:16"): Plan => {
  const { w: FW, h: FH } = canvasSize(format);
  const FSAFE = format === "9:16" ? SAFE : safeZoneFor(format);
  const wide = format === "16:9";
  const proj = (v: View) => projector(v, FW, FH);
  const v9Key = `${shot.camAngle ?? ""}|${shot.lens ?? ""}|${shot.camFov ?? ""}|${shot.camRoll ?? ""}|${shot.camSpeed ?? ""}|${shot.camOffset ?? ""}`;
  const key = `${format}|${location.name}|${location.sun.dir.join(",")}|${shot.index}|${shot.from}|${shot.duration}|${shot.framing}|${shot.establish ? "E" : ""}|${shot.camera}|${v9Key}|${shot.focus}|${(shot.setups ?? []).join(",")}|${shot.say}|${hashStr(JSON.stringify([shot.actors, shot.props, shot.insert, shot.beatsResolved, shot.eventsResolved ?? [], shot.aim, cast ?? {}]))}`;
  const cached = PLANS.get(key);
  if (cached) return cached;

  const scenery = sceneryOf(location, objects), home = axesOf(location), fov = effectiveFov(shot, location), tan = Math.tan(rad(fov) / 2);
  const poleAt = createPoleAimSampler(shot, location, objects, cast, 30);
  // Resolved actor states, shared by the camera scorer and the aim scorer: the
  // same state the renderer samples (pose blend, real build, real facing incl.
  // walk-direction override, real walking flag, entrance). Cached per (actor,
  // frame); resolveActors never calls planShot, so this cannot recurse.
  const stateCache = new Map<string, ActorState>();
  const stateAt = (actorId: string, frame: number): ActorState => {
    const ck = `${actorId}:${frame}`;
    let st = stateCache.get(ck);
    if (!st) {
      st = resolveActors(shot, { horizon: 1000 }, frame, shot.duration, 30).find((s) => s.a.id === actorId);
      if (!st) throw new Error(`actor ${actorId} is absent from shot ${shot.index}`);
      stateCache.set(ck, st);
    }
    return st;
  };
  const strikesOf = (actorId: string): number[] => shot.beatsResolved.filter((b) => b.sfx === "knock" && (b.actor ?? shot.actors[0]?.id) === actorId).map((b) => b.frame / 30);
  const seed = hashStr(shot.say + shot.index);
  const starts = shot.setups?.length ? shot.setups : [0];
  const insertShare = shot.insert && shot.insert.type !== "none" ? INSERT_SHARE : 0;
  const cap = sizeCap(shot.actors.length, insertShare, format);
  const fi = LADDER.indexOf(shot.framing as Framing);
  const explicitCamAngle = shot.camAngle && shot.camAngle !== "auto" ? shot.camAngle : undefined;
  const hasExplicitAngle = !!explicitCamAngle;
  // v35 Ricks Clips full cinematic angle envelope: true worm (-16°), heroic low (-9°), high (+25°), bird (+41°), dramatic OTS (±36..56°)
  const azMax = scenery.indoor
    ? (explicitCamAngle === "ots" ? 38 : 28)
    : (explicitCamAngle === "ots" ? 56 : hasExplicitAngle ? 50 : 40);
  const elMin = hasExplicitAngle ? (scenery.indoor ? -12 : -17) : (scenery.indoor ? -9 : -7);
  const elMax = scenery.indoor ? (hasExplicitAngle ? 24 : 17) : (hasExplicitAngle ? 44 : 34);
  // (with lettering about, the heights are tried in finer steps: a sign straight behind the cast is whole only from a narrow band of heights,
  //  where it stands clear above the heads and not yet in the top of the frame)
  const lettered = scenery.signs.length > 0 || shot.props.some((q) => q.label);
  const elGrid = hasExplicitAngle
    ? (scenery.indoor ? [-12, -7, -2, 3, 9, 16, 23] : [-16, -11, -7, -2, 3, 9, 16, 25, 33, 41])
    : (scenery.indoor ? [-9, -3, 2, 7, 12, 17] : lettered ? [-7, -2, 3, 8, 14, 17, 20, 23, 27, 34] : [-7, -2, 3, 8, 14, 20, 27, 34]);
  const azGrid: number[] = [];
  /** How much stricter than the check the planner is: enough for the hand-held wobble, and for the shake of an impact when the shot has one. */
  const SL = shot.fx.includes("shake") || shot.camShake === "impact" || shot.camShake === "earthquake" || shot.camShake === "run" || shot.camShake === "handheld" || shot.beatsResolved.some((b) => b.fx === "shake" || b.fx === "explosion" || b.shake === "impact" || b.shake === "earthquake" || b.sfx === "boom" || b.sfx === "impact" || b.sfx === "crash") ? SLACK : SLACK_CALM;
  for (let a = -azMax; a <= azMax + 0.1; a += scenery.indoor ? 6.5 : 5) azGrid.push(a);
  // the last resort looks from further round and from higher up than a camera normally goes
  const azWide: number[] = [], elWide = scenery.indoor
    ? (hasExplicitAngle ? [-11, 2, 12, 23] : [-9, 2, 12, 22])
    : (hasExplicitAngle ? [-14, -7, 3, 14, 27, 40, 52] : [-7, 3, 14, 27, 40, 52]);
  for (let a = -(scenery.indoor ? 44 : 68); a <= (scenery.indoor ? 44 : 68) + 0.1; a += scenery.indoor ? 11 : 8.5) azWide.push(a);
  const others = shot.actors.filter((a) => a.id !== (shot.focus ?? shot.actors[0]?.id)).map((a) => a.id);
  const [driftAz, driftEl, driftDist] = DRIFT[shot.camera] ?? DRIFT.drift;
  const camTurn = (Math.atan2(home.back[0], home.back[2]) * 180) / Math.PI;
  /** The set-up a frame of the shot belongs to. */
  const kOf = (frame: number) => { let k = 0; while (k + 1 < starts.length && frame >= starts[k + 1]) k++; return k; };

  // ---------------------------------------------------------------- the stage: who needs which stretch of it
  /** Metres across the stage (0 = its middle) for a story x. */
  const across = (x: number) => (x - 0.5) * STAGE_W;
  /** What each bean takes up across the stage over the whole shot (its walk included), how deep it stands and how tall it gets. Metres. */
  const spans = shot.actors.map((a) => {
    let lo = 0, hi = 0, top = 0;
    const poses = [a.pose, ...shot.beatsResolved.filter((b) => b.pose && (b.actor ?? shot.actors[0]?.id) === a.id).map((b) => b.pose!)];
    for (const pose of poses) { const b = beanBox(pose); lo = Math.min(lo, b[0]); hi = Math.max(hi, b[2]); top = Math.max(top, -b[1]); }
    const k = a.scale / METRE, xs = [across(a.x), across(a.moveTo ?? a.x)];
    return { lo: Math.min(...xs) + lo * k, hi: Math.max(...xs) + hi * k, z: a.z, top: top * k };
  });

  // ---- the signs the story itself puts up: a labelled flat sign or board, or a 3D object with lettering on it
  type PropSign = { prop: number; flat: Box | null; object: string | null; half: number; off: number; y0: number; y1: number };
  const propSigns: PropSign[] = [];
  shot.props.forEach((q, pi) => {
    if (q.count !== 1) return;
    const object = object3dFor(q.type, objects, !q.label && !q.glow);
    if (object) {
      const found = signsOfObject(objects, object, [0, 0, 0], camTurn + q.rotate, q.scale); // set down at the origin, to measure it
      if (!found.length) return;
      const xs = found.flatMap((g) => g.corners!.map((c) => c[0] * home.right[0] + c[2] * home.right[2])), ys = found.flatMap((g) => g.corners!.map((c) => c[1]));
      propSigns.push({ prop: pi, flat: null, object, half: (Math.max(...xs) - Math.min(...xs)) / 2, off: (Math.max(...xs) + Math.min(...xs)) / 2, y0: Math.min(...ys), y1: Math.max(...ys) });
    } else if (q.label && LABEL_FACE[q.type]) {
      const f = LABEL_FACE[q.type], k = q.scale / METRE, lift = (q.y ?? 0) / METRE;
      const face: Box = q.type === "sign" ? [f[0], -SIGN_LIFT / q.scale - 146, f[2], -SIGN_LIFT / q.scale + 6] : f; // a sign prop keeps its face at the same height whatever its scale (see Props.tsx)
      propSigns.push({ prop: pi, flat: face, object: null, half: ((face[2] - face[0]) / 2) * k, off: ((face[0] + face[2]) / 2) * k, y0: -face[3] * k + lift, y1: -face[1] * k + lift });
    }
  });

  /**
   * Where every prop of the shot stands (story x and z). A prop stands where the story put it, with one exception: a sign that the
   * story's own cast would stand in front of. "Move the characters or the camera, never let a character cover a sign": no camera
   * can look past a bean that stands right in front of a board, so the board moves. A low sign steps forward and stands in front of
   * the legs of the cast. A tall sign steps aside, to the nearest free stretch of the stage beside whoever stood in front of it.
   */
  const stageProps = (ax: Axes, otherSide = false): { x: number; z: number }[] => {
    const place = shot.props.map((q) => ({ x: q.x, z: q.z }));
    const taken: [number, number][] = []; // what the signs placed so far take up across the stage
    for (const g of propSigns) {
      const q = shot.props[g.prop], x0 = across(q.x) + g.off;
      // the beans that would cover it: they reach up to its face, and (for a flat drawing) stand level with it or nearer the lens.
      // A 3D sign is covered by any bean that overlaps it on screen, because the drawings lie on top of the 3D picture.
      const inFront = spans.filter((s) => s.top > g.y0 && (g.object !== null || s.z >= q.z - 0.02));
      const hit = (x: number) => inFront.some((s) => s.lo - SIGN_GAP < x + g.half && s.hi + SIGN_GAP > x - g.half) || taken.some(([a, b]) => a - SIGN_GAP < x + g.half && b + SIGN_GAP > x - g.half);
      let x = x0;
      if (hit(x0)) {
        if (g.flat && g.y1 <= LOW_SIGN) place[g.prop].z = Math.min(1.15, Math.max(q.z, ...spans.map((s) => s.z)) + 0.2);
        else {
          const blocks = [...inFront.map((s) => [s.lo, s.hi] as [number, number]), ...taken].sort((a, b) => a[0] - b[0]);
          const merged: [number, number][] = []; // neighbours with less room between them than the sign needs count as one block
          for (const blk of blocks) { const last = merged[merged.length - 1]; if (last && blk[0] <= last[1] + 2 * (g.half + SIGN_GAP)) last[1] = Math.max(last[1], blk[1]); else merged.push([blk[0], blk[1]]); }
          const slots = merged.flatMap(([a, b]) => [a - SIGN_GAP - g.half, b + SIGN_GAP + g.half]).filter((c) => !hit(c) && Math.abs(c) < 6).sort((a, b) => Math.abs(a - x0) - Math.abs(b - x0));
          if (otherSide && slots.length > 1) slots.push(slots.shift()!); // the second-nearest stretch first: on the other side of the cast
          const free = slots.find((c) => { const at = worldOf(ax, (c - g.off) / STAGE_W + 0.5, q.z); return scenery.reach([at[0], at[1] + 0.3, at[2]], [at[0], at[1] + 1.5, at[2]]) >= 0.999; });
          if (free !== undefined) x = free;
        }
      }
      place[g.prop].x = (x - g.off) / STAGE_W + 0.5;
      taken.push([x - g.half, x + g.half]);
    }
    return place;
  };

  /** The whole plan with the cast standing around `axes.stage`. `otherSide`: a sign that steps aside goes to the other side of the cast. */
  const build = (axes: Axes, otherSide = false): { plan: Plan; bad: number; cut: number; unseen: number; out: number; loss: number; dark: boolean } => {
  const place = stageProps(axes, otherSide);
  const glowProps = shot.props.flatMap((p, pi) => (p.glow ? [worldOf(axes, place[pi].x, place[pi].z, (p.y ?? 0) / METRE + 0.5)] : []));

  // ---- lettering in this shot: every sign of the location, wherever it stands, and the signs the story puts up
  type Tracked = Sign & { prop?: number };
  const signs: Tracked[] = [...scenery.signs];
  const builtIn = signs.length;
  const flats: { at: V3; half: number; top: number; flat: boolean }[] = []; // big props without lettering: they can stand in front of a sign (`flat`: a 2D drawing)
  shot.props.forEach((q, pi) => {
    const at = worldOf(axes, place[pi].x, place[pi].z, (q.y ?? 0) / METRE), g = propSigns.find((x) => x.prop === pi);
    if (g?.object) signs.push(...signsOfObject(objects, g.object, at, camTurn + q.rotate, q.scale).map((x) => ({ ...x, prop: pi })));
    else if (g?.flat) signs.push({ text: q.label!, centre: at, flat: { box: g.flat, scale: q.scale }, prop: pi });
    else {
      const object = object3dFor(q.type, objects, !q.label && !q.glow);
      if (object) { const size = objectSize(objects, object); if (size.top > 0.6) flats.push({ at, half: size.half * q.scale * METRE, top: size.top * q.scale * METRE, flat: false }); }
      else if (BIG_FLAT.has(q.type)) flats.push({ at, half: 170 * q.scale, top: 250 * q.scale, flat: true });
    }
  });
  /** Signs the engine leaves out of a set-up: a sign of the story that no camera can show whole there is not drawn (the last resort). By set-up. */
  const hiddenIn: Set<number>[] = starts.map(() => new Set<number>());
  const nearPosts = scenery.posts.filter((q) => Math.hypot(q.foot[0] - axes.stage[0], q.foot[2] - axes.stage[2]) < 30);
  const cardFace: Box | null = insertShare > 0 ? (() => { const b = cardBox(shot.insert!, format); return [b.x0, b.y0, b.x1, b.y1] as Box; })() : null;

  /**
   * What becomes of every sign from this camera at this frame of the shot, and where each one lands in the frame.
   * `m` makes the test stricter by that many px.
   */
  const survey = (view: View, frame: number, m = 0): { states: SignState[]; boxes: (Box | null)[] } => {
    if (!signs.length) return { states: [], boxes: [] };
    const project = proj(view), eye = view.from, hidden = hiddenIn[kOf(frame)];
    const blockers: { box: Box; depth: number }[] = [];
    for (const a of shot.actors) {
      const q = project(worldOf(axes, actorXAt(shot, a, frame), a.z)), k = q.s * a.scale, b = beanBox(poseAt(shot, a, frame));
      if (q.depth > 0.2) blockers.push({ box: [q.x + b[0] * k, q.y + b[1] * k, q.x + b[2] * k, q.y + b[3] * k], depth: q.depth });
    }
    for (const f of flats) { const q = project(f.at); if (q.depth > 0.2) blockers.push({ box: [q.x - f.half * q.s, q.y - f.top * q.s, q.x + f.half * q.s, q.y], depth: q.depth }); }
    const boxes: (Box | null)[] = signs.map(() => null), depths: number[] = signs.map(() => 0);
    const first = signs.map((g, i): SignState | null => { // everything but covering: is the sign in the frame at all, and where
      if (hidden.has(i)) return "out";
      let box: Box, depth: number;
      if (g.flat) { // a flat drawing: it always faces the lens
        const q = project(g.centre), k = q.s * g.flat.scale, f = g.flat.box;
        if (q.depth < 0.3) return "out";
        box = [q.x + f[0] * k, q.y + f[1] * k, q.x + f[2] * k, q.y + f[3] * k]; depth = q.depth;
      } else {
        const n = g.normal!, c = g.centre, d = Math.hypot(eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]) || 1;
        if ((n[0] * (eye[0] - c[0]) + n[1] * (eye[1] - c[1]) + n[2] * (eye[2] - c[2])) / d < 0.2) return "out"; // seen from behind or edge-on: no lettering to spoil
        const ps = g.corners!.map(project);
        if (ps.every((q) => q.depth < 0.2)) return "out";
        if (ps.some((q) => q.depth < 0.2)) return "cut";
        box = [Math.min(...ps.map((q) => q.x)), Math.min(...ps.map((q) => q.y)), Math.max(...ps.map((q) => q.x)), Math.max(...ps.map((q) => q.y))];
        depth = Math.min(...ps.map((q) => q.depth));
      }
      if (box[2] <= -m || box[0] >= FW + m || box[3] <= -m || box[1] >= FH + m) return "out";
      if (box[3] - box[1] < SIGN_SPECK - m / 6) return "out"; // too small to be lettering
      boxes[i] = box; depths[i] = depth;
      if (box[0] < m || box[2] > FW - m || box[1] < m || box[3] > FH - m) return "cut";
      if (box[0] < FSAFE.left + m || box[2] > FSAFE.right - m || box[1] < FSAFE.top + m || box[3] > FSAFE.bottom - m) return "unsafe";
      return null;
    });
    const states = signs.map((g, i): SignState => {
      if (first[i]) return first[i]!;
      const box = boxes[i]!, depth = depths[i];
      // The air a sign keeps around itself grows with the sign: a sign that is tiny in a vast picture needs little.
      // (The wobble of the camera moves beans and signs together, all but a pixel or two: the planner asks for 4 px more than the check.
      //  A card does not move with the world at all.)
      const air = Math.min(SIGN_AIR, 0.16 * (box[3] - box[1])) + (m > 0 ? 4 : 0);
      if (cardFace && touches(box, cardFace, air + m / 2)) return "covered";
      // the drawings (beans, flat props, flat signs) lie on top of the 3D picture: they cover a 3D sign whatever the distance, and a flat sign when they stand nearer
      for (const b of blockers) if ((!g.flat || b.depth < depth - 0.05) && touches(box, b.box, air)) return "covered";
      for (let j = 0; j < signs.length; j++) if (j !== i && signs[j].flat && boxes[j] && (!g.flat || depths[j] < depth - 0.05) && touches(box, boxes[j]!, air)) return "covered";
      if (!g.flat) { // something solid of the place itself between the lens and the sign
        const n = g.normal!, pts: V3[] = [g.centre, ...g.corners!].map((q) => [lerp(q[0], g.centre[0], 0.12) + n[0] * 0.07, lerp(q[1], g.centre[1], 0.12) + n[1] * 0.07, lerp(q[2], g.centre[2], 0.12) + n[2] * 0.07] as V3);
        const blocked = pts.filter((q) => scenery.reach(eye, q) < 0.999).length;
        if (blocked === pts.length) { boxes[i] = null; return "out"; }
        if (blocked > 0) return "covered";
      }
      return "safe";
    });
    return { states, boxes };
  };
  const probe = (view: View, frame: number, m = 0): SignState[] => survey(view, frame, m).states;

  /**
   * What becomes of every bean from this camera at this frame. A bean is in the picture or out of it.
   * "in": its head and trunk are whole inside the frame (the bottom edge may cut the trunk: that is a waist shot; a hand may leave the frame).
   * "out": nothing of it shows, not a hat brim, not a hand, not the plate it holds.
   * "cut": anything in between: the edge of the frame runs through it.
   * A bean that is walking in, walking out or tumbling is "free": the edge may cut it on its way.
   */
  const beans = (view: View, frame: number, m = 0): BeanState[] => {
    const project = proj(view);
    return shot.actors.map((a) => {
      if (a.flip || (a.enter !== "none" && frame < 16) || (a.exit !== "none" && frame > shot.duration - 17)) return "free";
      const q = project(worldOf(axes, actorXAt(shot, a, frame), actorZAt(shot, a, frame)));
      if (q.depth < 0.3) return "out";
      const k = q.s * a.scale, pose = poseAt(shot, a, frame), lying = pose === "lie" || pose === "liePull";
      // everything of it that can show: the widest the pose gets, the hat, and what it holds
      const reach = beanBox(pose), hold = a.holding ? 45 : 0;
      const all: Box = [q.x + (reach[0] - hold) * k, q.y + reach[1] * k, q.x + (reach[2] + hold) * k, q.y + reach[3] * k];
      if (all[2] <= -m || all[0] >= FW + m || all[3] <= -m || all[1] >= FH + m) return "out";
      // head and trunk together, and the head alone (include carried knocker pole tip so sweep-pole keeps the tip inside the frame)
      const hasPole = a.holding === "knockpole" && pose === "carryPole";
      const body: Box = lying
        ? [q.x - UNITS * 1.05 * k, q.y - 170 * k, q.x + 40 * k, q.y]
        : [q.x - (hasPole ? 118 : 92) * k, q.y - UNITS * (hasPole ? 1.46 : 1.08) * k, q.x + (hasPole ? 118 : 92) * k, q.y - UNITS * 0.3 * k];
      const chin = lying ? body[3] : q.y - UNITS * 0.6 * k;
      if (body[0] < m || body[2] > FW - m) return "cut";            // a side edge runs through it
      if (body[1] < m) return "cut";                                // the top edge runs through the head, or the head is gone and a trunk is left
      if (chin > FH - m) return "cut";                               // the bottom edge runs through the head
      return "in";
    });
  };
  const BG_ONLY_PROPS = new Set(["tree", "pinetree", "palm", "building", "house", "cloud", "sun", "moon", "mountain", "cable_run_3d", "speaker_3d", "security_cam_3d", "pedestal_spotlight"]);
  const PROP_SURFACE_H: Record<string, number> = { table: 0.78, dining_table: 0.78, desk: 0.78, counter: 1.04, bar_counter: 1.04, pedestal: 1.05, coffee_table: 0.46, bench: 0.46, crate: 0.62, shelf: 0.90 };
  const PROP_TABLETOP = new Set(["ceramic_mug_3d", "biscuit_jar_3d", "book_stack_3d", "water_bottle_3d", "note_card_3d", "envelope_3d", "invitation_card_3d", "key_3d", "coin_gold_3d", "money_pile_3d", "briefcase_3d", "button", "paper", "letter", "card", "ticket", "warningnote", "money", "moneybag", "coin", "coins", "gem", "key", "trophy", "bomb", "gift", "box", "chest", "cup", "mug", "coffee", "bowl", "phobowl", "plate", "food", "pizza", "book", "laptop", "phone", "lamp", "candle", "clock", "stopwatch", "calendar", "bottle", "glass", "jar", "radio", "camera", "liemachine"]);
  const propSurfaces = shot.props.map((sp, spi) => ({ h: PROP_SURFACE_H[sp.type], x: place[spi].x, z: place[spi].z, scale: sp.scale ?? 1 })).filter((s) => s.h !== undefined);
  const propBoundsWorld = (pi: number): { foot: V3; centre: V3; halfM: number; topM: number; isBgOnly: boolean } => {
    const q = shot.props[pi], st = place[pi];
    let liftM = (q.y ?? 0) / METRE;
    if ((q.y === undefined || q.y === 0) && PROP_TABLETOP.has(q.type)) {
      const host = propSurfaces.find((s) => Math.abs(s.x - st.x) <= 0.36 * s.scale && Math.abs(s.z - st.z) <= 0.22 * s.scale);
      if (host) liftM = host.h * host.scale;
    }
    const obj = object3dFor(q.type, objects, !q.label && !q.glow);
    const sz = obj ? objectSize(objects, obj) : null;
    const halfM = sz ? Math.max(0.18, sz.half * q.scale) : Math.max(0.22, 0.34 * q.scale);
    const heightM = sz ? Math.max(0.24, sz.top * q.scale) : Math.max(0.32, 0.56 * q.scale);
    const foot = worldOf(axes, st.x, st.z, liftM);
    const centre: V3 = [foot[0], foot[1] + heightM * 0.58, foot[2]];
    return { foot, centre, halfM, topM: liftM + heightM, isBgOnly: BG_ONLY_PROPS.has(q.type) };
  };
  const probeProps = (view: View, frame: number, m = 0): PropVisState[] => {
    const project = proj(view);
    const tSec = frame / 30;
    const hiddenSet = new Set([...hiddenIn[kOf(frame)]].map((i) => signs[i].prop));
    return shot.props.map((q, pi) => {
      if (hiddenSet.has(pi)) return "hidden";
      if (typeof q.showAt === "number" && tSec < q.showAt) return "hidden";
      if (typeof q.hideAt === "number" && tSec >= q.hideAt) return "hidden";
      const b = propBoundsWorld(pi);
      const p = project(b.centre);
      if (p.depth < 0.25) return "out";
      const rx = Math.min(180, Math.max(24, b.halfM * METRE * p.s * 0.65));
      const ry = Math.min(200, Math.max(24, (b.topM - (b.foot[1] - axes.stage[1])) * 0.42 * METRE * p.s));
      if (p.x + rx <= -m || p.x - rx >= FW + m || p.y + ry <= -m || p.y - ry >= FH + m) return "out";
      if (p.x - rx < m || p.x + rx > FW - m || p.y - ry < m || p.y + ry > FH - m) return "cut";
      return "in";
    });
  };
  const viewOf = (c: Comp, frame?: number): View => {
    const rawEye = eyeOf(c, axes), rawLook = lookOf(c, tan);
    const tr = frame !== undefined ? trackingDeltaFor(shot, frame) : { dxM: 0, dzM: 0 };
    const ox = axes.right[0] * tr.dxM + axes.back[0] * tr.dzM;
    const oz = axes.right[2] * tr.dxM + axes.back[2] * tr.dzM;
    const eye: V3 = [rawEye[0] + ox, rawEye[1], rawEye[2] + oz];
    const look: V3 = [rawLook[0] + ox, rawLook[1], rawLook[2] + oz];
    if (shot.camOffset === "leftThird" || shot.camOffset === "rightThird") {
      const visH = 2 * tan * c.dist, visW = (visH * FW) / FH;
      const shift = shot.camOffset === "leftThird" ? 0.11 * visW : -0.11 * visW;
      const fx = look[0] - eye[0], fz = look[2] - eye[2], n = Math.hypot(fx, fz) || 1;
      return { from: eye, look: [look[0] + (-fz / n) * shift, look[1], look[2] + (fx / n) * shift], fov, roll: c.roll };
    }
    return { from: eye, look, fov, roll: c.roll };
  };
  /**
   * The share of the frame the world keeps from this camera (gate 6): 1 minus what the beans, the flat drawings and the card cover.
   * Every bean counts at the size it is really drawn: a bean that stands nearer the lens than the lead is bigger than the lead.
   */
  const worldFrom = (view: View, frame: number): number => {
    const project = proj(view), part = (box: Box) => {
      const w = Math.min(FW, box[2]) - Math.max(0, box[0]), h = Math.min(FH, box[3]) - Math.max(0, box[1]);
      return w > 0 && h > 0 ? (w * h) / ((box[2] - box[0]) * (box[3] - box[1])) : 0;
    };
    const bArea = beanAreaFor(format);
    let taken = insertShare;
    for (const a of shot.actors) {
      const q = project(worldOf(axes, actorXAt(shot, a, frame), actorZAt(shot, a, frame)));
      if (q.depth < 0.3) continue;
      const k = q.s * a.scale, tall = UNITS * k;
      taken += bArea * (tall / FH) ** 2 * part([q.x - 105 * k, q.y - 1.12 * tall, q.x + 105 * k, q.y]);
    }
    signs.forEach((g, i) => { // a flat sign is a drawing on top of the world, like a bean
      if (!g.flat || hiddenIn[kOf(frame)].has(i)) return;
      const q = project(g.centre), k = q.s * g.flat.scale, f = g.flat.box;
      if (q.depth > 0.3) taken += (((f[2] - f[0]) * (f[3] - f[1]) * k * k) / (FW * FH)) * 1.15 * part([q.x + f[0] * k, q.y + f[1] * k, q.x + f[2] * k, q.y + f[3] * k]);
    });
    for (const f of flats) if (f.flat) { const q = project(f.at); if (q.depth > 0.3) taken += ((2 * f.half * f.top * q.s * q.s) / (FW * FH)) * 0.6 * part([q.x - f.half * q.s, q.y - f.top * q.s, q.x + f.half * q.s, q.y]); }
    return 1 - Math.min(0.95, taken);
  };
  /** Nothing in the shot walks, changes pose or zooms: one frame of a set-up then tells the same as any other. */
  const hasEventMotion = (shot.eventsResolved ?? []).some((ev) =>
    ev.action === "walk" || ev.action === "step" || ev.action === "pressButton" || ev.action === "openDoor" || ev.action === "closeDoor" || ev.action === "pickUp" || ev.action === "pullCollar" || ev.action === "pull",
  );
  const still = !hasEventMotion && shot.camera !== "crashZoom" && shot.actors.every((a) => a.moveTo === undefined && !(a.moves && a.moves.length) && a.enter === "none" && a.exit === "none") && !shot.beatsResolved.some((b) => b.zoom || b.pose);
  const spanOf = (f0: number, f1: number): number[] => {
    if (still) return [f0];
    const frames = [f0, Math.floor((f0 + f1) / 2), f1 - 1];
    if (shot.camera === "tracking") for (let f = f0 + 6; f < f1 - 1; f += 6) frames.push(f);
    if (shot.camera === "crashZoom" && f0 < 9) for (let f = f0 + 1; f < Math.min(f1, 10); f++) frames.push(f); // the crash zoom starts wide: every frame of it counts
    for (const b of shot.beatsResolved) if (b.zoom && b.frame >= f0 && b.frame < f1) frames.push(Math.min(f1 - 1, b.frame + 2), Math.min(f1 - 1, b.frame + 4), Math.min(f1 - 1, b.frame + 7));
    if (shot.actors.some((a) => a.enter !== "none") && f0 < 17 && f1 > 17) frames.push(17); // the first frame after a walk-in
    if (shot.actors.some((a) => a.exit !== "none") && f1 > shot.duration - 18 && f0 < shot.duration - 18) frames.push(shot.duration - 18); // the last frame before a walk-out
    return frames;
  };
  /**
   * What one camera does to the signs and to the beans, at its worst over a few frames (the beans may walk meanwhile).
   * `crowd` counts pairs of signs that stand almost on top of each other in the picture: allowed, but a flaw.
   */
  const faults = (c: Comp, frames: number[]): { signs: SignState[]; cut: number; crowd: number; world: number } => {
    const all: SignState[][] = []; let cut = 0, crowd = 0, world = 1;
    const leadActor = shot.camera === "tracking" ? (shot.actors.find((a) => a.id === shot.focus) ?? shot.actors[0]) : undefined;
    for (const f of frames) {
      const v = viewOf(dress(shot, c, f), f);
      if (leadActor) {
        if (v.from[1] < scenery.floorFor(v.from[0], v.from[2]) - 0.02) cut++;
        else {
          const leadPos = worldOf(axes, actorXAt(shot, leadActor, f), actorZAt(shot, leadActor, f), 1.05);
          if (scenery.reach(leadPos, v.from) < 0.999) cut++;
        }
      }
      world = Math.min(world, worldFrom(v, f));
      if (signs.length) {
        const seen = survey(v, f, SL);
        all.push(seen.states);
        let pairs = 0;
        for (let i = 0; i < signs.length; i++) for (let j = i + 1; j < signs.length; j++) if (seen.states[i] === "safe" && seen.states[j] === "safe" && touches(seen.boxes[i]!, seen.boxes[j]!, 46)) pairs++;
        crowd = Math.max(crowd, pairs);
      }
      const bStates = beans(v, f, SL);
      const leadIdx = leadActor ? shot.actors.indexOf(leadActor) : -1;
      const leadLost = leadIdx >= 0 && bStates[leadIdx] === "out" ? 1 : 0;
      cut = Math.max(cut, bStates.filter((b) => b === "cut").length + leadLost);
    }
    // a picture in which the world keeps too little of the frame counts like a cut bean: it breaks a floor gate (gate 6)
    return { signs: signs.map((_, i) => all.map((st) => st[i]).find(badSign) ?? (all.every((st) => st[i] === "safe") ? "safe" : "out")), cut: cut + (world < WORLD_PLAN ? 1 : 0), crowd, world };
  };

  /** Moves a camera out of the ground and out of anything solid between it and the lead. Returns null when no usable place is left. */
  const settle = (c: Comp, chest: V3, strict: boolean, top = elMax + 6): Comp | null => {
    let out = { ...c };
    for (let pass = 0; pass < 3; pass++) {
      const eye = eyeOf(out, axes), floor = scenery.floorFor(eye[0], eye[2]);
      if (eye[1] < floor) { // lift the camera along its arc until it clears the ground (or the crop it stands in)
        const el = (Math.asin(clamp((floor + 0.04 - out.at[1]) / out.dist, -1, 1)) * 180) / Math.PI;
        if (el > top) return null;
        out = { ...out, el };
        continue;
      }
      const r = scenery.reach(chest, eye);
      if (r >= 0.999) return out;
      const shorter = Math.hypot(eye[0] - chest[0], eye[1] - chest[1], eye[2] - chest[2]) * r - 0.4; // stop just in front of what is in the way
      if (shorter < 1.3 || (strict && shorter < out.dist * 0.6)) return null;
      out = { ...out, dist: Math.min(out.dist, shorter) };
    }
    return scenery.reach(chest, eyeOf(out, axes)) >= 0.999 ? out : null;
  };

  /**
   * Is a light source inside the picture from here, and in the open? Returns its name, or null.
   * `frames`: the frames of the shot the picture is held for. A sun behind a bean's head or behind an insert card is in the frame
   * and still cannot be seen: the beans and the cards are drawn on top of the world.
   */
  const lightFrom = (c: Comp, frames: number[] = [0]): string | null => {
    const eye = eyeOf(c, axes), look = lookOf(c, tan);
    // a light source at the very top edge still reads as a light (E22 #1/#6: the
    // streetlamp sits at y≈0.93 and is clearly visible in the render; 0.93 cut it)
    const ok = (q: { x: number; y: number } | null) => q !== null && Math.abs(q.x) < 0.9 && q.y > -0.35 && q.y < 0.98;
    const project = proj(viewOf(c)), asp = FW / FH;
    const covers: Box[] = cardFace ? [[cardFace[0] - 24, cardFace[1] - 24, cardFace[2] + 24, cardFace[3] + 24]] : [];
    for (const f of frames) for (const a of shot.actors) {
      const q = project(worldOf(axes, actorXAt(shot, a, f), a.z)), k = q.s * a.scale, b = beanBox(poseAt(shot, a, f));
      if (q.depth > 0.2) covers.push([q.x + b[0] * k - 30, q.y + b[1] * k - 30, q.x + b[2] * k + 30, q.y + b[3] * k + 30]);
    }
    const open = (p: V3) => { const q = project(p); return !covers.some((b) => q.x > b[0] && q.x < b[2] && q.y > b[1] && q.y < b[3]); };
    if (ok(inFrame(eye, look, scenery.sun, tan, true, asp)) && scenery.seesSun(eye) && open([eye[0] + scenery.sun[0] * 1000, eye[1] + scenery.sun[1] * 1000, eye[2] + scenery.sun[2] * 1000])) return "sun";
    for (const e of scenery.emitters) if (ok(inFrame(eye, look, e.at, tan, false, asp)) && scenery.reach(eye, e.at) > 0.9 && open(e.at)) return e.kind;
    for (const g of glowProps) if (ok(inFrame(eye, look, g, tan, false, asp)) && open(g)) return "prop";
    return null;
  };

  const setups: Setup[] = [];
  const shown: boolean[] = signs.map(() => false);
  let anyLit = false;
  const centres: Comp[] = [];
  /** Plans set-up number k. With `mustLight` only a picture with a light source in it will do (null when there is none). */
  /**
   * How far back the lens may go for a vast picture inside a room: the shell's own far edge (box and wall parts — side walls and
   * ceiling) measured along the camera's travel direction from the stage, minus one step. G24 follow-up (round 4): a room has not
   * room for a vast picture (see `roomy` in timeline.ts), and the old code only PENALISED non-roomy places when choosing which
   * shots get a vast establishing set-up — with one indoor location the camera still pulled ~30 m back, through the open face of
   * the shell, and the room became a dollhouse in a void. With this cap the vast pull stops just inside the room: the room fills
   * the frame and the lead stays small relative to the room. Open places are untouched (`scenery.indoor` is false there, so the
   * 30 m establishing pull of the desert and the stadium is exactly as it was).
   */
  const shellInside = (() => {
    if (!scenery.indoor) return Infinity;
    let far = 0;
    for (const p of location.parts) {
      const dims: [number, number, number] | null = p.box ?? (p.wall ? [p.wall[0], p.wall[1], p.wall[2]] : null);
      if (!dims) continue;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = p.at[0] + (sx * dims[0]) / 2, z = p.at[2] + (sz * dims[2]) / 2;
        far = Math.max(far, (x - axes.stage[0]) * axes.back[0] + (z - axes.stage[2]) * axes.back[2]);
      }
    }
    return far > 0 ? Math.max(4, far - 1.2) : Infinity;
  })();
  const planOne = (k: number, mustLight: boolean, noReaction = false): { setup: Setup; centre: Comp; cut: number } | null => {
    const from = starts[k], prev: Comp | null = k > 0 ? centres[k - 1] ?? null : null, prevSetup: Setup | null = k > 0 ? setups[k - 1] ?? null : null;
    const to = k + 1 < starts.length ? starts[k + 1] : shot.duration, secs = Math.max(0.3, (to - from) / 30);
    hiddenIn[k].clear();
    // ---- how tight, and on whom
    let step = 0;
    if (k % 2 === 1) step = shot.camera === "pushIn" || shot.camera === "crashZoom" ? 0 : (fi >= 4 ? -1 : 1);
    // a vast shot opens small and then goes in to the lead; with a pull-out it is the other way round, and ends on the vast picture
    // (a shot the engine chose for a vast establishing set-up, `establish`, gets exactly one such set-up and is otherwise framed as written)
    const vastHere = (shot.framing === "vast" || !!shot.establish) && (shot.camera === "pullOut" && starts.length > 1 ? k === starts.length - 1 : k === 0);
    let framing: Framing = vastHere ? "vast" : shot.framing === "vast" ? "full" : LADDER[clamp(fi + step, 1, step === 0 ? 5 : 4)];
    if (insertShare > 0 && framing !== "vast") framing = "wide";
    const rawSize = framing === "vast" ? SIZE.vast : Math.min(SIZE[framing], cap);
    const tight = rawSize >= 0.4;
    // Never abandon an explicitly quoted/focused speaker off-screen on odd setups; only cut to reaction when focus is open
    const lockFocus = Boolean(shot.quote || shot.focus);
    const who = !noReaction && !lockFocus && k % 2 === 1 && tight && others.length ? others[(k >> 1) % others.length] : undefined;
    const target = targetOf(shot, axes, framing, who, to - 1, location, objects), aimedId = who ?? shot.focus ?? shot.actors[0]?.id;
    // Portrait 9:16 lying body spans 1.05*HEIGHT horizontally (~1080px width cap); empty-stage scenery shots (0 actors, 0 props, no part focus) also need full-stage room
    const size = target.lying && !wide
      ? Math.min(rawSize, 0.46)
      : shot.actors.length === 0 && !target.isPart && shot.props.length === 0
        ? Math.min(rawSize, 0.40)
        : rawSize;
    const under = cardFace ? (cardFace[3] + 30) / FH : 0; // under an insert card the head starts below the card
    const liftAt = (z: number) => liftFor(z, target.lying ? 0.5 : target.aim, under, wide);
    const lift = target.lift ?? liftAt(size);
    // standing: aim at the chest or the face. Lying: aim so that the body lands just under the middle (the standing aim left it too low, under the platform's text)
    const aim = target.lying ? LIE.axis + (LIE.below + lift) / size : target.aim;
    const at: V3 = [target.ground[0], target.ground[1] + HEIGHT * aim, target.ground[2]];
    const dist = framing === "vast" ? Math.min(HEIGHT / (size * 2 * tan), shellInside) : HEIGHT / (size * 2 * tan); // G24: a vast picture indoors stops inside the room (shellInside); outdoors shellInside is Infinity
    const capD = framing === "vast" ? shellInside : Infinity; // G24: no aim, drift or fallback of a vast set-up may go past the shell
    const dramatic = shot.camera === "crashZoom" || shot.camAngle === "dutch" || shot.fx.some((f) => DRAMA.has(f)) || shot.beatsResolved.some((b) => b.frame >= from - 4 && b.frame < to && ((b.fx && DRAMA.has(b.fx)) || (b.expression && TENSE.has(b.expression))));
    // v29 chest/eye-level camera heights so 3D walls, windows, sky & street depth frame the subject instead of empty floor tiles
    const heights = scenery.indoor ? (tight ? [-3, 0, 3] : [0, 2, 5]) : framing === "vast" ? [5, 8, 11] : tight ? [-5, -1, 2, 5] : [1, 4, 7, 10];
    const autoEl = heights[Math.floor(rand(seed * 53 + k * 3.1) * heights.length) % heights.length];
    const camAngle = shot.camAngle && shot.camAngle !== "auto" ? shot.camAngle : undefined;
    const wantEl = camAngle === "worm" ? (scenery.indoor ? -11 : -15)
      : camAngle === "low" ? (scenery.indoor ? -7 : -9)
      : camAngle === "eye" ? 2
      : camAngle === "pov" ? 1
      : camAngle === "ots" ? 4
      : camAngle === "high" ? (scenery.indoor ? 17 : 25)
      : camAngle === "bird" ? (scenery.indoor ? 23 : 41)
      : autoEl;
    // For OTS (Over-The-Shoulder), prefer an oblique 3/4 side angle on the side of the non-focus actor
    const otsSign = (() => {
      if (camAngle !== "ots" || shot.actors.length < 2) return (shot.index % 2 ? 1 : -1);
      const focusActor = shot.actors.find((a) => a.id === aimedId) ?? shot.actors[0];
      const otherActor = shot.actors.find((a) => a.id !== focusActor.id);
      return otherActor && otherActor.x < focusActor.x ? -1 : 1;
    })();

    // ---- what the camera may aim at, and from how far.
    //      The search goes in rounds, and stops at the first round that gives a picture with nothing wrong in it:
    //        0  the framing the story asked for
    //        1  the whole group instead of the lead; framings made to measure for cast and signs; the lead from a step back;
    //           the lead from closer in (when the shot still lacks a light source)
    //        2  further back
    //        3  the last resort: every aim again, from further round and from higher up than a camera normally goes
    //      "Nothing wrong": no sign cut, covered or outside the safe zone; no bean cut by the frame edge; the story's signs shown; a light source.
    const group = !who && shot.actors.length > 1;
    type Aim = { at: V3; dist: number; lift?: number; lead: boolean; off: number };
    const leadAt = (back: number): Aim => ({ at, dist: Math.min(dist / back, capD), lead: true, off: Math.abs(Math.log(back)) }); // G24: the "further back" rounds stop at the shell too
    const mid = Math.floor((from + to) / 2), along = (q: V3) => (q[0] - axes.stage[0]) * axes.right[0] + (q[2] - axes.stage[2]) * axes.right[2], deep = (q: V3) => (q[0] - axes.stage[0]) * axes.back[0] + (q[2] - axes.stage[2]) * axes.back[2];
    /** A framing made to measure: everything in `pts` side by side inside `zone` (a share of the frame's width and height), never closer than asked. */
    const fit = (pts: { p: V3; half: number; top: number }[], zoneW: number, zoneH: number, liftTo?: number): Aim => {
      const lo = Math.min(...pts.map((q) => along(q.p) - q.half)), hi = Math.max(...pts.map((q) => along(q.p) + q.half)), top = Math.max(...pts.map((q) => q.top));
      const centre = (lo + hi) / 2, dz = pts.reduce((n, q) => n + deep(q.p), 0) / pts.length;
      const frameH = Math.max((hi - lo + 0.4) / (zoneW * (FW / FH)), (top + 0.4) / zoneH) * 1.05; // metres of world the frame must show, top to bottom
      const far = Math.min(Math.max(dist, frameH / (2 * tan)), capD); // G24: a vast picture never aims past the shell (Infinity indoors-out normal shots)
      const here = HEIGHT / (2 * tan * far);
      return {
        at: [axes.stage[0] + axes.right[0] * centre + axes.back[0] * dz, liftTo !== undefined ? axes.stage[1] + top / 2 : at[1], axes.stage[2] + axes.right[2] * centre + axes.back[2] * dz],
        dist: far, lift: liftTo ?? liftAt(here), lead: false, off: Math.abs(Math.log(far / dist)) + 0.15,
      };
    };
    const endF = Math.max(0, shot.duration - 1);
    const beanPts = shot.actors.map((a) => ({
      p: worldOf(
        axes,
        shot.camera === "tracking" ? (actorXAt(shot, a, 0) + actorXAt(shot, a, endF)) * 0.5 : actorXAt(shot, a, mid),
        shot.camera === "tracking" ? (actorZAt(shot, a, 0) + actorZAt(shot, a, endF)) * 0.5 : actorZAt(shot, a, mid),
      ),
      half: 0.5,
      top: HEIGHT * 1.2,
    }));
    const focalProps = (!shot.aim && !who && framing !== "vast")
      ? shot.props
          .map((q, pi) => ({ q, pi, b: propBoundsWorld(pi) }))
          .filter(({ q, b }) => {
            if (b.isBgOnly || q.count < 1) return false;
            if (q.x < 0.05 || q.x > 0.95) return false;
            if (typeof q.showAt === "number" && q.showAt * 30 >= to) return false;
            if (typeof q.hideAt === "number" && q.hideAt * 30 <= from) return false;
            return true;
          })
      : [];
    const focalPropPts = focalProps.map(({ b }) => ({ p: b.foot, half: Math.max(0.32, b.halfM), top: Math.max(0.8, b.topM) }));
    const rounds: Aim[][] = [[leadAt(1)], [], [], []];
    if (focalPropPts.length > 0 && beanPts.length > 0) {
      rounds[0].push(fit([...beanPts, ...focalPropPts], 1 - 2 * 64 / FW, 0.80));
      rounds[1].push(fit([...beanPts, ...focalPropPts], 1 - 2 * 90 / FW, 0.76));
    }
    if (shot.actors.length > 1) rounds[1].push(fit(beanPts, 1 - 2 * 60 / FW, 0.8)); // the whole group, each bean whole
    if (signs.length) {
      // cast and signs together inside the safe zone. Once with the signs the story itself put up, once with every sign near the cast.
      const safeW = (FSAFE.right - FSAFE.left - 2 * SL) / FW, safeH = (FSAFE.bottom - FSAFE.top - 2 * SL) / FH, liftSafe = 0.5 - (FSAFE.top + FSAFE.bottom) / 2 / FH;
      const ptOf = (g: Tracked) => g.flat
        ? { p: g.centre, half: (Math.abs(g.flat.box[2] - g.flat.box[0]) / 2 / METRE) * g.flat.scale + Math.abs((g.flat.box[0] + g.flat.box[2]) / 2 / METRE) * g.flat.scale, top: (-g.flat.box[1] / METRE) * g.flat.scale }
        : { p: g.centre, half: Math.hypot(g.corners![1][0] - g.corners![0][0], g.corners![1][2] - g.corners![0][2]) / 2, top: Math.max(...g.corners!.map((q) => q[1])) - axes.stage[1] };
      const own = signs.filter((g, i) => g.prop !== undefined && !shown[i]), near = signs.filter((g) => Math.hypot(g.centre[0] - target.ground[0], g.centre[2] - target.ground[2]) < 6);
      if (own.length) rounds[1].push(fit([...beanPts, ...own.map(ptOf)], safeW, safeH, liftSafe));
      if (near.length && near.length !== own.length) rounds[1].push(fit([...beanPts, ...near.map(ptOf)], safeW, safeH, liftSafe));
    }
    rounds[1].push(leadAt(0.76));
    // a shot that has shown no light source yet may go in closer for one: a tight picture leaves the signs out and lets the lens look up at the sun
    if (!anyLit && framing !== "vast" && size * 1.4 <= cap * 1.02) rounds[1].push(leadAt(1.4));
    rounds[2].push(leadAt(0.55));
    if (shot.actors.length > 1) rounds[2].push(fit(beanPts, 0.62, 0.7));
    rounds[2].push(leadAt(0.38));
    rounds[3] = [...rounds[0], ...rounds[1], ...rounds[2]];

    const leadSeen = (c: Comp): boolean => { // with the aim moved off the lead, the lead must still be whole in the picture
      if (target.isPart) {
        // A scenery part (a window sleeper) has no standing figure on the
        // ground below it: the lead is the part itself, so it is the part's
        // centre that must be whole in the picture — not a hypothetical bean
        // standing under the window, whose feet would sit below the frame
        // whenever the camera looks up at the glass (E22 #13).
        const q = proj(viewOf(c, mid))(target.chest);
        return q.depth > 0.3 && q.x > 100 && q.x < FW - 100 && q.y > 100 && q.y < FH - 100;
      }
      const leadActor = shot.actors.find((a) => a.id === aimedId) ?? shot.actors[0];
      const leadGround = shot.camera === "tracking" && leadActor
        ? worldOf(axes, actorXAt(shot, leadActor, mid), actorZAt(shot, leadActor, mid))
        : target.ground;
      const q = proj(viewOf(c, mid))(leadGround), top = q.y - UNITS * 1.15 * q.s;
      return q.depth > 0.3 && q.x > 150 && q.x < FW - 150 && top > (wide ? 60 : 110) && q.y < FH - (wide ? 60 : 150);
    };
    /** Smaller flaws of a picture of beans: one of the group left outside, a post standing across a bean, a post growing out of a head. */
    const flaws = (c: Comp): number => {
      const checkFrames = from === mid ? [from] : [from, mid];
      let worst = 0;
      for (const cf of checkFrames) {
        const project = proj(viewOf(c, cf));
        let n = 0;
        const heads: { box: Box; depth: number; id: string }[] = [], bodies: { box: Box; depth: number; id: string }[] = [];
        for (const a of shot.actors) {
          const q = project(worldOf(axes, actorXAt(shot, a, cf), actorZAt(shot, a, cf))), kk = q.s * a.scale;
          const head: Box = [q.x - 74 * kk, q.y - UNITS * 1.08 * kk, q.x + 74 * kk, q.y - UNITS * 0.62 * kk];
          const inside = q.depth > 0.3 && head[0] >= 12 && head[2] <= FW - 12 && head[1] >= 12 && head[3] <= FH - 12;
          if (!inside && group) n += 0.6;
          if (inside) heads.push({ box: head, depth: q.depth, id: a.id });
          if (q.depth > 0.3) bodies.push({ box: [q.x - 84 * kk, q.y - UNITS * 1.08 * kk, q.x + 84 * kk, q.y], depth: q.depth, id: a.id });
        }
        for (const post of nearPosts) {
          const a = project(post.foot), b = project(post.top);
          if (a.depth < 0.2 || b.depth < 0.2) continue;
          const pad = Math.max(8, post.r * METRE * a.s) + 10, strip: Box = [Math.min(a.x, b.x) - pad, Math.min(a.y, b.y), Math.max(a.x, b.x) + pad, Math.max(a.y, b.y)];
          if (bodies.some((o) => a.depth < o.depth - 0.2 && touches(strip, o.box))) n += 1;          // across a bean
          else if (heads.some((o) => a.depth > o.depth && touches(strip, o.box))) n += 0.35;          // out of a head
        }
        // v60: Never allow an extreme side angle (e.g. az=-58) to bury a co-star's face behind the foreground character!
        for (const h of heads) for (const o of bodies) {
          if (o.id === h.id || o.depth >= h.depth - 0.02) continue;
          const w = Math.min(h.box[2], o.box[2]) - Math.max(h.box[0], o.box[0]), t = Math.min(h.box[3], o.box[3]) - Math.max(h.box[1], o.box[1]);
          if (w > 0 && t > 0 && w * t > 0.22 * (h.box[2] - h.box[0]) * (h.box[3] - h.box[1])) n += h.id === aimedId ? 8 : 6;
        }
        worst = Math.max(worst, n);
      }
      return worst;
    };
    // ---- how far apart the cast's heads sit on screen (E22 v4 handover): two actors handing something over must meet at the same
    //      height, but a steep side camera puts one head ~130px above the other and their hands can never meet within the 18px the
    //      action check requires. A frontal, level camera keeps the heads level. 0.1/pt is a nudge, not a gate: it must not outweigh
    //      a light source (+30) or a spoiled sign (-100).
    const headSpread = (c: Comp): number => {
      if (shot.actors.length < 2) return 0;
      const project = proj(viewOf(c));
      const ys: number[] = [];
      for (const a of shot.actors) {
        const st = stateAt(a.id, from);
        const footW = worldOf(axes, st.x / W, st.a.z, -st.yOff / METRE);
        const foot = project(footW);
        if (foot.depth <= 0.3) continue;
        const up = project([footW[0], footW[1] + 0.6, footW[2]]);
        const lean = (Math.atan2(up.x - foot.x, foot.y - up.y) * 180) / Math.PI;
        ys.push(headCircleFromState(st, cast, foot, lean, from, 30, strikesOf(a.id)).centre[1]);
      }
      return ys.length < 2 ? 0 : Math.max(...ys) - Math.min(...ys);
    };
    type Pick = { c: Comp; score: number; light: string | null; signs: SignState[]; cut: number; world: number; propErr: number; animErr: number };
    let best = null as Pick | null;
    const dbgAim: { az: number; el: number; dist: number; score: number; aimErr: number; light: string | null; flaws: number }[] = [];
    // ---- aim viewpoint (E22 v4): when the story names a knock target, the camera's
    //      azimuth decides whether the glass is even in frame: the actor is near the
    //      lens and the window is 5m behind him, so a side angle puts the glass far
    //      off to one side while the actor stays centred (parallax). Score every
    //      candidate viewpoint by the CORRECTED pole tip's distance to the glass at
    //      the contact frames (the aim correction overrides the swing direction, so
    //      the natural tip's distance is not what the renderer draws): a viewpoint
    //      the pole cannot land on the glass from is a bad viewpoint, however pretty.
    //      The drift refinement below only fine-tunes a viewpoint that is already
    //      roughly right — it could not rescue shots 4/6/8/12 of E22 v3, whose
    //      centres were picked with no aim term at all.
    const aimActor = shot.aim ? shot.actors.find((x) => x.id === (shot.aim!.actor ?? shot.actors[0]?.id)) ?? shot.actors[0] : undefined;
    const aimContactsAll = aimActor ? shot.beatsResolved.filter((bb) => (bb.actor ?? shot.actors[0]?.id) === aimActor.id && (bb.sfx === "knock" || bb.aim)).map((bb) => bb.frame) : [];
    const aimContacts = aimContactsAll.filter((f) => f >= from && f < to); // only the contacts this set-up actually shows
    const aimLeanDeg = (project: ReturnType<typeof projector>, p: V3, s: { x: number; y: number }) => { const u = project([p[0], p[1] + 0.6, p[2]]); return (Math.atan2(u.x - s.x, s.y - u.y) * 180) / Math.PI; };
    const aimViewErr = (c: Comp): number => {
      if (!shot.aim || !aimActor || !aimContacts.length) return 0;
      let err = 0;
      const project = proj(viewOf(c));
      for (const cf of aimContacts) {
        // Aim from the resolved actor state — the same state the renderer
        // samples — not from the actor's declared facing/moveTo. The old code
        // guessed walking from moveTo and used BUILD_NORMAL for every build,
        // so the scorer disagreed with the rig it was scoring.
        const st = stateAt(aimActor.id, cf);
        const footW = worldOf(axes, st.x / W, st.a.z, -st.yOff / METRE);
        const foot = project(footW);
        const af = poleAt({ state: st, frame: cf, project, footScreen: foot, leanDeg: aimLeanDeg(project, footW, foot) });
        if (!af) return Number.POSITIVE_INFINITY;
        // Score the CORRECTED tip (what the renderer actually draws at the
        // contact frame, weight 1): the aim correction overrides the swing
        // direction, so the natural tip's distance to the glass is irrelevant
        // to where the pole lands — only the length match (lenFactor) and the
        // glass being in frame decide the contact. Scoring the natural tip
        // picked viewpoints whose pole could never land on the glass
        // (E22 v4: az=40 chosen over az=10, err 288, glass off-frame).
        const d = Math.hypot(af.tipCorrected[0] - af.glassScreen[0], af.tipCorrected[1] - af.glassScreen[1]);
        // The action checker fails a contact whose tip misses the glass centre
        // by more than 6px: a viewpoint that cannot land the pole is not a
        // trade-off against a lamp, it is a broken shot. Penalise a miss
        // steeply so the planner never trades a real contact for the +30
        // light bonus (E22 v4: az=25/el-2 landed within 3px but lost to
        // az=30/el-2, 49px, on light alone).
        const tipErr = d > 6 ? 500 + d : d;
        const glassOff = af.glassRect[0] < 0 || af.glassRect[1] < 0 || af.glassRect[2] > FW || af.glassRect[3] > FH ? 600 : 0;
        const tipOff = af.tipCorrected[0] < 0 || af.tipCorrected[0] > FW || af.tipCorrected[1] < 0 || af.tipCorrected[1] > FH ? 400 : 0;
        err += tipErr + 250 * Math.abs(af.lenFactor - 1) + glassOff + tipOff;
      }
      return err / aimContacts.length;
    };
    // ---- visible animation (E22 v4 #12): when the location animates a part
    //      inside this set-up's window (a curtain sliding open, a guest waving),
    //      the camera must keep that part in frame while it moves — a side angle
    //      puts a far-wall window off-frame while the actor stays centred
    //      (parallax), exactly like the knock glass. Score every candidate
    //      viewpoint by the animated parts' distance outside the frame at the
    //      animation's sample times; the steep miss penalty means a viewpoint
    //      that hides the animation is never traded for a light bonus.
    //      Only box/sign parts (surfaceOf needs a face); the centres are
    //      resolved once here — they depend on the part and the time, not on
    //      the camera — so each candidate only projects them.
    const animSamples: { frame: number; centre: V3 }[] = (() => {
      const win0 = (shot.from + from) / 30, win1 = (shot.from + to) / 30;
      const refs = new Map<string, { t0: number; t1: number }>();
      for (const inst of partInstances(location, objects, win0)) {
        const a = inst.part.anim;
        // v32: skip looping ambient background motion (taxis/boats/clouds/pulses) so ambient scenery never hijacks the camera away from characters & story props!
        if (!a || a.loop || a.t0 === undefined || a.t1 === undefined) continue;
        if (a.t1 < win0 || a.t0 > win1) continue; // animation outside this set-up
        if (!inst.part.box && !inst.part.sign) continue;
        if (!refs.has(inst.path)) refs.set(inst.path, { t0: a.t0, t1: a.t1 });
      }
      const out: { frame: number; centre: V3 }[] = [];
      for (const [path, w] of refs) {
        for (const t of [w.t0, (w.t0 + w.t1) / 2, w.t1]) {
          const tc = clamp(t, win0, win1);
          const inst = resolvePart(location, objects, `path:${path}`, tc);
          out.push({ frame: clamp(Math.round(tc * 30 - shot.from), from, to - 1), centre: surfaceOf(inst).center });
        }
      }
      return out;
    })();
    const animViewErr = (c: Comp): number => {
      if (!animSamples.length) return 0;
      let err = 0;
      const project = proj(viewOf(c));
      for (const s of animSamples) {
        const p = project(s.centre);
        if (p.depth <= 0.2) { err += 600; continue; }
        const outside = Math.max(0, -p.x, p.x - FW, -p.y, p.y - FH);
        if (outside > 0) err += 500 + outside;
      }
      return err;
    };
    // v32: focal story prop visibility error — never crop a narrated button, note, money pile, table, or door off the 9:16 edge!
    const propViewErr = (c: Comp): number => {
      if (!focalProps.length) return 0;
      let err = 0;
      const project = proj(viewOf(c));
      const mx = wide ? 80 : 68, myTop = 88, myBot = wide ? 80 : 120;
      for (const { b } of focalProps) {
        const p = project(b.centre);
        if (p.depth <= 0.25) { err += 520; continue; }
        const rx = Math.min(120, Math.max(22, b.halfM * METRE * p.s * 0.55));
        const outside = Math.max(0, (mx + rx) - p.x, p.x - (FW - mx - rx), myTop - p.y, p.y - (FH - myBot));
        if (outside > 0) err += 360 + outside;
      }
      return err;
    };
    const last = k === starts.length - 1;
    // A sign of the place is established once per shot: in the first set-up, or in the second when the shot opens the video (the very first picture belongs to the hook).
    const establish = k === (shot.index === 0 && starts.length > 1 ? 1 : 0);
    const clean = (x: Pick) => !x.signs.some(badSign) && x.cut === 0;
    /** Nothing wrong with it. */
    const fine = (x: Pick) => clean(x) && x.propErr < 100 && x.animErr < 100 && x.signs.every((st, i) => st === "safe" || shown[i] || signs[i].prop === undefined) && (anyLit || !!x.light || !last) && (!mustLight || !!x.light);
    for (const strict of [true, false]) {
      for (const [ri, round] of rounds.entries()) {
        if (ri > 0 && best && fine(best)) break;
        if (ri === 3 && best && clean(best)) break; // the last resort is for a spoiled sign or a cut bean only
        const azs = ri === 3 ? azWide : azGrid, els = ri === 3 ? elWide : elGrid;
        for (const aimed of round) for (const az of azs) for (const el of els) {
          const want = aimed.dist, sizeHere = HEIGHT / (2 * tan * want);
          const c = settle({ at: aimed.at, dist: want, az, el, roll: 0, lift: aimed.lift ?? target.lift ?? (want === dist ? lift : liftAt(sizeHere)) }, target.chest, strict, ri === 3 ? 60 : undefined);
          if (!c || (strict && c.dist < want * 0.92)) continue; // pushed in by something in the way: the bean would be drawn bigger than the world can afford
          if (!aimed.lead || want !== dist) { if (shot.actors.length && !leadSeen(c)) continue; }
          const light = lightFrom(c, still ? [from] : [from, to - 1]);
          if (mustLight && !light) continue;
          const aimErrDbg = aimContacts.length ? aimViewErr(c) : 0;
          const animErrDbg = animSamples.length ? animViewErr(c) : 0;
          const propErrDbg = focalProps.length ? propViewErr(c) : 0;
          // must-light re-plan: a lit picture in which the pole misses the glass is not a fix — it trades the light gate for a broken
          // contact. Only lit candidates that also land the pole count; if none exists, planOne returns null and the good-aim set-up
          // stays (the shot is dark, a planner-internal cost, not a broken contact). A passing candidate has err <= ~31 (tip <=6px,
          // lenF near 1); a failing contact contributes >=500 via the steep miss penalty, so 100 separates them.
          if (mustLight && aimContacts.length && aimErrDbg >= 100) continue;
          if (mustLight && animSamples.length && animErrDbg >= 100) continue;
          if (mustLight && focalProps.length && propErrDbg >= 100) continue;
          let score = rand(seed * 977 + k * 7.3 + az * 1.31 + el * 3.7 + want * 0.37 + (aimed.lead ? 0 : 0.73)) * 0.9;
          if (light) score += anyLit ? 0.3 : last ? 30 : 6; // every shot shows a light source: by its last set-up at the latest. Once it has, the camera is free to look elsewhere
          // v35: explicit camAngle (worm/low/high/bird/ots/dutch/eye) carries real directorial weight so dramatic angles actually win!
          score -= Math.abs(c.el - wantEl) * (camAngle ? 1.55 : 1 / 9);
          if (camAngle === "ots") {
            const absAz = Math.abs(c.az);
            score += absAz >= 32 && absAz <= 56 ? 14.0 : -Math.abs(absAz - 44) * 0.65;
            score += Math.sign(c.az) === otsSign ? 5.0 : -2.5;
          } else if (camAngle === "pov") {
            score += Math.abs(c.az) <= 16 ? 5.0 : -Math.abs(c.az - 8) * 0.35;
          } else if (shot.camera === "tracking") {
            // Side-3/4 tracking vantage emphasizes sweeping world parallax as the runner tears past
            const absAz = Math.abs(c.az);
            score += absAz >= 10 && absAz <= 32 ? 3.5 : -Math.abs(absAz - 20) * 0.12;
          }
          score -= (1 - c.dist / want) * 5; // an arm cut short by a wall gives a tighter picture than was asked for
          score -= flaws(c) * 5 + headSpread(c) * 0.1 + aimed.off * 3.2 + (aimed.lead ? 0 : 0.5) + (ri === 3 ? 2 + (Math.abs(az) > azMax ? 1.5 : 0) + (el > elMax ? 1.5 : 0) : 0);
          if (aimContacts.length) score -= aimErrDbg * 0.15; // a viewpoint the pole cannot reach from is a bad viewpoint, however pretty: the weight must outweigh the +30 light bonus for a last set-up, or the planner keeps a lit picture in which the glass is off-frame (E22 v4: 0.06 was too weak — a 337-err gap only bought 20 points, so the light bonus won and the pole missed by 39px)
          if (animSamples.length) score -= animErrDbg * 0.15; // same for a moving part: a viewpoint that hides the curtain/signal while it animates is a broken shot, however pretty (E22 v4 #12: az -48 kept the actor centred and the guest window 550px off-frame)
          if (focalProps.length) score -= propErrDbg * 0.14; // v32: keep active focal story props cleanly inside the 9:16 frame (outweighs +30 light bonus)
          if (process.env.BEAN_DEBUG_AIM && aimContacts.length && k === 0) dbgAim.push({ az: +c.az.toFixed(1), el: +c.el.toFixed(1), dist: +c.dist.toFixed(2), score: +score.toFixed(1), aimErr: +aimErrDbg.toFixed(0), light: light ?? null, flaws: flaws(c) });
          if (Math.abs(c.az) < 7 && camAngle !== "pov") score -= 0.5; // straight down the middle is the old, flat look
          if (shot.actors.length && scenery.reach([target.ground[0], target.ground[1] + 0.25, target.ground[2]], eyeOf(c, axes)) < 0.999) score -= 2.5; // something low stands between the lens and the feet
          if (prev) {
            score += 1.7 * Math.min(1.5, Math.abs(c.az - prev.az) / 30) + 0.7 * Math.min(1, Math.abs(c.el - prev.el) / 14); // a new side counts for more than a new height
            if (Math.abs(c.az - prev.az) < 6 && Math.abs(c.el - prev.el) < 4 && Math.abs(c.dist / prev.dist - 1) < 0.1) score -= 5; // a new set-up is a new picture
          } else score += Math.sign(c.az) === (shot.index % 2 ? 1 : -1) ? 0.7 : 0;
          if (best && clean(best) && score + signs.length * 6 < best.score) continue; // cannot win any more: skip the costly look at signs and beans
          const f = faults(c, spanOf(from, to));
          score -= f.signs.filter(badSign).length * 100 + f.cut * 100 + f.crowd * 2.5; // nothing outweighs a spoiled sign or a cut bean
          f.signs.forEach((st, i) => { if (st === "safe") score += shown[i] ? 1.2 : signs[i].prop !== undefined || establish ? 6 : 3.4; }); // a sign is there to be read: show each one whole at least once, a sign the story itself put up first of all
          // the camera would rather fly to its next picture than jump there: a picture it can only reach by a cut (the flight would drag a sign through a bad place) loses a little
          if (prevSetup && signs.length && (!best || score > best.score)) {
            let dirty = false;
            for (const g of [-4, -2, 0, 2, 4]) { const fl = mixComp(track(prevSetup, from + g), c, inOut((g + MOVE / 2) / MOVE)); if (probe(viewOf(dress(shot, fl, from + g), from + g), from + g, SL).some(badSign)) { dirty = true; break; } }
            if (dirty) score -= 1.7;
          }
          if (!best || score > best.score) best = { c, score, light, signs: f.signs, cut: f.cut, world: f.world, propErr: propErrDbg, animErr: animErrDbg };
        }
      }
      if (best) break;
    }
    if (mustLight && !best) return null;
    if (process.env.BEAN_DEBUG_AIM && dbgAim.length) {
      const top = [...dbgAim].sort((a, b) => b.score - a.score).slice(0, 6);
      const byAz = (az: number) => dbgAim.filter((d) => Math.abs(d.az - az) < 2.6).sort((a, b) => b.score - a.score)[0];
      const caller = new Error().stack?.split("\n").slice(2, 5).map((l) => l.trim().replace(/^at /, "")).join(" <- ") ?? "";
      console.log(`[aim-dbg] shot ${shot.index} k=${k} setups=${(shot.setups ?? []).join(",")} from=${shot.from} dur=${shot.duration} est=${!!shot.establish} contacts=${aimContacts.join(",")} chosen az=${best?.c.az.toFixed(1)} el=${best?.c.el.toFixed(1)} score=${best?.score.toFixed(1)} | top: ${top.map((d) => `az${d.az}/el${d.el}:s${d.score},aim${d.aimErr},L${d.light ?? "-"},fl${d.flaws}`).join(" | ")} | az5: ${byAz(5) ? `s${byAz(5).score},aim${byAz(5).aimErr},L${byAz(5).light ?? "-"},fl${byAz(5).flaws}` : "none"} | az25: ${byAz(25) ? `s${byAz(25).score},aim${byAz(25).aimErr},L${byAz(25).light ?? "-"},fl${byAz(25).flaws}` : "none"} | caller: ${caller}`);
    }
    // a reaction shot whose subject hides behind another bean is no reaction shot: the camera stays with the lead instead
    if (who && best) {
      const project = proj(viewOf(best.c, from)), spot = (id: string) => { const a = shot.actors.find((x) => x.id === id)!; const q = project(worldOf(axes, actorXAt(shot, a, from), actorZAt(shot, a, from))); return { q, k: q.s * a.scale }; };
      const me = spot(who), head: Box = [me.q.x - 74 * me.k, me.q.y - UNITS * 1.08 * me.k, me.q.x + 74 * me.k, me.q.y - UNITS * 0.62 * me.k];
      const hiddenBy = shot.actors.some((a) => {
        if (a.id === who) return false;
        const o = spot(a.id);
        if (o.q.depth >= me.q.depth - 0.02) return false;
        const w = Math.min(head[2], o.q.x + 84 * o.k) - Math.max(head[0], o.q.x - 84 * o.k), t = Math.min(head[3], o.q.y) - Math.max(head[1], o.q.y - UNITS * 1.08 * o.k);
        return w > 0 && t > 0 && w * t > 0.25 * (head[2] - head[0]) * (head[3] - head[1]);
      });
      if (hiddenBy) return planOne(k, mustLight, true);
    }
    // nothing fits (a prop wall right behind the lead, say): fall back to the location's own front view, pulled in until it is clear
    const centre: Comp = best?.c ? { ...best.c, dist: Math.min(best.c.dist, capD) } : settle({ at, dist, az: 0, el: 4, roll: 0, lift }, target.chest, false) ?? { at, dist: Math.min(dist, 3), az: 0, el: 4, roll: 0, lift }; // G24: never past the shell on a vast picture

    // ---- The last resort for a sign the story put up: when no camera of this set-up can show it whole, it is left out of the set-up
    //      (not drawn), and comes back in the next one. A sign is whole or absent; it is never shown cut, covered or pushed to the edge.
    let now = best ? { signs: best.signs, cut: best.cut, world: best.world } : faults(centre, spanOf(from, to));
    if (now.signs.some((st, i) => badSign(st) && signs[i].prop !== undefined)) {
      now.signs.forEach((st, i) => { if (badSign(st) && signs[i].prop !== undefined) hiddenIn[k].add(i); });
      now = faults(centre, spanOf(from, to));
    }

    // ---- the drift inside the set-up
    const dir = (k + shot.index) % 2 ? -1 : 1, slow = framing === "vast" ? 0.8 : 1; // a vast shot sweeps like a crane: the same angle is a long way to travel out there
    const spd = shot.camera === "locked" ? 0 : (shot.camSpeed ?? 1);
    const tilt = shot.camRoll !== undefined
      ? shot.camRoll
      : camAngle === "dutch"
        ? (dir > 0 ? 8.5 : -8.5)
        : 0;
    const directedAz = shot.camera === "orbit" || shot.camera === "arcLeft" || shot.camera === "arcRight" || shot.camera.startsWith("pan");
    const ends = (scale: number): [Comp, Comp] => {
      const kSpd = spd * scale;
      const dAz = (driftAz * (directedAz ? 1 : dir) * secs * slow * kSpd) / 2;
      const dEl = (driftEl * secs * slow * kSpd) / 2;
      const dDist = ((framing === "vast" && shot.camera !== "dollyZoom" && shot.camera !== "flyThrough" ? -0.07 : driftDist) * secs * kSpd) / 2;
      const rollDrift = shot.camera === "locked" ? 0 : shot.camera === "flyThrough" ? 1.8 * dir : 0;
      const end = (s: number): Comp => ({
        at: centre.at, dist: centre.dist * Math.exp(s * dDist), az: clamp(centre.az + s * dAz, Math.min(centre.az, -azMax - 8), Math.max(centre.az, azMax + 8)),
        el: clamp(centre.el + s * dEl, elMin, Math.max(centre.el, elMax + 6)), roll: tilt + s * rollDrift, lift: centre.lift,
      });
      return [end(-1), end(1)];
    };
    // the drift must not spoil a sign or cut a bean either, at any frame of the set-up (unless the set-up is spoiled already)
    const watch = signs.length > 0 || shot.actors.length > 1 || !still;
    // (A set-up that is spoiled already must not get worse: no further sign, no further bean.)
    const worse = (r: { signs: SignState[]; cut: number }) => r.cut > now.cut || r.signs.some((st, i) => badSign(st) && !badSign(now.signs[i]));
    const driftClean = (x: Comp, y: Comp) => {
      if (!watch) return true;
      const step = still ? 4 : (shot.camera === "tracking" && signs.length ? 1 : 2);
      for (let f = from; f < to; f += step) if (worse(faults(mixComp(x, y, (f - from) / Math.max(1, to - from)), [f]))) return false;
      return !worse(faults(y, [to - 1]));
    };
    // When swinging around the subject would push a sign or a bean over a line, the camera travels along its own line of sight instead: backing
    // away draws everything towards the middle of the frame (good for what is in the picture), going in pushes everything
    // outwards (good for what is out of it). A camera that stands still is the very last resort.
    // Tried in this order, the first clean one is used: the full swing; the swing ending or starting at the planned picture (one side of
    // it may be clear when the other is not); smaller swings; travelling in or out through the planned picture; in or out from it.
    const dolly = (amount: number): [Comp, Comp] => [{ ...centre, dist: centre.dist * Math.exp(-amount / 2) }, { ...centre, dist: centre.dist * Math.exp(amount / 2) }];
    const push = (amount: number): [Comp, Comp] => [centre, { ...centre, dist: centre.dist * Math.exp(amount) }]; // from the planned picture: backing away (+) or going in (-)
    const flip = ([x, y]: [Comp, Comp]): [Comp, Comp] => [y, x];
    const swing = (d: number): [Comp, Comp] => [centre, { ...centre, az: centre.az + d }]; // around the subject, from the planned picture to one side
    const crane = (dEl: number): [Comp, Comp] => [
      { ...centre, el: clamp(centre.el - dEl / 2, elMin, Math.max(centre.el, elMax + 4)) },
      { ...centre, el: clamp(centre.el + dEl / 2, elMin, Math.max(centre.el, elMax + 4)) },
    ];
    // v10: When side-to-side swing hits a tight indoor wall (bus/room), glide smoothly along the aisle (dolly/push)
    // or crane vertically BEFORE ever dropping to sluggish 20% speed. `locked` stays strictly stationary; `part:` targets stay centered.
    const drifts: (() => [Comp, Comp])[] = shot.camera === "locked"
      ? [() => [centre, centre]]
      : target.isPart || shot.actors.length === 0
        ? [() => ends(0.70), () => ends(0.45), () => dolly(0.12), () => ends(0.2)]
        : [
            () => ends(1),
            () => ends(0.75),
            () => [centre, ends(1)[1]],
            () => [ends(1)[0], centre],
            () => swing(14 * dir),
            () => flip(swing(14 * dir)),
            () => dolly(0.20 * Math.min(1.5, Math.max(0.5, spd))),
            () => flip(dolly(0.20 * Math.min(1.5, Math.max(0.5, spd)))),
            () => push(0.18 * Math.min(1.5, Math.max(0.5, spd))),
            () => push(-0.14 * Math.min(1.5, Math.max(0.5, spd))),
            () => crane(8 * dir),
            () => ends(0.5),
            () => ends(0.25),
          ];
    if (watch && shot.camera !== "locked") drifts.push(
      () => [centre, ends(0.5)[1]], () => [ends(0.5)[0], centre],
      () => swing(12 * dir), () => flip(swing(12 * dir)), () => swing(-12 * dir), () => flip(swing(-12 * dir)), () => swing(7 * dir), () => swing(-7 * dir),
      () => dolly(0.14), () => flip(dolly(0.14)), () => push(0.12), () => flip(push(0.12)), () => push(-0.12), () => flip(push(-0.12)),
      () => dolly(0.09), () => flip(dolly(0.09)), () => ends(0.14), () => push(0.08), () => flip(push(0.08)), () => push(-0.08), () => flip(push(-0.08)),
    );
    let [a, b] = drifts[0]();
    let foundClean = false;
    let bestNoCutMoving: [Comp, Comp] | null = null;
    for (const [di, drift] of drifts.entries()) {
      [a, b] = drift();
      const sa = settle(a, target.chest, true, 60), sb = settle(b, target.chest, true, 60);
      const free = sa && sb && Math.abs(sa.dist - a.dist) < 0.05 && Math.abs(sb.dist - b.dist) < 0.05 && Math.abs(sa.el - a.el) < 0.5 && Math.abs(sb.el - b.el) < 0.5;
      if (free && driftClean(a, b)) { foundClean = true; break; }
      if (free && !bestNoCutMoving && shot.camera !== "locked") {
        // Keep moving fallback ONLY if endpoints/midpoint add neither extra cut beans nor spoiled signs (v32 #5!)
        const midF = Math.floor((from + to) / 2);
        const addsFlaw =
          worse(faults(sa, [from])) ||
          worse(faults(sb, [Math.max(from, to - 1)])) ||
          worse(faults(mixComp(sa, sb, 0.5), [midF]));
        if (!addsFlaw) bestNoCutMoving = [sa, sb];
      }
      if (di === drifts.length - 1 && !watch) { a = sa ?? centre; b = sb ?? centre; foundClean = true; break; }
    }
    // v58: Never let a non-locked camera freeze dead at [centre, centre] unless every move would cut a bean or spoil a sign!
    if (!foundClean && shot.camera !== "locked") {
      if (bestNoCutMoving) {
        [a, b] = bestNoCutMoving;
      } else {
        const safeA = settle(centre, target.chest, true, 60) ?? centre;
        const pulled = { ...safeA, dist: Math.min(capD, safeA.dist * Math.exp(0.08)) };
        const safeB = settle(pulled, target.chest, true, 60);
        const pullAddsFlaw = !safeB || worse(faults(safeB, [Math.max(from, to - 1)]));
        [a, b] = pullAddsFlaw ? [safeA, safeA] : [safeA, safeB];
      }
    }
    // ---- aim refinement (E22 v4): when the story names a knock target, the drift
    //      the planner picked may put the pole tip far from the glass at a contact,
    //      and the two contacts of one shot may disagree (the camera drifts between
    //      them). Try the drift variants and keep the one whose CORRECTED pole tip
    //      lands nearest the glass at every contact — the aim correction overrides
    //      the swing direction in the render, so the natural tip is irrelevant here
    //      (same metric as aimViewErr: steep 500+d penalty when the tip misses by
    //      more than 6px, so a miss is never traded for a prettier drift).
    // The same sampler, bound surfaces and contact schedule drive both scoring
    // and this refinement, including the actual actor/entrance/pole scales.
    if (shot.aim && aimActor && aimContacts.length) {
      const leanDeg = aimLeanDeg;
      const aimErr = (aa: Comp, bb: Comp): number => {
        let err = 0;
        for (const cf of aimContacts) {
          const comp = dress(shot, track({ a: aa, b: bb, from, to } as Setup, cf), cf);
          const project = proj(viewOf(comp));
          const st = stateAt(aimActor.id, cf);
          const footW = worldOf(axes, st.x / W, st.a.z, -st.yOff / METRE);
          const foot = project(footW);
          const af = poleAt({ state: st, frame: cf, project, footScreen: foot, leanDeg: leanDeg(project, footW, foot) });
          if (!af) return Number.POSITIVE_INFINITY;
          const d = Math.hypot(af.tipCorrected[0] - af.glassScreen[0], af.tipCorrected[1] - af.glassScreen[1]);
          const glassOff = af.glassRect[0] < 0 || af.glassRect[1] < 0 || af.glassRect[2] > FW || af.glassRect[3] > FH ? 600 : 0;
          const tipOff = af.tipCorrected[0] < 0 || af.tipCorrected[0] > FW || af.tipCorrected[1] < 0 || af.tipCorrected[1] > FH ? 400 : 0;
          err += (d > 6 ? 500 + d : d) + 250 * Math.abs(af.lenFactor - 1) + glassOff + tipOff;
        }
        return err;
      };
      const clean = (aa: Comp, bb: Comp): boolean => {
        const sa = settle(aa, target.chest, true, 60), sb = settle(bb, target.chest, true, 60);
        return !!sa && !!sb && Math.abs(sa.dist - aa.dist) < 0.05 && Math.abs(sb.dist - bb.dist) < 0.05 && Math.abs(sa.el - aa.el) < 0.5 && Math.abs(sb.el - bb.el) < 0.5 && driftClean(aa, bb);
      };
      const cands: [Comp, Comp, number][] = [[a, b, 0], [ends(0.2)[0], ends(0.2)[1], 0], [centre, centre, 60]];
      let bestAim: [Comp, Comp] | null = null, bestErr = aimErr(a, b);
      for (const [ca, cb, pen] of cands) {
        if (!clean(ca, cb)) continue;
        const e = aimErr(ca, cb) + pen;
        if (e < bestErr) { bestErr = e; bestAim = [ca, cb]; }
      }
      if (bestAim) [a, b] = bestAim;
    }
    // ---- animation drift refinement (E22 v4 #12): the centre above is only
    //      roughly right — the drift inside the set-up can still carry the
    //      animated window off-frame by the time it moves. Try the drift
    //      variants and keep the one whose animated parts stay nearest the
    //      frame at every sample time (same steep miss penalty as the aim
    //      refinement, so a hidden curtain is never traded for a prettier drift).
    if (animSamples.length) {
      const animErr = (aa: Comp, bb: Comp): number => {
        let err = 0;
        for (const s of animSamples) {
          const comp = dress(shot, track({ a: aa, b: bb, from, to } as Setup, s.frame), s.frame);
          const p = proj(viewOf(comp))(s.centre);
          if (p.depth <= 0.2) { err += 600; continue; }
          const outside = Math.max(0, -p.x, p.x - FW, -p.y, p.y - FH);
          if (outside > 0) err += 500 + outside;
        }
        return err;
      };
      const cleanDrift = (aa: Comp, bb: Comp): boolean => {
        const sa = settle(aa, target.chest, true, 60), sb = settle(bb, target.chest, true, 60);
        return !!sa && !!sb && Math.abs(sa.dist - aa.dist) < 0.05 && Math.abs(sb.dist - bb.dist) < 0.05 && Math.abs(sa.el - aa.el) < 0.5 && Math.abs(sb.el - bb.el) < 0.5 && driftClean(aa, bb);
      };
      const cands: [Comp, Comp, number][] = [[a, b, 0], [ends(0.2)[0], ends(0.2)[1], 0], [centre, centre, 60]];
      let bestAnim: [Comp, Comp] | null = null, bestErr = animErr(a, b);
      for (const [ca, cb, pen] of cands) {
        if (!cleanDrift(ca, cb)) continue;
        const e = animErr(ca, cb) + pen;
        if (e < bestErr) { bestErr = e; bestAnim = [ca, cb]; }
      }
      if (bestAnim) [a, b] = bestAnim;
    }
    const light = best?.light ?? lightFrom(centre, still ? [from] : [from, to - 1]);
    if (capD < Infinity) { a = { ...a, dist: Math.min(a.dist, capD) }; b = { ...b, dist: Math.min(b.dist, capD) }; } // G24: drifts may not leave the room either
    return { setup: { from, to, a, b, framing, size: HEIGHT / (2 * tan * centre.dist), lit: !!light, light, want: size, world: now.world, cut: false, signs: now.signs }, centre, cut: now.cut };
  };
  const cuts: number[] = [];
  for (let k = 0; k < starts.length; k++) {
    const one = planOne(k, false)!;
    setups.push(one.setup); centres.push(one.centre); cuts.push(one.cut);
    if (one.setup.light) anyLit = true;
    one.setup.signs.forEach((st, i) => { if (st === "safe") shown[i] = true; });
  }
  // ---- every shot shows a light source (a floor gate). If none of its set-ups does, one of them is planned again, and this time
  //      only pictures with a light source in them count: the longest set-up first, the vast one last.
  //      A set-up that shows a sign of the story is not the one to change, if another will do: the sign would be lost for the light.
  if (!anyLit) {
    const order = setups.map((_, k) => k).sort((x, y) => (setups[x].framing === "vast" ? 1 : 0) - (setups[y].framing === "vast" ? 1 : 0) || (setups[y].to - setups[y].from) - (setups[x].to - setups[x].from));
    let pick = null as { k: number; one: NonNullable<ReturnType<typeof planOne>>; hidden: Set<number>; lost: number } | null;
    for (const k of order) {
      const keep = new Set(hiddenIn[k]), one = planOne(k, true), hidden = new Set(hiddenIn[k]);
      hiddenIn[k].clear(); keep.forEach((i) => hiddenIn[k].add(i)); // as it was: nothing is decided yet
      if (!one || !one.setup.light || one.setup.signs.some(badSign) || one.cut > cuts[k]) continue;
      // What the story loses when this set-up is the one that changes: a sign of the story that only this set-up showed counts most,
      // then every frame less that such a sign is on screen.
      let lost = 0;
      signs.forEach((g, i) => {
        if (g.prop === undefined || setups[k].signs[i] !== "safe" || one.setup.signs[i] === "safe") return;
        lost += (setups.some((u, j) => j !== k && u.signs[i] === "safe") ? 0 : 1000) + (setups[k].to - setups[k].from);
      });
      if (!pick || lost < pick.lost) pick = { k, one, hidden, lost };
      if (lost === 0) break;
    }
    if (pick) {
      const { k, one } = pick;
      hiddenIn[k].clear(); pick.hidden.forEach((i) => hiddenIn[k].add(i));
      setups[k] = one.setup; centres[k] = one.centre; cuts[k] = one.cut; anyLit = true;
      shown.fill(false); setups.forEach((u) => u.signs.forEach((st, i) => { if (st === "safe") shown[i] = true; }));
    }
  }

  // ---- between two set-ups the camera flies. If that flight would clip a tree/wall/floor, drag a sign across the edge of the frame or behind a bean,
  //      or if a sign is left out of one of the two set-ups, the camera cuts instead: a cut shows no frame in between.
  for (let k = 1; k < setups.length; k++) {
    const s0 = setups[k - 1], s1 = setups[k];
    if (hiddenIn[k].size !== hiddenIn[k - 1].size || [...hiddenIn[k]].some((i) => !hiddenIn[k - 1].has(i))) s1.cut = true;
    const chest0 = targetOf(shot, axes, s0.framing, undefined, s1.from, location, objects).chest;
    const chest1 = targetOf(shot, axes, s1.framing, undefined, s1.from, location, objects).chest;
    for (let f = s1.from - MOVE / 2; f <= s1.from + MOVE / 2 && !s1.cut; f++) {
      const c = mixComp(track(s0, f), track(s1, f), inOut((f - (s1.from - MOVE / 2)) / MOVE));
      const eye = eyeOf(c, axes);
      const chest = f < s1.from ? chest0 : chest1;
      if (eye[1] < scenery.floorFor(eye[0], eye[2]) || scenery.reach(chest, eye) < 0.999) { s1.cut = true; break; }
      if (signs.length && probe(viewOf(dress(shot, c, f), f), f, SL).some(badSign)) s1.cut = true;
    }
  }

  // after a jump the camera arrives still moving, when no sign suffers from it and nothing is in the way
  for (let k = 1; k < setups.length; k++) {
    const u = setups[k];
    if (!u.cut) continue;
    const chest = targetOf(shot, axes, u.framing, undefined, u.to - 1, location, objects).chest, dirK = (shot.index + k) % 2 ? 1 : -1;
    u.arrive = true;
    for (let f = 0; f < ARRIVE && u.arrive; f++) {
      const c = arriving(track(u, u.from + f), f, dirK), eye = eyeOf(c, axes);
      if (eye[1] < scenery.floorFor(eye[0], eye[2]) || scenery.reach(chest, eye) < 0.999 || probe(viewOf(dress(shot, c, u.from + f), u.from + f), u.from + f, SL).some(badSign)) u.arrive = false;
    }
  }

  let vastFrames = 0;
  for (const s of setups) if (s.size <= 0.1) vastFrames += s.to - s.from;

  // ---- the video opens in mid-flight: the camera dives in to the first set-up from higher, wider and to one side,
  //      so the very first frames already move. The biggest dive that stays clear of walls and ground is used.
  let opening: Comp | undefined;
  if (shot.index === 0) {
    const first = setups[0].a, side = first.az > 0 ? -1 : 1, chest = targetOf(shot, axes, setups[0].framing, undefined, setups[0].to - 1, location, objects).chest;
    for (const [dAz, dEl, far] of scenery.indoor ? [[22, 5, 1.3], [12, 3, 1.18], [0, 4, 1.25]] : [[38, 14, 1.9], [26, 9, 1.5], [14, 5, 1.25], [0, 8, 1.6], [0, 4, 1.3]]) {
      const c: Comp = { ...first, az: first.az + side * dAz, el: first.el + dEl, dist: first.dist * far, roll: first.roll + side * 7 };
      const ok = settle(c, chest, true);
      let clear = true; // the dive must not sweep a sign across the edge of the frame, or behind a bean, on its way in
      if (signs.length) for (let f = 0; f < OPENING && clear; f++) clear = !probe(viewOf(dress(shot, mixComp(c, track(setups[0], f), easeOut(clamp(f / OPENING))), f), f), f, SL).some(badSign);
      if (ok && ok.dist >= c.dist * 0.98 && Math.abs(ok.el - c.el) < 0.5 && clear) { opening = c; break; }
    }
  }
  const leadChest = targetOf(shot, axes, setups[0].framing, undefined, 0, location, objects).chest;
  const clearEye = (c: Comp): boolean => {
    const eye = eyeOf(c, axes);
    return eye[1] >= scenery.floorFor(eye[0], eye[2]) && scenery.reach(leadChest, eye) >= 0.999;
  };
  const ok = (c: Comp, frame: number): boolean => {
    if (!clearEye(c)) return false;
    if (probe(viewOf(c, frame), frame, SL).some(badSign)) return false;
    // the arrival must not push the lead actor's head out of the picture (E22 #6:
    // a walking actor starts at the frame edge, the 7-degree arrival offset shoved
    // his head off-screen for the first 9 frames, so the walk's clause start failed).
    // Head geometry is the renderer's own (rigGeometry.headCircleFromState): the
    // pose-blended rig head through characterPoint (facing mirror + the lying
    // rotate(-90)+translate(0,-60)), projected through the view being tried, with
    // the real build, scale, entrance and expression pop. The old standing-only
    // box [q.x±74k, q.y-1.08k..q.y-0.62k] guarded empty air above a lying actor's
    // feet instead of the head — never use it for lie/liePull.
    const lead = shot.actors[0];
    if (lead) {
      const st = stateAt(lead.id, frame);
      const project = proj(viewOf(c, frame));
      const footW = worldOf(axes, st.x / W, st.a.z, -st.yOff / METRE);
      const foot = project(footW);
      if (foot.depth <= 0.3) return false;
      const up = project([footW[0], footW[1] + 0.6, footW[2]]);
      const lean = (Math.atan2(up.x - foot.x, foot.y - up.y) * 180) / Math.PI;
      const hc = headCircleFromState(st, cast, foot, lean, frame, 30, strikesOf(lead.id));
      if (!circleInFrame(hc.centre, hc.radius, FW, FH)) return false;
      if (!pointsInFrame([[foot.x, foot.y]], FW, FH)) return false; // feet anchor in frame too
    }
    return true;
  };
  const hiddenProps = hiddenIn.map((set) => new Set([...set].map((i) => signs[i].prop!)));
  const plan: Plan = {
    setups, fov, axes, lit: anyLit, smallest: Math.min(...setups.map((s) => s.size)), vastFrames, opening,
    signTexts: signs.map((g) => g.text), signOwn: signs.map((g) => g.prop !== undefined),
    props: place, hidden: (prop, frame) => hiddenProps[kOf(frame)].has(prop), probe, beans, probeProps, ok, clearEye, slack: SL, shotIndex: shot.index,
    w: FW, h: FH, format,
  };
  return {
    plan, bad: setups.reduce((n, u) => n + u.signs.filter(badSign).length, 0), cut: cuts.reduce((n, c) => n + c, 0),
    unseen: shown.filter((x, i) => !x && i >= builtIn).length, out: hiddenIn.reduce((n, set) => n + set.size, 0),
    // how much smaller than asked the beans ended up, and whether the shot lost its light source
    loss: setups.reduce((n, u) => n + Math.max(0, 1 - u.size / u.want) * (u.to - u.from), 0) / Math.max(1, shot.duration),
    dark: !anyLit,
  };
  };

  // ---- "move the characters or the camera": when no camera can show a sign of the place whole with the cast where the story put it
  //      (a board of the location right behind two heads, say), the whole cast steps aside, or forward, together. The staging between the
  //      characters stays exactly as written; only where the group stands in the place changes, and only as far as needed.
  //      The cast never moves next to something big: 1.1 m around every bean stays clear.
  //      And it stays on the ground it stood on if it can: runners stay on their track, walkers on their path. Stepping off that
  //      ground is allowed only to save a floor gate (a spoiled sign, a cut bean, a shot without a light source).
  let got = build(home);
  // a sign that stepped aside and still had to be left out of a set-up may do better on the other side of the cast
  if ((got.out > 0 || got.unseen > 0) && propSigns.some((g) => !(g.flat && g.y1 <= LOW_SIGN))) {
    const alt = build(home, true), worth = (g: typeof got) => (g.bad + g.cut) * 100 + (g.dark ? 50 : 0) + g.unseen * 40 + g.out * 12 + g.loss * 6;
    if (worth(alt) < worth(got)) got = alt;
  }
  if (shot.actors.length > 0 && (got.bad > 0 || got.cut > 0 || got.unseen > 0 || got.loss > 0.2 || (got.dark && got.plan.signTexts.length > 0))) {
    const ring = [0, 45, 90, 135, 180, 225, 270, 315].map((d) => [Math.cos(rad(d)) * 1.1, Math.sin(rad(d)) * 1.1]);
    const standable = (ax: Axes): boolean => shot.actors.every((a) => [a.x, a.moveTo ?? a.x].every((x) => {
      const was = worldOf(home, x, a.z), now = worldOf(ax, x, a.z);
      return Math.abs(scenery.ground(now[0], now[2]) - scenery.ground(was[0], was[2])) < 0.12
        && scenery.reach([was[0], was[1] + 0.9, was[2]], [now[0], now[1] + 0.9, now[2]]) >= 0.999
        && scenery.reach([now[0], now[1] + 0.25, now[2]], [now[0], now[1] + 1.6, now[2]]) >= 0.999
        && ring.every(([dx, dz]) => scenery.reach([now[0], now[1] + 0.9, now[2]], [now[0] + dx, now[1] + 0.9, now[2] + dz]) >= 0.999);
    }));
    // a spoiled sign or a cut bean counts most, then a shot without a light source (all three are floor gates), then a sign of the
    // story that is never shown, then beans drawn smaller than asked, then the distance moved
    /** True when the move takes a bean off the slab it stood on (a track, a path, a road, a rug), or onto one. */
    const leavesGround = (ax: Axes): boolean => shot.actors.some((a) => [a.x, a.moveTo ?? a.x].some((x) => {
      const was = worldOf(home, x, a.z), now = worldOf(ax, x, a.z);
      return scenery.surface(now[0], now[2]) !== scenery.surface(was[0], was[2]);
    }));
    const cost = (g: typeof got, moved: number, off: boolean) => (g.bad + g.cut) * 100 + (g.dark ? 50 : 0) + (off ? 45 : 0) + g.unseen * 40 + g.out * 12 + g.loss * 6 + moved * 0.12;
    let least = cost(got, 0, false);
    const places: [number, number][] = [];
    for (const far of [0, 1.4, 2.8]) for (const fwd of [0, 1.6, -1.6, 3.2]) for (const side of far ? [-1, 1] : [1]) if (far || fwd) places.push([far * side, fwd]);
    places.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    let tried = 0;
    for (const [side, fwd] of places) {
      if (tried >= 8) break; // eight other places for the cast are enough: each one costs a whole plan
      if (!got.bad && !got.cut && !got.unseen && !got.dark && got.loss < 0.04) break; // nothing left to gain by moving further
      const ax: Axes = { ...home, stage: [home.stage[0] + home.right[0] * side + home.back[0] * fwd, home.stage[1], home.stage[2] + home.right[2] * side + home.back[2] * fwd] };
      if (!standable(ax)) continue;
      const off = leavesGround(ax);
      if (off && least < 45) continue; // nothing a step off the track could buy
      tried++;
      const alt = build(ax), c = cost(alt, Math.hypot(side, fwd), off);
      if (c < least) { got = alt; least = c; }
    }
  }
  const plan = got.plan;
  PLANS.set(key, plan);
  return plan;
};

// ---------------------------------------------------------------- the camera for one frame
const inOut = (t: number) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

/** v9 camera motion easing & pause-go rhythm curves. */
export const applyCamEase = (u: number, kind?: ResolvedShot["camEase"]): number => {
  if (!kind || kind === "linear") return u;
  const c = clamp(u);
  switch (kind) {
    case "easeIn": return c * c * c;
    case "easeOut": return 1 - Math.pow(1 - c, 3);
    case "easeInOut": return inOut(c);
    case "punch": return 1 - Math.pow(1 - c, 5);
    case "holdThenGo": return c < 0.35 ? 0 : inOut((c - 0.35) / 0.65);
    case "goThenHold": return c > 0.65 ? 1 : easeOut(c / 0.65);
    default: return u;
  }
};

const IMPACT_SFX = new Set(["impact", "boom", "crash", "thunder", "gasp"]);
const IMPACT_POSES = new Set(["shockJump", "jawDrop", "punch", "kick"]);

/** Where a set-up's own drift puts the camera at a frame. Frames outside the set-up continue the same drift. */
const track = (s: Setup, frame: number, shot?: ResolvedShot): Comp => {
  const startF = shot?.camStart ? s.from + Math.round(shot.camStart * 30) : s.from;
  const spanF = shot?.camDuration ? Math.max(1, Math.round(shot.camDuration * 30)) : Math.max(1, s.to - startF);
  const raw = (frame - startF) / spanF;
  const hasCustomCurve = !!(shot?.camEase || shot?.camStart || shot?.camDuration);
  // v29 Ricks Clips smooth bell camera: blends 60% minJerk bell + 40% steady crawl so every move glides smoothly & never freezes dead!
  const bell = raw >= 0 && raw <= 1 ? 0.60 * minJerk(raw) + 0.40 * raw : clamp(raw, -0.5, 1.5);
  const t = hasCustomCurve ? applyCamEase(clamp(raw, 0, 1), shot?.camEase ?? "easeInOut") : bell;
  return mixComp(s.a, s.b, t);
};

/** The camera inside a shot, before the shot-to-shot moves: drifting in a set-up, flying between set-ups. */
const within = (plan: Plan, frame: number, shot?: ResolvedShot): Comp => {
  const { setups } = plan;
  let k = 0;
  while (k + 1 < setups.length && frame >= setups[k + 1].from - (setups[k + 1].cut ? 0 : MOVE / 2)) k++;
  const s = setups[k], own = track(s, frame, shot);
  if (k > 0 && !s.cut && frame < s.from + MOVE / 2) return mixComp(track(setups[k - 1], frame, shot), own, inOut((frame - (s.from - MOVE / 2)) / MOVE));
  if (k > 0 && s.cut && s.arrive && frame < s.from + ARRIVE) return arriving(own, frame - s.from, (plan.shotIndex + k) % 2 ? 1 : -1);
  return own;
};

/** The zooms & rolls a story asks for on top of the planned camera: crash zoom, beat zoom, v29 1-frame impact accent, and beat Dutch roll. */
const dress = (shot: ResolvedShot, c: Comp, frame: number): Comp => {
  if (shot.camera === "crashZoom" && frame < 9) c = { ...c, dist: c.dist * (1 + 1.3 * (1 - easeOut(clamp(frame / 9)))) };
  for (const b of shot.beatsResolved) {
    if (b.zoom && frame >= b.frame) c = { ...c, dist: c.dist / (1 + (b.zoom - 1) * easeOut(clamp((frame - b.frame) / 6))) };
    else if (
      frame === b.frame &&
      ((b.sfx && IMPACT_SFX.has(b.sfx)) || (b.pose && IMPACT_POSES.has(b.pose)))
    ) {
      // Ricks Clips STYLE_NUMBERS: single-frame +2.4% zoom accent strictly on real shock/impact beats (zero camera shake!)
      c = { ...c, dist: c.dist / 1.024 };
    }
    if (b.roll !== undefined && frame >= b.frame) {
      const q = easeOut(clamp((frame - b.frame) / 8));
      c = { ...c, roll: lerp(c.roll, b.roll, q) };
    }
  }
  return c;
};

/** Frames the camera takes to settle after a cut into a shot: it arrives still moving, from a little further out and to one side. */
export const ARRIVE = 9;
const arriving = (c: Comp, frame: number, dir: number): Comp => {
  const q = 1 - easeOut(clamp(frame / ARRIVE));
  return q <= 0 ? c : { ...c, dist: c.dist * (1 + 0.15 * q), az: c.az + dir * 7 * q, el: c.el + 2.5 * q };
};

export type Neighbour = { plan: Plan | null; samePlace: boolean; duration: number };

/** Is there room for the arrival move, in every one of its frames? */
const ARRIVALS = new WeakMap<Plan, boolean>();
const arrivesClean = (shot: ResolvedShot, plan: Plan, dir: number): boolean => {
  let known = ARRIVALS.get(plan);
  if (known === undefined) {
    known = true;
    for (let f = 0; f < ARRIVE && known; f++) known = plan.ok(dress(shot, arriving(within(plan, f, shot), f, dir), f), f);
    ARRIVALS.set(plan, known);
  }
  return known;
};

/** May the camera fly from the end of one shot into the next (same place)? Not when the flight would spoil a sign on the way. */
const FLIGHTS = new WeakMap<Plan, WeakMap<Plan, boolean>>();
const flightClean = (a: Plan, aDuration: number, b: Plan, aShot: (c: Comp, f: number) => Comp, bShot: (c: Comp, f: number) => Comp): boolean => {
  let inner = FLIGHTS.get(a);
  if (!inner) FLIGHTS.set(a, (inner = new WeakMap()));
  const known = inner.get(b);
  if (known !== undefined) return known;
  let clean = true;
  const hasSigns = a.signTexts.length + b.signTexts.length > 0;
  for (let f = -MOVE / 2; f < MOVE / 2 && clean; f++) {
    const c = mixComp(within(a, aDuration + f), within(b, f), inOut((f + MOVE / 2) / MOVE));
    const dressed = f < 0 ? aShot(c, aDuration + f) : bShot(c, f);
    if (!(f < 0 ? a.clearEye(dressed) : b.clearEye(dressed))) { clean = false; break; }
    const view = (x: Comp): View => ({ from: eyeOf(x, a.axes), look: lookOf(x, Math.tan(rad(a.fov) / 2)), fov: a.fov, roll: x.roll });
    if (hasSigns) clean = f < 0 ? !a.probe(view(dressed), aDuration + f, a.slack).some(badSign) : !b.probe(view(dressed), f, b.slack).some(badSign);
    // the fly-in must not push the destination shot's cast out of the picture (E22 #6:
    // the camera flies in from the previous shot; a walking actor starting at the frame
    // edge is off-screen for the first frames, so the walk's clause start fails).
    // "free" (entering/leaving by design) is exempt; "out" or "cut" is not.
    if (clean && f >= 0 && b.beans(view(dressed), f, b.slack).some((s) => s === "out" || s === "cut")) clean = false;
  }
  inner.set(b, clean);
  return clean;
};

type Before = Neighbour & { shot?: ResolvedShot };
type After = Neighbour & { flies: boolean; shot?: ResolvedShot };

/**
 * Where the planned camera is at one frame of a shot, and whether it is travelling there (flying between two set-ups or two shots,
 * diving in at the start of the video, arriving after a cut) or holding a picture.
 */
const cameraAt = (shot: ResolvedShot, plan: Plan, frame: number, before?: Before, after?: After): { c: Comp; travelling: boolean } => {
  const half = MOVE / 2, dir = shot.index % 2 ? 1 : -1, { setups } = plan;
  let c = within(plan, frame, shot);
  let travelling = setups.some((s, k) => k > 0 && (s.cut ? !!s.arrive && frame >= s.from && frame < s.from + ARRIVE : frame >= s.from - half && frame < s.from + half));

  const mine = (x: Comp, f: number) => dress(shot, x, f);
  const wantsFly = shot.index > 0 && (shot.transition === "fly" || shot.transition === "whip");
  const fliesIn = wantsFly && !!before?.plan && before.samePlace && flightClean(before.plan, before.duration, plan, (x, f) => (before.shot ? dress(before.shot, x, f) : x), mine);
  const fliesOut = !!after?.flies && !!after.plan && after.samePlace && flightClean(plan, shot.duration, after.plan, mine, (x, f) => (after.shot ? dress(after.shot, x, f) : x));
  if (fliesIn && frame < half) { c = mixComp(within(before!.plan!, before!.duration + frame, before?.shot), c, inOut((frame + half) / MOVE)); travelling = true; }
  else if (fliesOut && frame >= shot.duration - half) { c = mixComp(c, within(after!.plan!, frame - shot.duration, after?.shot), inOut((frame - (shot.duration - half)) / MOVE)); travelling = true; }
  else if (shot.index > 0 && !fliesIn && shot.camera !== "locked" && frame < ARRIVE && arrivesClean(shot, plan, dir)) { c = arriving(c, frame, dir); travelling = true; } // a cut into this shot: the camera arrives still moving, if there is room for it
  if (plan.opening && shot.camera !== "locked" && frame < OPENING) { c = mixComp(plan.opening, c, easeOut(clamp(frame / OPENING))); travelling = true; }
  return { c: dress(shot, c, frame), travelling };
};

/** True while the camera is travelling between two pictures. A bean may cross the edge of the frame then; in a held picture it may not. */
export const travelling = (shot: ResolvedShot, plan: Plan, frame: number, before?: Before, after?: After): boolean => cameraAt(shot, plan, frame, before, after).travelling;

/** The camera for one frame of a shot: planned camera + Hitchcock dollyZoom + tracking + Rule-of-Thirds offset + action-reactive shake. */
export const shotView = (shot: ResolvedShot, plan: Plan, frame: number, before?: Before, after?: After): View => {
  const c = cameraAt(shot, plan, frame, before, after).c;

  // 1) Dynamic FOV: Hitchcock Vertigo dollyZoom + beat.fov focal length shifts
  let fov = plan.fov;
  if (shot.camera === "dollyZoom") {
    let activeSetup = plan.setups[0];
    for (let k = 1; k < plan.setups.length; k++) {
      if (frame >= plan.setups[k].from) activeSetup = plan.setups[k];
    }
    const baseDist = activeSetup?.a.dist ?? c.dist;
    const baseTan = Math.tan(rad(plan.fov) / 2);
    const ratio = clamp(baseDist / Math.max(0.25, c.dist), 0.72, 1.42);
    fov = clamp((2 * Math.atan(baseTan * ratio) * 180) / Math.PI, 24, 78);
  }
  for (const b of shot.beatsResolved) {
    if (b.fov !== undefined && frame >= b.frame) {
      fov = lerp(fov, b.fov, easeOut(clamp((frame - b.frame) / 10)));
    }
  }
  const tan = Math.tan(rad(fov) / 2);

  // 2) Action-reactive camera shake & organic handheld wobble (in pixels + micro roll)
  const seed = hashStr(shot.say);
  const shakeMode = shot.camera === "locked" ? "none" : shot.camShake;
  let jx = 0, jy = 0, jRoll = 0;
  if (shakeMode === "none") {
    jx = 0; jy = 0;
  } else if (shakeMode === "subtle") {
    jx = Math.sin(frame / 34 + seed * 10) * 0.7;
    jy = Math.cos(frame / 41 + seed * 7) * 0.6;
  } else if (shakeMode === "handheld" || (!shakeMode && shot.camAngle === "pov")) {
    jx = Math.sin(frame / 22 + seed * 10) * 3.6 + Math.sin(frame / 10 + seed) * 1.4;
    jy = Math.cos(frame / 27 + seed * 7) * 3.2 + Math.sin(frame / 13 + seed * 3) * 1.1;
    jRoll = Math.sin(frame / 31 + seed * 5) * 0.45;
  } else if (shakeMode === "run") {
    const stride = (frame / 30) * Math.PI * 2 * 2.7;
    jx = Math.sin(stride * 0.5) * 3.6 + Math.sin(frame / 11 + seed) * 1.2;
    jy = Math.abs(Math.sin(stride)) * 6.5 - 3.2;
    jRoll = Math.sin(stride * 0.5) * 0.65;
  } else if (shakeMode === "earthquake") {
    jx = (rand(frame * 2.3 + seed) - 0.5) * 18 + Math.sin(frame * 1.1) * 5;
    jy = (rand(frame * 3.7 + seed) - 0.5) * 18 + Math.cos(frame * 1.3) * 5;
    jRoll = (rand(frame * 1.9 + seed) - 0.5) * 2.4;
  } else if (shakeMode === "impact") {
    const k = Math.max(0, 1 - frame / 16) * 24;
    jx = (rand(frame * 1.7 + seed) - 0.5) * k;
    jy = (rand(frame * 3.1 + seed) - 0.5) * k;
    jRoll = (rand(frame * 2.1 + seed) - 0.5) * (k * 0.08);
  } else {
    // Smooth composed cinema gimbal breathing (zero cheap shaky handheld jitter on calm shots!)
    jx = Math.sin(frame / 36 + seed * 10) * 0.9;
    jy = Math.cos(frame / 44 + seed * 7) * 0.8;
  }

  const shakes: { f0: number; mag: number }[] = [
    ...(shot.fx.includes("shake") ? [{ f0: 0, mag: 22 }] : []),
    ...shot.beatsResolved
      .filter((b) => b.fx === "shake" || b.fx === "explosion" || b.shake === "impact" || b.shake === "earthquake" || b.sfx === "boom" || b.sfx === "impact" || b.sfx === "crash")
      .map((b) => ({ f0: b.frame, mag: b.shake === "earthquake" ? 28 : 22 })),
  ];
  for (const { f0, mag } of shakes) {
    const age = frame - f0;
    if (age >= 0 && age < 14) {
      const k = (1 - age / 14) * mag;
      jx += (rand(frame * 1.7 + f0) - 0.5) * k;
      jy += (rand(frame * 3.1 + f0) - 0.5) * k;
      jRoll += (rand(frame * 2.7 + f0) - 0.5) * (k * 0.08);
    }
  }

  // 3) v35 True Cinematic Tracking Dolly: exact same trackingDeltaFor() used inside planShot()!
  // Works seamlessly even in open worlds that have 3D place signs, giving genuine multi-metre parallax chases.
  const tr = trackingDeltaFor(shot, frame);
  const trackOx = plan.axes.right[0] * tr.dxM + plan.axes.back[0] * tr.dzM;
  const trackOz = plan.axes.right[2] * tr.dxM + plan.axes.back[2] * tr.dzM;

  const rawEye = eyeOf(c, plan.axes);
  const rawLook = lookOf(c, tan);
  const eye: V3 = [rawEye[0] + trackOx, rawEye[1], rawEye[2] + trackOz];
  const lookBase: V3 = [rawLook[0] + trackOx, rawLook[1], rawLook[2] + trackOz];

  const FW = plan.w ?? W, FH = plan.h ?? H;
  const visH = 2 * tan * c.dist, visW = (visH * FW) / FH;
  // 4) Rule-of-Thirds / Lead-Room framing offset (camOffset — matches viewOf in planShot!)
  const thirdShift = shot.camOffset === "leftThird" ? 0.11 * visW : shot.camOffset === "rightThird" ? -0.11 * visW : 0;
  const fx = lookBase[0] - eye[0], fz = lookBase[2] - eye[2], n = Math.hypot(fx, fz) || 1;
  const sx = (jx / FW) * visW + thirdShift, sy = (jy / FH) * visH;
  return {
    from: eye,
    look: [lookBase[0] + (-fz / n) * sx, lookBase[1] + sy, lookBase[2] + (fx / n) * sx],
    fov,
    roll: c.roll + jRoll,
  };
};

/** Aims a three.js camera the way a View says. */
export const aimCamera = (cam: THREE.PerspectiveCamera, view: View) => {
  cam.position.set(...view.from);
  cam.up.set(0, 1, 0);
  cam.lookAt(...view.look);
  if (view.roll) cam.rotateZ(rad(view.roll));
  if (cam.fov !== view.fov) { cam.fov = view.fov; cam.updateProjectionMatrix(); }
};

/**
 * Turns world points into screen pixels plus a drawing scale for a stickman standing there.
 * Plain arithmetic, the same projection the three.js camera of `aimCamera` makes: the planner and the checks call this
 * thousands of times per shot, and it must agree with the rendered picture to the pixel.
 */
export const projector = (view: View, cw = W, ch = H) => {
  const [ex, ey, ez] = view.from;
  // the camera looks down its own -z: z axis = from - look, x axis = up x z, y axis = z x x (what lookAt builds)
  let zx = ex - view.look[0], zy = ey - view.look[1], zz = ez - view.look[2];
  const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx; // (0,1,0) x z
  const xl = Math.hypot(xx, xz) || 1; xx /= xl; xz /= xl;
  let yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx; // z x x
  if (view.roll) { // rotateZ: the camera turns about its own z axis
    const c = Math.cos(rad(view.roll)), n = Math.sin(rad(view.roll));
    const ax = xx * c + yx * n, ay = xy * c + yy * n, az = xz * c + yz * n;
    yx = yx * c - xx * n; yy = yy * c - xy * n; yz = yz * c - xz * n; xx = ax; xy = ay; xz = az;
  }
  const tan = Math.tan((view.fov * Math.PI) / 360), pxPerMetreAtOne = (ch / 2 / tan) * OVERSCAN;
  return (p: V3) => {
    const dx = p[0] - ex, dy = p[1] - ey, dz = p[2] - ez;
    const depth = -(dx * zx + dy * zy + dz * zz), d = Math.abs(depth) < 1e-6 ? 1e-6 : depth;
    const nx = (dx * xx + dy * xy + dz * xz) / (d * tan * (cw / ch)), ny = (dx * yx + dy * yy + dz * yz) / (d * tan);
    return { x: cw / 2 + (nx * cw * OVERSCAN) / 2, y: ch / 2 - (ny * ch * OVERSCAN) / 2, s: pxPerMetreAtOne / Math.max(0.05, depth) / METRE, depth };
  };
};

const ALIAS: Record<string, string> = {
  pinetree: "pine",
  table: "prize_table_3d",
  trophy: "trophy_3d",
};

/** The 3D object for a story prop, if the library has one. Labels and glow need the 2D drawing, when there is one. */
export const object3dFor = (type: string, objects: Objects, plain: boolean) => {
  const name = ALIAS[type] ?? type;
  if (!objects[name]) return undefined;
  return plain || !(PROPS as readonly string[]).includes(type) ? name : undefined;
};

export { sceneryOf, type Scenery };
