import type { Actor, ResolvedShot } from "../schema";
import { LOCOMOTION_BREAK_POSES, SEATED_POSES, STANDING_BREAK_POSES, type Pose } from "../character/poses";
import type { Expression } from "../character/faces";
import { FPS, W, clamp, ease, easeOut, easeOutBack, hashStr, lerp } from "../theme";
import { actorMoveAt, propMoveAt3D } from "./propMoves";
type Env = { horizon: number };

// ---------------------------------------------------------------- floor mapping
export const stageOf = (env: Pick<Env, "horizon">) => {
  const hz = Math.min(env.horizon, 1250);
  return {
    y: (z: number) => hz + 40 + z * 620,
    s: (z: number) => 0.75 + z * 1.0,
  };
};

const STAGE_W_M = 4.2; // must stay in sync with stage.ts STAGE_W
const STAGE_D_M = 3.0; // must stay in sync with stage.ts STAGE_D

export type ActorState = {
  a: Actor;
  pose: Pose; prevPose?: Pose; poseAge: number;
  seated: boolean; prevSeated?: boolean; seatedDrop: number;
  expression: Expression; exprAge: number;
  holding?: string; // resolved: the actor's starting prop, changed by beats with holding/dropHolding (E22 v4)
  x: number; y: number; zPos: number; s: number; opacity: number; walking: number; facing: "left" | "right" | "front";
  walkDistMetres: number; // v35: cumulative ground distance travelled in metres (locks stride to floor — zero stomping in place!)
  speedMps: number; // v35: instantaneous ground speed in m/s
  yOff: number; sMul: number; rotateDeg: number; // entrance + 3D vertical/rotation choreography
  silhouette?: number; // v52: 0 = lit normal, 1 = eerie dark backlit silhouette
};

/** Cumulative horizontal metres travelled along sparse ActorMove[] keyframes up to time t. */
const movesGroundDistAt = (
  moves: NonNullable<Actor["moves"]>,
  base: { x: number; y: number; z: number; rotate: number; facing: "left" | "right" | "front" },
  t: number,
): { distM: number; speedMps: number } => {
  const ms = moves.map((m) => ({ ...m, at: typeof m.at === "number" ? m.at : 0 })).sort((a, b) => a.at - b.at);
  let curX = base.x, curZ = base.z;
  const pts = ms.map((m) => {
    curX = m.x ?? curX;
    curZ = m.z ?? curZ;
    return { at: m.at, x: curX, z: curZ };
  });
  if (pts.length < 2 || t <= pts[0].at) return { distM: 0, speedMps: 0 };
  let distM = 0;
  let speedMps = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const segM = Math.hypot((b.x - a.x) * STAGE_W_M, (b.z - a.z) * STAGE_D_M);
    if (t >= b.at) {
      distM += segM;
      continue;
    }
    const dt = Math.max(1e-6, b.at - a.at);
    const rawU = clamp((t - a.at) / dt, 0, 1);
    const u = rawU * rawU * (3 - 2 * rawU);
    const duDt = (6 * rawU * (1 - rawU)) / dt;
    distM += segM * u;
    speedMps = segM * duDt;
    break;
  }
  return { distM, speedMps };
};


