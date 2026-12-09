import React from "react";
import { AbsoluteFill } from "remotion";
import type { ResolvedShot } from "../schema";
import { FONT } from "../font";
import { INK, clamp, easeOut, easeOutBack, type VideoFormat, canvasSize } from "../theme";

type Props = {
  shot: ResolvedShot;
  frame: number;
  fps: number;
  format?: VideoFormat;
  calloutAnchor?: { x: number; y: number };
  thoughtAnchor?: { x: number; y: number };
  cleanMode?: boolean;
};

const STYLE_ACCENT: Record<string, { bg: string; badge: string; border: string }> = {
  survival: { bg: "rgba(15, 23, 42, 0.88)", badge: "#ef4444", border: "#f87171" },
  countdown: { bg: "rgba(24, 14, 42, 0.90)", badge: "#f59e0b", border: "#fde047" },
  versus: { bg: "rgba(12, 18, 38, 0.90)", badge: "#3b82f6", border: "#facc15" },
  chapter: { bg: "rgba(15, 23, 42, 0.86)", badge: "#0ea5e9", border: "#7dd3fc" },
  twist: { bg: "rgba(42, 10, 26, 0.92)", badge: "#ec4899", border: "#fde047" },
};

/**
 * v12 Giáo Sư Bút / What-If Long-Form (< 10 min) Interactive Storytelling HUD.
 * When cleanMode is true (v14 Ricks-style visual-first mode), suppresses floating HUD/callout/banner spam
 * so the 3D world and character acting tell the story cleanly without text boxes.
 */
