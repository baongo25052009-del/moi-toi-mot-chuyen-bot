// Shared rig math for the knock-pole aim system (E22 v4).
// Pure functions, no React: the renderer (Scene3D/Character), the probe and the
// action checker all use these, so a contact verified here is a contact rendered there.
// Screen coords: x right, y down, degrees clockwise (same as SVG rotate()).
import { poseDefFor, lerpPose, type Pose, type PoseDef } from "../character/poses";
import { clamp, easeOut, hashStr } from "../theme";
import { limbControl, type ArmCurve } from "../character/limb";

export type V2 = [number, number];
export const BUILD_NORMAL = { bw: 86, bh: 112, leg: 132, head: 1.04 };

/** Rotate (x,y) by deg clockwise in screen coords (y down). */
export const rot2 = (x: number, y: number, deg: number): V2 => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};

/**
 * Strike swing (0..1) from a schedule of contact times (seconds, shot-relative).
 * swing = 1 exactly at every contact; 0 at windup start (0.35 s before the first
 * contact), between contacts, and 0.35 s after the last contact. Piecewise cosine
 * phase, so the pole winds up, hits, and retracts once per contact — no fixed
 * 0.7 s period, so "gõ ba tiếng" in 0.74 s gets 3 real peaks.
 * With no contacts, stays at rest. A missing schedule never invents strikes.
 */
export const strikeSwing = (t: number, contacts: number[]): number => {
  if (!Number.isFinite(t) || contacts.some((c) => !Number.isFinite(c) || c < 0)) throw new Error("invalid strike time");
  if (!contacts.length) return 0;
  const cs = [...contacts].sort((a, b) => a - b);
  const WIND = 0.35;
  const phaseAt = (tt: number): number => {
    if (tt <= cs[0]) {
      // windup: phase -PI/2 (swing 0) at c0-WIND .. PI/2 (swing 1) at c0
      const u = clamp((tt - (cs[0] - WIND)) / WIND, 0, 1);
      return -Math.PI / 2 + u * Math.PI;
    }
    for (let k = 0; k < cs.length - 1; k++) {
      if (tt <= cs[k + 1]) {
        const u = (tt - cs[k]) / Math.max(1e-6, cs[k + 1] - cs[k]);
        return Math.PI / 2 + 2 * Math.PI * k + u * 2 * Math.PI;
      }
    }
    const last = cs[cs.length - 1];
    const u = clamp((tt - last) / WIND, 0, 1);
    return Math.PI / 2 + 2 * Math.PI * (cs.length - 1) + u * Math.PI;
  };
  return (Math.sin(phaseAt(t)) + 1) / 2;
};

export type HandOpts = {
  pose: Pose; prevPose?: Pose; poseAge?: number; // frames since the pose changed (7 = fully blended)
  seated?: boolean; prevSeated?: boolean; seatedDrop?: number; // v10: keep seated legs & drop across gesture beats
  t: number; // seconds since shot start
  walking?: number; // 0 = standing
  walkDist?: number; // v15: cumulative horizontal metres travelled — locks foot stride to ground travel (zero foot-sliding!)
  seed?: number; // hashStr(actor id)
  strikeTimes?: number[]; // contact times (s, shot-relative); swing peaks at each
  build?: { bw: number; bh: number; leg: number; head?: number };
  facing?: "left" | "right" | "front"; // only matters for poses whose arm is at chin/face/ear
  handTarget?: V2; // after body tilt, before facing/lying/card transforms
  handWeight?: number; // v15: 0..1 smooth blend into right handTarget
  leftHandTarget?: V2; // v15: optional left-hand IK target in card-local coords
  leftHandWeight?: number; // v15: 0..1 smooth blend into leftHandTarget
  softReach?: boolean; // v15: clamp arm gracefully to anatomical max reach instead of throwing
  talking?: boolean; // v16: subtle living conversational hand gestures while speaking
};

/** Right-hand local coords + body tilt, exactly as Character.tsx draws them.
 * `hand` is the pole base Character uses: rh rotated by tilt about (0, yB),
 * because the arms are drawn inside the tilt group (E22 v4 rig fix). */