export const resolveActors = (shot: ResolvedShot, env: Pick<Env, "horizon">, frame: number, durFrames: number, fps = FPS): ActorState[] => {
  const st = stageOf(env);
  const t = frame / fps;
  return shot.actors.map((a, idx) => {
    let pose: Pose = a.pose, prevPose: Pose | undefined, poseAge = 999;
    let seated = a.seated === true || (a.seated !== false && SEATED_POSES.has(a.pose));
    let prevSeated: boolean | undefined;
    let seatedDrop = a.pose === "sitLow" ? 105 : 58;
    let expression: Expression = a.expression, exprAge = 999;
    let holding = a.holding;
    let silhouette = a.silhouette ?? 0;
    for (const b of shot.beatsResolved) {
      const target = b.actor ?? shot.actors[0]?.id;
      if (target !== a.id || b.frame > frame) continue;
      if (b.pose && b.pose !== pose) {
        prevPose = pose;
        prevSeated = seated;
        pose = b.pose;
        poseAge = frame - b.frame;
        if (SEATED_POSES.has(b.pose)) {
          seated = true;
          seatedDrop = b.pose === "sitLow" ? 105 : 58;
        } else if (a.seated === true ? LOCOMOTION_BREAK_POSES.has(b.pose) : STANDING_BREAK_POSES.has(b.pose)) {
          seated = false;
        }
      }
      if (b.expression && b.expression !== expression) { expression = b.expression; exprAge = frame - b.frame; }
      if (b.holding) holding = b.holding;
      if (b.dropHolding) holding = undefined;
      if (b.silhouette !== undefined) {
        silhouette = lerp(silhouette, b.silhouette, easeOut(clamp((frame - b.frame) / 10)));
      }
    }
    // horizontal / 3D trajectory motion
    let x = a.x;
    let zPos = a.z;
    let walking = 0;
    let walkDistMetres = 0;
    let speedMps = 0;
    let facing = a.facing;
    let opacity = 1;
    let yOff = 0;
    let sMul = 1;
    let rotateDeg = a.rotate ?? 0;

    const enterF = 16, exitF = 16;
    const delayF = (a.moveDelay ?? 0) * fps; // seconds -> frames; the walk starts here, not at frame 0
    if (a.moves && a.moves.length > 0) {
      const mv = actorMoveAt(a.moves, { x: a.x, y: 0, z: a.z, rotate: a.rotate ?? 0, facing: a.facing }, t);
      const gd = movesGroundDistAt(a.moves, { x: a.x, y: 0, z: a.z, rotate: a.rotate ?? 0, facing: a.facing }, t);
      x = mv.x;
      zPos = clamp(mv.z, 0, 1);
      yOff -= mv.y; // positive mv.y lifts upward above floor
      sMul *= mv.scaleMul;
      rotateDeg = mv.rot;
      facing = mv.facing;
      const airborne = mv.y > 18 || a.float || pose === "floatZeroG" || pose === "swim" || pose === "flySuper" || pose === "treadWater" || pose === "fall" || pose === "levitate" || seated;
      if (!airborne) {
        walkDistMetres += gd.distM;
        speedMps = gd.speedMps;
        if (mv.moving && speedMps > 0.06) {
          walking = speedMps >= 2.1 || Math.abs(mv.dxPerSec) > 0.45 ? clamp(1.55 + (speedMps - 2.0) * 0.18, 1.55, 2.3) : 1;
        }
      }
    } else if (a.moveTo !== undefined) {
      // moveDelay (E22 v4): the walk starts this many seconds into the shot, not at frame 0
      const spanF = Math.max(1, durFrames - delayF);
      const q = clamp((frame - delayF) / spanF);
      // v35: brisk constant-cruise sprint curve for long running chases (smooth 12% ramp at start/end so runner doesn't crawl in place!)
      const isSprintMove = (pose === "run" || pose === "sprintRace") && Math.abs(a.moveTo - a.x) >= 0.45;
      let progress: number;
      let dpDq: number;
      if (isSprintMove) {
        const ramp = 0.12;
        if (q <= 0) { progress = 0; dpDq = 0; }
        else if (q >= 1) { progress = 1; dpDq = 0; }
        else if (q < ramp) {
          const u = q / ramp;
          progress = (0.5 * u * u * ramp) / (1 - ramp);
          dpDq = u / (1 - ramp);
        } else if (q > 1 - ramp) {
          const u = (1 - q) / ramp;
          progress = 1 - (0.5 * u * u * ramp) / (1 - ramp);
          dpDq = u / (1 - ramp);
        } else {
          progress = (q - 0.5 * ramp) / (1 - ramp);
          dpDq = 1 / (1 - ramp);
        }
      } else {
        progress = ease(q);
        dpDq = q > 0 && q < 1 ? 6 * q * (1 - q) : 0;
      }
      x = lerp(a.x, a.moveTo, progress);
      const totalM = Math.abs(a.moveTo - a.x) * STAGE_W_M;
      walkDistMetres += totalM * progress;
      speedMps = frame >= delayF && q < 0.99 ? (totalM * dpDq) / (spanF / fps) : 0;
      const movingNow = Math.abs(a.moveTo - a.x) > 0.02 && frame >= delayF && q < 0.98;
      if (movingNow) {
        walking = isSprintMove || speedMps >= 2.2 ? clamp(1.6 + (speedMps - 2.0) * 0.18, 1.6, 2.3) : 1;
        facing = a.moveTo > a.x ? "right" : "left";
      }
    }
    // Lockstep ride along an animated prop (e.g. sitting inside a moving car/boat/rocket)
    if (a.rideProp !== undefined && shot.props[a.rideProp]) {
      const rp = shot.props[a.rideProp];
      const pmv = propMoveAt3D(rp.moves, t);
      x += pmv.dx;
      zPos = clamp(zPos + pmv.dz, 0, 1);
      yOff -= pmv.dy;
      rotateDeg += pmv.rot;
    }
    if (a.float) {
      const seed = hashStr(a.id);
      yOff -= 32 + Math.sin(t * 2.1 + seed * 6) * 22;
      rotateDeg += Math.sin(t * 1.4 + seed * 5) * 9;
    }
    if (a.enter === "left" || a.enter === "right") {
      const q = clamp(frame / enterF);
      const from = a.enter === "left" ? -0.35 : 1.35;
      const targetEnterX = x;
      x = lerp(from, targetEnterX, easeOut(q));
      walkDistMetres += Math.abs(targetEnterX - from) * STAGE_W_M * easeOut(q);
      if (q < 1) { walking = Math.max(walking, 1.4); facing = a.enter === "left" ? "right" : "left"; }
    } else if (a.enter === "pop") sMul *= easeOutBack(clamp(frame / 10));
    else if (a.enter === "drop") {
      const q = clamp(frame / 12);
      yOff -= (1 - q * q) * 900;
      if (q >= 1) sMul *= 1 + 0.08 * Math.sin(clamp((frame - 12) / 8) * Math.PI) * -1;
    } else if (a.enter === "fade") opacity = clamp(frame / 10);
    const exitStart = durFrames - exitF;
    if (a.exit !== "none" && frame > exitStart) {
      const q = clamp((frame - exitStart) / exitF);
      if (a.exit === "fade") opacity *= 1 - q;
      else {
        const destX = a.exit === "left" ? -0.4 : 1.4;
        walkDistMetres += Math.abs(destX - x) * STAGE_W_M * (q * q);
        x = lerp(x, destX, q * q);
        walking = Math.max(walking, 1.6);
        facing = a.exit;
      }
    }
    // A beat can start or stop an in-place gait. An explicit moveTo owns its
    // movement window: the actor must not keep stepping after reaching it.
    if (pose === "walk" || pose === "run" || pose === "sprintRace") {
      const gait = pose === "sprintRace" ? 2.1 : pose === "run" ? 1.85 : 1;
      if (a.moveTo === undefined && !(a.moves && a.moves.length) && frame >= delayF) walking = Math.max(walking, gait);
      else if (walking > 0) walking = Math.max(walking, gait);
    }
    if (walking > 0.1) seated = false;
    const s = st.s(zPos) * a.scale * Math.max(0.01, sMul);
    if (a.lift) yOff -= a.lift * s; // B03 R4: lying on a bed — raise the whole figure onto the mattress
    if (a.flip) rotateDeg += t * 400;
    return {
      a, pose: walking && pose === "stand" ? (walking > 1.4 ? "run" : "walk") : pose, prevPose, poseAge, seated, prevSeated, seatedDrop,
      expression, exprAge, holding,
      x: x * W, y: st.y(zPos) + yOff, zPos, s, opacity, walking, facing,
      walkDistMetres, speedMps,
      yOff, sMul: Math.max(0.01, sMul), rotateDeg,
      silhouette,
      _i: idx,
    } as ActorState;
  });
};

