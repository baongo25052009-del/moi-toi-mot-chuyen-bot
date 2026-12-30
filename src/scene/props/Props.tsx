import React from "react";
import { INK, clamp, easeOut, hashStr, mix, shade } from "../../theme";
import type { PROPS } from "../../catalog";
import { Star } from "../../character/headwear";
import { BLANKET_GEOMETRY } from "./geometry";

export type PropType = (typeof PROPS)[number];
export type PropOpts = { color?: string; label?: string; t: number; seed: number; /** the scale the prop is drawn at in a 3D location: a sign keeps its face above the heads at any scale */ scale?: number; /** seconds from shot start when a box lid swings open (E24: the blue box opens on "mở"); undefined = stays shut */ openAt?: number; /** rampump only: which part of the pump cycle this diagram shot shows (E25 v2); undefined = "slam". firebox only: "idle" (door shut, crank still) | "crank" (door opens, crank accelerates) | "fast" (crank fast) | "faster" (crank faster than fast, E27 v2) | "pileup" (crank very fast, pulses bunched). paper only: "ticks" (discrete rhythm ticks, E27 v4 S19) | "pileup" (dense bunched ticks, E27 v4 S16). seismoscope only: "shake" (vessel trembles, west ball drops into the west toad's mouth, F01) | "dropped" (west ball rests in the west toad's mouth, F01). railjoint only: "idle" (straight rails, gap open) | "closed" (straight rails, gap shut by heat) | "buckle" (rails bow sideways over ~1s from openAt, F02) | "buckled" (bow full) | "welded" (continuous rail, no joint, no gap) | "closing" (gap shuts over ~1s from openAt) | "opening" (gap opens over ~1s from openAt). keepsake only: "closed" (wooden lid shut) | "open" (lid swung up, letters + framed photo visible, F03). bellpost only: "ring" (bell swings, rope sways, F05) | "still" (bell at rest, F05). coffin only: "open" (lid propped at the head end, F05) | "closed" (lid on, F05) */ phase?: "slam" | "pressure" | "deliver" | "idle" | "crank" | "fast" | "faster" | "pileup" | "ticks" | "shake" | "dropped" | "closed" | "buckle" | "buckled" | "welded" | "closing" | "opening" | "open" | "ring" | "still" | "thieu" | "du" | "thua" };

// All props: origin = bottom-center (where it touches the ground), drawn upward (negative y).
// Sizes are in world px relative to a character ~370px tall.

