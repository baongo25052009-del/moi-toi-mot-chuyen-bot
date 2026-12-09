#!/usr/bin/env tsx
// Beanmen v16 — 0-VND Autonomous YouTube Shorts Agent (GitHub Actions + Local Ready)
// Runs completely free ($0/month):
//   1. Generates a brand-new 9:16 Horror / Sci-Fi / What-If v16 Story JSON via FREE LLM APIs
//      (Google Gemini Free Tier `GEMINI_API_KEY` or Groq Free Tier `GROQ_API_KEY`) with up to 4
//      automatic self-repair rounds against Schema, Story Doctor (--zero-dumb), Sound Guard,
//      Timeline Word-Clock Sync, and Preflight Floor Gates,
//      OR falls back cleanly to sentence-intact non-crush episodes from `script-bank-100.ts`.
//   2. Audits story in-process (Schema + Cast/Location/Prop + Timeline + Zero-Dumb + Sound Guard + Preflight).
//   3. Renders HD 720x1280 MP4 + -14.0 LUFS master audio + separate Vietnamese .srt via chunk-render.ts.
//   4. Runs strict quality-gate.ts (fails closed if frozen/blurry/low-motion/bad-loudness).
//   5. Generates a crisp 1280x720 thumbnail from the rendered video (saved to Artifacts + tries thumbnails.set).
//   6. Resolves live channel playlists (auto-healing state/playlists.json) and auto-schedules to
//      Vietnam Golden Hours (GMT+7):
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
import { z } from "zod";
import { StorySchema, type AmbienceCue, type Shot, type Story, type Timeline } from "../../src/schema";
import {
  CAM_ANGLES,
  CAM_SHAKES,
  CAMERA_MOVES,
  COLOR_GRADES,
  EXPRESSIONS,
  FRAMINGS,
  FX,
  LENS_PRESETS,
  LIGHT_PRESETS,
  MUSIC,
  POSES,
  PROPS,
  SFX,
  TRANSITIONS,
} from "../../src/catalog";
import { ACTION_DIRECTIONS, ACTION_VERBS } from "../../src/events/schema";
import { buildTimeline, tokenize } from "../../src/timeline";
import { sceneryOf } from "../../src/location3d/bounds";
import { auditTimelineEvents } from "../../src/events/validator";
import { loadLibrary } from "../location-lib";
import { ALL_100_EPISODES, episodeToStory, type ScriptEpisode } from "../script-bank-100";
import { slugOf, type Prepared } from "../prepare";
import { runZeroDumbChecks } from "../story-doctor";
import { preflight } from "../qa/preflight";
import { evaluate, verdict } from "../qa/gates";
import { ffmpegPath } from "../qa/ff";
import {
  auditStoryAudio,
  LATE_NIGHT_STORY_RE,
  NIGHT_MOODY_BLACKLIST_SFX,
  NIGHT_MOODY_TRAP_FX,
} from "./sound-and-publish-gate";
import { DEFAULT_CONFIG } from "./types";
import { readJsonSafe, writeJsonAtomic } from "./lock-and-disk";
import { makeVnSlot, toVnParts } from "./vn-schedule";
import { consumeQuota, getAccessToken } from "./youtube-publish";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE_DIR = path.join(REPO_ROOT, "state");
const HISTORY_PATH = path.join(STATE_DIR, "published-history.json");
const PLAYLISTS_PATH = path.join(STATE_DIR, "playlists.json");

export type Genre = "horror" | "scifi" | "whatif";

export type HistoryEntry = {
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

export type PublishedHistory = {
  entries: HistoryEntry[];
};

const CRUSH_BLOCK_RE = /(crush|tình yêu|tỏ tình|người yêu|hẹn hò|đám cưới|hôn nhau|bạn gái|bạn trai|trà sữa.*nữ)/i;
const GENRE_ROTATION: Genre[] = ["horror", "scifi", "whatif"];

export const ALLOWED_LOCATIONS = [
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
] as const;

export const ALLOWED_PROPS = [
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
  "phone",
  "coffee_table",
  "glass_pedestal_3d",
] as const;

const PROMPT_DYNAMIC_CAMERAS = [
  "pushIn",
  "pullOut",
  "panLeft",
  "panRight",
  "arcLeft",
  "arcRight",
  "craneUp",
  "craneDown",
  "dollyZoom",
  "crashZoom",
  "orbit",
  "tracking",
  "flyThrough",
] as const;

const PROMPT_SAFE_TRANSITIONS = ["cut", "flash", "whipLeft", "whipRight", "whipUp", "wipePass", "matchCut"] as const;
const PROMPT_SAFE_SFX = SFX.filter((s) => !NIGHT_MOODY_BLACKLIST_SFX.has(s));
const PROMPT_SAFE_FX = FX.filter(
  (f) => !NIGHT_MOODY_TRAP_FX.has(f) && !NIGHT_MOODY_BLACKLIST_SFX.has(f) && !["hearts", "magicCircle", "portalSwirl"].includes(f),
);
const PROMPT_EVENT_ACTIONS = [
  "pickUp",
  "pressButton",
  "openDoor",
  "closeDoor",
  "handOver",
  "pullCollar",
  "aimCamera",
  "walk",
  "liftToEye",
  "drop",
] as const;

const VALID_POSES = new Set<string>(POSES);
const VALID_EXPRESSIONS = new Set<string>(EXPRESSIONS);
const VALID_SFX = new Set<string>(SFX);
const VALID_FX = new Set<string>(FX);
const VALID_CAMERAS = new Set<string>(CAMERA_MOVES);
const VALID_CAM_ANGLES = new Set<string>(CAM_ANGLES);
const VALID_CAM_SHAKES = new Set<string>(CAM_SHAKES);
const VALID_LENSES = new Set<string>(LENS_PRESETS);
const VALID_LIGHTS = new Set<string>(LIGHT_PRESETS);
const VALID_GRADES = new Set<string>(COLOR_GRADES);
const VALID_FRAMINGS = new Set<string>(FRAMINGS);
const VALID_TRANSITIONS = new Set<string>(TRANSITIONS);
const VALID_MUSIC = new Set<string>(MUSIC);
const VALID_PROPS_2D = new Set<string>(PROPS);
const VALID_ACTIONS = new Set<string>(ACTION_VERBS);
const VALID_DIRECTIONS = new Set<string>(ACTION_DIRECTIONS);
const VALID_LOCATIONS_SET = new Set<string>(ALLOWED_LOCATIONS);
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const DEFAULT_CAST_COLORS = ["#3b82f6", "#e2e8f0", "#111827", "#ef4444"];

const STORY_ALLOWED_KEYS = new Set([
  "title", "format", "voice", "rate", "music", "noTransitionSfx", "loopBack", "cleanMode", "cast", "shots",
]);
const CHAR_ALLOWED_KEYS = new Set([
  "name", "color", "outfit", "hair", "hairColor", "hat", "hatColor", "skin",
  "tie", "bowtie", "badge", "mustache", "beard", "glasses", "build", "lashes",
]);
const SHOT_ALLOWED_KEYS = new Set([
  "say", "bg", "location", "time", "light", "grade", "tint", "wall",
  "actors", "props", "framing", "focus", "setups", "camera",
  "camAngle", "lens", "camFov", "camRoll", "camSpeed", "camStart", "camDuration", "camEase", "camOffset", "camShake",
  "transitionFrames", "fx", "beats", "sfx", "transition", "quote", "worldFx", "events", "gravityMode", "narrativeMode",
]);
const ACTOR_ALLOWED_KEYS = new Set([
  "id", "x", "z", "pose", "expression", "facing", "holding", "holdingLabel",
  "talking", "enter", "exit", "moveTo", "moveDelay", "scale", "seated", "lift",
  "flip", "rotate", "float", "gravityMode", "rideProp", "moves",
]);
const PROP_ALLOWED_KEYS = new Set([
  "id", "type", "x", "z", "y", "initialState", "anchored", "openAt", "phase",
  "scale", "rotate", "tiltX", "tiltZ", "showAt", "hideAt", "color", "label",
  "glow", "glint", "wallMount", "enter", "float", "count", "moves",
]);
const BEAT_ALLOWED_KEYS = new Set([
  "at", "actor", "pose", "expression", "fx", "sfx", "zoom", "roll", "fov", "shake",
  "rackFocus", "focus", "holding", "dropHolding", "aim",
]);
const EVENT_ALLOWED_KEYS = new Set([
  "id", "actor", "action", "target", "triggerTarget", "triggerState", "direction",
  "distance", "targetX", "targetZ", "targetY", "hand", "beforeState", "afterState",
  "at", "contactAt", "endAt", "prepareSec", "resultSec", "gravity", "sfx", "impactSfx", "recoil",
]);

type LoadedLibrary = ReturnType<typeof loadLibrary>;
let cachedLibrary: LoadedLibrary | null = null;
function getLibrary(): LoadedLibrary {
  if (!cachedLibrary) cachedLibrary = loadLibrary();
  return cachedLibrary;
}

const normWord = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9']/g, "");

function loadHistory(): PublishedHistory {
  return readJsonSafe<PublishedHistory>(HISTORY_PATH) ?? { entries: [] };
}

function saveHistory(h: PublishedHistory): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  writeJsonAtomic(HISTORY_PATH, h);
}

