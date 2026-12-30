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

// Standalone high-impact Vietnamese keywords (tested on WHOLE compound phrase tokens — never hits "không" inside "không gian"!)
const SHOCK_KEYWORD_RE =
  /^(không|đừng|không phải|chết|máu|ma|bóng đen|sốc|sợ|kinh hoàng|biến mất|vỡ|sập|ngã|rơi|đột ngột|bất ngờ|bí mật|bí ẩn|sự thật|lật kèo|khóa chặt|tầng 13|tầng mười ba|nói dối|còi hú|dừng lại|khổng lồ|nguy hiểm|tuyệt mật|\d+.*)$/i;

/**
 * Common Vietnamese 2-to-4 syllable compound words & idiomatic pairs that must NEVER be split across
 * adjacent caption chunks AND must be highlighted as one cohesive unit when spoken!
 * Includes all entries from chia_phu_de.py + real QA failures ("thiên văn học", "phi thuyền", "vũ trụ", "công trình").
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
  "mỉm cười", "áp dụng", "giờ học", "nửa lời", "giải lớn", "đêm tối",
  "phong bì", "đánh rơi", "bán lỗ", "lỗ vốn", "phần trăm", "năm phút", "bảy giờ",
  "sáng nay", "thành phố", "hôm nay", "lời nói", "bám theo", "cửa toa", "tờ đề", "đề kiểm",
  // v51 additions from chia_phu_de.py & Short #68 subtitle QA audit
  "thiên văn", "văn học", "phi thuyền", "vũ trụ", "ánh sáng", "đôi khi", "thế giới",
  "hiện đại", "xác nhận", "công trình", "thấu kính", "ống kính", "nhỏ xíu", "bí ẩn",
  "mặt trăng", "mặt trời", "trái đất", "hành tinh", "tự hành", "thỏ ngọc", "dân mạng",
  "giả thuyết", "điều khiển", "cà rốt", "quang học", "kinh điển", "căn cứ", "không gian",
  "không khí", "cuộn phim", "bức ảnh", "máy ảnh", "bất thường", "vật thể", "hình trụ",
  "phóng đại", "phóng to", "cổ đại", "rộng lớn", "kì thú", "kỳ thú", "khám phá",
  "vô số", "chiếu xiên", "khổng lồ", "vết bụi", "hạt bụi", "tương tự", "khác biệt",
  "khẳng định", "bằng chứng", "tảng đá", "căn chòi", "cái bóng", "văn minh", "bề mặt",
  "khoa học", "kỹ sư", "bác sĩ", "thám tử", "bảo vệ", "trọng tài", "tài khoản",
  "ngân hàng", "số dư", "biến động", "chuyển khoản", "bức tường", "máy quay", "phụ đề",
  "tò mò", "dấu vết", "vài milimét", "nửa thế", "thế kỷ", "lập luận", "chân trời",
  "năm xưa", "im lìm", "khẳng định", "phát hiện", "liền phóng", "trò đùa", "tấm ảnh",
  // v55 additions synced with tools/chia_phu_de.py (never split rural/folk compounds!)
  "tiền công", "sáng sớm", "cắm cổ", "hừ mũi", "nhắc nhẹ", "mùa gặt", "vàng ươm",
  "sân gạch", "gạch đỏ", "đàn gà", "gà trống", "chiếc dép", "ông chủ", "cậu bé",
  "bà cụ", "dân làng", "gốc chuối", "đống rơm", "lối giếng", "con trâu", "mèo vàng",
  "chó con", "heo hồng", "chạy trốn", "lò cò", "mếu máo", "quay đầu", "chằm chằm",
  "ra hiệu", "ngoái cổ", "quỵt sạch", "lăn kềnh", "túi tiền", "sổ sách", "xấp tiền",
]);

/** Multi-syllable (3-to-4 syllable) Vietnamese phrases matched greedily as single unbreakable & unified-highlight tokens. */
export const COMPOUND_PHRASES: ReadonlyArray<string> = [
  "nhà thiên văn học",
  "người ngoài hành tinh",
  "im phăng phắc",
  "ngay lập tức",
  "chú heo hồng",
  "ngã lăn kềnh",
  "đàn gà trống",
  "nhìn chằm chằm",
  "quỵt sạch tiền công",
  "sân gạch đỏ",
  "tiền công",
  "sáng sớm",
  "cắm cổ",
  "hừ mũi",
  "nhắc nhẹ",
  "mùa gặt",
  "vàng ươm",
  "chiếc dép",
  "ông chủ",
  "cậu bé",
  "bà cụ",
  "dân làng",
  "gốc chuối",
  "đống rơm",
  "lối giếng",
  "con trâu",
  "mèo vàng",
  "chó con",
  "chạy trốn",
  "lò cò",
  "mếu máo",
  "quay đầu",
  "ra hiệu",
  "ngoái cổ",
  "túi tiền",
  "lập lòe",
  "đèn phố",
  "đề kiểm tra",
  "mười hai giờ",
  "nền văn minh",
  "lỗi quang học",
  "căn chòi bí ẩn",
  "khải hoàn môn",
  "các nhà khoa học",
  "thiên văn học",
  "nửa thế kỷ",
  "nhà khoa học",
  "nữ bác sĩ",
  "viên cảnh sát",
  "không gian sâu",
  "đội điều khiển",
  "chiếc kính lúp",
  "máy quét ai",
  "tài khoản",
  "ngân hàng",
  "chuyển khoản",
  "phi thuyền",
  "công trình",
  "thấu kính",
  "ống kính",
  "mặt trăng",
  "mặt trời",
  "trái đất",
  "hành tinh",
  "thỏ ngọc",
  "vũ trụ",
  "ánh sáng",
  "đôi khi",
  "thế giới",
  "hiện đại",
  "xác nhận",
  "nhỏ xíu",
  "bí ẩn",
  "bí mật",
  "tự hành",
  "dân mạng",
  "giả thuyết",
  "điều khiển",
  "cà rốt",
  "quang học",
  "kinh điển",
  "căn cứ",
  "không gian",
  "không khí",
  "không phải",
  "cuộn phim",
  "bức ảnh",
  "máy ảnh",
  "tấm ảnh",
  "bất thường",
  "vật thể",
  "hình trụ",
  "phóng đại",
  "phóng to",
  "cổ đại",
  "rộng lớn",
  "kì thú",
  "kỳ thú",
  "khám phá",
  "vô số",
  "chiếu xiên",
  "khổng lồ",
  "vết bụi",
  "hạt bụi",
  "tương tự",
  "hoàn toàn",
  "khác biệt",
  "bật cười",
  "khẳng định",
  "bằng chứng",
  "tảng đá",
  "cái bóng",
  "bề mặt",
  "dấu vết",
  "phát hiện",
  "tò mò",
  "năm xưa",
  "im lìm",
  "trò đùa",
  "lập tức",
  "bất ngờ",
  "đột ngột",
  "sự thật",
  "bóng đen",
  "bóng tối",
  "điện thoại",
  "tin nhắn",
  "màn hình",
  "đồng hồ",
  "hóa đơn",
  "hợp đồng",
  "cảnh sát",
  "cảnh báo",
  "báo động",
  "nguy hiểm",
  "chìa khóa",
  "cửa kính",
  "cửa sổ",
  "hành lang",
  "công ty",
  "văn phòng",
  "nhân viên",
  "thành phố",
  "quay lại",
  "dừng lại",
  "giật mình",
  "kiểm tra",
  "trả lời",
  "cảm ơn",
  "cuối cùng",
  "thì ra",
  "hóa ra",
  "biến mất",
  "nói dối",
  "lạnh gáy",
  "kinh hoàng",
  "hoảng hốt",
  "chân trời",
  "nửa đêm",
  "bàn tay",
  "ngón tay",
  "đôi mắt",
  "ánh mắt",
  "nụ cười",
  "tiếng cười",
  "khóa chặt",
  "mở cửa",
  "đóng sầm",
  "học sinh",
  "lớp học",
  "trường học",
  "khoa học",
  "kỹ sư",
  "bác sĩ",
  "thám tử",
  "trọng tài",
];

