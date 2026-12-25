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

/** Sculpted tailored human torso silhouette (natural sloped shoulders, chest taper, gentle waist & curved hem — NEVER a flat toaster box!) */
const bodyPath = (w: number, yT: number, yB: number, flare = 0) => {
  const h = yB - yT;
  const sw = w * 0.49;
  const cw = w * 0.44;
  const ww = w * (0.41 + flare);
  return `M 0 ${yT}
    C ${sw * 0.48} ${yT} ${sw * 0.92} ${yT + h * 0.08} ${sw} ${yT + h * 0.24}
    C ${sw * 1.01} ${yT + h * 0.46} ${cw} ${yT + h * 0.68} ${ww} ${yB - h * 0.08}
    Q ${ww * 0.92} ${yB + 3} 0 ${yB + 5}
    Q ${-ww * 0.92} ${yB + 3} ${-ww} ${yB - h * 0.08}
    C ${-cw} ${yT + h * 0.68} ${-sw * 1.01} ${yT + h * 0.46} ${-sw} ${yT + h * 0.24}
    C ${-sw * 0.92} ${yT + h * 0.08} ${-sw * 0.48} ${yT} 0 ${yT} Z`;
};

/** Sculpted angular teen/adult anime-cartoon head silhouette centered cleanly over the neck pivot (ZERO round ball heads!) */
const headContourPath = (look: number): string => {
  if (look > 0) {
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

/** Studio-illustrated hand with sleek contour, warm palm shading, and crisp gesture anatomy. */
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
  const skinLo = mix(skin, "#b8685a", 0.28);
  const s = { fill: skin, stroke: INK, strokeWidth: 3.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (shape === "grip" || shape === "rim") {
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        <rect x={-4} y={-10} width={20} height={20} rx={8} {...s} />
        <path d="M 0 3 Q 8 8 15 4" fill="none" stroke={skinLo} strokeWidth={2.4} strokeLinecap="round" opacity={0.65} />
        <line x1={6.5} y1={-8} x2={6.5} y2={8} stroke={INK} strokeWidth={2.0} opacity={0.82} />
        <line x1={11.5} y1={-7.5} x2={11.5} y2={7.5} stroke={INK} strokeWidth={1.8} opacity={0.78} />
        <path d={`M -2 ${-side * 8.5} Q 9 ${-side * 13.5} 12.5 ${-side * 2.5}`} fill={skin} stroke={INK} strokeWidth={3.0} strokeLinecap="round" />
      </g>
    );
  }
  if (shape === "point") {
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        <path d={`M -4 -8.5 Q 8 -10.5 13.5 -5.5 L 13.5 8.5 Q 6 11 -4 8.5 Z`} {...s} />
        <path d={`M 8 ${-side * 6.5} L 27 ${-side * 6.5} Q 31 ${-side * 3.8} 27 ${-side * 1.0} L 8 ${-side * 1.0} Z`} {...s} strokeWidth={2.8} />
        <path d={`M -1 ${-side * 7.5} Q 8 ${-side * 14} 11.5 ${-side * 6.5}`} fill={skin} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
      </g>
    );
  }
  if (shape === "relaxed") {
    return (
      <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
        <path d={`M -4 -8.5 C 6 -11 17 -9.5 23 -3.5 C 25 2 21 8.5 13.5 9.5 C 6 10.2 -1 9 -4 7.5 Z`} {...s} />
        <path d="M 1 4 Q 10 7.5 19 4" fill="none" stroke={skinLo} strokeWidth={2.2} strokeLinecap="round" opacity={0.55} />
        <path d={`M -1 ${-side * 7.5} Q 7.5 ${-side * 15} 13 ${-side * 9.5} Q 12 ${-side * 4.5} 5.5 ${-side * 3.8}`} {...s} strokeWidth={2.8} />
        <line x1={12} y1={-2.8} x2={19.5} y2={-1.8} stroke={INK} strokeWidth={1.8} strokeLinecap="round" opacity={0.68} />
        <line x1={11} y1={2.8} x2={17.8} y2={3.2} stroke={INK} strokeWidth={1.8} strokeLinecap="round" opacity={0.68} />
      </g>
    );
  }
  const spread = shape === "splay" ? 20 : 12;
  return (
    <g transform={`translate(${pos[0]} ${pos[1]}) rotate(${ang})`}>
      <path d="M -4 -8.5 Q 7 -11 12.5 -6.5 L 13.5 6.5 Q 7 11 -4 8.5 Z" {...s} />
      <path d={`M 0 ${-side * 7.5} L 8.5 ${-side * 17} Q 13.5 ${-side * 18} 13.5 ${-side * 12.5} L 5.5 ${-side * 5.5}`} {...s} strokeWidth={2.8} />
      {[-1.3, -0.45, 0.45, 1.3].map((fi, i) => (
        <g key={i} transform={`translate(10.5 ${fi * 4.2}) rotate(${fi * spread * 0.5})`}>
          <rect x={-1} y={-2.3} width={i === 1 || i === 2 ? 14.5 : 12} height={4.6} rx={2.3} fill={skin} stroke={INK} strokeWidth={2.4} />
        </g>
      ))}
    </g>
  );
};

