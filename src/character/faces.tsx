import React from "react";
import { INK } from "../theme";
import type { EXPRESSIONS } from "../catalog";

export type Expression = (typeof EXPRESSIONS)[number];

// Head-local coordinates: (0,0) is the head center, radius R = 68.
// `look` shifts features horizontally (-1 left .. 1 right).
export type FaceOverride = {
  gazeX?: number; // -1..1 horizontal eye gaze offset
  gazeY?: number; // -1..1 vertical eye gaze (+1 looks UP!)
  strain?: boolean; // > < clenched gritted teeth effort
  dazed?: boolean; // uneven half-lidded post-crash eyes + wavy mouth
  deadpan?: boolean; // heavy flat top/bot lid furious deadpan glare
  innocent?: boolean; // huge shimmering multi-catchlight puppy eyes + :3 mouth
  guiltySideEye?: boolean; // sneaky deadpan sidelong glance
  sweat?: boolean; // comic sweat drop
  angerVein?: boolean; // pulsing red cross vein
  blink?: boolean; // explicit blink override
};

type FaceProps = {
  expression: Expression;
  blink: boolean;
  talk: number; // 0 closed .. 1 open
  look: number;
  t: number; // seconds (for small wobbles)
  irisColor?: string;
  hideNose?: boolean;
  override?: FaceOverride;
};

const BW = 7.5; // brow base stroke width

// Expressive sculpted brow (tapered natural arch, sleeker illustration line weight)
const Brow: React.FC<{ x: number; y: number; angle: number; len?: number; flip?: boolean }> = ({ x, y, angle, len = 26 }) => {
  const hw = len / 2;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d={`M ${-hw} 1.4 Q -2 -4.6 ${hw} 0.4 Q 1 0.8 ${-hw} 4.0 Z`}
        fill={INK}
        stroke={INK}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </g>
  );
};

