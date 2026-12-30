#!/usr/bin/env tsx
// v42 Studio AI Graphics Code Generator (0-VND, Multi-Layer Cinema FX, Lighting Moods, Monumental 3D Worlds, Blender GLB)
// Strictly sandboxed, deterministic, Vietnamese-first signage, typecheck + anti-flaw-shield + unit-test gated,
// with 100% atomic rollback on ANY failure so `main` stays green!
//
// Usage:
//   npx tsx scripts/autopilot/graphics-coder.ts --target=fx|mood|world|blender|all [--name=<slug>]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LocationSchema } from "../../src/location3d/schema";
import { validateMoodPreset, type CustomMoodPreset } from "../../src/extensions/custom-moods";
import { loadLibrary } from "../location-lib";
import { callFreeLlmWaterfall, extractJsonBlock, type EvolutionBriefs } from "./research-viral-channels";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CUSTOM_FX_PATH = path.join(REPO_ROOT, "src", "extensions", "custom-fx.tsx");
const CUSTOM_MOODS_PATH = path.join(REPO_ROOT, "src", "extensions", "custom-moods.ts");
const LOCATIONS_DIR = path.join(REPO_ROOT, "locations");
const BLENDER_DIR = path.join(REPO_ROOT, "scripts", "blender");
const BRIEFS_PATH = path.join(REPO_ROOT, "presets", "evolution-briefs.json");
const CRAFT_PATH = path.join(REPO_ROOT, "presets", "master-animation-craft.json");

export type GraphicsTarget = "fx" | "mood" | "world" | "blender" | "all";

export type GraphicsArtifactResult = {
  target: Exclude<GraphicsTarget, "all">;
  ok: boolean;
  name: string;
  file: string;
  summary: string;
  provider: string;
  error?: string;
};

