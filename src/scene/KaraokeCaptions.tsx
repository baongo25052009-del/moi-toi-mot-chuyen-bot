import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { FONT } from "../font";
import type { Timeline, Word } from "../schema";
import { clamp, easeOutBack } from "../theme";

type CaptionChunk = {
  words: Word[];
  start: number;
  end: number;
};

// High-impact Vietnamese keywords (horror, shock, numbers, twists) pop in vivid crimson or gold!
const SHOCK_KEYWORD_RE =
  /^(không|đừng|chết|máu|ma|bóng|đen|sốc|sợ|kinh|hoàng|biến|mất|vỡ|sập|ngã|rơi|đột|ngột|bất|ngờ|bí|mật|sự|thật|lật|kèo|khóa|chặt|tầng|ba|mười|trăm|nghìn|triệu|tỷ|không!|đừng!|\d+.*)$/i;

/**
 * Splits timeline words into crisp 2-to-5 word bursts (<= 26 chars, always <= 2 lines on 9:16)
 * respecting punctuation pauses so burned-in subtitles match top Vietnamese & Rick's Clips Shorts pacing.
 */
export function buildCaptionChunks(words: Word[]): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  let cur: Word[] = [];
  let chars = 0;

  const flush = () => {
    if (!cur.length) return;
    chunks.push({
      words: cur,
      start: cur[0].start,
      end: cur[cur.length - 1].end,
    });
    cur = [];
    chars = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wLen = w.text.length;
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    const prevHardStop = prev ? /[.!?…:]$/.test(prev.text) : false;
    const prevSoftStop = prev ? /[,;—–]$/.test(prev.text) : false;

    if (
      cur.length > 0 &&
      (prevHardStop ||
        gap >= 0.32 ||
        cur.length >= 5 ||
        (cur.length >= 3 && prevSoftStop) ||
        chars + wLen + 1 > 26)
    ) {
      flush();
    }
    cur.push(w);
    chars += wLen + 1;
  }
  flush();
  return chunks;
}

export const KaraokeCaptions: React.FC<{
  timeline: Timeline;
  frame: number;
  fps: number;
}> = ({ timeline, frame, fps }) => {
  const chunks = useMemo(() => buildCaptionChunks(timeline.words), [timeline.words]);
  const format = timeline.story.format ?? "9:16";
  const isWide = format === "16:9";
  const t = frame / fps;

  // Keep current chunk visible briefly (0.10s) across tiny micro-gaps so captions never flicker!
  const active = chunks.find((c) => t >= c.start - 0.03 && t <= c.end + 0.10);
  if (!active) return null;

  const isHorrorMood =
    timeline.story.music === "mystery" ||
    timeline.shots.some((s) => s.light === "horror_moon" || s.light === "noir_detective");

  const chunkAge = Math.max(0, t - active.start);
  const popScale = 0.90 + 0.10 * easeOutBack(clamp(chunkAge / 0.10));

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        boxSizing: "border-box",
        justifyContent: "flex-end",
        alignItems: "center",
        // Strictly inside YouTube Shorts UI safe zone (clears bottom title/handle AND right action buttons!)
        paddingBottom: isWide ? 62 : 455,
        paddingLeft: isWide ? 140 : 68,
        paddingRight: isWide ? 140 : 156,
      }}
    >
      <div
        style={{
          transform: `scale(${popScale.toFixed(3)})`,
          transformOrigin: "center bottom",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "baseline",
          columnGap: isWide ? 22 : 22,
          rowGap: isWide ? 10 : 10,
          maxWidth: isWide ? 1320 : 840,
          textAlign: "center",
          lineHeight: 1.22,
          padding: isWide ? "10px 24px" : "10px 22px",
          borderRadius: 18,
          backgroundColor: "rgba(9, 10, 18, 0.50)",
        }}
      >
        {active.words.map((w, idx) => {
          const isSpoken = t >= w.start - 0.02 && t <= w.end + 0.05;
          const isPast = t > w.end + 0.05;
          const cleanWord = w.text.replace(/^[^0-9A-Za-zÀ-ỹ]+|[^0-9A-Za-zÀ-ỹ!]+$/g, "");
          const isShock = SHOCK_KEYWORD_RE.test(cleanWord);
          const activeColor = isShock ? (isHorrorMood ? "#ff4d5e" : "#ffdf2b") : "#ffe600";
          const color = isSpoken ? activeColor : isPast ? "#f8fafc" : "#ffffff";
          const wordAge = Math.max(0, t - w.start);
          const wordScale = isSpoken ? 1 + 0.05 * Math.sin(clamp(wordAge / 0.14) * Math.PI * 0.5) : 1;

          return (
            <span
              key={`${idx}-${w.start}`}
              style={{
                display: "inline-block",
                fontFamily: FONT,
                fontWeight: 900,
                fontSize: isWide ? 54 : 58,
                letterSpacing: -0.4,
                color,
                transform: wordScale !== 1 ? `scale(${wordScale.toFixed(3)})` : undefined,
                WebkitTextStroke: isWide ? "9px #0b0a0c" : "10px #0b0a0c",
                paintOrder: "stroke fill",
                textShadow: isSpoken
                  ? `0 5px 0 #0b0a0c, 0 0 18px ${isShock && isHorrorMood ? "rgba(255,60,80,0.55)" : "rgba(255,230,0,0.40)"}`
                  : "0 5px 0 #0b0a0c, 0 8px 16px rgba(0,0,0,0.65)",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
