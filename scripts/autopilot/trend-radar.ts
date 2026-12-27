#!/usr/bin/env tsx
// 0-VND Live YouTube & Vietnam Trend Radar (v41, Bot-Check-Proof!)
// Unlike `yt-dlp` video downloads (blocked on datacenter IPs), every source here is lightweight public HTML/RSS
// or official YouTube Data API v3 (OAuth):
//   1. Million-view Shorts competitor radar (@RicksClips3000, @zackdfilms, @Fern-tv, @NutshellAnimations, @WhatIfScienceShow)
//      — parses REAL latest Shorts titles + numeric view counts directly from public channel pages.
//   2. Vietnam Science & Mystery News RSS (Google News Science VN) + filtered Google News VN (zero sports/lottery/politics).
//   3. Google Trends RSS (VN + US) filtered strictly to safe, story-worthy cultural/seasonal hooks.
//   4. Optional Official YouTube Data API v3 (when YT_CLIENT_ID/SECRET/REFRESH_TOKEN are present in CI):
//      - Reads our OWN channel's real view stats so we double down on winning genres & hook patterns.
//      - Reads VN `mostPopular` chart signals.
//   5. Synthesizes 6-8 scored, ORIGINAL, concrete Vietnamese Short ideas via Free LLM Waterfall (Gemini -> Groq -> OpenRouter),
//      writing `state/trending-topics.json` (read automatically by `zero-cost-agent.ts` AND the Web Studio!).
//
// Usage:
//   npx tsx scripts/autopilot/trend-radar.ts [--max-per-channel=12] [--skip-llm]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callFreeLlmWaterfall, extractJsonBlock } from "./research-viral-channels";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHANNELS_PATH = path.join(REPO_ROOT, "presets", "reference-channels.json");
const HISTORY_PATH = path.join(REPO_ROOT, "state", "published-history.json");
const OUTPUT_PATH = path.join(REPO_ROOT, "state", "trending-topics.json");
const BRIEFS_PATH = path.join(REPO_ROOT, "presets", "evolution-briefs.json");

export type HotShortSignal = {
  channel: string;
  title: string;
  views: number;
  viewsText: string;
  patternNote: string;
};

export type TrendFeedItem = {
  source: "trends_vn" | "trends_us" | "sci_vn" | "news_vn" | "yt_popular_vn";
  title: string;
  meta: string;
  genreHint: string;
};

export type OwnTopVideo = {
  videoId: string;
  title: string;
  genre: string;
  views: number;
  likes: number;
};

export type ScoredViralIdea = {
  genre: string;
  title: string;
  hook: string;
  twist: string;
  suggestedSetting: string;
  inspirationSource: string;
  score: number;
  reason: string;
};

export type TrendingTopicsSnapshot = {
  version: "v41";
  updatedAt: string;
  sourceProvider: string;
  counts: {
    shortsSignals: number;
    vnScienceNews: number;
    vnTrends: number;
    usTrends: number;
    ytPopularVN: number;
    ownChannelAnalyzed: number;
  };
  winningPatterns: string[];
  hotShorts: HotShortSignal[];
  trendingSignals: TrendFeedItem[];
  ownChannelTop: OwnTopVideo[];
  viralIdeaQueue: ScoredViralIdea[];
};

