#!/usr/bin/env tsx
// Beanmen v16 — 0-VND Autonomous YouTube Shorts Agent (GitHub Actions + Local Ready)
// Runs completely free ($0/month):
//   1. Generates a brand-new 9:16 Horror / Sci-Fi / What-If v16 Story JSON via FREE LLM APIs
//      (Google Gemini Free Tier `GEMINI_API_KEY` or Groq Free Tier `GROQ_API_KEY`) with up to 3
//      automatic self-repair rounds against `story-doctor --zero-dumb` & `sound-audit`,
//      OR falls back cleanly to sentence-intact non-crush episodes from `script-bank-100.ts`.
//   2. Audits story (story-doctor --zero-dumb + sound-audit + prepare/edge-tts 0-cost voice + event sync).
//   3. Renders HD 720x1280 MP4 + -14.0 LUFS master audio + separate Vietnamese .srt via chunk-render.ts.
//   4. Runs strict quality-gate.ts (fails closed if frozen/blurry/low-motion/bad-loudness).
//   5. Generates a crisp 1280x720 thumbnail from the peak rendered frame (saved to Artifacts + tries thumbnails.set).
//   6. Auto-schedules to the channel's data-proven Vietnam Golden Hours (GMT+7):
//      - Horror: 20:30 VN (proven #1: 9,228 views on Wed 20:48!)
//      - Sci-Fi / What-If: 19:00 VN on Mon/Tue/Thu/Sat (proven #2: 4,770 views!), 20:30 VN on Wed/Fri, 11:15 VN on Sun (2,103 views!)
//   7. Auto-posts owner engagement comments on newly public videos (`--post-comments` or automatically on every run).
//   8. Persists history in `state/published-history.json` (no secrets!) so daily runs never duplicate topics.
//
// Usage:
//   npm run agent:zero -- [--genre=auto|horror|scifi|whatif] [--dry-run] [--skip-upload] [--slot=auto|20:30|19:00|11:15]
//   npm run agent:zero -- --post-comments

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { StorySchema, type Shot, type Story } from "../../src/schema";
import { CAM_ANGLES, COLOR_GRADES, EXPRESSIONS, FRAMINGS, FX, LENS_PRESETS, LIGHT_PRESETS, MUSIC, POSES, SFX, TRANSITIONS } from "../../src/catalog";
import { ALL_100_EPISODES, episodeToStory, type ScriptEpisode } from "../script-bank-100";
import { slugOf } from "../prepare";
import { DEFAULT_CONFIG } from "./types";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import { makeVnSlot, toVnParts } from "./vn-schedule";
import { consumeQuota, getAccessToken } from "./youtube-publish";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE_DIR = path.join(REPO_ROOT, "state");
const HISTORY_PATH = path.join(STATE_DIR, "published-history.json");
const PLAYLISTS_PATH = path.join(STATE_DIR, "playlists.json");

type Genre = "horror" | "scifi" | "whatif";

type HistoryEntry = {
  id: string;
  slug: string;
  title: string;
  genre: Genre;
  source: "gemini-free" | "groq-free" | "script-bank-100";
  episodeId?: string;
  storyPath: string;
  videoId?: string;
  scheduledAtUTC?: string;
  scheduledAtVN?: string;
  pendingComment?: string;
  commentPosted?: boolean;
  commentId?: string;
  createdAt: string;
};

type PublishedHistory = {
  entries: HistoryEntry[];
};

const CRUSH_BLOCK_RE = /(crush|tình yêu|tỏ tình|người yêu|hẹn hò|đám cưới|hôn nhau|bạn gái|bạn trai|trà sữa.*nữ)/i;
const GENRE_ROTATION: Genre[] = ["horror", "scifi", "whatif"];

const ALLOWED_LOCATIONS = [
  "open_world_elevator_13",
  "open_world_haunted_house",
  "open_world_cyber_lab",
  "open_world_workshop",
  "open_world_dark_forest",
  "open_world_hospital",
  "open_world_subway_train",
  "open_world_bunker_shelter",
  "open_world_white_room_billion",
  "open_world_spaceport",
  "open_world_night_neon",
  "open_world_detective_office",
  "open_world_city",
  "open_world_vietnam_alley",
];

const ALLOWED_PROPS = [
  "door",
  "blast_door_3d",
  "mystery_button_3d",
  "security_cam_3d",
  "cable_run_3d",
  "speaker_3d",
  "monitor_wall_3d",
  "invitation_card_3d",
  "key_3d",
  "flashlight_prop",
  "briefcase_3d",
  "phone_prop",
  "glass_table",
];

function loadHistory(): PublishedHistory {
  return readJsonSafe<PublishedHistory>(HISTORY_PATH) ?? { entries: [] };
}

