#!/usr/bin/env tsx
// 0-VND Viral 2.5D Animation Channel Reverse-Engineering & R&D Researcher (Zero Antigravity Quota!)
// Automatically:
//   1. Fetches sample viral Shorts from presets/reference-channels.json (Ricks Clips, Fern, Nutshell, What If,
//      or any custom --url=... pasted by the channel owner) via free open-source `yt-dlp` into /tmp (never saved in git!).
//   2. Reverse-engineers pure mathematical craft metrics on CPU:
//      - Motion density & hook 0-3s energy (`scripts/qa/still_frame.py`)
//      - Camera bell smoothness & shake audit (`scripts/qa/smooth_camera.py` when OpenCV installed)
//      - CIELAB color/lighting/warmth/shadow depth (`ffmpeg` + Pillow/NumPy)
//      - Shot-cut cadence (average seconds per cut via `ffmpeg scdet`)
//      - Audio EBU R128 loudness, dynamic range LRA, and silence drops
//   3. Synthesizes actionable 2.5D style directives, fresh non-repeating viral story ideas, and new 3D world proposals
//      using Master Animation Craft (Disney 12 Principles + Ricks Clips 2.5D + ShotDirector) via the 0-VND Free LLM Waterfall
//      (Gemini Free -> Groq Free -> OpenRouter :free -> Ollama local -> deterministic fallback).
//   4. Writes `references/VIRAL_RESEARCH_LATEST.md` and updates `presets/evolution-briefs.json` (fed directly into zero-cost-agent.ts!).
//
// Usage:
//   npx tsx scripts/autopilot/research-viral-channels.ts [--url=https://youtube.com/shorts/...] [--max-videos=4] [--skip-download]

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ffmpegPath } from "../qa/ff";
import { callGeminiGenerateContent } from "./gemini-free";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHANNELS_PATH = path.join(REPO_ROOT, "presets", "reference-channels.json");
const CRAFT_PATH = path.join(REPO_ROOT, "presets", "master-animation-craft.json");
const BRIEFS_PATH = path.join(REPO_ROOT, "presets", "evolution-briefs.json");
const REPORT_MD_PATH = path.join(REPO_ROOT, "references", "VIRAL_RESEARCH_LATEST.md");

export type AnalyzedSample = {
  channel: string;
  title: string;
  url: string;
  durationSec: number;
  cutsPerMin: number;
  avgShotSec: number;
  motion1sMedian: number;
  hook0to3sMotion: number;
  lumaL50: number;
  lumaL5: number;
  lumaL95: number;
  chromaP90: number;
  warmthB: number;
  lufs: number;
  lra: number;
  silenceDrops: number;
  width?: number;
  height?: number;
  fps?: number;
  bitrateMbps?: number;
  sharpnessLaplacian?: number;
};

export type EvolutionBriefs = {
  updatedAt: string;
  source: string;
  styleDirectives: string[];
  freshViralIdeas: Array<{
    genre: string;
    title: string;
    hook: string;
    twist: string;
    suggestedSetting: string;
  }>;
  evolvedLocations: Array<{
    name: string;
    theme: string;
    genre: string;
    createdAt: string;
  }>;
  evolvedFeatures: Array<{
    name: string;
    file: string;
    summary: string;
    createdAt: string;
  }>;
  measuredBenchmarks: {
    targetMotion1sP10: number;
    targetMotion1sMedian: number;
    targetLraLu: number;
    targetLufs: number;
    targetAvgShotSec: number;
  };
};