/** Multi-part tailored sneaker or polished dress shoe planted 100% flush on ground y=0 (zero under-sole bulge!). */
const ShoeSvg: React.FC<{
  pos: Vec;
  angleDeg: number;
  color: string;
  look: number;
  side: number;
  dress?: boolean;
}> = ({ pos, angleDeg, color, look, side, dress = false }) => {
  const dir = look > 0 ? 1 : side;
  const cx = pos[0] + dir * 7;
  const cy = pos[1] - 7.5;
  const hi = shade(color, 0.28);
  const lo = shade(color, -0.26);
  if (dress) {
    return (
      <g transform={`translate(${cx} ${cy}) rotate(${angleDeg}) scale(${dir} 1)`}>
        {/* Sleek polished leather oxford/loafer */}
        <path d="M -17 -12 L -2 -12 C 11 -12 24 -5 27 2.5 L -17 2.5 Z" fill={color} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
        {/* Glossy toe specular highlight */}
        <path d="M 6 -7 Q 16 -5 21 -1" stroke={hi} strokeWidth={2.8} fill="none" strokeLinecap="round" opacity={0.72} />
        <path d="M -14 -8 L -10 1" stroke={lo} strokeWidth={2.0} opacity={0.6} />
        {/* Stacked low leather heel & outsole flush with y=0 */}
        <path d="M -18 2.5 L 27.5 2.5 L 26.5 7.2 L -4 7.2 L -4 5.2 L -18 5.2 Z" fill="#1e1a1e" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        <rect x={-18} y={4.8} width={13} height={3.0} rx={1} fill="#141114" stroke={INK} strokeWidth={2.0} />
      </g>
    );
  }
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${angleDeg}) scale(${dir} 1)`}>
      {/* Padded ankle collar & curved tongue */}
      <path d="M -15 -14 Q -8 -17 2 -14 L 5 -9 L -15 -9 Z" fill={lo} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
      {/* Sculpted sneaker upper with directional highlight & heel counter */}
      <path d="M -16 -11.5 L 4 -11.5 C 14 -11.5 24 -4.5 25.5 2.5 L -17 2.5 Z" fill={color} stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />
      <path d="M -16 -8 C -10 -8 -7 -4 -7 2.5 L -17 2.5 Z" fill={lo} opacity={0.75} />
      {/* Side sport swoosh/stripe & vamp highlight */}
      <path d="M -7 -5 Q 2 -2 11 -5.5" stroke="#faf6ee" strokeWidth={3.0} fill="none" strokeLinecap="round" opacity={0.9} />
      <path d="M -4 -9 Q 8 -9 16 -4" stroke={hi} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.55} />
      {/* Crisp toe-cap */}
      <path d="M 14.5 -5.5 C 21 -3.8 24.2 -1 25.5 2.5 L 14.5 2.5 Z" fill="#f7f2e8" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      {/* Criss-cross shoelaces */}
      <line x1={2} y1={-9.5} x2={7.5} y2={-7.5} stroke="#fffdf8" strokeWidth={2.2} strokeLinecap="round" />
      <line x1={5} y1={-6.2} x2={10.5} y2={-4.2} stroke="#fffdf8" strokeWidth={2.2} strokeLinecap="round" />
      {/* Two-tone cushioned white midsole + thin dark rubber outsole flush on y=0 */}
      <rect x={-18} y={1.8} width={44.5} height={5.6} rx={2.5} fill="#faf6ee" stroke={INK} strokeWidth={2.8} />
      <line x1={-15} y1={6.6} x2={24} y2={6.6} stroke="#282430" strokeWidth={2.2} strokeLinecap="round" />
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
  const bob = p.bodyDropOverride !== undefined ? 0 : (walking ? Math.abs(Math.sin(phase)) * (walking > 1.2 ? 10 : 5) : 0) + actionBob + talkLift + laughBounce;

  const leg = b.leg;
  const drop = p.bodyDropOverride ?? pd.drop;
  const yB = -leg + 8 + drop - bob; // body bottom
  const yT = yB - b.bh * (1 + breathe); // body top
  const headR = 64 * b.head;
  // v29 Ricks Clips turtle head-drop recoil on shock/fear/cower beats (pulls head cleanly into shoulders then settles)
  const recoilAge = Math.min(poseAgeFrames, p.exprAge ?? 999);
  const turtleDrop =
    (TURTLE_RECOIL_POSES.has(p.pose) || TURTLE_RECOIL_EXPRS.has(p.expression)) && recoilAge >= 0 && recoilAge < 22
      ? 11 * Math.sin(clamp(recoilAge / 14) * Math.PI) * Math.exp(-recoilAge / 18)
      : 0;
  const headY = yT - headR * 0.96 + turtleDrop; // Natural anatomical neck spacing + comedic shock recoil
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

  const seated = drop > 30 && p.pose !== "meditate" && p.pose !== "rideBike" && p.pose !== "crawl" && p.pose !== "beg" && p.pose !== "collapse" && p.pose !== "buildFire" && p.pose !== "crouchPick" && p.pose !== "examineFloor";
  const bentKneePose = seated || walking > 0.1 || drop > 8 ||
    new Set<string>([
      "crouchPick", "examineFloor", "meditate", "rideBike",
      "cower", "sneak", "dodge", "collapse", "beg", "crawl",
      "buildFire", "shockJump", "run", "walk", "kick", "kneel",
    ]).has(p.pose);
  const legSegRatio = bentKneePose ? 0.56 : 0.504;
  const thighLen = leg * legSegRatio;
  const shinLen = leg * legSegRatio;

  const trimAnkle = (knee: Vec, footPt: Vec): Vec => {
    const dx = footPt[0] - knee[0], dy = footPt[1] - knee[1];
    const len = Math.hypot(dx, dy);
    if (len < 16) return [footPt[0], footPt[1] - 9];
    const pull = Math.min(11.5, len * 0.28);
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
      const knee = solveJoint2Bone(hip, baseFoot, thighLen, shinLen, 1);
      if (liftNorm > 0.05) {
        knee[0] += liftNorm * (walking > 1.2 ? 12 : 6);
        knee[1] -= liftNorm * (walking > 1.2 ? 10 : 4);
      }
      return pack(knee, baseFoot);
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
  const hi = shade(base, 0.22), lo = shade(base, -0.26);
  // v29/v30 Luminous warm ivory-peach skin (bright & readable at phone size, never flat chalk or muddy tan!)
  const skin = ch.skin === "#ffffff" ? "#fff0e0" : ch.skin;
  const headShadow = mix(skin, "#c97468", 0.28);
  const red = p.expression === "furious" ? 0.48 : p.expression === "angry" ? 0.14 : 0;
  const irisHex = ch.outfit === "jacket" || ch.outfit === "zipJacket" || ch.color.startsWith("#1") || ch.color.startsWith("#2") ? "#275464" : "#6c3e20";
  const isFormalOutfit =
    ch.outfit === "suit" || ch.outfit === "uniform" || ch.outfit === "labcoat" ||
    ch.outfit === "vest" || ch.outfit === "trenchCoat" || ch.outfit === "cardigan" ||
    ch.outfit === "aoDai" || ch.outfit === "royalRobe";
  const pantsCol =
    ch.outfit === "suit"
      ? shade(base, -0.34)
      : ch.outfit === "royalRobe"
        ? "#3a1b24"
        : ch.outfit === "aoDai"
          ? "#f7f3ea"
          : ch.outfit === "uniform"
            ? "#1e273c"
            : ch.outfit === "hoodie" || ch.outfit === "tshirt" || ch.outfit === "jacket" || ch.outfit === "stripedTee" || ch.outfit === "zipJacket"
              ? "#242c3e"
              : "#2b3240";
  const shoeCol = isFormalOutfit ? "#2b201c" : ch.outfit === "hoodie" || ch.outfit === "zipJacket" ? shade(base, -0.14) : "#382a26";

  const SW = 4.1; // v30 crisp inked cartoon-cinema contour (reads cleanly on mobile Shorts)
  const flare =
    ch.outfit === "dress" || ch.outfit === "robe" || ch.outfit === "aoDai" || ch.outfit === "royalRobe"
      ? 0.17
      : ch.outfit === "trenchCoat"
        ? 0.12
        : 0;
  const bp = bodyPath(b.bw, yT, yB, flare);

  // ---------------- Shaded Clothed Sleeves + Tailored Cuffs + Expressive Hands ----------------
  const armLen = b.bh * 0.48;
  const drawClothedArm = (s: Vec, h: Vec, bend: number, side: number, shape: HandShape2D, elbowOverride?: number) => {
    const elbow = elbowOverride !== undefined
      ? solveJoint2Bone(s, h, armLen, armLen * 0.96, elbowOverride)
      : limbControl(s, h, bend, side);
    const d = elbowOverride !== undefined
      ? jointedLimbPath(s, elbow, h)
      : `M ${s[0].toFixed(1)} ${s[1].toFixed(1)} Q ${elbow[0].toFixed(1)} ${elbow[1].toFixed(1)} ${h[0].toFixed(1)} ${h[1].toFixed(1)}`;
    const sleeveBase = ch.outfit === "labcoat" ? "#f2f2ee" : base;
    const sleeveFill = side < 0 ? shade(sleeveBase, -0.14) : sleeveBase;
    const sleeveHi = shade(sleeveFill, 0.22);
    const sleeveLo = shade(sleeveFill, -0.24);
    const cuffX = h[0] - (h[0] - elbow[0]) * 0.11;
    const cuffY = h[1] - (h[1] - elbow[1]) * 0.11;
    const cuffAng = (Math.atan2(h[1] - elbow[1], h[0] - elbow[0]) * 180) / Math.PI;
    return (
      <g>
        {/* Sleek outer ink contour */}
        <path d={d} stroke={INK} strokeWidth={20.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Main cloth sleeve volume */}
        <path d={d} stroke={sleeveFill} strokeWidth={13.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Subtle directional cloth light strip & underside shadow */}
        <g transform={`translate(${(-litDir * 2.2).toFixed(1)} -1.8)`}>
          <path d={d} stroke={sleeveHi} strokeWidth={4.2} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.48} />
        </g>
        <g transform={`translate(${(litDir * 2.4).toFixed(1)} 2.2)`}>
          <path d={d} stroke={sleeveLo} strokeWidth={3.6} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.44} />
        </g>
        {/* Subtle elbow crease fold strictly centered on the true sleeve curve midpoint */}
        {(() => {
          const mx = elbowOverride !== undefined
            ? 0.15 * s[0] + 0.70 * elbow[0] + 0.15 * h[0]
            : 0.25 * s[0] + 0.50 * elbow[0] + 0.25 * h[0];
          const my = elbowOverride !== undefined
            ? 0.15 * s[1] + 0.70 * elbow[1] + 0.15 * h[1]
            : 0.25 * s[1] + 0.50 * elbow[1] + 0.25 * h[1];
          const adx = h[0] - s[0], ady = h[1] - s[1];
          const alen = Math.max(1, Math.hypot(adx, ady));
          const nx = -ady / alen, ny = adx / alen;
          return (
            <path
              d={`M ${(mx - nx * 2.8).toFixed(1)} ${(my - ny * 2.8).toFixed(1)} L ${(mx + nx * 2.8).toFixed(1)} ${(my + ny * 2.8).toFixed(1)}`}
              stroke={sleeveLo}
              strokeWidth={1.8}
              fill="none"
              strokeLinecap="round"
              opacity={0.58}
            />
          );
        })()}
        {/* Outfit-tailored cuff (crisp white shirt cuff peeking under suit/labcoat OR ribbed knit cuff on hoodie/sweater) */}
        <g transform={`translate(${cuffX.toFixed(1)} ${cuffY.toFixed(1)}) rotate(${cuffAng.toFixed(1)})`}>
          {isFormalOutfit && (
            <rect x={0} y={-6.4} width={6.5} height={12.8} rx={2.0} fill="#fbfbf8" stroke={INK} strokeWidth={2.0} />
          )}
          <rect x={-5.5} y={-7.8} width={8.5} height={15.6} rx={3.0} fill={shade(sleeveFill, -0.18)} stroke={INK} strokeWidth={2.5} />
          <line x1={-2} y1={-6} x2={-2} y2={6} stroke={shade(sleeveFill, -0.34)} strokeWidth={1.5} opacity={0.65} />
        </g>
        {/* Expressive shaded hand */}
        <HandSvg pos={h} from={elbow} skin={skin} shape={shape} side={side} />
      </g>
    );
  };

  // ---------------- Shaded Tailored Trousers + Multi-Part Sneakers / Dress Shoes (ZERO under-sole black bulge!) ----------------
  const shoeAngleL = p.customLegs?.shoeAngleL ?? (walking > 0.1 ? -lfObj.liftNorm * 22 : 0);
  const shoeAngleR = p.customLegs?.shoeAngleR ?? (walking > 0.1 ? -rfObj.liftNorm * 22 : 0);
  const drawLeg = (legData: { path: string; foot: Vec; knee: Vec; ankle: Vec }, angle: number, side: number, darker: boolean) => {
    const col = darker ? shade(pantsCol, -0.14) : pantsCol;
    const pHi = shade(col, 0.22);
    const pLo = shade(col, -0.26);
    const dx = legData.ankle[0] - legData.knee[0], dy = legData.ankle[1] - legData.knee[1];
    const cuffAng = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
    const hipPt = side < 0 ? lhip : rhip;
    const kmx = 0.14 * hipPt[0] + 0.72 * legData.knee[0] + 0.14 * legData.ankle[0];
    const kmy = 0.14 * hipPt[1] + 0.72 * legData.knee[1] + 0.14 * legData.ankle[1];
    return (
      <g>
        {/* Sleek trouser contour stopping cleanly at ankle (NEVER pokes below shoe sole!) */}
        <path d={legData.path} stroke={INK} strokeWidth={21.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={legData.path} stroke={col} strokeWidth={14.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Dimensional trouser front highlight & inner shadow fold */}
        <g transform={`translate(${(-litDir * 2.2).toFixed(1)} 0)`}>
          <path d={legData.path} stroke={pHi} strokeWidth={4.0} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.40} />
        </g>
        <g transform={`translate(${(litDir * 2.4).toFixed(1)} 0)`}>
          <path d={legData.path} stroke={pLo} strokeWidth={3.8} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.44} />
        </g>
        {/* Subtle knee fabric crease strictly inside trouser bend */}
        <path
          d={`M ${(kmx - 3.2).toFixed(1)} ${(kmy + 0.6).toFixed(1)} Q ${kmx.toFixed(1)} ${(kmy + 2.6).toFixed(1)} ${(kmx + 3.2).toFixed(1)} ${(kmy + 0.6).toFixed(1)}`}
          stroke={pLo}
          strokeWidth={1.8}
          fill="none"
          strokeLinecap="round"
          opacity={0.58}
        />
        {/* Shoe sits below trouser cuff */}
        <ShoeSvg pos={legData.foot} angleDeg={angle} color={shoeCol} look={look} side={side} dress={isFormalOutfit} />
        {/* Crisp tailored trouser ankle hem overlapping shoe collar cleanly */}
        <g transform={`translate(${legData.ankle[0].toFixed(1)} ${legData.ankle[1].toFixed(1)}) rotate(${cuffAng.toFixed(1)})`}>
          <rect x={-9.5} y={-4.5} width={19} height={7.5} rx={2.6} fill={shade(col, -0.08)} stroke={INK} strokeWidth={2.5} />
          <line x1={-7.5} y1={0.5} x2={7.5} y2={0.5} stroke={pLo} strokeWidth={1.4} opacity={0.7} />
        </g>
      </g>
    );
  };

  // ---------------- Anatomically Locked Tapered Neck + Sculpted Angular Head ----------------
  const headPathD = headContourPath(look);
  const headClipId = `hc${uid}`;
  const headTilt = p.headTiltOverride ?? (pd.headTilt + idleSway + drowsyNod + talkNod);
  const neckShift = Math.sin((headTilt * Math.PI) / 180) * 3.5;
  const neckTopY = headY + 34;
  const neckBotY = yT + 9;
  const neck = (
    <g>
      <path
        d={`M ${-12 + neckShift} ${neckTopY} C ${-12 + neckShift * 0.4} ${yT - 4} -13 ${yT + 4} -14 ${neckBotY} Q 0 ${neckBotY + 8} 14 ${neckBotY} C 13 ${yT + 4} ${12 + neckShift * 0.4} ${yT - 4} ${12 + neckShift} ${neckTopY} Z`}
        fill={skin}
      />
      {/* Natural cast shadow from jawline onto throat + subtle clavicle hollow */}
      <path
        d={`M ${-12 + neckShift} ${headY + 46} Q ${neckShift} ${headY + 67} ${12 + neckShift} ${headY + 46} L ${12 + neckShift} ${neckTopY} L ${-12 + neckShift} ${neckTopY} Z`}
        fill={headShadow}
        opacity={0.68}
      />
      <path
        d={`M ${-12 + neckShift} ${neckTopY + 4} C ${-12 + neckShift * 0.4} ${yT - 3} -13 ${yT + 4} -14 ${neckBotY} Q 0 ${neckBotY + 8} 14 ${neckBotY} C 13 ${yT + 4} ${12 + neckShift * 0.4} ${yT - 3} ${12 + neckShift} ${neckTopY + 4}`}
        fill="none"
        stroke={INK}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );

  // Head pivots directly on exact anatomical neck-skull joint (0, 48)
  const head = (
    <g transform={`translate(0 ${headY}) rotate(${headTilt} 0 48) scale(${b.head * pop})`}>
      <defs>
        <clipPath id={headClipId}>
          <path d={headPathD} />
        </clipPath>
        <linearGradient id={`hg${uid}`} x1={litDir > 0 ? 1 : 0} y1={0.08} x2={litDir > 0 ? 0 : 1} y2={0.92}>
          <stop offset="0" stopColor={mix(skin, "#fff9f0", 0.26)} />
          <stop offset="0.54" stopColor={mix(skin, "#ff4b3e", red)} />
          <stop offset="1" stopColor={mix(headShadow, "#c8241e", red)} />
        </linearGradient>
      </defs>

      {/* Anatomically shaded side ear(s) */}
      {look > 0 ? (
        <g transform="translate(-52 7)">
          <path d="M 4 -13 C -11 -15 -13 13 2 17 Z" fill={skin} stroke={INK} strokeWidth={3.6} strokeLinejoin="round" />
          <path d="M -1 -8 C -7 -6 -8 8 1 11 Z" fill={headShadow} opacity={0.42} />
          <path d="M -3 -5 C -7 0 -5 7 0 9" fill="none" stroke={INK} strokeWidth={2.0} strokeLinecap="round" opacity={0.78} />
        </g>
      ) : (
        <>
          <g>
            <path d="M -51 -6 C -64 -8 -65 19 -51 23 Z" fill={skin} stroke={INK} strokeWidth={3.6} strokeLinejoin="round" />
            <path d="M -53 0 C -59 2 -59 13 -52 16" fill="none" stroke={headShadow} strokeWidth={2.6} strokeLinecap="round" opacity={0.65} />
          </g>
          <g>
            <path d="M 51 -6 C 64 -8 65 19 51 23 Z" fill={skin} stroke={INK} strokeWidth={3.6} strokeLinejoin="round" />
            <path d="M 53 0 C 59 2 59 13 52 16" fill="none" stroke={headShadow} strokeWidth={2.6} strokeLinecap="round" opacity={0.65} />
          </g>
        </>
      )}

      {/* Sculpted angular head with soft studio highlight, Ricks Clips fixed glossy shine & graphic-novel jawline shadow */}
      <path d={headPathD} fill={`url(#hg${uid})`} />
      <g clipPath={`url(#${headClipId})`}>
        {/* Soft sunlit forehead/cheekbone bounce highlight */}
        <ellipse cx={-litDir * 24} cy={-22} rx={25} ry={29} fill="#fffaf2" opacity={0.28} />
        {/* v29 Ricks Clips fixed glossy highlight ("THE SHINE") so every face gleams cleanly at phone size */}
        <ellipse cx={-litDir * 28} cy={-38} rx={12.5} ry={5.4} transform={`rotate(${-litDir * 26} ${-litDir * 28} -38)`} fill="#ffffff" opacity={0.78} />
        <ellipse cx={-litDir * 39} cy={-26} rx={3.6} ry={2.4} transform={`rotate(${-litDir * 26} ${-litDir * 39} -26)`} fill="#ffffff" opacity={0.68} />
        {/* v30 Cool violet-lavender cheek & jawline shadow plane for tactile 3D dome pop */}
        <path
          d={
            litDir < 0
              ? "M 22 -74 C 46 -26 42 28 6 74 L 68 74 L 68 -74 Z"
              : "M -22 -74 C -46 -26 -42 28 -6 74 L -68 74 L -68 -74 Z"
          }
          fill={mix(headShadow, "#6c64a8", 0.38)}
          opacity={0.24}
        />
        {/* Subtle under-chin cool shadow rim */}
        <path d="M -28 49 Q 0 68 28 49 L 34 70 L -34 70 Z" fill={mix(headShadow, "#645ea0", 0.34)} opacity={0.24} />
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
      {ch.mustache && (
        <path d={`M ${look * 14 - 22} 25 q 10 -10 22 -2 q 12 -8 22 2 q -10 10 -22 0 q -12 10 -22 0 Z`} fill={mix(ch.hairColor, INK, 0.26)} stroke={INK} strokeWidth={2.4} />
      )}
      {ch.beard && <path d="M -48 24 Q -42 74 0 78 Q 42 74 48 24 Q 30 50 0 50 Q -30 50 -48 24 Z" fill={ch.hairColor} stroke={INK} strokeWidth={3.4} />}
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
        {/* Subtle bottom garment hem shadow */}
        <rect x={-b.bw} y={yB - 12} width={b.bw * 2} height={18} fill="rgba(18,12,28,0.12)" />
        {/* Organic shoulder & waist fabric drapery creases */}
        <path d={`M ${-b.bw * 0.36} ${yT + b.bh * 0.36} Q ${-b.bw * 0.18} ${yT + b.bh * 0.42} ${-b.bw * 0.05} ${yT + b.bh * 0.38}`} stroke={lo} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.55} />
        <path d={`M ${b.bw * 0.34} ${yT + b.bh * 0.48} Q ${b.bw * 0.18} ${yT + b.bh * 0.54} ${b.bw * 0.06} ${yT + b.bh * 0.50}`} stroke={lo} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.48} />
        {/* Delicate soft shoulder highlight catchlight */}
        <path
          d={`M ${-litDir * b.bw * 0.18} ${yT + 8} Q ${-litDir * b.bw * 0.36} ${yT + 18} ${-litDir * b.bw * 0.42} ${yT + b.bh * 0.30}`}
          fill="none"
          stroke={light.color}
          strokeWidth={4.6}
          strokeLinecap="round"
          opacity={0.14 * light.strength}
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
        <ellipse cx={lieRot ? -60 : 0} cy={lieRot ? -170 : 0} rx={lieRot ? 12 : b.bw * 0.65} ry={lieRot ? 180 : 9} fill="rgba(22,14,30,0.14)" />
      )}
      <g transform={`scale(${mirror * sqX} ${sqY})`}>
        {drawLeg(lLeg, shoeAngleL, -1, true)}
        {drawLeg(rLeg, shoeAngleR, 1, false)}
        <g transform={`rotate(${tilt} 0 ${yB})`}>
          <g transform={`translate(0 ${headY}) rotate(${headTilt} 0 48) scale(${b.head * pop})`}>
            <HairShape hair={ch.hair} color={ch.hairColor} look={look} behind flatten={p.hairFlatten} />
          </g>
          {drawClothedArm(ls, lh, pd.l.bend, -1, handShapeL, p.customArms?.elbowBendL)}
          {stretchNode}
          {body}
          {neck}
          {head}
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
      // v28 Studio-tailored streetwear fleece hoodie: layered hood cowl, deep inner shadow, corded strings with metal aglets, stitched kangaroo pocket & finely ribbed waist cuff!
      return (
        <g>
          {/* Soft drop-shadow cast by hood cowl onto upper chest */}
          <path d={`M -44 ${yT + 4} C -32 ${yT + 34} 32 ${yT + 34} 44 ${yT + 4} L 40 ${yT - 2} L -40 ${yT - 2} Z`} fill="rgba(18,12,32,0.24)" />
          {/* Layered draped fleece hood cowl */}
          <path d={`M -43 ${yT - 3} C -36 ${yT + 26} 36 ${yT + 26} 43 ${yT - 3} Q 0 ${yT + 10} -43 ${yT - 3} Z`} fill={shade(c, -0.15)} {...S} />
          <path d={`M -34 ${yT + 6} Q 0 ${yT + 22} 34 ${yT + 6}`} fill="none" stroke={cHi} strokeWidth={2.0} opacity={0.45} />
          {/* Metallic grommets + curved natural drawstrings with silver aglet tips */}
          <circle cx={-10} cy={yT + 18} r={2.4} fill="#c8cdd8" stroke={INK} strokeWidth={1.4} />
          <circle cx={10} cy={yT + 18} r={2.4} fill="#c8cdd8" stroke={INK} strokeWidth={1.4} />
          <path d={`M -10 ${yT + 19} Q -13 ${yT + 36} -11 ${yT + 51} M 10 ${yT + 19} Q 13 ${yT + 36} 11 ${yT + 51}`} stroke="rgba(16,12,26,0.28)" strokeWidth={4.2} fill="none" strokeLinecap="round" transform="translate(2 2)" />
          <path d={`M -10 ${yT + 19} Q -13 ${yT + 36} -11 ${yT + 51} M 10 ${yT + 19} Q 13 ${yT + 36} 11 ${yT + 51}`} stroke="#faf6ee" strokeWidth={3.6} fill="none" strokeLinecap="round" />
          <line x1={-11.2} y1={yT + 46} x2={-11} y2={yT + 52} stroke="#a6aebc" strokeWidth={3.6} strokeLinecap="round" />
          <line x1={11.2} y1={yT + 46} x2={11} y2={yT + 52} stroke="#a6aebc" strokeWidth={3.6} strokeLinecap="round" />
          {/* Subtle vertical center fleece seam */}
          <line x1={0} y1={yT + 24} x2={0} y2={yT + h * 0.56} stroke={cLo} strokeWidth={1.6} opacity={0.45} />
          {/* Tailored front kangaroo pocket with dark angled side-entry openings & topstitching */}
          <path d={`M -${w * 0.30} ${yT + h * 0.56} L ${w * 0.30} ${yT + h * 0.56} L ${w * 0.38} ${yT + h * 0.84} L -${w * 0.38} ${yT + h * 0.84} Z`} fill={shade(c, -0.10)} {...S} strokeWidth={2.4} />
          <line x1={-w * 0.27} y1={yT + h * 0.60} x2={w * 0.27} y2={yT + h * 0.60} stroke={cHi} strokeWidth={1.5} opacity={0.42} />
          {/* Angled hand-pocket shadow slits */}
          <path d={`M -${w * 0.30} ${yT + h * 0.58} L -${w * 0.36} ${yT + h * 0.78} M ${w * 0.30} ${yT + h * 0.58} L ${w * 0.36} ${yT + h * 0.78}`} stroke={cDeep} strokeWidth={3.2} strokeLinecap="round" />
          {/* Finely ribbed knit waist band with vertical stitch ribs */}
          <rect x={-w} y={yB - 14} width={w * 2} height={17} fill={shade(c, -0.18)} stroke={INK} strokeWidth={2.6} />
          {[-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].map((f) => (
            <line key={f} x1={w * f} y1={yB - 13} x2={w * f} y2={yB + 2} stroke={cDeep} strokeWidth={1.5} opacity={0.62} />
          ))}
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
      const stripeCol = ch.accentColor ?? "#f8f6f0";
      return (
        <g>
          {/* Crisp bold horizontal Breton stripes for instant mobile-screen readability */}
          {Array.from({ length: 7 }).map((_, i) => (
            <rect key={i} x={-w} y={yT + 14 + i * (h / 7.2)} width={w * 2} height={h / 14.5} fill={stripeCol} opacity={0.95} />
          ))}
          {/* Clean folded polo collar & stitched placket */}
          <path d={`M -24 ${yT - 2} L -14 ${yT + 20} L 0 ${yT + 10} Z`} fill="#e9ecf2" {...S} strokeWidth={2.2} />
          <path d={`M 24 ${yT - 2} L 14 ${yT + 20} L 0 ${yT + 10} Z`} fill="#dde2ec" {...S} strokeWidth={2.2} />
          <rect x={-5} y={yT + 10} width={10} height={24} rx={2} fill="#e9ecf2" {...S} strokeWidth={1.8} />
          <circle cx={0} cy={yT + 24} r={2.4} fill={INK} />
          {/* Dark denim-style hem band */}
          <rect x={-w} y={yB - 14} width={w * 2} height={18} fill={shade(c, -0.45)} stroke={INK} strokeWidth={2.2} />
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

const Glasses: React.FC<{ kind: "round" | "square" | "sunglasses" | "sportShades"; look: number; tilt?: number }> = ({ kind, look, tilt = 0 }) => {
  const ox = look * 13;
  if (kind === "sportShades") {
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} 2)` : undefined}>
        {/* Sleek wrap-around glossy sport visor shades */}
        <path
          d={`M ${ox - 47} -10 Q ${ox} -16 ${ox + 47} -10 L ${ox + 43} 10 Q ${ox + 22} 22 ${ox + 5} 10 Q ${ox} 6 ${ox - 5} 10 Q ${ox - 22} 22 ${ox - 43} 10 Z`}
          fill="#182034"
          stroke={INK}
          strokeWidth={3.4}
          strokeLinejoin="round"
        />
        <path d={`M ${ox - 38} -5 Q ${ox} -10 ${ox + 38} -5`} stroke="#7ec8ff" strokeWidth={3.6} fill="none" strokeLinecap="round" opacity={0.62} />
        <path d={`M ${ox - 28} -6 L ${ox - 12} 10 M ${ox + 12} -6 L ${ox + 28} 10`} stroke="#ffffff" strokeWidth={3.2} strokeLinecap="round" opacity={0.55} />
      </g>
    );
  }
  if (kind === "sunglasses")
    return (
      <g transform={tilt ? `rotate(${tilt} ${ox} 2)` : undefined}>
        <path d={`M ${ox - 42} -8 L ${ox - 4} -8 L ${ox - 8} 14 Q ${ox - 24} 22 ${ox - 38} 12 Z M ${ox + 4} -8 L ${ox + 42} -8 L ${ox + 38} 12 Q ${ox + 24} 22 ${ox + 8} 14 Z`} fill="#15161f" stroke={INK} strokeWidth={3.0} />
        <line x1={ox - 6} y1={-6} x2={ox + 6} y2={-6} stroke={INK} strokeWidth={3.0} />
        <path d={`M ${ox - 34} -4 L ${ox - 22} 8 M ${ox + 12} -4 L ${ox + 24} 8`} stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" opacity={0.42} />
      </g>
    );
  const r = 17;
  return (
    <g transform={tilt ? `rotate(${tilt} ${ox} 2)` : undefined} fill="rgba(225,240,255,0.16)" stroke={INK} strokeWidth={3.0} strokeLinejoin="round">
      {kind === "round" ? (
        <>
          <circle cx={ox - 22} cy={2} r={r} />
          <circle cx={ox + 22} cy={2} r={r} />
          <path d={`M ${ox - 31} -5 L ${ox - 24} 2 M ${ox + 13} -5 L ${ox + 20} 2`} stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" opacity={0.55} />
        </>
      ) : (
        <>
          <path d={`M ${ox - 40} -10 L ${ox - 6} -10 L ${ox - 8} 13 L ${ox - 36} 14 Z`} />
          <path d={`M ${ox + 6} -10 L ${ox + 40} -10 L ${ox + 36} 14 L ${ox + 8} 13 Z`} />
          <path d={`M ${ox - 34} -6 L ${ox - 26} 2 M ${ox + 12} -6 L ${ox + 20} 2`} stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" opacity={0.52} />
        </>
      )}
      <line x1={ox - 6} y1={-1} x2={ox + 6} y2={-1} />
    </g>
  );
};