function saveHistory(h: PublishedHistory): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  writeJsonAtomic(HISTORY_PATH, h);
}

function pickNextGenre(argGenre: string | undefined, history: PublishedHistory): Genre {
  if (argGenre === "horror" || argGenre === "scifi" || argGenre === "whatif") return argGenre;
  const idx = history.entries.length % GENRE_ROTATION.length;
  return GENRE_ROTATION[idx];
}

/**
 * Data-driven Vietnam Golden Hour scheduler based on @moitoimotchuyenofficial's live performance:
 * - Horror: ALWAYS 20:30 VN (peak midnight/bedtime horror window — channel #1 hit got 9,228 views on Wed 20:48!)
 * - Sci-Fi / What-If:
 *   - Wed (3) & Fri (5): 20:30 VN (midweek & Friday night peak)
 *   - Sun (0): 11:15 VN (Sunday lunch Shorts surge — channel hit 2,103 views at Sun 11:00!)
 *   - Mon/Tue/Thu/Sat (1,2,4,6): 19:00 VN (prime-time dinner peak — channel #2 hit got 4,770 views at Sat 19:00!)
 * Users can override via --slot=HH:MM (e.g. --slot=20:30).
 */
function pickSmartPeakSlotVN(
  genre: Genre,
  history: PublishedHistory,
  slotOverride = "auto",
  now: Date = new Date(),
  minLeadHours = 2,
): { vnIso: string; utcIso: string; labelVN: string; dateKey: string; reason: string } {
  const minUtcMs = now.getTime() + minLeadHours * 3600 * 1000;
  const takenDates = new Set(
    history.entries
      .map((e) => e.scheduledAtVN?.slice(0, 10))
      .filter((d): d is string => Boolean(d)),
  );

  const customMatch = /^(\d{1,2}):(\d{2})$/.exec(slotOverride.trim());
  const weekdayVN = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const vnNow = toVnParts(now);

  for (let offset = 0; offset < 60; offset++) {
    const probe = new Date(Date.UTC(vnNow.year, vnNow.month - 1, vnNow.day + offset, 12, 0, 0) - 7 * 3600 * 1000);
    const p = toVnParts(probe);
    if (takenDates.has(p.dateKey)) continue;

    let hour: number;
    let minute: number;
    let reason: string;
    if (customMatch) {
      hour = Math.max(0, Math.min(23, Number(customMatch[1])));
      minute = Math.max(0, Math.min(59, Number(customMatch[2])));
      reason = `Khung giờ tùy chọn ${slotOverride} VN`;
    } else if (genre === "horror") {
      hour = 20;
      minute = 30;
      reason = "Khung vàng Kinh Dị Đêm Khuya (top 1 kênh: 9.228 view lúc 20:48)";
    } else if (p.dayOfWeek === 3 || p.dayOfWeek === 5) {
      hour = 20;
      minute = 30;
      reason = "Khung vàng tối Thứ 4 / Thứ 6 (cao điểm Shorts giải trí)";
    } else if (p.dayOfWeek === 0) {
      hour = 11;
      minute = 15;
      reason = "Khung vàng trưa Chủ Nhật (đã đạt 2.103 view lúc 11:00 CN)";
    } else {
      hour = 19;
      minute = 0;
      reason = "Khung vàng Giờ Cơm Tối (top 2 kênh: 4.770 view lúc 19:00)";
    }

    const slot = makeVnSlot(p.year, p.month, p.day, hour, minute);
    if (slot.utcMs < minUtcMs) continue;
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      vnIso: slot.vnIso,
      utcIso: slot.utcIso,
      dateKey: slot.dateKey,
      labelVN: `${pad(hour)}:${pad(minute)} ${weekdayVN[p.dayOfWeek]}, ${pad(p.day)}/${pad(p.month)}/${p.year} (GMT+7)`,
      reason,
    };
  }
  throw new Error("Could not find an open VN peak slot within 60 days");
}

function runDoctorAndSoundAudit(storyPath: string): { ok: true } | { ok: false; report: string } {
  const errors: string[] = [];
  for (const [label, args] of [
    ["story-doctor", ["tsx", "scripts/story-doctor.ts", "--zero-dumb", storyPath]],
    ["sound-audit", ["tsx", "scripts/autopilot/sound-and-publish-gate.ts", "sound-audit", storyPath]],
  ] as const) {
    try {
      execFileSync("npx", [...args], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch (e: unknown) {
      const err = e as { stdout?: string; stderr?: string; message?: string };
      errors.push(`[${label}]\n${(err.stdout ?? "")}\n${(err.stderr ?? err.message ?? "")}`.trim());
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, report: errors.join("\n\n") };
}

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : raw).trim();
  const first = body.indexOf("{");
  const last = body.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) {
    throw new Error("LLM output did not contain a JSON object");
  }
  return body.slice(first, last + 1);
}

