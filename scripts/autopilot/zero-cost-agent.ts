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
import { CUSTOM_FX_REGISTRY } from "../../src/extensions/custom-fx";
import { CUSTOM_MOODS } from "../../src/extensions/custom-moods";
import { callGeminiGenerateContent } from "./gemini-free";
import { healStoryObject } from "./self-heal-video";
import { critiqueStory, buildCriticRewritePrompt } from "./story-critic";
import { recordCritiqueScore } from "./self-train";
import {
  parseOrRepairJson,
  loadLlmBrainStats,
  saveLlmBrainStats,
  recordProviderOutcome,
  rankProviders,
} from "./llm-router";
import {
  BUILDS,
  CAM_ANGLES,
  CAM_SHAKES,
  CAMERA_MOVES,
  COLOR_GRADES,
  EXPRESSIONS,
  FRAMINGS,
  FX,
  HAIR,
  HATS,
  LENS_PRESETS,
  LIGHT_PRESETS,
  MUSIC,
  OUTFITS,
  POSES,
  PROPS,
  SFX,
  TRANSITIONS,
} from "../../src/catalog";
import { ACTION_DIRECTIONS, ACTION_VERBS } from "../../src/events/schema";
import { SEATED_POSES, STANDING_BREAK_POSES } from "../../src/character/poses";
import { buildTimeline, tokenize } from "../../src/timeline";
import { sceneryOf } from "../../src/location3d/bounds";
import { planShot, shotView } from "../../src/location3d/stage";
import { auditTimelineEvents } from "../../src/events/validator";
import { auditNarrationVisualSync, compileShotVisualSync } from "../../src/events/narrationSync";
import { auditCinemaAndMotion, auditFullLogicAndContinuity, auditStoryCraft } from "../../src/events/storyQuality";
import { loadLibrary } from "../location-lib";
import { ALL_100_EPISODES, episodeToStory, type ScriptEpisode } from "../script-bank-100";
import { prepare, slugOf, type Prepared } from "../prepare";
import { runZeroDumbChecks } from "../story-doctor";
import { preflight } from "../qa/preflight";
import { signFacts } from "../qa/signs";
import { evaluate, verdict } from "../qa/gates";
import { runAntiFlawShield } from "../qa/anti-flaw-shield";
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
import {
  buildGrowthMetadata,
  buildHeroThumbnails,
  loadCachedTrendTitles,
  upgradeOwnerComment,
  type TitleAbStatus,
  type VideoStatPoint,
} from "./youtube-growth";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE_DIR = path.join(REPO_ROOT, "state");
const HISTORY_PATH = path.join(STATE_DIR, "published-history.json");
const PLAYLISTS_PATH = path.join(STATE_DIR, "playlists.json");
const STUDIO_CONFIG_PATH = path.join(STATE_DIR, "studio-config.json");

export type Genre =
  | "rule_bent"
  | "history_weird"
  | "clever_trick"
  | "science_mystery"
  | "whatif"
  | "scifi"
  | "horror";

export type StudioQueueItem = {
  id: string;
  topic: string;
  genre?: Genre | "auto";
  slot?: string;
  priority?: "normal" | "now";
  status: "pending" | "done";
  createdAt: string;
  completedAt?: string;
  videoId?: string;
  title?: string;
};

export type StudioConfig = {
  enabled: boolean;
  mode?: "auto_24_7" | "manual";
  productionMode?: "continuous_24_7" | "daily_quota";
  targetBufferVideos?: number;
  videosPerDay: number;
  publishSlotsVN: string[];
  preferredGenres: Genre[];
  renderProfile: "balanced_1080p" | "ultra_1080p";
  outputFps?: 30 | 60;
  burnCaptions?: boolean;
  autoRetryOnFail: boolean;
  maxDailyRetries?: number;
  autoCommentAfterPublish: boolean;
  autoSelfHeal?: boolean;
  autoSelfTrain?: boolean;
  autoResearch?: boolean;
  autoCiHeal?: boolean;
  autoAbTitle?: boolean;
  queue: StudioQueueItem[];
  updatedAt?: string;
};

export type HistoryEntry = {
  id: string;
  slug: string;
  title: string;
  titleVariants?: [string, string, string];
  activeTitleIndex?: number;
  abStatus?: TitleAbStatus;
  titleChanges?: Array<{ at: string; fromTitle: string; toTitle: string; reason: string; viewsAtChange: number }>;
  genre: Genre;
  source: "gemini-free" | "groq-free" | "openrouter-free" | "ollama-local" | "script-bank-100";
  episodeId?: string;
  storyPath: string;
  locations?: string[];
  videoId?: string;
  privacyStatus?: string;
  publishedAt?: string;
  scheduledAtUTC?: string;
  scheduledAtVN?: string;
  pendingComment?: string;
  commentPosted?: boolean;
  commentId?: string;
  thumbBPath?: string;
  statsHistory?: VideoStatPoint[];
  createdAt: string;
};

export type PublishedHistory = {
  entries: HistoryEntry[];
};

const CRUSH_BLOCK_RE = /(crush|tình yêu|tỏ tình|người yêu|hẹn hò|đám cưới|hôn nhau|bạn gái|bạn trai|trà sữa.*nữ)/i;
export const GENRE_ROTATION: Genre[] = [
  "rule_bent",
  "history_weird",
  "whatif",
  "clever_trick",
  "science_mystery",
  "scifi",
  "horror",
];

export const ALLOWED_LOCATIONS = [
  // v36 Flagship monumental 240m crowd-ready arena + v33 signature Vietnamese worlds
  "open_world_marathon_city",
  "open_world_hoian_lantern_river",
  "open_world_dalat_pine_villa",
  "open_world_saigon_rooftop_skyline",
  "open_world_halong_floating_village",
  // Scenic outdoor, historical, travel & everyday worlds
  "open_world_temple_bamboo",
  "open_world_carnival_ferris",
  "open_world_cable_car_sky",
  "open_world_snow_mountain",
  "open_world_tropical_beach",
  "open_world_desert_island",
  "open_world_rooftop_sunset",
  "open_world_underwater_ocean",
  "open_world_prehistoric_wild",
  "open_world_camp_forest",
  "open_world_harbor",
  "open_world_village",
  "open_world_comedy_market",
  "open_world_school_track",
  "open_world_park",
  "open_world_vietnam_street",
  "open_world_city",
  "stadium",
  "racetrack",
  "desert",
  "plains",
  "harbor",
  "deck",
  "railway",
  "street",
  // Bright & varied indoor worlds
  "open_world_penthouse_office",
  "open_world_courtroom",
  "open_world_classroom",
  "open_world_livingroom",
  "open_world_school_corridor",
  "open_world_hospital",
  "open_world_workshop",
  "open_world_spaceport",
  "open_world_white_room_billion",
  "open_world_vietnam_bakery_inside",
  "open_world_cafe",
  "gallery",
  "office",
  "bankvault",
  "gameshow",
  "cockpit",
  "palace132",
  "temple",
  // Night / moody / horror worlds (reserved for horror & explicit night beats)
  "open_world_vietnam_alley",
  "open_world_night_neon",
  "open_world_detective_office",
  "open_world_subway_train",
  "open_world_dark_forest",
  "open_world_haunted_house",
  "open_world_bunker_shelter",
  "open_world_elevator_13",
  "open_world_cyber_lab",
] as const;

export const GENRE_LOCATIONS: Record<Genre, readonly string[]> = {
  rule_bent: [
    "lang_que_mua_gat_v54", "open_world_hoian_lantern_river", "open_world_marathon_city", "open_world_dalat_pine_villa", "vuon_ao_sen_v54", "open_world_halong_floating_village", "open_world_saigon_rooftop_skyline",
    "open_world_carnival_ferris", "open_world_temple_bamboo", "open_world_livingroom",
    "open_world_comedy_market", "open_world_workshop", "open_world_classroom", "open_world_village",
    "open_world_harbor", "open_world_park", "open_world_cafe", "open_world_vietnam_street", "open_world_vietnam_bakery_inside",
  ],
  history_weird: [
    "lang_que_mua_gat_v54", "open_world_hoian_lantern_river", "open_world_marathon_city", "vuon_ao_sen_v54", "open_world_halong_floating_village", "open_world_dalat_pine_villa", "open_world_temple_bamboo",
    "open_world_school_track", "racetrack", "harbor", "deck", "railway", "plains",
    "gallery", "palace132", "temple", "open_world_snow_mountain", "open_world_courtroom",
    "open_world_comedy_market", "open_world_village", "open_world_vietnam_street",
  ],
  clever_trick: [
    "lang_que_mua_gat_v54", "open_world_hoian_lantern_river", "open_world_marathon_city", "vuon_ao_sen_v54", "open_world_saigon_rooftop_skyline", "open_world_dalat_pine_villa", "open_world_halong_floating_village",
    "open_world_penthouse_office", "open_world_courtroom", "open_world_comedy_market", "bankvault",
    "gameshow", "gallery", "open_world_carnival_ferris", "open_world_livingroom",
    "open_world_classroom", "office", "open_world_cafe", "open_world_vietnam_street", "open_world_vietnam_bakery_inside",
  ],
  science_mystery: [
    "open_world_halong_floating_village", "open_world_dalat_pine_villa", "lang_que_mua_gat_v54", "open_world_underwater_ocean", "open_world_snow_mountain",
    "open_world_tropical_beach", "open_world_camp_forest", "open_world_spaceport", "cockpit", "deck", "railway", "open_world_workshop", "open_world_park",
  ],
  whatif: [
    "lang_que_mua_gat_v54", "open_world_hoian_lantern_river", "open_world_marathon_city", "open_world_saigon_rooftop_skyline", "open_world_halong_floating_village", "open_world_dalat_pine_villa",
    "open_world_carnival_ferris", "open_world_tropical_beach", "open_world_snow_mountain",
    "open_world_penthouse_office", "open_world_temple_bamboo", "open_world_school_track",
    "open_world_comedy_market", "open_world_livingroom", "open_world_village", "open_world_park", "open_world_cafe", "open_world_vietnam_street",
  ],
  scifi: [
    "open_world_saigon_rooftop_skyline", "open_world_spaceport", "open_world_penthouse_office",
    "open_world_white_room_billion", "open_world_underwater_ocean", "open_world_carnival_ferris",
    "open_world_workshop", "cockpit", "open_world_night_neon", "open_world_rooftop_sunset", "open_world_city",
  ],
  horror: [
    "open_world_hoian_lantern_river", "open_world_dalat_pine_villa", "open_world_temple_bamboo", "open_world_haunted_house",
    "open_world_dark_forest", "open_world_vietnam_alley", "open_world_subway_train",
    "open_world_detective_office", "open_world_hospital", "open_world_camp_forest", "open_world_bunker_shelter", "open_world_night_neon",
  ],
};

export const DARK_HORROR_LOCATIONS = new Set([
  "open_world_cyber_lab",
  "open_world_haunted_house",
  "open_world_elevator_13",
  "open_world_bunker_shelter",
  "open_world_dark_forest",
]);

export const DARK_HORROR_LIGHTS = new Set(["horror_moon", "night", "noir_detective"]);

export const ALLOWED_PROPS = [
  // Rich 3D furniture & interactive props
  "magic_lantern_3d",
  "lotus_candle_3d",
  "door",
  "blast_door_3d",
  "desk",
  "table",
  "coffee_table",
  "ceramic_mug_3d",
  "biscuit_jar_3d",
  "book_stack_3d",
  "chair",
  "sofa",
  "bench",
  "crate",
  "clock",
  "bookshelf",
  "fountain",
  "car",
  "bicycle",
  "telescope_3d",
  "campfire_3d",
  "chalkboard_3d",
  "surfboard_3d",
  "money_pile_3d",
  "safe_vault_3d",
  "treasure_chest_3d",
  "iron_chest_3d",
  "scoreboard_3d",
  "mystery_button_3d",
  "glass_pedestal_3d",
  "security_cam_3d",
  "cable_run_3d",
  "speaker_3d",
  "monitor_wall_3d",
  "invitation_card_3d",
  "envelope_3d",
  "note_card_3d",
  "key_3d",
  "coin_gold_3d",
  "briefcase",
  "briefcase_3d",
  "prize_table_3d",
  "trophy_3d",
  "water_bottle_3d",
  "camera_tripod",
  // Crisp 2D billboard / handheld storytelling props
  "phone",
  "laptop",
  "book",
  "paper",
  "trophy",
  "magnifier",
  "camera",
  "megaphone",
  "map",
  "globe",
  "cup",
  "guitar",
  "flashlight_prop",
  "walkietalkie",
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
  "orbit",
  "tracking",
] as const;

const PROMPT_SAFE_TRANSITIONS = ["cut", "whipLeft", "whipRight", "whipUp", "matchCut"] as const;
const PROMPT_SAFE_SFX = SFX.filter((s) => !NIGHT_MOODY_BLACKLIST_SFX.has(s));
const UGLY_CLUTTER_FX = new Set([
  "scanlines", "metallicGlint", "spotlight", "darken", "redtint", "bluetint", "glitch",
  "hearts", "magicCircle", "portalSwirl", "glowUp", "heartbeatEcg", "comicBam", "shockwave",
]);
const PROMPT_BRIGHT_FX = [
  "dust", "godrays", "leaves", "petals", "rain", "snow", "fireflies", "embers",
  "bokeh", "speedlines", "debris", "smoke", "ripples", "bubbles", "lensflare", "redSiren",
] as const;
const PROMPT_HORROR_FX = [
  "fogCrawl", "vignettePulse", "bloodVignette", "rain", "lightning", "dust", "debris", "smoke", "spotlightScan",
] as const;
const PROMPT_SAFE_FX = FX.filter(
  (f) => !NIGHT_MOODY_TRAP_FX.has(f) && !NIGHT_MOODY_BLACKLIST_SFX.has(f) && !UGLY_CLUTTER_FX.has(f),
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
  "toggleLight",
] as const;

const VALID_POSES = new Set<string>(POSES);
const VALID_EXPRESSIONS = new Set<string>(EXPRESSIONS);
const VALID_SFX = new Set<string>(SFX);
const VALID_FX = new Set<string>([...FX, ...Object.keys(CUSTOM_FX_REGISTRY)]);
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
const DEFAULT_CAST_COLORS = ["#2d5ea8", "#a35e22", "#3f7a52", "#b84a42"];

