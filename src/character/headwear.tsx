import React from "react";
import { INK, shade } from "../theme";
import type { HAIR, HATS } from "../catalog";

export type Hair = (typeof HAIR)[number];
export type Hat = (typeof HATS)[number];

const SW = 5.6; // v56 Bold hand-inked hair/hat outline matching the 6.2px illustrated bean head contour

// v31 Hair fits snugly onto the plump 116x109 rounded cream bean head (crown -54, bottom +55, sides ±58).
const BEAN_HAIR_FIT = "translate(0 5) scale(1.05 0.88)";

export const HairShape: React.FC<{ hair: Hair; color: string; look: number; behind?: boolean; flatten?: number }> = ({
  hair, color, look, behind, flatten = 0,
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const gradId = `hrg${uid}`;
  const dark = shade(color, -0.32);
  const deep = shade(color, -0.46);
  const hi = shade(color, 0.34);
  const sheen = shade(color, 0.46);
  const s = { fill: `url(#${gradId})`, stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const sBack = { fill: dark, stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const lx = look * 6;
  const flatScaleY = 1 - Math.max(0, Math.min(1, flatten)) * 0.56;

  if (behind) {
    let behindNode: React.ReactNode = null;
    if (hair === "long") {
      behindNode = (
        <g>
          <path d={`M -56 -18 C -72 28 -68 78 -50 112 Q -24 106 0 112 Q 24 106 50 112 C 68 78 72 28 56 -18 Z`} {...sBack} />
          <path d="M -36 16 Q -42 62 -32 104 M 36 16 Q 42 62 32 104 M -10 26 Q -12 68 -8 106" stroke={deep} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.65} />
        </g>
      );
    } else if (hair === "bob" || hair === "sleekBob") {
      behindNode = (
        <g>
          <path d={`M -58 -14 C -76 22 -70 60 -50 78 L -24 70 L 24 70 L 50 78 C 70 60 76 22 58 -14 Z`} {...sBack} />
          <path d="M -44 18 Q -48 48 -38 70 M 44 18 Q 48 48 38 70" stroke={deep} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.6} />
        </g>
      );
    } else if (hair === "wolfCut") {
      behindNode = (
        <g>
          <path d={`M -58 -12 C -68 10 -66 34 -56 58 L -38 44 L -22 60 L 0 46 L 22 60 L 38 44 L 56 58 C 66 34 68 10 58 -12 Z`} {...sBack} />
          <path d="M -44 18 L -50 50 M 0 24 L 0 44 M 44 18 L 50 50" stroke={deep} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.62} />
        </g>
      );
    } else if (hair === "messy" || hair === "spiky" || hair === "curly" || hair === "curlyPuff" || hair === "sideSwept") {
      behindNode = (
        <path
          d={`M -56 -14 C -64 6 -60 28 -44 42 C -34 48 -18 48 0 46 C 22 46 42 42 50 28 C 60 14 60 -4 54 -16 Z`}
          {...sBack}
        />
      );
    } else if (hair === "ponytail") {
      behindNode = (
        <g>
          <path d={`M 42 -40 C 78 -44 106 -16 92 48 C 86 68 68 78 58 76 C 74 44 74 10 44 -12 Z`} {...sBack} fill={color} />
          <path d="M 64 -24 C 84 -6 84 26 70 58" stroke={hi} strokeWidth={4.2} fill="none" strokeLinecap="round" opacity={0.62} />
          <path d="M 52 -16 C 68 6 68 32 58 58" stroke={deep} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.6} />
        </g>
      );
    } else if (hair === "bun" || hair === "ancientTopknot" || hair === "highPuff") {
      behindNode = (
        <g>
          {hair === "ancientTopknot" && (
            <g>
              {/* Ornate wooden/jade hairpin passing cleanly behind the topknot */}
              <line x1={-48} y1={-84} x2={48} y2={-74} stroke="#d49b38" strokeWidth={5.2} strokeLinecap="round" />
              <line x1={-48} y1={-84} x2={48} y2={-74} stroke={INK} strokeWidth={1.6} strokeLinecap="round" opacity={0.45} />
              <circle cx={-50} cy={-84.5} r={6.5} fill="#2bb58a" stroke={INK} strokeWidth={2.4} />
              <circle cx={50} cy={-73.8} r={4.2} fill="#f4cb58" stroke={INK} strokeWidth={2.0} />
            </g>
          )}
          <circle cx={0} cy={hair === "highPuff" ? -84 : -80} r={hair === "highPuff" ? 29 : hair === "ancientTopknot" ? 26 : 24} {...sBack} fill={color} />
          <path d="M -13 -89 Q 0 -99 15 -86" stroke={hi} strokeWidth={3.8} fill="none" strokeLinecap="round" opacity={0.68} />
          <path d="M -18 -72 Q 0 -64 18 -72" stroke={deep} strokeWidth={2.2} fill="none" opacity={0.55} />
          {hair === "ancientTopknot" && (
            <rect x={-18} y={-62} width={36} height={9} rx={4} fill="#e6b83e" stroke={INK} strokeWidth={2.4} />
          )}
          {hair === "highPuff" && (
            <rect x={-20} y={-64} width={40} height={11} rx={5.5} fill="#f45878" stroke={INK} strokeWidth={2.6} />
          )}
        </g>
      );
    } else if (hair === "braids") {
      behindNode = (
        <g>
          {/* Twin braided pigtails descending cleanly on both sides with coral bows */}
          {[-1, 1].map((side) => (
            <g key={side}>
              <path
                d={`M ${side * 50} -8 C ${side * 66} 12 ${side * 68} 44 ${side * 58} 88 C ${side * 52} 96 ${side * 42} 92 ${side * 44} 78 C ${side * 50} 48 ${side * 50} 18 ${side * 42} -6 Z`}
                {...sBack}
                fill={color}
              />
              {[14, 34, 54, 72].map((by) => (
                <path key={by} d={`M ${side * 47} ${by} Q ${side * 56} ${by + 6} ${side * 62} ${by - 2}`} stroke={deep} strokeWidth={2.4} fill="none" strokeLinecap="round" />
              ))}
              <circle cx={side * 52} cy={78} r={6.5} fill="#f45878" stroke={INK} strokeWidth={2.4} />
            </g>
          ))}
        </g>
      );
    } else if (hair === "twoBlock") {
      behindNode = (
        <path
          d="M -54 -14 C -60 4 -56 20 -44 30 L 44 30 C 56 20 60 4 54 -14 Z"
          {...sBack}
        />
      );
    }
    return behindNode ? <g transform={BEAN_HAIR_FIT}>{behindNode}</g> : null;
  }

  const gradDef = (
    <defs>
      <linearGradient id={gradId} x1="0.25" y1="0" x2="0.75" y2="1">
        <stop offset="0" stopColor={hi} />
        <stop offset="0.34" stopColor={color} />
        <stop offset="1" stopColor={dark} />
      </linearGradient>
    </defs>
  );

  // Soft cast shadow dropped onto upper forehead directly under the hairline
  const foreheadShadow = (
    <path
      d="M -52 -18 C -30 -30 30 -30 52 -18 L 52 -26 C 28 -38 -28 -38 -52 -26 Z"
      fill="#3a202c"
      opacity={0.14}
    />
  );

  // v31 Direct bean-head native silhouettes for curlyPuff & baldSide (100% calibrated to 116x109 cream bean!)
  if (hair === "curlyPuff") {
    return (
      <g>
        {gradDef}
        <g transform={`translate(0 -52) scale(1 ${flatScaleY}) translate(0 52)`}>
          {/* Iconic fluffy scalloped curly cloud framing temples cleanly above brows & sportShades */}
          <path
            d="M -57 4
               C -69 -4 -72 -24 -60 -36
               C -66 -54 -48 -72 -28 -70
               C -20 -86 16 -88 26 -72
               C 48 -74 68 -56 62 -36
               C 74 -24 70 -4 57 4
               C 52 -8 49 -22 44 -30
               C 34 -34 26 -40 16 -34
               C 6 -44 -6 -44 -16 -34
               C -26 -40 -36 -34 -44 -30
               C -50 -20 -52 -8 -57 4 Z"
            {...s}
          />
          {/* Playful curved inner curl scallops */}
          <path
            d="M -38 -48 C -32 -60 -18 -58 -15 -47
               M -4 -56 C 4 -68 20 -66 23 -53
               M 24 -44 C 35 -54 47 -46 47 -34
               M -47 -32 C -38 -42 -26 -40 -23 -31
               M -12 -42 C -2 -50 10 -48 13 -39"
            stroke={deep}
            strokeWidth={3.2}
            fill="none"
            strokeLinecap="round"
            opacity={0.78}
          />
          <path d="M -24 -68 Q 0 -77 24 -66 M 32 -56 Q 48 -52 53 -40" stroke={sheen} strokeWidth={4.2} fill="none" strokeLinecap="round" opacity={0.48} />
        </g>
      </g>
    );
  }
  if (hair === "baldSide") {
    const tuftCol = color === "#8a4b24" || color === "#2a1b14" ? "#e6e8f0" : color;
    const tuftLo = shade(tuftCol, -0.24);
    return (
      <g>
        {/* Crisp glossy bald cream dome specular highlight */}
        <ellipse cx={-20} cy={-38} rx={15} ry={6} transform="rotate(-20 -20 -38)" fill="#ffffff" opacity={0.76} />
        {/* Fluffy puffy scalloped cartoon side-hair tufts hugging x = ±58 */}
        <path
          d="M -54 -20 C -65 -20 -68 -10 -63 -2 C -69 4 -64 16 -53 14 C -47 8 -48 -8 -50 -18 Z"
          fill={tuftCol}
          stroke={INK}
          strokeWidth={3.6}
          strokeLinejoin="round"
        />
        <path
          d="M 54 -20 C 65 -20 68 -10 63 -2 C 69 4 64 16 53 14 C 47 8 48 -8 50 -18 Z"
          fill={tuftCol}
          stroke={INK}
          strokeWidth={3.6}
          strokeLinejoin="round"
        />
        <path d="M -59 -10 Q -55 -4 -57 4 M 59 -10 Q 55 -4 57 4" stroke={tuftLo} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.75} />
      </g>
    );
  }

  let frontNode: React.ReactNode = null;
  switch (hair) {
    case "none":
      return null;
    case "short":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          {/* Tapered sideburns */}
          <path d="M -55 -20 C -58 -8 -54 2 -48 -4 L -46 -22 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <path d="M 55 -20 C 58 -8 54 2 48 -4 L 46 -22 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <path
            d={`M -56 -12 C -62 -56 -28 -78 2 -78 C 34 -78 62 -58 56 -14 C 46 -28 34 -32 22 -24 C 14 -36 4 -38 -6 -28 C -18 -20 -30 -32 -42 -24 C -48 -20 -52 -16 -56 -12 Z`}
            {...s}
          />
          <path d="M -30 -56 Q -4 -68 24 -56" stroke={sheen} strokeWidth={5.2} fill="none" strokeLinecap="round" opacity={0.55} />
          <path d="M -18 -61 Q 0 -67 16 -60" stroke="#ffffff" strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.28} />
          <path d="M -22 -44 Q -14 -34 -8 -28 M 14 -46 Q 20 -35 24 -26" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.55} />
        </g>
      );
      break;
    case "parted":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path
            d={`M -56 -10 C -64 -58 -26 -80 4 -80 C 36 -80 64 -56 56 -12 C 48 -28 34 -42 ${12 + lx} -38 C -8 -36 -38 -28 -56 -10 Z`}
            {...s}
          />
          <path d={`M ${-14 + lx} -78 Q ${-20 + lx} -58 ${-12 + lx} -38`} stroke={INK} strokeWidth={3.0} fill="none" strokeLinecap="round" />
          <path d="M 10 -64 Q 32 -60 46 -42" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
          <path d="M -38 -56 Q -28 -62 -20 -58" stroke={sheen} strokeWidth={3.4} fill="none" strokeLinecap="round" opacity={0.44} />
          <path d="M 22 -50 Q 34 -42 42 -28" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.52} />
        </g>
      );
      break;
    case "spiky":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -56 -14 C -62 -56 -28 -74 0 -74 C 30 -74 62 -56 56 -16 C 46 -30 32 -32 20 -24 C 12 -36 2 -38 -8 -28 C -20 -22 -34 -34 -46 -22 Z" {...s} />
          <g transform={`translate(0 -66) scale(1 ${flatScaleY}) translate(0 66)`}>
            <path d="M -56 -24 Q -68 -44 -48 -56 Q -52 -78 -24 -70 Q -12 -96 10 -76 Q 36 -90 46 -62 Q 66 -54 56 -24 Q 28 -44 -2 -44 Q -32 -44 -56 -24 Z" {...s} />
            <path d="M -28 -58 Q 0 -72 30 -56" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
            <path d="M -14 -72 L -6 -52 M 16 -72 L 12 -52" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.5} />
          </g>
        </g>
      );
      break;
    case "messy":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -56 -24 C -60 -10 -56 0 -49 -5 C -46 -12 -46 -18 -45 -24 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <path d="M 56 -24 C 60 -10 56 0 49 -5 C 46 -12 46 -18 45 -24 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <g transform={`translate(0 -66) scale(1 ${flatScaleY}) translate(0 66)`}>
            <path
              d="M -56 -24 C -66 -40 -58 -62 -38 -68 C -36 -84 -16 -92 2 -82 C 18 -96 42 -86 48 -64 C 66 -60 66 -38 56 -24 Z"
              {...s}
            />
          </g>
          <path
            d="M -57 -20 C -60 -56 -28 -74 4 -74 C 36 -74 60 -56 56 -20 C 46 -32 34 -34 24 -25 C 16 -36 4 -38 -8 -26 C -18 -36 -30 -36 -40 -26 C -48 -30 -53 -26 -57 -20 Z"
            {...s}
          />
          <path d="M -32 -56 Q 2 -68 36 -54" stroke={sheen} strokeWidth={5.0} fill="none" strokeLinecap="round" opacity={0.56} />
          <path d="M -18 -62 Q 0 -67 20 -60" stroke="#ffffff" strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.25} />
          <path d="M -20 -46 Q -10 -36 -2 -30 M 18 -48 Q 28 -38 34 -30" stroke={deep} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.58} />
        </g>
      );
      break;
    case "curly":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -55 -20 C -60 -10 -56 2 -48 -2 C -45 -8 -46 -15 -45 -22 Z" fill={dark} stroke={INK} strokeWidth={2.8} strokeLinejoin="round" />
          <path d="M 55 -20 C 60 -10 56 2 48 -2 C 45 -8 46 -15 45 -22 Z" fill={dark} stroke={INK} strokeWidth={2.8} strokeLinejoin="round" />
          <g transform={`translate(0 -62) scale(1 ${flatScaleY}) translate(0 62)`}>
            <path
              d="M -57 -18
                C -66 -32 -65 -54 -48 -64
                C -46 -80 -26 -88 -10 -80
                C 0 -93 26 -92 36 -76
                C 56 -78 68 -58 62 -38
                C 66 -28 62 -18 55 -16
                C 46 -26 36 -24 28 -30
                C 18 -20 4 -22 -4 -30
                C -14 -20 -30 -22 -38 -28
                C -46 -22 -52 -18 -57 -18 Z"
              {...s}
            />
            <path
              d="M -38 -52 C -32 -64 -16 -64 -12 -52 M -6 -58 C 4 -72 22 -70 28 -56 M 24 -48 C 36 -58 48 -52 50 -38 M -46 -36 C -38 -46 -24 -44 -20 -34 M -8 -36 C 2 -46 18 -44 22 -32"
              stroke={deep}
              strokeWidth={2.6}
              fill="none"
              strokeLinecap="round"
              opacity={0.72}
            />
            <path
              d="M -34 -68 C -22 -76 -8 -74 0 -66 M 10 -74 C 24 -78 38 -70 44 -58 M -44 -48 C -36 -56 -24 -56 -18 -48 M 18 -52 C 30 -56 42 -50 46 -40"
              stroke={sheen}
              strokeWidth={4.0}
              fill="none"
              strokeLinecap="round"
              opacity={0.56}
            />
            <path d="M -20 -72 Q -6 -77 6 -72 M 18 -72 Q 30 -72 38 -64" stroke="#ffffff" strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.26} />
          </g>
        </g>
      );
      break;
    case "bob":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -58 -24 C -63 6 -60 36 -56 50 L -39 58 L -46 12 C -47 -8 -44 -20 -42 -28 Z" {...s} />
          <path d="M 58 -24 C 63 6 58 36 52 56 L 38 44 L 46 -18 C 45 -24 47 -28 52 -28 Z" {...s} />
          <path
            d="M -58 -22 C -62 -60 -28 -80 2 -80 C 34 -80 62 -60 58 -22 C 42 -34 16 -38 -12 -34 C -30 -32 -46 -26 -58 -22 Z"
            {...s}
          />
          <path d="M -30 -56 Q 4 -69 38 -52" stroke={sheen} strokeWidth={5.2} fill="none" strokeLinecap="round" opacity={0.62} />
          <path d="M -14 -62 Q 6 -67 24 -59" stroke="#ffffff" strokeWidth={1.9} fill="none" strokeLinecap="round" opacity={0.30} />
          <path d="M -52 6 Q -51 28 -48 44 M 50 4 Q 49 26 45 42" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.55} />
          <rect x={24} y={-44} width={18} height={6} rx={2.5} fill="#f2ba48" stroke={INK} strokeWidth={2.2} transform="rotate(14 33 -41)" />
          <line x1={27} y1={-42} x2={39} y2={-39} stroke="#fff6d4" strokeWidth={1.4} strokeLinecap="round" opacity={0.75} />
        </g>
      );
      break;
    case "long":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path
            d={`M -58 6 C -64 -58 -28 -80 2 -80 C 34 -80 64 -58 58 6 C 50 -20 42 -34 22 -38 C 6 -28 -14 -28 -26 -38 C -44 -34 -50 -20 -58 6 Z`}
            {...s}
          />
          <path d="M -28 -56 Q 2 -68 34 -54" stroke={sheen} strokeWidth={5.0} fill="none" strokeLinecap="round" opacity={0.60} />
          <path d="M -16 -62 Q 4 -67 22 -59" stroke="#ffffff" strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.28} />
          <path d="M -36 -38 Q -44 -20 -48 -4 M 36 -38 Q 44 -20 48 -4" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.52} />
        </g>
      );
      break;
    case "ponytail":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d={`M -57 -8 C -62 -58 -26 -78 2 -78 C 34 -78 62 -58 57 -8 C 48 -30 24 -40 0 -40 C -26 -40 -48 -30 -57 -8 Z`} {...s} />
          <path d="M -28 -58 Q 2 -69 32 -56" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
          <path d="M -12 -64 Q 4 -68 20 -61" stroke="#ffffff" strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.28} />
          <ellipse cx={48} cy={-42} rx={8.5} ry={6.5} fill="#e2507a" stroke={INK} strokeWidth={2.8} transform="rotate(-24 48 -42)" />
          <path d="M 44 -45 Q 48 -47 52 -44" stroke="#ffb8ce" strokeWidth={2.0} fill="none" strokeLinecap="round" />
        </g>
      );
      break;
    case "bun":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d={`M -57 -8 C -62 -58 -26 -78 2 -78 C 34 -78 62 -58 57 -8 C 48 -30 24 -40 0 -40 C -26 -40 -48 -30 -57 -8 Z`} {...s} />
          <path d="M -26 -58 Q 0 -68 26 -58" stroke={sheen} strokeWidth={4.6} fill="none" strokeLinecap="round" opacity={0.56} />
        </g>
      );
      break;
    case "mohawk":
      frontNode = (
        <g>
          {gradDef}
          <path d={`M -14 -64 L -10 -106 L 0 -88 L 6 -114 L 14 -90 L 24 -108 L 22 -62 Q 4 -68 -14 -64 Z`} {...s} />
          <path d="M 4 -106 L 4 -72" stroke={sheen} strokeWidth={3.0} strokeLinecap="round" opacity={0.55} />
        </g>
      );
      break;
    case "old":
      frontNode = (
        <g>
          <path d={`M -57 4 C -63 -14 -56 -34 -46 -40 C -40 -24 -48 -10 -49 6 Z`} fill="#e4e6ee" stroke={INK} strokeWidth={3.4} strokeLinejoin="round" />
          <path d={`M 57 4 C 63 -14 56 -34 46 -40 C 40 -24 48 -10 49 6 Z`} fill="#e4e6ee" stroke={INK} strokeWidth={3.4} strokeLinejoin="round" />
          <path d="M -54 -20 Q -52 -10 -51 0 M 54 -20 Q 52 -10 51 0" stroke="#9ea4b4" strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </g>
      );
      break;
    case "sleekBob":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -62 -24 C -68 8 -66 44 -56 64 L -40 58 C -46 34 -48 4 -44 -26 Z" {...s} />
          <path d="M 62 -24 C 68 8 66 44 56 64 L 40 58 C 46 34 48 4 44 -26 Z" {...s} />
          <path
            d="M -62 -20 C -66 -62 -30 -84 0 -84 C 30 -84 66 -62 62 -20 C 44 -32 18 -36 0 -36 C -18 -36 -44 -32 -62 -20 Z"
            {...s}
          />
          <path d="M -30 -59 Q 0 -72 30 -58" stroke={sheen} strokeWidth={5.6} fill="none" strokeLinecap="round" opacity={0.55} />
          <path d="M -22 -48 Q 0 -55 22 -48" stroke={sheen} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.34} />
          <circle cx={-52} cy={42} r={4.6} fill="#f4be36" stroke={INK} strokeWidth={2.2} />
          <circle cx={52} cy={42} r={4.6} fill="#f4be36" stroke={INK} strokeWidth={2.2} />
        </g>
      );
      break;
    case "sideSwept":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -56 -22 C -60 -8 -56 4 -48 -2 L -46 -22 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <path d="M 56 -22 C 60 -8 56 4 48 -2 L 46 -22 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <g transform={`translate(0 -64) scale(1 ${flatScaleY}) translate(0 64)`}>
            <path
              d={`M -57 -14 C -64 -52 -36 -82 6 -86 C 34 -88 58 -76 66 -64 C 54 -54 58 -36 56 -14 C 42 -32 14 -40 -14 -36 C -34 -34 -48 -26 -57 -14 Z`}
              {...s}
            />
            <path d="M -26 -64 Q 10 -78 48 -64" stroke={sheen} strokeWidth={5.4} fill="none" strokeLinecap="round" opacity={0.62} />
            <path d="M -28 -48 Q 8 -58 46 -46 M -10 -38 Q 18 -46 42 -34" stroke={deep} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.58} />
          </g>
        </g>
      );
      break;
    case "wolfCut":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <g transform={`translate(0 -62) scale(1 ${flatScaleY}) translate(0 62)`}>
            <path
              d="M -58 -10 C -66 -42 -50 -68 -28 -80 L -16 -92 L -4 -82 L 14 -94 L 24 -80 C 48 -72 66 -44 58 -10 C 48 -28 38 -42 28 -30 C 18 -44 6 -46 -4 -30 C -16 -44 -32 -42 -42 -28 C -48 -20 -53 -14 -58 -10 Z"
              {...s}
            />
            <path d="M -26 -66 Q 2 -78 30 -64" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.56} />
            <path d="M -26 -50 L -18 -34 M 2 -52 L 4 -34 M 26 -50 L 20 -34" stroke={deep} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.60} />
          </g>
        </g>
      );
      break;
    case "ancientTopknot":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          <path d="M -56 -12 C -62 -56 -26 -76 0 -76 C 26 -76 62 -56 56 -12 C 44 -34 20 -44 0 -44 C -20 -44 -44 -34 -56 -12 Z" {...s} />
          <path d="M -55 -14 C -58 10 -54 28 -48 36 M 55 -14 C 58 10 54 28 48 36" stroke={color} strokeWidth={6.5} fill="none" strokeLinecap="round" />
          <path d="M -55 -14 C -58 10 -54 28 -48 36 M 55 -14 C 58 10 54 28 48 36" stroke={INK} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <path d="M -26 -58 Q 0 -68 26 -58" stroke={sheen} strokeWidth={4.4} fill="none" strokeLinecap="round" opacity={0.55} />
        </g>
      );
      break;
    case "twoBlock":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          {/* Gen-Z Korean/Vietnamese fluffy middle-parted two-block curtain bangs */}
          <g transform={`translate(0 -62) scale(1 ${flatScaleY}) translate(0 62)`}>
            <path
              d="M -58 -12 C -66 -54 -34 -82 0 -82 C 34 -82 66 -54 58 -12 C 46 -22 36 -30 24 -28 C 12 -32 6 -44 0 -52 C -6 -44 -12 -32 -24 -28 C -36 -30 -46 -22 -58 -12 Z"
              {...s}
            />
            <path d="M -32 -60 Q -14 -72 -2 -58 M 32 -60 Q 14 -72 2 -58" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
            <path d="M -28 -44 Q -16 -38 -8 -32 M 28 -44 Q 16 -38 8 -32" stroke={deep} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.58} />
          </g>
        </g>
      );
      break;
    case "highPuff":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          {/* Cute wispy airy bangs framing the round bean face under the high top bun */}
          <path
            d="M -58 -12 C -62 -58 -28 -78 0 -78 C 28 -78 62 -58 58 -12 C 46 -28 34 -36 22 -30 C 12 -38 4 -38 -4 -30 C -14 -38 -28 -36 -40 -28 C -48 -24 -53 -18 -58 -12 Z"
            {...s}
          />
          <path d="M -28 -58 Q 0 -70 28 -58" stroke={sheen} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
          <path d="M -14 -42 L -10 -31 M 12 -42 L 8 -31" stroke={deep} strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.55} />
        </g>
      );
      break;
    case "braids":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          {/* Clean center-parted smooth crown leading into twin braided pigtails */}
          <path
            d="M -58 -8 C -64 -58 -28 -80 0 -80 C 28 -80 64 -58 58 -8 C 46 -28 24 -42 0 -46 C -24 -42 -46 -28 -58 -8 Z"
            {...s}
          />
          <line x1={0} y1={-78} x2={0} y2={-46} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
          <path d="M -34 -58 Q -18 -68 -6 -58 M 6 -58 Q 18 -68 34 -58" stroke={sheen} strokeWidth={4.6} fill="none" strokeLinecap="round" opacity={0.56} />
        </g>
      );
      break;
    case "pompadour":
      frontNode = (
        <g>
          {gradDef}
          {foreheadShadow}
          {/* Sleek high-volume swept Elvis/MC pompadour wave with crisp tapered temples */}
          <path d="M -55 -20 C -58 -8 -54 4 -47 -2 L -46 -20 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <path d="M 55 -20 C 58 -8 54 4 47 -2 L 46 -20 Z" fill={dark} stroke={INK} strokeWidth={3.0} strokeLinejoin="round" />
          <g transform={`translate(0 -58) scale(1 ${flatScaleY}) translate(0 58)`}>
            <path
              d="M -56 -16 C -64 -48 -52 -94 -8 -98 C 28 -102 64 -86 68 -56 C 70 -40 58 -28 54 -16 C 38 -34 10 -42 -22 -38 C -38 -36 -48 -26 -56 -16 Z"
              {...s}
            />
            <path d="M -28 -78 Q 12 -92 48 -72" stroke={sheen} strokeWidth={5.6} fill="none" strokeLinecap="round" opacity={0.64} />
            <path d="M -30 -56 Q 8 -68 48 -50 M -12 -44 Q 16 -52 44 -38" stroke={deep} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.60} />
          </g>
        </g>
      );
      break;
  }
  return frontNode ? <g transform={BEAN_HAIR_FIT}>{frontNode}</g> : null;
};