const UNSAFE_OR_NOISE_RE =
  /(?:xsmb|xsmn|xsmt|kết\s*quả\s*xổ\s*số|lô\s*đề|bóng\s*đá|trực\s*tiếp|\bvs\b|đấu\s+với|chelsea|arsenal|liverpool|manchester|real\s*madrid|barcelona|champions\s*league|premier\s*league|ngoại\s*hạng|persib|psim|igor\s*thiago|tử\s*vong|tai\s*nạn|giết|hiếp|tự\s*tử|ma\s*túy|chính\s*trị|bầu\s*cử|tham\s*nhũng|bắt\s*giữ|khởi\s*tố|cổ\s*phiếu|chứng\s*khoán|tỷ\s*giá|lãi\s*suất|90phut|cá\s*độ|kèo\s*nhà\s*cái|thi\s*lớp\s*10|đề\s*thi|điểm\s*chuẩn|lịch\s*thi|nato|quân\s*sự|tên\s*lửa|chiến\s*tranh|xung\s*đột|ngân\s*sách|tuyên\s*bố|chủ\s*tịch|tổng\s*thống|thủ\s*tướng|bộ\s*trưởng|quốc\s*hội|chính\s*phủ|đầu\s*hàng|ngoại\s*giao|trump|biden|ukraine|israel|iran|gaza|cuba|election|shoot|killed|murder|lottery|betting)/i;

export function isStoryWorthyTrend(text: string): boolean {
  const clean = text.trim();
  if (clean.length < 6 || clean.length > 140) return false;
  if (UNSAFE_OR_NOISE_RE.test(clean)) return false;
  return true;
}

export function parseViewCount(raw: string): number {
  const s = raw.toLowerCase().replace(/,/g, "").trim();
  const m = s.match(/([\d.]+)\s*(billion|b|million|m|thousand|k|triệu|nghìn|tỷ)?/i);
  if (!m) return 0;
  const num = Number.parseFloat(m[1]);
  if (!Number.isFinite(num)) return 0;
  const unit = (m[2] ?? "").toLowerCase();
  if (unit === "billion" || unit === "b" || unit === "tỷ") return Math.round(num * 1_000_000_000);
  if (unit === "million" || unit === "m" || unit === "triệu") return Math.round(num * 1_000_000);
  if (unit === "thousand" || unit === "k" || unit === "nghìn") return Math.round(num * 1_000);
  return Math.round(num);
}

export function formatViewsVN(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, "").replace(".", ",")} triệu lượt xem`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K lượt xem`;
  return `${views} lượt xem`;
}

