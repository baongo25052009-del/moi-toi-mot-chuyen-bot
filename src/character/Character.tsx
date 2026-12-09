import React from "react";
import { INK, clamp, easeOut, hashStr, mix, shade } from "../theme";
import { FONT } from "../font";
import type { Character as CharDef } from "../schema";
import { Face, type Expression } from "./faces";
import { HairShape, HatShape, Star } from "./headwear";
import { poseDefFor, lerpPose, type ArmT, type LegT, type Pose, type PoseDef } from "./poses";
import { strikeSwing, rightHand } from "../location3d/aim";
import { CONTACT_HAND } from "./contactGeometry";
import { curvePath, jointedLimbPath, limbPath, solveJoint2Bone, type ArmCurve } from "./limb";

type Vec = [number, number];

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
};

const bodyPath = (w: number, yT: number, yB: number, flare = 0) => {
  const h = yB - yT;
  const wb = w * (0.5 + flare);
  return `M 0 ${yT} C ${w * 0.47} ${yT} ${w * 0.52} ${yT + h * 0.22} ${w * 0.5} ${yT + h * 0.52} C ${wb} ${yB - h * 0.06} ${wb * 0.66} ${yB} 0 ${yB} C ${-wb * 0.66} ${yB} ${-wb} ${yB - h * 0.06} ${-w * 0.5} ${yT + h * 0.52} C ${-w * 0.52} ${yT + h * 0.22} ${-w * 0.47} ${yT} 0 ${yT} Z`;
};

const limb = limbPath;