export function pickNextGenre(argGenre: string | undefined, history: PublishedHistory): Genre {
  if (argGenre === "horror" || argGenre === "scifi" || argGenre === "whatif") return argGenre;
  const uploadedCount = history.entries.filter((e) => Boolean(e.videoId)).length;
  const count = uploadedCount > 0 ? uploadedCount : history.entries.length;
  return GENRE_ROTATION[count % GENRE_ROTATION.length];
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
export function pickSmartPeakSlotVN(
  genre: Genre,
  history: PublishedHistory,
  slotOverride = "auto",
  now: Date = new Date(),
  minLeadHours = 2,
): { vnIso: string; utcIso: string; labelVN: string; dateKey: string; reason: string } {
  const minUtcMs = now.getTime() + minLeadHours * 3600 * 1000;
  // Only dates with an actual uploaded videoId reserve a slot (skip-upload runs don't block real schedules)
  const takenDates = new Set(
    history.entries
      .filter((e) => Boolean(e.videoId && e.scheduledAtVN))
      .map((e) => e.scheduledAtVN!.slice(0, 10)),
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

function pickKeys(obj: Record<string, unknown>, allowed: Set<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowed.has(k) && v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

function mapAlias(val: unknown, valid: Set<string>, aliases: Record<string, string>, fallback?: string): string | undefined {
  if (typeof val !== "string") return fallback;
  const trimmed = val.trim();
  if (valid.has(trimmed)) return trimmed;
  const mapped = aliases[trimmed] ?? aliases[trimmed.toLowerCase()];
  if (mapped && valid.has(mapped)) return mapped;
  return fallback;
}

const CAMERA_ALIASES: Record<string, string> = {
  pullback: "pullOut",
  pullBack: "pullOut",
  pull_out: "pullOut",
  pull_back: "pullOut",
  zoomin: "pushIn",
  zoomIn: "pushIn",
  zoomout: "pullOut",
  zoomOut: "pullOut",
  push_in: "pushIn",
  pan_left: "panLeft",
  pan_right: "panRight",
  arc_left: "arcLeft",
  arc_right: "arcRight",
  dolly_zoom: "dollyZoom",
  crash_zoom: "crashZoom",
  fly_through: "flyThrough",
  crane_up: "craneUp",
  crane_down: "craneDown",
  static: "pushIn",
  locked: "pushIn",
  drift: "pushIn",
};

const POSE_ALIASES: Record<string, string> = {
  idle: "stand",
  standing: "stand",
  walking: "walk",
  running: "run",
  pointing: "point",
  talking: "talk",
  speaking: "talk",
  scared: "shiver",
  terrified: "shiver",
  shocked: "shockJump",
  surprised: "shockJump",
  crouching: "crouchPick",
  crouch: "crouchPick",
  kneel: "crouchPick",
  looking: "inspect",
  look: "inspect",
  examine: "examineFloor",
  pushing: "push",
  press: "pressButton",
  open: "openDoor",
  grab: "grabCollar",
  hand: "handOver",
  receiveitem: "receiveItem",
};

const EXPR_ALIASES: Record<string, string> = {
  calm: "neutral",
  serious: "determined",
  focused: "determined",
  fear: "scared",
  afraid: "scared",
  frightened: "scared",
  panic: "terrified",
  horrified: "terrified",
  shock: "shocked",
  surprise: "surprised",
  anger: "angry",
  mad: "angry",
  smile: "happy",
  smiling: "happy",
  nervous: "worried",
  anxious: "worried",
  tense: "worried",
  evil: "possessed",
  creepy: "possessed",
  sinister: "possessed",
  confused: "suspicious",
  curious: "surprised",
};

const SFX_ALIASES: Record<string, string> = {
  footstep: "footsteps",
  steps: "footsteps",
  scream: "gasp",
  slam: "door",
  door_slam: "door",
  doorSlam: "door",
  static: "buzz",
  glitch: "buzz",
  electricity: "buzz",
  electric: "buzz",
  clang: "metal",
  clank: "metal",
  heartbeat_fast: "heartbeat",
  thump: "thud",
  creaking: "creak",
  whisper: "wind",
  siren: "alarm",
  alert: "alarm",
  beep_alarm: "alarm",
};

const PROP_TYPE_ALIASES: Record<string, string> = {
  phone_prop: "phone",
  smartphone: "phone",
  glass_table: "coffee_table",
  flashlight: "flashlight_prop",
  torch: "flashlight_prop",
  key: "key_3d",
  card: "invitation_card_3d",
  invitation: "invitation_card_3d",
  button: "mystery_button_3d",
  red_button: "mystery_button_3d",
  camera: "security_cam_3d",
  security_camera: "security_cam_3d",
  speaker: "speaker_3d",
  monitor: "monitor_wall_3d",
  screen: "monitor_wall_3d",
  cable: "cable_run_3d",
  cables: "cable_run_3d",
  blast_door: "blast_door_3d",
  steel_door: "blast_door_3d",
  briefcase: "briefcase_3d",
};

const HOLDING_ALIASES: Record<string, string> = {
  phone_prop: "phone",
  key_3d: "key",
  invitation_card_3d: "card",
  envelope_3d: "letter",
  briefcase_3d: "bag",
  flashlight: "flashlight_prop",
};

const STATE_ALIASES: Record<string, string> = {
  unlocked: "open",
  active: "on",
  inactive: "off",
  shut: "closed",
  pushed: "pressed",
};

const SAFE_MOODY_SFX_REPLACEMENT: Record<string, string> = {
  ding: "click",
  pop: "click",
  blip: "click",
  chime: "suspense",
  shimmer: "suspense",
  sparkle: "suspense",
  magic: "sub",
  zap: "buzz",
  success: "click",
  fail: "sub",
  boing: "thud",
  squeak: "creak",
  slide: "rustle",
};

/**
 * Normalizes harmless LLM formatting quirks (e.g. cast-as-array, "pullBack"->"pullOut",
 * "footstep"->"footsteps", "idle"->"stand", unknown extra fields) BEFORE strict StorySchema validation.
 */
export function normalizeRawAiStory(raw: unknown, genre?: Genre): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("LLM output must be a JSON object");
  }
  const src = raw as Record<string, unknown>;
  const out = pickKeys(src, STORY_ALLOWED_KEYS);

  // Normalize cast: convert array [{id, name, color...}] -> Record<id, Character>
  const castOut: Record<string, Record<string, unknown>> = {};
  const rawCast = src.cast;
  const castEntries: Array<[string, Record<string, unknown>]> = Array.isArray(rawCast)
    ? rawCast
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item, idx) => [String(item.id ?? item.key ?? `char${idx + 1}`).trim() || `char${idx + 1}`, item])
    : rawCast && typeof rawCast === "object"
      ? Object.entries(rawCast as Record<string, unknown>).filter(
          (e): e is [string, Record<string, unknown>] => Boolean(e[1] && typeof e[1] === "object"),
        )
      : [];

  castEntries.forEach(([id, charObj], idx) => {
    const cleanChar = pickKeys(charObj, CHAR_ALLOWED_KEYS);
    if (typeof cleanChar.color !== "string" || !HEX_COLOR_RE.test(cleanChar.color)) {
      cleanChar.color = DEFAULT_CAST_COLORS[idx % DEFAULT_CAST_COLORS.length];
    }
    for (const colorKey of ["hairColor", "hatColor", "skin", "tie", "bowtie"]) {
      if (cleanChar[colorKey] !== undefined && (typeof cleanChar[colorKey] !== "string" || !HEX_COLOR_RE.test(cleanChar[colorKey] as string))) {
        delete cleanChar[colorKey];
      }
    }
    castOut[id] = cleanChar;
  });
  out.cast = castOut;

  // Determine whether this story is late-night/moody so we sanitize banned cartoon SFX/FX cleanly
  const rawShots = Array.isArray(src.shots) ? src.shots : [];
  const allText = `${String(src.title ?? "")} ${rawShots.map((s) => (s && typeof s === "object" ? String((s as Record<string, unknown>).say ?? "") : "")).join(" ")}`;
  const musicRaw = mapAlias(src.music, VALID_MUSIC, { thriller: "tense", suspense: "mystery", horror: "mystery", dark: "mystery" }, genre === "horror" ? "mystery" : "tense")!;
  out.music = musicRaw;
  const isMoody =
    genre === "horror" ||
    musicRaw === "mystery" ||
    musicRaw === "sad" ||
    musicRaw === "none" ||
    LATE_NIGHT_STORY_RE.test(allText) ||
    rawShots.some(
      (s) =>
        s &&
        typeof s === "object" &&
        ["horror_moon", "night", "noir_detective"].includes(String((s as Record<string, unknown>).light ?? "")),
    );

  const cleanSfxToken = (val: unknown): string | undefined => {
    const mapped = mapAlias(val, VALID_SFX, SFX_ALIASES);
    if (!mapped) return undefined;
    if (isMoody && NIGHT_MOODY_BLACKLIST_SFX.has(mapped)) {
      return SAFE_MOODY_SFX_REPLACEMENT[mapped];
    }
    return mapped;
  };

  const cleanFxToken = (val: unknown): string | undefined => {
    const mapped = mapAlias(val, VALID_FX, { fog: "fogCrawl", mist: "fogCrawl", vignette: "vignettePulse", redVignette: "bloodVignette", glint: "metallicGlint" });
    if (!mapped) return undefined;
    if (isMoody && NIGHT_MOODY_TRAP_FX.has(mapped)) return undefined;
    return mapped;
  };

  const lib = getLibrary();

  out.shots = rawShots
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .map((shot) => {
      const s = pickKeys(shot, SHOT_ALLOWED_KEYS);
      // Camera & crisp transitions (no dissolve/zoom blur, no static/locked low-motion!)
      const cam = mapAlias(s.camera, VALID_CAMERAS, CAMERA_ALIASES, "pushIn")!;
      s.camera = cam === "static" || cam === "locked" || cam === "drift" ? "pushIn" : cam;
      const tr = mapAlias(s.transition, VALID_TRANSITIONS, { fade: "cut", none: "cut", hardCut: "cut" }, "cut")!;
      s.transition = tr === "dissolve" || tr === "zoom" ? "cut" : tr;

      if (s.location !== undefined) {
        const loc = String(s.location).trim();
        if (!VALID_LOCATIONS_SET.has(loc) && !lib.locations.some((l) => l.name === loc)) {
          s.location = genre === "horror" ? "open_world_haunted_house" : "open_world_cyber_lab";
        }
      }
      if (s.light !== undefined) {
        s.light = mapAlias(s.light, VALID_LIGHTS, { dark: "horror_moon", neon: "cyberpunk", cold: "horror_moon" }, "dramatic");
      }
      if (s.grade !== undefined) {
        s.grade = mapAlias(s.grade, VALID_GRADES, { dark: "horror_cold", cold: "horror_cold", scifi: "teal_orange" }, "cinematic");
      }
      if (s.framing !== undefined) {
        s.framing = mapAlias(s.framing, VALID_FRAMINGS, { closeup: "close", mediumClose: "medium", long: "wide" }, "full");
      }
      if (s.camAngle !== undefined) {
        s.camAngle = mapAlias(s.camAngle, VALID_CAM_ANGLES, { eyeLevel: "eye", eye_level: "eye", lowAngle: "low", highAngle: "high" }, "eye");
      }
      if (s.lens !== undefined) {
        s.lens = mapAlias(s.lens, VALID_LENSES, { normal: "standard", tele: "telephoto" }, "standard");
      }
      if (s.camShake !== undefined) {
        s.camShake = mapAlias(s.camShake, VALID_CAM_SHAKES, { light: "subtle", heavy: "impact", medium: "handheld" }, "subtle");
      }
      if (s.tint !== undefined && (typeof s.tint !== "string" || !HEX_COLOR_RE.test(s.tint))) delete s.tint;
      if (s.wall !== undefined && (typeof s.wall !== "string" || !HEX_COLOR_RE.test(s.wall))) delete s.wall;

      // SFX & FX
      if (Array.isArray(s.sfx)) {
        const sayText = String(s.say ?? "");
        const sfxList = [...new Set(s.sfx.map(cleanSfxToken).filter((x): x is string => Boolean(x)))];
        if (/gõ cửa/i.test(sayText) && sfxList.includes("thud") && !sfxList.includes("knock")) {
          s.sfx = sfxList.map((x) => (x === "thud" ? "knock" : x));
        } else {
          s.sfx = sfxList;
        }
      }
      if (Array.isArray(s.fx)) {
        s.fx = [...new Set(s.fx.map(cleanFxToken).filter((x): x is string => Boolean(x)))];
      }

      // Actors
      if (Array.isArray(s.actors)) {
        s.actors = s.actors
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
          .map((aRaw) => {
            const a = pickKeys(aRaw, ACTOR_ALLOWED_KEYS);
            if (a.pose !== undefined) a.pose = mapAlias(a.pose, VALID_POSES, POSE_ALIASES, "stand");
            if (a.expression !== undefined) a.expression = mapAlias(a.expression, VALID_EXPRESSIONS, EXPR_ALIASES, "worried");
            if (a.facing !== undefined) {
              const f = String(a.facing).trim().toLowerCase();
              a.facing = f === "left" || f === "right" || f === "front" ? f : "front";
            }
            if (a.holding !== undefined) {
              const h = mapAlias(a.holding, VALID_PROPS_2D, HOLDING_ALIASES);
              if (h) a.holding = h;
              else delete a.holding;
            }
            if (typeof a.x === "number") a.x = Math.max(-0.5, Math.min(1.5, a.x));
            if (typeof a.z === "number") a.z = Math.max(0, Math.min(1, a.z));
            return a;
          });
      }

      // Props
      if (Array.isArray(s.props)) {
        s.props = s.props
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
          .map((pRaw) => {
            const p = pickKeys(pRaw, PROP_ALLOWED_KEYS);
            if (typeof p.type === "string") {
              const rawType = p.type.trim();
              const alias = PROP_TYPE_ALIASES[rawType] ?? PROP_TYPE_ALIASES[rawType.toLowerCase()];
              if (alias && (VALID_PROPS_2D.has(alias) || lib.objects[alias])) {
                p.type = alias;
              }
            }
            if (typeof p.initialState === "string") {
              const st = STATE_ALIASES[p.initialState] ?? p.initialState;
              if (["open", "closed", "locked", "idle", "pressed", "on", "off", "ground", "worn", "held"].includes(st)) {
                p.initialState = st;
              } else {
                delete p.initialState;
              }
            }
            if (p.color !== undefined && (typeof p.color !== "string" || !HEX_COLOR_RE.test(p.color))) delete p.color;
            if (typeof p.z === "number") p.z = Math.max(0, Math.min(1, p.z));
            return p;
          });
      }

      // Beats
      if (Array.isArray(s.beats)) {
        s.beats = s.beats
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
          .map((bRaw) => {
            const b = pickKeys(bRaw, BEAT_ALLOWED_KEYS);
            if (b.pose !== undefined) b.pose = mapAlias(b.pose, VALID_POSES, POSE_ALIASES);
            if (b.pose === undefined) delete b.pose;
            if (b.expression !== undefined) b.expression = mapAlias(b.expression, VALID_EXPRESSIONS, EXPR_ALIASES);
            if (b.expression === undefined) delete b.expression;
            if (b.sfx !== undefined) b.sfx = cleanSfxToken(b.sfx);
            if (b.sfx === undefined) delete b.sfx;
            if (b.fx !== undefined) b.fx = cleanFxToken(b.fx);
            if (b.fx === undefined) delete b.fx;
            if (b.shake !== undefined) b.shake = mapAlias(b.shake, VALID_CAM_SHAKES, { light: "subtle", heavy: "impact" }, "subtle");
            if (b.holding !== undefined) {
              const h = mapAlias(b.holding, VALID_PROPS_2D, HOLDING_ALIASES);
              if (h) b.holding = h;
              else delete b.holding;
            }
            return b;
          });
      }

      // Events
      if (Array.isArray(s.events)) {
        s.events = s.events
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
          .map((eRaw) => {
            const e = pickKeys(eRaw, EVENT_ALLOWED_KEYS);
            if (typeof e.action === "string") {
              const act = mapAlias(e.action, VALID_ACTIONS, {
                pickup: "pickUp",
                press: "pressButton",
                pushButton: "pressButton",
                open: "openDoor",
                close: "closeDoor",
                handover: "handOver",
                give: "handOver",
                pullcollar: "pullCollar",
                aim: "aimCamera",
                lift: "liftToEye",
              });
              if (act) e.action = act;
            }
            if (e.direction !== undefined) {
              const d = mapAlias(e.direction, VALID_DIRECTIONS, { backward: "back", backwards: "back", ahead: "forward" });
              if (d) e.direction = d;
              else delete e.direction;
            }
            if (e.triggerState !== undefined) {
              const st = STATE_ALIASES[String(e.triggerState)] ?? String(e.triggerState);
              if (["open", "closed", "locked", "pressed", "on", "off"].includes(st)) e.triggerState = st;
              else delete e.triggerState;
            }
            if (e.sfx !== undefined) {
              const sf = cleanSfxToken(e.sfx);
              if (sf) e.sfx = sf;
              else delete e.sfx;
            }
            if (e.impactSfx !== undefined) {
              const sf = cleanSfxToken(e.impactSfx);
              if (sf) e.impactSfx = sf;
              else delete e.impactSfx;
            }
            if (typeof e.targetX === "number") e.targetX = Math.max(-0.5, Math.min(1.5, e.targetX));
            if (typeof e.targetZ === "number") e.targetZ = Math.max(0, Math.min(1, e.targetZ));
            return e;
          });
      }

      return s;
    });

  return out;
}

