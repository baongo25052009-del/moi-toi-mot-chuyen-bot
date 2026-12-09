import React from "react";
import { INK } from "../theme";
import type { EXPRESSIONS } from "../catalog";

export type Expression = (typeof EXPRESSIONS)[number];

// Head-local coordinates: (0,0) is the head center, radius R = 68.
// `look` shifts features horizontally (-1 left .. 1 right).
type FaceProps = {
  expression: Expression;
  blink: boolean;
  talk: number; // 0 closed .. 1 open
  look: number;
  t: number; // seconds (for small wobbles)
};

const BW = 7.5; // brow base stroke width

// Expressive tapered cartoon brow (thicker inner edge, crisp tapered outer tail)
const Brow: React.FC<{ x: number; y: number; angle: number; len?: number; flip?: boolean }> = ({ x, y, angle, len = 25 }) => {
  const hw = len / 2;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d={`M ${-hw} 1.5 Q 0 -4.8 ${hw} 0.5 Q 0 1.2 ${-hw} 4.2 Z`}
        fill={INK}
        stroke={INK}
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </g>
  );
};

// Expressive bean eye with crisp highlight glint so characters read alive, not dead dots
const Dot: React.FC<{ x: number; y: number; rx?: number; ry?: number }> = ({ x, y, rx = 7.2, ry = 10.2 }) => (
  <g>
    <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={INK} />
    <circle cx={x - rx * 0.28} cy={y - ry * 0.34} r={Math.max(2.0, rx * 0.32)} fill="#ffffff" opacity={0.92} />
  </g>
);

// eye with an eyelid closing the top `lid` fraction (0..1)
const LidEye: React.FC<{ x: number; y: number; lid: number; tilt?: number }> = ({ x, y, lid, tilt = 0 }) => {
  const rx = 7.5, ry = 10.2;
  const cut = y - ry + lid * ry * 2;
  return (
    <g transform={`rotate(${tilt} ${x} ${y})`}>
      <clipPath id={`lid${Math.round(x)}${Math.round(y)}${Math.round(lid * 10)}`}>
        <rect x={x - 20} y={cut} width={40} height={40} />
      </clipPath>
      <g clipPath={`url(#lid${Math.round(x)}${Math.round(y)}${Math.round(lid * 10)})`}>
        <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={INK} />
        {lid < 0.55 && <circle cx={x - 2.1} cy={y - 3} r={2.1} fill="#ffffff" opacity={0.85} />}
      </g>
      <line x1={x - 11.5} y1={cut} x2={x + 11.5} y2={cut} stroke={INK} strokeWidth={5.2} strokeLinecap="round" />
    </g>
  );
};

const RoundEye: React.FC<{ x: number; y: number; r?: number; p?: number; px?: number; py?: number }> = ({ x, y, r = 15.5, p = 5.8, px = 0, py = 0 }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#ffffff" stroke={INK} strokeWidth={4.8} />
    <circle cx={x + px} cy={y + py} r={p} fill={INK} />
    <circle cx={x + px - p * 0.35} cy={y + py - p * 0.35} r={Math.max(1.8, p * 0.34)} fill="#ffffff" />
  </g>
);

const ClosedArc: React.FC<{ x: number; y: number; up?: boolean; w?: number }> = ({ x, y, up = true, w = 12 }) => (
  <path
    d={up ? `M ${x - w} ${y + 3} Q ${x} ${y - 10} ${x + w} ${y + 3}` : `M ${x - w} ${y - 3} Q ${x} ${y + 9} ${x + w} ${y - 3}`}
    stroke={INK}
    strokeWidth={5.5}
    fill="none"
    strokeLinecap="round"
  />
);

const Teeth: React.FC<{ x: number; y: number; w: number; h: number; rows?: number }> = ({ x, y, w, h, rows = 2 }) => {
  const cols = Math.max(3, Math.round(w / 9));
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h * 0.45} fill="#fff" stroke={INK} strokeWidth={4} />
      {Array.from({ length: cols - 1 }).map((_, i) => (
        <line key={i} x1={x - w / 2 + ((i + 1) * w) / cols} y1={y - h / 2 + 2} x2={x - w / 2 + ((i + 1) * w) / cols} y2={y + h / 2 - 2} stroke={INK} strokeWidth={2.5} />
      ))}
      {rows === 2 && <line x1={x - w / 2 + 3} y1={y} x2={x + w / 2 - 3} y2={y} stroke={INK} strokeWidth={2.5} />}
    </g>
  );
};

