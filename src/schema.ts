import { z } from "zod";
import {
  BACKGROUNDS, BUILDS, CAM_ANGLES, CAM_EASES, CAM_OFFSETS, CAM_SHAKES, CAMERA_MOVES, COLOR_GRADES, DOF_MODES, EXPRESSIONS, FRAMINGS, FX, HAIR, HATS, INSERTS, LENS_PRESETS, LIGHT_PRESETS, MUSIC, OUTFITS, POSES, PROPS, SFX,
  TIMES, TRANSITIONS,
} from "./catalog";
import type { LocationData, Objects } from "./location3d/schema";
import type { LightName } from "./location3d/lights";
import { CUSTOM_FX_REGISTRY } from "./extensions/custom-fx";
import { CUSTOM_MOODS } from "./extensions/custom-moods";

const color = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "hex color like #f2b632");
const fxName = z.string().refine(
  (v) => (FX as readonly string[]).includes(v) || v in CUSTOM_FX_REGISTRY,
  (v) => ({ message: `Unknown fx "${v}" (not in FX catalog or CUSTOM_FX_REGISTRY)` }),
);
const lightName = z.string().refine(
  (v) => (LIGHT_PRESETS as readonly string[]).includes(v) || v in CUSTOM_MOODS,
  (v) => ({ message: `Unknown light "${v}" (not in LIGHT_PRESETS or CUSTOM_MOODS)` }),
);

export const CharacterSchema = z.object({
  name: z.string().optional(),
  color: color.describe("main outfit color"),
  outfit: z.enum(OUTFITS).default("shirt"),
  hair: z.enum(HAIR).default("short"),
  hairColor: color.default("#8a4b24"),
  hat: z.enum(HATS).default("none"),
  hatColor: color.optional(),
  skin: color.default("#ffffff"),
  tie: color.optional(),
  bowtie: color.optional(),
  badge: z.boolean().default(false),
  mustache: z.boolean().default(false),
  beard: z.boolean().default(false),
  glasses: z.enum(["none", "round", "square", "sunglasses", "sportShades", "heartShades", "monocle"]).default("none"),
  build: z.enum(BUILDS).default("normal"),
  lashes: z.boolean().default(false),
  species: z.enum(["human", "creature"]).optional().describe("3D rig archetype: handcrafted miniature human figurine or quirky small creature"),
  accentColor: color.optional().describe("secondary tactile trim/belly/collar accent hex color"),
}).strict();

const at = z.union([z.string().trim().min(1), z.number().finite().min(0)]).describe(
  "when: a word from this shot's `say` text (first match), or seconds from shot start",
);

import { ActionEventSchema, type ResolvedEvent } from "./events/schema";
export { ActionEventSchema, type ActionEvent, type ActionEventInput, type ResolvedEvent, type PropRenderState } from "./events/schema";

const moveAt = z.union([z.number().min(0), z.string().trim().min(1)]).describe(
  "seconds from shot start, or a word/phrase cue from shot.say resolved against measured TTS words.json",
);