export const HatShape: React.FC<{ hat: Hat; color?: string; look: number }> = ({ hat, color, look }) => {
  if (hat === "none") return null;
  if (hat === "astronaut") {
    return (
      <g>
        <circle cx={0} cy={0} r={86} fill="rgba(170,215,255,0.22)" stroke={INK} strokeWidth={SW} />
        <path d="M -56 -46 Q -38 -70 -10 -74" stroke="#ffffff" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.78} />
      </g>
    );
  }
  return (
    <g transform="translate(0 7) scale(1.04 0.90)">
      <HatShapeInner hat={hat} color={color} look={look} />
    </g>
  );
};

const HatShapeInner: React.FC<{ hat: Hat; color?: string; look: number }> = ({ hat, color, look }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_]/g, "");
  const s = (fill: string) => ({ fill, stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const });
  const vis = look * 10;
  const crownGrad = (c: string) => {
    const id = `hatg${uid}`;
    return {
      id,
      def: (
        <defs>
          <linearGradient id={id} x1="0.2" y1="0" x2="0.85" y2="1">
            <stop offset="0" stopColor={shade(c, 0.24)} />
            <stop offset="0.48" stopColor={c} />
            <stop offset="1" stopColor={shade(c, -0.26)} />
          </linearGradient>
        </defs>
      ),
    };
  };
  const brimShadow = <path d="M -54 -28 Q 0 -22 54 -28 L 52 -34 Q 0 -28 -52 -34 Z" fill="#221628" opacity={0.18} />;

  switch (hat) {
    case "none":
      return null;
    case "cap": {
      const c = color ?? "#d8342c";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d={`M -62 -28 C -62 -68 -30 -78 0 -78 C 30 -78 62 -68 62 -28 Q 0 -36 -62 -28 Z`} {...s(`url(#${g.id})`)} />
          <path d="M -36 -64 Q -10 -73 24 -66" stroke={shade(c, 0.34)} strokeWidth={4.2} fill="none" strokeLinecap="round" opacity={0.68} />
          <path d="M -4 -78 Q -8 -54 -6 -32 M 24 -72 Q 30 -52 28 -31" stroke={shade(c, -0.32)} strokeWidth={2.0} fill="none" strokeDasharray="4 3" opacity={0.7} />
          <path d={`M ${-48 + vis * 0.7} -30 Q ${12 + vis} -41 ${74 + vis} -24 Q ${24 + vis} -17 ${-48 + vis * 0.7} -24 Z`} {...s(shade(c, -0.18))} />
          <path d={`M ${-34 + vis * 0.7} -28 Q ${14 + vis} -35 ${62 + vis} -24`} stroke={shade(c, 0.16)} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.55} />
          <circle cx={0} cy={-78} r={4.2} {...s(shade(c, -0.14))} />
        </g>
      );
    }
    case "police": {
      const c = color ?? "#1f2e5e";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d={`M -68 -38 C -70 -64 -36 -76 0 -76 C 36 -76 70 -64 68 -38 Q 0 -30 -68 -38 Z`} {...s(`url(#${g.id})`)} />
          <path d="M -60 -38 Q 0 -31 60 -38 L 58 -26 Q 0 -20 -58 -26 Z" {...s(shade(c, -0.28))} />
          <path d="M -56 -34 Q 0 -28 56 -34" stroke="#e9c04a" strokeWidth={2.4} fill="none" opacity={0.85} />
          <path d={`M -48 -24 Q 0 -10 48 -24 Q 0 -6 -48 -24 Z`} {...s("#16151c")} />
          <path d="M -28 -21 Q 0 -14 28 -21" stroke="#64687a" strokeWidth={2.0} fill="none" strokeLinecap="round" opacity={0.6} />
          <path d="M -34 -66 Q 0 -73 34 -66" stroke={shade(c, 0.30)} strokeWidth={3.6} fill="none" strokeLinecap="round" opacity={0.6} />
          <Star x={0} y={-52} r={9.5} />
        </g>
      );
    }
    case "chef":
      return (
        <g>
          {brimShadow}
          <path d="M -56 -34 L -56 -88 C -90 -96 -86 -148 -44 -142 C -40 -180 30 -184 38 -146 C 84 -156 92 -96 56 -88 L 56 -34 Z" {...s("#faf8f4")} />
          <path d="M -42 -128 Q -32 -106 -28 -84 M 0 -142 L 0 -84 M 40 -128 Q 30 -106 26 -84" stroke="#cfd4dc" strokeWidth={2.6} fill="none" strokeLinecap="round" />
          <path d="M -56 -52 L 56 -52" stroke="#d4d8e0" strokeWidth={3.5} />
          <path d="M -56 -34 L 56 -34" stroke={INK} strokeWidth={SW} />
        </g>
      );
    case "bowler": {
      const c = color ?? "#3a2a22";
      const g = crownGrad(c);
      const bandCol = color ? shade(c, 0.30) : "#c8a46a";
      return (
        <g>
          {g.def}
          {brimShadow}
          {/* Curved brim with dark underside and subtle top edge highlight */}
          <ellipse cx={0} cy={-40} rx={74} ry={12} fill={shade(c, -0.32)} stroke={INK} strokeWidth={SW} />
          <path d="M -72 -42 Q 0 -32 72 -42" stroke={shade(c, 0.18)} strokeWidth={2.4} fill="none" opacity={0.55} />
          {/* 3D shaded felt crown */}
          <path d="M -48 -44 C -50 -100 50 -100 48 -44 Z" {...s(`url(#${g.id})`)} />
          <path d="M -30 -82 C -14 -92 10 -92 24 -82" stroke={shade(c, 0.36)} strokeWidth={4.5} fill="none" strokeLinecap="round" opacity={0.48} />
          {/* Silk hatband with subtle sheen & folded knot */}
          <path d="M -48 -53 Q 0 -45 48 -53 L 48 -43 Q 0 -35 -48 -43 Z" fill={bandCol} stroke={INK} strokeWidth={2.6} />
          <path d="M -36 -49 Q 0 -43 36 -49" stroke="#fff5dc" strokeWidth={1.6} fill="none" opacity={0.42} />
          <rect x={-38} y={-52} width={8} height={11} rx={2} fill={shade(bandCol, -0.18)} stroke={INK} strokeWidth={1.8} />
        </g>
      );
    }
    case "cowboy": {
      const c = color ?? "#9a6435";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d="M -104 -40 Q -90 -26 0 -28 Q 90 -26 104 -40 Q 96 -60 70 -48 Q 0 -36 -70 -48 Q -96 -60 -104 -40 Z" {...s(shade(c, -0.10))} />
          <path d="M -50 -44 C -60 -96 -30 -104 -12 -92 Q 0 -100 12 -92 C 30 -104 60 -96 50 -44 Z" {...s(`url(#${g.id})`)} />
          <path d="M -30 -86 Q -10 -94 12 -86" stroke={shade(c, 0.30)} strokeWidth={3.5} fill="none" strokeLinecap="round" opacity={0.5} />
          <path d="M -50 -54 Q 0 -46 50 -54 L 50 -44 Q 0 -36 -50 -44 Z" {...s(shade(c, -0.35))} />
        </g>
      );
    }
    case "hardhat": {
      const c = color ?? "#f5c22a";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d="M -60 -34 C -60 -96 60 -96 60 -34 Z" {...s(`url(#${g.id})`)} />
          <path d="M -36 -76 Q -12 -88 18 -80" stroke="#ffffff" strokeWidth={4.5} fill="none" strokeLinecap="round" opacity={0.52} />
          <path d="M -80 -34 Q 0 -42 80 -34 L 80 -26 Q 0 -32 -80 -26 Z" {...s(shade(c, -0.14))} />
          <path d="M -6 -94 L -6 -36 M 6 -94 L 6 -36" stroke={shade(c, -0.22)} strokeWidth={3.2} />
        </g>
      );
    }
    case "tophat": {
      const c = color ?? "#1c1c22";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <ellipse cx={0} cy={-44} rx={70} ry={12} {...s(shade(c, -0.18))} />
          <rect x={-44} y={-150} width={88} height={106} rx={6} {...s(`url(#${g.id})`)} />
          <rect x={-32} y={-144} width={14} height={92} rx={4} fill="#ffffff" opacity={0.10} />
          <rect x={-44} y={-66} width={88} height={14} fill="#b8302a" stroke={INK} strokeWidth={2.6} />
          <line x1={-40} y1={-62} x2={40} y2={-62} stroke="#ff9a8c" strokeWidth={1.6} opacity={0.4} />
        </g>
      );
    }
    case "beanie": {
      const c = color ?? "#d99a2b";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d="M -66 -30 C -70 -96 70 -96 66 -30 Z" {...s(`url(#${g.id})`)} />
          <path d="M -38 -76 Q 0 -88 38 -74" stroke={shade(c, 0.30)} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.5} />
          <rect x={-70} y={-40} width={140} height={22} rx={10} {...s(shade(c, -0.14))} />
          {[-52, -36, -20, -4, 12, 28, 44].map((x) => (
            <line key={x} x1={x} y1={-38} x2={x} y2={-20} stroke={shade(c, -0.34)} strokeWidth={2.4} />
          ))}
          <circle cx={0} cy={-92} r={12} {...s(c)} />
        </g>
      );
    }
    case "straw": {
      const c = color ?? "#f0d27a";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <ellipse cx={0} cy={-40} rx={104} ry={20} {...s(c)} />
          <ellipse cx={0} cy={-40} rx={86} ry={13} fill="none" stroke={shade(c, -0.22)} strokeWidth={1.8} strokeDasharray="8 6" />
          <path d="M -50 -44 C -54 -96 54 -96 50 -44 Z" {...s(`url(#${g.id})`)} />
          <path d="M -50 -56 Q 0 -48 50 -56 L 50 -44 Q 0 -36 -50 -44 Z" {...s("#2a5bb8")} />
        </g>
      );
    }
    case "captain": {
      const c = color ?? "#21357a";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d="M -70 -36 C -70 -62 -38 -70 0 -70 C 38 -70 70 -62 70 -36 L -70 -36 Z" {...s(`url(#${g.id})`)} />
          <path d="M -70 -42 L 70 -42 L 70 -36 L -70 -36 Z" {...s(shade(c, -0.35))} />
          <path d="M -62 -46 L 62 -46" stroke="#e9c04a" strokeWidth={4.2} fill="none" strokeLinecap="round" />
          <circle cx={0} cy={-54} r={8} fill="#ffffff" stroke={INK} strokeWidth={2.4} />
          <circle cx={0} cy={-54} r={4} fill="#d8342c" />
        </g>
      );
    }
    case "pirate": {
      const c = color ?? "#1d1d24";
      return (
        <g>
          {brimShadow}
          <path d="M -104 -34 Q -70 -120 0 -116 Q 70 -120 104 -34 Q 0 -60 -104 -34 Z" {...s(c)} />
          <path d="M -94 -40 Q 0 -64 94 -40" stroke="#e9c04a" strokeWidth={4.5} fill="none" />
          <circle cx={0} cy={-80} r={11} fill="#fff" stroke={INK} strokeWidth={2.6} />
          <path d="M -12 -66 L 12 -60 M 12 -66 L -12 -60" stroke="#fff" strokeWidth={3.6} />
        </g>
      );
    }
    case "crown": {
      const c = color ?? "#f2c230";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          <path d="M -50 -40 L -58 -104 L -28 -76 L 0 -114 L 28 -76 L 58 -104 L 50 -40 Z" {...s(`url(#${g.id})`)} />
          <circle cx={0} cy={-66} r={6} fill="#e23b4a" stroke={INK} strokeWidth={2} />
          <circle cx={-28} cy={-58} r={4.5} fill="#38bdf8" stroke={INK} strokeWidth={1.8} />
          <circle cx={28} cy={-58} r={4.5} fill="#38bdf8" stroke={INK} strokeWidth={1.8} />
        </g>
      );
    }
    case "helmet": {
      const c = color ?? "#6b7a5a";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {brimShadow}
          <path d="M -74 -24 C -74 -104 74 -104 74 -24 Q 0 -38 -74 -24 Z" {...s(`url(#${g.id})`)} />
          <path d="M -40 -84 Q 0 -94 40 -84" stroke={shade(c, 0.30)} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.6} />
        </g>
      );
    }
    case "beret": {
      // Sculpted plush wool beret with soft crown gradient, draped side folds, band rim & tiny stem (replaces flat yellow pancake!)
      const c = color ?? "#b8263a";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          {/* Subtle shadow under beret band */}
          <path d="M -62 -38 Q 0 -32 62 -40 L 60 -46 Q 0 -38 -60 -44 Z" fill="#261828" opacity={0.22} />
          {/* Little classic beret stem */}
          <path d="M -4 -90 Q 0 -99 6 -94" stroke={shade(c, -0.30)} strokeWidth={4.2} fill="none" strokeLinecap="round" />
          {/* Plush sculpted wool dome */}
          <path d="M -66 -42 C -82 -88 46 -102 82 -58 Q 68 -38 -66 -42 Z" {...s(`url(#${g.id})`)} />
          {/* Soft fabric drape fold & warm top highlight */}
          <path d="M -42 -76 Q 2 -88 44 -72" stroke={shade(c, 0.36)} strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.58} />
          <path d="M -52 -52 Q 8 -58 64 -52" stroke={shade(c, -0.26)} strokeWidth={2.6} fill="none" strokeLinecap="round" opacity={0.55} />
          {/* Tailored darker headband rim */}
          <path d="M -60 -42 Q 4 -36 66 -46 L 62 -39 Q 4 -30 -58 -36 Z" fill={shade(c, -0.24)} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
        </g>
      );
    }
    case "headphones": {
      const c = color ?? "#26304a";
      return (
        <g>
          <path d="M -70 -6 C -82 -110 82 -110 70 -6" stroke={INK} strokeWidth={14} fill="none" />
          <path d="M -70 -6 C -82 -110 82 -110 70 -6" stroke={c} strokeWidth={8} fill="none" />
          <path d="M -40 -74 Q 0 -90 40 -74" stroke={shade(c, 0.35)} strokeWidth={2.6} fill="none" strokeLinecap="round" opacity={0.65} />
          <rect x={-86} y={-30} width={26} height={50} rx={12} {...s(c)} />
          <rect x={60} y={-30} width={26} height={50} rx={12} {...s(c)} />
        </g>
      );
    }
    case "graduation":
      return (
        <g>
          {brimShadow}
          <path d="M -58 -40 L -58 -62 Q 0 -74 58 -62 L 58 -40 Z" {...s("#1c1c24")} />
          <path d="M -100 -74 L 0 -100 L 100 -74 L 0 -50 Z" {...s("#262834")} />
          <path d="M 60 -66 L 70 -24" stroke="#f2c230" strokeWidth={3.6} strokeLinecap="round" />
        </g>
      );
    case "nurse":
      return (
        <g>
          <path d="M -48 -50 L -40 -90 L 40 -90 L 48 -50 Z" {...s("#fbfbf8")} />
          <path d="M -6 -82 h 12 v 8 h 8 v 12 h -8 v 8 h -12 v -8 h -8 v -12 h 8 Z" fill="#e23b4a" />
        </g>
      );
    case "astronaut":
      return (
        <g>
          <circle cx={0} cy={0} r={92} fill="rgba(170,215,255,0.22)" stroke={INK} strokeWidth={SW} />
          <path d="M -60 -50 Q -40 -76 -10 -80" stroke="#ffffff" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.78} />
        </g>
      );
    case "bandana": {
      const c = color ?? "#2a6fd6";
      const g = crownGrad(c);
      return (
        <g>
          {g.def}
          <path d="M -68 -18 C -70 -80 70 -80 68 -18 Q 0 -34 -68 -18 Z" {...s(`url(#${g.id})`)} />
          <path d="M 64 -26 L 92 -8 L 80 -36 Z" {...s(shade(c, -0.14))} />
          {[-40, -10, 20, 46].map((x) => (
            <circle key={x} cx={x} cy={-50} r={3.5} fill="#fff" opacity={0.85} />
          ))}
        </g>
      );
    }
  }
  return null;
};

export const Star: React.FC<{ x: number; y: number; r: number; fill?: string }> = ({ x, y, r, fill = "#f2c230" }) => {
  const pts = Array.from({ length: 10 }).map((_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`;
  });
  return <polygon points={pts.join(" ")} fill={fill} stroke={INK} strokeWidth={2.0} strokeLinejoin="round" />;
};