/** Formats Zod or runtime errors cleanly without dumping 129-element enum arrays that blind LLM self-repair. */
export function formatValidationError(err: unknown): string {
  if (err instanceof z.ZodError) {
    return err.issues
      .slice(0, 12)
      .map((issue) => {
        const loc = issue.path.length ? issue.path.join(".") : "(root)";
        if (issue.code === "invalid_enum_value") {
          const rec = (issue as { received?: unknown }).received;
          const opts = (issue as { options?: unknown[] }).options ?? [];
          const preview = opts.length > 12 ? `${opts.slice(0, 10).join(", ")}... (${opts.length} options)` : opts.join(", ");
          return `- ${loc}: invalid value ${JSON.stringify(rec)} (allowed: ${preview})`;
        }
        return `- ${loc}: ${issue.message}`;
      })
      .join("\n");
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * Full in-process story validation before rendering:
 *   1. Cast / location / prop existence checks
 *   2. Timeline & TTS word-clock cue resolution (beats, events, moves, setups)
 *   3. Story Doctor zero-dumb-bug gate + low-motion risk check
 *   4. Automated Sound Guard (bans game-show/cartoon SFX in moody/late-night stories)
 *   5. Preflight storyboard floor gates (beans cut, signs, world share, vast framing, light, shadow, hook)
 */
export function validateStoryComplete(
  story: Story,
  opts: { requireAiQuality?: boolean } = {},
): { ok: true } | { ok: false; report: string } {
  const errors: string[] = [];
  const lib = getLibrary();

  if (opts.requireAiQuality) {
    if (story.shots.length < 8) {
      errors.push(`[structure] Cần tối thiểu 8 cảnh (hiện có ${story.shots.length}).`);
    }
    const totalEvents = story.shots.reduce((n, s) => n + (s.events?.length ?? 0), 0);
    if (totalEvents < 3) {
      errors.push(`[structure] Cần tối thiểu 3 sự kiện nhân-quả trong events (hiện có ${totalEvents}).`);
    }
  }

  // 1. Cast / Location / Prop existence (never calls process.exit!)
  const usedLocNames = new Set<string>();
  story.shots.forEach((s, i) => {
    for (const a of s.actors) {
      if (!story.cast[a.id]) errors.push(`[cast] Shot ${i}: actor "${a.id}" không có trong cast.`);
    }
    if (s.quote && !story.cast[s.quote]) {
      errors.push(`[cast] Shot ${i}: quote "${s.quote}" không có trong cast.`);
    }
    if (!s.location) {
      errors.push(`[location] Shot ${i}: thiếu location 3D (hãy chọn 1 trong ALLOWED_LOCATIONS).`);
    } else if (!lib.locations.some((l) => l.name === s.location)) {
      errors.push(`[location] Shot ${i}: không tồn tại location "${s.location}".`);
    } else {
      usedLocNames.add(s.location);
    }
    for (const p of s.props) {
      if (!VALID_PROPS_2D.has(p.type) && !(s.location && lib.objects[p.type])) {
        errors.push(`[prop] Shot ${i}: đạo cụ "${p.type}" không tồn tại trong engine! Chỉ dùng ALLOWED_PROPS.`);
      }
    }
  });

  if (errors.length > 0) {
    return { ok: false, report: errors.slice(0, 15).join("\n") };
  }

  // 2. Build timeline (checks every beat.at, event.at/contactAt/endAt, setups!)
  const locations = Object.fromEntries(lib.locations.filter((l) => usedLocNames.has(l.name)).map((l) => [l.name, l]));
  let timeline: Timeline;
  try {
    const base = buildTimeline(
      story,
      null,
      null,
      story.music === "none" ? null : `music/${story.music}.wav`,
      (name) => !!locations[name] && !sceneryOf(locations[name], lib.objects).indoor,
    );
    const ambience: AmbienceCue[] = [];
    for (const s of base.shots) {
      const l = s.location ? locations[s.location] : undefined;
      const name = l ? l.ambience ?? (sceneryOf(l, lib.objects).indoor ? "room" : "field") : "room";
      const last = ambience[ambience.length - 1];
      if (last && last.name === name) last.to = s.from + s.duration;
      else ambience.push({ name, from: s.from, to: s.from + s.duration });
    }
    timeline = { ...base, ambience, locations, objects: lib.objects };
  } catch (e) {
    return { ok: false, report: `[timeline] ${e instanceof Error ? e.message : String(e)}` };
  }

  // 3. Zero-Dumb-Bug gate + motion risk
  const dumb = runZeroDumbChecks(story);
  for (const e of dumb.errors) errors.push(`[zero-dumb] ${e}`);
  for (const m of dumb.motionRisk) errors.push(`[motion-risk] ${m}`);

  // 4. Sound Guard (strictly enforced!)
  const sound = auditStoryAudio(story);
  if (!sound.passed) {
    for (const e of sound.errors) errors.push(`[sound-audit] ${e}`);
  }

  // 5. Preflight storyboard floor gates (catches beanCutFrames, lightless, shadowless, world.env, hook.rules BEFORE 30-min render!)
  const eventAudit = auditTimelineEvents(timeline, locations);
  const prepared: Prepared = {
    story,
    slug: slugOf(story.title),
    outDir: path.join(REPO_ROOT, "out", "_validate"),
    timeline,
    uses3d: usedLocNames.size > 0,
    locations,
    objects: lib.objects,
    narrated: false,
    eventAudit,
  };
  const board = preflight(prepared);
  const gateResults = evaluate({ board: board.facts }).filter((r) => r.value !== undefined);
  const v = verdict(gateResults);
  for (const failed of v.floorFailed) {
    errors.push(`[preflight:${failed.gate.id}] ${failed.gate.name} = ${failed.value} (không đạt sàn tối thiểu!).`);
  }
  if (board.facts.hookProblems.length > 0) {
    for (const hp of board.facts.hookProblems) errors.push(`[preflight:hook] ${hp}`);
  }

  return errors.length === 0 ? { ok: true } : { ok: false, report: errors.slice(0, 15).join("\n") };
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
  const models = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
  let lastErr = "unknown";

  for (let round = 1; round <= 2; round++) {
    let sawTransient = false;
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      try {
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(90_000),
        });
        if (!resp.ok) {
          const body = (await resp.text()).replaceAll(apiKey, "[REDACTED]").slice(0, 260);
          lastErr = `${model} (${resp.status}): ${body}`;
          console.warn(`⚠️ Gemini ${model}: HTTP ${resp.status}`);
          if (resp.status === 429 || resp.status >= 500) {
            sawTransient = true;
            await new Promise((r) => setTimeout(r, 2500));
          }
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
      } catch (e) {
        lastErr = `${model}: ${String(e).replaceAll(apiKey, "[REDACTED]").slice(0, 220)}`;
        console.warn(`⚠️ Gemini ${model} error/timeout: ${lastErr}`);
        sawTransient = true;
      }
    }
    if (!sawTransient || round === 2) break;
    console.warn(`⏳ Các model Gemini đang bận (503/timeout), thử lại vòng ${round + 1}/2 sau 5s...`);
    await new Promise((r) => setTimeout(r, 5000));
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
    signal: AbortSignal.timeout(90_000),
  });
  if (!resp.ok) {
    throw new Error(`Groq Free API (${resp.status}): ${(await resp.text()).slice(0, 260)}`);
  }
  const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error("Groq Free API returned empty content");
  return text;
}