const OpenMouth: React.FC<{ x: number; y: number; w: number; h: number; tongue?: boolean; shape?: "d" | "o" | "shout" }> = ({ x, y, w, h, tongue = true, shape = "d" }) => {
  let d: string;
  if (shape === "o") d = `M ${x} ${y - h / 2} C ${x + w / 2} ${y - h / 2} ${x + w / 2} ${y + h / 2} ${x} ${y + h / 2} C ${x - w / 2} ${y + h / 2} ${x - w / 2} ${y - h / 2} ${x} ${y - h / 2} Z`;
  else if (shape === "shout") d = `M ${x - w / 2} ${y - h / 2} L ${x + w / 2} ${y - h / 2} Q ${x + w / 2.6} ${y + h / 2} ${x} ${y + h / 2} Q ${x - w / 2.6} ${y + h / 2} ${x - w / 2} ${y - h / 2} Z`;
  else d = `M ${x - w / 2} ${y - h / 2} Q ${x} ${y - h / 2 + 3} ${x + w / 2} ${y - h / 2} Q ${x + w / 2} ${y + h / 2} ${x} ${y + h / 2} Q ${x - w / 2} ${y + h / 2} ${x - w / 2} ${y - h / 2} Z`;
  const id = `m${Math.round(x)}${Math.round(y)}${Math.round(w)}${Math.round(h)}${shape}`;
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} fill="#5a1f1a" />
      {tongue && <ellipse cx={x} cy={y + h * 0.42} rx={w * 0.32} ry={h * 0.3} fill="#e0605a" clipPath={`url(#${id})`} />}
      {shape !== "o" && h > 10 && <rect x={x - w / 2} y={y - h / 2} width={w} height={Math.min(7, h * 0.25)} fill="#fff" clipPath={`url(#${id})`} />}
      <path d={d} fill="none" stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
    </g>
  );
};

const Line: React.FC<{ d: string; w?: number }> = ({ d, w = 5.5 }) => (
  <path d={d} stroke={INK} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
);

