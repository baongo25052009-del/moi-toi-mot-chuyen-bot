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
  /^(không|đừng|chết|máu|ma|bóng|đen|sốc|sợ|kinh|hoàng|biến|mất|vỡ|sập|ngã|rơi|đột|ngột|bất|ngờ|bí|mật|sự|thật|lật|kèo|khóa|chặt|tầng|ba|mười|trăm|nghìn|triệu|tỷ|còi|đỏ|dối|hú|dừng|lại|không!|đừng!|\d+.*)$/i;

/**
 * Common Vietnamese 2-syllable compound words & idiomatic pairs that must NEVER be split across
 * adjacent caption chunks (prevents broken reading like "im phăng | phắc" or "đèn phố lập | lòe").
 */
export const BROKEN_COMPOUND_PAIRS = new Set<string>([
  "lập tức", "lập lòe", "phăng phắc", "im phăng", "trống không", "nói dối", "tăng lương",
  "văn phòng", "giật mình", "tờ giấy", "kính cửa", "áo tối", "bất ngờ", "hoàn toàn",
  "cảnh báo", "ra ngoài", "trên tàu", "trên chuyến", "con hẻm", "nghiêng sát", "chang chang",
  "không ai", "một câu", "gấp đôi", "đèn đỏ", "bước chân", "dừng lại", "tập tiền",
  "còi hú", "thưởng lớn", "hợp đồng", "ghi âm", "đối tác", "tăng thưởng", "phía sau",
  "ô cửa", "sát gáy", "chuyến tàu", "ga cuối", "đêm nay", "người lạ", "câu chuyện",
  "còi báo", "báo động", "sếp tổng", "sếp mai", "ông ba", "vòng lặp", "lạnh gáy",
  "lạnh toát", "đồng hồ", "nửa đêm", "mười hai", "hai giờ", "ba tiếng", "gõ kính",
  "bóng tối", "bóng đen", "đèn phố", "tối om", "im lặng", "lặng ngắt", "quay lại",
  "ngoái lại", "sau lưng", "đằng sau", "điện thoại", "tin nhắn", "màn hình", "bàn tay",
  "ngón tay", "đôi mắt", "ánh mắt", "nụ cười", "tiếng cười", "bật cười", "tức thì",
  "ngay lập", "chạy thẳng", "đóng sầm", "cửa kính", "cửa sổ", "hành lang", "nhân viên",
  "công ty", "đồng nghiệp", "kế toán", "hóa đơn", "tính tiền", "quán phở", "bát phở",
  "nước dùng", "đầu bếp", "chủ quán", "thực khách", "một tiếng", "hai tiếng", "ba giây",
  "cả quán", "cả phòng", "đột nhiên", "bỗng nhiên", "thì ra", "hóa ra", "cuối cùng",
  "nguy hiểm", "khẩn cấp", "luật lệ", "quy định", "im bặt", "câm lặng", "cảnh sát",
  "bí mật", "sự thật", "rõ ràng", "chính xác", "tự nhiên", "nhẹ nhàng", "lặng lẽ",
  "hoảng hốt", "kinh hoàng", "run rẩy", "thì thầm", "khẽ nói", "mở cửa", "khóa cửa",
  "tàu cuối", "xe cuối", "bến cuối", "chuyến cuối", "rùng mình", "rợn người", "tái mét",
  "cảm ơn", "kiểm tra", "trả lời", "chìa khóa", "tắt ngấm", "mười nghìn", "trừ mất",
  "buột miệng", "bịt miệng", "giải nhất", "học sinh", "lớp học", "trường học", "bình tĩnh",
  "mỉm cười", "áp dụng", "giờ học", "nửa lời", "lặng lẽ", "giải lớn", "đêm tối",
  "phong bì", "đánh rơi", "bán lỗ", "lỗ vốn", "phần trăm", "năm phút", "bảy giờ",
  "sáng nay", "thành phố", "hôm nay", "lời nói", "bám theo", "cửa toa", "tờ đề", "đề kiểm",
]);

const cleanSyllable = (txt: string) =>
  txt.normalize("NFC").toLowerCase().replace(/[^a-zà-ỹ]/g, "");

/**
 * Splits timeline words into crisp 2-to-5 word bursts (always <= 2 lines on 9:16), normalized to
 * Unicode NFC, respecting punctuation pauses AND never splitting Vietnamese compound pairs.
 */