export const rightHand = (o: HandOpts): { hand: V2; handRaw: V2; leftRaw: V2; held: V2; head: V2; rightArm: ArmCurve; tilt: number; swing: number } => {
  const b = o.build ?? BUILD_NORMAL;
  const seed = o.seed ?? 0;
  const dropSeat = o.seatedDrop ?? 58;
  const target: PoseDef = poseDefFor(o.pose, !!o.seated, dropSeat);
  const from: PoseDef = o.prevPose ? poseDefFor(o.prevPose, o.prevSeated ?? !!o.seated, dropSeat) : target;
  const pt = easeOut(clamp((o.poseAge ?? 999) / 7));
  const pd = lerpPose(from, target, pt);
  const walking = o.walking ?? (o.pose === "walk" ? 1 : o.pose === "run" ? 1.85 : o.pose === "sprintRace" ? 2.1 : 0);
  const isSprint = walking > 1.35 || (walking > 0.1 && (o.pose === "run" || o.pose === "sprintRace"));
  const strideCycleM = isSprint ? 1.55 : 1.05;
  const phase = o.walkDist !== undefined && walking > 0.05
    ? (o.walkDist / strideCycleM) * Math.PI * 2 + seed * 10
    : o.t * Math.PI * 2 * (isSprint ? 2.4 : 1.65) + seed * 10;
  // v35: true airborne flight bounce on sprint (lifts cleanly during suspension phase instead of tiny flat bob!)
  const bob = walking
    ? isSprint
      ? Math.pow(Math.abs(Math.sin(phase)), 0.78) * 18
      : Math.abs(Math.sin(phase)) * 6
    : 0;
  const breathe = Math.sin(o.t * 2.4 + seed * 6) * 0.012;
  const yB = -b.leg + 8 + pd.drop - bob;
  const yT = yB - b.bh * (1 + breathe);
  const shoulderY = yT + 28;
  const sx = b.bw * 0.44;
  // v35: athletic opposite-phase pumping arms during sprints (+-48px fore-aft + upward forward punch!)
  const swingL = walking ? Math.sin(phase) * (isSprint ? 48 : 26) * Math.min(walking, 1.4) : 0;
  const sprintLiftL = isSprint ? -Math.max(0, Math.sin(phase)) * 22 : 0;
  const sprintLiftR = isSprint && o.pose !== "carryPole" ? -Math.max(0, -Math.sin(phase)) * 22 : 0;
  // The carrying arm must not swing with the gait: a carried pole swings ±24
  // card units across the face every step (E22 v4: s04/s11 the pole crossed
  // the forehead). The free (left) arm keeps swinging; the right arm holds
  // the pole still at the side.
  const swingR = o.pose === "carryPole" ? 0 : -swingL;
  const swing = o.pose === "hammer" ? strikeSwing(o.t, o.strikeTimes ?? []) : 0;
  const gest = o.pose === "talk" ? Math.sin(o.t * 3.8 + seed) * 7 : 0;
  // v23: natural composed conversational hand rhythm (single lead hand accent, zero frantic double-arm waving!)
  const talkActive = !!o.talking && !o.handTarget && (o.pose === "stand" || o.pose === "talk" || o.pose === "sit" || o.pose === "sitLow");
  const talkGestX = talkActive ? Math.sin(o.t * 3.1 + seed * 3) * 7 + (o.pose === "stand" ? 10 : 0) : 0;
  const talkGestY = talkActive ? Math.cos(o.t * 3.8 + seed * 5) * 8 - (o.pose === "stand" ? 14 : 0) : 0;
  const talkLeftY = talkActive ? Math.sin(o.t * 2.4 + seed * 2) * 3.5 : 0;
  const wave = o.pose === "wave" ? Math.sin(o.t * 10) * 14 : 0;
  const rub = o.pose === "rubEyes" ? Math.sin(o.t * 14) * 10 : 0; // B02 R6: eye-rub scrub (smaller than wave)
  const typeJig = o.pose === "type" ? Math.sin(o.t * 30) * 3 : 0;
  // v8 living expressive action loops (zero frozen robot poses!)
  const clapX = o.pose === "clap" ? Math.abs(Math.sin(o.t * 12)) * 22 : 0;
  const cheerY = o.pose === "cheer" ? -Math.abs(Math.sin(o.t * 9.5)) * 22 : 0;
  const eatY = o.pose === "eat" ? Math.sin(o.t * 7) * 16 : 0;
  const cookX = o.pose === "cook" ? Math.cos(o.t * 8) * 14 : 0;
  const cookY = o.pose === "cook" ? Math.sin(o.t * 8) * 9 : 0;
  const writeX = o.pose === "write" ? Math.sin(o.t * 22) * 6 : 0;
  const writeY = o.pose === "write" ? Math.cos(o.t * 17) * 4 : 0;
  const sweepX = o.pose === "sweep" ? Math.sin(o.t * 5.5) * 28 : 0;
  const cryJig = o.pose === "cry" ? Math.sin(o.t * 16) * 4 : 0;
  const laughY = o.pose === "laughBelly" ? Math.sin(o.t * 15) * 6 : 0;
  const countX = o.pose === "countMoney" ? Math.sin(o.t * 18) * 12 : 0;
  const danceY = o.pose === "dance" ? Math.sin(o.t * 7.5) * 26 : 0;
  const danceX = o.pose === "dance" ? Math.cos(o.t * 7.5) * 14 : 0;
  // v10 multi-genre expressive animation loops + live steering
  const shiverX = o.pose === "shiver" ? Math.sin(o.t * 36) * 5.5 : 0;
  const flashX = o.pose === "flashlight" ? Math.sin(o.t * 3.1) * 22 : 0;
  const flashY = o.pose === "flashlight" ? Math.cos(o.t * 2.2) * 14 : 0;
  const inspectX = o.pose === "inspect" ? Math.cos(o.t * 4.5) * 14 : 0;
  const inspectY = o.pose === "inspect" ? Math.sin(o.t * 4.5) * 10 : 0;
  const unlockY = o.pose === "unlock" ? Math.sin(o.t * 14) * 9 : 0;
  const notesX = o.pose === "takeNotes" ? Math.sin(o.t * 20) * 7 : 0;
  const notesY = o.pose === "takeNotes" ? Math.cos(o.t * 16) * 4 : 0;
  const jawJig = o.pose === "jawDrop" ? Math.sin(o.t * 18) * 4 : 0;
  const begY = o.pose === "beg" ? Math.sin(o.t * 8) * 10 : 0;
  const flexY = o.pose === "flex" ? Math.sin(o.t * 7) * 9 : 0;
  const spellX = o.pose === "castSpell" ? Math.cos(o.t * 8.5) * 16 : 0;
  const spellY = o.pose === "castSpell" ? Math.sin(o.t * 8.5) * 14 : 0;
  const levY = o.pose === "levitate" ? Math.sin(o.t * 3.0) * 14 : 0;
  const slashX = o.pose === "swordSlash" ? Math.cos(o.t * 9.5) * 26 : 0;
  const slashY = o.pose === "swordSlash" ? Math.sin(o.t * 9.5) * 32 : 0;
  const summonY = o.pose === "summon" ? Math.sin(o.t * 7.5) * 12 : 0;
  const steerY = o.pose === "drive" ? Math.sin(o.t * 2.8 + seed) * 7 : 0;
  const crawlX = o.pose === "crawl" ? Math.sin(o.t * 7.5) * 16 : 0;
  // v11 What-If expressive animation loops
  const shyX = o.pose === "blushShy" ? Math.sin(o.t * 9) * 5 : 0;
  const hugX = o.pose === "hugSelf" ? Math.sin(o.t * 32) * 5 : 0;
  const barX = o.pose === "barricade" ? Math.sin(o.t * 18) * 6 : 0;
  const fireX = o.pose === "buildFire" ? Math.sin(o.t * 16) * 14 : 0;
  const dropY = o.pose === "dropMoney" ? Math.sin(o.t * 8.5) * 16 : 0;
  const signY = o.pose === "handSign" ? Math.sin(o.t * 4.5) * 8 : 0;
  const pocketY = o.pose === "checkPocket" ? Math.sin(o.t * 10) * 6 : 0;
  // v14 physical action cycles (zero static waving — genuine swimming, climbing, digging, chopping, zero-G drift!)
  const zeroGX = o.pose === "floatZeroG" ? Math.sin(o.t * 2.2 + seed) * 14 : 0;
  const zeroGY = o.pose === "floatZeroG" ? Math.cos(o.t * 1.9 + seed) * 16 : 0;
  const swimX = o.pose === "swim" ? Math.cos(o.t * 6.5) * 24 : 0;
  const swimY = o.pose === "swim" ? Math.sin(o.t * 6.5) * 20 : 0;
  const climbY = o.pose === "climb" ? Math.sin(o.t * 6.0) * 28 : 0;
  const digX = o.pose === "dig" ? Math.sin(o.t * 6.5) * 18 : 0;
  const digY = o.pose === "dig" ? Math.cos(o.t * 6.5) * 22 : 0;
  const chopY = o.pose === "chop" ? Math.sin(o.t * 7.5) * 44 : 0;
  const chopX = o.pose === "chop" ? Math.max(0, Math.sin(o.t * 7.5)) * 22 : 0;
  const flyY = o.pose === "flySuper" ? Math.sin(o.t * 4.5 + seed) * 10 : 0;
  const treadX = o.pose === "treadWater" ? Math.sin(o.t * 7.0) * 18 : 0;
  const treadY = o.pose === "treadWater" ? Math.cos(o.t * 7.0) * 14 : 0;
  const btnX = o.pose === "pressButton" && !o.handTarget ? Math.max(0, Math.sin(o.t * 5.0)) * 18 : 0;
  // v16 expressive action loops (sprintRace pump, brawlFight jab-cross, examineFloor scan)
  const sprintPumpY = o.pose === "sprintRace" ? Math.sin(phase) * 22 : 0;
  const brawlX = o.pose === "brawlFight" ? Math.max(0, Math.sin(o.t * 11.5 + seed * 3)) * 34 : 0;
  const brawlY = o.pose === "brawlFight" ? Math.cos(o.t * 11.5 + seed * 3) * 12 : 0;
  const examX = o.pose === "examineFloor" ? Math.sin(o.t * 3.6 + seed) * 14 : 0;
  // resolveArm, exactly as Character.tsx: an arm "at" chin/face/ear sits on the head, the rest hang from the shoulder
  const look = (o.facing ?? "front") === "front" ? 0 : 1;
  const headR = 56 * (b.head ?? 1), headY = yT - headR * 0.74;
  const arm = (a: (typeof target)["r"], swingV: number, side = 1): V2 => {
    if (a.at === "chin") return [12 + look * 10, headY + headR * 0.82];
    if (a.at === "face") return [look * 10 + 4, headY + 6];
    if (a.at === "ear") return [side * headR * 0.95, headY + 8];
    return [side * (sx + a.out) + swingV, shoulderY + a.dy];
  };
  const toR: V2 = arm(target.r, swingR);
  const fromR: V2 = arm(from.r, 0);
  let hand: V2 = [
    fromR[0] + (toR[0] - fromR[0]) * pt + wave + rub + swing * 70 + clapX + cookX + writeX + sweepX + countX + danceX + shiverX + flashX + inspectX + notesX + spellX + slashX + crawlX + shyX + hugX + barX + fireX + zeroGX + swimX + digX + chopX + treadX + btnX + talkGestX + brawlX + examX,
    fromR[1] + (toR[1] - fromR[1]) * pt + gest - typeJig + swing * 120 + cheerY + eatY + cookY + writeY + cryJig + laughY + danceY + flashY + inspectY + unlockY + notesY + jawJig + begY + flexY + spellY + levY + slashY + summonY + steerY + dropY + signY + pocketY + zeroGY + swimY + climbY + digY + chopY + flyY + treadY + talkGestY - sprintPumpY + sprintLiftR + brawlY,
  ];
  const fromL = arm(from.l, 0, -1), toL = arm(target.l, swingL, -1);
  let leftRaw: V2 = [
    fromL[0] + (toL[0] - fromL[0]) * pt - clapX + sweepX * 0.65 - danceX - shiverX - spellX * 0.8 - crawlX - shyX - hugX + barX - fireX - zeroGX - swimX * 0.85 + digX * 0.6 + chopX * 0.7 - treadX - brawlX * 0.35,
    fromL[1] + (toL[1] - fromL[1]) * pt + typeJig + cheerY - cryJig + laughY - danceY + jawJig + begY + flexY - spellY * 0.8 + levY - steerY - dropY + signY - pocketY - zeroGY - swimY * 0.85 - climbY + digY * 0.7 + chopY * 0.8 - flyY - treadY + talkLeftY + sprintPumpY + sprintLiftL - brawlY * 0.5,
  ];
  const tilt = pd.tilt + (isSprint ? 3.5 + Math.sin(phase * 2) * 2.5 : walking ? 2 : 0)
    + (o.pose === "dance" ? Math.sin(o.t * 7.5) * 6 : 0)
    + (o.pose === "shiver" || o.pose === "hugSelf" ? Math.sin(o.t * 36) * 2.2 : 0)
    + (o.pose === "peek" ? Math.sin(o.t * 2.2) * 4 : 0)
    + (o.pose === "floatZeroG" ? Math.sin(o.t * 1.6 + seed) * 10 : 0)
    + (o.pose === "chop" ? Math.sin(o.t * 7.5) * 14 : 0)
    + (o.pose === "dig" ? Math.sin(o.t * 6.5) * 8 : 0)
    + (o.pose === "brawlFight" ? Math.sin(o.t * 11.5 + seed * 3) * 8 : 0)
    + (talkActive ? Math.sin(o.t * 3.4 + seed) * 2.4 : 0);
  if (o.handTarget) {
    if (!o.handTarget.every(Number.isFinite)) throw new Error("invalid grip target");
    const q = rot2(o.handTarget[0], o.handTarget[1] - yB, -tilt);
    let tx = q[0], ty = q[1] + yB;
    const reach = Math.hypot(tx - sx, ty - shoulderY);
    if (reach > 180) {
      if (!o.softReach) throw new Error("grip target out of arm reach; move actor or prop");
      const k = 176 / reach;
      tx = sx + (tx - sx) * k;
      ty = shoulderY + (ty - shoulderY) * k;
    }
    const hw = clamp(o.handWeight ?? 1, 0, 1);
    hand = [hand[0] + (tx - hand[0]) * hw, hand[1] + (ty - hand[1]) * hw];
  }
  if (o.leftHandTarget) {
    if (!o.leftHandTarget.every(Number.isFinite)) throw new Error("invalid left grip target");
    const q = rot2(o.leftHandTarget[0], o.leftHandTarget[1] - yB, -tilt);
    let tx = q[0], ty = q[1] + yB;
    const reach = Math.hypot(tx + sx, ty - shoulderY);
    if (reach > 180) {
      const k = 176 / reach;
      tx = -sx + (tx + sx) * k;
      ty = shoulderY + (ty - shoulderY) * k;
    }
    const hw = clamp(o.leftHandWeight ?? 1, 0, 1);
    leftRaw = [leftRaw[0] + (tx - leftRaw[0]) * hw, leftRaw[1] + (ty - leftRaw[1]) * hw];
  }
  // the drawn hand: rotated by tilt about (0, yB), like the arms in Character.tsx
  const tr = (tilt * Math.PI) / 180, ct = Math.cos(tr), st = Math.sin(tr);
  const handRaw = hand;
  const handDrawn: V2 = [
    hand[0] * ct - (hand[1] - yB) * st,
    hand[0] * st + (hand[1] - yB) * ct + yB,
  ];
  const heldRaw: V2 = o.pose === "hold" ? [(leftRaw[0] + hand[0]) / 2, (leftRaw[1] + hand[1]) / 2 - 10] : hand;
  const tiltPoint = (q: V2): V2 => [q[0] * ct - (q[1] - yB) * st, q[0] * st + (q[1] - yB) * ct + yB];
  const shoulder: V2 = [sx, shoulderY];
  const rightArm = { start: tiltPoint(shoulder), control: tiltPoint(limbControl(shoulder, handRaw, pd.r.bend, 1)), end: handDrawn };
  return { hand: handDrawn, handRaw, leftRaw, held: tiltPoint(heldRaw), head: tiltPoint([0, headY]), rightArm, tilt, swing };
};

