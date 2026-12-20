import React from "react";
import { INK, clamp, easeOut, hashStr, lerp, mix, shade } from "../theme";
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

function proceduralSquashY(pose: Pose, poseT: number | undefined, expression: Expression, exprAge: number | undefined, walking: number, walkPhase: number): number {
  let sq = 1;
  const pt = poseT ?? 1;
  if (pt >= 0 && pt < 1.35) {
    const u = clamp(pt / 1.35);
    const wave = Math.sin(u * Math.PI) * Math.exp(-u * 1.45);
    if (UPWARD_POP_POSES.has(pose)) sq *= 1 + 0.085 * wave;
    else if (WEIGHTY_SQUASH_POSES.has(pose)) sq *= 1 - 0.075 * wave;
    else sq *= 1 + 0.028 * wave;
  }
  if (exprAge !== undefined && exprAge >= 0 && exprAge < 10 && INTENSE_POP_EXPRS.has(expression)) {
    const eu = exprAge / 10;
    sq *= 1 + 0.036 * Math.sin(eu * Math.PI);
  }
  if (walking > 0.1) {
    sq *= 1 + Math.sin(walkPhase * 2) * (walking > 1.2 ? 0.030 : 0.016);
  }
  return clamp(sq, 0.86, 1.15);
}

/** Sleek tapered stylized streetwear/jacket torso silhouette (sloped shoulders + natural waist — NEVER a boxy slab or bean!) */
const bodyPath = (w: number, yT: number, yB: number, flare = 0) => {
  const h = yB - yT;
  const sw = w * 0.50;
  const ww = w * (0.43 + flare);
  return `M 0 ${yT}
    C ${sw * 0.52} ${yT} ${sw * 0.94} ${yT + h * 0.10} ${sw * 0.98} ${yT + h * 0.26}
    C ${sw * 1.00} ${yT + h * 0.56} ${ww * 1.04} ${yB - h * 0.15} ${ww} ${yB - h * 0.05}
    Q ${ww * 0.88} ${yB + 2} 0 ${yB + 2}
    Q ${-ww * 0.88} ${yB + 2} ${-ww} ${yB - h * 0.05}
    C ${-ww * 1.04} ${yB - h * 0.15} ${-sw * 1.00} ${yT + h * 0.56} ${-sw * 0.98} ${yT + h * 0.26}
    C ${-sw * 0.94} ${yT + h * 0.10} ${-sw * 0.52} ${yT} 0 ${yT} Z`;
};

/** Sculpted angular teen/adult anime-cartoon head silhouette centered cleanly over the neck pivot (ZERO round ball heads!) */
const headContourPath = (look: number): string => {
  if (look > 0) {
    // Balanced 3/4 angular profile: full cranium, sculpted jaw, chin (+4, 65) centered naturally over neck (x=0)!
    return `M -2 -66
      C 30 -66 52 -46 52 -15
      L 53 9
      C 52 26 42 42 24 55
      L 4 65
      C -6 66 -18 61 -30 51
      L -46 32
      C -53 21 -54 4 -54 -16
      C -54 -48 -33 -66 -2 -66 Z`;
  }
  // Balanced front-facing angular silhouette: angled temples, cheekbone taper, crisp V-chin (0, 65)
  return `M 0 -66
    C 33 -66 54 -46 54 -15
    L 52 13
    C 50 29 38 43 20 55
    L 0 65
    L -20 55
    C -38 43 -50 29 -52 13
    L -54 -15
    C -54 -46 -33 -66 0 -66 Z`;
};

/** Expressive sleek cartoon hand (natural relaxed contour, crisp pointing index, clenched grip, or splayed open hand). */
const HandSvg: React.FC<{
  pos: Vec;
  from: Vec;
  skin: string;
  shape: HandShape2D;
  side: number;
}> = ({ pos, from, skin, shape, side }) => {
  const dx = pos[0] - from[0];
  const dy = pos[1] - from[1];
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  const s = { fill: skin, stroke: INK, strokeWidth: 4.0, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (shape === "grip" || shape === "rim") {
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        <rect x={-4} y={-11} width={21} height={22} rx={8} {...s} />
        <line x1={7} y1={-9} x2={7} y2={9} stroke={INK} strokeWidth={2.4} />
        <line x1={12} y1={-8} x2={12} y2={8} stroke={INK} strokeWidth={2.2} />
        <path d={`M -2 ${-side * 9} Q 9 ${-side * 14} 13 ${-side * 3}`} fill={skin} stroke={INK} strokeWidth={3.8} strokeLinecap="round" />
      </g>
    );
  }
  if (shape === "point") {
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        {/* Curled lower fist + crisp extended pointing index finger */}
        <path d={`M -4 -9 Q 8 -11 14 -6 L 14 9 Q 6 12 -4 9 Z`} {...s} />
        <path d={`M 8 ${-side * 7} L 28 ${-side * 7} Q 32 ${-side * 4} 28 ${-side * 1} L 8 ${-side * 1} Z`} {...s} strokeWidth={3.6} />
        <path d={`M -1 ${-side * 8} Q 8 ${-side * 15} 12 ${-side * 7}`} fill={skin} stroke={INK} strokeWidth={3.6} strokeLinecap="round" />
      </g>
    );
  }
  if (shape === "relaxed") {
    // Sleek natural anime/cartoon resting hand (no fork-like splayed fingers when idle or talking!)
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        <path d={`M -5 -9 C 6 -12 18 -10 24 -4 C 26 2 22 9 14 10 C 6 11 -1 10 -5 8 Z`} {...s} />
        <path d={`M -1 ${-side * 8} Q 8 ${-side * 16} 14 ${-side * 10} Q 13 ${-side * 5} 6 ${-side * 4}`} {...s} strokeWidth={3.6} />
        <line x1={12} y1={-3} x2={20} y2={-2} stroke={INK} strokeWidth={2.2} strokeLinecap="round" opacity={0.75} />
        <line x1={11} y1={3} x2={18} y2={3.5} stroke={INK} strokeWidth={2.2} strokeLinecap="round" opacity={0.75} />
      </g>
    );
  }
  const spread = shape === "splay" ? 20 : 12;
  return (
    <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
      <path d="M -5 -9 Q 7 -12 13 -7 L 14 7 Q 7 12 -5 9 Z" {...s} />
      <path d={`M 0 ${-side * 8} L 9 ${-side * 18} Q 14 ${-side * 19} 14 ${-side * 13} L 6 ${-side * 6}`} {...s} strokeWidth={3.6} />
      {[-1.3, -0.45, 0.45, 1.3].map((fi, i) => (
        <g key={i} transform={`translate(11 ${fi * 4.4}) rotate(${fi * spread * 0.5})`}>
          <rect x={-1} y={-2.5} width={i === 1 || i === 2 ? 15 : 12.5} height={5.0} rx={2.5} fill={skin} stroke={INK} strokeWidth={3.0} />
        </g>
      ))}
    </g>
  );
};