const STORY_ALLOWED_KEYS = new Set([
  "title", "format", "voice", "rate", "music", "noTransitionSfx", "loopBack", "cleanMode", "burnCaptions", "seriesTag", "characterStyle", "cast", "shots",
]);
const CHAR_ALLOWED_KEYS = new Set([
  "name", "color", "outfit", "hair", "hairColor", "hat", "hatColor", "skin",
  "tie", "bowtie", "badge", "mustache", "beard", "glasses", "build", "lashes", "species", "accentColor",
]);
const SHOT_ALLOWED_KEYS = new Set([
  "say", "bg", "location", "time", "light", "grade", "tint", "wall",
  "actors", "props", "framing", "focus", "setups", "camera",
  "camAngle", "lens", "camFov", "camRoll", "camSpeed", "camStart", "camDuration", "camEase", "camOffset", "camShake",
  "transitionFrames", "fx", "beats", "sfx", "transition", "quote", "worldFx", "worldRule", "events", "gravityMode", "narrativeMode",
  "silenceDrop", "voiceOverride", "whisper", "insert", "crowd",
]);
const ACTOR_ALLOWED_KEYS = new Set([
  "id", "x", "z", "pose", "expression", "facing", "holding", "holdingLabel", "bibNumber",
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

export function loadStudioConfig(): StudioConfig {
  const defaults: StudioConfig = {
    enabled: true,
    mode: "auto_24_7",
    targetBufferVideos: 14,
    videosPerDay: 2,
    publishSlotsVN: ["11:15", "20:30"],
    preferredGenres: [...GENRE_ROTATION],
    renderProfile: "balanced_1080p",
    outputFps: 60,
    burnCaptions: true,
    autoRetryOnFail: true,
    maxDailyRetries: 3,
    autoCommentAfterPublish: true,
    autoSelfHeal: true,
    autoSelfTrain: true,
    autoResearch: true,
    autoCiHeal: true,
    autoAbTitle: true,
    queue: [],
  };
  const raw = readJsonSafe<Partial<StudioConfig>>(STUDIO_CONFIG_PATH);
  if (!raw || typeof raw !== "object") return defaults;
  const preferredGenres = Array.isArray(raw.preferredGenres)
    ? raw.preferredGenres.filter((g): g is Genre => (GENRE_ROTATION as readonly string[]).includes(String(g)))
    : defaults.preferredGenres;
  const publishSlotsVN = Array.isArray(raw.publishSlotsVN)
    ? raw.publishSlotsVN.filter((s): s is string => typeof s === "string" && /^\d{1,2}:\d{2}$/.test(s.trim()))
    : defaults.publishSlotsVN;
  return {
    ...defaults,
    ...raw,
    videosPerDay: Math.max(1, Math.min(3, Number(raw.videosPerDay) || 1)),
    preferredGenres: preferredGenres.length > 0 ? preferredGenres : defaults.preferredGenres,
    publishSlotsVN: publishSlotsVN.length > 0 ? publishSlotsVN : defaults.publishSlotsVN,
    renderProfile: raw.renderProfile === "ultra_1080p" ? "ultra_1080p" : "balanced_1080p",
    outputFps: raw.outputFps === 30 ? 30 : 60,
    burnCaptions: raw.burnCaptions !== false,
    autoSelfHeal: raw.autoSelfHeal !== false,
    autoSelfTrain: raw.autoSelfTrain !== false,
    autoResearch: raw.autoResearch !== false,
    autoCiHeal: raw.autoCiHeal !== false,
    autoAbTitle: raw.autoAbTitle !== false,
    queue: Array.isArray(raw.queue) ? raw.queue : [],
  };
}

export function saveStudioConfig(cfg: StudioConfig): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  writeJsonAtomic(STUDIO_CONFIG_PATH, { ...cfg, updatedAt: new Date().toISOString() });
}

export function pickNextGenre(
  argGenre: string | undefined,
  history: PublishedHistory,
  allowedGenres?: readonly Genre[],
  genreWeightsOverride?: Record<string, number>,
): Genre {
  if (argGenre && (GENRE_ROTATION as readonly string[]).includes(argGenre)) {
    return argGenre as Genre;
  }
  const rotation: readonly Genre[] =
    allowedGenres && allowedGenres.length > 0
      ? allowedGenres.filter((g) => (GENRE_ROTATION as readonly string[]).includes(g))
      : GENRE_ROTATION;
  const activeRotation = rotation.length > 0 ? rotation : GENRE_ROTATION;
  const uploaded = history.entries.filter((e) => Boolean(e.videoId));
  const pool = uploaded.length > 0 ? uploaded : history.entries;
  const lastGenre = pool.length > 0 ? pool[pool.length - 1].genre : null;
  const counts = new Map<Genre, number>();
  const lastIdx = new Map<Genre, number>();
  for (const g of activeRotation) {
    counts.set(g, 0);
    lastIdx.set(g, -1);
  }
  pool.forEach((e, idx) => {
    if (counts.has(e.genre)) {
      counts.set(e.genre, (counts.get(e.genre) ?? 0) + 1);
      lastIdx.set(e.genre, idx);
    }
  });

  // Load learned audience performance weights (epsilon-greedy bandit in [0.6, 1.5])
  let weights: Record<string, number> = genreWeightsOverride ?? {};
  if (!genreWeightsOverride) {
    try {
      const memPath = path.join(STATE_DIR, "agent-training-memory.json");
      if (fs.existsSync(memPath)) {
        const mem = JSON.parse(fs.readFileSync(memPath, "utf8")) as { recommendedGenreWeights?: Record<string, number> };
        weights = mem.recommendedGenreWeights ?? {};
      }
    } catch {
      weights = {};
    }
  }

  return [...activeRotation].sort((a, b) => {
    // Hard anti-repeat guard: never pick the exact same genre twice in a row when >1 genre is enabled
    if (activeRotation.length > 1) {
      if (a === lastGenre && b !== lastGenre) return 1;
      if (b === lastGenre && a !== lastGenre) return -1;
    }
    const wa = Math.max(0.6, Math.min(1.5, Number(weights[a]) || 1.0));
    const wb = Math.max(0.6, Math.min(1.5, Number(weights[b]) || 1.0));
    const effA = (counts.get(a) ?? 0) / wa;
    const effB = (counts.get(b) ?? 0) / wb;
    if (Math.abs(effA - effB) > 0.12) return effA - effB;
    const dl = (lastIdx.get(a) ?? -1) - (lastIdx.get(b) ?? -1);
    if (dl !== 0) return dl;
    return activeRotation.indexOf(a) - activeRotation.indexOf(b);
  })[0];
}

/**
 * Data-driven Vietnam Golden Hour scheduler based on @moitoimotchuyenofficial's live performance:
 * - Horror: ALWAYS 20:30 VN (peak midnight/bedtime horror window — channel #1 hit got 9,228 views on Wed 20:48!)
 * - Sci-Fi / What-If:
 *   - Wed (3) & Fri (5): 20:30 VN (midweek & Friday night peak)
 *   - Sun (0): 11:15 VN (Sunday lunch Shorts surge — channel hit 2,103 views at Sun 11:00!)
 *   - Mon/Tue/Thu/Sat (1,2,4,6): 19:00 VN (prime-time dinner peak — channel #2 hit got 4,770 views at Sat 19:00!)
 * Users can override via --slot=HH:MM (e.g. --slot=20:30) or configure multi-video-per-day slots in state/studio-config.json.
 */
export function pickSmartPeakSlotVN(
  genre: Genre,
  history: PublishedHistory,
  slotOverride = "auto",
  now: Date = new Date(),
  minLeadHours = 2,
  scheduleOpts?: { videosPerDay?: number; preferredSlots?: string[] },
): { vnIso: string; utcIso: string; labelVN: string; dateKey: string; reason: string } {
  const minUtcMs = now.getTime() + minLeadHours * 3600 * 1000;
  const videosPerDay = Math.max(1, Math.min(3, scheduleOpts?.videosPerDay ?? 1));
  const uploadedScheduled = history.entries.filter((e) => Boolean(e.videoId && e.scheduledAtVN));
  // Only dates with an actual uploaded videoId reserve a slot (skip-upload runs don't block real schedules)
  const takenDates = new Set(uploadedScheduled.map((e) => e.scheduledAtVN!.slice(0, 10)));
  const takenDateSlots = new Set(uploadedScheduled.map((e) => e.scheduledAtVN!.slice(0, 16)));
  const countByDate = new Map<string, number>();
  for (const e of uploadedScheduled) {
    const dk = e.scheduledAtVN!.slice(0, 10);
    countByDate.set(dk, (countByDate.get(dk) ?? 0) + 1);
  }

  const customMatch = /^(\d{1,2}):(\d{2})$/.exec(slotOverride.trim());
  const weekdayVN = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const vnNow = toVnParts(now);
  const pad = (n: number) => String(n).padStart(2, "0");

  for (let offset = 0; offset < 60; offset++) {
    const probe = new Date(Date.UTC(vnNow.year, vnNow.month - 1, vnNow.day + offset, 12, 0, 0) - 7 * 3600 * 1000);
    const p = toVnParts(probe);
    if (videosPerDay <= 1 && takenDates.has(p.dateKey)) continue;
    if ((countByDate.get(p.dateKey) ?? 0) >= videosPerDay) continue;

    const candidates: Array<{ hour: number; minute: number; reason: string }> = [];
    if (customMatch) {
      candidates.push({
        hour: Math.max(0, Math.min(23, Number(customMatch[1]))),
        minute: Math.max(0, Math.min(59, Number(customMatch[2]))),
        reason: `Khung giờ tùy chọn ${slotOverride} VN`,
      });
    } else if (videosPerDay > 1 && scheduleOpts?.preferredSlots && scheduleOpts.preferredSlots.length > 0) {
      for (const rawSlot of scheduleOpts.preferredSlots) {
        const m = /^(\d{1,2}):(\d{2})$/.exec(rawSlot.trim());
        if (!m) continue;
        candidates.push({
          hour: Math.max(0, Math.min(23, Number(m[1]))),
          minute: Math.max(0, Math.min(59, Number(m[2]))),
          reason: `Lịch tự động ${videosPerDay} video/ngày — khung ${rawSlot.trim()} VN`,
        });
      }
      // Prefer late evening golden hour for horror (9,228-view peak) and earliest open slot otherwise
      candidates.sort((a, b) =>
        genre === "horror"
          ? b.hour * 60 + b.minute - (a.hour * 60 + a.minute)
          : a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
      );
    } else if (genre === "horror") {
      candidates.push({
        hour: 20,
        minute: 30,
        reason: "Khung vàng Kinh Dị Đêm Khuya (top 1 kênh: 9.228 view lúc 20:48)",
      });
    } else if (p.dayOfWeek === 3 || p.dayOfWeek === 5) {
      candidates.push({
        hour: 20,
        minute: 30,
        reason: "Khung vàng tối Thứ 4 / Thứ 6 (cao điểm Shorts giải trí)",
      });
    } else if (p.dayOfWeek === 0) {
      candidates.push({
        hour: 11,
        minute: 15,
        reason: "Khung vàng trưa Chủ Nhật (đã đạt 2.103 view lúc 11:00 CN)",
      });
    } else {
      candidates.push({
        hour: 19,
        minute: 0,
        reason: "Khung vàng Giờ Cơm Tối (top 2 kênh: 4.770 view lúc 19:00)",
      });
    }

    for (const c of candidates) {
      const slot = makeVnSlot(p.year, p.month, p.day, c.hour, c.minute);
      if (slot.utcMs < minUtcMs) continue;
      if (takenDateSlots.has(slot.vnIso.slice(0, 16))) continue;
      return {
        vnIso: slot.vnIso,
        utcIso: slot.utcIso,
        dateKey: slot.dateKey,
        labelVN: `${pad(c.hour)}:${pad(c.minute)} ${weekdayVN[p.dayOfWeek]}, ${pad(p.day)}/${pad(p.month)}/${p.year} (GMT+7)`,
        reason: c.reason,
      };
    }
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
  suitcase: "briefcase_3d",
  vali: "briefcase_3d",
  prize_table: "prize_table_3d",
  award_table: "prize_table_3d",
  trophy_prop: "trophy_3d",
  gold_trophy: "trophy_3d",
  safe: "safe_vault_3d",
  vault: "safe_vault_3d",
  chest: "iron_chest_3d",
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

const INDOOR_OR_DARK_GODRAY_BLOCK_LOCS = new Set([
  "open_world_cafe",
  "open_world_courtroom",
  "open_world_classroom",
  "open_world_livingroom",
  "open_world_penthouse_office",
  "open_world_school_corridor",
  "open_world_hospital",
  "open_world_workshop",
  "open_world_white_room_billion",
  "open_world_night_neon",
  "open_world_vietnam_alley",
  "open_world_detective_office",
  "open_world_subway_train",
  "open_world_dark_forest",
  "open_world_haunted_house",
  "open_world_bunker_shelter",
  "open_world_elevator_13",
  "open_world_cyber_lab",
  "open_world_underwater_ocean",
  "gallery",
  "office",
  "bankvault",
  "gameshow",
  "cockpit",
  "palace132",
  "temple",
]);
const NIGHT_GODRAY_BLOCK_LIGHTS = new Set(["night", "cyberpunk", "horror_moon", "noir_detective"]);
const OUTDOOR_BARE_STREET_LOCS = new Set([
  "open_world_city",
  "open_world_night_neon",
  "open_world_vietnam_alley",
  "open_world_dark_forest",
  "open_world_underwater_ocean",
  "open_world_tropical_beach",
  "open_world_desert_island",
  "open_world_snow_mountain",
  "street",
  "railway",
  "desert",
]);
const CAFE_TABLETOP_PROPS = new Set(["ceramic_mug_3d", "biscuit_jar_3d"]);
const SUPPORT_SURFACE_PROPS = new Set(["table", "desk", "coffee_table", "bench", "crate"]);
const GENERIC_OR_WAVING_POSES = new Set([
  "stand", "talk", "wave", "point", "pointUp", "pointBrain", "hero", "armsUp",
  "barricade", "reachGlass", "crossed", "dodge", "protect", "freeze", "lookL", "lookR",
]);
const DRY_COAST_LOCS = new Set(["open_world_tropical_beach", "open_world_desert_island", "open_world_harbor"]);

const UNDERWATER_BIOME_RE = /(đáy biển|dưới đáy|rãnh mariana|dưới nước|đáy đại dương|áp suất nước|lặn xuống|dưới biển sâu)/i;
const SWIM_ACTION_RE = /(bơi lội|đang bơi|bơi xuống|bơi lên|lặn sâu|lặn xuống|dưới đáy biển|dưới nước)/i;
const FALL_ACTION_RE = /(ngã sóng soài|ngã nhào|ngã xuống|trượt ngã|vấp ngã|té ngã|rơi tự do|rơi xuống|lộn nhào)/i;
const RUN_ACTION_RE = /(chạy thục mạng|bỏ chạy|chạy trốn|chạy bán sống|chạy nước rút|lao vút|lao đi|phóng vút|phóng đi|đuổi theo|trượt dài|chạy thật nhanh|chạy ngay)/i;
const CROUCH_PICK_ACTION_RE = /(cúi xuống nhặt|cúi người nhặt|nhặt chiếc|nhặt lên từ sàn|cúi sát sàn|quỳ xuống nhặt)/i;
const WAVE_JUSTIFIED_RE = /(vẫy tay|chào |xin chào|tạm biệt|ra hiệu)/i;
const BARRICADE_JUSTIFIED_RE = /(chặn cửa|đóng sập|giữ cửa|đẩy cửa|chống cửa|cản cửa|tì cửa)/i;
const GLASS_JUSTIFIED_RE = /(cửa kính|tấm kính|cửa sổ|màn hình|với tay|chạm kính|đập kính)/i;
const ARMSUP_JUSTIFIED_RE = /(giơ hai tay|giơ tay lên|đầu hàng|hoan hô|ăn mừng|chiến thắng|hét lên)/i;
const SMILE_POSITIVE_RE = /(mỉm cười|cười tươi|cười toe|cười phá|vui vẻ|hí hửng|phấn khích|thở phào|nhẹ nhõm|hài lòng)/i;
const CONTRAST_OR_FEAR_RE = /(nhưng|bỗng|đột nhiên|chợt|tuy nhiên|nhưng rồi|hốt hoảng|kinh hoàng|sợ hãi|khóc|hoảng loạn|giật mình|tái mặt)/i;
const PANIC_FEAR_RE = /(hốt hoảng|kinh hoàng|hoảng loạn|sợ hãi|rùng mình|tái mặt|chết khiếp|run rẩy)/i;
const POSITIVE_CONTRAST_RE = /(nhưng|bỗng|mỉm cười|cười|thở phào|nhẹ nhõm|may mắn)/i;

/**
 * v23 Deterministic 1:1 Narration-to-Action Auto-Choreographer:
 * Enforces physical alignment between Vietnamese narration (`say`) and rendered visuals:
 *   - Biome coherence (deep ocean narration never plays on sunny beach)
 *   - Strips misplaced indoor/night `godrays` and stray outdoor street mugs
 *   - Enforces swim/fall/run/crouchPick poses + real `moveTo` locomotion
 *   - Eliminates random arm-waving (`wave`, `barricade`, `reachGlass`, `armsUp`)
 *   - Enforces expression-to-tone consistency (never crying while smiling)
 *   - Clamps two-actor horizontal framing cleanly inside 9:16 safe margins `[0.28, 0.72]`
 */
export function alignShotActionToNarration(s: Record<string, unknown>, lib: LoadedLibrary): void {
  const sayStr = String(s.say ?? "");
  let locName = typeof s.location === "string" ? s.location.trim() : "";

  // 1. Deep underwater biome fix: never depict deep ocean/trench narration on a sunny beach
  if (UNDERWATER_BIOME_RE.test(sayStr) && DRY_COAST_LOCS.has(locName)) {
    locName = "open_world_underwater_ocean";
    s.location = locName;
    const fxArr = Array.isArray(s.fx) ? (s.fx as string[]) : [];
    const nextFx = fxArr.filter((f) => f !== "godrays");
    if (!nextFx.includes("bubbles")) nextFx.push("bubbles");
    s.fx = nextFx;
  }

  // 2. Strip sunlight godrays indoors, underwater, or at night/cyberpunk/horror lighting
  const locObj = locName ? lib.locations.find((l) => l.name === locName) : undefined;
  const isIndoorLoc = locObj ? sceneryOf(locObj, lib.objects).indoor : false;
  const lightName = typeof s.light === "string" ? s.light : "";
  const blockGodrays =
    isIndoorLoc ||
    INDOOR_OR_DARK_GODRAY_BLOCK_LOCS.has(locName) ||
    NIGHT_GODRAY_BLOCK_LIGHTS.has(lightName);
  if (blockGodrays) {
    if (Array.isArray(s.fx)) {
      s.fx = (s.fx as string[]).filter((f) => f !== "godrays");
    }
    if (Array.isArray(s.beats)) {
      for (const b of s.beats as Array<Record<string, unknown>>) {
        if (b.fx === "godrays") delete b.fx;
      }
    }
  }

  // 3. Remove misplaced cafe props (mugs/biscuit jars) sitting randomly on bare outdoor streets
  const eventsArr = Array.isArray(s.events) ? (s.events as Array<Record<string, unknown>>) : [];
  const referencedPropIds = new Set(
    eventsArr
      .flatMap((ev) => [ev.target, ev.triggerTarget])
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.split(".")[0]),
  );
  if (Array.isArray(s.props) && OUTDOOR_BARE_STREET_LOCS.has(locName)) {
    const propsArr = s.props as Array<Record<string, unknown>>;
    const hasSupportSurface = propsArr.some((p) => SUPPORT_SURFACE_PROPS.has(String(p.type ?? "")));
    const mentionsDrinkOrSnack = /(cốc|tách|ly |cà phê|trà|bánh quy|lọ bánh)/i.test(sayStr);
    if (!hasSupportSurface && !mentionsDrinkOrSnack) {
      s.props = propsArr.filter((p) => {
        const ptype = String(p.type ?? "");
        const pid = String(p.id ?? "");
        return !CAFE_TABLETOP_PROPS.has(ptype) || referencedPropIds.has(pid);
      });
    }
  }

  const actorsArr = Array.isArray(s.actors) ? (s.actors as Array<Record<string, unknown>>) : [];
  if (actorsArr.length === 0) return;
  const beatsArr = Array.isArray(s.beats) ? (s.beats as Array<Record<string, unknown>>) : [];
  const eventActorIds = new Set(
    eventsArr.map((ev) => String(ev.actor ?? "")).filter(Boolean),
  );
  const tokens = tokenize(sayStr);

  // 4. Strip unjustified arm-waving / cliché poses across all actors & beats
  const sanitizeWavingPose = (pose: unknown, isTalking: boolean, expr: unknown): string | undefined => {
    if (typeof pose !== "string") return undefined;
    if (pose === "wave" && !WAVE_JUSTIFIED_RE.test(sayStr)) return isTalking ? "talk" : "inspect";
    if (pose === "barricade" && !BARRICADE_JUSTIFIED_RE.test(sayStr)) {
      return expr === "scared" || expr === "terrified" || expr === "worried" ? "shiver" : "inspect";
    }
    if (pose === "reachGlass" && !GLASS_JUSTIFIED_RE.test(sayStr)) return "inspect";
    if (pose === "armsUp" && !ARMSUP_JUSTIFIED_RE.test(sayStr)) {
      return expr === "shocked" || expr === "terrified" || expr === "scared" ? "shockJump" : "point";
    }
    return pose;
  };
  for (const a of actorsArr) {
    if (typeof a.pose === "string") {
      a.pose = sanitizeWavingPose(a.pose, a.talking === true, a.expression);
    }
  }
  for (const b of beatsArr) {
    if (typeof b.pose === "string") {
      b.pose = sanitizeWavingPose(b.pose, false, b.expression);
    }
  }

  // 5. Physical verb 1:1 choreography (swim, fall, run, crouchPick)
  const lead = actorsArr[0];
  const leadId = String(lead.id ?? "");
  const isUnderwater = locName === "open_world_underwater_ocean" || SWIM_ACTION_RE.test(sayStr);

  if (isUnderwater) {
    actorsArr.forEach((a, idx) => {
      const aid = String(a.id ?? "");
      if (a.seated === true || eventActorIds.has(aid)) return;
      const curPose = String(a.pose ?? "stand");
      if (!["swim", "treadWater", "fall", "dive", "cower"].includes(curPose)) {
        a.pose = idx === 0 || /(cùng bơi|cả hai.*bơi|đuổi)/i.test(sayStr) ? "swim" : "treadWater";
      }
      if (a.pose === "swim" && typeof a.moveTo !== "number") {
        const x0 = typeof a.x === "number" ? a.x : 0.36;
        const other = actorsArr.find((o) => o !== a && typeof o.x === "number");
        if (other && typeof other.x === "number") {
          // Swim cleanly away from or parallel to co-star so bodies never overlap underwater
          const awayDir = x0 <= other.x ? -1 : 1;
          const target = Math.max(0.20, Math.min(0.80, x0 + awayDir * 0.14));
          if (Math.abs(target - x0) >= 0.10) {
            a.facing = awayDir > 0 ? "right" : "left";
            a.moveTo = Number(target.toFixed(2));
          } else {
            // Both glide forward together in parallel lanes
            a.facing = "right";
            a.moveTo = Number(Math.min(0.46, x0 + 0.12).toFixed(2));
            if (typeof other.moveTo !== "number") {
              other.facing = "right";
              other.moveTo = Number(Math.min(0.82, other.x + 0.12).toFixed(2));
            }
          }
        } else {
          const dir = a.facing === "left" ? -1 : 1;
          a.moveTo = Number(Math.max(0.24, Math.min(0.76, x0 + dir * 0.16)).toFixed(2));
        }
      }
    });
    for (const b of beatsArr) {
      if (typeof b.pose === "string" && ["pointUp", "armsUp", "barricade", "reachGlass", "wave", "cheer", "facepalm", "stand", "walk", "run"].includes(b.pose)) {
        b.pose = "treadWater";
      }
    }
  } else {
    const leadSeated = lead.seated === true || (typeof lead.pose === "string" && (SEATED_POSES as ReadonlySet<string>).has(lead.pose));
    if (!leadSeated && !eventActorIds.has(leadId)) {
      if (FALL_ACTION_RE.test(sayStr)) {
        const alreadyFalls =
          lead.pose === "fall" ||
          beatsArr.some((b) => (b.actor === undefined || b.actor === leadId) && b.pose === "fall");
        if (!alreadyFalls) {
          const cueIdx = tokens.findIndex((tok) => /^(ngã|té|rơi|trượt|vấp|sóng|nhào|lộn)$/i.test(tok));
          if (cueIdx >= 2) {
            const cueWord = tokens[cueIdx];
            const existing = beatsArr.find((b) => (b.actor === undefined || b.actor === leadId) && b.at === cueWord);
            if (existing) {
              existing.pose = "fall";
              if (!existing.expression || ["happy", "grin", "neutral"].includes(String(existing.expression))) {
                existing.expression = "shocked";
              }
            } else {
              beatsArr.push({ at: cueWord, actor: leadId, pose: "fall", expression: "shocked" });
              s.beats = beatsArr;
            }
          } else if (GENERIC_OR_WAVING_POSES.has(String(lead.pose ?? "stand"))) {
            lead.pose = "fall";
          }
        }
      } else if (RUN_ACTION_RE.test(sayStr)) {
        if (GENERIC_OR_WAVING_POSES.has(String(lead.pose ?? "stand"))) {
          lead.pose = /(đua|nước rút|vượt mặt)/i.test(sayStr) ? "sprintRace" : "run";
        }
        const x0 = typeof lead.x === "number" ? lead.x : 0.32;
        if (typeof lead.moveTo !== "number" || Math.abs(lead.moveTo - x0) < 0.14) {
          const goRight = x0 <= 0.50;
          lead.facing = goRight ? "right" : "left";
          lead.moveTo = Number((goRight ? Math.min(0.74, x0 + 0.24) : Math.max(0.26, x0 - 0.24)).toFixed(2));
        }
      } else if (CROUCH_PICK_ACTION_RE.test(sayStr)) {
        if (GENERIC_OR_WAVING_POSES.has(String(lead.pose ?? "stand"))) {
          lead.pose = "crouchPick";
        }
      }
    }
  }

  // 6. Emotion consistency guard (never cry during cheerful smiling lines; never grin during terror)
  const isPurePositive = SMILE_POSITIVE_RE.test(sayStr) && !CONTRAST_OR_FEAR_RE.test(sayStr);
  const isPurePanic = PANIC_FEAR_RE.test(sayStr) && !POSITIVE_CONTRAST_RE.test(sayStr);
  if (isPurePositive) {
    const sadOrFear = new Set(["cry", "terrified", "furious", "scared", "sad"]);
    for (const a of actorsArr) {
      if (typeof a.expression === "string" && sadOrFear.has(a.expression)) a.expression = "happy";
    }
    for (const b of beatsArr) {
      if (typeof b.expression === "string" && sadOrFear.has(b.expression)) b.expression = "grin";
    }
  } else if (isPurePanic) {
    const cheerful = new Set(["happy", "grin", "laugh", "starstruck"]);
    for (const a of actorsArr) {
      if (typeof a.expression === "string" && cheerful.has(a.expression)) a.expression = "scared";
    }
    for (const b of beatsArr) {
      if (typeof b.expression === "string" && cheerful.has(b.expression)) b.expression = "terrified";
    }
  }

  // 7. 9:16 safe two-actor framing clamp (prevent co-stars from being cropped at screen edges)
  if (actorsArr.length === 2) {
    const [a0, a1] = actorsArr;
    const hasWalkOut = eventsArr.some(
      (ev) =>
        (ev.action === "walk" || ev.action === "step") &&
        typeof ev.targetX === "number" &&
        (ev.targetX < 0.22 || ev.targetX > 0.78),
    );
    const x0 = typeof a0.x === "number" ? a0.x : 0.34;
    const x1 = typeof a1.x === "number" ? a1.x : 0.66;
    const offscreenIntent =
      Boolean(a0.enter || a0.exit || a1.enter || a1.exit) ||
      x0 < 0.05 ||
      x0 > 0.95 ||
      x1 < 0.05 ||
      x1 > 0.95 ||
      hasWalkOut;
    if (!offscreenIntent) {
      let cx0 = Math.max(0.28, Math.min(0.72, x0));
      let cx1 = Math.max(0.28, Math.min(0.72, x1));
      if (Math.abs(cx0 - cx1) < 0.24) {
        if (cx0 <= cx1) {
          cx0 = 0.34;
          cx1 = 0.66;
        } else {
          cx0 = 0.66;
          cx1 = 0.34;
        }
      }
      a0.x = Number(cx0.toFixed(2));
      a1.x = Number(cx1.toFixed(2));
      if (typeof a0.moveTo === "number") a0.moveTo = Number(Math.max(0.24, Math.min(0.76, a0.moveTo)).toFixed(2));
      if (typeof a1.moveTo === "number") a1.moveTo = Number(Math.max(0.24, Math.min(0.76, a1.moveTo)).toFixed(2));
    }
  }

  // 8. v32 ShotDirector 1:1 Narration-to-Visual Compiler (auto-binds narrated buttons, notes, money, keys, alarms, pressButton IK, document inserts, indoor/outdoor sets & 9:16 actor-prop proximity!)
  compileShotVisualSync(s, {
    valid2dProps: VALID_PROPS_2D,
    objects: lib.objects,
    locations: lib.locations,
  });

  // 8b. v50 Real-Video Defect Guards:
  //   - Never pressButton on a camera_tripod (no button — actor poked the tripod leg!).
  //   - Seat ground-level laptop / computer / book_stack_3d on a desk so they never sit on bare concrete behind subtitles.
  const finalProps = Array.isArray(s.props) ? (s.props as Array<Record<string, unknown>>) : [];
  const finalEvents = Array.isArray(s.events) ? (s.events as Array<Record<string, unknown>>) : [];
  const tripodIds = new Set(finalProps.filter((p) => p.type === "camera_tripod").map((p) => String(p.id ?? "")));
  if (tripodIds.size > 0 && finalEvents.length > 0) {
    s.events = finalEvents.filter((ev) => !(ev.action === "pressButton" && tripodIds.has(String(ev.target ?? ""))));
  }
  const NEEDS_DESK = new Set(["laptop", "computer", "book_stack_3d"]);
  const HAS_SURFACE = new Set(["desk", "table", "counter", "bar_counter", "coffee_table", "workbench", "prize_table_3d", "dining_table", "crate", "shelf"]);
  const screenProp = finalProps.find((p) => NEEDS_DESK.has(String(p.type ?? "")) && !p.y);
  if (screenProp && !finalProps.some((p) => HAS_SURFACE.has(String(p.type ?? ""))) && finalProps.length < 4) {
    finalProps.unshift({
      id: "auto_desk",
      type: "desk",
      x: typeof screenProp.x === "number" ? screenProp.x : 0.62,
      z: typeof screenProp.z === "number" ? screenProp.z : 0.48,
      scale: 0.92,
      rotate: 0,
      glow: false,
      enter: "none",
      float: false,
      count: 1,
    });
    s.props = finalProps;
  }
  // Ensure lead actor faces interactive laptop/monitor prop instead of facing front away from it!
  if (screenProp && actorsArr.length === 1 && typeof screenProp.x === "number" && typeof actorsArr[0].x === "number") {
    const dxProp = screenProp.x - actorsArr[0].x;
    if (Math.abs(dxProp) > 0.08 && (!actorsArr[0].facing || actorsArr[0].facing === "front")) {
      actorsArr[0].facing = dxProp > 0 ? "right" : "left";
    }
  }
}

const IN_WORLD_VI_PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bTOP\s+SECRET\b/gi, "TUYỆT MẬT"],
  [/\bDO\s+NOT\s+ENTER\b/gi, "CẤM VÀO"],
  [/\bNO\s+ENTRY\b/gi, "CẤM VÀO"],
  [/\bKEEP\s+OUT\b/gi, "CẤM VÀO"],
  [/\bDO\s+NOT\s+TOUCH\b/gi, "CẤM CHẠM"],
  [/\bDON['’]?T\s+TOUCH\b/gi, "CẤM CHẠM"],
  [/\bDO\s+NOT\s+PRESS\b/gi, "ĐỪNG BẤM"],
  [/\bDON['’]?T\s+PRESS\b/gi, "ĐỪNG BẤM"],
  [/\bEMERGENCY\s+EXIT\b/gi, "LỐI THOÁT HIỂM"],
  [/\bACCESS\s+DENIED\b/gi, "TỪ CHỐI TRUY CẬP"],
  [/\bACCESS\s+GRANTED\b/gi, "CHO PHÉP TRUY CẬP"],
  [/\bBREAKING\s+NEWS\b/gi, "TIN NÓNG"],
  [/\bMINI\s+MART\b/gi, "TẠP HÓA"],
  [/\bCARD\s+ROOM\b/gi, "PHÒNG BÀI"],
  [/\bGAME\s+OVER\b/gi, "THUA CUỘC"],
  [/\bVIP\s+ONLY\b/gi, "CHỈ DÀNH CHO VIP"],
  [/\bSTAFF\s+ONLY\b/gi, "CHỈ NHÂN VIÊN"],
  [/\bSOLD\s+OUT\b/gi, "HẾT HÀNG"],
  [/\bNO\s+PARKING\b/gi, "CẤM ĐỖ XE"],
  [/\bFOR\s+SALE\b/gi, "CẦN BÁN"],
  [/\bFREE\s+WIFI\b/gi, "WIFI MIỄN PHÍ"],
  [/\bRED\s+BUTTON\b/gi, "NÚT ĐỎ"],
  [/\bPRESS\s+ME\b/gi, "BẤM VÀO ĐÂY"],
  [/\bWARNING\b/gi, "CẢNH BÁO"],
  [/\bDANGER\b/gi, "NGUY HIỂM"],
  [/\bCAUTION\b/gi, "CHÚ Ý"],
  [/\bFINISH\b/gi, "VỀ ĐÍCH"],
  [/\bSTART\b/gi, "XUẤT PHÁT"],
  [/\bSTOP\b/gi, "DỪNG"],
  [/\bEXIT\b/gi, "LỐI RA"],
  [/\bOPEN\b/gi, "MỞ CỬA"],
  [/\bCLOSED\b/gi, "ĐÓNG CỬA"],
  [/\bPOLICE\b/gi, "CẢNH SÁT"],
  [/\bSHERIFF\b/gi, "CẢNH SÁT"],
  [/\bHOSPITAL\b/gi, "BỆNH VIỆN"],
  [/\bSCHOOL\b/gi, "TRƯỜNG HỌC"],
  [/\bBANK\b/gi, "NGÂN HÀNG"],
  [/\bHOTEL\b/gi, "KHÁCH SẠN"],
  [/(?<![\p{L}\p{N}])CAF[EÉ](?![\p{L}\p{N}])/giu, "CÀ PHÊ"],
  [/\bCOFFEE\b/gi, "CÀ PHÊ"],
  [/\bMENU\b/gi, "THỰC ĐƠN"],
  [/\bTICKET\b/gi, "VÉ MỜI"],
  [/\bMARKET\b/gi, "CHỢ"],
  [/\bSTORE\b/gi, "CỬA HÀNG"],
  [/\bSHOP\b/gi, "CỬA HÀNG"],
  [/\bOFFICE\b/gi, "VĂN PHÒNG"],
  [/\bSALOON\b/gi, "QUÁN RƯỢU"],
  [/\bBARBER\b/gi, "CẮT TÓC"],
  [/\bSUBWAY\b/gi, "TÀU ĐIỆN"],
  [/\bSTATION\b/gi, "NHÀ GA"],
  [/\bAIRPORT\b/gi, "SÂN BAY"],
  [/\bSECURITY\b/gi, "BẢO VỆ"],
  [/\bSECRET\b/gi, "BÍ MẬT"],
  [/\bPRIVATE\b/gi, "RIÊNG TƯ"],
  [/\bUNLOCKED\b/gi, "ĐÃ MỞ KHÓA"],
  [/\bLOCKED\b/gi, "ĐÃ KHÓA"],
  [/\bERROR\b/gi, "LỖI"],
  [/\bALERT\b/gi, "BÁO ĐỘNG"],
  [/\bALARM\b/gi, "BÁO ĐỘNG"],
  [/\bSCORE\b/gi, "ĐIỂM"],
  [/\bWINNER\b/gi, "CHIẾN THẮNG"],
  [/\bLOADING\b/gi, "ĐANG TẢI"],
  [/\bBILLIONAIRE\b/gi, "TỶ PHÚ"],
  [/\bCONTRACT\b/gi, "HỢP ĐỒNG"],
  [/\bINVOICE\b/gi, "HÓA ĐƠN"],
  [/\bRECEIPT\b/gi, "HÓA ĐƠN"],
  [/\bPASSWORD\b/gi, "MẬT KHẨU"],
  [/\bMAP\b/gi, "BẢN ĐỒ"],
  [/\bNEWS\b/gi, "TIN TỨC"],
  [/\bLIVE\b/gi, "TRỰC TIẾP"],
  [/\bREC\b/g, "GHI HÌNH"],
  [/\bFLOOR\b/gi, "TẦNG"],
  [/\bROOM\b/gi, "PHÒNG"],
  [/\bLAB\b/gi, "PHÒNG THÍ NGHIỆM"],
  [/\bATM\b/gi, "RÚT TIỀN"],
  [/\bBPM\b/gi, "NHỊP"],
  [/\bMON\b/g, "THỨ 2"],
  [/\bTUE\b/g, "THỨ 3"],
  [/\bWED\b/g, "THỨ 4"],
  [/\bTHU\b/g, "THỨ 5"],
  [/\bFRI\b/g, "THỨ 6"],
  [/\bSAT\b/g, "THỨ 7"],
  [/\bSUN\b/g, "CN"],
  [/^\s*\$\$\$\s*$/g, "TIỀN"],
  [/^\s*\$\s*$/g, "đ"],
];

/**
 * v30 100% Vietnamese In-World Text Enforcer:
 * Translates common English signage/prop/UI labels to crisp Unicode-NFC Vietnamese so no English
 * sign or badge ever leaks into rendered 3D worlds, handheld props, or inserts.
 */
export function localizeInWorldTextToVietnamese(text: string): string {
  let out = text.normalize("NFC").trim();
  if (!out) return out;
  for (const [re, vi] of IN_WORLD_VI_PHRASES) {
    out = out.replace(re, vi);
  }
  return out.replace(/\s+/g, " ").trim().normalize("NFC");
}

/**
 * Normalizes harmless LLM formatting quirks (e.g. cast-as-array, "pullBack"->"pullOut",
 * "footstep"->"footsteps", "idle"->"stand", unknown extra fields) BEFORE strict StorySchema validation.
 */
export function normalizeRawAiStory(
  raw: unknown,
  genre?: Genre,
  opts?: { recentCastCombos?: Set<string> },
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("LLM output must be a JSON object");
  }
  const src = raw as Record<string, unknown>;
  const out = pickKeys(src, STORY_ALLOWED_KEYS);
  // HARD VISUAL STYLE LOCK: always render crisp 2D illustrated characters inside 3D worlds (never plastic round 3D dolls)
  out.characterStyle = "bean2d";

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

  const validHair = new Set<string>(HAIR);
  const validOutfits = new Set<string>(OUTFITS);
  const validHats = new Set<string>(HATS);
  const validBuilds = new Set<string>(BUILDS);
  const validGlasses = new Set<string>(["none", "round", "square", "sunglasses", "sportShades", "heartShades", "monocle"]);

  castEntries.forEach(([id, charObj], idx) => {
    const cleanChar = pickKeys(charObj, CHAR_ALLOWED_KEYS);
    if (typeof cleanChar.color !== "string" || !HEX_COLOR_RE.test(cleanChar.color)) {
      cleanChar.color = DEFAULT_CAST_COLORS[idx % DEFAULT_CAST_COLORS.length];
    }
    for (const colorKey of ["hairColor", "hatColor", "skin", "tie", "bowtie", "accentColor"]) {
      if (cleanChar[colorKey] !== undefined && (typeof cleanChar[colorKey] !== "string" || !HEX_COLOR_RE.test(cleanChar[colorKey] as string))) {
        delete cleanChar[colorKey];
      }
    }
    if (cleanChar.hair !== undefined) {
      cleanChar.hair = mapAlias(
        cleanChar.hair,
        validHair,
        {
          slick: "sideSwept", slicked: "sideSwept", combed: "parted", sideswept: "sideSwept", side_swept: "sideSwept",
          bald: "baldSide", baldside: "baldSide", bald_side: "baldSide", receding: "baldSide",
          buzz: "short", wavy: "curly", pigtails: "braids", twinbraids: "braids",
          afro: "curlyPuff", curlypuff: "curlyPuff", curly_puff: "curlyPuff", puff: "curlyPuff",
          bobcut: "sleekBob", sleekbob: "sleekBob", sleek_bob: "sleekBob",
          shaggy: "wolfCut", wolfcut: "wolfCut", wolf_cut: "wolfCut", mullet: "wolfCut",
          topknot: "ancientTopknot", ancient: "ancientTopknot", ancienttopknot: "ancientTopknot", ancient_topknot: "ancientTopknot",
          twoblock: "twoBlock", two_block: "twoBlock", curtain: "twoBlock", korean: "twoBlock",
          highpuff: "highPuff", high_puff: "highPuff", highbun: "highPuff",
          elvis: "pompadour", quiff: "pompadour",
        },
        "short",
      );
    }
    if (cleanChar.outfit !== undefined) {
      cleanChar.outfit = mapAlias(
        cleanChar.outfit,
        validOutfits,
        {
          coat: "trenchCoat", trench: "trenchCoat", trenchcoat: "trenchCoat", trench_coat: "trenchCoat", overcoat: "trenchCoat",
          blazer: "suit", tuxedo: "suit",
          sweater: "cardigan", knit: "cardigan", pullover: "hoodie",
          striped: "stripedTee", stripedtee: "stripedTee", striped_tee: "stripedTee",
          zip: "zipJacket", zipjacket: "zipJacket", zip_jacket: "zipJacket", windbreaker: "zipJacket",
          aodai: "aoDai", ao_dai: "aoDai", traditional: "aoDai",
          aobaba: "aoBaBa", ao_ba_ba: "aoBaBa", farmer: "aoBaBa", nongdan: "aoBaBa",
          streethoodie: "streetHoodie", street_hoodie: "streetHoodie", streetwear: "streetHoodie",
          chefapron: "chefApron", chef_apron: "chefApron", baker: "chefApron", chef: "chefApron",
          policevn: "policeVn", police_vn: "policeVn", police: "policeVn", cop: "policeVn", security: "policeVn",
          royal: "royalRobe", royalrobe: "royalRobe", royal_robe: "royalRobe", emperor: "royalRobe", king: "royalRobe",
          polo: "shirt", blouse: "shirt", gown: "dress", armor: "uniform",
          casual: "tshirt", sporty: "streetHoodie", athletic: "streetHoodie", vestcoat: "vest", lab: "labcoat",
        },
        "shirt",
      );
    }
    if (cleanChar.hat !== undefined) {
      cleanChar.hat = mapAlias(
        cleanChar.hat,
        validHats,
        { fedora: "bowler", trilby: "bowler", baseball: "cap", baseball_cap: "cap", sunhat: "straw", helmet: "hardhat", beret_hat: "beret", hood: "none", headband: "none", glasses: "none" },
        "none",
      );
    }
    if (cleanChar.build !== undefined) {
      cleanChar.build = mapAlias(
        cleanChar.build,
        validBuilds,
        { slim: "skinny", thin: "skinny", slender: "skinny", lean: "skinny", muscular: "big", stocky: "big", bulky: "big", heavy: "big", fat: "big", child: "kid", small: "kid", short: "kid", average: "normal", medium: "normal", lanky: "tall" },
        "normal",
      );
    }
    if (cleanChar.glasses !== undefined) {
      cleanChar.glasses = mapAlias(
        cleanChar.glasses,
        validGlasses,
        {
          oval: "round", wire: "round", reading: "round", rectangular: "square", rectangle: "square",
          shades: "sunglasses", dark: "sunglasses", aviators: "sunglasses",
          sport: "sportShades", visor: "sportShades", sportshades: "sportShades", sport_shades: "sportShades", cycling: "sportShades",
          heart: "heartShades", heartshades: "heartShades", heart_shades: "heartShades",
          monocle_glass: "monocle", single: "monocle",
          specs: "round", true: "round", false: "none",
        },
        "none",
      );
    }
    if (cleanChar.species !== undefined && cleanChar.species !== "human" && cleanChar.species !== "creature") {
      delete cleanChar.species;
    }
    castOut[id] = cleanChar;
  });
  out.cast = ensureUniqueCast(castOut, String(src.title ?? "moitoi"), opts?.recentCastCombos ?? loadRecentCastSignatures(8).combos);

  // Determine whether this story is late-night/moody so we sanitize banned cartoon SFX/FX cleanly
  const rawShots = Array.isArray(src.shots) ? src.shots : [];
  const allText = `${String(src.title ?? "")} ${rawShots.map((s) => (s && typeof s === "object" ? String((s as Record<string, unknown>).say ?? "") : "")).join(" ")}`;
  const isBrightGenre = Boolean(genre && genre !== "horror");
  const defaultMusicForGenre = (g?: Genre): string => {
    if (g === "horror") return "mystery";
    if (g === "history_weird" || g === "science_mystery") return "curious";
    if (g === "clever_trick") return "upbeat";
    return "tense";
  };
  const musicRaw = mapAlias(
    src.music,
    VALID_MUSIC,
    { thriller: "tense", suspense: "mystery", horror: "mystery", dark: "mystery", fun: "upbeat", comedy: "upbeat", adventure: "curious" },
    defaultMusicForGenre(genre),
  )!;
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
    if (mapped === "scanlines" || mapped === "darken") return undefined;
    if (isBrightGenre && UGLY_CLUTTER_FX.has(mapped)) return undefined;
    return mapped;
  };

  const lib = getLibrary();

  out.shots = rawShots
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .map((shot) => {
      const s = pickKeys(shot, SHOT_ALLOWED_KEYS);
      // Camera & crisp transitions (no dissolve/zoom/flash/wipePass/iris blur, no static/locked low-motion!)
      const cam = mapAlias(s.camera, VALID_CAMERAS, CAMERA_ALIASES, "pushIn")!;
      s.camera = cam === "static" || cam === "locked" || cam === "drift" ? "pushIn" : cam;
      const tr = mapAlias(s.transition, VALID_TRANSITIONS, { fade: "cut", none: "cut", hardCut: "cut" }, "cut")!;
      s.transition = tr === "dissolve" || tr === "zoom" || tr === "flash" || tr === "wipePass" || tr === "iris" || tr === "whip" ? "cut" : tr;

      if (s.location !== undefined) {
        const loc = String(s.location).trim();
        if (!VALID_LOCATIONS_SET.has(loc) && !lib.locations.some((l) => l.name === loc)) {
          s.location = genre === "horror" ? "open_world_haunted_house" : genre === "rule_bent" ? "open_world_cafe" : "open_world_city";
        }
      }
      const defaultBrightLight = genre === "rule_bent" ? "diorama_warm" : "day";
      const darkLights = new Set(["night", "horror_moon", "noir_detective", "cyberpunk", "dramatic"]);
      if (s.light !== undefined) {
        let mappedLight = mapAlias(s.light, VALID_LIGHTS, { dark: "horror_moon", neon: "cyberpunk", cold: "horror_moon", sunny: "day", bright: defaultBrightLight, warm: "diorama_warm", diorama: "diorama_warm", sunset: "sunset_crimson" }, isBrightGenre ? defaultBrightLight : "dramatic");
        if (isBrightGenre && genre !== "scifi" && mappedLight && darkLights.has(mappedLight)) {
          mappedLight = defaultBrightLight;
        }
        s.light = mappedLight;
      } else if (isBrightGenre) {
        s.light = defaultBrightLight;
      }
      if (s.grade !== undefined) {
        s.grade = mapAlias(s.grade, VALID_GRADES, { dark: "horror_cold", cold: "horror_cold", scifi: "teal_orange", bright: "golden_anime", vibrant: "golden_anime" }, "cinematic");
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
      if (s.worldRule !== undefined) {
        if (!s.worldRule || typeof s.worldRule !== "object") {
          delete s.worldRule;
        } else {
          const wr = s.worldRule as Record<string, unknown>;
          const validKinds = new Set(["gravity_tilt", "gravity_up", "zero_friction", "time_freeze", "bounce_world", "heavy_light", "magnet_pull"]);
          if (typeof wr.kind !== "string" || !validKinds.has(wr.kind)) {
            delete s.worldRule;
          } else {
            const cleanWr: Record<string, unknown> = { kind: wr.kind };
            if (typeof wr.triggerAt === "number" || (typeof wr.triggerAt === "string" && wr.triggerAt.trim())) cleanWr.triggerAt = wr.triggerAt;
            if (typeof wr.intensity === "number") cleanWr.intensity = Math.max(0, Math.min(2, wr.intensity));
            if (typeof wr.angleDeg === "number") cleanWr.angleDeg = Math.max(-75, Math.min(75, wr.angleDeg));
            if (typeof wr.originX === "number") cleanWr.originX = Math.max(0, Math.min(1, wr.originX));
            s.worldRule = cleanWr;
          }
        }
      }

      // v56.2 Sanitize worldFx (LLMs sometimes nest `crowd` inside `worldFx`, causing strict Zod crash!)
      if (s.worldFx !== undefined) {
        if (!s.worldFx || typeof s.worldFx !== "object" || Array.isArray(s.worldFx)) {
          delete s.worldFx;
        } else {
          const wf = s.worldFx as Record<string, unknown>;
          if (wf.crowd && typeof wf.crowd === "object" && !s.crowd) {
            s.crowd = wf.crowd;
          }
          const cleanWf: Record<string, unknown> = {};
          if (wf.flood && typeof wf.flood === "object") cleanWf.flood = wf.flood;
          if (wf.zeroG && typeof wf.zeroG === "object") cleanWf.zeroG = wf.zeroG;
          if (typeof wf.blackoutAt === "number" && Number.isFinite(wf.blackoutAt) && wf.blackoutAt >= 0) cleanWf.blackoutAt = wf.blackoutAt;
          if (wf.quake && typeof wf.quake === "object") cleanWf.quake = wf.quake;
          if (typeof wf.skyEvent === "string" && ["aurora", "meteorShower", "redSun", "eclipse"].includes(wf.skyEvent)) {
            cleanWf.skyEvent = wf.skyEvent;
          }
          if (Object.keys(cleanWf).length > 0) s.worldFx = cleanWf;
          else delete s.worldFx;
        }
      }

      // SFX & FX (coerce single string from lightweight LLMs -> array cleanly!)
      const rawSfxList = typeof s.sfx === "string" ? [s.sfx] : Array.isArray(s.sfx) ? s.sfx : undefined;
      if (rawSfxList) {
        const sayText = String(s.say ?? "");
        const sfxList = [...new Set(rawSfxList.map(cleanSfxToken).filter((x): x is string => Boolean(x)))];
        if (/gõ cửa/i.test(sayText) && sfxList.includes("thud") && !sfxList.includes("knock")) {
          s.sfx = sfxList.map((x) => (x === "thud" ? "knock" : x));
        } else {
          s.sfx = sfxList;
        }
      } else if (s.sfx !== undefined) {
        delete s.sfx;
      }
      const rawFxList = typeof s.fx === "string" ? [s.fx] : Array.isArray(s.fx) ? s.fx : undefined;
      if (rawFxList) {
        s.fx = [...new Set(rawFxList.map(cleanFxToken).filter((x): x is string => Boolean(x)))];
      } else if (s.fx !== undefined) {
        delete s.fx;
      }

      // Actors
      if (Array.isArray(s.actors)) {
        const cleanedActors = s.actors
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
          .map((aRaw) => {
            const a = pickKeys(aRaw, ACTOR_ALLOWED_KEYS);
            if (a.pose !== undefined) a.pose = mapAlias(a.pose, VALID_POSES, POSE_ALIASES, "stand");
            if (a.expression !== undefined) a.expression = mapAlias(a.expression, VALID_EXPRESSIONS, EXPR_ALIASES, isBrightGenre ? "determined" : "worried");
            if (a.facing !== undefined) {
              const f = String(a.facing).trim().toLowerCase();
              a.facing = f === "left" || f === "right" || f === "front" ? f : "front";
            }
            if (a.holding !== undefined) {
              const h = mapAlias(a.holding, VALID_PROPS_2D, HOLDING_ALIASES);
              if (h) a.holding = h;
              else delete a.holding;
            }
            if (typeof a.holdingLabel === "string") {
              a.holdingLabel = localizeInWorldTextToVietnamese(a.holdingLabel);
            }
            if (typeof a.x === "number") a.x = Math.max(-3.5, Math.min(4.5, a.x));
            if (typeof a.z === "number") a.z = Math.max(0, Math.min(1, a.z));
            return a;
          });
        s.actors = cleanedActors;
        if (!s.focus && cleanedActors.length > 0) {
          const leadId = cleanedActors[0].id;
          if (typeof leadId === "string" && leadId) s.focus = leadId;
        }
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
            if (typeof p.label === "string") {
              p.label = localizeInWorldTextToVietnamese(p.label);
            }
            if (p.type === "key_3d" && (typeof p.scale !== "number" || p.scale > 0.8)) {
              p.scale = 0.72; // natural hand-sized key instead of giant 50cm cartoon key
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

      // Events (sanitize invalid at/contactAt/endAt/action/actor from lightweight LLMs before Zod parse!)
      if (Array.isArray(s.events)) {
        const shotActorIds = new Set(
          (Array.isArray(s.actors) ? (s.actors as Array<Record<string, unknown>>) : [])
            .map((a) => String(a.id ?? ""))
            .filter(Boolean),
        );
        const firstActorId = [...shotActorIds][0];
        const isValidCue = (v: unknown): boolean =>
          (typeof v === "number" && Number.isFinite(v) && v >= 0) ||
          (typeof v === "string" && v.trim().length > 0);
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
                openChest: "openDoor",
                close: "closeDoor",
                handover: "handOver",
                give: "handOver",
                pullcollar: "pullCollar",
                aim: "aimCamera",
                lift: "liftToEye",
                turnOff: "toggleLight",
                turnOn: "toggleLight",
                blowOut: "toggleLight",
                extinguish: "toggleLight",
                ignite: "toggleLight",
                switchLight: "toggleLight",
                toggle: "toggleLight",
              });
              if (act) e.action = act;
            }
            if (!isValidCue(e.at)) e.at = 0.35;
            if (e.contactAt !== undefined && !isValidCue(e.contactAt)) delete e.contactAt;
            if (e.endAt !== undefined && !isValidCue(e.endAt)) delete e.endAt;
            if (firstActorId && (!e.actor || typeof e.actor !== "string" || !shotActorIds.has(e.actor))) {
              e.actor = firstActorId;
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
          })
          .filter((e) => {
            const act = typeof e.action === "string" ? e.action : "";
            const convertible = act === "snatch" || act === "take" || act === "steal" || act === "sweep" || act === "clap" || act === "cheer" || act === "run" || act === "jump";
            return (VALID_ACTIONS.has(act) || convertible) && typeof e.actor === "string" && e.actor.length > 0;
          });
      }

      // Deterministic auto-repair #1: prevent seated actors from standing up mid-beat when narration never says they stood up
      const sayStr = String(s.say ?? "");
      const mentionsStandUp = /(đứng dậy|đứng lên|bước xuống|bước ra|chạy ra|chạy đi|nhảy lên|đi bộ|bước tới|đứng chờ)/i.test(sayStr);
      const actorsArr = Array.isArray(s.actors) ? (s.actors as Array<Record<string, unknown>>) : [];
      const beatsArr = Array.isArray(s.beats) ? (s.beats as Array<Record<string, unknown>>) : [];
      if (actorsArr.length > 0 && beatsArr.length > 0 && !mentionsStandUp) {
        const seatedSet: ReadonlySet<string> = SEATED_POSES;
        const standBreakSet: ReadonlySet<string> = STANDING_BREAK_POSES;
        const seatedIds = new Set(
          actorsArr
            .filter((a) => a.seated === true || (typeof a.pose === "string" && seatedSet.has(a.pose)))
            .map((a) => String(a.id ?? "")),
        );
        if (seatedIds.size > 0) {
          for (const b of beatsArr) {
            const targetId = typeof b.actor === "string" ? b.actor : String(actorsArr[0]?.id ?? "");
            if (seatedIds.has(targetId) && typeof b.pose === "string" && standBreakSet.has(b.pose)) {
              b.pose = b.pose === "shockJump" || b.pose === "fall" || b.pose === "dodge" ? "jawDrop" : "talk";
            }
          }
        }
      }

      // Deterministic auto-repair #1b (v23): 1:1 narration-to-action choreography, biome/FX coherence & 9:16 framing
      alignShotActionToNarration(s, lib);

      // Deterministic auto-repair #2: separate overlapping actor & prop coordinates to eliminate BODY_PROP_CLIPPING
      const propsArr = Array.isArray(s.props) ? (s.props as Array<Record<string, unknown>>) : [];
      const eventsArr = Array.isArray(s.events) ? (s.events as Array<Record<string, unknown>>) : [];
      const seatProps = new Set(["chair", "sofa", "bench", "stool", "bed"]);
      if (actorsArr.length > 0 && propsArr.length > 0) {
        const touchedPropIds = new Set(
          eventsArr
            .filter((ev) => typeof ev.target === "string" && ["pickUp", "handOver", "liftToEye"].includes(String(ev.action ?? "")))
            .map((ev) => String(ev.target).split(".")[0]),
        );
        for (const p of propsArr) {
          const pid = String(p.id ?? "");
          const ptype = String(p.type ?? "");
          if (seatProps.has(ptype) || touchedPropIds.has(pid)) continue;
          const px = typeof p.x === "number" ? p.x : 0.5;
          const pz = typeof p.z === "number" ? p.z : 0.5;
          const clash = actorsArr.find((a) => {
            const ax = typeof a.x === "number" ? a.x : 0.5;
            const az = typeof a.z === "number" ? a.z : 0.5;
            return Math.abs(ax - px) < 0.17 && Math.abs(az - pz) < 0.16;
          });
          if (clash) {
            const ax = typeof clash.x === "number" ? clash.x : 0.5;
            const az = typeof clash.z === "number" ? clash.z : 0.5;
            const shiftRight = ax <= 0.52 ? Math.min(0.84, ax + 0.22) : Math.max(0.16, ax - 0.22);
            const stillNearOther = actorsArr.some((a) => {
              const ox = typeof a.x === "number" ? a.x : 0.5;
              const oz = typeof a.z === "number" ? a.z : 0.5;
              return Math.abs(ox - shiftRight) < 0.16 && Math.abs(oz - pz) < 0.16;
            });
            if (!stillNearOther) {
              p.x = Number(shiftRight.toFixed(2));
            } else {
              p.z = Number(Math.max(0.22, az - 0.20).toFixed(2));
            }
          }
        }
      }

      // Deterministic auto-repair #2b (v57.1): drop orphan event.target references that match neither shot.props nor cast
      if (Array.isArray(s.events) && s.events.length > 0) {
        const propIds = new Set(propsArr.map((p) => String(p.id ?? "")).filter(Boolean));
        const castKeys = new Set(Object.keys(castOut));
        const propReqActs = new Set(["pickUp", "putDown", "openDoor", "closeDoor", "pressButton", "toggleLight", "handOver", "liftToEye"]);
        s.events = (s.events as Array<Record<string, unknown>>).filter((ev) => {
          if (typeof ev.target !== "string" || !ev.target.trim()) return true;
          const baseTarget = ev.target.split(".")[0];
          if (propIds.has(baseTarget) || castKeys.has(baseTarget)) return true;
          if (propReqActs.has(String(ev.action ?? ""))) return false;
          delete ev.target;
          return true;
        });
      }

      // Deterministic auto-repair #3: sanitize non-cast shot.quote (Gemini sometimes puts spoken dialogue text here!) + Ricks Clips mouth rule
      if (typeof s.quote === "string" && !castOut[s.quote]) {
        const talker = actorsArr.find((a) => a.talking === true && typeof a.id === "string" && castOut[a.id]);
        if (talker && typeof talker.id === "string") {
          s.quote = talker.id;
        } else if (typeof s.focus === "string" && castOut[s.focus]) {
          s.quote = s.focus;
        } else {
          delete s.quote;
        }
      }
      if (actorsArr.length > 0 && !actorsArr.some((a) => a.talking === true)) {
        const speakerId = typeof s.quote === "string" ? s.quote : typeof s.focus === "string" ? s.focus : undefined;
        const speaker = speakerId ? actorsArr.find((a) => a.id === speakerId) : undefined;
        if (speaker && (typeof s.quote === "string" || speaker.pose === "talk")) {
          speaker.talking = true;
        }
      }

      // Deterministic auto-repair #4 (v29): replace misnamed desert "stadium" & inject any cast member named in say
      if (s.location === "stadium") {
        s.location = "open_world_school_track";
      }
      if (sayStr && actorsArr.length < 3) {
        const presentIds = new Set(actorsArr.map((a) => String(a.id ?? "")));
        for (const [cid, cdef] of Object.entries(castOut)) {
          if (presentIds.has(cid)) continue;
          const cname = String((cdef as Record<string, unknown>).name ?? "").trim();
          if (cname.length < 2) continue;
          const escaped = cname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(sayStr)) {
            const occupiedXs = actorsArr.map((a) => (typeof a.x === "number" ? a.x : 0.5));
            const newX = occupiedXs.some((ox) => Math.abs(ox - 0.68) < 0.22) ? 0.30 : 0.68;
            actorsArr.push({
              id: cid,
              x: newX,
              z: 0.52,
              pose: "talk",
              expression: isBrightGenre ? "surprised" : "worried",
              facing: newX < 0.5 ? "right" : "left",
              talking: false,
            });
            presentIds.add(cid);
            if (actorsArr.length >= 3) break;
          }
        }
        s.actors = actorsArr;
      }

      // Deterministic auto-repair #5 (v29): chain-reaction beat on 2nd character so bystanders never stand like statues!
      if (actorsArr.length >= 2) {
        const beatsArr = Array.isArray(s.beats) ? (s.beats as Array<Record<string, unknown>>) : [];
        const leadId = String(actorsArr[0]?.id ?? "");
        const sec = actorsArr[1];
        const secId = String(sec?.id ?? "");
        const hasSecBeat = beatsArr.some((b) => String(b.actor ?? leadId) === secId);
        const toks = tokenize(sayStr);
        if (!hasSecBeat && secId && toks.length >= 5) {
          const reactWord = toks[Math.min(toks.length - 1, Math.floor(toks.length * 0.72))];
          if (reactWord) {
            const sayL = sayStr.toLowerCase();
            const isTense = /(sốc|hoảng|sợ|bất ngờ|sững|chết lặng|lật|bí mật|vỡ|còi|đừng|nguy|chặn|khóa)/i.test(sayL);
            const isFun = /(cười|thắng|vui|lời|mẹo|thông minh|vỗ tay|rực rỡ)/i.test(sayL);
            beatsArr.push({
              at: reactWord,
              actor: secId,
              pose: isTense ? "jawDrop" : isFun ? "cheer" : "think",
              expression: isTense ? "shocked" : isFun ? "grin" : "surprised",
            });
            s.beats = beatsArr;
          }
        }
      }

      return s;
    });

  // Deterministic auto-repair #6 (v36): keep geographic continuity (NEVER randomly teleport across cities!) & ensure framing diversity
  const shotsOut = out.shots as Array<Record<string, unknown>>;
  if (shotsOut.length >= 6) {
    const usedFramings = new Set(shotsOut.map((sh) => String(sh.framing ?? "full")));
    if (usedFramings.size < 3) {
      const rhythm: Array<Shot["framing"]> = ["medium", "full", "close", "medium", "full", "close"];
      shotsOut.forEach((sh, i) => {
        sh.framing = i === shotsOut.length - 1 ? "close" : rhythm[i % rhythm.length];
      });
    }

    // Deterministic auto-repair #8 (v36): fix hallucinated LLM event actions, suitcase/briefcase continuity, and auto-populate crowd on mass events!
    const fullStoryText = `${String(out.title ?? "")} ${shotsOut.map((sh) => String(sh.say ?? "")).join(" ")}`;
    const storyIsSuitcase = /(?:vali|va\s+li|cặp\s+táp)/i.test(fullStoryText);
    const storyIsMarathon = /(?:marathon|giải\s+chạy|cuộc\s+đua)/i.test(fullStoryText);
    for (const sh of shotsOut) {
      const sayText = String(sh.say ?? "");
      const shActors = Array.isArray(sh.actors) ? (sh.actors as Array<Record<string, unknown>>) : [];
      // 8a. Sanitize hallucinated event verbs (e.g. "sweep" seen in real CI run 51942162808!)
      if (Array.isArray(sh.events)) {
        const cleanedEvents: Array<Record<string, unknown>> = [];
        for (const evRaw of sh.events as Array<Record<string, unknown>>) {
          const act = String(evRaw.action ?? "");
          if (act === "snatch" || act === "take" || act === "steal") {
            evRaw.action = "pickUp";
            cleanedEvents.push(evRaw);
          } else if (act === "sweep" || act === "clap" || act === "cheer" || act === "run" || act === "jump") {
            const target = shActors.find((a) => a.id === evRaw.actor) ?? shActors[0];
            if (target && VALID_POSES.has(act)) target.pose = act;
          } else if (VALID_ACTIONS.has(act)) {
            cleanedEvents.push(evRaw);
          }
        }
        sh.events = cleanedEvents;
      }
      // 8b. Keep suitcase prop identity 100% consistent ("vali" -> "briefcase", NEVER "moneybag"!)
      if (storyIsSuitcase) {
        const mentionsVali = /(?:vali|va\s+li|cặp\s+táp)/i.test(sayText);
        for (const a of shActors) {
          const h = String(a.holding ?? "");
          if ((h === "moneybag" || h === "bag") && (mentionsVali || a.pose === "run" || a.pose === "sprintRace")) {
            a.holding = "briefcase";
          }
        }
        if (Array.isArray(sh.beats)) {
          for (const b of sh.beats as Array<Record<string, unknown>>) {
            const bh = String(b.holding ?? "");
            if ((bh === "moneybag" || bh === "bag") && mentionsVali) {
              b.holding = "briefcase";
            }
          }
        }
      }
      // 8c. Auto-inject living crowd on marathon/race/crowd/market shots if missing (zero empty-street marathons!)
      const framing = String(sh.framing ?? "medium");
      const isClose = framing === "close" || framing === "extreme";
      const isMassShot = /(?:marathon|giải\s+chạy|cuộc\s+đua|khán\s+giả|cổ\s+động\s+viên|đám\s+đông|reo\s+hò|vạch\s+đích|sân\s+vận\s+động|chợ\s+đông)/i.test(sayText)
        || (storyIsMarathon && shActors.some((a) => a.pose === "run" || a.pose === "sprintRace"));
      if (!isClose && isMassShot && shActors.length <= 3 && !sh.crowd) {
        const isMarket = /chợ/i.test(sayText);
        const isSpecOnly = /(?:khán\s+giả|cổ\s+động\s+viên|vạch\s+đích|reo\s+hò)/i.test(sayText)
          && !shActors.some((a) => a.pose === "run" || a.pose === "sprintRace");
        sh.crowd = {
          kind: isMarket ? "market" : isSpecOnly ? "spectators" : "runners",
          count: isSpecOnly ? 20 : 22,
          area: isSpecOnly ? "sidelines" : "both",
        };
      }
    }

    // Deterministic auto-repair #8d (v56): guarantee >= 7 shots have expressive acting beats and >= 3 causal events across the story
    // so fresh AI-directed scripts never get discarded over 1-2 missing beats/events and collapse back to old bank stories!
    const countBeatShots = () =>
      shotsOut.filter((sh) =>
        Array.isArray(sh.beats) &&
        (sh.beats as Array<Record<string, unknown>>).some((b) => Boolean(b.pose || b.expression)),
      ).length;
    if (countBeatShots() < Math.min(7, shotsOut.length)) {
      for (let si = 0; si < shotsOut.length && countBeatShots() < Math.min(7, shotsOut.length); si++) {
        const sh = shotsOut[si];
        const shBeats = Array.isArray(sh.beats) ? (sh.beats as Array<Record<string, unknown>>) : [];
        if (shBeats.some((b) => Boolean(b.pose || b.expression))) continue;
        const shActors = Array.isArray(sh.actors) ? (sh.actors as Array<Record<string, unknown>>) : [];
        const leadId = String(shActors[0]?.id ?? "");
        const sayText = String(sh.say ?? "");
        const toks = tokenize(sayText);
        if (!leadId || toks.length < 3) continue;
        const cueWord = toks[Math.min(toks.length - 1, Math.floor(toks.length * 0.45))];
        const sayL = sayText.toLowerCase();
        const isTense = /(sốc|hoảng|sợ|bất ngờ|sững|khóa|nguy|vỡ|còi|đừng|chặn|lật)/i.test(sayL);
        const isWin = /(cười|thắng|vui|mở|vàng|thành công|thông minh|rực rỡ|viên mãn)/i.test(sayL);
        shBeats.push({
          at: cueWord,
          actor: leadId,
          pose: isTense ? "shockJump" : isWin ? "cheer" : "point",
          expression: isTense ? "shocked" : isWin ? "grin" : "determined",
        });
        sh.beats = shBeats;
      }
    }

    const countEvents = () =>
      shotsOut.reduce((acc, sh) => acc + (Array.isArray(sh.events) ? (sh.events as unknown[]).length : 0), 0);
    if (shotsOut.length >= 8 && countEvents() < 3) {
      for (let si = 0; si < shotsOut.length && countEvents() < 3; si++) {
        const sh = shotsOut[si];
        const shEvents = Array.isArray(sh.events) ? (sh.events as Array<Record<string, unknown>>) : [];
        if (shEvents.length > 0) continue;
        const shActors = Array.isArray(sh.actors) ? (sh.actors as Array<Record<string, unknown>>) : [];
        const lead = shActors[0];
        const leadId = String(lead?.id ?? "");
        const leadPose = String(lead?.pose ?? "stand");
        if (!leadId || (SEATED_POSES as ReadonlySet<string>).has(leadPose) || leadPose === "lie" || leadPose === "liePull" || leadPose === "run" || leadPose === "sprintRace") continue;
        const toks = tokenize(String(sh.say ?? ""));
        const cue = toks.length >= 4 ? toks[Math.floor(toks.length * 0.35)] : 0.35;
        const curX = typeof lead.x === "number" ? lead.x : 0.5;
        const dir = curX <= 0.5 ? "right" : "left";
        const targetX = Number((dir === "right" ? Math.min(0.76, curX + 0.12) : Math.max(0.24, curX - 0.12)).toFixed(2));
        shEvents.push({
          at: cue,
          actor: leadId,
          action: "step",
          direction: dir,
          targetX,
          distance: 0.12,
        });
        sh.events = shEvents;
      }
    }

    // Deterministic auto-repair #7 (v56.2): zero running-in-place across ALL outdoor & indoor worlds!
    for (const sh of shotsOut) {
      const shActors = Array.isArray(sh.actors) ? (sh.actors as Array<Record<string, unknown>>) : [];
      const locName = String(sh.location ?? "");
      const isOpenOutdoor =
        /^(?:open_world_|lang_que_|auto_)/.test(locName) &&
        !/(inside|lab|room|office|court|vault|corridor|elevator|classroom|kitchen|cafe|clinic|bank)/i.test(locName);
      let upgradedSprint = false;
      const sprintActorIds = new Set<string>();
      for (const a of shActors) {
        const p = String(a.pose ?? "");
        if (p !== "run" && p !== "sprintRace") continue;
        const ax = typeof a.x === "number" ? a.x : 0.5;
        const mt = typeof a.moveTo === "number" ? a.moveTo : undefined;
        const hasMoves = Array.isArray(a.moves) && a.moves.length >= 2;
        if (!hasMoves && (mt === undefined || Math.abs(mt - ax) < 0.55)) {
          if (isOpenOutdoor) {
            const goLeft = a.facing === "left" || (mt !== undefined && mt < ax);
            a.x = goLeft ? 1.6 : -1.2;
            a.moveTo = goLeft ? -1.4 : 1.8;
            a.facing = goLeft ? "left" : "right";
            upgradedSprint = true;
            if (typeof a.id === "string") sprintActorIds.add(a.id);
          } else {
            a.pose = "dodge";
          }
        }
      }
      if (upgradedSprint) {
        if (Array.isArray(sh.events)) {
          sh.events = (sh.events as Array<Record<string, unknown>>).filter(
            (ev) => !(ev.action === "step" && sprintActorIds.has(String(ev.actor ?? ""))),
          );
        }
        sh.camera = "tracking";
        if (!sh.lens) sh.lens = "wide";
      }
    }

    const usedAngles = new Set(
      shotsOut
        .map((sh) => String(sh.camAngle ?? ""))
        .filter((ang) => ang && ang !== "auto"),
    );
    const dramaticUsed = [...usedAngles].filter((ang) => ang !== "eye");
    if (usedAngles.size < 4 || dramaticUsed.length < 3) {
      const cinemaPalette: Array<Shot["camAngle"]> = ["worm", "ots", "low", "high", "dutch", "bird", "eye", "low", "ots", "high", "dutch", "worm"];
      shotsOut.forEach((sh, i) => {
        const cur = String(sh.camAngle ?? "");
        if (!cur || cur === "auto" || cur === "eye") {
          const shActors = Array.isArray(sh.actors) ? (sh.actors as Array<Record<string, unknown>>) : [];
          if (i === 0 && (sh.framing === "vast" || sh.framing === "wide")) sh.camAngle = "worm";
          else if (sh.camera === "tracking") sh.camAngle = i % 2 === 0 ? "low" : "bird";
          else if (shActors.length >= 2 && i % 3 === 1) sh.camAngle = "ots";
          else if (i === shotsOut.length - 2) sh.camAngle = "dutch";
          else sh.camAngle = cinemaPalette[i % cinemaPalette.length];
        }
      });
    }
  }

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
  opts: { requireAiQuality?: boolean; strictCinema?: boolean; genre?: Genre; customTopic?: string } = {},
): { ok: true } | { ok: false; report: string } {
  const errors: string[] = [];
  const lib = getLibrary();

  if (opts.requireAiQuality) {
    if (story.shots.length < 11) {
      errors.push(`[structure] Cần tối thiểu 11–15 cảnh để video dài đủ 45–58 giây, kể trọn vẹn đầu-cuối dễ hiểu (hiện chỉ có ${story.shots.length} cảnh).`);
    }
    const wordCount = story.shots.reduce((n, s) => n + s.say.trim().split(/\s+/).filter(Boolean).length, 0);
    if (wordCount < 185) {
      errors.push(`[duration] Kịch bản quá ngắn (${wordCount} từ < 185 từ, nguy cơ dưới 45 giây khi đọc +0%)! Hãy viết đầy đủ 195–245 từ tiếng Việt (46–57 giây).`);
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

  if (opts.requireAiQuality) {
    if (usedLocNames.size < 1) {
      errors.push(`[location] Phim phải có ít nhất 1 bối cảnh 3D (location) hợp lệ!`);
    }
    const framings = new Set(story.shots.map((s) => s.framing));
    if (framings.size < 2) {
      errors.push(`[cinema] Cần đổi cỡ cảnh (framing) linh hoạt ít nhất 2-3 cỡ khác nhau giữa wide, full, medium, close.`);
    }
    const shotsWithExprBeats = story.shots.filter((s) => s.beats.some((b) => Boolean(b.pose || b.expression))).length;
    if (shotsWithExprBeats < Math.ceil(story.shots.length * 0.5)) {
      errors.push(`[animation] Cần ít nhất ${Math.ceil(story.shots.length * 0.5)} cảnh có beats đổi biểu cảm/động tác (pose/expression) giữa câu để hoạt hình sinh động (hiện có ${shotsWithExprBeats}).`);
    }
    // Reject fake zero-distance micro-walks in events
    story.shots.forEach((s, i) => {
      for (const ev of s.events ?? []) {
        if ((ev.action === "walk" || ev.action === "step") && (ev.targetX !== undefined || ev.targetZ !== undefined)) {
          const act = s.actors.find((a) => a.id === ev.actor);
          if (act) {
            const dist = Math.hypot((ev.targetX ?? act.x) - act.x, (ev.targetZ ?? act.z) - act.z);
            if (dist < 0.08) {
              errors.push(`[animation] Shot ${i}: sự kiện walk cho "${ev.actor}" đi khoảng cách quá ngắn (${dist.toFixed(2)} < 0.08). Hãy cho nhân vật bước thật >= 0.16 hoặc đổi sang action/pose phù hợp!`);
            }
          }
        }
      }
    });
    // Genre-specific diversity, brightness & distinct character design enforcement
    if (opts.genre) {
      const castList = Object.values(story.cast);
      if (castList.length >= 2) {
        const sigs = new Set(
          castList.map((c) => `${c.hair}|${c.hairColor ?? ""}|${c.hat}|${c.glasses}|${c.outfit}`),
        );
        if (sigs.size < castList.length) {
          errors.push(`[cast] Các nhân vật trông quá giống nhau! Hãy đặt khác nhau hair (spiky/bun/long/ponytail/curly/messy/old), hairColor, hat, glasses và outfit cho từng nhân vật.`);
        }
      }
      if (opts.genre !== "horror") {
        const darkShots = story.shots.filter(
          (s) => (s.location && DARK_HORROR_LOCATIONS.has(s.location)) || (s.light && DARK_HORROR_LIGHTS.has(s.light)),
        ).length;
        if (darkShots > Math.floor(story.shots.length * 0.3)) {
          errors.push(`[diversity] Thể loại "${opts.genre}" KHÔNG được tối om kiểu phòng lab kinh dị (${darkShots}/${story.shots.length} cảnh tối)! Hãy dùng bối cảnh tươi sáng/ngoài trời và light: "day" / "golden" / "sunset_crimson" / "dawn".`);
        }
      }
    }
  }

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
  const dumb = runZeroDumbChecks(story, { strictContinuity: opts.strictCinema });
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
  if (opts.requireAiQuality) {
    const syncErrs = auditNarrationVisualSync(story, locations, lib.objects).filter((x) => x.severity === "error");
    for (const se of syncErrs) errors.push(`[v34:narration-sync:${se.code}] ${se.message}`);
    const craftErrs = auditStoryCraft(story, { allowTopicText: opts.customTopic }).filter((x) => x.severity === "error");
    for (const ce of craftErrs) errors.push(`[v34:story-craft:${ce.code}] ${ce.message}`);
    if (opts.strictCinema) {
      const cinemaErrs = auditCinemaAndMotion(story).filter((x) => x.severity === "error");
      for (const ci of cinemaErrs) errors.push(`[v35:cinema:${ci.code}] ${ci.message}`);
      const logicErrs = auditFullLogicAndContinuity(story).filter((x) => x.severity === "error");
      for (const li of logicErrs) errors.push(`[v36:logic:${li.code}] ${li.message}`);
    }
    if ((board.facts.offscreenProps ?? 0) > 0) {
      errors.push(
        `[v32:offscreen-props] Có ${board.facts.offscreenProps} đạo cụ bị cắt/ra ngoài khung hình dọc 9:16! Hãy đặt prop sát gần nhân vật (|prop.x - actor.x| <= 0.26) hoặc đổi framing sang medium/full.`,
      );
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, report: errors.slice(0, 15).join("\n") };
}

function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : raw).trim();
  const first = body.indexOf("{");
  const last = body.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    const slice = body.slice(first, last + 1);
    try {
      JSON.parse(slice);
      return slice;
    } catch {
      // fall through to smart JSON auto-repair
    }
  }
  return JSON.stringify(parseOrRepairJson(raw));
}