export const ActorSchema = z.object({
  id: z.string().describe("key in story.cast"),
  x: z.number().min(-3.5).max(4.5).default(0.5).describe("0=left edge, 1=right edge; extended range (-3.5..4.5) for long-distance open-world chases"),
  z: z.number().min(0).max(1).default(0.45).describe("0=far (back wall), 1=near camera"),
  pose: z.enum(POSES).default("stand"),
  expression: z.enum(EXPRESSIONS).default("neutral"),
  facing: z.enum(["left", "right", "front"]).default("front"),
  holding: z.enum(PROPS).optional().describe("prop drawn in the actor's hand"),
  holdingLabel: z.string().optional(),
  bibNumber: z.string().max(8).optional().describe("v36: marathon race bib pinned straight onto the character's chest (e.g. '099')"),
  grip: z.object({
    prop: z.number().int().min(0),
    point: z.tuple([z.number().finite(), z.number().finite()]).describe("right-hand contact point in the flat prop's drawing coordinates"),
    rotate: z.number().finite().optional().describe("hand angle in degrees along the prop's grip edge; follows the prop rotation"),
    from: z.number().finite().min(0), to: z.number().finite().positive(),
  }).strict().refine((g) => g.to > g.from, "grip.to must follow grip.from").optional().describe("3D scene: keep the right hand on a moving flat prop throughout this shot-relative seconds interval"),
  talking: z.boolean().optional().describe("mouth flaps; default true for the shot's focus actor if it has a quote"),
  enter: z.enum(["none", "left", "right", "pop", "drop", "fade"]).default("none"),
  exit: z.enum(["none", "left", "right", "fade"]).default("none"),
  moveTo: z.number().optional().describe("x to walk to over the shot"),
  moveDelay: z.number().min(0).optional().describe("seconds from shot start before the walk to moveTo begins (E22 v4: the knocker only walks on AFTER the guest's signal)"),
  scale: z.number().default(1),
  seated: z.boolean().optional().describe("v10: lock seated posture (legs + drop) across upper-body gesture beats so seated actors never teleport upright"),
  lift: z.number().min(0).max(300).optional().describe("B03: raise the actor this many drawing units above the floor (lying on a bed: mattress top ~110)"),
  flip: z.boolean().default(false).describe("upside down / tumbling"),
  rotate: z.number().optional().describe("v14: base rotation in degrees (e.g. horizontal zero-G float or swim tilt)"),
  float: z.boolean().optional().describe("v14: gentle zero-gravity buoyant bob and roll drift"),
  silhouette: z.number().min(0).max(1).optional().describe("v52: eerie backlit silhouette strength (0=lit normal, 1=charcoal shadow with warm rim)"),
  gravityMode: z.enum(["normal", "zeroG", "anchored"]).optional().describe("v15: gravity rule for this actor (prevents grounded walking in zeroG unless anchored)"),
  rideProp: z.number().int().min(0).optional().describe("v14: lock actor XYZ delta onto shot.props[rideProp] motion (riding a moving car/boat/spaceship)"),
  moves: z.array(z.object({
    at: moveAt,
    x: z.number().optional(),
    y: z.number().optional().describe("height above floor in drawing px (positive = upward)"),
    z: z.number().min(0).max(1).optional(),
    scale: z.number().positive().optional(),
    rotate: z.number().optional(),
    facing: z.enum(["left", "right", "front"]).optional(),
  }).strict()).optional().describe("v14/v15: sparse 3D keyframe trajectory for physical actor choreography (jump, fly, dive, zero-G drift, walk in depth)"),
}).strict();