// Studio anime/graphic-novel eye: shaded sclera under upper lid + luminous layered iris + limbal ring + lower crescent glow + dual specular catchlights + upper lid crease
const Dot: React.FC<{ x: number; y: number; rx?: number; ry?: number; iris?: string; gx?: number; gy?: number }> = ({
  x, y, rx = 12.2, ry = 13.4, iris = "#4e3424", gx = 0, gy = 0,
}) => {
  const px = Math.max(-rx * 0.42, Math.min(rx * 0.42, gx * 6.2));
  const py = Math.max(-ry * 0.36, Math.min(ry * 0.36, -gy * 5.6));
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const cid = `ed${uid}`;
  const sgid = `sg${uid}`;
  const igid = `ig${uid}`;
  return (
    <g>
      <defs>
        <clipPath id={cid}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} />
        </clipPath>
        <linearGradient id={sgid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfd7e6" />
          <stop offset="0.34" stopColor="#f6f7fb" />
          <stop offset="1" stopColor="#fffdf9" />
        </linearGradient>
        <linearGradient id={igid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1418" />
          <stop offset="0.45" stopColor={iris} />
          <stop offset="1" stopColor="#c49468" />
        </linearGradient>
      </defs>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${sgid})`} />
      <g clipPath={`url(#${cid})`}>
        {/* Outer dark limbal ring + luminous gradient iris */}
        <ellipse cx={x + px} cy={y + py} rx={rx * 0.64} ry={ry * 0.70} fill={`url(#${igid})`} stroke="#1a1216" strokeWidth={1.6} />
        {/* Warm lower-iris bounce crescent */}
        <ellipse cx={x + px} cy={y + py + ry * 0.28} rx={rx * 0.38} ry={ry * 0.18} fill="#fff3d6" opacity={0.34} />
        {/* Crisp pupil */}
        <ellipse cx={x + px} cy={y + py - ry * 0.03} rx={rx * 0.32} ry={ry * 0.36} fill="#140f14" />
        {/* Upper eyelid cast shadow across sclera & iris top */}
        <rect x={x - rx - 2} y={y - ry - 2} width={(rx + 2) * 2} height={ry * 0.56} fill="#252038" opacity={0.18} />
        {/* Primary & secondary crisp specular catchlights */}
        <ellipse cx={x + px - rx * 0.24} cy={y + py - ry * 0.24} rx={Math.max(2.6, rx * 0.24)} ry={Math.max(2.2, ry * 0.20)} fill="#ffffff" />
        <circle cx={x + px + rx * 0.24} cy={y + py + ry * 0.24} r={Math.max(1.3, rx * 0.11)} fill="#ffffff" opacity={0.88} />
      </g>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={INK} strokeWidth={2.4} opacity={0.86} />
      {/* Sculpted tapered upper eyelash */}
      <path
        d={`M ${x - rx - 1.8} ${y - ry * 0.18} Q ${x} ${y - ry - 3.6} ${x + rx + 2.0} ${y - ry * 0.12}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.6}
        strokeLinecap="round"
      />
      {/* Delicate upper eyelid crease line */}
      <path
        d={`M ${x - rx * 0.72} ${y - ry - 4.4} Q ${x} ${y - ry - 7.8} ${x + rx * 0.72} ${y - ry - 4.2}`}
        fill="none"
        stroke={INK}
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.38}
      />
    </g>
  );
};

// Eye with clean clipped upper/lower eyelid + upper-lid cast shadow + luminous iris
const LidEye: React.FC<{ x: number; y: number; lid: number; botLid?: number; tilt?: number; iris?: string; gx?: number; gy?: number; rx?: number; ry?: number }> = ({
  x, y, lid, botLid = 0, tilt = 0, iris = "#4e3424", gx = 0, gy = 0, rx = 12.5, ry = 13.4,
}) => {
  const cutTop = y - ry + lid * ry * 2;
  const cutBot = y + ry - botLid * ry * 2;
  const px = Math.max(-rx * 0.42, Math.min(rx * 0.42, gx * 6.2));
  const py = Math.max(-ry * 0.36, Math.min(ry * 0.36, -gy * 5.2));
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const cid = `lid${uid}`;
  const igid = `lig${uid}`;
  return (
    <g transform={`rotate(${tilt} ${x} ${y})`}>
      <defs>
        <clipPath id={cid}>
          <rect x={x - rx - 4} y={cutTop} width={(rx + 4) * 2} height={Math.max(2, cutBot - cutTop)} />
        </clipPath>
        <linearGradient id={igid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c1418" />
          <stop offset="0.48" stopColor={iris} />
          <stop offset="1" stopColor="#c49468" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${cid})`}>
        <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fbfaf8" stroke={INK} strokeWidth={2.5} />
        <ellipse cx={x + px} cy={y + py} rx={rx * 0.58} ry={ry * 0.64} fill={`url(#${igid})`} stroke="#1a1216" strokeWidth={1.4} />
        <ellipse cx={x + px} cy={y + py} rx={rx * 0.30} ry={ry * 0.34} fill="#140f14" />
        <rect x={x - rx - 2} y={cutTop} width={(rx + 2) * 2} height={Math.max(3, ry * 0.36)} fill="#252038" opacity={0.22} />
        {lid < 0.58 && <circle cx={x + px - 2.6} cy={y + py - 2.2} r={2.3} fill="#ffffff" />}
      </g>
      <path d={`M ${x - rx - 2} ${cutTop} Q ${x} ${cutTop + 1.4} ${x + rx + 2} ${cutTop}`} stroke={INK} strokeWidth={4.4} strokeLinecap="round" fill="none" />
      <path d={`M ${x - rx * 0.65} ${cutTop - 4.2} Q ${x} ${cutTop - 6.6} ${x + rx * 0.65} ${cutTop - 4.0}`} stroke={INK} strokeWidth={1.5} strokeLinecap="round" fill="none" opacity={0.34} />
      {botLid > 0.02 && (
        <path d={`M ${x - rx - 1} ${cutBot} Q ${x} ${cutBot - 1} ${x + rx + 1} ${cutBot}`} stroke={INK} strokeWidth={2.8} strokeLinecap="round" fill="none" />
      )}
    </g>
  );
};

// Expressive wide-eyed shocked/scared eye with shaded sclera, subtle iris depth & catchlights (zero flat South Park circles!)
const RoundEye: React.FC<{ x: number; y: number; r?: number; p?: number; px?: number; py?: number; iris?: string }> = ({
  x, y, r = 14.5, p = 5.4, px = 0, py = 0, iris = "#4e3424",
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const cid = `re${uid}`;
  const sgid = `rsg${uid}`;
  return (
    <g>
      <defs>
        <clipPath id={cid}>
          <ellipse cx={x} cy={y} rx={r * 0.94} ry={r * 1.02} />
        </clipPath>
        <radialGradient id={sgid} cx="50%" cy="62%" r="62%">
          <stop offset="0" stopColor="#fffef9" />
          <stop offset="0.72" stopColor="#f1f3fa" />
          <stop offset="1" stopColor="#cdd5e6" />
        </radialGradient>
      </defs>
      <ellipse cx={x} cy={y} rx={r * 0.94} ry={r * 1.02} fill={`url(#${sgid})`} />
      <g clipPath={`url(#${cid})`}>
        {/* Soft upper-lid crescent shadow */}
        <path d={`M ${x - r} ${y - r * 1.1} L ${x + r} ${y - r * 1.1} L ${x + r} ${y - r * 0.48} Q ${x} ${y - r * 0.25} ${x - r} ${y - r * 0.48} Z`} fill="#24223a" opacity={0.16} />
        <circle cx={x + px} cy={y + py} r={p * 1.44} fill={iris} stroke="#1a1216" strokeWidth={1.5} />
        <circle cx={x + px} cy={y + py} r={p * 0.84} fill="#140f14" />
        <circle cx={x + px - p * 0.44} cy={y + py - p * 0.44} r={Math.max(2.0, p * 0.40)} fill="#ffffff" />
        <circle cx={x + px + p * 0.40} cy={y + py + p * 0.40} r={Math.max(1.0, p * 0.18)} fill="#ffffff" opacity={0.82} />
      </g>
      <ellipse cx={x} cy={y} rx={r * 0.94} ry={r * 1.02} fill="none" stroke={INK} strokeWidth={2.9} />
      <path d={`M ${x - r * 0.96} ${y - r * 0.28} Q ${x} ${y - r * 1.18} ${x + r * 0.96} ${y - r * 0.28}`} fill="none" stroke={INK} strokeWidth={4.2} strokeLinecap="round" />
      <path d={`M ${x - r * 0.62} ${y - r * 1.18} Q ${x} ${y - r * 1.44} ${x + r * 0.62} ${y - r * 1.16}`} fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" opacity={0.34} />
    </g>
  );
};

const ClosedArc: React.FC<{ x: number; y: number; up?: boolean; w?: number }> = ({ x, y, up = true, w = 13 }) => (
  <path
    d={up ? `M ${x - w} ${y + 3} Q ${x} ${y - 10} ${x + w} ${y + 3}` : `M ${x - w} ${y - 3} Q ${x} ${y + 9} ${x + w} ${y - 3}`}
    stroke={INK}
    strokeWidth={4.4}
    fill="none"
    strokeLinecap="round"
  />
);

const Teeth: React.FC<{ x: number; y: number; w: number; h: number; rows?: number }> = ({ x, y, w, h, rows = 2 }) => {
  const cols = Math.max(3, Math.round(w / 9));
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h * 0.44} fill="#fffdf8" stroke={INK} strokeWidth={3.2} />
      {Array.from({ length: cols - 1 }).map((_, i) => (
        <line key={i} x1={x - w / 2 + ((i + 1) * w) / cols} y1={y - h / 2 + 2} x2={x - w / 2 + ((i + 1) * w) / cols} y2={y + h / 2 - 2} stroke={INK} strokeWidth={1.8} opacity={0.72} />
      ))}
      {rows === 2 && <line x1={x - w / 2 + 3} y1={y} x2={x + w / 2 - 3} y2={y} stroke={INK} strokeWidth={2.0} opacity={0.82} />}
    </g>
  );
};