async function callGeminiFree(apiKey: string, prompt: string): Promise<string> {
  const res = await callGeminiGenerateContent({
    apiKey,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    responseMimeType: "application/json",
    temperature: 0.9,
    timeoutMs: 60_000,
    log: (m) => console.warn(m),
  });
  console.log(`🤖 Gemini model đã phản hồi: ${res.model}`);
  return res.text;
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
      temperature: 0.9,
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

async function callOpenRouterFree(apiKey: string, prompt: string): Promise<string> {
  const models = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "google/gemini-2.0-flash-exp:free",
    "qwen/qwen3-32b:free",
  ];
  let lastErr = "unknown";
  for (const model of models) {
    try {
      const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/baongo25052009-del/moi-toi-mot-chuyen-bot",
          "X-Title": "MoiToiMotChuyen-ZeroCost-Autopilot",
        },
        body: JSON.stringify({
          model,
          temperature: 0.85,
          messages: [
            { role: "system", content: "Bạn là đạo diễn hoạt hình 3D Beanmen v25. Chỉ trả về duy nhất 1 JSON hợp lệ." },
            { role: "user", content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(75_000),
      });
      if (!resp.ok) {
        lastErr = `${model} (${resp.status}): ${(await resp.text()).slice(0, 220)}`;
        continue;
      }
      const json = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = json.choices?.[0]?.message?.content ?? "";
      if (text.trim()) {
        console.log(`🤖 OpenRouter Free model đã phản hồi: ${model}`);
        return text;
      }
      lastErr = `${model}: empty content`;
    } catch (e) {
      lastErr = `${model}: ${String(e).slice(0, 200)}`;
    }
  }
  throw new Error(`OpenRouter Free API failed: ${lastErr}`);
}

async function callOllamaLocal(baseUrl: string, prompt: string): Promise<string> {
  const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:7b-instruct";
  const resp = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: "Bạn là đạo diễn hoạt hình 3D Beanmen v25. Chỉ trả về duy nhất 1 JSON hợp lệ." },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!resp.ok) {
    throw new Error(`Ollama (${resp.status}): ${(await resp.text()).slice(0, 220)}`);
  }
  const json = (await resp.json()) as { message?: { content?: string } };
  const text = json.message?.content ?? "";
  if (!text.trim()) throw new Error("Ollama returned empty content");
  console.log(`🤖 Ollama local model đã phản hồi: ${model}`);
  return text;
}

