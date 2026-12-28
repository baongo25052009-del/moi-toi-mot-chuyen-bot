// Beanmen v48 — 0-VND YouTube Growth & Packaging Engine
// Upgrades how every video is packaged, thumbnailed, linked, commented, and optimized after publish
// to maximize Shorts Feed retention, Search/Suggested CTR, comments, binge sessions, and subscribers.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import type { Story } from "../../src/schema";
import { ffmpegPath } from "../qa/ff";

export type GrowthGenre =
  | "rule_bent"
  | "history_weird"
  | "clever_trick"
  | "science_mystery"
  | "whatif"
  | "scifi"
  | "horror";

export type TitleAbStatus = "testing_a" | "testing_b" | "testing_c" | "winning" | "done";

export type VideoStatPoint = {
  at: string;
  views: number;
  likes: number;
  comments: number;
};

export type AbTitleHistoryEntry = {
  videoId?: string;
  title: string;
  titleVariants?: [string, string, string];
  activeTitleIndex?: number;
  abStatus?: TitleAbStatus;
  titleChanges?: Array<{ at: string; fromTitle: string; toTitle: string; reason: string; viewsAtChange: number }>;
  scheduledAtUTC?: string;
  publishedAt?: string;
  statsHistory?: VideoStatPoint[];
};

const STOPWORDS_VI = new Set([
  "la", "va", "cua", "cho", "voi", "khi", "ma", "thi", "lai", "ra", "sao", "neu", "gi", "xay",
  "co", "khong", "trong", "ngoai", "tren", "duoi", "mot", "hai", "ba", "cac", "nhung", "nay",
  "kia", "day", "do", "bi", "duoc", "nhu", "the", "nao", "se", "da", "dang", "tu", "den", "ve",
  "cung", "rat", "qua", "lam", "di", "tai", "vi", "ma", "o", "nha", "nguoi", "ban", "minh",
  "ho", "no", "ai", "chuyen", "shorts", "tap", "phut", "giay", "ngay", "gio", "nam",
]);