export function buildDirectorPrompt(genre: Genre, usedTitles: string[], prevError?: string): string {
  const genreBrief: Record<Genre, string> = {
    horror:
      "Thể loại: KINH DỊ BÍ ẨN ĐÊM KHUYA (ba giờ sáng, tầng bị cấm, căn phòng lạ, bóng đen, đồ vật bị nguyền, cú twist khiến người xem phải kéo lại giây đầu kiểm tra chi tiết cài cắm).",
    scifi:
      "Thể loại: KHOA HỌC VIỄN TƯỞNG KỊCH TÍNH (AI nổi loạn, thí nghiệm phòng lab, vòng lặp thời gian, cửa thép khẩn cấp, camera an ninh theo dõi, cú twist bất ngờ cuối phim).",
    whatif:
      "Thể loại: GIẢ TƯỞNG 'SẼ RA SAO NẾU' ĐỘC LẠ (tuyệt đối KHÔNG lặp các chủ đề đã làm: mất trọng lực 24h, kim loại biến mất 24h, nói dối kiếm tiền 2.000đ, thí nghiệm 100 tỷ, thời gian sống còn lại, IQ vô cực, giàu như Elon Musk, IQ 1000 vs EQ 1000, mỗi nhịp tim +20.000đ, hay tình yêu/crush — hãy nghĩ ý tưởng mới hoàn toàn sáng tạo, giàu hành động vật lý rõ nét!).",
  };

  const recentList = usedTitles.slice(-15).map((t) => `- ${t}`).join("\n") || "(chưa có)";

  return `Bạn là đạo diễn hoạt hình 3D Beanmen v16 cho kênh YouTube Shorts "Mỗi Tối Một Chuyện".
Hãy sáng tác 1 kịch bản hoạt hình 3D DỌC 9:16 MỚI HOÀN TOÀN bằng Tiếng Việt (42–55 giây, 10–11 cảnh, tổng 165–205 từ).

${genreBrief[genre]}

LUẬT BẮT BUỘC (KHÔNG ĐƯỢC VI PHẠM):
1. TUYỆT ĐỐI KHÔNG làm chủ đề tình yêu / crush / hẹn hò, và KHÔNG lặp lại bất kỳ chủ đề đã làm nào (mất trọng lực, kim loại biến mất, nói dối 2.000đ, thí nghiệm 100 tỷ, thời gian sống còn lại, IQ vô cực, giàu như Elon Musk, IQ 1000 vs EQ 1000, tầng 13 lúc 3 giờ sáng, mỗi nhịp tim +20.000đ) hoặc bất kỳ tiêu đề nào sau đây:
${recentList}
2. Trả về DUY NHẤT 1 JSON hợp lệ theo Beanmen v16 StorySchema (KHÔNG thêm trường lạ ngoài danh sách):
   - Các trường gốc được phép: title, format, cleanMode, noTransitionSfx, voice, rate, music, cast, shots.
   - "title": tiêu đề tiếng Việt cực cuốn, gây tò mò (< 85 ký tự, kết thúc bằng "#shorts").
   - "format": "9:16"
   - "cleanMode": true
   - "noTransitionSfx": true
   - "voice": "vi-VN-HoaiMyNeural"
   - "rate": "+8%"
   - "music": "${genre === "horror" ? "mystery" : "tense"}"
   - "cast": OBJECT (KHÔNG phải array) gồm 2–3 nhân vật theo key, ví dụ: {"ban":{"name":"Minh","color":"#2563eb","outfit":"hoodie"},"linh":{"name":"Linh","color":"#f8fafc","outfit":"labcoat"}}. Các actors[].id PHẢI là key có thật trong cast.
   - "shots": đúng 10 hoặc 11 cảnh. Các trường được phép trong mỗi shot: say, location, light, grade, framing, camera, camAngle, lens, camShake, transition, fx, sfx, quote, actors, props, beats, events, worldFx.
   - Giá trị enum PHẢI lấy ĐÚNG 100% trong các danh sách sau (tuyệt đối không tự bịa tên ngoài danh sách):
     music: ${JSON.stringify(MUSIC)}
     camera (CHỈ dùng camera động): ${JSON.stringify(PROMPT_DYNAMIC_CAMERAS)}
     transition (CHỈ dùng chuyển cảnh sắc nét, CẤM dissolve/zoom): ${JSON.stringify(PROMPT_SAFE_TRANSITIONS)}
     actors[].pose và beats[].pose: ${JSON.stringify(POSES)}
     actors[].expression và beats[].expression: ${JSON.stringify(EXPRESSIONS)}
     actors[].facing: ["left","right","front"]
     sfx, beats[].sfx và events[].sfx (đã lọc sạch tiếng hoạt hình cấm): ${JSON.stringify(PROMPT_SAFE_SFX)}
     fx (đã lọc sạch hiệu ứng bẫy): ${JSON.stringify(PROMPT_SAFE_FX)}
     light: ${JSON.stringify(LIGHT_PRESETS)}
     grade: ${JSON.stringify(COLOR_GRADES)}
     framing: ${JSON.stringify(FRAMINGS)}
     camAngle: ${JSON.stringify(CAM_ANGLES)}
     camShake: ${JSON.stringify(CAM_SHAKES)}
     lens: ${JSON.stringify(LENS_PRESETS)}
     events[].action: ${JSON.stringify(PROMPT_EVENT_ACTIONS)}
     events[].direction: ${JSON.stringify(ACTION_DIRECTIONS)}
3. MỖI CẢNH PHẢI SẠCH 0 LỖI ZERO-DUMB, SOUND-AUDIT & PREFLIGHT:
   - KHÔNG dùng chapter, callout, ctaOverlay, choice, splitLabel, hud, letterbox, thoughtBubble, insert, dof, motionBlur, sub.
   - "location": CHỈ chọn trong danh sách này: ${ALLOWED_LOCATIONS.join(", ")}.
   - "props": CHỈ dùng các type: ${ALLOWED_PROPS.join(", ")}. Luôn tách ngang giữa nhân vật và prop >= 0.18 (hoặc khác z >= 0.14) để KHÔNG xuyên vật thể!
   - Đặt mọi actors[].x an toàn trong khoảng 0.22..0.78 và z trong 0.26..0.68 để không bị cắt mép khung hình! Nhân vật cùng 1 cảnh phải cách nhau >= 0.24 theo trục x.
   - Nhân vật nào được nhắc TÊN trong "say" (ví dụ "Minh", "Linh") PHẢI có mặt trong actors[] của cảnh đó! Nếu "say" nói "hai người" / "cả hai" thì phải có >= 2 actors; "ba người" thì >= 3 actors.
   - VIẾT MỌI CON SỐ TRONG "say" BẰNG CHỮ TIẾNG VIỆT (ví dụ: "ba giờ sáng", "tầng mười ba", "mười giây" — KHÔNG viết số "3", "13", "10" trong "say") để khớp chuẩn 100% mốc từ Edge-TTS!
   - Mọi cảnh PHẢI có camera động trong PROMPT_DYNAMIC_CAMERAS và ít nhất 1 "beats" hoặc "events" với "at" là 1 TỪ TIẾNG VIỆT CHÍNH XÁC xuất hiện nguyên văn trong "say" của cảnh đó!
   - Bắt buộc có ít nhất 4 sự kiện nhân-quả trong "events" suốt phim (dùng: "pickUp", "pressButton", "openDoor", "closeDoor", "handOver", "pullCollar", "aimCamera", "walk", "liftToEye").
   - events[].target phải là id đạo cụ có thật trong props[] của cảnh đó (hoặc "<propId>.button" / "<propId>.handle"), hoặc "actor:<id>" / "actor:<id>.collar". handOver dùng target="<propId>" và triggerTarget="actor:<id người nhận>". pullCollar dùng target="actor:<id người bị kéo>.collar". walk dùng targetX/targetZ (số trong 0.22..0.78 và 0.26..0.68).
   - Cảnh S00 (mở đầu) KHÔNG chào hỏi, vào thẳng sự kiện kỳ lạ + cài cắm 1 chi tiết bí ẩn (VD bóng đen / vật thể lạ) để cú twist ở cảnh cuối tạo hiệu ứng xem lại.
   - Mỗi cảnh viết đúng 1–2 câu "say" trọn vẹn, ngắn gọn 14–22 từ, khớp 100% với nhân vật & đạo cụ đang có trong cảnh.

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

export function sanitizeStoryForCleanShort(raw: Story): Story {
  const allText = `${raw.title} ${raw.shots.map((s) => s.say).join(" ")}`;
  const isMoody =
    raw.music === "sad" ||
    raw.music === "mystery" ||
    raw.music === "none" ||
    LATE_NIGHT_STORY_RE.test(allText) ||
    raw.shots.some((s) => s.light === "horror_moon" || s.light === "night" || s.light === "noir_detective");

  const cleanSfx = (name: string): Shot["sfx"][number] | null => {
    if (!isMoody || !NIGHT_MOODY_BLACKLIST_SFX.has(name)) return name as Shot["sfx"][number];
    const repl = SAFE_MOODY_SFX_REPLACEMENT[name];
    return repl ? (repl as Shot["sfx"][number]) : null;
  };

  const cleanShots: Shot[] = raw.shots.map((s) => {
    const copy = { ...s } as Record<string, unknown>;
    delete copy.chapter;
    delete copy.callout;
    delete copy.ctaOverlay;
    delete copy.choice;
    delete copy.splitLabel;
    delete copy.hud;
    delete copy.letterbox;
    delete copy.thoughtBubble;
    delete copy.dof;
    delete copy.motionBlur;
    delete copy.sub;

    // Keep transitions crisp so quality-gate picture.sharp == 0
    if (copy.transition === "dissolve" || copy.transition === "zoom") {
      copy.transition = "cut";
    }
    if (copy.camera === "static" || copy.camera === "locked" || copy.camera === "drift") {
      copy.camera = "pushIn";
    }

    // Sanitize blacklisted SFX/FX on moody/late-night shorts
    const sfxList = [...new Set(s.sfx.map(cleanSfx).filter((x): x is Shot["sfx"][number] => Boolean(x)))];
    copy.sfx = /gõ cửa/i.test(s.say) && sfxList.includes("thud") && !sfxList.includes("knock")
      ? sfxList.map((x) => (x === "thud" ? "knock" : x))
      : sfxList;
    copy.fx = isMoody ? s.fx.filter((f) => !NIGHT_MOODY_TRAP_FX.has(f)) : s.fx;
    copy.beats = s.beats.map((b) => {
      const nb = { ...b };
      if (nb.sfx) {
        const mapped = cleanSfx(nb.sfx);
        if (mapped) nb.sfx = mapped;
        else delete nb.sfx;
      }
      if (nb.fx && isMoody && NIGHT_MOODY_TRAP_FX.has(nb.fx)) {
        delete nb.fx;
      }
      return nb;
    });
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

  const music = isMoody && raw.music === "upbeat" ? "tense" : raw.music;

  const storyObj: Record<string, unknown> = {
    ...raw,
    title,
    music,
    cast: cleanCast,
    format: "9:16",
    cleanMode: true,
    noTransitionSfx: true,
    voice: raw.voice || "vi-VN-HoaiMyNeural",
    rate: raw.rate || "+8%",
    shots: cleanShots,
  };
  delete storyObj.thumbnail;

  return StorySchema.parse(storyObj);
}

function listFallbackCandidates(genre: Genre, history: PublishedHistory): ScriptEpisode[] {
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
  const matchesGenre = (ep: ScriptEpisode) => {
    if (genre === "horror") return ep.cat === 7;
    if (genre === "scifi") return ep.cat === 5 || ep.cat === 8;
    return ep.cat === 4 || ep.cat === 6 || ep.cat === 10 || ep.cat === 1;
  };
  const preferred = nonCrush.filter(matchesGenre);
  const others = nonCrush.filter((ep) => !matchesGenre(ep));
  return [...preferred, ...others];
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

export function buildFallbackShortFromBank(ep: ScriptEpisode): Story {
  const base = episodeToStory(ep);
  const shots = base.shots.map((s) => {
    const say = keepCompleteSentences(s.say, 36);
    const tokens = tokenize(say);
    const normed = tokens.map(normWord);
    const fixedBeats = (s.beats ?? []).map((b) => {
      if (typeof b.at !== "string") return b;
      const target = tokenize(b.at).map(normWord);
      const found =
        target.length > 0 &&
        normed.some((_, idx) => target.every((w, j) => normed[idx + j] === w));
      if (found) return b;
      const fallbackToken = tokens[Math.min(tokens.length - 1, Math.floor(tokens.length * 0.5))];
      return { ...b, at: fallbackToken ?? 1.2 };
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
    for (let attempt = 1; attempt <= 4; attempt++) {
      console.log(`🤖 [${provider.name}] Đang sáng tác kịch bản ${genre} (lần ${attempt}/4)...`);
      try {
        const prompt = buildDirectorPrompt(genre, usedTitles, lastError);
        const rawText = await provider.call(prompt);
        const rawObj = JSON.parse(extractJsonObject(rawText));
        const normalized = normalizeRawAiStory(rawObj, genre);
        const parsed = StorySchema.parse(normalized);
        if (CRUSH_BLOCK_RE.test(`${parsed.title} ${parsed.shots.map((s) => s.say).join(" ")}`)) {
          lastError = "Kịch bản vi phạm luật cấm chủ đề crush/tình yêu. Hãy đổi sang cốt truyện kinh dị/giả tưởng thuần túy.";
          continue;
        }
        const cleaned = sanitizeStoryForCleanShort(parsed);
        const audit = validateStoryComplete(cleaned, { requireAiQuality: true });
        if (audit.ok) {
          fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
          fs.writeFileSync(outStoryPath, JSON.stringify(cleaned, null, 2) + "\n", "utf8");
          console.log(`✅ [${provider.name}] Kịch bản đạt chuẩn 0 lỗi Schema + Zero-Dumb + Sound-Audit + Preflight ở lần ${attempt}!`);
          return {
            story: cleaned,
            source: provider.name,
            ownerComment:
              "Bạn có kịp phát hiện chi tiết bất thường ngay ở giây đầu tiên không?! 😱 Thử kéo lại 0:01 kiểm tra rồi bình luận bên dưới nhé! 👇",
          };
        }
        lastError = audit.report.slice(0, 1800);
        console.warn(`⚠️ Lần ${attempt} chưa qua kiểm định, tự gửi lỗi để sửa...\n${lastError.slice(0, 600)}`);
      } catch (e) {
        lastError = formatValidationError(e).slice(0, 1800);
        console.warn(`⚠️ Lần ${attempt} lỗi parse/API:\n${lastError.slice(0, 500)}`);
      }
    }
    console.warn(`⚠️ ${provider.name} không vượt qua kiểm định sau 4 lần -> thử nguồn tiếp theo!`);
  }

  if (providers.length === 0) {
    console.log("ℹ️ Chưa cấu hình GEMINI_API_KEY / GROQ_API_KEY -> dùng chế độ 0-API từ kho script-bank-100 (lọc sạch crush, giữ nguyên câu trọn vẹn).");
  }

  const candidates = listFallbackCandidates(genre, history);
  const failures: string[] = [];
  for (const ep of candidates) {
    const story = buildFallbackShortFromBank(ep);
    const audit = validateStoryComplete(story, { requireAiQuality: false });
    if (audit.ok) {
      fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
      fs.writeFileSync(outStoryPath, JSON.stringify(story, null, 2) + "\n", "utf8");
      console.log(`✅ Đã xuất kịch bản sạch 0 lỗi từ kho [${ep.id}]: ${story.title}`);
      return {
        story,
        source: "script-bank-100",
        episodeId: ep.id,
        ownerComment: ep.pinnedComment || "Nếu rơi vào tình huống này bạn sẽ chọn cách nào? Bình luận ngay bên dưới nhé! 👇",
      };
    }
    failures.push(`${ep.id}: ${audit.report.split("\n")[0]}`);
  }
  throw new Error(`No fallback episode passed audit! Tried ${candidates.length}. First failures:\n${failures.slice(0, 5).join("\n")}`);
}

function buildAutoThumbnail(mp4Path: string, title: string, outThumbPath: string): string | undefined {
  const bin = ffmpegPath();
  const cleanHeadline = title.replace(/\s*#shorts\s*$/i, "").trim().slice(0, 48);
  for (const seekSec of ["12", "4", "1"]) {
    try {
      execFileSync(
        bin,
        [
          "-y",
          "-v",
          "error",
          "-ss",
          seekSec,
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
        console.log(`🖼️ Đã trích thumbnail 1280x720 tự động tại ${seekSec}s (${cleanHeadline})`);
        return outThumbPath;
      }
    } catch {
      // try earlier timestamp
    }
  }
  console.warn("⚠️ Không trích được thumbnail tự động (không chặn upload).");
  return undefined;
}

/**
 * Queries live playlists on the authenticated channel to heal any truncated/stale IDs in state/playlists.json.
 * Costs only 1 YouTube API quota unit and ensures videos are genuinely added to the channel's playlists.
 */
async function resolveLivePlaylists(): Promise<{ horror?: string; whatif?: string; shorts?: string }> {
  const saved = readJsonSafe<{ horror?: string; whatif?: string; shorts?: string }>(PLAYLISTS_PATH) ?? {};
  const autopilotCfg = DEFAULT_CONFIG(REPO_ROOT);
  const auth = await getAccessToken(autopilotCfg);
  if (!auth.ok) return saved;

  try {
    const resp = await fetch(
      "https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50",
      { headers: { Authorization: `Bearer ${auth.accessToken}` }, signal: AbortSignal.timeout(20_000) },
    );
    if (!resp.ok) {
      console.warn(`⚠️ Không đọc được danh sách playlist (${resp.status}) -> dùng state/playlists.json hiện có.`);
      return saved;
    }
    consumeQuota(autopilotCfg, 1);
    const data = (await resp.json()) as { items?: Array<{ id?: string; snippet?: { title?: string } }> };
    const items = (data.items ?? []).filter((p): p is { id: string; snippet?: { title?: string } } => Boolean(p.id));
    if (items.length === 0) return saved;

    const matchOne = (savedId: string | undefined, titleRe: RegExp): string | undefined => {
      if (savedId) {
        const exact = items.find((p) => p.id === savedId);
        if (exact) return exact.id;
        const prefix = items.find((p) => p.id.startsWith(savedId));
        if (prefix) return prefix.id;
      }
      return items.find((p) => titleRe.test(p.snippet?.title ?? ""))?.id;
    };

    const resolved = {
      horror: matchOne(saved.horror, /(kinh\s*dị|bí\s*ẩn|truyện\s*ma)/i),
      whatif: matchOne(saved.whatif, /(sẽ\s*ra\s*sao|giả\s*tưởng|what\s*if)/i),
      shorts: matchOne(saved.shorts, /(#?shorts|hoạt\s*hình\s*3d\s*ngắn)/i),
    };

    const cleanResolved = Object.fromEntries(
      Object.entries(resolved).filter(([, v]) => Boolean(v)),
    ) as { horror?: string; whatif?: string; shorts?: string };

    if (
      cleanResolved.horror !== saved.horror ||
      cleanResolved.whatif !== saved.whatif ||
      cleanResolved.shorts !== saved.shorts
    ) {
      writeJsonAtomic(PLAYLISTS_PATH, cleanResolved);
      console.log(`📂 Đã tự động đồng bộ & sửa Playlist ID thật từ kênh YouTube: ${JSON.stringify(cleanResolved)}`);
    }
    return cleanResolved;
  } catch (e) {
    console.warn(`⚠️ Lỗi đọc playlists từ YouTube (không chặn upload): ${String(e)}`);
    return saved;
  }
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
        { headers: { Authorization: `Bearer ${auth.accessToken}` }, signal: AbortSignal.timeout(20_000) },
      );
      if (!checkResp.ok) {
        console.warn(`⚠️ Không kiểm tra được trạng thái video ${entry.videoId} (${checkResp.status}): ${(await checkResp.text()).slice(0, 200)}`);
        continue;
      }
      consumeQuota(autopilotCfg, 1);
      const data = (await checkResp.json()) as { items?: Array<{ status?: { privacyStatus?: string } }> };
      if (!data.items || data.items.length === 0) {
        console.warn(`⚠️ Không tìm thấy video ${entry.videoId} trên kênh (có thể đã bị xóa).`);
        continue;
      }
      const privacy = data.items[0]?.status?.privacyStatus;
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
        signal: AbortSignal.timeout(20_000),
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

export function buildUploadMetadata(
  story: Story,
  genre: Genre,
  ownerComment: string,
  playlists: { horror?: string; whatif?: string; shorts?: string },
) {
  // Include valid YouTube playlist IDs (both classic 18-34 char IDs and live 13-char PL... IDs)
  const playlistIds = [
    genre === "horror" ? playlists.horror : playlists.whatif,
    playlists.shorts,
  ].filter((id): id is string => Boolean(id && /^PL[A-Za-z0-9_-]{8,}$/.test(id)));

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
    console.log(`\n✅ DRY-RUN THÀNH CÔNG! Kịch bản hợp lệ, 0 lỗi Schema + Zero-Dumb + Sound-Audit + Preflight, lịch hẹn: ${slot.labelVN}`);
    return;
  }

  // Render crisp HD 720x1280 9:16 Short + -14.0 LUFS master + separate Vietnamese .srt.
  // On CPU software WebGL (swangle / headless Linux), render 540x960 (~1.8x faster) and finish to HD 720x1280 via Lanczos.
  const isCpuSwangle =
    process.env.BEAN_GL === "swangle" ||
    process.env.BEAN_GL === "swiftshader" ||
    (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && !process.env.BEAN_GL);
  const renderScale = process.env.BEAN_RENDER_SCALE ?? (isCpuSwangle ? "540p" : "720p");
  const chunkArgs = [
    "tsx",
    "scripts/autopilot/chunk-render.ts",
    relStoryPath,
    "--lane=shorts",
    `--scale=${renderScale}`,
    ...(renderScale === "540p" ? ["--upscale=720p"] : []),
    "--chunk-frames=300",
  ];
  console.log(`\n🎬 Bắt đầu render HD 720x1280 (9:16, internal=${renderScale})...`);
  execFileSync("npx", chunkArgs, { cwd: REPO_ROOT, stdio: "inherit", env: { ...process.env } });

  const outDir = path.join(REPO_ROOT, "out", slug);
  const mp4Path = path.join(outDir, `${slug}-candidate.mp4`);
  const srtPath = path.join(outDir, `${slug}.srt`);
  if (!fs.existsSync(mp4Path)) {
    throw new Error(`Rendered MP4 missing: ${mp4Path}`);
  }

  // Strict quality gate before touching YouTube! Always print the gate table even on failure.
  console.log(`\n🔍 Chạy kiểm định chất lượng MP4 (quality-gate.ts)...`);
  let gateOut = "";
  try {
    gateOut = execFileSync("npx", ["tsx", "scripts/quality-gate.ts", mp4Path], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    console.log(gateOut);
  } catch (e: unknown) {
    const err = e as { stdout?: string; stderr?: string; message?: string };
    if (err.stdout) console.log(err.stdout);
    if (err.stderr) console.error(err.stderr);
    throw new Error(`Quality gate failed — aborting upload to protect channel quality!`);
  }
  if (/\bFAIL\b/.test(gateOut)) {
    throw new Error("Quality gate reported FAIL — aborting upload to protect channel quality!");
  }

  const thumbPath = buildAutoThumbnail(mp4Path, story.title, path.join(outDir, `${slug}-thumb-1280x720.jpg`));

  let videoId: string | undefined;
  let actualPublishAt: string | undefined;
  let commentPosted = false;
  let commentId: string | undefined;
  if (!skipUpload) {
    const playlists = await resolveLivePlaylists();
    const meta = buildUploadMetadata(story, genre, ownerComment, playlists);
    const uploadSlug = `auto-${runStamp}-${slug.slice(0, 28)}`;
    const jobCfgPath = path.join(outDir, "youtube-upload-job.json");
    writeJsonAtomic(jobCfgPath, {
      slug: uploadSlug,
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

    const receiptPath = path.join(STATE_DIR, `direct-upload-${uploadSlug}.json`);
    const receipt = readJsonSafe<{ videoId?: string; commentId?: string; actualPublishAt?: string; scheduleNote?: string }>(receiptPath);
    videoId = receipt?.videoId;
    actualPublishAt = receipt?.actualPublishAt;
    if (!videoId) {
      throw new Error(`YouTube upload finished without a valid videoId in ${receiptPath}`);
    }
    if (receipt?.commentId) {
      commentPosted = true;
      commentId = receipt.commentId;
    }
    if (!actualPublishAt) {
      console.warn(`⚠️ YouTube không xác nhận publishAt trong trạng thái trả về (${receipt?.scheduleNote ?? "không rõ lý do"}). Kiểm tra YouTube Studio!`);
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
    scheduledAtUTC: videoId ? (actualPublishAt ?? slot.utcIso) : undefined,
    scheduledAtVN: videoId ? slot.vnIso : undefined,
    pendingComment: ownerComment,
    commentPosted,
    commentId,
    createdAt: new Date().toISOString(),
  });
  saveHistory(history);
  console.log(`\n🎉 HOÀN TẤT ZERO-COST AGENT!${videoId ? ` YouTube Studio: https://studio.youtube.com/video/${videoId}/edit` : ""}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ ZERO-COST AGENT FAILED:", err);
    process.exit(1);
  });
}
