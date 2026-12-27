import type { Actor, PropSpec, ResolvedShot } from "../schema";
import type { Pose } from "../character/poses";
import type { Axes, V3 } from "../location3d/stage";
import { METRE, worldOf } from "../location3d/stage";
import type { PropRenderState, ResolvedEvent } from "./schema";
import { clamp, ease, easeOut, lerp } from "../theme";

const STAGE_W = 4.2;
const STAGE_D = 3.0;

/** Local 3D contact anchors (metres in object local space, y up from object base) + collision half-extents. */
export const OBJECT_ANCHORS: Record<string, { points: Record<string, V3>; halfBox?: V3 }> = {
  door: {
    points: { handle: [0.37, 1.03, 0.16], center: [0, 1.15, 0.10] },
    halfBox: [0.74, 2.40, 0.20],
  },
  blast_door_3d: {
    points: { handle: [0, 1.32, 0.28], wheel: [0, 1.32, 0.28], center: [0, 1.45, 0.22] },
    halfBox: [1.38, 2.95, 0.28],
  },
  mystery_button_3d: {
    points: { button: [0, 1.17, 0], top: [0, 1.17, 0], center: [0, 0.90, 0] },
    halfBox: [0.42, 1.25, 0.42],
  },
  glass_pedestal_3d: {
    points: { button: [0, 1.16, 0], top: [0, 1.16, 0], center: [0, 0.88, 0] },
    halfBox: [0.38, 1.24, 0.38],
  },
  table: { points: { center: [0, 0.78, 0], top: [0, 0.78, 0] }, halfBox: [0.68, 0.80, 0.42] },
  coffee_table: { points: { center: [0, 0.46, 0], top: [0, 0.46, 0] }, halfBox: [0.58, 0.48, 0.34] },
  desk: { points: { center: [0, 0.78, 0], top: [0, 0.78, 0] }, halfBox: [0.72, 0.80, 0.40] },
  sofa: { points: { center: [0, 0.55, 0] }, halfBox: [0.95, 0.85, 0.45] },
  chair: { points: { center: [0, 0.48, 0] }, halfBox: [0.30, 0.85, 0.30] },
  security_cam_3d: { points: { lens: [0, -0.10, 0.44], center: [0, -0.06, 0.16] }, halfBox: [0.16, 0.18, 0.24] },
  cable_run_3d: { points: { center: [0, 0.06, 0], junction: [0.35, 0.10, 0.01] }, halfBox: [1.80, 0.12, 0.14] },
  speaker_3d: { points: { center: [0, 0.02, 0] }, halfBox: [0.34, 0.16, 0.34] },
  monitor_wall_3d: { points: { screen: [0, 0.54, 0.06], center: [0, 0.52, 0] }, halfBox: [0.84, 0.54, 0.10] },
  invitation_card_3d: { points: { center: [0, 0.12, 0] }, halfBox: [0.20, 0.14, 0.04] },
  pebble: { points: { center: [0, 0.08, 0] }, halfBox: [0.14, 0.14, 0.14] },
  shoe: { points: { center: [0, 0.10, 0] }, halfBox: [0.20, 0.16, 0.12] },
  envelope_3d: { points: { center: [0, 0.11, 0] }, halfBox: [0.18, 0.12, 0.04] },
  key_3d: { points: { center: [0, 0.10, 0] }, halfBox: [0.16, 0.10, 0.04] },
  briefcase_3d: { points: { handle: [0, 0.41, 0], center: [0, 0.22, 0] }, halfBox: [0.30, 0.42, 0.12] },
  water_bottle_3d: { points: { center: [0, 0.16, 0], cap: [0, 0.31, 0] }, halfBox: [0.10, 0.34, 0.10] },
  coin_gold_3d: { points: { center: [0, 0.11, 0] }, halfBox: [0.12, 0.12, 0.04] },
  note_card_3d: { points: { center: [0, 0.10, 0] }, halfBox: [0.15, 0.12, 0.03] },
  magic_lantern_3d: {
    points: { handle: [0.18, 0.88, 0], switch: [0.18, 0.82, 0], center: [0.14, 0.82, 0] },
    halfBox: [0.34, 1.48, 0.30],
  },
  lantern: { points: { handle: [0, 0.24, 0], switch: [0, 0.16, 0], center: [0, 0.18, 0] }, halfBox: [0.14, 0.42, 0.14] },
  lamp: { points: { switch: [0, 0.24, 0], center: [0, 0.28, 0] }, halfBox: [0.18, 0.48, 0.18] },
  lotus_candle_3d: { points: { center: [0, 0.12, 0], switch: [0, 0.12, 0] }, halfBox: [0.28, 0.18, 0.28] },
  treasure_chest_3d: {
    points: { handle: [0, 0.62, 0.42], lid: [0, 0.72, 0.42], center: [0, 0.56, 0] },
    halfBox: [0.70, 0.92, 0.46],
  },
  iron_chest_3d: {
    points: { handle: [0, 0.62, 0.42], lid: [0, 0.72, 0.42], center: [0, 0.56, 0] },
    halfBox: [0.70, 0.92, 0.46],
  },
  safe_vault_3d: {
    points: { handle: [0.06, 0.62, 0.52], dial: [0.06, 0.62, 0.52], center: [0, 0.62, 0] },
    halfBox: [0.56, 1.26, 0.48],
  },
};

/** Solid floor obstacles that actors must route cleanly around instead of phasing through. */
export const SOLID_OBSTACLE_TYPES = new Set([
  "door",
  "blast_door_3d",
  "mystery_button_3d",
  "glass_pedestal_3d",
  "table",
  "coffee_table",
  "desk",
  "sofa",
  "chair",
]);

export type ActorEventDelta = {
  dx: number; // stage-x offset
  dy: number; // upward lift in drawing px
  dz: number; // stage-z offset
  rotateDeg: number;
  facing?: "left" | "right" | "front";
  poseOverride?: Pose;
  poseAgeFrames?: number;
  walkingOverride?: number;
  walkDistMetres: number;
  handTargetWorld?: V3;
  handWeight: number;
  leftHandTargetWorld?: V3;
  leftHandWeight: number;
  anchored: boolean;
};

export type PropEventState = {
  overrideWorldAt?: V3;
  overrideRotDeg?: V3;
  visible: boolean;
  attachedTo?: { actorId: string; hand: "right" | "left" };
  renderState: PropRenderState;
};

export type ShotKinematicsResult = {
  actors: Map<string, ActorEventDelta>;
  props: Map<number, PropEventState>;
};