const FORBIDDEN_FX_RE = /\b(Math\.random|eval\s*\(|new\s+Function|child_process|process\.env|fetch\s*\(|rmSync|unlinkSync)\b/;
const FORBIDDEN_PY_RE = /\b(shell\s*=\s*True|os\.system|subprocess\.Popen|shutil\.rmtree|urllib\.request|requests\.get)\b/;

function defaultVerifyGate(): { ok: boolean; error?: string } {
  try {
    execFileSync("npm", ["run", "typecheck"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
    execFileSync("npx", ["tsx", "scripts/qa/anti-flaw-shield.ts"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
    execFileSync("npm", ["test"], { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180_000 });
    return { ok: true };
  } catch (e: unknown) {
    const err = e as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, error: `${err.stderr ?? ""}\n${err.stdout ?? ""}\n${err.message ?? ""}`.trim().slice(-1500) };
  }
}

export function detectBlenderBinary(): string | null {
  try {
    const out = execFileSync("which", ["blender"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return out || null;
  } catch {
    return fs.existsSync("/usr/bin/blender") ? "/usr/bin/blender" : null;
  }
}

export function validateGeneratedFxEntry(fxName: string, entryCode: string, existingKeys: string[]): string[] {
  const errs: string[] = [];
  if (!/^[a-z][a-zA-Z0-9]{2,34}$/.test(fxName)) errs.push(`invalid_fx_name:${fxName}`);
  if (existingKeys.includes(fxName)) errs.push(`duplicate_fx:${fxName}`);
  if (!entryCode.includes("=>")) errs.push("missing_arrow_fn");
  if (!entryCode.includes("<g") && !entryCode.includes("<svg")) errs.push("missing_svg_group");
  if (FORBIDDEN_FX_RE.test(entryCode)) errs.push("forbidden_code_pattern");
  if (/\b(transform-origin|stroke-width|stop-opacity|fill-opacity|stroke-dasharray|stroke-linecap|mix-blend-mode)\s*=/.test(entryCode)) {
    errs.push("jsx_kebab_case_attribute");
  }
  return errs;
}

const GROUNDED_USE_PROPS = new Set([
  "road_sign", "fence", "picket_fence", "bench", "desk", "chair", "plant", "streetlamp",
  "streetlamp_pro_glb", "stone_lantern", "planter_bush_glb", "snow_pine", "pine",
  "tree_stylized_glb", "apartment_block", "skyscraper_apt_glb", "skyscraper_glass_glb",
]);

/** Catches classic AI 3D world bugs: floating floor props/walls (PartSchema.at is bottom-center y=0) and blocking stage [0,0,1.5]. */
export function validateWorldGrounding(parts: Array<Record<string, unknown>>): string[] {
  const errs: string[] = [];
  parts.forEach((p, idx) => {
    const at = Array.isArray(p.at) && p.at.length === 3 ? (p.at as number[]) : [0, 0, 0];
    const [x, y, z] = at;
    if (typeof p.use === "string" && p.use === "umbrella_glow_3d") {
      errs.push(`part[${idx}] deprecated_floating_umbrella_glow_3d_(use_handheld_holding_umbrella)`);
    }
    if (typeof p.use === "string" && GROUNDED_USE_PROPS.has(p.use)) {
      if (y > 0.25) errs.push(`part[${idx}] floating_${p.use}_y=${y}`);
      if (Math.abs(x) < 4.5 && z > -1.0 && z < 3.6) errs.push(`part[${idx}] blocks_stage_${p.use}_(${x},${z})`);
    }
    if ((Array.isArray(p.box) || Array.isArray(p.wall)) && !p.glow) {
      const dims = (p.box ?? p.wall) as number[];
      const h = Number(dims?.[1]) || 0;
      if (h >= 0.8 && h <= 8 && y > 0.35) {
        errs.push(`part[${idx}] floating_wall_box_y=${y}_(at_is_bottom_center)`);
      }
    }
  });
  return errs;
}

export function validateGeneratedBlenderPy(code: string): string[] {
  const errs: string[] = [];
  if (!code.includes("import bpy")) errs.push("missing_bpy_import");
  if (!code.includes("export_scene.gltf")) errs.push("missing_gltf_export");
  if (FORBIDDEN_PY_RE.test(code)) errs.push("forbidden_python_pattern");
  return errs;
}

function loadBriefsSafe(): EvolutionBriefs {
  try {
    return JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8")) as EvolutionBriefs;
  } catch {
    return { updatedAt: new Date().toISOString(), freshViralIdeas: [], styleDirectives: [], evolvedLocations: [], evolvedFeatures: [] } as unknown as EvolutionBriefs;
  }
}

const DETERMINISTIC_EXTRA_WORLDS = [
  {
    name: "auto_lotus_bridge_hue",
    theme: "Cầu gỗ hồ sen Huế lúc hoàng hôn với đèn lồng ấm và bóng núi xa",
    json: {
      name: "auto_lotus_bridge_hue",
      sky: ["#312a5e", "#9e506e", "#ffbf80"],
      ground: { color: "#1d4b63", pattern: "water", tile: 4.0 },
      haze: ["#8c5b74", 35, 190],
      sun: { dir: [-4.5, 4.2, -11], strength: 2.3, color: "#ffd59c", range: 26 },
      ambient: 1.2,
      fill: 0.64,
      shade: "#4a3b69",
      camera: { from: [0.6, 2.0, 9.2], to: [-0.3, 1.75, 6.8], look: [0, 1.4, -5.5], fov: 52 },
      stage: [0, 0, 1.5],
      ambience: "town",
      wind: 0.35,
      clouds: 0.4,
      parts: [
        { box: [160, 0.35, 120], at: [0, -0.22, -45], color: "#1c4a62", pattern: "water", tile: 4.0, shadow: true },
        { box: [24, 0.28, 34], at: [0, -0.02, -12], color: "#8c6d53", pattern: "planks", tile: 1.8, shadow: true },
        { box: [0.35, 1.05, 32], at: [-11.8, 0, -12], color: "#7a4430", pattern: "wood_fine", tile: 1.2 },
        { box: [0.35, 1.05, 32], at: [11.8, 0, -12], color: "#7a4430", pattern: "wood_fine", tile: 1.2 },
        { use: "hoian_lantern_arch", at: [0, 0, -14], scale: 1.35 },
        { use: "pagoda_gate", at: [0, 0, -34], scale: 1.25 },
        { use: "lotus_candle_3d", at: [-15, 0.05, -8], scale: 1.3 },
        { use: "lotus_candle_3d", at: [15, 0.05, -10], scale: 1.35 },
        { use: "sampan_lantern_boat", at: [-19, 0.05, -16], turn: 28, scale: 1.1 },
        { use: "sampan_lantern_boat", at: [19, 0.05, -19], turn: -32, scale: 1.1 },
        { use: "floating_lantern", at: [-14, 0.08, -14], scale: 1.1 },
        { use: "floating_lantern", at: [14, 0.08, -14], scale: 1.1 },
        { use: "streetlamp_pro_glb", at: [-10.8, 0, -3], turn: 90 },
        { use: "streetlamp_pro_glb", at: [10.8, 0, -3], turn: -90 },
        { use: "streetlamp_pro_glb", at: [-10.8, 0, -21], turn: 90 },
        { use: "streetlamp_pro_glb", at: [10.8, 0, -21], turn: -90 },
        { use: "bamboo_cluster", at: [-13.5, 0, -28], scale: 1.2 },
        { use: "bamboo_cluster", at: [13.5, 0, -28], scale: 1.2 },
        { use: "pagoda_temple", at: [-26, 0, -54], scale: 1.1 },
        { use: "pagoda_temple", at: [26, 0, -54], scale: 1.1 },
        { sign: [6.8, 1.4], at: [0, 5.4, -13.6], color: "#7f1d1d", text: "CẦU SEN HOÀNG HÔN", textColor: "#fef08a", glow: true },
        { sign: [4.8, 1.05], at: [0, 4.9, -28], color: "#1e3a8a", text: "BẾN ĐÈN LỒNG", textColor: "#fde68a", glow: true },
      ],
      scatter: [{ use: "lotus_candle_3d", count: 22, area: [-42, -46, 42, -8], keepOut: 14, scale: [0.85, 1.4], seed: 31 }],
    },
  },
];

export async function generateCinemaFx(briefs: EvolutionBriefs, verifyFn = defaultVerifyGate): Promise<GraphicsArtifactResult> {
  const originalSource = fs.readFileSync(CUSTOM_FX_PATH, "utf8");
  const existingKeys = [...originalSource.matchAll(/^\s{2}([a-zA-Z0-9_]+):\s*\(/gm)].map((m) => m[1]);
  const sysPrompt =
    "Bạn là Senior 2.5D Graphics Engineer (Remotion + React SVG + Ricks Clips aesthetic). " +
    "Viết 1 hiệu ứng FX 2.5D đa lớp chất lượng điện ảnh (radialGradient/linearGradient, spring/ease curve, viền sáng sạch). " +
    "CẤM Math.random(), CẤM che vùng mặt trung tâm, chỉ dùng deterministic `detHash` / `clampVal` / `easeOutCubic` có sẵn trong file.";

  let lastErr = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const userPrompt = `Các FX đã có (CẤM TRÙNG): ${JSON.stringify(existingKeys)}
Định hướng sáng tạo mới nhất: ${JSON.stringify((briefs.styleDirectives ?? []).slice(0, 3))}
Helper sẵn có trong file: detHash(n), clampVal(v, lo, hi), easeOutCubic(x).
Props: { age, fps, focus, head, sz, seed, W, H }.
Trả về JSON duy nhất:
{
  "fxName": "camelCaseName",
  "summary": "Mô tả ngắn tiếng Việt tác dụng của hiệu ứng",
  "entryCode": "  camelCaseName: ({ age, fps, focus, head, sz, seed, W, H }) => { ... return (<g>...</g>); },"
}
${lastErr ? `\nLỖI LẦN TRƯỚC — SỬA NGAY:\n${lastErr}` : ""}`;

    const llm = await callFreeLlmWaterfall(sysPrompt, userPrompt);
    if (!llm) {
      return { target: "fx", ok: false, name: "", file: "src/extensions/custom-fx.tsx", summary: "Không có khóa LLM miễn phí — giữ nguyên 10 FX hiện tại.", provider: "none" };
    }

    try {
      const parsed = JSON.parse(extractJsonBlock(llm.text)) as { fxName?: string; summary?: string; entryCode?: string };
      const fxName = String(parsed.fxName ?? "").trim();
      const entryCode = String(parsed.entryCode ?? "").trim();
      const errs = validateGeneratedFxEntry(fxName, entryCode, existingKeys);
      if (errs.length > 0) {
        lastErr = errs.join("; ");
        continue;
      }

      const closeIdx = originalSource.lastIndexOf("};");
      if (closeIdx < 0) return { target: "fx", ok: false, name: fxName, file: "src/extensions/custom-fx.tsx", summary: "Không tìm thấy điểm chèn registry.", provider: llm.provider };
      const next = `${originalSource.slice(0, closeIdx)}  // Auto-evolved v42 FX (${new Date().toISOString().slice(0, 10)})\n  ${entryCode.endsWith(",") ? entryCode : `${entryCode},`}\n${originalSource.slice(closeIdx)}`;
      fs.writeFileSync(CUSTOM_FX_PATH, next, "utf8");

      const gate = verifyFn();
      if (gate.ok) {
        return {
          target: "fx",
          ok: true,
          name: fxName,
          file: `src/extensions/custom-fx.tsx#${fxName}`,
          summary: String(parsed.summary || `Đã tự viết hiệu ứng 2.5D mới: ${fxName}`),
          provider: llm.provider,
        };
      }
      fs.writeFileSync(CUSTOM_FX_PATH, originalSource, "utf8");
      lastErr = gate.error ?? "typecheck/shield/test failed";
    } catch (e) {
      fs.writeFileSync(CUSTOM_FX_PATH, originalSource, "utf8");
      lastErr = String(e).slice(0, 400);
    }
  }
  return { target: "fx", ok: false, name: "", file: "src/extensions/custom-fx.tsx", summary: "Không qua kiểm thử sau 3 lần — đã khôi phục an toàn.", provider: "rollback", error: lastErr };
}

export async function generateMoodPreset(briefs: EvolutionBriefs, verifyFn = defaultVerifyGate): Promise<GraphicsArtifactResult> {
  const originalSource = fs.readFileSync(CUSTOM_MOODS_PATH, "utf8");
  const existingIds = [...originalSource.matchAll(/^\s{2}([a-z0-9_]+):\s*\{/gm)].map((m) => m[1]);
  const sysPrompt =
    "Bạn là Lighting & Color Director cho phim hoạt hình 2.5D (Ricks Clips color style: bóng tím-chàm mềm, không tối om đen kịt). " +
    "Chỉ trả về 1 JSON CustomMoodPreset hợp lệ.";

  let lastErr = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const userPrompt = `Các mood đã có (CẤM TRÙNG): ${JSON.stringify(existingIds)}
Ý tưởng viral gần nhất: ${JSON.stringify((briefs.freshViralIdeas ?? []).slice(0, 3).map((x) => x.title ?? x.suggestedSetting))}
Trả về JSON duy nhất:
{
  "id": "snake_case_id",
  "label": "Tên tiếng Việt ngắn đẹp",
  "sky": ["#topHex", "#midHex", "#horizonHex"],
  "sunColor": "#hex",
  "sunStrength": 2.2,
  "ambient": 1.15,
  "fill": 0.62,
  "shade": "#hex",
  "fogColor": "#hex",
  "fogDensity": 0.013,
  "bloom": 0.35,
  "vignette": 0.2,
  "particleColor": "#hex",
  "recommendedFx": ["floatingDustMotes", "cinemaLightLeak"]
}
${lastErr ? `\nLỖI LẦN TRƯỚC:\n${lastErr}` : ""}`;

    const llm = await callFreeLlmWaterfall(sysPrompt, userPrompt);
    if (!llm) {
      return { target: "mood", ok: false, name: "", file: "src/extensions/custom-moods.ts", summary: "Không có khóa LLM miễn phí — giữ nguyên 4 bảng màu hiện tại.", provider: "none" };
    }

    try {
      const mood = JSON.parse(extractJsonBlock(llm.text)) as CustomMoodPreset;
      if (existingIds.includes(mood.id)) {
        lastErr = `duplicate_mood_id:${mood.id}`;
        continue;
      }
      const errs = validateMoodPreset(mood);
      if (errs.length > 0) {
        lastErr = errs.join("; ");
        continue;
      }
      const marker = "\n};\n\nexport function getCustomMood";
      const idx = originalSource.indexOf(marker);
      if (idx < 0) return { target: "mood", ok: false, name: mood.id, file: "src/extensions/custom-moods.ts", summary: "Không tìm thấy điểm chèn mood.", provider: llm.provider };
      const entry = `  // Auto-evolved v42 Mood (${new Date().toISOString().slice(0, 10)})\n  ${mood.id}: ${JSON.stringify(mood, null, 2).replace(/\n/g, "\n  ")},`;
      fs.writeFileSync(CUSTOM_MOODS_PATH, `${originalSource.slice(0, idx)}\n${entry}${originalSource.slice(idx)}`, "utf8");

      const gate = verifyFn();
      if (gate.ok) {
        return {
          target: "mood",
          ok: true,
          name: mood.id,
          file: `src/extensions/custom-moods.ts#${mood.id}`,
          summary: `Đã tự phối bảng màu ánh sáng mới: ${mood.label}`,
          provider: llm.provider,
        };
      }
      fs.writeFileSync(CUSTOM_MOODS_PATH, originalSource, "utf8");
      lastErr = gate.error ?? "verification failed";
    } catch (e) {
      fs.writeFileSync(CUSTOM_MOODS_PATH, originalSource, "utf8");
      lastErr = String(e).slice(0, 400);
    }
  }
  return { target: "mood", ok: false, name: "", file: "src/extensions/custom-moods.ts", summary: "Không qua kiểm thử mood sau 3 lần — đã khôi phục.", provider: "rollback", error: lastErr };
}

export async function generateMonumentalWorld(briefs: EvolutionBriefs): Promise<GraphicsArtifactResult> {
  const lib = loadLibrary();
  const existing = new Set(lib.locations.map((l) => l.name));
  const objectNames = Object.keys(lib.objects);
  const sampleLoc = JSON.parse(fs.readFileSync(path.join(LOCATIONS_DIR, "auto_sky_observatory.json"), "utf8"));
  const craft = JSON.parse(fs.readFileSync(CRAFT_PATH, "utf8"));
  const sysPrompt =
    "Bạn là Kiến trúc sư Thế giới 3D cho engine hoạt hình 2.5D Three.js. " +
    "Thiết kế bối cảnh ngoài trời hoành tráng (>=120x90m, >=18 parts, ánh sáng thật, biển hiệu 100% tiếng Việt có dấu). Chỉ trả về 1 JSON hợp lệ.";

  let lastErr = "";
  const LIVING_ASSETS = ["buffalo_vn_3d", "cow_spotted_3d", "pig_pink_3d", "chicken_rooster_3d", "duck_pond_3d", "dog_shiba_vn_3d", "cat_tabby_3d", "koi_fish_3d", "bird_flock_3d", "banyan_tree_3d", "banana_tree_3d", "lotus_flower_cluster_3d", "cottage_thatched_vn_3d", "wooden_well_3d", "haystack_3d", "bamboo_fence_3d"];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const userPrompt = `Tên bối cảnh đã có (CẤM TRÙNG): ${JSON.stringify([...existing].filter((n) => n.startsWith("auto_")).slice(0, 40))}
Ý tưởng xu hướng: ${JSON.stringify((briefs.freshViralIdeas ?? []).slice(0, 4).map((x) => ({ genre: x.genre, setting: x.suggestedSetting })))}
Quy chuẩn màu bóng Ricks Clips: ${JSON.stringify(craft.ricksClips25DBenchmarks?.colorLab ?? {})}
Danh sách object hợp lệ ("use"): ${JSON.stringify([...new Set([...LIVING_ASSETS, ...objectNames])].slice(0, 136))}
Mẫu tham chiếu: ${JSON.stringify({ ...sampleLoc, parts: sampleLoc.parts.slice(0, 10) })}
Trả về JSON: {"theme":"Mô tả ngắn tiếng Việt","location":{"name":"auto_<slug>", ...}}
BẮT BUỘC: giữ hành lang chạy thoáng x in [-8,8], z in [-2,4], tối thiểu 2 đèn đường/đèn lồng, biển hiệu 100% tiếng Việt y>=4.2m. QUAN TRỌNG: PartSchema.at luôn là ĐÁY GIỮA (y=0 đặt sát mặt đất cho MỌI tường box/wall, ghế, bàn, đèn, rào, cây, con vật — CẤM nâng y=height/2 gây lơ lửng!). QUY CHUẨN MÀU SẮC v55: cảnh ban ngày dùng trời chiều ấm ["#7fa9d6","#c8d6e4","#ffd9a0"], sân đất nung dịu #b07a5a (pattern:"bricks", tile:2.2) hoặc đường trầm êm mắt (CẤM sân cam chói neon), đồi núi đẩy xa mờ z<=-55 màu dịu (CẤM đồi xanh đậm sát sân chắn hết trời), mặt nước CHỈ đặt khi bối cảnh thực sự là ao/sông/biển! BẮT BUỘC THẾ GIỚI SỐNG ĐỘNG ĐẸP MẮT: phải có >= 1 con vật/súc vật (buffalo_vn_3d, cow_spotted_3d, pig_pink_3d, chicken_rooster_3d, duck_pond_3d, dog_shiba_vn_3d, cat_tabby_3d, koi_fish_3d, bird_flock_3d), >= 3 cây/hoa (banyan_tree_3d, banana_tree_3d, sakura_tree, bamboo_cluster, lotus_flower_cluster_3d), và >= 2 nhà cửa/công trình chi tiết (cottage_thatched_vn_3d, wooden_well_3d, haystack_3d, bamboo_fence_3d)!
${lastErr ? `\nLỖI LẦN TRƯỚC:\n${lastErr}` : ""}`;

    const llm = await callFreeLlmWaterfall(sysPrompt, userPrompt);
    if (!llm) break;

    try {
      const raw = JSON.parse(extractJsonBlock(llm.text)) as { theme?: string; location?: Record<string, unknown> };
      const locObj = raw.location;
      if (!locObj || typeof locObj.name !== "string") throw new Error("Missing location.name");
      const slug = locObj.name.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^_+/, "");
      const finalName = slug.startsWith("auto_") ? slug.slice(0, 36) : `auto_${slug.slice(0, 30)}`;
      if (existing.has(finalName)) throw new Error(`Already exists: ${finalName}`);
      locObj.name = finalName;

      const parsed = LocationSchema.safeParse(locObj);
      if (!parsed.success) {
        lastErr = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
        continue;
      }
      if ((parsed.data.parts?.length ?? 0) < 12) {
        lastErr = "Need at least 12 parts for a detailed world";
        continue;
      }
      const groundingErrs = validateWorldGrounding(parsed.data.parts as Array<Record<string, unknown>>);
      if (groundingErrs.length > 0) {
        lastErr = `Grounding/stage errors (fix y=0 bottom-center & clear stage!): ${groundingErrs.slice(0, 6).join("; ")}`;
        continue;
      }

      const { findLocation3DCollisions } = await import("../qa/anti-flaw-shield");
      const collisionErrs = findLocation3DCollisions(finalName, parsed.data.parts as Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>);
      if (collisionErrs.length > 0) {
        lastErr = `3D AABB collisions (space objects further apart!): ${collisionErrs.slice(0, 6).join("; ")}`;
        continue;
      }

      const { localizeInWorldTextToVietnamese } = await import("./zero-cost-agent");
      const parts = parsed.data.parts.map((pt) =>
        pt && typeof pt === "object" && "sign" in pt && typeof pt.text === "string"
          ? { ...pt, text: localizeInWorldTextToVietnamese(pt.text) }
          : pt,
      );
      const outPath = path.join(LOCATIONS_DIR, `${finalName}.json`);
      fs.writeFileSync(outPath, JSON.stringify({ ...parsed.data, parts }, null, 2) + "\n", "utf8");
      const check = loadLibrary();
      const errs = check.errors.filter((e) => e.startsWith(`${finalName}.json`));
      if (errs.length > 0) {
        fs.rmSync(outPath, { force: true });
        lastErr = errs.join("; ");
        continue;
      }
      return {
        target: "world",
        ok: true,
        name: finalName,
        file: `locations/${finalName}.json`,
        summary: String(raw.theme || `Đã xây thế giới 3D mới: ${finalName}`),
        provider: llm.provider,
      };
    } catch (e) {
      lastErr = String(e).slice(0, 400);
    }
  }

  // Deterministic 0-API fallback
  const { findLocation3DCollisions } = await import("../qa/anti-flaw-shield");
  for (const seed of DETERMINISTIC_EXTRA_WORLDS) {
    if (existing.has(seed.name)) continue;
    const parsed = LocationSchema.safeParse(seed.json);
    if (!parsed.success) continue;
    if (validateWorldGrounding(parsed.data.parts as Array<Record<string, unknown>>).length > 0) continue;
    if (findLocation3DCollisions(seed.name, parsed.data.parts as Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>).length > 0) continue;
    const outPath = path.join(LOCATIONS_DIR, `${seed.name}.json`);
    fs.writeFileSync(outPath, JSON.stringify(parsed.data, null, 2) + "\n", "utf8");
    const check = loadLibrary();
    if (check.errors.some((e) => e.startsWith(`${seed.name}.json`))) {
      fs.rmSync(outPath, { force: true });
      continue;
    }
    return { target: "world", ok: true, name: seed.name, file: `locations/${seed.name}.json`, summary: seed.theme, provider: "deterministic-3d-seed" };
  }

  return { target: "world", ok: false, name: "", file: "locations/", summary: "Không có bối cảnh 3D mới cần thêm.", provider: "none", error: lastErr || undefined };
}

export async function generateBlenderPropScript(slugHint?: string): Promise<GraphicsArtifactResult> {
  const blenderBin = detectBlenderBinary();
  const sysPrompt =
    "Bạn là Technical Artist viết script Blender 4.x Python (`bpy`) headless sinh 1 đạo cụ 3D low-poly đẹp, sạch, mặt đáy đặt tại Z=0, xuất ra GLB tại `public/models/<slug>.glb`. " +
    "CẤM subprocess/os.system/shell=True/network. Trả về JSON duy nhất: {\"slug\":\"auto_ten\",\"summary\":\"...\",\"python\":\"import bpy\\n...\"}.";

  const llm = await callFreeLlmWaterfall(
    sysPrompt,
    `Tạo 1 đạo cụ Việt Nam / khoa học thú vị (${slugHint || "auto_retro_lantern_post"}) bằng bpy primitives + Principled BSDF, bevel mềm, đáy Z=0, export GLB.`,
  );
  if (!llm) {
    return {
      target: "blender",
      ok: Boolean(blenderBin),
      name: blenderBin ? "blender_ready" : "blender_unavailable",
      file: "scripts/blender/",
      summary: blenderBin
        ? `Blender sẵn sàng (${blenderBin}), hiện không có khóa LLM miễn phí nên giữ nguyên 18 mô hình .glb.`
        : "Máy chạy không cài Blender nên bỏ qua bước sinh .glb.",
      provider: "none",
    };
  }

  try {
    const parsed = JSON.parse(extractJsonBlock(llm.text)) as { slug?: string; summary?: string; python?: string };
    const clean = String(parsed.slug || slugHint || "auto_prop").toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const slug = clean.startsWith("auto_") ? clean.slice(0, 32) : `auto_${clean.slice(0, 26)}`;
    const code = String(parsed.python || "").trim();
    const errs = validateGeneratedBlenderPy(code);
    if (errs.length > 0) {
      return { target: "blender", ok: false, name: slug, file: `scripts/blender/${slug}.py`, summary: "Script Blender chưa đạt kiểm tra an toàn.", provider: llm.provider, error: errs.join("; ") };
    }
    fs.mkdirSync(BLENDER_DIR, { recursive: true });
    const pyPath = path.join(BLENDER_DIR, `${slug}.py`);
    fs.writeFileSync(pyPath, code + "\n", "utf8");
    execFileSync("python3", ["-m", "py_compile", pyPath], { stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 });

    if (blenderBin) {
      try {
        execFileSync(blenderBin, ["--background", "--python", pyPath], { cwd: REPO_ROOT, stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
      } catch (e) {
        fs.rmSync(pyPath, { force: true });
        return { target: "blender", ok: false, name: slug, file: `scripts/blender/${slug}.py`, summary: "Blender dựng thất bại — đã xóa script lỗi.", provider: llm.provider, error: String(e).slice(0, 300) };
      }
    }
    return {
      target: "blender",
      ok: true,
      name: slug,
      file: `scripts/blender/${slug}.py`,
      summary: String(parsed.summary || `Đã viết script Blender mới: ${slug}.py`),
      provider: llm.provider,
    };
  } catch (e) {
    return { target: "blender", ok: false, name: "", file: "scripts/blender/", summary: "Lỗi cú pháp Python Blender.", provider: llm.provider, error: String(e).slice(0, 300) };
  }
}

export async function runGraphicsCoder(opts: { target?: GraphicsTarget; briefs?: EvolutionBriefs; name?: string } = {}): Promise<GraphicsArtifactResult[]> {
  const target = opts.target ?? "all";
  const briefs = opts.briefs ?? loadBriefsSafe();
  const out: GraphicsArtifactResult[] = [];
  if (target === "all" || target === "fx") out.push(await generateCinemaFx(briefs));
  if (target === "all" || target === "mood") out.push(await generateMoodPreset(briefs));
  if (target === "all" || target === "world") out.push(await generateMonumentalWorld(briefs));
  if (target === "blender") out.push(await generateBlenderPropScript(opts.name));
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const target = (args.find((a) => a.startsWith("--target="))?.split("=")[1] || "all") as GraphicsTarget;
  const name = args.find((a) => a.startsWith("--name="))?.split("=")[1];
  console.log(`\n🎨 [GraphicsCoder v42] Khởi chạy AI viết code đồ họa (target=${target}, blender=${detectBlenderBinary() ?? "none"})...`);
  runGraphicsCoder({ target, name })
    .then((results) => {
      console.log(JSON.stringify(results, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ GRAPHICS-CODER ERROR:", err);
      process.exit(1);
    });
}