function foldAscii(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function toTagToken(s: string): string {
  return s
    .normalize("NFC")
    .replace(/#shorts\b/gi, "")
    .replace(/[#?!.,:;()[\]"'“”‘’—–|\\/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toHashtag(phrase: string): string | null {
  const folded = foldAscii(toTagToken(phrase));
  const parts = folded
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS_VI.has(w) && /^[a-z0-9]+$/.test(w))
    .slice(0, 3);
  if (parts.length === 0) return null;
  const camel = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");
  if (camel.length < 4 || camel.length > 26) return null;
  return `#${camel}`;
}

/**
 * Extracts crisp Vietnamese 2-3 word SEO phrases directly from the episode title, opening hook,
 * and cached YouTube/science trends so each upload ranks on topic-specific queries (not generic tags).
 */
export function extractDynamicTags(
  title: string,
  hook: string,
  genre: GrowthGenre,
  trendTitles: string[] = [],
  maxTotalChars = 440,
): string[] {
  const baseByGenre: Record<GrowthGenre, string[]> = {
    rule_bent: ["Mỗi Tối Một Chuyện", "hoạt hình 3D", "hài tình huống", "sẽ ra sao nếu", "quy luật ngược đời"],
    history_weird: ["Mỗi Tối Một Chuyện", "chuyện có thật", "lịch sử kỳ lạ", "hoạt hình 3D", "sự thật khó tin"],
    clever_trick: ["Mỗi Tối Một Chuyện", "mánh khóe thông minh", "lật kèo", "hoạt hình 3D", "hài hước"],
    science_mystery: ["Mỗi Tối Một Chuyện", "bí ẩn khoa học", "kiến thức thú vị", "hoạt hình 3D", "giải mã bí ẩn"],
    whatif: ["Mỗi Tối Một Chuyện", "sẽ ra sao nếu", "hoạt hình 3D", "giả tưởng việt nam", "what if việt nam"],
    scifi: ["Mỗi Tối Một Chuyện", "khoa học viễn tưởng", "sẽ ra sao nếu", "hoạt hình 3D", "tương lai"],
    horror: ["Mỗi Tối Một Chuyện", "truyện kinh dị", "bí ẩn đêm khuya", "hoạt hình 3D", "chuyện ma ngắn"],
  };

  const candidates: string[] = [...baseByGenre[genre]];

  // 1. Add the clean core title phrase (great exact-match query signal)
  const cleanTitle = toTagToken(title);
  if (cleanTitle.length >= 8 && cleanTitle.length <= 58) candidates.push(cleanTitle);

  // 2. Extract distinctive 2-3 word phrases from title & hook
  const extractPhrases = (text: string, limit: number) => {
    const words = toTagToken(text).split(/\s+/).filter(Boolean);
    let added = 0;
    for (let i = 0; i < words.length - 1 && added < limit; i++) {
      const w1 = foldAscii(words[i]);
      const w2 = foldAscii(words[i + 1]);
      if (w1.length < 2 || w2.length < 2) continue;
      if (STOPWORDS_VI.has(w1) || STOPWORDS_VI.has(w2)) continue;
      const bi = `${words[i]} ${words[i + 1]}`;
      if (bi.length >= 5 && bi.length <= 28) {
        candidates.push(bi);
        added++;
      }
      if (i < words.length - 2 && added < limit) {
        const w3 = foldAscii(words[i + 2]);
        if (w3.length >= 2 && !STOPWORDS_VI.has(w3)) {
          const tri = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
          if (tri.length >= 8 && tri.length <= 36) {
            candidates.push(tri);
            added++;
          }
        }
      }
    }
  };
  extractPhrases(title, 5);

  // 2b. Mix up to 2 relevant trending topic overlaps BEFORE generic filler phrases (no unrelated spam!)
  const titleFoldTokens = foldAscii(cleanTitle)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const titleWords = new Set(titleFoldTokens.filter((w) => w.length >= 3 && !STOPWORDS_VI.has(w)));
  const titleBigrams = new Set<string>();
  for (let i = 0; i < titleFoldTokens.length - 1; i++) {
    const a = titleFoldTokens[i];
    const b = titleFoldTokens[i + 1];
    if (!STOPWORDS_VI.has(a) && !STOPWORDS_VI.has(b)) titleBigrams.add(`${a} ${b}`);
  }
  let trendAdded = 0;
  for (const tTitle of trendTitles) {
    if (trendAdded >= 2) break;
    const tClean = toTagToken(tTitle);
    const tWords = tClean.split(/\s+/).filter(Boolean);
    const tFoldWords = tWords.map((w) => foldAscii(w));
    const matchedWords = new Set(tFoldWords.filter((w) => titleWords.has(w)));
    let hasBigram = false;
    for (let i = 0; i < tFoldWords.length - 1; i++) {
      if (titleBigrams.has(`${tFoldWords[i]} ${tFoldWords[i + 1]}`)) {
        hasBigram = true;
        break;
      }
    }
    const overlap = hasBigram || matchedWords.size >= 2;
    if (!overlap) continue;
    // Keep concise query-friendly snippet (prefer full phrase if <= 42 chars, else tail/keyword window)
    if (tClean.length >= 8 && tClean.length <= 42) {
      candidates.push(tClean);
      trendAdded++;
    } else if (tWords.length >= 4) {
      const compact = tWords.slice(-3).join(" ");
      if (compact.length >= 6 && compact.length <= 36) {
        candidates.push(compact);
        trendAdded++;
      }
    }
  }

  extractPhrases(hook, 3);

  candidates.push("hoạt hình ngắn việt nam", "kể chuyện đêm khuya", "cái kết bất ngờ", "shorts việt nam", "youtube shorts");

  // Deduplicate case-insensitively and enforce YouTube's 500-char total tag budget (safe margin: 440 chars)
  const seen = new Set<string>();
  const out: string[] = [];
  let totalLen = 0;
  for (const raw of candidates) {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean || clean.length < 3 || clean.length > 60) continue;
    const key = foldAscii(clean);
    if (seen.has(key)) continue;
    const cost = clean.length + (out.length > 0 ? 1 : 0);
    if (totalLen + cost > maxTotalChars) continue;
    seen.add(key);
    out.push(clean);
    totalLen += cost;
    if (out.length >= 16) break;
  }
  return out;
}

/**
 * Builds high-retention, search-friendly Vietnamese description + dynamic tags + 3-4 crisp hashtags
 * (YouTube only surfaces up to 3 hashtags above the title — stuffing 5+ dilutes relevance).
 */
export function buildGrowthMetadata(
  story: Story,
  genre: GrowthGenre,
  ownerComment: string,
  playlists: { horror?: string; whatif?: string; shorts?: string },
  opts?: { trendTitles?: string[]; publishSlotsVN?: string[] },
): { description: string; tags: string[]; playlistIds: string[]; hashtags: string[] } {
  const mainPlaylistId = genre === "horror" ? playlists.horror : playlists.whatif;
  const playlistIds = [mainPlaylistId, playlists.shorts].filter(
    (id): id is string => Boolean(id && /^PL[A-Za-z0-9_-]{8,}$/.test(id)),
  );

  const genreHashtag: Record<GrowthGenre, string> = {
    rule_bent: "#HaiTinhHuong",
    history_weird: "#ChuyenCoThat",
    clever_trick: "#LatKeo",
    science_mystery: "#BiAnKhoaHoc",
    whatif: "#SeRaSaoNeu",
    scifi: "#VienTuong",
    horror: "#ChuyenDemKhuya",
  };
  const dynamicHash = toHashtag(story.title);
  const hashtags = [...new Set(["#Shorts", "#MoiToiMotChuyen", genreHashtag[genre], ...(dynamicHash ? [dynamicHash] : [])])].slice(0, 4);

  const hook = (story.shots[0]?.say ?? story.title).normalize("NFC").trim();
  const cleanTitle = story.title.replace(/\s*#shorts\s*$/i, "").normalize("NFC").trim();
  const slotsLabel = (opts?.publishSlotsVN && opts.publishSlotsVN.length > 0 ? opts.publishSlotsVN : ["11:15", "20:30"]).join(" & ");
  const tags = extractDynamicTags(cleanTitle, hook, genre, opts?.trendTitles ?? []);
  const cleanComment = upgradeOwnerComment(ownerComment, genre);

  const bingeLine =
    mainPlaylistId && /^PL[A-Za-z0-9_-]{8,}$/.test(mainPlaylistId)
      ? `▶️ Xem trọn bộ tập cùng chủ đề tại đây: https://www.youtube.com/playlist?list=${mainPlaylistId}`
      : playlists.shorts && /^PL[A-Za-z0-9_-]{8,}$/.test(playlists.shorts)
        ? `▶️ Xem thêm hoạt hình ngắn siêu cuốn: https://www.youtube.com/playlist?list=${playlists.shorts}`
        : `▶️ Khám phá trọn bộ tập mới tại: https://www.youtube.com/@moitoimotchuyenofficial/shorts`;

  const description = [
    `${cleanTitle} — ${hook}`.slice(0, 260),
    "",
    `👇 ${cleanComment}`,
    "",
    bingeLine,
    `🔔 Bấm ĐĂNG KÝ để xem tập hoạt hình 3D mới lúc ${slotsLabel} mỗi ngày: https://www.youtube.com/@moitoimotchuyenofficial?sub_confirmation=1`,
    "",
    hashtags.join(" "),
  ].join("\n");

  return { description, tags, playlistIds, hashtags };
}

/**
 * Sharpens an owner engagement comment so it drives BOTH replays (pointing at an early visual beat)
 * and fast A/B reply threads (which strongly boosts Shorts Feed expansion in the first 2 hours).
 * Never allows URLs (which trigger YouTube's spam hold filter).
 */
export function upgradeOwnerComment(comment: string, genre: GrowthGenre): string {
  const sanitized = comment.replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
  const hasQuestionOrChoice = /[?]|\(A\)|\bA\b.*\bB\b|0:0\d|giây thứ/i.test(sanitized);
  if (sanitized.length >= 28 && hasQuestionOrChoice) {
    return sanitized.slice(0, 240);
  }
  const hookSuffix: Record<GrowthGenre, string> = {
    rule_bent: "Bạn chọn tận dụng (A) hay sửa lại luật (B)? Kéo lại 0:02 xem kỹ nhé! 👇",
    history_weird: "Nghe như bịa nhưng có thật — bạn tin 100% (A) hay nửa tin nửa ngờ (B)? 👇",
    clever_trick: "Pha xử lý này bạn chấm mấy điểm trên 10? Comment A (>=8đ) hay B (<8đ)! 👇",
    science_mystery: "Bạn đoán ra lời giải từ giây 0:03 (A) hay xem tới cuối mới vỡ òa (B)? 👇",
    whatif: "Nếu gặp đúng chuyện này bạn chọn làm liều (A) hay đứng yên (B)? 👇",
    scifi: "Nếu có ngoài đời thật bạn dám thử (A) hay né xa (B)? 👇",
    horror: "Kéo lại đúng 0:01 nhìn góc khung hình xem có thấy chi tiết lạ không? Ai thấy bình luận ngay! 👇",
  };
  const merged = sanitized.length >= 12 ? `${sanitized} ${hookSuffix[genre]}` : hookSuffix[genre];
  return merged.slice(0, 240);
}

/**
 * Evaluates a published Short's view velocity against the channel's recent median and decides
 * whether to keep testing, lock in as a winner, or rotate to the next A/B/C title variant.
 */
export function evaluateTitleAbTest(
  entry: AbTitleHistoryEntry,
  currentViews: number,
  channelMedianViews: number,
  nowMs: number = Date.now(),
): {
  action: "keep" | "mark_winning" | "swap_title" | "mark_done";
  nextIndex?: number;
  nextTitle?: string;
  nextStatus: TitleAbStatus;
  reason: string;
} {
  const variants = entry.titleVariants;
  const curIdx = entry.activeTitleIndex ?? 0;
  const curStatus: TitleAbStatus = entry.abStatus ?? (curIdx === 0 ? "testing_a" : curIdx === 1 ? "testing_b" : "testing_c");

  if (!variants || variants.length < 2) {
    return { action: "keep", nextStatus: curStatus, reason: "Chưa có phương án tiêu đề B/C dự phòng" };
  }
  if (curStatus === "winning" || curStatus === "done") {
    return { action: "keep", nextStatus: curStatus, reason: `Đã chốt trạng thái ${curStatus}` };
  }

  const pubIso = entry.publishedAt ?? entry.scheduledAtUTC;
  const pubMs = pubIso ? Date.parse(pubIso) : NaN;
  if (!Number.isFinite(pubMs)) {
    return { action: "keep", nextStatus: curStatus, reason: "Thiếu thời gian công khai" };
  }
  const ageHours = (nowMs - pubMs) / 3_600_000;
  if (ageHours < 24) {
    return { action: "keep", nextStatus: curStatus, reason: `Mới đăng ${ageHours.toFixed(1)}h (< 24h) — giữ nguyên để thuật toán phân phối` };
  }

  const safeMedian = Math.max(500, channelMedianViews || 0);
  // v49: Only lock "winning" once a Short genuinely BREAKS OUT above the 1K seed ceiling!
  const winThreshold = Math.max(1800, Math.round(safeMedian * 1.45));
  const weakThreshold = Math.max(900, Math.round(safeMedian * 0.96));

  if (currentViews >= winThreshold) {
    return {
      action: "mark_winning",
      nextStatus: "winning",
      reason: `Đang hút view tốt (${currentViews} >= ${winThreshold}) — giữ nguyên tiêu đề thắng!`,
    };
  }

  const formatForYoutube = (raw: string) => {
    const clean = raw.replace(/\s*#shorts\s*$/i, "").trim().slice(0, 88);
    return `${clean} #shorts`;
  };

  const changes = entry.titleChanges ?? [];
  if (curIdx === 0 && ageHours >= 24 && currentViews < weakThreshold && variants[1]) {
    const nextTitle = formatForYoutube(variants[1]);
    if (nextTitle.toLowerCase() !== entry.title.toLowerCase()) {
      return {
        action: "swap_title",
        nextIndex: 1,
        nextTitle,
        nextStatus: "testing_b",
        reason: `Sau ${ageHours.toFixed(0)}h chỉ đạt ${currentViews} view (< ngưỡng ${weakThreshold}) → chuyển sang tiêu đề B`,
      };
    }
  }

  if (curIdx === 1 && changes.length >= 1 && variants[2]) {
    const lastChangeMs = Date.parse(changes[changes.length - 1].at);
    const hoursSinceB = Number.isFinite(lastChangeMs) ? (nowMs - lastChangeMs) / 3_600_000 : 0;
    const viewsAtB = changes[changes.length - 1].viewsAtChange ?? 0;
    const liftRatio = viewsAtB > 0 ? (currentViews - viewsAtB) / viewsAtB : currentViews > 0 ? 1 : 0;
    if (hoursSinceB >= 36 && currentViews < weakThreshold && liftRatio < 0.35) {
      const nextTitle = formatForYoutube(variants[2]);
      if (nextTitle.toLowerCase() !== entry.title.toLowerCase()) {
        return {
          action: "swap_title",
          nextIndex: 2,
          nextTitle,
          nextStatus: "testing_c",
          reason: `Bản B sau ${hoursSinceB.toFixed(0)}h vẫn yếu (${currentViews} view, +${Math.round(liftRatio * 100)}%) → chuyển sang tiêu đề C`,
        };
      }
    }
  }

  if (curIdx >= 2 && changes.length >= 2) {
    const lastChangeMs = Date.parse(changes[changes.length - 1].at);
    if (Number.isFinite(lastChangeMs) && nowMs - lastChangeMs >= 48 * 3_600_000) {
      return {
        action: "mark_done",
        nextStatus: "done",
        reason: `Đã hoàn tất đủ 3 phương án tiêu đề A/B/C (${currentViews} view).`,
      };
    }
  }

  return {
    action: "keep",
    nextStatus: curStatus,
    reason: `Tiếp tục theo dõi bản ${String.fromCharCode(65 + curIdx)} (${currentViews} view sau ${ageHours.toFixed(0)}h).`,
  };
}

function probeDurationSec(mp4Path: string): number {
  const ff = ffmpegPath();
  const sibling = path.join(path.dirname(ff), process.platform === "win32" ? "ffprobe.exe" : "ffprobe");
  const probeBin = fs.existsSync(sibling) ? sibling : "ffprobe";
  try {
    const out = execFileSync(
      probeBin,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mp4Path],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    const d = Number(out);
    return Number.isFinite(d) && d > 1 ? d : 30;
  } catch {
    return 30;
  }
}

/**
 * Scores a raw RGB frame (96x170) for thumbnail appeal: avoids black/dark/washed frames,
 * rewards crisp edge detail (action/character outline), balanced exposure, and colorfulness.
 */
function scoreRawFrameRgb(buf: Buffer, w: number, h: number): number {
  const pxCount = w * h;
  if (buf.length < pxCount * 3) return -1;
  let sumLuma = 0;
  let sumSat = 0;
  let sumEdge = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3;
      const r = buf[idx];
      const g = buf[idx + 1];
      const b = buf[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sumLuma += luma;
      sumSat += mx > 0 ? (mx - mn) / mx : 0;
      if (x > 0 && y > 0) {
        const left = (y * w + (x - 1)) * 3;
        const up = ((y - 1) * w + x) * 3;
        const lumaL = 0.299 * buf[left] + 0.587 * buf[left + 1] + 0.114 * buf[left + 2];
        const lumaU = 0.299 * buf[up] + 0.587 * buf[up + 1] + 0.114 * buf[up + 2];
        sumEdge += Math.abs(luma - lumaL) + Math.abs(luma - lumaU);
      }
    }
  }

  const avgLuma = sumLuma / pxCount;
  const avgSat = sumSat / pxCount;
  const avgEdge = sumEdge / pxCount;
  // Penalize very dark (<38) or blown-out (>218) frames heavily
  const exposureScore = avgLuma < 38 ? avgLuma / 38 : avgLuma > 218 ? Math.max(0.1, (255 - avgLuma) / 37) : 1.0;
  return exposureScore * (avgEdge * 1.35 + avgSat * 42 + 1);
}

function renderHeroThumbAt(bin: string, mp4Path: string, seekSec: number, outThumbPath: string): boolean {
  // 16:9 hero card: blurred, saturated full-bleed backdrop + full uncropped crisp 9:16 center frame
  // so characters are NEVER decapitated by naive horizontal center-cropping!
  const filter = [
    "[0:v]split=2[bg][fg]",
    "[bg]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=26:4,eq=brightness=-0.06:saturation=1.24:contrast=1.06[bgb]",
    "[fg]scale=-2:708:flags=lanczos,eq=contrast=1.07:saturation=1.10[fgs]",
    "[bgb][fgs]overlay=(W-w)/2:(H-h)/2,format=yuvj420p",
  ].join(";");
  try {
    execFileSync(
      bin,
      [
        "-y",
        "-v",
        "error",
        "-ss",
        seekSec.toFixed(2),
        "-i",
        mp4Path,
        "-filter_complex",
        filter,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        outThumbPath,
      ],
      { stdio: "ignore" },
    );
    return fs.existsSync(outThumbPath) && fs.statSync(outThumbPath).size > 8_000 && fs.statSync(outThumbPath).size < 2 * 1024 * 1024;
  } catch {
    return false;
  }
}

/**
 * Scans 6 evenly spaced moments inside the MP4, picks the 2 sharpest/most colorful distinct moments,
 * and exports crisp 1280x720 Hero Card thumbnails (primary A + backup B) without cropping characters!
 */
export function buildHeroThumbnails(
  mp4Path: string,
  title: string,
  outThumbAPath: string,
  outThumbBPath?: string,
): { thumbPath?: string; thumbBPath?: string; pickedSecA?: number; pickedSecB?: number } {
  const bin = ffmpegPath();
  const dur = probeDurationSec(mp4Path);
  const w = 96;
  const h = 170;
  const sampleFracs = [0.12, 0.25, 0.40, 0.55, 0.70, 0.84];
  const scored: Array<{ sec: number; score: number }> = [];

  for (const frac of sampleFracs) {
    const sec = Math.max(0.5, Math.min(dur - 0.6, dur * frac));
    try {
      const raw = execFileSync(
        bin,
        ["-v", "error", "-ss", sec.toFixed(2), "-i", mp4Path, "-vf", `scale=${w}:${h}`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
        { maxBuffer: 4 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
      );
      const score = scoreRawFrameRgb(raw, w, h);
      if (score > 0) scored.push({ sec, score });
    } catch {
      // skip unreadable frame timestamp
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const bestA = scored[0]?.sec ?? Math.min(dur * 0.25, 4);
  const minGap = Math.max(2.5, Math.min(8, dur * 0.22));
  const bestB = scored.find((s) => Math.abs(s.sec - bestA) >= minGap)?.sec ?? scored[1]?.sec;

  fs.mkdirSync(path.dirname(outThumbAPath), { recursive: true });
  const okA = renderHeroThumbAt(bin, mp4Path, bestA, outThumbAPath);
  let thumbPath: string | undefined;
  let thumbBPath: string | undefined;
  const cleanHeadline = title.replace(/\s*#shorts\s*$/i, "").trim().slice(0, 48);

  if (okA) {
    thumbPath = outThumbAPath;
    console.log(`🖼️ Đã tạo thumbnail Hero 1280x720 (bản A) tại ${bestA.toFixed(1)}s — không cụt nhân vật (${cleanHeadline})`);
  } else {
    // Graceful fallback to earliest clean timestamp
    for (const fallbackSec of [Math.min(4, dur * 0.2), 1.0]) {
      if (renderHeroThumbAt(bin, mp4Path, fallbackSec, outThumbAPath)) {
        thumbPath = outThumbAPath;
        console.log(`🖼️ Đã tạo thumbnail Hero 1280x720 dự phòng tại ${fallbackSec.toFixed(1)}s`);
        break;
      }
    }
  }

  if (outThumbBPath && typeof bestB === "number" && renderHeroThumbAt(bin, mp4Path, bestB, outThumbBPath)) {
    thumbBPath = outThumbBPath;
    console.log(`🖼️ Đã lưu thêm thumbnail A/B (bản B) tại ${bestB.toFixed(1)}s`);
  }

  return { thumbPath, thumbBPath, pickedSecA: okA ? bestA : undefined, pickedSecB: thumbBPath ? bestB : undefined };
}

/** Loads cached trending titles (YouTube/science/Google Trends) for SEO keyword enrichment. */
export function loadCachedTrendTitles(repoRoot: string): string[] {
  try {
    const p = path.join(repoRoot, "state", "trending-topics.json");
    if (!fs.existsSync(p)) return [];
    const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
      trendingSignals?: Array<{ title?: string }>;
      hotShorts?: Array<{ title?: string }>;
    };
    return [
      ...(raw.trendingSignals ?? []).map((x) => x.title ?? ""),
      ...(raw.hotShorts ?? []).map((x) => x.title ?? ""),
    ].filter(Boolean);
  } catch {
    return [];
  }
}

export { foldAscii };