export const Character: React.FC<CharacterProps> = (p) => {
  const { ch, t, frame } = p;
  const b = BUILD[ch.build] ?? BUILD.normal;
  const seed = hashStr(p.id);
  const uid = p.id.replace(/[^a-zA-Z0-9]/g, "") + Math.round(seed * 1e6);
  const base = ch.color;
  const mirror = p.facing === "left" ? -1 : 1;
  const look = p.facing === "front" ? 0 : 1;

  // ---------------- pose blending (v10: honors seated posture lock across upper-body beats!) ----------------
  const dropSeat = p.seatedDrop ?? 58;
  const target = poseDefFor(p.pose, !!p.seated, dropSeat);
  const from = p.prevPose ? poseDefFor(p.prevPose, p.prevSeated ?? !!p.seated, dropSeat) : target;
  const pt = easeOut(clamp(p.poseT ?? 1));
  const pd: PoseDef = lerpPose(from, target, pt);

  // ---------------- body metrics & continuous living idle ----------------
  const isSleepy = p.expression === "sleepy" || p.pose === "leanBack";
  const breathe = Math.sin(t * (isSleepy ? 1.55 : 2.5) + seed * 6) * (isSleepy ? 0.024 : 0.018);
  const idleSway = Math.sin(t * 1.4 + seed * 9) * (isSleepy ? 2.4 : 1.3);
  const drowsyNod = isSleepy ? Math.sin(t * 1.55 + seed * 6) * 4.5 : 0;
  const talkNod = p.talking ? Math.sin(t * 9.5 + seed * 4) * 3.8 + Math.sin(t * 3.1 + seed) * 1.6 : 0;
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
  const bob = (walking ? Math.abs(Math.sin(phase)) * (walking > 1.2 ? 10 : 5) : 0) + actionBob;

  const leg = b.leg;
  const drop = pd.drop;
  const yB = -leg + 8 + drop - bob; // body bottom
  const yT = yB - b.bh * (1 + breathe); // body top
  const headR = 68 * b.head;
  const headY = yT - headR * 0.68;
  const shoulderY = yT + 34;
  const sx = b.bw * 0.4;
  const hipY = yB - 6;

  // ---------------- arms (using exact shared rig math for contact/grip parity) ----------------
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
  const lh: Vec = rig.leftRaw, rh: Vec = rig.handRaw;
  const ls: Vec = [-sx, shoulderY], rs: Vec = [sx, shoulderY];

  // ---------------- articulated 2-bone IK legs (ZERO seated frog-legs, clean profile/front knees!) ----------------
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
      pos: [side * (22 + lg.out) + (lg.dx ?? 0) + stepX, -lg.lift - liftY - kickY],
      liftNorm: swingUp,
      stepX,
    };
  };
  const lfObj = foot(pd.ll, -1, phase);
  const rfObj = foot(pd.rl, 1, phase + Math.PI);
  const lhip: Vec = [-b.bw * 0.2, hipY], rhip: Vec = [b.bw * 0.2, hipY];

  const thighLen = leg * 0.56;
  const shinLen = leg * 0.56;
  const seated = drop > 30 && p.pose !== "meditate" && p.pose !== "rideBike" && p.pose !== "crawl" && p.pose !== "beg" && p.pose !== "collapse" && p.pose !== "buildFire" && p.pose !== "crouchPick" && p.pose !== "examineFloor";

  const resolveLeg = (hip: Vec, baseFoot: Vec, lg: LegT, side: number, liftNorm: number): { path: string; foot: Vec } => {
    if (p.pose === "crouchPick" || p.pose === "examineFloor") {
      // Grounded athletic crouch: knees project forward cleanly while both feet stay planted on the ground
      const planted: Vec = [baseFoot[0], 0];
      const knee = solveJoint2Bone(hip, planted, thighLen, shinLen, 1);
      return { path: jointedLimbPath(hip, knee, planted), foot: planted };
    }
    if (p.pose === "meditate") {
      // Symmetrical zen lotus knees tucked cleanly under body
      const knee: Vec = [hip[0] + side * 38, hip[1] + 24];
      const f: Vec = [side * 10, hip[1] + 34];
      return { path: jointedLimbPath(hip, knee, f), foot: f };
    }
    if (p.pose === "rideBike") {
      // Smooth opposite-phase cycling pedaling motion
      const cyc = t * 8.5 + (side > 0 ? Math.PI : 0);
      const pedal: Vec = [hip[0] + 18 + Math.cos(cyc) * 20, Math.min(-6, hip[1] + 50 + Math.sin(cyc) * 16)];
      const knee = solveJoint2Bone(hip, pedal, leg * 0.50, leg * 0.50, 1);
      return { path: jointedLimbPath(hip, knee, pedal), foot: pedal };
    }
    if (seated) {
      if (look > 0) {
        // Side-profile seated: both thighs project cleanly forward (+x), shins hang straight down to grounded feet
        const kx = hip[0] + (side > 0 ? 34 : 28);
        const ky = Math.min(-14, hip[1] + 12);
        const f: Vec = [kx + 4, 0];
        return { path: jointedLimbPath(hip, [kx, ky], f), foot: f };
      }
      // Front-facing seated: neat natural knees aligned near hip width — ZERO splayed frog legs!
      const kx = hip[0] + side * 5;
      const ky = Math.min(-16, (hip[1] + baseFoot[1]) * 0.52);
      const f: Vec = [hip[0] + side * 6, 0];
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
    return { path: limb(hip, baseFoot, lg.bend, side), foot: baseFoot };
  };

  const lLeg = resolveLeg(lhip, lfObj.pos, pd.ll, -1, lfObj.liftNorm);
  const rLeg = resolveLeg(rhip, rfObj.pos, pd.rl, 1, rfObj.liftNorm);
  const lf = lLeg.foot, rf = rLeg.foot;

  // ---------------- face timing ----------------
  const blinkPeriod = 96 + Math.floor(seed * 50);
  const blink = walking <= 1.2 && (frame + Math.floor(seed * 200)) % blinkPeriod < 4;
  const talk = p.talking
    ? clamp(0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 6.5 + seed * 5) * Math.sin(t * 2 * Math.PI * 1.7 + 1) + 0.25 * Math.sin(t * 31))
    : 0;
  const pop = p.exprAge !== undefined && p.exprAge < 8 ? 1 + 0.07 * Math.sin((p.exprAge / 8) * Math.PI) : 1;

  // ---------------- stylized 2-tone cel colors ----------------
  const light = p.light ?? { side: -0.6, color: "#fff4dc", strength: 0.5 };
  const lightSide = light.side * mirror;
  const litDir = lightSide < 0 ? -1 : 1; // -1 = light from left, +1 = light from right
  const hi = shade(base, 0.20), lo = shade(base, -0.26);
  // Crisp warm-ivory bean face (never dull grey, never realistic skin nose)
  const skin = ch.skin === "#ffffff" ? "#faf8f4" : ch.skin;
  const headShadow = mix(skin, "#c6b8c4", 0.34);
  const red = p.expression === "furious" ? 0.55 : p.expression === "angry" ? 0.14 : 0;

  const SW = 8.5; // Crisp thick Ricks-style plum-black outline
  const flare = ch.outfit === "dress" || ch.outfit === "robe" ? 0.14 : 0;
  const bp = bodyPath(b.bw, yT, yB, flare);

  const arm = (s: Vec, h: Vec, bend: number, side: number) => {
    const d = limb(s, h, bend, side);
    return (
      <g>
        <path d={d} stroke={INK} strokeWidth={11.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* Rounded cartoon mitten hand */}
        <ellipse cx={h[0]} cy={h[1]} rx={10.5} ry={9.2} fill={INK} />
      </g>
    );
  };

  const legW = 9.2;
  const shoeAngleL = walking > 0.1 ? -lfObj.liftNorm * 22 : 0;
  const shoeAngleR = walking > 0.1 ? -rfObj.liftNorm * 22 : 0;
  const legs = (
    <g>
      <path d={lLeg.path} stroke={INK} strokeWidth={legW} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={rLeg.path} stroke={INK} strokeWidth={legW} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx={lf[0] - 3 + look * 7} cy={lf[1] - 2} rx={14.5} ry={8.5} fill={INK} transform={`rotate(${shoeAngleL} ${lf[0]} ${lf[1]})`} />
      <ellipse cx={rf[0] + 3 + look * 7} cy={rf[1] - 2} rx={14.5} ry={8.5} fill={INK} transform={`rotate(${shoeAngleR} ${rf[0]} ${rf[1]})`} />
    </g>
  );

  const headClipId = `hc${uid}`;
  const head = (
    <g transform={`translate(0 ${headY}) rotate(${pd.headTilt + idleSway + drowsyNod + talkNod}) scale(${b.head * pop})`}>
      <defs>
        <clipPath id={headClipId}>
          <circle cx={0} cy={0} r={67} />
        </clipPath>
        <radialGradient id={`hg${uid}`} cx={0.5 - litDir * 0.16} cy={0.34} r={0.78}>
          <stop offset="0.62" stopColor={mix(skin, "#ff4b3e", red)} />
          <stop offset="1" stopColor={mix(headShadow, "#c8241e", red)} />
        </radialGradient>
      </defs>
      <circle cx={0} cy={0} r={68} fill={`url(#hg${uid})`} />
      {/* Crisp cel shadow crescent on the shadow side — clean white face with zero stray edge spots */}
      <g clipPath={`url(#${headClipId})`}>
        <path
          d={`M ${-litDir * 10} -74 C ${-litDir * 68} -48 ${-litDir * 64} 42 ${-litDir * 4} 72 C ${-litDir * 58} 76 ${-litDir * 82} 28 ${-litDir * 80} -24 C ${-litDir * 78} -64 ${-litDir * 44} -76 ${-litDir * 10} -74 Z`}
          fill={mix(headShadow, "#6c5b7b", 0.22)}
          opacity={0.38}
        />
      </g>
      <circle cx={0} cy={0} r={68} fill="none" stroke={INK} strokeWidth={SW} />
      <Face expression={p.expression} blink={blink} talk={talk} look={look} t={t} />
      {ch.mustache && (
        <path d={`M ${look * 16 - 22} 22 q 10 -10 22 -2 q 12 -8 22 2 q -10 10 -22 0 q -12 10 -22 0 Z`} fill={mix(ch.hairColor, INK, 0.3)} stroke={INK} strokeWidth={3} />
      )}
      {ch.beard && <path d="M -60 20 Q -56 86 0 92 Q 56 86 60 20 Q 40 54 0 54 Q -40 54 -60 20 Z" fill={ch.hairColor} stroke={INK} strokeWidth={4.5} />}
      {ch.glasses !== "none" && <Glasses kind={ch.glasses} look={look} />}
      <HairShape hair={ch.hair} color={ch.hairColor} look={look} />
      <HatShape hat={ch.hat} color={ch.hatColor} look={look} />
    </g>
  );

  const clipId = `bc${uid}`;
  const body = (
    <g>
      <defs>
        <clipPath id={clipId}>
          <path d={bp} />
        </clipPath>
        <linearGradient id={`bg${uid}`} x1={litDir > 0 ? 1 : 0} y1={0} x2={litDir > 0 ? 0 : 1} y2={0.28}>
          <stop offset="0" stopColor={hi} />
          <stop offset="0.48" stopColor={base} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
      </defs>
      <path d={bp} fill={`url(#bg${uid})`} />
      <g clipPath={`url(#${clipId})`}>
        <Outfit ch={ch} w={b.bw} yT={yT} yB={yB} />
        {/* Crisp 2-tone shadow flank on shadow side */}
        <rect x={litDir > 0 ? -b.bw : b.bw * 0.22} y={yT - 10} width={b.bw * 0.78} height={b.bh + 30} fill="rgba(28,18,44,0.18)" />
        {/* Grounding cast shadow directly beneath the chin */}
        <ellipse cx={0} cy={yT + 8} rx={b.bw * 0.44} ry={22} fill="rgba(28,18,44,0.22)" />
        {/* Bottom occlusion */}
        <ellipse cx={0} cy={yB + 10} rx={b.bw * 0.6} ry={34} fill="rgba(20,14,32,0.18)" />
        {/* Clean INNER rim-light highlight along the lit edge */}
        <path
          d={bp}
          fill="none"
          stroke={light.color}
          strokeWidth={13}
          opacity={0.42 * light.strength}
          transform={`translate(${-litDir * 6} 2)`}
        />
      </g>
      <path d={bp} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      {ch.badge && <Badge yT={yT} w={b.bw} />}
    </g>
  );

  const lieRot = (p.pose === "lie" || p.pose === "liePull") ? -90 : 0;
  const tilt = pd.tilt + (walking ? 2 : 0);
  const heldPos: Vec = rig.held;

  return (
    <g transform={lieRot ? `translate(0 -60) rotate(${lieRot})` : undefined}>
      {/* Subtle immediate sole shadow (3D ContactShadow handles the floor pool) */}
      <ellipse cx={lieRot ? -60 : 0} cy={lieRot ? -170 : 0} rx={lieRot ? 12 : b.bw * 0.65} ry={lieRot ? 180 : 9} fill="rgba(22,14,30,0.16)" />
      <g transform={`scale(${mirror} 1)`}>
        <g transform={`rotate(${tilt} 0 ${yB})`}>
          <g transform={`translate(0 ${headY}) rotate(${pd.headTilt + idleSway + drowsyNod}) scale(${b.head * pop})`}>
            <HairShape hair={ch.hair} color={ch.hairColor} look={look} behind />
          </g>
          {legs}
          {body}
          {head}
          {arm(ls, lh, pd.l.bend, -1)}
          {arm(rs, rh, pd.r.bend, 1)}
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
  const S = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const };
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
          <path d={`M -40 ${yT - 6} Q 0 ${yT + 34} 40 ${yT - 6}`} fill={shade(c, -0.15)} {...S} />
          <path d={`M -8 ${yT + 18} l -2 30 M 8 ${yT + 18} l 2 30`} stroke="#f4f4f2" strokeWidth={4} strokeLinecap="round" />
          <path d={`M -${w * 0.3} ${yT + h * 0.62} L ${w * 0.3} ${yT + h * 0.62} L ${w * 0.36} ${yT + h * 0.84} L -${w * 0.36} ${yT + h * 0.84} Z`} fill={shade(c, -0.1)} {...S} strokeWidth={3} />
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
          {/* the outline is painted first and the white number on top of it: at small sizes an outline over the fill eats the digits and makes them shimmer */}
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