const SW = 5;
const s = (fill: string, w = SW) => ({ fill, stroke: INK, strokeWidth: w, strokeLinejoin: "round" as const, strokeLinecap: "round" as const });
const ln = (w = 4, c = INK) => ({ stroke: c, strokeWidth: w, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
import { FONT } from "../../font";
import { SIGN_LIFT } from "../../theme";
export { FONT };

export const Label: React.FC<{ x: number; y: number; text?: string; size?: number; color?: string; w?: number; stroke?: string; weight?: number; anchor?: "middle" | "start" }> = ({
  x, y, text, size = 28, color = INK, w, stroke, weight = 900, anchor = "middle",
}) => {
  if (!text) return null;
  const fs = w ? Math.min(size, (w / Math.max(1, text.length)) * 1.75) : size;
  return (
    <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontFamily={FONT} fontWeight={weight} fontSize={fs} fill={color}
      stroke={stroke} strokeWidth={stroke ? fs * 0.12 : 0} paintOrder="stroke" style={{ letterSpacing: -0.5 }}>
      {text}
    </text>
  );
};

const Box: React.FC<{ w: number; h: number; c: string; y?: number; x?: number; r?: number; top?: boolean }> = ({ w, h, c, y = 0, x = 0, r = 4, top = true }) => (
  <g>
    <rect x={x - w / 2} y={y - h} width={w} height={h} rx={r} {...s(c)} />
    {top && <rect x={x - w / 2 + 3} y={y - h + 3} width={w - 6} height={Math.min(14, h * 0.18)} rx={r} fill={shade(c, 0.18)} />}
  </g>
);

const Leg: React.FC<{ x: number; y1: number; y2: number; c?: string; w?: number }> = ({ x, y1, y2, c = INK, w = 8 }) => (
  <line x1={x} y1={y1} x2={x} y2={y2} stroke={c} strokeWidth={w} strokeLinecap="round" />
);

const Bill: React.FC<{ x?: number; y?: number; r?: number }> = ({ x = 0, y = 0, r = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x={-34} y={-17} width={68} height={34} rx={3} {...s("#8fd17a", 3.5)} />
    <circle cx={0} cy={0} r={9} fill="#5fa84a" />
    <text x={0} y={1} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={13} fill="#e8f7df">đ</text>
  </g>
);

const CoinG: React.FC<{ x?: number; y?: number; r?: number }> = ({ x = 0, y = 0, r = 20 }) => (
  <g>
    <circle cx={x} cy={y} r={r} {...s("#f2c230", 4)} />
    <circle cx={x} cy={y} r={r * 0.68} fill="none" stroke="#c9961a" strokeWidth={3} />
    <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={r * 0.95} fill="#b8860b">đ</text>
  </g>
);

const Animal: React.FC<{ c: string; kind: "horse" | "dog" | "cat" | "cow" | "pig" | "rat"; t: number }> = ({ c, kind, t }) => {
  const big = kind === "horse" || kind === "cow";
  const W = big ? 230 : kind === "rat" ? 70 : kind === "pig" ? 130 : 110;
  const H = big ? 110 : kind === "rat" ? 34 : 64;
  const leg = big ? 120 : kind === "rat" ? 16 : 46;
  const by = -leg - H / 2;
  const sw = Math.sin(t * 10) * 6;
  const head =
    kind === "horse" ? <path d={`M ${W * 0.38} ${by - 10} L ${W * 0.62} ${by - 110} Q ${W * 0.76} ${by - 124} ${W * 0.8} ${by - 98} L ${W * 0.72} ${by - 60} Q ${W * 0.66} ${by - 40} ${W * 0.5} ${by + 10} Z`} {...s(c)} />
    : <ellipse cx={W * 0.5} cy={by - H * 0.35} rx={H * 0.5} ry={H * 0.42} {...s(c)} />;
  return (
    <g>
      {[-0.32, -0.18, 0.2, 0.34].map((f, i) => (
        <Leg key={i} x={W * f + (i % 2 ? sw : -sw) * 0.3} y1={by + H * 0.3} y2={0} w={big ? 10 : 7} />
      ))}
      <ellipse cx={0} cy={by} rx={W / 2} ry={H / 2} {...s(c)} />
      {kind === "cow" && <><circle cx={-30} cy={by - 10} r={20} fill={INK} /><circle cx={40} cy={by + 14} r={14} fill={INK} /></>}
      {head}
      {kind === "horse" && <path d={`M ${W * 0.42} ${by - 30} Q ${W * 0.5} ${by - 100} ${W * 0.66} ${by - 116}`} {...ln(14, shade(c, -0.45))} />}
      {kind === "horse" && <path d={`M ${-W / 2} ${by - 10} Q ${-W / 2 - 40} ${by + 20} ${-W / 2 - 30} ${by + 70}`} {...ln(14, shade(c, -0.45))} />}
      {(kind === "dog" || kind === "cat") && <path d={`M ${-W / 2} ${by} Q ${-W / 2 - 30} ${by - 30 + sw} ${-W / 2 - 20} ${by - 50}`} {...ln(7)} />}
      {kind === "pig" && <ellipse cx={W * 0.5 + H * 0.4} cy={by - H * 0.3} rx={10} ry={13} {...s(shade(c, -0.1), 3)} />}
      {kind === "cat" && <path d={`M ${W * 0.3} ${by - H * 0.6} l 8 -26 l 12 20 M ${W * 0.56} ${by - H * 0.66} l 10 -24 l 8 24`} {...s(c, 4)} />}
      {kind === "rat" && <path d={`M ${-W / 2} ${by} q -40 10 -50 -10`} {...ln(4, "#e79aa8")} />}
      <circle cx={kind === "horse" ? W * 0.7 : W * 0.56} cy={kind === "horse" ? by - 96 : by - H * 0.42} r={5} fill={INK} />
    </g>
  );
};

const Tree: React.FC<{ kind: "tree" | "pinetree" | "palm"; c?: string }> = ({ kind, c }) => {
  if (kind === "pinetree")
    return (
      <g>
        <rect x={-14} y={-60} width={28} height={60} {...s("#7a4a2a")} />
        {[0, 1, 2].map((i) => (
          <path key={i} d={`M ${-110 + i * 22} ${-50 - i * 90} L 0 ${-200 - i * 90} L ${110 - i * 22} ${-50 - i * 90} Z`} {...s(c ?? shade("#3f8f4a", -i * 0.05))} />
        ))}
      </g>
    );
  if (kind === "palm")
    return (
      <g>
        <path d="M -12 0 Q -6 -160 30 -330 L 46 -326 Q 12 -160 14 0 Z" {...s("#a4733f")} />
        {[-150, -110, -60, -20, 30].map((a, i) => (
          <path key={i} transform={`translate(38 -330) rotate(${a})`} d="M 0 0 Q 70 -40 150 10 Q 70 -10 0 0 Z" {...s(c ?? "#3fa04a")} />
        ))}
      </g>
    );
  const g = c ?? "#4fa24f";
  return (
    <g>
      <path d="M -18 0 L -12 -150 L 12 -150 L 18 0 Z" {...s("#80522f")} />
      <circle cx={-60} cy={-190} r={70} {...s(g)} />
      <circle cx={60} cy={-190} r={70} {...s(g)} />
      <circle cx={0} cy={-260} r={86} {...s(g)} />
      <circle cx={-30} cy={-280} r={30} fill={shade(g, 0.18)} />
    </g>
  );
};

export const drawProp = (type: PropType, o: PropOpts): React.ReactNode => {
  const c = o.color;
  const t = o.t;
  switch (type) {
    // ------------------------------------------------ furniture
    case "desk": {
      const k = c ?? "#a0683a";
      return (
        <g>
          <rect x={-150} y={-176} width={300} height={176} fill={shade(k, -0.25)} stroke={INK} strokeWidth={SW} />
          <rect x={-90} y={-150} width={180} height={150} fill={shade(k, -0.1)} stroke={INK} strokeWidth={4} />
          <line x1={-90} y1={-100} x2={90} y2={-100} {...ln(4)} />
          <line x1={-90} y1={-50} x2={90} y2={-50} {...ln(4)} />
          <circle cx={0} cy={-125} r={5} fill={INK} /><circle cx={0} cy={-75} r={5} fill={INK} /><circle cx={0} cy={-25} r={5} fill={INK} />
          <rect x={-170} y={-196} width={340} height={26} rx={5} {...s(k)} />
          <rect x={-166} y={-193} width={332} height={8} rx={4} fill={shade(k, 0.25)} />
          <Label x={0} y={-60} text={o.label} size={34} color="#fff" w={160} />
        </g>
      );
    }
    case "table": {
      const k = c ?? "#b97a45";
      return (
        <g>
          <Leg x={-120} y1={-170} y2={0} w={14} /><Leg x={120} y1={-170} y2={0} w={14} />
          <rect x={-150} y={-186} width={300} height={24} rx={6} {...s(k)} />
          <rect x={-146} y={-183} width={292} height={7} rx={4} fill={shade(k, 0.25)} />
        </g>
      );
    }
    case "chair": {
      const k = c ?? "#c0392b";
      return (
        <g>
          <Leg x={-50} y1={-90} y2={0} /><Leg x={50} y1={-90} y2={0} />
          <rect x={-60} y={-230} width={120} height={120} rx={14} {...s(k)} />
          <rect x={-66} y={-110} width={132} height={22} rx={8} {...s(shade(k, -0.1))} />
        </g>
      );
    }
    case "stool":
      return (
        <g>
          <Leg x={-34} y1={-120} y2={0} /><Leg x={34} y1={-120} y2={0} />
          <ellipse cx={0} cy={-124} rx={56} ry={14} {...s(c ?? "#c98a4a")} />
        </g>
      );
    case "bed": {
      const k = c ?? "#4f78c9";
      return (
        <g>
          <rect x={-200} y={-200} width={30} height={200} rx={6} {...s("#8a5a32")} />
          <rect x={170} y={-140} width={30} height={140} rx={6} {...s("#8a5a32")} />
          <rect x={-180} y={-110} width={360} height={70} rx={10} {...s("#f4f4f2")} />
          <rect x={-60} y={-120} width={240} height={80} rx={14} {...s(k)} />
          <ellipse cx={-120} cy={-118} rx={50} ry={22} {...s("#ffffff")} />
        </g>
      );
    }
    case "blanket": {
      // Draped blanket mound (E22 shot 6): covers a sleeper's head when pulled over.
      // Origin = bottom-center, drawn upward; ~280 wide, ~175 tall.
      const k = c ?? "#a85438";
      const fold = shade(k, -35);
      return (
        <g>
          <path d={BLANKET_GEOMETRY.path} {...s(k)} />
          <path d="M -100 -55 C -70 -95 -25 -105 10 -85" {...ln(4, fold)} />
          <path d="M -15 -145 C 15 -168 60 -160 90 -125" {...ln(4, fold)} />
          <path d="M -150 0 C -100 16 -45 -8 0 0 C 45 -8 100 16 150 0" {...ln(4, fold)} />
        </g>
      );
    }
    case "couch": {
      const k = c ?? "#6a8f5a";
      return (
        <g>
          <rect x={-200} y={-200} width={400} height={120} rx={30} {...s(shade(k, -0.08))} />
          <rect x={-180} y={-110} width={360} height={70} rx={14} {...s(k)} />
          <rect x={-220} y={-150} width={60} height={130} rx={24} {...s(k)} />
          <rect x={160} y={-150} width={60} height={130} rx={24} {...s(k)} />
          <Leg x={-170} y1={-20} y2={0} /><Leg x={170} y1={-20} y2={0} />
        </g>
      );
    }
    case "shelf": {
      const k = c ?? "#9a6a3a";
      const cols = ["#d8342c", "#2a6fd6", "#f2c230", "#2fa84f", "#7a4fd6", "#ff8a2a"];
      return (
        <g>
          <rect x={-130} y={-360} width={260} height={360} {...s(shade(k, -0.2))} />
          {[0, 1, 2].map((r) => (
            <g key={r}>
              {Array.from({ length: 7 }).map((_, i) => (
                <rect key={i} x={-114 + i * 32} y={-340 + r * 115 + (i % 3) * 6} width={26} height={88 - (i % 3) * 6} {...s(cols[(i + r * 2) % cols.length], 3)} />
              ))}
              <rect x={-130} y={-250 + r * 115} width={260} height={14} {...s(k, 4)} />
            </g>
          ))}
        </g>
      );
    }
    case "lamp":
      return (
        <g>
          <ellipse cx={0} cy={-8} rx={40} ry={10} {...s("#333")} />
          <path d="M 0 -10 L 0 -110 L 40 -150" {...ln(8)} />
          <path d="M 20 -180 L 76 -150 L 56 -114 Z" {...s(c ?? "#2fb5a0")} />
          <circle cx={62} cy={-128} r={9} fill="#fff7c2" />
        </g>
      );
    case "floorlamp":
      return (
        <g>
          <ellipse cx={0} cy={-8} rx={44} ry={10} {...s("#333")} />
          <Leg x={0} y1={-10} y2={-380} w={8} />
          <path d="M -54 -380 L 54 -380 L 36 -460 L -36 -460 Z" {...s(c ?? "#f4e3b8")} />
        </g>
      );
    case "door": {
      const k = c ?? "#8a5a32";
      return (
        <g>
          <rect x={-100} y={-420} width={200} height={420} {...s(shade(k, -0.3))} />
          <rect x={-86} y={-406} width={172} height={406} {...s(k)} />
          <rect x={-60} y={-370} width={120} height={140} rx={4} fill={shade(k, -0.1)} stroke={INK} strokeWidth={3} />
          <rect x={-60} y={-200} width={120} height={160} rx={4} fill={shade(k, -0.1)} stroke={INK} strokeWidth={3} />
          <circle cx={62} cy={-210} r={10} {...s("#f2c230", 3)} />
          <Label x={0} y={-300} text={o.label} size={34} color="#fff" w={110} />
        </g>
      );
    }
    case "window":
      return (
        <g>
          <rect x={-130} y={-300} width={260} height={300} {...s("#e9e1d2")} />
          <rect x={-114} y={-284} width={228} height={268} fill="#9fd3f5" stroke={INK} strokeWidth={4} />
          <path d="M 0 -284 L 0 -16 M -114 -150 L 114 -150" {...ln(8, "#e9e1d2")} />
          <path d="M -90 -260 L -40 -210 M -80 -200 L -60 -180" {...ln(6, "rgba(255,255,255,0.7)")} />
        </g>
      );
    case "plant":
      return (
        <g>
          {[-40, -15, 10, 35].map((a, i) => (
            <path key={i} d={`M 0 -60 Q ${a * 1.5} -120 ${a * 2.2} ${-170 + Math.abs(a)}`} {...ln(14, "#3f9a4a")} />
          ))}
          <path d="M -40 -70 L 40 -70 L 30 0 L -30 0 Z" {...s(c ?? "#c9673a")} />
        </g>
      );
    case "trashcan":
      return (
        <g>
          <path d="M -46 -120 L 46 -120 L 38 0 L -38 0 Z" {...s(c ?? "#7d8a96")} />
          <rect x={-52} y={-132} width={104} height={16} rx={6} {...s(shade(c ?? "#7d8a96", -0.15))} />
          <path d="M -20 -100 L -16 -20 M 0 -100 L 0 -20 M 20 -100 L 16 -20" {...ln(3)} />
        </g>
      );
    // ------------------------------------------------ objects
    case "box":
    case "crate": {
      const k = c ?? (type === "crate" ? "#b9844a" : "#c9965a");
      // A box with openAt opens its lid on the word (E24 "mở"): the lid slab
      // swings up around the top-left hinge over ~0.35s and a dark empty
      // cavity is revealed — the box must be SEEN empty, not just captioned.
      // Closed (openAt undefined, or before it) renders exactly as before.
      const openP = type === "box" && o.openAt !== undefined ? easeOut(clamp((t - o.openAt) / 0.35)) : 0;
      // Lid swings up-RIGHT around the top-right hinge: up-left is hidden
      // behind the opener (E24 6b probe: openP=1 yet the lid sat behind Nam).
      const lidAngle = 115 * openP;
      return (
        <g>
          <rect x={-80} y={-130} width={160} height={130} rx={4} {...s(k)} />
          {type === "box" && openP > 0 && (
            <rect x={-70} y={-128} width={140} height={26} fill={shade(k, -0.55)} opacity={openP} />
          )}
          {type === "crate" ? (
            <path d="M -76 -126 L 76 -4 M -76 -4 L 76 -126 M -80 -66 L 80 -66" {...ln(5, shade(k, -0.35))} />
          ) : (
            <g transform={`rotate(${lidAngle} 80 -130)`}>
              <rect x={-80} y={-130} width={160} height={30} {...s(k)} />
              <path d="M -80 -100 L 80 -100 M 0 -130 L 0 -100" {...ln(4, shade(k, -0.3))} />
            </g>
          )}
          <Label x={0} y={-50} text={o.label} size={26} color={INK} w={140} />
        </g>
      );
    }
    case "barrel": {
      const k = c ?? "#9a6435";
      return (
        <g>
          <path d="M -60 -170 Q -80 -85 -60 0 L 60 0 Q 80 -85 60 -170 Z" {...s(k)} />
          <ellipse cx={0} cy={-170} rx={60} ry={14} {...s(shade(k, 0.12))} />
          <path d="M -72 -120 Q 0 -110 72 -120 M -72 -50 Q 0 -40 72 -50" {...ln(8, "#5a5a5a")} />
        </g>
      );
    }
    case "briefcase": {
      const k = c ?? "#9aa5b4";
      return (
        <g>
          {/* Grip handle arch */}
          <path d="M -28 -116 L -28 -134 Q -28 -144 -18 -144 L 18 -144 Q 28 -144 28 -134 L 28 -116" fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M -28 -116 L -28 -134 Q -28 -144 -18 -144 L 18 -144 Q 28 -144 28 -134 L 28 -116" fill="none" stroke="#2c313d" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          {/* Metallic silver-slate briefcase shell */}
          <rect x={-76} y={-114} width={152} height={110} rx={12} {...s(k, 5)} />
          {/* Upper beveled lid seam + specular reflection bar */}
          <path d="M -72 -102 L 72 -102" stroke="#e8eef6" strokeWidth={4} opacity={0.55} strokeLinecap="round" />
          <path d="M -75 -74 L 75 -74" stroke={INK} strokeWidth={3.8} />
          <path d="M -60 -98 L -28 -16 L -12 -16 L -44 -98 Z" fill="#ffffff" opacity={0.22} />
          {/* Vertical reinforcing aluminum ribs */}
          <rect x={-46} y={-112} width={8} height={106} rx={2} fill={shade(k, 0.16)} opacity={0.55} />
          <rect x={38} y={-112} width={8} height={106} rx={2} fill={shade(k, 0.16)} opacity={0.55} />
          {/* Reinforced dark corner guards */}
          <path d="M -76 -96 L -76 -104 Q -76 -114 -66 -114 L -58 -114" fill="none" stroke="#394150" strokeWidth={7} strokeLinecap="round" />
          <path d="M 76 -96 L 76 -104 Q 76 -114 66 -114 L 58 -114" fill="none" stroke="#394150" strokeWidth={7} strokeLinecap="round" />
          <path d="M -76 -22 L -76 -14 Q -76 -4 -66 -4 L -58 -4" fill="none" stroke="#394150" strokeWidth={7} strokeLinecap="round" />
          <path d="M 76 -22 L 76 -14 Q 76 -4 66 -4 L 58 -4" fill="none" stroke="#394150" strokeWidth={7} strokeLinecap="round" />
          {/* Twin golden brass clasps */}
          <rect x={-40} y={-84} width={18} height={22} rx={3} {...s("#f2c230", 3.5)} />
          <rect x={22} y={-84} width={18} height={22} rx={3} {...s("#f2c230", 3.5)} />
          {o.label ? <Label x={0} y={-36} text={o.label} size={24} w={118} color="#1f2937" /> : null}
        </g>
      );
    }
    case "wallet": {
      const k = c ?? "#b93838";
      return (
        <g>
          {/* Compact stitched leather bifold purse/wallet */}
          <rect x={-58} y={-80} width={116} height={74} rx={10} {...s(k, 4.5)} />
          <path d="M -56 -56 L 56 -56 L 56 -70 Q 56 -80 46 -80 L -46 -80 Q -56 -80 -56 -70 Z" fill={shade(k, -0.14)} stroke={INK} strokeWidth={3.5} />
          {/* Dashed stitched border */}
          <rect x={-48} y={-72} width={96} height={58} rx={6} fill="none" stroke="#f7d6a8" strokeWidth={2.2} strokeDasharray="6 5" opacity={0.8} />
          {/* Rounded leather tongue + gold snap clasp */}
          <rect x={-16} y={-62} width={32} height={26} rx={8} {...s(shade(k, -0.06), 3.4)} />
          <circle cx={0} cy={-46} r={6} fill="#f6c445" stroke={INK} strokeWidth={2.8} />
        </g>
      );
    }
    case "umbrella": {
      const k = c ?? "#d97b24";
      return (
        <g>
          {/* Continuous inked steel shaft anchored strictly at wrist grip (0,0) up to ferrule tip */}
          <line x1={0} y1={-376} x2={0} y2={38} stroke={INK} strokeWidth={13} strokeLinecap="round" />
          <line x1={0} y1={-376} x2={0} y2={38} stroke="#475569" strokeWidth={5.5} strokeLinecap="round" />
          {/* Wooden J-hook handle curving below grip hand */}
          <path
            d="M 0 36 L 0 58 Q 0 82 22 82 Q 44 82 44 58"
            fill="none"
            stroke={INK}
            strokeWidth={17}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 0 36 L 0 58 Q 0 82 22 82 Q 44 82 44 58"
            fill="none"
            stroke="#8a522a"
            strokeWidth={9.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Collared grip ring directly inside the gripping palm */}
          <rect x={-9} y={-20} width={18} height={38} rx={6} fill="#6b3e1f" stroke={INK} strokeWidth={3.8} />
          {/* Underside ribs & warm translucent lamp-lit dome interior */}
          <path
            d="M -196 -262 Q 0 -308 196 -262 Q 112 -224 0 -224 Q -112 -224 -196 -262 Z"
            fill="#f5b856"
            stroke={INK}
            strokeWidth={4.2}
            strokeLinejoin="round"
          />
          <path d="M 0 -296 L -128 -254 M 0 -296 L -54 -236 M 0 -296 L 54 -236 M 0 -296 L 128 -254" stroke="#7c4218" strokeWidth={3} strokeLinecap="round" opacity={0.65} />
          {/* Outer scalloped amber canopy */}
          <path
            d="M -204 -260 C -192 -352 -96 -368 0 -368 C 96 -368 192 -352 204 -260 Q 152 -284 102 -260 Q 51 -284 0 -260 Q -51 -284 -102 -260 Q -152 -284 -204 -260 Z"
            {...s(k, 5)}
          />
          {/* Painted canopy rib seams & cel highlight */}
          <path d="M 0 -368 C -64 -356 -104 -322 -102 -260" fill="none" stroke={INK} strokeWidth={3.5} opacity={0.6} />
          <path d="M 0 -368 C 64 -356 104 -322 102 -260" fill="none" stroke={INK} strokeWidth={3.5} opacity={0.6} />
          <path d="M -134 -316 C -112 -342 -76 -352 -42 -354" fill="none" stroke="#ffe1a6" strokeWidth={9} strokeLinecap="round" opacity={0.55} />
          {/* Top brass ferrule cap */}
          <path d="M -10 -368 L 0 -400 L 10 -368 Z" {...s("#334155", 3.5)} />
          <circle cx={0} cy={-402} r={5} fill="#fbbf24" stroke={INK} strokeWidth={2.5} />
        </g>
      );
    }
    case "bag":
    case "moneybag": {
      const k = c ?? (type === "moneybag" ? "#f4cf62" : "#b07a4a");
      const sh = shade(k, -0.22);
      return (
        <g>
          <path d="M -28 -144 Q -92 -106 -76 -26 Q -66 2 0 2 Q 66 2 76 -26 Q 92 -106 28 -144 Z" {...s(k, 8)} />
          <path d="M 16 -138 Q 66 -102 58 -28 Q 48 -4 -10 -4 Q 44 -14 48 -40 Q 52 -96 16 -138 Z" fill={sh} opacity={0.55} />
          <path d="M -34 -144 L -48 -174 Q 0 -164 48 -174 L 34 -144 Z" {...s(k, 8)} />
          <path d="M -36 -144 L 36 -144" stroke={type === "moneybag" ? "#b63a2a" : shade(k, -0.4)} strokeWidth={12} strokeLinecap="round" />
          <path d="M -36 -144 L 36 -144" stroke={INK} strokeWidth={3.5} strokeLinecap="round" opacity={0.45} />
          {type === "moneybag" ? (
            o.label ? (
              <Label x={0} y={-68} text={o.label} size={46} color={INK} />
            ) : (
              <g transform="translate(0 -68)">
                <circle cx={0} cy={0} r={34} fill="#f8d85c" stroke={INK} strokeWidth={7} />
                <rect x={-11} y={-11} width={22} height={22} rx={2} fill={k} stroke={INK} strokeWidth={6} />
              </g>
            )
          ) : (
            <Label x={0} y={-70} text={o.label} size={26} w={110} />
          )}
        </g>
      );
    }
    case "money":
      return (
        <g>
          {[0, 1, 2, 3, 4].map((i) => (
            <Bill key={i} x={(i % 2) * 6 - 3} y={-17 - i * 12} r={(hashStr(o.seed + "m" + i) - 0.5) * 10} />
          ))}
        </g>
      );
    case "coins":
      return (
        <g>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ellipse key={i} cx={(i % 2) * 4} cy={-10 - i * 12} rx={36} ry={11} {...s("#f2c230", 4)} />
          ))}
          <CoinG x={52} y={-22} r={22} />
        </g>
      );
    case "coin":
      return <CoinG x={0} y={-36} r={36} />;
    case "gem":
      return <path d="M -50 -80 L -26 -110 L 26 -110 L 50 -80 L 0 0 Z M -50 -80 L 50 -80 M -26 -110 L -12 -80 L 0 0 M 26 -110 L 12 -80" {...s(c ?? "#4fd0f0")} />;
    case "trophy":
      return (
        <g>
          <rect x={-46} y={-30} width={92} height={30} rx={4} {...s("#6a4a2a")} />
          <path d="M -14 -30 L -10 -70 L 10 -70 L 14 -30 Z" {...s(c ?? "#f2c230")} />
          <path d="M -60 -170 L 60 -170 Q 60 -70 0 -66 Q -60 -70 -60 -170 Z" {...s(c ?? "#f2c230")} />
          <path d="M -60 -150 Q -100 -150 -80 -110 Q -70 -96 -50 -100 M 60 -150 Q 100 -150 80 -110 Q 70 -96 50 -100" {...ln(8)} />
          <Star x={0} y={-124} r={18} fill="#fff3b0" />
        </g>
      );
    case "key":
      return (
        <g>
          <circle cx={-40} cy={-30} r={26} {...s(c ?? "#f2c230")} />
          <circle cx={-40} cy={-30} r={10} fill="#fff" stroke={INK} strokeWidth={3} />
          <path d="M -14 -30 L 60 -30 L 60 -10 M 40 -30 L 40 -14" {...ln(10)} />
          <path d="M -14 -30 L 60 -30 L 60 -10 M 40 -30 L 40 -14" {...ln(4, c ?? "#f2c230")} />
        </g>
      );
    case "lock":
      return (
        <g>
          <path d="M -36 -90 L -36 -120 Q -36 -160 0 -160 Q 36 -160 36 -120 L 36 -90" {...ln(14)} />
          <path d="M -36 -90 L -36 -120 Q -36 -160 0 -160 Q 36 -160 36 -120 L 36 -90" {...ln(7, "#b8bec8")} />
          <rect x={-56} y={-100} width={112} height={100} rx={10} {...s(c ?? "#f2c230")} />
          <circle cx={0} cy={-56} r={10} fill={INK} /><rect x={-4} y={-56} width={8} height={26} fill={INK} />
        </g>
      );
    case "book": {
      const k = c ?? "#8c2d23";
      return (
        <g>
          {/* Illustrated hardcover contract/ledger book with page block, spine & red wax seal */}
          <rect x={-52} y={-78} width={104} height={74} rx={6} {...s(k, 4.2)} />
          <rect x={-48} y={-14} width={96} height={12} rx={2} fill="#f7f1e1" stroke={INK} strokeWidth={3} />
          <rect x={-52} y={-78} width={16} height={74} rx={4} fill={shade(k, -0.22)} stroke={INK} strokeWidth={3.8} />
          {/* Cream title plate & red official seal stamp */}
          <rect x={-26} y={-66} width={66} height={24} rx={3} fill="#fff7e2" stroke={INK} strokeWidth={2.5} />
          <circle cx={24} cy={-29} r={9} fill="#dc2626" stroke={INK} strokeWidth={2.4} />
          <path d="M -22 -29 L 8 -29 M -22 -21 L 4 -21" stroke="#f7e8c4" strokeWidth={2.6} strokeLinecap="round" opacity={0.85} />
          <Label x={7} y={-54} text={o.label} size={13} w={58} color="#2c1810" />
        </g>
      );
    }
    case "paper":
    case "letter": {
      // E27 v4: phase "ticks" / "pileup" draws a telegraph tape — discrete
      // vertical rhythm ticks on a baseline instead of plain ruled lines.
      const ticks = o.phase === "ticks"
        ? [22, 34, 20, 40, 26, 38, 20, 32, 26]
        : o.phase === "pileup"
          ? [10, 14, 12, 20, 26, 30, 34, 28, 32, 26, 20, 16, 12, 18, 14]
          : null;
      const isUrgent = Boolean(o.label && /(nợ|cấm|phạt|cảnh báo|hóa đơn|thuế|đừng)/i.test(o.label));
      const headerCol = c ?? (isUrgent ? "#dc2626" : "#2563eb");
      const labelLines = (o.label ?? "").split("|").map((s) => s.trim()).filter(Boolean);
      return (
        <g transform="translate(0 -110)">
          <rect x={-78} y={-104} width={156} height={208} rx={6} {...s("#fffdf5", 4.5)} />
          {type === "letter" ? (
            <path d="M -78 -104 L 0 -30 L 78 -104" {...ln(4)} />
          ) : ticks ? (
            <g>
              <line x1={-58} y1={40} x2={58} y2={40} {...ln(4, "#2a2a2a")} />
              {ticks.map((h, i) => {
                const x = -55 + i * (110 / (ticks.length - 1));
                return <line key={i} x1={x} y1={40} x2={x} y2={40 - h} {...ln(5, "#2a2a2a")} strokeLinecap="round" />;
              })}
            </g>
          ) : (
            <g>
              {o.label && <rect x={-78} y={-104} width={156} height={54} rx={6} fill={headerCol} stroke={INK} strokeWidth={4} />}
              {labelLines.length <= 1 ? (
                [0, 1, 2, 3].map((i) => (
                  <line key={i} x1={-56} y1={-16 + i * 26} x2={i === 3 ? 16 : 56} y2={-16 + i * 26} {...ln(5.5, isUrgent && i === 0 ? "#dc2626" : "#b8b0a0")} />
                ))
              ) : (
                [0, 1].map((i) => (
                  <line key={i} x1={-52} y1={34 + i * 18} x2={i === 1 ? 18 : 52} y2={34 + i * 18} {...ln(4.5, "#cbc2b2")} />
                ))
              )}
              {isUrgent && (
                <rect x={-52} y={62} width={104} height={28} rx={5} fill="none" stroke="#dc2626" strokeWidth={4} transform="rotate(-5 0 76)" />
              )}
            </g>
          )}
          {labelLines.length <= 1 ? (
            <Label x={0} y={o.label && type !== "letter" && !ticks ? -76 : -66} text={o.label} size={27} w={138} color={o.label && type !== "letter" && !ticks ? "#ffffff" : (c ?? INK)} />
          ) : (
            <g>
              <Label x={0} y={-77} text={labelLines[0]} size={24} w={138} color="#ffffff" />
              <Label x={0} y={-4} text={labelLines[1]} size={28} w={138} color={isUrgent ? "#dc2626" : INK} />
            </g>
          )}
        </g>
      );
    }
    case "card":
    case "ticket": {
      const k = c ?? (type === "ticket" ? "#f2c230" : "#2a2a3a");
      return (
        <g transform="translate(0 -90)">
          <rect x={-60} y={-90} width={120} height={180} rx={8} {...s(k, 4)} />
          <rect x={-48} y={-30} width={96} height={56} rx={4} fill={shade(k, 0.35)} stroke={INK} strokeWidth={3} />
          {[0, 1, 2].map((i) => <CoinG key={i} x={-30 + i * 30} y={-2} r={11} />)}
          <Label x={0} y={-62} text={o.label ?? (type === "ticket" ? "VÉ MỜI" : "")} size={22} w={100} color={type === "ticket" ? INK : "#f2c230"} />
          <path d="M -44 50 L 44 50 M -44 66 L 20 66" {...ln(4, shade(k, -0.4))} />
        </g>
      );
    }
    case "photo": {
      // Framed portrait photo (F03 shots 5-6: the photo of the deceased, held up to be cleaned
      // and placed in the keepsake box). Same visual language as the keepsake's framed photo:
      // wood frame, cream mat, peach face, dark hair, blue shoulders. No text.
      // 180 tall like the card, so the held photo sits at chest level and never covers the face.
      return (
        <g>
          <rect x={-70} y={-180} width={140} height={180} rx={8} {...s("#8a5a32")} />
          <rect x={-58} y={-168} width={116} height={156} rx={4} fill="#f4ecd8" stroke={INK} strokeWidth={3} />
          <path d="M -44 -30 L 0 -78 L 44 -30 Z" fill="#7a8a9a" stroke={INK} strokeWidth={3} />
          <circle cx={0} cy={-104} r={26} fill="#f4c89a" stroke={INK} strokeWidth={3} />
          <path d="M -26 -104 Q -26 -132 0 -132 Q 26 -132 26 -104 Q 14 -118 0 -118 Q -14 -118 -26 -104 Z" fill="#3a2a1a" />
        </g>
      );
    }
    case "phone": {
      const lbl = (o.label ?? "").trim();
      const isMoney = /(\+|\-|đồng|vnd|triệu|tỷ|tiền|số\s*dư|nhận)/i.test(lbl);
      const isAlert = /(cảnh\s*báo|mật|lỗi|khẩn|trừ|-\d)/i.test(lbl);
      const accent = c ?? (isAlert ? "#ef4444" : isMoney ? "#22c55e" : "#38bdf8");
      return (
        <g transform="translate(0 -80)">
          <rect x={-46} y={-82} width={92} height={164} rx={15} {...s("#151922")} />
          <rect x={-38} y={-70} width={76} height={136} rx={8} fill="#0f172a" />
          {/* Top notch + live status dots */}
          <rect x={-14} y={-70} width={28} height={8} rx={4} fill="#151922" />
          <text x={-29} y={-56} fontSize={7.5} fontWeight={800} fill="#cbd5e1" fontFamily="sans-serif">20:30</text>
          <rect x={21} y={-62} width={11} height={6} rx={1.5} fill="#22c55e" />
          {/* Glowing header notification card */}
          <rect x={-32} y={-48} width={64} height={44} rx={7} fill={accent} fillOpacity={0.22} stroke={accent} strokeWidth={2.2} />
          <circle cx={-20} cy={-35} r={5.5} fill={accent} />
          <rect x={-10} y={-39} width={34} height={5} rx={2.5} fill="#f8fafc" />
          <rect x={-10} y={-31} width={22} height={4} rx={2} fill="#cbd5e1" />
          {/* Context mini graph / chat lines */}
          <rect x={-32} y={4} width={64} height={44} rx={7} fill="#1e293b" />
          <rect x={-25} y={12} width={44} height={6} rx={3} fill="#38bdf8" fillOpacity={0.8} />
          <rect x={-25} y={23} width={50} height={5} rx={2.5} fill="#64748b" />
          <rect x={-25} y={33} width={36} height={5} rx={2.5} fill="#64748b" />
          <rect x={-14} y={56} width={28} height={4} rx={2} fill="#94a3b8" />
          {/* Screen sheen */}
          <path d="M -36 -56 L -12 -68 L 4 -68 L -36 -38 Z" fill="rgba(255,255,255,0.12)" />
          {lbl && <Label x={0} y={-14} text={lbl} size={11.5} w={56} color="#ffffff" stroke="#0f172a" />}
        </g>
      );
    }
    case "laptop": {
      const lbl = (o.label ?? "").trim();
      const isScan = /(ai|quét|scan|ảnh|trăng|bụi|kính|lỗi)/i.test(lbl);
      const scanY = -109 + ((Math.sin(t * 2.8) * 0.5 + 0.5) * 68);
      return (
        <g>
          {/* Aluminum keyboard deck with subtle key rows & trackpad */}
          <path d="M -98 0 L 98 0 L 82 -20 L -82 -20 Z" {...s("#94a3b8")} />
          <path d="M -68 -16 L 68 -16 L 75 -9 L -75 -9 Z" fill="#334155" />
          <rect x={-20} y={-7} width={40} height={5} rx={1.5} fill="#64748b" />
          {/* Screen bezel & dark glass display */}
          <rect x={-80} y={-130} width={160} height={112} rx={9} {...s("#1e293b")} />
          <rect x={-71} y={-121} width={142} height={94} rx={4} fill="#0b1220" />
          {/* Window header bar */}
          <rect x={-71} y={-121} width={142} height={14} rx={3} fill="#1e293b" />
          <circle cx={-62} cy={-114} r={3} fill="#ef4444" />
          <circle cx={-53} cy={-114} r={3} fill="#facc15" />
          <circle cx={-44} cy={-114} r={3} fill="#22c55e" />
          {isScan ? (
            <g>
              {/* Diegetic Moon/photo analysis panel + live laser scan sweep */}
              <rect x={-64} y={-102} width={66} height={66} rx={4} fill="#0f172a" stroke="#38bdf8" strokeWidth={1.6} />
              <circle cx={-31} cy={-69} r={22} fill="#cbd5e1" />
              <circle cx={-38} cy={-74} r={5} fill="#94a3b8" />
              <circle cx={-23} cy={-60} r={6} fill="#94a3b8" />
              <circle cx={-28} cy={-73} r={3.5} fill="#0f172a" />
              <rect x={-35} y={-80} width={14} height={14} fill="none" stroke="#ef4444" strokeWidth={2} strokeDasharray="3 2" />
              <line x1={-63} y1={scanY} x2={1} y2={scanY} stroke="#22d3ee" strokeWidth={2.5} opacity={0.9} />
              {/* Right readout pill + status bars */}
              <rect x={9} y={-100} width={54} height={16} rx={3} fill="#0ea5e9" fillOpacity={0.30} stroke="#22d3ee" strokeWidth={1.2} />
              <rect x={9} y={-78} width={44} height={6} rx={2.5} fill="#22c55e" />
              <rect x={9} y={-67} width={34} height={6} rx={2.5} fill="#facc15" />
              <rect x={9} y={-56} width={50} height={6} rx={2.5} fill="#38bdf8" />
              <rect x={9} y={-44} width={28} height={6} rx={2.5} fill="#94a3b8" />
              {lbl && <Label x={36} y={-88} text={lbl} size={10} w={48} color="#f8fafc" stroke="#0b1220" />}
            </g>
          ) : (
            <g>
              <rect x={-64} y={-101} width={56} height={66} rx={4} fill={c ?? "#1e3a5f"} />
              <rect x={-56} y={-93} width={40} height={8} rx={2} fill="#38bdf8" />
              <rect x={-56} y={-78} width={32} height={5} rx={2} fill="#e2e8f0" />
              <rect x={-56} y={-67} width={38} height={5} rx={2} fill="#94a3b8" />
              <rect x={-56} y={-56} width={24} height={5} rx={2} fill="#94a3b8" />
              <rect x={2} y={-101} width={60} height={66} rx={4} fill="#172033" />
              <rect x={10} y={-56} width={8} height={16} fill="#38bdf8" />
              <rect x={22} y={-70} width={8} height={30} fill="#22c55e" />
              <rect x={34} y={-84} width={8} height={44} fill="#facc15" />
              <rect x={46} y={-64} width={8} height={24} fill="#f97316" />
              {lbl && <Label x={0} y={-32} text={lbl} size={12} w={128} color="#f8fafc" stroke="#0b1220" />}
            </g>
          )}
          <path d="M -69 -106 L -38 -119 L -20 -119 L -69 -90 Z" fill="rgba(255,255,255,0.09)" />
        </g>
      );
    }
    case "computer":
    case "tv": {
      const big = type === "tv";
      const w = big ? 300 : 210, h = big ? 190 : 146;
      const top = -40 - h;
      const panelH = o.label ? h - 82 : h - 68;
      return (
        <g>
          <rect x={-30} y={-40} width={60} height={40} {...s("#4a4f5a")} />
          <rect x={-70} y={-12} width={140} height={12} rx={4} {...s("#4a4f5a")} />
          <rect x={-w / 2} y={top} width={w} height={h} rx={10} {...s("#1f2430")} />
          <rect x={-w / 2 + 12} y={top + 12} width={w - 24} height={h - 24} rx={5} fill="#0c1526" />
          {/* Header status strip */}
          <rect x={-w / 2 + 12} y={top + 12} width={w - 24} height={22} rx={4} fill="#1e293b" />
          <circle cx={-w / 2 + 28} cy={top + 23} r={5} fill="#ef4444" />
          <rect x={-w / 2 + 42} y={top + 19} width={72} height={8} rx={3} fill="#94a3b8" />
          {/* Multi-panel screen graphic */}
          <rect x={-w / 2 + 24} y={top + 42} width={w * 0.44} height={panelH} rx={6} fill={c ?? "#1d4ed8"} fillOpacity={0.35} stroke="#38bdf8" strokeWidth={2} />
          <circle cx={-w / 2 + 24 + w * 0.22} cy={top + 42 + panelH * 0.5} r={big ? 30 : 22} fill="#cbd5e1" opacity={0.9} />
          <circle cx={-w / 2 + 24 + w * 0.19} cy={top + 42 + panelH * 0.42} r={big ? 7 : 5} fill="#64748b" />
          <rect x={14} y={top + 46} width={w * 0.34} height={11} rx={4} fill="#facc15" />
          <rect x={14} y={top + 65} width={w * 0.28} height={9} rx={3} fill="#38bdf8" />
          <rect x={14} y={top + 82} width={w * 0.32} height={9} rx={3} fill="#e2e8f0" opacity={0.75} />
          <rect x={14} y={top + 99} width={w * 0.22} height={9} rx={3} fill="#22c55e" />
          <path d={`M ${-w / 2 + 18} ${top + 56} L ${-w / 2 + 78} ${top + 18}`} {...ln(9, "rgba(255,255,255,0.14)")} />
          {o.label && <Label x={0} y={top + h - 18} text={o.label} size={big ? 21 : 17} w={w - 48} color="#fff" stroke={INK} />}
        </g>
      );
    }
    case "clock":
    case "stopwatch": {
      const sec = t * (type === "stopwatch" ? 6 : 1);
      return (
        <g transform="translate(0 -90)">
          {type === "stopwatch" && <rect x={-14} y={-104} width={28} height={22} rx={4} {...s("#c9ced6")} />}
          <circle cx={0} cy={0} r={86} {...s(c ?? (type === "clock" ? "#d8342c" : "#c9ced6"))} />
          <circle cx={0} cy={0} r={70} fill="#ffffff" stroke={INK} strokeWidth={4} />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <line key={i} x1={Math.sin(a) * 58} y1={-Math.cos(a) * 58} x2={Math.sin(a) * 66} y2={-Math.cos(a) * 66} {...ln(i % 3 ? 3 : 6)} />;
          })}
          <line x1={0} y1={0} x2={Math.sin(sec / 7) * 34} y2={-Math.cos(sec / 7) * 34} {...ln(8)} />
          <line x1={0} y1={0} x2={Math.sin(sec) * 54} y2={-Math.cos(sec) * 54} {...ln(4, "#d8342c")} />
          <circle cx={0} cy={0} r={7} fill={INK} />
          <Label x={0} y={30} text={o.label} size={20} w={90} />
        </g>
      );
    }
    case "calendar":
      return (
        <g transform="translate(0 -100)">
          <rect x={-80} y={-100} width={160} height={200} rx={10} {...s("#ffffff")} />
          <rect x={-80} y={-100} width={160} height={56} rx={10} {...s(c ?? "#d8342c")} />
          <Label x={0} y={-72} text={(o.label ?? "THỨ2 07").split(" ")[0].replace(/^THỨ(\d)$/i, "THỨ $1")} size={30} color="#fff" w={140} />
          <Label x={0} y={30} text={(o.label ?? "THỨ2 07").split(" ").slice(1).join(" ") || "1"} size={84} w={140} />
        </g>
      );
    case "button":
      return (
        <g>
          <path d="M -90 0 L -80 -60 L 80 -60 L 90 0 Z" {...s("#3a3f4a")} />
          <path d="M -80 -60 L 80 -60" {...ln(10, "#f2c230")} />
          <ellipse cx={0} cy={-64} rx={74} ry={22} {...s("#2a2d36")} />
          <path d="M -56 -70 Q -56 -120 0 -120 Q 56 -120 56 -70 Q 0 -54 -56 -70 Z" {...s(c ?? "#e3342c")} />
          <ellipse cx={-18} cy={-104} rx={18} ry={8} fill="rgba(255,255,255,0.55)" />
          <Label x={0} y={-30} text={o.label} size={24} color="#f2c230" w={150} />
        </g>
      );
    case "liemachine": {
      // Lie-detector console: dial + needle on top, two lamps (green left, red right).
      // The lit lamp follows the label: "ĐÈN ĐỎ" lights red, anything else lights green;
      // color "#d8342c" also lights red (E27 v4 S9: a second machine with its own signal).
      // E27 v4: the lit lamp BLINKS at its own rate and the needle sways with it,
      // so two machines side by side show visibly DIFFERENT rhythms (S9 "mỗi hộp
      // có tín hiệu riêng"); openAt swings the top lid open, revealing gears that
      // turn while the machine is being repaired (S18 "máy mở ra").
      const red = (o.label ?? "").includes("ĐỎ") || o.color === "#d8342c";
      const lit = red ? "#d8342c" : "#2fd05a";
      const dim = "#565b64";
      const rate = red ? 2.2 : 1.1; // blinks per second: red fast, green slow
      const blink = 0.55 + 0.45 * Math.sin(t * Math.PI * 2 * rate);
      const needleA = (((red ? 38 : -38) + Math.sin(t * Math.PI * 2 * rate) * 10) * Math.PI) / 180;
      const nx = Math.sin(needleA) * 34, ny = -138 - Math.cos(needleA) * 34;
      const smooth01 = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
      const lidK = o.openAt === undefined ? 0 : smooth01((t - o.openAt) / 0.4);
      const gear = (cx: number, cy: number, r: number, ang: number) => (
        <g transform={`translate(${cx} ${cy}) rotate(${(ang * 180) / Math.PI})`}>
          <circle r={r} {...s("#c9ced6", 3)} />
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2;
            return <line key={i} x1={Math.sin(a) * r} y1={-Math.cos(a) * r} x2={Math.sin(a) * (r + 7)} y2={-Math.cos(a) * (r + 7)} {...ln(5, "#8a929e")} />;
          })}
          <circle r={4} fill={INK} />
        </g>
      );
      return (
        <g>
          <rect x={-115} y={-14} width={230} height={14} rx={4} {...s("#2a2d36")} />
          <rect x={-110} y={-180} width={220} height={170} rx={12} {...s("#3a3f4a")} />
          {lidK > 0 && (
            <g opacity={lidK}>
              <rect x={-100} y={-170} width={200} height={34} fill="#1a1a1a" />
              {gear(-70, -153, 15, t * 2.2)}
              {gear(62, -153, 11, -t * 2.2)}
            </g>
          )}
          <g transform={`translate(-110 -170) rotate(${-75 * lidK}) translate(110 170)`}>
            <rect x={-100} y={-170} width={200} height={34} rx={8} fill={shade("#3a3f4a", 0.18)} />
          </g>
          <path d="M -40 -138 A 40 40 0 0 1 40 -138" {...ln(6, "#e8e4d8")} />
          <line x1={0} y1={-138} x2={nx} y2={ny} {...ln(5, "#d8342c")} />
          <circle cx={0} cy={-138} r={7} {...s("#e8e4d8", 3)} />
          <circle cx={-58} cy={-96} r={30} fill="#2fd05a" opacity={red ? 0 : 0.3 * blink} />
          <circle cx={-58} cy={-96} r={21} {...s(red ? dim : lit)} opacity={red ? 1 : blink} />
          <circle cx={-44} cy={-104} r={6} fill="rgba(255,255,255,0.6)" />
          <circle cx={58} cy={-96} r={30} fill="#d8342c" opacity={red ? 0.3 * blink : 0} />
          <circle cx={58} cy={-96} r={21} {...s(red ? lit : dim)} opacity={red ? blink : 1} />
          <circle cx={72} cy={-104} r={6} fill="rgba(255,255,255,0.6)" />
          <Label x={0} y={-44} text={o.label} size={24} color="#f2c230" w={190} />
          <circle cx={-80} cy={-24} r={4} fill="#f2c230" />
          <circle cx={80} cy={-24} r={4} fill="#f2c230" />
        </g>
      );
    }
    case "rampump": {
      // Hydraulic ram pump — cutaway diagram (Vietnamese labels). E25 v2:
      // the mechanism follows the narration, not a free-running cycle.
      //   "slam" (S8+S9): waste valve open, then SLAMS shut on the word
      //     "sập" (local t 0.61-0.75) and stays shut; the drive water stops.
      //   "pressure" (S10+S11): waste valve shut; the check valve opens on
      //     the word "mở" (local t 0.83-1.01) and water streams into the
      //     chamber; the level rises 40% -> 65% while S11 is spoken
      //     (local t 2.09-4.36).
      //   "deliver" (S12+S13+S14): the level falls 65% -> 40% while the
      //     delivery pipe fills (S12, local t 0.06-3.25); the check valve
      //     closes in the pause before S13 (local t 3.25-3.44) and holds the
      //     water up; the waste valve opens again on the word "mở" (S14,
      //     local t 5.96-6.13) and the drive water flows out once more.
      // t = seconds from shot start. Every state is a pure function of
      // (phase, t): seeking or re-rendering a chunk never drifts. The
      // chevron offset chains across the three diagram shots so the drive
      // water does not jump at a cut (slam freezes at flowT 0.61, pressure
      // resumes from there, deliver from 4.14).
      const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
      const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
      const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
      const ph = o.phase ?? "slam";
      // waste valve: 1 = open (water spills), 0 = shut
      const waste = ph === "slam" ? 1 - smooth((t - 0.61) / 0.14)
        : ph === "deliver" ? smooth((t - 5.96) / 0.17) : 0;
      // check valve: 1 = open (water flows into the chamber), 0 = shut
      const check = ph === "pressure" ? smooth((t - 0.83) / 0.18)
        : ph === "deliver" ? 1 - smooth((t - 3.25) / 0.19) : 0;
      // chamber water surface (chamber inner y -186..-82): 40% = -124, 65% = -150
      const wl = ph === "pressure" ? lerp(-124, -150, smooth((t - 2.09) / 2.27))
        : ph === "deliver" ? lerp(-150, -124, smooth((t - 0.06) / 3.19)) : -124;
      // delivery pipe fill: 0 = empty, 1 = full to the arrowhead
      const fill = ph === "deliver" ? smooth((t - 0.06) / 3.19) : 0;
      // drive-pipe flow time: chevrons slide while water moves, freeze when blocked
      const flowT = ph === "slam" ? Math.min(t, 0.61)
        : ph === "pressure" ? 0.61 + Math.min(Math.max(t - 0.83, 0), 3.53)
        : 4.14 + Math.max(0, t - 5.96);
      const chevOff = (flowT * 55) % 60;
      // the drive water darkens while it is blocked (pressure building up)
      const blocked = ph === "slam" ? t >= 0.75 : ph === "pressure" ? t < 0.83 : t < 5.96;
      const driveWater = blocked ? "#1e5a9e" : "#3a7fc9";
      // waste-valve lever: swings from open (diagonal) to shut (flat over the mouth)
      const leverX = lerp(-42, -40, waste), leverY = lerp(-52, -20, waste);
      return (
        <g>
          <defs>
            <clipPath id={`rp-pipe-${o.seed}`}>
              <rect x={-124} y={-74} width={148} height={18} />
            </clipPath>
          </defs>
          {/* drive pipe + water inside; chevrons slide right while water flows */}
          <rect x={-130} y={-78} width={160} height={26} rx={6} {...s("#5a606a")} />
          <rect x={-124} y={-74} width={148} height={18} fill={driveWater} />
          <g clipPath={`url(#rp-pipe-${o.seed})`} fill="#e8f4f8">
            {[-120, -60, 0].map((bx) => (
              <path key={bx} d="M -6 -7 L 4 0 L -6 7" transform={`translate(${bx + chevOff} -65)`} />
            ))}
          </g>
          {/* waste-valve outlet below the drive pipe */}
          <rect x={-66} y={-52} width={22} height={46} {...s("#5a606a")} />
          <rect x={-62} y={-52} width={14} height={46} fill="#3a7fc9" opacity={waste} />
          <line x1={-66} y1={-52} x2={leverX} y2={leverY} {...ln(8, "#b08a3e")} />
          <circle cx={leverX} cy={leverY} r={6} {...s("#b08a3e", 3)} />
          <g opacity={waste}>
            <line x1={-60} y1={-4} x2={-60} y2={2} {...ln(4, "#3a7fc9")} />
            <line x1={-52} y1={-5} x2={-52} y2={1} {...ln(4, "#3a7fc9")} />
            <line x1={-44} y1={-4} x2={-44} y2={2} {...ln(4, "#3a7fc9")} />
          </g>
          {/* air chamber: air pocket on top, water below, level follows the narration */}
          <rect x={55} y={-190} width={50} height={112} rx={12} {...s("#8a94a0")} />
          <rect x={60} y={-186} width={40} height={wl + 186} fill="#e8f4f8" />
          <rect x={60} y={wl} width={40} height={-82 - wl} fill="#3a7fc9" />
          <line x1={60} y1={wl} x2={100} y2={wl} {...ln(3, "#e8f4f8")} />
          {/* water streaming through the check valve into the chamber + rising bubbles */}
          <rect x={76} y={-82} width={8} height={26} fill="#3a7fc9" opacity={0.9 * check} />
          <g fill="#bfe3f5" opacity={0.8 * check}>
            <circle cx={72} cy={-92 - ((t * 35) % 45)} r={3} />
            <circle cx={88} cy={-92 - ((t * 35 + 25) % 45)} r={3} />
          </g>
          {/* check (delivery) valve at the chamber base: lifts off its seat when open */}
          <g transform={`translate(0 ${-16 * check})`}>
            <path d="M 68 -78 L 92 -78 L 80 -62 Z" {...s("#b08a3e")} />
          </g>
          {/* delivery pipe straight up from the chamber; blue fill climbs it in "deliver" */}
          <line x1={80} y1={-190} x2={80} y2={-222} {...ln(10, "#5a606a")} />
          {fill > 0.01 && (
            <line x1={80} y1={-190} x2={80} y2={-190 - fill * 30} {...ln(5, "#3a7fc9")} />
          )}
          <path d="M 80 -232 L 71 -216 L 89 -216 Z" {...s("#5a606a")} />
          <Label x={-115} y={-8} text="ỐNG DẪN" size={18} w={110} />
          <Label x={-55} y={-102} text="CỬA THOÁT" size={18} w={120} />
          <Label x={112} y={-140} text="KHOANG KHÍ" size={16} w={95} anchor="start" />
          <Label x={80} y={-28} text="VAN MỘT CHIỀU" size={16} w={140} />
          <Label x={92} y={-212} text="ỐNG LÊN ĐỒI" size={16} w={110} anchor="start" />
        </g>
      );
    }
    case "firebox": {
      // Boston 1852 fire-alarm signal box (Farmer–Channing) — E27.
      // Iron box on a wooden post, door that opens, crank handle that
      // ROTATES (the story beat: the crank turns faster and faster),
      // electric pulses running up the wire. The hand gripping the crank
      // is drawn with the crank (prop-only close shots, like E25 rampump).
      // t = seconds from shot start. Every state is a pure function of
      // (phase, t): seeking or re-rendering a chunk never drifts.
      //   "idle":   door shut, crank still, no pulses.
      //   "crank":  door opens (local t 0.40-0.75), crank accelerates
      //             1 -> ~2.8 rev/s from t 0.75; pulses spaced.
      //   "fast":   door already open, crank 2.5 -> ~5 rev/s; pulses dense.
      //   "faster": door already open, crank 3.5 -> ~6 rev/s; pulses denser
      //             (E27 v2 / QC S13: visibly faster than "fast" so the
      //             second cranking reads as an escalation, not a repeat).
      //   "pileup": crank 4 -> ~7 rev/s + ghost arms; pulses bunched into
      //             a near-solid line (the station cannot read them).
      const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
      const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
      const ph = o.phase ?? "idle";
      // Door opens on the word "mở": openAt (seconds from shot start, default
      // 0.4) is the door-open start; the crank starts 0.35s later, once the
      // door is open. A merged hook shot (run, then crank) sets openAt late
      // so the door does not open while the reporter is still running.
      const openAt = o.openAt ?? 0.4;
      // E27 v4 (QC v3 item 11 + S2): openAt 0 means the box is ALREADY open
      // when the shot cuts in (door fully open, crank already spinning) —
      // the box was opened at the end of the previous crank shot, and S2
      // needs the crank turning on the word "quay" (2.66 s), not 0.35 s later.
      const doorK = ph === "idle" ? 0 : openAt <= 0 ? 1 : smooth((t - openAt) / 0.35);
      // crank speed profile: v(t) rev/s from the moment the door opens
      const tau = openAt <= 0 ? t + 0.35 : Math.max(0, t - (openAt + 0.35));
      const v0 = ph === "crank" ? 1 : ph === "fast" ? 2.5 : ph === "faster" ? 3.5 : ph === "pileup" ? 4 : 0;
      const acc = ph === "crank" ? 0.8 : ph === "fast" ? 1.2 : ph === "faster" ? 1.4 : ph === "pileup" ? 1.5 : 0;
      const revs = v0 * tau + 0.5 * acc * tau * tau;
      const ang = ph === "idle" ? -0.6 : revs * Math.PI * 2 - 0.6;
      const hubX = 35, hubY = -250, crankR = 42;
      const hx = hubX + Math.sin(ang) * crankR, hy = hubY - Math.cos(ang) * crankR;
      // pulses along the wire (box top -> up-right off frame); pulse phase
      // follows the crank so they speed up with it; spacing shrinks in pileup
      const spacing = ph === "pileup" ? 0.09 : ph === "faster" ? 0.15 : ph === "fast" ? 0.2 : 0.25;
      const nPulse = ph === "pileup" ? 8 : ph === "faster" ? 6 : ph === "fast" ? 5 : 4;
      const wireX0 = 60, wireY0 = -330, wireX1 = 195, wireY1 = -435;
      const pulses = ph === "idle" ? [] : Array.from({ length: nPulse }, (_, i) => {
        const u = (((revs * 0.5 + i * spacing) % 1) + 1) % 1;
        return { x: wireX0 + (wireX1 - wireX0) * u, y: wireY0 + (wireY1 - wireY0) * u };
      });
      return (
        <g>
          {/* wooden post */}
          <rect x={-16} y={-175} width={32} height={175} rx={4} {...s("#6a4a2a")} />
          <rect x={-24} y={-14} width={48} height={14} rx={4} {...s("#5a3a22")} />
          {/* iron box */}
          <rect x={-85} y={-330} width={170} height={160} rx={10} {...s("#8a2f26")} />
          <rect x={-85} y={-330} width={170} height={16} rx={8} fill={shade("#8a2f26", 0.18)} />
          <rect x={-78} y={-322} width={156} height={8} fill="#b08a3e" opacity={0.85} />
          <Label x={0} y={-304} text="HỘP BÁO CHÁY" size={17} color="#f2e4c8" w={150} />
          {/* dark interior revealed when the door opens */}
          <rect x={-68} y={-286} width={136} height={100} rx={6} fill="#1a1a1a" opacity={doorK} />
          {/* door panel: closed = full front; open = swung thin to the RIGHT
              (E27 v2 / QC F7: hinged on the left it swung across the
              reporter's face; hinged on the right it swings away from him) */}
          {doorK < 0.5 ? (
            <g opacity={1 - doorK}>
              <rect x={-68} y={-286} width={136} height={100} rx={6} {...s("#a83a2e")} />
              <circle cx={58} cy={-236} r={7} {...s("#b08a3e", 3)} />
            </g>
          ) : (
            <g transform={`translate(68 -236) rotate(${58 * doorK})`}>
              <rect x={-8} y={-50} width={16} height={100} rx={4} {...s("#a83a2e")} />
            </g>
          )}
          {/* crank: hub + arm + handle knob + gripping hand (rotates with it) */}
          <g opacity={doorK}>
            <circle cx={hubX} cy={hubY} r={12} {...s("#5a606a")} />
            <line x1={hubX} y1={hubY} x2={hx} y2={hy} {...ln(10, "#b08a3e")} />
            {ph === "pileup" && (
              <g opacity={0.35}>
                <line x1={hubX} y1={hubY} x2={hubX + Math.sin(ang - 0.6) * crankR} y2={hubY - Math.cos(ang - 0.6) * crankR} {...ln(10, "#b08a3e")} />
                <line x1={hubX} y1={hubY} x2={hubX + Math.sin(ang + 0.6) * crankR} y2={hubY - Math.cos(ang + 0.6) * crankR} {...ln(10, "#b08a3e")} />
              </g>
            )}
            <circle cx={hx} cy={hy} r={9} {...s("#d8c08a", 3)} />
            {/* hand on the handle + wrist stub continuing the crank-arm line */}
            <line x1={hx} y1={hy} x2={hx + Math.sin(ang) * 26} y2={hy - Math.cos(ang) * 26} {...ln(13, "#f6d7b0")} />
            <circle cx={hx} cy={hy} r={13} fill="#f6d7b0" stroke={INK} strokeWidth={4} />
          </g>
          {/* wire + pulses leaving the box top toward the station.
              Pulses gated on doorK (QC v2: pulses showed before the door
              opened / crank started, reading as decoration, not signal) */}
          <line x1={wireX0} y1={wireY0} x2={wireX1} y2={wireY1} {...ln(4, "#2a2a2a")} />
          <g opacity={doorK}>
            {pulses.map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r={9} fill="#ffd23a" opacity={0.35} />
                <circle cx={p.x} cy={p.y} r={5} fill="#ffd23a" stroke={INK} strokeWidth={2} />
              </g>
            ))}
          </g>
        </g>
      );
    }
    // ------------------------------------------------ E26 Heron's coin fountain
    // Shared silhouette (exterior + cutaway are the same chest, so shots can
    // cut between them keeping one section): stone base, bronze chest with a
    // flat lid slab, coin slot above the plate (x=-128), side spout at
    // y=-118..-92 whose mouth is at vessel-local (196,-105). All labels
    // Vietnamese. The coin is a separate `drachma` prop (no text on it —
    // the engine's old `coin` prop carries a "$", never use it here).
    case "coinvessel": {
      return (
        <g>
          {/* stone base */}
          <rect x={-150} y={-60} width={300} height={60} rx={6} {...s("#8a7a63")} />
          <rect x={-147} y={-57} width={294} height={10} rx={4} fill={shade("#8a7a63", 0.18)} />
          {/* bronze chest body */}
          <path d="M -140 -60 L -140 -280 Q -140 -320 -100 -320 L 100 -320 Q 140 -320 140 -280 L 140 -60 Z" {...s("#b08a3e")} />
          {/* flat lid slab + coin slot (above the plate) */}
          <rect x={-152} y={-336} width={304} height={18} rx={8} {...s("#a86a3a")} />
          <rect x={-150} y={-342} width={44} height={12} rx={6} fill="#241a10" stroke={INK} strokeWidth={3} />
          {/* side spout */}
          <rect x={138} y={-118} width={58} height={26} rx={8} {...s("#8a6a2e")} />
          <ellipse cx={196} cy={-105} rx={6} ry={13} fill="#2a4a5a" stroke={INK} strokeWidth={3} />
          {/* handles + decorative bands */}
          <path d="M -140 -255 Q -170 -235 -142 -210" {...ln(7, "#8a6a2e")} />
          <path d="M 140 -255 Q 170 -235 142 -210" {...ln(7, "#8a6a2e")} />
          <line x1={-136} y1={-260} x2={136} y2={-260} {...ln(4, "#8a6a2e")} />
          <line x1={-136} y1={-90} x2={136} y2={-90} {...ln(4, "#8a6a2e")} />
          <Label x={0} y={-185} text="BÌNH LỄ" size={24} w={180} />
        </g>
      );
    }
    case "coinvessel_cut": {
      // Cutaway of the same chest: translucent shell, reservoir water inside
      // (level breathes), valve box L + pipe LM to the spout, fulcrum post NX.
      // The lever itself is the separate `coinlever` prop so it can rotate.
      const wl = Math.sin(t * 1.5) * 3;
      return (
        <g>
          {/* stone base */}
          <rect x={-150} y={-60} width={300} height={60} rx={6} {...s("#8a7a63")} />
          <rect x={-147} y={-57} width={294} height={10} rx={4} fill={shade("#8a7a63", 0.18)} />
          {/* reservoir water */}
          <path d={`M -128 -190 Q -64 ${-196 + wl} 0 -190 Q 64 ${-184 + wl} 128 -190 L 128 -70 L -128 -70 Z`} fill="#3a7fc9" />
          {/* valve box L + pipe LM to the spout */}
          <rect x={58} y={-118} width={62} height={58} rx={6} {...s("#5a606a")} />
          <rect x={64} y={-112} width={50} height={46} fill="#3a7fc9" />
          <rect x={118} y={-112} width={78} height={20} rx={6} {...s("#5a606a")} />
          <rect x={118} y={-108} width={78} height={12} fill="#3a7fc9" />
          {/* fulcrum post NX (lever pivots on its top at vessel-local (0,-230)) */}
          <rect x={-7} y={-230} width={14} height={170} {...s("#5a606a")} />
          <circle cx={0} cy={-230} r={9} {...s("#b08a3e", 3)} />
          {/* translucent shell + lid slab + slot + spout (same silhouette) */}
          <path d="M -140 -60 L -140 -280 Q -140 -320 -100 -320 L 100 -320 Q 140 -320 140 -280 L 140 -60 Z" fill="rgba(176,138,62,0.25)" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <rect x={-152} y={-336} width={304} height={18} rx={8} fill="rgba(168,106,58,0.35)" stroke={INK} strokeWidth={SW} />
          <rect x={-150} y={-342} width={44} height={12} rx={6} fill="#241a10" stroke={INK} strokeWidth={3} />
          <rect x={138} y={-118} width={58} height={26} rx={8} fill="rgba(138,106,46,0.6)" stroke={INK} strokeWidth={SW} />
          <ellipse cx={196} cy={-105} rx={6} ry={13} fill="#2a4a5a" stroke={INK} strokeWidth={3} />
          <Label x={-70} y={-130} text="NƯỚC" size={18} w={90} />
        </g>
      );
    }
    case "coinlever": {
      // The beam OP: plate R at the left end, stopper lid S hanging from the
      // right end over box L. Origin = the fulcrum (top of post NX), so the
      // story's `rotate` pivots the beam exactly on its fulcrum: 0 = level,
      // negative = plate end down / lid up. Place with y lift ~230 over the
      // cutaway vessel, same x/z/scale.
      return (
        <g>
          <rect x={-138} y={-14} width={276} height={28} rx={8} {...s("#8a6a3a")} />
          <rect x={-135} y={-11} width={270} height={7} rx={3} fill={shade("#8a6a3a", 0.18)} />
          {/* plate R (left end) */}
          <ellipse cx={-128} cy={-18} rx={40} ry={12} {...s("#d8d8d8", 4)} />
          <ellipse cx={-128} cy={-20} rx={28} ry={7} fill="#f0f0f0" />
          <Label x={-128} y={-48} text="ĐĨA" size={15} w={60} />
          {/* lid S hanging from the right end (plugs box L when level) */}
          <line x1={128} y1={10} x2={128} y2={58} {...ln(5)} />
          <rect x={96} y={52} width={64} height={12} rx={4} {...s("#8a6a2e")} />
          <rect x={102} y={64} width={52} height={48} rx={4} {...s("#b08a3e")} />
          <Label x={128} y={34} text="NẮP" size={15} w={60} />
          {/* pivot bolt */}
          <circle cx={0} cy={0} r={10} {...s("#5a606a", 3)} />
        </g>
      );
    }
    case "drachma": {
      // Ancient coin: gold disc, inner ring, star — NO text (the engine's
      // old `coin` prop carries a "$" and must never be used in E26).
      return (
        <g>
          <circle cx={0} cy={-34} r={34} {...s("#f2c230", 4)} />
          <circle cx={0} cy={-34} r={23} fill="none" stroke="#c9961a" strokeWidth={3} />
          <Star x={0} y={-34} r={14} fill="#fff3b0" />
        </g>
      );
    }
    case "waterjet": {
      // Falling water from a spout: origin = where the water lands (hand /
      // floor), stream rises ~150px to the spout mouth. Drops cycle with t.
      const drops = [0, 1, 2].map((i) => {
        const cy = -((t * 260 + i * 55) % 150) - 4;
        return <circle key={i} cx={i % 2 ? 8 : -8} cy={cy} r={6} fill="#7ec0e6" />;
      });
      return (
        <g>
          <path d="M -8 -150 Q -14 -75 -8 0 L 8 0 Q 14 -75 8 -150 Z" fill="#3a7fc9" opacity={0.85} />
          <line x1={-3} y1={-146} x2={-3} y2={-8} {...ln(3, "#bfe3f5")} />
          {drops}
          <ellipse cx={0} cy={-4} rx={26} ry={8} fill="#7ec0e6" opacity={0.7} />
          <circle cx={-20} cy={-14} r={4} fill="#7ec0e6" />
          <circle cx={20} cy={-12} r={4} fill="#7ec0e6" />
        </g>
      );
    }
    case "seismoscope": {
      // F01 — Zhang Heng's seismoscope (132 AD): bronze vessel, 8 dragons
      // around the rim each holding a ball, 8 toads below with open mouths.
      // Front view shows 4 dragons / 5 toads (the ring continues around the
      // back). West = screen-left: the west toad (x=-120) is the one that
      // catches the ball. Every state is a pure function of (phase, t).
      //   "idle":    all balls in dragon mouths, vessel still.
      //   "shake":   vessel trembles; the west ball drops (openAt..openAt+0.8s,
      //             default 1.7s, so the fall lands on the word "rơi") into
      //             the west toad's mouth.
      //   "dropped": west ball rests in the west toad's mouth, vessel still.
      const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
      const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
      const ph = o.phase ?? "idle";
      const tremble = ph === "shake" ? Math.sin(t * 42) * 3 : 0;
      const dropAt = o.openAt ?? 1.7;
      const dropK = ph === "dropped" ? 1 : ph === "shake" ? smooth((t - dropAt) / 0.8) : 0;
      // west ball: dragon mouth (-115,-322) -> west toad mouth (-120,-46)
      const bx = -115 + (-120 + 115) * dropK;
      const by = -322 + (-46 + 322) * dropK * dropK;
      const dragonX = [-105, -35, 35, 105];
      const toadX = [-120, -60, 0, 60, 120];
      return (
        <g>
          {/* ground shadow + stone pedestal (static — the vessel trembles on top) */}
          <ellipse cx={0} cy={-4} rx={165} ry={12} fill="#000000" opacity={0.25} />
          <rect x={-150} y={-62} width={300} height={62} rx={6} {...s("#8a7a63")} />
          <rect x={-147} y={-59} width={294} height={10} rx={4} fill={shade("#8a7a63", 0.18)} />
          {/* toads: squat bodies, open mouths pointing up, eyes above the mouth */}
          {toadX.map((x, i) => (
            <g key={i}>
              <ellipse cx={x} cy={-30} rx={36} ry={24} {...s("#5a7a3a")} />
              <ellipse cx={x} cy={-44} rx={19} ry={8} fill="#241a10" stroke={INK} strokeWidth={3} />
              <circle cx={x - 12} cy={-58} r={4} fill="#f2e4c8" stroke={INK} strokeWidth={2} />
              <circle cx={x + 12} cy={-58} r={4} fill="#f2e4c8" stroke={INK} strokeWidth={2} />
            </g>
          ))}
          <g transform={`translate(${tremble} 0)`}>
            {/* bronze vessel body */}
            <path d="M -120 -62 L -120 -180 Q -120 -250 -70 -285 L 70 -285 Q 120 -250 120 -180 L 120 -62 Z" {...s("#b08a3e")} />
            <path d="M -112 -70 L -112 -180 Q -112 -240 -70 -275" {...ln(5, "#e8c878")} />
            <line x1={-116} y1={-120} x2={116} y2={-120} {...ln(4, "#8a6a2e")} />
            <line x1={-116} y1={-230} x2={116} y2={-230} {...ln(4, "#8a6a2e")} />
            {/* rim + lid + knob */}
            <rect x={-98} y={-318} width={196} height={34} rx={8} {...s("#a86a3a")} />
            <path d="M -70 -318 Q 0 -352 70 -318 Z" {...s("#c9961a")} />
            <circle cx={0} cy={-348} r={9} {...s("#f2c230", 3)} />
            <Label x={0} y={-175} text="BÌNH ĐỒNG" size={22} color="#f2e4c8" w={170} />
            {/* dragons around the rim: serpent neck + horned head + open mouth.
                Heads sit clear above the rim so the ball-in-mouth reads at phone size. */}
            {dragonX.map((x, i) => {
              const dir = Math.sign(x);
              return (
                <g key={i}>
                  <path d={`M ${x} -285 Q ${x + dir * 6} -306 ${x} -326`} {...ln(10, "#8a6a2e")} />
                  <circle cx={x} cy={-328} r={20} {...s("#8a6a2e")} />
                  <path d={`M ${x - 13} -340 L ${x - 4} -352 L ${x + 2} -338 Z`} {...s("#c9961a")} />
                  <circle cx={x + dir * 7} cy={-332} r={3.5} fill="#f2e4c8" />
                  <ellipse cx={x + dir * 10} cy={-322} rx={11} ry={7} fill="#241a10" stroke={INK} strokeWidth={2.5} />
                </g>
              );
            })}
            {/* balls in dragon mouths (west ball drawn outside the tremble group) */}
            {dragonX.map((x, i) => (
              i === 0 ? null : <circle key={i} cx={x + Math.sign(x) * 10} cy={-322} r={11} {...s("#f2c230", 3)} />
            ))}
          </g>
          {/* west ball: drops from the west dragon's mouth into the west toad's mouth */}
          <circle cx={bx} cy={by} r={11} {...s("#f2c230", 3)} />
          {/* shake rings while the ground trembles */}
          {ph === "shake" && (
            <g opacity={0.8}>
              <path d="M -160 -20 Q -170 -60 -160 -100" {...ln(4, "#ffd23a")} />
              <path d="M 160 -20 Q 170 -60 160 -100" {...ln(4, "#ffd23a")} />
            </g>
          )}
        </g>
      );
    }
    case "railjoint": {
      // F02 v2 — SIDE VIEW of one rail joint (redesigned after stills R1):
      // the v1 receding-track billboard read as a floating brown board — its
      // rails ran vertical while the 3D rails ran horizontal, and the flat
      // ballast panel + even sleepers read as a ladder. A side view is a
      // self-contained object: one horizontal rail, a gap at the centre,
      // fishplate + bolts, sleepers + ballast mound below, label above.
      // The buckle is drawn as a vertical arch (the real sun kink is
      // lateral; the arch is the legible cartoon of "the rail buckled" —
      // the rail lifts off the middle sleepers as it bows).
      // Local frame: x -280..280, y 0 = ground, negative up.
      //   "idle":    straight rail, gap open (34u), label "KHE HỞ".
      //   "closed":  straight rail, gap shut, label "KHÉP KÍN".
      //   "buckle":  rail arches up over ~1s from openAt; gap pinches shut.
      //   "buckled": arch full, gap shut, label "CONG VÊNH".
      //   "welded":  continuous rail — no joint, no fishplate, no gap, no label.
      //   "closing": gap shuts over ~1s from openAt (KHE HỞ fades to KHÉP KÍN).
      //   "opening": gap opens over ~1s from openAt (KHÉP KÍN fades to KHE HỞ).
      const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
      const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
      const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
      const ph = o.phase ?? "idle";
      const k = ph === "buckled" ? 1 : ph === "buckle" ? smooth((t - (o.openAt ?? 1.7)) / 1.0) : 0;
      const GAP = 34;
      const gapW = ph === "welded" ? 0 : ph === "idle" ? GAP : ph === "closed" || ph === "buckled" ? 0 : ph === "closing" ? GAP * (1 - smooth((t - (o.openAt ?? 1.7)) / 1.0)) : ph === "opening" ? GAP * smooth((t - (o.openAt ?? 1.7)) / 1.0) : (1 - k) * GAP;
      const closeAmt = ph === "closed" ? 1 : ph === "closing" ? smooth((t - (o.openAt ?? 1.7)) / 1.0) : ph === "opening" ? 1 - smooth((t - (o.openAt ?? 1.7)) / 1.0) : ph === "buckled" ? 1 : 0;
      // rail centreline arch: rises k*70 at the joint, back to flat at the ends.
      const archY = (x: number) => -k * 70 * Math.cos((x / 280) * (Math.PI / 2));
      // band path for one horizontal part of the rail (head/web/foot) over [x0,x1].
      const bandY = (x0: number, x1: number, yTop: number, yBot: number) => {
        const n = 16;
        const fwd: string[] = [];
        const rev: string[] = [];
        for (let i = 0; i <= n; i++) {
          const x = x0 + ((x1 - x0) * i) / n;
          fwd.push(`${x.toFixed(1)},${(yTop + archY(x)).toFixed(1)}`);
          rev.unshift(`${x.toFixed(1)},${(yBot + archY(x)).toFixed(1)}`);
        }
        return `M ${fwd.join(" L ")} L ${rev.join(" L ")} Z`;
      };
      const segs: [number, number][] = gapW > 0.5 ? [[-280, -gapW / 2], [gapW / 2, 280]] : [[-280, 280]];
      const sleepX = [-230, -115, 115, 230];
      const stones: [number, number, number][] = [[-250, -18, 6], [-190, -34, 5], [-120, -14, 5], [-60, -36, 6], [0, -16, 5], [70, -34, 5], [140, -14, 6], [200, -32, 5], [250, -18, 5], [-20, -44, 4], [90, -46, 4]];
      const gapTopY = -122 + archY(0);
      const leadColor = ph === "buckle" || ph === "buckled" ? "#ff6a2a" : "#ffd23a";
      return (
        <g>
          {/* ballast mound */}
          <polygon points="-280,0 280,0 210,-58 -210,-58" fill="#7a6a52" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          {stones.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#8a7a5e" stroke={INK} strokeWidth={1.5} />)}
          {/* sleepers (stay flat; the rail lifts off them as it buckles) */}
          {sleepX.map((x, i) => (
            <rect key={i} x={x - 22} y={-76} width={44} height={18} rx={3} {...s("#6a4a2a", 3)} />
          ))}
          {/* rail: head / web / foot, following the arch */}
          {segs.map(([a, b], i) => (
            <g key={i}>
              <path d={bandY(a, b, -122, -108)} fill="#b8bec8" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
              <path d={bandY(a, b, -108, -94)} fill="#9aa2ae" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
              <path d={bandY(a, b, -94, -76)} fill="#7a828e" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
              <path d={bandY(a, b, -122, -117)} fill="#eef1f5" />
            </g>
          ))}
          {/* cut faces at the gap ends */}
          {gapW > 0.5 && [-1, 1].map((side) => {
            const x = (side * gapW) / 2;
            return <line key={side} x1={x} y1={-122 + archY(x)} x2={x} y2={-76 + archY(x)} stroke="#3a3f4a" strokeWidth={4} strokeLinecap="round" />;
          })}
          {/* fishplate + bolts across the joint (not on welded rail; gone once the bow takes over) */}
          {ph !== "welded" && k < 0.6 && (
            <g opacity={1 - k}>
              <rect x={-55} y={-108 + archY(0)} width={110} height={14} rx={3} {...s("#8a929e", 3)} />
              {[-40, -14, 14, 40].map((x) => <circle key={x} cx={x} cy={-101 + archY(0)} r={3} fill="#3a3f4a" />)}
            </g>
          )}
          {/* gap markers + labels */}
          {ph !== "welded" && (
            <g>
              {gapW > 0.5 && [-1, 1].map((side) => (
                <circle key={side} cx={(side * gapW) / 2} cy={-122 + archY((side * gapW) / 2)} r={5} fill="#ffd23a" stroke={INK} strokeWidth={2} />
              ))}
              {k < 0.3 && <line x1={0} y1={-200} x2={0} y2={gapTopY - 12} {...ln(3, leadColor)} />}
              {/* F02 v2: the closed label sits at x=+60 — the worker's wrench
                  hangs at the gap's left edge and covered the K of "KHÉP KÍN"
                  at f0394 (QC v1 S5: read "HÉP KÍN"). The KHE HỞ label stays
                  at x=0 while the joint is idle (its right end already meets
                  the engineer's body in shot 7, f0894) and moves to +60 only
                  in closing/opening, so the two labels stay aligned through
                  the crossfade. The leader line stays at x=0, on the gap. */}
              {(ph === "idle" || ph === "closing" || ph === "opening") && (
                <g opacity={ph === "idle" ? 1 : 1 - closeAmt}>
                  <Label x={ph === "idle" ? 0 : 60} y={-216} text="KHE HỞ" size={32} color="#ffd23a" w={170} stroke="#241a10" />
                </g>
              )}
              {(ph === "closed" || ph === "closing" || ph === "opening") && (
                <g opacity={ph === "closed" ? 1 : closeAmt}>
                  <Label x={60} y={-216} text="KHÉP KÍN" size={32} color="#ffffff" w={190} stroke="#241a10" />
                </g>
              )}
              {(ph === "buckle" || ph === "buckled") && (
                <g opacity={ph === "buckle" ? Math.max(0.15, k) : 1}>
                  <Label x={0} y={-216} text="CONG VÊNH" size={32} color="#ff6a2a" w={220} stroke="#241a10" />
                </g>
              )}
            </g>
          )}
        </g>
      );
    }
    case "keepsake": {
      // F03 — wooden keepsake box: letters + a small framed photo inside.
      // "closed": lid shut, plain lacquered box. "open": lid swung up around
      // the top-right hinge (over ~0.5s from openAt when set, else already
      // open), revealing two letters and a framed photo standing inside.
      // Local frame: x -200..200, y 0 = ground, negative up.
      const ph = o.phase ?? "closed";
      const openP = ph === "open" ? (o.openAt !== undefined ? easeOut(clamp((t - o.openAt) / 0.5)) : 1) : 0;
      return (
        <g>
          {/* box body */}
          <rect x={-200} y={-130} width={400} height={130} rx={8} {...s("#8a5a34")} />
          <rect x={-200} y={-130} width={400} height={22} rx={8} fill={shade("#8a5a34", 0.18)} />
          <line x1={0} y1={-130} x2={0} y2={0} {...ln(3, shade("#8a5a34", -0.35))} />
          <circle cx={0} cy={-108} r={10} {...s("#f2c230", 3)} />
          {/* lid: closed it sits on top of the box; open it lifts off and rests
              flat behind the box's back edge (a 400-wide lid swung 115 deg on
              a hinge reads as a loose diagonal plank — probe f1312; a slab
              drawn AFTER the letters cuts across them — f1312b, so the open
              slab is drawn BEFORE the contents). */}
          <g opacity={1 - openP}>
            <rect x={-200} y={-162} width={400} height={32} rx={6} {...s(shade("#8a5a34", 0.1))} />
          </g>
          {openP > 0 && (
            <g opacity={openP}>
              <rect x={-200} y={-158} width={400} height={24} rx={6} {...s(shade("#8a5a34", -0.1))} />
            </g>
          )}
          {/* contents, revealed as the lid opens */}
          {openP > 0 && (
            <g opacity={openP}>
              {/* two letters leaning in the box */}              <g transform="rotate(-8 -110 -130)">
                <rect x={-150} y={-240} width={80} height={110} rx={4} {...s("#fbfaf4", 3)} />
                {[0, 1, 2].map((i) => <line key={i} x1={-138} y1={-215 + i * 18} x2={-82} y2={-215 + i * 18} {...ln(4, "#b8b4a6")} />)}
              </g>
              <g transform="rotate(6 40 -130)">
                <rect x={0} y={-235} width={80} height={105} rx={4} {...s("#fbfaf4", 3)} />
                {[0, 1, 2].map((i) => <line key={i} x1={12} y1={-210 + i * 18} x2={68} y2={-210 + i * 18} {...ln(4, "#b8b4a6")} />)}
              </g>
              {/* small framed photo: dark frame, pale face, hair bun */}
              <g transform="rotate(-3 140 -130)">
                <rect x={105} y={-250} width={70} height={95} rx={4} {...s("#5a4a2a", 4)} />
                <rect x={113} y={-242} width={54} height={79} fill="#f4ecd0" stroke={INK} strokeWidth={2} />
                <circle cx={140} cy={-215} r={14} fill="#f4c89a" stroke={INK} strokeWidth={2} />
                <path d="M 126 -222 Q 140 -238 154 -222 L 154 -228 Q 140 -244 126 -228 Z" fill="#3a2a1a" />
                <path d="M 118 -168 L 140 -188 L 162 -168 Z" fill="#7a8a9a" stroke={INK} strokeWidth={2} />
              </g>
            </g>
          )}
        </g>
      );
    }
    case "bouquet": {
      // F03 — small bouquet of white + yellow flowers in pale wrapping paper,
      // tied with a red ribbon. The hero prop of the last shot: placed where
      // the person used to sit. No text on it — the flowers read by shape.
      // Local frame: x -160..160, y 0 = ground (stems end), negative up.
      return (
        <g>
          {/* leaves behind the blooms */}
          {[-70, -25, 25, 70].map((x, i) => (
            <ellipse key={i} cx={x} cy={-205} rx={16} ry={42} fill="#5a8a4a" stroke={INK} strokeWidth={3} transform={`rotate(${(i - 1.5) * 18} ${x} -205)`} />
          ))}
          {/* blooms: white with yellow centres, one yellow bloom */}
          {[
            { x: -58, y: -235, c: "#fbfaf4" },
            { x: 0, y: -258, c: "#fbfaf4" },
            { x: 58, y: -235, c: "#fbfaf4" },
            { x: -28, y: -205, c: "#f2c230" },
            { x: 30, y: -205, c: "#fbfaf4" },
          ].map((b, i) => (
            <g key={i}>
              {[0, 1, 2, 3, 4].map((p) => {
                const a = (p / 5) * Math.PI * 2;
                return <circle key={p} cx={b.x + Math.sin(a) * 20} cy={b.y + Math.cos(a) * 20} r={15} fill={b.c} stroke={INK} strokeWidth={3} />;
              })}
              <circle cx={b.x} cy={b.y} r={11} fill={b.c === "#f2c230" ? "#e86a1a" : "#f2c230"} stroke={INK} strokeWidth={2.5} />
            </g>
          ))}
          {/* wrapping paper cone */}
          <polygon points="-95,-150 95,-150 42,0 -42,0" fill="#f4ecd0" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          <polygon points="-95,-150 -55,-150 -30,0 -42,0" fill="#e8dcc0" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          {/* ribbon bow at the tie */}
          <path d="M 0 -150 L -38 -168 L -38 -132 Z" {...s("#c0392b", 3)} />
          <path d="M 0 -150 L 38 -168 L 38 -132 Z" {...s("#c0392b", 3)} />
          <circle cx={0} cy={-150} r={10} {...s("#a02820", 3)} />
          <path d="M -6 -142 L -16 -108 M 6 -142 L 16 -108" {...ln(4, "#c0392b")} />
        </g>
      );
    }
    case "guitar": {
      // B03 — acoustic guitar (hero prop): warm wood body (two bouts),
      // dark sound hole + gold rosette, bridge, long neck with frets,
      // headstock with tuning pegs, 6 strings. Slight tilt for a held read.
      // Local frame: x -160..160, y 0 = ground, negative up.
      return (
        <g transform="rotate(-35 0 -200)"> {/* B03 R5 (stills R3 F1): -25 still crossed the left eye at f0384; -35 angles it further off the face */}
          {/* neck + headstock */}
          <rect x={-16} y={-440} width={32} height={190} rx={6} {...s("#6a4a2a", 4)} />
          {[-410, -380, -350, -320, -290].map((y, i) => (
            <line key={i} x1={-16} y1={y} x2={16} y2={y} {...ln(3, "#d8c9a8")} />
          ))}
          <rect x={-24} y={-500} width={48} height={66} rx={8} {...s("#4a3220", 4)} />
          {[-488, -468, -448].map((y, i) => (
            <g key={i}>
              <circle cx={-30} cy={y} r={7} {...s("#d7dde3", 2.5)} />
              <circle cx={30} cy={y} r={7} {...s("#d7dde3", 2.5)} />
            </g>
          ))}
          {/* body: lower + upper bout */}
          <ellipse cx={0} cy={-105} rx={98} ry={108} {...s("#b4713a", 5)} />
          <ellipse cx={0} cy={-235} rx={72} ry={78} {...s("#b4713a", 5)} />
          <ellipse cx={0} cy={-105} rx={80} ry={90} fill="#c98a4e" stroke="none" />
          <ellipse cx={0} cy={-235} rx={56} ry={62} fill="#c98a4e" stroke="none" />
          {/* sound hole + rosette */}
          <circle cx={0} cy={-160} r={34} fill="none" stroke="#f2c230" strokeWidth={6} />
          <circle cx={0} cy={-160} r={27} fill="#1a1a2a" stroke={INK} strokeWidth={3} />
          {/* bridge + pickguard */}
          <rect x={-42} y={-78} width={84} height={18} rx={6} {...s("#4a3220", 3)} />
          <ellipse cx={52} cy={-130} rx={22} ry={34} fill="#3a2a1a" stroke={INK} strokeWidth={2.5} transform="rotate(-18 52 -130)" />
          {/* strings: bridge -> headstock */}
          {[-12, -7, -2, 3, 8, 13].map((x, i) => (
            <line key={i} x1={x} y1={-70} x2={x * 0.6} y2={-492} {...ln(2, "#e8e0cc")} />
          ))}
        </g>
      );
    }
    case "candon": {
      // B01 — cân đồng hồ chợ (hero prop): đế + mặt đồng hồ tròn + kim + đĩa rau.
      // phase "thieu" = kim 900g (-12°), "du" = 1kg (0°), "thua" = 1kg2 (+24°).
      // Local frame: x -170..170, y 0 = ground, negative up.
      const ang = o.phase === "du" ? 0 : o.phase === "thua" ? 24 : -12;
      const rad = (ang * Math.PI) / 180;
      const nx = Math.sin(rad) * 98;
      const ny = -230 - Math.cos(rad) * 98;
      const ticks = [-120, -90, -60, -30, 0, 30, 60, 90, 120];
      return (
        <g>
          {/* base */}
          <path d="M -140 0 L 140 0 L 110 -140 L -110 -140 Z" {...s("#c96a2e")} />
          <rect x={-140} y={-18} width={280} height={18} fill={shade("#c96a2e", 0.15)} />
          {/* dial */}
          <circle cx={0} cy={-230} r={115} {...s("#fbfaf4", 5)} />
          <circle cx={0} cy={-230} r={98} fill="none" stroke="#c9961a" strokeWidth={3} />
          {ticks.map((a, i) => {
            const r2 = (a * Math.PI) / 180;
            return <line key={i} x1={Math.sin(r2) * 88} y1={-230 - Math.cos(r2) * 88} x2={Math.sin(r2) * 104} y2={-230 - Math.cos(r2) * 104} {...ln(a % 60 === 0 ? 6 : 3, INK)} />;
          })}
          <Label x={-61} y={-192} text="0" size={30} />
          <Label x={0} y={-298} text="1" size={30} />
          <Label x={61} y={-192} text="2" size={30} />
          <Label x={0} y={-158} text="KG" size={22} color="#8a6a1a" />
          {/* needle */}
          <line x1={0} y1={-230} x2={nx} y2={ny} {...ln(7, "#c0392b")} />
          <circle cx={0} cy={-230} r={12} {...s("#c0392b", 3)} />
          {/* pan + greens on top */}
          <ellipse cx={0} cy={-388} rx={110} ry={16} {...s("#d7dde3", 4)} />
          {[-60, -20, 20, 60].map((x, i) => (
            <ellipse key={i} cx={x} cy={-408 - (i % 2) * 10} rx={26} ry={14} fill={i % 2 ? "#3f8a4a" : "#2f7a3a"} stroke={INK} strokeWidth={3} transform={`rotate(${(i - 1.5) * 22} ${x} -408)`} />
          ))}
        </g>
      );
    }
    case "candientu": {
      // B01 — cân điện tử nhỏ: bệ xám + màn hình LCD xanh hiện số (label, vd "1.00").
      // Local frame: x -150..150, y 0 = ground, negative up.
      return (
        <g>
          <rect x={-150} y={-70} width={300} height={70} rx={10} {...s("#9aa3ae")} />
          <rect x={-150} y={-70} width={300} height={16} rx={8} fill={shade("#9aa3ae", 0.18)} />
          <rect x={-60} y={-200} width={120} height={130} rx={8} {...s("#3a3f4a", 4)} />
          <rect x={-48} y={-188} width={96} height={60} rx={4} fill="#12351f" stroke={INK} strokeWidth={2} />
          <Label x={0} y={-157} text={o.label ?? "1.00"} size={34} color="#a8f0b0" />
          <Label x={0} y={-102} text="KG" size={20} color="#e8f7df" />
          <rect x={-14} y={-70} width={28} height={130} fill="#7a828e" stroke={INK} strokeWidth={3} />
        </g>
      );
    }
    case "rauxanh": {
      // B01 — bó rau xanh (rau muống / ngò rí): cành + lá, màu qua color.
      // Local frame: x -120..120, y 0 = ground, negative up.
      const c = o.color ?? "#2f7a3a";
      return (
        <g>
          {[[-40, -14], [-14, -5], [14, 5], [40, 14]].map(([x, r], i) => (
            <line key={i} x1={0} y1={0} x2={x} y2={-190} {...ln(7, shade(c, -0.25))} />
          ))}
          {[[-52, -215, -28], [-18, -245, -8], [18, -245, 8], [52, -215, 28], [0, -200, 0]].map(([x, y, r], i) => (
            <ellipse key={i} cx={x} cy={y} rx={24} ry={44} fill={i % 2 ? shade(c, 0.15) : c} stroke={INK} strokeWidth={3} transform={`rotate(${r} ${x} ${y})`} />
          ))}
          <rect x={-34} y={-52} width={68} height={22} rx={8} {...s("#c0392b", 3)} />
        </g>
      );
    }
    case "printer_b06": {
      // B06 — office printer (hero prop): grey body, top lid, green light,
      // front slot. A sheet slides out of the slot over ~1s after openAt
      // (openAt 999 = never: idle printer). Label selects the sheet content:
      // "CÀ PHÊ" = drawn coffee cup; "SẾP" = big text SẾP ĐANG / TÌM BẠN.
      const openAt = o.openAt ?? 0;
      const prog = Math.max(0, Math.min(1, (t - openAt) / 1.0));
      const sheetH = 150 * prog;
      return (
        <g>
          <rect x={-150} y={-190} width={300} height={190} rx={10} {...s("#d8dce2")} />
          <rect x={-140} y={-210} width={280} height={26} rx={8} {...s("#c2c8d0")} />
          <rect x={-150} y={-190} width={300} height={14} rx={6} fill={shade("#d8dce2", 0.18)} />
          <circle cx={120} cy={-168} r={9} fill="#37b24d" stroke={INK} strokeWidth={3} />
          <rect x={-120} y={-178} width={90} height={18} rx={4} {...s("#8a94a6", 3)} />
          <rect x={-110} y={-118} width={220} height={16} rx={4} fill="#3a3f4a" stroke={INK} strokeWidth={3} />
          {prog > 0 && (
            <g>
              <rect x={-85} y={-110} width={170} height={sheetH} rx={4} {...s("#fbfaf4", 4)} />
              {prog > 0.85 && (o.label === "CÀ PHÊ" ? (
                <g>
                  <path d="M -28 -58 L 28 -58 L 22 0 L -22 0 Z" {...s("#ffffff")} />
                  <path d="M 26 -48 Q 52 -44 46 -22 Q 42 -8 24 -12" {...ln(7)} />
                  <path d="M -14 -72 Q -18 -84 -12 -92 M 4 -72 Q 0 -86 6 -94" {...ln(5, "#9a9a9a")} />
                  <Label x={0} y={28} text="CÀ PHÊ" size={20} w={150} color={INK} />
                </g>
              ) : o.label === "SẾP" ? (
                <g>
                  <Label x={0} y={-62} text="SẾP ĐANG" size={26} w={150} color={INK} />
                  <Label x={0} y={-22} text="TÌM BẠN" size={26} w={150} color={INK} />
                </g>
              ) : null)}
            </g>
          )}
        </g>
      );
    }
    case "sheet_b06": {
      // B06 — printed sheet: white A4, content by label.
      // "CÀ PHÊ" = drawn coffee cup + text; anything else = SẾP ĐANG TÌM BẠN.
      return (
        <g transform="translate(0 -110)">
          <rect x={-75} y={-100} width={150} height={200} rx={4} {...s("#fbfaf4", 4)} />
          {o.label === "CÀ PHÊ" ? (
            <g>
              <path d="M -30 -40 L 30 -40 L 24 30 L -24 30 Z" {...s("#ffffff")} />
              <path d="M 28 -28 Q 56 -24 50 -2 Q 46 12 26 8" {...ln(7)} />
              <path d="M -14 -56 Q -18 -70 -12 -80 M 4 -56 Q 0 -72 6 -82" {...ln(5, "#9a9a9a")} />
              <Label x={0} y={62} text="CÀ PHÊ" size={22} w={130} color={INK} />
            </g>
          ) : (
            <g>
              <Label x={0} y={-58} text="SẾP ĐANG" size={24} w={130} color={INK} />
              <Label x={0} y={-18} text="TÌM BẠN" size={24} w={130} color={INK} />
              <line x1={-55} y1={20} x2={55} y2={20} {...ln(4, "#b8b4a6")} />
              <line x1={-55} y1={44} x2={20} y2={44} {...ln(4, "#b8b4a6")} />
            </g>
          )}
        </g>
      );
    }
    case "pachinko": {
      // F04 — pachinko machine (hero): dark-red cabinet, cream pin board,
      // brass pins, gold-rimmed target pocket, steel balls falling with t,
      // gold knob bottom-right, ball tray at the base.
      // Local frame: x -170..170, y 0 = ground, negative up.
      // R6 (stills R1): the ball at x=-20 never entered the pocket at (0,-200)
      // and no ball was near it during "rơi đúng lỗ" (shot t 0.12–0.42s).
      // Now ball #1 rides x=0 with phase 200: visible just above the pocket at
      // shot t=0 (y=-240), sinking into the hole through the beat (t 0.12–0.42s);
      // the pocket is drawn OVER it, so it reads as dropping IN. (Phase 221 hid
      // it inside the pocket from t=0 — the viewer never saw it fall in.)
      // Other balls keep their old phases (ambient fallers).
      const ballX = [-80, 0, 40, 90];
      const ballPhase = [0, 200, 180, 270];
      const pinRows = [-430, -402, -374, -346, -318, -290, -262, -234];
      return (
        <g>
          {/* cabinet */}
          <rect x={-170} y={-500} width={340} height={500} rx={10} {...s("#8a1f2a")} />
          {/* marquee light strip */}
          <rect x={-170} y={-500} width={340} height={40} rx={10} fill="#f2c230" stroke={INK} strokeWidth={4} />
          {[-120, -60, 0, 60, 120].map((x, i) => (
            <circle key={i} cx={x} cy={-480} r={9} fill="#fff3b0" stroke={INK} strokeWidth={2.5} />
          ))}
          {/* playfield */}
          <rect x={-140} y={-450} width={280} height={340} rx={6} {...s("#f4ecd8", 4)} />
          {/* brass pins */}
          {pinRows.map((y, r) =>
            Array.from({ length: 11 }, (_, c) => -120 + c * 24 + (r % 2 ? 12 : 0)).map((x, i) => {
              if (Math.hypot(x, y + 200) < 42) return null;
              return <circle key={`${r}-${i}`} cx={x} cy={y} r={3} fill="#b8860b" />;
            })
          )}
          {/* falling steel balls (t = shot seconds, deterministic) */}
          {ballX.map((x, i) => {
            const y = -440 + ((t * 70 + ballPhase[i]) % 260);
            return <circle key={i} cx={x} cy={y} r={9} fill="#d7dde3" stroke={INK} strokeWidth={2.5} />;
          })}
          {/* target pocket: dark hole + gold rim, drawn OVER the balls so a
              ball passing through it reads as dropping IN */}
          <circle cx={0} cy={-200} r={26} fill="#1a1a2a" stroke="#f2c230" strokeWidth={5} />
          <circle cx={-8} cy={-208} r={6} fill="#3a3f4a" />
          {/* base + ball tray */}
          <rect x={-140} y={-100} width={280} height={100} rx={6} {...s("#5a1620", 4)} />
          <rect x={-130} y={-92} width={260} height={34} rx={6} {...s("#3a3f4a", 3)} />
          {[-110, -86, -62, -38, -14, 10, 34, 58, 82, 106].map((x, i) => (
            <circle key={i} cx={x} cy={-74} r={9} fill="#d7dde3" stroke={INK} strokeWidth={2} />
          ))}
          {/* payout (F04 v2, QC v1 S5 PARTIAL): the tray still held 10 balls
              after the ball dropped into the pocket. A second row piles up
              one ball at a time from t=0.42s (just after the ball sinks into
              the pocket at 0.12–0.42s) — +1 per 0.25s, max +5. */}
          {[-98, -74, -50, -26, -2, 22, 46, 70, 94].map((x, i) => {
            const n = Math.max(0, Math.min(5, Math.floor((t - 0.42) / 0.25)));
            if (i >= n) return null;
            return <circle key={`pay${i}`} cx={x} cy={-92} r={9} fill="#d7dde3" stroke={INK} strokeWidth={2} />;
          })}
          {/* knob bottom-right — the indicator line rotates with t so the knob
              visibly TURNS while the player holds it (F04 v2, QC v1 S4). */}
          <circle cx={120} cy={-40} r={26} {...s("#f2c230", 4)} />
          <g transform={`rotate(${t * 50} 120 -40)`}>
            <circle cx={120} cy={-40} r={12} fill="#c9961a" stroke={INK} strokeWidth={2.5} />
            <line x1={120} y1={-40} x2={120} y2={-58} {...ln(4, INK)} />
          </g>
          <Label x={0} y={-470} text={o.label} size={20} w={300} color={INK} />
        </g>
      );
    }
    case "balltray": {
      // F04 — shallow tray full of steel balls ("khay bi đầy").
      // Local frame: x -140..140, y 0 = ground, negative up.
      return (
        <g>
          <rect x={-140} y={-70} width={280} height={70} rx={8} {...s("#3a3f4a")} />
          <rect x={-140} y={-70} width={280} height={14} rx={8} fill={shade("#3a3f4a", 0.18)} />
          {[-120, -96, -72, -48, -24, 0, 24, 48, 72, 96, 120].map((x, i) => (
            <circle key={i} cx={x} cy={-52} r={11} fill="#d7dde3" stroke={INK} strokeWidth={2.5} />
          ))}
          {[-108, -84, -60, -36, -12, 12, 36, 60, 84, 108].map((x, i) => (
            <circle key={i} cx={x} cy={-28} r={11} fill="#d7dde3" stroke={INK} strokeWidth={2.5} />
          ))}
          <Label x={0} y={-100} text={o.label} size={20} w={240} color={INK} />
        </g>
      );
    }
    case "prizecard": {
      // F04 — special prize card (tokushu keihin): gold card with a pale-gold
      // sliver sealed inside. Horizontal, like a credit card.
      // Local frame: x -100..100, y 0 = ground, negative up.
      return (
        <g>
          <rect x={-100} y={-130} width={200} height={130} rx={12} {...s("#f2c230", 4)} />
          <rect x={-100} y={-130} width={200} height={26} rx={12} fill={shade("#f2c230", 0.18)} />
          {/* the gold sliver — a thin bright bar sealed in the card (F04 v2,
              QC v1 S11: the old wide pale panel read as a label, not a thin
              sliver of gold). */}
          <rect x={-60} y={-100} width={120} height={22} rx={6} fill="#ffe27a" stroke="#c9961a" strokeWidth={3} />
          <line x1={-60} y1={-94} x2={60} y2={-94} stroke="#fff8d0" strokeWidth={3} />
          <text x={0} y={-50} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={26} fill="#b8860b">¥</text>
          <path d="M -80 -30 L 80 -30 M -80 -14 L 20 -14" {...ln(4, shade("#f2c230", -0.4))} />
          <Label x={0} y={-160} text={o.label} size={20} w={180} color={INK} />
        </g>
      );
    }
    case "cash": {
      // F04 — stack of yen bills (¥1,000 blue), fanned slightly.
      // Local frame: x -75..75, y 0 = ground, negative up.
      return (
        <g>
          {[-14, 0, 14].map((dy, i) => (
            <g key={i} transform={`rotate(${(i - 1) * 7} 0 ${-20 - dy})`}>
              <rect x={-75} y={-42 - dy} width={150} height={44} rx={4} {...s("#a8c8e8", 3.5)} />
              <circle cx={0} cy={-20 - dy} r={11} fill="#5a7aa8" />
              <text x={0} y={-19 - dy} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={15} fill="#e8f2fb">¥</text>
            </g>
          ))}
          <Label x={0} y={-80} text={o.label} size={20} w={140} color={INK} />
        </g>
      );
    }
    case "exwindow": {
      // F04 — the small cash-exchange window booth beside the parlor:
      // dark booth front, lit window slot, wooden counter ledge below it.
      // Local frame: x -170..170, y 0 = ground, negative up.
      return (
        <g>
          <rect x={-160} y={-360} width={320} height={360} rx={8} {...s("#4a3a5a")} />
          <rect x={-170} y={-360} width={340} height={30} rx={8} {...s("#2a2438", 4)} />
          <rect x={-110} y={-300} width={220} height={130} rx={6} fill="#14101c" stroke={INK} strokeWidth={4} />
          <circle cx={-70} cy={-260} r={14} fill="#ffd76a" stroke={INK} strokeWidth={2.5} />
          <rect x={-100} y={-290} width={200} height={10} fill="#3a2a4a" />
          <rect x={-130} y={-170} width={260} height={20} rx={4} {...s("#8a6a48", 4)} />
          <Label x={0} y={-330} text={o.label} size={20} w={280} color="#f4ecd0" />
        </g>
      );
    }
    case "phobowl": {
      // B04 — hero pho bowl: white-blue bowl, pale broth, noodle swirls,
      // green herbs on top, red chilli slices, chopsticks resting on the rim.
      // Steam wisps rise with t. Local frame: x -170..170, y 0 = ground.
      const steam = (ph: number) => {
        const y = -190 - ((t * 40 + ph) % 120);
        const x = Math.sin((t + ph / 60) * 2) * 14;
        return <path key={ph} d={`M ${x} ${y} q 12 -18 0 -36 q -12 -18 0 -36`} {...ln(5, "#ffffff")} opacity={0.75} />;
      };
      return (
        <g>
          {steam(0)}{steam(60)}
          {/* bowl body */}
          <path d="M -150 -120 L 150 -120 L 115 0 L -115 0 Z" {...s("#f4f6f8", 5)} />
          <path d="M -150 -120 L 150 -120 L 140 -96 L -140 -96 Z" {...s("#2a5a9a", 4)} />
          {/* foot ring so the bowl reads as a bowl, not a tub */}
          <path d="M -95 0 L 95 0 L 82 -16 L -82 -16 Z" fill={shade("#f4f6f8", -0.14)} stroke={INK} strokeWidth={3} />
          {/* broth surface */}
          <ellipse cx={0} cy={-118} rx={140} ry={22} {...s("#f2d8a0", 4)} />
          {/* noodle swirls */}
          {[-70, -20, 35, 80].map((x, i) => (
            <path key={i} d={`M ${x - 28} -118 q 14 -16 28 0 q 14 16 28 0`} {...ln(5, "#e8c88a")} />
          ))}
          {/* herbs: green leaves (R2: bigger so they still read at scene scale 0.45) */}
          {[-90, -45, 10, 55, 95].map((x, i) => (
            <ellipse key={i} cx={x} cy={-128} rx={18} ry={9} fill="#3a8a3a" stroke={INK} strokeWidth={2.5} transform={`rotate(${(i - 2) * 20} ${x} -128)`} />
          ))}
          {/* chilli slices: red rings (R2: bigger so they still read at scene scale 0.45) */}
          {[-55, 25, 70].map((x, i) => (
            <g key={i}>
              <circle cx={x} cy={-124} r={13} fill="#d43a2a" stroke={INK} strokeWidth={2.5} />
              <circle cx={x} cy={-124} r={5} fill="#ffd76a" />
            </g>
          ))}
          {/* chopsticks on the rim */}
          <line x1={-120} y1={-150} x2={130} y2={-170} {...ln(7, "#8a5a34")} />
          <line x1={-120} y1={-138} x2={130} y2={-158} {...ln(7, "#a8763e")} />
          <Label x={0} y={-210} text={o.label} size={20} w={280} color={INK} />
        </g>
      );
    }
    case "meatbox": {
      // B04 — white box of sliced beef kept aside: open box, pink-red beef
      // slices fanned inside. Local frame: x -160..160, y 0 = ground.
      // R2 (stills R1): the slices were giant red ovals towering 86u above the
      // rim and covering actors' faces — shrink them to sit INSIDE the rim.
      return (
        <g>
          <rect x={-160} y={-110} width={320} height={110} rx={10} {...s("#f4f6f8", 5)} />
          <rect x={-160} y={-110} width={320} height={20} rx={10} fill={shade("#f4f6f8", -0.08)} />
          {[-110, -55, 0, 55, 110].map((x, i) => (
            <g key={i} transform={`rotate(${(i - 2) * 8} ${x} -110)`}>
              <ellipse cx={x} cy={-126} rx={19} ry={26} {...s("#c0392b", 4)} />
              <ellipse cx={x} cy={-126} rx={11} ry={15} fill="#e88a7a" stroke={INK} strokeWidth={2} />
            </g>
          ))}
          <Label x={0} y={-230} text={o.label} size={20} w={280} color={INK} />
        </g>
      );
    }
    case "herbbasket": {
      // B04 — woven basket of green herbs (rau thơm) for the pho table.
      // Local frame: x -120..120, y 0 = ground.
      // R2 (stills R1): leaves were head-sized and the basket sat on the floor
      // at the owner's shins — shrink leaves + basket, story puts it ON the table.
      return (
        <g>
          {[-50, -17, 17, 50].map((x, i) => (
            <ellipse key={i} cx={x} cy={-100} rx={14} ry={32} fill="#3a8a3a" stroke={INK} strokeWidth={3} transform={`rotate(${(i - 1.5) * 22} ${x} -100)`} />
          ))}
          {[-33, 0, 33].map((x, i) => (
            <ellipse key={i} cx={x} cy={-122} rx={10} ry={24} fill="#5aa84a" stroke={INK} strokeWidth={3} transform={`rotate(${(i - 1) * 26} ${x} -122)`} />
          ))}
          <path d="M -120 -78 L 120 -78 L 96 0 L -96 0 Z" {...s("#a8763e", 5)} />
          {[0, 1, 2].map((i) => (
            <line key={i} x1={-112 + i * 4} y1={-58 + i * 19} x2={112 - i * 4} y2={-58 + i * 19} {...ln(3, shade("#a8763e", -0.3))} />
          ))}
          <Label x={0} y={-180} text={o.label} size={20} w={260} color={INK} />
        </g>
      );
    }
    case "phopot": {
      // B04 — tall stainless pho stock pot, lid on, steam rising, ladle hooked.
      // Local frame: x -110..110, y 0 = ground.
      // R2 (stills R1): the old 340-wide box read as a bathtub/chest — redraw
      // as a proper tall cylinder pot, narrower and taller.
      const steam = (ph: number) => {
        const y = -380 - ((t * 40 + ph) % 140);
        const x = Math.sin((t + ph / 60) * 2) * 12;
        return <path key={ph} d={`M ${x} ${y} q 14 -20 0 -40 q -14 -20 0 -40`} {...ln(6, "#ffffff")} opacity={0.8} />;
      };
      return (
        <g>
          {steam(0)}{steam(70)}
          {/* tall cylinder body */}
          <rect x={-110} y={-300} width={220} height={300} rx={16} {...s("#c8ccd2", 5)} />
          <rect x={-110} y={-300} width={220} height={30} rx={14} fill={shade("#c8ccd2", 0.15)} />
          {/* brushed-steel verticals */}
          <line x1={-55} y1={-290} x2={-55} y2={-10} {...ln(3, shade("#c8ccd2", -0.18))} />
          <line x1={0} y1={-290} x2={0} y2={-10} {...ln(3, shade("#c8ccd2", 0.08))} />
          <line x1={55} y1={-290} x2={55} y2={-10} {...ln(3, shade("#c8ccd2", -0.18))} />
          {/* side handles */}
          <path d="M -110 -240 q -28 0 -28 26 q 0 26 28 26" fill="none" stroke={INK} strokeWidth={5} />
          <path d="M 110 -240 q 28 0 28 26 q 0 26 -28 26" fill="none" stroke={INK} strokeWidth={5} />
          {/* lid on top */}
          <ellipse cx={0} cy={-300} rx={104} ry={18} {...s("#dfe3e8", 4)} />
          <circle cx={0} cy={-318} r={11} {...s("#8a8f96", 3)} />
          {/* ladle hooked on the rim */}
          <line x1={62} y1={-320} x2={96} y2={-392} {...ln(6, "#8a8f96")} />
          <circle cx={60} cy={-316} r={16} {...s("#a8adb4", 3)} />
          <Label x={0} y={-440} text={o.label} size={20} w={300} color={INK} />
        </g>
      );
    }
    case "meatcabinet": {
      // B04 R2 — low wooden meat cabinet (tủ thịt) the owner opens for the
      // last beef box. Two doors + knobs + top slab, floor-standing.
      // Local frame: x -150..150, y 0 = ground. (Replaces the "door" scene
      // prop in shot 7, which read as a room door, not a cabinet.)
      return (
        <g>
          {/* top slab */}
          <rect x={-158} y={-296} width={316} height={22} rx={6} {...s("#6a4526", 4)} />
          {/* body */}
          <rect x={-150} y={-274} width={300} height={274} rx={8} {...s("#8a5a34", 5)} />
          {/* two doors */}
          <rect x={-138} y={-262} width={132} height={250} rx={6} fill={shade("#8a5a34", 0.08)} stroke={INK} strokeWidth={3} />
          <rect x={6} y={-262} width={132} height={250} rx={6} fill={shade("#8a5a34", 0.08)} stroke={INK} strokeWidth={3} />
          {/* door knobs */}
          <circle cx={-22} cy={-140} r={9} {...s("#f2c230", 3)} />
          <circle cx={22} cy={-140} r={9} {...s("#f2c230", 3)} />
          {/* plinth */}
          <rect x={-150} y={-24} width={300} height={24} rx={4} fill={shade("#8a5a34", -0.25)} />
          <Label x={0} y={-330} text={o.label} size={20} w={280} color={INK} />
        </g>
      );
    }
    case "chopsticks": {
      // B04 R2 — pair of chopsticks, held when the student eats (shots 4/9/10/11).
      // Local frame: x -70..70, y 0 = hand, negative up.
      return (
        <g>
          <line x1={-58} y1={-8} x2={58} y2={-118} {...ln(7, "#8a5a34")} />
          <line x1={-44} y1={-2} x2={66} y2={-104} {...ln(7, "#a8763e")} />
          <Label x={0} y={-140} text={o.label} size={20} w={200} color={INK} />
        </g>
      );
    }
    case "cashvnd": {
      // B04 R2 — fan of Vietnamese dong bills (green, "100") the student pays
      // with. Local frame: x -75..75, y 0 = hand, negative up.
      // (The F04 "cash" prop is yen bills with ¥ — wrong money for this story.)
      return (
        <g>
          {[-14, 0, 14].map((dy, i) => (
            <g key={i} transform={`rotate(${(i - 1) * 7} 0 ${-20 - dy})`}>
              <rect x={-75} y={-42 - dy} width={150} height={44} rx={4} {...s("#2a8a4a", 3.5)} />
              <circle cx={0} cy={-20 - dy} r={11} fill="#d8f0d0" />
              <text x={0} y={-19 - dy} textAnchor="middle" dominantBaseline="central" fontFamily={FONT} fontWeight={900} fontSize={14} fill="#1a5a2a">100</text>
            </g>
          ))}
          <Label x={0} y={-80} text={o.label} size={20} w={140} color={INK} />
        </g>
      );
    }
    case "bellpost": {
      // F05 — grave bell on a wooden post: the hero prop of the story.
      // Brass bell on a crossarm, rope running down into the grave mound.
      // phase "ring": bell swings and the rope sways; "still"/undefined: at rest.
      // Local frame: x -170..170, y 0 = ground, negative up.
      const ring = o.phase === "ring";
      const sw = ring ? Math.sin(t * 10) * 9 : 0;
      const sway = ring ? Math.sin(t * 10) * 12 : 0;
      return (
        <g>
          {/* grave mound */}
          <ellipse cx={0} cy={-2} rx={100} ry={16} {...s("#4a3826", 4)} />
          {/* post + crossarm */}
          <rect x={-16} y={-330} width={32} height={330} {...s("#5a3a22")} />
          <line x1={-7} y1={-320} x2={-7} y2={-20} {...ln(3, "#3a2412")} />
          <line x1={7} y1={-300} x2={7} y2={-40} {...ln(3, "#3a2412")} />
          <rect x={-95} y={-330} width={190} height={22} rx={6} {...s("#4a2e1a")} />
          {/* stone base */}
          <rect x={-34} y={-22} width={68} height={22} rx={4} {...s("#5a5e68")} />
          {/* bell, swinging on the crossarm */}
          <g transform={`rotate(${sw} 0 -330)`}>
            <path d="M -46 -300 Q -46 -342 0 -344 Q 46 -342 46 -300 L 36 -288 L -36 -288 Z" {...s("#c9961a")} />
            <path d="M -26 -332 Q 0 -342 26 -332" {...ln(4, "#f2c230")} />
            <circle cx={0} cy={-282} r={8} {...s("#8a6a1a", 3)} />
          </g>
          {/* rope: bell down into the mound */}
          <path d={`M ${sw * 0.5} -278 Q ${sway} -140 0 -4`} {...ln(5, "#d8c8a0")} />
          <Label x={0} y={-372} text={o.label} size={20} w={180} color={INK} />
        </g>
      );
    }
    case "gravecut": {
      // F05 — soil cutaway: the grave bell on the surface, the rope running
      // down through the earth layers to the hand of the man in the coffin.
      // Local frame: x -170..170, y 0 = ground, negative up.
      return (
        <g>
          {/* earth block */}
          <rect x={-170} y={-430} width={340} height={430} {...s("#4a3220")} />
          {/* grass cap */}
          <rect x={-170} y={-430} width={340} height={26} {...s("#3f6a2a", 4)} />
          {/* soil layers */}
          <path d="M -170 -360 Q -80 -348 0 -360 Q 80 -372 170 -360 L 170 -300 L -170 -300 Z" fill="#5a4028" stroke={INK} strokeWidth={3} />
          <path d="M -170 -300 Q -60 -288 0 -300 Q 60 -312 170 -300 L 170 -240 L -170 -240 Z" fill="#3a2a1a" stroke={INK} strokeWidth={3} />
          {/* pebbles */}
          <circle cx={-110} cy={-330} r={6} fill="#6a5a48" />
          <circle cx={90} cy={-270} r={5} fill="#6a5a48" />
          <circle cx={40} cy={-330} r={4} fill="#6a5a48" />
          {/* surface bell */}
          <path d="M -22 -430 Q -22 -452 0 -454 Q 22 -452 22 -430 L 16 -424 L -16 -424 Z" {...s("#c9961a", 4)} />
          <circle cx={0} cy={-420} r={4} fill="#8a6a1a" />
          {/* rope: bell -> coffin */}
          <path d="M 0 -424 L -40 -300 L -70 -140" {...ln(5, "#d8c8a0")} />
          {/* coffin */}
          <rect x={-140} y={-140} width={280} height={90} rx={6} {...s("#6a3a1a")} />
          <line x1={-140} y1={-95} x2={140} y2={-95} {...ln(3, "#4a2410")} />
          {/* man lying inside: head + body, hand gripping the rope */}
          <circle cx={-95} cy={-105} r={16} {...s("#e8c8a0", 3)} />
          <path d="M -75 -105 L 110 -105" {...ln(22, "#3a3a48")} />
          <circle cx={-70} cy={-132} r={8} {...s("#e8c8a0", 3)} />
          <Label x={0} y={-472} text={o.label} size={20} w={200} color={INK} />
        </g>
      );
    }
    case "coffin": {
      // F05 — wooden coffin, lid open (phase "open") or shut ("closed").
      // The actor lies on top of the dark interior, so the body reads as
      // lying IN the coffin. Local frame: x -170..170, y 0 = ground.
      const open = o.phase !== "closed";
      return (
        <g>
          {/* shell: classic tapered coffin silhouette */}
          <path d="M -170 -8 L -148 -72 L 148 -72 L 170 -8 L 150 0 L -150 0 Z" {...s("#8a5a2a")} />
          {/* dark interior */}
          <path d="M -158 -12 L -140 -64 L 140 -64 L 158 -12 L 140 -4 L -140 -4 Z" fill="#2a1e16" stroke={INK} strokeWidth={3} />
          {/* plank seams + brass handles */}
          <line x1={-50} y1={-64} x2={-50} y2={-10} {...ln(3, "#4a2410")} />
          <line x1={50} y1={-64} x2={50} y2={-10} {...ln(3, "#4a2410")} />
          <circle cx={-100} cy={-34} r={6} {...s("#c9961a", 3)} />
          <circle cx={100} cy={-34} r={6} {...s("#c9961a", 3)} />
          {open ? (
            /* lid propped up at the head end, leaning away from the coffin */
            <g transform="rotate(-62 -158 -8)">
              <rect x={-170} y={-128} width={26} height={128} rx={6} {...s("#7a4a24")} />
              <line x1={-157} y1={-120} x2={-157} y2={-16} {...ln(3, "#3a1e0e")} />
            </g>
          ) : (
            <rect x={-170} y={-92} width={340} height={22} rx={6} {...s("#7a4a24")} />
          )}
          <Label x={0} y={-120} text={o.label} size={20} w={200} color={INK} />
        </g>
      );
    }
    case "shovel": {
      // F05 — digging shovel: wooden handle, steel spade blade.
      // Local frame: x -170..170, y 0 = ground, negative up.
      return (
        <g>
          <path d="M 0 0 L 10 -240" {...ln(11, "#8a6a3a")} />
          <rect x={-4} y={-262} width={28} height={26} rx={6} {...s("#6a4a2a", 4)} transform="rotate(2 10 -250)" />
          <path d="M -28 0 L 28 0 L 22 -56 Q 0 -72 -22 -56 Z" {...s("#9aa2ae", 4)} />
          <line x1={0} y1={-6} x2={4} y2={-56} {...ln(3, "#6a7078")} />
          <Label x={0} y={-290} text={o.label} size={20} w={120} color={INK} />
        </g>
      );
    }
    case "gravestone": {
      // F05 — rounded-top headstone with a cross and moss.
      // Local frame: x -170..170, y 0 = ground, negative up.
      return (
        <g>
          <rect x={-70} y={-16} width={140} height={16} rx={3} {...s("#525664", 4)} />
          <path d="M -55 0 L -55 -140 Q -55 -190 0 -190 Q 55 -190 55 -140 L 55 0 Z" {...s("#6a6e78")} />
          <path d="M 0 -172 L 0 -118 M -20 -152 L 20 -152" {...ln(7, "#3a3e48")} />
          <rect x={-28} y={-100} width={56} height={5} rx={2} fill="#3a3e48" />
          <rect x={-22} y={-84} width={44} height={5} rx={2} fill="#3a3e48" />
          <ellipse cx={-34} cy={-18} rx={16} ry={7} fill="#4a6a3a" opacity={0.7} />
          <ellipse cx={30} cy={-8} rx={12} ry={5} fill="#4a6a3a" opacity={0.6} />
          <Label x={0} y={-216} text={o.label} size={20} w={140} color={INK} />
        </g>
      );
    }
    case "lantern": {
      // F05 — paper lantern on a wooden post: the warm light source for the
      // night porch and graveyard shots. Local frame: x -170..170, y 0 = ground.
      return (
        <g>
          {/* warm halo */}
          <circle cx={-52} cy={-200} r={88} fill="#ffd76a" opacity={0.16} />
          {/* post + arm */}
          <rect x={-8} y={-280} width={16} height={280} {...s("#4a3826")} />
          <rect x={-60} y={-280} width={60} height={12} rx={4} {...s("#4a3826")} />
          <line x1={-52} y1={-268} x2={-52} y2={-258} {...ln(3, INK)} />
          {/* paper lantern */}
          <rect x={-66} y={-258} width={28} height={12} rx={3} {...s("#8a5a2a", 3)} />
          <ellipse cx={-52} cy={-200} rx={46} ry={52} {...s("#ffd76a", 4)} />
          <ellipse cx={-52} cy={-200} rx={30} ry={40} fill="#fff3b0" opacity={0.8} />
          <path d="M -98 -200 Q -52 -182 -6 -200 M -98 -200 Q -52 -218 -6 -200" fill="none" stroke="#d9a520" strokeWidth={3} />
          <rect x={-66} y={-152} width={28} height={12} rx={3} {...s("#8a5a2a", 3)} />
          <Label x={0} y={-306} text={o.label} size={20} w={160} color={INK} />
        </g>
      );
    }
    case "lever":
      return (
        <g>
          <rect x={-50} y={-50} width={100} height={50} rx={6} {...s("#5a606a")} />
          <path d="M 0 -40 L 50 -160" {...ln(12)} />
          <circle cx={50} cy={-160} r={20} {...s(c ?? "#d8342c")} />
        </g>
      );
    case "lightbulb":
      return (
        <g transform="translate(0 -110)">
          <circle cx={0} cy={-20} r={62} {...s(c ?? "#fff1a0")} />
          <path d="M -30 34 L 30 34 L 26 80 L -26 80 Z" {...s("#b8bec8")} />
          <path d="M -20 30 Q -20 -10 0 -20 Q 20 -10 20 30" {...ln(4, "#d9a520")} />
        </g>
      );
    case "bottle":
      return (
        <g>
          <path d="M -26 0 L -26 -110 Q -26 -130 -12 -140 L -12 -180 L 12 -180 L 12 -140 Q 26 -130 26 -110 L 26 0 Z" {...s(c ?? "#3f9a4a")} />
          <rect x={-26} y={-90} width={52} height={40} fill="#f4ecd0" stroke={INK} strokeWidth={3} />
          <Label x={0} y={-70} text={o.label} size={14} w={48} />
        </g>
      );
    case "potion":
    case "flask":
      return (
        <g>
          <path d="M -16 -170 L -16 -110 L -70 -10 Q -74 0 -60 0 L 60 0 Q 74 0 70 -10 L 16 -110 L 16 -170 Z" {...s("rgba(220,240,255,0.85)")} />
          <path d="M -46 -50 L 46 -50 L 70 -10 Q 74 0 60 0 L -60 0 Q -74 0 -70 -10 Z" fill={c ?? "#4fd07a"} stroke={INK} strokeWidth={4} />
          <circle cx={-10} cy={-30} r={7} fill="#fff" opacity={0.7} /><circle cx={14} cy={-66 - ((t * 40) % 40)} r={5} fill={c ?? "#4fd07a"} />
          <rect x={-22} y={-182} width={44} height={16} rx={4} {...s("#b98a5a", 3)} />
        </g>
      );
    case "cup":
    case "mug":
      return (
        <g>
          <path d="M -36 -90 L 36 -90 L 30 0 L -30 0 Z" {...s(c ?? (type === "mug" ? "#ffffff" : "#d8342c"))} />
          {type === "mug" && <path d="M 34 -70 Q 62 -66 56 -40 Q 50 -22 30 -26" {...ln(8)} />}
          <Label x={0} y={-46} text={o.label} size={16} w={60} />
        </g>
      );
    case "plate":
    case "food":
    case "pizza":
    case "cake":
      if (type === "cake")
        return (
          <g>
            <rect x={-80} y={-110} width={160} height={110} rx={10} {...s(c ?? "#f7c6d9")} />
            <path d="M -80 -80 Q -60 -60 -40 -80 Q -20 -60 0 -80 Q 20 -60 40 -80 Q 60 -60 80 -80" {...ln(10, "#ffffff")} />
            <rect x={-4} y={-150} width={8} height={40} fill="#5fb0f0" stroke={INK} strokeWidth={2} />
            <path d="M 0 -170 Q 10 -158 0 -150 Q -10 -158 0 -170 Z" fill="#ffb02e" />
          </g>
        );
      return (
        <g>
          <ellipse cx={0} cy={-12} rx={90} ry={22} {...s("#ffffff")} />
          {type === "pizza" ? (
            <path d="M -70 -20 L 0 -120 L 70 -20 Z" {...s("#f2c230")} />
          ) : type === "food" ? (
            <ellipse cx={0} cy={-36} rx={56} ry={30} {...s(c ?? "#c9673a")} />
          ) : null}
          {type === "pizza" && [[-20, -50], [16, -72], [10, -36]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={11} fill="#d8342c" />)}
        </g>
      );
    case "bucket":
    case "paintcan": {
      const k = c ?? (type === "paintcan" ? "#ff4fa8" : "#9aa3ae");
      return (
        <g>
          <path d="M -60 -130 L 60 -130 L 50 0 L -50 0 Z" {...s(type === "paintcan" ? "#e8eaee" : k)} />
          {type === "paintcan" && <rect x={-58} y={-100} width={116} height={56} fill={k} stroke={INK} strokeWidth={3} />}
          <ellipse cx={0} cy={-130} rx={60} ry={14} {...s(type === "paintcan" ? k : shade(k, -0.2))} />
          <path d="M -58 -128 Q 0 -230 58 -128" {...ln(5)} />
          <Label x={0} y={-72} text={o.label} size={22} w={100} color="#fff" stroke={INK} />
        </g>
      );
    }
    case "hammer":
      return (
        <g>
          <rect x={-8} y={-160} width={16} height={160} rx={6} {...s("#b07a4a")} />
          <path d="M -50 -190 L 40 -190 L 50 -150 L -50 -150 Z" {...s("#8a929e")} />
        </g>
      );
    case "wrench":
      return <path d="M -8 0 L -8 -130 Q -40 -140 -36 -170 L -20 -160 L 0 -176 L 20 -160 L 36 -170 Q 40 -140 8 -130 L 8 0 Z" {...s(c ?? "#a9b1bc")} />;
    case "pencil":
    case "pencil_b07": // B07: same drawing as pencil; HELD size is smaller (0.32)
      return (
        <g transform="rotate(-20)">
          <rect x={-12} y={-200} width={24} height={170} {...s(c ?? "#f2c230")} />
          <path d="M -12 -30 L 0 0 L 12 -30 Z" {...s("#f1d2a8")} />
          <path d="M -4 -10 L 0 0 L 4 -10 Z" fill={INK} />
          <rect x={-12} y={-220} width={24} height={22} rx={4} {...s("#f08aa0")} />
        </g>
      );
    case "magnifier":
      return (
        <g>
          {/* Turned wood handle + metal collar ferrule joining outer bezel cleanly */}
          <line x1={35} y1={-55} x2={76} y2={-2} stroke="#5c3317" strokeWidth={17} strokeLinecap="round" />
          <line x1={35} y1={-55} x2={76} y2={-2} stroke="#925224" strokeWidth={10} strokeLinecap="round" />
          <line x1={33} y1={-57} x2={43} y2={-44} stroke="#cbd5e1" strokeWidth={14} strokeLinecap="butt" />
          {/* Optical lens with metallic ring, reticle & glass sheen */}
          <circle cx={0} cy={-100} r={54} fill="rgba(186,230,253,0.42)" stroke="#334155" strokeWidth={11} />
          <circle cx={0} cy={-100} r={49} fill="none" stroke="#e2e8f0" strokeWidth={3} />
          <circle cx={0} cy={-100} r={22} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={2} strokeDasharray="6 5" />
          <path d="M -28 -124 Q -10 -144 16 -138" {...ln(6, "rgba(255,255,255,0.88)")} />
          <circle cx={20} cy={-74} r={5} fill="rgba(255,255,255,0.72)" />
        </g>
      );
    case "telescope":
      return (
        <g>
          <Leg x={-38} y1={0} y2={-120} w={8} />
          <Leg x={38} y1={0} y2={-120} w={8} />
          <Leg x={0} y1={0} y2={-140} w={8} />
          <g transform="rotate(-28)">
            <rect x={-90} y={-168} width={170} height={30} rx={12} {...s(c ?? "#c9963a")} />
            <rect x={-90} y={-168} width={34} height={30} rx={10} {...s("#8a6a2a")} />
            <path d="M 80 -172 L 108 -184 L 108 -152 L 80 -146 Z" {...s("#8a6a2a")} />
            <circle cx={104} cy={-168} r={10} fill="#7fd0ff" stroke={INK} strokeWidth={3} />
            <rect x={-60} y={-168} width={10} height={30} fill="#8a6a2a" />
            <rect x={-10} y={-168} width={10} height={30} fill="#8a6a2a" />
          </g>
        </g>
      );
    case "mirror":
      return (
        <g>
          <ellipse cx={0} cy={-200} rx={110} ry={160} {...s(c ?? "#c9963a", 6)} />
          <ellipse cx={0} cy={-200} rx={92} ry={142} fill="#cfe9f7" stroke={INK} strokeWidth={4} />
          <path d="M -50 -270 L 30 -320 M -60 -220 L 50 -290" {...ln(10, "rgba(255,255,255,0.75)")} />
          <path d="M -70 -40 L -90 0 M 70 -40 L 90 0" {...ln(10)} />
        </g>
      );
    case "camera":
      return (
        <g transform="translate(0 -60)">
          <rect x={-70} y={-50} width={140} height={100} rx={12} {...s("#2a2d36")} />
          <rect x={-40} y={-66} width={50} height={20} rx={4} {...s("#2a2d36")} />
          <circle cx={0} cy={0} r={36} {...s("#5a606a")} />
          <circle cx={0} cy={0} r={20} fill="#7fd0ff" stroke={INK} strokeWidth={3} />
        </g>
      );
    case "microphone":
      return (
        <g>
          <rect x={-10} y={-120} width={20} height={120} rx={8} {...s("#2a2d36")} />
          <circle cx={0} cy={-140} r={30} {...s("#a9b1bc")} />
          <path d="M -24 -150 L 24 -150 M -26 -136 L 26 -136" {...ln(3)} />
        </g>
      );
    case "megaphone":
      return (
        <g transform="translate(0 -60)">
          <path d="M -40 -20 L 50 -60 L 50 60 L -40 20 Z" {...s(c ?? "#f2c230")} />
          <rect x={-70} y={-24} width={34} height={48} rx={8} {...s("#e8eaee")} />
        </g>
      );
    case "flag":
      return (
        <g>
          <Leg x={0} y1={0} y2={-320} w={8} />
          <path d={`M 4 -316 Q 60 ${-336 + Math.sin(t * 5) * 10} 120 -316 Q 150 -280 120 -236 Q 60 ${-256 + Math.sin(t * 5 + 1) * 10} 4 -236 Z`} {...s(c ?? "#d8342c")} />
          <Label x={62} y={-276} text={o.label} size={28} color="#fff" w={100} />
        </g>
      );
    case "sign":
    case "board": {
      const k = c ?? (type === "board" ? "#2f4a3a" : "#f4ecd0");
      const w = type === "board" ? 380 : 260, h = type === "board" ? 240 : 140;
      // A sign stands on tall posts: its face starts above the head of a bean (about 2.1 m up), so nobody standing in front of it can cover the lettering.
      const base = type === "sign" ? -SIGN_LIFT / (o.scale ?? 1) : -100;
      return (
        <g>
          {type === "sign" && <><Leg x={-80} y1={0} y2={base - 20} w={12} /><Leg x={80} y1={0} y2={base - 20} w={12} /></>}
          {type === "board" && <path d="M -150 0 L -120 -120 M 150 0 L 120 -120" {...ln(12)} />}
          <rect x={-w / 2} y={base - h} width={w} height={h} rx={10} {...s(type === "board" ? "#8a5a32" : shade(k, -0.25), 6)} />
          <rect x={-w / 2 + 12} y={base - h + 12} width={w - 24} height={h - 24} rx={6} fill={k} />
          <Label x={0} y={base - h / 2} text={o.label} size={type === "board" ? 52 : 44} w={w - 50} color={type === "board" ? "#f4f4f2" : INK} weight={900} />
        </g>
      );
    }
    case "arrowsign":
      return (
        <g>
          <Leg x={0} y1={0} y2={-280} w={12} />
          <path d="M -100 -300 L 90 -300 L 130 -260 L 90 -220 L -100 -220 Z" {...s(c ?? "#f2c230")} />
          {/* Sign body spans -100..+130 (center +15); text was centered at 0, so long
              labels (TO THE SQUARE, IRON CAGE) spilled ~3-8px past the left yellow edge
              and vanished against dark backgrounds (G23 stills f566/f936). Center on +15.
              Ported from new3 (G23 fix, verified in stills round 3). */}
          <Label x={15} y={-260} text={o.label} size={34} w={180} />
        </g>
      );
    case "chart": {
      const vals = [0.3, 0.5, 0.45, 0.8, 1];
      return (
        <g>
          <rect x={-170} y={-300} width={340} height={300} rx={10} {...s("#ffffff")} />
          {vals.map((v, i) => (
            <rect key={i} x={-140 + i * 60} y={-30 - v * 220} width={40} height={v * 220} {...s(i === 4 ? c ?? "#2fa84f" : "#9fb6d6", 3)} />
          ))}
          <path d="M -150 -30 L 150 -30" {...ln(5)} />
        </g>
      );
    }
    case "map":
      return (
        <g transform="translate(0 -170)">
          <path d="M -200 -150 L -70 -170 L 70 -150 L 200 -170 L 200 150 L 70 170 L -70 150 L -200 170 Z" {...s("#f4e3b8")} />
          <path d="M -70 -170 L -70 150 M 70 -150 L 70 170" {...ln(3, "#c9b07a")} />
          <path d="M -150 100 Q -60 20 0 40 Q 80 60 140 -100" {...ln(7, "#d8342c")} strokeDasharray="14 12" />
          <path d="M 120 -120 l 40 40 M 160 -120 l -40 40" {...ln(9, "#d8342c")} />
        </g>
      );
    case "globe":
      return (
        <g>
          <path d="M -50 0 L 50 0 M 0 0 L 0 -40" {...ln(10)} />
          <circle cx={0} cy={-140} r={100} {...s("#4fa8e8")} />
          <path d="M -60 -200 Q -20 -180 -40 -140 Q -70 -110 -40 -80 M 30 -220 Q 70 -170 40 -130 Q 20 -100 60 -70" fill="#5fbf5a" stroke={INK} strokeWidth={4} />
        </g>
      );
    case "rocket":
      return (
        <g>
          <path d="M 0 -380 Q 70 -300 60 -80 L -60 -80 Q -70 -300 0 -380 Z" {...s(c ?? "#e8eaee")} />
          <circle cx={0} cy={-240} r={30} fill="#7fd0ff" stroke={INK} strokeWidth={5} />
          <path d="M -60 -150 L -110 -40 L -60 -80 Z M 60 -150 L 110 -40 L 60 -80 Z" {...s("#d8342c")} />
          <path d={`M -36 -80 Q 0 ${10 + Math.sin(t * 30) * 14} 36 -80 Z`} fill="#ffb02e" />
        </g>
      );
    case "car":
    case "truck": {
      const k = c ?? (type === "car" ? "#d8342c" : "#2a6fd6");
      const L = type === "truck" ? 360 : 300;
      const sp = t * 30;
      return (
        <g>
          <path d={`M ${-L / 2} -40 L ${-L / 2} -110 L ${-L / 2 + 70} -116 L ${-L / 2 + 110} -180 L ${type === "truck" ? -L / 2 + 190 : L / 2 - 70} -180 L ${type === "truck" ? -L / 2 + 210 : L / 2 - 40} -116 L ${L / 2} -110 L ${L / 2} -40 Z`} {...s(k)} />
          {type === "truck" && <rect x={-L / 2 + 200} y={-220} width={L / 2 - 20} height={180} {...s(shade(k, 0.2))} />}
          <path d={`M ${-L / 2 + 84} -120 L ${-L / 2 + 116} -168 L ${-L / 2 + 170} -168 L ${-L / 2 + 170} -120 Z`} fill="#bfe6ff" stroke={INK} strokeWidth={4} />
          {[-L / 2 + 70, L / 2 - 70].map((x, i) => (
            <g key={i} transform={`translate(${x} -40) rotate(${sp * 20})`}>
              <circle r={40} {...s("#2a2d36")} />
              <circle r={16} fill="#a9b1bc" />
              <line x1={-16} y1={0} x2={16} y2={0} {...ln(4)} />
            </g>
          ))}
          <Label x={type === "truck" ? -L / 2 + 200 + L / 4 - 10 : 0} y={type === "truck" ? -130 : -76} text={o.label} size={30} color="#fff" stroke={INK} w={150} />
        </g>
      );
    }
    case "bike":
      return (
        <g>
          <circle cx={-70} cy={-50} r={48} fill="none" stroke={INK} strokeWidth={8} />
          <circle cx={70} cy={-50} r={48} fill="none" stroke={INK} strokeWidth={8} />
          <path d="M -70 -50 L -20 -130 L 50 -130 L 70 -50 M -20 -130 L 0 -50 L 50 -130 M 0 -50 L -70 -50" {...ln(8, c ?? "#d8342c")} />
          <path d="M 40 -150 L 60 -150 M -36 -146 L -6 -146" {...ln(8)} />
        </g>
      );
    case "train":
      return (
        <g>
          <rect x={-260} y={-230} width={360} height={190} rx={10} {...s(c ?? "#2f6a3a")} />
          <rect x={100} y={-180} width={160} height={140} rx={8} {...s(shade(c ?? "#2f6a3a", -0.15))} />
          <rect x={150} y={-260} width={50} height={80} {...s("#2a2d36")} />
          {[-220, -120, -20].map((x) => <rect key={x} x={x} y={-200} width={70} height={60} rx={4} fill="#ffe7a0" stroke={INK} strokeWidth={4} />)}
          {[-200, -60, 80, 210].map((x, i) => (
            <g key={i} transform={`translate(${x} -40) rotate(${t * 400})`}><circle r={40} {...s("#2a2d36")} /><line x1={-30} y1={0} x2={30} y2={0} {...ln(5, "#a9b1bc")} /></g>
          ))}
        </g>
      );
    case "ship":
    case "boat": {
      const big = type === "ship";
      const k = c ?? (big ? "#8a4a2a" : "#c9673a");
      return (
        <g transform={`rotate(${Math.sin(t * 1.5) * 2})`}>
          <path d={big ? "M -300 -140 L 300 -140 L 240 0 L -240 0 Z" : "M -150 -70 L 150 -70 L 110 0 L -110 0 Z"} {...s(k)} />
          <path d={big ? "M -290 -110 L 290 -110" : "M -140 -50 L 140 -50"} {...ln(10, "#f4ecd0")} />
          {big && (
            <>
              <Leg x={-60} y1={-140} y2={-560} w={14} />
              <Leg x={120} y1={-140} y2={-480} w={12} />
              <path d={`M -56 -540 Q ${60 + Math.sin(t * 3) * 8} -440 -56 -300 Z`} {...s("#f4ecd0")} />
              <path d={`M 124 -460 Q ${210 + Math.sin(t * 3) * 8} -380 124 -260 Z`} {...s("#f4ecd0")} />
              <path d="M -60 -560 L -10 -580 L -60 -600 Z" {...s(o.label ? "#1d1d24" : "#d8342c", 3)} />
            </>
          )}
          {!big && <><Leg x={0} y1={-70} y2={-260} w={8} /><path d="M 4 -250 L 110 -90 L 4 -90 Z" {...s("#f4ecd0")} /></>}
        </g>
      );
    }
    case "rotor": {
      // Flettner rotor: tall steel cylinder, side view. A red paint stripe
      // travels across the face as the surface turns (front bright, back faint),
      // so the spin reads in a still and in motion. End plates top + base.
      const k = c ?? "#d8dce2";
      const R = 55;
      const H = 420;
      const w = t * 3.0;
      const stripes = [0, Math.PI].map((ph) => {
        const co = Math.cos(w + ph);
        return { x: Math.sin(w + ph) * R * 0.8, ww: 10 + 20 * Math.abs(co), op: co > 0 ? 0.95 : 0.15 };
      });
      return (
        <g>
          <ellipse cx={0} cy={-H} rx={R + 14} ry={12} {...s(shade(k, -0.15))} />
          <rect x={-R} y={-H} width={R * 2} height={H} rx={10} {...s(k)} />
          <rect x={R - 16} y={-H + 4} width={12} height={H - 8} fill="rgba(0,0,0,0.18)" />
          <rect x={-R + 4} y={-H + 4} width={10} height={H - 8} fill="rgba(255,255,255,0.35)" />
          <rect x={-R} y={-H} width={R * 2} height={18} fill={shade(k, -0.25)} />
          {stripes.map((st, i) => (
            <rect key={i} x={st.x - st.ww / 2} y={-H + 14} width={st.ww} height={H - 28} fill="#d8342c" opacity={st.op} />
          ))}
          <rect x={-R - 6} y={-14} width={R * 2 + 12} height={14} {...s("#5a606a")} />
          <Label x={0} y={-H / 2} text={o.label} size={30} color="#fff" stroke={INK} w={90} />
        </g>
      );
    }
    case "rotorship": {
      // The Buckau: hull + deck + TWO spinning Flettner rotors, no sails at all.
      // Rotor stripes travel across each cylinder face (front bright, back faint).
      const k = c ?? "#8a4a2a";
      const w = t * 3.0;
      const mini = (cx: number, ph: number) => {
        const R = 34;
        const top = -440;
        const bot = -140;
        const stripes = [0, Math.PI].map((p) => {
          const co = Math.cos(w + ph + p);
          return { x: cx + Math.sin(w + ph + p) * R * 0.8, ww: 8 + 14 * Math.abs(co), op: co > 0 ? 0.95 : 0.15 };
        });
        return (
          <g key={cx}>
            <ellipse cx={cx} cy={top} rx={R + 12} ry={10} {...s("#c8ccd4")} />
            <rect x={cx - R} y={top} width={R * 2} height={bot - top} rx={8} {...s("#d8dce2")} />
            <rect x={cx + R - 12} y={top + 4} width={9} height={bot - top - 8} fill="rgba(0,0,0,0.18)" />
            <rect x={cx - R + 3} y={top + 4} width={8} height={bot - top - 8} fill="rgba(255,255,255,0.35)" />
            {stripes.map((st, i) => (
              <rect key={i} x={st.x - st.ww / 2} y={top + 12} width={st.ww} height={bot - top - 24} fill="#d8342c" opacity={st.op} />
            ))}
          </g>
        );
      };
      return (
        <g transform={`rotate(${Math.sin(t * 1.5) * 2})`}>
          <path d="M -300 -140 L 300 -140 L 240 0 L -240 0 Z" {...s(k)} />
          <path d="M -290 -110 L 290 -110" {...ln(10, "#f4ecd0")} />
          <Label x={0} y={-70} text={o.label ?? "BUCKAU"} size={34} color="#fff" stroke={INK} w={200} />
          <rect x={180} y={-200} width={80} height={60} rx={6} {...s("#f4ecd0")} />
          <rect x={192} y={-188} width={26} height={22} rx={3} fill="#7fd0ff" stroke={INK} strokeWidth={3} />
          <rect x={224} y={-188} width={26} height={22} rx={3} fill="#7fd0ff" stroke={INK} strokeWidth={3} />
          <Leg x={-260} y1={-140} y2={-260} w={8} />
          <path d="M -260 -260 L -210 -246 L -260 -232 Z" {...s("#d8342c", 3)} />
          {mini(-110, 0)}
          {mini(110, 1.2)}
        </g>
      );
    }
    case "plane":
      return (
        <g transform="translate(0 -100)">
          <path d="M -200 0 Q -200 -40 -140 -40 L 160 -40 Q 220 -30 220 0 Q 200 30 160 30 L -140 30 Q -200 30 -200 0 Z" {...s(c ?? "#e8eaee")} />
          <path d="M -20 -10 L -100 -120 L -50 -120 L 60 -10 Z M -20 20 L -100 110 L -50 110 L 60 20 Z" {...s(shade(c ?? "#e8eaee", -0.12))} />
          <path d="M -190 -10 L -230 -90 L -170 -90 L -140 -30 Z" {...s("#d8342c")} />
          {[-80, -40, 0, 40, 80].map((x) => <circle key={x} cx={x} cy={-12} r={9} fill="#7fd0ff" stroke={INK} strokeWidth={3} />)}
        </g>
      );
    case "balloon":
      return (
        <g>
          <path d={`M 0 0 Q 20 -60 ${Math.sin(t * 2) * 10} -140`} {...ln(3)} />
          <ellipse cx={Math.sin(t * 2) * 10} cy={-210} rx={56} ry={70} {...s(c ?? "#e3342c")} />
          <ellipse cx={Math.sin(t * 2) * 10 - 20} cy={-236} rx={12} ry={18} fill="rgba(255,255,255,0.5)" />
        </g>
      );
    case "bomb":
      return (
        <g>
          <circle cx={0} cy={-80} r={80} {...s("#2a2d36")} />
          <rect x={30} y={-180} width={40} height={30} rx={4} transform="rotate(30 50 -165)" {...s("#5a606a")} />
          <path d="M 64 -180 Q 90 -220 120 -210" {...ln(5)} />
          <circle cx={122} cy={-212} r={10 + Math.sin(t * 30) * 4} fill="#ffb02e" />
          <circle cx={-30} cy={-110} r={16} fill="rgba(255,255,255,0.3)" />
        </g>
      );
    case "dynamite":
      return (
        <g>
          {[-34, 0, 34].map((x) => <rect key={x} x={x - 16} y={-150} width={32} height={150} rx={6} {...s("#d8342c")} />)}
          <path d="M 0 -150 Q 10 -190 40 -196" {...ln(4)} />
          <circle cx={42} cy={-198} r={9 + Math.sin(t * 30) * 4} fill="#ffb02e" />
        </g>
      );
    case "fire":
    case "campfire": {
      const fl = (k: number) => Math.sin(t * 12 + k) * 10;
      return (
        <g>
          {type === "campfire" && <path d="M -80 -10 L 80 -40 M -80 -40 L 80 -10" {...ln(18, "#7a4a2a")} />}
          <path d={`M -70 -20 Q -90 ${-110 + fl(1)} -30 ${-160 + fl(2)} Q -20 -100 0 ${-200 + fl(3)} Q 30 -110 40 ${-150 + fl(4)} Q 90 -90 70 -20 Z`} fill="#ff7a1a" stroke={INK} strokeWidth={4} />
          <path d={`M -40 -20 Q -40 ${-80 + fl(5)} -10 ${-110 + fl(6)} Q 10 -70 20 ${-100 + fl(7)} Q 50 -60 40 -20 Z`} fill="#ffd23a" />
        </g>
      );
    }
    case "tree":
    case "pinetree":
    case "palm":
      return <Tree kind={type} c={c} />;
    case "wheat":
      return (
        <g>
          <path d="M -42 0 Q -38 -130 -52 -250" {...ln(6, "#c9a24a")} />
          <path d="M -20 0 Q -14 -150 -24 -292" {...ln(6, "#c9a24a")} />
          <path d="M 2 0 Q 4 -160 10 -318" {...ln(6, "#c9a24a")} />
          <path d="M 24 0 Q 30 -145 40 -278" {...ln(6, "#c9a24a")} />
          <path d="M 44 0 Q 52 -125 62 -242" {...ln(6, "#c9a24a")} />
          <ellipse cx={-53} cy={-282} rx={12} ry={34} transform="rotate(-8 -53 -282)" {...s("#e8c25a", 3)} />
          <ellipse cx={-24} cy={-324} rx={13} ry={38} transform="rotate(-3 -24 -324)" {...s("#e8c25a", 3)} />
          <ellipse cx={10} cy={-352} rx={14} ry={40} transform="rotate(3 10 -352)" {...s("#f0cd68", 3)} />
          <ellipse cx={41} cy={-310} rx={13} ry={37} transform="rotate(6 41 -310)" {...s("#e8c25a", 3)} />
          <ellipse cx={63} cy={-272} rx={12} ry={34} transform="rotate(10 63 -272)" {...s("#dcb44e", 3)} />
          <path d="M -53 -314 L -63 -342 M -53 -314 L -44 -340" {...ln(2.5, "#d8b45a")} />
          <path d="M -24 -360 L -34 -388 M -24 -360 L -14 -386" {...ln(2.5, "#d8b45a")} />
          <path d="M 10 -390 L 2 -420 M 10 -390 L 20 -418" {...ln(2.5, "#d8b45a")} />
          <path d="M 41 -345 L 33 -373 M 41 -345 L 51 -371" {...ln(2.5, "#d8b45a")} />
          <path d="M 63 -304 L 55 -332 M 63 -304 L 73 -330" {...ln(2.5, "#d8b45a")} />
          <path d="M -38 -128 Q 8 -104 54 -118" {...ln(9, "#a53a2c")} />
          <path d="M 8 -118 L -4 -70 M 8 -118 L 26 -64" {...ln(7, "#a53a2c")} />
        </g>
      );
    case "cactus":
      return (
        <g {...s(c ?? "#4f9a4a")}>
          <rect x={-26} y={-260} width={52} height={260} rx={26} />
          <path d="M -26 -120 L -70 -120 Q -84 -120 -84 -140 L -84 -200 Q -84 -214 -70 -214 Q -56 -214 -56 -200 L -56 -150 L -26 -150 Z" />
          <path d="M 26 -150 L 70 -150 Q 84 -150 84 -170 L 84 -220 Q 84 -234 70 -234 Q 56 -234 56 -220 L 56 -180 L 26 -180 Z" />
        </g>
      );
    case "rock":
    case "moonrock":
      return <path d="M -100 0 Q -110 -60 -60 -90 Q -10 -130 50 -100 Q 110 -70 100 0 Z" {...s(c ?? (type === "moonrock" ? "#b8b8c0" : "#8a8f96"))} />;
    case "house": {
      const k = c ?? "#e8c48a";
      return (
        <g>
          <rect x={-150} y={-220} width={300} height={220} {...s(k)} />
          <path d="M -180 -210 L 0 -360 L 180 -210 Z" {...s("#b8473a")} />
          <rect x={-40} y={-120} width={80} height={120} {...s("#8a5a32")} />
          <rect x={-120} y={-170} width={60} height={60} fill="#ffe7a0" stroke={INK} strokeWidth={4} />
          <rect x={60} y={-170} width={60} height={60} fill="#ffe7a0" stroke={INK} strokeWidth={4} />
        </g>
      );
    }
    case "building":
    case "tower": {
      const k = c ?? "#9fb0c8";
      const h = type === "tower" ? 900 : 600;
      const w = type === "tower" ? 200 : 300;
      return (
        <g>
          <rect x={-w / 2} y={-h} width={w} height={h} {...s(k)} />
          {Array.from({ length: Math.floor(h / 90) }).map((_, r) =>
            Array.from({ length: Math.floor(w / 70) }).map((__, cI) => (
              <rect key={`${r}-${cI}`} x={-w / 2 + 22 + cI * 70} y={-h + 30 + r * 90} width={40} height={54} fill={hashStr(o.seed + "w" + r + cI) > 0.6 ? "#ffe7a0" : "#5a7090"} stroke={INK} strokeWidth={3} />
            )),
          )}
          <Label x={0} y={-h + 20} text={o.label} size={30} color="#fff" stroke={INK} w={w - 20} />
        </g>
      );
    }
    case "fence":
      return (
        <g>
          {Array.from({ length: 6 }).map((_, i) => <path key={i} d={`M ${-250 + i * 100} 0 L ${-250 + i * 100} -150 L ${-235 + i * 100} -170 L ${-220 + i * 100} -150 L ${-220 + i * 100} 0 Z`} {...s(c ?? "#f4f0e4")} />)}
          <rect x={-270} y={-120} width={540} height={18} {...s(c ?? "#f4f0e4")} />
          <rect x={-270} y={-60} width={540} height={18} {...s(c ?? "#f4f0e4")} />
        </g>
      );
    case "ladder":
      return (
        <g>
          <path d="M -50 0 L -36 -460 M 50 0 L 36 -460" {...ln(14, c ?? "#b98a5a")} />
          {Array.from({ length: 8 }).map((_, i) => <line key={i} x1={-46 + i * 1.5} y1={-30 - i * 56} x2={46 - i * 1.5} y2={-30 - i * 56} {...ln(10, c ?? "#b98a5a")} />)}
        </g>
      );
    case "rope":
      return <path d={`M 0 -500 Q ${20 + Math.sin(t * 2) * 20} -250 0 0`} {...ln(10, c ?? "#c9a46a")} strokeDasharray="14 4" />;
    case "chain":
      return <g>{Array.from({ length: 10 }).map((_, i) => <ellipse key={i} cx={0} cy={-20 - i * 34} rx={i % 2 ? 6 : 14} ry={20} fill="none" stroke={c ?? "#8a929e"} strokeWidth={8} />)}</g>;
    case "cage":
    case "bars":
      return (
        <g>
          {type === "cage" && <path d="M -140 -360 Q 0 -440 140 -360" {...ln(12)} />}
          {Array.from({ length: 8 }).map((_, i) => <line key={i} x1={-140 + i * 40} y1={type === "cage" ? -360 + Math.sin((i / 7) * Math.PI) * -40 : -400} x2={-140 + i * 40} y2={0} {...ln(10, c ?? "#5a606a")} />)}
          <rect x={-150} y={-12} width={300} height={16} {...s(c ?? "#5a606a")} />
          {type === "bars" && <rect x={-150} y={-410} width={300} height={16} {...s(c ?? "#5a606a")} />}
        </g>
      );
    case "glasscase":
      return (
        <g>
          <path d="M -90 0 L -90 -200 Q -90 -260 0 -260 Q 90 -260 90 -200 L 90 0 Z" fill="rgba(200,235,255,0.25)" stroke={INK} strokeWidth={5} />
          <path d="M -60 -200 L -60 -40 M -40 -230 Q -10 -246 20 -240" {...ln(8, "rgba(255,255,255,0.7)")} />
        </g>
      );
    case "pedestal":
      return (
        <g>
          <rect x={-90} y={-30} width={180} height={30} {...s(c ?? "#c9ced6")} />
          <rect x={-60} y={-190} width={120} height={160} {...s(c ?? "#dfe3e8")} />
          <rect x={-80} y={-210} width={160} height={24} {...s(c ?? "#c9ced6")} />
          <Label x={0} y={-110} text={o.label} size={24} w={110} />
        </g>
      );
    case "statue":
      return (
        <g>
          <rect x={-100} y={-120} width={200} height={120} {...s("#8a8f96")} />
          <g transform="translate(0 -120) scale(0.95)" fill={c ?? "#b8864a"}>
            <rect x={-40} y={-260} width={80} height={150} rx={40} {...s(c ?? "#b8864a")} />
            <circle cx={0} cy={-310} r={56} {...s(c ?? "#b8864a")} />
            <path d="M -30 -110 L -30 0 M 30 -110 L 30 0 M 40 -230 L 90 -320" {...ln(12)} />
          </g>
          <Label x={0} y={-60} text={o.label} size={22} color="#f4f4f2" w={180} />
        </g>
      );
    case "gun":
      return (
        <g transform="translate(0 -40)">
          <path d="M -40 -20 L 70 -20 L 70 0 L 0 0 L -10 40 L -40 40 Z" {...s(c ?? "#6a6f78")} />
          <circle cx={-6} cy={-6} r={10} fill="#4a4f58" stroke={INK} strokeWidth={3} />
        </g>
      );
    case "machinegun":
      return (
        <g transform="translate(0 -60)">
          <path d="M -150 18 L -110 -22 L -72 -14 L -80 30 L -126 40 Z" {...s("#7a5230")} />
          <rect x={-84} y={-36} width={144} height={50} rx={8} {...s(c ?? "#5f666f")} />
          <rect x={-80} y={-27} width={116} height={8} rx={4} fill={shade(c ?? "#5f666f", 0.22)} />
          <circle cx={-16} cy={-58} r={38} {...s("#3f454d")} />
          <circle cx={-16} cy={-58} r={22} fill="none" stroke="#9aa1aa" strokeWidth={4} />
          <rect x={58} y={-28} width={160} height={18} rx={7} {...s("#33383f")} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={82 + i * 18} y={-32} width={7} height={26} rx={3} fill="#4a5058" />)}
          <rect x={-26} y={8} width={22} height={54} rx={7} {...s("#4a3a2a")} />
          <path d="M 122 -10 L 96 62 M 122 -10 L 154 62" {...ln(7, "#33383f")} />
        </g>
      );
    case "sword":
      return (
        <g>
          <path d="M -10 -60 L -10 -300 L 0 -330 L 10 -300 L 10 -60 Z" {...s("#d6dbe3")} />
          <rect x={-46} y={-66} width={92} height={16} rx={6} {...s("#f2c230")} />
          <rect x={-8} y={-50} width={16} height={50} rx={4} {...s("#7a4a2a")} />
        </g>
      );
    case "shield":
      return <path d="M -80 -200 L 80 -200 L 80 -100 Q 80 -30 0 0 Q -80 -30 -80 -100 Z" {...s(c ?? "#2a6fd6")} />;
    case "skull":
      return (
        <g transform="translate(0 -70)">
          <path d="M -60 0 Q -70 -70 0 -70 Q 70 -70 60 0 L 40 10 L 40 40 L -40 40 L -40 10 Z" {...s("#f4f0e4")} />
          <circle cx={-24} cy={-10} r={16} fill={INK} /><circle cx={24} cy={-10} r={16} fill={INK} />
        </g>
      );
    case "heart":
      return <path d="M 0 0 C -120 -70 -90 -170 -40 -170 C -16 -170 0 -150 0 -130 C 0 -150 16 -170 40 -170 C 90 -170 120 -70 0 0 Z" {...s(c ?? "#e3342c")} />;
    case "star":
      return <Star x={0} y={-90} r={90} fill={c ?? "#f2c230"} />;
    case "dice":
      return (
        <g>
          <rect x={-60} y={-120} width={120} height={120} rx={18} {...s(c ?? "#ffffff")} />
          {[[-30, -90], [30, -30], [0, -60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={11} fill={INK} />)}
        </g>
      );
    case "cards":
      return (
        <g>
          {[-20, 0, 20].map((r, i) => (
            <g key={i} transform={`rotate(${r} 0 0)`}>
              <rect x={-50} y={-160} width={100} height={140} rx={8} {...s("#ffffff", 4)} />
              <Label x={0} y={-90} text={["A", "K", "Q"][i]} size={44} color={i === 1 ? "#d8342c" : INK} />
            </g>
          ))}
        </g>
      );
    case "playcard": {
      // A single playing card, face up (label on a light or colored face) or face
      // down (dark back, diamond pattern, no label). color = face color.
      const face = c ?? "#ffffff";
      const dark = face !== "#ffffff";
      const tc = dark ? "#ffffff" : INK;
      return (
        <g transform="translate(0 -85)">
          <rect x={-60} y={-85} width={120} height={170} rx={10} {...s(face, 4)} />
          <rect x={-50} y={-75} width={100} height={150} rx={6} fill="none" stroke={tc} strokeWidth={2} opacity={0.45} />
          {dark && (
            <g opacity={0.55} stroke={tc} strokeWidth={3} fill="none">
              <path d="M 0 -58 L 18 -35 L 0 -12 L -18 -35 Z" />
              <path d="M 0 -8 L 18 15 L 0 38 L -18 15 Z" />
            </g>
          )}
          <Label x={0} y={0} text={o.label ?? ""} size={30} w={100} color={tc} />
        </g>
      );
    }
    case "syringe":
      return (
        <g transform="rotate(-30)">
          <rect x={-18} y={-180} width={36} height={130} rx={4} {...s("rgba(220,240,255,0.9)")} />
          <rect x={-16} y={-120} width={32} height={68} fill={c ?? "#4fd07a"} />
          <path d="M 0 -50 L 0 0 M -30 -186 L 30 -186 M 0 -186 L 0 -230 M -20 -230 L 20 -230" {...ln(6)} />
        </g>
      );
    case "pill":
      return (
        <g transform="rotate(-30) translate(0 -40)">
          <rect x={-60} y={-26} width={120} height={52} rx={26} {...s("#ffffff")} />
          <path d="M 0 -26 L 34 -26 Q 60 -26 60 0 Q 60 26 34 26 L 0 26 Z" {...s(c ?? "#e3342c")} />
        </g>
      );
    case "atom":
      return (
        <g transform={`translate(0 -130) rotate(${t * 40})`}>
          {[0, 60, 120].map((a) => <ellipse key={a} rx={120} ry={40} transform={`rotate(${a})`} fill="none" stroke={c ?? "#4fb3e8"} strokeWidth={8} />)}
          <circle r={22} {...s("#e3342c")} />
        </g>
      );
    case "magnet":
      return (
        <g transform="translate(0 -20)">
          <path d="M -80 0 L -80 -100 Q -80 -190 0 -190 Q 80 -190 80 -100 L 80 0 L 40 0 L 40 -100 Q 40 -150 0 -150 Q -40 -150 -40 -100 L -40 0 Z" {...s(c ?? "#e3342c")} />
          <rect x={-80} y={-30} width={40} height={30} fill="#d6dbe3" stroke={INK} strokeWidth={4} />
          <rect x={40} y={-30} width={40} height={30} fill="#d6dbe3" stroke={INK} strokeWidth={4} />
        </g>
      );
    case "battery":
      return (
        <g>
          <rect x={-50} y={-180} width={100} height={180} rx={10} {...s("#2a2d36")} />
          <rect x={-20} y={-196} width={40} height={18} rx={4} {...s("#a9b1bc")} />
          <rect x={-38} y={-80} width={76} height={68} rx={4} fill={c ?? "#4fd07a"} />
        </g>
      );
    case "satellite":
      return (
        <g transform={`translate(0 -100) rotate(${Math.sin(t) * 6})`}>
          <rect x={-40} y={-40} width={80} height={80} rx={6} {...s("#d6dbe3")} />
          <rect x={-190} y={-26} width={130} height={52} {...s("#2a5bb8")} />
          <rect x={60} y={-26} width={130} height={52} {...s("#2a5bb8")} />
        </g>
      );
    case "ufo":
      return (
        <g transform={`translate(0 ${-120 + Math.sin(t * 3) * 10})`}>
          <ellipse cx={0} cy={-40} rx={70} ry={56} fill="rgba(170,230,255,0.7)" stroke={INK} strokeWidth={5} />
          <ellipse cx={0} cy={0} rx={170} ry={44} {...s(c ?? "#a9b1bc")} />
          {[-110, -50, 10, 70, 130].map((x, i) => <circle key={x} cx={x - 10} cy={6} r={9} fill={Math.floor(t * 6 + i) % 2 ? "#ffe76a" : "#ff5a5a"} />)}
        </g>
      );
    case "piggybank":
      return (
        <g>
          <Leg x={-50} y1={-40} y2={0} w={18} /><Leg x={50} y1={-40} y2={0} w={18} />
          <ellipse cx={0} cy={-100} rx={110} ry={80} {...s(c ?? "#f79ab4")} />
          <ellipse cx={110} cy={-100} rx={20} ry={26} {...s(shade(c ?? "#f79ab4", -0.08))} />
          <path d="M 40 -170 L 60 -210 L 80 -164 Z" {...s(c ?? "#f79ab4")} />
          <circle cx={70} cy={-120} r={7} fill={INK} />
          <rect x={-30} y={-180} width={50} height={8} rx={4} fill={INK} />
          <ellipse cx={-40} cy={-130} rx={30} ry={14} fill="rgba(255,255,255,0.45)" />
        </g>
      );
    case "safe":
    case "vault": {
      const big = type === "vault";
      const S2 = big ? 1.8 : 1;
      return (
        <g transform={`scale(${S2})`}>
          <rect x={-100} y={-200} width={200} height={200} rx={12} {...s(c ?? "#6a7480")} />
          <circle cx={0} cy={-100} r={58} {...s("#a9b1bc")} />
          <g transform={`translate(0 -100) rotate(${t * 30})`}>
            {[0, 60, 120].map((a) => <line key={a} x1={-44} y1={0} x2={44} y2={0} transform={`rotate(${a})`} {...ln(8)} />)}
            <circle r={14} {...s("#6a7480", 4)} />
          </g>
        </g>
      );
    }
    case "wheel":
      return (
        <g transform={`translate(0 -76) rotate(${t * 160})`}>
          <circle r={72} {...s("#252832")} />
          <circle r={46} {...s(c ?? "#c5cdd8", 4)} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <line key={a} x1={0} y1={0} x2={Math.cos((a * Math.PI) / 180) * 42} y2={Math.sin((a * Math.PI) / 180) * 42} {...ln(7, "#4d5564")} />
          ))}
          <circle r={15} {...s("#4a5262", 4)} />
        </g>
      );
    case "steeringwheel": {
      // v8 FIX: Modern grounded vehicle dashboard + glowing instrument cluster + realistic 3-spoke steering wheel
      // (NEVER a giant 300px spinning wooden pirate wagon wheel sticking onto the stickman!)
      const steerTurn = Math.sin(t * 2.4) * 11;
      return (
        <g>
          {/* Grounded sleek dashboard console pillar */}
          <path d="M -44 0 L -32 -148 L 32 -148 L 44 0 Z" {...s("#49556a")} />
          <path d="M -30 -144 L -24 -8 L -8 -8 L -14 -144 Z" fill="rgba(255,255,255,0.09)" />
          {/* Beveled dashboard top hood */}
          <rect x={-62} y={-168} width={124} height={28} rx={10} {...s("#62728a")} />
          <path d="M -52 -164 L 52 -164" {...ln(4, "#9fb0c8")} />
          {/* Glowing backlit digital speedometer / instrument cluster */}
          <rect x={-42} y={-161} width={84} height={15} rx={5} fill="#0e1c2e" stroke={INK} strokeWidth={2.5} />
          <circle cx={-22} cy={-153.5} r={4.5} fill="#4ef2ff" />
          <circle cx={0} cy={-153.5} r={4.5} fill="#52f5a8" />
          <circle cx={22} cy={-153.5} r={4.5} fill="#ffd858" />
          {/* Brushed metallic steering column reaching slightly toward driver */}
          <path d="M -4 -154 L -22 -192" {...ln(15, "#8b9bb4")} />
          <path d="M -6 -156 L -22 -190" {...ln(5, "#c5d2e4")} />
          {/* Crisp modern 3-spoke steering wheel (gentle +-11 deg turn, high contrast at night) */}
          <g transform={`translate(-24 -198) rotate(${steerTurn})`}>
            <ellipse cx={0} cy={0} rx={62} ry={44} fill="none" stroke={INK} strokeWidth={18} />
            <ellipse cx={0} cy={0} rx={62} ry={44} fill="none" stroke={c ?? "#59677e"} strokeWidth={10} />
            <path d="M -42 -28 A 56 38 0 0 1 42 -28" fill="none" stroke="#b9c8dc" strokeWidth={3.5} strokeLinecap="round" />
            <line x1={-54} y1={2} x2={54} y2={2} {...ln(10, "#75859e")} />
            <line x1={0} y1={2} x2={0} y2={38} {...ln(10, "#75859e")} />
            <ellipse cx={0} cy={2} rx={17} ry={13} {...s("#364154", 4)} />
            <circle cx={0} cy={2} r={4.5} fill="#cbd6e6" />
          </g>
        </g>
      );
    }
    case "gear":
      return (
        <g transform={`translate(0 -120) rotate(${t * 40})`}>
          {Array.from({ length: 10 }).map((_, i) => <rect key={i} x={-16} y={-122} width={32} height={40} transform={`rotate(${i * 36})`} {...s(c ?? "#a9b1bc", 4)} />)}
          <circle r={96} {...s(c ?? "#a9b1bc")} />
          <circle r={30} fill="#5a606a" stroke={INK} strokeWidth={4} />
        </g>
      );
    case "pipe":
      return (
        <g>
          <rect x={-40} y={-500} width={80} height={500} {...s(c ?? "#8a929e")} />
          {[-480, -250, -30].map((y) => <rect key={y} x={-54} y={y} width={108} height={30} rx={4} {...s(shade(c ?? "#8a929e", -0.1))} />)}
        </g>
      );
    case "rail":
      return (
        <g>
          {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={-260 + i * 100} y={-24} width={50} height={24} {...s("#7a4a2a", 3)} />)}
          <rect x={-300} y={-40} width={600} height={14} {...s(c ?? "#9aa3ae", 3)} />
        </g>
      );
    case "bench":
      return (
        <g>
          <Leg x={-150} y1={-80} y2={0} w={12} /><Leg x={150} y1={-80} y2={0} w={12} />
          <rect x={-180} y={-96} width={360} height={22} rx={6} {...s(c ?? "#a9b1bc")} />
        </g>
      );
    case "mat":
    case "rug":
      return <ellipse cx={0} cy={-6} rx={200} ry={40} {...s(c ?? "#c9673a")} />;
    case "tent":
      return (
        <g>
          <path d="M -180 0 L 0 -260 L 180 0 Z" {...s(c ?? "#e8a23a")} />
          <path d="M -40 0 L 0 -150 L 40 0 Z" fill={INK} />
        </g>
      );
    case "anchor":
      return (
        <g {...ln(14, c ?? "#5a606a")}>
          <circle cx={0} cy={-260} r={24} />
          <path d="M 0 -236 L 0 -30 M -50 -190 L 50 -190 M -110 -100 Q -90 -10 0 -20 Q 90 -10 110 -100" />
        </g>
      );
    case "cannon":
      return (
        <g>
          <path d="M -120 -140 L 100 -190 L 112 -130 L -100 -90 Z" {...s(c ?? "#3a3f4a")} />
          <circle cx={-30} cy={-50} r={50} {...s("#8a5a32")} />
          <circle cx={-30} cy={-50} r={14} fill={INK} />
        </g>
      );
    case "horse":
    case "dog":
    case "cat":
    case "cow":
    case "pig":
    case "rat":
      return <Animal kind={type} c={c ?? { horse: "#a0643a", dog: "#d9a066", cat: "#f0a040", cow: "#ffffff", pig: "#f7a8c0", rat: "#a9a9b4" }[type]} t={t} />;
    case "bird":
      return (
        <g transform={`translate(0 -40)`}>
          <ellipse cx={0} cy={0} rx={40} ry={30} {...s(c ?? "#4fb3e8")} />
          <circle cx={30} cy={-24} r={20} {...s(c ?? "#4fb3e8")} />
          <path d="M 48 -26 L 70 -20 L 48 -14 Z" {...s("#f2c230", 3)} />
          <circle cx={34} cy={-28} r={4} fill={INK} />
          <path d={`M -10 -10 Q -30 ${-50 + Math.sin(t * 20) * 20} -50 -20`} {...s(shade(c ?? "#4fb3e8", -0.15), 4)} />
        </g>
      );
    case "fish":
      return (
        <g transform={`translate(0 -50) rotate(${Math.sin(t * 6) * 8})`}>
          <ellipse cx={0} cy={0} rx={70} ry={40} {...s(c ?? "#ff8a2a")} />
          <path d="M -60 0 L -110 -40 L -110 40 Z" {...s(c ?? "#ff8a2a")} />
          <circle cx={36} cy={-8} r={7} fill={INK} />
        </g>
      );
    case "monalisa":
      return (
        <g>
          <rect x={-55} y={-160} width={110} height={160} rx={8} {...s(c ?? "#d4af37", 5)} />
          <rect x={-46} y={-151} width={92} height={142} rx={4} fill="#8a7020" stroke={INK} strokeWidth={3} />
          <rect x={-40} y={-145} width={80} height={130} fill="#1d241c" />
          <path d="M -40 -65 Q -20 -95 0 -85 Q 20 -75 40 -90 L 40 -15 L -40 -15 Z" fill="#3a4a35" />
          <path d="M -32 -15 Q -26 -85 0 -90 Q 26 -85 32 -15 Z" {...s("#2b3325", 3.5)} />
          <path d="M -16 -88 Q 0 -70 16 -88" fill="#e8cbb0" stroke={INK} strokeWidth={3} />
          <ellipse cx={0} cy={-102} rx={18} ry={22} {...s("#ebd0b5", 3)} />
          <path d="M -22 -114 Q 0 -130 22 -114 Q 24 -90 20 -60 Q 15 -78 12 -92 Q -12 -92 -15 -78 Q -20 -90 -22 -114 Z" fill="#181310" stroke={INK} strokeWidth={3} />
          <path d="M -20 -118 Q 0 -126 20 -118" fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={4} />
          <circle cx={-6} cy={-106} r={2.5} fill={INK} />
          <circle cx={6} cy={-106} r={2.5} fill={INK} />
          <path d="M 0 -105 L -1 -98 L 1 -97" fill="none" stroke="#ba9578" strokeWidth={2} strokeLinecap="round" />
          <path d="M -7 -92 Q 0 -89 7 -93" fill="none" stroke="#8a4035" strokeWidth={2.5} strokeLinecap="round" />
          <ellipse cx={0} cy={-30} rx={18} ry={9} {...s("#ebd0b5", 3)} />
        </g>
      );
    case "broom":
      return (
        <g>
          <line x1={0} y1={0} x2={0} y2={-240} stroke={c ?? "#8b5a2b"} strokeWidth={10} strokeLinecap="round" />
          <line x1={0} y1={0} x2={0} y2={-240} stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <path d="M -28 0 L -18 -80 L 18 -80 L 28 0 Z" {...s("#d4ad3b", 4)} />
          <line x1={-12} y1={0} x2={-8} y2={-75} stroke="#a07a1b" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={0} y1={0} x2={0} y2={-75} stroke="#a07a1b" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={12} y1={0} x2={8} y2={-75} stroke="#a07a1b" strokeWidth={2.5} strokeLinecap="round" />
          <rect x={-20} y={-68} width={40} height={12} rx={3} {...s("#b23326", 3)} />
        </g>
      );
    case "knockpole":
      // Long bamboo knock-up pole (E22): shaft rises from the hand (origin at
      // the base) to the upstairs window; joint rings + a rounded tip knob.
      return (
        <g>
          <line x1={0} y1={6} x2={0} y2={-360} stroke={c ?? "#c9a86a"} strokeWidth={10} strokeLinecap="round" />
          <line x1={0} y1={6} x2={0} y2={-360} stroke={INK} strokeWidth={1.5} strokeLinecap="round" opacity={0.35} />
          <rect x={-8} y={-66} width={16} height={9} rx={3} {...s("#8a6a3a", 2)} />
          <rect x={-8} y={-126} width={16} height={9} rx={3} {...s("#8a6a3a", 2)} />
          <rect x={-8} y={-186} width={16} height={9} rx={3} {...s("#8a6a3a", 2)} />
          <rect x={-8} y={-246} width={16} height={9} rx={3} {...s("#8a6a3a", 2)} />
          <rect x={-8} y={-306} width={16} height={9} rx={3} {...s("#8a6a3a", 2)} />
          <circle cx={0} cy={-362} r={11} {...s("#8a6a3a", 3)} />
        </g>
      );
    case "trunk":
      return (
        <g>
          <rect x={-90} y={-110} width={180} height={110} rx={10} {...s(c ?? "#5a3a1f", 4.5)} />
          <line x1={-90} y1={-55} x2={90} y2={-55} stroke={INK} strokeWidth={3} />
          <rect x={-88} y={-108} width={24} height={24} rx={3} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={64} y={-108} width={24} height={24} rx={3} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={-88} y={-26} width={24} height={24} rx={3} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={64} y={-26} width={24} height={24} rx={3} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={-50} y={-110} width={16} height={110} {...s("#3b2210", 3)} />
          <rect x={34} y={-110} width={16} height={110} {...s("#3b2210", 3)} />
          <rect x={-52} y={-62} width={20} height={14} rx={2} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={32} y={-62} width={20} height={14} rx={2} fill="#d4af37" stroke={INK} strokeWidth={2} />
          <rect x={-14} y={-65} width={28} height={22} rx={4} fill="#d4af37" stroke={INK} strokeWidth={3} />
          <circle cx={0} cy={-54} r={3} fill={INK} />
          <path d="M -24 -24 Q 0 -38 24 -24" fill="none" stroke="#2a180b" strokeWidth={6} strokeLinecap="round" />
        </g>
      );
    case "moneybill": {
      // v57 Sleek illustrated cel-art VND banknote bundle (matches v55 toon.ts `cash` — ZERO giant glowing clipart card!)
      return (
        <g transform={`translate(0 -14) rotate(${(Math.sin(t * 2.4) * 2.5).toFixed(1)})`}>
          <g transform="translate(-4 -8) rotate(-8)">
            <rect x={-48} y={-42} width={96} height={46} rx={7} fill="#1f8c50" stroke={INK} strokeWidth={4.2} strokeLinejoin="round" />
          </g>
          <rect x={-48} y={-46} width={96} height={46} rx={7} fill={c ?? "#2db366"} stroke={INK} strokeWidth={4.4} strokeLinejoin="round" />
          <rect x={-40} y={-39} width={80} height={32} rx={4} fill="none" stroke="#186b3c" strokeWidth={2.4} />
          <rect x={-13} y={-47} width={26} height={48} rx={2.5} fill="#f7ebd2" stroke={INK} strokeWidth={3.0} />
          <circle cx={0} cy={-23} r={7} fill="#187842" />
        </g>
      );
    }
    case "walkietalkie": {
      const blink = Math.sin(t * 10) > 0 ? 1 : 0.2;
      return (
        <g>
          <line x1={-16} y1={-130} x2={-16} y2={-205} stroke={INK} strokeWidth={7} strokeLinecap="round" />
          <circle cx={-16} cy={-208} r={6} fill="#ef4444" stroke={INK} strokeWidth={2.5} />
          <rect x={-32} y={-134} width={64} height={130} rx={12} {...s(c ?? "#374151", 4.5)} />
          <rect x={-22} y={-118} width={44} height={36} rx={5} fill="#86efac" stroke={INK} strokeWidth={3} />
          <circle cx={14} cy={-66} r={6} fill="#ef4444" opacity={blink} stroke={INK} strokeWidth={2} />
          <line x1={-18} y1={-46} x2={18} y2={-46} stroke={INK} strokeWidth={4} strokeLinecap="round" />
          <line x1={-18} y1={-32} x2={18} y2={-32} stroke={INK} strokeWidth={4} strokeLinecap="round" />
          <line x1={-18} y1={-18} x2={18} y2={-18} stroke={INK} strokeWidth={4} strokeLinecap="round" />
        </g>
      );
    }
    case "warningnote": {
      const lines = (o.label ?? "ĐỪNG MỞ!").split("\n").map((ln) => ln.trim()).filter(Boolean);
      const fontSize = lines.length >= 2 ? 23 : 28;
      return (
        <g transform={`rotate(${Math.sin(t * 3.0) * 2})`}>
          <rect x={-92} y={-118} width={184} height={116} rx={8} {...s(c ?? "#fff8e6", 4.5)} />
          <rect x={-83} y={-109} width={166} height={98} rx={5} fill="none" stroke="#c89d66" strokeWidth={2.2} strokeDasharray="6 5" />
          <rect x={-32} y={-125} width={64} height={14} rx={3} fill="#e2c896" opacity={0.85} stroke={INK} strokeWidth={2.2} />
          {lines.map((ln, idx) => {
            const cy = lines.length === 1 ? -58 : -78 + idx * 34;
            return (
              <text
                key={idx}
                x={0}
                y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily={FONT}
                fontWeight={900}
                fontSize={fontSize}
                fill="#b91c1c"
                stroke="#fffdf8"
                strokeWidth={4.5}
                paintOrder="stroke fill"
              >
                {ln}
              </text>
            );
          })}
        </g>
      );
    }
    case "flashlight_prop":
      return (
        <g>
          <defs>
            <linearGradient id={`flBeam${Math.round((o.seed ?? 0) * 999)}`} x1="0" y1="0.5" x2="1" y2="0.5">
              <stop offset="0" stopColor="#fef9c3" stopOpacity="0.62" />
              <stop offset="0.45" stopColor="#fde047" stopOpacity="0.34" />
              <stop offset="1" stopColor="#fde047" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            points="52,-68 380,-195 380,105 52,-26"
            fill={`url(#flBeam${Math.round((o.seed ?? 0) * 999)})`}
            opacity={0.86 + 0.10 * Math.sin(t * 14)}
          />
          <polygon
            points="54,-58 290,-115 290,26 54,-36"
            fill="#fef9c3"
            opacity={0.22 + 0.05 * Math.sin(t * 14)}
          />
          <rect x={-52} y={-62} width={84} height={30} rx={8} {...s(c ?? "#334155", 4.5)} />
          <polygon points="30,-66 56,-76 56,-18 30,-28" {...s("#eab308", 4.5)} />
          <ellipse cx={56} cy={-47} rx={7} ry={28} fill="#fef9c3" stroke={INK} strokeWidth={3} />
          <rect x={-12} y={-68} width={18} height={8} rx={3} fill="#ef4444" stroke={INK} strokeWidth={2.5} />
        </g>
      );
  }
  return (
    <g>
      <rect x={-60} y={-120} width={120} height={120} rx={10} {...s(c ?? "#c9ced6")} />
      <Label x={0} y={-60} text={o.label ?? type} size={22} w={110} />
    </g>
  );
};