export const WhatIfHud: React.FC<Props> = ({ shot, frame, fps, format = "9:16", calloutAnchor, thoughtAnchor, cleanMode = false }) => {
  if (cleanMode) return null;
  const { w, h } = canvasSize(format);
  const wide = format === "16:9";
  const t = frame / fps;
  const hasAny = !!(shot.chapter || shot.hud || shot.choice || shot.splitLabel || shot.callout || shot.thoughtBubble || shot.ctaOverlay);
  if (!hasAny) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ position: "absolute", overflow: "visible" }}>
        {/* 1) VS LIGHTNING SPLIT OVERLAY (e.g., IQ 1000 ĐẤU EQ 1000) */}
        {shot.splitLabel && (() => {
          const sl = shot.splitLabel;
          const pop = easeOutBack(clamp(frame / 10));
          const flash = 0.8 + 0.2 * Math.sin(t * 18);
          const cx = w / 2;
          const topY = wide ? 86 : 190;
          const bolt = `M ${cx + 8} 0 L ${cx - 18} ${h * 0.28} L ${cx + 14} ${h * 0.34} L ${cx - 22} ${h * 0.66} L ${cx + 16} ${h * 0.72} L ${cx - 10} ${h}`;
          return (
            <g>
              <path d={bolt} stroke="#fde047" strokeWidth={wide ? 14 : 11} fill="none" opacity={0.35 * flash} />
              <path d={bolt} stroke="#ffffff" strokeWidth={wide ? 6 : 5} fill="none" opacity={0.95} />
              {/* Left side label */}
              <g transform={`translate(${w * 0.25} ${topY}) scale(${pop})`}>
                <text
                  fontFamily={FONT} fontWeight={900} fontSize={wide ? 82 : 66} textAnchor="middle" dominantBaseline="central"
                  fill="#ffffff" stroke={INK} strokeWidth={14} paintOrder="stroke"
                  style={{ filter: `drop-shadow(0 0 18px ${sl.leftColor ?? "#3b82f6"})` }}
                >
                  {sl.left}
                </text>
              </g>
              {/* Right side label */}
              <g transform={`translate(${w * 0.75} ${topY}) scale(${pop})`}>
                <text
                  fontFamily={FONT} fontWeight={900} fontSize={wide ? 82 : 66} textAnchor="middle" dominantBaseline="central"
                  fill={sl.rightColor ?? "#facc15"} stroke={INK} strokeWidth={14} paintOrder="stroke"
                  style={{ filter: `drop-shadow(0 0 18px ${sl.rightColor ?? "#facc15"})` }}
                >
                  {sl.right}
                </text>
              </g>
              {/* Center VS badge (placed high in open sky between IQ/EQ headers so it never covers characters!) */}
              <g transform={`translate(${cx} ${wide ? 148 : 300}) scale(${pop * (1 + 0.04 * Math.sin(t * 10))})`}>
                <polygon points="0,-54 76,0 0,54 -76,0" fill="#facc15" stroke={INK} strokeWidth={8} />
                <text
                  fontFamily={FONT} fontWeight={900}
                  fontSize={(sl.center?.length ?? 3) > 3 ? (wide ? 32 : 28) : (wide ? 38 : 34)}
                  textAnchor="middle" dominantBaseline="central" fill={INK}
                >
                  {sl.center ?? "ĐẤU"}
                </text>
              </g>
            </g>
          );
        })()}

        {/* 2) CHAPTER / TIMELINE BANNER (e.g., NGÀY 01, PHÚT 19, HỒI 2) */}
        {shot.chapter && (() => {
          const ch = shot.chapter;
          const pal = STYLE_ACCENT[ch.style ?? "survival"] ?? STYLE_ACCENT.survival;
          const slide = easeOut(clamp(frame / 12));
          const x = wide ? 56 - (1 - slide) * 140 : 48 - (1 - slide) * 120;
          const y = wide ? 44 : 110;
          const badgeW = Math.max(150, ch.badge.length * 22 + 44);
          const hasTitle = !!ch.title;
          const titleFontSize = (ch.title?.length ?? 0) > 26 ? 25 : 30;
          const titleW = (ch.title?.length ?? 0) * (titleFontSize * 0.64);
          const subW = (ch.subtitle?.length ?? 0) * 13.8;
          const maxCardW = wide ? (shot.hud ? 1160 : 1260) : 940;
          const cardW = hasTitle
            ? Math.min(maxCardW, Math.max(badgeW + 40, badgeW + titleW + 68, subW + 48))
            : Math.max(badgeW + 24, subW + 40);
          const cardH = ch.subtitle ? 104 : 68;
          return (
            <g transform={`translate(${x} ${y})`} opacity={slide}>
              <rect x={0} y={0} width={cardW} height={cardH} rx={16} fill={pal.bg} stroke={pal.border} strokeWidth={4} />
              <rect x={10} y={10} width={badgeW} height={48} rx={10} fill={pal.badge} stroke={INK} strokeWidth={3} />
              <text x={10 + badgeW / 2} y={35} fontFamily={FONT} fontWeight={900} fontSize={28} textAnchor="middle" dominantBaseline="central" fill="#ffffff">
                {ch.badge}
              </text>
              {ch.title && (
                <text x={badgeW + 28} y={35} fontFamily={FONT} fontWeight={900} fontSize={titleFontSize} textAnchor="start" dominantBaseline="central" fill="#ffffff">
                  {ch.title}
                </text>
              )}
              {ch.subtitle && (
                <text x={18} y={82} fontFamily={FONT} fontWeight={700} fontSize={23} textAnchor="start" dominantBaseline="central" fill="#fde68a">
                  {ch.subtitle}
                </text>
              )}
            </g>
          );
        })()}

        {/* 3) LIVE SURVIVAL / MONEY / STATUS HUD PANEL (top-right) */}
        {shot.hud && (() => {
          const hud = shot.hud;
          const slide = easeOut(clamp(frame / 10));
          const bars = hud.bars ?? [];
          const panelW = wide ? 390 : 360;
          const rowCount = (hud.time ? 1 : 0) + (hud.money ? 1 : 0) + bars.length;
          const panelH = 26 + (hud.time ? 40 : 0) + (hud.money ? 50 : 0) + bars.length * 46;
          if (rowCount === 0) return null;
          const x = w - panelW - (wide ? 48 : 36) + (1 - slide) * 120;
          const y = wide ? 44 : 110;
          let curY = 22;
          return (
            <g transform={`translate(${x} ${y})`} opacity={slide}>
              <rect x={0} y={0} width={panelW} height={panelH} rx={18} fill="rgba(10, 15, 30, 0.86)" stroke="rgba(255,255,255,0.28)" strokeWidth={3.5} />
              {hud.time && (() => {
                const ry = curY + 14;
                curY += 40;
                const blink = Math.sin(t * 6) > 0 ? 1 : 0.35;
                return (
                  <g>
                    <circle cx={26} cy={ry} r={7} fill="#ef4444" opacity={blink} />
                    <text x={44} y={ry} fontFamily={FONT} fontWeight={900} fontSize={24} textAnchor="start" dominantBaseline="central" fill="#f8fafc">
                      {hud.time}
                    </text>
                  </g>
                );
              })()}
              {hud.money && (() => {
                const ry = curY + 18;
                curY += 50;
                const pop = easeOutBack(clamp((frame - 4) / 10));
                return (
                  <g>
                    <text x={22} y={ry} fontFamily={FONT} fontWeight={900} fontSize={32} textAnchor="start" dominantBaseline="central" fill="#4ade80" stroke={INK} strokeWidth={5} paintOrder="stroke">
                      {hud.money}
                    </text>
                    {hud.moneyDelta && (
                      <g transform={`translate(${panelW - 22} ${ry - (1 - pop) * 14}) scale(${pop})`}>
                        <text x={0} y={0} fontFamily={FONT} fontWeight={900} fontSize={26} textAnchor="end" dominantBaseline="central" fill="#fde047" stroke={INK} strokeWidth={5} paintOrder="stroke">
                          {hud.moneyDelta}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}
              {bars.map((bar, bi) => {
                const ry = curY + 10;
                curY += 46;
                const fillW = ((panelW - 44) * clamp(bar.value, 0, 100)) / 100 * easeOut(clamp((frame - bi * 3) / 14));
                const col = bar.color ?? (bar.value <= 25 ? "#ef4444" : bar.value <= 55 ? "#f59e0b" : "#22c55e");
                return (
                  <g key={bi}>
                    <text x={22} y={ry} fontFamily={FONT} fontWeight={800} fontSize={19} textAnchor="start" dominantBaseline="central" fill="#e2e8f0">
                      {bar.label}
                    </text>
                    <text x={panelW - 22} y={ry} fontFamily={FONT} fontWeight={900} fontSize={19} textAnchor="end" dominantBaseline="central" fill={col}>
                      {Math.round(bar.value)}%
                    </text>
                    <rect x={22} y={ry + 14} width={panelW - 44} height={14} rx={7} fill="rgba(255,255,255,0.16)" />
                    <rect x={22} y={ry + 14} width={Math.max(8, fillW)} height={14} rx={7} fill={col} />
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* 4) INTERACTIVE A/B SURVIVAL DILEMMA CHOICE CARD (bottom safe band) */}
        {shot.choice && (() => {
          const ch = shot.choice;
          const pop = easeOutBack(clamp(frame / 12));
          const revealF = Math.round((ch.revealAt ?? 1.8) * fps);
          const locked = !!ch.picked && frame >= revealF;
          const cardW = wide ? 1140 : 940;
          const cardH = wide ? 176 : 210;
          const x = (w - cardW) / 2;
          const y = wide ? h - cardH - 54 : h - cardH - 440;
          const halfW = (cardW - 54) / 2;
          const aHi = locked && ch.picked === "A";
          const bHi = locked && ch.picked === "B";
          return (
            <g transform={`translate(${x + cardW / 2} ${y + cardH / 2}) scale(${pop}) translate(${-cardW / 2} ${-cardH / 2})`}>
              <rect x={0} y={0} width={cardW} height={cardH} rx={22} fill="rgba(12, 16, 32, 0.90)" stroke="#fde047" strokeWidth={4.5} />
              <text x={cardW / 2} y={40} fontFamily={FONT} fontWeight={900} fontSize={wide ? 32 : 30} textAnchor="middle" dominantBaseline="central" fill="#fde047">
                {ch.prompt}
              </text>
              {/* Option A */}
              <g opacity={locked && !aHi ? 0.45 : 1}>
                <rect x={20} y={70} width={halfW} height={cardH - 90} rx={16} fill={aHi ? "#2563eb" : "rgba(37, 99, 235, 0.35)"} stroke={aHi ? "#ffffff" : "#60a5fa"} strokeWidth={aHi ? 5 : 3} />
                <text x={20 + halfW / 2} y={70 + (cardH - 90) / 2} fontFamily={FONT} fontWeight={900} fontSize={wide ? 28 : 25} textAnchor="middle" dominantBaseline="central" fill="#ffffff">
                  {ch.optionA}
                </text>
              </g>
              {/* Option B */}
              <g opacity={locked && !bHi ? 0.45 : 1}>
                <rect x={34 + halfW} y={70} width={halfW} height={cardH - 90} rx={16} fill={bHi ? "#d97706" : "rgba(234, 179, 8, 0.28)"} stroke={bHi ? "#ffffff" : "#facc15"} strokeWidth={bHi ? 5 : 3} />
                <text x={34 + halfW + halfW / 2} y={70 + (cardH - 90) / 2} fontFamily={FONT} fontWeight={900} fontSize={wide ? 28 : 25} textAnchor="middle" dominantBaseline="central" fill="#ffffff">
                  {ch.optionB}
                </text>
              </g>
            </g>
          );
        })()}

        {/* 5) FLOATING COMIC CALLOUT POP (e.g., +2.000đ!, ĐỪNG MỞ! — clears chapter banners!) */}
        {shot.callout && (() => {
          const co = shot.callout;
          const pop = easeOutBack(clamp(frame / 10));
          const floatY = -Math.sin(clamp(frame / 22) * Math.PI * 0.5) * 28 + Math.sin(t * 5) * 5;
          const minY = shot.chapter ? (wide ? 235 : 290) : (wide ? 130 : 185);
          const ax = clamp(calloutAnchor?.x ?? w * 0.5, 220, w - 220);
          const ay = clamp((calloutAnchor?.y ?? h * 0.34) - 44, minY, h - 200);
          const pillW = Math.max(180, co.text.length * 28 + 56);
          return (
            <g transform={`translate(${ax} ${ay + floatY}) scale(${pop})`}>
              {co.bg && (
                <rect x={-pillW / 2} y={-38} width={pillW} height={76} rx={20} fill={co.bg} stroke={INK} strokeWidth={6} />
              )}
              <text
                x={0} y={0} fontFamily={FONT} fontWeight={900} fontSize={wide ? 58 : 54}
                textAnchor="middle" dominantBaseline="central"
                fill={co.color ?? "#fde047"} stroke={INK} strokeWidth={12} paintOrder="stroke"
              >
                {co.text}
              </text>
            </g>
          );
        })()}

        {/* 6) v12 MIND-READING FLUFFY CLOUD THOUGHT BUBBLE (auto-clears top-right HUD!) */}
        {shot.thoughtBubble && (() => {
          const tb = shot.thoughtBubble;
          const pop = easeOutBack(clamp((frame - 4) / 12));
          if (pop <= 0.01) return null;
          const bw = Math.max(300, Math.min(wide ? 560 : 500, tb.text.length * 22 + 96));
          const bh = 86;
          const minY = shot.chapter ? (wide ? 230 : 285) : (wide ? 125 : 180);
          const hudMargin = shot.hud ? (wide ? 465 : 400) : 44;
          const maxX = Math.max(bw / 2 + 44, w - hudMargin - bw / 2);
          const ax = clamp(thoughtAnchor?.x ?? w * 0.56, bw / 2 + 44, maxX);
          const ay = clamp((thoughtAnchor?.y ?? h * 0.34) - 72, minY, h - 260) + Math.sin(t * 3.5) * 4;
          return (
            <g transform={`translate(${ax} ${ay}) scale(${pop})`}>
              {/* Trailing cloud bubbles toward character's head */}
              <circle cx={bw * 0.16} cy={bh / 2 + 24} r={12} fill={tb.tint ?? "#ffe4f0"} stroke={INK} strokeWidth={4} />
              <circle cx={bw * 0.24} cy={bh / 2 + 46} r={7.5} fill={tb.tint ?? "#ffe4f0"} stroke={INK} strokeWidth={3.5} />
              {/* Fluffy rounded cloud pill */}
              <rect x={-bw / 2} y={-bh / 2} width={bw} height={bh} rx={42} fill={tb.tint ?? "#ffe4f0"} stroke={INK} strokeWidth={5.5} />
              <text
                x={0} y={2} fontFamily={FONT} fontWeight={900} fontSize={wide ? 30 : 28}
                textAnchor="middle" dominantBaseline="central" fill="#181826"
              >
                {`💭 ${tb.text}`}
              </text>
            </g>
          );
        })()}

        {/* 7) v12 YOUTUBE LIKE & SUBSCRIBE CTA BUMPER (dynamic width, zero text clipping!) */}
        {shot.ctaOverlay && (() => {
          const cta = shot.ctaOverlay;
          const startF = Math.round((cta.startAt ?? 0.8) * fps);
          if (frame < startF) return null;
          const pop = easeOutBack(clamp((frame - startF) / 14));
          const pulse = 1 + 0.03 * Math.sin(t * 9);
          const mainText = cta.text ?? "LIKE & ĐĂNG KÝ ĐỂ XEM TẬP MỚI 19:00!";
          const subText = cta.sub ?? "Comment lựa chọn A hoặc B bên dưới 👇";
          const mainFont = mainText.length > 36 ? (wide ? 24 : 21) : (wide ? 27 : 23);
          const subFont = subText.length > 48 ? (wide ? 19 : 17) : (wide ? 22 : 19);
          const textW = Math.max(mainText.length * mainFont * 0.62, subText.length * subFont * 0.58);
          const pillW = Math.min(w - 88, Math.max(wide ? 860 : 760, 232 + textW + 44));
          const pillH = 98;
          const cx = w / 2;
          const cy = wide ? h - 84 : h - 380;
          return (
            <g transform={`translate(${cx} ${cy}) scale(${pop})`}>
              <rect x={-pillW / 2} y={-pillH / 2} width={pillW} height={pillH} rx={24} fill="rgba(14, 18, 34, 0.92)" stroke="#fde047" strokeWidth={4.5} />
              {/* Glowing red Subscribe bell pill on left */}
              <g transform={`translate(${-pillW / 2 + 104} 0) scale(${pulse})`}>
                <rect x={-82} y={-28} width={164} height={56} rx={16} fill="#ef4444" stroke="#ffffff" strokeWidth={3.5} />
                <text x={0} y={2} fontFamily={FONT} fontWeight={900} fontSize={24} textAnchor="middle" dominantBaseline="central" fill="#ffffff">
                  🔔 ĐĂNG KÝ
                </text>
              </g>
              <text x={-pillW / 2 + 210} y={-15} fontFamily={FONT} fontWeight={900} fontSize={mainFont} textAnchor="start" dominantBaseline="central" fill="#fde047">
                {mainText}
              </text>
              <text x={-pillW / 2 + 210} y={20} fontFamily={FONT} fontWeight={800} fontSize={subFont} textAnchor="start" dominantBaseline="central" fill="#e2e8f0">
                {subText}
              </text>
            </g>
          );
        })()}
      </svg>
    </AbsoluteFill>
  );
};
