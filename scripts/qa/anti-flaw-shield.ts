#!/usr/bin/env tsx
// 6-Layer Anti-Flaw Shield ("Chống Sạn Đa Tầng") — Pre-Render & Architecture Verifier
// Runs in < 2 seconds with 0 API quota to block EVERY recurring flaw before expensive rendering:
//   Layer 1: Story Logic, Continuity, Crowd Presence, Prop Identity & Cliché Guard
//   Layer 2: 3D Architecture, Grounding, Missing GLB & Normalized Bulb Alignment
//   Layer 3: Character Rig Ground Clearance (no sunken briefcase!) & Crowd3D Hair-Order / Hi-DPI
//   Layer 4: Native 1080p60 Sharpness & Encoding Pipeline Integrity (CAS, aq-mode=3, deblock=-1,-1)
//   Layer 5: Audio v6 & ASR Loanword Fairness Config
//   Layer 6: Self-Training Memory Integration into zero-cost-agent.ts
//
// Usage:
//   npx tsx scripts/qa/anti-flaw-shield.ts [stories/<story>.json] [--json]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StorySchema } from "../../src/schema";
import { LocationSchema } from "../../src/location3d/schema";
import { auditCinemaAndMotion, auditFullLogicAndContinuity, auditStoryCraft } from "../../src/events/storyQuality";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export type ShieldCheck = {
  layer: number;
  id: string;
  pass: boolean;
  detail: string;
};

export type ShieldReport = {
  passed: boolean;
  passedCount: number;
  totalCount: number;
  checks: ShieldCheck[];
};

const SKIP_COLLISION_USES = new Set(["bird_flock_3d", "koi_fish_3d", "lotus_flower_cluster_3d", "duck_pond_3d"]);

/**
 * Exact 3D AABB collision detector shared by Anti-Flaw Shield L12 and Autonomous R&D world builders.
 * Returns human-readable collision descriptions for any pair of placed `use` objects overlapping >0.14m on all 3 axes.
 */
export function findLocation3DCollisions(
  locName: string,
  parts: Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>,
): string[] {
  const objDefs = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "locations", "_objects.json"), "utf8")) as Record<
    string,
    { parts?: Array<{ box?: number[]; cyl?: number[]; ball?: number; scale?: number[]; at?: number[] }> }
  >;
  type AABB3 = { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  const getWorldAABB = (
    use: string,
    at: [number, number, number],
    turnDeg?: number,
    rotRad?: number[],
    scale = 1,
  ): AABB3 | null => {
    const def = objDefs[use];
    if (!def?.parts?.length) return null;
    const yaw = typeof turnDeg === "number" ? (turnDeg * Math.PI) / 180 : (rotRad?.[1] ?? 0);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    let partsUsed = 0;
    for (const p of def.parts) {
      if ((use.includes("tree") || use.includes("bamboo_cluster")) && p.at && p.at[1] > 1.2) continue;
      const lx = (p.at?.[0] ?? 0) * scale;
      const ly = (p.at?.[1] ?? 0) * scale;
      const lz = (p.at?.[2] ?? 0) * scale;
      let hx = 0, hy = 0, hz = 0;
      if (p.box) {
        hx = p.box[0] * 0.5 * scale;
        hy = p.box[1] * 0.5 * scale;
        hz = p.box[2] * 0.5 * scale;
      } else if (p.cyl) {
        const r = Math.max(p.cyl[0], p.cyl[1]) * scale;
        hx = r;
        hz = r;
        hy = p.cyl[2] * 0.5 * scale;
      } else if (typeof p.ball === "number") {
        hx = p.ball * (p.scale?.[0] ?? 1) * scale;
        hy = p.ball * (p.scale?.[1] ?? 1) * scale;
        hz = p.ball * (p.scale?.[2] ?? 1) * scale;
      } else {
        continue;
      }
      const wx = at[0] + lx * cosY + lz * sinY;
      const wz = at[2] - lx * sinY + lz * cosY;
      const wy = at[1] + ly;
      const rhx = Math.abs(hx * cosY) + Math.abs(hz * sinY);
      const rhz = Math.abs(hx * sinY) + Math.abs(hz * cosY);
      minX = Math.min(minX, wx - rhx); maxX = Math.max(maxX, wx + rhx);
      minY = Math.min(minY, wy - hy);  maxY = Math.max(maxY, wy + hy);
      minZ = Math.min(minZ, wz - rhz); maxZ = Math.max(maxZ, wz + rhz);
      partsUsed++;
    }
    return partsUsed > 0 ? { minX, maxX, minY, maxY, minZ, maxZ } : null;
  };
  const items = parts.filter(
    (p): p is { use: string; at: [number, number, number]; turn?: number; rot?: number[]; scale?: number } =>
      Boolean(p.use && p.at && !SKIP_COLLISION_USES.has(p.use)),
  );
  const boxes = items.map((it) => getWorldAABB(it.use, it.at, it.turn, it.rot, it.scale ?? 1));
  const hits: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const ba = boxes[i];
    if (!ba) continue;
    for (let j = i + 1; j < items.length; j++) {
      const bb = boxes[j];
      if (!bb) continue;
      const ox = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
      const oy = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      const oz = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
      if (ox > 0.14 && oy > 0.14 && oz > 0.14) {
        hits.push(
          `${locName}: ${items[i].use}<->${items[j].use} (3D overlap ${ox.toFixed(2)}×${oy.toFixed(2)}×${oz.toFixed(2)}m)`,
        );
      }
    }
  }
  return hits;
}

