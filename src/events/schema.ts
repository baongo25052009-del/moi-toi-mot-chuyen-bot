import { z } from "zod";
import { SFX } from "../catalog";

export const ACTION_VERBS = [
  "reach",
  "grab",
  "pull",
  "pullCollar",
  "push",
  "hold",
  "release",
  "throw",
  "takeOff",
  "pickUp",
  "liftToEye",
  "drop",
  "pressButton",
  "openDoor",
  "closeDoor",
  "holdAnchor",
  "step",
  "walk",
  "jump",
  "float",
  "fall",
  "impact",
  "handOver",
  "aimCamera",
  "toggleLight",
] as const;

export type ActionVerb = (typeof ACTION_VERBS)[number];

export const ACTION_DIRECTIONS = ["left", "right", "up", "down", "forward", "back", "in", "out"] as const;
export type ActionDirection = (typeof ACTION_DIRECTIONS)[number];

const cueAt = z.union([z.string().trim().min(1), z.number().finite().min(0)]).describe(
  "Word/phrase from shot.say (resolved against measured TTS words.json) or shot-relative seconds",
);

export const RecoilSchema = z.object({
  dx: z.number().finite().optional().describe("stage-x displacement pushed by reaction force"),
  dy: z.number().finite().optional().describe("vertical displacement in drawing px"),
  dz: z.number().finite().optional().describe("stage-z displacement"),
  rotate: z.number().finite().optional().describe("body tilt/rotation degrees during recoil"),
  endAt: cueAt.optional().describe("when recoil arrives/stops (word cue or seconds)"),
  grabTarget: z.string().optional().describe("optional anchor to catch with hand at end of recoil (e.g. 'door_1.handle')"),
}).strict();

export const ActionEventSchema = z.object({
  id: z.string().min(1).optional().describe("stable causal event id"),
  actor: z.string().min(1).describe("actor id in story.cast performing this action"),
  action: z.enum(ACTION_VERBS).describe("concrete physical action verb"),
  target: z.string().optional().describe("prop id (optionally '<propId>.<anchor>' like 'door_1.handle', 'btn_1.button') or 'actor:<id>' / 'actor:<id>.collar' / 'ground'"),
  triggerTarget: z.string().optional().describe("secondary device prop id triggered by this action (e.g., pressButton triggers blast_door_3d close, drop triggers security_cam_3d swivel, handOver targets actor:<id>)"),
  triggerState: z.enum(["open", "closed", "locked", "pressed", "on", "off"]).optional().describe("state applied to triggerTarget after contact"),
  direction: z.enum(ACTION_DIRECTIONS).optional().describe("physical direction of throw, pull, push, walk, or recoil"),
  distance: z.number().finite().optional().describe("travel/throw distance in stage-x units (approx 4.2m per 1.0) or speed multiplier"),
  targetX: z.number().min(-0.5).max(1.5).optional().describe("optional explicit destination stage-x for walk/step/pull/push/aimCamera"),
  targetZ: z.number().min(0).max(1).optional().describe("optional explicit destination stage-z"),
  targetY: z.number().finite().optional().describe("optional explicit vertical lift in drawing px"),
  hand: z.enum(["right", "left", "both"]).default("right"),
  beforeState: z.string().optional().describe("expected entity/world state before action starts"),
  afterState: z.string().optional().describe("resulting entity/world state after action completes"),
  at: cueAt.describe("when the action begins / prepares (word cue or seconds)"),
  contactAt: cueAt.optional().describe("exact word cue or seconds for physical contact / release / press peak"),
  endAt: cueAt.optional().describe("exact word cue or seconds for result completion"),
  prepareSec: z.number().positive().max(3).optional().describe("wind-up duration before contact when contactAt is omitted (default 0.35s)"),
  resultSec: z.number().positive().max(6).optional().describe("follow-through / flight / settling duration after contact when endAt is omitted"),
  gravity: z.number().min(0).max(25).optional().describe("gravity m/s^2 for drop/throw trajectory (0 = zero-G, default 9.8 or 0 if shot gravityMode=zeroG)"),
  sfx: z.enum(SFX).optional().describe("sound played at exact contactFrame"),
  impactSfx: z.enum(SFX).optional().describe("sound played at exact result/touchdown/slam frame"),
  recoil: RecoilSchema.optional().describe("Newton 3rd-law reaction motion coupled to throw/push"),
}).strict();

export type ActionEvent = z.infer<typeof ActionEventSchema>;
export type ActionEventInput = z.input<typeof ActionEventSchema>;

export type ResolvedEvent = ActionEvent & {
  eventIndex: number;
  prepareFrame: number;
  contactFrame: number;
  resultFrame: number;
  endFrame: number;
  cueSec: number;
  syncErrorMs: number;
  recoilEndFrame?: number;
};

export type PropRenderState = {
  open?: number; // 0 = closed, 1 = fully open (doors, blast_door_3d, treasure_chest_3d, iron_chest_3d, safe_vault_3d)
  pressed?: number; // 0 = unpressed, 1 = fully depressed (mystery_button_3d, glass_pedestal_3d)
  lit?: number; // v34: 0 = completely off/extinguished, 1 = lit/glowing (magic_lantern_3d, lantern, lamp, lotus_candle_3d, campfire_3d)
  smokePhase?: number; // v34: seconds elapsed since extinguishing a flame/lantern (drives rising smoke wisp)
  glowColor?: string; // status LED / button / monitor screen feedback override
  ignoreZeroG?: boolean; // anchored or currently held prop must never randomly tumble in zero-G
  aimDeg?: number; // v16: yaw swivel angle in degrees for security_cam_3d head + scanning cone
  glint?: boolean; // v16: animated 3D specular metallic star-glint flash
  glintPhase?: number; // v16: animation time phase (seconds) for specular star-glint pulse
  wallMount?: boolean; // v16: false disables auto indoor wall housing on doors (default true indoors)
  soundPulse?: number; // v16: 0..1 acoustic pulse intensity for speaker_3d
};