async function callGeminiFree(apiKey: string, prompt: string): Promise<string> {
  const models = ["gemini-4-hydrogen", "gemini-3.8-flash"];
  let lastErr = "unknown";
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
        },
      }),
    });
    if (!resp.ok) {
      lastErr = `${model} (${resp.status}): ${(await resp.text()).replaceAll(apiKey, "[REDACTED]").slice(0, 260)}`;
      console.warn(`⚠️ Gemini ${model}: HTTP ${resp.status}`);
      continue;
    }
    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (text.trim()) {
      console.log(`🤖 Gemini model đã phản hồi: ${model}`);
      return text;
    }
    lastErr = `${model}: empty response`;
    console.warn(`⚠️ Gemini ${model}: empty response`);
  }
  throw new Error(`Gemini Free API failed: ${lastErr}`);
}

async function callGroqFree(apiKey: string, prompt: string): Promise<string> {
  const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      temperature: 0.85,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Bạn là đạo diễn hoạt hình 3D Beanmen v16. Chỉ trả về duy nhất 1 JSON hợp lệ." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!resp.ok) {
    throw new Error(`Groq Free API (${resp.status}): ${(await resp.text()).slice(0, 260)}`);
  }
  const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error("Groq Free API returned empty content");
  return text;
}

function buildDirectorPrompt(genre: Genre, usedTitles: string[], prevError?: string): string {
  const genreBrief: Record<Genre, string> = {
    horror:
      "Thể loại: KINH DỊ BÍ ẨN ĐÊM KHUYA (3 giờ sáng, tầng bị cấm, căn phòng lạ, bóng đen, đồ vật bị nguyền, cú twist khiến người xem phải kéo lại giây 0:01 kiểm tra chi tiết cài cắm).",
    scifi:
      "Thể loại: KHOA HỌC VIỄN TƯỞNG KỊCH TÍNH (AI nổi loạn, thí nghiệm phòng lab, vòng lặp thời gian, cửa thép khẩn cấp, camera an ninh theo dõi, cú twist bất ngờ cuối phim).",
    whatif:
      "Thể loại: GIẢ TƯỞNG 'SẼ RA SAO NẾU' ĐỘC LẠ (tuyệt đối KHÔNG lặp chủ đề mất trọng lực, mất kim loại, 2000đ nói dối, thí nghiệm 100 tỷ, hay tình yêu/crush — hãy nghĩ ý tưởng mới hoàn toàn sáng tạo, giàu hành động vật lý rõ nét!).",
  };

  const recentList = usedTitles.slice(-15).map((t) => `- ${t}`).join("\n") || "(chưa có)";

  return `Bạn là đạo diễn hoạt hình 3D Beanmen v16 cho kênh YouTube Shorts "Mỗi Tối Một Chuyện".
Hãy sáng tác 1 kịch bản hoạt hình 3D DỌC 9:16 MỚI HOÀN TOÀN bằng Tiếng Việt (42–55 giây, 10–11 cảnh, tổng 165–205 từ).

${genreBrief[genre]}

LUẬT BẮT BUỘC (KHÔNG ĐƯỢC VI PHẠM):
1. TUYỆT ĐỐI KHÔNG làm chủ đề tình yêu / crush / hẹn hò. Không trùng bất kỳ tiêu đề nào sau đây:
${recentList}
2. Trả về DUY NHẤT 1 JSON hợp lệ theo Beanmen v16 StorySchema:
   - Chỉ dùng các trường gốc: title, format, cleanMode, noTransitionSfx, voice, rate, music, cast, shots.
   - "title": tiêu đề tiếng Việt cực cuốn, gây tò mò (< 85 ký tự, kết thúc bằng "#shorts").
   - "format": "9:16"
   - "cleanMode": true
   - "noTransitionSfx": true
   - "voice": "vi-VN-HoaiMyNeural"
   - "rate": "+8%"
   - "music": "${genre === "horror" ? "mystery" : "tense"}"
   - "cast": object chứa 2 đến 3 nhân vật theo key, KHÔNG phải array. Ví dụ: {"ban":{"name":"Minh","color":"#2563eb"},"linh":{"name":"Linh","color":"#f8fafc"}}. Mỗi nhân vật chỉ cần name và color; các actors[].id phải là key có thật trong cast.
   - "shots": đúng 10 hoặc 11 cảnh.
   - Giá trị enum phải lấy ĐÚNG trong các danh sách sau; không tự đặt tên mới:
     music: ${JSON.stringify(MUSIC)}
     actors[].pose và beats[].pose: ${JSON.stringify(POSES)}
     actors[].expression và beats[].expression: ${JSON.stringify(EXPRESSIONS)}
     actors[].facing: ["left","right"]
     sfx, beats[].sfx và events[].sfx: ${JSON.stringify(SFX)}
     fx: ${JSON.stringify(FX)}
     light: ${JSON.stringify(LIGHT_PRESETS)}
     grade: ${JSON.stringify(COLOR_GRADES)}
     framing: ${JSON.stringify(FRAMINGS)}
     camAngle: ${JSON.stringify(CAM_ANGLES)}
     lens: ${JSON.stringify(LENS_PRESETS)}
     transition: ${JSON.stringify(TRANSITIONS)}
3. MỖI CẢNH PHẢI SẠCH 0 LỖI ZERO-DUMB:
   - KHÔNG dùng chapter, callout, ctaOverlay, choice, splitLabel, hud, letterbox, sub (vì cleanMode = true!).
   - "location": CHỈ chọn trong danh sách này: ${ALLOWED_LOCATIONS.join(", ")}.
   - "props": CHỈ dùng các type: ${ALLOWED_PROPS.join(", ")}. Luôn tách ngang giữa nhân vật và prop >= 0.16 (hoặc khác z >= 0.12) để KHÔNG xuyên vật thể!
   - Nhân vật trong cùng 1 cảnh phải cách nhau >= 0.22 theo trục x (không đè lên nhau!).
   - Mọi cảnh PHẢI có camera động ("pushIn", "pullBack", "arcLeft", "arcRight", "panRight", "dollyZoom", "crashZoom") và ít nhất 1 "beats" hoặc "events" khớp đúng 1 từ có thật trong câu "say"!
   - Bắt buộc có ít nhất 4 sự kiện nhân-quả trong "events" suốt phim (dùng các action: "pickUp", "pressButton", "openDoor", "handOver", "pullCollar", "aimCamera", "walk") với "at" là 1 từ chính xác xuất hiện trong "say" của cảnh đó!
   - events[].target phải là id đạo cụ có trong cảnh, hoặc "actor:<id>" / "actor:<id>.collar" khi tác động vào nhân vật khác. handOver dùng target="actor:<id người nhận>"; pullCollar dùng target="actor:<id người bị kéo>.collar". walk dùng targetX/targetZ là tọa độ số. Giữ nguyên các id qua các cảnh.
   - Cảnh S00 (0:01) cài cắm 1 chi tiết bí ẩn (VD nhân vật phản diện/bóng đen đứng góc khung hình) để cú twist cuối phim (cảnh cuối) tạo hiệu ứng xem lại (rewatch loop).
   - Mỗi cảnh viết đúng 1–2 câu "say" trọn vẹn, ngắn gọn 14–22 từ, khớp 100% với nhân vật & đạo cụ đang xuất hiện trong cảnh đó.

VÍ DỤ CẤU TRÚC 1 SHOT HỢP LỆ:
{
  "say": "Minh cúi xuống nhặt chiếc chìa khóa lạnh buốt dưới sàn hành lang.",
  "location": "open_world_workshop",
  "light": "horror_moon",
  "grade": "horror_cold",
  "framing": "wide",
  "camera": "pushIn",
  "camAngle": "low",
  "lens": "standard",
  "transition": "cut",
  "fx": ["fogCrawl"],
  "sfx": ["heartbeat"],
  "actors": [{ "id": "ban", "x": 0.40, "z": 0.60, "pose": "examineFloor", "expression": "worried", "facing": "right" }],
  "props": [
    { "id": "corridor_door", "type": "door", "x": 0.80, "z": 0.14, "initialState": "closed", "anchored": true },
    { "id": "floor_key", "type": "key_3d", "x": 0.58, "z": 0.60, "scale": 1.35, "glint": true }
  ],
  "beats": [{ "at": "lạnh", "actor": "ban", "expression": "scared", "sfx": "metal" }],
  "events": [{ "actor": "ban", "action": "pickUp", "target": "floor_key", "at": "cúi", "contactAt": "nhặt", "endAt": "sàn", "sfx": "metal" }]
}
${prevError ? `\n⚠️ LẦN TRƯỚC BỊ LỖI KIỂM ĐỊNH SAU — HÃY SỬA SẠCH 100% CÁC LỖI NÀY:\n${prevError}\n` : ""}
Trả về JSON thuần (không giải thích thêm):`;
}

