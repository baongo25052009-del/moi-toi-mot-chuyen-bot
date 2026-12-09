// v11 Auto-Thumbnail Studio (1280x720 / 16:9)
// Combines Rick's Clips / Beanmen 3D white-head stickmen & 3D open-world biomes
// with Giáo Sư Bút high-CTR viral thumbnail psychology:
//   - Giant bold 3-5 word top headline (White + Accent Yellow, thick stroke) that COMPLETES the twist
//   - High-contrast Blue vs Yellow hero close-ups with rim-glow separation
//   - Optional VS diagonal lightning split, floating callout (+2.000đ / ĐỪNG MỞ!), and safe bottom-left badge
//   - Bottom-right corner intentionally left unobstructed for YouTube's duration pill (e.g. 08:42)!
import React from "react";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { Character } from "../character/Character";
import type { Pose } from "../character/poses";
import type { Expression } from "../character/faces";
import { drawProp, HELD, type PropType } from "../scene/props/Props";
import { gradeFilterFor } from "../scene/Scene";
import { CANVAS, Location3D } from "../location3d/Location3D";
import { PostChain } from "../location3d/PostChain";
import { inferLightPreset, type LightName } from "../location3d/lights";
import type { LocationData, Objects } from "../location3d/schema";
import type { View } from "../location3d/stage";
import type { Character as CharDef, Story } from "../schema";
import { FONT } from "../font";
import { INK } from "../theme";

export const THUMB_W = 1280;
export const THUMB_H = 720;

export type ThumbnailProps = {
  story: Story;
  location?: LocationData | null;
  objects?: Objects;
};

const defaultChar = (color: string, name: string): CharDef => ({
  name,
  color,
  outfit: "hoodie",
  hair: "none",
  hairColor: "#2c2420",
  hat: "none",
  skin: "#f7f5f2",
  badge: false,
  mustache: false,
  beard: false,
  glasses: "none",
  build: "normal",
  lashes: false,
});

const renderHeldProp = (prop: PropType | undefined, label?: string) => {
  if (!prop) return undefined;
  const h = HELD[prop] ?? { dx: 0, dy: 0, s: 0.35 };
  const dx = "x" in h ? h.x : (h.dx ?? 0);
  const dy = "y" in h ? h.y : h.dy;
  const rot = "r" in h ? h.r : 0;
  return (
    <g transform={`translate(${dx} ${dy}) rotate(${rot}) scale(${h.s})`}>
      {drawProp(prop, { t: 0.4, seed: 0.3, scale: 1, label })}
    </g>
  );
};