export const PropSchema = z.object({
  id: z.string().min(1).optional().describe("v15: stable entity id tracked across shots and referenced by shot.events"),
  type: z.string().describe("a 2D prop from catalog.ts, or a 3D object from locations/_objects.json. Checked by scripts/make.ts"),
  x: z.number().default(0.5),
  z: z.number().min(0).max(1).default(0.45),
  y: z.number().optional().describe("lift above floor in px (e.g. on a table: 230)"),
  initialState: z.enum(["open", "closed", "locked", "idle", "pressed", "on", "off", "ground", "worn", "held"]).optional().describe("v15: initial physical/interactive state of this prop"),
  anchored: z.boolean().optional().describe("v15: bolted to room/floor so worldFx.zeroG does not randomly float this prop away"),
  openAt: z.number().min(0).optional().describe("box only: seconds from shot start when the lid swings open (E24: the blue box opens on the word 'mở', so the empty bottom is seen, not just captioned); the lid opens over ~0.35s and stays open. seismoscope only (F01): seconds from shot start when the west ball starts dropping (default 1.7); the fall takes ~0.8s"),
  phase: z.enum(["slam", "pressure", "deliver", "idle", "crank", "fast", "faster", "pileup", "ticks", "shake", "dropped", "closed", "buckle", "buckled", "welded", "closing", "opening", "open", "ring", "still", "thieu", "du", "thua"]).optional().describe("rampump only: slam/pressure/deliver (which part of the pump cycle this diagram shot shows, E25 v2). firebox only: idle/crank/fast/faster/pileup (E27: door + crank speed + pulse bunching; faster = visibly faster than fast, E27 v2). paper only: ticks (discrete rhythm ticks, E27 v4 S19) / pileup (dense bunched ticks, E27 v4 S16). seismoscope only: shake (vessel trembles, west ball drops into the west toad's mouth) / dropped (west ball rests in the west toad's mouth) (F01). railjoint only (F02): idle (straight rails, gap open) / closed (straight rails, gap shut by heat) / buckle (rails bow sideways over ~1s from openAt) / buckled (bow full) / welded (continuous rail, no joint, no gap) / closing (gap shuts over ~1s from openAt) / opening (gap opens over ~1s from openAt). keepsake only (F03): closed (wooden lid shut) / open (lid swung up, letters + framed photo visible; lid swings over ~0.5s from openAt when openAt is set)."),
  scale: z.number().default(1),
  rotate: z.number().default(0),
  tiltX: z.number().optional().describe("v14: 3D pitch rotation in degrees for 3D prop extras"),
  tiltZ: z.number().optional().describe("v14: 3D roll/topple rotation in degrees for 3D prop extras"),
  showAt: moveAt.optional().describe("v14/v15: seconds or word cue when this prop appears"),
  hideAt: moveAt.optional().describe("v14/v15: seconds or word cue when this prop vanishes"),
  color: color.optional(),
  label: z.string().optional().describe("text printed on the prop (signs, boards, cards, screens, boxes)"),
  glow: z.boolean().default(false),
  glint: z.boolean().optional().describe("v16: animated 3D specular metallic star-glint flash (for key_3d, coin_gold_3d, invitation_card_3d, metal clues)"),
  wallMount: z.boolean().optional().describe("v16: auto-embed indoor door/blast_door_3d inside a floor-to-ceiling matching room wall & dark corridor recess (default true indoors)"),
  enter: z.enum(["none", "pop", "drop", "fade", "left", "right"]).default("none"),
  float: z.boolean().default(false),
  count: z.number().int().min(1).max(40).default(1).describe("repeat the prop in a row/pile"),
  moves: z.array(z.object({
    at: moveAt,
    x: z.number().optional().describe("stage-x offset from the prop's x"),
    y: z.number().optional().describe("lift offset in px from the prop's y"),
    z: z.number().optional().describe("v14: stage-z offset from the prop's z"),
    scale: z.number().optional().describe("scale multiplier (1 = the prop's scale)"),
    rotate: z.number().optional().describe("extra rotation in degrees"),
    opacity: z.number().min(0).max(1).optional().describe("v14: fade opacity multiplier (0..1)"),
  })).optional().describe("keyframed motion of the prop across the shot (E22 v4: the blanket is PULLED over the head, it does not start there). Interpolated linearly between keyframes; before the first / after the last the nearest keyframe holds."),
}).strict();

export const BeatSchema = z.object({
  at,
  actor: z.string().optional().describe("actor id; default = first actor"),
  pose: z.enum(POSES).optional(),
  expression: z.enum(EXPRESSIONS).optional(),
  fx: fxName.optional(),
  sfx: z.enum(SFX).optional(),
  zoom: z.number().optional().describe("punch the camera zoom by this factor, e.g. 1.25"),
  roll: z.number().min(-28).max(28).optional().describe("v9: Dutch horizon tilt angle in degrees punched on this word"),
  fov: z.number().min(20).max(85).optional().describe("v9: animate camera focal length (FOV degrees) on this word"),
  shake: z.enum(CAM_SHAKES).optional().describe("v9: action-reactive camera shake burst on this word"),
  rackFocus: z.enum(["in", "out", "snap"]).optional().describe("v9: optical Rack Focus shift triggered on this word"),
  focus: z.string().optional().describe("v9: shift camera focus target actor/prop on this beat"),
  holding: z.enum(PROPS).optional().describe("the actor is holding this from this beat on (E22 v4: the money bag changes hands mid-shot)"),
  dropHolding: z.boolean().optional().describe("the actor stops holding anything from this beat on"),
  silhouette: z.number().min(0).max(1).optional().describe("v52: smoothly shift actor backlit silhouette strength (e.g. 0.94 -> 0 reveal)"),
  aim: z.boolean().optional().describe("this beat is a contact frame for the shot's aim target (pole tip on the glass), even with no knock SFX"),
}).strict();

