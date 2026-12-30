#!/usr/bin/env tsx
// 0-VND Autonomous 2.5D Self-Evolving Coding & World-Building Agent (Zero Antigravity Quota!)
// Continuously prevents repetitive scenes/old code by autonomously:
//   1. Running `research-viral-channels.ts` to reverse-engineer Ricks Clips & million-view 2.5D animation Shorts
//      (combined with Disney 12 Principles + ShotDirector + Ricks Clips STYLE_NUMBERS).
//   2. Inventing & writing BRAND-NEW 3D Open-World Locations (`locations/auto_<slug>.json`) using the 280+ real
//      3D objects in `locations/_objects.json`, validated strictly against `LocationSchema` + `loadLibrary()` (0 errors!)
//      so `zero-cost-agent.ts` automatically gains fresh 3D environments every week!
//   3. Inventing & writing BRAND-NEW 2.5D TypeScript FX / Creative Code into `src/extensions/custom-fx.tsx`
//      (strictly gated by `npm run typecheck` + `npm test`, up to 3 automatic LLM self-repair loops, and
//      100% AUTOMATIC ROLLBACK if any check fails — NEVER breaks `main`!).
//   4. Recording every evolution step in `state/evolution-log.json` and `presets/evolution-briefs.json`.
//
// Usage:
//   npx tsx scripts/autopilot/evolution-agent.ts [--mode=full|research|location|code] [--url=<youtube-url>] [--skip-download]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LocationSchema } from "../../src/location3d/schema";
import { loadLibrary } from "../location-lib";
import {
  callFreeLlmWaterfall,
  extractJsonBlock,
  runViralResearch,
  type EvolutionBriefs,
} from "./research-viral-channels";
import { runTrendRadar } from "./trend-radar";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LOCATIONS_DIR = path.join(REPO_ROOT, "locations");
const BRIEFS_PATH = path.join(REPO_ROOT, "presets", "evolution-briefs.json");
const CRAFT_PATH = path.join(REPO_ROOT, "presets", "master-animation-craft.json");
const CUSTOM_FX_PATH = path.join(REPO_ROOT, "src", "extensions", "custom-fx.tsx");
const EVOLUTION_LOG_PATH = path.join(REPO_ROOT, "state", "evolution-log.json");

type EvolutionLogEntry = {
  timestamp: string;
  mode: string;
  provider: string;
  kind: "research" | "location" | "code";
  artifact: string;
  summary: string;
  verified: boolean;
};

function appendEvolutionLog(entry: EvolutionLogEntry) {
  fs.mkdirSync(path.dirname(EVOLUTION_LOG_PATH), { recursive: true });
  let log: { entries: EvolutionLogEntry[] } = { entries: [] };
  try {
    if (fs.existsSync(EVOLUTION_LOG_PATH)) log = JSON.parse(fs.readFileSync(EVOLUTION_LOG_PATH, "utf8"));
  } catch {
    log = { entries: [] };
  }
  log.entries.push(entry);
  fs.writeFileSync(EVOLUTION_LOG_PATH, JSON.stringify(log, null, 2) + "\n", "utf8");
}

function runVerificationGate(): { ok: boolean; error?: string } {
  try {
    execFileSync("npm", ["run", "typecheck"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
    execFileSync("npm", ["test"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 240_000 });
    return { ok: true };
  } catch (e: unknown) {
    const err = e as { stdout?: string; stderr?: string; message?: string };
    const full = `${err.stderr ?? ""}\n${err.stdout ?? ""}\n${err.message ?? ""}`.trim();
    const lines = full.split(/\r?\n/);
    const failChunks: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^(?:not ok \d+|.*error TS\d+|.*AssertionError|.*ERR_ASSERTION|.*failureType:|.*error:\s)/i.test(lines[i])) {
        failChunks.push(lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 10)).join("\n"));
        i += 9;
      }
    }
    const msg = (failChunks.length > 0 ? failChunks.join("\n---\n") : "") + "\n" + full.slice(-900);
    return { ok: false, error: msg.trim().slice(-2400) };
  }
}