export function buildDirectorPrompt(genre: Genre, usedTitles: string[], prevError?: string, customTopic?: string, recentLocations: string[] = []): string {
  const isHorror = genre === "horror";
  const genreBrief: Record<Genre, string> = {
    rule_bent:
      'Thể loại HÀI HƯỚC — "THẾ GIỚI LỆCH MỘT LUẬT": Một quy luật đời thường bất ngờ bị bẻ lệch tạo nên hàng loạt tình huống dở khóc dở cười (VD: trọng lực nghiêng 30°, ma sát biến mất 10 phút, ai nói khoác thì đồ trên tay tự trượt đi, đồ càng nhẹ càng nặng ngàn cân...). Nhân vật mới mẻ theo đúng nghề nghiệp/vai trò từng tập (VD: lão thợ rèn, tên trộm, chàng shipper, ông khách khó tính, bà chủ quán — TUYỆT ĐỐI KHÔNG đọc tên riêng lặp đi lặp lại!). Đặt "worldRule": {"kind": "gravity_tilt"|"gravity_up"|"zero_friction"|"time_freeze"|"bounce_world"|"heavy_light"|"magnet_pull", "triggerAt": 0.4, "angleDeg": 30} ở các cảnh luật bị lệch để đồ vật (ceramic_mug_3d, biscuit_jar_3d, book_stack_3d, chair) TRƯỢT/LẬT/BAY TRƯỚC rồi nhân vật mới mất thăng bằng! Hài duyên dáng, KHÔNG kinh dị!',
    history_weird:
      "Thể loại: CHUYỆN CÓ THẬT KỲ DỊ & HÀI HƯỚC TRONG LỊCH SỬ (phong cách Ricks Clips — những sự kiện có thật ngoài đời khó tin đến mức tưởng bịa: giải đấu kỳ quặc, phát minh điên rồ, vụ lách luật lịch sử cười ra nước mắt, vụ trộm kinh điển tự chui vào rọ, chiến lược thiên tài!). Gọi nhân vật bằng vai trò/nghề nghiệp ('nhà phát minh', 'tên trộm', 'vị vua', 'anh lính', 'tay thương lái') thay vì lặp tên riêng. Bối cảnh BAN NGÀY / HOÀNG HÔN rực rỡ!",
    clever_trick:
      "Thể loại: HÀI ĐẤU TRÍ / PHẢN ĐÒN CỰC GẮT / NHÂN QUẢ CƯỜI RA NƯỚC MẮT (chuyện đời thường, phố cổ, chợ, xưởng thợ rèn, quán ăn, tòa án, sân thượng: một kẻ khôn lỏi/tên trộm/ông khách hống hách định giở trò nhưng gặp đúng cao thủ như lão thợ rèn, bà chủ tiệm hay tay bảo vệ lật kèo cực hả hê!). Hài hước duyên dáng, CẤM mô-típ 'trao chìa khóa vàng / cấm bấm nút nhận 10 tỷ'!",
    science_mystery:
      "Thể loại: BÍ ẨN KHOA HỌC & MẸO VẬT LÝ CỰC THÔNG MINH (hiện tượng kỳ lạ ngoài đại dương, vịnh biển, núi tuyết, đồi thông, đảo hoang, trạm vũ trụ: mở đầu bằng cú sốc hoặc trò cá cược hài hước rồi giải mã bằng vật lý/sinh tồn cực thông minh!). Ánh sáng ban ngày/hoàng hôn sống động — KHÔNG phòng lab tối om!",
    whatif:
      "Thể loại: GIẢ TƯỞNG 'SẼ RA SAO NẾU' HÀI HƯỚC & ĐỘC LẠ (ý tưởng mới toanh chưa từng làm — VD: mọi cái bóng biết mách lẻo chủ nhân, đồ ăn bạn khen ngon sẽ lập tức nhân đôi, mọi lời khoe khoang hiện giá tiền thật trên trán, máy đếm bước chân biến thành tiền trả nợ... Gọi nhân vật bằng 'thanh niên này', 'anh shipper', 'ông hàng xóm', 'gã trộm', 'hắn'!).",
    scifi:
      "Thể loại: KHOA HỌC VIỄN TƯỞNG HÀI HƯỚC & PHIÊU LƯU (du hành thời gian gặp sự cố oái oăm, robot giúp việc hiểu quá sát nghĩa đen gây cười bể bụng, công nghệ đọc ký ức hay dịch chuyển tức thời — CẤM mô-típ phòng lab tối om / sập cửa khóa nhốt / rạp thực tế ảo!).",
    horror:
      "Thể loại: KINH DỊ BÍ ẨN ĐÊM KHUYA CÓ TWIST THÔNG MINH (câu chuyện lạ lùng ở phố cổ đêm sương, biệt thự đồi thông, rừng đêm, tàu điện ngầm cuối ngày hay ngôi đền tre — CẤM lặp tầng 13, thang máy, 3 giờ sáng hay phòng thí nghiệm khóa cửa!).",
  };

  // Dynamically discover ALL 3D worlds inside `locations/` (including auto_*, moon_far_side, pho_dem_mua, etc.) so videos never repeat old sets!
  const recentCast = loadRecentCastSignatures(8);
  const evolvedLocs: string[] = [];
  const allLibraryLocs: string[] = [];
  try {
    const locDir = path.join(REPO_ROOT, "locations");
    if (fs.existsSync(locDir)) {
      for (const fn of fs.readdirSync(locDir)) {
        if (!fn.endsWith(".json") || fn.startsWith("_") || fn.includes(".bak")) continue;
        const name = fn.replace(/\.json$/, "");
        if (name.startsWith("auto_")) evolvedLocs.push(name);
        else allLibraryLocs.push(name);
      }
    }
  } catch {
    // ignore fs error
  }
  const recentLocSet = new Set([...recentLocations, ...recentCast.locations]);
  const pool = [...new Set([...evolvedLocs, ...GENRE_LOCATIONS[genre], ...allLibraryLocs])];
  const freshLocs = pool.filter((loc) => !recentLocSet.has(loc) && !DARK_HORROR_LOCATIONS.has(loc) || (isHorror && !recentLocSet.has(loc)));
  const staleLocs = pool.filter((loc) => recentLocSet.has(loc));
  // Strictly hide recently used sets from allowedLocs whenever >= 6 fresh worlds are available!
  const allowedLocs = (freshLocs.length >= 6 ? freshLocs : pool).slice(0, 32);
  const avoidLocsLine = staleLocs.length
    ? `\n   - CẤM LẶP BỐI CẢNH CŨ (ĐÃ DÙNG Ở CÁC TẬP GẦN ĐÂY): ${staleLocs.slice(0, 18).join(", ")} — BẮT BUỘC CHỌN BỐI CẢNH MỚI TOANH Ở ĐẦU DANH SÁCH (không quay lại phòng lab/phòng khách/bệ tàu cũ)!`
    : `\n   - ƯU TIÊN CÁC BỐI CẢNH 3D MỚI CHƯA LẶP (gồm cả auto_*, moon_far_side, pho_dem_mua, ben_xe_mua_dem, open_world_hoian_lantern_river, open_world_dalat_pine_villa, open_world_saigon_rooftop_skyline, open_world_halong_floating_village)!`;
  const evolvedFx = Object.keys(CUSTOM_FX_REGISTRY);
  const allowedFx = [...new Set([...(isHorror ? PROMPT_HORROR_FX : PROMPT_BRIGHT_FX), ...evolvedFx])];

  // Load live R&D viral research briefs & master animation craft directives evolved by evolution-agent.ts
  let evolutionSection = "";
  try {
    const briefsPath = path.join(REPO_ROOT, "presets", "evolution-briefs.json");
    if (fs.existsSync(briefsPath)) {
      const briefs = JSON.parse(fs.readFileSync(briefsPath, "utf8")) as {
        styleDirectives?: string[];
        freshViralIdeas?: Array<{ genre: string; title: string; hook: string; twist: string; suggestedSetting: string }>;
      };
      const dirs = (briefs.styleDirectives ?? []).slice(0, 5);
      const matchingIdeas = (briefs.freshViralIdeas ?? []).filter((i) => i.genre === genre || genre === "whatif").slice(0, 2);
      if (dirs.length || matchingIdeas.length || evolvedLocs.length) {
        evolutionSection = [
          `\nCHỈ DẪN NGHIÊN CỨU TỪ KÊNH TRIỆU VIEW & BẬC THẦY HOẠT HÌNH 2.5D (CẬP NHẬT TỰ ĐỘNG):`,
          ...dirs.map((d) => `- ${d}`),
          ...(evolvedLocs.length ? [`- ƯU TIÊN trải nghiệm các bối cảnh 3D mới tự tiến hóa (không lặp cảnh cũ): ${evolvedLocs.join(", ")}`] : []),
          ...(matchingIdeas.length && !customTopic
            ? [
                `- Gợi ý nguồn cảm hứng tươi mới (tự biến tấu sáng tạo, không chép y nguyên): ${matchingIdeas
                  .map((i) => `"${i.title}" (Hook: ${i.hook} | Twist: ${i.twist})`)
                  .join(" ; ")}`,
              ]
            : []),
        ].join("\n");
      }
    }
    const memPath = path.join(REPO_ROOT, "state", "agent-training-memory.json");
    if (fs.existsSync(memPath)) {
      const mem = JSON.parse(fs.readFileSync(memPath, "utf8")) as {
        learnedRules?: string[];
        bannedCliches?: string[];
        genrePerformance?: Record<string, { avgViews: number; avgLikes: number }>;
        winningHookPatterns?: Array<{ pattern: string; avgViews: number }>;
      };
      const rules = (mem.learnedRules ?? []).slice(0, 6);
      const bans = (mem.bannedCliches ?? []).slice(0, 8);
      const moodHints = Object.values(CUSTOM_MOODS)
        .slice(0, 6)
        .map((m) => `${m.id} (${m.label}; FX gợi ý: ${m.recommendedFx.join("/")})`);
      const topHooks = (mem.winningHookPatterns ?? []).slice(0, 3).map((h) => `"${h.pattern}" (${h.avgViews} views TB)`);
      const gp = mem.genrePerformance?.[genre];
      if (rules.length || bans.length || moodHints.length) {
        evolutionSection += [
          `\nBỘ NHỚ TỰ HUẤN LUYỆN CHỐNG SẠN & KHÁN GIẢ v43 (state/agent-training-memory.json):`,
          ...(gp ? [`- Hiệu suất thật chủ đề ${genre}: ~${gp.avgViews} views TB, ${gp.avgLikes} likes TB.`] : []),
          ...(topHooks.length ? [`- Công thức mở đầu đang thắng trên CHÍNH kênh: ${topHooks.join(" | ")}`] : []),
          ...(moodHints.length ? [`- Bảng màu/FX mới AI tự tiến hóa (ưu tiên phối hợp): ${moodHints.join(" · ")}`] : []),
          ...rules.map((r) => `- ${r}`),
          ...(bans.length ? [`- CẤM TUYỆT ĐỐI MÔ-TÍP CŨ: ${bans.join(" | ")}`] : []),
        ].join("\n");
      }
    }
    const trendsPath = path.join(REPO_ROOT, "state", "trending-topics.json");
    if (fs.existsSync(trendsPath)) {
      const tr = JSON.parse(fs.readFileSync(trendsPath, "utf8")) as {
        winningPatterns?: string[];
        hotShorts?: Array<{ channel: string; title: string; viewsText: string; patternNote: string }>;
        ownChannelTop?: Array<{ title: string; genre: string; views: number }>;
        viralIdeaQueue?: Array<{ genre: string; title: string; hook: string; twist: string; score: number }>;
      };
      const topPatterns = (tr.winningPatterns ?? []).slice(0, 3);
      const topShorts = (tr.hotShorts ?? []).slice(0, 4);
      const ownTop = (tr.ownChannelTop ?? []).slice(0, 3);
      const hotIdeas = (tr.viralIdeaQueue ?? []).filter((i) => i.genre === genre || genre === "whatif").slice(0, 2);
      if (topPatterns.length || topShorts.length || ownTop.length || hotIdeas.length) {
        evolutionSection += [
          `\nRADAR XU HƯỚNG YOUTUBE & VN TRỰC TIẾP (state/trending-topics.json):`,
          ...topPatterns.map((p) => `- Công thức đang thắng: ${p}`),
          ...(topShorts.length
            ? [
                `- Mẫu video triệu view mới quét (chỉ học cấu trúc câu hook/twist, KHÔNG đạo nhái): ${topShorts
                  .map((s) => `[${s.channel} ${s.viewsText}] ${s.title}`)
                  .join(" | ")}`,
              ]
            : []),
          ...(ownTop.length
            ? [`- Chủ đề đang ăn view trên CHÍNH kênh mình: ${ownTop.map((v) => `${v.title} (${v.views} views)`).join(" | ")}`]
            : []),
          ...(hotIdeas.length && !customTopic
            ? [`- Ý tưởng bắt trend điểm cao nhất (có thể chọn và làm thật sâu sắc): ${hotIdeas.map((i) => `[${i.score}đ] "${i.title}" (Hook: ${i.hook} | Twist: ${i.twist})`).join(" ; ")}`]
            : []),
        ].join("\n");
      }
    }
  } catch {
    // non-fatal
  }

  const recommendedMusic =
    genre === "horror"
      ? "mystery"
      : genre === "rule_bent" || genre === "clever_trick"
        ? "upbeat"
        : genre === "history_weird" || genre === "science_mystery"
          ? "curious"
          : "tense";
  const evolvedMoodKeys = Object.keys(CUSTOM_MOODS);
  const recommendedLights = isHorror
    ? ["horror_moon", "night", "noir_detective", "dramatic", ...evolvedMoodKeys]
    : ["diorama_warm", "day", "golden", "dawn", "sunset_crimson", "dramatic", ...evolvedMoodKeys];
  const recommendedGrades = isHorror
    ? ["horror_cold", "noir", "cinematic", "teal_orange"]
    : ["warm", "cinematic", "golden_anime", "teal_orange", "default"];

  const sampleShot = isHorror
    ? `{
  "say": "Tên trộm lẻn sát hiên nhà cổ rồi thò tay tắt phụt chiếc đèn lồng sáng rực!",
  "location": "open_world_hoian_lantern_river",
  "light": "night",
  "grade": "cinematic",
  "framing": "medium",
  "focus": "thief",
  "camera": "pushIn",
  "camAngle": "eye",
  "lens": "standard",
  "transition": "cut",
  "fx": ["fireflies"],
  "sfx": ["footsteps", "whoosh"],
  "actors": [{ "id": "thief", "x": 0.36, "z": 0.56, "pose": "sneak", "expression": "scheming", "facing": "right", "talking": false }],
  "props": [{ "id": "porch_lantern", "type": "magic_lantern_3d", "x": 0.62, "z": 0.52, "scale": 0.90, "glow": true, "initialState": "on" }],
  "beats": [{ "at": "phụt", "actor": "thief", "pose": "chinSmug", "expression": "smug" }],
  "events": [{ "actor": "thief", "action": "toggleLight", "target": "porch_lantern.switch", "triggerState": "off", "at": "thò", "contactAt": "tắt", "endAt": "rực", "sfx": "whoosh" }]
}`
    : `{
  "say": "Thanh niên láu cá hả hê bật tung nắp rương, còn lão thợ rèn phía sau chỉ khoanh tay cười thầm!",
  "location": "open_world_halong_floating_village",
  "light": "day",
  "grade": "golden_anime",
  "framing": "full",
  "focus": "thief",
  "camera": "arcRight",
  "camAngle": "eye",
  "lens": "standard",
  "transition": "cut",
  "fx": ["dust"],
  "sfx": ["creak"],
  "actors": [
    { "id": "thief", "x": 0.34, "z": 0.56, "pose": "inspect", "expression": "grin", "facing": "right", "talking": false },
    { "id": "blacksmith", "x": 0.72, "z": 0.54, "pose": "crossed", "expression": "smug", "facing": "left", "talking": false }
  ],
  "props": [{ "id": "decoy_chest", "type": "iron_chest_3d", "x": 0.54, "z": 0.52, "scale": 0.82, "initialState": "closed" }],
  "beats": [
    { "at": "tung", "actor": "thief", "pose": "jawDrop", "expression": "shocked", "sfx": "gasp" },
    { "at": "thầm", "actor": "blacksmith", "pose": "laughBelly", "expression": "laugh" }
  ],
  "events": [{ "actor": "thief", "action": "openDoor", "target": "decoy_chest", "at": "hả", "contactAt": "bật", "endAt": "rương", "sfx": "creak" }]
}`;

  const recentList = usedTitles.slice(-18).map((t) => `- ${t}`).join("\n") || "(chưa có)";

  const topicDirective = customTopic?.trim()
    ? `\nCHỦ ĐỀ BẮT BUỘC DO CHỦ KÊNH ĐẶT TRÊN WEB STUDIO:\n"${customTopic.trim()}"\nHãy biến đúng ý tưởng này thành câu chuyện hoạt hình **46–58 giây (TỐI THIỂU 45 GIÂY)** cực cuốn, mạch truyện rõ ràng dễ hiểu đầu-cuối, xem xong muốn tua lại ngay!\n`
    : "";

  return `Bạn là đạo diễn hoạt hình 2.5D Beanmen v35 (phong cách Ricks Clips: nhân vật 2D sắc nét trong thế giới 3D KHỔNG LỒ 200m đầy đủ góc quay điện ảnh worm/low/high/bird/ots/dutch & cảnh chạy tracking lướt qua thành phố thật, giọng kể hài hước cuốn hút không bao giờ nhàm chán, chữ trong khung hình 100% Tiếng Việt!) cho kênh YouTube Shorts "Mỗi Tối Một Chuyện".
Hãy sáng tác 1 kịch bản hoạt hình 2.5D DỌC 9:16 MỚI HOÀN TOÀN bằng Tiếng Việt (**45–52 giây chặt như búa gõ để kéo % xem hết lên >= 85%!** — **13–15 cảnh nhịp nhanh**, mỗi cảnh **2.6–3.8 giây**, tổng **190–215 từ tiếng Việt** — KHÔNG lê thê!).
${topicDirective}
${genreBrief[genre]}
${evolutionSection}

LUẬT KỂ CHUYỆN & ĐIỆN ẢNH TRIỆU VIEW v49 — PHÁ TRẦN 1K VIEW (VI PHẠM SẼ BỊ LOẠI NGAY LẬP TỨC!):
1. TUYỆT ĐỐI KHÔNG ĐỌC TÊN RIÊNG LẶP ĐI LẶP LẠI (CẤM "Minh... Mai... Minh... Cụ Hòa..."):
   - Khán giả cực kỳ ngán kiểu kể chuyện máy móc cứ lặp đi lặp lại tên riêng từng câu!
   - HÃY đặt tên nhân vật trong \`cast\` bằng **VAI TRÒ / NGHỀ NGHIỆP / BIỆT DANH SINH ĐỘNG**:
     VD: \`"thief": {"name": "Tên trộm", ...}\`, \`"officer": {"name": "Viên cảnh sát", ...}\`, \`"referee": {"name": "Ông trọng tài", ...}\`, \`"blacksmith": {"name": "Lão thợ rèn", ...}\`, \`"shipper": {"name": "Anh shipper", ...}\`!
   - Trong lời kể \`"say"\`, gọi nhân vật tự nhiên, linh hoạt và giàu tính hài hước như người thật kể chuyện: **"một tên trộm khét tiếng"**, **"viên cảnh sát"**, **"thanh niên này"**, **"hắn"**, **"gã"**, **"lão"**, **"ông trọng tài"**, **"tay bảo vệ"** — tuyệt đối không lặp tên riêng!
2. KỊCH BẢN PHẢI CỰC CUỐN, LEO THANG KỊCH TÍNH/HÀI HƯỚC & CẤM ĐẠO LÝ SÁCH GIÁO KHOA:
   - **CẤM TUYỆT ĐỐI** các mô-típ đã lặp lại gây chán:
     * ❌ Cấm *"trao chìa khóa vàng / trao chìa khóa tiệm"*
     * ❌ Cấm *"tờ giấy ghi tuyệt đối cấm chạm/bấm nút đỏ/thổi đèn -> cuối cùng nhận thưởng 10 tỷ/10 triệu vì làm đúng luật"*
     * ❌ Cấm *"cụ già giả vờ thử lòng rồi tặng cả gia tài"*
     * ❌ Cấm *"hóa ra là rạp thực tế ảo / diễn viên đóng kịch / trò chơi khăm nhận tiền"*
     * ❌ Cấm kết kiểu đạo lý nhạt nhẽo (*"Từ hôm đó cả phố hết sạch trộm cắp..."*, *"Thế mới biết vũ trụ rộng lớn..."*, *"Ý nghĩa riêng của cuộc đời..."*, *"Bài học rút ra là..."*)!
   - HÃY viết cốt truyện **ĐỈNH CAO KIỂU RICKS CLIPS**: tình huống dở khóc dở cười leo thang không ngừng (truy đuổi điên rồ, phi vụ lách luật thiên tài, hiểu lầm dây chuyền cực hài, phản đòn cười chảy nước mắt) và kết bằng **CÚ TWIST / CÂU THOẠI CHỐT <= 14 TỪ SẮC LẸM** khiến người xem muốn tua lại xem ngay!
3. ĐẦY ĐỦ GÓC QUAY ĐIỆN ẢNH KIỂU RICKS CLIPS (CẤM QUAY MỘT GÓC PHẲNG "eye" SUỐT VIDEO!):
   - BẮT BUỘC thay đổi \`camAngle\` linh hoạt **ít nhất 5 góc máy khác nhau** trong video:
     * \`"worm"\` (-15° góc thấp sát đất ngước lên khoe tòa nhà/núi khổng lồ, đi kèm \`lens: "ultraWide"\` — dùng ở cảnh S01 hoặc S02, KHÔNG dùng ở cảnh S00!)
     * \`"low"\` (-9° góc anh hùng/rượt đuổi cực ngầu)
     * \`"high"\` (+25° góc cao trên cần cẩu khoe toàn cảnh phố/vịnh rộng lớn)
     * \`"bird"\` (+41° góc từ trên trời nhìn xuống cảnh truy đuổi kịch tính)
     * \`"ots"\` (góc xiên 3/4 qua vai đối mặt/đối thoại sâu 3D)
     * \`"dutch"\` (góc nghiêng ±8.5° khi sốc, hỗn loạn hoặc cao trào)
     * \`"eye"\` (góc ngang tầm mắt cận mặt phản ứng punchline)
   - Kèm \`lens\` đa dạng (\`"ultraWide"\` cho cảnh \`vast\`/khoe thế giới rộng từ S01 trở đi, \`"wide"\` cho cảnh rượt đuổi, \`"portrait"\`/\`"telephoto"\` cho cảnh cận mặt hook S00 & twist!).
4. CẢNH CHẠY PHẢI CHẠY THẬT QUA THẾ GIỚI 3D (CẤM DẶM CHÂN TẠI CHỖ!):
   - Khi nhân vật CHẠY (\`pose: "run"\` hoặc \`"sprintRace"\`): **TUYỆT ĐỐI KHÔNG** để \`moveTo\` đứng yên hay dịch 0.05m!
   - BẮT BUỘC cho nhân vật chạy **12–18 mét thật** trên đại lộ/bến tàu/sân thượng rộng (VD: \`"x": -1.5, "moveTo": 2.1, "facing": "right"\`) kết hợp \`"camera": "tracking"\` + \`"lens": "wide"\` (hoặc \`"ultraWide"\`) để máy quay lia đuổi theo sát sườn nhân vật trong khi nhà cửa, đèn lồng, cây cối, núi non lướt vùn vụt phía sau!
5. CÔNG THỨC PHÁ TRẦN 1K VIEW (0–3s HOOK + RE-HOOK 16s + TWIST VÒNG LẶP):
   - HỒI 1 — INSTANT SHOCK HOOK (Cảnh S00: **8–13 từ**, **BẮT BUỘC \`framing: "medium"\` hoặc \`"close"\`** + **tối đa 1 \`sfx\` sạch gọn hợp hành động** như \`click\`, \`shutter\`, \`thud\`, \`beep\` — **CẤM** \`whoosh\` gây tiếng è è đầu video!). Đập thẳng nhân vật TO RÕ + biến cố/con số sốc vào mắt ngay giây 0.0! **CẤM** \`framing: "vast"\` ở S00! **CẤM** mở bài chậm ("Nhìn kĩ...", "Thử thách...", "Tưởng tượng...", "Xin chào...", "Hôm nay...").
   - HỒI 1B — KHOE ĐẠI CẢNH 3D (Cảnh S01 hoặc S02: lúc này mới dùng \`framing: "vast"\` + \`camAngle: "worm"\` hoặc \`"high"\` để vừa giữ được giây 0 sắc nét vừa choáng ngợp quy mô!).
   - HỒI 2 — RE-HOOK GIỮA VIDEO (Cảnh S03–S05 quanh giây 14–20 — **chặn đứng tụt view!**): BẮT BUỘC chèn 1 cú lật leo thang (*"Nhưng chưa dừng lại ở đó..."*, *"Ai ngờ ngay giây sau..."*, *"Đúng lúc cả phố tưởng xong thì..."*). CHỈ dùng vật thể CÓ THẬT trong kho 3D (${ALLOWED_PROPS.slice(0, 32).join(", ")}) — **GIỮ LIÊN KẾT KHÔNG GIAN LOGIC TUYỆT ĐỐI** (1 đại bối cảnh 240m liền mạch như \`open_world_marathon_city\` hoặc 2 bối cảnh CÙNG khu vực!).
   - **ĐÁM ĐÔNG SỐNG ĐỘNG (\`shot.crowd\`)**: Mọi cảnh giải chạy marathon, cuộc đua, cổ động viên, sân vận động hoặc chợ đông **BẮT BUỘC** gắn \`"crowd": {"kind": "runners"|"spectators"|"market"|"students", "count": 18, "area": "both"}\`! CẤM làm giải chạy chỉ có 1-2 người trên đường hoang vắng!
   - **SỐ ÁO GẮN NGỰC THẬT (\`actor.bibNumber\`)**: Vận động viên/người chạy đua đặt \`"bibNumber": "099"\` thẳng trên nhân vật (gắn chắc vào ngực áo — CẤM thả tờ giấy lơ lửng trước bụng!).
   - **NHẤT QUÁN ĐẠO CỤ 1:1**: Nếu lời kể nói **"chiếc vali"** thì **MỌI** cảnh phải dùng \`"holding": "briefcase"\` (khớp \`briefcase_3d\`) — CẤM biến vali thành \`"moneybag"\` hay bao tải!
   - HỒI 3–4 — CAO TRÀO, IM LẶNG 0.72s & CÚ LẬT CƯỜI/SỐC (Cảnh S09–S14): Đặt \`"silenceDrop": true\` ngay trước cú chốt thật! **CẤM** đặt \`silenceDrop\` trước câu đạo lý/văn mẫu! Câu cuối ngắn gọn **<= 14 từ** nối tự nhiên về mở đầu (seamless loop) để người xem vô thức xem lặp vòng 2! CẤM spoken CTA ("Comment bên dưới...", "Bạn chọn A hay B?").
   - Tắt/bật đèn thật dùng \`"action": "toggleLight"\` (\`"triggerState": "off"|"on"\`); mở rương/két thật dùng \`"initialState": "closed"\` + \`"action": "openDoor"\`; bấm nút dùng \`"action": "pressButton"\`; đọc giấy tờ dùng \`insert: {"type":"document",...}\` tiếng Việt!
6. GIỌNG ĐỌC & ÂM THANH KHỚP 1:1:
   - GIỮ 100% GIỌNG **"Ngọc Huyền" với \`"rate": "+0%"\`** (KHÔNG đặt \`voiceOverride\`!).
   - CHỈ đặt 1–2 \`sfx\` đúng hành động mỗi cảnh (bắt buộc có 1 âm gọn hợp cảnh ở S00; CẤM spam \`gasp\`, \`crowd\`, \`laugh\`, \`pop\`, \`boing\` vô nghĩa!).
- 3 PHƯƠNG ÁN TIÊU ĐỀ A/B ("titleVariants"): 3 tiêu đề tiếng Việt gây tò mò/hài hước **<= 52 ký tự, TRÒN NGHĨA KHÔNG CỤT CHỮ** (KHÔNG nhồi hashtag!).
- BÌNH LUẬN CHỦ KÊNH ("ownerComment"): 1 câu hỏi chọn 2 phe A/B hoặc soi chi tiết ở giây 0:01–0:03 (45–180 ký tự có emoji, không chứa link).

LUẬT KỸ THUẬT & CHẤT LƯỢNG BẮT BUỘC:
1. CHỐNG LẶP CHỦ ĐỀ & 100% TIẾNG VIỆT TRONG VIDEO:
   - CẤM làm chủ đề tình yêu / crush / hẹn hò.
   - **100% CHỮ TRONG VIDEO PHẢI LÀ TIẾNG VIỆT CÓ DẤU**: Mọi \`props[].label\`, \`actors[].holdingLabel\`, bảng hiệu, nhãn giấy tờ, insert PHẢI viết tiếng Việt có dấu (VD: "VỀ ĐÍCH", "SỐ 099", "HÓA ĐƠN", "TUYỆT MẬT"). CẤM chữ tiếng Anh!
   - CẤM lặp lại bất kỳ tiêu đề/chủ đề cũ nào sau đây:
${recentList}
2. BỐI CẢNH LIỀN MẠCH & ÁNH SÁNG RICKS CLIPS SẮC NÉT:
   - Dùng **2–3 bối cảnh 3D logic cùng mạch truyện** (VD: đài thiên văn \`auto_sky_observatory\` -> phòng lab \`open_world_cyber_lab\`, hoặc quán bánh mì ngoài phố -> bên trong bếp) — **CẤM đứng chết cả 10–15 cảnh ở 1 bệ tàu/góc đường duy nhất**, và CẤM nhảy 3–4 thành phố vô lý không liên quan!
   - KHÔNG đặt \`laptop\`/\`book_stack_3d\` trực tiếp dưới đất trần — luôn đi kèm \`desk\`/\`table\`, không gắn \`pressButton\` lên \`camera_tripod\`, và không dùng \`speedlines\` ở cảnh đứng nghĩ!
   - "location" CHỈ chọn trong danh sách phù hợp thể loại này (ưu tiên các bối cảnh ĐẦU danh sách): ${allowedLocs.join(", ")}.${avoidLocsLine}
   - "light" CHỈ ưu tiên chọn trong: ${JSON.stringify(recommendedLights)}.
   - "grade" CHỈ ưu tiên chọn trong: ${JSON.stringify(recommendedGrades)}.
   - CẤM hiệu ứng làm bẩn hình (scanlines, darken, spotlight, glitch, metallicGlint, comicBam, shockwave) và KHÔNG dùng godrays trong nhà/ban đêm/đáy biển!
3. THIẾT KẾ NHÂN VẬT MỚI TOANH (KHÔNG CLONE TẬP CŨ!) & DIỄN XUẤT KHỚP 1:1:
   - "cast": OBJECT gồm 2–3 nhân vật MỚI HOÀN TOÀN — **CẤM 2 nhân vật trùng tóc, trùng áo, trùng màu chính** và **CẤM lặp lại bất kỳ tạo hình nào từ các tập gần đây**:
     * Tổ hợp đã dùng gần đây (CẤM LẶP): ${recentCast.descriptions.slice(0, 10).join(" | ") || "(chưa có)"}
     * Kiểu tóc (hair — 22 kiểu): ${JSON.stringify(HAIR)}
     * Trang phục (outfit — 26 bộ): ${JSON.stringify(OUTFITS)}
     * Mũ (hat — 20 kiểu): ${JSON.stringify(HATS)}
     * Kính mắt (glasses): ["none", "round", "square"] (BẮT BUỘC ưu tiên "none" để thấy rõ mắt & lông mày biểu cảm; CẤM đeo "monocle", "sunglasses" hay "sportShades" che mắt trừ cảnh cần đặc biệt, và CẤM biểu cảm "starstruck" mắt hình ngôi sao!)
     * Dáng người (build): ["normal", "big", "skinny", "kid", "tall"] + phụ kiện mustache / beard / lashes / accentColor.
     * Tự phối màu áo & tóc tông truyện tranh vẽ tay ấm áp, hài hòa (VD xanh coban #2d5ea8, nâu đất #a35e22, xanh rêu #3f7a52, đỏ gạch #b84a42, tím mận #7d4ca8 — CẤM màu neon chói gắt!), bám sát vai trò nhân vật — **KHÔNG chép lại mẫu cũ!**
   - ĐẶT "focus": "<actorId>" trên MỌI cảnh! Đổi cỡ cảnh "framing" linh hoạt >= 3 cỡ ("close", "medium", "full", "wide", cảnh toàn "vast" giữ <= 2 giây!), đảm bảo **>= 3 cảnh cận mặt ("close") và >= 2 cảnh cận vật chứng ("focus": "prop:...")**, nhân vật ở cảnh trung chiếm **55–65% chiều cao khung** và tắt hoàn toàn làm mờ hậu cảnh (0-DOF nét mọi khuôn mặt)!
   - **QUY TẮC 12 LUẬT CỨNG (skills/moitoi-claude-shorts):**
     * **NÓI GÌ THẤY NẤY**: tắt tiếng vẫn đoán được từng câu đang kể gì (nói Mặt Trăng/ảnh/bụi/số tiền -> phải có đúng bối cảnh/đạo cụ đó, cấm bãi tên lửa lạc quẻ!).
     * **KHÔNG BỊA**: CẤM tự bịa "AI đã xác nhận", "ba vết bụi tương tự", "suốt nửa thế kỷ" hay "bức ảnh năm xưa" không rõ tên tàu/năm! Chuyện thật phải nêu rõ mốc/nguồn; chuyện giả tưởng nói rõ "Nếu...".
     * **ĐÚNG NGƯỜI & ĐỨNG CHUNG KHUNG**: câu nói "các nhà khoa học" / "họ" phải chiếu đúng nhà khoa học/nhóm; BẮT BUỘC **>= 3 cảnh có 2 nhân vật đứng chung khung** (giữ nguyên trái–phải luật 180°), 1 người làm 1 người phản ứng!
     * **CẤM ĐỨNG ĐƠ**: ánh xạ động từ thành hành động thật (soi->\`inspect\`+kính lúp, cười chê->\`laughBelly\`, khẳng định->\`pointUp\`/\`nod\`, sững sờ->\`jawDrop\`/\`dodge\`, tìm thấy->\`pickUp\`, đi lại->\`moveTo\`).
   - CHỈ bật "talking": true khi nhân vật ĐANG NÓI THOẠI TRỰC TIẾP (có "quote"); lúc giọng kể đọc thì đặt "talking": false!
   - Trong khung dọc 9:16, đặt đạo cụ tương tác SÁT CẠNH nhân vật (|prop.x - actor.x| = 0.20..0.28) và nhân vật PHẢI quay mặt (facing) về phía đạo cụ!
   - Khi cảnh có 2 nhân vật, ĐẶT ít nhất 2 beats (1 hành động + 1 phản ứng) để không ai đứng đơ như tượng!
   - Ít nhất 9–12 cảnh có "beats" đổi "pose" VÀ "expression", và ít nhất 3–4 sự kiện thật trong "events" (không dùng event "walk" đứng yên tại chỗ!).
4. CẤU TRÚC JSON BEANMEN v35 CHUẨN 100%:
   - Các trường gốc được phép: title, titleVariants, ownerComment, seriesTag, format, cleanMode, burnCaptions, loopBack, noTransitionSfx, voice, rate, music, cast, shots.
   - "title": tiêu đề tiếng Việt hài hước/gây tò mò <= 52 ký tự, tròn nghĩa không cụt chữ.
   - "titleVariants": mảng 3 phương án tiêu đề <= 52 ký tự, tròn nghĩa.
   - "ownerComment": bình luận chủ kênh bám sát cú twist (45–180 ký tự).
   - "format": "9:16", "cleanMode": true, "burnCaptions": true, "loopBack": true, "noTransitionSfx": true, "voice": "Ngọc Huyền", "rate": "+0%", "music": "${recommendedMusic}".
   - "shots": **13 đến 15 cảnh nhịp nhanh** (tổng **190–215 từ tiếng Việt**, S00 ngắn 8–13 từ, các cảnh sau 12–16 từ để video chặt **45–51 giây**!). Các trường cho phép: say, location, light, grade, framing, focus, camera, camAngle, lens, camShake, transition, fx, sfx, quote, actors, props, beats, events, worldFx, worldRule, silenceDrop, whisper, insert.
   - KHÔNG dùng chapter, callout, ctaOverlay, choice, splitLabel, hud, letterbox, thoughtBubble, dof, motionBlur, sub.
   - Enum HỢP LỆ 100%:
     music: ${JSON.stringify(MUSIC)}
     camera: ${JSON.stringify(PROMPT_DYNAMIC_CAMERAS)}
     transition: ${JSON.stringify(PROMPT_SAFE_TRANSITIONS)}
     pose: ${JSON.stringify(POSES)}
     expression: ${JSON.stringify(EXPRESSIONS)}
     facing: ["left","right","front"]
     sfx: ${JSON.stringify(PROMPT_SAFE_SFX)}
     fx: ${JSON.stringify(allowedFx)}
     framing: ${JSON.stringify(FRAMINGS)}
     camAngle: ${JSON.stringify(CAM_ANGLES)}
     camShake: ${JSON.stringify(CAM_SHAKES)}
     lens: ${JSON.stringify(LENS_PRESETS)}
     events[].action: ${JSON.stringify(PROMPT_EVENT_ACTIONS)}
     events[].direction: ${JSON.stringify(ACTION_DIRECTIONS)}
   - "props": CHỈ dùng các type: ${ALLOWED_PROPS.join(", ")}. Đặt prop gần nhân vật trong khoảng 0.20..0.28 theo trục x (hoặc khác z >= 0.14).
   - Đặt actors[].x trong 0.28..0.72 cho cảnh đứng/đối thoại (hoặc -2.0..2.5 + moveTo cho cảnh chạy tracking đường dài!) và z trong 0.28..0.66; 2 nhân vật cùng cảnh cách nhau >= 0.28 theo x!
   - VIẾT MỌI CON SỐ TRONG "say" BẰNG CHỮ TIẾNG VIỆT (VD: "tám mươi tám", "mười cây số", "hai lần") để khớp 100% mốc từ TTS!
   - Mọi "at", "contactAt", "endAt" trong beats/events PHẢI là 1 từ tiếng Việt xuất hiện NGUYÊN VĂN trong "say" của cảnh đó!
   - Cảnh cuối PHẢI kết trọn câu có cú lật hài hước/thông minh rõ ràng, KHÔNG spoken CTA và KHÔNG đạo lý sáo rỗng! Chỉ dùng "fogCrawl" tối đa 2 cảnh ngoài trời ban đêm.

VÍ DỤ 1 SHOT MẪU ĐẸP, HÀI HƯỚC & HỢP LỆ CHO THỂ LOẠI NÀY:
${sampleShot}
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

  const WHISPER_RE = /(thì thầm|im lặng|nín thở|rợn gáy|lặng thinh|lạnh sống lưng|tiếng gõ cửa|bóng đen)/i;
  const INDOOR_LOC_RE = /(office|classroom|corridor|cafe|bakery|subway|train|room|bedroom|kitchen|lab|hospital|court|shop|store|library|hall|elevator|studio)/i;
  let whisperCount = 0;
  let fogCrawlCount = 0;
  let gaspCount = 0;

  const cleanShots: Shot[] = raw.shots.map((s, idx) => {
    const copy = { ...s, say: s.say.normalize("NFC") } as Record<string, unknown>;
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
    // Keep 100% consistent warm Ngọc Huyền narrator voice (no jarring voice switches mid-story!)
    delete copy.voiceOverride;

    // Keep transitions crisp so quality-gate picture.sharp == 0 (never dissolve/zoom/flash/wipePass/whip blur)
    if (
      copy.transition === "dissolve" ||
      copy.transition === "zoom" ||
      copy.transition === "flash" ||
      copy.transition === "wipePass" ||
      copy.transition === "iris" ||
      copy.transition === "whip"
    ) {
      copy.transition = "cut";
    }
    if (copy.camera === "static" || copy.camera === "locked" || copy.camera === "drift") {
      copy.camera = "pushIn";
    }

    // Subtle hushed horror delivery on atmospheric suspense lines (never shot 0 so hook lands loud & punchy)
    if (isMoody && idx > 0 && idx < raw.shots.length - 1 && s.whisper === undefined && whisperCount < 2 && WHISPER_RE.test(s.say)) {
      copy.whisper = true;
      whisperCount += 1;
    }

    // Sanitize SFX strictly to match script meaning (no random crowd/laugh/excess gasp spam, and ZERO buzzing SFX at 0.00s!)
    const sayLower = s.say.toLowerCase();
    const sfxMatched = (name: Shot["sfx"][number], isOpeningFrame: boolean): Shot["sfx"][number] | null => {
      if (isOpeningFrame && (name === "alarm" || name === "buzz" || name === "sub" || name === "rumble" || name === "engine")) return null;
      if (name === "crowd" && !/(đám đông|cả quán|cả lớp|cả chợ|mọi người|ồn ào|xôn xao)/i.test(sayLower)) return null;
      if (name === "laugh" && !/(cười|bật cười|cười lớn|cười khẩy)/i.test(sayLower)) return null;
      if (name === "gasp") {
        if (gaspCount >= 2) return null;
        gaspCount += 1;
      }
      return name;
    };
    let sfxList = [...new Set(s.sfx.map(cleanSfx).filter((x): x is Shot["sfx"][number] => Boolean(x)).map((x) => sfxMatched(x, idx === 0)).filter((x): x is Shot["sfx"][number] => Boolean(x)))];
    if (/(gõ cửa|gõ kính)/i.test(sayLower) && sfxList.includes("thud") && !sfxList.includes("knock")) {
      sfxList = sfxList.map((x) => (x === "thud" ? "knock" : x));
    }
    if (idx > 0 && /(còi báo|còi hú|đèn đỏ.*hú|báo động)/i.test(sayLower) && !sfxList.includes("alarm")) {
      sfxList = ["alarm", ...sfxList.filter((x) => x !== "gasp")];
    }
    copy.sfx = sfxList.slice(0, 2);
    const isIndoor = INDOOR_LOC_RE.test(String(s.location ?? ""));
    const filteredFx = (isMoody ? s.fx.filter((f) => !NIGHT_MOODY_TRAP_FX.has(f)) : s.fx).filter((f) => {
      if (UGLY_CLUTTER_FX.has(f)) return false;
      if (f === "money" && !/(mưa tiền|tiền rơi|triệu|tỷ|thỏi vàng|tiền bay|trúng số)/i.test(sayLower)) return false;
      if (f === "lightning" && !/(sét|sấm|chớp|bão|điện giật)/i.test(sayLower)) return false;
      if (f !== "fogCrawl") return true;
      if (isIndoor || fogCrawlCount >= 2) return false;
      fogCrawlCount += 1;
      return true;
    });
    copy.fx = filteredFx;
    copy.beats = s.beats.map((b) => {
      const nb = { ...b, at: typeof b.at === "string" ? b.at.normalize("NFC") : b.at };
      if (nb.sfx) {
        const mapped = cleanSfx(nb.sfx);
        const kept = mapped ? sfxMatched(mapped, false) : null;
        if (kept) nb.sfx = kept;
        else delete nb.sfx;
      }
      if (nb.fx && ((isMoody && NIGHT_MOODY_TRAP_FX.has(nb.fx)) || UGLY_CLUTTER_FX.has(nb.fx))) {
        delete nb.fx;
      }
      return nb;
    });
    // v30 100% Vietnamese in-world text enforcement on props, handheld labels & inserts
    if (Array.isArray(s.props) && s.props.length > 0) {
      copy.props = s.props.map((pr) =>
        typeof pr.label === "string" ? { ...pr, label: localizeInWorldTextToVietnamese(pr.label) } : pr,
      );
    }
    if (s.insert && typeof s.insert === "object") {
      const ins = { ...s.insert };
      if (typeof ins.title === "string") ins.title = localizeInWorldTextToVietnamese(ins.title);
      if (typeof ins.prefix === "string") ins.prefix = localizeInWorldTextToVietnamese(ins.prefix);
      if (typeof ins.suffix === "string") ins.suffix = localizeInWorldTextToVietnamese(ins.suffix);
      if (Array.isArray(ins.lines)) {
        ins.lines = ins.lines.map((line) => localizeInWorldTextToVietnamese(line));
      }
      copy.insert = ins;
    }

    // Auto-separate overlapping actors (>= 0.28 horizontal gap so shoulders/arms NEVER glue together!) & localize holdingLabel
    const actors = s.actors.map((a) => ({
      ...a,
      ...(typeof a.holdingLabel === "string" ? { holdingLabel: localizeInWorldTextToVietnamese(a.holdingLabel) } : {}),
    }));
    if (actors.length >= 2) {
      const order = actors.map((_, i) => i).sort((a, b) => actors[a].x - actors[b].x);
      for (let p = 1; p < order.length; p++) {
        const prev = actors[order[p - 1]];
        const curA = actors[order[p]];
        const dz = Math.abs((curA.z ?? 0.54) - (prev.z ?? 0.54));
        if (dz < 0.08 && curA.x - prev.x < 0.22) {
          const mid = Math.max(0.38, Math.min(0.62, (prev.x + curA.x) / 2));
          prev.x = Number(Math.max(0.26, mid - 0.12).toFixed(2));
          curA.x = Number(Math.min(0.74, mid + 0.12).toFixed(2));
        }
        if (typeof prev.moveTo === "number" && typeof curA.moveTo === "number" && Math.abs(curA.moveTo - prev.moveTo) < 0.26 && dz < 0.08) {
          delete curA.moveTo;
        }
      }
    }
    copy.actors = actors;
    return copy as Shot;
  });

  // Auto-mark dramatic 0.72s silence drop right before the final twist when none was specified
  if (cleanShots.length >= 6 && !cleanShots.some((s) => s.silenceDrop === true)) {
    const twistIdx = cleanShots.length - 1;
    cleanShots[twistIdx] = { ...cleanShots[twistIdx], silenceDrop: true };
  }

  // Never keep a generic "Crush" name in non-romance horror/scifi/whatif casts; preserve yellow coat when narration says "áo vàng"!
  const mentionsYellowCoat = cleanShots.some((s) => /áo\s+vàng/i.test(s.say ?? ""));
  const otherCoatColors = Object.entries(raw.cast)
    .filter(([id]) => id !== "crush")
    .map(([, c]) => String(c.color ?? "").toLowerCase());
  const pickRichCoStarColor = () => {
    const candidates = ["#2e7f85", "#7d4ca8", "#3f7a52", "#b26e2d", "#2d5ea8", "#b84a42"];
    const parse = (h: string) => {
      const m = /^#([0-9a-f]{6})$/i.exec(h);
      if (!m) return null;
      const n = parseInt(m[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    for (const cand of candidates) {
      const rc = parse(cand);
      if (!rc) continue;
      const clashes = otherCoatColors.some((oc) => {
        const ro = parse(oc);
        return ro ? Math.hypot(rc[0] - ro[0], rc[1] - ro[1], rc[2] - ro[2]) < 105 : false;
      });
      if (!clashes) return cand;
    }
    return "#2e7f85";
  };
  const cleanCast = Object.fromEntries(
    Object.entries(raw.cast).map(([id, char]) => [
      id,
      id === "crush" || (typeof char.name === "string" && /^crush$/i.test(char.name))
        ? {
            ...char,
            name: "Linh",
            color: char.color === "#f5c230" ? (mentionsYellowCoat ? "#e5a928" : pickRichCoStarColor()) : char.color,
          }
        : char,
    ]),
  );

  const coreTitle = clampTitle60(raw.title.normalize("NFC"));
  const title = `${coreTitle} #shorts`;

  const music = isMoody && raw.music === "upbeat" ? "tense" : raw.music;

  // v49/v58: Hard-protect Frame 0-3s & portrait readability! Never auto-promote shot[1] to ant-sized "vast" (use "wide").
  if (cleanShots.length >= 2 && cleanShots[0].framing === "vast") {
    const movedVast = cleanShots.some((sh, idx) => idx >= 1 && sh.framing === "vast");
    cleanShots[0].framing = "medium";
    if (cleanShots[0].lens === "ultraWide") cleanShots[0].lens = "standard";
    if (!movedVast && (cleanShots[1].events?.length ?? 0) === 0) {
      cleanShots[1].framing = "wide";
      cleanShots[1].lens = "wide";
    }
  }

  // v55.1: Eliminate blur-dip transitions (wipePass/dissolve/iris) that trip motion.sharp softFrames on 60fps renders
  for (let i = 0; i < cleanShots.length; i++) {
    const tr = cleanShots[i].transition;
    if (tr === "wipePass" || tr === "dissolve" || tr === "iris") {
      cleanShots[i] = { ...cleanShots[i], transition: "cut" };
    }
  }

  // v56.1/v58: Attach handheld story props ONLY when literally mentioned in narration (Unicode word boundaries!).
  // NEVER drop random table/chair/crate furniture onto running tracks, city crosswalks, or rich open-world 3D sets!
  if (cleanShots.length >= 6) {
    type PropSuggestion =
      | { mode: "holding"; holding: Shot["actors"][number]["holding"] }
      | { mode: "stage"; type: string; scale: number }
      | { mode: "none" };

    const isRichOutdoorWorld = (loc?: string) =>
      Boolean(loc && /^(?:open_world_|lang_que_|vuon_ao_sen_|auto_)/.test(loc));
    const isNoFurnitureZone = (loc?: string) =>
      Boolean(loc && /(?:track|marathon|street|city|village|lang_que|forest|park|pier|market|river|ao_sen|harbor|desert|snow|observatory)/i.test(loc));
    const SPEED_POSES = new Set(["run", "sprintRace", "dash", "fly", "fall", "kick", "punch", "dodge", "dive", "slide", "runPanic"]);

    const hasBoundary = (text: string, pat: string, flags = "iu") =>
      new RegExp(`(?<![\\p{L}\\p{N}])(?:${pat})(?![\\p{L}\\p{N}])`, flags).test(text);

    const pickStoryProp = (sayText: string, loc?: string): PropSuggestion => {
      if (hasBoundary(sayText, "điện thoại|tin nhắn|gọi điện|màn hình|app|video")) return { mode: "holding", holding: "phone" };
      if (hasBoundary(sayText, "kính lúp|soi|manh mối|dấu vết|bằng chứng")) return { mode: "holding", holding: "magnifier" };
      if (hasBoundary(sayText, "tiền|tỷ đồng|triệu đồng|mười tỷ|trăm tỷ|tiền lương|trả công|xấp tiền|kho báu")) return { mode: "holding", holding: "moneybag" };
      if (hasBoundary(sayText, "sổ sách|tờ giấy|hợp đồng|hóa đơn|lá thư|bức thư|mật thư|phong thư|chiếu chỉ|sắc lệnh|cuộn giấy|bản đồ|đề kiểm tra|sách|nhật ký")) return { mode: "holding", holding: "paper" };
      if (hasBoundary(sayText, "chìa khóa|ổ khóa|mật khẩu")) return { mode: "holding", holding: "key" };
      if (hasBoundary(sayText, "vương miện|bảo vật|giải thưởng|cúp|chiến thắng|danh hiệu")) return { mode: "holding", holding: "trophy" };
      if (hasBoundary(sayText, "đèn|nến|bóng tối|mất ngủ|đêm khuya|canh ba|ngọn đuốc")) return { mode: "holding", holding: "lantern" };
      if (hasBoundary(sayText, "ly trà|cốc nước|tách trà|cà phê|trà sữa|chén rượu")) return { mode: "holding", holding: "cup" };
      if (hasBoundary(sayText, "hai chiếc hộp|chiếc hộp|hộp xanh|hộp vàng|hộp đỏ|hộp gỗ|rương")) return { mode: "stage", type: "treasure_chest_3d", scale: 0.68 };
      if (!isNoFurnitureZone(loc)) {
        if (hasBoundary(sayText, "quán cà phê|cốc cà phê|bát phở|bàn ăn|nấu ăn|bánh mì")) return { mode: "stage", type: "table", scale: 0.88 };
        if (hasBoundary(sayText, "máy tính|robot|dữ liệu|mật mã|thuật toán", "iu") || /\bAI\b/.test(sayText)) return { mode: "stage", type: "table", scale: 0.88 };
      }
      if (hasBoundary(sayText, "vali|két sắt|gói hàng|hộp quà")) return { mode: "stage", type: "briefcase_3d", scale: 0.84 };
      return { mode: "none" };
    };

    // v61 Pre-Render visual.scene_variety Guarantee: never trap all 11-15 shots inside 1 legacy single-room set (like palace132)!
    const libAll = getLibrary();
    const uniqLocsNow = new Set(cleanShots.map((sh) => sh.location || "").filter(Boolean));
    const hasCohesiveOpen = [...uniqLocsNow].some((l) => /^(?:open_world_|lang_que_)/.test(l));
    if (uniqLocsNow.size < 2 && !hasCohesiveOpen) {
      const onlyLoc = [...uniqLocsNow][0] ?? "";
      const candidates =
        /(palace|temple|lang_que|hoian|ancient|royal)/i.test(onlyLoc) || /(vương quốc|hoàng gia|nhà vua|triều đình|cổ đại)/i.test(allText)
          ? ["open_world_hoian_lantern_river", "lang_que_mua_gat_v54", "open_world_city"]
          : isMoody
            ? ["open_world_midnight_alley", "open_world_night_street", "open_world_city"]
            : ["open_world_city", "open_world_cafe", "open_world_park"];
      const secondLoc =
        candidates.find((c) => c !== onlyLoc && fs.existsSync(path.join(REPO_ROOT, "locations", `${c}.json`))) ??
        "open_world_city";
      const act2Start = Math.floor(cleanShots.length * 0.35);
      const act2End = Math.max(act2Start + 2, Math.floor(cleanShots.length * 0.72));
      for (let i = act2Start; i < act2End && i < cleanShots.length; i++) {
        cleanShots[i] = { ...cleanShots[i], location: secondLoc };
      }
    }

    const libObj = libAll.objects;
    const hasVisualProp = (sh: Shot) =>
      (sh.props?.length ?? 0) > 0 ||
      sh.actors.some((a) => Boolean(a.holding)) ||
      Boolean(sh.insert) ||
      Boolean(sh.crowd) ||
      isRichOutdoorWorld(sh.location);
    for (let idx = 0; idx < cleanShots.length; idx++) {
      const sh = cleanShots[idx];
      // Strip speedlines from shots without high-speed action poses/impacts at script stage too
      const hasAction =
        sh.actors.some((a) => SPEED_POSES.has(a.pose ?? "stand")) ||
        sh.camera === "crashZoom" ||
        sh.fx.some((f) => f === "explosion" || f === "shockwave");
      if (!hasAction && sh.fx.includes("speedlines")) {
        cleanShots[idx] = { ...sh, fx: sh.fx.filter((f) => f !== "speedlines") };
      }
      if (sh.props.length > 0 || sh.actors.some((a) => Boolean(a.holding))) continue;
      const cur = cleanShots[idx];
      const leadA = cur.actors[0];
      const picked = pickStoryProp(cur.say ?? "", cur.location);
      if (
        picked.mode === "holding" &&
        leadA &&
        !leadA.holding &&
        !SPEED_POSES.has(leadA.pose ?? "stand") &&
        leadA.pose !== "swim" &&
        leadA.pose !== "lie" &&
        leadA.pose !== "collapse"
      ) {
        const nextActors = cur.actors.map((a, ai) => (ai === 0 ? { ...a, holding: picked.holding } : a));
        cleanShots[idx] = { ...cur, actors: nextActors };
      } else if (picked.mode === "stage" && !hasVisualProp(cur)) {
        const stageType = VALID_PROPS_2D.has(picked.type) || Boolean(libObj[picked.type]) ? picked.type : "crate";
        const candidates: Array<[number, number]> = [
          [leadA ? (leadA.x <= 0.5 ? Math.min(0.84, leadA.x + 0.30) : Math.max(0.16, leadA.x - 0.30)) : 0.68, 0.36],
          [0.50, 0.28],
          [0.84, 0.34],
          [0.16, 0.34],
        ];
        const safeSpot = candidates.find(([cx, cz]) =>
          cur.actors.every((a) => Math.abs((a.x ?? 0.5) - cx) >= 0.24 || Math.abs((a.z ?? 0.5) - cz) >= 0.24),
        );
        if (safeSpot) {
          cleanShots[idx] = {
            ...cur,
            props: [
              {
                id: `story_prop_${idx}`,
                type: stageType as Shot["props"][number]["type"],
                x: Number(safeSpot[0].toFixed(2)),
                z: Number(safeSpot[1].toFixed(2)),
                scale: picked.scale,
                count: 1,
                rotate: 0,
                enter: "pop",
                float: false,
                glow: false,
                moves: [],
              },
            ],
          };
        }
      }
    }

    // v61 Pre-Render visual.prop_density Guarantee: keep empty-prop shots strictly <= 55% (target <= 65%)
    const isEmptyPropShot = (sh: Shot) =>
      (sh.props?.length ?? 0) === 0 &&
      !sh.actors.some((a) => Boolean(a.holding)) &&
      !sh.insert &&
      !sh.crowd &&
      !(isRichOutdoorWorld(sh.location) && sh.actors.length >= 2);
    const storyThemeHolding: Shot["actors"][number]["holding"] = /(thư|giấy|chiếu chỉ|sách|sổ|hợp đồng|bản đồ)/i.test(allText)
      ? "paper"
      : /(tiền|tỷ|vàng|bạc|giàu)/i.test(allText)
        ? "moneybag"
        : /(đêm|ma|bí ẩn|mất ngủ|bóng tối)/i.test(allText)
          ? "lantern"
          : "book";
    let emptyCount = cleanShots.filter(isEmptyPropShot).length;
    for (let idx = 0; idx < cleanShots.length && emptyCount / cleanShots.length > 0.55; idx++) {
      const cur = cleanShots[idx];
      if (!isEmptyPropShot(cur)) continue;
      const leadA = cur.actors[0];
      if (
        leadA &&
        !leadA.holding &&
        !SPEED_POSES.has(leadA.pose ?? "stand") &&
        leadA.pose !== "swim" &&
        leadA.pose !== "lie" &&
        leadA.pose !== "collapse"
      ) {
        cleanShots[idx] = {
          ...cur,
          actors: cur.actors.map((a, ai) => (ai === 0 ? { ...a, holding: storyThemeHolding } : a)),
        };
        emptyCount--;
      }
    }
  }

  const storyObj: Record<string, unknown> = {
    ...raw,
    title,
    music,
    cast: cleanCast,
    format: "9:16",
    cleanMode: true,
    burnCaptions: true,
    loopBack: true,
    noTransitionSfx: true,
    characterStyle: "bean2d",
    voice: "Ngọc Huyền",
    // Pure natural +0% rate so VieNeu-TTS 48kHz Ngọc Huyền skips FFmpeg atempo completely (zero vocal distortion!)
    rate: "+0%",
    shots: cleanShots,
  };
  delete storyObj.thumbnail;

  return StorySchema.parse(storyObj);
}