export const InsertSchema = z.object({
  type: z.enum(INSERTS),
  title: z.string().optional(),
  lines: z.array(z.string()).default([]),
  value: z.number().optional().describe("counter: end value"),
  from: z.number().optional().describe("counter: start value"),
  prefix: z.string().optional(),
  suffix: z.string().optional(),
  data: z.array(z.number()).default([]).describe("chart bars"),
  highlight: z.number().int().optional().describe("index of line/bar to highlight"),
  color: color.optional(),
}).strict();

export const ShotSchema = z.object({
  say: z.string().min(1).describe("narration spoken during this shot"),
  bg: z.enum(BACKGROUNDS).default("void").describe("2D background; ignored when location is set"),
  location: z.string().optional().describe("a 3D location: the name of a file in locations/"),
  time: z.enum(TIMES).default("day"),
  light: lightName.optional().describe("override 3D lighting mood (built-in LIGHT_PRESETS or auto-evolved CUSTOM_MOODS)"),
  grade: z.enum(COLOR_GRADES).optional().describe("per-shot film color grading preset (default|cinematic|warm|cool|noir|neon|vintage|dream|golden_anime|teal_orange|horror_cold|fantasy_glow)"),
  letterbox: z.boolean().optional().describe("cinematic 2.35:1 black bars for dramatic movie shots / reveals"),
  tint: color.optional().describe("overall color grade tint for the scene (e.g. #ff4fa8 for a pink room)"),
  wall: color.optional().describe("override wall color for interiors"),
  actors: z.array(ActorSchema).default([]),
  props: z.array(PropSchema).default([]),
  framing: z.enum(FRAMINGS).default("medium").describe("how big the lead is. `vast` = small inside a big world (every story needs one); the camera re-frames around this on its own"),
  focus: z.string().optional().describe("actor id, 'prop:N' (index in props), or 'part:<id>' (a location part id) the camera frames"),
  setups: z.array(z.number().int().min(0)).refine((v) => v.length > 0 && v[0] === 0 && v.every((x, i) => i === 0 || x > v[i - 1]), { message: "setups must start with 0 and strictly increase" }).optional().describe("frames (from the shot start) where the camera takes a new set-up. When omitted the engine plans the set-ups from the beats and word boundaries; a shot too short for two set-ups stays on one. Pin it only when the picture needs the re-frame at an exact frame (E22 #12: the guest's head must stay big through the signal, the walker must be in frame the moment he steps off — the automatic split lands on the signal beat and the flight between the two pictures spoils both)."),
  camera: z.enum(CAMERA_MOVES).default("drift").describe("how the camera moves inside each set-up"),
  // v9 Hollywood Cinematography Controls (all optional -> 100% backward compatible)
  camAngle: z.enum(CAM_ANGLES).optional().describe("v9 camera height & perspective preset: eye|low|worm|high|bird|ots|pov|dutch"),
  lens: z.enum(LENS_PRESETS).optional().describe("v9 focal length preset: ultraWide(72°)|wide(60°)|standard(48°)|portrait(36°)|telephoto(26°)"),
  camFov: z.number().min(20).max(85).optional().describe("v9 exact vertical FOV override in degrees (20–85); overrides lens preset"),
  camRoll: z.number().min(-28).max(28).optional().describe("v9 explicit horizon tilt / Dutch angle in degrees (-28..+28)"),
  camSpeed: z.number().min(0).max(3).optional().describe("v9 camera motion speed multiplier (0=frozen, 0.5=slow contemplative, 1=normal, 2=fast kinetic)"),
  camStart: z.number().min(0).optional().describe("v9 seconds into the shot before camera motion starts (hold-then-move timing)"),
  camDuration: z.number().positive().optional().describe("v9 seconds the camera motion runs before gliding to a stop"),
  camEase: z.enum(CAM_EASES).optional().describe("v9 camera motion curve & pause rhythm: linear|easeIn|easeOut|easeInOut|punch|holdThenGo|goThenHold"),
  camOffset: z.enum(CAM_OFFSETS).optional().describe("v9 Rule-of-Thirds subject framing: center|leftThird|rightThird"),
  camShake: z.enum(CAM_SHAKES).optional().describe("v9 action-reactive camera shake: none|subtle|handheld|run|impact|earthquake"),
  dof: z.enum(DOF_MODES).optional().describe("v9 optical Depth-of-Field & Rack Focus: off|subtle|cinematic|rackIn|rackOut"),
  motionBlur: z.number().min(0).max(1).optional().describe("v9 GPU directional motion blur intensity on fast moves/whips (0..1, default 0)"),
  transitionFrames: z.number().int().min(2).max(24).optional().describe("v9 custom transition duration in frames (default 6; e.g. 4=snappy, 12=dreamy dissolve)"),
  aim: z.object({
    target: z.tuple([z.number(), z.number(), z.number()]).describe("world coords of the glass centre the pole must touch"),
    surface: z.string().optional().describe("actual instantiated target: part:glass-id or path:0/1; required for checked final renders"),
    poleScale: z.number().finite().min(0.5).max(5).optional().describe("fixed pole length multiplier for the entire shot (long upstairs poles may exceed 1); never stretched per contact"),
    actor: z.string().optional().describe("actor id holding the pole; default = first actor"),
  }).optional().describe("E22 v4: the knock target. The planner picks a viewpoint/drift that puts the pole tip near this point at every contact beat, and the renderer aims the pole at it per frame. A shot with `aim` and no contact beat (knock SFX or aim:true) fails the action check."),
  poleScale: z.number().finite().min(0.5).max(5).optional().describe("fixed tool length for the whole shot, used whether or not the shot aims (a no-aim shot must not silently shrink the pole back to 1 across a cut). Overrides aim.poleScale when both are set; the renderer and the aim sampler use this one value."),
  fx: z.array(fxName).default([]),
  beats: z.array(BeatSchema).default([]),
  sfx: z.array(z.enum(SFX)).default([]).describe("sounds at shot start"),
  insert: InsertSchema.optional().describe("a small card that floats over the scene; the world keeps moving behind it"),
  transition: z.enum(TRANSITIONS).default("fly").describe("how this shot enters: fly|dissolve|cut|iris|whip|flash|zoom|wipePass|matchCut|whipLeft|whipRight|whipUp"),
  quote: z.string().optional().describe("actor id who is speaking a quoted line in this shot (gets talking mouth)"),
  // v11 Giáo Sư Bút / What-If Long-Form (< 10 min) Interactive Storytelling Overlays
  chapter: z.object({
    badge: z.string().describe("short time/act badge, e.g. 'NGÀY 01', 'PHÚT 19', 'HỒI 2'"),
    title: z.string().optional().describe("punchy chapter headline"),
    subtitle: z.string().optional().describe("secondary stakes line, e.g. 'Còn 90 ngày — Thức ăn: 100%'"),
    style: z.enum(["survival", "countdown", "versus", "chapter", "twist"]).optional().default("survival"),
  }).optional().describe("v11 animated chapter/timestamp banner (e.g. NGÀY 01, PHÚT 19) for long-form What-If pacing"),
  hud: z.object({
    time: z.string().optional().describe("live survival/story clock label, e.g. 'NGÀY 19 / 90' or '00:19'"),
    money: z.string().optional().describe("live money/score readout, e.g. '24.000đ'"),
    moneyDelta: z.string().optional().describe("pop delta badge, e.g. '+2.000đ'"),
    bars: z.array(z.object({
      label: z.string(),
      value: z.number().min(0).max(100),
      color: z.string().optional(),
    })).max(3).optional().describe("up to 3 live survival/emotion status bars"),
  }).optional().describe("v11 live corner HUD meters (time, money, food/oxygen/trust bars)"),
  choice: z.object({
    prompt: z.string().describe("dilemma question, e.g. 'BẠN SẼ CHỌN CÁCH NÀO?'"),
    optionA: z.string(),
    optionB: z.string(),
    picked: z.enum(["A", "B"]).optional().describe("highlights the chosen option after revealAt seconds"),
    revealAt: z.number().min(0).max(12).optional().describe("seconds into shot when chosen option locks in"),
  }).optional().describe("v11 interactive A/B survival dilemma bar that boosts comments 3x-5x"),
  splitLabel: z.object({
    left: z.string(),
    right: z.string(),
    center: z.string().optional().default("ĐẤU"),
    leftColor: z.string().optional().default("#3b82f6"),
    rightColor: z.string().optional().default("#facc15"),
  }).optional().describe("v11 glowing lightning VS comparison header (e.g. IQ 1000 vs EQ 1000)"),
  callout: z.object({
    text: z.string().describe("pop text e.g. '+2.000đ!' or 'ĐỪNG MỞ!'"),
    color: z.string().optional().default("#facc15"),
    bg: z.string().optional(),
    target: z.string().optional().describe("actor id to float above; defaults to shot focus"),
  }).optional().describe("v11 comic floating pop callout anchored above character"),
  thoughtBubble: z.object({
    text: z.string().describe("mind-reading secret thought, e.g. 'Hôn có vướng không?!'"),
    target: z.string().optional().describe("actor id whose mind is being read; defaults to second actor or focus"),
    tint: z.string().optional().default("#ffe4f0"),
  }).optional().describe("v12 animated fluffy cloud thought bubble for mind-reading / Crush secret thoughts"),
  ctaOverlay: z.object({
    text: z.string().optional().default("LIKE & ĐĂNG KÝ ĐỂ XEM TẬP MỚI 19:00!"),
    sub: z.string().optional().default("Comment lựa chọn A hoặc B bên dưới 👇"),
    startAt: z.number().min(0).max(20).optional().default(0.8),
  }).optional().describe("v12 sleek animated Like/Subscribe/Comment growth bumper for final twist"),
  // v14 Story-Reactive 3D World Physics & Spectacles (1:1 visual sync with narration!)
  worldFx: z.object({
    flood: z.object({
      fromY: z.number().default(-0.3),
      toY: z.number().default(1.8),
      at: z.number().min(0).default(0),
      duration: z.number().positive().default(4),
      color: color.optional(),
    }).strict().optional().describe("rising or draining 3D water plane flooding the location"),
    zeroG: z.object({
      at: z.number().min(0).default(0),
      lift: z.number().default(1.8),
      spin: z.number().default(18),
    }).strict().optional().describe("lifts non-structural 3D scene props & extras into weightless zero-gravity tumble"),
    blackoutAt: z.number().min(0).optional().describe("flickers then cuts scene lamps/ambient to emergency darkness at this shot-relative second"),
    quake: z.object({
      at: z.number().min(0).default(0),
      intensity: z.number().min(0.02).max(1.5).default(0.18),
    }).strict().optional().describe("3D structural shake on world props"),
    skyEvent: z.enum(["aurora", "meteorShower", "redSun", "eclipse"]).optional().describe("real 3D sky spectacle rendered inside the 3D scene"),
    hideParts: z.array(z.object({
      match: z.string().min(1),
      at: z.number().min(0),
    }).strict()).optional().describe("hide location 3D parts whose id or use contains `match` once t >= at"),
  }).strict().optional(),
  // v15 Causal Event-Driven Choreography, Physics & Continuity
  events: z.array(ActionEventSchema).optional().describe("v15: structured causal event chain (who, action, target, direction, before/after state, real TTS word-clock timing)"),
  gravityMode: z.enum(["normal", "zeroG"]).optional().describe("v15: consistent gravity rule for this shot"),
  narrativeMode: z.enum(["present", "flashback", "hypothetical"]).optional().describe("v15: distinguishes active plot action from flashbacks and hypotheticals"),
  // World-With-One-Rule-Bent physical transformation (props slide/float/freeze/bounce FIRST, then actors react!)
  worldRule: z.object({
    kind: z.enum(["gravity_tilt", "gravity_up", "zero_friction", "time_freeze", "bounce_world", "heavy_light", "magnet_pull"]),
    triggerAt: moveAt.default(0).describe("seconds or word cue when the rule physically bends"),
    intensity: z.number().min(0).max(2).default(1),
    angleDeg: z.number().min(-75).max(75).optional().describe("direction angle in degrees for gravity_tilt (e.g. 32 tilts right)"),
    originX: z.number().min(0).max(1).optional().describe("stage-x origin of the signature brass Rule-Seam ripple"),
  }).strict().optional(),
  // v24 audio/pacing controls: dramatic pre-twist silence drop, per-shot character voice override, and hushed horror whisper mode
  silenceDrop: z.boolean().optional().describe("v24: drops music & ambience cleanly for ~0.62s right before this twist shot lands"),
  voiceOverride: z.string().optional().describe("v24: optional VieNeu 48kHz character voice override for dialogue shots (e.g. 'Thiện Minh', 'Quỳnh Anh')"),
  whisper: z.boolean().optional().describe("v24: intimate hushed suspense voice processing for late-night horror beats"),
  // v36: living animated 2.5D background crowds (marathon runners, cheering spectators, marketgoers, students, commuters)
  crowd: z.object({
    kind: z.enum(["runners", "spectators", "market", "students", "commuters"]).default("runners"),
    count: z.number().int().min(4).max(36).default(16),
    speed: z.number().min(0).max(8).optional().describe("forward sprint/walk speed in m/s for moving crowds (default 4.4 for runners)"),
    direction: z.enum(["left", "right", "mixed"]).optional(),
    area: z.enum(["lane", "sidelines", "both", "behind"]).default("both"),
    zMin: z.number().min(0).max(1).optional(),
    zMax: z.number().min(0).max(1).optional(),
    spreadX: z.number().min(4).max(40).optional().describe("lateral world width in metres over which the crowd spans"),
    centerX: z.number().optional().describe("optional world X offset (metres) around the focus stage"),
  }).strict().optional(),
}).strict();