const Glasses: React.FC<{ kind: "round" | "square" | "sunglasses"; look: number }> = ({ kind, look }) => {
  const ox = look * 16;
  if (kind === "sunglasses")
    return (
      <g>
        <path d={`M ${ox - 42} -8 L ${ox - 4} -8 L ${ox - 8} 14 Q ${ox - 24} 22 ${ox - 38} 12 Z M ${ox + 4} -8 L ${ox + 42} -8 L ${ox + 38} 12 Q ${ox + 24} 22 ${ox + 8} 14 Z`} fill="#15151b" stroke={INK} strokeWidth={4} />
        <line x1={ox - 6} y1={-6} x2={ox + 6} y2={-6} stroke={INK} strokeWidth={4} />
        <path d={`M ${ox - 34} -4 l 10 0`} stroke="#ffffff" strokeWidth={3} opacity={0.6} />
      </g>
    );
  const r = 17;
  return (
    <g fill="rgba(255,255,255,0.15)" stroke={INK} strokeWidth={4}>
      {kind === "round" ? (
        <>
          <circle cx={ox - 23} cy={2} r={r} />
          <circle cx={ox + 23} cy={2} r={r} />
        </>
      ) : (
        <>
          <rect x={ox - 40} y={-12} width={34} height={27} rx={5} />
          <rect x={ox + 6} y={-12} width={34} height={27} rx={5} />
        </>
      )}
      <line x1={ox - 6} y1={0} x2={ox + 6} y2={0} />
    </g>
  );
};