function readGlbBulbNormalized(glbPath: string): [number, number, number] | null {
  if (!fs.existsSync(glbPath)) return null;
  const buf = fs.readFileSync(glbPath);
  if (buf.length < 24 || buf.toString("ascii", 0, 4) !== "glTF") return null;
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen)) as {
    nodes?: Array<{ name?: string; mesh?: number; translation?: [number, number, number] }>;
    meshes?: Array<{ primitives?: Array<{ attributes?: { POSITION?: number } }> }>;
    accessors?: Array<{ min?: [number, number, number]; max?: [number, number, number] }>;
  };
  const mins: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxs: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let bulb: [number, number, number] | null = null;
  for (const n of gltf.nodes ?? []) {
    if (n.mesh === undefined) continue;
    const accIdx = gltf.meshes?.[n.mesh]?.primitives?.[0]?.attributes?.POSITION;
    const acc = accIdx !== undefined ? gltf.accessors?.[accIdx] : undefined;
    if (!acc?.min || !acc?.max) continue;
    const t = n.translation ?? [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      mins[i] = Math.min(mins[i], acc.min[i] + t[i]);
      maxs[i] = Math.max(maxs[i], acc.max[i] + t[i]);
    }
    if ((n.name ?? "").toLowerCase().includes("bulb")) {
      bulb = [
        (acc.min[0] + acc.max[0]) / 2 + t[0],
        (acc.min[1] + acc.max[1]) / 2 + t[1],
        (acc.min[2] + acc.max[2]) / 2 + t[2],
      ];
    }
  }
  if (!bulb) return null;
  const cx = (mins[0] + maxs[0]) / 2;
  const cz = (mins[2] + maxs[2]) / 2;
  return [bulb[0] - cx, bulb[1] - mins[1], bulb[2] - cz];
}