export const ThumbnailSchema = z.object({
  headlineWhite: z.string().describe("top-left bold white words (2-3 words max), e.g. 'TỚ THÍCH CẬU' or 'KẸT VỚI'"),
  headlineAccent: z.string().optional().describe("top-right bold yellow/accent words (1-2 words), e.g. '+2.000đ' or 'CRUSH?!'"),
  accentColor: z.string().optional().default("#ffe600"),
  mode: z.enum(["twist", "versus", "survival", "dilemma"]).optional().default("twist"),
  location: z.string().optional().describe("3D location name for thumbnail backdrop; defaults to shot 0 location"),
  light: lightName.optional(),
  grade: z.enum(COLOR_GRADES).optional(),
  badge: z.string().optional().describe("small corner badge, e.g. 'NGÀY 90' or 'ĐẤU'"),
  callout: z.string().optional().describe("dramatic mid-frame callout sign, e.g. 'ĐỪNG MỞ!' or '+2.000đ'"),
  leftActor: z.string().optional(),
  rightActor: z.string().optional(),
  leftPose: z.enum(POSES).optional(),
  rightPose: z.enum(POSES).optional(),
  leftExpression: z.enum(EXPRESSIONS).optional(),
  rightExpression: z.enum(EXPRESSIONS).optional(),
  leftHolding: z.enum(PROPS).optional(),
  rightHolding: z.enum(PROPS).optional(),
  holdingLabel: z.string().optional(),
}).strict();

