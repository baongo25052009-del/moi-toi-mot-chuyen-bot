import type { POSES } from "../catalog";

export type Pose = (typeof POSES)[number];

// Arm target relative to its own shoulder. `out` is measured AWAY from the body
// (so the left arm mirrors), `dy` is downwards, `bend` bows the elbow naturally
// outward/downward (positive = natural elbow bend, NEVER broken backward wing).
// Special targets: "chin" | "ear" | "face" attach the hand to the head.
export type ArmT = { out: number; dy: number; bend: number; at?: "chin" | "ear" | "face" };
export type LegT = { out: number; dx?: number; lift: number; bend: number };

export type PoseDef = {
  l: ArmT; // left arm (screen-left when facing front)
  r: ArmT; // right arm = the "action" arm (points toward facing direction)
  ll: LegT;
  rl: LegT;
  tilt: number; // degrees, body lean (+ = toward facing)
  drop: number; // px the body is lowered (crouch / sit)
  headTilt: number;
};

const hang: ArmT = { out: 12, dy: 92, bend: 16 };
const legs = { ll: { out: 4, lift: 0, bend: 0 }, rl: { out: 4, lift: 0, bend: 0 } };
const sitLegs = { ll: { out: 10, lift: 0, bend: 12 }, rl: { out: 10, lift: 0, bend: 12 } };