const DANGLING_VI_END_RE = /\b(suốt|và|của|là|trong|với|khi|để|bị|mà|cho|nhưng|từ|trên|dưới|giữa|rất|hơi|một|những|các|này|đó|nào|thời|hạnh|chỉ|vì|do|hay|hoặc|cùng|đang|đã|sẽ|vẫn|lại|theo|về|ra|vào|lên|xuống|đến|tới)$/i;

export function clampTitle60(s: string): string {
  const clean = s
    .replace(/#shorts\b/gi, "")
    .replace(/#\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= 58) return clean;
  // First try breaking cleanly at a natural clause boundary (: — – , ? !)
  const head = clean.slice(0, 58);
  const clauseMatch = /^(.{24,56}?)(?::|—|–|,|\?|!)\s*/.exec(head);
  if (clauseMatch && clauseMatch[1].trim().length >= 24 && !DANGLING_VI_END_RE.test(clauseMatch[1].trim())) {
    const sep = head.charAt(clauseMatch[1].length);
    return `${clauseMatch[1].trim()}${sep === "?" || sep === "!" ? sep : ""}`;
  }
  const lastSpace = head.lastIndexOf(" ");
  let out = (lastSpace > 28 ? head.slice(0, lastSpace) : head).replace(/[,:;–—-]+$/, "").trim();
  // Strip any dangling trailing Vietnamese connector/half-compound word (up to 3 words back)
  for (let i = 0; i < 3; i++) {
    if (!DANGLING_VI_END_RE.test(out)) break;
    const prevSpace = out.lastIndexOf(" ");
    if (prevSpace < 18) break;
    out = out.slice(0, prevSpace).replace(/[,:;–—-]+$/, "").trim();
  }
  return out;
}

export function extractTitleVariants(raw: unknown, story: Story, genre: Genre): [string, string, string] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushValid = (cand: unknown) => {
    if (typeof cand !== "string") return;
    const t = clampTitle60(cand);
    if (t.length < 10 || CRUSH_BLOCK_RE.test(t) || /https?:\/\//i.test(t)) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  };

  pushValid(story.title);
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const tv = (raw as Record<string, unknown>).titleVariants;
    if (Array.isArray(tv)) {
      for (const item of tv) pushValid(item);
    }
  }

  const base = clampTitle60(story.title);
  const shortBase = base.length > 40 ? base.slice(0, 39).replace(/\s+\S*$/, "").trim() : base;
  const strippedWhatIf = shortBase.replace(/^sẽ ra sao nếu\s+/iu, "").trim() || shortBase;
  const fallbackPool: Record<Genre, string[]> = {
    horror: [
      `Đừng quay lại nếu gặp: ${shortBase}`,
      `Chuyện đêm khuya: ${shortBase}`,
      `Cái kết rợn người của ${shortBase.toLowerCase()}`,
    ],
    rule_bent: [
      `Nếu luật đời đổi ngược: ${shortBase}`,
      `Chuyện gì xảy ra khi ${strippedWhatIf.toLowerCase()}?`,
      `Cú lật kèo không ngờ: ${shortBase}`,
    ],
    whatif: [
      `Sẽ ra sao nếu ${strippedWhatIf.toLowerCase()}?`,
      `Điều điên rồ khi ${strippedWhatIf.toLowerCase()}`,
      `Cú twist cuối cùng: ${strippedWhatIf}`,
    ],
    scifi: [
      `Tương lai đáng sợ: ${strippedWhatIf}`,
      `Sẽ ra sao nếu ${strippedWhatIf.toLowerCase()}?`,
      `Bí mật phía sau ${strippedWhatIf.toLowerCase()}`,
    ],
    history_weird: [
      `Chuyện có thật khó tin: ${shortBase}`,
      `Sự thật lịch sử: ${shortBase}`,
      `Không ai ngờ nổi vụ ${shortBase.toLowerCase()}`,
    ],
    clever_trick: [
      `Pha lách luật thiên tài: ${shortBase}`,
      `Cách lật kèo cực gắt: ${shortBase}`,
      `Ông chủ câm nín vì ${shortBase.toLowerCase()}`,
    ],
    science_mystery: [
      `Bí ẩn khoa học: ${shortBase}`,
      `Sự thật đằng sau ${shortBase.toLowerCase()}`,
      `Vì sao ${shortBase.toLowerCase()} lại xảy ra?`,
    ],
  };

  for (const fb of fallbackPool[genre]) {
    if (out.length >= 3) break;
    pushValid(fb);
  }
  while (out.length < 3) {
    out.push(clampTitle60(`${shortBase} (Bản ${out.length + 1})`));
  }
  return [out[0], out[1], out[2]];
}

export function extractOwnerComment(raw: unknown, genre: Genre): string {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const candidate = (raw as Record<string, unknown>).ownerComment;
    if (typeof candidate === "string") {
      const clean = candidate.replace(/\s+/g, " ").trim();
      if (
        clean.length >= 18 &&
        clean.length <= 240 &&
        !CRUSH_BLOCK_RE.test(clean) &&
        !/https?:\/\//i.test(clean)
      ) {
        return clean;
      }
    }
  }
  return defaultOwnerCommentForGenre(genre);
}

export function listFallbackCandidates(genre: Genre, history: PublishedHistory, rotateSeed = 0): ScriptEpisode[] {
  const usedIds = new Set(history.entries.map((e) => e.episodeId).filter(Boolean));
  const nonCrush = ALL_100_EPISODES.filter((ep) => {
    if (ep.cat === 2 || ep.cat === 3 || usedIds.has(ep.id)) return false;
    const fullText = [
      ep.title,
      ep.acts.hook,
      ep.acts.rule,
      ep.acts.crisis,
      ep.acts.dilemmaSay,
      ep.acts.climax,
      ep.acts.twist,
      ep.pinnedComment,
    ].join(" ");
    return !CRUSH_BLOCK_RE.test(fullText);
  });
  if (nonCrush.length === 0) {
    throw new Error("All non-crush fallback episodes in script-bank-100 have already been used!");
  }
  const matchesGenre = (ep: ScriptEpisode) => {
    if (genre === "horror") return ep.cat === 7;
    if (genre === "scifi" || genre === "science_mystery") return ep.cat === 5 || ep.cat === 8;
    if (genre === "clever_trick" || genre === "history_weird" || genre === "rule_bent") return ep.cat === 6 || ep.cat === 10 || ep.cat === 4;
    return ep.cat === 4 || ep.cat === 6 || ep.cat === 10 || ep.cat === 1;
  };
  const rotate = (list: ScriptEpisode[]) => {
    if (list.length <= 1 || !rotateSeed) return list;
    const k = ((Math.trunc(rotateSeed) % list.length) + list.length) % list.length;
    return [...list.slice(k), ...list.slice(0, k)];
  };
  const preferred = rotate(nonCrush.filter(matchesGenre));
  const others = rotate(nonCrush.filter((ep) => !matchesGenre(ep)));
  return [...preferred, ...others];
}

/** Keeps complete natural Vietnamese sentences (never cuts mid-phrase!) up to ~32 words per shot. */
function keepCompleteSentences(text: string, maxWords = 32): string {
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

function stripWarmupOpener(text: string): string {
  const stripped = text.replace(/^(Hãy\s+)?(Thử\s+)?(Tưởng tượng|Giả sử)(\s+xem|\s+nếu)?\s*[,:-]?\s*/iu, "").trim();
  if (stripped.length < 12) return text;
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

export function stripTrailingSpokenCta(text: string): string {
  const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 1) return text;
  const CTA_RE =
    /(Comment|Bình luận|Tranh luận bên dưới|Phe A|Phe B|thuộc phe|chọn phe|Bạn sẽ chọn|Bạn chọn|Bạn sẽ mở|Bạn sẽ làm gì|Bạn có dám|Bạn trụ nổi|Bạn có trụ nổi|Còn bạn thì sao|Đăng ký kênh|Nhấn đăng ký|Theo bạn thì|để lại ý kiến|chia phe)/iu;
  let end = sentences.length;
  while (end > 1 && CTA_RE.test(sentences[end - 1])) {
    end -= 1;
  }
  return sentences.slice(0, end).join(" ");
}

function splitFastSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const totalWords = clean.split(/\s+/).length;
  if (sentences.length >= 2 && totalWords > 15) {
    // Balance word counts into 2 punchy 2.4-3.8s sub-shots
    let bestSplit = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < sentences.length; i++) {
      const w1 = sentences.slice(0, i).join(" ").split(/\s+/).length;
      const w2 = sentences.slice(i).join(" ").split(/\s+/).length;
      if (w1 < 4 || w2 < 4) continue;
      const diff = Math.abs(w1 - w2);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplit = i;
      }
    }
    const part1 = keepCompleteSentences(sentences.slice(0, bestSplit).join(" ").trim(), 22);
    const part2 = keepCompleteSentences(sentences.slice(bestSplit).join(" ").trim(), 22);
    if (part1 && part2) return [part1, part2];
  }
  // If a single long sentence (>= 22 words) has a clean natural dash/comma pause, split into 2 fast visual beats
  if (totalWords >= 22) {
    const clauses = clean.split(/\s*(?:—|–|;)\s*|,\s+/).filter(Boolean);
    if (clauses.length >= 2) {
      let best = 1;
      let bestDiff = Infinity;
      for (let i = 1; i < clauses.length; i++) {
        const w1 = clauses.slice(0, i).join(", ").split(/\s+/).length;
        const w2 = clauses.slice(i).join(", ").split(/\s+/).length;
        if (w1 < 6 || w2 < 6) continue;
        const diff = Math.abs(w1 - w2);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = i;
        }
      }
      const p1 = clauses.slice(0, best).join(", ").trim();
      const p2Raw = clauses.slice(best).join(", ").trim();
      if (p1.split(/\s+/).length >= 6 && p2Raw.split(/\s+/).length >= 6) {
        const p2 = p2Raw.charAt(0).toUpperCase() + p2Raw.slice(1);
        return [/[.!?]$/.test(p1) ? p1 : `${p1}.`, p2];
      }
    }
  }
  return [keepCompleteSentences(clean, 28)];
}