// how big a prop looks when held in a hand (relative scale) and its anchor offset
// (dx shifts the prop sideways from the hand in prop units, before the scale)
export const HELD: Partial<Record<PropType, { s: number; dy: number; dx?: number }>> = {
  phone: { s: 0.55, dy: 40 }, card: { s: 0.6, dy: 50 }, prizecard: { s: 0.3, dy: 10 }, cash: { s: 0.8, dy: 30 }, balltray: { s: 0.7, dy: 50 }, photo: { s: 0.6, dy: 50 }, playcard: { s: 0.6, dy: 50 }, ticket: { s: 0.6, dy: 50 },   sheet_b06: { s: 0.6, dy: 50 }, paper: { s: 0.55, dy: 60 }, // F04 v2 (QC v1 S11/S14): prizecard was 0.6/50 — the card rendered ~180px, ~90% of a head, floating off the hand; 0.3/10 makes it ~90px, palm-sized, sitting AT the hand
  letter: { s: 0.44, dy: 58, dx: 22 }, coin: { s: 0.6, dy: 20 }, money: { s: 0.8, dy: 30 }, cup: { s: 0.6, dy: 30 },
  mug: { s: 0.6, dy: 30 }, hammer: { s: 0.75, dy: 90 }, wrench: { s: 0.7, dy: 80 }, stopwatch: { s: 0.5, dy: 40 },
  magnifier: { s: 0.42, dy: 45 }, telescope: { s: 0.65, dy: 70 }, book: { s: 0.62, dy: 28, dx: 6 }, key: { s: 0.6, dy: 20 }, bottle: { s: 0.55, dy: 50 },
  potion: { s: 0.5, dy: 50 }, flask: { s: 0.5, dy: 50 }, gun: { s: 0.7, dy: 30 }, machinegun: { s: 0.5, dy: 40 }, sword: { s: 0.7, dy: 50 },
  microphone: { s: 0.6, dy: 70 }, megaphone: { s: 0.7, dy: 10 }, box: { s: 0.7, dy: 50 }, crate: { s: 0.7, dy: 50 }, meatbox: { s: 0.34, dy: 100 }, // B04 R2 (stills R1): 0.55/40 rendered ~371px wide and covered the owner's face — 0.34 ≈ 1 head-width, dy 100 drops the rim below the chin
  phobowl: { s: 0.35, dy: 70 }, // B04 R2: held bowl was a giant trough hiding the owner's torso — 0.35 ≈ 1 head-width, dy 70 keeps it at chest height
  chopsticks: { s: 0.55, dy: 60 }, // B04 R2: student eats with these (shots 4/9/10/11)
  cashvnd: { s: 0.45, dy: 30 }, // B04 R2: VND bills the student pays with (shot 6)
  map: { s: 0.28, dy: 270, dx: -140 }, // E27 v4 (QC v3 S11): the red X sits at the map's top-right corner (local +140,-270); dx/dy put the X exactly at the hand so the hand grips the map's top corner ON the X, and the smaller scale keeps the map off the face
  bag: { s: 0.56, dy: 58 }, briefcase: { s: 0.50, dy: 142 }, moneybag: { s: 0.42, dy: 52 }, lightbulb: { s: 0.5, dy: 60 }, pencil: { s: 0.55, dy: 60 }, pencil_b07: { s: 0.32, dy: 40 },
  flag: { s: 0.6, dy: 120 }, sign: { s: 0.5, dy: 150 }, bucket: { s: 0.6, dy: 40 }, paintcan: { s: 0.6, dy: 40 },
  trophy: { s: 0.6, dy: 50 }, camera: { s: 0.55, dy: 30 }, pizza: { s: 0.6, dy: 20 }, cake: { s: 0.6, dy: 40 }, guitar: { s: 0.5, dy: 60 }, // B03 R3 (stills R1 F1): 0.75 hid ongcu's head; 500u guitar at 0.5 = 250u, head shows above the body
  bomb: { s: 0.45, dy: 50 }, dynamite: { s: 0.5, dy: 60 }, syringe: { s: 0.5, dy: 60 }, pill: { s: 0.5, dy: 20 },
  calendar: { s: 0.5, dy: 50 }, clock: { s: 0.5, dy: 50 }, piggybank: { s: 0.55, dy: 60 }, gem: { s: 0.6, dy: 40 },
  cards: { s: 0.5, dy: 40 }, dice: { s: 0.5, dy: 30 }, laptop: { s: 0.6, dy: 30 }, plate: { s: 0.6, dy: 20 },
  food: { s: 0.6, dy: 20 }, balloon: { s: 0.7, dy: 0 }, rope: { s: 0.4, dy: 100 }, chain: { s: 0.4, dy: 60 },
  fish: { s: 0.6, dy: 30 }, bird: { s: 0.6, dy: 20 }, lock: { s: 0.5, dy: 40 }, battery: { s: 0.5, dy: 60 },
  shield: { s: 0.6, dy: 80 }, skull: { s: 0.5, dy: 50 }, heart: { s: 0.5, dy: 50 }, star: { s: 0.4, dy: 50 },
  wheat: { s: 0.5, dy: 20 },
  monalisa: { s: 0.65, dy: 30 }, broom: { s: 0.75, dy: 90 }, trunk: { s: 0.7, dy: 50 },
  knockpole: { s: 0.85, dy: 120 }, shovel: { s: 0.7, dy: 160 },
  rauxanh: { s: 0.5, dy: 40 }, candientu: { s: 0.7, dy: 30 },
  moneybill: { s: 0.72, dy: 50 }, walkietalkie: { s: 0.58, dy: 70 }, warningnote: { s: 0.62, dy: 68 }, flashlight_prop: { s: 0.7, dy: 48, dx: 24 },
  wallet: { s: 0.36, dy: 28, dx: 6 },
  umbrella: { s: 0.68, dy: 0, dx: 0 },
};
export { mix };