const OpenMouth: React.FC<{ x: number; y: number; w: number; h: number; tongue?: boolean; shape?: "d" | "o" | "shout" | "scream" }> = ({ x, y, w, h, tongue = true, shape = "d" }) => {
  let d: string;
  if (shape === "o") d = `M ${x} ${y - h / 2} C ${x + w / 2} ${y - h / 2} ${x + w / 2} ${y + h / 2} ${x} ${y + h / 2} C ${x - w / 2} ${y + h / 2} ${x - w / 2} ${y - h / 2} ${x} ${y - h / 2} Z`;
  else if (shape === "scream") d = `M ${x - w / 2} ${y + h / 2} Q ${x - w * 0.44} ${y - h / 2} ${x} ${y - h / 2} Q ${x + w * 0.44} ${y - h / 2} ${x + w / 2} ${y + h / 2} Q ${x} ${y + h * 0.18} ${x - w / 2} ${y + h / 2} Z`;
  else if (shape === "shout") d = `M ${x - w / 2} ${y - h / 2} L ${x + w / 2} ${y - h / 2} Q ${x + w / 2.6} ${y + h / 2} ${x} ${y + h / 2} Q ${x - w / 2.6} ${y + h / 2} ${x - w / 2} ${y - h / 2} Z`;
  else d = `M ${x - w / 2} ${y - h / 2} Q ${x} ${y - h / 2 + 3} ${x + w / 2} ${y - h / 2} Q ${x + w / 2} ${y + h / 2} ${x} ${y + h / 2} Q ${x - w / 2} ${y + h / 2} ${x - w / 2} ${y - h / 2} Z`;
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const id = `m${uid}`;
  return (
    <g>
      <defs>
        <clipPath id={id}>
          <path d={d} />
        </clipPath>
      </defs>
      <path d={d} fill="#4c181d" />
      {tongue && shape !== "scream" && <ellipse cx={x} cy={y + h * 0.44} rx={w * 0.34} ry={h * 0.32} fill="#e66864" clipPath={`url(#${id})`} />}
      {shape === "scream" && h > 10 && <path d={`M ${x - w * 0.34} ${y - h * 0.25} Q ${x} ${y - h * 0.48} ${x + w * 0.34} ${y - h * 0.25} L ${x + w * 0.30} ${y - h * 0.08} Q ${x} ${y - h * 0.26} ${x - w * 0.30} ${y - h * 0.08} Z`} fill="#fffdf8" clipPath={`url(#${id})`} />}
      {shape !== "o" && shape !== "scream" && h > 10 && <rect x={x - w / 2} y={y - h / 2} width={w} height={Math.min(7, h * 0.25)} fill="#fffdf8" clipPath={`url(#${id})`} />}
      <path d={d} fill="none" stroke={INK} strokeWidth={3.4} strokeLinejoin="round" />
    </g>
  );
};