export function classifyPattern(title: string): string {
  const t = title.toLowerCase();
  if (/\bwhat if\b|nếu\b/.test(t)) return "Giả tưởng quy luật ngược (Sẽ ra sao nếu)";
  if (/\bhow\b|cách\b/.test(t)) return "Giải mã cơ chế / Mẹo bất ngờ (Cách hoạt động)";
  if (/\bwhy\b|vì sao|tại sao/.test(t)) return "Mở câu hỏi tò mò (Tại sao?)";
  if (/\b(faked|trick|stole|thief|reported|scam|escaped|outsmart|loophole)\b|lừa|trộm|lách luật/.test(t)) {
    return "Cú lừa / Mánh khóe lật ngược tình thế";
  }
  if (/\b(deadliest|never|can't|impossible|fastest|largest|pushed|until)\b|không thể|cấm/.test(t)) {
    return "Thử thách / Giới hạn cực đoan";
  }
  if (/(\d+|month|day|year|hour|minute|second)/.test(t)) return "Neo con số cụ thể gây tò mò";
  return "Chuyện kể 1 biến cố bất ngờ";
}

export function decodeHtmlEntities(s: string): string {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .trim();
}

export function parseShortsFromChannelHtml(channelName: string, html: string, limit = 12): HotShortSignal[] {
  const out: HotShortSignal[] = [];
  const seen = new Set<string>();
  const matches = [...html.matchAll(/"accessibilityText":"([^"]{8,220}?\s*-\s*(?:play Short|phát video Short[s]?|phát Short))"/gi)];
  for (const m of matches) {
    const raw = m[1]
      .replace(/\s*-\s*(?:play Short|phát video Short[s]?|phát Short)$/i, "")
      .replace(/\\"/g, '"')
      .replace(/\\u0026/g, "&")
      .trim();
    const vm = raw.match(/^(.*?),\s*([\d.,]+\s*(?:billion|million|thousand|triệu|nghìn|tỷ|[kmb])?\s*(?:views|lượt\s*xem).*)$/i);
    const splitIdx = vm ? -1 : raw.lastIndexOf(",");
    if (!vm && splitIdx < 4) continue;
    const titlePart = vm ? vm[1] : raw.slice(0, splitIdx);
    const viewsPart = (vm ? vm[2] : raw.slice(splitIdx + 1)).trim();
    const title = decodeHtmlEntities(titlePart).replace(/\s*#shorts?\b/gi, "").trim();
    if (!title || seen.has(title.toLowerCase())) continue;
    // Skip animation-meme fan edits that don't match storytelling
    if (/\banimation\s*meme\b/i.test(title)) continue;
    seen.add(title.toLowerCase());
    const views = parseViewCount(viewsPart);
    out.push({
      channel: channelName,
      title: title.slice(0, 120),
      views,
      viewsText: views > 0 ? formatViewsVN(views) : viewsPart,
      patternNote: classifyPattern(title),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function parseRssTitles(
  xml: string,
  source: TrendFeedItem["source"],
  limit = 10,
): TrendFeedItem[] {
  const out: TrendFeedItem[] = [];
  const seen = new Set<string>();
  const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  for (const b of blocks) {
    const rawTitle = b[1].match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
    const traffic = b[1].match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/)?.[1] ?? "";
    const clean = decodeHtmlEntities(rawTitle).replace(/\s+-\s+[^-]{2,40}$/, "").trim();
    if (!isStoryWorthyTrend(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let genreHint = "whatif";
    if (/(vũ trụ|apollo|mặt trăng|mặt trời|sao|thiên văn|ai|robot|tia x|lượng tử|độ c|khoa học|nhiệt|khói|vật lý)/i.test(clean)) {
      genreHint = "science_mystery";
    } else if (/(bí ẩn|lạ|kỳ dị|hóa thạch|khảo cổ|cổ đại|năm trước|lịch sử|tết)/i.test(clean)) {
      genreHint = "history_weird";
    } else if (/(lừa|chiêu|mánh|cảnh báo|mẹo)/i.test(clean)) {
      genreHint = "clever_trick";
    }

    out.push({
      source,
      title: clean.normalize("NFC"),
      meta: traffic ? `${traffic} lượt tìm` : source === "sci_vn" ? "Tin khoa học VN" : source === "news_vn" ? "Tin nổi bật VN" : "Xu hướng tìm kiếm",
      genreHint,
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchText(url: string, timeoutMs = 10_000, acceptLang = "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"): Promise<string | null> {
  try {
    const r = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept-Language": acceptLang,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  }
}

async function fetchOfficialYouTubeInsights(): Promise<{ ownTop: OwnTopVideo[]; popularVN: TrendFeedItem[] }> {
  const clientId = process.env.YT_CLIENT_ID?.trim();
  const clientSecret = process.env.YT_CLIENT_SECRET?.trim();
  const refreshToken = process.env.YT_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) return { ownTop: [], popularVN: [] };

  try {
    const tokResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokResp.ok) return { ownTop: [], popularVN: [] };
    const { access_token: token } = (await tokResp.json()) as { access_token?: string };
    if (!token) return { ownTop: [], popularVN: [] };

    const headers = { Authorization: `Bearer ${token}` };
    const ownTop: OwnTopVideo[] = [];
    const popularVN: TrendFeedItem[] = [];

    // 1. Read own channel's real video performance from published-history.json
    if (fs.existsSync(HISTORY_PATH)) {
      const h = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as {
        entries?: Array<{ videoId?: string; title?: string; genre?: string }>;
      };
      const entries = (h.entries ?? []).filter((e) => e.videoId).slice(-40);
      const genreById = new Map(entries.map((e) => [String(e.videoId), String(e.genre ?? "whatif")]));
      const ids = entries.map((e) => String(e.videoId)).join(",");
      if (ids) {
        const vr = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(ids)}`,
          { headers, signal: AbortSignal.timeout(10_000) },
        );
        if (vr.ok) {
          const vj = (await vr.json()) as {
            items?: Array<{
              id: string;
              snippet?: { title?: string };
              statistics?: { viewCount?: string; likeCount?: string };
            }>;
          };
          for (const it of vj.items ?? []) {
            ownTop.push({
              videoId: it.id,
              title: String(it.snippet?.title ?? "").replace(/\s*#shorts?\b/gi, "").trim(),
              genre: genreById.get(it.id) ?? "whatif",
              views: Number(it.statistics?.viewCount ?? 0),
              likes: Number(it.statistics?.likeCount ?? 0),
            });
          }
          ownTop.sort((a, b) => b.views - a.views);
        }
      }
    }

    // 2. Read VN mostPopular Science & Entertainment videos (only titles as trend inspiration, never copies!)
    const popResp = await fetch(
      "https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=VN&maxResults=18",
      { headers, signal: AbortSignal.timeout(10_000) },
    );
    if (popResp.ok) {
      const pj = (await popResp.json()) as {
        items?: Array<{ snippet?: { title?: string }; statistics?: { viewCount?: string } }>;
      };
      for (const it of pj.items ?? []) {
        const t = String(it.snippet?.title ?? "").trim();
        if (!isStoryWorthyTrend(t)) continue;
        const v = Number(it.statistics?.viewCount ?? 0);
        popularVN.push({
          source: "yt_popular_vn",
          title: t.slice(0, 100).normalize("NFC"),
          meta: v > 0 ? formatViewsVN(v) : "Thịnh hành YT VN",
          genreHint: "whatif",
        });
        if (popularVN.length >= 6) break;
      }
    }

    return { ownTop: ownTop.slice(0, 8), popularVN };
  } catch {
    return { ownTop: [], popularVN: [] };
  }
}

function trimWords(text: string, maxLen: number): string {
  const s = text.trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const idx = cut.lastIndexOf(" ");
  return (idx > maxLen * 0.5 ? cut.slice(0, idx) : cut).trim();
}

function buildDeterministicIdeas(
  hotShorts: HotShortSignal[],
  signals: TrendFeedItem[],
): ScoredViralIdea[] {
  const ideas: ScoredViralIdea[] = [];
  const sciNews = signals.filter((s) => s.source === "sci_vn").slice(0, 3);
  for (const n of sciNews) {
    ideas.push({
      genre: "science_mystery",
      title: `Sự Thật Lạ: ${trimWords(n.title, 42)}`,
      hook: `Có một phát hiện mới nghe như chuyện đùa: ${trimWords(n.title, 70)}.`,
      twist: "Hóa ra nguyên lý đứng sau lại cực kỳ đời thường và dễ hiểu đến bất ngờ.",
      suggestedSetting: "Phòng thí nghiệm kính sáng trưng kết hợp sân thượng hoàng hôn",
      inspirationSource: `Tin khoa học VN: ${trimWords(n.title, 64)}`,
      score: 84,
      reason: "Bám trực tiếp tin khoa học đang nổi tại Việt Nam hôm nay.",
    });
  }
  const topShort = hotShorts[0];
  if (topShort) {
    ideas.push({
      genre: "clever_trick",
      title: "Màn Lách Luật Khiến Cả Tiệm Phải Đứng Hình!",
      hook: "Một vị khách nghĩ ra mẹo cực dị để khỏi phải trả tiền, ai ngờ chủ tiệm còn cao tay hơn.",
      twist: "Cả hai đều tính toán trước từ giây đầu tiên và cái kết lật ngược hoàn toàn.",
      suggestedSetting: "Quán cà phê góc phố đông đúc với quầy thu ngân và bảng giá tiếng Việt",
      inspirationSource: `${topShort.channel} (${topShort.viewsText}): ${trimWords(topShort.title, 58)}`,
      score: 92,
      reason: `Mô-típ từ video ${topShort.viewsText}: ${topShort.patternNote}.`,
    });
  }
  ideas.push({
    genre: "rule_bent",
    title: "Luật Lệ Kỳ Lạ: Ai Ngáp Một Cái Mất Ngay 50 Nghìn!",
    hook: "Sáng nay cả phố bỗng áp dụng một luật kỳ quặc: cứ ngáp là ví tự động bay tiền.",
    twist: "Kẻ đứng thu tiền cuối cùng lại thua trắng vì bị đối thủ chiếu đúng một đoạn video ngáp liên hoàn.",
    suggestedSetting: "Đại lộ thành phố buổi sáng đông người qua lại với biển báo quy luật rõ nét",
    inspirationSource: "Cấu trúc giữ người xem kiểu giả tưởng 1 luật bị lệch",
    score: 88,
    reason: "Dễ hiểu khi tắt tiếng, mở đầu hài hước và có cú lật logic.",
  });
  return ideas.slice(0, 6);
}

export async function runTrendRadar(opts?: { maxPerChannel?: number; skipLlm?: boolean }): Promise<TrendingTopicsSnapshot> {
  const maxPerChannel = opts?.maxPerChannel ?? 12;
  const cfg = JSON.parse(fs.readFileSync(CHANNELS_PATH, "utf8")) as {
    channels: Array<{ name: string; url: string; focus: string }>;
  };

  console.log("📡 [TrendRadar v41] Quét trực tiếp Shorts triệu view + Tin khoa học VN + Xu hướng tìm kiếm...");

  // 1. Scan competitor YouTube Shorts public pages (zero yt-dlp, zero bot check!)
  const allShorts: HotShortSignal[] = [];
  for (const ch of cfg.channels) {
    const html = await fetchText(ch.url, 12_000, "en-US,en;q=0.9");
    if (!html) continue;
    const parsed = parseShortsFromChannelHtml(ch.name, html, maxPerChannel);
    if (parsed.length) {
      const top = [...parsed].sort((a, b) => b.views - a.views)[0];
      console.log(`   🔥 ${ch.name}: lấy được ${parsed.length} Shorts (cao nhất: ${top.viewsText})`);
      allShorts.push(...parsed);
    }
  }
  allShorts.sort((a, b) => b.views - a.views);
  const topShorts = allShorts.slice(0, 14);

  // 2. Fetch live RSS feeds in parallel
  const [trendsVnXml, trendsUsXml, sciVnXml, ytOfficial] = await Promise.all([
    fetchText("https://trends.google.com/trending/rss?geo=VN"),
    fetchText("https://trends.google.com/trending/rss?geo=US"),
    fetchText("https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=vi&gl=VN&ceid=VN:vi"),
    fetchOfficialYouTubeInsights(),
  ]);

  const vnTrends = trendsVnXml ? parseRssTitles(trendsVnXml, "trends_vn", 8) : [];
  const usTrends = trendsUsXml ? parseRssTitles(trendsUsXml, "trends_us", 6) : [];
  const sciVn = sciVnXml ? parseRssTitles(sciVnXml, "sci_vn", 8) : [];
  const allSignals = [...ytOfficial.popularVN, ...sciVn, ...vnTrends, ...usTrends.slice(0, 4)];

  // 3. Summarize top winning structural patterns from real high-view Shorts
  const patternCounts = new Map<string, number>();
  for (const s of topShorts.slice(0, 10)) {
    patternCounts.set(s.patternNote, (patternCounts.get(s.patternNote) ?? 0) + 1);
  }
  const winningPatterns = [...patternCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([pat, cnt]) => `${pat} (${cnt}/${Math.min(10, topShorts.length)} video nhiều view nhất)`);

  // 4. Read existing published titles so we never repeat old stories
  let existingTitles: string[] = [];
  try {
    const h = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as { entries?: Array<{ title?: string }> };
    existingTitles = (h.entries ?? []).map((e) => String(e.title ?? "")).filter(Boolean).slice(-20);
  } catch {
    // ignore
  }

  let sourceProvider = "live-rss-deterministic";
  let viralIdeaQueue: ScoredViralIdea[] = buildDeterministicIdeas(topShorts, allSignals);

  if (!opts?.skipLlm && (topShorts.length > 0 || allSignals.length > 0)) {
    const systemPrompt =
      "Bạn là Giám đốc Săn Xu Hướng cho kênh hoạt hình ngắn tiếng Việt 'Mỗi Tối Một Chuyện' (phong cách Ricks Clips × Zack D. Films). " +
      "Nhiệm vụ: phân tích các video Shorts triệu view mới nhất + tin khoa học & xu hướng Việt Nam hôm nay để sáng tạo 6 ý tưởng truyện HOÀN TOÀN MỚI, nguyên bản 100%, không đạo nhái, có khả năng kéo lượt xem cao nhất. Chỉ trả về JSON hợp lệ.";

    const userPrompt = `DỮ LIỆU XU HƯỚNG THỰC TẾ HÔM NAY:
1) Top video Shorts nhiều view nhất từ các kênh hoạt hình mẫu:
${topShorts.slice(0, 10).map((s) => `- [${s.channel} | ${s.viewsText}] ${s.title} (${s.patternNote})`).join("\n") || "(chưa có)"}

2) Tin khoa học & chủ đề đang nổi tại Việt Nam / thế giới (đã lọc sạch tin nhạy cảm/xổ số/bóng đá):
${allSignals.slice(0, 14).map((x) => `- [${x.source} | ${x.meta}] ${x.title}`).join("\n") || "(chưa có)"}

3) Video trên CHÍNH KÊNH CỦA TA có lượt xem cao nhất (để ưu tiên nhân rộng công thức thắng):
${ytOfficial.ownTop.slice(0, 5).map((v) => `- [${v.views} views | ${v.genre}] ${v.title}`).join("\n") || "(chưa có dữ liệu API)"}

4) CẤM LẶP LẠI các chủ đề đã làm gần đây:
${existingTitles.map((t) => `- ${t}`).join("\n")}

QUY TẮC BẮT BUỘC:
- Tạo ĐÚNG 6 ý tưởng tiếng Việt dễ hiểu, hài hước/tò mò cực mạnh, xoay quanh ĐỒ VẬT & HÀNH ĐỘNG CỤ THỂ dựng được 3D (không trừu tượng, không giáo điều, không bóng đá/xổ số/chính trị/tin buồn).
- Tuyệt đối KHÔNG nhắc tên riêng nhân vật kiểu "Minh", "Lan", "Tít" trong tiêu đề — dùng vai trò ("tên trộm", "chủ quán", "nhà khoa học", "ông cụ", "bạn").
- Chấm điểm "score" trung thực (70–98) dựa trên độ hút của hook + độ hợp xu hướng + khả năng dựng hình rõ ràng.

Trả về JSON đúng mẫu:
{
  "viralIdeaQueue": [
    {
      "genre": "rule_bent" | "whatif" | "clever_trick" | "science_mystery" | "history_weird" | "scifi" | "horror",
      "title": "Tiêu đề <= 55 ký tự gây tò mò có con số hoặc nghịch lý",
      "hook": "Câu mở đầu <= 14 từ đánh thẳng vào biến cố",
      "twist": "Cú lật cuối bất ngờ nhưng hợp lý, nối vòng lặp về đầu",
      "suggestedSetting": "1 đại bối cảnh 3D cụ thể",
      "inspirationSource": "Tên nguồn xu hướng hoặc video triệu view gợi cảm hứng",
      "score": 92,
      "reason": "1 câu tiếng Việt đơn giản giải thích vì sao ý tưởng này dễ hút lượt xem"
    }
  ]
}`;

    const llm = await callFreeLlmWaterfall(systemPrompt, userPrompt);
    if (llm) {
      try {
        const parsed = JSON.parse(extractJsonBlock(llm.text)) as { viralIdeaQueue?: ScoredViralIdea[] };
        if (Array.isArray(parsed.viralIdeaQueue) && parsed.viralIdeaQueue.length >= 3) {
          viralIdeaQueue = parsed.viralIdeaQueue
            .slice(0, 8)
            .map((i) => ({
              genre: String(i.genre || "whatif"),
              title: String(i.title || "").normalize("NFC").slice(0, 60),
              hook: String(i.hook || "").normalize("NFC"),
              twist: String(i.twist || "").normalize("NFC"),
              suggestedSetting: String(i.suggestedSetting || "").normalize("NFC"),
              inspirationSource: String(i.inspirationSource || "Xu hướng mới nhất").normalize("NFC"),
              score: Math.max(50, Math.min(99, Math.round(Number(i.score) || 82))),
              reason: String(i.reason || "").normalize("NFC"),
            }))
            .sort((a, b) => b.score - a.score);
          sourceProvider = llm.provider;
        }
      } catch (e) {
        console.warn(`⚠️ [TrendRadar] Lỗi đọc JSON từ ${llm.provider}, dùng danh sách nền: ${String(e).slice(0, 120)}`);
      }
    }
  }

  const snapshot: TrendingTopicsSnapshot = {
    version: "v41",
    updatedAt: new Date().toISOString(),
    sourceProvider,
    counts: {
      shortsSignals: topShorts.length,
      vnScienceNews: sciVn.length,
      vnTrends: vnTrends.length,
      usTrends: usTrends.length,
      ytPopularVN: ytOfficial.popularVN.length,
      ownChannelAnalyzed: ytOfficial.ownTop.length,
    },
    winningPatterns,
    hotShorts: topShorts,
    trendingSignals: allSignals.slice(0, 18),
    ownChannelTop: ytOfficial.ownTop,
    viralIdeaQueue,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2) + "\n", "utf8");

  // Sync top ideas straight into presets/evolution-briefs.json so existing pipelines benefit immediately!
  try {
    if (fs.existsSync(BRIEFS_PATH) && viralIdeaQueue.length >= 3) {
      const briefs = JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8")) as {
        updatedAt?: string;
        source?: string;
        freshViralIdeas?: Array<{ genre: string; title: string; hook: string; twist: string; suggestedSetting: string }>;
      };
      briefs.updatedAt = snapshot.updatedAt;
      briefs.source = `${sourceProvider} + live TrendRadar (${topShorts.length} Shorts, ${sciVn.length} SciVN, ${vnTrends.length} TrendsVN)`;
      briefs.freshViralIdeas = viralIdeaQueue.slice(0, 6).map((i) => ({
        genre: i.genre,
        title: i.title,
        hook: i.hook,
        twist: i.twist,
        suggestedSetting: i.suggestedSetting,
      }));
      fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
    }
  } catch {
    // non-fatal
  }

  console.log(
    `✅ [TrendRadar v41] Đã lưu ${OUTPUT_PATH}: ${topShorts.length} Shorts thật | ${sciVn.length} tin khoa học VN | ${vnTrends.length} xu hướng VN | ${ytOfficial.ownTop.length} video kênh mình | ${viralIdeaQueue.length} ý tưởng chấm điểm!`,
  );
  return snapshot;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const skipLlm = args.includes("--skip-llm");
  const maxPerChannel = Number(args.find((a) => a.startsWith("--max-per-channel="))?.split("=")[1] ?? "12") || 12;
  runTrendRadar({ maxPerChannel, skipLlm }).catch((err) => {
    console.error("❌ TREND RADAR FAILED:", err);
    process.exit(1);
  });
}