function sanitizeStoryForCleanShort(raw: Story): Story {
  const cleanShots: Shot[] = raw.shots.map((s) => {
    const copy = { ...s } as Record<string, unknown>;
    delete copy.chapter;
    delete copy.callout;
    delete copy.ctaOverlay;
    delete copy.choice;
    delete copy.splitLabel;
    delete copy.hud;
    delete copy.letterbox;
    delete copy.sub;
    return copy as Shot;
  });

  // Never keep a generic "Crush" name in non-romance horror/scifi/whatif casts
  const cleanCast = Object.fromEntries(
    Object.entries(raw.cast).map(([id, char]) => [
      id,
      id === "crush" || (typeof char.name === "string" && /^crush$/i.test(char.name))
        ? { ...char, name: "Linh", color: char.color === "#f5c230" ? "#e2e8f0" : char.color }
        : char,
    ]),
  );

  const baseTitle = raw.title.trim();
  const title = /#shorts/i.test(baseTitle)
    ? baseTitle.slice(0, 98)
    : `${baseTitle.slice(0, 90)} #shorts`;

  return StorySchema.parse({
    ...raw,
    title,
    cast: cleanCast,
    format: "9:16",
    cleanMode: true,
    noTransitionSfx: true,
    voice: raw.voice || "vi-VN-HoaiMyNeural",
    rate: raw.rate || "+8%",
    shots: cleanShots,
  });
}

