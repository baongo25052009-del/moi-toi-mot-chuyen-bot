import React from "react";
import { INK, shade } from "../theme";
import type { HAIR, HATS } from "../catalog";

export type Hair = (typeof HAIR)[number];
export type Hat = (typeof HATS)[number];

const R = 68;
const SW = 5.5;

// Hair is drawn ON TOP of the angular sculpted head silhouette (width ~±55, crown -68, chin +68).
export const HairShape: React.FC<{ hair: Hair; color: string; look: number; behind?: boolean; flatten?: number }> = ({
  hair, color, look, behind, flatten = 0,
}) => {
  const dark = shade(color, -0.28);
  const hi = shade(color, 0.28);
  const s = { fill: color, stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const lx = look * 6;
  const flatScaleY = 1 - Math.max(0, Math.min(1, flatten)) * 0.72;

  if (behind) {
    if (hair === "long") {
      return (
        <path
          d={`M -56 -18 C -72 28 -68 78 -50 108 L 50 108 C 68 78 72 28 56 -18 Z`}
          {...s}
          fill={dark}
        />
      );
    }
    if (hair === "bob") {
      return (
        <path
          d={`M -58 -14 C -74 20 -68 58 -48 74 L -26 66 L 26 66 L 50 74 C 70 58 72 20 56 -14 Z`}
          {...s}
          fill={dark}
        />
      );
    }
    if (hair === "messy" || hair === "spiky") {
      return (
        <path
          d={`M -56 -8 L -68 20 L -46 34 L -56 50 L -32 46 L 44 38 L 62 12 L 52 -16 Z`}
          {...s}
          fill={dark}
        />
      );
    }
    if (hair === "ponytail") return <path d={`M 42 -42 Q 102 -30 88 42 Q 82 66 64 72 Q 82 20 44 -10 Z`} {...s} />;
    if (hair === "bun") return <circle cx={0} cy={-78} r={24} {...s} />;
    return null;
  }

  switch (hair) {
    case "none":
      return null;
    case "short":
      return (
        <g>
          <path d={`M -56 -10 C -62 -56 -28 -78 2 -78 C 34 -78 62 -58 56 -14 L 46 -32 L 26 -24 L ${10 + lx} -38 L -14 -24 L -34 -36 L -50 -16 Z`} {...s} />
          <path d={`M -28 -58 Q -4 -68 24 -58`} stroke={hi} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.75} />
        </g>
      );
    case "parted":
      return (
        <g>
          <path d={`M -56 -8 C -64 -58 -26 -80 4 -80 C 36 -80 64 -56 56 -10 C 48 -28 34 -42 ${12 + lx} -38 C -8 -36 -38 -28 -56 -8 Z`} {...s} />
          <path d={`M ${-14 + lx} -78 Q ${-20 + lx} -58 ${-12 + lx} -40`} stroke={INK} strokeWidth={3.8} fill="none" strokeLinecap="round" />
          <path d={`M 14 -64 Q 34 -60 46 -44`} stroke={hi} strokeWidth={4.5} fill="none" strokeLinecap="round" opacity={0.8} />
        </g>
      );
    case "spiky":
      return (
        <g>
          {/* Solid base cap covering crown cleanly even when flattened */}
          <path d="M -56 -12 C -62 -56 -28 -74 0 -74 C 30 -74 62 -56 56 -16 L 44 -34 L 24 -24 L 8 -40 L -14 -24 L -34 -36 L -48 -14 Z" {...s} />
          <g transform={`translate(0 -66) scale(1 ${1 - Math.max(0, Math.min(1, flatten)) * 0.55}) translate(0 66)`}>
            <path d="M -56 -22 L -74 -36 L -52 -46 L -60 -80 L -26 -64 L -12 -100 L 14 -72 L 46 -94 L 44 -58 L 76 -62 L 56 -24 Q 0 -46 -56 -22 Z" {...s} />
            <path d="M -26 -62 Q 0 -76 30 -60" stroke={hi} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.78} />
          </g>
        </g>
      );
    case "messy": {
      // Signature dynamic anime-cartoon swept messy hair: solid crown + smooth layered bangs above brows,
      // separate sideburn tufts so bounding box never spans across eyes, while crown spikes compress on bonk!
      const spikeScale = 1 - Math.max(0, Math.min(1, flatten)) * 0.56;
      return (
        <g>
          {/* Separate left & right temple sideburn locks */}
          <path d="M -56 -24 L -59 -4 L -48 -14 L -45 -24 Z" {...s} />
          <path d="M 56 -24 L 58 -6 L 47 -16 L 44 -24 Z" {...s} />
          {/* Animated crown spikes (squash gently on bonk while keeping top >= -72!) */}
          <g transform={`translate(0 -66) scale(1 ${spikeScale}) translate(0 66)`}>
            <path
              d="M -56 -24 L -72 -32 L -56 -44 L -66 -72 L -36 -66 L -34 -92 L -6 -76 L 14 -98 L 28 -74 L 62 -86 L 52 -56 L 78 -56 L 56 -24 Z"
              {...s}
            />
          </g>
          {/* Solid upper crown & crisp layered bangs (entire path stays cleanly above brows!) */}
          <path
            d="M -57 -22 C -60 -56 -30 -72 2 -72 C 34 -72 60 -56 56 -22 Q 48 -32 42 -32 Q 34 -22 26 -24 Q 19 -36 12 -36 Q 2 -24 -8 -24 Q -17 -36 -26 -36 Q -35 -24 -42 -24 Q -50 -30 -57 -22 Z"
            {...s}
          />
          <path d="M -32 -58 Q -2 -68 34 -58" stroke={hi} strokeWidth={5.5} fill="none" strokeLinecap="round" opacity={0.76} />
          <path d="M -18 -46 L -4 -36 M 18 -48 L 32 -38" stroke={dark} strokeWidth={3.2} fill="none" strokeLinecap="round" />
        </g>
      );
    }
    case "curly":
      return (
        <g {...s}>
          {[-48, -28, -8, 12, 32, 50].map((x, i) => (
            <circle key={i} cx={x} cy={-50 - (i % 2) * 14 + Math.abs(x) * 0.16} r={20} />
          ))}
          <path d={`M -56 -20 C -34 -34 34 -34 56 -20 L 52 -48 L -52 -48 Z`} stroke="none" />
        </g>
      );
    case "bob":
      // Sleek asymmetrical angled petrol-teal bob: separate cheek-framing side locks + smooth crown bangs above brows + brass hairclip!
      return (
        <g>
          {/* Left & right sculpted cheek-framing bob locks */}
          <path d="M -58 -24 C -62 6 -60 34 -58 48 L -40 58 L -46 12 C -47 -8 -44 -20 -42 -28 Z" {...s} />
          <path d="M 58 -24 C 62 6 58 36 52 56 L 38 44 L 46 -18 C 45 -24 47 -28 52 -28 Z" {...s} />
          {/* Sculpted top crown & smooth asymmetrical swept bangs (stays cleanly above brows!) */}
          <path
            d="M -58 -22 C -62 -60 -28 -80 2 -80 C 34 -80 62 -60 58 -22 Q 40 -34 16 -36 Q 0 -36 -12 -34 Q -20 -24 -25 -24 Q -29 -34 -34 -36 Q -48 -32 -58 -22 Z"
            {...s}
          />
          <path d="M -28 -58 Q 4 -70 36 -54" stroke={hi} strokeWidth={5.5} fill="none" strokeLinecap="round" opacity={0.82} />
          {/* Signature crisp brass hairclip */}
          <rect x={24} y={-44} width={18} height={6} rx={2.5} fill="#f2ba48" stroke={INK} strokeWidth={2.8} transform="rotate(14 33 -41)" />
        </g>
      );
    case "long":
      return (
        <g>
          <path
            d={`M -58 6 C -64 -58 -28 -80 2 -80 C 34 -80 64 -58 58 6 C 50 -20 42 -34 22 -38 C 6 -28 -14 -28 -26 -38 C -44 -34 -50 -20 -58 6 Z`}
            {...s}
          />
          <path d="M -26 -58 Q 2 -68 32 -56" stroke={hi} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.78} />
        </g>
      );
    case "ponytail":
      return (
        <g>
          <path d={`M -57 -8 C -62 -58 -26 -78 2 -78 C 34 -78 62 -58 57 -8 C 48 -30 24 -40 0 -40 C -26 -40 -48 -30 -57 -8 Z`} {...s} />
          <circle cx={48} cy={-42} r={8} fill="#e2507a" stroke={INK} strokeWidth={3.8} />
        </g>
      );
    case "bun":
      return <path d={`M -57 -8 C -62 -58 -26 -78 2 -78 C 34 -78 62 -58 57 -8 C 48 -30 24 -40 0 -40 C -26 -40 -48 -30 -57 -8 Z`} {...s} />;
    case "mohawk":
      return <path d={`M -14 -64 L -10 -106 L 0 -88 L 6 -114 L 14 -90 L 24 -108 L 22 -62 Q 4 -68 -14 -64 Z`} {...s} />;
    case "old":
      return (
        <g {...s} fill="#e8e8ee">
          <path d={`M -58 4 C -64 -14 -56 -34 -46 -40 C -40 -24 -48 -10 -50 6 Z`} />
          <path d={`M 58 4 C 64 -14 56 -34 46 -40 C 40 -24 48 -10 50 6 Z`} />
        </g>
      );
  }
  return null;
};