const cleanSyllable = (txt: string) =>
  txt.normalize("NFC").toLowerCase().replace(/[^a-zà-ỹ0-9]/g, "");

const SORTED_PHRASES: string[][] = [...new Set(COMPOUND_PHRASES.map((p) => p.normalize("NFC").toLowerCase().trim()))]
  .map((p) => p.split(/\s+/))
  .sort((a, b) => b.length - a.length);

export type PhraseToken = {
  words: Word[];
  text: string;
  start: number;
  end: number;
  hardStop: boolean;
  softStop: boolean;
};

/**
 * Groups consecutive syllable-level `Word` entries into semantic Vietnamese phrase tokens
 * ("thiên văn học", "phi thuyền", "vũ trụ", "không gian") so chunking NEVER splits them and
 * karaoke highlighting lights up the FULL compound word cleanly!
 */
export function groupCompoundTokens(words: Word[]): PhraseToken[] {
  const norm = words.map((w) => ({ ...w, text: w.text.normalize("NFC") }));
  const tokens: PhraseToken[] = [];
  let i = 0;
  while (i < norm.length) {
    let matchedLen = 1;
    // Try multi-syllable dictionary match (longest first), never crossing hard punctuation or long silence
    for (const pat of SORTED_PHRASES) {
      if (pat.length <= 1 || i + pat.length > norm.length) continue;
      let ok = true;
      for (let k = 0; k < pat.length; k++) {
        const w = norm[i + k];
        if (cleanSyllable(w.text) !== pat[k]) {
          ok = false;
          break;
        }
        if (k < pat.length - 1) {
          if (/[.!?…:,;—–]$/.test(w.text) || norm[i + k + 1].start - w.end >= 0.36) {
            ok = false;
            break;
          }
        }
      }
      if (ok) {
        matchedLen = pat.length;
        break;
      }
    }
    // Also honor 2-syllable BROKEN_COMPOUND_PAIRS fallback if not already matched
    if (matchedLen === 1 && i + 1 < norm.length) {
      const a = norm[i];
      const b = norm[i + 1];
      if (!/[.!?…:,;—–]$/.test(a.text) && b.start - a.end < 0.36) {
        const pair = `${cleanSyllable(a.text)} ${cleanSyllable(b.text)}`;
        if (BROKEN_COMPOUND_PAIRS.has(pair)) matchedLen = 2;
      }
    }
    const slice = norm.slice(i, i + matchedLen);
    const last = slice[slice.length - 1];
    tokens.push({
      words: slice,
      text: slice.map((w) => w.text).join(" "),
      start: slice[0].start,
      end: last.end,
      hardStop: /[.!?…:]$/.test(last.text),
      softStop: /[,;—–]$/.test(last.text),
    });
    i += matchedLen;
  }
  return tokens;
}