/** Pure-code stylized sneaker planted flush on ground y=0 with crisp vulcanized sole and bendable toe orientation. */
const ShoeSvg: React.FC<{
  pos: Vec;
  angleDeg: number;
  color: string;
  look: number;
  side: number;
}> = ({ pos, angleDeg, color, look, side }) => {
  const dir = look > 0 ? 1 : side;
  const cx = pos[0] + dir * 7;
  const cy = pos[1] - 8;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${angleDeg}) scale(${dir} 1)`}>
      {/* Upper shoe body */}
      <path
        d="M -16 -12 L 4 -12 C 14 -12 24 -4 25 3 L -17 3 Z"
        fill={color}
        stroke={INK}
        strokeWidth={4.4}
        strokeLinejoin="round"
      />
      {/* Crisp white sneaker toe-cap & thick vulcanized sole flush with ground */}
      <path d="M 14 -6 C 21 -4 24 -1 25 3 L 14 3 Z" fill="#f7f2e8" stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
      <rect x={-18} y={2} width={44} height={7.5} rx={3.2} fill="#faf6ee" stroke={INK} strokeWidth={4.0} />
      <line x1={3} y1={-8} x2={9} y2={-6} stroke="#faf6ee" strokeWidth={2.8} strokeLinecap="round" />
      <line x1={6} y1={-4} x2={12} y2={-2} stroke="#faf6ee" strokeWidth={2.8} strokeLinecap="round" />
    </g>
  );
};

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

  // ---------------- pose blending (honors seated posture lock across upper-body beats!) ----------------
  const dropSeat = p.seatedDrop ?? 58;
  const target = poseDefFor(p.pose, !!p.seated, dropSeat);
  const from = p.prevPose ? poseDefFor(p.prevPose, p.prevSeated ?? !!p.seated, dropSeat) : target;
  const pt = easeOut(clamp(p.poseT ?? 1));
  const pd: PoseDef = lerpPose(from, target, pt);

  // ---------------- body metrics & continuous living idle ----------------
  const isSleepy = p.expression === "sleepy" || p.pose === "leanBack";
  const breathe = Math.sin(t * (isSleepy ? 1.55 : 2.5) + seed * 6) * (isSleepy ? 0.020 : 0.014);
  const idleSway = Math.sin(t * 1.4 + seed * 9) * (isSleepy ? 2.2 : 1.0);
  const drowsyNod = isSleepy ? Math.sin(t * 1.55 + seed * 6) * 4.5 : 0;
  const talkNod = p.talking ? Math.sin(t * 9.5 + seed * 4) * 3.4 + Math.sin(t * 3.1 + seed) * 1.4 : 0;
  const walking = p.walking ?? (p.pose === "walk" ? 1 : p.pose === "run" ? 1.8 : p.pose === "sprintRace" ? 2.1 : 0);
  const phase = p.walkDist !== undefined && walking > 0.05
    ? (p.walkDist / 0.85) * Math.PI * 2 + seed * 10
    : t * Math.PI * 2 * (walking > 1.2 ? 2.6 : 1.7) + seed * 10;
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
  const bob = p.bodyDropOverride !== undefined ? 0 : (walking ? Math.abs(Math.sin(phase)) * (walking > 1.2 ? 10 : 5) : 0) + actionBob + talkLift;

  const leg = b.leg;
  const drop = p.bodyDropOverride ?? pd.drop;
  const yB = -leg + 8 + drop - bob; // body bottom
  const yT = yB - b.bh * (1 + breathe); // body top
  const headR = 64 * b.head;
  const headY = yT - headR * 0.96; // Natural anatomical neck spacing between jaw and collar
  const shoulderY = yT + 26;
  const sx = b.bw * 0.41;
  const hipY = yB - 10;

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
  const foot = (lg: LegT, side: number, ph: number): { pos: Vec; liftNorm: number; stepX: number } => {
    const stride = walking ? (walking > 1.2 ? 42 : 28) : 0;
    const liftMax = walking ? (walking > 1.2 ? 30 : 16) : 0;
    const stepX = walking ? Math.sin(ph) * stride : 0;
    const swingUp = walking ? Math.max(0, -Math.cos(ph)) : 0;
    const liftY = swingUp * liftMax;
    const kickY =
      p.pose === "swim" || p.pose === "treadWater"
        ? Math.sin(t * 9.0 + (side > 0 ? Math.PI : 0)) * 18
        : p.pose === "climb"
          ? Math.max(0, Math.sin(t * 6.0 + (side > 0 ? Math.PI : 0))) * 26
          : p.pose === "floatZeroG"
            ? Math.sin(t * 2.1 + (side > 0 ? 1.8 : 0)) * 12
            : 0;
    return {
      pos: [side * (24 + lg.out) + (lg.dx ?? 0) + stepX, -lg.lift - liftY - kickY],
      liftNorm: swingUp,
      stepX,
    };
  };
  const tilt = p.bodyTiltOverride ?? (pd.tilt + (walking ? 2 : 0));
  const tiltRad = (tilt * Math.PI) / 180;
  const rotHip = (pt: Vec): Vec => {
    const dx = pt[0], dy = pt[1] - yB;
    return [dx * Math.cos(tiltRad) - dy * Math.sin(tiltRad), yB + dx * Math.sin(tiltRad) + dy * Math.cos(tiltRad)];
  };
  const lfObj = foot(pd.ll, -1, phase);
  const rfObj = foot(pd.rl, 1, phase + Math.PI);
  const lhip: Vec = rotHip([-b.bw * 0.22, hipY]);
  const rhip: Vec = rotHip([b.bw * 0.22, hipY]);

  const thighLen = leg * 0.57;
  const shinLen = leg * 0.57;
  const seated = drop > 30 && p.pose !== "meditate" && p.pose !== "rideBike" && p.pose !== "crawl" && p.pose !== "beg" && p.pose !== "collapse" && p.pose !== "buildFire" && p.pose !== "crouchPick" && p.pose !== "examineFloor";

  const resolveLeg = (hip: Vec, baseFoot: Vec, lg: LegT, side: number, liftNorm: number, customFoot?: Vec, customBend?: number): { path: string; foot: Vec } => {
    if (customFoot) {
      const knee = solveJoint2Bone(hip, customFoot, thighLen, shinLen, customBend ?? 1);
      return { path: jointedLimbPath(hip, knee, customFoot), foot: customFoot };
    }
    if (p.pose === "crouchPick" || p.pose === "examineFloor") {
      const planted: Vec = [baseFoot[0], 0];
      const knee = solveJoint2Bone(hip, planted, thighLen, shinLen, 1);
      return { path: jointedLimbPath(hip, knee, planted), foot: planted };
    }
    if (p.pose === "meditate") {
      const knee: Vec = [hip[0] + side * 38, hip[1] + 24];
      const f: Vec = [side * 10, hip[1] + 34];
      return { path: jointedLimbPath(hip, knee, f), foot: f };
    }
    if (p.pose === "rideBike") {
      const cyc = t * 8.5 + (side > 0 ? Math.PI : 0);
      const pedal: Vec = [hip[0] + 18 + Math.cos(cyc) * 20, Math.min(-6, hip[1] + 50 + Math.sin(cyc) * 16)];
      const knee = solveJoint2Bone(hip, pedal, leg * 0.50, leg * 0.50, 1);
      return { path: jointedLimbPath(hip, knee, pedal), foot: pedal };
    }
    if (seated) {
      if (look > 0) {
        const kx = hip[0] + (side > 0 ? 36 : 28);
        const ky = Math.min(-14, hip[1] + 12);
        const f: Vec = [kx + 4, 0];
        return { path: jointedLimbPath(hip, [kx, ky], f), foot: f };
      }
      const kx = hip[0] + side * 6;
      const ky = Math.min(-16, (hip[1] + baseFoot[1]) * 0.52);
      const f: Vec = [hip[0] + side * 8, 0];
      return { path: jointedLimbPath(hip, [kx, ky], f), foot: f };
    }
    if (walking > 0.1) {
      const knee = solveJoint2Bone(hip, baseFoot, thighLen, shinLen, 1);
      if (liftNorm > 0.05) {
        knee[0] += liftNorm * (walking > 1.2 ? 12 : 6);
        knee[1] -= liftNorm * (walking > 1.2 ? 10 : 4);
      }
      return { path: jointedLimbPath(hip, knee, baseFoot), foot: baseFoot };
    }
    const knee = solveJoint2Bone(hip, baseFoot, thighLen, shinLen, look > 0 ? 1 : side);
    return { path: jointedLimbPath(hip, knee, baseFoot), foot: baseFoot };
  };

  const lLeg = resolveLeg(lhip, lfObj.pos, pd.ll, -1, lfObj.liftNorm, p.customLegs?.lf, p.customLegs?.kneeBendL);
  const rLeg = resolveLeg(rhip, rfObj.pos, pd.rl, 1, rfObj.liftNorm, p.customLegs?.rf, p.customLegs?.kneeBendR);
  const lf = lLeg.foot, rf = rLeg.foot;

  // ---------------- face timing & colors ----------------
  const blinkPeriod = 96 + Math.floor(seed * 50);
  const blink = walking <= 1.2 && (frame + Math.floor(seed * 200)) % blinkPeriod < 4;
  const talk = p.talking
    ? clamp(0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 6.5 + seed * 5) * Math.sin(t * 2 * Math.PI * 1.7 + 1) + 0.25 * Math.sin(t * 31))
    : 0;
  const pop = p.exprAge !== undefined && p.exprAge < 8 ? 1 + 0.07 * Math.sin((p.exprAge / 8) * Math.PI) : 1;

  const light = p.light ?? { side: -0.6, color: "#fff4dc", strength: 0.5 };
  const lightSide = light.side * mirror;
  const litDir = lightSide < 0 ? -1 : 1;
  const hi = shade(base, 0.20), lo = shade(base, -0.24);
  // Warm natural skin tone (NEVER ghostly flat white!)
  const skin = ch.skin === "#ffffff" ? "#fde0c2" : ch.skin;
  const headShadow = mix(skin, "#c97468", 0.34);
  const red = p.expression === "furious" ? 0.48 : p.expression === "angry" ? 0.14 : 0;
  const irisHex = ch.outfit === "jacket" || ch.color.startsWith("#1") || ch.color.startsWith("#2") ? "#275464" : "#6c3e20";
  const pantsCol = "#2b3240";
  const shoeCol = ch.outfit === "hoodie" ? shade(base, -0.14) : "#382a26";

  const SW = 6.0; // Crisp modern anime-cartoon contour line (not clunky 8.5px blob!)
  const flare = ch.outfit === "dress" || ch.outfit === "robe" ? 0.14 : 0;
  const bp = bodyPath(b.bw, yT, yB, flare);

  // ---------------- Clothed Sleeves + Readable 4-Finger Skin Hands! ----------------
  const armLen = b.bh * 0.48;
  const drawClothedArm = (s: Vec, h: Vec, bend: number, side: number, shape: HandShape2D, elbowOverride?: number) => {
    const elbow = elbowOverride !== undefined
      ? solveJoint2Bone(s, h, armLen, armLen * 0.96, elbowOverride)
      : limbControl(s, h, bend, side);
    const d = elbowOverride !== undefined
      ? jointedLimbPath(s, elbow, h)
      : `M ${s[0].toFixed(1)} ${s[1].toFixed(1)} Q ${elbow[0].toFixed(1)} ${elbow[1].toFixed(1)} ${h[0].toFixed(1)} ${h[1].toFixed(1)}`;
    const sleeveFill = side < 0 ? shade(base, -0.10) : base;
    return (
      <g>
        {/* Outer ink contour */}
        <path d={d} stroke={INK} strokeWidth={25.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Inner colored sleeve */}
        <path d={d} stroke={sleeveFill} strokeWidth={15.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Rolled wrist cuff */}
        <circle cx={h[0] - (h[0] - elbow[0]) * 0.08} cy={h[1] - (h[1] - elbow[1]) * 0.08} r={9} fill={shade(base, -0.22)} stroke={INK} strokeWidth={3.4} />
        {/* Expressive 4-finger skin hand */}
        <HandSvg pos={h} from={elbow} skin={skin} shape={shape} side={side} />
      </g>
    );
  };

  // ---------------- Tailored Trousers + Stylized Sneakers (with Tiptoe Angle!) ----------------
  const shoeAngleL = p.customLegs?.shoeAngleL ?? (walking > 0.1 ? -lfObj.liftNorm * 22 : 0);
  const shoeAngleR = p.customLegs?.shoeAngleR ?? (walking > 0.1 ? -rfObj.liftNorm * 22 : 0);
  const drawLeg = (pathD: string, f: Vec, angle: number, side: number, darker: boolean) => (
    <g>
      <path d={pathD} stroke={INK} strokeWidth={27} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={pathD} stroke={darker ? shade(pantsCol, -0.14) : pantsCol} strokeWidth={17} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ShoeSvg pos={f} angleDeg={angle} color={shoeCol} look={look} side={side} />
    </g>
  );

  // ---------------- Anatomically Locked Tapered Neck + Sculpted Angular Head (Pivots on Neck Joint!) ----------------
  const headPathD = headContourPath(look);
  const headClipId = `hc${uid}`;
  const headTilt = p.headTiltOverride ?? (pd.headTilt + idleSway + drowsyNod + talkNod);
  const neckShift = Math.sin((headTilt * Math.PI) / 180) * 3.5;
  const neckTopY = headY + 34;
  const neckBotY = yT + 9;
  const neck = (
    <g>
      {/* Tapered anatomical neck anchored dead-center inside the collar (NEVER detaches when head tilts!) */}
      <path
        d={`M ${-12 + neckShift} ${neckTopY} C ${-12 + neckShift * 0.4} ${yT - 4} -13 ${yT + 4} -14 ${neckBotY} Q 0 ${neckBotY + 8} 14 ${neckBotY} C 13 ${yT + 4} ${12 + neckShift * 0.4} ${yT - 4} ${12 + neckShift} ${neckTopY} Z`}
        fill={skin}
      />
      {/* Natural cast shadow from chin/jawline onto neck */}
      <path
        d={`M ${-12 + neckShift} ${headY + 46} Q ${neckShift} ${headY + 66} ${12 + neckShift} ${headY + 46} L ${12 + neckShift} ${neckTopY} L ${-12 + neckShift} ${neckTopY} Z`}
        fill={headShadow}
        opacity={0.62}
      />
      {/* Crisp tapered side outlines + curved collar seam (zero boxy square overhang!) */}
      <path
        d={`M ${-12 + neckShift} ${neckTopY + 4} C ${-12 + neckShift * 0.4} ${yT - 3} -13 ${yT + 4} -14 ${neckBotY} Q 0 ${neckBotY + 8} 14 ${neckBotY} C 13 ${yT + 4} ${12 + neckShift * 0.4} ${yT - 3} ${12 + neckShift} ${neckTopY + 4}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );

  // Head pivots directly on the exact anatomical neck-skull joint (0, 48) — ZERO sideways drift!
  const head = (
    <g transform={`translate(0 ${headY}) rotate(${headTilt} 0 48) scale(${b.head * pop})`}>
      <defs>
        <clipPath id={headClipId}>
          <path d={headPathD} />
        </clipPath>
        <linearGradient id={`hg${uid}`} x1={litDir > 0 ? 1 : 0} y1={0.1} x2={litDir > 0 ? 0 : 1} y2={0.9}>
          <stop offset="0" stopColor={mix(skin, "#fff7ee", 0.22)} />
          <stop offset="0.58" stopColor={mix(skin, "#ff4b3e", red)} />
          <stop offset="1" stopColor={mix(headShadow, "#c8241e", red)} />
        </linearGradient>
      </defs>

      {/* Crisp side ear(s) */}
      {look > 0 ? (
        <g transform="translate(-52 7)">
          <path d="M 4 -13 C -11 -15 -13 13 2 17 Z" fill={skin} stroke={INK} strokeWidth={5.0} strokeLinejoin="round" />
          <path d="M -3 -5 C -7 0 -5 7 0 9" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
        </g>
      ) : (
        <>
          <path d="M -51 -6 C -64 -8 -65 19 -51 23 Z" fill={skin} stroke={INK} strokeWidth={5.0} strokeLinejoin="round" />
          <path d="M 51 -6 C 64 -8 65 19 51 23 Z" fill={skin} stroke={INK} strokeWidth={5.0} strokeLinejoin="round" />
        </>
      )}

      {/* Angular non-round head silhouette */}
      <path d={headPathD} fill={`url(#hg${uid})`} />
      {/* Crisp graphic-novel cel shadow hugging the shadow cheek & jawline */}
      <g clipPath={`url(#${headClipId})`}>
        <path
          d={
            litDir < 0
              ? "M 22 -74 C 46 -26 42 28 8 74 L 68 74 L 68 -74 Z"
              : "M -22 -74 C -46 -26 -42 28 -8 74 L -68 74 L -68 -74 Z"
          }
          fill={mix(headShadow, "#7a5468", 0.20)}
          opacity={0.34}
        />
      </g>
      <path d={headPathD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />

      {(() => {
        // v24 Living micro-motion: natural eye saccade glancing (nervous darts when scared/sneaking, conversational glance when talking)
        const isAlert =
          p.expression === "scared" ||
          p.expression === "terrified" ||
          p.expression === "suspicious" ||
          p.pose === "sneak" ||
          p.pose === "shiver" ||
          p.pose === "inspect";
        const saccPhase = Math.floor((t * (isAlert ? 1.35 : 0.65)) + seed * 11);
        const saccRaw = Math.sin(saccPhase * 12.9898 + seed * 78.233) * 43758.5453;
        const saccNorm = (saccRaw - Math.floor(saccRaw)) * 2 - 1;
        const autoGazeX = isAlert ? saccNorm * 0.65 : p.talking ? saccNorm * 0.25 : saccNorm * 0.30;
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
      {ch.mustache && (
        <path d={`M ${look * 14 - 22} 25 q 10 -10 22 -2 q 12 -8 22 2 q -10 10 -22 0 q -12 10 -22 0 Z`} fill={mix(ch.hairColor, INK, 0.3)} stroke={INK} strokeWidth={3} />
      )}
      {ch.beard && <path d="M -48 24 Q -42 74 0 78 Q 42 74 48 24 Q 30 50 0 50 Q -30 50 -48 24 Z" fill={ch.hairColor} stroke={INK} strokeWidth={4.5} />}
      {ch.glasses !== "none" && <Glasses kind={ch.glasses} look={look} tilt={p.glassesTilt} />}
      {/* Secondary hair follow-through sway lagging slightly behind stride & nods */}
      <g transform={`rotate(${((walking ? Math.sin(phase - 0.55) * 3.4 : Math.sin(t * 2.2 + seed * 7) * 1.1) + (p.talking ? Math.sin(t * 9.5 - 0.5 + seed * 4) * 1.4 : 0)).toFixed(2)} 0 -22)`}>
        <HairShape hair={ch.hair} color={ch.hairColor} look={look} flatten={p.hairFlatten} />
      </g>
      <HatShape hat={ch.hat} color={ch.hatColor} look={look} />
    </g>
  );

  // ---------------- Deformable Stretched Hoodie Cloth (pulls taut right into May's clenched fists!) ----------------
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
            <path
              d={`M ${ox1} ${oy1} L ${tx} ${ty - 9} L ${tx} ${ty + 11} L ${ox2} ${oy2} Z`}
              fill={base}
              stroke={INK}
              strokeWidth={5.6}
              strokeLinejoin="round"
            />
            {/* Sculpted diagonal cloth tension creases */}
            <line x1={ox1 + ux * 12} y1={oy1 + uy * 12 + 8} x2={tx - ux * 8} y2={ty - 2} stroke={lo} strokeWidth={4} strokeLinecap="round" />
            <line x1={ox2 + ux * 12} y1={oy2 + uy * 12 - 8} x2={tx - ux * 8} y2={ty + 4} stroke={lo} strokeWidth={3.5} strokeLinecap="round" />
            {/* Graphic crisp white fabric-strain accent streaks */}
            <line x1={mx1 - ux * 16} y1={my1 - uy * 16 - 14} x2={mx1 + ux * 18} y2={my1 + uy * 18 - 10} stroke="#fff8e0" strokeWidth={3.8} strokeLinecap="round" opacity={0.88 * stretchAmt} />
            <line x1={mx2 - ux * 14} y1={my2 - uy * 14 + 14} x2={mx2 + ux * 18} y2={my2 + uy * 18 + 12} stroke="#fff8e0" strokeWidth={3.8} strokeLinecap="round" opacity={0.88 * stretchAmt} />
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
        <linearGradient id={`bg${uid}`} x1={litDir > 0 ? 1 : 0} y1={0} x2={litDir > 0 ? 0 : 1} y2={0.32}>
          <stop offset="0" stopColor={hi} />
          <stop offset="0.52" stopColor={base} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
      </defs>
      <path d={bp} fill={`url(#bg${uid})`} />
      <g clipPath={`url(#${clipId})`}>
        <Outfit ch={ch} w={b.bw} yT={yT} yB={yB} />
        {/* Crisp 2-tone cel shadow plane on shadow side */}
        <rect x={litDir > 0 ? -b.bw : b.bw * 0.24} y={yT - 10} width={b.bw * 0.78} height={b.bh + 30} fill="rgba(28,18,44,0.16)" />
        {/* Subtle cloth fold creases */}
        <path d={`M ${-b.bw * 0.34} ${yT + b.bh * 0.44} Q ${-b.bw * 0.14} ${yT + b.bh * 0.48} ${-b.bw * 0.04} ${yT + b.bh * 0.42}`} stroke={lo} strokeWidth={3.2} fill="none" strokeLinecap="round" opacity={0.65} />
        {/* Clean INNER rim-light highlight along the lit edge */}
        <path
          d={bp}
          fill="none"
          stroke={light.color}
          strokeWidth={11}
          opacity={0.42 * light.strength}
          transform={`translate(${-litDir * 5} 2)`}
        />
      </g>
      <path d={bp} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      {ch.badge && <Badge yT={yT} w={b.bw} />}
    </g>
  );

  const lieRot = (p.pose === "lie" || p.pose === "liePull") ? -90 : 0;
  const actionRot = !lieRot && p.pose === "swim"
    ? 48 * mirror
    : !lieRot && p.pose === "fall"
      ? -36 * mirror
      : 0;
  const heldPos: Vec = rig.held;
  // Preserve exact contact geometry when an IK handTarget or carried pole is active; add lively squash-and-stretch everywhere else!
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

  return (
    <g transform={outerTransform}>
      {!actionRot && (
        <ellipse cx={lieRot ? -60 : 0} cy={lieRot ? -170 : 0} rx={lieRot ? 12 : b.bw * 0.65} ry={lieRot ? 180 : 9} fill="rgba(22,14,30,0.16)" />
      )}
      <g transform={`scale(${mirror * sqX} ${sqY})`}>
        {/* Articulated legs rendered OUTSIDE torso tilt so planted boots NEVER clip into the ground! */}
        {drawLeg(lLeg.path, lf, shoeAngleL, -1, true)}
        {drawLeg(rLeg.path, rf, shoeAngleR, 1, false)}
        <g transform={`rotate(${tilt} 0 ${yB})`}>
          {/* Back hair behind torso/neck (pivots on exact same neck-skull joint (0, 48)!) */}
          <g transform={`translate(0 ${headY}) rotate(${headTilt} 0 48) scale(${b.head * pop})`}>
            <HairShape hair={ch.hair} color={ch.hairColor} look={look} behind flatten={p.hairFlatten} />
          </g>
          {/* Back arm behind torso */}
          {drawClothedArm(ls, lh, pd.l.bend, -1, handShapeL, p.customArms?.elbowBendL)}
          {/* Deformable stretched hoodie cloth */}
          {stretchNode}
          {/* Structured torso & clothing */}
          {body}
          {/* Anatomically locked tapered neck rising out of collar */}
          {neck}
          {/* Sculpted angular head & face pivoting directly on top of neck */}
          {head}
          {/* Front arm over torso */}
          {drawClothedArm(rs, rh, pd.r.bend, 1, handShapeR, p.customArms?.elbowBendR)}
        </g>
      </g>
      {p.held && (
        <g transform={`translate(${heldPos[0] * mirror} ${heldPos[1]}) rotate(${p.heldAngle ?? (tilt + (p.pose === "hammer" ? hammerSwing * 50 : 0)) * mirror})`}>
          {p.held}
        </g>
      )}
    </g>
  );
};

// ---------------- outfit details (clipped to body) ----------------
const Outfit: React.FC<{ ch: CharDef; w: number; yT: number; yB: number }> = ({ ch, w, yT, yB }) => {
  const h = yB - yT;
  const c = ch.color;
  const tie = ch.tie ? <Tie x={0} y={yT + 6} color={ch.tie} h={h * 0.5} /> : null;
  const bow = ch.bowtie ? <Bowtie x={0} y={yT + 14} color={ch.bowtie} /> : null;
  const S = { stroke: INK, strokeWidth: 3.8, strokeLinejoin: "round" as const };
  switch (ch.outfit) {
    case "shirt":
      return (
        <g>
          <path d={`M -26 ${yT - 2} L 0 ${yT + 26} L 26 ${yT - 2}`} fill="#ffffff" {...S} />
          {tie}
          {bow}
        </g>
      );
    case "suit":
      return (
        <g>
          <path d={`M -22 ${yT - 4} L 0 ${yT + h * 0.55} L 22 ${yT - 4} Z`} fill="#ffffff" {...S} />
          {tie ?? <Tie x={0} y={yT + 6} color="#c23b33" h={h * 0.42} />}
          {bow}
          <path d={`M -22 ${yT - 4} L -6 ${yT + h * 0.55} L -34 ${yT + 30} Z`} fill={shade(c, -0.15)} {...S} />
          <path d={`M 22 ${yT - 4} L 6 ${yT + h * 0.55} L 34 ${yT + 30} Z`} fill={shade(c, -0.15)} {...S} />
          <circle cx={0} cy={yT + h * 0.68} r={4.5} fill={INK} />
          <circle cx={0} cy={yT + h * 0.82} r={4.5} fill={INK} />
        </g>
      );
    case "jacket": {
      // Structured streetwear utility jacket with lapels, warm mustard neck scarf, chest pocket & brass buttons!
      const scarfCol = ch.accentColor ?? "#f2b83e";
      return (
        <g>
          {/* Under-shirt vertical center strip */}
          <rect x={-11} y={yT} width={22} height={h} fill="#8c806a" {...S} strokeWidth={3} />
          {/* Structured jacket lapels */}
          <path d={`M -11 ${yT + 14} L -34 ${yT + 34} L -26 ${yT + 4} L -8 ${yT - 2} Z`} fill={shade(c, 0.12)} {...S} strokeWidth={3.2} />
          <path d={`M 11 ${yT + 14} L 34 ${yT + 34} L 26 ${yT + 4} L 8 ${yT - 2} Z`} fill={shade(c, 0.12)} {...S} strokeWidth={3.2} />
          {/* Utility patch pockets */}
          <rect x={-w * 0.42} y={yT + h * 0.54} width={w * 0.28} height={h * 0.24} rx={4} fill={shade(c, -0.12)} {...S} strokeWidth={3} />
          <rect x={w * 0.14} y={yT + h * 0.54} width={w * 0.28} height={h * 0.24} rx={4} fill={shade(c, -0.12)} {...S} strokeWidth={3} />
          {/* Brass jacket buttons */}
          {[0.40, 0.58, 0.76].map((f) => (
            <circle key={f} cx={8} cy={yT + h * f} r={4} fill="#f0ba46" stroke={INK} strokeWidth={2.2} />
          ))}
          {/* Warm ochre/mustard tied neck scarf */}
          <path d={`M -34 ${yT - 2} Q 0 ${yT + 22} 34 ${yT - 2} L 28 ${yT + 18} Q 0 ${yT + 32} -28 ${yT + 18} Z`} fill={scarfCol} {...S} strokeWidth={3.6} />
          <path d={`M -4 ${yT + 20} L -14 ${yT + 50} L -2 ${yT + 46} L 6 ${yT + 22} Z`} fill={shade(scarfCol, -0.10)} {...S} strokeWidth={3.2} />
          <path d={`M 6 ${yT + 20} L 18 ${yT + 48} L 4 ${yT + 44} L -2 ${yT + 20} Z`} fill={scarfCol} {...S} strokeWidth={3.2} />
        </g>
      );
    }
    case "overalls":
      return (
        <g>
          <path d={`M -${w} ${yT + h * 0.42} L -${w * 0.3} ${yT + h * 0.42} L -${w * 0.3} ${yT + h * 0.2} L ${w * 0.3} ${yT + h * 0.2} L ${w * 0.3} ${yT + h * 0.42} L ${w} ${yT + h * 0.42} L ${w} ${yB + 20} L -${w} ${yB + 20} Z`} fill="#3d6bb5" {...S} />
          <path d={`M -${w * 0.3} ${yT + h * 0.22} L -${w * 0.36} ${yT} M ${w * 0.3} ${yT + h * 0.22} L ${w * 0.36} ${yT}`} stroke="#3d6bb5" strokeWidth={10} />
          <circle cx={-w * 0.24} cy={yT + h * 0.26} r={5} fill="#f2c230" stroke={INK} strokeWidth={2} />
          <circle cx={w * 0.24} cy={yT + h * 0.26} r={5} fill="#f2c230" stroke={INK} strokeWidth={2} />
          <rect x={-w * 0.16} y={yT + h * 0.3} width={w * 0.32} height={h * 0.18} rx={4} fill="#335d9f" {...S} strokeWidth={3} />
        </g>
      );
    case "apron":
      return (
        <g>
          <path d={`M -${w * 0.32} ${yT + h * 0.12} L ${w * 0.32} ${yT + h * 0.12} L ${w * 0.4} ${yB + 10} L -${w * 0.4} ${yB + 10} Z`} fill="#fbfbf8" {...S} />
          <path d={`M -${w * 0.32} ${yT + h * 0.12} L -${w * 0.2} ${yT - 6} M ${w * 0.32} ${yT + h * 0.12} L ${w * 0.2} ${yT - 6}`} stroke="#fbfbf8" strokeWidth={6} />
          <rect x={-w * 0.16} y={yT + h * 0.55} width={w * 0.32} height={h * 0.16} rx={4} fill="#efefea" {...S} strokeWidth={3} />
          {tie}
          {bow ?? <Bowtie x={0} y={yT + 10} color="#d8342c" small />}
        </g>
      );
    case "uniform":
      return (
        <g>
          <path d={`M -20 ${yT - 2} L 0 ${yT + 20} L 20 ${yT - 2}`} fill={shade(c, -0.3)} {...S} />
          {[0.3, 0.48, 0.66].map((f) => (
            <circle key={f} cx={0} cy={yT + h * f} r={4.5} fill="#e9c04a" stroke={INK} strokeWidth={2} />
          ))}
          <rect x={-w} y={yT + h * 0.78} width={w * 2} height={12} fill="#1b1b1b" />
          <rect x={-8} y={yT + h * 0.78 - 1} width={16} height={14} fill="#e9c04a" stroke={INK} strokeWidth={2} />
          <Star x={-w * 0.24} y={yT + h * 0.3} r={10} />
          {tie}
        </g>
      );
    case "dress":
      return (
        <g>
          <path d={`M -${w} ${yT + h * 0.42} Q 0 ${yT + h * 0.5} ${w} ${yT + h * 0.42}`} stroke={shade(c, -0.3)} strokeWidth={6} fill="none" />
          {[-0.25, 0, 0.25].map((f) => (
            <circle key={f} cx={w * f} cy={yT + h * 0.7} r={6} fill={shade(c, 0.4)} />
          ))}
          {bow}
        </g>
      );
    case "labcoat":
      return (
        <g>
          <rect x={-w} y={yT - 10} width={w * 2} height={h + 30} fill="#f4f4f2" />
          <path d={`M -16 ${yT - 4} L 0 ${yT + h * 0.45} L 16 ${yT - 4} Z`} fill={c} {...S} />
          {tie}
          <path d={`M -16 ${yT - 4} L -4 ${yT + h * 0.48} L -30 ${yT + 26} Z M 16 ${yT - 4} L 4 ${yT + h * 0.48} L 30 ${yT + 26} Z`} fill="#e4e4e0" {...S} />
          <path d={`M 0 ${yT + h * 0.48} L 0 ${yB + 10}`} stroke={INK} strokeWidth={3} />
          <rect x={w * 0.14} y={yT + h * 0.3} width={w * 0.22} height={h * 0.14} fill="#e8e8e4" {...S} strokeWidth={3} />
          <path d={`M ${w * 0.2} ${yT + h * 0.3} l 0 -12 M ${w * 0.27} ${yT + h * 0.3} l 0 -10`} stroke="#2a6fd6" strokeWidth={4} />
        </g>
      );
    case "prisoner":
      return (
        <g>
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={-w} y={yT + i * (h / 7)} width={w * 2} height={h / 14} fill={shade(c, -0.45)} opacity={0.85} />
          ))}
          <rect x={w * 0.08} y={yT + h * 0.26} width={w * 0.3} height={14} fill="#fff" {...S} strokeWidth={2.5} />
        </g>
      );
    case "tshirt":
      return (
        <g>
          <path d={`M -22 ${yT - 2} Q 0 ${yT + 16} 22 ${yT - 2}`} fill="none" stroke={shade(c, -0.35)} strokeWidth={6} />
          {tie}
          {bow}
        </g>
      );
    case "hoodie":
      return (
        <g>
          {/* Layered draped hood collar */}
          <path d={`M -42 ${yT - 4} C -36 ${yT + 28} 36 ${yT + 28} 42 ${yT - 4} Q 0 ${yT + 12} -42 ${yT - 4} Z`} fill={shade(c, -0.14)} {...S} />
          <path d={`M -10 ${yT + 16} l -3 34 M 10 ${yT + 16} l 3 34`} stroke="#faf5eb" strokeWidth={4.2} strokeLinecap="round" />
          {/* Structured front kangaroo pouch */}
          <path d={`M -${w * 0.32} ${yT + h * 0.58} L ${w * 0.32} ${yT + h * 0.58} L ${w * 0.38} ${yT + h * 0.84} L -${w * 0.38} ${yT + h * 0.84} Z`} fill={shade(c, -0.10)} {...S} strokeWidth={3.2} />
          {/* Ribbed hoodie waist hem */}
          <rect x={-w} y={yB - 14} width={w * 2} height={16} fill={shade(c, -0.16)} stroke={INK} strokeWidth={3.2} />
        </g>
      );
    case "vest":
      return (
        <g>
          <rect x={-w * 0.22} y={yT - 10} width={w * 0.44} height={h + 20} fill="#f4f1ea" />
          {tie}
          {bow}
          <path d={`M -${w * 0.22} ${yT} L -${w * 0.06} ${yT + h * 0.7} L -${w * 0.06} ${yB + 10} L -${w} ${yB + 10} L -${w} ${yT} Z`} fill={c} {...S} />
          <path d={`M ${w * 0.22} ${yT} L ${w * 0.06} ${yT + h * 0.7} L ${w * 0.06} ${yB + 10} L ${w} ${yB + 10} L ${w} ${yT} Z`} fill={c} {...S} />
          {[0.6, 0.75].map((f) => (
            <circle key={f} cx={w * 0.12} cy={yT + h * f} r={4} fill={INK} />
          ))}
        </g>
      );
    case "sweater":
      return (
        <g>
          <path d={`M -24 ${yT - 2} Q 0 ${yT + 18} 24 ${yT - 2}`} fill="none" stroke={shade(c, -0.3)} strokeWidth={8} />
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={i} x1={-w + i * (w / 5.5)} y1={yB - 18} x2={-w + i * (w / 5.5)} y2={yB + 4} stroke={shade(c, -0.25)} strokeWidth={3} />
          ))}
          <path d={`M -${w} ${yT + h * 0.45} L ${w} ${yT + h * 0.45}`} stroke={shade(c, 0.3)} strokeWidth={10} strokeDasharray="12 8" />
        </g>
      );
    case "spacesuit":
      return (
        <g>
          <rect x={-w} y={yT - 10} width={w * 2} height={h + 30} fill="#efefef" />
          <rect x={-w * 0.26} y={yT + h * 0.25} width={w * 0.52} height={h * 0.28} rx={6} fill="#c9ced6" {...S} />
          <circle cx={-w * 0.12} cy={yT + h * 0.34} r={5} fill="#d8342c" />
          <circle cx={w * 0.04} cy={yT + h * 0.34} r={5} fill="#2fa84f" />
          <rect x={-w * 0.18} y={yT + h * 0.42} width={w * 0.36} height={6} fill="#2a6fd6" />
          <rect x={-w} y={yT + h * 0.72} width={w * 2} height={10} fill={c} />
        </g>
      );
    case "robe":
      return (
        <g>
          <path d={`M -18 ${yT - 4} L 10 ${yB + 10}`} stroke={shade(c, -0.3)} strokeWidth={6} />
          <rect x={-w} y={yT + h * 0.55} width={w * 2} height={12} fill={shade(c, 0.35)} {...S} strokeWidth={3} />
        </g>
      );
    case "jersey":
      return (
        <g>
          <path d={`M -22 ${yT - 2} L 0 ${yT + 18} L 22 ${yT - 2}`} fill="none" stroke="#ffffff" strokeWidth={7} />
          <text x={0} y={yT + h * 0.62} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={46} fill="#ffffff" stroke={INK} strokeWidth={7} strokeLinejoin="round" paintOrder="stroke" style={{ letterSpacing: 1 }} textRendering="geometricPrecision">
            {Math.floor(hashStr(c) * 98 + 1)}
          </text>
        </g>
      );
  }
  return null;
};