const NEXT_CAMERA_MAP: Record<string, Shot["camera"]> = {
  pushIn: "arcRight",
  pullOut: "pushIn",
  tracking: "arcLeft",
  arcRight: "pushIn",
  arcLeft: "pullOut",
  panLeft: "pushIn",
  panRight: "pushIn",
};

const CURATED_HERO_PALETTES: Array<{ color: string; accentColor: string }> = [
  { color: "#2d5ea8", accentColor: "#f4cd56" },
  { color: "#a35e22", accentColor: "#f6ecd6" },
  { color: "#3f7a52", accentColor: "#f5e6b8" },
  { color: "#b84a42", accentColor: "#f6e5c0" },
  { color: "#7d4ca8", accentColor: "#e6d8f5" },
  { color: "#2e7f85", accentColor: "#f4dca0" },
  { color: "#8c5a32", accentColor: "#f3e3c3" },
  { color: "#4a6b4e", accentColor: "#f2d88f" },
  { color: "#b26e2d", accentColor: "#faf2df" },
  { color: "#3a557c", accentColor: "#f0c869" },
  { color: "#9c4b5b", accentColor: "#f7e6d4" },
  { color: "#5e6c38", accentColor: "#f5df9c" },
  { color: "#6e4c3a", accentColor: "#f2e2c8" },
  { color: "#35687a", accentColor: "#f5d47a" },
];

const CURATED_HAIR_COLORS = ["#241726", "#3a2417", "#5c351e", "#7a4a24", "#2e1f47", "#334155", "#6b2b23", "#cbd5e1"];
const GENERAL_OUTFITS = OUTFITS.filter((o) => !["prisoner", "spacesuit", "royalRobe", "policeVn", "aoDai", "dress", "chefApron", "apron"].includes(o));
const GENERAL_HAIRS = HAIR.filter((h) => h !== "none" && h !== "ancientTopknot");
const GENERAL_GLASSES: Array<string> = ["none", "none", "none", "none", "none", "none", "none", "round"];
const GENERAL_HATS: Array<string> = ["none", "none", "none", "none", "none", "none", "straw", "beret", "beanie", "cap"];

export interface RecentCastMemory {
  combos: Set<string>;
  descriptions: string[];
  locations: Set<string>;
}

/** Scans the most recent generated stories so the agent never recycles the exact same character look or scene. */
export function loadRecentCastSignatures(maxFiles = 8): RecentCastMemory {
  const combos = new Set<string>();
  const descriptions: string[] = [];
  const locations = new Set<string>();
  try {
    const storiesDir = path.join(REPO_ROOT, "stories");
    if (!fs.existsSync(storiesDir)) return { combos, descriptions, locations };
    const allStoryFiles = fs
      .readdirSync(storiesDir)
      .filter((f) => /^(auto-|v\d+)/.test(f) && f.endsWith(".json"))
      .map((f) => ({ f, mtime: fs.statSync(path.join(storiesDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime || b.f.localeCompare(a.f));
    const files = allStoryFiles.slice(0, maxFiles);
    for (const { f } of allStoryFiles) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(storiesDir, f), "utf8")) as {
          shots?: Array<{ location?: string }>;
        };
        for (const sh of d.shots ?? []) {
          if (sh.location) locations.add(sh.location);
        }
      } catch {
        // ignore unreadable JSON
      }
    }
    for (const { f } of files) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(storiesDir, f), "utf8")) as {
          cast?: Record<string, Record<string, unknown>>;
        };
        for (const [id, ch] of Object.entries(d.cast ?? {})) {
          const h = String(ch.hair ?? "none");
          const o = String(ch.outfit ?? "shirt");
          const col = String(ch.color ?? "");
          combos.add(`${h}|${o}`);
          if (descriptions.length < 16) descriptions.push(`${id}: ${h}+${o}(${col})`);
        }
      } catch {
        // ignore unreadable JSON
      }
    }
  } catch {
    // ignore fs errors
  }
  return { combos, descriptions, locations };
}

function stableHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Guarantees every cast member has a unique hair, outfit, and primary color inside the story
 * AND does not clone any (hair|outfit) combination from recent episodes.
 */
export function ensureUniqueCast(
  cast: Record<string, Record<string, unknown>>,
  seedText: string,
  recentCombos: Set<string> = new Set(),
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  const usedHairs = new Set<string>();
  const usedOutfits = new Set<string>();
  const usedColors: string[] = [];
  const baseHash = stableHash(seedText || "moitoi");

  const parseHexRgb = (hex: string): [number, number, number] | null => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const isSimilarColor = (a: string, b: string): boolean => {
    if (a.toLowerCase() === b.toLowerCase()) return true;
    const ra = parseHexRgb(a), rb = parseHexRgb(b);
    if (!ra || !rb) return false;
    const dist = Math.hypot(ra[0] - rb[0], ra[1] - rb[1], ra[2] - rb[2]);
    // Reject visually twinning shades like #2d7ce6 vs #2d5ea8 (dist ~62) or #3f7a52 vs #4a6b4e
    return dist < 105;
  };
  const isWashedOutColor = (hex: string): boolean => {
    const rgb = parseHexRgb(hex);
    if (!rgb) return false;
    const maxC = Math.max(rgb[0], rgb[1], rgb[2]);
    const minC = Math.min(rgb[0], rgb[1], rgb[2]);
    const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    return luma > 212 && (maxC - minC) < 42;
  };
  const colorTaken = (c: string) => usedColors.some((u) => isSimilarColor(u, c));

  Object.entries(cast).forEach(([id, raw], idx) => {
    const ch: Record<string, unknown> = { ...raw };
    const roleHash = stableHash(`${baseHash}:${id}:${idx}`);
    let hair = String(ch.hair ?? GENERAL_HAIRS[roleHash % GENERAL_HAIRS.length]);
    let outfit = String(ch.outfit ?? GENERAL_OUTFITS[(roleHash >> 3) % GENERAL_OUTFITS.length]);
    let color = String(ch.color ?? CURATED_HERO_PALETTES[(roleHash >> 5) % CURATED_HERO_PALETTES.length].color).toLowerCase();

    const needsRedesign =
      usedHairs.has(hair) ||
      usedOutfits.has(outfit) ||
      colorTaken(color) ||
      isWashedOutColor(color) ||
      recentCombos.has(`${hair}|${outfit}`);

    if (needsRedesign) {
      // Pick fresh hair + outfit pair never used in this story OR recent episodes
      let found = false;
      for (let step = 0; step < GENERAL_HAIRS.length * GENERAL_OUTFITS.length; step++) {
        const hCand = GENERAL_HAIRS[(roleHash + step * 5) % GENERAL_HAIRS.length];
        const oCand = GENERAL_OUTFITS[(Math.floor(roleHash / 7) + step * 3) % GENERAL_OUTFITS.length];
        if (!usedHairs.has(hCand) && !usedOutfits.has(oCand) && !recentCombos.has(`${hCand}|${oCand}`)) {
          hair = hCand;
          outfit = oCand;
          found = true;
          break;
        }
      }
      if (!found) {
        hair = GENERAL_HAIRS[(roleHash + idx * 7) % GENERAL_HAIRS.length];
        outfit = GENERAL_OUTFITS[(roleHash + idx * 11) % GENERAL_OUTFITS.length];
      }
      // Pick high-contrast harmonious color distinct from co-star hues (never blue+blue!)
      for (let pIdx = 0; pIdx < CURATED_HERO_PALETTES.length; pIdx++) {
        const pal = CURATED_HERO_PALETTES[(roleHash + pIdx) % CURATED_HERO_PALETTES.length];
        if (!colorTaken(pal.color)) {
          color = pal.color.toLowerCase();
          ch.accentColor = pal.accentColor;
          break;
        }
      }
      ch.hair = hair;
      ch.outfit = outfit;
      ch.color = color;
      if (!ch.hairColor || ch.hairColor === "#1b1d28") {
        ch.hairColor = CURATED_HAIR_COLORS[(roleHash + idx * 3) % CURATED_HAIR_COLORS.length];
      }
      if (!ch.glasses || ch.glasses === "none") {
        ch.glasses = GENERAL_GLASSES[(roleHash >> 2) % GENERAL_GLASSES.length];
      }
      if (!ch.hat || ch.hat === "none") {
        ch.hat = GENERAL_HATS[(roleHash >> 4) % GENERAL_HATS.length];
      }
      const builds = ["normal", "big", "skinny", "tall"];
      if (!ch.build || idx > 0) ch.build = builds[(roleHash + idx) % builds.length];
    }

    usedHairs.add(hair);
    usedOutfits.add(outfit);
    usedColors.push(color);
    out[id] = ch;
  });

  return out;
}

/** Infers distinct story-matched cast appearance from script text without recycling the same 5 heroStyles or Khang clone. */
function inferStoryMatchedCast(ep: ScriptEpisode, baseCast: Story["cast"]): Story["cast"] {
  const fullText = [
    ep.title,
    ep.acts.hook,
    ep.acts.rule,
    ep.acts.crisis,
    ep.acts.dilemmaSay,
    ep.acts.climax,
    ep.acts.twist,
  ].join(" ");
  const out: Story["cast"] = {};
  for (const [id, c] of Object.entries(baseCast)) {
    out[id] = { ...c };
  }
  const recent = loadRecentCastSignatures(8);

  const secKey = Object.keys(out).find((k) => k !== "ban");
  if (secKey) {
    if (/(cô bạn áo vàng|cô gái áo vàng)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Lan", color: "#f59e0b", outfit: "trenchCoat", hair: "sleekBob", hairColor: "#2b1c14", hat: "none", glasses: "none", lashes: true, build: "skinny" };
    } else if (/(hoàng thượng|nhà vua|đức vua|hoàng đế)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Hoàng Thượng", color: "#d97706", outfit: "royalRobe", hair: "ancientTopknot", hairColor: "#1f2937", hat: "crown", hatColor: "#facc15", mustache: true, glasses: "none", build: "big" };
    } else if (/(đầu bếp|bánh mì|chủ quán phở|quán phở|tiệm bánh|bán phở)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Bác Bếp", color: "#cc9e28", accentColor: "#faf8f4", outfit: "chefApron", hair: "baldSide", hairColor: "#e6e8f0", hat: "chef", mustache: true, glasses: "none", build: "big" };
    } else if (/(cảnh sát|công an|bảo vệ|tuần tra|bắt giữ)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Anh Hùng", color: "#5f7a4e", accentColor: "#f6c940", outfit: "policeVn", hair: "short", hairColor: "#1e293b", hat: "police", hatColor: "#4b623d", glasses: "none", build: "normal" };
    } else if (/(nông dân|miền tây|làng quê|bà con|bác nông)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Bác Tư", color: "#6b5038", accentColor: "#f8f6f0", outfit: "aoBaBa", hair: "baldSide", hairColor: "#e2e4ec", hat: "straw", mustache: true, glasses: "none", build: "normal" };
    } else if (/(áo dài|cô giáo|nữ sinh|truyền thống|ngày tết)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Ngọc", color: "#e11d48", outfit: "aoDai", hair: "braids", hairColor: "#1e1b24", hat: "none", glasses: "none", lashes: true, build: "skinny" };
    } else if (/(cô gái|cô bạn|sếp nữ|chị chủ)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Mai", color: "#e11d48", outfit: "trenchCoat", hair: "highPuff", hairColor: "#3b1d0e", hat: "none", lashes: true, glasses: "round", build: "skinny" };
    } else if (/(thám tử|điều tra|luật sư)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Thám Tử Ba", color: "#9c7248", outfit: "trenchCoat", hair: "sideSwept", hairColor: "#334155", hat: "bowler", hatColor: "#334155", mustache: true, glasses: "none", build: "normal" };
    } else if (/(sếp|ông chủ|tỷ phú|chủ tiệm|quan)/i.test(fullText)) {
      out[secKey] = { ...out[secKey], name: "Ông Ba", color: "#a35e22", outfit: "cardigan", hair: "baldSide", hairColor: "#e6e8f0", hat: "none", mustache: true, glasses: "none", build: "big" };
    }
  }
  if (out.ban) {
    // Warm cobalt illustrated jacket matching v55 toon.ts (replaces harsh neon #0284c7!)
    out.ban = { ...out.ban, color: out.ban.color === "#0284c7" || out.ban.color === "#3b82f6" ? "#2d5ea8" : out.ban.color, glasses: "none" };
  }

  const ensured = ensureUniqueCast(out as Record<string, Record<string, unknown>>, `${ep.id}:${ep.title}`, recent.combos) as Story["cast"];
  // v58: Explicit narration color cues ("đối thủ áo vàng", "bạn áo vàng") always override random palette rotation!
  if (secKey && ensured[secKey] && /(?:đối thủ|người bạn|cô bạn|cô gái|anh chàng|kẻ|hắn)\s+áo\s+vàng/i.test(fullText)) {
    ensured[secKey] = { ...ensured[secKey], color: "#f59e0b" };
  }
  return ensured;
}