/** Character's outer transforms: facing then the lying card rotation. */
export const characterPoint = (q: V2, pose: Pose, facing: HandOpts["facing"]): V2 => {
  const mirrored: V2 = [(facing === "left" ? -1 : 1) * q[0], q[1]];
  if (pose !== "lie" && pose !== "liePull") return mirrored;
  const lying = rot2(mirrored[0], mirrored[1], -90);
  return [lying[0], lying[1] - 60];
};

/** Knock-pole geometry (Props.tsx: knockpole drawing + HELD scale/dy). */
export const POLE_TIP_LOCAL: V2 = [0, (120 - 362) * 0.85]; // (0, -205.7) rel. hand, before rotation
export const poleTipLocal = (hand: V2, tilt: number, swing: number, mirror = 1): V2 => {
  const rot = (tilt + swing * 50) * mirror;
  const d = rot2(POLE_TIP_LOCAL[0], POLE_TIP_LOCAL[1], rot);
  return [hand[0] + d[0], hand[1] + d[1]];
};

/**
 * Solve the pole rotation (card degrees) that puts the tip on the target, given
 * the hand position in screen px, the target in screen px, the pole's screen
 * length, and the card lean. Returns the angle AND the length factor the pole
 * would need (1 = natural length): a factor far from 1 means the placement is
 * wrong and must be fixed by moving the actor/camera, not by stretching the pole.
 */