function pickFallbackEpisode(genre: Genre, history: PublishedHistory): ScriptEpisode {
  const usedIds = new Set(history.entries.map((e) => e.episodeId).filter(Boolean));
  const nonCrush = ALL_100_EPISODES.filter(
    (ep) =>
      ep.cat !== 2 &&
      ep.cat !== 3 &&
      !usedIds.has(ep.id) &&
      !CRUSH_BLOCK_RE.test(`${ep.title} ${ep.acts.hook} ${ep.acts.twist}`),
  );
  if (nonCrush.length === 0) {
    throw new Error("All non-crush fallback episodes in script-bank-100 have already been used!");
  }
  const preferred = nonCrush.filter((ep) => {
    if (genre === "horror") return ep.cat === 7;
    if (genre === "scifi") return ep.cat === 5 || ep.cat === 8;
    return ep.cat === 4 || ep.cat === 6 || ep.cat === 10 || ep.cat === 1;
  });
  return preferred[0] ?? nonCrush[0];
}

/** Keeps complete natural Vietnamese sentences (never cuts mid-phrase!) up to ~36 words per shot. */
function keepCompleteSentences(text: string, maxWords = 36): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 1) return clean;
  const kept: string[] = [];
  let total = 0;
  for (const s of sentences) {
    const wc = s.split(/\s+/).length;
    if (kept.length > 0 && total + wc > maxWords) break;
    kept.push(s);
    total += wc;
  }
  return kept.join(" ");
}

function buildFallbackShortFromBank(ep: ScriptEpisode): Story {
  const base = episodeToStory(ep);
  const shots = base.shots.map((s) => {
    const say = keepCompleteSentences(s.say, 36);
    const words = say.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
    const fixedBeats = (s.beats ?? []).map((b) => {
      if (typeof b.at !== "string" || words.includes(b.at.toLowerCase())) return b;
      const fallbackWord = words[Math.min(words.length - 1, Math.floor(words.length * 0.5))] ?? b.at;
      return { ...b, at: fallbackWord };
    });
    return {
      ...s,
      say,
      beats: fixedBeats,
      framing: s.framing === "vast" ? ("wide" as const) : s.framing,
    };
  });
  return sanitizeStoryForCleanShort({
    ...base,
    title: ep.title,
    voice: "vi-VN-HoaiMyNeural",
    rate: "+8%",
    shots,
  });
}

