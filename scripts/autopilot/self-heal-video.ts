#!/usr/bin/env tsx
// v39 Autonomous Multi-Pass Video & Story Self-Healer ("Tự Sửa Sạn & Tự Sửa Lỗi Video")
// Zero Antigravity quota, 100% 0-VND, deterministic & audit-logged to state/self-heal-log.json.
//
// Capabilities:
//   1. Story Auto-Healer (up to 3 repair passes):
//      - Unicode NFC, burnCaptions=true, voice="Ngọc Huyền", rate="+0%", cleanMode=true
//      - English in-world labels/signs -> 100% Vietnamese
//      - Prop continuity: suitcase ("vali") stories auto-swap moneybag/bag -> briefcase
//      - Living crowds: auto-inject shot.crowd (18-24 varied) on marathon/race/market/crowd shots
//      - Running kinematics: auto-attach camera="tracking" + camShake="run" on sprint shots
//      - Framing variety: break 3+ consecutive duplicate camAngles
//      - Pre-twist tension: ensure >= 1 silenceDrop before twist finale
//      - World continuity: heal random orphan city teleports back to dominant cohesive world
//   2. 3D Asset & GLB Auto-Healer:
//      - Reads binary .glb Bulb node & auto-aligns streetlamp_*_glb glow orb to 0.000mm center
//   3. Post-Render MP4 Auto-Remaster (when passed an .mp4):
//      - Checks dims, fps, bitrate, BT.709 tv tags & Laplacian sharpness @ 540x960
//      - Automatically remasters via Lanczos + AMD CAS + optional 60fps minterpolate + aq-mode=3
//
// Usage:
//   npx tsx scripts/autopilot/self-heal-video.ts stories/<story>.json [--write] [--json]
//   npx tsx scripts/autopilot/self-heal-video.ts --heal-assets [--write]
//   npx tsx scripts/autopilot/self-heal-video.ts out/<slug>/<slug>-candidate.mp4 [--target-fps=60]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { StorySchema, type Story } from "../../src/schema";
import { auditCrowdPresence, auditWorldContinuity } from "../../src/events/storyQuality";
import { localizeInWorldTextToVietnamese } from "./zero-cost-agent";
import { ff, ffmpegPath } from "../qa/ff";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const HEAL_LOG_PATH = path.join(REPO_ROOT, "state", "self-heal-log.json");

export type HealAction = {
  pass: number;
  target: string;
  rule: string;
  detail: string;
};

export type HealReport = {
  kind: "story" | "assets" | "video";
  target: string;
  changed: boolean;
  actions: HealAction[];
};

const CROWD_RE = /(?:marathon|giải\s+chạy|đường\s+đua|cuộc\s+đua|đoàn\s+đua|đoàn\s+người|khán\s+giả|cổ\s+động(?:\s+viên)?|đám\s+đông|hàng\s+trăm\s+người|hàng\s+ngàn\s+người|sân\s+vận\s+động|reo\s+hò|hò\s+reo|vạch\s+đích|chợ\s+đông|dòng\s+người)/i;
const VALI_RE = /\b(va-?li|vali)\b/i;
const SPRINT_RE = /\b(bứt\s+tốc|lao\s+đi|phóng\s+như\s+tên|chạy\s+thục\s+mạng|rượt\s+đuổi|chạy\s+trốn)\b/i;
const TRAVEL_RE = /\b(tới|đến|đi\s+qua|bay\s+sang|lên\s+xe|chuyển\s+sang|rời\s+khỏi|xuống|vào\s+trong)\b/i;
const ANGLE_CYCLE = ["worm", "low", "ots", "high", "bird", "dutch", "eye"] as const;