export const aimSolve = (handScreen: V2, targetScreen: V2, poleLenScreen: number, leanDeg: number): { angle: number; lenFactor: number; dist: number } => {
  if (![...handScreen, ...targetScreen, poleLenScreen, leanDeg].every(Number.isFinite) || poleLenScreen <= 0) throw new Error("invalid pole geometry");
  const vx = targetScreen[0] - handScreen[0], vy = targetScreen[1] - handScreen[1];
  const dist = Math.hypot(vx, vy) || 1;
  const ux = vx / dist, uy = vy / dist;
  // undo the card lean, then find theta with rot2(0,-1,theta) = (ux,uy): sin=ux, -cos=uy
  const [lx, ly] = rot2(ux, uy, -leanDeg);
  const angle = (Math.atan2(lx, -ly) * 180) / Math.PI;
  return { angle, lenFactor: dist / poleLenScreen, dist };
};

/** Screen point of a card-local point: foot screen + scale * R(lean) * local. */
export const toScreen = (foot: { x: number; y: number; s: number }, leanDeg: number, local: V2): V2 => {
  const d = rot2(local[0], local[1], leanDeg);
  return [foot.x + foot.s * d[0], foot.y + foot.s * d[1]];
};

export const hashSeed = (id: string): number => hashStr(id);