/**
 * Splits timeline words into crisp, single-line Vietnamese caption bursts (1-2 compound words / <= 5-6 syllables
 * where possible), normalized to Unicode NFC, respecting punctuation pauses AND never splitting Vietnamese compounds!
 */
export function buildCaptionChunks(words: Word[]): CaptionChunk[] {
  const tokens = groupCompoundTokens(words);
  const chunks: CaptionChunk[] = [];
  let curToks: PhraseToken[] = [];
  let curSyls = 0;
  let curChars = 0;

  const flush = () => {
    if (!curToks.length) return;
    const flatWords = curToks.flatMap((tk) => tk.words);
    chunks.push({
      words: flatWords,
      start: flatWords[0].start,
      end: flatWords[flatWords.length - 1].end,
    });
    curToks = [];
    curSyls = 0;
    curChars = 0;
  };

  const CLAUSE_LEADERS = new Set(["rồi", "nhưng", "mà", "thì", "nên", "vì", "khi", "nếu", "để", "còn"]);
  const BREAK_BEFORE = new Set(["rồi", "nhưng", "mà"]);
  const DANGLING_END = new Set(["chiếc", "cái", "con", "bức", "tờ", "căn", "người", "vào", "của", "với", "cho", "từ", "ở", "trong", "trên", "dưới", "một", "những", "các"]);

  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const prev = curToks[curToks.length - 1];
    const gap = prev ? tk.start - prev.end : 0;
    const firstClean = cleanSyllable(tk.words[0]?.text ?? "");
    const nextTk = tokens[i + 1];
    // Never strand a Vietnamese classifier/preposition (e.g. "chiếc", "vào") at the end of a chunk
    // when its following noun ("điện thoại", "tủ") would overflow into the next chunk.
    const wouldStrandClassifier =
      curToks.length >= 1 &&
      tk.words.length === 1 &&
      DANGLING_END.has(firstClean) &&
      !tk.hardStop &&
      !tk.softStop &&
      !!nextTk &&
      nextTk.start - tk.end < 0.34 &&
      (curSyls + 1 + nextTk.words.length > 4 || curChars + tk.text.length + 1 + nextTk.text.length + 1 > 19);

    const wantsFlush =
      curToks.length > 0 &&
      (prev.hardStop ||
        gap >= 0.34 ||
        prev.softStop ||
        wouldStrandClassifier ||
        (curSyls >= 2 && BREAK_BEFORE.has(firstClean)) ||
        (curToks.length >= 2 && curSyls + tk.words.length > 4) ||
        curSyls + tk.words.length > 4 ||
        curChars + tk.text.length + 1 > 19);

    if (wantsFlush) flush();
    curToks.push(tk);
    curSyls += tk.words.length;
    curChars += tk.text.length + 1;
  }
  flush();

  // Post-pass: absorb awkward 1-syllable orphan chunk into previous chunk (NEVER dragging a clause starter like "rồi" backwards!)
  for (let i = chunks.length - 1; i >= 1; i--) {
    const c = chunks[i];
    const p = chunks[i - 1];
    const wClean = cleanSyllable(c.words[0]?.text ?? "");
    if (c.words.length === 1 && !CLAUSE_LEADERS.has(wClean) && p.words.length <= 4) {
      const lastPrev = p.words[p.words.length - 1];
      const gap = c.start - lastPrev.end;
      if (!/[.!?…:]$/.test(lastPrev.text) && gap < 0.35) {
        p.words.push(c.words[0]);
        p.end = c.end;
        chunks.splice(i, 1);
      }
    } else if (c.words.length === 1 && CLAUSE_LEADERS.has(wClean) && i + 1 < chunks.length) {
      const next = chunks[i + 1];
      if (next.words.length <= 4) {
        next.words.unshift(c.words[0]);
        next.start = c.start;
        chunks.splice(i, 1);
      }
    }
  }

  // Post-pass 2: fallback guard so no classifier/preposition ever strands at the end of a chunk
  for (let i = 0; i < chunks.length - 1; i++) {
    const c = chunks[i];
    const next = chunks[i + 1];
    if (c.words.length >= 2 && next.words.length <= 3) {
      const lastW = c.words[c.words.length - 1];
      const gap = next.start - lastW.end;
      if (!/[.!?…:,;—–]$/.test(lastW.text) && gap < 0.30 && DANGLING_END.has(cleanSyllable(lastW.text))) {
        c.words.pop();
        c.end = c.words[c.words.length - 1].end;
        next.words.unshift(lastW);
        next.start = lastW.start;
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
    return t >= c.start - 0.03 && t <= Math.min(c.end + 0.16, nextStart - 0.02);
  });
  const active = activeIdx >= 0 ? chunks[activeIdx] : undefined;
  const activePhrases = useMemo(() => (active ? groupCompoundTokens(active.words) : []), [active]);
  if (!active) return null;

  const isCinema = timeline.story.cinemaMode === true;
  const isHorrorMood =
    timeline.story.music === "mystery" ||
    timeline.shots.some((s) => s.light === "horror_moon" || s.light === "noir_detective");

  const chunkAge = Math.max(0, t - active.start);
  const popScale = isCinema
    ? 0.96 + 0.04 * easeOutBack(clamp(chunkAge / 0.11))
    : 0.93 + 0.07 * easeOutBack(clamp(chunkAge / 0.10));

  if (isCinema) {
    const lineText = active.words.map((w) => w.text.replace(/['"‘’“”«»]/g, "")).join(" ").replace(/\s+/g, " ").trim();
    return (
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          boxSizing: "border-box",
          justifyContent: "flex-end",
          alignItems: "center",
          paddingBottom: isWide ? 56 : 330,
          paddingLeft: isWide ? 140 : 84,
          paddingRight: isWide ? 140 : 148,
        }}
      >
        <div
          style={{
            transform: `scale(${popScale.toFixed(3)})`,
            transformOrigin: "center bottom",
            maxWidth: isWide ? 1300 : 760,
            textAlign: "center",
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: isWide ? 50 : 58,
            letterSpacing: -0.2,
            lineHeight: 1.18,
            color: "#ffffff",
            WebkitTextStroke: isWide ? "9px #0e0b12" : "10px #0e0b12",
            paintOrder: "stroke fill",
            textShadow: "0 4px 0 #0e0b12, 0 8px 18px rgba(0,0,0,0.72)",
          }}
        >
          {lineText}
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        boxSizing: "border-box",
        justifyContent: "flex-end",
        alignItems: "center",
        // v57 YouTube Shorts safe-zone placement (~69% height, generous right clearance for Like/Save/Share icons — matches Claude!)
        paddingBottom: isWide ? 64 : 495,
        paddingLeft: isWide ? 140 : 88,
        paddingRight: isWide ? 140 : 158,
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
          columnGap: isWide ? 24 : 20,
          rowGap: isWide ? 8 : 6,
          maxWidth: isWide ? 1380 : 760,
          textAlign: "center",
          lineHeight: 1.16,
          padding: "4px 8px",
          background: "transparent",
        }}
      >
        {activePhrases.map((tk, idx) => {
          const displayText = tk.text
            .replace(/['"‘’“”«»]/g, "")
            .replace(/[,;:]+$/g, "")
            .trim();
          if (!displayText) return null;
          const isSpoken = t >= tk.start - 0.02 && t <= tk.end + 0.08;
          const cleanPhrase = displayText.replace(/^[^0-9A-Za-zÀ-ỹ]+|[^0-9A-Za-zÀ-ỹ!]+$/g, "").toLowerCase();
          const isShock = SHOCK_KEYWORD_RE.test(cleanPhrase);
          // Clean Claude/v55 caption palette: crisp white resting text + bright warm gold #ffd23f active phrase!
          const activeColor = isShock && isHorrorMood ? "#ff4d5a" : "#ffd23f";
          const color = isSpoken ? activeColor : "#ffffff";
          const phraseAge = Math.max(0, t - tk.start);
          const phraseScale = isSpoken ? 1 + 0.04 * Math.sin(clamp(phraseAge / 0.12) * Math.PI * 0.5) : 1;
          const phraseLift = isSpoken ? -3 * Math.sin(clamp(phraseAge / 0.12) * Math.PI * 0.5) : 0;

          return (
            <span
              key={`${idx}-${tk.start}`}
              style={{
                display: "inline-block",
                whiteSpace: "nowrap",
                fontFamily: FONT,
                fontWeight: 900,
                fontSize: isWide ? 56 : 64,
                letterSpacing: -0.2,
                color,
                transform: isSpoken ? `translateY(${phraseLift.toFixed(1)}px) scale(${phraseScale.toFixed(3)})` : undefined,
                WebkitTextStroke: isWide ? "9px #140f1a" : "10px #140f1a",
                paintOrder: "stroke fill",
                textShadow: isSpoken
                  ? `0 4px 0 #140f1a, 0 8px 16px ${isShock && isHorrorMood ? "rgba(255,55,75,0.68)" : "rgba(0,0,0,0.68)"}`
                  : "0 4px 0 #140f1a, 0 7px 14px rgba(0,0,0,0.62)",
              }}
            >
              {displayText}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