export const HatShape: React.FC<{ hat: Hat; color?: string; look: number }> = ({ hat, color, look }) => {
  const s = (fill: string) => ({ fill, stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const });
  const vis = look * 10;
  switch (hat) {
    case "none":
      return null;
    case "cap": {
      // Snug, properly proportioned baseball cap (fixes oversized balloon cap from v4)
      const c = color ?? "#d8342c";
      return (
        <g>
          <path d={`M -62 -28 C -62 -68 -30 -78 0 -78 C 30 -78 62 -68 62 -28 Q 0 -36 -62 -28 Z`} {...s(c)} />
          <path d="M -36 -64 Q -10 -73 24 -66" stroke={shade(c, 0.28)} strokeWidth={4.5} fill="none" strokeLinecap="round" opacity={0.75} />
          <path d={`M ${-48 + vis * 0.7} -30 Q ${12 + vis} -41 ${74 + vis} -24 Q ${24 + vis} -17 ${-48 + vis * 0.7} -24 Z`} {...s(shade(c, -0.18))} />
          <path d="M -4 -78 Q -8 -54 -6 -32" stroke={shade(c, -0.3)} strokeWidth={3} fill="none" />
          <circle cx={0} cy={-78} r={4.5} {...s(shade(c, -0.1))} />
        </g>
      );
    }
    case "police": {
      // Properly scaled officer cap (~1.05x head width, never an oversized saucer)
      const c = color ?? "#1f2e5e";
      return (
        <g>
          <path d={`M -68 -38 C -70 -64 -36 -76 0 -76 C 36 -76 70 -64 68 -38 Q 0 -30 -68 -38 Z`} {...s(c)} />
          <path d="M -60 -38 Q 0 -31 60 -38 L 58 -26 Q 0 -20 -58 -26 Z" {...s(shade(c, -0.28))} />
          <path d={`M -48 -24 Q 0 -10 48 -24 Q 0 -6 -48 -24 Z`} {...s("#16151c")} />
          <path d="M -34 -66 Q 0 -73 34 -66" stroke={shade(c, 0.25)} strokeWidth={4} fill="none" strokeLinecap="round" />
          <Star x={0} y={-52} r={9.5} />
        </g>
      );
    }
    case "chef":
      return (
        <g>
          <path d="M -56 -34 L -56 -88 C -90 -96 -86 -148 -44 -142 C -40 -180 30 -184 38 -146 C 84 -156 92 -96 56 -88 L 56 -34 Z" {...s("#ffffff")} />
          <path d="M -56 -52 L 56 -52" stroke="#d8d8d8" strokeWidth={4} />
          <path d="M -20 -88 L -20 -54 M 20 -88 L 20 -54" stroke="#dcdcdc" strokeWidth={4} />
          <path d="M -56 -34 L 56 -34" stroke={INK} strokeWidth={SW} />
        </g>
      );
    case "bowler": {
      const c = color ?? "#3a2a22";
      return (
        <g>
          <ellipse cx={0} cy={-42} rx={74} ry={12} {...s(c)} />
          <path d="M -48 -44 C -50 -100 50 -100 48 -44 Z" {...s(c)} />
          <path d="M -48 -52 Q 0 -44 48 -52 L 48 -44 Q 0 -36 -48 -44 Z" fill={color ? shade(c, 0.3) : "#c8a46a"} stroke={INK} strokeWidth={3} />
        </g>
      );
    }
    case "cowboy": {
      const c = color ?? "#9a6435";
      return (
        <g>
          <path d="M -104 -40 Q -90 -26 0 -28 Q 90 -26 104 -40 Q 96 -60 70 -48 Q 0 -36 -70 -48 Q -96 -60 -104 -40 Z" {...s(c)} />
          <path d="M -50 -44 C -60 -96 -30 -104 -12 -92 Q 0 -100 12 -92 C 30 -104 60 -96 50 -44 Z" {...s(c)} />
          <path d="M -50 -54 Q 0 -46 50 -54 L 50 -44 Q 0 -36 -50 -44 Z" {...s(shade(c, -0.35))} />
        </g>
      );
    }
    case "hardhat": {
      const c = color ?? "#f5c22a";
      return (
        <g>
          <path d="M -60 -34 C -60 -96 60 -96 60 -34 Z" {...s(c)} />
          <path d="M -80 -34 Q 0 -42 80 -34 L 80 -26 Q 0 -32 -80 -26 Z" {...s(shade(c, -0.1))} />
          <path d="M 0 -94 L 0 -36" stroke={shade(c, -0.25)} strokeWidth={8} />
        </g>
      );
    }
    case "tophat": {
      const c = color ?? "#1c1c22";
      return (
        <g>
          <ellipse cx={0} cy={-44} rx={70} ry={12} {...s(c)} />
          <rect x={-44} y={-150} width={88} height={106} rx={6} {...s(c)} />
          <rect x={-44} y={-66} width={88} height={14} fill="#b8302a" stroke={INK} strokeWidth={3} />
        </g>
      );
    }
    case "beanie": {
      const c = color ?? "#d99a2b";
      return (
        <g>
          <path d="M -66 -30 C -70 -96 70 -96 66 -30 Z" {...s(c)} />
          <rect x={-70} y={-40} width={140} height={22} rx={10} {...s(shade(c, -0.15))} />
          {[-50, -30, -10, 10, 30, 50].map((x) => (
            <line key={x} x1={x} y1={-38} x2={x} y2={-21} stroke={shade(c, -0.35)} strokeWidth={3} />
          ))}
          <circle cx={0} cy={-92} r={12} {...s(c)} />
        </g>
      );
    }
    case "straw": {
      const c = color ?? "#f0d27a";
      return (
        <g>
          <ellipse cx={0} cy={-40} rx={104} ry={20} {...s(c)} />
          <path d="M -50 -44 C -54 -96 54 -96 50 -44 Z" {...s(c)} />
          <path d="M -50 -56 Q 0 -48 50 -56 L 50 -44 Q 0 -36 -50 -44 Z" {...s("#2a5bb8")} />
        </g>
      );
    }
    case "captain": {
      // REF round 5: Ricks officer-cap ratio (measured from ref_burglar20_interior):
      // width ~1.0-1.1x face width (face R=68 -> cap +-70), height ~0.25x face height
      // (top -70, brim -36 = 34 tall), level brim, flat gold arc, small roundel.
      // The old cap was 200 wide / 76 tall with the bottom edge arching up (bicorne).
      const c = color ?? "#21357a";
      return (
        <g>
          <path d="M -70 -36 C -70 -62 -38 -70 0 -70 C 38 -70 70 -62 70 -36 L -70 -36 Z" {...s(c)} />
          <path d="M -70 -42 L 70 -42 L 70 -36 L -70 -36 Z" {...s(shade(c, -0.35))} />
          <path d="M -62 -46 L 62 -46" stroke="#e9c04a" strokeWidth={5} fill="none" strokeLinecap="round" />
          <circle cx={0} cy={-54} r={8} fill="#ffffff" stroke={INK} strokeWidth={3} />
          <circle cx={0} cy={-54} r={4} fill="#d8342c" />
        </g>
      );
    }
    case "pirate": {
      const c = color ?? "#1d1d24";
      return (
        <g>
          <path d="M -104 -34 Q -70 -120 0 -116 Q 70 -120 104 -34 Q 0 -60 -104 -34 Z" {...s(c)} />
          <path d="M -94 -40 Q 0 -64 94 -40" stroke="#e9c04a" strokeWidth={5} fill="none" />
          <circle cx={0} cy={-80} r={11} fill="#fff" stroke={INK} strokeWidth={3} />
          <path d="M -12 -66 L 12 -60 M 12 -66 L -12 -60" stroke="#fff" strokeWidth={4} />
        </g>
      );
    }
    case "crown":
      return (
        <path d="M -50 -40 L -58 -104 L -28 -76 L 0 -114 L 28 -76 L 58 -104 L 50 -40 Z" {...s(color ?? "#f2c230")} />
      );
    case "helmet": {
      const c = color ?? "#6b7a5a";
      return (
        <g>
          <path d="M -74 -24 C -74 -104 74 -104 74 -24 Q 0 -38 -74 -24 Z" {...s(c)} />
          <path d="M -40 -84 Q 0 -94 40 -84" stroke={shade(c, 0.25)} strokeWidth={4} fill="none" />
        </g>
      );
    }
    case "beret": {
      const c = color ?? "#b8263a";
      return <path d="M -70 -42 C -84 -92 50 -104 84 -60 Q 72 -40 -70 -42 Z" {...s(c)} />;
    }
    case "headphones": {
      const c = color ?? "#26304a";
      return (
        <g>
          <path d="M -70 -6 C -82 -110 82 -110 70 -6" stroke={INK} strokeWidth={16} fill="none" />
          <path d="M -70 -6 C -82 -110 82 -110 70 -6" stroke={c} strokeWidth={9} fill="none" />
          <rect x={-86} y={-30} width={26} height={50} rx={12} {...s(c)} />
          <rect x={60} y={-30} width={26} height={50} rx={12} {...s(c)} />
        </g>
      );
    }
    case "graduation":
      return (
        <g>
          <path d="M -58 -40 L -58 -62 Q 0 -74 58 -62 L 58 -40 Z" {...s("#1c1c24")} />
          <path d="M -100 -74 L 0 -100 L 100 -74 L 0 -50 Z" {...s("#1c1c24")} />
          <path d="M 60 -66 L 70 -24" stroke="#f2c230" strokeWidth={4} />
        </g>
      );
    case "nurse":
      return (
        <g>
          <path d="M -48 -50 L -40 -90 L 40 -90 L 48 -50 Z" {...s("#ffffff")} />
          <path d="M -6 -82 h 12 v 8 h 8 v 12 h -8 v 8 h -12 v -8 h -8 v -12 h 8 Z" fill="#e23b4a" />
        </g>
      );
    case "astronaut":
      return (
        <g>
          <circle cx={0} cy={0} r={92} fill="rgba(170,215,255,0.25)" stroke={INK} strokeWidth={SW} />
          <path d="M -60 -50 Q -40 -76 -10 -80" stroke="#ffffff" strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.8} />
        </g>
      );
    case "bandana": {
      const c = color ?? "#2a6fd6";
      return (
        <g>
          <path d="M -68 -18 C -70 -80 70 -80 68 -18 Q 0 -34 -68 -18 Z" {...s(c)} />
          <path d="M 64 -26 L 92 -8 L 80 -36 Z" {...s(c)} />
          {[-40, -10, 20, 46].map((x) => (
            <circle key={x} cx={x} cy={-50} r={4} fill="#fff" />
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
  return <polygon points={pts.join(" ")} fill={fill} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />;
};