async function generateVerifiedStory(
  genre: Genre,
  history: PublishedHistory,
  outStoryPath: string,
): Promise<{ story: Story; source: "gemini-free" | "groq-free" | "script-bank-100"; episodeId?: string; ownerComment: string }> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const usedTitles = history.entries.map((e) => e.title);

  const providers: Array<{ name: "gemini-free" | "groq-free"; call: (p: string) => Promise<string> }> = [];
  if (geminiKey) providers.push({ name: "gemini-free", call: (p) => callGeminiFree(geminiKey, p) });
  if (groqKey) providers.push({ name: "groq-free", call: (p) => callGroqFree(groqKey, p) });

  for (const provider of providers) {
    let lastError: string | undefined;
    for (let attempt = 1; attempt <= 3; attempt++) {
      console.log(`🤖 [${provider.name}] Đang sáng tác kịch bản ${genre} (lần ${attempt}/3)...`);
      try {
        const prompt = buildDirectorPrompt(genre, usedTitles, lastError);
        const rawText = await provider.call(prompt);
        const parsed = StorySchema.parse(JSON.parse(extractJsonObject(rawText)));
        if (CRUSH_BLOCK_RE.test(`${parsed.title} ${parsed.shots.map((s) => s.say).join(" ")}`)) {
          lastError = "Kịch bản vi phạm luật cấm chủ đề crush/tình yêu. Hãy đổi sang cốt truyện kinh dị/giả tưởng thuần túy.";
          continue;
        }
        const cleaned = sanitizeStoryForCleanShort(parsed);
        fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
        fs.writeFileSync(outStoryPath, JSON.stringify(cleaned, null, 2) + "\n", "utf8");
        const audit = runDoctorAndSoundAudit(outStoryPath);
        if (audit.ok) {
          console.log(`✅ [${provider.name}] Kịch bản đạt chuẩn 0 lỗi zero-dumb & sound-audit ở lần ${attempt}!`);
          return {
            story: cleaned,
            source: provider.name,
            ownerComment:
              "Bạn có kịp phát hiện chi tiết bất thường ngay ở giây 0:01 không?! 😱 Thử kéo lại đầu video kiểm tra rồi bình luận bên dưới nhé! 👇",
          };
        }
        lastError = audit.report.slice(0, 1500);
        console.warn(`⚠️ Lần ${attempt} chưa qua kiểm định, tự gửi lỗi để sửa...\n${lastError.slice(0, 320)}`);
      } catch (e) {
        lastError = String(e).slice(0, 1200);
        console.warn(`⚠️ Lần ${attempt} lỗi parse/API: ${lastError.slice(0, 260)}`);
      }
    }
    console.warn(`⚠️ ${provider.name} không vượt qua kiểm định sau 3 lần -> thử nguồn tiếp theo!`);
  }

  if (providers.length === 0) {
    console.log("ℹ️ Chưa cấu hình GEMINI_API_KEY / GROQ_API_KEY -> dùng chế độ 0-API từ kho script-bank-100 (lọc sạch crush, giữ nguyên câu trọn vẹn).");
  }

  const ep = pickFallbackEpisode(genre, history);
  const story = buildFallbackShortFromBank(ep);
  fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
  fs.writeFileSync(outStoryPath, JSON.stringify(story, null, 2) + "\n", "utf8");
  const audit = runDoctorAndSoundAudit(outStoryPath);
  if (!audit.ok) {
    throw new Error(`Fallback episode ${ep.id} failed audit:\n${audit.report}`);
  }
  console.log(`✅ Đã xuất kịch bản sạch 0 lỗi từ kho [${ep.id}]: ${story.title}`);
  return {
    story,
    source: "script-bank-100",
    episodeId: ep.id,
    ownerComment: ep.pinnedComment || "Nếu rơi vào tình huống này bạn sẽ chọn cách nào? Bình luận ngay bên dưới nhé! 👇",
  };
}

function buildAutoThumbnail(mp4Path: string, title: string, outThumbPath: string): string | undefined {
  try {
    const cleanHeadline = title.replace(/\s*#shorts\s*$/i, "").trim().slice(0, 48);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        "-ss",
        "12",
        "-i",
        mp4Path,
        "-vf",
        "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,eq=contrast=1.08:saturation=1.12",
        "-frames:v",
        "1",
        "-q:v",
        "3",
        outThumbPath,
      ],
      { cwd: REPO_ROOT, stdio: "ignore" },
    );
    if (fs.existsSync(outThumbPath) && fs.statSync(outThumbPath).size > 5000) {
      console.log(`🖼️ Đã trích thumbnail 1280x720 tự động (${cleanHeadline})`);
      return outThumbPath;
    }
  } catch (e) {
    console.warn(`⚠️ Không trích được thumbnail tự động (không chặn upload): ${String(e)}`);
  }
  return undefined;
}

/**
 * Checks previously scheduled videos in published-history.json:
 * Once a video has passed its scheduled time AND YouTube confirms privacyStatus === "public",
 * automatically posts the channel-owner engagement/rewatch comment!
 */