// ---------------------------------------------------------------- per-frame aim
export type AimFrameInput = {
  /** project a world point to screen px */
  project: (p: [number, number, number]) => { x: number; y: number; s: number; depth: number };
  footScreen: { x: number; y: number; s: number };
  leanDeg: number;
  mirror?: number; // 1 = facing front/right, -1 = facing left
  hand: HandOpts; // pose/t/swing inputs for rightHand()
  targetWorld: [number, number, number]; // glass centre, world coords
  glassHalf?: [number, number]; // half-width / half-height of the glass, metres
  surfaceCorners?: [number, number, number][];
  poleScale?: number; // fixed shot-wide tool length; no animated stretching
  contactsSec: number[]; // contact times, seconds from shot start
  frameRel: number; // frame within the shot
  fps?: number;
};
export type AimFrame = {
  weight: number; // 0 = natural pole, 1 = fully aimed (at a contact frame)
  handScreen: V2;
  tipNatural: V2; // pole tip with the natural swing angle/length
  tipCorrected: V2; // pole tip with the aim correction applied
  glassScreen: V2;
  glassRect: [number, number, number, number]; // x0,y0,x1,y1 px
  glassPolygon: V2[];
  targetDepth: number;
  naturalRot: number;
  correctedRot: number;
  lenFactor: number; // pole length the target needs / natural pole length
  lenCorrected: number; // fixed shot-wide poleScale; never animated to fake contact
  dist: number; // hand -> glass, px
};