export function buildCaptionChunks(words: Word[]): CaptionChunk[] {
  const normWords: Word[] = words.map((w) => ({ ...w, text: w.text.normalize("NFC") }));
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

  for (let i = 0; i < normWords.length; i++) {
    const w = normWords[i];
    const wLen = w.text.length;
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    const prevHardStop = prev ? /[.!?…:]$/.test(prev.text) : false;
    const prevSoftStop = prev ? /[,;—–]$/.test(prev.text) : false;

    const wantsFlush =
      cur.length > 0 &&
      (prevHardStop ||
        gap >= 0.34 ||
        cur.length >= 4 ||
        (cur.length >= 2 && prevSoftStop) ||
        chars + wLen + 1 > 21);

    if (wantsFlush) {
      // Never split a 2-syllable Vietnamese compound pair across chunks unless separated by hard stop or huge pause!
      const pair = prev ? `${cleanSyllable(prev.text)} ${cleanSyllable(w.text)}` : "";
      const isProtectedCompound = !prevHardStop && gap < 0.36 && BROKEN_COMPOUND_PAIRS.has(pair);
      if (isProtectedCompound) {
        if (cur.length >= 3) {
          // Carry the compound's first syllable cleanly into the new chunk with its partner!
          // Chained compounds ("im phăng phắc") carry back as a whole so the carry never splits another pair.
          const carried: Word[] = [cur.pop()!];
          while (
            cur.length >= 2 &&
            carried.length < 3 &&
            BROKEN_COMPOUND_PAIRS.has(`${cleanSyllable(cur[cur.length - 1].text)} ${cleanSyllable(carried[0].text)}`)
          ) {
            carried.unshift(cur.pop()!);
          }
          flush();
          cur.push(...carried);
          chars = carried.reduce((n, c) => n + c.text.length + 1, 0);
        }
        // Else keep both syllables together in current chunk (max 3..4 words)
      } else {
        flush();
      }
    }
    cur.push(w);
    chars += wLen + 1;
  }
  flush();

  // Post-pass: absorb any awkward 1-word orphan chunk if it belongs to the same clause (gap < 0.35s)
  for (let i = chunks.length - 1; i >= 1; i--) {
    const c = chunks[i];
    const p = chunks[i - 1];
    if (c.words.length === 1 && p.words.length <= 4) {
      const lastPrev = p.words[p.words.length - 1];
      const gap = c.start - lastPrev.end;
      if (!/[.!?…:]$/.test(lastPrev.text) && gap < 0.35) {
        p.words.push(c.words[0]);
        p.end = c.end;
        chunks.splice(i, 1);
      }
    }
  }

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

  // Keep current chunk visible briefly across tiny gaps AND hold the final chunk cleanly through the last frame!
  const activeIdx = chunks.findIndex((c, idx) => {
    const isLast = idx === chunks.length - 1;
    if (isLast) return t >= c.start - 0.03;
    const nextStart = chunks[idx + 1].start;
    return t >= c.start - 0.03 && t <= Math.min(c.end + 0.14, nextStart - 0.02);
  });
  const active = activeIdx >= 0 ? chunks[activeIdx] : undefined;
  if (!active) return null;

  const isHorrorMood =
    timeline.story.music === "mystery" ||
    timeline.shots.some((s) => s.light === "horror_moon" || s.light === "noir_detective");

  const chunkAge = Math.max(0, t - active.start);
  const popScale = 0.88 + 0.12 * easeOutBack(clamp(chunkAge / 0.11));

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        boxSizing: "border-box",
        justifyContent: "flex-end",
        alignItems: "center",
        // Strictly inside YouTube Shorts UI safe zone (clears bottom title/handle AND right action buttons!)
        paddingBottom: isWide ? 64 : 445,
        paddingLeft: isWide ? 140 : 68,
        paddingRight: isWide ? 140 : 142,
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
          columnGap: isWide ? 22 : 18,
          rowGap: isWide ? 10 : 8,
          maxWidth: isWide ? 1320 : 850,
          textAlign: "center",
          lineHeight: 1.18,
          padding: "4px 12px",
          // Pure floating viral Shorts typography — zero grey rectangle covering 3D scenery
          background: "transparent",
        }}
      >
        {active.words.map((w, idx) => {
          const isSpoken = t >= w.start - 0.02 && t <= w.end + 0.06;
          const isPast = t > w.end + 0.06;
          const cleanWord = w.text.replace(/^[^0-9A-Za-zÀ-ỹ]+|[^0-9A-Za-zÀ-ỹ!]+$/g, "");
          const isShock = SHOCK_KEYWORD_RE.test(cleanWord);
          // v31 Iconic viral Shorts bold golden-yellow typography with punchy active pop & thick crisp black outline
          const activeColor = isShock ? (isHorrorMood ? "#ff4757" : "#fff04a") : "#ffe430";
          const color = isSpoken ? activeColor : isPast ? "#ffd924" : "#ffea58";
          const wordAge = Math.max(0, t - w.start);
          const wordScale = isSpoken ? 1 + 0.12 * Math.sin(clamp(wordAge / 0.12) * Math.PI * 0.5) : 1;
          const wordLift = isSpoken ? -5.5 * Math.sin(clamp(wordAge / 0.12) * Math.PI * 0.5) : 0;

          return (
            <span
              key={`${idx}-${w.start}`}
              style={{
                display: "inline-block",
                fontFamily: FONT,
                fontWeight: 900,
                fontSize: isWide ? 62 : 68,
                letterSpacing: -0.5,
                color,
                transform: isSpoken ? `translateY(${wordLift.toFixed(1)}px) scale(${wordScale.toFixed(3)})` : undefined,
                WebkitTextStroke: isWide ? "10px #0f0c14" : "11px #0f0c14",
                paintOrder: "stroke fill",
                textShadow: isSpoken
                  ? `0 6px 0 #0f0c14, 0 11px 22px ${isShock && isHorrorMood ? "rgba(255,55,75,0.68)" : "rgba(0,0,0,0.72)"}`
                  : "0 5px 0 #0f0c14, 0 9px 16px rgba(0,0,0,0.68)",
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