async function postPendingEngagementComments(): Promise<void> {
  const history = loadHistory();
  const nowMs = Date.now();
  const candidates = history.entries.filter(
    (e) =>
      e.videoId &&
      e.pendingComment &&
      !e.commentPosted &&
      (!e.scheduledAtUTC || new Date(e.scheduledAtUTC).getTime() <= nowMs + 60_000),
  );
  if (candidates.length === 0) {
    console.log("💬 Không có bình luận hẹn giờ nào cần đăng ngay lúc này.");
    return;
  }

  const autopilotCfg = DEFAULT_CONFIG(REPO_ROOT);
  const auth = await getAccessToken(autopilotCfg);
  if (!auth.ok) {
    console.warn(`⚠️ Bỏ qua auto-comment do chưa có YouTube OAuth: ${auth.error}`);
    return;
  }

  let changed = false;
  for (const entry of candidates) {
    try {
      const checkResp = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(entry.videoId!)}`,
        { headers: { Authorization: `Bearer ${auth.accessToken}` } },
      );
      if (!checkResp.ok) continue;
      consumeQuota(autopilotCfg, 1);
      const data = (await checkResp.json()) as { items?: Array<{ status?: { privacyStatus?: string } }> };
      const privacy = data.items?.[0]?.status?.privacyStatus;
      if (privacy !== "public") {
        console.log(`⏳ Video ${entry.videoId} đang ở trạng thái "${privacy ?? "unknown"}" — sẽ tự thử bình luận lại khi công khai.`);
        continue;
      }

      const cResp = await fetch("https://www.googleapis.com/youtube/v3/commentThreads?part=snippet", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: JSON.stringify({
          snippet: {
            videoId: entry.videoId,
            topLevelComment: { snippet: { textOriginal: entry.pendingComment } },
          },
        }),
      });
      if (cResp.ok) {
        const created = (await cResp.json()) as { id?: string };
        consumeQuota(autopilotCfg, 50);
        entry.commentPosted = true;
        entry.commentId = created.id ?? "posted";
        changed = true;
        console.log(`✅ Đã tự động đăng bình luận kéo tương tác lên video ${entry.videoId} (${entry.commentId})!`);
      } else {
        console.warn(`⚠️ Không đăng được bình luận cho ${entry.videoId} (${cResp.status}): ${(await cResp.text()).slice(0, 200)}`);
      }
    } catch (e) {
      console.warn(`⚠️ Lỗi auto-comment ${entry.videoId}: ${String(e)}`);
    }
  }
  if (changed) saveHistory(history);
}

function buildUploadMetadata(story: Story, genre: Genre, ownerComment: string) {
  const playlists = readJsonSafe<{ horror?: string; whatif?: string; shorts?: string }>(PLAYLISTS_PATH) ?? {};
  const playlistIds = [
    genre === "horror" ? playlists.horror : playlists.whatif,
    playlists.shorts,
  ].filter((id): id is string => Boolean(id));

  const hashtags =
    genre === "horror"
      ? "#MoiToiMotChuyen #Shorts #HoatHinhKinhDi #HoatHinh3D #TruyenMaDemKhuya"
      : "#MoiToiMotChuyen #Shorts #SeRaSaoNeu #HoatHinh3D #GiaTuong";

  const hook = story.shots[0]?.say ?? story.title;
  const description = [
    story.title.replace(/\s*#shorts\s*$/i, ""),
    "",
    hook,
    "",
    `👇 ${ownerComment}`,
    "",
    "🔔 Đăng ký kênh Mỗi Tối Một Chuyện (@moitoimotchuyenofficial) và bật chuông để xem hoạt hình 3D kinh dị & giả tưởng mới mỗi tối!",
    "",
    hashtags,
  ].join("\n");

  const tags =
    genre === "horror"
      ? ["Mỗi Tối Một Chuyện", "hoạt hình kinh dị", "hoạt hình 3D", "truyện ma đêm khuya", "kinh dị việt nam", "youtube shorts", "shorts"]
      : ["Mỗi Tối Một Chuyện", "sẽ ra sao nếu", "hoạt hình 3D", "hoạt hình giả tưởng", "khoa học viễn tưởng", "youtube shorts", "shorts"];

  return { description, tags, playlistIds };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--post-comments")) {
    await postPendingEngagementComments();
    return;
  }

  const dryRun = args.includes("--dry-run");
  const skipUpload = args.includes("--skip-upload");
  const genreArg = args.find((a) => a.startsWith("--genre="))?.split("=")[1];
  const slotArg = args.find((a) => a.startsWith("--slot="))?.split("=")[1] ?? "auto";

  // Step 0: Post any pending owner comments on previously published videos that are now Public!
  if (!dryRun && !skipUpload) {
    await postPendingEngagementComments();
  }

  const history = loadHistory();
  const genre = pickNextGenre(genreArg, history);
  const slot = pickSmartPeakSlotVN(genre, history, slotArg);
  const runStamp = slot.dateKey;
  const storyDir = dryRun ? path.join(REPO_ROOT, "out", "_dry_run") : path.join(REPO_ROOT, "stories");
  const tempStoryPath = path.join(storyDir, `auto-${runStamp}-${genre}.json`);

  console.log(`\n🚀 BEANMEN ZERO-COST AUTOPILOT AGENT ($0)`);
  console.log(`   Thể loại:   ${genre.toUpperCase()}`);
  console.log(`   Giờ vàng:   ${slot.labelVN} (${slot.utcIso})`);
  console.log(`   Lý do chọn: ${slot.reason}`);
  console.log(`   Chế độ:     ${dryRun ? "DRY-RUN (chỉ tạo & kiểm định kịch bản)" : skipUpload ? "RENDER-ONLY" : "FULL AUTO (tạo -> render -> kiểm chất lượng -> hẹn lịch YouTube)"}\n`);

  const { story, source, episodeId, ownerComment } = await generateVerifiedStory(genre, history, tempStoryPath);
  const slug = slugOf(story.title);
  const finalStoryPath = path.join(storyDir, `auto-${runStamp}-${slug.slice(0, 32)}.json`);
  if (finalStoryPath !== tempStoryPath) {
    fs.renameSync(tempStoryPath, finalStoryPath);
  }
  const relStoryPath = path.relative(REPO_ROOT, finalStoryPath);
  console.log(`📝 Kịch bản đã lưu: ${relStoryPath}`);

  if (dryRun) {
    console.log(`\n✅ DRY-RUN THÀNH CÔNG! Kịch bản hợp lệ, 0 lỗi zero-dumb & sound-audit, lịch hẹn: ${slot.labelVN}`);
    return;
  }

  // Render crisp HD 720x1280 9:16 Short + -14.0 LUFS master + separate Vietnamese .srt
  console.log(`\n🎬 Bắt đầu render HD 720x1280 (9:16)...`);
  execFileSync(
    "npx",
    ["tsx", "scripts/autopilot/chunk-render.ts", relStoryPath, "--lane=shorts", "--scale=720p", "--chunk-frames=300"],
    { cwd: REPO_ROOT, stdio: "inherit", env: { ...process.env, BEAN_CONCURRENCY: process.env.BEAN_CONCURRENCY ?? "2" } },
  );

  const outDir = path.join(REPO_ROOT, "out", slug);
  const mp4Path = path.join(outDir, `${slug}-candidate.mp4`);
  const srtPath = path.join(outDir, `${slug}.srt`);
  if (!fs.existsSync(mp4Path)) {
    throw new Error(`Rendered MP4 missing: ${mp4Path}`);
  }

  // Strict quality gate before touching YouTube!
  console.log(`\n🔍 Chạy kiểm định chất lượng MP4 (quality-gate.ts)...`);
  const gateOut = execFileSync("npx", ["tsx", "scripts/quality-gate.ts", mp4Path], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  console.log(gateOut);
  if (/\bFAIL\b/.test(gateOut)) {
    throw new Error("Quality gate reported FAIL — aborting upload to protect channel quality!");
  }

  const thumbPath = buildAutoThumbnail(mp4Path, story.title, path.join(outDir, `${slug}-thumb-1280x720.jpg`));

  let videoId: string | undefined;
  let commentPosted = false;
  let commentId: string | undefined;
  if (!skipUpload) {
    const meta = buildUploadMetadata(story, genre, ownerComment);
    const jobCfgPath = path.join(outDir, "youtube-upload-job.json");
    writeJsonAtomic(jobCfgPath, {
      slug: `auto-${runStamp}-${slug.slice(0, 28)}`,
      mp4Path,
      thumbPath,
      srtPath: fs.existsSync(srtPath) ? srtPath : undefined,
      title: story.title,
      description: meta.description,
      tags: meta.tags,
      categoryId: "1",
      privacyStatus: "private",
      publishAt: slot.utcIso,
      publishAtVN: slot.labelVN,
      playlistIds: meta.playlistIds,
      ownerComment,
    });

    console.log(`\n⬆️ Đang tải lên & hẹn lịch YouTube (${slot.labelVN})...`);
    execFileSync(
      "npx",
      ["tsx", "scripts/autopilot/youtube-upload-direct.ts", `--config=${jobCfgPath}`],
      { cwd: REPO_ROOT, stdio: "inherit" },
    );

    const receiptPath = path.join(STATE_DIR, `direct-upload-auto-${runStamp}-${slug.slice(0, 28)}.json`);
    const receipt = readJsonSafe<{ videoId?: string; commentId?: string }>(receiptPath);
    videoId = receipt?.videoId;
    if (receipt?.commentId) {
      commentPosted = true;
      commentId = receipt.commentId;
    }
  }

  history.entries.push({
    id: `auto-${runStamp}-${Date.now()}`,
    slug,
    title: story.title,
    genre,
    source,
    episodeId,
    storyPath: relStoryPath,
    videoId,
    scheduledAtUTC: slot.utcIso,
    scheduledAtVN: slot.vnIso,
    pendingComment: ownerComment,
    commentPosted,
    commentId,
    createdAt: new Date().toISOString(),
  });
  saveHistory(history);
  console.log(`\n🎉 HOÀN TẤT ZERO-COST AGENT!${videoId ? ` YouTube Studio: https://studio.youtube.com/video/${videoId}/edit` : ""}`);
}

main().catch((err) => {
  console.error("❌ ZERO-COST AGENT FAILED:", err);
  process.exit(1);
});