/**
 * One frame of pole aim, computed from the real camera view: hand position from
 * the rig, glass position from the projector, corrected pole angle/length.
 * Scene3D renders from this; the action checker verifies with this. Same code,
 * same answer — a contact that passes here is a contact in the render.
 */
export const aimForFrame = (o: AimFrameInput): AimFrame => {
  const fps = o.fps ?? 30;
  const mirror = o.mirror ?? 1;
  const poleScale = o.poleScale ?? 1;
  if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(o.frameRel) || !Number.isFinite(poleScale) || poleScale <= 0) throw new Error("invalid aim clock or pole scale");
  const { hand, tilt, swing } = rightHand(o.hand);
  const handLocal: V2 = [mirror * hand[0], hand[1]];
  const handScreen = toScreen(o.footScreen, o.leanDeg, handLocal);
  const naturalRot = (tilt + swing * 50) * mirror;
  const poleLenScreen = Math.hypot(POLE_TIP_LOCAL[0], POLE_TIP_LOCAL[1]) * o.footScreen.s * poleScale;
  const naturalDelta = rot2(POLE_TIP_LOCAL[0], POLE_TIP_LOCAL[1] * poleScale, naturalRot);
  const tipNaturalLocal: V2 = [handLocal[0] + naturalDelta[0], handLocal[1] + naturalDelta[1]];
  const tipNatural = toScreen(o.footScreen, o.leanDeg, tipNaturalLocal);
  const g = o.project(o.targetWorld);
  const glassScreen: V2 = [g.x, g.y];
  const [hw, hh] = o.glassHalf ?? [0.65, 0.7];
  const corners = o.surfaceCorners ?? [
    [o.targetWorld[0] - hw, o.targetWorld[1] - hh, o.targetWorld[2]], [o.targetWorld[0] + hw, o.targetWorld[1] - hh, o.targetWorld[2]],
    [o.targetWorld[0] + hw, o.targetWorld[1] + hh, o.targetWorld[2]], [o.targetWorld[0] - hw, o.targetWorld[1] + hh, o.targetWorld[2]],
  ];
  const projected = corners.map((p) => o.project(p as [number, number, number]));
  const glassPolygon: V2[] = projected.map((p) => [p.x, p.y]);
  const glassRect: [number, number, number, number] = [Math.min(...projected.map((p) => p.x)), Math.min(...projected.map((p) => p.y)), Math.max(...projected.map((p) => p.x)), Math.max(...projected.map((p) => p.y))];
  const aim = aimSolve(handScreen, glassScreen, poleLenScreen, o.leanDeg);
  // weight: 1 at a contact frame, cosine falloff to 0 ten frames away
  let weight = 0;
  for (const c of o.contactsSec) {
    const d = Math.abs(o.frameRel - c * fps);
    // Each strike retracts between adjacent contacts. A fixed 10-frame radius
    // merged dense knocks into one continuous touch.
    const gaps = o.contactsSec.filter((x) => x !== c).map((x) => Math.abs(x - c) * fps / 2);
    const radius = Math.min(fps / 3, ...gaps);
    if (radius > 0 && d < radius) weight = Math.max(weight, 0.5 * (1 + Math.cos((Math.PI * d) / radius)));
  }
  const correctedRot = naturalRot + angleDelta(naturalRot, aim.angle) * weight;
  const lenCorrected = poleScale;
  const tipCorrLocal: V2 = [
    handLocal[0] + rot2(0, POLE_TIP_LOCAL[1] * lenCorrected, correctedRot)[0],
    handLocal[1] + rot2(0, POLE_TIP_LOCAL[1] * lenCorrected, correctedRot)[1],
  ];
  const tipCorrected = toScreen(o.footScreen, o.leanDeg, tipCorrLocal);
  return { weight, handScreen, tipNatural, tipCorrected, glassScreen, glassRect, glassPolygon, targetDepth: Math.min(g.depth, ...projected.map((p) => p.depth)), naturalRot, correctedRot, lenFactor: aim.lenFactor, lenCorrected, dist: aim.dist };
};

export const angleDelta = (from: number, to: number): number => ((to - from + 540) % 360 + 360) % 360 - 180;