export function appendHealLog(entry: {
  kind: string;
  target: string;
  ok: boolean;
  summary: string;
  actions?: HealAction[];
}) {
  try {
    fs.mkdirSync(path.dirname(HEAL_LOG_PATH), { recursive: true });
    let log: { entries: Array<Record<string, unknown>> } = { entries: [] };
    if (fs.existsSync(HEAL_LOG_PATH)) {
      log = JSON.parse(fs.readFileSync(HEAL_LOG_PATH, "utf8")) as { entries: Array<Record<string, unknown>> };
    }
    log.entries.push({ timestamp: new Date().toISOString(), ...entry });
    log.entries = log.entries.slice(-80);
    fs.writeFileSync(HEAL_LOG_PATH, JSON.stringify(log, null, 2) + "\n", "utf8");
  } catch {
    // non-fatal audit log write
  }
}

export function healStoryObject(input: Story): { story: Story; actions: HealAction[] } {
  const story = structuredClone(input);
  const actions: HealAction[] = [];
  const log = (pass: number, target: string, rule: string, detail: string) =>
    actions.push({ pass, target, rule, detail });

  const fullText = story.shots.map((s) => s.say).join(" ").normalize("NFC");
  const isValiStory = VALI_RE.test(fullText);

  for (let pass = 1; pass <= 3; pass++) {
    const before = actions.length;

    // Pass rule 1: Voice, cleanMode, captions & NFC hygiene
    if (story.burnCaptions !== true) {
      story.burnCaptions = true;
      log(pass, "story", "captions.burn", "enabled burnCaptions=true");
    }
    if (story.voice !== "Ngọc Huyền") {
      story.voice = "Ngọc Huyền";
      log(pass, "story", "voice.canonical", "reset voice to Ngọc Huyền 48kHz");
    }
    if (story.rate !== "+0%") {
      log(pass, "story", "voice.rate", `reset rate ${story.rate ?? "unset"} -> +0% (zero pitch/atempo artifacts)`);
      story.rate = "+0%";
    }
    if (story.cleanMode !== true) {
      story.cleanMode = true;
      log(pass, "story", "story.cleanMode", "enabled cleanMode=true");
    }

    // Dominant cohesive world for teleporting repair
    const locCounts = new Map<string, number>();
    for (const s of story.shots) {
      if (s.location) locCounts.set(s.location, (locCounts.get(s.location) ?? 0) + 1);
    }
    const dominantLoc = [...locCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

    let prevAngle = "";
    let sameAngleRun = 0;

    story.shots.forEach((shot, i) => {
      const nfcSay = shot.say.normalize("NFC");
      if (nfcSay !== shot.say) {
        shot.say = nfcSay;
        log(pass, `S${i}`, "text.nfc", "normalized shot.say to Unicode NFC");
      }

      // Localize any stray English prop/holding labels to 100% Vietnamese
      for (const a of shot.actors) {
        if (a.holdingLabel) {
          const vn = localizeInWorldTextToVietnamese(a.holdingLabel);
          if (vn !== a.holdingLabel) {
            log(pass, `S${i}:${a.id}`, "text.vi_label", `${a.holdingLabel} -> ${vn}`);
            a.holdingLabel = vn;
          }
        }
        // Prop identity continuity: "vali" story must never morph suitcase into brown moneybag/bag!
        if (isValiStory && (a.holding === "moneybag" || a.holding === "bag")) {
          log(pass, `S${i}:${a.id}`, "prop.continuity", `holding ${a.holding} -> briefcase`);
          a.holding = "briefcase";
        }
      }
      // Layer 11 Anti-Floating Umbrella Guard: replace detached umbrella_glow_3d prop with wrist-locked handheld umbrella
      const floatUmbrellaIdx = shot.props.findIndex((p) => p.type === "umbrella_glow_3d");
      if (floatUmbrellaIdx >= 0) {
        shot.props = shot.props.filter((p) => p.type !== "umbrella_glow_3d");
        const lead = shot.actors[0];
        if (lead && !lead.holding) lead.holding = "umbrella";
        log(pass, `S${i}`, "prop.no_floating_umbrella", "replaced detached umbrella_glow_3d with handheld umbrella");
      }
      for (const p of shot.props) {
        if (p.label) {
          const vn = localizeInWorldTextToVietnamese(p.label);
          if (vn !== p.label) {
            log(pass, `S${i}:${p.id ?? p.type}`, "text.vi_sign", `${p.label} -> ${vn}`);
            p.label = vn;
          }
        }
        if (isValiStory && (p.type === "moneybag" || p.type === "bag")) {
          log(pass, `S${i}:${p.id ?? p.type}`, "prop.continuity", `prop ${p.type} -> briefcase_3d`);
          p.type = "briefcase_3d";
        }
      }
      for (const b of shot.beats ?? []) {
        if (isValiStory && (b.holding === "moneybag" || b.holding === "bag")) {
          log(pass, `S${i}@${b.at}`, "prop.continuity", `beat holding ${b.holding} -> briefcase`);
          b.holding = "briefcase";
        }
      }

      // Zero running-in-place repair (matches Layer 1 auditCinemaAndMotion >= 1.2m real ground displacement)
      for (let ai = 0; ai < shot.actors.length; ai++) {
        const a = shot.actors[ai];
        const hasRunBeat = (shot.beats ?? []).some(
          (b) => (b.actor ?? shot.actors[0]?.id) === a.id && (b.pose === "run" || b.pose === "sprintRace"),
        );
        if (a.pose !== "run" && a.pose !== "sprintRace" && !hasRunBeat) continue;
        let travelM = 0;
        if (typeof a.moveTo === "number") travelM = Math.max(travelM, Math.abs(a.moveTo - a.x) * 4.2);
        if (a.moves && a.moves.length >= 2) {
          let px = a.x, pz = a.z, acc = 0;
          for (const m of a.moves) {
            const nx = m.x ?? px, nz = m.z ?? pz;
            acc += Math.hypot((nx - px) * 4.2, (nz - pz) * 3.0);
            px = nx; pz = nz;
          }
          travelM = Math.max(travelM, acc);
        }
        if (a.enter === "left" || a.enter === "right" || a.exit === "left" || a.exit === "right") {
          travelM = Math.max(travelM, 3.2);
        }
        if (travelM < 1.2) {
          const startX = shot.actors.length >= 2 ? (ai === 0 ? 0.14 : 0.44) : 0.16;
          const endX = shot.actors.length >= 2 ? (ai === 0 ? 0.56 : 0.86) : 0.84;
          a.x = startX;
          a.moveTo = endX;
          a.facing = "right";
          if (shot.camera !== "tracking") shot.camera = "tracking";
          log(pass, `S${i}:${a.id}`, "motion.real_run", `added real sprint travel ${startX} -> ${endX} (${((endX - startX) * 4.2).toFixed(2)}m) + tracking camera`);
        }
      }

      // Living crowd auto-injection on race/marathon/crowd/market scenes
      const isMarathonLoc = shot.location === "open_world_marathon_city";
      if (!shot.crowd && (CROWD_RE.test(shot.say) || (isMarathonLoc && shot.actors.some((a) => a.pose === "sprintRace" || a.pose === "run")))) {
        const hasRunners = shot.actors.some((a) => a.pose === "sprintRace" || a.pose === "run");
        shot.crowd = hasRunners
          ? { kind: "runners", count: 22, area: "both", speed: 4.5, spreadX: 26 }
          : { kind: "spectators", count: 18, area: "sidelines", spreadX: 20 };
        log(pass, `S${i}`, "crowd.inject", `injected ${shot.crowd.count} ${shot.crowd.kind}`);
      }

      // Dynamic tracking dolly on sprint scenes (zero running-in-place!)
      const hasSprint = shot.actors.some((a) => a.pose === "sprintRace" || (a.pose === "run" && a.moveTo !== undefined));
      if (hasSprint && SPRINT_RE.test(shot.say) && shot.camera !== "tracking") {
        log(pass, `S${i}`, "camera.tracking", `camera ${shot.camera ?? "default"} -> tracking`);
        shot.camera = "tracking";
        if (!shot.camShake) shot.camShake = "run";
      }

      // Break 3+ consecutive identical camera angles for Ricks Clips visual rhythm
      const curAngle = shot.camAngle ?? "eye";
      if (curAngle === prevAngle) {
        sameAngleRun++;
        if (sameAngleRun >= 2) {
          const next = ANGLE_CYCLE[(i + pass) % ANGLE_CYCLE.length];
          const picked = next === curAngle ? ANGLE_CYCLE[(i + pass + 1) % ANGLE_CYCLE.length] : next;
          log(pass, `S${i}`, "camera.angle_variety", `broken 3x ${curAngle} streak -> ${picked}`);
          shot.camAngle = picked;
          sameAngleRun = 0;
        }
      } else {
        sameAngleRun = 0;
      }
      prevAngle = shot.camAngle ?? "eye";

      // World continuity: catch orphan 1-shot random teleporting inside a single-world story
      if (
        dominantLoc &&
        (locCounts.get(dominantLoc) ?? 0) >= Math.ceil(story.shots.length * 0.65) &&
        shot.location &&
        shot.location !== dominantLoc &&
        (locCounts.get(shot.location) ?? 0) === 1 &&
        !TRAVEL_RE.test(shot.say)
      ) {
        log(pass, `S${i}`, "world.continuity", `healed orphan teleport ${shot.location} -> ${dominantLoc}`);
        shot.location = dominantLoc;
      }
    });

    // Guarantee Layer 1 auditCrowdPresence passes (e.g. marathon story with run pose in non-marathon location)
    const crowdIssues = auditCrowdPresence(story);
    for (const ci of crowdIssues) {
      const m = /^Shot (\d+):/.exec(ci.message);
      const idx = m ? Number(m[1]) : -1;
      const sh = idx >= 0 ? story.shots[idx] : undefined;
      if (sh && (!sh.crowd || sh.crowd.count < 8)) {
        const hasRunners = sh.actors.some((a) => a.pose === "sprintRace" || a.pose === "run");
        sh.crowd = hasRunners
          ? { kind: "runners", count: 22, area: "both", speed: 4.5, spreadX: 26 }
          : { kind: "spectators", count: 18, area: "sidelines", spreadX: 20 };
        log(pass, `S${idx}`, "crowd.audit_repair", `repaired missing crowd (${sh.crowd.count} ${sh.crowd.kind})`);
      }
    }

    // Guarantee Layer 1 auditWorldContinuity passes (heals multi-shot incompatible region jumps without travel narration)
    if (dominantLoc && auditWorldContinuity(story).length > 0) {
      story.shots.forEach((sh, idx) => {
        if (sh.location && sh.location !== dominantLoc) {
          log(pass, `S${idx}`, "world.continuity_unify", `unified distant teleport ${sh.location} -> ${dominantLoc}`);
          sh.location = dominantLoc;
        }
      });
    }

    // Ensure cinematic angle variety (>= 4 distinct, >= 3 dramatic) matching Layer 1 storyQuality gate
    if (story.shots.length >= 6) {
      const distinct = () =>
        new Set(
          story.shots
            .map((s) => s.camAngle)
            .filter((ang): ang is NonNullable<typeof ang> => Boolean(ang && ang !== "auto")),
        );
      let dSet = distinct();
      let dramatic = [...dSet].filter((a) => a !== "eye");
      let cursor = 0;
      const targets = ["high", "ots", "low", "bird", "worm", "dutch"] as const;
      while ((dSet.size < 4 || dramatic.length < 3) && cursor < story.shots.length) {
        const idx = 1 + ((cursor * 2) % (story.shots.length - 1));
        const pick = targets.find((t) => !dSet.has(t)) ?? ANGLE_CYCLE[cursor % ANGLE_CYCLE.length];
        if (story.shots[idx].camAngle !== pick) {
          log(pass, `S${idx}`, "camera.angle_diversity", `${story.shots[idx].camAngle ?? "auto"} -> ${pick}`);
          story.shots[idx].camAngle = pick;
          dSet = distinct();
          dramatic = [...dSet].filter((a) => a !== "eye");
        }
        cursor++;
      }
    }

    // Ensure intentional pre-twist silenceDrop exists (required by Audio v6 QA gate!)
    if (story.shots.length >= 6 && !story.shots.some((s) => s.silenceDrop === true)) {
      const twistIdx = Math.max(2, story.shots.length - 3);
      story.shots[twistIdx].silenceDrop = true;
      log(pass, `S${twistIdx}`, "audio.silenceDrop", "enabled pre-twist silenceDrop=true");
    }

    if (actions.length === before) break; // converged cleanly!
  }

  return { story: StorySchema.parse(story), actions };
}

function readNormalizedGlbBulb(glbPath: string): [number, number, number] | null {
  if (!fs.existsSync(glbPath)) return null;
  const buf = fs.readFileSync(glbPath);
  if (buf.length < 24 || buf.toString("ascii", 0, 4) !== "glTF") return null;
  const len = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString("utf8", 20, 20 + len)) as {
    nodes?: Array<{ name?: string; mesh?: number; translation?: [number, number, number] }>;
    meshes?: Array<{ primitives?: Array<{ attributes?: { POSITION?: number } }> }>;
    accessors?: Array<{ min?: [number, number, number]; max?: [number, number, number] }>;
  };
  const mins: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxs: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let bulb: [number, number, number] | null = null;
  for (const n of gltf.nodes ?? []) {
    if (n.mesh === undefined) continue;
    const idx = gltf.meshes?.[n.mesh]?.primitives?.[0]?.attributes?.POSITION;
    const acc = idx !== undefined ? gltf.accessors?.[idx] : undefined;
    if (!acc?.min || !acc?.max) continue;
    const t = n.translation ?? [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      mins[k] = Math.min(mins[k], acc.min[k] + t[k]);
      maxs[k] = Math.max(maxs[k], acc.max[k] + t[k]);
    }
    if ((n.name ?? "").toLowerCase().includes("bulb")) {
      bulb = [(acc.min[0] + acc.max[0]) / 2 + t[0], (acc.min[1] + acc.max[1]) / 2 + t[1], (acc.min[2] + acc.max[2]) / 2 + t[2]];
    }
  }
  if (!bulb) return null;
  return [
    Number((bulb[0] - (mins[0] + maxs[0]) / 2).toFixed(3)),
    Number((bulb[1] - mins[1]).toFixed(3)),
    Number((bulb[2] - (mins[2] + maxs[2]) / 2).toFixed(3)),
  ];
}