export const StorySchema = z.object({
  title: z.string(),
  format: z.enum(["9:16", "16:9"]).optional().default("9:16").describe("v11 video aspect ratio: '9:16' Shorts (1080x1920) or '16:9' YouTube Long-Form < 10 min (1920x1080)"),
  voice: z.string().default("en-US-AndrewMultilingualNeural"),
  rate: z.string().default("+22%"),
  music: z.enum(MUSIC).default("curious"),
  // G23 (Bệ Hạ 23:44 +07 11/11): no transition sounds — when true, buildTimeline
  // skips ALL cut/flight sounds (opening whoosh, transition whip/swoosh/impact/magic/
  // whoosh, intra-shot setup swish/swoosh, crashZoom drop, beat-zoom swoosh).
  // Scene SFX (s.sfx, beat sfx, AUTO_FX_SFX event sounds), music and VO are untouched.
  noTransitionSfx: z.boolean().optional().default(false),
  // v9: seamless end-to-start loop continuity flag (smoothly glides final frames back toward shot 0 mood & checked by story-doctor)
  loopBack: z.boolean().optional().default(false),
  // v14: Ricks Clips-style clean visual mode — suppresses noisy floating HUD/chapter/callout boxes
  cleanMode: z.boolean().optional().default(false),
  // v52: pure cinema short-film mode (suppresses top HookBanner & end CTA pill, clean white dialogue subtitles)
  cinemaMode: z.boolean().optional().default(false),
  // v24: burned-in Vietnamese word-by-word karaoke subtitles placed strictly inside Shorts safe zone
  burnCaptions: z.boolean().optional().default(false),
  // v24: optional recurring series label for metadata & packaging (e.g. "Đêm Khuya #01", "Sẽ Ra Sao Nếu #04")
  seriesTag: z.string().optional(),
  // Character rendering style: always keep crisp 2D illustrated characters ("bean2d") inside rich 3D worlds
  characterStyle: z.enum(["figurine3d", "bean2d"]).optional().default("bean2d"),
  // v11: optional built-in 1280x720 YouTube viral thumbnail blueprint (rendered via `npm run thumb`)
  thumbnail: ThumbnailSchema.optional(),
  cast: z.record(z.string(), CharacterSchema),
  shots: z.array(ShotSchema).min(1),
}).strict();