const Tie: React.FC<{ x: number; y: number; color: string; h: number }> = ({ x, y, color, h }) => (
  <g>
    <path d={`M ${x - 7} ${y} L ${x + 7} ${y} L ${x + 5} ${y + 12} L ${x + 12} ${y + h} L ${x} ${y + h + 12} L ${x - 12} ${y + h} L ${x - 5} ${y + 12} Z`} fill={color} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
    <path d={`M ${x - 9} ${y + 30} L ${x + 9} ${y + 22} M ${x - 10} ${y + 52} L ${x + 10} ${y + 44}`} stroke={shade(color, -0.3)} strokeWidth={4} />
  </g>
);

const Bowtie: React.FC<{ x: number; y: number; color: string; small?: boolean }> = ({ x, y, color, small }) => {
  const s = small ? 0.7 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M 0 0 L -26 -13 L -26 13 Z M 0 0 L 26 -13 L 26 13 Z" fill={color} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      <circle cx={-14} cy={-2} r={3} fill="#fff" />
      <circle cx={16} cy={3} r={3} fill="#fff" />
      <rect x={-6} y={-7} width={12} height={14} rx={3} fill={color} stroke={INK} strokeWidth={3} />
    </g>
  );
};

const Badge: React.FC<{ yT: number; w: number }> = ({ yT, w }) => (
  <g>
    <path d={`M -${w * 0.26} ${yT + 4} Q -${w * 0.2} ${yT + 60} -${w * 0.16} ${yT + 66}`} stroke="#d8342c" strokeWidth={5} fill="none" />
    <path d={`M -${w * 0.02} ${yT + 4} Q -${w * 0.08} ${yT + 60} -${w * 0.12} ${yT + 66}`} stroke="#d8342c" strokeWidth={5} fill="none" />
    <rect x={-w * 0.3} y={yT + 64} width={w * 0.34} height={w * 0.38} rx={5} fill="#ffffff" stroke={INK} strokeWidth={3.5} />
    <rect x={-w * 0.3} y={yT + 64} width={w * 0.34} height={9} rx={4} fill="#d8342c" />
    <circle cx={-w * 0.13} cy={yT + 64 + w * 0.17} r={7} fill="#f2c230" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <line key={i} x1={-w * 0.26 + i * 5} y1={yT + 64 + w * 0.28} x2={-w * 0.26 + i * 5} y2={yT + 64 + w * 0.34} stroke={INK} strokeWidth={2} />
    ))}
  </g>
);