export function healObjectsGlbBulbs(objectsPath = path.join(REPO_ROOT, "locations", "_objects.json"), write = false): HealReport {
  const actions: HealAction[] = [];
  const raw = JSON.parse(fs.readFileSync(objectsPath, "utf8")) as Record<
    string,
    { parts?: Array<Record<string, unknown>> }
  >;
  for (const [key, def] of Object.entries(raw)) {
    const parts = def.parts ?? [];
    const gltfPart = parts.find((p) => typeof p.gltf === "string");
    if (!gltfPart) continue;
    const glbPath = path.join(REPO_ROOT, "public", String(gltfPart.gltf));
    const bulbCenter = readNormalizedGlbBulb(glbPath);
    if (!bulbCenter) continue;
    const existingBall = parts.find((p) => typeof p.ball === "number" && p.glow === true);
    const radius = 0.14;
    const wantAt: [number, number, number] = [
      bulbCenter[0],
      Number((bulbCenter[1] - radius).toFixed(3)),
      bulbCenter[2],
    ];
    if (!existingBall) {
      parts.push({ ball: radius, at: wantAt, color: "#fff2b2", glow: true });
      actions.push({ pass: 1, target: key, rule: "glb.bulb_add", detail: `added glow ball at ${JSON.stringify(wantAt)}` });
    } else {
      const at = (existingBall.at as [number, number, number] | undefined) ?? [0, 0, 0];
      const r = Number(existingBall.ball);
      const dist = Math.hypot(at[0] - bulbCenter[0], at[1] + r - bulbCenter[1], at[2] - bulbCenter[2]);
      if (dist > 0.08) {
        existingBall.ball = radius;
        existingBall.at = wantAt;
        actions.push({
          pass: 1,
          target: key,
          rule: "glb.bulb_align",
          detail: `aligned glow ball (was off by ${dist.toFixed(3)}m) -> ${JSON.stringify(wantAt)}`,
        });
      }
    }
  }
  if (actions.length > 0 && write) {
    fs.writeFileSync(objectsPath, JSON.stringify(raw, null, 2) + "\n", "utf8");
  }
  return { kind: "assets", target: objectsPath, changed: actions.length > 0, actions };
}