const Line: React.FC<{ d: string; w?: number }> = ({ d, w = 4.2 }) => (
  <path d={d} stroke={INK} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
);

export const Face: React.FC<FaceProps> = ({ expression, blink, talk, look, t, irisColor = "#5a3a28", hideNose = false, override }) => {
  const gx = override?.gazeX ?? (look * 0.35);
  const gy = override?.gazeY ?? 0;
  const ox = look * 13 + gx * 4;
  const ex = 22; // eye half-spacing
  const ey = 2;
  const my = 35;
  const L = ox - ex, Rr = ox + ex;
  const wob = Math.sin(t * 40) * 1.2;
  const effBlink = override?.blink ?? blink;
  const blushId = `bl${React.useId().replace(/[^a-zA-Z0-9_]/g, "")}`;

  // Soft feathered radial cheek blush + sculpted 3D-shaded nose bridge & underside shadow (natural studio look!)
  const blushOpacity = override?.strain || override?.innocent ? 0.44 : expression === "blush" || expression === "happy" ? 0.38 : 0.24;
  const noseAndBlush = (
    <g>
      <defs>
        <radialGradient id={blushId} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f0725e" stopOpacity={blushOpacity} />
          <stop offset="0.65" stopColor="#f0725e" stopOpacity={blushOpacity * 0.45} />
          <stop offset="1" stopColor="#f0725e" stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={L - 6} cy={ey + 19} rx={14} ry={7.5} fill={`url(#${blushId})`} />
      <ellipse cx={Rr + 6} cy={ey + 19} rx={14} ry={7.5} fill={`url(#${blushId})`} />
      {/* Subtle warm lower-lip shadow below mouth */}
      <path d={`M ${ox - 5} ${my + 13} Q ${ox} ${my + 15.5} ${ox + 5} ${my + 13}`} fill="none" stroke="#a66258" strokeWidth={2.0} strokeLinecap="round" opacity={0.34} />
      {!hideNose && (
        look > 0 ? (
          <g>
            {/* Soft shaded side plane + crisp nose ridge */}
            <path d={`M ${ox + 2} ${ey + 4} L ${ox + 9.5} ${ey + 16} L ${ox + 1.5} ${ey + 19} L ${ox - 1.5} ${ey + 15.5} Z`} fill="#c47864" opacity={0.28} />
            <path d={`M ${ox + 3.2} ${ey + 5} L ${ox + 8.5} ${ey + 14.5}`} stroke="#fff5ea" strokeWidth={2.0} strokeLinecap="round" opacity={0.55} />
            <path
              d={`M ${ox + 2.5} ${ey + 5} L ${ox + 9.5} ${ey + 16} L ${ox + 2} ${ey + 18.8}`}
              fill="none"
              stroke={INK}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.76}
            />
          </g>
        ) : (
          <g>
            <path d={`M ${ox - 3.5} ${ey + 14} L ${ox + 2.5} ${ey + 18.5} L ${ox - 4} ${ey + 20.5} Z`} fill="#c47864" opacity={0.28} />
            <path d={`M ${ox - 0.5} ${ey + 5} L ${ox + 0.5} ${ey + 14}`} stroke="#fff5ea" strokeWidth={2.2} strokeLinecap="round" opacity={0.48} />
            <path
              d={`M ${ox - 1.5} ${ey + 13.5} L ${ox + 2} ${ey + 17.8} L ${ox - 2.5} ${ey + 18.8}`}
              fill="none"
              stroke={INK}
              strokeWidth={2.3}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.72}
            />
          </g>
        )
      )}
    </g>
  );

  // Direct high-impact comedy acting overrides (strain / dazed / deadpan / innocent / guiltySideEye)
  if (override?.strain || override?.dazed || override?.deadpan || override?.innocent || override?.guiltySideEye) {
    let oEyes: React.ReactNode = null;
    let oBrows: React.ReactNode = null;
    let oMouth: React.ReactNode = null;
    let oExtra: React.ReactNode = null;
    if (override.strain) {
      oEyes = (
        <>
          <path d={`M ${L - 11} ${ey - 8} L ${L + 9} ${ey} L ${L - 11} ${ey + 8}`} fill="none" stroke={INK} strokeWidth={5.6} strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M ${Rr + 11} ${ey - 8} L ${Rr - 9} ${ey} L ${Rr + 11} ${ey + 8}`} fill="none" stroke={INK} strokeWidth={5.6} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      oBrows = (
        <>
          <Brow x={L} y={-20} angle={22} len={26} />
          <Brow x={Rr} y={-20} angle={-22} len={26} />
        </>
      );
      oMouth = <Teeth x={ox + wob * 0.5} y={my + 2} w={36} h={17} rows={2} />;
    } else if (override.deadpan) {
      oEyes = (
        <>
          <LidEye x={L} y={ey + 1} lid={0.44} botLid={0.14} iris={irisColor} gx={gx} gy={gy} />
          <LidEye x={Rr} y={ey + 1} lid={0.44} botLid={0.14} iris={irisColor} gx={gx} gy={gy} />
        </>
      );
      oBrows = (
        <>
          <Brow x={L + 1} y={-19} angle={17} len={27} />
          <Brow x={Rr - 1} y={-19} angle={-17} len={27} />
        </>
      );
      oMouth = <Line d={`M ${ox - 13} ${my + 5} Q ${ox} ${my - 1} ${ox + 13} ${my + 7}`} w={4.8} />;
    } else if (override.dazed) {
      oEyes = (
        <>
          <LidEye x={L} y={ey} lid={0.44} iris={irisColor} gx={-0.3} gy={0.2} />
          <LidEye x={Rr} y={ey + 3} lid={0.34} iris={irisColor} gx={0.35} gy={-0.25} />
        </>
      );
      oBrows = (
        <>
          <Brow x={L} y={-23} angle={-14} len={24} />
          <Brow x={Rr} y={-19} angle={14} len={24} />
        </>
      );
      oMouth = <Line d={`M ${ox - 14} ${my + 4} Q ${ox - 5} ${my - 4} ${ox} ${my + 4} Q ${ox + 5} ${my + 12} ${ox + 14} ${my + 2}`} w={4.6} />;
    } else if (override.innocent) {
      oEyes = (
        <>
          {[L, Rr].map((ex0, idx) => (
            <g key={idx}>
              <ellipse cx={ex0} cy={ey} rx={15} ry={16.5} fill="#fffdf8" stroke={INK} strokeWidth={4.2} />
              <ellipse cx={ex0} cy={ey + 1} rx={11.5} ry={13} fill={INK} />
              <ellipse cx={ex0 - 4} cy={ey - 4} rx={4.6} ry={5.2} fill="#ffffff" />
              <circle cx={ex0 + 4.5} cy={ey + 3.5} r={2.4} fill="#ffffff" />
              <circle cx={ex0 - 1.5} cy={ey + 6.5} r={1.4} fill="#ffffff" />
            </g>
          ))}
        </>
      );
      oBrows = (
        <>
          <Brow x={L} y={-26} angle={-16} len={20} />
          <Brow x={Rr} y={-26} angle={16} len={20} />
        </>
      );
      oMouth = <path d={`M ${ox - 12} ${my - 1} Q ${ox - 6} ${my + 9} ${ox} ${my + 1} Q ${ox + 6} ${my + 9} ${ox + 12} ${my - 1}`} fill="none" stroke={INK} strokeWidth={4.6} strokeLinecap="round" />;
    } else if (override.guiltySideEye) {
      oEyes = (
        <>
          <LidEye x={L} y={ey} lid={0.38} iris={INK} gx={0.95} gy={0.1} rx={13} ry={13.5} />
          <LidEye x={Rr} y={ey} lid={0.38} iris={INK} gx={0.95} gy={0.1} rx={13} ry={13.5} />
        </>
      );
      oMouth = <Line d={`M ${ox - 9} ${my + 3} L ${ox + 9} ${my + 2}`} w={4.4} />;
    }
    if (override.sweat) oExtra = <Sweat />;
    if (override.angerVein) {
      const pulse = 1 + Math.sin(t * 14) * 0.12;
      oExtra = (
        <>
          {oExtra}
          <g transform={`translate(${Rr + 22} ${ey - 26}) scale(${pulse})`} stroke="#e23030" strokeWidth={4.2} fill="none" strokeLinecap="round">
            <path d="M -9 -2 Q -2 -2 -2 -9 M 9 -2 Q 2 -2 2 -9 M -9 2 Q -2 2 -2 9 M 9 2 Q 2 2 2 9" />
          </g>
        </>
      );
    }
    return (
      <g>
        {noseAndBlush}
        {effBlink ? (
          <>
            <Line d={`M ${L - 10} ${ey + 2} Q ${L} ${ey + 7} ${L + 10} ${ey + 2}`} />
            <Line d={`M ${Rr - 10} ${ey + 2} Q ${Rr} ${ey + 7} ${Rr + 10} ${ey + 2}`} />
          </>
        ) : oEyes}
        {oBrows}
        {oMouth}
        {oExtra}
      </g>
    );
  }

  // eyes -------------------------------------------------------------------
  let eyes: React.ReactNode;
  let brows: React.ReactNode;
  let mouth: React.ReactNode;
  let extra: React.ReactNode = null;

  const dots = (
    <>
      <Dot x={L} y={ey} iris={irisColor} gx={gx} gy={gy} />
      <Dot x={Rr} y={ey} iris={irisColor} gx={gx} gy={gy} />
    </>
  );
  const blinkEyes = (
    <>
      <Line d={`M ${L - 10} ${ey + 2} Q ${L} ${ey + 6} ${L + 10} ${ey + 2}`} />
      <Line d={`M ${Rr - 10} ${ey + 2} Q ${Rr} ${ey + 6} ${Rr + 10} ${ey + 2}`} />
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
          <Brow x={L} y={-28} angle={-7} />
          <Brow x={Rr} y={-28} angle={7} />
        </>
      );
      mouth = <OpenMouth x={ox} y={my + 2} w={38} h={19} shape="d" />;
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
      mouth = <OpenMouth x={ox} y={my + 6} w={24} h={15 + talk * 6} tongue={false} shape="scream" />;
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
      mouth = <OpenMouth x={ox + jit * 0.4} y={my + 6} w={30} h={24 + Math.abs(Math.sin(t * 22)) * 5} shape="scream" />;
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
      {noseAndBlush}
      {effBlink && canBlink ? blinkEyes : eyes}
      <g transform={talkBrowLift ? `translate(0 ${talkBrowLift.toFixed(2)})` : undefined}>{brows}</g>
      {mouth}
      {extra}
      {override?.sweat && <Sweat />}
      {override?.angerVein && (
        <g transform={`translate(${Rr + 22} ${ey - 26})`} stroke="#e23030" strokeWidth={4.2} fill="none" strokeLinecap="round">
          <path d="M -9 -2 Q -2 -2 -2 -9 M 9 -2 Q 2 -2 2 -9 M -9 2 Q -2 2 -2 9 M 9 2 Q 2 2 2 9" />
        </g>
      )}
    </g>
  );
};

const Sweat: React.FC = () => (
  <g>
    <path d="M 41 -26 C 36 -18 36 -11 41 -10 C 46 -10 47 -17 41 -26 Z" fill="#9cd8ff" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" opacity={0.92} />
    <ellipse cx={39.5} cy={-16} rx={1.6} ry={3.0} fill="#ffffff" opacity={0.85} />
  </g>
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