/** Deterministic procedural 3D world fallback blueprints (0-API, always valid & visually distinct!) */
const BUILTIN_NEW_WORLD_SEEDS = [
  {
    name: "auto_rooftop_sunset_hanoi",
    genre: "whatif",
    theme: "Sân thượng chung cư cũ Hà Nội lúc hoàng hôn vàng rực với giàn đèn dây ấm áp",
    json: {
      name: "auto_rooftop_sunset_hanoi",
      sky: ["#4c3f7a", "#d97a6c", "#ffd18a"],
      ground: { color: "#8c8278", pattern: "tiles", tile: 1.4 },
      sun: { dir: [-4.0, 3.2, -9.0], strength: 2.6, color: "#ffcf8a", range: 20 },
      ambient: 1.1,
      fill: 0.55,
      shade: "#59486d",
      camera: { from: [0.3, 1.65, 7.6], to: [-0.2, 1.65, 6.2], look: [0, 1.2, -2.5], fov: 50 },
      stage: [0, 0, 1.4],
      ambience: "town",
      wind: 0.35,
      clouds: 0.45,
      parts: [
        { box: [12.0, 1.05, 0.32], at: [0, 0, -4.4], color: "#b69c82" },
        { box: [0.32, 1.05, 10.0], at: [-5.8, 0, 0.5], color: "#a88f77" },
        { box: [0.32, 1.05, 10.0], at: [5.8, 0, 0.5], color: "#a88f77" },
        { box: [3.2, 5.2, 2.8], at: [-6.6, 0, -9.2], color: "#68627a" },
        { box: [4.0, 7.2, 3.2], at: [0.6, 0, -11.4], color: "#76667c" },
        { box: [3.5, 6.0, 2.8], at: [6.8, 0, -9.6], color: "#5e5a74" },
        { use: "streetlamp", at: [-3.8, 0, -3.5], turn: 25, scale: 0.9 },
        { use: "streetlamp", at: [3.8, 0, -3.5], turn: -25, scale: 0.9 },
        { use: "plant", at: [-2.6, 0, -3.6], scale: 1.1 },
        { use: "plant", at: [2.7, 0, -3.6], scale: 1.05 },
        { use: "chair", at: [-2.1, 0, -1.8], turn: 30 },
        { use: "crate", at: [2.4, 0, -2.2], turn: -15 },
      ],
      scatter: [],
    },
  },
  {
    name: "auto_lantern_night_pier",
    genre: "horror",
    theme: "Bến tàu đèn lồng đêm sương lạnh ánh trăng xanh ngọc và cột đèn ấm tương phản",
    json: {
      name: "auto_lantern_night_pier",
      sky: ["#07121e", "#102838", "#1d4450"],
      ground: { color: "#4e3e34", pattern: "planks", tile: 1.2 },
      sun: { dir: [3.2, 4.4, -10.0], strength: 1.8, color: "#9ce8e0", range: 20 },
      ambient: 0.72,
      fill: 0.42,
      shade: "#1b2c3d",
      camera: { from: [-0.3, 1.6, 7.4], to: [0.2, 1.6, 6.0], look: [0, 1.2, -3.0], fov: 50 },
      stage: [0, 0, 1.5],
      ambience: "night",
      wind: 0.4,
      clouds: 0.35,
      parts: [
        { box: [11.0, 0.28, 12.0], at: [0, -0.14, -1.0], color: "#524034" },
        { box: [0.24, 1.15, 0.24], at: [-4.6, 0, -4.2], color: "#3d2e24" },
        { box: [0.24, 1.15, 0.24], at: [0.0, 0, -4.2], color: "#3d2e24" },
        { box: [0.24, 1.15, 0.24], at: [4.6, 0, -4.2], color: "#3d2e24" },
        { box: [9.6, 0.14, 0.14], at: [0, 1.0, -4.2], color: "#4a382b" },
        { use: "streetlamp", at: [-3.4, 0, -3.5], turn: 15 },
        { use: "streetlamp", at: [3.5, 0, -3.5], turn: -15 },
        { use: "lantern", at: [-1.4, 1.15, -4.1], scale: 1.15 },
        { use: "lantern", at: [1.4, 1.15, -4.1], scale: 1.15 },
        { use: "crate", at: [-3.2, 0, -2.0], turn: 18 },
        { use: "crate", at: [3.1, 0, -2.4], turn: -24 },
      ],
      scatter: [],
    },
  },
  {
    name: "auto_clockwork_museum",
    genre: "rule_bent",
    theme: "Phòng trưng bày đồng hồ cổ ấm áp ánh đèn trần vàng, tủ gỗ và đồng hồ treo tường lớn",
    json: {
      name: "auto_clockwork_museum",
      sky: ["#2c3248", "#484e68", "#7c7282"],
      ground: { color: "#7c583c", pattern: "planks", tile: 1.2 },
      sun: { dir: [-2.0, 3.6, -7.5], strength: 2.1, color: "#ffe4b5", range: 16 },
      ambient: 1.15,
      fill: 0.55,
      shade: "#5a4b68",
      camera: { from: [0.2, 1.6, 7.0], to: [-0.2, 1.6, 5.8], look: [0, 1.3, -3.0], fov: 50 },
      stage: [0, 0, 1.6],
      ambience: "room",
      wind: 0,
      clouds: 0,
      parts: [
        { wall: [10.4, 4.0, 0.28], at: [0, 0, -4.2], color: "#d6c4a8" },
        { wall: [8.4, 4.0, 0.28], at: [-5.1, 0, 0], turn: 90, color: "#c9b596" },
        { wall: [8.4, 4.0, 0.28], at: [5.1, 0, 0], turn: -90, color: "#c9b596" },
        { use: "ceiling_light", at: [-2.2, 3.7, -1.2] },
        { use: "ceiling_light", at: [2.2, 3.7, -1.2] },
        { use: "clock", at: [0, 2.55, -3.98], scale: 1.6 },
        { use: "bookshelf", at: [-3.2, 0, -3.6] },
        { use: "bookshelf", at: [3.2, 0, -3.6] },
        { use: "desk", at: [0, 0, -2.7] },
        { use: "lamp", at: [0.9, 0.82, -2.6] },
        { use: "plant", at: [-4.1, 0, -2.6] },
        { use: "plant", at: [4.1, 0, -2.6] },
      ],
      scatter: [],
    },
  },
];