function measureMp4SharpnessAndSpecs(mp4Path: string): {
  width: number;
  height: number;
  fps: number;
  bitrateMbps: number;
  colorSpace: string;
  colorRange: string;
  sharpness: number;
} {
  const py = `
import json, subprocess, sys
import numpy as np
mp4, ffmpeg = sys.argv[1], sys.argv[2]
ffprobe = ffmpeg.replace("ffmpeg", "ffprobe") if "ffmpeg" in ffmpeg else "ffprobe"
pr = json.loads(subprocess.check_output([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,bit_rate,color_space,color_range", "-of", "json", mp4]).decode())
st = (pr.get("streams") or [{}])[0]
rf = str(st.get("r_frame_rate") or "0")
fps = float(rf.split("/")[0]) / max(1.0, float(rf.split("/")[1])) if "/" in rf else float(rf or 0)
raw = subprocess.check_output([ffmpeg, "-v", "error", "-i", mp4, "-vf", "fps=1,scale=540:960,format=gray", "-f", "rawvideo", "-"])
F = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 960, 540).astype(np.float32)
sh = [float((-4.0*im[1:-1,1:-1]+im[:-2,1:-1]+im[2:,1:-1]+im[1:-1,:-2]+im[1:-1,2:]).var()) for im in F[:10]]
print(json.dumps({
  "width": int(st.get("width") or 0),
  "height": int(st.get("height") or 0),
  "fps": round(fps, 2),
  "bitrateMbps": round(float(st.get("bit_rate") or 0)/1e6, 2),
  "colorSpace": str(st.get("color_space") or ""),
  "colorRange": str(st.get("color_range") or ""),
  "sharpness": round(float(np.mean(sh)) if sh else 0.0, 1),
}))
`;
  const out = execFileSync("python3", ["-c", py, mp4Path, ffmpegPath()], { encoding: "utf8", timeout: 90_000 }).trim();
  return JSON.parse(out.split("\n").pop()!) as ReturnType<typeof measureMp4SharpnessAndSpecs>;
}