export const Face: React.FC<FaceProps> = ({ expression, blink, talk, look, t }) => {
  const ox = look * 16;
  const ex = 23; // eye half-spacing
  const ey = 2;
  const my = 30;
  const L = ox - ex, Rr = ox + ex;
  const wob = Math.sin(t * 40) * 1.2;

  // eyes -------------------------------------------------------------------
  let eyes: React.ReactNode;
  let brows: React.ReactNode;
  let mouth: React.ReactNode;
  let extra: React.ReactNode = null;

  const dots = (
    <>
      <Dot x={L} y={ey} />
      <Dot x={Rr} y={ey} />
    </>
  );
  const blinkEyes = (
    <>
      <Line d={`M ${L - 8} ${ey + 2} Q ${L} ${ey + 6} ${L + 8} ${ey + 2}`} />
      <Line d={`M ${Rr - 8} ${ey + 2} Q ${Rr} ${ey + 6} ${Rr + 8} ${ey + 2}`} />
    </>
  );

  // v16 expressive 5-viseme lip-sync mouth (cycles A, wide E/teeth, round O, tight U, closed M)
  const talkMouth = (w = 22) => {
    if (talk <= 0.10) return null;
    const viseme = Math.floor(t * 11.5) % 5;
    if (talk < 0.24 || viseme === 4) {
      // M / B / P bilabial closure beat
      return <Line d={`M ${ox - w * 0.42} ${my + 2} Q ${ox} ${my + 5} ${ox + w * 0.42} ${my + 2}`} w={5.2} />;
    }
    if (viseme === 1) {
      // Wide E / I dental vowel showing crisp teeth
      return <Teeth x={ox} y={my + 2} w={Math.max(24, w * 1.18)} h={10 + talk * 6} rows={1} />;
    }
    if (viseme === 2) {
      // Rounded O vowel
      return <OpenMouth x={ox} y={my + 3} w={Math.max(13, w * 0.68)} h={11 + talk * 11} tongue={false} shape="o" />;
    }
    if (viseme === 3) {
      // Compact U vowel
      return <OpenMouth x={ox} y={my + 3} w={Math.max(11, w * 0.56)} h={9 + talk * 8} tongue={false} shape="o" />;
    }
    // Wide open A vowel with upper teeth & warm tongue
    return <OpenMouth x={ox} y={my + 3} w={w * (0.95 + talk * 0.22)} h={8 + talk * 16} tongue={talk > 0.42} shape="d" />;
  };
  const talkBrowLift = talk > 0.30 ? -(talk - 0.30) * 4.5 : 0;

  switch (expression) {
    case "smug":
      eyes = (
        <>
          <LidEye x={L} y={ey} lid={0.45} />
          <LidEye x={Rr} y={ey} lid={0.45} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-26} angle={8} />
          <Brow x={Rr} y={-30} angle={-12} />
        </>
      );
      mouth = talkMouth() ?? <Line d={`M ${ox - 10} ${my + 2} Q ${ox + 4} ${my + 8} ${ox + 14} ${my - 4}`} />;
      break;
    case "happy":
      eyes = dots;
      brows = (
        <>
          <Brow x={L} y={-28} angle={-10} />
          <Brow x={Rr} y={-28} angle={10} />
        </>
      );
      mouth = talkMouth(24) ?? <Line d={`M ${ox - 16} ${my - 2} Q ${ox} ${my + 14} ${ox + 16} ${my - 2}`} />;
      break;
    case "laugh":
      eyes = (
        <>
          <ClosedArc x={L} y={ey} />
          <ClosedArc x={Rr} y={ey} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-28} angle={-12} />
          <Brow x={Rr} y={-28} angle={12} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 4} w={34} h={22 + Math.abs(Math.sin(t * 18)) * 6} />;
      break;
    case "grin":
      eyes = dots;
      brows = (
        <>
          <Brow x={L} y={-27} angle={-6} />
          <Brow x={Rr} y={-27} angle={6} />
        </>
      );
      mouth = <Teeth x={ox} y={my + 2} w={40} h={18} />;
      break;
    case "surprised":
      eyes = (
        <>
          <RoundEye x={L} y={ey - 2} px={look * 4} />
          <RoundEye x={Rr} y={ey - 2} px={look * 4} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-34} angle={-14} len={20} />
          <Brow x={Rr} y={-34} angle={14} len={20} />
        </>
      );
      mouth = talkMouth(16) ?? <OpenMouth x={ox} y={my + 4} w={13} h={15} tongue={false} shape="o" />;
      break;
    case "shocked":
      eyes = (
        <>
          <RoundEye x={L} y={ey - 2} r={16} p={4} />
          <RoundEye x={Rr} y={ey - 2} r={16} p={4} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-36} angle={-18} len={20} />
          <Brow x={Rr} y={-36} angle={18} len={20} />
        </>
      );
      mouth = <Teeth x={ox + wob * 0.5} y={my + 4} w={34} h={18} />;
      break;
    case "angry":
      eyes = dots;
      brows = (
        <>
          <Brow x={L + 2} y={-20} angle={24} />
          <Brow x={Rr - 2} y={-20} angle={-24} />
        </>
      );
      mouth = talkMouth(24) ?? <Line d={`M ${ox - 13} ${my + 6} Q ${ox} ${my - 4} ${ox + 13} ${my + 6}`} />;
      break;
    case "furious":
      eyes = dots;
      brows = (
        <>
          <Brow x={L + 3} y={-18} angle={30} len={26} />
          <Brow x={Rr - 3} y={-18} angle={-30} len={26} />
        </>
      );
      mouth = <OpenMouth x={ox + wob} y={my + 5} w={36} h={20 + talk * 6} shape="shout" />;
      extra = (
        <g stroke="#d62b2b" strokeWidth={4} fill="none" strokeLinecap="round">
          <path d={`M 34 -46 q 6 -2 8 4 M 46 -40 q 2 6 -4 8 M 40 -52 q -6 -2 -8 4`} />
        </g>
      );
      break;
    case "sad":
      eyes = (
        <>
          <Dot x={L} y={ey + 3} ry={8} />
          <Dot x={Rr} y={ey + 3} ry={8} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-24} angle={-20} />
          <Brow x={Rr} y={-24} angle={20} />
        </>
      );
      mouth = talkMouth(18) ?? <Line d={`M ${ox - 12} ${my + 8} Q ${ox} ${my - 2} ${ox + 12} ${my + 8}`} />;
      break;
    case "worried":
      eyes = dots;
      brows = (
        <>
          <Brow x={L} y={-26} angle={-18} />
          <Brow x={Rr} y={-26} angle={18} />
        </>
      );
      mouth = talkMouth(18) ?? <Line d={`M ${ox - 14} ${my + 4} q 5 -6 9 0 q 5 6 9 0 q 5 -6 9 0`} w={4.5} />;
      extra = <Sweat />;
      break;
    case "scared":
      eyes = (
        <>
          <RoundEye x={L} y={ey} r={14} p={3.5} px={wob} />
          <RoundEye x={Rr} y={ey} r={14} p={3.5} px={wob} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-30} angle={-22} len={20} />
          <Brow x={Rr} y={-30} angle={22} len={20} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 6} w={22} h={12 + talk * 8} tongue={false} shape="shout" />;
      extra = <Sweat />;
      break;
    case "suspicious":
      eyes = (
        <>
          <Line d={`M ${L - 10} ${ey} L ${L + 9} ${ey}`} w={7} />
          <Line d={`M ${Rr - 9} ${ey} L ${Rr + 10} ${ey}`} w={7} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-16} angle={10} />
          <Brow x={Rr} y={-16} angle={-10} />
        </>
      );
      mouth = talkMouth(16) ?? <Line d={`M ${ox + 2} ${my + 4} L ${ox + 16} ${my + 1}`} />;
      break;
    case "determined":
      eyes = (
        <>
          <LidEye x={L} y={ey} lid={0.25} tilt={10} />
          <LidEye x={Rr} y={ey} lid={0.25} tilt={-10} />
        </>
      );
      brows = (
        <>
          <Brow x={L + 2} y={-20} angle={18} />
          <Brow x={Rr - 2} y={-20} angle={-18} />
        </>
      );
      mouth = talkMouth(20) ?? <Line d={`M ${ox - 12} ${my + 2} Q ${ox} ${my + 6} ${ox + 12} ${my}`} />;
      break;
    case "sleepy":
      eyes = (
        <>
          <LidEye x={L} y={ey + 2} lid={0.8} />
          <LidEye x={Rr} y={ey + 2} lid={0.8} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-20} angle={0} />
          <Brow x={Rr} y={-20} angle={0} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 4} w={11} h={10} tongue={false} shape="o" />;
      break;
    case "yawn":
      eyes = <><Line d={`M ${L - 10} ${ey} Q ${L} ${ey + 8} ${L + 10} ${ey}`} /><Line d={`M ${Rr - 10} ${ey} Q ${Rr} ${ey + 8} ${Rr + 10} ${ey}`} /></>;
      brows = <><Brow x={L} y={-20} angle={8} /><Brow x={Rr} y={-20} angle={-8} /></>;
      mouth = <OpenMouth x={ox} y={my + 5} w={24} h={24 + 14 * (0.5 + 0.5 * Math.sin(t * 3))} tongue={false} shape="o" />;
      break;
    case "crazy":
      eyes = (
        <>
          <RoundEye x={L} y={ey - 3} r={17} p={3} px={Math.sin(t * 9) * 5} />
          <RoundEye x={Rr} y={ey - 1} r={12} p={3} px={Math.cos(t * 7) * 3} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-34} angle={-20} len={20} />
          <Brow x={Rr} y={-28} angle={28} len={20} />
        </>
      );
      mouth = <Teeth x={ox} y={my + 6} w={48} h={20} />;
      break;
    case "wink":
      eyes = (
        <>
          <Dot x={L} y={ey} />
          <ClosedArc x={Rr} y={ey + 2} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-28} angle={-8} />
          <Brow x={Rr} y={-22} angle={8} />
        </>
      );
      mouth = talkMouth() ?? <Line d={`M ${ox - 14} ${my} Q ${ox} ${my + 12} ${ox + 15} ${my - 3}`} />;
      break;
    case "bored":
      eyes = (
        <>
          <LidEye x={L} y={ey + 1} lid={0.55} />
          <LidEye x={Rr} y={ey + 1} lid={0.55} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-20} angle={2} />
          <Brow x={Rr} y={-20} angle={-2} />
        </>
      );
      mouth = talkMouth(16) ?? <Line d={`M ${ox - 10} ${my + 3} L ${ox + 10} ${my + 3}`} />;
      break;
    case "dead":
      eyes = (
        <>
          <Line d={`M ${L - 8} ${ey - 8} L ${L + 8} ${ey + 8} M ${L + 8} ${ey - 8} L ${L - 8} ${ey + 8}`} w={5.5} />
          <Line d={`M ${Rr - 8} ${ey - 8} L ${Rr + 8} ${ey + 8} M ${Rr + 8} ${ey - 8} L ${Rr - 8} ${ey + 8}`} w={5.5} />
        </>
      );
      brows = null;
      mouth = <Line d={`M ${ox - 14} ${my + 4} q 5 -6 9 0 q 5 6 9 0 q 5 -6 9 0`} w={4.5} />;
      break;
    case "love":
      eyes = (
        <>
          <Heart x={L} y={ey} s={1 + Math.sin(t * 10) * 0.08} />
          <Heart x={Rr} y={ey} s={1 + Math.sin(t * 10) * 0.08} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-30} angle={-10} len={18} />
          <Brow x={Rr} y={-30} angle={10} len={18} />
        </>
      );
      mouth = talkMouth(22) ?? <Line d={`M ${ox - 14} ${my} Q ${ox} ${my + 12} ${ox + 14} ${my}`} />;
      break;
    case "cry": {
      const tearShift = (t * 28) % 24;
      eyes = (
        <>
          <ClosedArc x={L} y={ey + 1} up={false} w={11} />
          <ClosedArc x={Rr} y={ey + 1} up={false} w={11} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-24} angle={-22} len={22} />
          <Brow x={Rr} y={-24} angle={22} len={22} />
        </>
      );
      mouth = <OpenMouth x={ox + wob * 0.6} y={my + 6} w={26} h={16 + Math.abs(Math.sin(t * 14)) * 6} shape="shout" />;
      extra = (
        <g>
          <path d={`M ${L - 4} ${ey + 8} Q ${L - 8} ${ey + 30} ${L - 5} ${ey + 50}`} stroke="#6ecbff" strokeWidth={8} strokeLinecap="round" fill="none" opacity={0.85} />
          <path d={`M ${Rr + 4} ${ey + 8} Q ${Rr + 8} ${ey + 30} ${Rr + 5} ${ey + 50}`} stroke="#6ecbff" strokeWidth={8} strokeLinecap="round" fill="none" opacity={0.85} />
          <circle cx={L - 6} cy={ey + 16 + tearShift} r={4.5} fill="#b8ecff" />
          <circle cx={Rr + 6} cy={ey + 20 + ((tearShift + 12) % 24)} r={4.5} fill="#b8ecff" />
        </g>
      );
      break;
    }
    case "blush":
      eyes = dots;
      brows = (
        <>
          <Brow x={L} y={-28} angle={-10} len={20} />
          <Brow x={Rr} y={-28} angle={10} len={20} />
        </>
      );
      mouth = talkMouth(18) ?? <Line d={`M ${ox - 10} ${my + 1} Q ${ox} ${my + 9} ${ox + 10} ${my + 1}`} />;
      extra = (
        <g opacity={0.58}>
          <ellipse cx={L - 10} cy={ey + 19} rx={13} ry={7.5} fill="#ff748c" />
          <ellipse cx={Rr + 10} cy={ey + 19} rx={13} ry={7.5} fill="#ff748c" />
        </g>
      );
      break;
    case "scheming":
      eyes = (
        <>
          <LidEye x={L} y={ey} lid={0.5} tilt={12} />
          <LidEye x={Rr} y={ey} lid={0.5} tilt={-12} />
        </>
      );
      brows = (
        <>
          <Brow x={L + 2} y={-20} angle={22} len={25} />
          <Brow x={Rr - 2} y={-20} angle={-22} len={25} />
        </>
      );
      mouth = talkMouth(26) ?? <Line d={`M ${ox - 20} ${my + 2} Q ${ox} ${my + 16} ${ox + 22} ${my - 4}`} w={5.5} />;
      break;
    case "starstruck": {
      const pulse = 1 + Math.sin(t * 10) * 0.10;
      const starAt = (cx: number, cy: number) => {
        const pts = Array.from({ length: 10 }).map((_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = (i % 2 === 0 ? 15 : 6.5) * pulse;
          return `${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`;
        });
        return <polygon points={pts.join(" ")} fill="#ffd43b" stroke={INK} strokeWidth={3.2} strokeLinejoin="round" />;
      };
      eyes = (
        <>
          {starAt(L, ey)}
          {starAt(Rr, ey)}
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-32} angle={-14} len={20} />
          <Brow x={Rr} y={-32} angle={14} len={20} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 4} w={26} h={16 + talk * 6} />;
      break;
    }
    case "sweatSmile":
      eyes = (
        <>
          <ClosedArc x={L} y={ey + 1} w={11} />
          <ClosedArc x={Rr} y={ey + 1} w={11} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-28} angle={-16} len={22} />
          <Brow x={Rr} y={-28} angle={16} len={22} />
        </>
      );
      mouth = <Teeth x={ox} y={my + 2} w={34} h={15} rows={1} />;
      extra = <Sweat />;
      break;
    case "cool":
      eyes = (
        <>
          <LidEye x={L} y={ey} lid={0.42} />
          <LidEye x={Rr} y={ey} lid={0.42} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-25} angle={4} len={24} />
          <Brow x={Rr} y={-27} angle={-8} len={24} />
        </>
      );
      mouth = talkMouth(20) ?? <Line d={`M ${ox - 10} ${my + 3} Q ${ox + 6} ${my + 6} ${ox + 16} ${my - 3}`} />;
      break;
    // ==================== v10 Multi-Genre Viral Faces (+6 -> 33 total!) ====================
    case "terrified": {
      const jit = Math.sin(t * 48) * 1.8;
      eyes = (
        <>
          <RoundEye x={L} y={ey - 3} r={17} p={2.8} px={jit} py={jit * 0.5} />
          <RoundEye x={Rr} y={ey - 3} r={17} p={2.8} px={-jit} py={-jit * 0.5} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-35} angle={-26} len={22} />
          <Brow x={Rr} y={-35} angle={26} len={22} />
        </>
      );
      mouth = <OpenMouth x={ox + jit * 0.4} y={my + 6} w={30} h={24 + Math.abs(Math.sin(t * 22)) * 5} shape="shout" />;
      extra = (
        <g>
          <path d="M -52 -46 Q 0 -32 52 -46" stroke="#30486c" strokeWidth={8} opacity={0.28} fill="none" strokeLinecap="round" />
          <Sweat />
        </g>
      );
      break;
    }
    case "mindBlown": {
      const pulse = 1 + Math.sin(t * 14) * 0.12;
      eyes = (
        <>
          <RoundEye x={L} y={ey - 3} r={17 * pulse} p={6.5} />
          <RoundEye x={Rr} y={ey - 3} r={17 * pulse} p={6.5} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-38} angle={-20} len={22} />
          <Brow x={Rr} y={-38} angle={20} len={22} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 6} w={32} h={24 + talk * 6} shape="o" />;
      extra = (
        <g stroke="#ffb422" strokeWidth={4} strokeLinecap="round">
          <line x1={-46} y1={-52} x2={-58} y2={-64} />
          <line x1={0} y1={-58} x2={0} y2={-72} />
          <line x1={46} y1={-52} x2={58} y2={-64} />
        </g>
      );
      break;
    }
    case "smirk":
      eyes = (
        <>
          <LidEye x={L} y={ey} lid={0.34} />
          <Dot x={Rr} y={ey} rx={7.2} ry={9.8} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-23} angle={10} len={24} />
          <Brow x={Rr} y={-33} angle={-16} len={24} />
        </>
      );
      mouth = talkMouth(22) ?? <Line d={`M ${ox - 12} ${my + 4} Q ${ox + 6} ${my + 9} ${ox + 20} ${my - 6}`} w={5.5} />;
      break;
    case "disgusted":
      eyes = (
        <>
          <Line d={`M ${L - 10} ${ey - 5} L ${L + 8} ${ey + 2} L ${L - 10} ${ey + 9}`} w={5.5} />
          <Line d={`M ${Rr + 10} ${ey - 5} L ${Rr - 8} ${ey + 2} L ${Rr + 10} ${ey + 9}`} w={5.5} />
        </>
      );
      brows = (
        <>
          <Brow x={L + 2} y={-18} angle={20} len={22} />
          <Brow x={Rr - 2} y={-18} angle={-20} len={22} />
        </>
      );
      mouth = <Line d={`M ${ox - 18} ${my + 6} q 6 -8 12 0 q 6 8 12 0 q 6 -8 12 0`} w={5.5} />;
      break;
    case "puppyEyes":
      eyes = (
        <>
          <g>
            <circle cx={L} cy={ey + 1} r={16} fill={INK} />
            <circle cx={L - 5} cy={ey - 5} r={5.5} fill="#ffffff" />
            <circle cx={L + 5} cy={ey + 5} r={2.8} fill="#ffffff" opacity={0.9} />
          </g>
          <g>
            <circle cx={Rr} cy={ey + 1} r={16} fill={INK} />
            <circle cx={Rr - 5} cy={ey - 5} r={5.5} fill="#ffffff" />
            <circle cx={Rr + 5} cy={ey + 5} r={2.8} fill="#ffffff" opacity={0.9} />
          </g>
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-28} angle={-24} len={20} />
          <Brow x={Rr} y={-28} angle={24} len={20} />
        </>
      );
      mouth = talkMouth(16) ?? <Line d={`M ${ox - 10} ${my + 5} Q ${ox - 4} ${my + 1} ${ox} ${my + 5} Q ${ox + 4} ${my + 1} ${ox + 10} ${my + 5}`} w={4.8} />;
      extra = (
        <g opacity={0.45}>
          <ellipse cx={L - 12} cy={ey + 21} rx={10} ry={6} fill="#ff84a2" />
          <ellipse cx={Rr + 12} cy={ey + 21} rx={10} ry={6} fill="#ff84a2" />
        </g>
      );
      break;
    case "possessed": {
      const glow = 0.72 + 0.28 * Math.sin(t * 10);
      eyes = (
        <>
          <circle cx={L} cy={ey} r={13} fill="#261038" stroke={INK} strokeWidth={4} />
          <circle cx={L} cy={ey} r={6.5} fill="#72ff98" opacity={glow} />
          <circle cx={Rr} cy={ey} r={13} fill="#261038" stroke={INK} strokeWidth={4} />
          <circle cx={Rr} cy={ey} r={6.5} fill="#72ff98" opacity={glow} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-24} angle={18} len={24} />
          <Brow x={Rr} y={-24} angle={-18} len={24} />
        </>
      );
      mouth = <Line d={`M ${ox - 24} ${my - 2} Q ${ox} ${my + 22} ${ox + 24} ${my - 2}`} w={5.5} />;
      break;
    }
    case "zombieSad": {
      const shimmer = 0.75 + 0.25 * Math.sin(t * 6);
      eyes = (
        <>
          <circle cx={L} cy={ey + 1} r={14} fill="#b8d9d2" stroke={INK} strokeWidth={4} />
          <circle cx={L} cy={ey + 1} r={7} fill="#ffffff" opacity={shimmer} />
          <circle cx={Rr} cy={ey + 1} r={14} fill="#b8d9d2" stroke={INK} strokeWidth={4} />
          <circle cx={Rr} cy={ey + 1} r={7} fill="#ffffff" opacity={shimmer} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-26} angle={-24} len={20} />
          <Brow x={Rr} y={-26} angle={24} len={20} />
        </>
      );
      mouth = talkMouth(16) ?? <Line d={`M ${ox - 12} ${my + 9} Q ${ox} ${my} ${ox + 12} ${my + 9}`} w={5} />;
      extra = <circle cx={Rr + 11} cy={ey + 16 + ((t * 28) % 14)} r={4.5} fill="#84d8ff" stroke={INK} strokeWidth={2} />;
      break;
    }
    case "heartbreak":
      eyes = (
        <>
          <RoundEye x={L} y={ey - 1} r={16} p={5.5} px={wob * 0.5} />
          <RoundEye x={Rr} y={ey - 1} r={16} p={5.5} px={wob * 0.5} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-32} angle={-24} len={20} />
          <Brow x={Rr} y={-32} angle={24} len={20} />
        </>
      );
      mouth = talkMouth(16) ?? <OpenMouth x={ox} y={my + 6} w={18} h={14} tongue={false} shape="o" />;
      extra = (
        <g>
          <g opacity={0.55}>
            <ellipse cx={L - 12} cy={ey + 22} rx={11} ry={6} fill="#ff6b8b" />
            <ellipse cx={Rr + 12} cy={ey + 22} rx={11} ry={6} fill="#ff6b8b" />
          </g>
          <path d="M 46 -26 C 34 -34 36 -44 42 -44 C 44 -44 46 -41 46 -39 C 46 -41 48 -44 50 -44 C 56 -44 58 -34 46 -26 Z" fill="#e23b4a" stroke={INK} strokeWidth={2.5} />
          <path d="M 46 -41 L 43 -35 L 48 -33 L 45 -27" stroke="#ffffff" strokeWidth={2.5} fill="none" />
        </g>
      );
      break;
    case "genius":
      eyes = (
        <>
          <Dot x={L + 1} y={ey + 1} rx={9} ry={7.5} />
          <Dot x={Rr + 1} y={ey + 1} rx={9} ry={7.5} />
          <circle cx={L + 3} cy={ey - 1} r={2.5} fill="#7dd3fc" />
          <circle cx={Rr + 3} cy={ey - 1} r={2.5} fill="#7dd3fc" />
        </>
      );
      brows = (
        <>
          <Brow x={L + 2} y={-20} angle={18} len={24} />
          <Brow x={Rr - 1} y={-24} angle={-14} len={24} />
        </>
      );
      mouth = talkMouth(22) ?? <Line d={`M ${ox - 10} ${my + 5} Q ${ox + 8} ${my + 10} ${ox + 22} ${my - 4}`} w={5.2} />;
      break;
    case "frozenCold": {
      const chatter = Math.sin(t * 36) * 2.4;
      eyes = (
        <>
          <RoundEye x={L} y={ey} r={13} p={4} px={chatter} />
          <RoundEye x={Rr} y={ey} r={13} p={4} px={chatter} />
        </>
      );
      brows = (
        <>
          <Brow x={L} y={-28} angle={-20} len={20} />
          <Brow x={Rr} y={-28} angle={20} len={20} />
        </>
      );
      mouth = <Teeth x={ox + chatter} y={my + 6} w={30} h={14} />;
      extra = (
        <g opacity={0.42}>
          <ellipse cx={L - 10} cy={ey + 20} rx={11} ry={6} fill="#60a5fa" />
          <ellipse cx={Rr + 10} cy={ey + 20} rx={11} ry={6} fill="#60a5fa" />
        </g>
      );
      break;
    }
    default: // neutral
      eyes = dots;
      brows = (
        <>
          <Brow x={L} y={-26} angle={-3} />
          <Brow x={Rr} y={-26} angle={3} />
        </>
      );
      mouth = talkMouth() ?? <Line d={`M ${ox - 8} ${my + 2} L ${ox + 8} ${my + 2}`} />;
  }

  const canBlink = ["neutral", "smug", "happy", "grin", "angry", "sad", "worried", "determined", "bored", "furious", "wink", "suspicious", "blush", "scheming", "cool", "smirk", "puppyEyes", "genius"].includes(expression);
  return (
    <g>
      {blink && canBlink ? blinkEyes : eyes}
      <g transform={talkBrowLift ? `translate(0 ${talkBrowLift.toFixed(2)})` : undefined}>{brows}</g>
      {mouth}
      {extra}
    </g>
  );
};

const Sweat: React.FC = () => (
  <path d="M 52 -30 q -9 14 -2 19 q 9 4 9 -6 q -1 -6 -7 -13 Z" fill="#9fd8ff" stroke={INK} strokeWidth={3.5} />
);

const Heart: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M 0 9 C -14 -1 -12 -12 -5 -12 C -2 -12 0 -9 0 -7 C 0 -9 2 -12 5 -12 C 12 -12 14 -1 0 9 Z"
    fill="#e23b4a"
    stroke={INK}
    strokeWidth={3}
  />
);