export type Story = z.infer<typeof StorySchema>;
export type StoryInput = z.input<typeof StorySchema>;
export type Shot = z.infer<typeof ShotSchema>;
export type WorldFx = NonNullable<Shot["worldFx"]>;
export type WorldRule = NonNullable<Shot["worldRule"]>;
export type Actor = z.infer<typeof ActorSchema>;
export type PropSpec = z.infer<typeof PropSchema>;
export type Character = z.infer<typeof CharacterSchema>;
export type Beat = z.infer<typeof BeatSchema>;
export type Insert = z.infer<typeof InsertSchema>;

// ---------- resolved timeline (produced by scripts/make.ts, consumed by the composition) ----------
export type Word = { text: string; start: number; end: number }; // seconds, absolute

export type ResolvedBeat = Beat & { frame: number }; // frame relative to shot start

export type ResolvedShot = Shot & {
  from: number; // absolute start frame
  duration: number; // frames (not including dissolve overlap)
  words: Word[];
  beatsResolved: ResolvedBeat[];
  eventsResolved?: ResolvedEvent[];
  index: number;
  /** Frames (from the shot start) where the camera takes a new set-up. Always starts with 0. */
  setups: number[];
  /** True when the shot has no place of its own (no `location`, the plain `void` background) and plays in the place of the shot next to it. */
  borrowed?: boolean;
  /** True when the engine gives this shot a vast establishing set-up, because the story itself asks for fewer than two vast shots. */
  establish?: boolean;
};

export type SfxCue = { name: string; frame: number; volume: number };
/** A stereo bed under one or more shots. Frames are absolute. */
export type AmbienceCue = { name: string; from: number; to: number };
/** Gains for the layers of the mix, worked out from how loud the files actually are (scripts/make.ts). */
export type Mix = { voice: number; music: number; musicGap: number; ambience: number; sfx: number };
/**
 * Test renders for the checks: `matte` shows what is not world in white, `lights` shows only what gives off light,
 * `noshadow` turns the shadows off, `sound` draws no picture at all (to mix and measure the sound in seconds).
 */
export type QaPass = "matte" | "lights" | "noshadow" | "sound";

export type Timeline = {
  story: Story;
  fps: number;
  alignment?: "exact" | "approximate" | "estimated";
  durationInFrames: number;
  voiceSrc: string | null; // path under public/
  musicSrc: string | null;
  words: Word[];
  shots: ResolvedShot[];
  sfx: SfxCue[];
  ambience?: AmbienceCue[];
  mix?: Mix;
  locations?: Record<string, LocationData>; // only the 3D locations this story uses
  objects?: Objects;
  qa?: QaPass;
  lightPreset?: LightName; // two-tone light preset for world & character materials
};