const smoothstep = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Rotate a local 3D vector around Y by degrees (matching Three.js Object3D Y rotation). */
function rotY(v: V3, deg: number): V3 {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

/** Wrap angle difference cleanly into [-180, 180] degrees. */
function wrapDeg(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

/** Compute relative yaw (degrees) for a camera/turret at `fromW` (base facing `baseRotDeg` around Y) to aim at `toW`. */
function yawDegBetween(fromW: V3, toW: V3, baseRotDeg: number): number {
  const dx = toW[0] - fromW[0];
  const dz = toW[2] - fromW[2];
  if (Math.hypot(dx, dz) < 0.05) return 0;
  const targetYaw = (Math.atan2(dx, dz) * 180) / Math.PI;
  return clamp(wrapDeg(targetYaw - baseRotDeg), -72, 72);
}

/**
 * Compute a smooth lateral stage-Z detour peak so a walking actor routes cleanly AROUND
 * solid floor props (pedestals, tables, closed doors) and stationary other actors instead of clipping through them.
 */
function computeWalkDetourZ(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  obstacles: { x: number; z: number; clearX: number; clearZ: number }[],
): number {
  const segDx = endX - startX;
  const segDz = endZ - startZ;
  const lenSq = segDx * segDx + segDz * segDz;
  if (lenSq < 1e-5 || !obstacles.length) return 0;

  let chosenDetour = 0;
  for (const ob of obstacles) {
    const proj = clamp(((ob.x - startX) * segDx + (ob.z - startZ) * segDz) / lenSq, 0.08, 0.92);
    const cx = startX + segDx * proj;
    const cz = startZ + segDz * proj;
    if (Math.abs(ob.x - cx) < ob.clearX && Math.abs(ob.z - cz) < ob.clearZ) {
      // Prefer routing cleanly in front (+Z) unless near camera edge, else route behind (-Z)
      const fwdTargetZ = ob.z + ob.clearZ + 0.05;
      const backTargetZ = ob.z - ob.clearZ - 0.05;
      let wantZ: number;
      if (fwdTargetZ <= 0.88 && (cz >= ob.z - 0.03 || backTargetZ < 0.14)) {
        wantZ = fwdTargetZ;
      } else if (backTargetZ >= 0.14) {
        wantZ = backTargetZ;
      } else {
        wantZ = fwdTargetZ <= 0.94 ? fwdTargetZ : backTargetZ;
      }
      // Since detour applies via sin(u * PI), scale peak so mid-chord reaches wantZ at proj
      const sinAtProj = Math.max(0.45, Math.sin(proj * Math.PI));
      const needed = (wantZ - cz) / sinAtProj;
      if (Math.abs(needed) > Math.abs(chosenDetour)) {
        chosenDetour = clamp(needed, -0.42, 0.42);
      }
    }
  }
  return chosenDetour;
}

/** Parse target string like "door_1.handle", "actor:hangxom.collar", or "pebble_1". */
export function parseTargetRef(ref?: string): { kind: "actor" | "prop" | "ground"; id: string; anchor: string } | null {
  if (!ref) return null;
  if (ref === "ground") return { kind: "ground", id: "ground", anchor: "center" };
  if (ref.startsWith("actor:")) {
    const rest = ref.slice(6);
    const [id, anchor = "collar"] = rest.split(".");
    return { kind: "actor", id, anchor };
  }
  const [id, anchor = "center"] = ref.split(".");
  return { kind: "prop", id, anchor };
}

/** Find prop index in `shot.props` by stable `id`, fallback by `type` if unique. */
export function findPropIndex(props: PropSpec[], idOrType: string): number {
  const byId = props.findIndex((p) => p.id === idOrType);
  if (byId >= 0) return byId;
  const byType = props.findIndex((p) => p.type === idOrType);
  return byType;
}

/** Compute an actor's hand world position (metres) for prop attachment & release continuity. */
export function estimateActorHandWorld(
  axes: Axes,
  stageX: number,
  stageZ: number,
  liftPx: number,
  facing: "left" | "right" | "front",
  pose: Pose,
  scale: number,
  handTargetWorld?: V3,
  handWeight = 0,
  propType?: string,
): V3 {
  const dir = facing === "left" ? -1 : 1;
  const foot = worldOf(axes, stageX, stageZ, liftPx / METRE);
  let lx = 0.36 * dir * scale;
  let ly = 0.78 * scale;
  const isHeavyCarry = propType === "briefcase_3d" || propType === "suitcase";
  if (pose === "crouchPick" || pose === "examineFloor") {
    lx = 0.32 * dir * scale;
    ly = 0.14 * scale;
  } else if (pose === "holdEyeLevel" || pose === "holdUp") {
    lx = 0.44 * dir * scale;
    ly = isHeavyCarry ? 0.56 * scale : 1.16 * scale;
  } else if (pose === "throwArm") {
    lx = 0.46 * dir * scale;
    ly = 1.08 * scale;
  } else if (pose === "handOver") {
    lx = 0.42 * dir * scale;
    ly = isHeavyCarry ? 0.36 * scale : 0.78 * scale;
  } else if (pose === "receiveItem") {
    lx = 0.34 * dir * scale;
    ly = isHeavyCarry ? 0.34 * scale : 0.70 * scale;
  } else if (pose === "hold" && !isHeavyCarry) {
    // Character "hold" pose cups hands in front of chest/waist (-148 SVG units = 0.69m) — keep prop right inside hands!
    lx = 0.18 * dir * scale;
    ly = 0.68 * scale;
  } else if (pose === "pressButton" || pose === "holdHandle" || pose === "grabCollar") {
    lx = 0.44 * dir * scale;
    ly = 1.04 * scale;
  } else if (isHeavyCarry) {
    // Carry heavy briefcases/suitcases cleanly low by the top handle at arm's length — NEVER floating over the face!
    lx = 0.40 * dir * scale;
    ly = 0.30 * scale;
  }
  const natural: V3 = [
    foot[0] + axes.right[0] * lx + axes.back[0] * 0.04,
    foot[1] + ly,
    foot[2] + axes.right[2] * lx + axes.back[2] * 0.04,
  ];
  if (!handTargetWorld || handWeight <= 0.001) return natural;
  const w = clamp(handWeight, 0, 1);
  return [
    lerp(natural[0], handTargetWorld[0], w),
    lerp(natural[1], handTargetWorld[1], w),
    lerp(natural[2], handTargetWorld[2], w),
  ];
}

/**
 * Enforces the universal prop-socket safety rule: NO attached/held prop may sit inside
 * the holder's face/mouth cylinder (y in [0.92..1.72]*scale and |lateral| < 0.34*scale).
 * Shifts offending props cleanly outward to the character's facing side or waist level.
 */
export function clampPropClearOfFace(
  propWorld: V3,
  axes: Axes,
  holderFoot: V3,
  holderScale: number,
  facing: "left" | "right" | "front",
  preferSide = false,
): V3 {
  const relX = propWorld[0] - holderFoot[0];
  const relY = propWorld[1] - holderFoot[1];
  const relZ = propWorld[2] - holderFoot[2];
  const lateral = relX * axes.right[0] + relZ * axes.right[2];
  const depth = relX * axes.back[0] + relZ * axes.back[2];
  const minClearLat = 0.46 * holderScale;
  const faceMinY = 0.90 * holderScale;
  const faceMaxY = 1.78 * holderScale;

  if (relY > faceMinY && relY < faceMaxY && Math.abs(lateral) < minClearLat) {
    const dir = facing === "left" ? -1 : 1;
    if (preferSide || relY >= 1.12 * holderScale) {
      const targetLat = (Math.abs(lateral) > 0.04 ? Math.sign(lateral) : dir) * minClearLat;
      const dLat = targetLat - lateral;
      return [
        propWorld[0] + axes.right[0] * dLat,
        propWorld[1],
        propWorld[2] + axes.right[2] * dLat,
      ];
    }
    // Lower waist/chest handovers cleanly below chin/mouth while keeping natural depth
    const clampedDepth = clamp(depth, -0.10, 0.08);
    const dDep = clampedDepth - depth;
    return [
      propWorld[0] + axes.back[0] * dDep,
      holderFoot[1] + 0.78 * holderScale,
      propWorld[2] + axes.back[2] * dDep,
    ];
  }
  return propWorld;
}

/** Compute exact world position of a prop's named anchor (e.g. door.handle, mystery_button_3d.button). */
export function propAnchorWorld(
  axes: Axes,
  prop: PropSpec,
  basePos: { x: number; z: number; liftPx: number; rotYDeg: number },
  anchor: string,
  state?: PropRenderState,
): V3 {
  const baseWorld = worldOf(axes, basePos.x, basePos.z, basePos.liftPx / METRE);
  const spec = OBJECT_ANCHORS[prop.type];
  let local: V3 = spec?.points[anchor] ?? spec?.points.center ?? [0, 0.5, 0];
  local = [local[0], local[1], local[2]];
  // Account for interactive button depression or sliding/swinging door handle!
  if ((prop.type === "mystery_button_3d" || prop.type === "glass_pedestal_3d") && (anchor === "button" || anchor === "top" || anchor === "center")) {
    local[1] -= (state?.pressed ?? 0) * 0.10;
  }
  if (prop.type === "door" && anchor === "handle" && state?.open !== undefined) {
    // Door pivots around left jamb (-0.55, 0, 0.055) by open * 78 deg
    const openDeg = state.open * 78;
    const pivotX = -0.55;
    const rel: V3 = [local[0] - pivotX, local[1], local[2] - 0.055];
    const swung = rotY(rel, openDeg);
    local = [swung[0] + pivotX, swung[1], swung[2] + 0.055];
  }
  if (prop.type === "blast_door_3d" && state?.open !== undefined) {
    local[0] += state.open * 1.95;
  }
  const scaled: V3 = [local[0] * prop.scale, local[1] * prop.scale, local[2] * prop.scale];
  const worldOff = rotY(scaled, basePos.rotYDeg);
  return [baseWorld[0] + worldOff[0], baseWorld[1] + worldOff[1], baseWorld[2] + worldOff[2]];
}

/**
 * Pure deterministic v15 Causal Event Evaluator.
 * Shared by Scene3D renderer and automated QA/tests so every contact, prop attachment,
 * ballistic arc, button press, and door lock verified in tests is rendered pixel-for-pixel.
 */
export function evaluateShotEvents(
  shot: ResolvedShot,
  axes: Axes,
  camTurnDeg: number,
  frame: number,
  fps: number,
): ShotKinematicsResult {
  const events: ResolvedEvent[] = shot.eventsResolved ?? [];
  const t = frame / fps;

  const actorMap = new Map<string, ActorEventDelta>();
  const actorBase = new Map<string, Actor>();
  for (const a of shot.actors) {
    actorBase.set(a.id, a);
    actorMap.set(a.id, {
      dx: 0,
      dy: 0,
      dz: 0,
      rotateDeg: 0,
      walkDistMetres: 0,
      handWeight: 0,
      leftHandWeight: 0,
      anchored: false,
    });
  }

  const propMap = new Map<number, PropEventState>();
  for (let pi = 0; pi < shot.props.length; pi++) {
    const p = shot.props[pi];
    const initOpen = p.initialState === "open" ? 1 : p.initialState === "closed" || p.initialState === "locked" ? 0 : undefined;
    const initPressed = p.initialState === "pressed" ? 1 : 0;
    const initLit = p.initialState === "off" ? 0 : p.initialState === "on" ? 1 : undefined;
    const initGlow =
      p.initialState === "pressed"
        ? "#22c55e"
        : p.initialState === "locked"
          ? "#ff2e38"
          : p.initialState === "on"
            ? (p.color ?? "#38bdf8")
            : undefined;
    propMap.set(pi, {
      visible: true,
      renderState: {
        open: initOpen,
        pressed: initPressed,
        lit: initLit,
        glowColor: initGlow,
        glint: p.glint === true ? true : undefined,
        glintPhase: p.glint === true ? t : undefined,
        wallMount: p.wallMount,
        soundPulse: p.type === "speaker_3d" && p.initialState === "on" ? 0.85 : undefined,
        ignoreZeroG:
          p.anchored === true ||
          p.type === "door" ||
          p.type === "blast_door_3d" ||
          p.type === "mystery_button_3d" ||
          p.type === "glass_pedestal_3d" ||
          p.type === "security_cam_3d" ||
          p.type === "speaker_3d" ||
          p.type === "monitor_wall_3d" ||
          p.type === "cable_run_3d" ||
          p.type === "treasure_chest_3d" ||
          p.type === "iron_chest_3d" ||
          p.type === "safe_vault_3d" ||
          p.type === "magic_lantern_3d",
      },
    });
  }

  if (!events.length) return { actors: actorMap, props: propMap };

  // Helper to get current live actor stage position + facing
  const liveActor = (id: string) => {
    const base = actorBase.get(id);
    const d = actorMap.get(id);
    if (!base || !d) return null;
    return {
      base,
      d,
      x: base.x + d.dx,
      z: clamp(base.z + d.dz, 0, 1),
      liftPx: d.dy,
      facing: d.facing ?? base.facing,
      pose: d.poseOverride ?? base.pose,
    };
  };

  // Gather live solid floor obstacles (pedestals, furniture, closed doors, other actors) for collision-free walking
  const gatherWalkObstacles = (walkerId: string, ignorePropIdx = -1) => {
    const obs: { x: number; z: number; clearX: number; clearZ: number }[] = [];
    for (let pi = 0; pi < shot.props.length; pi++) {
      if (pi === ignorePropIdx) continue;
      const p = shot.props[pi];
      if (!SOLID_OBSTACLE_TYPES.has(p.type)) continue;
      const ps = propMap.get(pi);
      if ((p.type === "door" || p.type === "blast_door_3d") && (ps?.renderState.open ?? 0) > 0.6) continue;
      const hb = OBJECT_ANCHORS[p.type]?.halfBox;
      if (!hb) continue;
      obs.push({
        x: p.x,
        z: p.z,
        clearX: (hb[0] * p.scale + 0.36) / STAGE_W,
        clearZ: (hb[2] * p.scale + 0.34) / STAGE_D,
      });
    }
    for (const other of shot.actors) {
      if (other.id === walkerId) continue;
      const la = liveActor(other.id);
      if (!la) continue;
      obs.push({
        x: la.x,
        z: la.z,
        clearX: 0.44 / STAGE_W,
        clearZ: 0.36 / STAGE_D,
      });
    }
    return obs;
  };

  // Track prop attachment & kinematic launch state cleanly in strict chronological order
  type HeldLink = { actorId: string; hand: "right" | "left"; sinceFrame: number };
  const heldByProp = new Map<number, HeldLink>();

  // Initialize any props explicitly marked initialState: "worn" or "held"
  for (let pi = 0; pi < shot.props.length; pi++) {
    const p = shot.props[pi];
    if (p.initialState === "worn" && shot.actors[0]) {
      // Positioned cleanly at the first actor's foot until takeOff!
      const lead = liveActor(shot.actors[0].id);
      if (lead) {
        const footW = worldOf(axes, lead.x, lead.z, lead.liftPx / METRE);
        const ps = propMap.get(pi)!;
        ps.overrideWorldAt = [footW[0] + axes.right[0] * 0.10, footW[1] + 0.04, footW[2] + axes.back[2] * 0.05];
        ps.renderState.ignoreZeroG = true;
      }
    }
  }

  for (const ev of events) {
    const act = liveActor(ev.actor);
    if (!act) continue;
    const targetRef = parseTargetRef(ev.target);
    const propIdx = targetRef?.kind === "prop" ? findPropIndex(shot.props, targetRef.id) : -1;
    const triggerIdx = ev.triggerTarget ? findPropIndex(shot.props, ev.triggerTarget) : -1;

    const prepF = ev.prepareFrame;
    const contF = ev.contactFrame;
    const resF = ev.resultFrame;
    const endF = ev.endFrame;
    const prepU = contF > prepF ? smoothstep((frame - prepF) / (contF - prepF)) : frame >= contF ? 1 : 0;
    const resU = endF > contF ? smoothstep((frame - contF) / (endF - contF)) : frame >= endF ? 1 : 0;
    const dirSign = ev.direction === "left" ? -1 : ev.direction === "right" ? 1 : act.facing === "left" ? -1 : 1;

    // -------------------------------- 1. WALK / STEP (v16 obstacle-avoiding distance-locked gait, zero clipping!)
    if (ev.action === "walk" || ev.action === "step") {
      const targetX = ev.targetX ?? (act.x + dirSign * (ev.distance ?? 0.22));
      const targetZ = ev.targetZ ?? act.z;
      const dxTotal = targetX - act.x;
      const dzTotal = targetZ - act.z;
      const detourZ = computeWalkDetourZ(act.x, act.z, targetX, targetZ, gatherWalkObstacles(ev.actor));
      const walkU = endF > prepF ? smoothstep((frame - prepF) / (endF - prepF)) : frame >= prepF ? 1 : 0;
      if (frame >= prepF) {
        const arcZ = detourZ * Math.sin(walkU * Math.PI);
        act.d.dx += dxTotal * walkU;
        act.d.dz += dzTotal * walkU + arcZ;
        // Include curved detour arc length so foot stride stays locked to ground distance
        const arcExtra = Math.abs(detourZ * STAGE_D) * 1.35;
        const stepDist = (Math.hypot(dxTotal * STAGE_W, dzTotal * STAGE_D) + arcExtra) * walkU;
        act.d.walkDistMetres += stepDist;
        if (Math.abs(dxTotal) > 0.015) act.d.facing = dxTotal > 0 ? "right" : "left";
        if (frame < endF) {
          act.d.poseOverride = "walk";
          act.d.poseAgeFrames = frame - prepF;
          act.d.walkingOverride = Math.abs(dxTotal * STAGE_W) / Math.max(0.4, (endF - prepF) / fps) > 1.8 ? 1.6 : 1.0;
        } else {
          act.d.walkingOverride = 0;
          act.d.poseOverride = "stand";
          act.d.poseAgeFrames = frame - endF;
        }
      }
      continue;
    }

    // -------------------------------- 2. PULL COLLAR / PULL ACTOR (true hand-to-collar contact drag!)
    if (ev.action === "pullCollar" || (ev.action === "pull" && targetRef?.kind === "actor")) {
      const victim = targetRef ? liveActor(targetRef.id) : null;
      if (!victim) continue;
      const pullDx = ev.targetX !== undefined ? ev.targetX - victim.x : dirSign * (ev.distance ?? 0.24);
      const pullDz = ev.targetZ !== undefined ? ev.targetZ - victim.z : 0;
      // Actor moves right next to victim during prepare so hand genuinely reaches collar
      const meetGap = 0.095;
      const approachX = victim.x - (pullDx >= 0 ? -meetGap : meetGap);
      const reachDx = approachX - act.x;

      if (frame >= prepF) {
        const moveToVictim = smoothstep((frame - prepF) / Math.max(1, contF - prepF));
        act.d.dx += reachDx * moveToVictim;
        act.d.facing = victim.x >= act.base.x + act.d.dx ? "right" : "left";
        if (frame >= contF) {
          // Contact locked: BOTH actor and victim move together in lockstep!
          act.d.dx += pullDx * resU;
          act.d.dz += pullDz * resU;
          victim.d.dx += pullDx * resU;
          victim.d.dz += pullDz * resU;
          victim.d.rotateDeg += (pullDx >= 0 ? 12 : -12) * Math.sin(resU * Math.PI);
          if (frame < endF) {
            act.d.walkDistMetres += Math.hypot(pullDx * STAGE_W, pullDz * STAGE_D) * resU;
          }
        }
        // Compute victim's LIVE collar 3D world point AFTER shared translation -> right hand stays glued!
        const vx = victim.base.x + victim.d.dx;
        const vz = clamp(victim.base.z + victim.d.dz, 0, 1);
        const vFoot = worldOf(axes, vx, vz, victim.d.dy / METRE);
        const collarWorld: V3 = [vFoot[0], vFoot[1] + 1.18 * victim.base.scale, vFoot[2] + 0.05];
        const releaseFade = frame > endF ? clamp(1 - (frame - endF) / 8, 0, 1) : 1;
        act.d.handTargetWorld = collarWorld;
        act.d.handWeight = prepU * releaseFade;
        if (frame <= endF + 4) {
          act.d.poseOverride = "grabCollar";
          act.d.poseAgeFrames = frame - prepF;
        }
      }
      continue;
    }

    // -------------------------------- 3. TAKE OFF (e.g. crouch/reach foot -> detach real 3D shoe into hand!)
    if (ev.action === "takeOff" && propIdx >= 0) {
      const p = shot.props[propIdx];
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      if (frame < prepF) {
        // Still on the actor's foot before takeOff begins
        const footW = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        ps.overrideWorldAt = [footW[0] + axes.right[0] * 0.10, footW[1] + 0.05, footW[2] + axes.back[2] * 0.04];
      } else if (frame < contF) {
        // Prepare: reach hand down toward foot
        const footW = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const shoeFoot: V3 = [footW[0] + axes.right[0] * 0.12, footW[1] + 0.12, footW[2] + axes.back[2] * 0.05];
        act.d.poseOverride = "crouchPick";
        act.d.poseAgeFrames = frame - prepF;
        act.d.handTargetWorld = shoeFoot;
        act.d.handWeight = prepU;
        ps.overrideWorldAt = shoeFoot;
      } else {
        // Contact+: shoe is now gripped in hand!
        heldByProp.set(propIdx, { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right", sinceFrame: contF });
        ps.attachedTo = { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right" };
        if (frame <= endF) {
          act.d.poseOverride = "hold";
          act.d.poseAgeFrames = frame - contF;
          act.d.handWeight = 0;
        }
      }
      continue;
    }

    // -------------------------------- 4. PICK UP (approach if needed -> crouch down -> touch prop -> stand up carrying prop!)
    if (ev.action === "pickUp" && propIdx >= 0) {
      const p = shot.props[propIdx];
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      const needsStep = Math.abs(act.x - p.x) > 0.15;
      const sideSign = act.x <= p.x ? -1 : 1;
      const standX = needsStep ? clamp(p.x + sideSign * 0.12, 0.08, 0.92) : act.x;
      const standZ = needsStep ? clamp(p.z + 0.03, 0.08, 0.92) : act.z;
      const moveDx = standX - act.x;
      const moveDz = standZ - act.z;
      const detourZ = needsStep ? computeWalkDetourZ(act.x, act.z, standX, standZ, gatherWalkObstacles(ev.actor, propIdx)) : 0;
      const hostTable = shot.props.find(
        (sp) =>
          sp !== p &&
          ["table", "prize_table_3d", "dining_table", "desk", "counter", "bar_counter", "water_station"].includes(sp.type) &&
          Math.abs(sp.x - p.x) <= 0.36 * (sp.scale ?? 1) &&
          Math.abs(sp.z - p.z) <= 0.22 * (sp.scale ?? 1),
      );
      const tableTopM = hostTable
        ? (hostTable.type === "table" || hostTable.type === "prize_table_3d" ? 0.80 : hostTable.type === "counter" || hostTable.type === "bar_counter" ? 1.04 : 0.78) * (hostTable.scale ?? 1)
        : 0;
      const baseLiftPx = (p.y ?? 0) > 0 ? p.y! : tableTopM * METRE;
      const propGround = propAnchorWorld(axes, p, { x: p.x, z: p.z, liftPx: baseLiftPx, rotYDeg: camTurnDeg + p.rotate }, "center", ps.renderState);
      if (frame >= prepF) {
        if (needsStep) {
          act.d.dx += moveDx * prepU;
          act.d.dz += moveDz * prepU + detourZ * Math.sin(prepU * Math.PI);
          if (frame < contF) {
            act.d.walkDistMetres += (Math.hypot(moveDx * STAGE_W, moveDz * STAGE_D) + Math.abs(detourZ * STAGE_D) * 1.3) * prepU;
          }
        }
        act.d.facing = p.x >= act.base.x + act.d.dx ? "right" : "left";
      }
      if (frame >= prepF && frame < contF) {
        // Prepare: crouch knees bent and extend hand right onto the prop on the ground
        act.d.poseOverride = "crouchPick";
        act.d.poseAgeFrames = frame - prepF;
        act.d.handTargetWorld = propGround;
        act.d.handWeight = prepU;
      } else if (frame >= contF) {
        // Contact: attach prop to hand, smoothly stand back up, and KEEP standing "hold" through shot end (zero crouch snap-back!)
        heldByProp.set(propIdx, { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right", sinceFrame: contF });
        ps.attachedTo = { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right" };
        if (frame <= endF) {
          act.d.poseOverride = resU < 0.30 ? "crouchPick" : "hold";
          act.d.poseAgeFrames = frame - contF;
          act.d.handTargetWorld = propGround;
          act.d.handWeight = 1 - smoothstep((frame - contF) / Math.max(1, (endF - contF) * 0.55));
        } else {
          act.d.poseOverride = "hold";
          act.d.poseAgeFrames = frame - contF;
          act.d.handWeight = 0;
        }
      }
      continue;
    }

    // -------------------------------- 5. LIFT TO EYE (smoothly raise held prop cleanly beside face at eye height!)
    if (ev.action === "liftToEye" && propIdx >= 0) {
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      if (frame >= prepF) {
        if (!heldByProp.has(propIdx)) {
          heldByProp.set(propIdx, { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right", sinceFrame: prepF });
          ps.attachedTo = { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right" };
        }
        const dir = act.facing === "left" ? -1 : 1;
        const footW = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const eyePoint: V3 = [
          footW[0] + axes.right[0] * (0.66 * dir * act.base.scale) + axes.back[0] * 0.05,
          footW[1] + 1.42 * act.base.scale,
          footW[2] + axes.right[2] * (0.66 * dir * act.base.scale) + axes.back[2] * 0.05,
        ];
        act.d.poseOverride = "holdEyeLevel";
        act.d.poseAgeFrames = frame - prepF;
        act.d.handTargetWorld = eyePoint;
        act.d.handWeight = smoothstep((frame - prepF) / Math.max(1, contF - prepF));
      }
      continue;
    }

    // -------------------------------- 6. DROP / RELEASE (detach at exact contactFrame -> real gravity 9.8 m/s^2 fall!)
    if ((ev.action === "drop" || ev.action === "release") && propIdx >= 0) {
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      if (frame >= contF) {
        // Compute exact hand world position AT the moment of release (zero teleport!)
        const dir = act.facing === "left" ? -1 : 1;
        const footW = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const relPos = estimateActorHandWorld(
          axes,
          act.x,
          act.z,
          act.liftPx,
          act.facing,
          act.pose,
          act.base.scale,
          act.d.handTargetWorld,
          act.d.handWeight,
        );
        heldByProp.delete(propIdx);
        ps.attachedTo = undefined;

        const g = ev.gravity ?? (shot.gravityMode === "zeroG" ? 0 : 9.8);
        const dt = (frame - contF) / fps;
        const groundY = footW[1] + 0.05;
        if (g > 0) {
          const tHit = Math.sqrt(Math.max(0, (2 * (relPos[1] - groundY)) / g));
          let y: number;
          if (dt <= tHit) {
            y = relPos[1] - 0.5 * g * dt * dt;
          } else {
            // Crisp physical micro-bounce right next to the actor's shoe tip!
            const bdt = dt - tHit;
            const bounceDur = 0.16;
            y = bdt < bounceDur ? groundY + Math.sin((bdt / bounceDur) * Math.PI) * 0.07 : groundY;
          }
          // Slightly forward at shoe tip
          const shoeX = footW[0] + axes.right[0] * (0.28 * dir * act.base.scale);
          const shoeZ = footW[2] + axes.right[2] * (0.28 * dir * act.base.scale) + axes.back[2] * 0.06;
          const landU = clamp(dt / Math.max(0.08, tHit), 0, 1);
          ps.overrideWorldAt = [lerp(relPos[0], shoeX, landU * 0.35), Math.max(groundY, y), lerp(relPos[2], shoeZ, landU * 0.35)];
        } else {
          ps.overrideWorldAt = [relPos[0], relPos[1] + dt * 0.08, relPos[2]];
        }
        // Actor watches the dropped prop fall down!
        if (frame >= contF + 2) {
          act.d.poseOverride = frame >= resF ? "pointDown" : "holdEyeLevel";
          act.d.poseAgeFrames = frame - contF;
          act.d.handWeight = clamp(1 - (frame - contF) / 10, 0, 1);
        }
        // v16: causal surveillance camera swivel tracking toward the dropped object!
        if (triggerIdx >= 0 && shot.props[triggerIdx].type === "security_cam_3d" && ps.overrideWorldAt) {
          const camP = shot.props[triggerIdx];
          const camSt = propMap.get(triggerIdx)!;
          const camW = worldOf(axes, camP.x, camP.z, (camP.y ?? 0) / METRE);
          const aimU = smoothstep((frame - contF) / Math.max(6, endF - contF));
          const targetAim = yawDegBetween(camW, ps.overrideWorldAt, camTurnDeg + camP.rotate);
          camSt.renderState.aimDeg = lerp(camSt.renderState.aimDeg ?? 0, targetAim, aimU);
          camSt.renderState.glowColor = "#ef4444";
        }
      }
      continue;
    }

    // -------------------------------- 7. THROW (+ optional Newton 3rd-law RECOIL + GRAB ANCHOR + CAMERA TRACK!)
    if (ev.action === "throw" && propIdx >= 0) {
      const p = shot.props[propIdx];
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      const throwDir = ev.direction === "left" ? -1 : 1;

      if (frame >= prepF && frame < contF) {
        // Prepare: wind-up arm cleanly behind the back shoulder (never crossing in front of the face!)
        act.d.facing = throwDir < 0 ? "left" : "right";
        act.d.poseOverride = "throwArm";
        act.d.poseAgeFrames = frame - prepF;
        const footW = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const windUp: V3 = [
          footW[0] - axes.right[0] * (0.44 * throwDir * act.base.scale),
          footW[1] + 1.06 * act.base.scale,
          footW[2] - axes.right[2] * (0.44 * throwDir * act.base.scale),
        ];
        act.d.handTargetWorld = windUp;
        act.d.handWeight = prepU;
        if (!heldByProp.has(propIdx)) {
          heldByProp.set(propIdx, { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right", sinceFrame: prepF });
          ps.attachedTo = { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right" };
        }
      } else if (frame >= contF) {
        // Contact: release prop at forward throw point -> ballistic/zero-G flight!
        act.d.facing = throwDir < 0 ? "left" : "right";
        const releaseFoot = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const relPos: V3 = [
          releaseFoot[0] + axes.right[0] * (0.42 * throwDir * act.base.scale),
          releaseFoot[1] + 1.20 * act.base.scale,
          releaseFoot[2] + axes.right[2] * (0.42 * throwDir * act.base.scale),
        ];
        heldByProp.delete(propIdx);
        ps.attachedTo = undefined;

        const dt = (frame - contF) / fps;
        const distM = (ev.distance ?? 0.55) * STAGE_W;
        const flightSec = Math.max(0.45, (endF - contF) / fps);
        const vx = (distM / flightSec) * throwDir;
        const g = ev.gravity ?? (shot.gravityMode === "zeroG" ? 0 : 9.8);
        const vy = g > 0 ? 1.8 : 0.25;
        const groundY = releaseFoot[1] + 0.06;
        const py = g > 0 ? Math.max(groundY, relPos[1] + vy * dt - 0.5 * g * dt * dt) : relPos[1] + vy * dt;
        const travel = g > 0 && py <= groundY ? Math.min(dt, (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, relPos[1] - groundY))) / g) : dt;
        ps.overrideWorldAt = [
          relPos[0] + axes.right[0] * (vx * travel),
          py,
          relPos[2] + axes.right[2] * (vx * travel),
        ];
        ps.overrideRotDeg = [0, camTurnDeg + p.rotate, throwDir * 420 * travel];

        if (triggerIdx >= 0 && shot.props[triggerIdx].type === "security_cam_3d") {
          const camP = shot.props[triggerIdx];
          const camSt = propMap.get(triggerIdx)!;
          const camW = worldOf(axes, camP.x, camP.z, (camP.y ?? 0) / METRE);
          const aimU = smoothstep((frame - contF) / Math.max(6, endF - contF));
          camSt.renderState.aimDeg = lerp(camSt.renderState.aimDeg ?? 0, yawDegBetween(camW, ps.overrideWorldAt, camTurnDeg + camP.rotate), aimU);
          camSt.renderState.glowColor = "#ef4444";
        }

        // Causal Newton 3rd-law recoil on the throwing actor!
        if (ev.recoil) {
          const rEndF = ev.recoilEndFrame ?? endF;
          const ru = rEndF > contF ? smoothstep((frame - contF) / (rEndF - contF)) : 1;
          act.d.dx += (ev.recoil.dx ?? -throwDir * 0.28) * ru;
          act.d.dy += (ev.recoil.dy ?? 0) * ru;
          act.d.dz += (ev.recoil.dz ?? 0) * ru;
          act.d.rotateDeg += (ev.recoil.rotate ?? -throwDir * 18) * Math.sin(ru * Math.PI * 0.85);
          if (ru > 0.25 && (ev.recoil.dx ?? -throwDir) !== 0) {
            act.d.facing = (ev.recoil.dx ?? -throwDir) > 0 ? "right" : "left";
          }
          if (ev.recoil.grabTarget && ru > 0.55) {
            const gRef = parseTargetRef(ev.recoil.grabTarget);
            if (gRef?.kind === "prop") {
              const gIdx = findPropIndex(shot.props, gRef.id);
              if (gIdx >= 0) {
                const gp = shot.props[gIdx];
                const gState = propMap.get(gIdx)?.renderState;
                const gPos = propAnchorWorld(axes, gp, { x: gp.x, z: gp.z, liftPx: gp.y ?? 0, rotYDeg: camTurnDeg + gp.rotate }, gRef.anchor, gState);
                act.d.handTargetWorld = gPos;
                act.d.handWeight = smoothstep((ru - 0.55) / 0.40);
                act.d.poseOverride = "holdHandle";
                act.d.poseAgeFrames = frame - contF;
                if (ru >= 0.92) act.d.anchored = true;
              }
            }
          } else {
            act.d.poseOverride = ru < 0.25 ? "throwArm" : "floatZeroG";
            act.d.poseAgeFrames = frame - contF;
            act.d.handWeight = clamp(1 - (frame - contF) / 8, 0, 1);
          }
        } else {
          act.d.poseOverride = "throwArm";
          act.d.poseAgeFrames = frame - contF;
          act.d.handWeight = clamp(1 - (frame - contF) / 8, 0, 1);
        }
      }
      continue;
    }

    // -------------------------------- 8. PRESS BUTTON (+ causal triggerTarget device response AFTER contact!)
    if (ev.action === "pressButton" && propIdx >= 0) {
      const btnProp = shot.props[propIdx];
      const btnState = propMap.get(propIdx)!;
      btnState.renderState.ignoreZeroG = true;

      // Approach cleanly to the clear side of the button console (0.17 stage-x = ~0.71m, zero pedestal clipping!)
      const sideSign = act.base.x <= btnProp.x ? -1 : 1;
      const standX = ev.targetX ?? clamp(btnProp.x + sideSign * 0.17, 0.08, 0.92);
      const standZ = ev.targetZ ?? clamp(btnProp.z + 0.05, 0.05, 0.95);
      const moveDx = standX - act.x;
      const moveDz = standZ - act.z;
      const detourZ = computeWalkDetourZ(act.x, act.z, standX, standZ, gatherWalkObstacles(ev.actor, propIdx));

      if (frame >= prepF) {
        const approachU = contF > prepF ? smoothstep((frame - prepF) / (contF - prepF)) : 1;
        act.d.dx += moveDx * approachU;
        act.d.dz += moveDz * approachU + detourZ * Math.sin(approachU * Math.PI);
        act.d.facing = btnProp.x >= act.base.x + act.d.dx ? "right" : "left";
        if (shot.gravityMode !== "zeroG" && frame < contF && Math.hypot(moveDx, moveDz) > 0.03) {
          act.d.walkDistMetres += (Math.hypot(moveDx * STAGE_W, moveDz * STAGE_D) + Math.abs(detourZ * STAGE_D) * 1.3) * approachU;
        }

        // Button depression starts AT contactFrame (never before hand arrives!)
        const pressU = frame >= contF ? smoothstep((frame - contF) / 5) : 0;
        const releaseU = frame > contF + 14 ? smoothstep((frame - (contF + 14)) / 10) : 0;
        btnState.renderState.pressed = pressU * (1 - releaseU * 0.45);
        if (frame >= contF) btnState.renderState.glowColor = "#22c55e";

        const btnWorld = propAnchorWorld(
          axes,
          btnProp,
          { x: btnProp.x, z: btnProp.z, liftPx: btnProp.y ?? 0, rotYDeg: camTurnDeg + btnProp.rotate },
          targetRef?.anchor ?? "button",
          btnState.renderState,
        );
        act.d.handTargetWorld = btnWorld;
        act.d.handWeight = approachU * (1 - releaseU * 0.7);
        act.d.poseOverride = "pressButton";
        act.d.poseAgeFrames = frame - prepF;

        // Secondary causal device (e.g. blast_door_3d OR a lamp/lantern toggled by a switch!) ONLY reacts AFTER button press contact!
        if (triggerIdx >= 0 && frame >= contF + 2) {
          const trState = propMap.get(triggerIdx)!;
          const trigU = endF > contF + 2 ? smoothstep((frame - (contF + 2)) / (endF - (contF + 2))) : 1;
          if (ev.triggerState === "on" || ev.triggerState === "off") {
            const wantLit = ev.triggerState === "on" ? 1 : 0;
            trState.renderState.lit = wantLit;
            if (wantLit === 0) trState.renderState.smokePhase = Math.max(0, (frame - (contF + 2)) / fps);
          } else {
            const wantOpen = ev.triggerState === "open" ? 1 : 0;
            const startOpen = trState.renderState.open ?? (wantOpen === 0 ? 1 : 0);
            trState.renderState.open = lerp(startOpen, wantOpen, trigU);
            if (trigU >= 0.95) {
              trState.renderState.glowColor = ev.triggerState === "open" ? "#22c55e" : "#ff2e38";
            }
          }
        }
      }
      continue;
    }

    // -------------------------------- 8b. v34 TOGGLE LIGHT (turn lantern/lamp/candle ON or OFF right on spoken contact word!)
    if (ev.action === "toggleLight" && propIdx >= 0) {
      const lampProp = shot.props[propIdx];
      const lampState = propMap.get(propIdx)!;
      lampState.renderState.ignoreZeroG = true;
      const wantOff =
        ev.triggerState === "off" ||
        ev.afterState === "off" ||
        (ev.triggerState === undefined && ev.afterState === undefined && (lampState.renderState.lit ?? 1) > 0.5);
      const wantLit = wantOff ? 0 : 1;
      const startLit = lampState.renderState.lit ?? (wantLit === 0 ? 1 : 0);

      // Keep actor at a crisp, non-clipping side reach distance from the lantern/lamp
      const sideSign = act.base.x <= lampProp.x ? -1 : 1;
      const reachGap = lampProp.type === "magic_lantern_3d" ? 0.19 : 0.16;
      const standX = ev.targetX ?? clamp(lampProp.x + sideSign * reachGap, 0.10, 0.90);
      const standZ = ev.targetZ ?? clamp(lampProp.z + 0.04, 0.08, 0.94);
      const moveDx = standX - act.x;
      const moveDz = standZ - act.z;

      if (frame < contF) {
        lampState.renderState.lit = startLit;
      }
      if (frame >= prepF) {
        const approachU = contF > prepF ? smoothstep((frame - prepF) / (contF - prepF)) : 1;
        act.d.dx += moveDx * approachU;
        act.d.dz += moveDz * approachU;
        act.d.facing = lampProp.x >= act.base.x + act.d.dx ? "right" : "left";
        if (shot.gravityMode !== "zeroG" && frame < contF && Math.hypot(moveDx, moveDz) > 0.03) {
          act.d.walkDistMetres += Math.hypot(moveDx * STAGE_W, moveDz * STAGE_D) * approachU;
        }

        if (frame >= contF) {
          lampState.renderState.lit = wantLit;
          if (wantLit === 0) {
            lampState.renderState.smokePhase = Math.max(0, (frame - contF) / fps);
          } else {
            lampState.renderState.smokePhase = undefined;
          }
          // Also propagate optional secondary light target if specified
          if (triggerIdx >= 0) {
            const trState = propMap.get(triggerIdx)!;
            trState.renderState.lit = wantLit;
            if (wantLit === 0) trState.renderState.smokePhase = Math.max(0, (frame - contF) / fps);
          }
        }

        const lampWorld = propAnchorWorld(
          axes,
          lampProp,
          { x: lampProp.x, z: lampProp.z, liftPx: lampProp.y ?? 0, rotYDeg: camTurnDeg + lampProp.rotate },
          targetRef?.anchor ?? "switch",
          lampState.renderState,
        );
        const fadeOut = frame > endF ? clamp(1 - (frame - endF) / 8, 0, 1) : 1;
        act.d.handTargetWorld = lampWorld;
        act.d.handWeight = approachU * fadeOut;
        act.d.poseOverride = "reach";
        act.d.poseAgeFrames = frame - prepF;
      }
      continue;
    }

    // -------------------------------- 9. OPEN DOOR / CLOSE DOOR (doors, blast doors, treasure/iron chests & vault safes!)
    if ((ev.action === "openDoor" || ev.action === "closeDoor") && propIdx >= 0) {
      const doorProp = shot.props[propIdx];
      const doorState = propMap.get(propIdx)!;
      doorState.renderState.ignoreZeroG = true;
      const wantOpen = ev.action === "openDoor" ? 1 : 0;
      const startOpen = doorState.renderState.open ?? (wantOpen === 1 ? 0 : 1);
      const isChest = doorProp.type === "treasure_chest_3d" || doorProp.type === "iron_chest_3d";
      const isSafe = doorProp.type === "safe_vault_3d";

      // Stand cleanly to the side/front of door jamb, chest, or vault so torso NEVER clips through!
      const sideSign = act.base.x <= doorProp.x ? -1 : 1;
      const clearX =
        ev.targetX ??
        (isChest || isSafe
          ? clamp(doorProp.x + sideSign * 0.22, 0.10, 0.90)
          : clamp(doorProp.x - 0.16, 0.08, 0.92));
      const clearZ =
        ev.targetZ ??
        (isChest || isSafe
          ? clamp(doorProp.z + 0.06, 0.12, 0.95)
          : clamp(doorProp.z + 0.14, 0.14, 0.95));
      const moveDx = clearX - act.x;
      const moveDz = clearZ - act.z;

      if (frame < contF) {
        doorState.renderState.open = startOpen;
      }
      if (frame >= prepF) {
        const approachU = contF > prepF ? smoothstep((frame - prepF) / (contF - prepF)) : 1;
        act.d.dx += moveDx * approachU;
        act.d.dz += moveDz * approachU;
        act.d.facing = doorProp.x >= act.base.x + act.d.dx ? "right" : "left";

        if (frame >= contF) {
          doorState.renderState.open = lerp(startOpen, wantOpen, resU);
        }
        const handleWorld = propAnchorWorld(
          axes,
          doorProp,
          { x: doorProp.x, z: doorProp.z, liftPx: doorProp.y ?? 0, rotYDeg: camTurnDeg + doorProp.rotate },
          isChest ? "lid" : isSafe ? "dial" : "handle",
          doorState.renderState,
        );
        const fadeOut = frame > endF ? clamp(1 - (frame - endF) / 8, 0, 1) : 1;
        act.d.handTargetWorld = handleWorld;
        act.d.handWeight = approachU * fadeOut;
        act.d.poseOverride = ev.action === "closeDoor" ? "push" : isChest ? "reach" : "holdHandle";
        act.d.poseAgeFrames = frame - prepF;
        act.d.anchored = frame >= contF && frame <= endF;
      }
      continue;
    }

    // -------------------------------- 10. HOLD ANCHOR / GRAB / REACH (door handle, railing, prop!)
    if (ev.action === "holdAnchor" || ev.action === "grab" || ev.action === "reach") {
      if (propIdx >= 0 && frame >= prepF) {
        const tp = shot.props[propIdx];
        const tps = propMap.get(propIdx)!;
        const anchorW = propAnchorWorld(
          axes,
          tp,
          { x: tp.x, z: tp.z, liftPx: tp.y ?? 0, rotYDeg: camTurnDeg + tp.rotate },
          targetRef?.anchor ?? (tp.type === "door" ? "handle" : "center"),
          tps.renderState,
        );
        const fadeOut = frame > endF && ev.action === "reach" ? clamp(1 - (frame - endF) / 8, 0, 1) : 1;
        act.d.facing = tp.x >= act.x ? "right" : "left";
        act.d.handTargetWorld = anchorW;
        act.d.handWeight = prepU * fadeOut;
        act.d.poseOverride = ev.action === "holdAnchor" ? "holdHandle" : "reach";
        act.d.poseAgeFrames = frame - prepF;
        if (ev.action === "holdAnchor" && frame >= contF) act.d.anchored = true;
        if (ev.action === "grab" && frame >= contF && !tp.anchored && tp.type !== "door" && tp.type !== "blast_door_3d") {
          heldByProp.set(propIdx, { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right", sinceFrame: contF });
          tps.attachedTo = { actorId: ev.actor, hand: ev.hand === "left" ? "left" : "right" };
          tps.renderState.ignoreZeroG = true;
        }
      }
      continue;
    }

    // -------------------------------- 11. HAND OVER (giver presents prop -> receiver accepts cleanly at waist/chest height, NEVER over face!)
    if (ev.action === "handOver" && propIdx >= 0) {
      const ps = propMap.get(propIdx)!;
      ps.renderState.ignoreZeroG = true;
      const trigRef = parseTargetRef(ev.triggerTarget);
      const recvId =
        trigRef?.kind === "actor"
          ? trigRef.id
          : shot.actors.find((a) => a.id !== ev.actor)?.id;
      const recv = recvId ? liveActor(recvId) : null;
      if (!recv) continue;

      if (frame < prepF) {
        heldByProp.set(propIdx, { actorId: ev.actor, hand: "right", sinceFrame: 0 });
        ps.attachedTo = { actorId: ev.actor, hand: "right" };
      } else {
        const gFoot = worldOf(axes, act.x, act.z, act.liftPx / METRE);
        const rFoot = worldOf(axes, recv.x, recv.z, recv.liftPx / METRE);
        const propType = shot.props[propIdx]?.type;
        const isHeavy = propType === "briefcase_3d" || propType === "suitcase";
        const midPoint: V3 = [
          (gFoot[0] + rFoot[0]) * 0.5 + axes.back[0] * 0.04,
          Math.min(gFoot[1], rFoot[1]) + (isHeavy ? 0.38 : 0.84) * Math.min(act.base.scale, recv.base.scale),
          (gFoot[2] + rFoot[2]) * 0.5 + axes.back[2] * 0.04,
        ];
        act.d.facing = recv.x >= act.x ? "right" : "left";
        recv.d.facing = act.x >= recv.x ? "right" : "left";

        if (frame < contF) {
          heldByProp.set(propIdx, { actorId: ev.actor, hand: "right", sinceFrame: prepF });
          ps.attachedTo = { actorId: ev.actor, hand: "right" };
          act.d.poseOverride = "handOver";
          act.d.poseAgeFrames = frame - prepF;
          act.d.handTargetWorld = midPoint;
          act.d.handWeight = prepU;
          recv.d.poseOverride = "receiveItem";
          recv.d.poseAgeFrames = frame - prepF;
          recv.d.handTargetWorld = midPoint;
          recv.d.handWeight = prepU;
        } else {
          // Ownership transfers cleanly to receiver at exact contactFrame!
          heldByProp.set(propIdx, { actorId: recv.base.id, hand: "right", sinceFrame: contF });
          ps.attachedTo = { actorId: recv.base.id, hand: "right" };
          const settleU = smoothstep((frame - contF) / Math.max(1, endF - contF));
          const pullBack = 1 - settleU;
          act.d.poseOverride = frame <= endF ? "handOver" : "stand";
          act.d.poseAgeFrames = frame - contF;
          act.d.handTargetWorld = midPoint;
          act.d.handWeight = pullBack * 0.65;
          const rDir = recv.d.facing === "left" ? -1 : 1;
          const recvHold: V3 = [
            rFoot[0] + axes.right[0] * ((isHeavy ? 0.38 : 0.36) * rDir * recv.base.scale) + axes.back[0] * 0.04,
            rFoot[1] + (isHeavy ? 0.32 : 0.74) * recv.base.scale,
            rFoot[2] + axes.right[2] * ((isHeavy ? 0.38 : 0.36) * rDir * recv.base.scale) + axes.back[2] * 0.04,
          ];
          recv.d.poseOverride = "receiveItem";
          recv.d.poseAgeFrames = frame - contF;
          recv.d.handTargetWorld = [
            lerp(midPoint[0], recvHold[0], settleU),
            lerp(midPoint[1], recvHold[1], settleU),
            lerp(midPoint[2], recvHold[2], settleU),
          ];
          recv.d.handWeight = 0.95;
        }
      }
      continue;
    }

    // -------------------------------- 12. AIM CAMERA (swivel security_cam_3d lens + scanning beam toward target!)
    if (ev.action === "aimCamera" && propIdx >= 0) {
      const camP = shot.props[propIdx];
      const camSt = propMap.get(propIdx)!;
      if (frame >= prepF) {
        const u = endF > prepF ? smoothstep((frame - prepF) / (endF - prepF)) : 1;
        const camW = worldOf(axes, camP.x, camP.z, (camP.y ?? 0) / METRE);
        let targetAim = ev.direction === "left" ? -42 : ev.direction === "right" ? 42 : 0;
        if (ev.targetX !== undefined) {
          const destW = worldOf(axes, ev.targetX, ev.targetZ ?? 0.5, (ev.targetY ?? 0) / METRE);
          targetAim = yawDegBetween(camW, destW, camTurnDeg + camP.rotate);
        } else if (triggerIdx >= 0) {
          const tp = shot.props[triggerIdx];
          const tps = propMap.get(triggerIdx);
          const destW = tps?.overrideWorldAt ?? worldOf(axes, tp.x, tp.z, (tp.y ?? 0) / METRE);
          targetAim = yawDegBetween(camW, destW, camTurnDeg + camP.rotate);
        }
        camSt.renderState.aimDeg = lerp(camSt.renderState.aimDeg ?? 0, targetAim, u);
        camSt.renderState.glowColor = "#ef4444";
      }
      continue;
    }
  }

  // Final pass: lock every currently attached prop directly onto its holder's live 3D hand socket
  // AND enforce clampPropClearOfFace so NO prop can ever occlude a character's mouth/eyes!
  for (const [pi, link] of heldByProp.entries()) {
    const holder = liveActor(link.actorId);
    const ps = propMap.get(pi);
    const propSpec = shot.props[pi];
    if (!holder || !ps || !propSpec) continue;
    const rawHand = estimateActorHandWorld(
      axes,
      holder.x,
      holder.z,
      holder.liftPx,
      holder.facing,
      holder.pose,
      holder.base.scale,
      holder.d.handTargetWorld,
      holder.d.handWeight,
      propSpec.type,
    );
    const holderFoot = worldOf(axes, holder.x, holder.z, holder.liftPx / METRE);
    const preferSide = holder.pose === "holdEyeLevel" || holder.pose === "holdUp";
    ps.overrideWorldAt = clampPropClearOfFace(
      rawHand,
      axes,
      holderFoot,
      holder.base.scale,
      holder.facing,
      preferSide,
    );
    ps.renderState.ignoreZeroG = true;
  }

  return { actors: actorMap, props: propMap };
}