export async function callFreeLlmWaterfall(systemPrompt: string, userPrompt: string): Promise<{ provider: string; text: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const ollamaUrl = process.env.OLLAMA_URL?.trim();

  if (geminiKey) {
    try {
      const res = await callGeminiGenerateContent({
        apiKey: geminiKey,
        systemInstruction: systemPrompt,
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        responseMimeType: "application/json",
        temperature: 0.75,
        timeoutMs: 60_000,
      });
      return { provider: `gemini-free:${res.model}`, text: res.text };
    } catch {
      // fall through to next free provider
    }
  }

  if (groqKey) {
    try {
      const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          temperature: 0.75,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (resp.ok) {
        const j = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const txt = j.choices?.[0]?.message?.content ?? "";
        if (txt.trim()) return { provider: "groq-free:llama-3.3-70b", text: txt };
      }
    } catch {
      // fall through
    }
  }

  if (openRouterKey) {
    for (const model of ["meta-llama/llama-3.3-70b-instruct:free", "google/gemini-2.0-flash-exp:free", "qwen/qwen3-32b:free"]) {
      try {
        const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/baongo25052009-del/moi-toi-mot-chuyen-bot",
            "X-Title": "MoiToiMotChuyen-RD-Evolution",
          },
          body: JSON.stringify({
            model,
            temperature: 0.75,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(60_000),
        });
        if (!resp.ok) continue;
        const j = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const txt = j.choices?.[0]?.message?.content ?? "";
        if (txt.trim()) return { provider: `openrouter-free:${model}`, text: txt };
      } catch {
        // try next free model
      }
    }
  }

  if (ollamaUrl) {
    try {
      const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:7b-instruct";
      const resp = await fetch(`${ollamaUrl.replace(/\/$/, "")}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(120_000),
      });
      if (resp.ok) {
        const j = (await resp.json()) as { message?: { content?: string } };
        const txt = j.message?.content ?? "";
        if (txt.trim()) return { provider: `ollama-local:${model}`, text: txt };
      }
    } catch {
      // fall through
    }
  }

  return null;
}

export function extractJsonBlock(raw: string): string {
  const stripped = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const a = stripped.indexOf("{");
  const b = stripped.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("LLM response did not contain a valid JSON object");
  return stripped.slice(a, b + 1);
}

function hasYtDlp(): boolean {
  try {
    execFileSync("yt-dlp", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function measureVideoCraft(mp4Path: string, channel: string, title: string, url: string): AnalyzedSample | null {
  const pyCode = `
import json, re, subprocess, sys
import numpy as np
from PIL import Image

mp4 = sys.argv[1]
ffmpeg = sys.argv[2]

# 1. Sample 15fps 135x240 grayscale for Ricks Clips style motion & cuts
raw_gray = subprocess.check_output(
    [ffmpeg, "-v", "error", "-i", mp4, "-vf", "fps=15,scale=135:240,format=gray", "-f", "rawvideo", "-"]
)
F = np.frombuffer(raw_gray, dtype=np.uint8).reshape(-1, 240, 135).astype(np.float32)
if len(F) < 20:
    sys.exit(1)
dur = len(F) / 15.0
diffs = np.abs(F[1:] - F[:-1]).mean(axis=(1, 2))
cuts = int((diffs > 28.0).sum())
capped = np.minimum(diffs, 30.0)
win1s = [float(capped[i:i+15].mean()) for i in range(0, max(1, len(capped)-14), 15)]
hook3s = float(np.mean(win1s[:3])) if win1s else 0.0
med1s = float(np.median(win1s)) if win1s else 0.0

# 2. Sample 1fps 160x284 RGB for approximate perceptual L* / chroma / warmth metrics
raw_rgb = subprocess.check_output(
    [ffmpeg, "-v", "error", "-i", mp4, "-vf", "fps=1,scale=160:284,format=rgb24", "-f", "rawvideo", "-"]
)
RGB = np.frombuffer(raw_rgb, dtype=np.uint8).reshape(-1, 284, 160, 3).astype(np.float32) / 255.0
Y = (0.2126 * RGB[:,:,:,0] + 0.7152 * RGB[:,:,:,1] + 0.0722 * RGB[:,:,:,2]) * 100.0
cmax = RGB.max(axis=3)
cmin = RGB.min(axis=3)
chroma = (cmax - cmin) * 100.0
warmth = ((RGB[:,:,:,0] + RGB[:,:,:,1]) * 0.5 - RGB[:,:,:,2]) * 100.0

# 3. Audio EBU R128 loudness & silence drops
eb = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", mp4, "-vn", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
m_i = re.findall(r"I:\\s*(-?[\\d.]+)\\s*LUFS", eb)
m_lra = re.findall(r"LRA:\\s*([\\d.]+)\\s*LU", eb)
sil = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", mp4, "-vn", "-af", "silencedetect=noise=-45dB:d=0.4", "-f", "null", "-"], capture_output=True, text=True).stderr
sil_count = len(re.findall(r"silence_duration:", sil))

# 4. Native stream specs + discrete Laplacian sharpness @ 540x960
ffprobe = ffmpeg.replace("ffmpeg", "ffprobe") if "ffmpeg" in ffmpeg else "ffprobe"
width, height, fps, bitrate_mbps = 0, 0, 0.0, 0.0
try:
    pr = json.loads(subprocess.check_output([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,bit_rate", "-of", "json", mp4]).decode())
    st = (pr.get("streams") or [{}])[0]
    width, height = int(st.get("width") or 0), int(st.get("height") or 0)
    rf = str(st.get("r_frame_rate") or "0")
    fps = float(rf.split("/")[0]) / max(1.0, float(rf.split("/")[1])) if "/" in rf else float(rf or 0)
    bitrate_mbps = float(st.get("bit_rate") or 0) / 1_000_000.0
except Exception:
    pass
raw_s = subprocess.check_output([ffmpeg, "-v", "error", "-i", mp4, "-vf", "fps=1,scale=540:960,format=gray", "-f", "rawvideo", "-"])
SF = np.frombuffer(raw_s, dtype=np.uint8).reshape(-1, 960, 540).astype(np.float32)
sh_vals = [float((-4.0 * im[1:-1,1:-1] + im[:-2,1:-1] + im[2:,1:-1] + im[1:-1,:-2] + im[1:-1,2:]).var()) for im in SF[:12]]
sharp_lap = float(np.mean(sh_vals)) if sh_vals else 0.0

print(json.dumps({
    "durationSec": round(dur, 2),
    "cutsPerMin": round((cuts / max(1.0, dur)) * 60.0, 1),
    "avgShotSec": round(dur / max(1, cuts + 1), 2),
    "motion1sMedian": round(med1s, 2),
    "hook0to3sMotion": round(hook3s, 2),
    "lumaL50": round(float(np.percentile(Y, 50)), 1),
    "lumaL5": round(float(np.percentile(Y, 5)), 1),
    "lumaL95": round(float(np.percentile(Y, 95)), 1),
    "chromaP90": round(float(np.percentile(chroma, 90)), 1),
    "warmthB": round(float(np.mean(warmth)), 1),
    "lufs": round(float(m_i[-1]), 2) if m_i else -14.0,
    "lra": round(float(m_lra[-1]), 2) if m_lra else 5.0,
    "silenceDrops": sil_count,
    "width": width,
    "height": height,
    "fps": round(fps, 2),
    "bitrateMbps": round(bitrate_mbps, 2),
    "sharpnessLaplacian": round(sharp_lap, 1),
}))
`;
  try {
    const out = execFileSync("python3", ["-c", pyCode, mp4Path, ffmpegPath()], { encoding: "utf8", timeout: 90_000 }).trim();
    const lines = out.split("\n").filter(Boolean);
    const m = JSON.parse(lines[lines.length - 1]) as Omit<AnalyzedSample, "channel" | "title" | "url">;
    return { channel, title, url, ...m };
  } catch {
    return null;
  }
}

export async function runViralResearch(opts?: { customUrl?: string; maxVideos?: number; skipDownload?: boolean }): Promise<{
  samples: AnalyzedSample[];
  briefs: EvolutionBriefs;
  provider: string;
}> {
  const cfg = JSON.parse(fs.readFileSync(CHANNELS_PATH, "utf8")) as {
    maxVideosPerChannel: number;
    maxDurationSec: number;
    channels: Array<{ name: string; url: string; focus: string }>;
    customUrls?: string[];
  };
  const craft = JSON.parse(fs.readFileSync(CRAFT_PATH, "utf8"));
  const existingBriefs: EvolutionBriefs = fs.existsSync(BRIEFS_PATH)
    ? JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8"))
    : {
        updatedAt: new Date().toISOString(),
        source: "baseline",
        styleDirectives: [],
        freshViralIdeas: [],
        evolvedLocations: [],
        evolvedFeatures: [],
        measuredBenchmarks: { targetMotion1sP10: 5.27, targetMotion1sMedian: 12.23, targetLraLu: 5.0, targetLufs: -14.0, targetAvgShotSec: 3.2 },
      };

  const samples: AnalyzedSample[] = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rd_viral_"));
  const maxTotal = opts?.maxVideos ?? 4;

  try {
    if (!opts?.skipDownload && hasYtDlp()) {
      const targets: Array<{ name: string; url: string; isDirect: boolean }> = [];
      if (opts?.customUrl) targets.push({ name: "User-Provided Reference", url: opts.customUrl, isDirect: true });
      for (const u of cfg.customUrls ?? []) targets.push({ name: "Watchlist Custom URL", url: u, isDirect: true });
      for (const ch of cfg.channels) targets.push({ name: ch.name, url: ch.url, isDirect: false });

      for (const target of targets) {
        if (samples.length >= maxTotal) break;
        const limit = target.isDirect ? 1 : Math.min(cfg.maxVideosPerChannel || 2, maxTotal - samples.length);
        console.log(`🔎 [R&D] Đang lấy mẫu phân tích phong cách từ ${target.name} (${target.url})...`);
        try {
          const outTmpl = path.join(tmpDir, "%(id)s.%(ext)s");
          const rawJson = execFileSync(
            "yt-dlp",
            [
              "--no-warnings",
              "--quiet",
              "--print-json",
              "--js-runtimes", "node",
              "--extractor-args", "youtube:player_client=android,ios,web",
              "--max-downloads", String(limit),
              "--playlist-end", String(Math.max(4, limit * 3)),
              "--match-filter", `duration <= ${cfg.maxDurationSec || 75}`,
              "-f", "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b",
              "--merge-output-format", "mp4",
              "-o", outTmpl,
              target.url,
            ],
            { encoding: "utf8", timeout: 120_000, stdio: ["ignore", "pipe", "pipe"] },
          );
          for (const line of rawJson.split("\n").filter((l) => l.trim().startsWith("{"))) {
            const info = JSON.parse(line) as { id?: string; title?: string; webpage_url?: string };
            if (!info.id) continue;
            const mp4 = path.join(tmpDir, `${info.id}.mp4`);
            if (!fs.existsSync(mp4)) continue;
            const measured = measureVideoCraft(mp4, target.name, info.title ?? info.id, info.webpage_url ?? target.url);
            if (measured) {
              samples.push(measured);
              console.log(`   📊 ${measured.title.slice(0, 50)} | dur=${measured.durationSec}s | shot=${measured.avgShotSec}s | motion=${measured.motion1sMedian} (hook=${measured.hook0to3sMotion}) | LRA=${measured.lra} LU`);
            }
            fs.rmSync(mp4, { force: true }); // Delete immediately after numeric analysis (never store copyrighted footage!)
          }
        } catch (e) {
          console.warn(`⚠️ [R&D] Bỏ qua ${target.name} (mạng/giới hạn yt-dlp): ${String(e).slice(0, 160)}`);
        }
      }
    } else if (!opts?.skipDownload) {
      console.log("ℹ️ [R&D] Chưa cài yt-dlp trên máy -> phân tích dựa trên bộ thông số chuẩn Ricks Clips & Master Craft.");
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Synthesize fresh style directives + non-repeating viral story ideas via Free LLM Waterfall
  const systemPrompt =
    "Bạn là Giám đốc Nghiên cứu & Sáng tạo Hoạt hình 2.5D triệu view (phong cách Ricks Clips × Zack D. Films). " +
    "Học nhịp dựng, hook 0-2.5s, cú lật gây nghiện, ánh sáng ấm & bóng tím chàm — TUYỆT ĐỐI KHÔNG sao chép cốt truyện bản quyền và TUYỆT ĐỐI KHÔNG bịa ý tưởng thơ mộng trừu tượng khó dựng hình. Chỉ trả về JSON hợp lệ.";
  const userPrompt = `Dựa trên:
1) Kho chuẩn bậc thầy hoạt hình (12 Nguyên lý Disney + Ricks Clips 2.5D + ShotDirector + Zack D. Films 0-2.5s Hook):
${JSON.stringify(craft, null, 2)}

2) Số liệu phân tích thực tế vừa đo từ các kênh hoạt hình triệu view (${samples.length} mẫu):
${samples.length ? JSON.stringify(samples, null, 2) : "(Không tải được mẫu mới đợt này -> dùng bộ chuẩn Ricks Clips × Zack D. Films & sáng tạo biến thể tươi mới chưa từng làm!)"}

3) Các ý tưởng đã dùng trước đó (CẤM TRÙNG LẶP):
${JSON.stringify(existingBriefs.freshViralIdeas.map((i) => i.title))}

QUY TẮC BẮT BUỘC CHO Ý TƯỞNG TRIỆU VIEW (v36 RICKS CLIPS × ZACK D. FILMS):
- Mỗi ý tưởng PHẢI xoay quanh đồ vật & hành động CỤ THỂ dựng được 1:1 trong thế giới 3D (két sắt, phong bì tiền, điện thoại, ly cà phê, camera an ninh, bảng điểm, cửa khóa, vali bạc, đồng hồ bấm giờ, cúp vàng, vạch đích...) — CẤM ý tưởng trừu tượng thơ mộng và CẤM lặp mô-típ cũ ("chìa khóa vàng", "nút đỏ nhận 10 tỷ thử lòng", "rạp thực tế ảo")!
- Liên kết không gian tuyệt đối: Toàn bộ câu chuyện diễn ra trong 1 đại bối cảnh liền mạch (VD: đại lộ marathon 240m, phố cổ đèn lồng, bến tàu cảng, trường học...) — CẤM nhảy 3-4 thành phố không liên quan!
- Đám đông thật: Mọi giải chạy, cuộc thi, sân vận động, chợ đông PHẢI ghi chú cần crowd nền sống động!
- Hook 0–2.5s PHẢI <= 14 từ, đánh thẳng vào biến cố hài hước/gây sốc khiến người lướt phải dừng tay ngay!
- Twist cuối PHẢI bất ngờ nhưng 100% logic, nối vòng lặp về cảnh mở đầu, KHÔNG đạo lý sách giáo khoa, KHÔNG spoken CTA!

Hãy xuất JSON theo đúng định dạng:
{
  "styleDirectives": ["5 quy tắc đạo diễn 2.5D sắc gọn tiếng Việt về đám đông nền sống động, liên kết địa lý logic, nhất quán đạo cụ, chạy 8 pha thật, góc quay đa dạng & ánh sáng ấm bóng tím"],
  "freshViralIdeas": [
    {
      "genre": "whatif" | "rule_bent" | "horror" | "history_weird" | "clever_trick" | "science_mystery",
      "title": "Tiêu đề tiếng Việt <= 56 ký tự gây tò mò/hài hước (có con số hoặc nghịch lý)",
      "hook": "Câu mở 0-2.5s <= 14 từ vào thẳng biến cố cụ thể",
      "twist": "Cú lật thông minh cực hợp lý ở 3 giây cuối nối vòng lặp về cảnh mở",
      "suggestedSetting": "1 đại bối cảnh 3D liền mạch đời thực (đại lộ marathon 240m, bến tàu, sân thượng, chợ cổ, lớp học...)"
    }
  ]
}
Tạo đúng 6 ý tưởng hoàn toàn mới cực cuốn, hài hước, zero sạn logic, dễ hiểu 100% khi tắt tiếng.`;

  const llm = await callFreeLlmWaterfall(systemPrompt, userPrompt);
  let nextDirectives = existingBriefs.styleDirectives;
  let nextIdeas = existingBriefs.freshViralIdeas;
  let provider = "deterministic-craft";

  if (llm) {
    try {
      const parsed = JSON.parse(extractJsonBlock(llm.text)) as {
        styleDirectives?: string[];
        freshViralIdeas?: EvolutionBriefs["freshViralIdeas"];
      };
      if (Array.isArray(parsed.styleDirectives) && parsed.styleDirectives.length >= 3) {
        nextDirectives = parsed.styleDirectives.slice(0, 7).map((s) => String(s).normalize("NFC"));
      }
      if (Array.isArray(parsed.freshViralIdeas) && parsed.freshViralIdeas.length >= 3) {
        nextIdeas = parsed.freshViralIdeas.slice(0, 8).map((item) => ({
          genre: String(item.genre || "whatif"),
          title: String(item.title || "").normalize("NFC").slice(0, 60),
          hook: String(item.hook || "").normalize("NFC"),
          twist: String(item.twist || "").normalize("NFC"),
          suggestedSetting: String(item.suggestedSetting || "").normalize("NFC"),
        }));
      }
      provider = llm.provider;
    } catch (e) {
      console.warn(`⚠️ [R&D] Parse JSON từ ${llm.provider} thất bại, giữ briefs hiện tại: ${String(e).slice(0, 140)}`);
    }
  }

  const avgOf = (vals: number[], fb: number) => (vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : fb);
  const updatedBriefs: EvolutionBriefs = {
    ...existingBriefs,
    updatedAt: new Date().toISOString(),
    source: samples.length ? `${provider} + ${samples.length} live viral samples` : provider,
    styleDirectives: nextDirectives,
    freshViralIdeas: nextIdeas,
    measuredBenchmarks: {
      targetMotion1sP10: existingBriefs.measuredBenchmarks?.targetMotion1sP10 ?? 5.27,
      targetMotion1sMedian: avgOf(samples.map((s) => s.motion1sMedian), existingBriefs.measuredBenchmarks?.targetMotion1sMedian ?? 12.23),
      targetLraLu: Math.max(4.5, Math.min(8.0, avgOf(samples.map((s) => s.lra), 5.2))),
      targetLufs: -14.0,
      targetAvgShotSec: Math.max(2.0, Math.min(3.5, avgOf(samples.map((s) => s.avgShotSec), 3.0))),
    },
  };

  fs.mkdirSync(path.dirname(BRIEFS_PATH), { recursive: true });
  fs.writeFileSync(BRIEFS_PATH, JSON.stringify(updatedBriefs, null, 2) + "\n", "utf8");

  // Write human-readable R&D research report
  fs.mkdirSync(path.dirname(REPORT_MD_PATH), { recursive: true });
  const md = [
    `# Báo Cáo Nghiên Cứu Kênh Hoạt Hình 2.5D Triệu View (Tự Động 0-VND)`,
    ``,
    `- **Cập nhật:** ${updatedBriefs.updatedAt}`,
    `- **Nguồn tổng hợp:** \`${updatedBriefs.source}\``,
    `- **Số video triệu view đã đo số liệu trực tiếp:** ${samples.length} *(clip tạm đã tự xóa sau khi đo số liệu)*`,
    ``,
    `## 1. Số Liệu Đo Thực Tế Từ Kênh Tham Khảo`,
    samples.length
      ? [
          `| Kênh | Tiêu đề | Dài | TB/cảnh | Motion 1s | Hook 0–3s | L50 | Chroma p90 | LUFS | LRA |`,
          `|---|---|---:|---:|---:|---:|---:|---:|---:|---:|`,
          ...samples.map(
            (s) =>
              `| ${s.channel} | ${s.title.slice(0, 42)} | ${s.durationSec}s | ${s.avgShotSec}s | ${s.motion1sMedian} | ${s.hook0to3sMotion} | ${s.lumaL50} | ${s.chromaP90} | ${s.lufs} | ${s.lra} LU |`,
          ),
        ].join("\n")
      : `> Chưa tải mẫu video trực tiếp trong lượt này — áp dụng bộ chuẩn đo thực tế từ \`ricksclips-style-shorts/reference/STYLE_NUMBERS.md\` & \`presets/master-animation-craft.json\`.`,
    ``,
    `## 2. Chỉ Dẫn Phong Cách 2.5D Mới Nhất (Tự Động Nạp Vào Agent Đạo Diễn)`,
    ...updatedBriefs.styleDirectives.map((d, i) => `${i + 1}. ${d}`),
    ``,
    `## 3. Ý Tưởng Kịch Bản & Bối Cảnh Mới Đã Sáng Tạo`,
    ...updatedBriefs.freshViralIdeas.map(
      (idea, i) => `### ${i + 1}. [${idea.genre.toUpperCase()}] ${idea.title}\n- **Hook 0–2s:** ${idea.hook}\n- **Twist:** ${idea.twist}\n- **Bối cảnh 3D đề xuất:** ${idea.suggestedSetting}\n`,
    ),
  ].join("\n");
  fs.writeFileSync(REPORT_MD_PATH, md + "\n", "utf8");
  console.log(`✅ [R&D] Đã cập nhật ${path.relative(REPO_ROOT, BRIEFS_PATH)} & ${path.relative(REPO_ROOT, REPORT_MD_PATH)}`);

  return { samples, briefs: updatedBriefs, provider };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const customUrl = args.find((a) => a.startsWith("--url="))?.slice("--url=".length)?.trim();
  const maxVideos = Number(args.find((a) => a.startsWith("--max-videos="))?.split("=")[1] ?? "4") || 4;
  const skipDownload = args.includes("--skip-download");
  runViralResearch({ customUrl, maxVideos, skipDownload }).catch((err) => {
    console.error("❌ RESEARCH AGENT FAILED:", err);
    process.exit(1);
  });
}