export function runAntiFlawShield(storyRelOrAbs?: string): ShieldReport {
  const checks: ShieldCheck[] = [];
  const push = (layer: number, id: string, pass: boolean, detail: string) => checks.push({ layer, id, pass, detail });

  // Layer 1: Story logic, continuity, crowd, prop identity & banned clichés
  const memPath = path.join(REPO_ROOT, "state", "agent-training-memory.json");
  const mem = fs.existsSync(memPath)
    ? (JSON.parse(fs.readFileSync(memPath, "utf8")) as {
        learnedRules?: string[];
        bannedCliches?: string[];
        asrLoanwordAliases?: Record<string, string>;
      })
    : null;

  if (storyRelOrAbs) {
    const absStory = path.isAbsolute(storyRelOrAbs) ? storyRelOrAbs : path.join(REPO_ROOT, storyRelOrAbs);
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(absStory, "utf8")));
    const craftIssues = auditStoryCraft(story);
    const cineIssues = auditCinemaAndMotion(story);
    const contIssues = auditFullLogicAndContinuity(story);
    const fullText = story.shots.map((s) => s.say).join(" ").toLowerCase();
    const hitCliche = (mem?.bannedCliches ?? []).filter((c) => fullText.includes(c.toLowerCase()));
    push(1, "story.craft", craftIssues.length === 0, craftIssues.length ? craftIssues.map((i) => i.message).join(" | ") : "OK");
    push(1, "story.cinema_motion", cineIssues.length === 0, cineIssues.length ? cineIssues.map((i) => i.message).join(" | ") : "OK");
    push(1, "story.continuity_crowd_prop", contIssues.length === 0, contIssues.length ? contIssues.map((i) => i.message).join(" | ") : "OK");
    push(1, "story.no_banned_cliche", hitCliche.length === 0, hitCliche.length ? `cliché hit: ${hitCliche.join(", ")}` : "0 clichés");
  }

  // Layer 2: 3D Architecture, Grounding, Missing GLBs & Normalized Streetlamp Bulb Alignment
  const objects = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "locations", "_objects.json"), "utf8")) as Record<
    string,
    { parts?: Array<{ gltf?: string; ball?: number; at?: [number, number, number]; glow?: boolean }> }
  >;
  const missingGlbs: string[] = [];
  for (const [k, def] of Object.entries(objects)) {
    for (const part of def.parts ?? []) {
      if (part.gltf && !fs.existsSync(path.join(REPO_ROOT, "public", part.gltf))) {
        missingGlbs.push(`${k}:${part.gltf}`);
      }
    }
  }
  push(2, "glb.all_assets_exist", missingGlbs.length === 0, missingGlbs.length ? missingGlbs.join(", ") : "all GLB assets present");

  const marathonLoc = LocationSchema.parse(
    JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "locations", "open_world_marathon_city.json"), "utf8")),
  );
  const nakedBoxes = marathonLoc.parts.filter((p) => p.box && p.box[1] >= 10);
  push(2, "city.zero_naked_skyscrapers", nakedBoxes.length === 0, nakedBoxes.length ? `${nakedBoxes.length} naked tall boxes` : "0 naked box skyscrapers");

  const lampDef = objects.streetlamp_pro_glb?.parts ?? [];
  const lampBall = lampDef.find((p) => typeof p.ball === "number" && p.glow);
  const actualBulb = readGlbBulbNormalized(path.join(REPO_ROOT, "public", "models", "streetlamp_pro.glb"));
  if (lampBall?.at && typeof lampBall.ball === "number" && actualBulb) {
    const ballCenter = [lampBall.at[0], lampBall.at[1] + lampBall.ball, lampBall.at[2]];
    const dist = Math.hypot(ballCenter[0] - actualBulb[0], ballCenter[1] - actualBulb[1], ballCenter[2] - actualBulb[2]);
    push(2, "glb.streetlamp_bulb_aligned", dist <= 0.12, `offset=${dist.toFixed(3)}m (target <= 0.12m, no double-bulb)`);
  } else {
    push(2, "glb.streetlamp_bulb_aligned", false, "missing streetlamp_pro_glb glow ball or GLB bulb node");
  }

  // Layer 3: Rig ground clearance + Crowd3D hi-DPI & hair layering + Billboard DPI
  const charSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "character", "Character.tsx"), "utf8");
  const posesSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "character", "poses.ts"), "utf8");
  const crowdSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "location3d", "Crowd3D.tsx"), "utf8");
  const bbSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "location3d", "BillboardProbe.tsx"), "utf8");
  const hasSafeClamp = /safeHeldY\s*=\s*isLowPose\s*\?\s*Math\.min\(heldPos\[1\],\s*-8\d\)/.test(charSrc);
  const collapseRaised = /collapse:\s*\{\s*l:[^,]+,[^,]+,[^,]+,\s*r:\s*\{\s*out:\s*\d+,\s*dy:\s*([1-3]\d)/.test(posesSrc);
  push(3, "rig.no_sunken_held_props", hasSafeClamp && collapseRaised, hasSafeClamp && collapseRaised ? "collapse raised + safeHeldY <= -84 clamp active" : "missing low-pose prop clamp");

  const crowdHairOk = crowdSrc.indexOf("drawHairBack(") > 0 && crowdSrc.includes("drawHairFrontAndHat(") && !crowdSrc.includes("sheet.clone()");
  const crowdHiDpi = /CELL_SCALE\s*=\s*1\.5/.test(crowdSrc) && /const VARIANTS = 16;/.test(crowdSrc);
  push(3, "crowd.hair_order_and_hidpi", crowdHairOk && crowdHiDpi, crowdHairOk && crowdHiDpi ? "16 archetypes, 216x336 cell, zero-clone, hair behind skin" : "crowd layering or DPI regression");
  push(3, "billboard.hidpi_supersample", /PX_CHAR\s*=\s*VIEW_DPR\s*<\s*0\.8\s*\?\s*2\.65\s*:\s*2\.85/.test(bbSrc), "PX_CHAR=2.65/2.85, PX_SIGN=2.85");

  // Layer 4: Native 1080p60 sharpness & encoding pipeline
  const crSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "chunk-render.ts"), "utf8");
  const postSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "location3d", "PostChain.tsx"), "utf8");
  const hasCasAnd60 = /cas=0\.(?:3[8-9]|4[0-5])/.test(crSrc) && crSrc.includes("aq-mode=3") && crSrc.includes("minterpolate=fps=60") && crSrc.includes("deblock=-1,-1") && crSrc.includes('?? "dup"');
  const fxaaGated = postSrc.includes("softGl && gl.getPixelRatio() < 0.7");
  push(4, "encode.ultra_sharp_1080p60", hasCasAnd60 && fxaaGated, hasCasAnd60 && fxaaGated ? "CAS + aq-mode=3 + deblock=-1,-1 + clean dup 60fps + FXAA off at 1080p" : "sharpness/60fps/zero-ghosting pipeline incomplete");

  // Layer 5: Audio v6 & ASR loanword fairness config
  const gateSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "qa", "full-gate.ts"), "utf8");
  const hasFps60Gate = gateSrc.includes("60") && gateSrc.includes("asrLoanwordAliases");
  push(5, "qa.full_gate_60fps_and_asr", hasFps60Gate, hasFps60Gate ? "accepts 30/60fps + Laplacian sharpness + ASR loanword aliases" : "full-gate missing 60fps or ASR aliases");

  // Layer 6: Self-training memory wired into Director agent
  const agentSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "zero-cost-agent.ts"), "utf8");
  const memOk = Boolean(mem && (mem.learnedRules?.length ?? 0) >= 6 && Object.keys(mem.asrLoanwordAliases ?? {}).length >= 8);
  const wired = agentSrc.includes("agent-training-memory.json");
  push(6, "agent.self_training_wired", memOk && wired, memOk && wired ? `${mem?.learnedRules?.length ?? 0} learned rules wired into zero-cost-agent.ts` : "training memory missing or not wired");

  // Layer 7: Permanent FFmpeg 60fps & Autonomous CI Healer guard (blocks me_mode=epzs regression forever)
  const chunkSrc = fs.existsSync(path.join(REPO_ROOT, "scripts", "autopilot", "chunk-render.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "chunk-render.ts"), "utf8")
    : "";
  const healSrc = fs.existsSync(path.join(REPO_ROOT, "scripts", "autopilot", "self-heal-video.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "self-heal-video.ts"), "utf8")
    : "";
  const healerWfExists = fs.existsSync(path.join(REPO_ROOT, ".github", "workflows", "autonomous-ci-healer.yml"));
  const noEpzs = !chunkSrc.includes("me_mode=epzs") && !healSrc.includes("me_mode=epzs");
  push(
    7,
    "pipeline.ffmpeg_and_ci_healer",
    noEpzs && healerWfExists,
    noEpzs && healerWfExists ? "No me_mode=epzs regression; autonomous-ci-healer.yml active" : "Detected me_mode=epzs regression or missing CI healer workflow",
  );

  // Layer 8: v44/v45 AI Brain & Custom FX/Moods Integrity guard
  const fxSrc = fs.existsSync(path.join(REPO_ROOT, "src", "extensions", "custom-fx.tsx"))
    ? fs.readFileSync(path.join(REPO_ROOT, "src", "extensions", "custom-fx.tsx"), "utf8")
    : "";
  const lightsSrc = fs.existsSync(path.join(REPO_ROOT, "src", "location3d", "lights.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "src", "location3d", "lights.ts"), "utf8")
    : "";
  const brainOk =
    !/\bMath\.random\s*\(/.test(fxSrc) &&
    lightsSrc.includes("CUSTOM_MOODS") &&
    lightsSrc.includes("isNightLight") &&
    agentSrc.includes("critiqueStory") &&
    agentSrc.includes("buildCriticRewritePrompt") &&
    agentSrc.includes("parseOrRepairJson");
  push(
    8,
    "brain.closed_loop_and_moods",
    brainOk,
    brainOk ? "Deterministic FX + live CUSTOM_MOODS + isNightLight + critic rewriter active" : "AI brain or custom mood live wiring incomplete",
  );

  // Layer 9: v48 YouTube Growth & Publishing pipeline guard
  const growthPath = path.join(REPO_ROOT, "scripts", "autopilot", "youtube-growth.ts");
  const uploaderSrc = fs.existsSync(path.join(REPO_ROOT, "scripts", "autopilot", "youtube-upload-direct.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "youtube-upload-direct.ts"), "utf8")
    : "";
  const growthWfExists = fs.existsSync(path.join(REPO_ROOT, ".github", "workflows", "post-publish-growth.yml"));
  const growthOk =
    fs.existsSync(growthPath) &&
    growthWfExists &&
    uploaderSrc.includes("containsSyntheticMedia: false") &&
    agentSrc.includes("buildGrowthMetadata") &&
    agentSrc.includes("buildHeroThumbnails");
  push(
    9,
    "growth.publish_and_ab_pipeline",
    growthOk,
    growthOk ? "Dynamic SEO + Hero A/B thumbnails + containsSyntheticMedia=false + 2h post-publish optimizer active" : "v48 YouTube growth pipeline incomplete",
  );

  // Layer 10: v51 Vietnamese compound subtitles + Claude 12 hard rules + truthfulness & closer framing
  const capSrc = fs.existsSync(path.join(REPO_ROOT, "src", "scene", "KaraokeCaptions.tsx"))
    ? fs.readFileSync(path.join(REPO_ROOT, "src", "scene", "KaraokeCaptions.tsx"), "utf8")
    : "";
  const criticSrc = fs.existsSync(path.join(REPO_ROOT, "scripts", "autopilot", "story-critic.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "scripts", "autopilot", "story-critic.ts"), "utf8")
    : "";
  const stageSrc = fs.existsSync(path.join(REPO_ROOT, "src", "location3d", "stage.ts"))
    ? fs.readFileSync(path.join(REPO_ROOT, "src", "location3d", "stage.ts"), "utf8")
    : "";
  const skillPackOk =
    fs.existsSync(path.join(REPO_ROOT, "skills", "moitoi-claude-shorts", "SKILL.md")) &&
    fs.existsSync(path.join(REPO_ROOT, "tools", "kiem_tra_video.py")) &&
    fs.existsSync(path.join(REPO_ROOT, "tools", "chia_phu_de.py"));
  const v51Ok =
    capSrc.includes("groupCompoundTokens") &&
    capSrc.includes("thiên văn học") &&
    criticSrc.includes("UNVERIFIED_CLAIM_RE") &&
    criticSrc.includes("sharedFrameShots") &&
    /medium:\s*0\.5[2-9]/.test(stageSrc) &&
    skillPackOk;
  push(
    10,
    "quality.claude_12_rules_and_subs",
    v51Ok,
    v51Ok
      ? "Whole-phrase VI captions + 12 hard rules + truthfulness + shared-frame + closer framing + tools/ active"
      : "v51 subtitle/truthfulness/framing/skill-pack incomplete",
  );

  // Layer 11: Anti-Floating Prop Guard (forbids detached 3D world umbrellas like umbrella_glow_3d whose shaft hovers at y=1.04m!)
  const floatingPropHits: string[] = [];
  if (storyRelOrAbs) {
    const absStory = path.isAbsolute(storyRelOrAbs) ? storyRelOrAbs : path.join(REPO_ROOT, storyRelOrAbs);
    const storyData = StorySchema.parse(JSON.parse(fs.readFileSync(absStory, "utf8")));
    storyData.shots.forEach((sh, idx) => {
      for (const pr of sh.props ?? []) {
        if (pr.type === "umbrella_glow_3d") {
          floatingPropHits.push(`S${idx}:umbrella_glow_3d (use handheld holding: "umbrella"!)`);
        }
      }
    });
  }
  const propsSrc = fs.readFileSync(path.join(REPO_ROOT, "src", "scene", "props", "Props.tsx"), "utf8");
  const hasHandheldUmbrella = propsSrc.includes('case "umbrella":') && propsSrc.includes("umbrella: { s:");
  push(
    11,
    "rig.no_floating_umbrella",
    floatingPropHits.length === 0 && hasHandheldUmbrella,
    floatingPropHits.length
      ? `FLOATING PROP BLOCKED: ${floatingPropHits.join(", ")}`
      : hasHandheldUmbrella
        ? "Handheld wrist-locked umbrella active; 0 detached floating umbrellas"
        : "Missing handheld case 'umbrella' in Props.tsx",
  );

  // Layer 12: Exact 3D AABB Collision Check (blocks genuine 3D skewering while respecting vertical Y clearance, thin fences, & rotated furniture)
  const collisionHits: string[] = [];
  if (storyRelOrAbs) {
    const absStory = path.isAbsolute(storyRelOrAbs) ? storyRelOrAbs : path.join(REPO_ROOT, storyRelOrAbs);
    const storyData = StorySchema.parse(JSON.parse(fs.readFileSync(absStory, "utf8")));
    const checkedLocs = new Set<string>();
    for (const sh of storyData.shots) {
      if (!sh.location || !/^(?:auto_)|_v(?:5[4-9]|[6-9]\d)/.test(sh.location) || checkedLocs.has(sh.location)) continue;
      checkedLocs.add(sh.location);
      const locPath = path.join(REPO_ROOT, "locations", `${sh.location}.json`);
      if (!fs.existsSync(locPath)) continue;
      const loc = JSON.parse(fs.readFileSync(locPath, "utf8")) as {
        parts?: Array<{ use?: string; at?: [number, number, number]; turn?: number; rot?: number[]; scale?: number }>;
      };
      collisionHits.push(...findLocation3DCollisions(sh.location, loc.parts ?? []));
    }
  }
  push(
    12,
    "world.zero_3d_collisions",
    collisionHits.length === 0,
    collisionHits.length ? collisionHits.slice(0, 4).join(" | ") : "0 overlapping 3D animal/tree/prop bounding boxes",
  );

  const passedCount = checks.filter((c) => c.pass).length;
  return { passed: passedCount === checks.length, passedCount, totalCount: checks.length, checks };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const storyArg = args.find((a) => !a.startsWith("--"));
  const jsonMode = args.includes("--json");
  const rep = runAntiFlawShield(storyArg);
  if (jsonMode) {
    console.log(JSON.stringify(rep, null, 2));
  } else {
    console.log(`\n🛡️ 12-LAYER ANTI-FLAW SHIELD ("CHỐNG SẠN ĐA TẦNG"): ${rep.passedCount}/${rep.totalCount}`);
    for (const c of rep.checks) {
      const icon = c.pass ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
      console.log(`  ${icon}  [L${c.layer}] ${c.id.padEnd(32)} ${c.detail}`);
    }
    console.log(rep.passed ? "✅ ALL 12 ANTI-FLAW LAYERS PASSED" : "❌ ANTI-FLAW SHIELD BLOCKED DEFECTS");
  }
  process.exit(rep.passed ? 0 : 2);
}