export const ThumbnailStudio: React.FC<ThumbnailProps> = ({ story, location, objects = {} }) => {
  const cfg = story.thumbnail;
  const castEntries = Object.entries(story.cast ?? {});
  const leftId = cfg?.leftActor ?? castEntries[0]?.[0] ?? "ban";
  const rightId = cfg?.rightActor ?? castEntries[1]?.[0];
  const leftChar: CharDef = story.cast?.[leftId] ?? defaultChar("#2d7ce6", "BẠN");
  const rightChar: CharDef | undefined = rightId ? (story.cast?.[rightId] ?? defaultChar("#f5c230", "CRUSH")) : undefined;

  const mode = cfg?.mode ?? "twist";
  const headlineWhite = (cfg?.headlineWhite ?? story.title.slice(0, 18)).toUpperCase();
  const headlineAccent = cfg?.headlineAccent?.toUpperCase();
  const accentColor = cfg?.accentColor ?? "#ffe600";
  const light: LightName | undefined = cfg?.light ?? (location ? inferLightPreset(location) : undefined);

  // Camera aimed into the 3D location slightly lower & wider so background environment has heroic depth behind duo
  const view: View | null = location
    ? {
        from: [location.camera.from[0] * 0.85, Math.max(1.35, location.camera.from[1] - 0.12), location.camera.from[2] * 0.9],
        look: [location.camera.look[0], location.camera.look[1] + 0.15, location.camera.look[2]],
        fov: Math.min(58, (location.camera.fov ?? 50) + 4),
        roll: mode === "versus" ? -2.2 : mode === "survival" ? -1.4 : 0,
      }
    : null;

  // Responsive headline font size so 2-6 punchy Vietnamese words always fill top cleanly with zero clipping
  const combinedLen = headlineWhite.length + (headlineAccent ? headlineAccent.length + 1 : 0);
  const headSize = combinedLen > 24 ? 72 : combinedLen > 18 ? 86 : combinedLen > 13 ? 100 : 114;

  const leftPose: Pose = (cfg?.leftPose as Pose) ?? (mode === "versus" ? "pointBrain" : mode === "survival" ? "hugSelf" : "jawDrop");
  const rightPose: Pose = (cfg?.rightPose as Pose) ?? (mode === "versus" ? "chinSmug" : mode === "twist" ? "blushShy" : "reachGlass");
  const leftExpr: Expression = (cfg?.leftExpression as Expression) ?? (mode === "versus" ? "genius" : mode === "survival" ? "scared" : "shocked");
  const rightExpr: Expression = (cfg?.rightExpression as Expression) ?? (mode === "versus" ? "smug" : mode === "twist" ? "love" : "zombieSad");
  const leftHeld = renderHeldProp(cfg?.leftHolding as PropType | undefined, cfg?.holdingLabel);
  const rightHeld = renderHeldProp(cfg?.rightHolding as PropType | undefined, cfg?.holdingLabel);

  // Waist-up hero close-up scale (2.02x = huge readable white heads & wide center gap for twist callout!)
  const heroScale = rightChar ? 2.02 : 2.34;
  const leftX = rightChar ? 300 : 460;
  const rightX = 980;
  const footY = 895;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0c1220", overflow: "hidden" }}>
      {/* 1. REAL Rick's Clips 3D Open-World Backdrop with subtle contrast boost */}
      <AbsoluteFill style={{ filter: `${gradeFilterFor(cfg?.grade, "3d")} contrast(1.08) saturate(1.16)` }}>
        {location && view ? (
          <ThreeCanvas width={THUMB_W} height={THUMB_H} {...CANVAS}>
            <Location3D location={location} objects={objects} view={view} time={1.2} light={light} postInk />
            <PostChain />
          </ThreeCanvas>
        ) : (
          <svg viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} width={THUMB_W} height={THUMB_H}>
            <defs>
              <linearGradient id="tbFallback" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1b3a78" />
                <stop offset="50%" stopColor="#1c2340" />
                <stop offset="100%" stopColor="#462848" />
              </linearGradient>
            </defs>
            <rect width={THUMB_W} height={THUMB_H} fill="url(#tbFallback)" />
          </svg>
        )}
      </AbsoluteFill>

      {/* 2. Dramatic Lighting Scrim, Split Lightning (versus mode) & Hero Rim Glow */}
      <AbsoluteFill>
        <svg viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} width={THUMB_W} height={THUMB_H} style={{ overflow: "visible" }}>
          <defs>
            {/* Top dark vignette so giant headline pops at 100% contrast on phone screens */}
            <linearGradient id="topScrim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#070a14" stopOpacity={0.86} />
              <stop offset="32%" stopColor="#070a14" stopOpacity={0.38} />
              <stop offset="60%" stopColor="#070a14" stopOpacity={0} />
              <stop offset="100%" stopColor="#070a14" stopOpacity={0.42} />
            </linearGradient>
            <radialGradient id="leftAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={leftChar.color} stopOpacity={0.62} />
              <stop offset="55%" stopColor={leftChar.color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={leftChar.color} stopOpacity={0} />
            </radialGradient>
            <radialGradient id="rightAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={rightChar?.color ?? "#facc15"} stopOpacity={0.62} />
              <stop offset="55%" stopColor={rightChar?.color ?? "#facc15"} stopOpacity={0.22} />
              <stop offset="100%" stopColor={rightChar?.color ?? "#facc15"} stopOpacity={0} />
            </radialGradient>
            <filter id="heroPop" x="-18%" y="-18%" width="136%" height="136%">
              <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#000000" floodOpacity="0.65" />
            </filter>
            <filter id="textShadow" x="-15%" y="-25%" width="130%" height="160%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#000000" floodOpacity="0.88" />
            </filter>
          </defs>

          <rect width={THUMB_W} height={THUMB_H} fill="url(#topScrim)" />

          {/* v12 Ultra-CTR subtle radial speed-burst energy rays focusing eye onto duo */}
          <g opacity={0.14}>
            {Array.from({ length: 18 }).map((_, i) => {
              const a0 = (i / 18) * Math.PI * 2;
              const a1 = a0 + 0.085;
              const r = 920;
              const cx = THUMB_W * 0.5, cy = THUMB_H * 0.56;
              return (
                <polygon
                  key={`ray${i}`}
                  points={`${cx},${cy} ${(cx + Math.cos(a0) * r).toFixed(1)},${(cy + Math.sin(a0) * r).toFixed(1)} ${(cx + Math.cos(a1) * r).toFixed(1)},${(cy + Math.sin(a1) * r).toFixed(1)}`}
                  fill={i % 2 === 0 ? "#ffffff" : accentColor}
                />
              );
            })}
          </g>

          {/* Optional VS split tint & blazing central lightning bolt */}
          {mode === "versus" && (
            <g>
              <polygon points={`0,0 ${THUMB_W * 0.54},0 ${THUMB_W * 0.46},${THUMB_H} 0,${THUMB_H}`} fill={leftChar.color} opacity={0.22} />
              <polygon points={`${THUMB_W * 0.54},0 ${THUMB_W},0 ${THUMB_W},${THUMB_H} ${THUMB_W * 0.46},${THUMB_H}`} fill={rightChar?.color ?? "#facc15"} opacity={0.22} />
              <path
                d={`M ${THUMB_W * 0.52} 140 L ${THUMB_W * 0.47} 320 L ${THUMB_W * 0.53} 355 L ${THUMB_W * 0.46} 550 L ${THUMB_W * 0.51} 585 L ${THUMB_W * 0.45} ${THUMB_H}`}
                fill="none"
                stroke="#ffe600"
                strokeWidth={18}
                strokeLinejoin="round"
                opacity={0.45}
              />
              <path
                d={`M ${THUMB_W * 0.52} 140 L ${THUMB_W * 0.47} 320 L ${THUMB_W * 0.53} 355 L ${THUMB_W * 0.46} 550 L ${THUMB_W * 0.51} 585 L ${THUMB_W * 0.45} ${THUMB_H}`}
                fill="none"
                stroke="#ffffff"
                strokeWidth={6}
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Soft colored rim-light halos behind Rick's Clips white-head heroes */}
          <ellipse cx={leftX} cy={430} rx={260} ry={270} fill="url(#leftAura)" />
          {rightChar && <ellipse cx={rightX} cy={430} rx={260} ry={270} fill="url(#rightAura)" />}

          {/* 3. REAL Rick's Clips White-Head Stickmen Hero Duo */}
          <g filter="url(#heroPop)" transform={`translate(${leftX} ${footY}) scale(${heroScale})`}>
            <Character
              ch={leftChar}
              id={`thumb-${leftId}`}
              pose={leftPose}
              expression={leftExpr}
              facing={rightChar ? "right" : "front"}
              talking={mode === "twist" || mode === "dilemma"}
              t={0.42}
              frame={12}
              held={leftHeld}
              light={{ side: -0.7, color: "#ffd88a", strength: 0.7 }}
            />
          </g>

          {rightChar && (
            <g filter="url(#heroPop)" transform={`translate(${rightX} ${footY}) scale(${heroScale})`}>
              <Character
                ch={rightChar}
                id={`thumb-${rightId}`}
                pose={rightPose}
                expression={rightExpr}
                facing="left"
                talking={false}
                t={0.55}
                frame={16}
                held={rightHeld}
                light={{ side: 0.7, color: "#9ee8ff", strength: 0.7 }}
              />
            </g>
          )}

          {/* 4. Dramatic Center Callout / Twist Sign (cleanly seated in torso gap — ZERO face overlap!) */}
          {cfg?.callout && (
            <g transform={rightChar ? `translate(${THUMB_W * 0.50} 515) rotate(-4)` : `translate(${THUMB_W * 0.72} 410) rotate(4)`} filter="url(#textShadow)">
              {/* Dynamic red hook arrow pointing toward the twist */}
              <path d="M 10 -122 Q -2 -82 0 -50" fill="none" stroke="#ff2e38" strokeWidth={10} strokeLinecap="round" />
              <polygon points="0,-42 -16,-66 16,-64" fill="#ff2e38" stroke={INK} strokeWidth={3} />
              {/* High-impact callout card */}
              {(() => {
                const isDanger = /ĐỪNG|CẤM|CHẾT|NGUY|ZOMBIE|00:/i.test(cfg.callout);
                const isMoney = /\+|đ|VND|TIỀN|\$|TỶ|TRIỆU/i.test(cfg.callout);
                const bg = isDanger ? "#dc2626" : isMoney ? "#15803d" : "#111827";
                const border = isDanger ? "#ffe600" : isMoney ? "#4ade80" : accentColor;
                const txtCol = isMoney ? "#fef08a" : "#ffffff";
                const cwBox = Math.max(230, Math.min(440, cfg.callout.length * 32 + 64));
                return (
                  <g>
                    <rect x={-cwBox / 2} y={-44} width={cwBox} height={88} rx={18} fill={bg} stroke={border} strokeWidth={7} />
                    <rect x={-cwBox / 2 + 8} y={-36} width={cwBox - 16} height={72} rx={12} fill="none" stroke="#000000" strokeOpacity={0.25} strokeWidth={3} />
                    <text
                      x={0}
                      y={16}
                      textAnchor="middle"
                      fontFamily={FONT}
                      fontSize={cfg.callout.length > 10 ? 38 : 48}
                      fontWeight={900}
                      fill={txtCol}
                      stroke={INK}
                      strokeWidth={6}
                      paintOrder="stroke fill"
                    >
                      {cfg.callout.toUpperCase()}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* 5. GIANT BOLD TOP HEADLINE (White + Yellow Accent, max contrast, zero repetition of video title!) */}
          <g filter="url(#textShadow)">
            <text
              x={THUMB_W / 2}
              y={122}
              textAnchor="middle"
              fontFamily={FONT}
              fontSize={headSize}
              fontWeight={900}
              letterSpacing={1.5}
              stroke="#07090f"
              strokeWidth={18}
              strokeLinejoin="round"
              paintOrder="stroke fill"
            >
              <tspan fill="#ffffff">{headlineWhite}</tspan>
              {headlineAccent && <tspan fill={accentColor}>{` ${headlineAccent}`}</tspan>}
            </text>
          </g>

          {/* 6. Safe Bottom-Left Badge (keeps Bottom-Right 100% clear for YouTube's duration pill!) */}
          {cfg?.badge && (
            <g transform="translate(46, 624)" filter="url(#textShadow)">
              {(() => {
                const badgeFont = cfg.badge.length > 14 ? 23 : 31;
                const bw = Math.min(410, Math.max(170, cfg.badge.length * (badgeFont * 0.66) + 48));
                return (
                  <>
                    <rect x={0} y={0} width={bw} height={58} rx={14} fill="#dc2626" stroke="#ffe600" strokeWidth={5} />
                    <text
                      x={bw / 2}
                      y={38}
                      textAnchor="middle"
                      fontFamily={FONT}
                      fontSize={badgeFont}
                      fontWeight={900}
                      fill="#ffffff"
                      stroke={INK}
                      strokeWidth={4}
                      paintOrder="stroke fill"
                    >
                      {cfg.badge.toUpperCase()}
                    </text>
                  </>
                );
              })()}
            </g>
          )}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