const Glasses: React.FC<{ kind: "round" | "square" | "sunglasses"; look: number; tilt?: number }> = ({ kind, look, tilt = 0 }) => {
  const ox = look * 13;
  if (kind === "sunglasses")
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} 2)` : undefined}>
        <path d={`M ${ox - 42} -8 L ${ox - 4} -8 L ${ox - 8} 14 Q ${ox - 24} 22 ${ox - 38} 12 Z M ${ox + 4} -8 L ${ox + 42} -8 L ${ox + 38} 12 Q ${ox + 24} 22 ${ox + 8} 14 Z`} fill="#15151b" stroke={INK} strokeWidth={4} />
        <line x1={ox - 6} y1={-6} x2={ox + 6} y2={-6} stroke={INK} strokeWidth={4} />
        <path d={`M ${ox - 34} -4 l 10 0`} stroke="#ffffff" strokeWidth={3} opacity={0.6} />
      </g>
    );
  const r = 17;
  return (
    <g transform={tilt ? `rotate(${tilt} ${ox} 2)` : undefined} fill="rgba(255,255,255,0.16)" stroke={INK} strokeWidth={3.8} strokeLinejoin="round">
      {kind === "round" ? (
        <>
          <circle cx={ox - 22} cy={2} r={r} />
          <circle cx={ox + 22} cy={2} r={r} />
        </>
      ) : (
        <>
          {/* Sharp modern geometric thin-framed rectangular glasses */}
          <path d={`M ${ox - 40} -10 L ${ox - 6} -10 L ${ox - 8} 13 L ${ox - 36} 14 Z`} />
          <path d={`M ${ox + 6} -10 L ${ox + 40} -10 L ${ox + 36} 14 L ${ox + 8} 13 Z`} />
        </>
      )}
      <line x1={ox - 6} y1={-1} x2={ox + 6} y2={-1} />
    </g>
  );
};
