import React from "react";
import { INK, clamp, easeOut, hashStr, hitCurve, lerp, mix, shade } from "../theme";
import { FONT } from "../font";
import type { Character as CharDef } from "../schema";
import { Face, type Expression, type FaceOverride } from "./faces";
import { HairShape, HatShape, Star } from "./headwear";
import { poseDefFor, lerpPose, type ArmT, type LegT, type Pose, type PoseDef } from "./poses";
import { strikeSwing, rightHand } from "../location3d/aim";
import { CONTACT_HAND } from "./contactGeometry";
import { curvePath, jointedLimbPath, limbControl, limbPath, solveJoint2Bone, type ArmCurve } from "./limb";

type Vec = [number, number];
export type HandShape2D = "relaxed" | "open" | "grip" | "splay" | "rim" | "point";

/** A visible grip over the cloth edge; the arm underneath still uses the same
 * constrained wrist. Scenery in the near layer may still occlude this hand. */
export const ContactHand: React.FC<{ ch: CharDef }> = ({ ch }) => <g>
  <path d={CONTACT_HAND.palm} fill={ch.skin} stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
  <path d={CONTACT_HAND.creases} fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
  <path d={CONTACT_HAND.cuff} fill={ch.color} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
</g>;

/** Repaint the same constrained arm above the cloth, so the hand cannot float
 * alone while its connecting forearm is hidden behind the blanket. */
export const ContactArm: React.FC<{ curve: ArmCurve; scale: number }> = ({ curve, scale }) =>
  <path d={curvePath(curve)} stroke={INK} strokeWidth={9 * scale} fill="none" strokeLinecap="round" />;

import { BUILD } from "./build";
export { BUILD } from "./build";

export type CharacterProps = {
  ch: CharDef;
  id: string;
  pose: Pose;
  prevPose?: Pose;
  poseT?: number; // 0..1 blend progress from prevPose to pose
  seated?: boolean;
  prevSeated?: boolean;
  seatedDrop?: number;
  expression: Expression;
  exprAge?: number; // frames since expression changed (for a little pop)
  facing: "left" | "right" | "front";
  talking: boolean;
  t: number; // seconds since shot start
  frame: number;
  walking?: number; // walk speed multiplier (0 = standing)
  walkDist?: number; // v15: cumulative horizontal metres travelled — locks stride phase to ground distance (zero foot-sliding!)
  held?: React.ReactNode;
  bibNumber?: string; // v36: marathon race bib pinned straight onto the character's chest
  strikeTimes?: number[]; // contact times (s, shot-relative): the hammer swing peaks at each one (E22 v4). Empty = no unscheduled strikes.
  heldAngle?: number; // absolute rotate() for the held prop (E22 v4 aim override); undefined = natural (tilt + swing*50)
  handTarget?: Vec;
  handWeight?: number;
  leftHandTarget?: Vec;
  leftHandWeight?: number;
  softReach?: boolean;
  light?: { side: number; color: string; strength: number }; // rim light
  // Pure-code direct acting & physics overrides (used by high-craft action choreography!)
  customLegs?: {
    lf: Vec;
    rf: Vec;
    kneeBendL?: number;
    kneeBendR?: number;
    shoeAngleL?: number;
    shoeAngleR?: number;
  };
  customArms?: {
    lh?: Vec;
    rh?: Vec;
    elbowBendL?: number;
    elbowBendR?: number;
    handShapeL?: HandShape2D;
    handShapeR?: HandShape2D;
  };
  bodyTiltOverride?: number;
  headTiltOverride?: number;
  bodyDropOverride?: number;
  squashY?: number;
  flailWeight?: number;
  glassesTilt?: number;
  hoodieStretchTarget?: Vec;
  hoodieStretchAmt?: number;
  faceOverride?: FaceOverride;
  hairFlatten?: number;
  earTilt?: number;
};

const UPWARD_POP_POSES = new Set([
  "shockJump", "cheer", "armsUp", "jawDrop", "pointUp", "accuse", "punch", "kick", "wave", "hero", "holdUp", "levitate", "flySuper",
]);
const WEIGHTY_SQUASH_POSES = new Set([
  "collapse", "cower", "crouchPick", "examineFloor", "sit", "sitLow", "facepalm", "slapForehead", "dodge", "bow",
]);
const INTENSE_POP_EXPRS = new Set(["shocked", "mindBlown", "terrified", "furious", "laugh", "starstruck"]);
const TURTLE_RECOIL_POSES = new Set(["shockJump", "jawDrop", "cower", "dodge", "shiver"]);
const TURTLE_RECOIL_EXPRS = new Set(["shocked", "terrified", "scared", "mindBlown"]);

function proceduralSquashY(pose: Pose, poseT: number | undefined, expression: Expression, exprAge: number | undefined, walking: number, walkPhase: number): number {
  let sq = 1;
  const pt = poseT ?? 1;
  if (pt >= 0 && pt < 1.6) {
    // v29 Disney anticipation dip (first 25%) -> crisp stretch/squash overshoot -> elastic settle
    const u = clamp(pt / 1.6);
    const antic = u < 0.22 ? -Math.sin((u / 0.22) * Math.PI) * 0.45 : 0;
    const wave = Math.sin(u * Math.PI * 1.15) * Math.exp(-u * 1.35) + antic;
    if (UPWARD_POP_POSES.has(pose)) sq *= 1 + 0.115 * wave;
    else if (WEIGHTY_SQUASH_POSES.has(pose)) sq *= 1 - 0.095 * wave;
    else sq *= 1 + 0.042 * wave;
  }
  if (exprAge !== undefined && exprAge >= 0 && exprAge < 11 && INTENSE_POP_EXPRS.has(expression)) {
    const eu = exprAge / 11;
    sq *= 1 + 0.052 * Math.sin(eu * Math.PI) * Math.exp(-eu * 0.8);
  }
  if (walking > 0.1) {
    sq *= 1 + Math.sin(walkPhase * 2) * (walking > 1.2 ? 0.036 : 0.020);
  }
  return clamp(sq, 0.84, 1.18);
}

/** v57 Iconic Claude / Ricks-Clips tapered bell-coat bean torso (slim shoulders, graceful rounded hem!) */
const bodyPath = (w: number, yT: number, yB: number, flare = 0) => {
  const h = yB - yT;
  const sw = w * 0.41;
  const cw = w * (0.48 + flare * 0.35);
  const ww = w * (0.52 + flare * 0.65);
  return `M 0 ${yT}
    C ${sw * 0.72} ${yT} ${sw} ${yT + h * 0.14} ${sw} ${yT + h * 0.32}
    C ${cw} ${yT + h * 0.60} ${ww} ${yT + h * 0.80} ${ww} ${yB - h * 0.08}
    C ${ww} ${yB + 6} ${ww * 0.54} ${yB + 10} 0 ${yB + 10}
    C ${-ww * 0.54} ${yB + 10} ${-ww} ${yB + 6} ${-ww} ${yB - h * 0.08}
    C ${-ww} ${yT + h * 0.80} ${-cw} ${yT + h * 0.60} ${-sw} ${yT + h * 0.32}
    C ${-sw} ${yT + h * 0.14} ${-sw * 0.72} ${yT} 0 ${yT} Z`;
};

/** v57 Iconic Claude / v55 superellipse cream bean head (gently tapered crown, soft plump cheeks!) */
const headContourPath = (_look: number): string =>
  `M 0 -55
    C 33 -55 56 -34 57 -2
    C 58 33 37 54 0 54
    C -37 54 -58 33 -57 -2
    C -56 -34 -33 -55 0 -55 Z`;

/** Pure-Code Faceted Geometric Terracotta-and-Moss Stone-Golem Mascot (Nút — ZERO round balls!). */
const CreatureCharacter: React.FC<CharacterProps> = (p) => {
  const { ch, t, frame } = p;
  const seed = hashStr(p.id);
  const mirror = p.facing === "left" ? -1 : 1;
  const look = p.facing === "front" ? 0 : 1;
  const baseTerra = ch.color || "#c86d4c";
  const moss = ch.accentColor || "#8fa884";
  const terraHi = shade(baseTerra, 0.22);
  const terraLo = shade(baseTerra, -0.24);
  const mossHi = shade(moss, 0.18);
  const mossLo = shade(moss, -0.22);
  const walking = p.walking ?? (p.pose === "walk" ? 1 : p.pose === "run" || p.pose === "sprintRace" ? 1.8 : 0);
  const walkPhase = p.walkDist !== undefined && walking > 0.05
    ? (p.walkDist / 0.72) * Math.PI * 2 + seed * 10
    : t * Math.PI * 2 * (walking > 1.2 ? 3.0 : 2.1) + seed * 10;
  const blink = p.faceOverride?.blink ?? ((frame + Math.floor(seed * 170)) % 108 < 4);
  const hopBob = walking > 0.05
    ? -Math.abs(Math.sin(walkPhase)) * (walking > 1.2 ? 15 : 9)
    : p.pose === "cheer" || p.pose === "shockJump"
      ? -Math.abs(Math.sin(t * 9.5)) * 16
      : p.pose === "dance"
        ? -Math.abs(Math.sin(t * 7.5)) * 11
        : Math.sin(t * 2.6 + seed * 5) * 3;
  const bob = hopBob;
  const autoSq = proceduralSquashY(p.pose, p.poseT, p.expression, p.exprAge, walking, walkPhase);
  const sqY = p.squashY !== undefined ? p.squashY : autoSq;
  const sqX = 1 / Math.sqrt(Math.max(0.75, sqY));
  const flail = clamp(p.flailWeight ?? 0);

  // Emotion-reactive crystal ears & brass lug-nut tail
  const exprEarBias =
    p.expression === "shocked" || p.expression === "surprised" || p.expression === "mindBlown" || p.expression === "starstruck"
      ? -12
      : p.expression === "sad" || p.expression === "scared" || p.expression === "worried" || p.expression === "terrified"
        ? 16
        : p.expression === "angry" || p.expression === "furious"
          ? 20
          : 0;
  const earT = p.earTilt ?? (exprEarBias + Math.sin(t * (walking > 0.1 ? 8 : 2.4)) * (walking > 0.1 ? 7 : 4));
  const happyTail = p.faceOverride?.innocent || p.expression === "happy" || p.expression === "grin" || p.expression === "laugh" || p.expression === "starstruck";
  const tailWag = Math.sin(t * (happyTail ? 14 : flail > 0.2 ? 18 : 4.5)) * (happyTail ? 18 : flail > 0.2 ? 22 : 6);
  const talkVal = p.talking
    ? clamp(0.5 + 0.45 * Math.sin(t * 2 * Math.PI * 6.8 + seed * 5) + 0.2 * Math.sin(t * 27))
    : 0;
  const bodyTilt = p.bodyTiltOverride ?? (
    walking > 0.1
      ? Math.sin(walkPhase) * (walking > 1.2 ? 8 : 5)
      : p.pose === "dodge" || p.pose === "fall"
        ? -14
        : p.pose === "sneak" || p.pose === "inspect"
          ? 9
          : Math.sin(t * 1.9 + seed * 4) * 1.6
  );

  // Articulated chunky stone paws (pose-driven + RulePhysics flail + exact world-projected IK targets!)
  const lSh: Vec = [-58, -104 + bob];
  const rSh: Vec = [58, -104 + bob];
  const swingPaw = walking > 0.05 ? Math.sin(walkPhase) * 20 : 0;
  let defaultLh: Vec = [-74 - swingPaw * 0.4, -56 + bob - Math.max(0, swingPaw) * 0.7];
  let defaultRh: Vec = [74 + swingPaw * 0.4, -56 + bob - Math.max(0, -swingPaw) * 0.7];
  if (p.pose === "shockJump" || p.pose === "armsUp" || p.pose === "cheer" || p.pose === "fall") {
    const waveY = Math.sin(t * 12 + seed) * 12;
    defaultLh = [-84, -158 + bob + waveY];
    defaultRh = [84, -158 + bob - waveY];
  } else if (p.pose === "point" || p.pose === "pointUp" || p.pose === "accuse") {
    defaultLh = [-72, -62 + bob];
    defaultRh = [96, p.pose === "pointUp" ? -162 + bob : -112 + bob];
  } else if (p.pose === "facepalm" || p.pose === "slapForehead" || p.pose === "cower") {
    defaultLh = [-34, -138 + bob];
    defaultRh = [34, -138 + bob];
  } else if (p.pose === "dance" || p.pose === "laughBelly") {
    defaultLh = [-78, -108 + bob + Math.sin(t * 10) * 22];
    defaultRh = [78, -108 + bob - Math.sin(t * 10) * 22];
  } else if (p.pose === "talk" || p.talking) {
    defaultRh = [82, -96 + bob + Math.sin(t * 8 + seed) * 12];
  }
  if (flail > 0.05) {
    const fAmt = Math.min(0.55, flail);
    const fWave = Math.sin(t * 7.8 + seed * 4) * 12 * fAmt;
    defaultLh = [lerp(defaultLh[0], -84, fAmt), lerp(defaultLh[1], -108 + bob + fWave, fAmt)];
    defaultRh = [lerp(defaultRh[0], 84, fAmt), lerp(defaultRh[1], -108 + bob - fWave, fAmt)];
  }
  const lh: Vec = p.customArms?.lh ?? p.leftHandTarget ?? defaultLh;
  const rh: Vec = p.customArms?.rh ?? p.handTarget ?? defaultRh;
  const legLiftL = walking > 0.05 ? Math.max(0, Math.sin(walkPhase)) * 15 : 0;
  const legLiftR = walking > 0.05 ? Math.max(0, -Math.sin(walkPhase)) * 15 : 0;

  const drawStoneArm = (sh: Vec, hand: Vec, side: number) => {
    const mid = solveJoint2Bone(sh, hand, 36, 36, side);
    const d = jointedLimbPath(sh, mid, hand);
    return (
      <g>
        <path d={d} stroke={INK} strokeWidth={28} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} stroke={side > 0 ? baseTerra : terraLo} strokeWidth={18} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Faceted hexagonal stone paw */}
        <polygon
          points={`${hand[0] - 13},${hand[1] - 10} ${hand[0] + 13},${hand[1] - 10} ${hand[0] + 16},${hand[1] + 2} ${hand[0] + 8},${hand[1] + 13} ${hand[0] - 8},${hand[1] + 13} ${hand[0] - 16},${hand[1] + 2}`}
          fill={moss}
          stroke={INK}
          strokeWidth={4.8}
          strokeLinejoin="round"
        />
      </g>
    );
  };

  return (
    <g transform={`scale(${mirror} 1)`}>
      <ellipse cx={0} cy={2} rx={68} ry={10} fill="rgba(22,14,30,0.22)" />
      <g transform={`scale(${sqX} ${sqY}) rotate(${bodyTilt} 0 -60)`}>
        {/* Signature Brass Hexagonal Lug-Nut Tail! */}
        <g transform={`translate(-60 -52) rotate(${-18 + tailWag})`}>
          <line x1={0} y1={0} x2={-42} y2={-16} stroke={INK} strokeWidth={12} strokeLinecap="round" />
          <line x1={0} y1={0} x2={-42} y2={-16} stroke="#d9a536" strokeWidth={5.5} strokeLinecap="round" />
          <g transform="translate(-48 -18)">
            <polygon points="-16,-9 0,-18 16,-9 16,9 0,18 -16,9" fill="#f0bd48" stroke={INK} strokeWidth={4.8} strokeLinejoin="round" />
            <circle cx={0} cy={0} r={6} fill="#6b4a1e" stroke={INK} strokeWidth={3.2} />
          </g>
        </g>

        {/* Back stone arm (moves in front of torso when folded symmetrically under chin!) */}
        {!(p.faceOverride?.innocent || lh[0] > -46) && drawStoneArm(lSh, lh, -1)}

        {/* Stubby faceted stone legs with waddle/hop lift */}
        <g transform={legLiftL > 0.1 ? `translate(0 ${-legLiftL.toFixed(1)})` : undefined}>
          <polygon points="-44,-44 -16,-44 -14,-2 -46,-2" fill={terraLo} stroke={INK} strokeWidth={5.5} strokeLinejoin="round" />
        </g>
        <g transform={legLiftR > 0.1 ? `translate(0 ${-legLiftR.toFixed(1)})` : undefined}>
          <polygon points="16,-44 44,-44 46,-2 14,-2" fill={baseTerra} stroke={INK} strokeWidth={5.5} strokeLinejoin="round" />
          <polygon points="20,-24 44,-24 45,-2 16,-2" fill={mossLo} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
        </g>

        {/* Faceted polygonal stone torso */}
        <g transform={`translate(0 ${bob})`}>
          <polygon
            points="-54,-116 54,-116 64,-70 46,-36 -46,-36 -64,-70"
            fill={baseTerra}
            stroke={INK}
            strokeWidth={6}
            strokeLinejoin="round"
          />
          {/* Mossy sage-green polygonal chest facets */}
          <polygon points="-34,-114 30,-114 42,-74 4,-46 -38,-68" fill={moss} stroke={INK} strokeWidth={3.6} strokeLinejoin="round" />
          <polygon points="-34,-114 30,-114 8,-86 -26,-90" fill={mossHi} opacity={0.7} />
          <polygon points="30,-114 54,-116 64,-70 46,-36 4,-46 42,-74" fill={terraLo} opacity={0.45} />
        </g>

        {/* Chiseled Faceted Head (Angular Hexagon — ZERO round ball!) */}
        <g transform={`translate(0 ${-168 + bob}) rotate(${p.headTiltOverride ?? (p.talking ? Math.sin(t * 9 + seed) * 3 : 0)})`}>
          {/* Faceted crystal-stone angular ears */}
          <g transform={`translate(-46 -50) rotate(${-22 - earT})`}>
            <polygon points="-14,16 -24,-42 2,-64 22,-32 14,16" fill={baseTerra} stroke={INK} strokeWidth={5.6} strokeLinejoin="round" />
            <polygon points="-10,-32 2,-56 14,-28 6,6 -8,6" fill={moss} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
          </g>
          <g transform={`translate(46 -50) rotate(${22 + earT})`}>
            <polygon points="-14,16 -22,-32 -2,-64 24,-42 14,16" fill={baseTerra} stroke={INK} strokeWidth={5.6} strokeLinejoin="round" />
            <polygon points="-14,-28 -2,-56 10,-32 8,6 -6,6" fill={mossHi} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
          </g>

          {/* Angular hexagonal head block */}
          <polygon
            points="-46,-56 46,-56 76,-12 72,32 42,58 -42,58 -72,32 -76,-12"
            fill={baseTerra}
            stroke={INK}
            strokeWidth={6.4}
            strokeLinejoin="round"
          />
          {/* Sculpted light/shadow stone bevel facets */}
          <polygon points="-46,-56 46,-56 36,-34 -36,-34" fill={terraHi} opacity={0.78} />
          <polygon points="46,-56 76,-12 72,32 42,58 32,34 54,-8" fill={terraLo} opacity={0.34} />
          {/* Asymmetric sage-moss stone corner inlays */}
          <polygon points="-76,-12 -46,-56 -32,-26 -54,12" fill={moss} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
          <polygon points="42,58 72,32 54,14 34,42" fill={mossLo} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />

          {/* Crisp expressive deadpan / side-eye / ultra-innocent face */}
          <g transform="translate(0 4) scale(1.06)">
            <Face
              expression={p.expression}
              blink={blink}
              talk={talkVal}
              look={look * 0.5}
              t={t}
              irisColor={INK}
              hideNose
              override={p.faceOverride}
            />
          </g>
        </g>

        {/* Folded left paw renders cleanly in front of chest when innocent */}
        {(p.faceOverride?.innocent || lh[0] > -46) && drawStoneArm(lSh, lh, -1)}

        {/* Front stone arm (reaches forward cleanly onto the 3D red button!) */}
        {drawStoneArm(rSh, rh, 1)}
      </g>
    </g>
  );
};