/** Suggests a concrete visible prop matching the Vietnamese narration — handheld items attach to actor.holding, stage props stay grounded! */
function inferPropForShotText(say: string): { type: string; scale: number; handheld?: boolean } | null {
  const s = say.toLowerCase();
  if (/(trà sữa|ly trà|tách trà|cà phê|cốc nước|uống một ngụm)/i.test(s)) return { type: "cup", scale: 0.9, handheld: true };
  if (/(chìa khóa|ổ khóa|mở khóa|vặn khóa)/i.test(s)) return { type: "key", scale: 0.72, handheld: true };
  if (/(tài khoản|số dư|ngân hàng|chuyển khoản|điện thoại|tin nhắn|nhắn tin)/i.test(s)) return { type: "phone", scale: 0.85, handheld: true };
  if (/(hộp vàng|chiếc hộp|hai chiếc hộp|hộp xanh|hộp đỏ|hộp gỗ|rương)/i.test(s)) return { type: "treasure_chest_3d", scale: 0.68 };
  if (/(thỏi vàng|tập tiền|cọc tiền|tiền mặt|vali tiền|xấp tiền|đồng bạc)/i.test(s)) return { type: "money_pile_3d", scale: 0.85 };
  if (/(két sắt|mở két|cửa két)/i.test(s)) return { type: "safe_vault_3d", scale: 0.82 };
  if (/(kính lúp|soi kỹ|soi kĩ|phóng to)/i.test(s)) return { type: "magnifier", scale: 0.65, handheld: true };
  if (/(cúp|giải đấu|chiến thắng|danh hiệu)/i.test(s)) return { type: "trophy", scale: 0.92, handheld: true };
  if (/(vali|cặp táp)/i.test(s)) return { type: "briefcase_3d", scale: 0.85 };
  if (/(công thức|cuốn sách|cuốn sổ|sổ ảnh|nhật ký|tờ giấy|hợp đồng|bản đồ)/i.test(s)) return { type: "book", scale: 0.88, handheld: true };
  if (/(máy tính|laptop|siêu máy|hệ thống|quét ai)/i.test(s)) return { type: "table", scale: 0.88 };
  if (/(cánh cửa|bật mở|đóng sầm)/i.test(s)) return { type: "door", scale: 0.92 };
  if (/(phong bì|lá thư|vé|thiệp)/i.test(s)) return { type: "paper", scale: 0.85, handheld: true };
  return null;
}

const LEGACY_UGLY_LOCATION_UPGRADE: Record<string, string> = {
  open_world_prehistoric_wild: "lang_que_mua_gat_v54",
  open_world_desert_island: "open_world_tropical_beach",
  open_world_cable_car_sky: "open_world_dalat_pine_villa",
};

export function buildFallbackShortFromBank(ep: ScriptEpisode): Story {
  const base = episodeToStory(ep);
  const lib = getLibrary();
  const isDarkCat = ep.cat === 5 || ep.cat === 7;
  const matchedCast = inferStoryMatchedCast(ep, base.cast);
  const expandedShots: Shot[] = [];
  const framingRhythm: Array<Shot["framing"]> = ["medium", "close", "medium", "medium", "close", "full"];

  base.shots.forEach((s, shotIdx) => {
    let rawSay = s.say.replace(/\s+/g, " ").trim();
    if (shotIdx === 0) rawSay = stripWarmupOpener(rawSay);
    if (shotIdx === base.shots.length - 1) rawSay = stripTrailingSpokenCta(rawSay);

    const parts = splitFastSentences(rawSay);
    parts.forEach((partSay, partIdx) => {
      const globalIdx = expandedShots.length;
      const tokens = tokenize(partSay);
      const normed = tokens.map(normWord);
      const hasToken = (cue: string) => {
        const target = tokenize(cue).map(normWord);
        return target.length > 0 && normed.some((_, idx) => target.every((w, j) => normed[idx + j] === w));
      };

      const fixedActors = s.actors.map((a, aIdx) => {
        const next = {
          ...a,
          x: s.actors.length >= 2 ? (aIdx === 0 ? 0.39 : 0.61) : 0.50,
          pose: a.pose === "blushShy" ? ("cheer" as const) : a.pose,
          expression:
            a.expression === "love" || a.expression === "blush" || a.expression === "starstruck"
              ? ("happy" as const)
              : a.expression,
          // Ricks Clips mouth rule: don't flap mouths nonstop during 3rd-person narration unless quoted!
          talking: s.quote === a.id,
        };
        if (partIdx === 1 && typeof next.moveTo === "number") {
          next.x = next.moveTo;
          delete next.moveTo;
        }
        if (typeof next.moveTo === "number" && Math.abs(next.moveTo - next.x) < 0.12) {
          delete next.moveTo;
        }
        return next;
      });

      const fixedBeats = (s.beats ?? [])
        .map((b) => {
          const cleanBeat = {
            ...b,
            ...(b.pose === "blushShy" ? { pose: "cheer" as const } : {}),
            ...(b.expression === "love" || b.expression === "blush" || b.expression === "starstruck" ? { expression: "grin" as const } : {}),
          };
          if (typeof cleanBeat.at !== "string") {
            return partIdx === 0 ? cleanBeat : null;
          }
          if (hasToken(cleanBeat.at)) return cleanBeat;
          if (parts.length === 1) {
            const fallbackToken = tokens[Math.min(tokens.length - 1, Math.floor(tokens.length * 0.45))];
            return { ...cleanBeat, at: fallbackToken ?? 1.2 };
          }
          return null;
        })
        .filter((b): b is NonNullable<typeof b> => Boolean(b));

      // v29 Ricks Clips active acting: ensure lead beat + secondary chain-reaction beat so NOBODY stands like a statue!
      if (fixedActors.length > 0 && tokens.length >= 4) {
        const lead = fixedActors[0];
        const hasLeadBeat = fixedBeats.some((b) => (b.actor ?? lead.id) === lead.id);
        const sayL = partSay.toLowerCase();
        const isTense = /(sốc|hoảng|sợ|khóa|chặt|bẫy|muối|tức|điên|độc|ma|bóng|nguy|cấp)/i.test(sayL);
        const isWin = /(thắng|vàng|mở|rực rỡ|siêu phẩm|thành công|tự nguyện|cười|sáng rực|phong)/i.test(sayL);
        if (!hasLeadBeat) {
          const w1 = tokens[Math.floor(tokens.length * 0.42)];
          if (w1) {
            fixedBeats.push({
              at: w1,
              actor: lead.id,
              pose: isTense ? "shockJump" : isWin ? "cheer" : "pointUp",
              expression: isTense ? "shocked" : isWin ? "grin" : "determined",
            });
          }
        }
        if (fixedActors.length >= 2) {
          const sec = fixedActors[1];
          const hasSecBeat = fixedBeats.some((b) => b.actor === sec.id);
          if (!hasSecBeat) {
            const w2 = tokens[Math.min(tokens.length - 1, Math.floor(tokens.length * 0.72))];
            if (w2) {
              fixedBeats.push({
                at: w2,
                actor: sec.id,
                pose: isTense ? "jawDrop" : isWin ? "hero" : "think",
                expression: isTense ? "shocked" : isWin ? "grin" : "surprised",
              });
            }
          }
        }
      }

      const fixedEvents = (s.events ?? []).filter((ev) => {
        const cues = [ev.at, ev.contactAt, ev.endAt].filter((c): c is string => typeof c === "string");
        if (cues.length === 0) return partIdx === 0;
        return cues.every(hasToken);
      });

      // v29 Clean Ricks Clips framing rhythm: never zoom out into tiny dead-motion ants (`vast`/`wide` with 2 static actors)
      const framing: Shot["framing"] =
        shotIdx === 0 && partIdx === 0
          ? "medium"
          : shotIdx === base.shots.length - 1 && partIdx === parts.length - 1
            ? "close"
            : framingRhythm[globalIdx % framingRhythm.length];
      const camera: Shot["camera"] =
        partIdx === 0 ? (s.camera === "static" || s.camera === "locked" ? "pushIn" : s.camera) : NEXT_CAMERA_MAP[s.camera] ?? "pushIn";

      // v56 Upgrade legacy ugly locations & warm sunlit v55 cinema lighting (ZERO murky low-poly volcanoes or purple wash!)
      const upgradedLoc = (s.location && LEGACY_UGLY_LOCATION_UPGRADE[s.location]) ? LEGACY_UGLY_LOCATION_UPGRADE[s.location] : s.location;
      const cleanLight: Shot["light"] = !isDarkCat && (s.light === "cyberpunk" || s.light === "golden")
        ? (globalIdx % 2 === 0 ? "diorama_warm" : "day")
        : s.light;
      const cleanGrade: Shot["grade"] = !isDarkCat && s.grade === "neon"
        ? (globalIdx % 2 === 0 ? "golden_anime" : "cinematic")
        : s.grade;

      // v56.1/v60 Auto-stage story-matched prop cleanly: handheld items go in actor.holding, stage 3D props stay grounded right between actors!
      const shotProps = [...(s.props ?? [])];
      if (shotProps.length === 0) {
        const inferred = inferPropForShotText(partSay);
        if (inferred) {
          const lead = fixedActors[0];
          if (
            inferred.handheld &&
            !fixedActors.some((a) => Boolean(a.holding)) &&
            lead &&
            !lead.holding &&
            VALID_PROPS_2D.has(inferred.type) &&
            lead.pose !== "swim" &&
            lead.pose !== "lie" &&
            lead.pose !== "collapse"
          ) {
            lead.holding = inferred.type as Shot["actors"][number]["holding"];
          } else if (!inferred.handheld && (VALID_PROPS_2D.has(inferred.type) || Boolean(lib.objects[inferred.type]))) {
            shotProps.push({
              id: `story_prop_${globalIdx}`,
              type: inferred.type,
              x: 0.50,
              z: 0.34,
              scale: inferred.scale,
              rotate: 0,
              glow: false,
              enter: "none",
              float: false,
              count: 1,
            });
          }
        }
      }

      const shotObj: Record<string, unknown> = {
        ...s,
        location: upgradedLoc,
        say: partSay,
        light: cleanLight,
        grade: cleanGrade,
        actors: fixedActors,
        props: shotProps,
        beats: fixedBeats,
        events: fixedEvents,
        framing,
        focus: fixedActors[0]?.id,
        camera,
        transition: "cut",
      };
      if (partIdx === 1) {
        // Avoid double-triggering the exact same intro SFX twice across a split sentence
        shotObj.sfx = s.sfx.slice(0, 1);
      }
      alignShotActionToNarration(shotObj, lib);
      expandedShots.push(shotObj as Shot);
    });
  });

  return sanitizeStoryForCleanShort({
    ...base,
    cast: matchedCast,
    title: ep.title,
    voice: "Ngọc Huyền",
    rate: "+0%",
    burnCaptions: true,
    loopBack: true,
    shots: expandedShots,
  });
}

function defaultOwnerCommentForGenre(genre: Genre): string {
  switch (genre) {
    case "rule_bent":
      return "Nếu luật đời bị bẻ ngược thật ngoài đời, bạn chọn tận dụng để làm giàu (A) hay cố sửa lại cho đúng (B)? Kéo lại 0:02 xem chi tiết nhé! 👇";
    case "history_weird":
      return "Chuyện có thật mà nghe cứ như bịa đúng không?! Bạn tin 100% (A) hay nửa tin nửa ngờ (B)? Kể thêm chuyện lạ bạn biết bên dưới nhé! 👇";
    case "clever_trick":
      return "Pha xử lý lật kèo này bạn chấm mấy điểm trên 10? Comment A (8–10đ) hay B (dưới 8đ) — bạn có nghĩ ra cách đỉnh hơn không?! 👇";
    case "science_mystery":
      return "Bạn đoán ra lời giải thích khoa học từ giây 0:03 (A) hay xem tới cú chốt cuối mới vỡ òa (B)? Bình luận thật nhé! 👇";
    case "whatif":
      return "Nếu chuyện này xảy ra thật ngay sáng mai, bạn chọn làm liều thử một lần (A) hay đứng yên né xa (B)? Bình luận nhé! 👇";
    case "scifi":
      return "Nếu công nghệ này có thật ngoài đời, bạn dám thử ngay (A) hay sợ hậu quả nên né (B)? 👇";
    case "horror":
      return "Kéo lại đúng giây 0:01 nhìn kỹ góc khung hình xem có thấy chi tiết bất thường không?! Ai thấy điểm danh (A) hoặc chưa thấy (B) nhé! 👇";
  }
}

async function generateVerifiedStory(
  genre: Genre,
  history: PublishedHistory,
  outStoryPath: string,
  customTopic?: string,
): Promise<{
  story: Story;
  source: "gemini-free" | "groq-free" | "openrouter-free" | "ollama-local" | "script-bank-100";
  episodeId?: string;
  ownerComment: string;
  titleVariants: [string, string, string];
}> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const ollamaUrl = process.env.OLLAMA_URL?.trim();
  const usedTitles = history.entries.map((e) => e.title);
  const recentLocations: string[] = [];
  for (const entry of history.entries.slice(-4)) {
    if (Array.isArray(entry.locations) && entry.locations.length) {
      recentLocations.push(...entry.locations);
    } else if (entry.storyPath) {
      try {
        const abs = path.isAbsolute(entry.storyPath) ? entry.storyPath : path.join(REPO_ROOT, entry.storyPath);
        if (fs.existsSync(abs)) {
          const parsedHist = JSON.parse(fs.readFileSync(abs, "utf8")) as { shots?: Array<{ location?: string }> };
          for (const sh of parsedHist.shots ?? []) {
            if (sh.location) recentLocations.push(sh.location);
          }
        }
      } catch {
        // ignore missing legacy story file
      }
    }
  }
  const uniqueRecentLocations = [...new Set(recentLocations)];

  const providers: Array<{ key: string; name: "gemini-free" | "groq-free" | "openrouter-free" | "ollama-local"; call: (p: string) => Promise<string> }> = [];
  if (geminiKey) providers.push({ key: "gemini", name: "gemini-free", call: (p) => callGeminiFree(geminiKey, p) });
  if (groqKey) providers.push({ key: "groq", name: "groq-free", call: (p) => callGroqFree(groqKey, p) });
  if (openRouterKey) providers.push({ key: "openrouter", name: "openrouter-free", call: (p) => callOpenRouterFree(openRouterKey, p) });
  if (ollamaUrl) providers.push({ key: "ollama", name: "ollama-local", call: (p) => callOllamaLocal(ollamaUrl, p) });

  // v45: Rank autopilot providers with the exact same Bayesian circuit-breaker & latency memory as R&D agents!
  const llmStats = loadLlmBrainStats();
  const rankedKeys = rankProviders(providers.map((p) => p.key), llmStats, "creative");
  providers.sort((a, b) => rankedKeys.indexOf(a.key) - rankedKeys.indexOf(b.key));
  if (providers.length > 1) {
    console.log(`🧠 [LLM-Router v45] Thứ tự ưu tiên nhà cung cấp AI: ${providers.map((p) => p.key).join(" -> ")}`);
  }

  let bannedCliches: string[] = [];
  try {
    const memP = path.join(STATE_DIR, "agent-training-memory.json");
    if (fs.existsSync(memP)) {
      const m = JSON.parse(fs.readFileSync(memP, "utf8")) as { bannedCliches?: string[] };
      bannedCliches = m.bannedCliches ?? [];
    }
  } catch {
    bannedCliches = [];
  }

  for (const provider of providers) {
    let lastError: string | undefined;
    let bestDraft: {
      story: Story;
      score: number;
      grade: string;
      ownerComment: string;
      titleVariants: [string, string, string];
    } | null = null;
    const maxAttempts = 5;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      console.log(`🤖 [${provider.name}] Đang sáng tác kịch bản ${genre}${customTopic ? ` (ý tưởng: ${customTopic.slice(0, 50)})` : ""} (lần ${attempt}/${maxAttempts})...`);
      const callStart = Date.now();
      try {
        const prompt = buildDirectorPrompt(genre, usedTitles, lastError, customTopic, uniqueRecentLocations);
        const rawText = await provider.call(prompt);
        recordProviderOutcome(llmStats, provider.key, true, Date.now() - callStart);
        saveLlmBrainStats(llmStats);
        const rawObj = JSON.parse(extractJsonObject(rawText));
        const customOwnerComment = extractOwnerComment(rawObj, genre);
        const normalized = normalizeRawAiStory(rawObj, genre);
        const parsed = StorySchema.parse(normalized);
        if (CRUSH_BLOCK_RE.test(`${parsed.title} ${parsed.shots.map((s) => s.say).join(" ")}`)) {
          lastError = "Kịch bản vi phạm luật cấm chủ đề crush/tình yêu. Hãy đổi sang cốt truyện mới phù hợp thể loại.";
          continue;
        }
        const cleaned = sanitizeStoryForCleanShort(parsed);
        const audit = validateStoryComplete(cleaned, { requireAiQuality: true, strictCinema: true, genre, customTopic });
        if (audit.ok) {
          const rep = critiqueStory(cleaned, { recentTitles: usedTitles.slice(-16), bannedCliches });
          const variants = extractTitleVariants(rawObj, cleaned, genre);
          if (!bestDraft || rep.totalScore > bestDraft.score) {
            bestDraft = { story: cleaned, score: rep.totalScore, grade: rep.grade, ownerComment: customOwnerComment, titleVariants: variants };
          }
          if (rep.totalScore >= 80 || attempt >= maxAttempts) {
            const pick = bestDraft;
            fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
            fs.writeFileSync(outStoryPath, JSON.stringify(pick.story, null, 2) + "\n", "utf8");
            console.log(`✅ [${provider.name}] Kịch bản đạt chuẩn 0 lỗi + Critic ${pick.score}/100 (Hạng ${pick.grade}) ở lần ${attempt}!`);
            return {
              story: pick.story,
              source: provider.name,
              ownerComment: pick.ownerComment,
              titleVariants: pick.titleVariants,
            };
          }
          lastError = buildCriticRewritePrompt(rep).slice(0, 1800);
          console.warn(`📝 [${provider.name}] Bản nháp đạt ${rep.totalScore}/100 (<80) -> AI tự viết lại cho cuốn hơn!`);
          continue;
        }
        lastError = audit.report.slice(0, 1800);
        console.warn(`⚠️ Lần ${attempt} chưa qua kiểm định, tự gửi lỗi để sửa...\n${lastError.slice(0, 600)}`);
      } catch (e) {
        const msg = formatValidationError(e).slice(0, 1800);
        if (/(HTTP|429|503|timeout|API|fetch failed|ECONN|quota)/i.test(msg)) {
          recordProviderOutcome(llmStats, provider.key, false, Date.now() - callStart, msg.slice(0, 160));
          saveLlmBrainStats(llmStats);
        }
        lastError = msg;
        console.warn(`⚠️ Lần ${attempt} lỗi parse/API:\n${lastError.slice(0, 500)}`);
      }
    }
    if (bestDraft) {
      fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
      fs.writeFileSync(outStoryPath, JSON.stringify(bestDraft.story, null, 2) + "\n", "utf8");
      console.log(`✅ [${provider.name}] Chọn bản nháp điểm cao nhất ${bestDraft.score}/100 (Hạng ${bestDraft.grade}) sau ${maxAttempts} lần!`);
      return {
        story: bestDraft.story,
        source: provider.name,
        ownerComment: bestDraft.ownerComment,
        titleVariants: bestDraft.titleVariants,
      };
    }
    console.warn(`⚠️ ${provider.name} không vượt qua kiểm định sau ${maxAttempts} lần -> thử nguồn tiếp theo!`);
  }

  if (providers.length === 0) {
    console.log("ℹ️ Chưa cấu hình GEMINI_API_KEY / GROQ_API_KEY -> dùng chế độ 0-API từ kho script-bank-100 (lọc sạch crush, tách nhịp nhanh 10-12 cảnh).");
  }

  const rotateSeed = Number(process.env.GITHUB_RUN_NUMBER) || 0;
  const candidates = listFallbackCandidates(genre, history, rotateSeed);
  const failures: string[] = [];
  for (const ep of candidates) {
    const rawFallback = buildFallbackShortFromBank(ep);
    const story = healStoryObject(rawFallback).story;
    const audit = validateStoryComplete(story, { requireAiQuality: false });
    if (!audit.ok) {
      failures.push(`${ep.id}: ${audit.report.split("\n")[0]}`);
      continue;
    }
    const craftErrs = auditStoryCraft(story);
    const cineErrs = auditCinemaAndMotion(story);
    const logicErrs = auditFullLogicAndContinuity(story);
    const fullTextLower = story.shots.map((s) => s.say).join(" ").toLowerCase();
    const hitCliche = bannedCliches.filter((c) => fullTextLower.includes(c.toLowerCase()));
    if (craftErrs.length > 0 || cineErrs.length > 0 || logicErrs.length > 0 || hitCliche.length > 0) {
      const why = [
        ...craftErrs.map((e) => e.code),
        ...cineErrs.map((e) => e.code),
        ...logicErrs.map((e) => e.code),
        ...hitCliche.map((c) => `CLICHE:${c}`),
      ].join(", ");
      failures.push(`${ep.id}: L1(${why})`);
      continue;
    }
    fs.mkdirSync(path.dirname(outStoryPath), { recursive: true });
    fs.writeFileSync(outStoryPath, JSON.stringify(story, null, 2) + "\n", "utf8");
    console.log(`✅ Đã xuất kịch bản sạch 0 lỗi (qua L1 Anti-Flaw) từ kho [${ep.id}]: ${story.title} (${story.shots.length} cảnh)`);
    return {
      story,
      source: "script-bank-100",
      episodeId: ep.id,
      ownerComment: ep.pinnedComment || defaultOwnerCommentForGenre(genre),
      titleVariants: extractTitleVariants(null, story, genre),
    };
  }
  throw new Error(`No fallback episode passed audit! Tried ${candidates.length}. First failures:\n${failures.slice(0, 5).join("\n")}`);
}