async function evolveNew3DLocation(briefs: EvolutionBriefs): Promise<{ name: string; genre: string; theme: string; provider: string } | null> {
  const lib = loadLibrary();
  const existingNames = new Set(lib.locations.map((l) => l.name));
  const objectNames = Object.keys(lib.objects).slice(0, 90);
  const sampleLoc = JSON.parse(fs.readFileSync(path.join(LOCATIONS_DIR, "open_world_cafe.json"), "utf8"));
  const craft = JSON.parse(fs.readFileSync(CRAFT_PATH, "utf8"));

  const systemPrompt =
    "Bạn là Kiến trúc sư Thế giới 3D cho engine hoạt hình 2.5D Three.js (Beanmen). " +
    "Bạn tự thiết kế bối cảnh 3D hoàn toàn mới (JSON hợp lệ LocationSchema) có chiều sâu, đèn chiếu sáng thật, vật liệu ấm/lạnh theo chuẩn Ricks Clips (bóng tím-chàm, không tối om). Chỉ trả về 1 JSON hợp lệ.";

  let lastErr = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const userPrompt = `Hãy sáng tạo 1 bối cảnh 3D HOÀN TOÀN MỚI chưa có trong danh sách cũ:
- Gợi ý từ nghiên cứu viral mới nhất: ${JSON.stringify(briefs.freshViralIdeas.slice(0, 4).map((i) => ({ genre: i.genre, setting: i.suggestedSetting })))}
- Quy tắc ánh sáng & bóng chuẩn bậc thầy 2.5D: ${JSON.stringify(craft.ricksClips25DBenchmarks.colorLab)}
- Các tên đã tồn tại (CẤM TRÙNG): ${JSON.stringify([...existingNames].filter((n) => n.startsWith("auto_") || n.startsWith("open_world_")).slice(0, 40))}
- Chỉ dùng "use" từ danh sách object hợp lệ sau: ${JSON.stringify(objectNames)}
- Mẫu JSON chuẩn (cấu trúc y hệt):
${JSON.stringify({ ...sampleLoc, parts: sampleLoc.parts.slice(0, 12) }, null, 2)}

Trả về JSON dạng:
{
  "genre": "whatif" | "rule_bent" | "horror" | "history_weird" | "clever_trick",
  "theme": "Mô tả ngắn tiếng Việt về bối cảnh mới này",
  "location": {
    "name": "auto_<ten_khong_dau_gach_duoi>",
    ...
  }
}
QUY TẮC BẮT BUỘC (v36 MONUMENTAL WORLD):
1. "location.name" bắt đầu bằng "auto_", chỉ gồm chữ thường a-z, số, dấu gạch dưới (<= 32 ký tự).
2. Bắt buộc có ít nhất 2 nguồn sáng thật ("streetlamp", "ceiling_light", "wall_sconce", "lamp", hoặc "lantern") và 18-32 parts (dùng repeat/scatter để xây thế giới NGOÀI TRỜI sâu >= 140m, rộng >= 90m — CẤM phòng hộp bé tí 10x10m!).
3. Không đặt vật cản ngay trên sân khấu stage [0, 0, 1.5] và giữ hành lang chạy thoáng rộng (x in [-24, 24], z in [-1.5, 3.0]) để nhân vật & đám đông shot.crowd chạy không bị vướng!
4. Mọi biển hiệu/chữ viết ("sign") trong bối cảnh 3D PHẢI 100% Tiếng Việt có dấu chuẩn NFC (CẤM chữ tiếng Anh như STOP, OPEN, CAFE, MENU, EXIT!) và treo cao y >= 4.2m khi ở trên đường chạy!
${lastErr ? `\n⚠️ LỖI LẦN TRƯỚC — SỬA SẠCH:\n${lastErr}` : ""}`;

    const llm = await callFreeLlmWaterfall(systemPrompt, userPrompt);
    if (!llm) break;

    try {
      const raw = JSON.parse(extractJsonBlock(llm.text)) as { genre?: string; theme?: string; location?: Record<string, unknown> };
      const locObj = raw.location;
      if (!locObj || typeof locObj.name !== "string") throw new Error("Missing location.name");
      const cleanName = locObj.name.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^_+/, "");
      const finalName = cleanName.startsWith("auto_") ? cleanName.slice(0, 36) : `auto_${cleanName.slice(0, 30)}`;
      if (existingNames.has(finalName)) throw new Error(`Location ${finalName} already exists`);
      locObj.name = finalName;

      const parsed = LocationSchema.safeParse(locObj);
      if (!parsed.success) {
        lastErr = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
        continue;
      }

      // v30/v59: enforce 100% Vietnamese signage AND v47 validateWorldGrounding before saving auto_*.json
      const { localizeInWorldTextToVietnamese } = await import("./zero-cost-agent");
      const { validateWorldGrounding } = await import("./graphics-coder");
      const localizedParts = (parsed.data.parts ?? []).map((pt) => {
        if (pt && typeof pt === "object" && "sign" in pt && typeof pt.sign === "string") {
          return { ...pt, sign: localizeInWorldTextToVietnamese(pt.sign) };
        }
        return pt;
      });
      const groundErrs = validateWorldGrounding(localizedParts as Array<Record<string, unknown>>);
      if (groundErrs.length > 0) {
        lastErr = `Grounding errors (PartSchema.at is bottom-center y=0!): ${groundErrs.slice(0, 6).join("; ")}`;
        continue;
      }
      const { findLocation3DCollisions } = await import("../qa/anti-flaw-shield");
      const colErrs = findLocation3DCollisions(finalName, localizedParts as Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>);
      if (colErrs.length > 0) {
        lastErr = `3D AABB collisions (space objects further apart!): ${colErrs.slice(0, 6).join("; ")}`;
        continue;
      }
      const finalLocData = { ...parsed.data, parts: localizedParts };

      const filePath = path.join(LOCATIONS_DIR, `${finalName}.json`);
      fs.writeFileSync(filePath, JSON.stringify(finalLocData, null, 2) + "\n", "utf8");
      const recheck = loadLibrary();
      const locErrs = recheck.errors.filter((e) => e.startsWith(`${finalName}.json`));
      if (locErrs.length > 0) {
        fs.rmSync(filePath, { force: true });
        lastErr = locErrs.join("; ");
        continue;
      }

      console.log(`🏗️ [Evolution] Đã tự thiết kế & ghi mới thế giới 3D: locations/${finalName}.json (${llm.provider})`);
      return { name: finalName, genre: String(raw.genre || "whatif"), theme: String(raw.theme || finalName), provider: llm.provider };
    } catch (e) {
      lastErr = String(e).slice(0, 400);
    }
  }

  // Zero-API deterministic fallback: materialize the next uncreated handcrafted 3D world seed!
  const { validateWorldGrounding } = await import("./graphics-coder");
  const { findLocation3DCollisions } = await import("../qa/anti-flaw-shield");
  for (const seed of BUILTIN_NEW_WORLD_SEEDS) {
    if (existingNames.has(seed.name)) continue;
    const parsed = LocationSchema.safeParse(seed.json);
    if (!parsed.success) continue;
    if (validateWorldGrounding(parsed.data.parts as Array<Record<string, unknown>>).length > 0) continue;
    if (findLocation3DCollisions(seed.name, parsed.data.parts as Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>).length > 0) continue;
    const filePath = path.join(LOCATIONS_DIR, `${seed.name}.json`);
    fs.writeFileSync(filePath, JSON.stringify(parsed.data, null, 2) + "\n", "utf8");
    const recheck = loadLibrary();
    if (recheck.errors.some((e) => e.startsWith(`${seed.name}.json`))) {
      fs.rmSync(filePath, { force: true });
      continue;
    }
    console.log(`🏗️ [Evolution] Đã tạo thế giới 3D mới (0-API seed): locations/${seed.name}.json`);
    return { name: seed.name, genre: seed.genre, theme: seed.theme, provider: "deterministic-3d-seed" };
  }
  return null;
}