export const POSE_DEFS: Record<Pose, PoseDef> = {
  stand: { l: hang, r: hang, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  // v8 fix: natural downward elbow curve (+18) instead of upward inverted crab-claw (-26)
  talk: { l: { out: 16, dy: 82, bend: 16 }, r: { out: 52, dy: 24, bend: 20 }, ...legs, tilt: 1, drop: 0, headTilt: 3 },
  point: { l: hang, r: { out: 104, dy: -14, bend: 6 }, ...legs, tilt: 4, drop: 0, headTilt: 0 },
  pointDown: { l: hang, r: { out: 95, dy: 90, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  pointBook: { l: hang, r: { out: 53, dy: 60, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  pointBook2: { l: hang, r: { out: 40, dy: 55, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  fix: { l: hang, r: { out: 63, dy: 30, bend: 8 }, ...legs, tilt: 4, drop: 0, headTilt: 0 },
  fixTurn: { l: hang, r: { out: 45, dy: 47, bend: 8 }, ...legs, tilt: 4, drop: 0, headTilt: 0 },
  pointMap: { l: hang, r: { out: 125, dy: -20, bend: 4 }, ...legs, tilt: 4, drop: 0, headTilt: 0 },
  wave: { l: hang, r: { out: 50, dy: -82, bend: 22 }, ...legs, tilt: 0, drop: 0, headTilt: -4 },
  armsUp: { l: { out: 46, dy: -86, bend: 16 }, r: { out: 46, dy: -86, bend: 16 }, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  // v8 fix: natural elbows tucked softly down (+24) instead of broken upward elbows (-30)
  shrug: { l: { out: 56, dy: -4, bend: 24 }, r: { out: 56, dy: -4, bend: 24 }, ...legs, tilt: 0, drop: 0, headTilt: 7 },
  think: { l: { out: -34, dy: 52, bend: 20 }, r: { out: 0, dy: 0, bend: 26, at: "chin" }, ...legs, tilt: 0, drop: 0, headTilt: 6 },
  crossed: { l: { out: -58, dy: 46, bend: 14 }, r: { out: -56, dy: 54, bend: 14 }, ...legs, tilt: 0, drop: 0, headTilt: -3 },
  hips: { l: { out: 14, dy: 64, bend: 42 }, r: { out: 14, dy: 64, bend: 42 }, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  hold: { l: { out: -18, dy: 58, bend: 30 }, r: { out: -18, dy: 58, bend: 30 }, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  receive: { l: { out: 13, dy: 48, bend: 26 }, r: { out: 13, dy: 48, bend: 26 }, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  holdUp: { l: hang, r: { out: 34, dy: -98, bend: 12 }, ...legs, tilt: -3, drop: 0, headTilt: -6 },
  strum: { l: hang, r: { out: 34, dy: 58, bend: 24 }, ...legs, tilt: 2, drop: 0, headTilt: 0 },
  facepalm: { l: hang, r: { out: 0, dy: 0, bend: 28, at: "face" }, ...legs, tilt: 4, drop: 0, headTilt: 10 },
  // v8 fix: clean seated posture (no frog-leg sprawl!)
  sit: {
    l: { out: 12, dy: 72, bend: 14 }, r: { out: 12, dy: 72, bend: 14 },
    ...sitLegs, tilt: 0, drop: 58, headTilt: 0,
  },
  sitLow: {
    l: { out: 12, dy: 78, bend: 16 }, r: { out: 12, dy: 78, bend: 16 },
    ...sitLegs, tilt: 0, drop: 105, headTilt: 0,
  },
  walk: { l: hang, r: hang, ...legs, tilt: 3, drop: 0, headTilt: 0 },
  carryPole: { l: hang, r: { out: 54, dy: 92, bend: 20 }, ...legs, tilt: 5, drop: 0, headTilt: 0 },
  // v35 athletic sprint posture: strong 22-deg forward lean, lowered drive center, bent pumping elbows, eyes locked ahead
  run: { l: { out: 20, dy: 42, bend: 34 }, r: { out: 30, dy: 36, bend: 36 }, ...legs, tilt: 22, drop: 10, headTilt: -8 },
  fall: {
    l: { out: 70, dy: -70, bend: 20 }, r: { out: 76, dy: -50, bend: 18 },
    ll: { out: 34, lift: 30, bend: 16 }, rl: { out: 28, lift: 10, bend: 14 }, tilt: -24, drop: 0, headTilt: -10,
  },
  lie: { l: hang, r: hang, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  liePull: { l: hang, r: { out: -30, dy: -30, bend: 26 }, ...legs, tilt: 0, drop: 0, headTilt: 0 },
  cower: {
    l: { out: 6, dy: -36, bend: 28 }, r: { out: 6, dy: -42, bend: 28 },
    ll: { out: 14, lift: 0, bend: 18 }, rl: { out: 14, lift: 0, bend: 18 }, tilt: -6, drop: 36, headTilt: 6,
  },
  push: { l: { out: -96, dy: 10, bend: 10 }, r: { out: 96, dy: 4, bend: 10 }, ll: { out: 4, dx: -20, lift: 0, bend: 0 }, rl: { out: 4, dx: 22, lift: 0, bend: 10 }, tilt: 14, drop: 0, headTilt: 0 },
  reach: { l: hang, r: { out: 22, dy: -116, bend: 6 }, ...legs, tilt: -4, drop: 0, headTilt: -10 },
  hammer: { l: hang, r: { out: 60, dy: -100, bend: 14 }, ...legs, tilt: -4, drop: 0, headTilt: 0 },
  type: { l: { out: -10, dy: 46, bend: 26 }, r: { out: -10, dy: 46, bend: 26 }, ...legs, tilt: 4, drop: 0, headTilt: 6 },
  phone: { l: hang, r: { out: 0, dy: 0, bend: 28, at: "ear" }, ...legs, tilt: 0, drop: 0, headTilt: -6 },
  placeUp: { l: hang, r: { out: 96, dy: -116, bend: 6 }, ...legs, tilt: 4, drop: 0, headTilt: 0 },
  pointDownLow: { l: hang, r: { out: 80, dy: 125, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  pointKnob: { l: hang, r: { out: 40, dy: 155, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  bow: { l: hang, r: hang, ...legs, tilt: -20, drop: 10, headTilt: -24 },
  shakeL: { l: hang, r: { out: 104, dy: -14, bend: 4 }, ...legs, tilt: 4, drop: 0, headTilt: -14 },
  shakeR: { l: hang, r: { out: 104, dy: -14, bend: 4 }, ...legs, tilt: 4, drop: 0, headTilt: 14 },
  placeCard: { l: hang, r: { out: 70, dy: 45, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 8 },
  shakeHead: { l: hang, r: hang, ...legs, tilt: 4, drop: 0, headTilt: -14 },
  rubEyes: { l: hang, r: { out: 0, dy: 0, bend: 24, at: "face" }, ...legs, tilt: 0, drop: 0, headTilt: 6 },
  // v8 fix: both hands reach forward in facing direction onto the steering wheel (never backward!)
  drive: {
    l: { out: -68, dy: 22, bend: 14 }, r: { out: 82, dy: 12, bend: 14 },
    ...sitLegs, tilt: 4, drop: 58, headTilt: 0,
  },
  nod: { l: hang, r: hang, ...legs, tilt: -8, drop: 0, headTilt: -26 },
  patShoulder: { l: hang, r: { out: 110, dy: 55, bend: 8 }, ...legs, tilt: 6, drop: 0, headTilt: 6 },
  leanBack: {
    l: { out: 10, dy: 72, bend: 14 }, r: { out: 10, dy: 72, bend: 14 },
    ...sitLegs, tilt: 14, drop: 58, headTilt: 12,
  },
  lookL: { l: hang, r: hang, ...legs, tilt: 0, drop: 0, headTilt: -14 },
  lookR: { l: hang, r: hang, ...legs, tilt: 0, drop: 0, headTilt: 14 },

  // ==================== v8 Masterpiece Expressive Action Library (30 fluid poses) ====================
  read: {
    l: { out: -12, dy: 46, bend: 24 }, r: { out: 34, dy: 44, bend: 24 },
    ...legs, tilt: 5, drop: 0, headTilt: 14,
  },
  phoneLook: {
    l: { out: -14, dy: 40, bend: 26 }, r: { out: 28, dy: 38, bend: 26 },
    ...legs, tilt: 6, drop: 0, headTilt: 16,
  },
  eat: {
    l: { out: -10, dy: 54, bend: 22 }, r: { out: 0, dy: 0, bend: 24, at: "chin" },
    ...legs, tilt: 4, drop: 0, headTilt: 6,
  },
  drink: {
    l: hang, r: { out: 0, dy: 0, bend: 24, at: "chin" },
    ...legs, tilt: -5, drop: 0, headTilt: -12,
  },
  cook: {
    l: { out: -16, dy: 48, bend: 22 }, r: { out: 58, dy: 34, bend: 20 },
    ...legs, tilt: 6, drop: 0, headTilt: 8,
  },
  write: {
    l: { out: -14, dy: 56, bend: 22 }, r: { out: 48, dy: 52, bend: 18 },
    ...legs, tilt: 10, drop: 4, headTilt: 16,
  },
  sweep: {
    l: { out: -18, dy: 56, bend: 18 }, r: { out: 42, dy: 72, bend: 18 },
    ll: { out: 8, dx: -10, lift: 0, bend: 0 }, rl: { out: 8, dx: 12, lift: 0, bend: 0 },
    tilt: 8, drop: 4, headTilt: 8,
  },
  photo: {
    l: { out: 0, dy: 0, bend: 24, at: "face" }, r: { out: 0, dy: 0, bend: 24, at: "face" },
    ...legs, tilt: 4, drop: 0, headTilt: 2,
  },
  checkWatch: {
    l: { out: -12, dy: 28, bend: 28 }, r: hang,
    ...legs, tilt: 4, drop: 0, headTilt: 14,
  },
  countMoney: {
    l: { out: -16, dy: 42, bend: 26 }, r: { out: 14, dy: 40, bend: 26 },
    ...legs, tilt: 5, drop: 0, headTilt: 10,
  },
  cheer: {
    l: { out: 46, dy: -94, bend: 18 }, r: { out: 46, dy: -94, bend: 18 },
    ll: { out: 14, lift: 14, bend: 8 }, rl: { out: 14, lift: 14, bend: 8 },
    tilt: -2, drop: -12, headTilt: -8,
  },
  clap: {
    l: { out: -28, dy: 26, bend: 28 }, r: { out: -28, dy: 26, bend: 28 },
    ...legs, tilt: 2, drop: 0, headTilt: -4,
  },
  cry: {
    l: { out: 0, dy: 0, bend: 24, at: "face" }, r: { out: 0, dy: 0, bend: 24, at: "face" },
    ll: { out: 8, lift: 0, bend: 8 }, rl: { out: 8, lift: 0, bend: 8 },
    tilt: 10, drop: 14, headTilt: 14,
  },
  laughBelly: {
    l: { out: -34, dy: 64, bend: 22 }, r: { out: -34, dy: 64, bend: 22 },
    ll: { out: 10, lift: 0, bend: 6 }, rl: { out: 10, lift: 0, bend: 6 },
    tilt: -14, drop: 6, headTilt: -16,
  },
  pray: {
    l: { out: -34, dy: 16, bend: 26 }, r: { out: -34, dy: 16, bend: 26 },
    ...legs, tilt: 8, drop: 6, headTilt: 14,
  },
  shockJump: {
    l: { out: 62, dy: -66, bend: 18 }, r: { out: 62, dy: -66, bend: 18 },
    ll: { out: 28, lift: 32, bend: 14 }, rl: { out: 28, lift: 32, bend: 14 },
    tilt: -8, drop: -28, headTilt: -8,
  },
  whisper: {
    l: hang, r: { out: 0, dy: 0, bend: 24, at: "chin" },
    ...legs, tilt: 14, drop: 4, headTilt: 6,
  },
  salute: {
    l: { out: 8, dy: 94, bend: 8 }, r: { out: 0, dy: 0, bend: 30, at: "ear" },
    ...legs, tilt: -2, drop: 0, headTilt: -2,
  },
  meditate: {
    l: { out: 40, dy: 56, bend: 20 }, r: { out: 40, dy: 56, bend: 20 },
    ll: { out: 26, lift: 22, bend: 26 }, rl: { out: 26, lift: 22, bend: 26 },
    tilt: 0, drop: 54, headTilt: 0,
  },
  collapse: {
    l: { out: 22, dy: 82, bend: 16 }, r: { out: 22, dy: 82, bend: 16 },
    ll: { out: 12, lift: 0, bend: 24 }, rl: { out: 12, lift: 0, bend: 24 },
    tilt: 18, drop: 66, headTilt: 24,
  },
  sneak: {
    l: { out: 18, dy: 44, bend: 28 }, r: { out: 34, dy: 38, bend: 28 },
    ll: { out: 14, dx: -12, lift: 8, bend: 18 }, rl: { out: 14, dx: 16, lift: 0, bend: 18 },
    tilt: 16, drop: 26, headTilt: -8,
  },
  punch: {
    l: { out: -12, dy: 34, bend: 28 }, r: { out: 112, dy: -8, bend: 4 },
    ll: { out: 10, dx: -24, lift: 0, bend: 8 }, rl: { out: 10, dx: 26, lift: 0, bend: 12 },
    tilt: 16, drop: 8, headTilt: -4,
  },
  kick: {
    l: { out: 32, dy: 24, bend: 24 }, r: { out: 46, dy: -22, bend: 20 },
    ll: { out: 6, dx: -10, lift: 0, bend: 4 }, rl: { out: 58, dx: 54, lift: 72, bend: 6 },
    tilt: -14, drop: 0, headTilt: 6,
  },
  dodge: {
    l: { out: 44, dy: 12, bend: 22 }, r: { out: 48, dy: -26, bend: 20 },
    ll: { out: 12, dx: -18, lift: 0, bend: 12 }, rl: { out: 12, dx: 16, lift: 0, bend: 10 },
    tilt: -24, drop: 14, headTilt: -10,
  },
  hero: {
    l: { out: 18, dy: 58, bend: 44 }, r: { out: 18, dy: 58, bend: 44 },
    ll: { out: 16, lift: 0, bend: 0 }, rl: { out: 16, lift: 0, bend: 0 },
    tilt: -6, drop: 0, headTilt: -8,
  },
  dance: {
    l: { out: 54, dy: -42, bend: 24 }, r: { out: 54, dy: 14, bend: 24 },
    ll: { out: 14, lift: 6, bend: 10 }, rl: { out: 14, lift: 0, bend: 6 },
    tilt: 6, drop: 6, headTilt: -6,
  },
  pointUp: {
    l: hang, r: { out: 28, dy: -116, bend: 8 },
    ...legs, tilt: -3, drop: 0, headTilt: -6,
  },
  accuse: {
    l: { out: 14, dy: 66, bend: 22 }, r: { out: 118, dy: -18, bend: 4 },
    ll: { out: 8, dx: -22, lift: 0, bend: 6 }, rl: { out: 10, dx: 24, lift: 0, bend: 10 },
    tilt: 16, drop: 8, headTilt: -4,
  },
  rideBike: {
    l: { out: 56, dy: 14, bend: 16 }, r: { out: 76, dy: 14, bend: 16 },
    ...sitLegs, tilt: 16, drop: 44, headTilt: -6,
  },
  holdUmbrella: {
    l: hang, r: { out: 42, dy: -62, bend: 20 },
    ...legs, tilt: 0, drop: 0, headTilt: 0,
  },

  // ==================== v10 Multi-Genre Mastery Action Library (+20 poses -> 99 total!) ====================
  shiver: {
    l: { out: -44, dy: 44, bend: 24 }, r: { out: -44, dy: 50, bend: 24 },
    ll: { out: 6, lift: 0, bend: 10 }, rl: { out: 6, lift: 0, bend: 10 },
    tilt: 6, drop: 14, headTilt: 10,
  },
  peek: {
    l: { out: 8, dy: 78, bend: 18 }, r: { out: 46, dy: 38, bend: 24 },
    ll: { out: 6, dx: -12, lift: 0, bend: 8 }, rl: { out: 8, dx: 14, lift: 0, bend: 12 },
    tilt: 18, drop: 12, headTilt: -6,
  },
  flashlight: {
    l: { out: 10, dy: 76, bend: 18 }, r: { out: 98, dy: -6, bend: 10 },
    ll: { out: 6, dx: -10, lift: 0, bend: 6 }, rl: { out: 8, dx: 12, lift: 0, bend: 8 },
    tilt: 6, drop: 4, headTilt: -2,
  },
  freeze: {
    l: { out: 48, dy: -22, bend: 26 }, r: { out: 48, dy: -22, bend: 26 },
    ll: { out: 12, lift: 0, bend: 10 }, rl: { out: 12, lift: 0, bend: 10 },
    tilt: -8, drop: 8, headTilt: -4,
  },
  crawl: {
    l: { out: 40, dy: 64, bend: 22 }, r: { out: 68, dy: 56, bend: 20 },
    ll: { out: 18, dx: -24, lift: 6, bend: 26 }, rl: { out: 18, dx: 20, lift: 0, bend: 26 },
    tilt: 28, drop: 64, headTilt: -18,
  },
  backAway: {
    l: { out: 46, dy: 6, bend: 22 }, r: { out: 76, dy: -10, bend: 16 },
    ll: { out: 10, dx: -20, lift: 8, bend: 12 }, rl: { out: 12, dx: 18, lift: 0, bend: 10 },
    tilt: -18, drop: 12, headTilt: -6,
  },
  inspect: {
    l: { out: 12, dy: 72, bend: 22 }, r: { out: 74, dy: 10, bend: 20 },
    ll: { out: 6, dx: -10, lift: 0, bend: 6 }, rl: { out: 8, dx: 14, lift: 0, bend: 10 },
    tilt: 16, drop: 10, headTilt: 10,
  },
  openDoor: {
    l: hang, r: { out: 92, dy: 16, bend: 14 },
    ll: { out: 6, dx: -10, lift: 0, bend: 4 }, rl: { out: 6, dx: 14, lift: 0, bend: 6 },
    tilt: 8, drop: 0, headTilt: 2,
  },
  unlock: {
    l: { out: -12, dy: 56, bend: 24 }, r: { out: 72, dy: 28, bend: 20 },
    ll: { out: 8, dx: -10, lift: 0, bend: 12 }, rl: { out: 8, dx: 14, lift: 0, bend: 14 },
    tilt: 14, drop: 20, headTilt: 12,
  },
  takeNotes: {
    l: { out: -14, dy: 46, bend: 24 }, r: { out: 28, dy: 42, bend: 22 },
    ...legs, tilt: 5, drop: 0, headTilt: 14,
  },
  jawDrop: {
    l: { out: 48, dy: -24, bend: 28 }, r: { out: 48, dy: -24, bend: 28 },
    ll: { out: 12, lift: 0, bend: 6 }, rl: { out: 12, lift: 0, bend: 6 },
    tilt: -8, drop: 4, headTilt: -6,
  },
  slapForehead: {
    l: { out: 14, dy: 78, bend: 20 }, r: { out: 34, dy: -66, bend: 30 },
    ...legs, tilt: -5, drop: 0, headTilt: -8,
  },
  beg: {
    l: { out: -32, dy: 10, bend: 26 }, r: { out: -32, dy: 10, bend: 26 },
    ll: { out: 14, lift: 0, bend: 24 }, rl: { out: 14, lift: 0, bend: 24 },
    tilt: 12, drop: 52, headTilt: -12,
  },
  flex: {
    l: { out: 48, dy: -46, bend: 34 }, r: { out: 48, dy: -46, bend: 34 },
    ll: { out: 16, lift: 0, bend: 0 }, rl: { out: 16, lift: 0, bend: 0 },
    tilt: -6, drop: 0, headTilt: -6,
  },
  selfie: {
    l: { out: 24, dy: 50, bend: 34 }, r: { out: 66, dy: -88, bend: 12 },
    ...legs, tilt: -4, drop: 0, headTilt: 10,
  },
  castSpell: {
    l: { out: 62, dy: -36, bend: 20 }, r: { out: 98, dy: -26, bend: 14 },
    ll: { out: 12, dx: -18, lift: 0, bend: 8 }, rl: { out: 12, dx: 20, lift: 0, bend: 12 },
    tilt: 10, drop: 8, headTilt: -6,
  },
  levitate: {
    l: { out: 58, dy: -26, bend: 18 }, r: { out: 58, dy: -26, bend: 18 },
    ll: { out: 14, lift: 32, bend: 14 }, rl: { out: 18, lift: 22, bend: 10 },
    tilt: -6, drop: -34, headTilt: -10,
  },
  swordSlash: {
    l: { out: 34, dy: 28, bend: 22 }, r: { out: 108, dy: -44, bend: 8 },
    ll: { out: 12, dx: -24, lift: 0, bend: 10 }, rl: { out: 14, dx: 28, lift: 0, bend: 14 },
    tilt: 18, drop: 12, headTilt: -6,
  },
  shieldBlock: {
    l: { out: 16, dy: 64, bend: 24 }, r: { out: 64, dy: 6, bend: 28 },
    ll: { out: 12, dx: -22, lift: 0, bend: 14 }, rl: { out: 14, dx: 20, lift: 0, bend: 16 },
    tilt: -10, drop: 18, headTilt: 4,
  },
  summon: {
    l: { out: 30, dy: 44, bend: 24 }, r: { out: 32, dy: -112, bend: 10 },
    ll: { out: 14, lift: 0, bend: 4 }, rl: { out: 14, lift: 0, bend: 4 },
    tilt: -8, drop: 0, headTilt: -14,
  },
  // ==================== v11 What-If / Giáo Sư Bút Action Pack (+12 poses -> 111 total!) ====================
  handSign: {
    l: { out: 38, dy: 24, bend: 20 }, r: { out: 64, dy: 16, bend: 20 },
    ...legs, tilt: 2, drop: 0, headTilt: 0,
  },
  blushShy: {
    l: { out: -34, dy: 50, bend: 24 }, r: { out: -34, dy: 50, bend: 24 },
    ll: { out: 4, lift: 0, bend: 6 }, rl: { out: 4, lift: 0, bend: 6 },
    tilt: -4, drop: 4, headTilt: 10,
  },
  checkPocket: {
    l: { out: -12, dy: 74, bend: 22 }, r: { out: 34, dy: 68, bend: 22 },
    ...legs, tilt: 14, drop: 8, headTilt: 22,
  },
  hugSelf: {
    l: { out: -48, dy: 44, bend: 26 }, r: { out: -48, dy: 52, bend: 26 },
    ll: { out: 6, lift: 0, bend: 12 }, rl: { out: 6, lift: 0, bend: 12 },
    tilt: 6, drop: 14, headTilt: 12,
  },
  barricade: {
    l: { out: 92, dy: -10, bend: 14 }, r: { out: 104, dy: 10, bend: 14 },
    ll: { out: 14, dx: -26, lift: 0, bend: 14 }, rl: { out: 14, dx: 24, lift: 0, bend: 18 },
    tilt: 22, drop: 14, headTilt: -6,
  },
  radioTalk: {
    l: { out: 10, dy: 78, bend: 16 }, r: { out: 0, dy: 0, bend: 28, at: "chin" },
    ...legs, tilt: 6, drop: 2, headTilt: 4,
  },
  buildFire: {
    l: { out: 42, dy: 72, bend: 24 }, r: { out: 58, dy: 70, bend: 24 },
    ll: { out: 16, dx: -16, lift: 0, bend: 26 }, rl: { out: 16, dx: 18, lift: 0, bend: 26 },
    tilt: 24, drop: 54, headTilt: 16,
  },
  pointBrain: {
    l: { out: 14, dy: 72, bend: 22 }, r: { out: 0, dy: 0, bend: 28, at: "ear" },
    ...legs, tilt: -4, drop: 0, headTilt: -6,
  },
  chinSmug: {
    l: { out: 12, dy: 78, bend: 18 }, r: { out: 0, dy: 0, bend: 24, at: "chin" },
    ...legs, tilt: -5, drop: 0, headTilt: -8,
  },
  reachGlass: {
    l: { out: 12, dy: 76, bend: 18 }, r: { out: 92, dy: -26, bend: 16 },
    ...legs, tilt: 10, drop: 4, headTilt: -2,
  },
  protect: {
    l: { out: 72, dy: 20, bend: 14 }, r: { out: 104, dy: -8, bend: 10 },
    ll: { out: 14, dx: -22, lift: 0, bend: 10 }, rl: { out: 16, dx: 26, lift: 0, bend: 12 },
    tilt: 12, drop: 10, headTilt: -4,
  },
  dropMoney: {
    l: { out: 78, dy: -32, bend: 18 }, r: { out: 82, dy: -36, bend: 18 },
    ll: { out: 12, lift: 0, bend: 8 }, rl: { out: 12, lift: 0, bend: 8 },
    tilt: -8, drop: 4, headTilt: -10,
  },
  // ==================== v14 Ricks-Style Physical Action Pack (+8 poses -> 119 total!) ====================
  floatZeroG: {
    l: { out: 64, dy: -16, bend: 24 }, r: { out: 70, dy: -24, bend: 22 },
    ll: { out: 14, dx: -16, lift: 36, bend: 26 }, rl: { out: 18, dx: 20, lift: 24, bend: 22 },
    tilt: -18, drop: -26, headTilt: -8,
  },
  swim: {
    l: { out: 76, dy: -22, bend: 18 }, r: { out: 98, dy: -10, bend: 14 },
    ll: { out: 12, dx: -26, lift: 28, bend: 18 }, rl: { out: 14, dx: 22, lift: 14, bend: 16 },
    tilt: 28, drop: 18, headTilt: -18,
  },
  climb: {
    l: { out: 34, dy: -94, bend: 20 }, r: { out: 48, dy: -56, bend: 22 },
    ll: { out: 12, dx: -12, lift: 34, bend: 26 }, rl: { out: 12, dx: 14, lift: 8, bend: 18 },
    tilt: 12, drop: 6, headTilt: -16,
  },
  dig: {
    l: { out: 46, dy: 44, bend: 20 }, r: { out: 76, dy: 66, bend: 16 },
    ll: { out: 12, dx: -22, lift: 0, bend: 14 }, rl: { out: 14, dx: 24, lift: 0, bend: 18 },
    tilt: 24, drop: 18, headTilt: 16,
  },
  chop: {
    l: { out: 44, dy: -54, bend: 18 }, r: { out: 62, dy: -72, bend: 14 },
    ll: { out: 14, dx: -24, lift: 0, bend: 10 }, rl: { out: 14, dx: 26, lift: 0, bend: 14 },
    tilt: -10, drop: 8, headTilt: -6,
  },
  flySuper: {
    l: { out: 54, dy: 16, bend: 16 }, r: { out: 102, dy: -58, bend: 8 },
    ll: { out: 10, dx: -28, lift: 32, bend: 10 }, rl: { out: 12, dx: -14, lift: 22, bend: 12 },
    tilt: 32, drop: -24, headTilt: -22,
  },
  treadWater: {
    l: { out: 68, dy: 14, bend: 20 }, r: { out: 72, dy: 6, bend: 20 },
    ll: { out: 14, dx: -16, lift: 24, bend: 22 }, rl: { out: 16, dx: 18, lift: 12, bend: 20 },
    tilt: 6, drop: 16, headTilt: -10,
  },
  pressButton: {
    l: { out: 16, dy: 68, bend: 20 }, r: { out: 104, dy: 6, bend: 10 },
    ll: { out: 10, dx: -18, lift: 0, bend: 10 }, rl: { out: 12, dx: 22, lift: 0, bend: 14 },
    tilt: 18, drop: 10, headTilt: 4,
  },
  // ==================== v15 Contact-Accurate Causal Interaction Poses (+5 -> 124 total!) ====================
  crouchPick: {
    l: { out: 22, dy: 54, bend: 26 }, r: { out: 54, dy: 118, bend: 14 },
    ll: { out: 16, dx: -16, lift: 0, bend: 38 }, rl: { out: 18, dx: 20, lift: 0, bend: 40 },
    tilt: 13, drop: 44, headTilt: -5,
  },
  throwArm: {
    l: { out: -18, dy: 28, bend: 24 }, r: { out: 112, dy: -26, bend: 8 },
    ll: { out: 12, dx: -24, lift: 0, bend: 10 }, rl: { out: 14, dx: 26, lift: 0, bend: 14 },
    tilt: 20, drop: 8, headTilt: -6,
  },
  grabCollar: {
    l: { out: 28, dy: 28, bend: 18 }, r: { out: 108, dy: 4, bend: 8 },
    ll: { out: 12, dx: -20, lift: 0, bend: 10 }, rl: { out: 14, dx: 22, lift: 0, bend: 12 },
    tilt: 14, drop: 6, headTilt: -4,
  },
  holdEyeLevel: {
    l: { out: 10, dy: 82, bend: 12 }, r: { out: 82, dy: -46, bend: 16 },
    ll: { out: 8, lift: 0, bend: 2 }, rl: { out: 8, lift: 0, bend: 2 },
    tilt: 2, drop: 0, headTilt: -4,
  },
  holdHandle: {
    l: { out: 14, dy: 72, bend: 16 }, r: { out: 94, dy: 6, bend: 12 },
    ll: { out: 10, dx: -12, lift: 0, bend: 8 }, rl: { out: 12, dx: 14, lift: 0, bend: 10 },
    tilt: 8, drop: 4, headTilt: 0,
  },
  // ==================== v16 Visual Storytelling, Cutaway & Expressive Action Poses (+5 -> 129 total!) ====================
  sprintRace: {
    l: { out: -34, dy: 28, bend: 32 }, r: { out: 76, dy: 12, bend: 34 },
    ll: { out: 16, dx: -26, lift: 18, bend: 24 }, rl: { out: 18, dx: 30, lift: 10, bend: 22 },
    tilt: 26, drop: 12, headTilt: -10,
  },
  brawlFight: {
    l: { out: 34, dy: -8, bend: 32 }, r: { out: 104, dy: -4, bend: 14 },
    ll: { out: 14, dx: -22, lift: 0, bend: 14 }, rl: { out: 16, dx: 26, lift: 0, bend: 16 },
    tilt: 16, drop: 14, headTilt: -6,
  },
  handOver: {
    l: { out: 14, dy: 66, bend: 18 }, r: { out: 102, dy: 12, bend: 10 },
    ll: { out: 8, dx: -8, lift: 0, bend: 6 }, rl: { out: 10, dx: 14, lift: 0, bend: 8 },
    tilt: 10, drop: 2, headTilt: 2,
  },
  receiveItem: {
    l: { out: 46, dy: 24, bend: 18 }, r: { out: 86, dy: 18, bend: 14 },
    ll: { out: 8, dx: -6, lift: 0, bend: 6 }, rl: { out: 10, dx: 12, lift: 0, bend: 8 },
    tilt: 8, drop: 4, headTilt: 4,
  },
  examineFloor: {
    l: { out: 24, dy: 52, bend: 26 }, r: { out: 66, dy: 102, bend: 16 },
    ll: { out: 16, dx: -18, lift: 0, bend: 36 }, rl: { out: 18, dx: 22, lift: 0, bend: 38 },
    tilt: 14, drop: 40, headTilt: -4,
  },
};

/** Poses that inherently seat the character on a bench, chair, or driver's seat. */
export const SEATED_POSES = new Set<Pose>(["sit", "sitLow", "drive", "leanBack"]);

/** Poses that explicitly require leaving a seated posture (standing up, running, leaping, lying down). */
export const STANDING_BREAK_POSES = new Set<Pose>([
  "stand", "walk", "run", "sprintRace", "brawlFight", "shockJump", "kick", "punch", "fall", "collapse",
  "lie", "liePull", "hero", "dance", "sneak", "dodge", "crawl", "backAway",
  "levitate", "swordSlash", "beg", "rideBike", "meditate",
  "floatZeroG", "swim", "climb", "dig", "chop", "flySuper", "treadWater", "examineFloor",
]);

/** Poses that always break even an explicit `seated: true` lock because they represent full locomotion or airborne/prone motion. */
export const LOCOMOTION_BREAK_POSES = new Set<Pose>([
  "walk", "run", "sprintRace", "brawlFight", "fall", "collapse", "lie", "liePull", "shockJump", "kick", "crawl", "levitate", "rideBike",
  "floatZeroG", "swim", "climb", "flySuper", "treadWater",
]);

/** Resolve a PoseDef while preserving seated legs & seat height when the character is locked seated. */
export const poseDefFor = (pose: Pose, seated = false, seatedDrop = 58): PoseDef => {
  const base = POSE_DEFS[pose] ?? POSE_DEFS.stand;
  if (!seated || LOCOMOTION_BREAK_POSES.has(pose)) return base;
  return {
    ...base,
    ll: sitLegs.ll,
    rl: sitLegs.rl,
    drop: Math.max(base.drop, seatedDrop),
  };
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpArm = (a: ArmT, b: ArmT, t: number): ArmT => ({
  out: lerp(a.out, b.out, t), dy: lerp(a.dy, b.dy, t), bend: lerp(a.bend, b.bend, t), at: t < 0.5 ? a.at : b.at,
});
const lerpLeg = (a: LegT, b: LegT, t: number): LegT => ({
  out: lerp(a.out, b.out, t), dx: lerp(a.dx ?? 0, b.dx ?? 0, t), lift: lerp(a.lift, b.lift, t), bend: lerp(a.bend, b.bend, t),
});
export const lerpPose = (a: PoseDef, b: PoseDef, t: number): PoseDef => ({
  l: lerpArm(a.l, b.l, t), r: lerpArm(a.r, b.r, t), ll: lerpLeg(a.ll, b.ll, t), rl: lerpLeg(a.rl, b.rl, t),
  tilt: lerp(a.tilt, b.tilt, t), drop: lerp(a.drop, b.drop, t), headTilt: lerp(a.headTilt, b.headTilt, t),
});