function buildAutoThumbnail(
  mp4Path: string,
  title: string,
  outThumbPath: string,
  outThumbBPath?: string,
): { thumbPath?: string; thumbBPath?: string } {
  const res = buildHeroThumbnails(mp4Path, title, outThumbPath, outThumbBPath);
  if (!res.thumbPath) {
    console.warn("⚠️ Không trích được thumbnail tự động (không chặn upload).");
  }
  return { thumbPath: res.thumbPath, thumbBPath: res.thumbBPath };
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
 * Safely deletes an UNPUBLISHED private/scheduled YouTube draft when explicitly requested by the channel owner.
 * Hard safety lock: REFUSES to delete any public or unlisted video!
 */
async function cancelScheduledVideo(videoId: string): Promise<void> {
  const cleanId = videoId.trim();
  if (!/^[A-Za-z0-9_-]{8,16}$/.test(cleanId)) {
    throw new Error(`Invalid YouTube videoId for --cancel-scheduled: ${cleanId}`);
  }
  const autopilotCfg = DEFAULT_CONFIG(REPO_ROOT);
  const auth = await getAccessToken(autopilotCfg);
  if (!auth.ok) {
    console.warn(`⚠️ Không thể hủy video ${cleanId} trên YouTube do thiếu OAuth: ${auth.error}`);
    return;
  }
  const checkResp = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=status,snippet&id=${encodeURIComponent(cleanId)}`,
    { headers: { Authorization: `Bearer ${auth.accessToken}` }, signal: AbortSignal.timeout(20_000) },
  );
  if (!checkResp.ok) {
    throw new Error(`Failed checking video ${cleanId}: HTTP ${checkResp.status}`);
  }
  consumeQuota(autopilotCfg, 1);
  const data = (await checkResp.json()) as {
    items?: Array<{ status?: { privacyStatus?: string }; snippet?: { title?: string } }>;
  };
  const item = data.items?.[0];
  if (!item) {
    console.log(`ℹ️ Video ${cleanId} không còn tồn tại trên YouTube (đã được xóa trước đó).`);
  } else {
    const privacy = item.status?.privacyStatus;
    if (privacy !== "private") {
      throw new Error(`SAFETY LOCK: Refusing to delete non-private video ${cleanId} (privacyStatus=${privacy})`);
    }
    const delResp = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(cleanId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${auth.accessToken}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!delResp.ok) {
      throw new Error(`Failed deleting private draft ${cleanId}: HTTP ${delResp.status} ${(await delResp.text()).slice(0, 200)}`);
    }
    consumeQuota(autopilotCfg, 50);
    console.log(`🗑️ Đã hủy & xóa bản nháp hẹn giờ "${item.snippet?.title ?? cleanId}" (${cleanId}) trên YouTube!`);
  }

  const history = loadHistory();
  const kept = history.entries.filter((e) => e.videoId !== cleanId);
  if (kept.length !== history.entries.length) {
    saveHistory({ entries: kept });
    console.log(`🧹 Đã gỡ ${cleanId} khỏi state/published-history.json.`);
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
  const studioCfg = loadStudioConfig();
  const trendTitles = loadCachedTrendTitles(REPO_ROOT);
  const built = buildGrowthMetadata(story, genre, ownerComment, playlists, {
    trendTitles,
    publishSlotsVN: studioCfg.publishSlotsVN,
  });
  return { description: built.description, tags: built.tags, playlistIds: built.playlistIds };
}

/** Self-healing pre-render board doctor: fixes beanCutFrames, spoiled signs, lightless/shadowless shots BEFORE frame 0. */
export function autoHealStoryBoard(initialStory: Story, storyPath: string, genre: Genre, useTts: boolean): Story {
  const WIDEN_FRAMING: Record<string, Shot["framing"]> = {
    extreme: "close",
    close: "medium",
    medium: "full",
    full: "wide",
    wide: "wide",
    vast: "vast",
  };
  let cur: Story = JSON.parse(JSON.stringify(initialStory)) as Story;
  fs.mkdirSync(path.dirname(storyPath), { recursive: true });

  for (let pass = 0; pass < 5; pass++) {
    fs.writeFileSync(storyPath, JSON.stringify(cur, null, 2) + "\n", "utf8");
    const p = prepare(storyPath, { tts: useTts, log: () => {} });
    const { facts } = preflight(p);
    const sf = signFacts(p);

    const cutShots = new Set(sf.beans.map((b) => b.shot));
    const badSignShots = new Set(sf.rows.filter((r) => r.cut + r.unsafe + r.covered > 0).map((r) => r.shot));
    const darkShots = new Set([...facts.lightless, ...facts.shadowless]);
    const needsVast = facts.vastShots < 1;

    // v32/v33: detect cropped focal story props AND any shot holding static > 2.35s (prevents CI motion.hold failures!)
    const BG_ONLY = new Set(["tree", "pinetree", "palm", "building", "house", "cloud", "sun", "moon", "mountain", "cable_run_3d", "speaker_3d", "security_cam_3d", "pedestal_spotlight"]);
    const offscreenPropShots = new Set<number>();
    const longHoldShots = new Set<number>();
    const fps = p.timeline.fps || 30;
    p.timeline.shots.forEach((ts, ti) => {
      const starts = ts.setups?.length ? [...ts.setups, ts.duration] : [0, ts.duration];
      let maxGapSec = 0;
      for (let k = 1; k < starts.length; k++) {
        maxGapSec = Math.max(maxGapSec, (starts[k] - starts[k - 1]) / fps);
      }
      if (maxGapSec > 2.35) {
        longHoldShots.add(ti);
      }
      const loc = ts.location ? p.locations[ts.location] : undefined;
      if (!loc || !ts.props.length) return;
      const plan = planShot(ts, loc, p.objects, p.timeline.story.cast, p.timeline.story.format);
      if (!plan.probeProps) return;
      const midF = Math.floor(ts.duration * 0.5);
      const st = plan.probeProps(shotView(ts, plan, midF), midF, 0);
      if (ts.props.some((q, pi) => !BG_ONLY.has(q.type) && (st[pi] === "out" || st[pi] === "cut"))) {
        offscreenPropShots.add(ti);
      }
    });

    if (sf.beanCutFrames === 0 && sf.badFrames === 0 && darkShots.size === 0 && !needsVast && offscreenPropShots.size === 0 && longHoldShots.size === 0) {
      if (pass > 0) {
        console.log(`🩺 Auto-Heal Board thành công sau ${pass} vòng (beanCutFrames=0, badSigns=0, offscreenProps=0, lightless=0, hold=${facts.longestHold}s)`);
      }
      return cur;
    }

    console.warn(
      `🩺 Auto-Heal Board vòng ${pass + 1}/5: beanCutFrames=${sf.beanCutFrames} (shots [${[...cutShots].join(",")}]), badSigns=${sf.badFrames}, offscreenProps=[${[...offscreenPropShots].join(",")}], longHold=[${[...longHoldShots].join(",")}] (${facts.longestHold}s), dark=[${[...darkShots].join(",")}], vast=${facts.vastShots}`,
    );

    const nextShots = cur.shots.map((sh, i) => {
      const s = JSON.parse(JSON.stringify(sh)) as Shot;
      if (cutShots.has(i)) {
        s.framing = WIDEN_FRAMING[s.framing ?? "medium"] ?? "wide";
        if (pass >= 2) s.framing = "wide";
        s.camAngle = "eye";
        s.lens = "standard";
        s.camera = "pushIn";
        delete s.camOffset;
        const n = s.actors.length;
        s.actors = s.actors.map((a, ai) => {
          const safeX = n <= 1 ? 0.50 : Number((0.36 + (ai / Math.max(1, n - 1)) * 0.28).toFixed(2));
          const updated = { ...a, x: safeX, z: Math.max(0.50, Math.min(0.58, a.z ?? 0.54)) };
          if (typeof updated.moveTo === "number") {
            if (pass >= 1) delete updated.moveTo;
            else updated.moveTo = Math.max(0.32, Math.min(0.68, updated.moveTo));
          }
          return updated;
        });
      }
      if (offscreenPropShots.has(i)) {
        // v32: pull focal story props cleanly beside the lead actor (never delete narrated props!) & widen framing slightly
        s.framing = WIDEN_FRAMING[s.framing ?? "medium"] ?? "full";
        s.camAngle = "eye";
        const lead = s.actors[0];
        if (lead && s.actors.length === 1) {
          lead.x = Number(Math.max(0.34, Math.min(0.42, lead.x)).toFixed(2));
          s.props = s.props.map((pr, pi) => {
            if (BG_ONLY.has(pr.type)) return pr;
            const targetX = Number(Math.min(0.68, lead.x + 0.22 + pi * 0.04).toFixed(2));
            return { ...pr, x: targetX, z: Number(Math.max(0.46, Math.min(0.58, pr.z ?? 0.54)).toFixed(2)) };
          });
        }
      }
      if (longHoldShots.has(i)) {
        // v33: inject mid-shot acting beat(s) & ensure active camera so longestHold stays <= 2.30s
        if (!s.camera || s.camera === "static" || s.camera === "locked") {
          s.camera = i % 2 === 0 ? "pushIn" : "arcLeft";
        }
        const words = s.say.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter((w) => w.length >= 2);
        const leadId = s.focus ?? s.actors[0]?.id;
        if (leadId && words.length >= 4) {
          const existing = new Set((s.beats ?? []).map((b) => String(b.at ?? "").toLowerCase()));
          const targetIdxs = words.length >= 12 ? [Math.floor(words.length * 0.36), Math.floor(words.length * 0.68)] : [Math.floor(words.length * 0.5)];
          s.beats = s.beats ? [...s.beats] : [];
          const leadActor = s.actors.find((a) => a.id === leadId) ?? s.actors[0];
          const isFinalShot = i === cur.shots.length - 1;
          for (const wi of targetIdxs) {
            const tok = words[Math.min(words.length - 1, Math.max(1, wi))];
            if (tok && !existing.has(tok.toLowerCase())) {
              // v49: Never overwrite closing twist/punchline emotions with random "think + surprised"!
              s.beats.push({
                at: tok,
                actor: leadId,
                pose: isFinalShot ? (leadActor?.pose ?? "point") : wi % 2 === 0 ? "talk" : "point",
                expression: isFinalShot ? (leadActor?.expression ?? "grin") : (leadActor?.expression ?? "determined"),
              });
              existing.add(tok.toLowerCase());
            }
          }
        }
      }
      if (badSignShots.has(i)) {
        s.framing = "wide";
        s.camAngle = "eye";
        const eventTargets = new Set((s.events ?? []).map((ev) => ev.target));
        s.props = s.props.filter((pr) => !pr.label || eventTargets.has(pr.id ?? ""));
      }
      if (darkShots.has(i)) {
        const curLocObj = s.location ? p.locations[s.location] : undefined;
        const wasIndoor = curLocObj ? sceneryOf(curLocObj, p.objects).indoor : false;
        s.location = genre === "horror"
          ? "open_world_hoian_lantern_river"
          : wasIndoor
            ? "open_world_livingroom"
            : "open_world_dalat_pine_villa";
        s.light = genre === "horror" ? "horror_moon" : "diorama_warm";
      }
      return s;
    });

    if (needsVast && nextShots.length >= 2) {
      // v32: NEVER teleport an indoor narrated scene to an outdoor park for vast establishing — pick an existing outdoor shot!
      const outdoorIdx = nextShots.findIndex((s, i) => {
        if (i === 0 || (s.events?.length ?? 0) > 0 || s.silenceDrop) return false;
        const locObj = s.location ? p.locations[s.location] : undefined;
        return locObj ? !sceneryOf(locObj, p.objects).indoor : false;
      });
      const fallbackIdx = nextShots.findIndex((s, i) => i > 0 && (s.events?.length ?? 0) === 0 && !s.silenceDrop);
      const targetIdx = outdoorIdx >= 0 ? outdoorIdx : (fallbackIdx >= 0 ? fallbackIdx : 1);
      const keepOutdoor = outdoorIdx >= 0;
      nextShots[targetIdx] = {
        ...nextShots[targetIdx],
        ...(keepOutdoor ? {} : { location: genre === "horror" ? "open_world_vietnam_alley" : "open_world_park" }),
        framing: "vast",
        camera: "craneDown",
        camAngle: "high",
        lens: "wide",
      };
    }

    cur = StorySchema.parse({ ...cur, shots: nextShots });
  }

  fs.writeFileSync(storyPath, JSON.stringify(cur, null, 2) + "\n", "utf8");
  return cur;
}

async function main() {
  const args = process.argv.slice(2);
  const studioCfg = loadStudioConfig();

  const cancelArg = args.find((a) => a.startsWith("--cancel-scheduled="))?.split("=")[1]?.trim();
  if (cancelArg) {
    await cancelScheduledVideo(cancelArg);
    if (args.includes("--cancel-only")) return;
  }
  if (args.includes("--post-comments")) {
    if (!studioCfg.autoCommentAfterPublish) {
      console.log("💬 Đang tắt tự động bình luận trên Web Studio (autoCommentAfterPublish=false) -> bỏ qua.");
      return;
    }
    await postPendingEngagementComments();
    return;
  }

  const dryRun = args.includes("--dry-run");
  const skipUpload = args.includes("--skip-upload");
  const genreArgRaw = args.find((a) => a.startsWith("--genre="))?.slice("--genre=".length)?.trim();
  const slotArgRaw = args.find((a) => a.startsWith("--slot="))?.slice("--slot=".length)?.trim() ?? "auto";
  const topicArgRaw = args.find((a) => a.startsWith("--topic="))?.slice("--topic=".length)?.trim() ?? "";
  const queueIdArg = args.find((a) => a.startsWith("--queue-id="))?.slice("--queue-id=".length)?.trim() ?? "";
  const profileArgRaw = args.find((a) => a.startsWith("--render-profile="))?.slice("--render-profile=".length)?.trim() ?? "auto";

  // Pick a matching pending idea from studio-config queue if --queue-id was specified, topic matches a queued item, or no manual topic was given
  const activeQueueItem = queueIdArg
    ? studioCfg.queue.find((q) => q.id === queueIdArg && q.status === "pending")
    : topicArgRaw
      ? studioCfg.queue.find((q) => q.status === "pending" && q.topic.trim() === topicArgRaw)
      : studioCfg.queue.find((q) => q.status === "pending" && q.priority === "now") ??
        studioCfg.queue.find((q) => q.status === "pending" && q.topic.trim().length > 0);

  const customTopic = topicArgRaw || activeQueueItem?.topic?.trim() || "";
  const effectiveGenreArg =
    genreArgRaw && genreArgRaw !== "auto"
      ? genreArgRaw
      : activeQueueItem?.genre && activeQueueItem.genre !== "auto"
        ? activeQueueItem.genre
        : genreArgRaw;
  const effectiveSlotArg =
    slotArgRaw && slotArgRaw !== "auto"
      ? slotArgRaw
      : activeQueueItem?.slot && activeQueueItem.slot !== "auto"
        ? activeQueueItem.slot
        : "auto";

  // Step 0a: Fail-fast YouTube OAuth pre-flight before burning 40-60 min rendering on CI!
  if (!dryRun && !skipUpload) {
    const authCheck = await getAccessToken(DEFAULT_CONFIG(REPO_ROOT));
    if (!authCheck.ok) {
      throw new Error(
        `YouTube OAuth đã hết hạn hoặc bị thu hồi (${authCheck.code}: ${authCheck.error}). ` +
          `Dừng sớm để không lãng phí phút GitHub Actions! ` +
          `Hãy chuyển Google Cloud OAuth Consent Screen sang chế độ Production (để token không hết hạn sau 7 ngày) rồi cập nhật lại secret YT_REFRESH_TOKEN trong GitHub Repo → Settings → Secrets → Actions.`,
      );
    }
  }

  // Step 0b: Post any pending owner comments on previously published videos that are now Public!
  if (!dryRun && !skipUpload && studioCfg.autoCommentAfterPublish) {
    await postPendingEngagementComments();
  }

  const history = loadHistory();
  const genre = pickNextGenre(effectiveGenreArg, history, studioCfg.preferredGenres);
  const slot = pickSmartPeakSlotVN(genre, history, effectiveSlotArg, new Date(), 2, {
    videosPerDay: studioCfg.videosPerDay,
    preferredSlots: studioCfg.publishSlotsVN,
  });
  const runStamp = slot.dateKey;
  const storyDir = dryRun ? path.join(REPO_ROOT, "out", "_dry_run") : path.join(REPO_ROOT, "stories");
  const tempStoryPath = path.join(storyDir, `auto-${runStamp}-${genre}.json`);

  console.log(`\n🚀 BEANMEN ZERO-COST AUTOPILOT AGENT ($0)`);
  console.log(`   Thể loại:   ${genre.toUpperCase()}`);
  if (customTopic) console.log(`   Ý tưởng:    ${customTopic}`);
  console.log(`   Giờ vàng:   ${slot.labelVN} (${slot.utcIso})`);
  console.log(`   Lý do chọn: ${slot.reason}`);
  console.log(`   Chế độ:     ${dryRun ? "DRY-RUN (chỉ tạo & kiểm định kịch bản)" : skipUpload ? "RENDER-ONLY" : "FULL AUTO (tạo -> render -> kiểm chất lượng -> hẹn lịch YouTube)"}\n`);

  const generated = await generateVerifiedStory(genre, history, tempStoryPath, customTopic || undefined);
  let story = generated.story;
  const { source, episodeId, ownerComment, titleVariants } = generated;
  const slug = slugOf(story.title);
  const finalStoryPath = path.join(storyDir, `auto-${runStamp}-${slug.slice(0, 32)}.json`);
  if (finalStoryPath !== tempStoryPath && fs.existsSync(tempStoryPath)) {
    fs.renameSync(tempStoryPath, finalStoryPath);
  }
  // v43 Showrunner Critic Brain: grade the episode across 7 dimensions & log actionable memory before rendering
  try {
    const memRaw = fs.existsSync(path.join(REPO_ROOT, "state", "agent-training-memory.json"))
      ? (JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "state", "agent-training-memory.json"), "utf8")) as { bannedCliches?: string[] })
      : {};
    const criticReport = critiqueStory(story, {
      recentTitles: history.entries.slice(-16).map((e) => e.title),
      bannedCliches: memRaw.bannedCliches ?? [],
    });
    console.log(
      `🧠 Showrunner Critic v43: ${criticReport.totalScore}/100 (Hạng ${criticReport.grade}) | Hook:${criticReport.dimensions.hookStrength} · AntiCliche:${criticReport.dimensions.antiCliche} · Role:${criticReport.dimensions.roleStorytelling} · Sync:${criticReport.dimensions.visualActionSync} · Cam:${criticReport.dimensions.cameraCinema} · Twist:${criticReport.dimensions.pacingTwist} · FX/Mood:${criticReport.dimensions.worldMoodFxSynergy}`,
    );
    if (criticReport.weaknesses.length > 0) {
      console.log(`   Góp ý rút kinh nghiệm: ${criticReport.weaknesses.slice(0, 3).join(" | ")}`);
    }
    if (!dryRun) {
      recordCritiqueScore({
        title: story.title,
        score: criticReport.totalScore,
        grade: criticReport.grade,
        weaknesses: criticReport.weaknesses,
      });
    }
  } catch {
    // non-fatal critic audit
  }
  // Self-healing story + board check BEFORE frame 0 (guarantees L1 continuity/motion + beanCutFrames=0, badSigns=0, lightless=0!)
  if (studioCfg.autoSelfHeal !== false) {
    const healed = healStoryObject(story);
    if (healed.actions.length > 0) {
      story = healed.story;
      console.log(`🩹 Self-Heal Story trước khi dựng: đã tự sửa ${healed.actions.length} điểm (${healed.actions.map((a) => a.rule).slice(0, 6).join(", ")})`);
      writeJsonAtomic(finalStoryPath, story);
    }
  }
  story = autoHealStoryBoard(story, finalStoryPath, genre, !dryRun);
  if (studioCfg.burnCaptions === false && story.burnCaptions !== false) {
    story = { ...story, burnCaptions: false };
    writeJsonAtomic(finalStoryPath, story);
  }
  const shieldBeforeRender = runAntiFlawShield(finalStoryPath);
  if (!shieldBeforeRender.passed) {
    const failedList = shieldBeforeRender.checks
      .filter((c) => !c.pass)
      .map((c) => `L${c.layer}:${c.id}(${c.detail.slice(0, 80)})`)
      .join(" | ");
    throw new Error(`Pre-render 12-layer Anti-Flaw Shield blocked before frame 0: ${failedList}`);
  }
  console.log(`🛡️ Pre-render Anti-Flaw Shield: ${shieldBeforeRender.passedCount}/${shieldBeforeRender.totalCount} PASS (0 lỗi trước khi dựng)`);
  const relStoryPath = path.relative(REPO_ROOT, finalStoryPath);
  console.log(`📝 Kịch bản đã lưu & tự kiểm bố cục: ${relStoryPath}`);
  console.log(`🏷️ 3 phương án tiêu đề A/B (<=60 ký tự):`);
  titleVariants.forEach((t, i) => console.log(`   [${String.fromCharCode(65 + i)}] ${t} (${t.length} ký tự)`));

  if (dryRun) {
    console.log(`\n✅ DRY-RUN THÀNH CÔNG! Kịch bản hợp lệ, 0 lỗi Schema + Diversity + Zero-Dumb + Sound-Audit + Preflight + 12-Layer Shield, lịch hẹn: ${slot.labelVN}`);
    return;
  }

  // Render crisp Full HD 1080x1920 9:16 Short + 48kHz Ngoc Huyen voice + -14.0 LUFS master + separate .srt,
  // wrapped in a 2-round autonomous self-healing QA loop so transient TTS or lighting issues auto-fix instead of aborting!
  const effectiveProfile =
    profileArgRaw === "ultra_1080p" || profileArgRaw === "balanced_1080p"
      ? profileArgRaw
      : studioCfg.renderProfile;
  // v30: Public CI has unlimited free minutes -> upgrade balanced_1080p internal render from 540p to crisp 720p (1.78x pixels!)
  const renderScale = process.env.BEAN_RENDER_SCALE ?? (effectiveProfile === "ultra_1080p" ? "1080p" : "720p");
  const outDir = path.join(REPO_ROOT, "out", slug);
  const mp4Path = path.join(outDir, `${slug}-candidate.mp4`);
  const srtPath = path.join(outDir, `${slug}.srt`);
  let thumbPath: string | undefined;
  let thumbBPath: string | undefined;

  const outputFps = studioCfg.outputFps === 30 ? 30 : 60;
  for (let qaRound = 1; qaRound <= 2; qaRound++) {
    const chunkArgs = [
      "tsx",
      "scripts/autopilot/chunk-render.ts",
      relStoryPath,
      "--lane=shorts",
      `--scale=${renderScale}`,
      ...(renderScale === "720p" || renderScale === "540p" ? ["--upscale=1080p"] : []),
      `--fps=${outputFps}`,
      "--interp=dup",
      "--chunk-frames=300",
      "--strict-board",
    ];
    console.log(`\n🎬 [Vòng ${qaRound}/2] Bắt đầu render Full HD 1080x1920 ${outputFps}fps (9:16, profile=${effectiveProfile}, internal=${renderScale})...`);
    execFileSync("npx", chunkArgs, { cwd: REPO_ROOT, stdio: "inherit", env: { ...process.env } });

    if (!fs.existsSync(mp4Path)) {
      throw new Error(`Rendered MP4 missing: ${mp4Path}`);
    }

    // Strict quality gate before touching YouTube!
    console.log(`\n🔍 Chạy kiểm định chất lượng MP4 (quality-gate.ts)...`);
    let gateOut = "";
    let gateFailed = false;
    try {
      gateOut = execFileSync("npx", ["tsx", "scripts/quality-gate.ts", mp4Path], {
        cwd: REPO_ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      console.log(gateOut);
      if (/\bFAIL\b/.test(gateOut)) gateFailed = true;
    } catch (e: unknown) {
      const err = e as { stdout?: string; stderr?: string };
      if (err.stdout) console.log(err.stdout);
      if (err.stderr) console.error(err.stderr);
      gateFailed = true;
    }

    const thumbs = buildAutoThumbnail(
      mp4Path,
      story.title,
      path.join(outDir, `${slug}-thumb-1280x720.jpg`),
      path.join(outDir, `${slug}-thumb-b-1280x720.jpg`),
    );
    thumbPath = thumbs.thumbPath;
    thumbBPath = thumbs.thumbBPath;

    try {
      execFileSync("npx", ["tsx", "scripts/qa/self-check.ts", mp4Path], { cwd: REPO_ROOT, stdio: "inherit" });
    } catch (e) {
      console.warn(`⚠️ self-check.ts cảnh báo: ${String(e)}`);
    }

    // Strict v26 Full QA Gate: BT.709 yuv420p + LRA 4..12 LU + silence <-45dB + >=45s + NFC/compound captions + Whisper VI ASR
    console.log(`\n🛡️ Chạy cổng kiểm định toàn diện v26 (full-gate.ts)...`);
    const fullGateArgs = ["tsx", "scripts/qa/full-gate.ts", mp4Path];
    if (process.env.SKIP_WHISPER_ASR === "true") fullGateArgs.push("--skip-asr");
    let fullGateFailed = false;
    try {
      execFileSync("npx", fullGateArgs, { cwd: REPO_ROOT, stdio: "inherit" });
    } catch {
      fullGateFailed = true;
    }

    // Strict 0-VND CPU Pixel Visual QA (+ optional Gemini Free Vision contact-sheet review)
    console.log(`\n👁️ Chạy kiểm định hình ảnh 0-VND (visual-pixel-qa.ts)...`);
    const vqaArgs = ["tsx", "scripts/qa/visual-pixel-qa.ts", mp4Path];
    if (process.env.ENABLE_FREE_VISION_QA === "true" && process.env.GEMINI_API_KEY?.trim()) {
      vqaArgs.push("--with-vision");
    }
    let visualFailed = false;
    try {
      execFileSync("npx", vqaArgs, { cwd: REPO_ROOT, stdio: "inherit" });
    } catch {
      visualFailed = true;
    }

    // v55 0.5s contact-sheet & freeze/black-frame/loudness audit via tools/kiem_tra_video.py (best-effort diagnostic sheet)
    const kiemTraPy = path.join(REPO_ROOT, "tools", "kiem_tra_video.py");
    if (fs.existsSync(kiemTraPy)) {
      try {
        console.log(`\n🎞️ Xuất lưới khung 0.5s & đo âm lượng/đứng hình (tools/kiem_tra_video.py)...`);
        execFileSync("python3", [kiemTraPy, mp4Path, "--out", path.join(outDir, "qa-05s")], {
          cwd: REPO_ROOT,
          stdio: "inherit",
          timeout: 60_000,
        });
      } catch (e) {
        console.warn(`⚠️ tools/kiem_tra_video.py cảnh báo (không chặn render): ${String(e).slice(0, 200)}`);
      }
    }

    if (!gateFailed && !fullGateFailed && !visualFailed) {
      console.log(`\n✅ TẤT CẢ CỔNG QA (Quality Gate + Full Gate + Whisper VI ASR + Visual Pixel QA) ĐỀU PASS Ở VÒNG ${qaRound}!`);
      break;
    }

    if (qaRound === 2) {
      throw new Error(
        `QA failed after self-healing retry (quality=${!gateFailed}, fullGate=${!fullGateFailed}, visual=${!visualFailed}) — aborting upload to protect channel quality!`,
      );
    }

    // Autonomous self-healing between Round 1 and Round 2
    console.warn(`\n🩺 Phát hiện lỗi QA ở vòng 1 — kích hoạt tự sửa lỗi tự động (Auto-Heal Round 2)...`);
    const fullReport = readJsonSafe<{ checks?: Array<{ id: string; pass: boolean }> }>(path.join(outDir, `${slug}-full-gate.json`));
    const visReport = readJsonSafe<{ checks?: Array<{ id: string; pass: boolean }> }>(path.join(outDir, `${slug}-visual-qa.json`));
    const failedIds = new Set([
      ...(fullReport?.checks ?? []).filter((c) => !c.pass).map((c) => c.id),
      ...(visReport?.checks ?? []).filter((c) => !c.pass).map((c) => c.id),
    ]);
    console.warn(`   Lỗi cần tự sửa: ${[...failedIds].join(", ") || "quality-gate"}`);

    // Always invalidate stale chunk progress & candidate MP4 so Round 2 genuinely rebuilds cleanly!
    for (const stale of [
      path.join(outDir, "render-progress.json"),
      path.join(outDir, "chunk-state.json"),
      path.join(outDir, "master.m4a"),
      mp4Path,
    ]) {
      fs.rmSync(stale, { force: true });
    }
    fs.rmSync(path.join(outDir, "chunks"), { recursive: true, force: true });

    if (failedIds.has("asr.wer") || failedIds.has("asr.ending") || failedIds.has("audio.silence") || failedIds.has("audio.lra") || failedIds.has("story.duration")) {
      for (const f of [
        path.join(REPO_ROOT, "public/voice", `${slug}.mp3`),
        path.join(REPO_ROOT, "public/voice", `${slug}.wav`),
        path.join(REPO_ROOT, "public/voice", `${slug}.wav.key`),
        path.join(outDir, "words.json"),
        path.join(outDir, "narration.key"),
        path.join(outDir, "tts.key"),
        path.join(outDir, "audio-master.m4a"),
      ]) {
        fs.rmSync(f, { force: true });
      }
    }
    if (
      failedIds.has("story.duration") ||
      failedIds.has("visual.scene_variety") ||
      failedIds.has("visual.prop_density") ||
      failedIds.has("motion.dead") ||
      failedIds.has("motion.sharp") ||
      failedIds.has("visual.no_void_frames") ||
      failedIds.has("visual.no_fog_washout") ||
      visualFailed ||
      gateFailed ||
      failedIds.size === 0
    ) {
      const altLoc = (GENRE_LOCATIONS[genre] ?? ["open_world_city"])[0] || "open_world_city";
      const shortestMidIdx = story.shots.length > 3
        ? story.shots
            .map((sh, i) => ({ i, words: sh.say.trim().split(/\s+/).length }))
            .slice(1, -1)
            .sort((a, b) => a.words - b.words)[0]?.i ?? 1
        : 0;
      const healedRaw = StorySchema.parse({
        ...story,
        shots: story.shots.map((sh, sIdx) => ({
          ...sh,
          ...(failedIds.has("story.duration") && sIdx === shortestMidIdx
            ? {
                say: `${sh.say.replace(/[.!?]+$/, "")}, khiến tất cả những người có mặt đều chết lặng không tin nổi vào mắt mình.`,
              }
            : {}),
          ...(failedIds.has("visual.scene_variety") && sIdx >= Math.floor(story.shots.length * 0.35) && sIdx < Math.floor(story.shots.length * 0.72)
            ? { location: altLoc }
            : {}),
          ...(failedIds.has("motion.sharp") ? { transition: "cut" as const } : {}),
          ...(failedIds.has("motion.dead")
            ? {
                framing: sh.framing === "vast" ? ("wide" as const) : sh.framing,
                camera:
                  sh.camera === "static" ||
                  sh.camera === "locked" ||
                  sh.camera === "crashZoom" ||
                  (sh.camera === "tracking" && !sh.actors.some((a) => typeof a.moveTo === "number"))
                    ? ((sIdx % 3 === 0 ? "orbit" : sIdx % 3 === 1 ? "arcRight" : "pushIn") as Shot["camera"])
                    : sh.camera,
                camSpeed: Math.min(1.65, Math.max(1.55, (sh.camSpeed ?? 1.0) * 1.4)),
              }
            : {}),
          fx: sh.fx.filter((fx) => fx !== "fogCrawl" && fx !== "leaves" && fx !== "petals"),
          light: sh.light === "night" ? "horror_moon" : sh.light,
          grade: sh.grade === "horror_cold" ? "cinematic" : sh.grade,
        })),
      });
      story = sanitizeStoryForCleanShort(healedRaw);
      story = autoHealStoryBoard(story, finalStoryPath, genre, true);
    }
  }

  // Always emit complete metadata.json bundle (3 A/B titles, description, tags, ownerComment, asset paths)
  const sharpenedComment = upgradeOwnerComment(ownerComment, genre);
  const localPlaylists = readJsonSafe<{ horror?: string; whatif?: string; shorts?: string }>(PLAYLISTS_PATH) ?? {};
  const previewMeta = buildUploadMetadata(story, genre, sharpenedComment, localPlaylists);
  writeJsonAtomic(path.join(outDir, "metadata.json"), {
    slug,
    genre,
    seriesTag: story.seriesTag ?? (genre === "horror" ? "Đêm Khuya" : "Sẽ Ra Sao Nếu?"),
    title: story.title,
    titleVariants,
    description: previewMeta.description,
    tags: previewMeta.tags,
    ownerComment: sharpenedComment,
    voice: story.voice,
    burnCaptions: story.burnCaptions ?? true,
    loopBack: story.loopBack ?? true,
    scheduledAtVN: slot.labelVN,
    scheduledAtUTC: slot.utcIso,
    files: {
      story: relStoryPath,
      mp4: path.relative(REPO_ROOT, mp4Path),
      srt: fs.existsSync(srtPath) ? path.relative(REPO_ROOT, srtPath) : undefined,
      thumbnail: thumbPath ? path.relative(REPO_ROOT, thumbPath) : undefined,
      thumbnailB: thumbBPath ? path.relative(REPO_ROOT, thumbBPath) : undefined,
      qaSheet: path.relative(REPO_ROOT, path.join(outDir, `${slug}-qa-sheet.png`)),
    },
    abTestRule: "Giữ bản A 24h đầu; nếu lượt xem thấp hơn ngưỡng kênh, post-publish-optimizer tự đổi sang bản B rồi C.",
  });

  let videoId: string | undefined;
  let actualPublishAt: string | undefined;
  let commentPosted = false;
  let commentId: string | undefined;
  if (!skipUpload) {
    const playlists = await resolveLivePlaylists();
    const meta = buildUploadMetadata(story, genre, sharpenedComment, playlists);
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
      ownerComment: sharpenedComment,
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
    titleVariants,
    activeTitleIndex: 0,
    abStatus: "testing_a",
    genre,
    source,
    episodeId,
    storyPath: relStoryPath,
    locations: [...new Set(story.shots.map((s) => s.location).filter((l): l is string => Boolean(l)))],
    videoId,
    scheduledAtUTC: videoId ? (actualPublishAt ?? slot.utcIso) : undefined,
    scheduledAtVN: videoId ? slot.vnIso : undefined,
    pendingComment: sharpenedComment,
    commentPosted,
    commentId,
    thumbBPath: thumbBPath ? path.relative(REPO_ROOT, thumbBPath) : undefined,
    statsHistory: [],
    createdAt: new Date().toISOString(),
  });
  saveHistory(history);

  if (activeQueueItem) {
    activeQueueItem.status = "done";
    activeQueueItem.completedAt = new Date().toISOString();
    activeQueueItem.videoId = videoId;
    activeQueueItem.title = story.title;
    saveStudioConfig(studioCfg);
    console.log(`✅ Đã đánh dấu hoàn thành ý tưởng hàng chờ: ${activeQueueItem.id}`);
  }

  console.log(`\n🎉 HOÀN TẤT ZERO-COST AGENT!${videoId ? ` YouTube Studio: https://studio.youtube.com/video/${videoId}/edit` : ""}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((err) => {
    console.error("❌ ZERO-COST AGENT FAILED:", err);
    process.exit(1);
  });
}