async function evolveNew25DCodeFx(briefs: EvolutionBriefs): Promise<{ name: string; summary: string; provider: string } | null> {
  if (!fs.existsSync(CUSTOM_FX_PATH)) return null;
  const originalSource = fs.readFileSync(CUSTOM_FX_PATH, "utf8");
  const existingKeys = [...originalSource.matchAll(/^\s{2}([a-zA-Z0-9_]+):\s*\(/gm)].map((m) => m[1]);

  const systemPrompt =
    "Bạn là Senior Graphics TypeScript/React Developer cho engine hoạt hình 2.5D Remotion+Three.js. " +
    "Bạn tự viết thêm 1 hiệu ứng hình ảnh 2.5D mới (SVG React thuần, deterministic theo `age`/`fps`, KHÔNG dùng Math.random(), KHÔNG che mặt nhân vật!) vào `CUSTOM_FX_REGISTRY`. Chỉ trả về JSON hợp lệ.";

  let lastErr = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const userPrompt = `File hiện tại (${path.relative(REPO_ROOT, CUSTOM_FX_PATH)}):
\`\`\`tsx
${originalSource}
\`\`\`
Các FX đã có (CẤM TRÙNG): ${JSON.stringify(existingKeys)}
Định hướng sáng tạo mới nhất: ${JSON.stringify(briefs.styleDirectives.slice(0, 3))}

Hãy tự lập trình 1 FX 2.5D mới cực cuốn (VD: dramaticSpeedRing, neonGlitchFrame, goldenImpactFlash, eerieEyeGlint, sweatBurstArc — tuyệt đối giữ tâm khuôn mặt nhân vật sạch 100%, không dùng Math.random()).
Trả về JSON:
{
  "fxName": "camelCaseName",
  "summary": "Mô tả ngắn tiếng Việt tác dụng của FX mới",
  "entryCode": "  camelCaseName: ({ age, fps, focus, head, sz, seed, W, H }) => { ... return (<g>...</g>); },"
}
${lastErr ? `\n⚠️ LỖI BIÊN DỊCH / TEST LẦN TRƯỚC — SỬA NGAY:\n${lastErr}` : ""}`;

    const llm = await callFreeLlmWaterfall(systemPrompt, userPrompt);
    if (!llm) return null;

    try {
      const parsed = JSON.parse(extractJsonBlock(llm.text)) as { fxName?: string; summary?: string; entryCode?: string };
      const fxName = String(parsed.fxName ?? "").replace(/[^a-zA-Z0-9_]/g, "");
      const entryCode = String(parsed.entryCode ?? "").trim();
      if (!fxName || existingKeys.includes(fxName) || !entryCode.includes("=>") || entryCode.includes("Math.random")) {
        lastErr = "Invalid fxName, duplicate key, or forbidden Math.random()";
        continue;
      }

      const closeIdx = originalSource.lastIndexOf("};");
      if (closeIdx < 0) return null;
      const candidateSource = `${originalSource.slice(0, closeIdx)}  // Auto-evolved 2.5D FX (${new Date().toISOString().slice(0, 10)})\n  ${entryCode.endsWith(",") ? entryCode : `${entryCode},`}\n${originalSource.slice(closeIdx)}`;
      fs.writeFileSync(CUSTOM_FX_PATH, candidateSource, "utf8");

      const gate = runVerificationGate();
      if (gate.ok) {
        console.log(`🧬 [Evolution] Đã tự viết & kiểm thử PASS 100% FX 2.5D mới "${fxName}" (${llm.provider})!`);
        return { name: fxName, summary: String(parsed.summary || fxName), provider: llm.provider };
      }

      // Rollback cleanly before next self-repair attempt!
      fs.writeFileSync(CUSTOM_FX_PATH, originalSource, "utf8");
      lastErr = gate.error ?? "typecheck/test failed";
      console.warn(`⚠️ [Evolution] FX "${fxName}" lần ${attempt} fail typecheck/test -> tự rollback & thử sửa...`);
    } catch (e) {
      fs.writeFileSync(CUSTOM_FX_PATH, originalSource, "utf8");
      lastErr = String(e).slice(0, 400);
    }
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.find((a) => a.startsWith("--mode="))?.slice("--mode=".length)?.trim() || "full";
  const customUrl = args.find((a) => a.startsWith("--url="))?.slice("--url=".length)?.trim();
  const skipDownload = args.includes("--skip-download");

  console.log(`\n🧬 BEANMEN 0-VND SELF-EVOLVING 2.5D R&D + CODING AGENT (mode=${mode})`);
  console.log(`   Chi phí: 0 đồng · Hạn mức Antigravity: 0 · Tự kiểm thử tsc + unit test + rollback an toàn\n`);

  // v39 Self-Healing & Multi-File Self-Repair Pass (mode=heal or mode=full)
  if (mode === "full" || mode === "heal") {
    const { healObjectsGlbBulbs, appendHealLog } = await import("./self-heal-video");
    const { runAntiFlawShield } = await import("../qa/anti-flaw-shield");
    const { runSelfCoderLoop } = await import("./self-coder");

    const assetHeal = healObjectsGlbBulbs(undefined, true);
    if (assetHeal.actions.length > 0) {
      console.log(`🩹 [Self-Heal] Auto-fixed ${assetHeal.actions.length} GLB asset issues!`);
      appendHealLog({ kind: "assets", target: "locations/_objects.json", ok: true, summary: `${assetHeal.actions.length} GLB fixes`, actions: assetHeal.actions });
    }
    const shield = runAntiFlawShield();
    const shieldFails = shield.checks.filter((c) => !c.pass);
    if (shieldFails.length > 0) {
      const errMsg = shieldFails.map((c) => `[L${c.layer}] ${c.id}: ${c.detail}`).join("\n");
      console.warn(`⚠️ [Self-Heal] Shield detected ${shieldFails.length} issues -> launching self-coder repair loop...\n${errMsg}`);
      const fixRes = await runSelfCoderLoop({
        goal: `Sửa dứt điểm các lỗi Anti-Flaw Shield sau:\n${errMsg}`,
        files: ["src/location3d/Crowd3D.tsx", "src/character/poses.ts", "src/extensions/custom-fx.tsx"],
        initialError: errMsg,
        maxAttempts: 3,
      });
      appendEvolutionLog({
        timestamp: new Date().toISOString(),
        mode,
        provider: fixRes.provider,
        kind: "code",
        artifact: fixRes.appliedFiles.join(",") || "self-coder",
        summary: fixRes.ok ? `Auto-healed ${shieldFails.length} shield issues` : `Rollback: ${fixRes.error?.slice(0, 120)}`,
        verified: fixRes.ok,
      });
    } else {
      console.log(`🛡️ [Self-Heal] Anti-Flaw Shield 100% clean (${shield.passedCount}/${shield.totalCount})!`);
    }
    if (mode === "heal") {
      const gate = runVerificationGate();
      if (!gate.ok) throw new Error(`Self-heal verification gate failed:\n${gate.error}`);
      console.log(`\n✅ SELF-HEAL AGENT HOÀN TẤT (tsc + shield + 100% unit tests PASS)!`);
      return;
    }
  }

  const preExistingAutoLocs = new Set(
    fs.readdirSync(LOCATIONS_DIR).filter((f) => f.startsWith("auto_") && f.endsWith(".json")),
  );

  let briefs: EvolutionBriefs;
  if (mode === "trends" || mode === "train" || mode === "full" || mode === "research") {
    if (mode === "train") {
      const { trainFromOutDir } = await import("./self-train");
      const trRes = trainFromOutDir(path.join(REPO_ROOT, "out"));
      appendEvolutionLog({
        timestamp: new Date().toISOString(),
        mode,
        provider: "self-train-v43",
        kind: "research",
        artifact: "state/agent-training-memory.json",
        summary: `Tự huấn luyện não bộ: +${trRes.rulesAdded} quy tắc kỹ thuật, ${trRes.runsRecorded} lượt QA, cập nhật dữ liệu khán giả=${trRes.audienceUpdated}`,
        verified: true,
      });
      console.log(`\n✅ SELF-TRAIN v43 HOÀN TẤT (+${trRes.rulesAdded} rules, audienceUpdated=${trRes.audienceUpdated})!`);
      return;
    }
    const trendSnap = await runTrendRadar({ maxPerChannel: 12 }).catch((err) => {
      console.warn(`⚠️ [TrendRadar] Lỗi tạm thời: ${String(err).slice(0, 140)}`);
      return null;
    });
    if (trendSnap) {
      appendEvolutionLog({
        timestamp: new Date().toISOString(),
        mode,
        provider: trendSnap.sourceProvider,
        kind: "research",
        artifact: "state/trending-topics.json",
        summary: `Quét trực tiếp ${trendSnap.counts.shortsSignals} Shorts triệu view, ${trendSnap.counts.vnScienceNews} tin khoa học VN, ${trendSnap.counts.vnTrends} xu hướng VN -> ${trendSnap.viralIdeaQueue.length} ý tưởng điểm cao`,
        verified: true,
      });
    }
    if (mode === "trends") {
      const { trainFromOutDir } = await import("./self-train");
      trainFromOutDir(path.join(REPO_ROOT, "out"));
      console.log(`\n✅ TREND RADAR + AUDIENCE TRAIN HOÀN TẤT (đã cập nhật state/trending-topics.json & state/agent-training-memory.json)!`);
      return;
    }
    const res = await runViralResearch({ customUrl, skipDownload });
    briefs = res.briefs;
    appendEvolutionLog({
      timestamp: new Date().toISOString(),
      mode,
      provider: res.provider,
      kind: "research",
      artifact: "presets/evolution-briefs.json",
      summary: `Analyzed ${res.samples.length} viral samples, generated ${briefs.freshViralIdeas.length} fresh ideas`,
      verified: true,
    });
  } else {
    briefs = JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8")) as EvolutionBriefs;
  }

  if (mode === "graphics") {
    const { runGraphicsCoder } = await import("./graphics-coder");
    const gfxResults = await runGraphicsCoder({ target: "all", briefs });
    for (const r of gfxResults) {
      if (r.ok && r.target === "world") {
        briefs.evolvedLocations = [
          ...(briefs.evolvedLocations ?? []).filter((x) => x.name !== r.name),
          { name: r.name, theme: r.summary, genre: "whatif", createdAt: new Date().toISOString() },
        ].slice(-24);
      } else if (r.ok && (r.target === "fx" || r.target === "mood")) {
        briefs.evolvedFeatures = [
          ...(briefs.evolvedFeatures ?? []).filter((x) => x.name !== r.name),
          { name: r.name, file: r.file, summary: r.summary, createdAt: new Date().toISOString() },
        ].slice(-24);
      }
      if (r.ok) {
        appendEvolutionLog({
          timestamp: new Date().toISOString(),
          mode,
          provider: r.provider,
          kind: r.target === "world" ? "location" : "code",
          artifact: r.file,
          summary: r.summary,
          verified: true,
        });
      }
    }
    fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
  }

  if (mode === "full" || mode === "location") {
    const { generateMonumentalWorld } = await import("./graphics-coder");
    const locRes = await generateMonumentalWorld(briefs);
    const loc = locRes.ok ? { name: locRes.name, genre: "whatif", theme: locRes.summary, provider: locRes.provider } : await evolveNew3DLocation(briefs);
    if (loc) {
      briefs.evolvedLocations = [
        ...(briefs.evolvedLocations ?? []).filter((x) => x.name !== loc.name),
        { name: loc.name, theme: loc.theme, genre: loc.genre, createdAt: new Date().toISOString() },
      ].slice(-24);
      fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
      appendEvolutionLog({
        timestamp: new Date().toISOString(),
        mode,
        provider: loc.provider,
        kind: "location",
        artifact: `locations/${loc.name}.json`,
        summary: loc.theme,
        verified: true,
      });
    }
  }

  if (mode === "full" || mode === "code") {
    const { runGraphicsCoder } = await import("./graphics-coder");
    const fxMood = [
      ...(await runGraphicsCoder({ target: "fx", briefs })),
      ...(await runGraphicsCoder({ target: "mood", briefs })),
    ];
    let recordedAny = false;
    for (const r of fxMood) {
      if (!r.ok) continue;
      recordedAny = true;
      briefs.evolvedFeatures = [
        ...(briefs.evolvedFeatures ?? []).filter((x) => x.name !== r.name),
        { name: r.name, file: r.file, summary: r.summary, createdAt: new Date().toISOString() },
      ].slice(-24);
      appendEvolutionLog({
        timestamp: new Date().toISOString(),
        mode,
        provider: r.provider,
        kind: "code",
        artifact: r.file,
        summary: r.summary,
        verified: true,
      });
    }
    if (recordedAny) {
      fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
    } else if (mode === "code") {
      const fx = await evolveNew25DCodeFx(briefs);
      if (fx) {
        briefs.evolvedFeatures = [
          ...(briefs.evolvedFeatures ?? []).filter((x) => x.name !== fx.name),
          { name: fx.name, file: "src/extensions/custom-fx.tsx", summary: fx.summary, createdAt: new Date().toISOString() },
        ].slice(-24);
        fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
        appendEvolutionLog({
          timestamp: new Date().toISOString(),
          mode,
          provider: fx.provider,
          kind: "code",
          artifact: `src/extensions/custom-fx.tsx#${fx.name}`,
          summary: fx.summary,
          verified: true,
        });
      }
    }
  }

  // Final safety check before finishing (with auto-rollback of any newly added auto_*.json if a hidden test catches an issue)
  const finalGate = runVerificationGate();
  if (!finalGate.ok) {
    const newLocs = fs.readdirSync(LOCATIONS_DIR).filter((f) => f.startsWith("auto_") && f.endsWith(".json") && !preExistingAutoLocs.has(f));
    if (newLocs.length > 0) {
      for (const f of newLocs) {
        console.warn(`↩️ [Evolution] Thu hồi bản đồ mới ${f} do không qua finalGate...`);
        fs.rmSync(path.join(LOCATIONS_DIR, f), { force: true });
      }
      const retryGate = runVerificationGate();
      if (retryGate.ok) {
        console.log(`\n✅ EVOLUTION AGENT HOÀN TẤT (đã thu hồi ${newLocs.join(", ")} chưa đạt, tsc + 100% unit tests PASS)!`);
        return;
      }
    }
    throw new Error(`Final evolution verification gate failed:\n${finalGate.error}`);
  }
  console.log(`\n✅ EVOLUTION AGENT HOÀN TẤT (tsc + 100% unit tests PASS)!`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ EVOLUTION AGENT FAILED:", err);
    process.exit(1);
  });
}