const limb = limbPath;

export const Character: React.FC<CharacterProps> = (p) => {
  if (p.ch.species === "creature") return <CreatureCharacter {...p} />;

  const { ch, t, frame } = p;
  const b = BUILD[ch.build] ?? BUILD.normal;
  const seed = hashStr(p.id);
  const uid = p.id.replace(/[^a-zA-Z0-9]/g, "") + Math.round(seed * 1e6);
  const base = ch.color;
  const mirror = p.facing === "left" ? -1 : 1;
  const look = p.facing === "front" ? 0 : 1;

  // ---------------- pose blending (v29 Ricks Clips anticipation -> fast snap -> spring settle!) ----------------
  const dropSeat = p.seatedDrop ?? 58;
  const target = poseDefFor(p.pose, !!p.seated, dropSeat);
  const from = p.prevPose ? poseDefFor(p.prevPose, p.prevSeated ?? !!p.seated, dropSeat) : target;
  const poseAgeFrames = (p.poseT ?? 1) * 7;
  const pt = p.prevPose && p.pose !== p.prevPose && poseAgeFrames < 18
    ? clamp(hitCurve(poseAgeFrames, { antic: 2.0, act: 2.2, settle: 7.0, dip: 0.10, over: 0.16 }), -0.14, 1.18)
    : easeOut(clamp(p.poseT ?? 1));
  const pd: PoseDef = lerpPose(from, target, pt);

  // ---------------- body metrics & continuous living idle ----------------
  const isSleepy = p.expression === "sleepy" || p.pose === "leanBack";
  const breathe = Math.sin(t * (isSleepy ? 1.55 : 2.5) + seed * 6) * (isSleepy ? 0.020 : 0.014);
  const idleSway = Math.sin(t * 1.4 + seed * 9) * (isSleepy ? 2.2 : 1.0);
  const drowsyNod = isSleepy ? Math.sin(t * 1.55 + seed * 6) * 4.5 : 0;
  const talkNod = p.talking ? Math.sin(t * 9.5 + seed * 4) * 3.4 + Math.sin(t * 3.1 + seed) * 1.4 : 0;
  const laughBounce =
    p.expression === "laugh" || p.pose === "laughBelly"
      ? Math.abs(Math.sin(t * 14 + seed * 3)) * 5.5
      : 0;
  const walking = p.walking ?? (p.pose === "walk" ? 1 : p.pose === "run" ? 1.85 : p.pose === "sprintRace" ? 2.1 : 0);
  const isSprint = walking > 1.35 || (walking > 0.1 && (p.pose === "run" || p.pose === "sprintRace"));
  const strideCycleM = isSprint ? 1.55 : 1.05;
  const phase = p.walkDist !== undefined && walking > 0.05
    ? (p.walkDist / strideCycleM) * Math.PI * 2 + seed * 10
    : t * Math.PI * 2 * (isSprint ? 2.4 : 1.65) + seed * 10;
  const actionBob =
    p.pose === "cheer"
      ? Math.abs(Math.sin(t * 9.5)) * 18
      : p.pose === "dance"
        ? Math.abs(Math.sin(t * 7.5)) * 10
        : p.pose === "laughBelly"
          ? Math.sin(t * 15) * 4
          : p.pose === "meditate"
            ? 14 + Math.sin(t * 2.4) * 8
            : p.pose === "levitate"
              ? 20 + Math.sin(t * 2.8) * 14
              : p.pose === "shockJump"
                ? 16
                : p.pose === "drive"
                  ? Math.sin(t * 10.5 + seed) * 2.4
                  : p.pose === "beg"
                    ? Math.sin(t * 8) * 4
                    : p.pose === "flex"
                      ? Math.abs(Math.sin(t * 7)) * 4
                      : p.pose === "floatZeroG"
                        ? 18 + Math.sin(t * 2.0 + seed) * 14
                        : p.pose === "swim" || p.pose === "treadWater"
                          ? Math.sin(t * 6.5 + seed) * 8
                          : p.pose === "climb"
                            ? Math.abs(Math.sin(t * 6.0)) * 10
                            : p.pose === "flySuper"
                              ? 16 + Math.sin(t * 4.5 + seed) * 10
                              : p.pose === "brawlFight"
                                ? Math.abs(Math.sin(t * 11.5 + seed * 3)) * 8
                                : 0;
  const talkLift = p.talking && !p.seated ? Math.max(0, Math.sin(t * 10.5 + seed * 4)) * 2.6 : 0;
  const gaitBob = walking
    ? isSprint
      ? Math.pow(Math.abs(Math.sin(phase)), 0.78) * 18
      : Math.abs(Math.sin(phase)) * 6
    : 0;
  const bob = p.bodyDropOverride !== undefined ? 0 : gaitBob + actionBob + talkLift + laughBounce;

  const leg = b.leg;
  const drop = p.bodyDropOverride ?? pd.drop;
  const yB = -leg + 8 + drop - bob; // body bottom
  const yT = yB - b.bh * (1 + breathe); // body top
  const headR = 56 * b.head;
  // v29/v31 Ricks Clips turtle head-drop recoil on shock/fear/cower beats
  const recoilAge = Math.min(poseAgeFrames, p.exprAge ?? 999);
  const turtleDrop =
    (TURTLE_RECOIL_POSES.has(p.pose) || TURTLE_RECOIL_EXPRS.has(p.expression)) && recoilAge >= 0 && recoilAge < 22
      ? 11 * Math.sin(clamp(recoilAge / 14) * Math.PI) * Math.exp(-recoilAge / 18)
      : 0;
  const headY = yT - headR * 0.74 + turtleDrop; // Snug iconic bean-head seating directly on pill shoulders (zero giraffe neck!)
  const shoulderY = yT + 26;
  const sx = b.bw * 0.44;
  const hipY = yB - 4;

  // ---------------- arms (exact shared rig math + optional direct IK overrides) ----------------
  const hammerSwing = p.pose === "hammer" ? strikeSwing(t, p.strikeTimes ?? []) : 0;
  const rig = rightHand({
    pose: p.pose,
    prevPose: p.prevPose,
    poseAge: (p.poseT ?? 1) * 7,
    seated: p.seated,
    prevSeated: p.prevSeated,
    seatedDrop: p.seatedDrop,
    build: b,
    seed,
    t,
    walking,
    walkDist: p.walkDist,
    strikeTimes: p.strikeTimes,
    facing: p.facing,
    handTarget: p.handTarget,
    handWeight: p.handWeight,
    leftHandTarget: p.leftHandTarget,
    leftHandWeight: p.leftHandWeight,
    softReach: p.softReach,
    talking: p.talking,
  });
  const DELIBERATE_ARM_POSES = new Set([
    "openDoor", "pressButton", "hold", "holdUp", "holdHandle", "holdEyeLevel", "handOver", "receiveItem",
    "point", "pointUp", "pointBrain", "accuse", "checkWatch", "phone", "selfie", "think", "crossed",
    "hips", "facepalm", "slapForehead", "crouchPick", "examineFloor", "sit", "sitLow", "drive", "barricade",
  ]);
  const rawFlail = clamp(p.flailWeight ?? 0);
  const flail = DELIBERATE_ARM_POSES.has(p.pose) ? 0 : Math.min(0.55, rawFlail);
  const flailWave = flail > 0.04 ? Math.sin(t * 7.5 + seed * 5) * 11 * flail : 0;
  const rawLh: Vec = p.customArms?.lh ?? rig.leftRaw;
  const rawRh: Vec = p.customArms?.rh ?? rig.handRaw;
  // Natural human balance-recovery stance (arms extended horizontally for balance, NEVER frantic overhead flapping!)
  const lh: Vec = flail > 0.04 && !p.customArms?.lh && !p.leftHandTarget
    ? [lerp(rawLh[0], -sx - 56, flail), lerp(rawLh[1], shoulderY + 14 + flailWave, flail)]
    : rawLh;
  const rh: Vec = flail > 0.04 && !p.customArms?.rh && !p.handTarget
    ? [lerp(rawRh[0], sx + 56, flail), lerp(rawRh[1], shoulderY + 14 - flailWave, flail)]
    : rawRh;
  const ls: Vec = [-sx, shoulderY];
  const rs: Vec = [sx, shoulderY];

  // ---------------- articulated 2-bone IK legs ----------------
  const foot = (lg: LegT, side: number, ph: number): { pos: Vec; liftNorm: number; stepX: number; shoePitch: number } => {
    const stride = walking ? (isSprint ? 72 : 36) : 0;
    const liftMax = walking ? (isSprint ? 52 : 20) : 0;
    // v35 athletic asymmetric stride: forward reach + strong rear push-off extension!
    const rawS = Math.sin(ph);
    const stepX = walking ? (isSprint ? rawS * stride + (rawS < 0 ? rawS * 10 : 4) : rawS * stride) : 0;
    // Contact/drive phase (cos >= 0): foot drives along ground; recovery phase (cos < 0): high athletic heel kick & knee drive!
    const swingUp = walking ? Math.pow(Math.max(0, -Math.cos(ph)), isSprint ? 0.72 : 0.9) : 0;
    const pushOffLift = walking && isSprint && rawS < -0.55 && Math.cos(ph) >= 0 ? (-rawS - 0.55) * 28 : 0;
    const liftY = swingUp * liftMax + pushOffLift;
    const shoePitch = walking
      ? isSprint
        ? rawS < -0.35 && Math.cos(ph) >= -0.2
          ? 26 // crisp toe-off push
          : swingUp > 0.25
            ? -26 * swingUp // tucked recovery foot
            : rawS > 0.45
              ? -12 // heel-first strike
              : 0
        : -swingUp * 18
      : 0;
    const kickY =
      p.pose === "swim" || p.pose === "treadWater"
        ? Math.sin(t * 9.0 + (side > 0 ? Math.PI : 0)) * 18
        : p.pose === "climb"
          ? Math.max(0, Math.sin(t * 6.0 + (side > 0 ? Math.PI : 0))) * 26
          : p.pose === "floatZeroG"
            ? Math.sin(t * 2.1 + (side > 0 ? 1.8 : 0)) * 12
            : 0;
    return {
      pos: [side * (isSprint ? 12 : 19 + lg.out) + (lg.dx ?? 0) + stepX, -lg.lift - liftY - kickY],
      liftNorm: swingUp,
      stepX,
      shoePitch,
    };
  };
  const tilt = p.bodyTiltOverride ?? (pd.tilt + (isSprint ? 3.5 + Math.sin(phase * 2) * 2.5 : walking ? 2 : 0));
  const tiltRad = (tilt * Math.PI) / 180;
  const rotHip = (pt: Vec): Vec => {
    const dx = pt[0], dy = pt[1] - yB;
    return [dx * Math.cos(tiltRad) - dy * Math.sin(tiltRad), yB + dx * Math.sin(tiltRad) + dy * Math.cos(tiltRad)];
  };
  const lfObj = foot(pd.ll, -1, phase);
  const rfObj = foot(pd.rl, 1, phase + Math.PI);
  const lhip: Vec = rotHip([-b.bw * 0.22, hipY]);
  const rhip: Vec = rotHip([b.bw * 0.22, hipY]);

  const seated = drop > 30 && p.pose !== "meditate" && p.pose !== "rideBike" && p.pose !== "crawl" && p.pose !== "beg" && p.pose !== "collapse" && p.pose !== "buildFire" && p.pose !== "crouchPick" && p.pose !== "examineFloor";
  const bentKneePose = seated || walking > 0.1 || drop > 28 ||
    new Set<string>([
      "crouchPick", "examineFloor", "meditate", "rideBike",
      "cower", "sneak", "dodge", "collapse", "beg", "crawl",
      "buildFire", "run", "sprintRace", "walk", "kick", "kneel",
    ]).has(p.pose);
  const legSegRatio = isSprint ? 0.57 : (walking > 0.1 && drop <= 20) ? 0.506 : bentKneePose ? 0.522 : 0.5;
  const thighLen = leg * legSegRatio;
  const shinLen = leg * legSegRatio;

  const trimAnkle = (knee: Vec, footPt: Vec): Vec => {
    const dx = footPt[0] - knee[0], dy = footPt[1] - knee[1];
    const len = Math.hypot(dx, dy);
    if (len < 16) return [footPt[0], footPt[1] - 6];
    const pull = Math.min(7.5, len * 0.22);
    return [footPt[0] - (dx / len) * pull, footPt[1] - (dy / len) * pull];
  };

  const resolveLeg = (
    hip: Vec,
    baseFoot: Vec,
    lg: LegT,
    side: number,
    liftNorm: number,
    customFoot?: Vec,
    customBend?: number,
  ): { path: string; foot: Vec; knee: Vec; ankle: Vec } => {
    const pack = (k: Vec, f: Vec) => {
      const a = trimAnkle(k, f);
      return { path: jointedLimbPath(hip, k, a), foot: f, knee: k, ankle: a };
    };
    if (customFoot) {
      const knee = solveJoint2Bone(hip, customFoot, thighLen, shinLen, customBend ?? 1);
      return pack(knee, customFoot);
    }
    if (p.pose === "crouchPick" || p.pose === "examineFloor") {
      const planted: Vec = [baseFoot[0], 0];
      const knee = solveJoint2Bone(hip, planted, thighLen, shinLen, 1);
      return pack(knee, planted);
    }
    if (p.pose === "meditate") {
      const knee: Vec = [hip[0] + side * 38, hip[1] + 24];
      const f: Vec = [side * 10, hip[1] + 34];
      return pack(knee, f);
    }
    if (p.pose === "rideBike") {
      const cyc = t * 8.5 + (side > 0 ? Math.PI : 0);
      const pedal: Vec = [hip[0] + 18 + Math.cos(cyc) * 20, Math.min(-6, hip[1] + 50 + Math.sin(cyc) * 16)];
      const knee = solveJoint2Bone(hip, pedal, leg * 0.50, leg * 0.50, 1);
      return pack(knee, pedal);
    }
    if (seated) {
      if (look > 0) {
        const kx = hip[0] + (side > 0 ? 36 : 28);
        const ky = Math.min(-14, hip[1] + 12);
        const f: Vec = [kx + 4, 0];
        return pack([kx, ky], f);
      }
      const kx = hip[0] + side * 6;
      const ky = Math.min(-16, (hip[1] + baseFoot[1]) * 0.52);
      const f: Vec = [hip[0] + side * 8, 0];
      return pack([kx, ky], f);
    }
    if (walking > 0.1) {
      if (isSprint) {
        const knee = solveJoint2Bone(hip, baseFoot, thighLen, shinLen, 1);
        if (liftNorm > 0.05) {
          knee[0] += liftNorm * 22;
          knee[1] -= liftNorm * 16;
        }
        return pack(knee, baseFoot);
      }
      // v60 Sleek Claude-style gentle walk stride: smooth subtle forward knee arc (max 10px), ZERO broken jagged '>' spider knees!
      const midX = (hip[0] + baseFoot[0]) * 0.5 + liftNorm * 10 + side * 2;
      const midY = (hip[1] + baseFoot[1]) * 0.5 - liftNorm * 4;
      const a = trimAnkle([midX, midY], baseFoot);
      return {
        path: `M ${hip[0].toFixed(1)} ${hip[1].toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${a[0].toFixed(1)} ${a[1].toFixed(1)}`,
        foot: baseFoot,
        knee: [midX, midY],
        ankle: a,
      };
    }
    if (!bentKneePose) {
      // v57 Sleek straight/gently-relaxed standing stick legs (Claude & v55 style — ZERO broken sideways-jutting knees!)
      const midX = (hip[0] + baseFoot[0]) * 0.5 + side * 1.4;
      const midY = (hip[1] + baseFoot[1]) * 0.5;
      const a = trimAnkle([midX, midY], baseFoot);
      return {
        path: `M ${hip[0].toFixed(1)} ${hip[1].toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${a[0].toFixed(1)} ${a[1].toFixed(1)}`,
        foot: baseFoot,
        knee: [midX, midY],
        ankle: a,
      };
    }
    const knee = solveJoint2Bone(hip, baseFoot, thighLen, shinLen, look > 0 ? 1 : side);
    return pack(knee, baseFoot);
  };

  const lLeg = resolveLeg(lhip, lfObj.pos, pd.ll, -1, lfObj.liftNorm, p.customLegs?.lf, p.customLegs?.kneeBendL);
  const rLeg = resolveLeg(rhip, rfObj.pos, pd.rl, 1, rfObj.liftNorm, p.customLegs?.rf, p.customLegs?.kneeBendR);
  const lf = lLeg.foot, rf = rLeg.foot;

  // ---------------- face timing & colors ----------------
  const blinkPeriod = 96 + Math.floor(seed * 50);
  // v30 Blink-masked expression swap: snappy 2-frame lid shut right on expression change so swaps feel hand-animated
  const autoExprBlink = p.exprAge !== undefined && p.exprAge >= 0 && p.exprAge < 2;
  const blink = autoExprBlink || (walking <= 1.2 && (frame + Math.floor(seed * 200)) % blinkPeriod < 4);
  const talk = p.talking
    ? clamp(0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 6.5 + seed * 5) * Math.sin(t * 2 * Math.PI * 1.7 + 1) + 0.25 * Math.sin(t * 31))
    : 0;
  const pop = p.exprAge !== undefined && p.exprAge < 8 ? 1 + 0.08 * Math.sin((p.exprAge / 8) * Math.PI) : 1;

  const light = p.light ?? { side: -0.6, color: "#fff4dc", strength: 0.5 };
  const lightSide = light.side * mirror;
  const litDir = lightSide < 0 ? -1 : 1;
  const hi = shade(base, 0.14), lo = shade(base, -0.24);
  // v57 Warm luminous cream-peach skin (matching Claude reference & v55 toon.ts under NeutralToneMapping!)
  const isDefaultSkin = ch.skin === "#ffffff" || ch.skin === "#fffdf4" || ch.skin === "#ffe4c6";
  const skin = isDefaultSkin ? "#ffe6c8" : ch.skin;
  const skinWarmMid = isDefaultSkin ? "#f6cfa6" : ch.skin;
  const headShadow = mix(skin, "#8a6892", 0.36);
  const red = p.expression === "furious" ? 0.45 : p.expression === "angry" ? 0.12 : 0;
  const irisHex = "#1f1625";

  const SW = 4.6; // v57 Sleek illustrated plum-ink contour matching Claude reference & v55 toon.ts (zero clunky thick strokes!)
  const flare =
    ch.outfit === "dress" || ch.outfit === "robe" || ch.outfit === "aoDai" || ch.outfit === "royalRobe"
      ? 0.16
      : ch.outfit === "trenchCoat"
        ? 0.12
        : 0.04;
  const bp = bodyPath(b.bw, yT, yB, flare);

  // ---------------- v57 Sleek Claude-Style Slender Plum-Ink Arms + Compact Dot Hands ----------------
  const armLen = b.bh * 0.52;
  const drawClothedArm = (s: Vec, h: Vec, bend: number, side: number, shape: HandShape2D, elbowOverride?: number) => {
    const elbow = elbowOverride !== undefined
      ? solveJoint2Bone(s, h, armLen, armLen * 0.96, elbowOverride)
      : limbControl(s, h, bend, side);
    const d = elbowOverride !== undefined
      ? jointedLimbPath(s, elbow, h)
      : `M ${s[0].toFixed(1)} ${s[1].toFixed(1)} Q ${elbow[0].toFixed(1)} ${elbow[1].toFixed(1)} ${h[0].toFixed(1)} ${h[1].toFixed(1)}`;
    const ang = (Math.atan2(h[1] - elbow[1], h[0] - elbow[0]) * 180) / Math.PI;
    const armW = isSprint ? 8.0 : 6.0;
    const armCol = side < 0 ? "#241928" : "#2f2235";
    return (
      <g>
        {/* Clean slender plum-ink cartoon arm (Claude / Ricks-Clips proportions!) */}
        <path d={d} stroke={INK} strokeWidth={armW + 1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} stroke={armCol} strokeWidth={armW - 1.0} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Neat compact ink-dot hand (clean pointer when pointing) */}
        {shape === "point" ? (
          <g transform={`translate(${h[0].toFixed(1)} ${h[1].toFixed(1)}) rotate(${ang.toFixed(1)})`}>
            <circle cx={0} cy={0} r={5.2} fill={INK} />
            <line x1={2} y1={0} x2={13} y2={0} stroke={INK} strokeWidth={4.4} strokeLinecap="round" />
          </g>
        ) : shape === "open" || shape === "splay" ? (
          <g transform={`translate(${h[0].toFixed(1)} ${h[1].toFixed(1)}) rotate(${ang.toFixed(1)})`}>
            <circle cx={0} cy={0} r={5.4} fill={INK} />
            <line x1={2} y1={-2.5} x2={9} y2={-6} stroke={INK} strokeWidth={3.2} strokeLinecap="round" />
            <line x1={2.5} y1={0} x2={11} y2={0} stroke={INK} strokeWidth={3.2} strokeLinecap="round" />
            <line x1={2} y1={2.5} x2={9} y2={6} stroke={INK} strokeWidth={3.2} strokeLinecap="round" />
          </g>
        ) : (
          <circle cx={h[0]} cy={h[1]} r={5.4} fill={INK} />
        )}
      </g>
    );
  };

  // ---------------- v57 Sleek Claude-Style Slender Stick Legs + Minimalist Boots (athletic legs only on sprint!) ----------------
  const shoeAngleL = p.customLegs?.shoeAngleL ?? lfObj.shoePitch;
  const shoeAngleR = p.customLegs?.shoeAngleR ?? rfObj.shoePitch;
  const legStrokeW = isSprint ? 9.4 : walking > 0.1 ? 6.6 : 5.8;
  const sneakerAccent = ch.accentColor ?? (ch.outfit === "policeVn" ? "#1e3a8a" : ch.color);
  const segPoly = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number): string => {
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    return `${(ax + nx * wa).toFixed(1)},${(ay + ny * wa).toFixed(1)} ${(bx + nx * wb).toFixed(1)},${(by + ny * wb).toFixed(1)} ${(bx - nx * wb).toFixed(1)},${(by - ny * wb).toFixed(1)} ${(ax - nx * wa).toFixed(1)},${(ay - ny * wa).toFixed(1)}`;
  };
  const drawLeg = (legData: { path: string; foot: Vec; knee: Vec; ankle: Vec }, angle: number, side: number, darker: boolean) => {
    const legCol = darker ? "#221728" : "#2f2236";
    const hiCol = darker ? "#2b2034" : "#3f324e";
    const dir = look > 0 ? 1 : side;
    const fx = legData.foot[0];
    const fy = legData.foot[1] - 6.0;
    const hx = side * (b.bw * 0.22);
    const hy = hipY;
    const kx = legData.knee[0];
    const ky = legData.knee[1];
    const ax = legData.ankle[0];
    const ay = legData.ankle[1];
    const upperCol = darker ? shade(sneakerAccent, -0.32) : shade(sneakerAccent, -0.02);
    const soleCol = darker ? "#cbd5e1" : "#f8fafc";
    const bootCol = darker ? "#4a3226" : "#6c4a34";
    const shoeScale = isSprint ? 1.32 : walking > 0.1 ? 0.94 : 0.90;
    const thighPts = segPoly(hx, hy, kx, ky, isSprint ? 11.4 : 9.6, isSprint ? 8.2 : 7.0);
    const shinPts = segPoly(kx, ky, ax, ay, isSprint ? 8.0 : 6.8, isSprint ? 5.2 : 4.8);
    const sockTopX = lerp(kx, ax, 0.72);
    const sockTopY = lerp(ky, ay, 0.72);
    const sockPts = segPoly(sockTopX, sockTopY, ax, ay, 5.8, 5.4);
    const shortEndX = lerp(hx, kx, 0.42);
    const shortEndY = lerp(hy, ky, 0.42);
    const shortPts = segPoly(hx, hy - 2, shortEndX, shortEndY, isSprint ? 14.0 : 12.2, isSprint ? 12.0 : 10.8);
    const shortCol = darker ? shade(ch.color, -0.45) : "#1e293b";
    return (
      <g>
        {isSprint ? (
          <g>
            {/* Dynamic sprint smear arc behind fast-recovering airborne shoe */}
            {fy < -12 && (
              <path
                d={`M ${(fx - 46).toFixed(1)} ${(fy - 6).toFixed(1)} Q ${(fx - 20).toFixed(1)} ${(fy + 10).toFixed(1)} ${(fx + 2).toFixed(1)} ${(fy - 2).toFixed(1)}`}
                stroke={darker ? "rgba(255,255,255,0.28)" : "rgba(255,252,235,0.48)"}
                strokeWidth={7}
                fill="none"
                strokeLinecap="round"
              />
            )}
            <polygon points={thighPts} fill={legCol} stroke={INK} strokeWidth={4.0} strokeLinejoin="round" />
            <polygon points={shinPts} fill={legCol} stroke={INK} strokeWidth={3.8} strokeLinejoin="round" />
            <circle cx={kx} cy={ky} r={8.0} fill={legCol} stroke={INK} strokeWidth={3.4} />
            {!darker && <circle cx={kx + 2.0} cy={ky - 1.5} r={2.8} fill={hiCol} opacity={0.85} />}
            <polygon points={shortPts} fill={shortCol} stroke={INK} strokeWidth={3.4} strokeLinejoin="round" />
            <polygon points={sockPts} fill={darker ? "#cbd5e1" : "#f8fafc"} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          </g>
        ) : (
          <g>
            <path d={legData.path} stroke={INK} strokeWidth={legStrokeW + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={legData.path} stroke={legCol} strokeWidth={legStrokeW - 0.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {isSprint ? (
          <g transform={`translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${(dir * shoeScale).toFixed(2)} ${shoeScale.toFixed(2)})`}>
            <path
              d="M -9 -10 L 6 -10 Q 17 -10 22 -2 L 22 3 L -10 3 Q -12 3 -12 -2 L -12 -7 Q -12 -10 -9 -10 Z"
              fill={upperCol}
              stroke={INK}
              strokeWidth={3.6}
              strokeLinejoin="round"
            />
            <rect x={-12} y={-8} width={6.5} height={7} rx={2} fill={darker ? "#94a3b8" : "#facc15"} stroke={INK} strokeWidth={1.8} />
            <rect x={-11} y={-1} width={34} height={6.5} rx={3.2} fill={soleCol} stroke={INK} strokeWidth={2.6} />
            <path d="M -2 -5.5 L 10 -3" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" opacity={0.9} />
          </g>
        ) : (
          /* v57 Sleek minimalist rounded boot-stroke (matches Claude & v55 toon.ts footStroke — zero chunky clown shoes!) */
          <g transform={`translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${(dir * shoeScale).toFixed(2)} ${shoeScale.toFixed(2)})`}>
            <line x1={-6} y1={0} x2={15} y2={0} stroke={INK} strokeWidth={11.5} strokeLinecap="round" />
            <line x1={-5} y1={0} x2={14} y2={0} stroke={bootCol} strokeWidth={6.5} strokeLinecap="round" />
          </g>
        )}
      </g>
    );
  };

  // ---------------- v56 Illustrated Warm Peach-Cream Bean Head (matching v55-village/toon.ts) ----------------
  const headPathD = headContourPath(look);
  const headClipId = `hc${uid}`;
  const headShiftX = isSprint ? 9 : walking > 0.1 ? 3.5 : 0;
  const headTilt = p.headTiltOverride ?? (pd.headTilt + idleSway + drowsyNod + talkNod - (isSprint ? 4.5 : 0));
  const neck = null;

  // Head pivots directly on its lower base joint (0, 44)
  const head = (
    <g transform={`translate(${headShiftX} ${headY}) rotate(${headTilt} 0 44) scale(${b.head * pop})`}>
      <defs>
        <clipPath id={headClipId}>
          <path d={headPathD} />
        </clipPath>
        <radialGradient id={`hg${uid}`} cx={litDir > 0 ? "68%" : "32%"} cy="30%" r="76%">
          <stop offset="0" stopColor={mix(skin, "#fff7ec", 0.24)} />
          <stop offset="0.68" stopColor={mix(skinWarmMid, "#ff4b3e", red)} />
          <stop offset="1" stopColor={mix(headShadow, "#c8241e", red)} />
        </radialGradient>
      </defs>

      {/* Painted matte cream-peach bean head with soft cel shadow crescent (ZERO shiny plastic ping-pong highlight!) */}
      <path d={headPathD} fill={`url(#hg${uid})`} />
      <g clipPath={`url(#${headClipId})`}>
        {/* Soft painted right/bottom cel shadow crescent (matches v55 toon.ts shadedFill) */}
        <path
          d={
            litDir < 0
              ? "M 22 -58 C 44 -18 40 24 -10 54 L 64 62 L 64 -62 Z"
              : "M -22 -58 C -44 -18 -40 24 10 54 L -64 62 L -64 -62 Z"
          }
          fill={mix(headShadow, "#7d5e88", 0.36)}
          opacity={0.28}
        />
        <path d="M -62 28 C -34 52 34 52 62 28 L 64 62 L -64 62 Z" fill={mix(headShadow, "#705682", 0.34)} opacity={0.24} />
      </g>
      <path d={headPathD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />

      {(() => {
        const isAlert =
          p.expression === "scared" ||
          p.expression === "terrified" ||
          p.expression === "suspicious" ||
          p.pose === "sneak" ||
          p.pose === "shiver" ||
          p.pose === "inspect";
        const isShockLead =
          p.exprAge !== undefined && p.exprAge < 4 &&
          (p.expression === "surprised" || p.expression === "shocked" || p.expression === "scared" || p.expression === "terrified" || p.expression === "angry");
        const saccPhase = Math.floor((t * (isAlert ? 1.35 : 0.65)) + seed * 11);
        const saccRaw = Math.sin(saccPhase * 12.9898 + seed * 78.233) * 43758.5453;
        const saccNorm = (saccRaw - Math.floor(saccRaw)) * 2 - 1;
        const autoGazeX = isShockLead
          ? (look >= 0 ? 0.72 : -0.72)
          : isAlert
            ? saccNorm * 0.65
            : p.talking
              ? saccNorm * 0.25
              : saccNorm * 0.30;
        const autoGazeY = p.pose === "think" ? 0.45 : p.pose === "examineFloor" || p.pose === "crouchPick" ? -0.55 : 0;
        const baseOverride =
          p.faceOverride ??
          (p.expression === "furious"
            ? { angerVein: true }
            : (p.expression === "worried" || p.expression === "scared" || p.expression === "terrified") && p.exprAge !== undefined && p.exprAge < 24
              ? { sweat: true }
              : {});
        const mergedOverride = {
          ...baseOverride,
          ...(baseOverride.gazeX === undefined ? { gazeX: autoGazeX } : {}),
          ...(baseOverride.gazeY === undefined && autoGazeY !== 0 ? { gazeY: autoGazeY } : {}),
        };
        return (
          <Face
            expression={p.expression}
            blink={blink}
            talk={talk}
            look={look}
            t={t}
            irisColor={irisHex}
            override={mergedOverride}
          />
        );
      })()}
      {ch.mustache && (() => {
        const mox = look * 12;
        const mFill =
          (ch.hair === "baldSide" || ch.hair === "old") && (ch.hairColor === "#8a4b24" || ch.hairColor === "#2a1b14")
            ? "#e6e8f0"
            : ch.hairColor;
        return (
          <path
            d={`M ${mox - 23} 18 C ${mox - 18} 8 ${mox - 5} 9 ${mox} 15 C ${mox + 5} 9 ${mox + 18} 8 ${mox + 23} 18 C ${mox + 14} 22 ${mox + 5} 20 ${mox} 16 C ${mox - 5} 20 ${mox - 14} 22 ${mox - 23} 18 Z`}
            fill={mFill}
            stroke={INK}
            strokeWidth={2.8}
            strokeLinejoin="round"
          />
        );
      })()}
      {ch.beard && <path d="M -46 18 Q -40 60 0 64 Q 40 60 46 18 Q 28 42 0 42 Q -28 42 -46 18 Z" fill={ch.hairColor} stroke={INK} strokeWidth={3.4} />}
      {ch.glasses !== "none" && <Glasses kind={ch.glasses} look={look} tilt={p.glassesTilt} />}
      <g transform={`rotate(${((walking ? Math.sin(phase - 0.55) * 3.4 : Math.sin(t * 2.2 + seed * 7) * 1.1) + (p.talking ? Math.sin(t * 9.5 - 0.5 + seed * 4) * 1.4 : 0)).toFixed(2)} 0 -22)`}>
        <HairShape hair={ch.hair} color={ch.hairColor} look={look} flatten={p.hairFlatten} />
      </g>
      <HatShape hat={ch.hat} color={ch.hatColor} look={look} />
    </g>
  );

  // ---------------- Deformable Stretched Hoodie Cloth ----------------
  const stretchAmt = p.hoodieStretchAmt ?? 0;
  const stretchNode =
    p.hoodieStretchTarget && stretchAmt > 0.04 ? (
      (() => {
        const tx = p.hoodieStretchTarget[0];
        const ty = p.hoodieStretchTarget[1];
        const sideDir = tx >= 0 ? 1 : -1;
        const ox1 = sideDir * (b.bw * 0.32);
        const oy1 = yB - 54;
        const ox2 = sideDir * (b.bw * 0.28);
        const oy2 = yB - 8;
        const mx1 = (ox1 + tx) * 0.5, my1 = (oy1 + ty) * 0.5;
        const mx2 = (ox2 + tx) * 0.5, my2 = (oy2 + ty) * 0.5;
        const dx = tx - ox1, dy = ty - oy1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len, uy = dy / len;
        return (
          <g>
            <path d={`M ${ox1} ${oy1} L ${tx} ${ty - 9} L ${tx} ${ty + 11} L ${ox2} ${oy2} Z`} fill={base} stroke={INK} strokeWidth={3.8} strokeLinejoin="round" />
            <line x1={ox1 + ux * 12} y1={oy1 + uy * 12 + 8} x2={tx - ux * 8} y2={ty - 2} stroke={lo} strokeWidth={3.2} strokeLinecap="round" />
            <line x1={ox2 + ux * 12} y1={oy2 + uy * 12 - 8} x2={tx - ux * 8} y2={ty + 4} stroke={lo} strokeWidth={2.8} strokeLinecap="round" />
            <line x1={mx1 - ux * 16} y1={my1 - uy * 16 - 14} x2={mx1 + ux * 18} y2={my1 + uy * 18 - 10} stroke="#fff8e0" strokeWidth={3.0} strokeLinecap="round" opacity={0.85 * stretchAmt} />
            <line x1={mx2 - ux * 14} y1={my2 - uy * 14 + 14} x2={mx2 + ux * 18} y2={my2 + uy * 18 + 12} stroke="#fff8e0" strokeWidth={3.0} strokeLinecap="round" opacity={0.85 * stretchAmt} />
          </g>
        );
      })()
    ) : null;

  const clipId = `bc${uid}`;
  const body = (
    <g>
      <defs>
        <clipPath id={clipId}>
          <path d={bp} />
        </clipPath>
        <linearGradient id={`bg${uid}`} x1={litDir > 0 ? 1 : 0} y1={0} x2={litDir > 0 ? 0 : 1} y2={0.45}>
          <stop offset="0" stopColor={hi} />
          <stop offset="0.46" stopColor={base} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
      </defs>
      <path d={bp} fill={`url(#bg${uid})`} />
      <g clipPath={`url(#${clipId})`}>
        <Outfit ch={ch} w={b.bw} yT={yT} yB={yB} />
        {/* Sculpted directional cloth shadow volume (curved naturally along torso, NO flat rectangle bar or white tape stripe!) */}
        <path
          d={
            litDir < 0
              ? `M ${b.bw * 0.14} ${yT - 8} C ${b.bw * 0.24} ${yT + b.bh * 0.4} ${b.bw * 0.16} ${yB - 12} ${b.bw * 0.08} ${yB + 16} L ${b.bw} ${yB + 16} L ${b.bw} ${yT - 8} Z`
              : `M ${-b.bw * 0.14} ${yT - 8} C ${-b.bw * 0.24} ${yT + b.bh * 0.4} ${-b.bw * 0.16} ${yB - 12} ${-b.bw * 0.08} ${yB + 16} L ${-b.bw} ${yB + 16} L ${-b.bw} ${yT - 8} Z`
          }
          fill="rgba(22,14,36,0.16)"
        />
        {/* Subtle warm-plum garment hem shadow so the coat/tunic rounds smoothly into 3D space (Claude style — ZERO chopped black bar!) */}
        <rect x={-b.bw} y={yB - 10} width={b.bw * 2} height={24} fill="rgba(26,16,36,0.16)" />
        {/* Delicate soft shoulder highlight catchlight */}
        <path
          d={`M ${-litDir * b.bw * 0.18} ${yT + 8} Q ${-litDir * b.bw * 0.36} ${yT + 18} ${-litDir * b.bw * 0.42} ${yT + b.bh * 0.30}`}
          fill="none"
          stroke={light.color}
          strokeWidth={4.2}
          strokeLinecap="round"
          opacity={0.14 * light.strength}
        />
      </g>
      <path d={bp} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      {ch.badge && <Badge yT={yT} w={b.bw} />}
      {p.bibNumber && (
        <g transform={`translate(${isSprint ? 4 : 0} ${yT + b.bh * 0.46})`}>
          <rect x={-26} y={-19} width={52} height={38} rx={4} fill="#fffdf7" stroke={INK} strokeWidth={3.2} />
          <rect x={-24.5} y={-17.5} width={49} height={9.5} rx={2} fill="#dc2626" />
          {/* 4 tiny metallic safety pins at bib corners */}
          <circle cx={-20} cy={-13} r={1.8} fill="#e2e8f0" stroke={INK} strokeWidth={1.0} />
          <circle cx={20} cy={-13} r={1.8} fill="#e2e8f0" stroke={INK} strokeWidth={1.0} />
          <circle cx={-20} cy={13} r={1.8} fill="#e2e8f0" stroke={INK} strokeWidth={1.0} />
          <circle cx={20} cy={13} r={1.8} fill="#e2e8f0" stroke={INK} strokeWidth={1.0} />
          <g transform={mirror < 0 ? "scale(-1 1)" : undefined}>
            <text
              x={0}
              y={12}
              textAnchor="middle"
              fill="#14111a"
              fontFamily={FONT}
              fontWeight={900}
              fontSize={p.bibNumber.length <= 3 ? 21 : 16}
              letterSpacing="0.5"
            >
              {p.bibNumber}
            </text>
          </g>
        </g>
      )}
    </g>
  );

  const lieRot = (p.pose === "lie" || p.pose === "liePull") ? -90 : 0;
  const actionRot = !lieRot && p.pose === "swim"
    ? 48 * mirror
    : !lieRot && p.pose === "fall"
      ? -36 * mirror
      : 0;
  const heldPos: Vec = rig.held;
  const allowAutoSq = !p.handTarget && !p.leftHandTarget && p.pose !== "hammer" && p.pose !== "carryPole";
  const autoSq = allowAutoSq ? proceduralSquashY(p.pose, p.poseT, p.expression, p.exprAge, walking, phase) : 1;
  const sqY = p.squashY !== undefined ? p.squashY : autoSq;
  const sqX = 1 / Math.sqrt(Math.max(0.75, sqY));
  const fearTrembleX =
    allowAutoSq && (p.expression === "terrified" || p.pose === "shiver")
      ? Math.sin(t * 42 + seed * 7) * 1.8
      : 0;

  const isPointPose = p.pose === "point" || p.pose === "pointUp" || p.pose === "accuse" || p.pose === "pointBrain";
  const handShapeL: HandShape2D = p.customArms?.handShapeL ?? (p.pose === "hold" || p.pose === "holdHandle" ? "grip" : p.pose === "fall" || p.pose === "shockJump" ? "splay" : p.pose === "wave" || p.pose === "armsUp" ? "open" : "relaxed");
  const handShapeR: HandShape2D = p.customArms?.handShapeR ?? (p.held || p.pose === "hold" || p.pose === "holdHandle" || p.pose === "grabCollar" ? "grip" : isPointPose ? "point" : p.pose === "fall" || p.pose === "shockJump" ? "splay" : p.pose === "reach" || p.pose === "wave" || p.pose === "armsUp" ? "open" : "relaxed");

  const outerTransform = lieRot
    ? `translate(0 -60) rotate(${lieRot})`
    : actionRot
      ? `translate(0 ${p.pose === "swim" ? -68 : -24}) rotate(${actionRot} 0 -140)`
      : fearTrembleX
        ? `translate(${fearTrembleX.toFixed(1)} 0)`
        : undefined;

  const shadowAirScale = isSprint ? 1 - (gaitBob / 18) * 0.22 : 1;
  const puffPhase = ((phase / Math.PI) % 1 + 1) % 1; // 0..1 per footstep
  const showSprintDust = isSprint && walking > 1.35 && !lieRot && !actionRot && !seated;

  return (
    <g transform={outerTransform}>
      {!actionRot && (
        <ellipse
          cx={lieRot ? -60 : 0}
          cy={lieRot ? -170 : 0}
          rx={lieRot ? 12 : b.bw * 0.62 * shadowAirScale}
          ry={lieRot ? 180 : 8.5 * shadowAirScale}
          fill="rgba(22,14,34,0.22)"
        />
      )}
      <g transform={`scale(${mirror * sqX} ${sqY})`}>
        {showSprintDust && (
          <g opacity={(1 - puffPhase) * 0.72}>
            <circle cx={-48 - puffPhase * 42} cy={-8 - puffPhase * 12} r={10 + puffPhase * 12} fill="#f4efe4" />
            <circle cx={-68 - puffPhase * 52} cy={-5 - puffPhase * 18} r={7 + puffPhase * 9} fill="#ece4d4" />
            <circle cx={-38 - puffPhase * 28} cy={-16 - puffPhase * 22} r={5 + puffPhase * 6} fill="#fffdf7" opacity={0.7} />
            <line x1={-34 - puffPhase * 24} y1={-56} x2={-86 - puffPhase * 34} y2={-56} stroke="#fffdf7" strokeWidth={3.2} strokeLinecap="round" opacity={0.62} />
            <line x1={-42 - puffPhase * 28} y1={-32} x2={-98 - puffPhase * 28} y2={-32} stroke="#fffdf7" strokeWidth={2.4} strokeLinecap="round" opacity={0.48} />
          </g>
        )}
        {drawLeg(lLeg, shoeAngleL, -1, true)}
        {drawLeg(rLeg, shoeAngleR, 1, false)}
        <g transform={`rotate(${tilt} 0 ${yB})`}>
          <g transform={`translate(${headShiftX} ${headY}) rotate(${headTilt} 0 44) scale(${b.head * pop})`}>
            <HairShape hair={ch.hair} color={ch.hairColor} look={look} behind flatten={p.hairFlatten} />
          </g>
          {drawClothedArm(ls, lh, pd.l.bend, -1, handShapeL, p.customArms?.elbowBendL)}
          {stretchNode}
          {body}
          {neck}
          {head}
          {isSprint && (p.expression === "terrified" || p.expression === "worried" || p.expression === "determined" || p.expression === "furious") && (
            <g opacity={0.9}>
              <ellipse cx={headShiftX - 54 - puffPhase * 20} cy={headY - 8 + puffPhase * 16} rx={4.5} ry={7.2} transform={`rotate(-28 ${headShiftX - 54 - puffPhase * 20} ${headY - 8 + puffPhase * 16})`} fill="#38bdf8" stroke={INK} strokeWidth={1.8} />
              <ellipse cx={headShiftX - 66 - puffPhase * 26} cy={headY + 12 + puffPhase * 12} rx={3.4} ry={5.4} transform={`rotate(-24 ${headShiftX - 66 - puffPhase * 26} ${headY + 12 + puffPhase * 12})`} fill="#7dd3fc" stroke={INK} strokeWidth={1.5} />
            </g>
          )}
          {drawClothedArm(rs, rh, pd.r.bend, 1, handShapeR, p.customArms?.elbowBendR)}
        </g>
      </g>
      {p.held && (() => {
        const isLowPose = !lieRot && !actionRot && (p.pose === "collapse" || p.pose === "beg" || p.pose === "crouchPick" || p.pose === "examineFloor" || p.pose === "crawl");
        let safeHeldX = heldPos[0] * mirror;
        let safeHeldY = isLowPose ? Math.min(heldPos[1], -84) : heldPos[1];
        // v59: Never slap a held prop (moneybag/bill/paper) onto own face or wave it over a co-star's head during facepalm/pointUp/shockJump/think/cry!
        if (p.heldAngle === undefined && !lieRot && !actionRot) {
          const headCx = headShiftX * mirror;
          const overlapsFace =
            Math.abs(safeHeldX - headCx) < 82 &&
            safeHeldY < headY + 68 &&
            safeHeldY > headY - 140;
          const raisedOverheadGesture =
            safeHeldY < yT - 26 &&
            new Set<string>(["pointUp", "facepalm", "salute", "cheer", "handsUp", "jawDrop", "cry", "think", "shockJump"]).has(p.pose);
          if (overlapsFace || raisedOverheadGesture) {
            const lhClear = lh[1] >= yT - 8 && (Math.abs(lh[0] - headShiftX) >= 48 || lh[1] >= yT + 26);
            if (lhClear) {
              safeHeldX = lh[0] * mirror;
              safeHeldY = Math.max(lh[1], yT + 24);
            } else {
              safeHeldX = headCx + mirror * Math.max(72, b.bw * 0.65);
              safeHeldY = Math.max(safeHeldY, yT + 46);
            }
          }
        }
        const safeRot = p.heldAngle ?? (isLowPose ? 0 : (tilt + (p.pose === "hammer" ? hammerSwing * 50 : 0)) * mirror);
        return (
          <g transform={`translate(${safeHeldX} ${safeHeldY}) rotate(${safeRot})`}>
            {p.held}
          </g>
        );
      })()}
    </g>
  );
};

// ---------------- Studio-Tailored Outfit Details (clipped cleanly inside sculpted torso) ----------------
const Outfit: React.FC<{ ch: CharDef; w: number; yT: number; yB: number }> = ({ ch, w, yT, yB }) => {
  const h = yB - yT;
  const c = ch.color;
  const cLo = shade(c, -0.22);
  const cDeep = shade(c, -0.34);
  const cHi = shade(c, 0.20);
  const tie = ch.tie ? <Tie x={0} y={yT + 8} color={ch.tie} h={h * 0.48} /> : null;
  const bow = ch.bowtie ? <Bowtie x={0} y={yT + 14} color={ch.bowtie} /> : null;
  const S = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (ch.outfit) {
    case "shirt":
      return (
        <g>
          {/* Under-collar shadow + crisp folded two-point shirt collar */}
          <path d={`M -28 ${yT + 4} Q 0 ${yT + 30} 28 ${yT + 4} L 24 ${yT - 2} L -24 ${yT - 2} Z`} fill="rgba(28,18,38,0.16)" />
          <path d={`M -25 ${yT - 2} L -16 ${yT + 22} L 0 ${yT + 10} Z`} fill="#fbfaf6" {...S} />
          <path d={`M 25 ${yT - 2} L 16 ${yT + 22} L 0 ${yT + 10} Z`} fill="#f4f2ec" {...S} />
          {/* Vertical stitched button placket */}
          <rect x={-5} y={yT + 14} width={10} height={h} fill={shade(c, -0.06)} stroke={cLo} strokeWidth={1.4} />
          {[0.28, 0.46, 0.64, 0.82].map((f) => (
            <circle key={f} cx={0} cy={yT + h * f} r={2.8} fill="#f8f6f0" stroke={INK} strokeWidth={1.6} />
          ))}
          {/* Stitched chest pocket */}
          <path d={`M ${w * 0.13} ${yT + h * 0.28} L ${w * 0.34} ${yT + h * 0.28} L ${w * 0.34} ${yT + h * 0.45} L ${w * 0.235} ${yT + h * 0.49} L ${w * 0.13} ${yT + h * 0.45} Z`} fill={shade(c, -0.09)} {...S} strokeWidth={2.0} />
          <line x1={w * 0.14} y1={yT + h * 0.32} x2={w * 0.33} y2={yT + h * 0.32} stroke={cHi} strokeWidth={1.4} opacity={0.6} />
          {tie}
          {bow}
        </g>
      );
    case "suit":
      return (
        <g>
          {/* Crisp dress shirt V-insert with collar depth */}
          <path d={`M -23 ${yT - 4} L 0 ${yT + h * 0.56} L 23 ${yT - 4} Z`} fill="#faf9f5" {...S} />
          <path d={`M -20 ${yT - 2} L -11 ${yT + 17} L 0 ${yT + 9} Z M 20 ${yT - 2} L 11 ${yT + 17} L 0 ${yT + 9} Z`} fill="#eeece6" stroke={INK} strokeWidth={2.0} strokeLinejoin="round" />
          {tie ?? <Tie x={0} y={yT + 8} color="#c23b33" h={h * 0.44} />}
          {bow}
          {/* Lapel drop-shadow onto blazer chest */}
          <path d={`M -24 ${yT + 2} L -36 ${yT + 36} L -5 ${yT + h * 0.58} Z M 24 ${yT + 2} L 36 ${yT + 36} L 5 ${yT + h * 0.58} Z`} fill="rgba(16,12,24,0.22)" />
          {/* Sharp tailored notched lapels */}
          <path d={`M -22 ${yT - 4} L -5 ${yT + h * 0.55} L -32 ${yT + 34} L -24 ${yT + 22} L -31 ${yT + 16} Z`} fill={shade(c, -0.14)} {...S} />
          <path d={`M 22 ${yT - 4} L 5 ${yT + h * 0.55} L 32 ${yT + 34} L 24 ${yT + 22} L 31 ${yT + 16} Z`} fill={shade(c, -0.16)} {...S} />
          {/* Subtle lapel highlight seam */}
          <path d={`M -20 ${yT + 2} L -9 ${yT + h * 0.46}`} stroke={cHi} strokeWidth={1.6} opacity={0.5} />
          {/* Breast welt pocket + folded silk pocket square */}
          <path d={`M ${w * 0.16} ${yT + h * 0.30} L ${w * 0.24} ${yT + h * 0.22} L ${w * 0.31} ${yT + h * 0.30} Z`} fill="#fff8ec" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <rect x={w * 0.14} y={yT + h * 0.30} width={w * 0.21} height={5.5} rx={1.5} fill={cLo} stroke={INK} strokeWidth={1.8} />
          {/* Tailored center button seam + metallic suit buttons + waist flap pockets */}
          <line x1={0} y1={yT + h * 0.56} x2={0} y2={yB + 6} stroke={INK} strokeWidth={2.4} />
          <circle cx={-6} cy={yT + h * 0.65} r={3.6} fill={cDeep} stroke={INK} strokeWidth={1.8} />
          <circle cx={-6} cy={yT + h * 0.80} r={3.6} fill={cDeep} stroke={INK} strokeWidth={1.8} />
          <rect x={-w * 0.38} y={yT + h * 0.66} width={w * 0.24} height={7} rx={2} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <rect x={w * 0.14} y={yT + h * 0.66} width={w * 0.24} height={7} rx={2} fill={cLo} stroke={INK} strokeWidth={2.0} />
        </g>
      );
    case "jacket": {
      const scarfCol = ch.accentColor ?? "#f2b83e";
      return (
        <g>
          {/* Layered inner crew-neck tee visible behind open jacket zip */}
          <rect x={-13} y={yT - 2} width={26} height={h + 10} fill="#f0ece4" stroke={INK} strokeWidth={2.2} />
          <path d={`M -11 ${yT + 4} Q 0 ${yT + 14} 11 ${yT + 4}`} fill="none" stroke="#c8c0b4" strokeWidth={2.4} />
          {/* Metallic zipper edges */}
          <line x1={-12} y1={yT + 10} x2={-12} y2={yB + 4} stroke="#d4d8e2" strokeWidth={2.2} strokeDasharray="3 3" />
          <line x1={12} y1={yT + 10} x2={12} y2={yB + 4} stroke="#d4d8e2" strokeWidth={2.2} strokeDasharray="3 3" />
          {/* Structured jacket lapels & shoulder seams */}
          <path d={`M -12 ${yT + 14} L -34 ${yT + 34} L -26 ${yT + 4} L -10 ${yT - 2} Z`} fill={cHi} {...S} />
          <path d={`M 12 ${yT + 14} L 34 ${yT + 34} L 26 ${yT + 4} L 10 ${yT - 2} Z`} fill={cHi} {...S} />
          {/* Utility patch pockets with buttoned top flaps & cast shadows */}
          <rect x={-w * 0.40} y={yT + h * 0.56} width={w * 0.26} height={h * 0.24} rx={4} fill={cLo} {...S} strokeWidth={2.2} />
          <rect x={-w * 0.40} y={yT + h * 0.56} width={w * 0.26} height={h * 0.08} rx={2} fill={shade(c, -0.10)} {...S} strokeWidth={2.0} />
          <rect x={w * 0.14} y={yT + h * 0.56} width={w * 0.26} height={h * 0.24} rx={4} fill={cLo} {...S} strokeWidth={2.2} />
          <rect x={w * 0.14} y={yT + h * 0.56} width={w * 0.26} height={h * 0.08} rx={2} fill={shade(c, -0.10)} {...S} strokeWidth={2.0} />
          {[0.40, 0.58, 0.76].map((f) => (
            <circle key={f} cx={16} cy={yT + h * f} r={3.4} fill="#f0ba46" stroke={INK} strokeWidth={1.8} />
          ))}
          {/* Cozy draped knit scarf with fold lines & shadow */}
          <path d={`M -34 ${yT + 4} Q 0 ${yT + 36} 34 ${yT + 4} L 30 ${yT + 22} Q 0 ${yT + 38} -30 ${yT + 22} Z`} fill="rgba(20,14,26,0.22)" />
          <path d={`M -34 ${yT - 2} Q 0 ${yT + 22} 34 ${yT - 2} L 28 ${yT + 18} Q 0 ${yT + 32} -28 ${yT + 18} Z`} fill={scarfCol} {...S} />
          <path d={`M -20 ${yT + 11} Q 0 ${yT + 21} 20 ${yT + 11}`} stroke={shade(scarfCol, -0.22)} strokeWidth={2.0} fill="none" opacity={0.7} />
          <path d={`M -4 ${yT + 20} L -14 ${yT + 50} L -2 ${yT + 46} L 6 ${yT + 22} Z`} fill={shade(scarfCol, -0.12)} {...S} strokeWidth={2.2} />
          <path d={`M 6 ${yT + 20} L 18 ${yT + 48} L 4 ${yT + 44} L -2 ${yT + 20} Z`} fill={scarfCol} {...S} strokeWidth={2.2} />
        </g>
      );
    }
    case "overalls":
      return (
        <g>
          <path d={`M -${w} ${yT + h * 0.42} L -${w * 0.3} ${yT + h * 0.42} L -${w * 0.3} ${yT + h * 0.2} L ${w * 0.3} ${yT + h * 0.2} L ${w * 0.3} ${yT + h * 0.42} L ${w} ${yT + h * 0.42} L ${w} ${yB + 20} L -${w} ${yB + 20} Z`} fill="#3b67ae" {...S} />
          <path d={`M -${w * 0.29} ${yT + h * 0.22} L -${w * 0.34} ${yT} M ${w * 0.29} ${yT + h * 0.22} L ${w * 0.34} ${yT}`} stroke="#3b67ae" strokeWidth={9.5} />
          <path d={`M -${w * 0.29} ${yT + h * 0.22} L -${w * 0.34} ${yT} M ${w * 0.29} ${yT + h * 0.22} L ${w * 0.34} ${yT}`} stroke="#6f97d4" strokeWidth={1.6} strokeDasharray="4 4" />
          <circle cx={-w * 0.24} cy={yT + h * 0.26} r={4.5} fill="#f2c230" stroke={INK} strokeWidth={1.8} />
          <circle cx={w * 0.24} cy={yT + h * 0.26} r={4.5} fill="#f2c230" stroke={INK} strokeWidth={1.8} />
          <rect x={-w * 0.16} y={yT + h * 0.31} width={w * 0.32} height={h * 0.18} rx={4} fill="#315896" {...S} strokeWidth={2.2} />
        </g>
      );
    case "apron":
      return (
        <g>
          <path d={`M -${w * 0.32} ${yT + h * 0.12} L ${w * 0.32} ${yT + h * 0.12} L ${w * 0.40} ${yB + 10} L -${w * 0.40} ${yB + 10} Z`} fill="#faf9f4" {...S} />
          <path d={`M -${w * 0.32} ${yT + h * 0.12} L -${w * 0.20} ${yT - 6} M ${w * 0.32} ${yT + h * 0.12} L ${w * 0.20} ${yT - 6}`} stroke="#faf9f4" strokeWidth={5.5} />
          <rect x={-w * 0.18} y={yT + h * 0.54} width={w * 0.36} height={h * 0.18} rx={4} fill="#ecebe4" {...S} strokeWidth={2.2} />
          <line x1={-w * 0.35} y1={yT + h * 0.46} x2={w * 0.35} y2={yT + h * 0.46} stroke="#d4d2c8" strokeWidth={2.5} />
          {tie}
          {bow ?? <Bowtie x={0} y={yT + 10} color="#d8342c" small />}
        </g>
      );
    case "uniform":
      return (
        <g>
          {/* Epaulet shoulder straps */}
          <rect x={-w * 0.44} y={yT + 4} width={w * 0.20} height={8} rx={3} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <rect x={w * 0.24} y={yT + 4} width={w * 0.20} height={8} rx={3} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <path d={`M -20 ${yT - 2} L 0 ${yT + 22} L 20 ${yT - 2}`} fill={cDeep} {...S} />
          {/* Dual breast flap pockets */}
          <rect x={-w * 0.36} y={yT + h * 0.24} width={w * 0.24} height={h * 0.16} rx={3} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <rect x={w * 0.12} y={yT + h * 0.24} width={w * 0.24} height={h * 0.16} rx={3} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <line x1={0} y1={yT + 22} x2={0} y2={yT + h * 0.78} stroke={INK} strokeWidth={2.2} />
          {[0.32, 0.50, 0.66].map((f) => (
            <circle key={f} cx={0} cy={yT + h * f} r={3.8} fill="#e9c04a" stroke={INK} strokeWidth={1.8} />
          ))}
          <rect x={-w} y={yT + h * 0.77} width={w * 2} height={12} fill="#1b1a20" stroke={INK} strokeWidth={2.0} />
          <rect x={-9} y={yT + h * 0.76} width={18} height={14} rx={2.5} fill="#e9c04a" stroke={INK} strokeWidth={2.0} />
          <Star x={-w * 0.24} y={yT + h * 0.31} r={8.5} />
          {tie}
        </g>
      );
    case "dress":
      return (
        <g>
          {/* Tailored scoop/collared neckline */}
          <path d={`M -22 ${yT - 2} Q 0 ${yT + 18} 22 ${yT - 2}`} fill="none" stroke={cDeep} strokeWidth={4.0} />
          <path d={`M -18 ${yT + 2} Q 0 ${yT + 15} 18 ${yT + 2}`} fill="none" stroke="#fff6ea" strokeWidth={1.8} opacity={0.6} />
          {/* Flowing pleated skirt drapery folds */}
          {[-0.28, -0.10, 0.10, 0.28].map((f, idx) => (
            <path
              key={f}
              d={`M ${w * f * 0.85} ${yT + h * 0.48} Q ${w * f * 1.1} ${yT + h * 0.74} ${w * f * 1.2} ${yB + 6}`}
              stroke={idx % 2 === 0 ? cDeep : cHi}
              strokeWidth={2.4}
              fill="none"
              opacity={0.48}
            />
          ))}
          {/* Tied satin waist sash with drop shadow */}
          <path d={`M -${w} ${yT + h * 0.44} Q 0 ${yT + h * 0.52} ${w} ${yT + h * 0.44} L ${w} ${yT + h * 0.51} Q 0 ${yT + h * 0.58} -${w} ${yT + h * 0.51} Z`} fill={cDeep} stroke={INK} strokeWidth={2.2} />
          <circle cx={0} cy={yT + h * 0.51} r={5.5} fill={cHi} stroke={INK} strokeWidth={2.0} />
          {bow}
        </g>
      );
    case "labcoat":
      return (
        <g>
          <rect x={-w} y={yT - 10} width={w * 2} height={h + 30} fill="#f6f5f1" />
          <path d={`M -16 ${yT - 4} L 0 ${yT + h * 0.45} L 16 ${yT - 4} Z`} fill={c} {...S} />
          {tie}
          <path d={`M -16 ${yT - 4} L -4 ${yT + h * 0.48} L -30 ${yT + 26} Z M 16 ${yT - 4} L 4 ${yT + h * 0.48} L 30 ${yT + 26} Z`} fill="#e4e4e0" {...S} />
          <path d={`M 0 ${yT + h * 0.48} L 0 ${yB + 10}`} stroke={INK} strokeWidth={2.4} />
          {[0.58, 0.74].map((f) => <circle key={f} cx={-6} cy={yT + h * f} r={3.0} fill="#d2d4dc" stroke={INK} strokeWidth={1.6} />)}
          <rect x={w * 0.14} y={yT + h * 0.30} width={w * 0.22} height={h * 0.15} rx={2} fill="#e8e8e4" {...S} strokeWidth={2.2} />
          <path d={`M ${w * 0.20} ${yT + h * 0.30} l 0 -11 M ${w * 0.27} ${yT + h * 0.30} l 0 -9`} stroke="#2a6fd6" strokeWidth={3.2} strokeLinecap="round" />
        </g>
      );
    case "prisoner":
      return (
        <g>
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={-w} y={yT + i * (h / 7)} width={w * 2} height={h / 14} fill={shade(c, -0.45)} opacity={0.85} />
          ))}
          <rect x={w * 0.08} y={yT + h * 0.26} width={w * 0.3} height={14} fill="#fff" {...S} strokeWidth={2.0} />
        </g>
      );
    case "tshirt":
      return (
        <g>
          {/* Ribbed crew neckline with inner throat shadow */}
          <path d={`M -23 ${yT - 2} Q 0 ${yT + 18} 23 ${yT - 2}`} fill="none" stroke={cDeep} strokeWidth={7.5} />
          <path d={`M -21 ${yT - 2} Q 0 ${yT + 15} 21 ${yT - 2}`} fill="none" stroke={cLo} strokeWidth={3.5} />
          {/* Shoulder seam stitching & subtle chest contour */}
          <path d={`M -${w * 0.44} ${yT + 16} L -22 ${yT + 2} M ${w * 0.44} ${yT + 16} L 22 ${yT + 2}`} stroke={cLo} strokeWidth={1.8} opacity={0.55} />
          <line x1={-w} y1={yB - 8} x2={w} y2={yB - 8} stroke={cLo} strokeWidth={1.8} strokeDasharray="5 4" opacity={0.6} />
          {tie}
          {bow}
        </g>
      );
    case "hoodie":
      // v57 Sleek Claude-style cozy fleece jacket/pullover (clean draped cowl, gentle front placket & brass snaps — ZERO messy strings/boxy clutter!)
      return (
        <g>
          {/* Soft draped collar cowl */}
          <path d={`M -38 ${yT + 2} C -28 ${yT + 28} 28 ${yT + 28} 38 ${yT + 2} L 34 ${yT - 3} L -34 ${yT - 3} Z`} fill="rgba(22,14,34,0.18)" />
          <path d={`M -36 ${yT - 3} C -28 ${yT + 20} 28 ${yT + 20} 36 ${yT - 3} Q 0 ${yT + 8} -36 ${yT - 3} Z`} fill={shade(c, -0.14)} {...S} strokeWidth={2.2} />
          {/* Clean vertical coat/jacket seam + 3 refined buttons */}
          <line x1={0} y1={yT + 18} x2={0} y2={yB + 8} stroke={INK} strokeWidth={2.0} opacity={0.78} />
          {[0.34, 0.52, 0.70].map((f) => (
            <circle key={f} cx={8} cy={yT + h * f} r={3.2} fill="#f4d88c" stroke={INK} strokeWidth={1.6} />
          ))}
          {/* Subtle hand-warmer welt pockets */}
          <path d={`M -${w * 0.34} ${yT + h * 0.62} L -${w * 0.16} ${yT + h * 0.62} M ${w * 0.16} ${yT + h * 0.62} L ${w * 0.34} ${yT + h * 0.62}`} stroke={cDeep} strokeWidth={3.0} strokeLinecap="round" opacity={0.7} />
        </g>
      );
    case "vest":
      return (
        <g>
          <rect x={-w * 0.22} y={yT - 10} width={w * 0.44} height={h + 20} fill="#f7f4ec" />
          {tie}
          {bow}
          <path d={`M -${w * 0.22} ${yT} L -${w * 0.05} ${yT + h * 0.68} L -${w * 0.05} ${yB + 10} L -${w} ${yB + 10} L -${w} ${yT} Z`} fill={c} {...S} />
          <path d={`M ${w * 0.22} ${yT} L ${w * 0.05} ${yT + h * 0.68} L ${w * 0.05} ${yB + 10} L ${w} ${yB + 10} L ${w} ${yT} Z`} fill={c} {...S} />
          {[0.60, 0.74].map((f) => (
            <circle key={f} cx={w * 0.11} cy={yT + h * f} r={3.2} fill={INK} />
          ))}
        </g>
      );
    case "sweater":
      return (
        <g>
          {/* Cozy ribbed collar */}
          <path d={`M -25 ${yT - 2} Q 0 ${yT + 18} 25 ${yT - 2}`} fill="none" stroke={cDeep} strokeWidth={8.5} />
          <path d={`M -22 ${yT - 1} Q 0 ${yT + 15} 22 ${yT - 1}`} fill="none" stroke={cLo} strokeWidth={4.5} />
          {/* Subtle woven knit pattern & ribbed hem */}
          <path d={`M -${w} ${yT + h * 0.42} L ${w} ${yT + h * 0.42}`} stroke={cHi} strokeWidth={7} strokeDasharray="10 7" opacity={0.55} />
          <path d={`M -${w} ${yT + h * 0.50} L ${w} ${yT + h * 0.50}`} stroke={cLo} strokeWidth={3} strokeDasharray="6 6" opacity={0.55} />
          <rect x={-w} y={yB - 15} width={w * 2} height={18} fill={shade(c, -0.14)} stroke={INK} strokeWidth={2.2} />
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={i} x1={-w + i * (w / 5.5)} y1={yB - 14} x2={-w + i * (w / 5.5)} y2={yB + 3} stroke={cDeep} strokeWidth={1.8} opacity={0.65} />
          ))}
        </g>
      );
    case "spacesuit":
      return (
        <g>
          <rect x={-w} y={yT - 10} width={w * 2} height={h + 30} fill="#f0f2f6" />
          <rect x={-w * 0.26} y={yT + h * 0.25} width={w * 0.52} height={h * 0.28} rx={6} fill="#c9ced6" {...S} />
          <circle cx={-w * 0.12} cy={yT + h * 0.34} r={4.5} fill="#d8342c" />
          <circle cx={w * 0.04} cy={yT + h * 0.34} r={4.5} fill="#2fa84f" />
          <rect x={-w * 0.18} y={yT + h * 0.42} width={w * 0.36} height={5.5} fill="#2a6fd6" />
          <rect x={-w} y={yT + h * 0.72} width={w * 2} height={10} fill={c} />
        </g>
      );
    case "robe":
      return (
        <g>
          <path d={`M -18 ${yT - 4} L 10 ${yB + 10}`} stroke={cDeep} strokeWidth={5.0} />
          <rect x={-w} y={yT + h * 0.55} width={w * 2} height={12} fill={shade(c, 0.35)} {...S} strokeWidth={2.4} />
        </g>
      );
    case "jersey":
      return (
        <g>
          <path d={`M -22 ${yT - 2} L 0 ${yT + 18} L 22 ${yT - 2}`} fill="none" stroke="#ffffff" strokeWidth={6} />
          <text x={0} y={yT + h * 0.62} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={44} fill="#ffffff" stroke={INK} strokeWidth={5.5} strokeLinejoin="round" paintOrder="stroke" style={{ letterSpacing: 1 }} textRendering="geometricPrecision">
            {Math.floor(hashStr(c) * 98 + 1)}
          </text>
        </g>
      );
    case "stripedTee": {
      // v57 Refined Claude-style storybook coat/cardigan with soft draped scarf & twin brass buttons (ZERO loud zebra jail stripes!)
      const scarfCol = ch.accentColor ?? "#e8ba4a";
      return (
        <g>
          {/* Subtle soft horizontal woven knit bands */}
          {[0.32, 0.56, 0.78].map((f, i) => (
            <rect key={i} x={-w} y={yT + h * f} width={w * 2} height={4.5} fill={scarfCol} opacity={0.26} />
          ))}
          {/* Clean center seam + twin vertical rows of dainty brass buttons (Claude trench-coat signature!) */}
          <line x1={0} y1={yT + 24} x2={0} y2={yB + 8} stroke={INK} strokeWidth={2.0} opacity={0.68} />
          {[0.38, 0.56, 0.74].map((f) => (
            <g key={f}>
              <circle cx={-10} cy={yT + h * f} r={3.2} fill="#f4d88c" stroke={INK} strokeWidth={1.6} />
              <circle cx={10} cy={yT + h * f} r={3.2} fill="#f4d88c" stroke={INK} strokeWidth={1.6} />
            </g>
          ))}
          {/* Cozy warm scarf draped cleanly at collar */}
          <path d={`M -34 ${yT - 2} Q 0 ${yT + 20} 34 ${yT - 2} L 28 ${yT + 14} Q 0 ${yT + 28} -28 ${yT + 14} Z`} fill={scarfCol} {...S} strokeWidth={2.2} />
          <path d={`M -18 ${yT + 14} L -22 ${yT + 48} L -8 ${yT + 46} L -5 ${yT + 16} Z`} fill={shade(scarfCol, -0.08)} {...S} strokeWidth={2.0} />
        </g>
      );
    }
    case "trenchCoat": {
      const scarfCol = ch.accentColor ?? "#e8ae36";
      return (
        <g>
          {/* Center tailored seam & double-breasted polished brass buttons */}
          <line x1={0} y1={yT + 18} x2={0} y2={yB + 10} stroke={INK} strokeWidth={2.6} />
          {[0.36, 0.52, 0.68].map((f) => (
            <g key={f}>
              <circle cx={-12} cy={yT + h * f} r={4.0} fill="#f2d694" stroke={INK} strokeWidth={2.0} />
              <circle cx={12} cy={yT + h * f} r={4.0} fill="#f2d694" stroke={INK} strokeWidth={2.0} />
            </g>
          ))}
          {/* Two clean horizontal welt pockets */}
          <rect x={-w * 0.42} y={yT + h * 0.56} width={w * 0.24} height={6} rx={2} fill={cLo} stroke={INK} strokeWidth={2.0} />
          <rect x={w * 0.18} y={yT + h * 0.56} width={w * 0.24} height={6} rx={2} fill={cLo} stroke={INK} strokeWidth={2.0} />
          {/* Signature warm cozy scarf draped neatly down one side */}
          <path d={`M -34 ${yT - 2} Q 0 ${yT + 22} 34 ${yT - 2} L 28 ${yT + 16} Q 0 ${yT + 30} -28 ${yT + 16} Z`} fill={scarfCol} {...S} />
          <path d={`M -20 ${yT + 16} L -26 ${yT + 66} L -10 ${yT + 64} L -6 ${yT + 18} Z`} fill={shade(scarfCol, -0.08)} {...S} strokeWidth={2.4} />
          <line x1={-22} y1={yT + 56} x2={-12} y2={yT + 56} stroke={shade(scarfCol, -0.32)} strokeWidth={2.2} />
        </g>
      );
    }
    case "cardigan": {
      const bowCol = ch.bowtie ?? ch.accentColor ?? "#b8322c";
      return (
        <g>
          {/* Vertical woven rib texture */}
          {[-0.36, -0.24, -0.12, 0.12, 0.24, 0.36].map((f) => (
            <line key={f} x1={w * f} y1={yT + 4} x2={w * f} y2={yB - 10} stroke={cLo} strokeWidth={2.0} opacity={0.42} />
          ))}
          {/* Crisp white dress shirt V-insert under cardigan */}
          <path d={`M -20 ${yT - 4} L 0 ${yT + h * 0.44} L 20 ${yT - 4} Z`} fill="#fbfaf5" {...S} />
          <Bowtie x={0} y={yT + 12} color={bowCol} small />
          <line x1={0} y1={yT + h * 0.44} x2={0} y2={yB + 8} stroke={INK} strokeWidth={2.6} />
          {[0.52, 0.65, 0.78].map((f) => (
            <circle key={f} cx={5} cy={yT + h * f} r={3.8} fill="#5c3a22" stroke={INK} strokeWidth={1.8} />
          ))}
          <rect x={-w} y={yB - 14} width={w * 2} height={18} fill={shade(c, -0.40)} stroke={INK} strokeWidth={2.2} />
        </g>
      );
    }
    case "zipJacket": {
      const accent = ch.accentColor ?? "#f2782e";
      return (
        <g>
          {/* Inner cream tee peeking at V-neck */}
          <path d={`M -16 ${yT - 2} L 0 ${yT + 30} L 16 ${yT - 2} Z`} fill="#f5f3ee" {...S} strokeWidth={2.2} />
          {/* Full metallic center zipper + bright zip pull */}
          <line x1={0} y1={yT + 28} x2={0} y2={yB - 8} stroke="#2a2430" strokeWidth={4.2} />
          <line x1={0} y1={yT + 28} x2={0} y2={yB - 8} stroke="#dce2ec" strokeWidth={2.0} strokeDasharray="3 3" />
          <rect x={-4} y={yT + 26} width={8} height={12} rx={2.5} fill={accent} stroke={INK} strokeWidth={1.8} />
          {/* Sporty chest stripe badge & diagonal hand pockets */}
          <path d={`M ${w * 0.14} ${yT + h * 0.30} L ${w * 0.34} ${yT + h * 0.30} L ${w * 0.34} ${yT + h * 0.40}`} fill="none" stroke={accent} strokeWidth={4.0} strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M -${w * 0.36} ${yT + h * 0.54} L -${w * 0.20} ${yT + h * 0.78} M ${w * 0.36} ${yT + h * 0.54} L ${w * 0.20} ${yT + h * 0.78}`} stroke={INK} strokeWidth={3.0} strokeLinecap="round" />
          <rect x={-w} y={yB - 15} width={w * 2} height={18} fill={cLo} stroke={INK} strokeWidth={2.4} />
        </g>
      );
    }
    case "aoDai": {
      const trim = ch.accentColor ?? "#f6d155";
      return (
        <g>
          {/* High standing Vietnamese Mandarin collar (cổ đứng áo dài) */}
          <path d={`M -20 ${yT - 6} Q 0 ${yT + 6} 20 ${yT - 6} L 22 ${yT + 12} Q 0 ${yT + 22} -22 ${yT + 12} Z`} fill={cHi} {...S} />
          <path d={`M -16 ${yT + 4} Q 0 ${yT + 12} 16 ${yT + 4}`} fill="none" stroke={trim} strokeWidth={2.2} />
          {/* Diagonal side-button brocade seam (tà cài khuy chéo) */}
          <path d={`M 18 ${yT + 12} Q 34 ${yT + 26} 36 ${yT + h * 0.52}`} fill="none" stroke={trim} strokeWidth={3.4} strokeLinecap="round" />
          {[0.20, 0.32, 0.44].map((f) => (
            <circle key={f} cx={33} cy={yT + h * f} r={2.8} fill={trim} stroke={INK} strokeWidth={1.4} />
          ))}
          {/* Delicate golden lotus motif on chest & graceful split panel hem */}
          <path d={`M -10 ${yT + h * 0.36} Q 0 ${yT + h * 0.24} 10 ${yT + h * 0.36} Q 0 ${yT + h * 0.44} -10 ${yT + h * 0.36} Z`} fill={trim} stroke={INK} strokeWidth={1.6} opacity={0.9} />
          <path d={`M -16 ${yT + h * 0.38} Q -6 ${yT + h * 0.34} 0 ${yT + h * 0.40} Q 6 ${yT + h * 0.34} 16 ${yT + h * 0.38}`} fill="none" stroke={trim} strokeWidth={2.4} strokeLinecap="round" />
          <line x1={-w} y1={yB - 8} x2={w} y2={yB - 8} stroke={trim} strokeWidth={3.6} />
        </g>
      );
    }
    case "royalRobe": {
      const gold = ch.accentColor ?? "#f6c940";
      return (
        <g>
          {/* Imperial crossed-lapel robe (hoàng bào vạt chéo) with wide golden brocade border */}
          <path d={`M -26 ${yT - 4} L 28 ${yT + h * 0.62} L 14 ${yT + h * 0.66} L -36 ${yT + 8} Z`} fill={gold} {...S} />
          <path d={`M 26 ${yT - 4} L -4 ${yT + h * 0.32} L 8 ${yT + h * 0.38} L 34 ${yT + 6} Z`} fill={shade(gold, -0.14)} {...S} />
          {/* Golden dragon-cloud chest medallion */}
          <circle cx={0} cy={yT + h * 0.40} r={14} fill={gold} stroke={INK} strokeWidth={2.4} />
          <circle cx={0} cy={yT + h * 0.40} r={7.5} fill={c} stroke={INK} strokeWidth={1.8} />
          {/* Ornate jade-buckled imperial waist belt */}
          <rect x={-w} y={yT + h * 0.56} width={w * 2} height={15} fill="#5e1b18" stroke={INK} strokeWidth={2.6} />
          <rect x={-14} y={yT + h * 0.54} width={28} height={19} rx={4} fill={gold} stroke={INK} strokeWidth={2.4} />
          <rect x={-7} y={yT + h * 0.57} width={14} height={13} rx={2.5} fill="#2bb58a" stroke={INK} strokeWidth={1.8} />
          {/* Gold embroidered bottom wave trim */}
          <rect x={-w} y={yB - 14} width={w * 2} height={14} fill={gold} stroke={INK} strokeWidth={2.2} />
        </g>
      );
    }
    case "aoBaBa": {
      // Iconic Southern Vietnamese Áo Bà Ba + checkered Khăn Rằn scarf around the collar!
      const scarf = ch.accentColor ?? "#f8f6f0";
      return (
        <g>
          {/* Classic center vertical button placket + twin lower front patch pockets */}
          <line x1={0} y1={yT + 20} x2={0} y2={yB} stroke={INK} strokeWidth={2.6} />
          {[0.34, 0.50, 0.66, 0.80].map((f) => (
            <circle key={f} cx={0} cy={yT + h * f} r={3.0} fill="#f4f0e4" stroke={INK} strokeWidth={1.6} />
          ))}
          <rect x={-w * 0.42} y={yT + h * 0.58} width={w * 0.30} height={h * 0.24} rx={4} fill={cLo} {...S} strokeWidth={2.0} />
          <rect x={w * 0.12} y={yT + h * 0.58} width={w * 0.30} height={h * 0.24} rx={4} fill={cLo} {...S} strokeWidth={2.0} />
          {/* Iconic black-and-white checkered Khăn Rằn draped neatly across the shoulders */}
          <path d={`M -34 ${yT - 2} Q 0 ${yT + 22} 34 ${yT - 2} L 28 ${yT + 14} Q 0 ${yT + 30} -28 ${yT + 14} Z`} fill={scarf} {...S} />
          <path d={`M -22 ${yT + 14} L -28 ${yT + 56} L -14 ${yT + 56} L -10 ${yT + 18} Z`} fill={scarf} {...S} strokeWidth={2.2} />
          <path d={`M 22 ${yT + 14} L 28 ${yT + 52} L 14 ${yT + 52} L 10 ${yT + 18} Z`} fill={scarf} {...S} strokeWidth={2.2} />
          {[-22, -10, 2, 14, 24].map((sx0) => (
            <line key={sx0} x1={sx0} y1={yT + 3} x2={sx0 - 4} y2={yT + 20} stroke="#1d1b24" strokeWidth={3.0} opacity={0.82} />
          ))}
          <line x1={-25} y1={yT + 34} x2={-13} y2={yT + 34} stroke="#1d1b24" strokeWidth={3.2} />
          <line x1={13} y1={yT + 32} x2={25} y2={yT + 32} stroke="#1d1b24" strokeWidth={3.2} />
        </g>
      );
    }
    case "streetHoodie": {
      // Bold Gen-Z colorblock streetwear hoodie with hood drawstrings, front kangaroo pocket & chest emblem
      const pop = ch.accentColor ?? "#facc15";
      return (
        <g>
          {/* Contrast colorblock upper chest yoke */}
          <rect x={-w} y={yT - 4} width={w * 2} height={h * 0.34} fill={cLo} />
          <line x1={-w} y1={yT + h * 0.30} x2={w} y2={yT + h * 0.30} stroke={pop} strokeWidth={5.0} />
          {/* Cozy hood collar & dangling white drawstrings with metal aglets */}
          <path d={`M -26 ${yT - 2} Q 0 ${yT + 20} 26 ${yT - 2}`} fill="none" stroke={INK} strokeWidth={3.6} strokeLinecap="round" />
          <line x1={-10} y1={yT + 10} x2={-12} y2={yT + 42} stroke="#f8fafc" strokeWidth={3.4} strokeLinecap="round" />
          <line x1={10} y1={yT + 10} x2={12} y2={yT + 38} stroke="#f8fafc" strokeWidth={3.4} strokeLinecap="round" />
          <circle cx={-12} cy={yT + 42} r={2.6} fill={pop} stroke={INK} strokeWidth={1.4} />
          <circle cx={12} cy={yT + 38} r={2.6} fill={pop} stroke={INK} strokeWidth={1.4} />
          {/* Kangaroo pouch pocket */}
          <path d={`M -${w * 0.36} ${yT + h * 0.56} L ${w * 0.36} ${yT + h * 0.56} L ${w * 0.42} ${yB - 14} L -${w * 0.42} ${yB - 14} Z`} fill={cLo} {...S} strokeWidth={2.2} />
          {/* Streetwear bolt emblem */}
          <path d={`M ${w * 0.16} ${yT + h * 0.37} L ${w * 0.28} ${yT + h * 0.37} L ${w * 0.21} ${yT + h * 0.45} L ${w * 0.30} ${yT + h * 0.45} L ${w * 0.15} ${yT + h * 0.54}`} fill="none" stroke={pop} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    }
    case "chefApron": {
      // Warm Vietnamese baker / street-chef apron over white shirt with red neckerchief & pocket utensils
      const apronCol = ch.accentColor ?? "#faf8f4";
      return (
        <g>
          {/* Red chef neckerchief */}
          <path d={`M -22 ${yT - 2} L 0 ${yT + 24} L 22 ${yT - 2} Z`} fill="#d9322a" {...S} />
          {/* Apron straps & full bib */}
          <line x1={-22} y1={yT + 2} x2={-22} y2={yT + 34} stroke={INK} strokeWidth={4.2} />
          <line x1={22} y1={yT + 2} x2={22} y2={yT + 34} stroke={INK} strokeWidth={4.2} />
          <rect x={-w * 0.44} y={yT + 26} width={w * 0.88} height={h - 32} rx={6} fill={apronCol} {...S} strokeWidth={2.6} />
          {/* Crisp apron vertical stripes */}
          {[-0.28, -0.14, 0, 0.14, 0.28].map((f) => (
            <line key={f} x1={w * f} y1={yT + 28} x2={w * f} y2={yB - 10} stroke={cLo} strokeWidth={2.2} opacity={0.42} />
          ))}
          {/* Center waist pocket with wooden spoon handle peeking out */}
          <line x1={10} y1={yT + h * 0.44} x2={16} y2={yT + h * 0.62} stroke="#b8783e" strokeWidth={5.2} strokeLinecap="round" />
          <rect x={-w * 0.32} y={yT + h * 0.56} width={w * 0.64} height={h * 0.24} rx={4} fill={shade(apronCol, -0.06)} {...S} strokeWidth={2.2} />
        </g>
      );
    }
    case "policeVn": {
      // Crisp Vietnamese traffic/security officer uniform with red-gold epaulets, twin flap pockets & gold badge star
      const gold = ch.accentColor ?? "#f6c940";
      return (
        <g>
          {/* Red-and-gold shoulder epaulets */}
          <rect x={-w * 0.48} y={yT - 2} width={w * 0.30} height={11} rx={3} fill="#c82b24" stroke={INK} strokeWidth={2.0} />
          <rect x={w * 0.18} y={yT - 2} width={w * 0.30} height={11} rx={3} fill="#c82b24" stroke={INK} strokeWidth={2.0} />
          <circle cx={-w * 0.33} cy={yT + 3.5} r={2.6} fill={gold} />
          <circle cx={w * 0.33} cy={yT + 3.5} r={2.6} fill={gold} />
          {/* Folded uniform collar + dark tie */}
          <path d={`M -22 ${yT - 2} L -12 ${yT + 20} L 0 ${yT + 10} Z`} fill={cHi} {...S} strokeWidth={2.2} />
          <path d={`M 22 ${yT - 2} L 12 ${yT + 20} L 0 ${yT + 10} Z`} fill={cHi} {...S} strokeWidth={2.2} />
          <Tie x={0} y={yT + 8} color="#28362a" h={h * 0.48} />
          {/* Twin buttoned chest flap pockets + gold star shield */}
          <rect x={-w * 0.42} y={yT + h * 0.32} width={w * 0.28} height={h * 0.22} rx={3} fill={cLo} {...S} strokeWidth={2.0} />
          <rect x={w * 0.14} y={yT + h * 0.32} width={w * 0.28} height={h * 0.22} rx={3} fill={cLo} {...S} strokeWidth={2.0} />
          <circle cx={w * 0.28} cy={yT + h * 0.23} r={7.5} fill={gold} stroke={INK} strokeWidth={2.0} />
          <circle cx={w * 0.28} cy={yT + h * 0.23} r={3.2} fill="#d82b24" />
          {/* Leather utility belt + brass buckle */}
          <rect x={-w} y={yB - 24} width={w * 2} height={13} fill="#3a2418" stroke={INK} strokeWidth={2.2} />
          <rect x={-10} y={yB - 25} width={20} height={15} rx={3} fill={gold} stroke={INK} strokeWidth={2.0} />
        </g>
      );
    }
  }
  return null;
};

const Tie: React.FC<{ x: number; y: number; color: string; h: number }> = ({ x, y, color, h }) => (
  <g>
    <path d={`M ${x - 7} ${y} L ${x + 7} ${y} L ${x + 5} ${y + 12} L ${x + 12} ${y + h} L ${x} ${y + h + 11} L ${x - 12} ${y + h} L ${x - 5} ${y + 12} Z`} fill={color} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    {/* Silk tie knot shadow & diagonal stripes */}
    <path d={`M ${x - 5} ${y + 12} L ${x + 5} ${y + 12}`} stroke={INK} strokeWidth={2.0} />
    <path d={`M ${x - 8} ${y + 30} L ${x + 8} ${y + 22} M ${x - 9} ${y + 52} L ${x + 9} ${y + 44}`} stroke={shade(color, -0.32)} strokeWidth={3.2} />
    <line x1={x - 3} y1={y + 16} x2={x - 6} y2={y + h - 8} stroke={shade(color, 0.30)} strokeWidth={2.0} opacity={0.48} />
  </g>
);

const Bowtie: React.FC<{ x: number; y: number; color: string; small?: boolean }> = ({ x, y, color, small }) => {
  const s = small ? 0.7 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M 0 0 L -25 -12 L -25 12 Z M 0 0 L 25 -12 L 25 12 Z" fill={color} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <line x1={-16} y1={-3} x2={-8} y2={-1} stroke={shade(color, 0.30)} strokeWidth={2.0} strokeLinecap="round" opacity={0.6} />
      <line x1={16} y1={-3} x2={8} y2={-1} stroke={shade(color, 0.30)} strokeWidth={2.0} strokeLinecap="round" opacity={0.6} />
      <rect x={-5.5} y={-6.5} width={11} height={13} rx={3} fill={shade(color, -0.10)} stroke={INK} strokeWidth={2.2} />
    </g>
  );
};

const Badge: React.FC<{ yT: number; w: number }> = ({ yT, w }) => (
  <g>
    <path d={`M -${w * 0.26} ${yT + 4} Q -${w * 0.2} ${yT + 60} -${w * 0.16} ${yT + 66}`} stroke="#d8342c" strokeWidth={4} fill="none" />
    <path d={`M -${w * 0.02} ${yT + 4} Q -${w * 0.08} ${yT + 60} -${w * 0.12} ${yT + 66}`} stroke="#d8342c" strokeWidth={4} fill="none" />
    <rect x={-w * 0.3} y={yT + 64} width={w * 0.34} height={w * 0.38} rx={5} fill="#ffffff" stroke={INK} strokeWidth={2.6} />
    <rect x={-w * 0.3} y={yT + 64} width={w * 0.34} height={9} rx={4} fill="#d8342c" />
    <circle cx={-w * 0.13} cy={yT + 64 + w * 0.17} r={6.5} fill="#f2c230" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <line key={i} x1={-w * 0.26 + i * 5} y1={yT + 64 + w * 0.28} x2={-w * 0.26 + i * 5} y2={yT + 64 + w * 0.34} stroke={INK} strokeWidth={1.8} />
    ))}
  </g>
);

const Glasses: React.FC<{ kind: "round" | "square" | "sunglasses" | "sportShades" | "heartShades" | "monocle"; look: number; tilt?: number }> = ({ kind, look, tilt = 0 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const ox = look * 12;
  if (kind === "heartShades") {
    const heartAt = (cx: number) =>
      `M ${cx} 13 C ${cx - 19} 1 ${cx - 21} -13 ${cx - 10} -15 C ${cx - 4} -16 ${cx} -11 ${cx} -8 C ${cx} -11 ${cx + 4} -16 ${cx + 10} -15 C ${cx + 21} -13 ${cx + 19} 1 ${cx} 13 Z`;
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} -1)` : undefined}>
        <line x1={ox - 7} y1={-5} x2={ox + 7} y2={-5} stroke={INK} strokeWidth={3.4} />
        <path d={heartAt(ox - 19.5)} fill="#ff4d79" stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
        <path d={heartAt(ox + 19.5)} fill="#ff4d79" stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
        <path d={`M ${ox - 28} -7 Q ${ox - 24} -11 ${ox - 20} -8 M ${ox + 11} -7 Q ${ox + 15} -11 ${ox + 19} -8`} stroke="#ffffff" strokeWidth={2.8} fill="none" strokeLinecap="round" opacity={0.78} />
      </g>
    );
  }
  if (kind === "monocle") {
    const mx = ox + 19;
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} -1)` : undefined}>
        {/* Aristocratic golden monocle with gleaming glass lens and delicate gold hanging chain */}
        <path d={`M ${mx + 15} 5 Q ${mx + 26} 24 ${mx + 14} 48`} fill="none" stroke="#eab308" strokeWidth={2.4} strokeDasharray="3 2" strokeLinecap="round" />
        <circle cx={mx} cy={-1} r={16} fill="rgba(215,240,255,0.24)" stroke="#eab308" strokeWidth={4.2} />
        <circle cx={mx} cy={-1} r={17.5} fill="none" stroke={INK} strokeWidth={1.8} />
        <path d={`M ${mx - 8} -8 L ${mx - 1} -1`} stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" opacity={0.72} />
      </g>
    );
  }
  if (kind === "sportShades") {
    const visorGradId = `svgVis${uid}`;
    const visorClipId = `svgVcl${uid}`;
    const visorPath = `M ${ox - 49} -11 Q ${ox} -16 ${ox + 49} -11 L ${ox + 45} 9 Q ${ox + 22} 22 ${ox + 5} 11 Q ${ox} 7 ${ox - 5} 11 Q ${ox - 22} 22 ${ox - 45} 9 Z`;
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} 1)` : undefined}>
        <defs>
          <linearGradient id={visorGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#141828" />
            <stop offset="0.48" stopColor="#1e315c" />
            <stop offset="0.72" stopColor="#3c66b0" />
            <stop offset="0.82" stopColor="#f5a64a" />
            <stop offset="0.91" stopColor="#5898e6" />
            <stop offset="1" stopColor="#1f2d52" />
          </linearGradient>
          <clipPath id={visorClipId}>
            <path d={visorPath} />
          </clipPath>
        </defs>
        {/* Sleek wrap-around glossy metallic sport visor shades */}
        <path d={visorPath} fill={`url(#${visorGradId})`} />
        <g clipPath={`url(#${visorClipId})`}>
          {/* Crisp top horizon rim reflection */}
          <path d={`M ${ox - 46} -6 Q ${ox} -10 ${ox + 46} -6`} stroke="#a8dcff" strokeWidth={2.6} fill="none" strokeLinecap="round" opacity={0.75} />
          {/* Diagonal glossy specular reflection bars */}
          <path d={`M ${ox - 34} -16 L ${ox - 16} 22 L ${ox - 6} 22 L ${ox - 24} -16 Z`} fill="#ffffff" opacity={0.28} />
          <path d={`M ${ox - 17} -16 L ${ox + 1} 22 L ${ox + 5} 22 L ${ox - 13} -16 Z`} fill="#ffffff" opacity={0.18} />
          {/* Warm sunset horizon gleam streak */}
          <path d={`M ${ox - 40} 7 Q ${ox} 11 ${ox + 40} 7`} stroke="#ffd28a" strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.85} />
        </g>
        <path d={visorPath} fill="none" stroke={INK} strokeWidth={4.2} strokeLinejoin="round" />
      </g>
    );
  }
  if (kind === "sunglasses")
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} 0)` : undefined}>
        <path d={`M ${ox - 40} -10 L ${ox - 4} -10 L ${ox - 8} 12 Q ${ox - 22} 19 ${ox - 36} 10 Z M ${ox + 4} -10 L ${ox + 40} -10 L ${ox + 36} 10 Q ${ox + 22} 19 ${ox + 8} 12 Z`} fill="#15161f" stroke={INK} strokeWidth={3.2} />
        <line x1={ox - 6} y1={-8} x2={ox + 6} y2={-8} stroke={INK} strokeWidth={3.2} />
        <path d={`M ${ox - 32} -6 L ${ox - 20} 6 M ${ox + 12} -6 L ${ox + 24} 6`} stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" opacity={0.46} />
      </g>
    );
  const r = 15.5;
  return (
    <g transform={tilt ? `rotate(${tilt} ${ox} -1)` : undefined} fill="rgba(225,240,255,0.16)" stroke={INK} strokeWidth={3.2} strokeLinejoin="round">
      {kind === "round" ? (
        <>
          <circle cx={ox - 19} cy={-1} r={r} />
          <circle cx={ox + 19} cy={-1} r={r} />
          <path d={`M ${ox - 27} -7 L ${ox - 21} -1 M ${ox + 11} -7 L ${ox + 17} -1`} stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" opacity={0.58} />
        </>
      ) : (
        <>
          <path d={`M ${ox - 37} -12 L ${ox - 5} -12 L ${ox - 7} 10 L ${ox - 34} 11 Z`} />
          <path d={`M ${ox + 5} -12 L ${ox + 37} -12 L ${ox + 34} 11 L ${ox + 7} 10 Z`} />
          <path d={`M ${ox - 31} -8 L ${ox - 24} -1 M ${ox + 11} -8 L ${ox + 18} -1`} stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" opacity={0.55} />
        </>
      )}
      <line x1={ox - 5} y1={-3} x2={ox + 5} y2={-3} />
    </g>
  );
};
