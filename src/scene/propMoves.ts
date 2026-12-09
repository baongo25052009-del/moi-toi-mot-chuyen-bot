// Keyframed prop & actor motion: pure function of shot-relative seconds; no wall clock, no accumulation.
export type PropMove = { at: number | string; x?: number; y?: number; z?: number; scale?: number; rotate?: number; opacity?: number };
export type PropMoveAt = { dx: number; dy: number; scaleMul: number; rot: number };
export type PropMoveAt3D = PropMoveAt & { dz: number; opacity: number };

export const propMoveAt = (moves: PropMove[] | undefined, t: number): PropMoveAt => {
  const r = propMoveAt3D(moves, t);
  return { dx: r.dx, dy: r.dy, scaleMul: r.scaleMul, rot: r.rot };
};

export const propMoveAt3D = (moves: PropMove[] | undefined, t: number): PropMoveAt3D => {
  const none: PropMoveAt3D = { dx: 0, dy: 0, dz: 0, scaleMul: 1, rot: 0, opacity: 1 };
  if (!Number.isFinite(t)) throw new Error("prop motion time must be finite");
  if (!moves || !moves.length) return none;
  const ms = moves.map((m) => ({ ...m, at: typeof m.at === "number" ? m.at : 0 })).sort((a, b) => a.at - b.at);
  let state = none;
  const states = ms.map((m, i) => {
    for (const [key, value] of Object.entries(m)) {
      if (value !== undefined && !Number.isFinite(value)) throw new Error(`prop key ${i}: ${key} must be finite`);
    }
    if (m.at < 0 || (i > 0 && m.at === ms[i - 1].at)) throw new Error("prop key times must be unique and non-negative");
    if (m.scale !== undefined && m.scale <= 0) throw new Error("prop scale must be positive");
    state = {
      dx: m.x ?? state.dx,
      dy: m.y ?? state.dy,
      dz: m.z ?? state.dz,
      scaleMul: m.scale ?? state.scaleMul,
      rot: m.rotate ?? state.rot,
      opacity: m.opacity ?? state.opacity,
    };
    return state;
  });
  if (t <= ms[0].at) return states[0];
  if (t >= ms[ms.length - 1].at) return states[states.length - 1];
  for (let i = 0; i < ms.length - 1; i++) {
    const a = ms[i], b = ms[i + 1];
    if (t < a.at || t > b.at) continue;
    const u = (t - a.at) / Math.max(1e-6, b.at - a.at);
    const sa = states[i], sb = states[i + 1];
    return {
      dx: sa.dx + (sb.dx - sa.dx) * u,
      dy: sa.dy + (sb.dy - sa.dy) * u,
      dz: sa.dz + (sb.dz - sa.dz) * u,
      scaleMul: sa.scaleMul + (sb.scaleMul - sa.scaleMul) * u,
      rot: sa.rot + (sb.rot - sa.rot) * u,
      opacity: sa.opacity + (sb.opacity - sa.opacity) * u,
    };
  }
  return none;
};

export type ActorMove = {
  at: number | string;
  x?: number;
  y?: number;
  z?: number;
  scale?: number;
  rotate?: number;
  facing?: "left" | "right" | "front";
};

export type ActorMoveAt = {
  x: number;
  y: number;
  z: number;
  scaleMul: number;
  rot: number;
  facing: "left" | "right" | "front";
  moving: boolean;
  dxPerSec: number;
};

/** Full 3D sparse-keyframe trajectory for actors (jump, float in zero-G, swim, climb, walk in depth, tumble). */
export const actorMoveAt = (
  moves: ActorMove[] | undefined,
  base: { x: number; y: number; z: number; rotate: number; facing: "left" | "right" | "front" },
  t: number,
): ActorMoveAt => {
  const rest: ActorMoveAt = { x: base.x, y: base.y, z: base.z, scaleMul: 1, rot: base.rotate, facing: base.facing, moving: false, dxPerSec: 0 };
  if (!moves || !moves.length) return rest;
  const ms = moves.map((m) => ({ ...m, at: typeof m.at === "number" ? m.at : 0 })).sort((a, b) => a.at - b.at);
  let cur = { x: base.x, y: base.y, z: base.z, scaleMul: 1, rot: base.rotate, facing: base.facing };
  const states = ms.map((m, i) => {
    if (m.at < 0 || (i > 0 && m.at === ms[i - 1].at)) throw new Error("actor key times must be unique and non-negative");
    cur = {
      x: m.x ?? cur.x,
      y: m.y ?? cur.y,
      z: m.z ?? cur.z,
      scaleMul: m.scale ?? cur.scaleMul,
      rot: m.rotate ?? cur.rot,
      facing: m.facing ?? cur.facing,
    };
    return cur;
  });
  if (t <= ms[0].at) return { ...states[0], moving: false, dxPerSec: 0 };
  if (t >= ms[ms.length - 1].at) return { ...states[states.length - 1], moving: false, dxPerSec: 0 };
  for (let i = 0; i < ms.length - 1; i++) {
    const a = ms[i], b = ms[i + 1];
    if (t < a.at || t > b.at) continue;
    const dt = Math.max(1e-6, b.at - a.at);
    const rawU = (t - a.at) / dt;
    // Smoothstep easing for natural acceleration/deceleration
    const u = rawU * rawU * (3 - 2 * rawU);
    const sa = states[i], sb = states[i + 1];
    const distXZ = Math.hypot(sb.x - sa.x, sb.z - sa.z);
    const dxPerSec = (sb.x - sa.x) / dt;
    const autoFace: "left" | "right" | "front" =
      ms[i + 1].facing ?? (Math.abs(sb.x - sa.x) > 0.025 ? (sb.x > sa.x ? "right" : "left") : sa.facing);
    return {
      x: sa.x + (sb.x - sa.x) * u,
      y: sa.y + (sb.y - sa.y) * u,
      z: sa.z + (sb.z - sa.z) * u,
      scaleMul: sa.scaleMul + (sb.scaleMul - sa.scaleMul) * u,
      rot: sa.rot + (sb.rot - sa.rot) * u,
      facing: autoFace,
      moving: distXZ > 0.02,
      dxPerSec,
    };
  }
  return rest;
};