export async function remasterVideoIfFlawed(mp4Path: string, opts?: { targetFps?: 30 | 60; write?: boolean }): Promise<HealReport> {
  const abs = path.resolve(mp4Path);
  const actions: HealAction[] = [];
  const before = measureMp4SharpnessAndSpecs(abs);
  const wantFps = opts?.targetFps ?? 60;
  const needsDims = before.width !== 1080 || before.height !== 1920;
  const needsColor = before.colorSpace !== "bt709" || before.colorRange !== "tv";
  const needsSharp = before.sharpness < 180;
  const needsFps = wantFps === 60 && before.fps < 55;
  const needsBitrate = before.bitrateMbps > 0 && before.bitrateMbps < (wantFps === 60 ? 6.0 : 4.0);

  if (!needsDims && !needsColor && !needsSharp && !needsFps && !needsBitrate) {
    return { kind: "video", target: abs, changed: false, actions };
  }
  const reasons = [
    needsDims && `dims=${before.width}x${before.height}`,
    needsColor && `color=${before.colorSpace}/${before.colorRange}`,
    needsSharp && `sharp=${before.sharpness}`,
    needsFps && `fps=${before.fps}`,
    needsBitrate && `bitrate=${before.bitrateMbps}Mbps`,
  ].filter(Boolean) as string[];
  actions.push({ pass: 1, target: path.basename(abs), rule: "video.remaster_needed", detail: reasons.join(", ") });

  if (!opts?.write) {
    return { kind: "video", target: abs, changed: false, actions };
  }

  const tmpOut = abs.replace(/\.mp4$/i, ".healed.tmp.mp4");
  // v50 fix: clean frame-exact fps=60 avoids optical-flow ghosting on 2D cartoon pose snaps & captions!
  const fpsFilter = needsFps ? `fps=60,` : "";
  const vf = `${fpsFilter}scale=1080:1920:flags=lanczos+accurate_rnd+full_chroma_int:out_range=tv:out_color_matrix=bt709,cas=0.40,format=yuv420p`;
  await ff([
    "-y", "-v", "error", "-i", abs,
    "-vf", vf,
    "-fps_mode", "cfr", "-r", String(wantFps),
    "-c:v", "libx264", "-preset", "slow", "-crf", wantFps === 60 ? "15" : "14",
    "-tune", "animation",
    "-x264-params", `ref=4:bframes=2:keyint=${wantFps}:min-keyint=${wantFps}:scenecut=0:aq-mode=3:aq-strength=0.9:deblock=-1,-1`,
    "-maxrate", wantFps === 60 ? "28M" : "22M", "-bufsize", wantFps === 60 ? "56M" : "44M",
    "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-c:a", "copy", "-movflags", "+faststart", "-f", "mp4", tmpOut,
  ]);
  const after = measureMp4SharpnessAndSpecs(tmpOut);
  if (after.width === 1080 && after.height === 1920 && after.sharpness >= before.sharpness) {
    fs.renameSync(tmpOut, abs);
    actions.push({
      pass: 2,
      target: path.basename(abs),
      rule: "video.remaster_applied",
      detail: `sharp ${before.sharpness} -> ${after.sharpness}, fps ${before.fps} -> ${after.fps}, ${after.bitrateMbps}Mbps`,
    });
    return { kind: "video", target: abs, changed: true, actions };
  }
  fs.rmSync(tmpOut, { force: true });
  actions.push({ pass: 2, target: path.basename(abs), rule: "video.remaster_rejected", detail: `kept original (after sharp=${after.sharpness} < before=${before.sharpness})` });
  return { kind: "video", target: abs, changed: false, actions };
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const jsonMode = args.includes("--json");
  const targetFps = args.includes("--target-fps=30") ? 30 : 60;

  let rep: HealReport;
  if (args.includes("--heal-assets")) {
    rep = healObjectsGlbBulbs(undefined, write);
  } else {
    const target = args.find((a) => !a.startsWith("--"));
    if (!target) {
      console.error("usage: npx tsx scripts/autopilot/self-heal-video.ts <story.json|video.mp4|--heal-assets> [--write] [--json]");
      process.exit(1);
    }
    const abs = path.isAbsolute(target) ? target : path.join(REPO_ROOT, target);
    if (abs.endsWith(".mp4")) {
      rep = await remasterVideoIfFlawed(abs, { targetFps, write });
    } else {
      const parsed = StorySchema.parse(JSON.parse(fs.readFileSync(abs, "utf8")));
      const { story, actions } = healStoryObject(parsed);
      if (actions.length > 0 && write) {
        fs.writeFileSync(abs, JSON.stringify(story, null, 2) + "\n", "utf8");
      }
      rep = { kind: "story", target: abs, changed: actions.length > 0 && write, actions };
    }
  }

  appendHealLog({
    kind: rep.kind,
    target: path.relative(REPO_ROOT, rep.target),
    ok: true,
    summary: `${rep.actions.length} actions (changed=${rep.changed})`,
    actions: rep.actions.slice(0, 20),
  });

  if (jsonMode) {
    console.log(JSON.stringify(rep, null, 2));
  } else {
    console.log(`\n🩹 SELF-HEAL VIDEO [${rep.kind}]: ${path.relative(REPO_ROOT, rep.target)} -> ${rep.actions.length} actions (written=${rep.changed})`);
    for (const a of rep.actions) {
      console.log(`  [P${a.pass}] ${a.target} :: ${a.rule} -> ${a.detail}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ SELF-HEAL ERROR:", err);
    process.exit(1);
  });
}
