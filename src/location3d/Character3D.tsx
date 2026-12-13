// v18 Alive Illustrated Stylized 3D Characters with High-DPI 2D Expressive Faces.
// Eliminates stiff plastic-figurine motion via:
// - Warm illustrated matte-clay / gouache shading (zero gray indoor faces or PVC shine)
// - 2-segment organic C/S-curve spine & grounded bracing feet (never tilts like a rigid chess piece)
// - Curved Bezier organic limbs + expressive posed hands (splay / point / grip / relaxed)
// - Layered sculpted hair & 2-joint floppy creature ears with spring follow-through
// - Disney 12-principles elastic overshoot, anticipation, squash-and-stretch, and real Vietnamese vowel lip-sync
import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BUILD } from "../character/build";
import type { Expression } from "../character/faces";
import { lerpPose, poseDefFor, type Pose } from "../character/poses";
import type { Character as CharDef } from "../schema";
import { clamp, easeOutBack, hashStr, mix, shade } from "../theme";
import { NOINK } from "./ink";
import { clayMat } from "./shade";
import type { V3 } from "./stage";

const INK_COL = "#261822";
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------ Shared procedural sculpted geometries (allocated once)
function makeLathe(pts: [number, number][], segs = 24): THREE.LatheGeometry {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  g.computeVertexNormals();
  return g;
}

// Tapered soft organic teardrop tuft for sculpted hair locks (zero sharp geometric cones!)
const HAIR_LOCK_GEO = makeLathe([
  [0.0, 0.0],
  [0.056, 0.02],
  [0.072, 0.06],
  [0.060, 0.12],
  [0.036, 0.18],
  [0.012, 0.22],
  [0.0, 0.24],
], 14);

const GEO = {
  // Soft slightly pear-cheeked stylized head (fuller cheeks, gentle chin — NOT a robotic sphere!)
  head: makeLathe([
    [0.0, -0.255],
    [0.105, -0.242],
    [0.205, -0.195],
    [0.274, -0.105],
    [0.284, -0.015],
    [0.268, 0.095],
    [0.225, 0.195],
    [0.135, 0.258],
    [0.0, 0.278],
  ], 26),
  ear: new THREE.SphereGeometry(0.048, 12, 10),
  nose: new THREE.SphereGeometry(0.025, 12, 10),
  // High-DPI curved front face plate hugging cheeks & brow seamlessly
  faceShell: new THREE.SphereGeometry(0.289, 26, 20, Math.PI / 2 - 0.86, 1.72, Math.PI * 0.25, Math.PI * 0.50),
  // 2-segment articulated cozy torso: lower hip/hem + upper chest (enables true organic C/S spine bend!)
  lowerTorso: makeLathe([
    [0.0, 0.0],
    [0.205, 0.012],
    [0.228, 0.065],
    [0.214, 0.165],
    [0.192, 0.255],
    [0.0, 0.27],
  ], 22),
  upperTorso: makeLathe([
    [0.0, 0.0],
    [0.192, 0.01],
    [0.195, 0.10],
    [0.178, 0.21],
    [0.148, 0.285],
    [0.095, 0.315],
    [0.0, 0.32],
  ], 22),
  pelvis: new THREE.SphereGeometry(0.168, 16, 12),
  neck: new THREE.CylinderGeometry(0.064, 0.078, 0.095, 14),
  collarRing: new THREE.TorusGeometry(0.118, 0.036, 10, 22),
  hoodBack: new THREE.SphereGeometry(0.145, 14, 12),
  pocket: new THREE.SphereGeometry(0.118, 14, 10),
  drawstring: new THREE.CapsuleGeometry(0.011, 0.115, 4, 8),
  button: new THREE.SphereGeometry(0.018, 8, 8),
  // Smooth organic limb segment (capsule-like softly rounded cylinder) + rolled sleeve/trouser cuff
  limbSeg: new THREE.CylinderGeometry(0.96, 0.90, 1, 12),
  joint: new THREE.SphereGeometry(1, 12, 10),
  cuff: new THREE.TorusGeometry(1, 0.28, 8, 16),
  // Sculpted expressive hand pieces (palm + thumb + articulated fingers)
  handPalm: new THREE.SphereGeometry(0.052, 14, 10),
  finger: new THREE.CapsuleGeometry(0.0155, 0.036, 5, 8),
  thumb: new THREE.CapsuleGeometry(0.0165, 0.028, 5, 8),
  // Chunky stylized sneaker with rounded toe
  shoeUpper: new THREE.SphereGeometry(0.078, 14, 10),
  shoeSole: new THREE.CylinderGeometry(0.083, 0.088, 0.032, 16),
  // Layered sculpted hair building blocks
  hairCap: new THREE.SphereGeometry(0.296, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.40),
  hairBack: new THREE.SphereGeometry(0.295, 22, 16, Math.PI * 0.88, Math.PI * 1.24, Math.PI * 0.14, Math.PI * 0.65),
  hairLock: HAIR_LOCK_GEO,
  hairTuft: new THREE.SphereGeometry(0.086, 14, 12),
  hairCurtain: new THREE.CapsuleGeometry(0.068, 0.165, 8, 12),
  hairClip: new THREE.BoxGeometry(0.068, 0.024, 0.022),
  // Glasses & hats
  lensRing: new THREE.TorusGeometry(0.065, 0.0105, 8, 22),
  lensDisc: new THREE.CircleGeometry(0.061, 20),
  bridge: new THREE.CylinderGeometry(0.0075, 0.0075, 0.052, 8),
  capBrim: new THREE.CylinderGeometry(0.24, 0.24, 0.025, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
  beanie: new THREE.SphereGeometry(0.302, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.40),
  pom: new THREE.SphereGeometry(0.062, 12, 10),
  // Creature archetype (NÚT — squishy tactile mochi-pear companion with 2-joint floppy ears!)
  creatureBody: makeLathe([
    [0.0, 0.0],
    [0.145, 0.015],
    [0.238, 0.10],
    [0.254, 0.225],
    [0.232, 0.365],
    [0.198, 0.485],
    [0.132, 0.562],
    [0.0, 0.592],
  ], 26),
  creatureBelly: new THREE.SphereGeometry(0.172, 18, 14),
  creatureCheek: new THREE.SphereGeometry(0.068, 12, 10),
  creatureFaceShell: new THREE.SphereGeometry(0.228, 24, 16, Math.PI / 2 - 0.88, 1.76, Math.PI * 0.24, Math.PI * 0.46),
  creatureEarBase: new THREE.CapsuleGeometry(0.058, 0.085, 8, 12),
  creatureEarTip: new THREE.CapsuleGeometry(0.052, 0.082, 8, 12),
  creatureEarInner: new THREE.CapsuleGeometry(0.032, 0.065, 6, 10),
  creaturePaw: new THREE.CapsuleGeometry(0.045, 0.075, 8, 10),
  creatureFoot: new THREE.SphereGeometry(0.066, 14, 10),
  creatureTail: new THREE.SphereGeometry(0.058, 12, 10),
  bell: new THREE.SphereGeometry(0.036, 12, 10),
  // Clean 2D comic speed arc accent
  smearArc: new THREE.RingGeometry(0.15, 0.215, 20, 1, 0, Math.PI * 0.78),
};

// ------------------------------------------------ High-DPI Illustrated 2D Face Engine (512x384 — crisp at 1080p!)
const FACE_W = 512;
const FACE_H = 384;

type FaceSurface = {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  lastKey: string;
};

const FACE_CACHE = new Map<string, FaceSurface>();

/** Map active Vietnamese spoken word & sub-word phase into expressive mouth viseme (0..4). */
function wordToViseme(word: string | undefined, t: number, seed: number): number {
  if (!word) return 0;
  const w = word.toLowerCase();
  const pulse = (Math.floor(t * 13.5 + seed * 7) % 3);
  if (pulse === 2) return 4; // brief syllable closure for natural crisp speech rhythm
  if (/[oôơuư]/.test(w)) return 2; // rounded 'O/U'
  if (/[aăâ]/.test(w)) return 1;   // wide open 'A'
  if (/[eêiy]/.test(w)) return 3;  // bright smiling 'E/I'
  return 1;
}

function paintFaceCanvas(
  g: CanvasRenderingContext2D,
  expression: Expression,
  blinkAmt: number, // 0 = open, 0.5 = half-blink squint, 1 = closed
  viseme: number,   // 0 = expression default, 1..4 = real Vietnamese lip-sync shapes
  lookX: number,    // -1..1 horizontal eye gaze shift
  lookY: number,    // -1..1 vertical gaze shift
  species: "human" | "creature",
  irisHex: string,
  lashes: boolean,
  mustache: boolean,
  beard: boolean,
  animTick: number, // quantized animation phase (0..7) for lively sweat drops & shock sparks!
) {
  g.clearRect(0, 0, FACE_W, FACE_H);
  const cx = FACE_W / 2 + lookX * 22;
  const isCreature = species === "creature";
  const eyeSep = isCreature ? 90 : 74;
  const ey = isCreature ? 174 : 168;
  const my = isCreature ? 250 : 254;
  const L = cx - eyeSep;
  const R = cx + eyeSep;

  g.lineCap = "round";
  g.lineJoin = "round";

  // 1) Soft painted radial rosy cheek blush (hand-illustrated warmth, never flat ovals!)
  const blushAlpha =
    expression === "blush" || expression === "love" || expression === "puppyEyes"
      ? 0.56
      : expression === "happy" || expression === "laugh" || expression === "grin"
        ? 0.42
        : expression === "furious" || expression === "angry"
          ? 0.44
          : 0.28;
  const isCold = expression === "scared" || expression === "terrified" || expression === "frozenCold";
  for (const bx of [L - 22, R + 22]) {
    const by = ey + 52;
    const grad = g.createRadialGradient(bx, by, 4, bx, by, 38);
    grad.addColorStop(0, isCold ? `rgba(116, 156, 224, ${blushAlpha})` : `rgba(244, 118, 96, ${blushAlpha})`);
    grad.addColorStop(1, "rgba(244, 118, 96, 0)");
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(bx, by, 38, 24, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Subtle cute painterly blush tick lines on happy/blush
  if (expression === "happy" || expression === "blush" || expression === "laugh") {
    g.strokeStyle = "rgba(226, 94, 78, 0.45)";
    g.lineWidth = 4.5;
    for (const bx of [L - 26, R + 26]) {
      for (const ox of [-9, 2, 13]) {
        g.beginPath();
        g.moveTo(bx + ox, ey + 56);
        g.lineTo(bx + ox + 4, ey + 45);
        g.stroke();
      }
    }
  }

  // Expressive illustrated eye renderer
  const drawEye = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    opts?: { pupilScale?: number; px?: number; py?: number; topLid?: number; botLid?: number; sclera?: boolean; glossy?: boolean },
  ) => {
    const sclera = opts?.sclera ?? !isCreature;
    const ps = opts?.pupilScale ?? 1;
    const px = opts?.px ?? lookX * 9;
    const py = opts?.py ?? lookY * 6;
    // Blink squash compresses vertical height smoothly!
    const effRy = Math.max(4, ry * (1 - blinkAmt * 0.88));

    g.save();
    if (sclera) {
      // Soft off-white sclera with delicate upper-lid tint gradient (Pixar/anime richness!)
      g.save();
      g.beginPath();
      g.ellipse(x, y, rx, effRy, 0, 0, Math.PI * 2);
      const scGrad = g.createLinearGradient(x, y - effRy, x, y + effRy);
      scGrad.addColorStop(0, "#ede5dc");
      scGrad.addColorStop(0.28, "#fffdf8");
      scGrad.addColorStop(1, "#fffaf2");
      g.fillStyle = scGrad;
      g.fill();
      g.clip();

      // Multi-tone colored iris + deep warm pupil
      const irx = rx * 0.62 * ps;
      const iry = effRy * 0.68 * ps;
      const ix = x + px;
      const iy = y + py;
      const irisGrad = g.createRadialGradient(ix, iy + iry * 0.22, irx * 0.15, ix, iy, Math.max(irx, iry));
      irisGrad.addColorStop(0, mix(irisHex, "#ffcf86", 0.35));
      irisGrad.addColorStop(0.55, irisHex);
      irisGrad.addColorStop(1, INK_COL);
      g.fillStyle = irisGrad;
      g.beginPath();
      g.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
      g.fill();

      // Deep expressive pupil center
      g.fillStyle = INK_COL;
      g.beginPath();
      g.ellipse(ix, iy - iry * 0.04, irx * 0.56, iry * 0.58, 0, 0, Math.PI * 2);
      g.fill();

      // Dual luminous glossy catchlights
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(ix - irx * 0.34, iy - iry * 0.34, Math.max(5.5, irx * 0.34), Math.max(5.5, iry * 0.34), -0.3, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(ix + irx * 0.34, iy + iry * 0.34, Math.max(2.8, irx * 0.15), 0, Math.PI * 2);
      g.fill();
      g.restore();

      // Calligraphic eye border — thicker expressive upper lash arc, softer thin lower rim
      g.strokeStyle = INK_COL;
      g.lineWidth = 6.5;
      g.beginPath();
      g.ellipse(x, y, rx, effRy, 0, 0, Math.PI * 2);
      g.stroke();

      g.strokeStyle = INK_COL;
      g.lineWidth = 11.5;
      g.beginPath();
      g.ellipse(x, y - 1, rx + 1.5, effRy + 1, 0, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    } else {
      // Big adorable starry mochi-creature eyes (NÚT)
      g.save();
      const grad = g.createRadialGradient(x + px * 0.4, y + effRy * 0.25, 4, x, y, Math.max(rx, effRy));
      grad.addColorStop(0, "#462c44");
      grad.addColorStop(0.55, INK_COL);
      grad.addColorStop(1, "#180f18");
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(x, y, rx, effRy, 0, 0, Math.PI * 2);
      g.fill();
      // Big glowing sparkle catchlights!
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(x + px * 0.45 - rx * 0.28, y + py * 0.45 - effRy * 0.28, Math.max(8, rx * 0.34), Math.max(9, effRy * 0.36), -0.25, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + px * 0.45 + rx * 0.30, y + py * 0.45 + effRy * 0.28, Math.max(4, rx * 0.15), 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // Expressive upper/lower eyelid cuts
    if (opts?.topLid && opts.topLid > 0.02) {
      const cutY = y - effRy + opts.topLid * effRy * 2;
      g.globalCompositeOperation = "destination-out";
      g.fillRect(x - rx - 14, y - effRy - 18, (rx + 14) * 2, Math.max(0, cutY - (y - effRy - 18)));
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = INK_COL;
      g.lineWidth = 10.5;
      g.beginPath();
      g.moveTo(x - rx - 5, cutY);
      g.quadraticCurveTo(x, cutY - 4, x + rx + 5, cutY);
      g.stroke();
    }
    if (opts?.botLid && opts.botLid > 0.02) {
      const cutY = y + effRy - opts.botLid * effRy * 2;
      g.globalCompositeOperation = "destination-out";
      g.fillRect(x - rx - 14, cutY, (rx + 14) * 2, (y + effRy + 18) - cutY);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = INK_COL;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x - rx - 3, cutY);
      g.quadraticCurveTo(x, cutY + 3, x + rx + 3, cutY);
      g.stroke();
    }
    if (lashes) {
      g.strokeStyle = INK_COL;
      g.lineWidth = 7.5;
      const side = x < cx ? -1 : 1;
      g.beginPath();
      g.moveTo(x + side * rx * 0.80, y - effRy * 0.42);
      g.quadraticCurveTo(x + side * (rx + 10), y - effRy * 0.65, x + side * (rx + 18), y - effRy * 0.85);
      g.stroke();
    }
    g.restore();
  };

  const drawClosedEye = (x: number, y: number, up = true, w = 34) => {
    g.strokeStyle = INK_COL;
    g.lineWidth = 11.5;
    g.beginPath();
    if (up) {
      g.moveTo(x - w, y + 10);
      g.quadraticCurveTo(x, y - 26, x + w, y + 10);
    } else {
      g.moveTo(x - w, y - 7);
      g.quadraticCurveTo(x, y + 20, x + w, y - 7);
    }
    g.stroke();
  };

  const drawBrow = (x: number, y: number, angleDeg: number, len = 54, curve = -10) => {
    g.save();
    g.translate(x, y);
    g.rotate((angleDeg * Math.PI) / 180);
    g.fillStyle = INK_COL;
    const hw = len / 2;
    g.beginPath();
    g.moveTo(-hw, 3);
    g.quadraticCurveTo(0, curve - 7, hw, 0);
    g.quadraticCurveTo(0, curve + 8, -hw, 11);
    g.closePath();
    g.fill();
    g.restore();
  };

  // 2) Eyes & Eyebrows per expression
  const rx = isCreature ? 36 : 34;
  const ry = isCreature ? 39 : 40;

  if (blinkAmt > 0.82 && expression !== "shocked" && expression !== "terrified" && expression !== "dead") {
    drawClosedEye(L, ey + 5, false, 30);
    drawClosedEye(R, ey + 5, false, 30);
  } else if (expression === "happy" || expression === "laugh" || expression === "blush") {
    drawClosedEye(L, ey + 6, true, 33);
    drawClosedEye(R, ey + 6, true, 33);
  } else if (expression === "wink") {
    drawEye(L, ey, rx, ry);
    drawClosedEye(R, ey + 6, true, 31);
  } else if (expression === "dead") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 11;
    for (const ex of [L, R]) {
      g.beginPath();
      g.moveTo(ex - 24, ey - 22); g.lineTo(ex + 24, ey + 22);
      g.moveTo(ex + 24, ey - 22); g.lineTo(ex - 24, ey + 22);
      g.stroke();
    }
  } else if (expression === "shocked" || expression === "surprised" || expression === "terrified" || expression === "mindBlown") {
    const shrink = expression === "shocked" || expression === "terrified" ? 0.50 : 0.74;
    drawEye(L, ey, rx * 1.22, ry * 1.22, { pupilScale: shrink, sclera: true });
    drawEye(R, ey, rx * 1.22, ry * 1.22, { pupilScale: shrink, sclera: true });
  } else if (expression === "suspicious" || expression === "scheming" || expression === "smug" || expression === "smirk" || expression === "cool" || expression === "genius") {
    drawEye(L, ey, rx, ry, { topLid: 0.36, botLid: expression === "suspicious" ? 0.24 : 0 });
    drawEye(R, ey, rx, ry, { topLid: expression === "smirk" ? 0.20 : 0.36, botLid: expression === "suspicious" ? 0.24 : 0 });
  } else if (expression === "sleepy" || expression === "bored") {
    drawEye(L, ey, rx, ry, { topLid: 0.50 });
    drawEye(R, ey, rx, ry, { topLid: 0.50 });
  } else if (expression === "angry" || expression === "furious" || expression === "determined") {
    drawEye(L, ey, rx, ry, { topLid: 0.26, pupilScale: 0.90 });
    drawEye(R, ey, rx, ry, { topLid: 0.26, pupilScale: 0.90 });
  } else if (expression === "worried" || expression === "scared" || expression === "sad" || expression === "cry") {
    drawEye(L, ey + 3, rx * 1.06, ry * 1.06, { pupilScale: 0.82, py: 5 });
    drawEye(R, ey + 3, rx * 1.06, ry * 1.06, { pupilScale: 0.82, py: 5 });
  } else if (expression === "starstruck" || expression === "puppyEyes") {
    drawEye(L, ey, rx * 1.18, ry * 1.20, { pupilScale: 1.14 });
    drawEye(R, ey, rx * 1.18, ry * 1.20, { pupilScale: 1.14 });
  } else {
    drawEye(L, ey, rx, ry);
    drawEye(R, ey, rx, ry);
  }

  // Expressive eyebrows (with lively talk bounce!)
  const browLift = viseme > 0 && viseme < 4 ? -4 : 0;
  if (!isCreature || ["shocked", "surprised", "angry", "suspicious", "worried", "happy"].includes(expression)) {
    const by = ey - ry - (isCreature ? 20 : 28) + browLift;
    if (expression === "angry" || expression === "furious") {
      drawBrow(L, by + 10, 22, 58);
      drawBrow(R, by + 10, -22, 58);
    } else if (expression === "determined" || expression === "genius") {
      drawBrow(L, by + 6, 13, 56);
      drawBrow(R, by + 6, -13, 56);
    } else if (expression === "worried" || expression === "sad" || expression === "cry" || expression === "scared" || expression === "puppyEyes") {
      drawBrow(L, by + 3, -20, 54);
      drawBrow(R, by + 3, 20, 54);
    } else if (expression === "shocked" || expression === "surprised" || expression === "terrified" || expression === "mindBlown") {
      drawBrow(L, by - 16, -14, 54, -15);
      drawBrow(R, by - 16, 14, 54, -15);
    } else if (expression === "smug" || expression === "smirk" || expression === "scheming") {
      drawBrow(L, by + 6, 12, 54);
      drawBrow(R, by - 11, -15, 54, -14);
    } else if (expression === "suspicious") {
      drawBrow(L, by + 11, 6, 58, 0);
      drawBrow(R, by - 5, -12, 54, -9);
    } else if (expression === "happy" || expression === "laugh" || expression === "grin") {
      drawBrow(L, by - 10, -9, 52, -13);
      drawBrow(R, by - 10, 9, 52, -13);
    } else {
      drawBrow(L, by, -5, 48, -8);
      drawBrow(R, by, 5, 48, -8);
    }
  }

  // 3) Optional mustache / beard
  if (mustache) {
    g.fillStyle = INK_COL;
    g.beginPath();
    g.ellipse(cx - 22, my - 18, 26, 11, -0.15, 0, Math.PI * 2);
    g.ellipse(cx + 22, my - 18, 26, 11, 0.15, 0, Math.PI * 2);
    g.fill();
  }
  if (beard) {
    g.fillStyle = "rgba(38,24,34,0.20)";
    g.beginPath();
    g.ellipse(cx, my + 20, 66, 38, 0, 0, Math.PI);
    g.fill();
  }

  // 4) Expressive 2D Mouth with real Vietnamese vowel visemes
  const drawOpenMouth = (w: number, h: number, shape: "d" | "o" | "teeth" = "d") => {
    g.save();
    g.beginPath();
    if (shape === "o") {
      g.ellipse(cx, my + 4, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (shape === "teeth") {
      g.roundRect(cx - w / 2, my - h / 2, w, h, h * 0.45);
    } else {
      g.moveTo(cx - w / 2, my - h / 2);
      g.quadraticCurveTo(cx, my - h / 2 + 8, cx + w / 2, my - h / 2);
      g.quadraticCurveTo(cx + w / 2.2, my + h / 2, cx, my + h / 2);
      g.quadraticCurveTo(cx - w / 2.2, my + h / 2, cx - w / 2, my - h / 2);
      g.closePath();
    }
    g.fillStyle = shape === "teeth" ? "#fffef8" : "#6c2128";
    g.fill();
    g.save();
    g.clip();
    if (shape !== "teeth" && shape !== "o") {
      g.fillStyle = "#f2726c";
      g.beginPath();
      g.ellipse(cx, my + h * 0.42, w * 0.36, h * 0.34, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fffef8";
      g.fillRect(cx - w / 2, my - h / 2, w, Math.min(15, h * 0.28));
    } else if (shape === "teeth") {
      g.strokeStyle = INK_COL;
      g.lineWidth = 4.5;
      for (const tx of [-w * 0.22, 0, w * 0.22]) {
        g.beginPath();
        g.moveTo(cx + tx, my - h / 2);
        g.lineTo(cx + tx, my + h / 2);
        g.stroke();
      }
    }
    g.restore();
    g.strokeStyle = INK_COL;
    g.lineWidth = 9.5;
    g.stroke();
    g.restore();
  };

  if (viseme > 0) {
    if (viseme === 1) drawOpenMouth(68, 44, "d");
    else if (viseme === 2) drawOpenMouth(46, 48, "o");
    else if (viseme === 3) drawOpenMouth(74, 32, "teeth");
    else {
      g.strokeStyle = INK_COL;
      g.lineWidth = 9.5;
      g.beginPath();
      g.moveTo(cx - 24, my + 4);
      g.quadraticCurveTo(cx, my + 12, cx + 24, my + 4);
      g.stroke();
    }
  } else if (isCreature && (expression === "neutral" || expression === "smug" || expression === "happy")) {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 28, my - 3);
    g.quadraticCurveTo(cx - 14, my + 20, cx, my + 3);
    g.quadraticCurveTo(cx + 14, my + 20, cx + 28, my - 3);
    g.stroke();
  } else if (expression === "laugh" || expression === "mindBlown" || expression === "starstruck") {
    drawOpenMouth(80, 54, "d");
  } else if (expression === "grin" || expression === "sweatSmile") {
    drawOpenMouth(76, 36, "teeth");
  } else if (expression === "shocked" || expression === "terrified" || expression === "scared") {
    drawOpenMouth(56, 58, "o");
  } else if (expression === "surprised") {
    drawOpenMouth(36, 40, "o");
  } else if (expression === "happy" || expression === "blush" || expression === "wink" || expression === "love") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 34, my - 4);
    g.quadraticCurveTo(cx, my + 26, cx + 34, my - 4);
    g.stroke();
  } else if (expression === "smug" || expression === "smirk" || expression === "scheming" || expression === "cool" || expression === "genius") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 28, my + 6);
    g.quadraticCurveTo(cx + 6, my + 16, cx + 38, my - 12);
    g.stroke();
  } else if (expression === "angry" || expression === "furious" || expression === "sad" || expression === "cry") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 32, my + 16);
    g.quadraticCurveTo(cx, my - 14, cx + 32, my + 16);
    g.stroke();
  } else if (expression === "worried" || expression === "disgusted") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 34, my + 10);
    g.bezierCurveTo(cx - 12, my - 10, cx + 12, my + 22, cx + 34, my + 4);
    g.stroke();
  } else {
    g.strokeStyle = INK_COL;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx - 26, my + 3);
    g.quadraticCurveTo(cx, my + 11, cx + 26, my + 3);
    g.stroke();
  }

  // 5) Animated 2D Comic Accents (bobbing sweat drop, pulsing shock sparks!)
  const bob = Math.sin((animTick / 8) * Math.PI * 2) * 7;
  if (expression === "worried" || expression === "sweatSmile" || expression === "scared") {
    const sx = R + 54;
    const sy = ey - 46 + bob;
    g.fillStyle = "#8ce0ff";
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(sx, sy - 24);
    g.quadraticCurveTo(sx + 18, sy + 6, sx, sy + 20);
    g.quadraticCurveTo(sx - 18, sy + 6, sx, sy - 24);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(sx - 4, sy + 3, 4.5, 0, Math.PI * 2);
    g.fill();
  }
  if (expression === "cry") {
    g.fillStyle = "rgba(128, 212, 255, 0.85)";
    for (const tx of [L, R]) {
      g.beginPath();
      g.roundRect(tx - 9, ey + 34 + bob * 0.4, 18, 52, 9);
      g.fill();
    }
  }
  if (expression === "shocked" || expression === "mindBlown") {
    const pulse = 1 + Math.sin((animTick / 8) * Math.PI * 2) * 0.16;
    g.strokeStyle = "#f4be48";
    g.lineWidth = 8;
    for (const [x1, y1, x2, y2] of [
      [L - 56 * pulse, ey - 70 * pulse, L - 34, ey - 50],
      [R + 56 * pulse, ey - 70 * pulse, R + 34, ey - 50],
      [L - 66 * pulse, ey - 42, L - 44, ey - 36],
      [R + 66 * pulse, ey - 42, R + 44, ey - 36],
    ]) {
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
  }
}

function getFaceTexture(
  cacheKey: string,
  expression: Expression,
  blinkAmt: number,
  viseme: number,
  lookX: number,
  lookY: number,
  species: "human" | "creature",
  irisHex: string,
  lashes: boolean,
  mustache: boolean,
  beard: boolean,
  animTick: number,
): THREE.CanvasTexture {
  const bQ = Math.round(blinkAmt * 3);
  const lxQ = Math.round(lookX * 4);
  const lyQ = Math.round(lookY * 3);
  const hasAccent = expression === "worried" || expression === "sweatSmile" || expression === "scared" || expression === "cry" || expression === "shocked" || expression === "mindBlown";
  const tickQ = hasAccent ? animTick % 8 : 0;
  const stateKey = `${expression}|${bQ}|${viseme}|${lxQ}|${lyQ}|${species}|${irisHex}|${lashes ? 1 : 0}|${mustache ? 1 : 0}|${beard ? 1 : 0}|${tickQ}`;
  let surf = FACE_CACHE.get(cacheKey);
  if (!surf) {
    const canvas = document.createElement("canvas");
    canvas.width = FACE_W;
    canvas.height = FACE_H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    surf = { canvas, tex, lastKey: "" };
    FACE_CACHE.set(cacheKey, surf);
  }
  if (surf.lastKey !== stateKey) {
    const ctx = surf.canvas.getContext("2d")!;
    paintFaceCanvas(ctx, expression, bQ / 3, viseme, lxQ / 4, lyQ / 3, species, irisHex, lashes, mustache, beard, tickQ);
    surf.lastKey = stateKey;
    surf.tex.needsUpdate = true;
  }
  return surf.tex;
}

// ------------------------------------------------ Analytical 2-Bone 3D IK & Smooth Curved Organic Limb
function solveTwoBone3D(
  root: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  poleHint: THREE.Vector3,
): { mid: THREE.Vector3; end: THREE.Vector3 } {
  const toT = target.clone().sub(root);
  const rawDist = toT.length();
  const maxD = (len1 + len2) * 0.985;
  const minD = Math.abs(len1 - len2) + 0.02;
  const d = clamp(rawDist, minD, maxD);
  const dir = rawDist > 1e-4 ? toT.divideScalar(rawDist) : new THREE.Vector3(0, -1, 0);
  const end = root.clone().addScaledVector(dir, d);

  const cosA = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const pole = poleHint.clone().addScaledVector(dir, -poleHint.dot(dir));
  if (pole.lengthSq() < 1e-5) pole.set(0, 0, 1);
  else pole.normalize();

  const mid = root
    .clone()
    .addScaledVector(dir, len1 * cosA)
    .addScaledVector(pole, len1 * sinA);
  return { mid, end };
}

/** Build a SINGLE continuous seamless tapered tube along a quadratic Bezier curve (zero segment rings/seams!). */
function buildTaperedBezierTube(
  a: THREE.Vector3,
  mid: THREE.Vector3,
  b: THREE.Vector3,
  rStart: number,
  rEnd: number,
  tubularSegs = 8,
  radialSegs = 10,
): THREE.BufferGeometry {
  const ctrl = mid.clone().multiplyScalar(1.22).addScaledVector(a.clone().add(b), -0.11);
  const pts: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const inv = 1 - u;
    pts.push(
      new THREE.Vector3(
        inv * inv * a.x + 2 * inv * u * ctrl.x + u * u * b.x,
        inv * inv * a.y + 2 * inv * u * ctrl.y + u * u * b.y,
        inv * inv * a.z + 2 * inv * u * ctrl.z + u * u * b.z,
      ),
    );
    const tan = new THREE.Vector3(
      2 * inv * (ctrl.x - a.x) + 2 * u * (b.x - ctrl.x),
      2 * inv * (ctrl.y - a.y) + 2 * u * (b.y - ctrl.y),
      2 * inv * (ctrl.z - a.z) + 2 * u * (b.z - ctrl.z),
    );
    if (tan.lengthSq() < 1e-6) tan.set(0, -1, 0);
    else tan.normalize();
    tangents.push(tan);
  }

  // Parallel-transport frame along curve so tube never twists or pinches
  const ref = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let normal = new THREE.Vector3().crossVectors(tangents[0], ref).normalize();
  let binormal = new THREE.Vector3().crossVectors(tangents[0], normal).normalize();

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    if (i > 0) {
      const q = new THREE.Quaternion().setFromUnitVectors(tangents[i - 1], tangents[i]);
      normal.applyQuaternion(q).normalize();
      binormal.crossVectors(tangents[i], normal).normalize();
    }
    const u = i / tubularSegs;
    // Slight organic muscular swell in middle of limb, smooth taper to cuff
    const r = rStart + u * (rEnd - rStart) + Math.sin(u * Math.PI) * 0.004;
    const c = pts[i];
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const nx = normal.x * cosT + binormal.x * sinT;
      const ny = normal.y * cosT + binormal.y * sinT;
      const nz = normal.z * cosT + binormal.z * sinT;
      positions.push(c.x + nx * r, c.y + ny * r, c.z + nz * r);
      normals.push(nx, ny, nz);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const i0 = i * stride + j;
      const i1 = (i + 1) * stride + j;
      const i2 = (i + 1) * stride + (j + 1);
      const i3 = i * stride + (j + 1);
      indices.push(i0, i1, i3, i1, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/** Smooth continuous organic sleeve/trouser curve (ONE mesh, zero caterpillar ring seams!). */
const CurvedLimb: React.FC<{
  a: THREE.Vector3;
  mid: THREE.Vector3;
  b: THREE.Vector3;
  rStart: number;
  rEnd: number;
  material: THREE.Material;
  cuffMat?: THREE.Material;
}> = ({ a, mid, b, rStart, rEnd, material, cuffMat }) => {
  const geo = useMemo(
    () => buildTaperedBezierTube(a, mid, b, rStart, rEnd),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a.x, a.y, a.z, mid.x, mid.y, mid.z, b.x, b.y, b.z, rStart, rEnd],
  );
  useEffect(() => () => { geo.dispose(); }, [geo]);

  const endDir = b.clone().sub(mid);
  if (endDir.lengthSq() < 1e-5) endDir.set(0, -1, 0);
  else endDir.normalize();
  const cuffQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), endDir);

  return (
    <group>
      <mesh geometry={geo} material={material} castShadow receiveShadow />
      {cuffMat && (
        <mesh position={b} quaternion={cuffQ} scale={rEnd * 1.04} geometry={GEO.cuff} material={cuffMat} castShadow />
      )}
    </group>
  );
};

/** Sculpted expressive hand that poses its fingers dynamically (splay / point / grip / relaxed). */
const ExpressiveHand: React.FC<{
  pos: THREE.Vector3;
  forearmDir: THREE.Vector3;
  side: -1 | 1;
  shape: "relaxed" | "splay" | "point" | "grip";
  material: THREE.Material;
}> = ({ pos, forearmDir, side, shape, material }) => {
  const dir = forearmDir.lengthSq() > 1e-4 ? forearmDir.clone().normalize() : new THREE.Vector3(0, -1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const spread = shape === "splay" ? 0.38 : shape === "point" ? 0.14 : shape === "grip" ? 0.08 : 0.16;
  const curl = shape === "grip" ? 0.85 : shape === "relaxed" ? 0.25 : 0.0;

  return (
    <group position={pos} quaternion={q}>
      <mesh geometry={GEO.handPalm} material={material} position={[0, 0.015, 0]} scale={[1.02, 0.92, 0.78]} castShadow />
      {/* Expressive thumb */}
      <mesh
        geometry={GEO.thumb}
        material={material}
        position={[-side * 0.044, 0.018, 0.014]}
        rotation={[0.25, 0, side * (shape === "splay" ? 0.95 : 0.62)]}
        castShadow
      />
      {/* 3 sculpted stylized cartoon fingers */}
      {[-1, 0, 1].map((fi) => {
        const isPointIndex = shape === "point" && fi === -side;
        const fCurl = isPointIndex ? 0.0 : shape === "point" ? 0.95 : curl;
        const fScale = isPointIndex ? 1.28 : fi === 0 ? 1.05 : 0.92;
        return (
          <mesh
            key={fi}
            geometry={GEO.finger}
            material={material}
            position={[fi * (0.022 + spread * 0.025), 0.048 - fCurl * 0.02, fCurl * 0.028]}
            rotation={[fCurl * 1.15, 0, -fi * spread]}
            scale={[1, fScale, 1]}
            castShadow
          />
        );
      })}
    </group>
  );
};

// ------------------------------------------------ Main Alive Stylized 3D Character Component
export type Character3DProps = {
  id: string;
  ch: CharDef;
  foot: V3;
  scale: number;
  facing: "left" | "right" | "front";
  camYaw: number;
  pose: Pose;
  prevPose?: Pose;
  poseAge: number;
  exprAge?: number;
  seated?: boolean;
  prevSeated?: boolean;
  seatedDrop?: number;
  expression: Expression;
  talking: boolean;
  activeWord?: string;
  walking: number;
  walkDist?: number;
  rotateDeg?: number;
  squashY?: number;
  flailWeight?: number;
  t: number;
  frame: number;
  opacity?: number;
  handTargetWorld?: V3;
  handWeight?: number;
  leftHandTargetWorld?: V3;
  leftHandWeight?: number;
};

export const Character3D: React.FC<Character3DProps> = (p) => {
  const { id, ch, foot, scale, facing, camYaw, pose, prevPose, poseAge, expression, talking, activeWord, walking, t, frame } = p;
  const seed = hashStr(id);
  const isCreature = ch.species === "creature";

  // Rich warm peach-cream skin (NEVER dead gray or chalk white!)
  const skinHex = ch.skin.toLowerCase() === "#ffffff" || ch.skin.toLowerCase() === "#fff" ? "#ffe3c6" : ch.skin;
  const outfitHex = ch.color;
  const accentHex = ch.accentColor ?? (ch.tie || ch.bowtie || mix(outfitHex, "#f2b84c", 0.45));
  const pantsHex = shade(mix(outfitHex, "#2c3b52", 0.78), -0.14);
  const shoeHex = mix(outfitHex, "#443038", 0.42);
  // Lift ultra-dark hair slightly into rich warm espresso/indigo so it sculpts with volume instead of looking like a black plastic helmet!
  const hairHex = ch.hairColor.toLowerCase() === "#111111" || ch.hairColor.toLowerCase() === "#000000" ? "#2e2432" : ch.hairColor;
  const irisHex = isCreature
    ? "#261822"
    : mix(outfitHex, "#5a3a22", 0.55);

  const mats = useMemo(
    () => ({
      // Matte luminous skin with strong warm apricot subsurface scattering & ZERO plastic specular!
      skin: clayMat(skinHex, { specK: 0.0, sssK: 0.92 }),
      nose: clayMat(mix(skinHex, "#ef866c", 0.30), { specK: 0.0, sssK: 0.95 }),
      // Soft matte gouache/wool outfits (zero shiny PVC highlights!)
      outfit: clayMat(outfitHex, { specK: 0.0, sssK: 0.25 }),
      outfitDark: clayMat(shade(outfitHex, -0.22), { specK: 0.0, sssK: 0.22 }),
      outfitLight: clayMat(mix(outfitHex, "#fff4e2", 0.24), { specK: 0.0, sssK: 0.28 }),
      accent: clayMat(accentHex, { specK: 0.04, sssK: 0.34 }),
      cream: clayMat("#fbf5ea", { specK: 0.0, sssK: 0.30 }),
      pants: clayMat(pantsHex, { specK: 0.0, sssK: 0.12 }),
      shoe: clayMat(shoeHex, { specK: 0.14, specPow: 20, sssK: 0.10 }),
      // Rich velvety hair with subtle soft silk sheen (never plastic helmet!)
      hair: clayMat(hairHex, { specK: 0.08, specPow: 14, sssK: 0.26 }),
      hairHi: clayMat(mix(hairHex, "#b87a52", 0.22), { specK: 0.10, specPow: 16, sssK: 0.32 }),
      // Only metallic brass accents get crisp satin gleam!
      brass: clayMat("#f2ba49", { specK: 0.48, specPow: 34, sssK: 0.15 }),
      hat: clayMat(ch.hatColor ?? accentHex, { specK: 0.02, sssK: 0.20 }),
      innerEar: clayMat("#f29c8a", { specK: 0.0, sssK: 0.72 }),
      darkGlass: clayMat("#241b2a", { specK: 0.48, specPow: 38, sssK: 0.05 }),
    }),
    [skinHex, outfitHex, accentHex, pantsHex, shoeHex, hairHex, ch.hatColor],
  );

  const lensMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#eef7ff", transparent: true, opacity: 0.18, depthWrite: false }),
    [],
  );
  useEffect(() => () => { lensMat.dispose(); }, [lensMat]);

  // Smooth 3-stage organic blink (squint -> closed -> snap open!) + expressive eye darts
  const blinkPhase = (t + seed * 4.7) % 3.2;
  const blinkAmt =
    blinkPhase > 3.04 && blinkPhase < 3.18
      ? Math.sin(((blinkPhase - 3.04) / 0.14) * Math.PI)
      : 0;
  const viseme = talking
    ? (activeWord ? wordToViseme(activeWord, t, seed) : ((Math.floor(t * 11.5 + seed * 5) % 4) + 1))
    : 0;

  const flail = p.flailWeight ?? 0;
  // Alive eye gaze: looks toward facing side + glances dynamically at tumbling props during rule shifts!
  const lookDart = Math.sin(t * 1.9 + seed * 11) * 0.12 + (flail > 0.2 ? Math.sin(t * 7.5) * 0.28 : 0);
  const lookX = clamp((facing === "right" ? 0.34 : facing === "left" ? -0.34 : 0) + lookDart, -0.85, 0.85);
  const lookY = flail > 0.25 ? 0.32 : pose === "examineFloor" || pose === "crouchPick" ? 0.35 : 0;

  const faceTex = getFaceTexture(
    `${id}_${isCreature ? "c" : "h"}`,
    expression,
    blinkAmt,
    viseme,
    lookX,
    lookY,
    isCreature ? "creature" : "human",
    irisHex,
    ch.lashes,
    ch.mustache,
    ch.beard,
    Math.floor(t * 10),
  );

  const faceMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const faceMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      alphaTest: 0.03,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    faceMatRef.current = m;
    return m;
  }, [faceTex]);
  useEffect(() => () => { faceMat.dispose(); }, [faceMat]);

  // Charming 3/4 facing yaw + lively subtle head/body turn oscillation
  const facingYaw = facing === "right" ? 0.54 : facing === "left" ? -0.54 : 0;
  const rootYaw = camYaw + facingYaw;

  // Disney 12-Principles Elastic Overshoot Pose Transition (snappy anticipation -> elastic settle!)
  const dropSeat = p.seatedDrop ?? 58;
  const targetPd = poseDefFor(pose, !!p.seated, dropSeat);
  const fromPd = prevPose ? poseDefFor(prevPose, p.prevSeated ?? !!p.seated, dropSeat) : targetPd;
  const rawPoseT = clamp(poseAge / 8);
  const elasticT = rawPoseT < 1 ? easeOutBack(rawPoseT) : 1;
  const pd = lerpPose(fromPd, targetPd, clamp(elasticT, 0, 1.12));

  // Pop squash-and-stretch impulse on fresh pose/expression changes (gives lively cartoon snap!)
  const posePop = poseAge < 10 ? Math.sin((poseAge / 10) * Math.PI) * 0.075 : 0;
  const exprPop = p.exprAge !== undefined && p.exprAge < 8 ? Math.sin((p.exprAge / 8) * Math.PI) * 0.06 : 0;
  const talkJawSquash = viseme > 0 && viseme < 4 ? 0.028 : 0;

  const stridePhase = p.walkDist !== undefined && walking > 0.05
    ? (p.walkDist / 0.85) * Math.PI * 2 + seed * 10
    : t * Math.PI * 2 * (walking > 1.2 ? 2.5 : 1.75) + seed * 10;

  // Living asymmetric breathing + weight sway + walk squash/stretch
  const breathe = Math.sin(t * 2.7 + seed * 6) * 0.022;
  const idleSway = Math.sin(t * 1.45 + seed * 9) * 0.042;
  const talkNod = talking ? Math.sin(t * 10.5 + seed * 3) * 0.075 : 0;
  const walkBob = walking > 0.05 ? Math.abs(Math.sin(stridePhase)) * (walking > 1.2 ? 0.068 : 0.042) : 0;
  const walkSquash = walking > 0.05 ? -Math.cos(stridePhase * 2) * 0.045 : 0;
  const jumpLift = pose === "shockJump" ? 0.14 + Math.sin(t * 14) * 0.02 : pose === "cheer" ? Math.abs(Math.sin(t * 9.5)) * 0.11 : 0;

  const baseSquashY = (p.squashY ?? 1) * (1 + breathe + walkSquash + posePop) * (pose === "shockJump" ? 1.09 : 1);
  const squashXZ = 1 / Math.sqrt(Math.max(0.68, baseSquashY));
  const rollRad = -((p.rotateDeg ?? 0) * Math.PI) / 180;

  // ======================================================== CREATURE ARCHETYPE (NÚT — Ultra Squishy Mochi!)
  if (isCreature) {
    const waddle = walking > 0.05 ? Math.sin(stridePhase) * 0.22 : Math.sin(t * 2.5 + seed * 5) * 0.055;
    const hop = walking > 0.05 ? Math.abs(Math.sin(stridePhase)) * 0.068 : Math.max(0, Math.sin(t * 2.5 + seed * 5)) * 0.012;
    const happyBounce = expression === "happy" || expression === "laugh" ? Math.abs(Math.sin(t * 7.5)) * 0.048 : 0;
    const mochiSquashY = baseSquashY * (1 - happyBounce * 0.7 + (hop > 0.03 ? 0.08 : -0.02));
    const mochiXZ = 1 / Math.sqrt(Math.max(0.7, mochiSquashY));

    // 2-joint floppy ears with delayed spring overlap (base leads, tip lags by 0.14s!)
    const earBaseBounce =
      Math.sin(t * 4.8 + seed * 7) * 0.09 +
      (walking > 0.05 ? Math.sin(stridePhase * 2 - 0.5) * 0.18 : 0) +
      flail * 0.24 +
      (expression === "shocked" || expression === "surprised" ? -0.35 : 0);
    const earTipLag =
      Math.sin((t - 0.14) * 4.8 + seed * 7) * 0.16 +
      (walking > 0.05 ? Math.sin(stridePhase * 2 - 1.1) * 0.26 : 0) +
      rollRad * 0.55;
    const pawWave =
      pose === "armsUp" || pose === "cheer" || pose === "hold" || pose === "holdUp"
        ? 0.82 + Math.sin(t * 11) * 0.16
        : expression === "happy"
          ? 0.45 + Math.sin(t * 9) * 0.22
          : talking
            ? Math.sin(t * 9.5) * 0.30
            : Math.sin(t * 2.8 + seed) * 0.08;
    const s = scale * 1.08;

    return (
      <group position={foot} rotation={[0, rootYaw, 0]} scale={[s, s, s]}>
        {/* Squishy mochi body tilts playfully without detaching feet from the floor */}
        <group
          position={[0, 0.04 + hop + happyBounce, 0]}
          rotation={[pd.tilt * 0.014, Math.sin(t * 1.9 + seed) * 0.06, waddle + rollRad * 0.85]}
          scale={[mochiXZ, mochiSquashY, mochiXZ]}
        >
          <mesh geometry={GEO.creatureBody} material={mats.outfit} castShadow receiveShadow />
          {/* Soft coral-peach belly */}
          <mesh
            geometry={GEO.creatureBelly}
            material={mats.accent}
            position={[0, 0.168, 0.136]}
            scale={[0.92, 0.86, 0.72]}
            castShadow
            receiveShadow
          />
          {/* Plush sculpted cheek puffs */}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={GEO.creatureCheek}
              material={mats.outfitLight}
              position={[side * 0.162, 0.315, 0.118]}
              scale={[1.05, 0.82, 0.76]}
            />
          ))}
          {/* Curved high-DPI 2D face plate */}
          <mesh
            geometry={GEO.creatureFaceShell}
            material={faceMat}
            position={[0, 0.382, 0.020]}
            rotation={[talkNod, 0, 0]}
            scale={[1 + exprPop * 0.5, 1 + talkJawSquash + exprPop, 1]}
            ref={(m) => { if (m) m.layers.set(NOINK); }}
          />
          {/* 2-Joint Articulated Floppy Bunny Ears with secondary spring whip! */}
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[side * 0.132, 0.535, 0.01]}
              rotation={[0.08, 0, side * (-0.34 - earBaseBounce) - rollRad * 0.25]}
            >
              <mesh geometry={GEO.creatureEarBase} material={mats.outfit} position={[0, 0.055, 0]} castShadow receiveShadow />
              <mesh geometry={GEO.creatureEarInner} material={mats.innerEar} position={[0, 0.052, 0.032]} />
              {/* Secondary articulated ear tip */}
              <group position={[0, 0.115, 0]} rotation={[0.18 + Math.abs(earTipLag) * 0.2, 0, side * (-0.24 - earTipLag)]}>
                <mesh geometry={GEO.creatureEarTip} material={mats.outfit} position={[0, 0.048, 0]} castShadow receiveShadow />
                <mesh geometry={GEO.creatureEarInner} material={mats.innerEar} position={[0, 0.042, 0.028]} scale={[0.85, 0.82, 0.85]} />
              </group>
            </group>
          ))}
          {/* Brass signature collar bell swaying with lag */}
          <mesh
            geometry={GEO.bell}
            material={mats.brass}
            position={[Math.sin(t * 7 + seed) * 0.012 - rollRad * 0.03, 0.262, 0.236]}
            castShadow
          />
          {/* Lively expressive paws */}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={GEO.creaturePaw}
              material={mats.outfitDark}
              position={[side * 0.222, 0.260 + pawWave * 0.065, 0.085]}
              rotation={[0.32 - pawWave * 0.65, 0, side * (-0.52 - pawWave * 0.55)]}
              castShadow
            />
          ))}
          {/* Bouncy wagging tail */}
          <mesh
            geometry={GEO.creatureTail}
            material={mats.accent}
            position={[0, 0.145, -0.238]}
            rotation={[0.15, Math.sin(t * 9.5 + seed) * 0.42, 0]}
            scale={[0.88, 0.92, 1.38]}
            castShadow
          />
        </group>
        {/* Grounded waddling feet at y=0 */}
        {[-1, 1].map((side) => {
          const step = walking > 0.05 ? Math.sin(stridePhase + (side > 0 ? Math.PI : 0)) : 0;
          const lift = walking > 0.05 ? Math.max(0, -Math.cos(stridePhase + (side > 0 ? Math.PI : 0))) * 0.052 : 0;
          return (
            <mesh
              key={side}
              geometry={GEO.creatureFoot}
              material={mats.shoe}
              position={[side * 0.10, 0.042 + lift, 0.042 + step * 0.065]}
              scale={[0.92, 0.65, 1.28]}
              castShadow
              receiveShadow
            />
          );
        })}
      </group>
    );
  }

  // ======================================================== ALIVE ILLUSTRATED 3D HUMAN ARCHETYPE
  const build = BUILD[ch.build] ?? BUILD.normal;
  const hMul = build.bh / 150;
  const wMul = build.bw / 104;
  const headScale = build.head * 1.03; // slightly appealing expressive chibi-editorial proportion
  const dropM = (pd.drop / 362) * 1.45;

  // Decompose balance tilt (rollRad) into ORGANIC S-CURVE SPINE + GROUNDED BRACING FEET (zero rigid chess-piece tilt!)
  const balanceLean = clamp(rollRad, -0.58, 0.58);
  const panicDip = Math.abs(balanceLean) * 0.16 + flail * 0.05;
  const hipShiftX = -balanceLean * 0.22 + (walking > 0.05 ? Math.sin(stridePhase) * 0.032 : idleSway * 0.22);
  const hipY = Math.max(0.24, 0.58 - dropM - panicDip + walkBob + jumpLift);

  // Layered S-curve spine rotations (lower spine leads, upper chest adds expressive bend, head counter-balances!)
  const torsoLeanX = clamp(((pd.tilt + (walking > 0.05 ? 6 : 0)) * Math.PI) / 180 + Math.abs(balanceLean) * 0.18, -0.45, 0.52);
  const lowerBendZ = balanceLean * 0.42 + idleSway * 0.45;
  const upperBendZ = balanceLean * 0.62 + Math.sin((t - 0.08) * 9.5 + seed) * flail * 0.12 + idleSway * 0.35;
  const upperTwistY = (walking > 0.05 ? -Math.sin(stridePhase) * 0.14 : Math.sin(t * 1.6 + seed) * 0.04) + (talking ? Math.sin(t * 3.8 + seed) * 0.05 : 0);

  // Head counter-tilts with 0.12s follow-through lag so eyes stay focused & expressive!
  const headCounterZ = -balanceLean * 0.48 + Math.sin((t - 0.12) * 2.2 + seed * 5) * 0.045 + (talking ? Math.sin(t * 5.2 + seed) * 0.04 : 0);
  const headPitch = ((pd.headTilt * 0.68) * Math.PI) / 180 + talkNod + (flail > 0.2 ? -0.10 : 0);
  const headYaw = (facing === "right" ? 0.14 : facing === "left" ? -0.14 : Math.sin(t * 1.5 + seed * 8) * 0.08) - upperTwistY * 0.5;

  // Secondary spring follow-through for hair spikes, bob locks, and hoodie drawstrings!
  const hairSpring =
    Math.sin((t - 0.16) * 11 + seed * 4) * flail * 0.18 +
    (walking > 0.05 ? Math.sin(stridePhase * 2 - 0.9) * 0.10 : Math.sin(t * 2.7 + seed - 0.6) * 0.025) +
    posePop * 0.35;

  // Compute exact shoulder world-local positions after S-curve spine bend so arms stay 100% attached!
  const lowerH = 0.23 * hMul;
  const upperH = 0.24 * hMul;
  const chestOrigin = new THREE.Vector3(
    hipShiftX - Math.sin(lowerBendZ) * lowerH,
    hipY + Math.cos(lowerBendZ) * lowerH,
    Math.sin(torsoLeanX * 0.45) * lowerH,
  );
  const totalBendZ = lowerBendZ + upperBendZ;
  const shoulderCenter = new THREE.Vector3(
    chestOrigin.x - Math.sin(totalBendZ) * upperH,
    chestOrigin.y + Math.cos(totalBendZ) * upperH,
    chestOrigin.z + Math.sin(torsoLeanX * 0.72) * upperH,
  );
  const shoulderX = 0.185 * wMul;
  const shRightVec = new THREE.Vector3(Math.cos(totalBendZ), Math.sin(totalBendZ), 0);
  const lShoulder = shoulderCenter.clone().addScaledVector(shRightVec, -shoulderX);
  const rShoulder = shoulderCenter.clone().addScaledVector(shRightVec, shoulderX);

  const upperArmLen = 0.22;
  const foreArmLen = 0.21;

  const worldToLocal = (wp: V3): THREE.Vector3 => {
    const v = new THREE.Vector3(wp[0] - foot[0], wp[1] - foot[1], wp[2] - foot[2]);
    v.divideScalar(Math.max(0.05, scale));
    v.applyAxisAngle(UP, -rootYaw);
    return v;
  };

  const handShapeFor = (side: -1 | 1): "relaxed" | "splay" | "point" | "grip" => {
    if (flail > 0.25 || pose === "shockJump" || pose === "armsUp" || pose === "wave" || pose === "cheer") return "splay";
    if ((pose === "point" || pose === "reach") && side > 0) return "point";
    if (pose === "hold" || pose === "holdUp" || pose === "holdHandle" || pose === "barricade" || pose === "push") return "grip";
    return "relaxed";
  };

  const armTargetFor = (side: -1 | 1): THREE.Vector3 => {
    const sh = side < 0 ? lShoulder : rShoulder;
    const armSpec = side < 0 ? pd.l : pd.r;

    const eventWp = side > 0 ? p.handTargetWorld : p.leftHandTargetWorld;
    const eventW = side > 0 ? (p.handWeight ?? 0) : (p.leftHandWeight ?? 0);

    let tx = sh.x + side * (armSpec.out / 335);
    let ty = sh.y - (armSpec.dy / 335);
    let tz = sh.z + 0.11 + (Math.abs(armSpec.out) > 45 ? 0.16 : 0.04);

    if (armSpec.at === "chin") {
      tx = shoulderCenter.x + side * 0.05; ty = shoulderCenter.y + 0.14 * hMul; tz = shoulderCenter.z + 0.24;
    } else if (armSpec.at === "face") {
      tx = shoulderCenter.x + side * 0.06; ty = shoulderCenter.y + 0.24 * hMul; tz = shoulderCenter.z + 0.26;
    } else if (armSpec.at === "ear") {
      tx = shoulderCenter.x + side * 0.24; ty = shoulderCenter.y + 0.26 * hMul; tz = shoulderCenter.z + 0.06;
    } else if (pose === "push" || pose === "barricade" || pose === "holdHandle") {
      tx = sh.x + side * 0.02; ty = sh.y - 0.05; tz = sh.z + 0.34;
    } else if (pose === "hold" || pose === "receive" || pose === "receiveItem") {
      tx = sh.x - side * 0.04; ty = sh.y - 0.14; tz = sh.z + 0.27;
    } else if (pose === "hips") {
      tx = hipShiftX + side * 0.21; ty = hipY + 0.09; tz = 0.05;
    } else if (pose === "crossed") {
      tx = shoulderCenter.x - side * 0.09; ty = shoulderCenter.y - 0.15; tz = shoulderCenter.z + 0.23;
    } else if (pose === "walk" || pose === "run" || pose === "sprintRace" || walking > 0.05) {
      const swing = Math.sin(stridePhase + (side > 0 ? Math.PI : 0)) * (walking > 1.2 ? 0.27 : 0.17);
      tx = sh.x + side * 0.05;
      ty = sh.y - 0.31 + Math.abs(swing) * 0.28;
      tz = sh.z + swing;
    } else if (talking && (pose === "stand" || pose === "talk")) {
      // Expressive animated talking gestures on BOTH hands (lead hand arcs, off-hand subtly supports!)
      const gPhase = t * 6.2 + seed * 4 + (side > 0 ? 0 : 1.7);
      tx = sh.x + side * (side > 0 ? 0.10 + Math.cos(gPhase) * 0.04 : 0.04);
      ty = sh.y - (side > 0 ? 0.12 : 0.22) + Math.sin(gPhase) * (side > 0 ? 0.065 : 0.025);
      tz = sh.z + (side > 0 ? 0.22 + Math.sin(gPhase * 0.7) * 0.05 : 0.11);
    } else {
      // Subtle living micro-sway so standing arms NEVER look frozen in wax!
      tx += side * Math.sin(t * 2.1 + seed + side) * 0.015;
      ty += Math.cos(t * 2.4 + seed) * 0.015;
    }

    // Dynamic off-balance arm windmilling (opposite phase left vs right for real comedic panic!)
    if (flail > 0.05 && pose !== "holdHandle" && pose !== "barricade") {
      const mill = t * 13.5 + (side > 0 ? 0 : Math.PI);
      tx += side * (0.20 + Math.cos(mill) * 0.07) * flail;
      ty += (0.22 + Math.sin(mill) * 0.15) * flail;
      tz += (0.14 + Math.cos(mill) * 0.06) * flail;
    }

    const poseTarget = new THREE.Vector3(tx, ty, tz);
    if (eventWp && eventW > 0.02) {
      return poseTarget.lerp(worldToLocal(eventWp), clamp(eventW));
    }
    return poseTarget;
  };

  const lArm = solveTwoBone3D(lShoulder, armTargetFor(-1), upperArmLen, foreArmLen, new THREE.Vector3(-0.75, -0.35, -0.55));
  const rArm = solveTwoBone3D(rShoulder, armTargetFor(1), upperArmLen, foreArmLen, new THREE.Vector3(0.75, -0.35, -0.55));

  // Grounded athletic legs with bracing stance during rule-shifts (feet NEVER lift/clip rigidly through furniture!)
  const hipX = 0.095 * wMul;
  const thighLen = 0.275;
  const shinLen = 0.275;
  const legFor = (side: -1 | 1) => {
    const hip = new THREE.Vector3(hipShiftX + side * hipX, hipY, 0);
    const ph = stridePhase + (side > 0 ? Math.PI : 0);
    const stepZ = walking > 0.05 ? Math.sin(ph) * (walking > 1.2 ? 0.25 : 0.17) : 0;
    const liftY = walking > 0.05 ? Math.max(0, -Math.cos(ph)) * (walking > 1.2 ? 0.13 : 0.075) : 0;
    const seatZ = p.seated ? 0.18 : 0;

    // Wide athletic bracing stance when pushing/barricading OR reacting to tilted gravity!
    const wideStance = (pose === "push" || pose === "barricade" ? 0.06 : 0) + Math.abs(balanceLean) * 0.16;
    const braceZ = pose === "push" || pose === "barricade" ? (side > 0 ? 0.16 : -0.14) : (side * balanceLean > 0 ? 0.08 : -0.05) * Math.abs(balanceLean);
    // Upslope foot lifts slightly onto toes on big panic stumble while downslope foot braces firm!
    const slipLift = flail > 0.25 && side * balanceLean < 0 ? Math.abs(Math.sin(t * 11)) * 0.065 * flail : 0;
    const ankle = new THREE.Vector3(side * (hipX + wideStance), 0.068 + liftY + slipLift + jumpLift * 0.55, stepZ + seatZ + braceZ);
    const ik = solveTwoBone3D(hip, ankle, thighLen, shinLen, new THREE.Vector3(side * 0.18, 0.12, 1.0));
    const footPitch = walking > 0.05 ? Math.cos(ph) * 0.24 : slipLift * 2.2;
    return { hip, knee: ik.mid, ankle: ik.end, footYaw: side * (0.12 + wideStance * 0.8), footPitch };
  };
  const lLeg = legFor(-1);
  const rLeg = legFor(1);

  const showSmear = flail > 0.45 || pose === "shockJump" || pose === "throwArm" || pose === "punch";

  return (
    <group position={foot} rotation={[0, rootYaw, 0]} scale={[scale * squashXZ, scale * baseSquashY, scale * squashXZ]}>
      {/* ---- Smooth Curved Organic Legs & Stylized Sneakers (100% Grounded!) ---- */}
      {[lLeg, rLeg].map((lg, idx) => (
        <group key={idx}>
          <CurvedLimb
            a={lg.hip}
            mid={lg.knee}
            b={lg.ankle}
            rStart={0.066 * wMul}
            rEnd={0.052 * wMul}
            material={mats.pants}
            cuffMat={mats.outfitDark}
          />
          <group position={[lg.ankle.x, lg.ankle.y - 0.036, lg.ankle.z + 0.032]} rotation={[lg.footPitch, lg.footYaw, 0]}>
            <mesh geometry={GEO.shoeSole} material={mats.cream} position={[0, -0.015, 0]} scale={[1, 1, 1.34]} castShadow receiveShadow />
            <mesh geometry={GEO.shoeUpper} material={mats.shoe} position={[0, 0.022, -0.004]} scale={[0.96, 0.72, 1.38]} castShadow receiveShadow />
          </group>
        </group>
      ))}

      {/* ---- Articulated 2-Segment Organic S-Curve Spine ---- */}
      <group position={[hipShiftX, hipY, 0]} rotation={[torsoLeanX * 0.45, 0, lowerBendZ]}>
        {/* Sculpted pelvis & lower tunic flare */}
        <mesh geometry={GEO.pelvis} material={mats.pants} position={[0, 0.02, 0]} scale={[1.04 * wMul, 0.68, 0.90]} castShadow receiveShadow />
        <mesh geometry={GEO.lowerTorso} material={mats.outfit} position={[0, 0.005, 0]} scale={[wMul, hMul, 0.92 * wMul]} castShadow receiveShadow />
        {(ch.outfit === "hoodie" || ch.outfit === "apron" || ch.outfit === "overalls") && (
          <mesh geometry={GEO.pocket} material={mats.outfitDark} position={[0, 0.145 * hMul, 0.205 * wMul]} scale={[0.95, 0.46, 0.34]} castShadow />
        )}

        {/* Upper Articulated Chest (adds real C/S curve & twist!) */}
        <group position={[0, lowerH, 0]} rotation={[torsoLeanX * 0.38, upperTwistY, upperBendZ]}>
          <mesh geometry={GEO.upperTorso} material={mats.outfit} position={[0, -0.01, 0]} scale={[wMul, hMul, 0.92 * wMul]} castShadow receiveShadow />

          {/* Cozy collar & back hood / swaying drawstrings / brass buttons */}
          <mesh
            geometry={GEO.collarRing}
            material={ch.outfit === "hoodie" ? mats.outfitDark : mats.cream}
            position={[0, 0.295 * hMul, -0.005]}
            rotation={[Math.PI / 2 + 0.14, 0, 0]}
            scale={[wMul, wMul, 1]}
            castShadow
          />
          {ch.outfit === "hoodie" && (
            <>
              {/* Soft sculpted hoodie hood resting on upper back (huge silhouette upgrade!) */}
              <mesh
                geometry={GEO.hoodBack}
                material={mats.outfitDark}
                position={[0, 0.26 * hMul, -0.155 * wMul]}
                rotation={[0.35 + hairSpring * 0.3, 0, 0]}
                scale={[1.18 * wMul, 0.72, 0.85]}
                castShadow
              />
              {/* Secondary-physics swaying hoodie drawstrings */}
              <mesh geometry={GEO.drawstring} material={mats.cream} position={[-0.044, 0.215 * hMul, 0.185 * wMul]} rotation={[0.14, 0, 0.08 + hairSpring * 0.9]} />
              <mesh geometry={GEO.drawstring} material={mats.cream} position={[0.044, 0.215 * hMul, 0.185 * wMul]} rotation={[0.14, 0, -0.08 + hairSpring * 0.9]} />
            </>
          )}
          {(ch.outfit === "sweater" || ch.outfit === "shirt" || ch.outfit === "labcoat" || ch.outfit === "vest") && (
            <>
              {[0.21, 0.11, 0.01].map((by, bi) => (
                <mesh key={bi} geometry={GEO.button} material={mats.brass} position={[0, by * hMul, 0.195 * wMul]} />
              ))}
            </>
          )}

          {/* Warm sculpted neck */}
          <mesh geometry={GEO.neck} material={mats.skin} position={[0, 0.32 * hMul, 0]} castShadow />

          {/* ---- Sculpted Expressive Head (with follow-through counter-tilt & pop!) ---- */}
          <group
            position={[0, 0.345 * hMul + 0.255 * headScale, 0.014]}
            rotation={[headPitch, headYaw, headCounterZ]}
            scale={[
              headScale * (1 - exprPop * 0.35),
              headScale * (1 + exprPop + talkJawSquash),
              headScale,
            ]}
          >
            {/* Soft pear-cheeked luminous warm peach head */}
            <mesh geometry={GEO.head} material={mats.skin} scale={[1.04, 0.98, 0.98]} castShadow receiveShadow />
            {/* Warm sculpted ears */}
            <mesh geometry={GEO.ear} material={mats.skin} position={[-0.275, -0.02, -0.012]} scale={[0.72, 1.0, 0.70]} castShadow />
            <mesh geometry={GEO.ear} material={mats.skin} position={[0.275, -0.02, -0.012]} scale={[0.72, 1.0, 0.70]} castShadow />
            {/* Cute warm button nose */}
            <mesh geometry={GEO.nose} material={mats.nose} position={[0, -0.026, 0.276]} scale={[1.05, 0.82, 0.88]} />

            {/* High-DPI 512x384 Illustrated 2D Face Plate (NOINK layer -> tack-sharp at 1080p!) */}
            <mesh
              geometry={GEO.faceShell}
              material={faceMat}
              scale={[1.04, 0.98, 0.985]}
              ref={(m) => { if (m) m.layers.set(NOINK); }}
            />

            {/* ---- Layered Sculpted Dynamic Hair with Spring Follow-Through (ZERO Plastic Helmet!) ---- */}
            {ch.hair !== "none" && (
              <group>
                <mesh geometry={GEO.hairCap} material={mats.hair} position={[0, 0.032, -0.016]} rotation={[-0.22, 0, 0]} scale={[1.05, 0.98, 1.02]} castShadow receiveShadow />
                <mesh geometry={GEO.hairBack} material={mats.hair} position={[0, 0.005, -0.018]} scale={[1.07, 0.99, 1.03]} castShadow />
                {(ch.hair === "spiky" || ch.hair === "messy" || ch.hair === "mohawk") && (
                  <>
                    {/* Bouncy sculpted teardrop spikes (TÍT's signature lively silhouette!) */}
                    <mesh geometry={GEO.hairLock} material={mats.hair} position={[-0.10, 0.215, 0.055]} rotation={[0.35 + hairSpring * 0.4, 0, 0.55 + hairSpring]} scale={[1.18, 1.18, 1.05]} castShadow />
                    <mesh geometry={GEO.hairLock} material={mats.hairHi} position={[0.02, 0.235, 0.04]} rotation={[0.26 + hairSpring * 0.35, 0, -0.14 + hairSpring * 1.1]} scale={[1.34, 1.32, 1.12]} castShadow />
                    <mesh geometry={GEO.hairLock} material={mats.hair} position={[0.14, 0.195, 0.035]} rotation={[0.30, 0, -0.66 + hairSpring * 0.9]} scale={[1.12, 1.12, 1.02]} castShadow />
                    {/* Sleek curved side-swept bangs hugging upper brow cleanly */}
                    <mesh geometry={GEO.hairTuft} material={mats.hairHi} position={[-0.085, 0.205, 0.195]} rotation={[0.16, 0.28, 0.34 + hairSpring * 0.25]} scale={[1.42, 0.52, 0.36]} castShadow />
                    <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.085, 0.205, 0.190]} rotation={[0.16, -0.28, -0.34 + hairSpring * 0.25]} scale={[1.28, 0.48, 0.36]} castShadow />
                    {/* Soft framing sideburns */}
                    <mesh geometry={GEO.hairTuft} material={mats.hair} position={[-0.252, 0.055, 0.005]} scale={[0.42, 1.18, 0.80]} castShadow />
                    <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.252, 0.055, 0.005]} scale={[0.42, 1.18, 0.80]} castShadow />
                  </>
                )}
                {(ch.hair === "bob" || ch.hair === "long") && (
                  <>
                    {/* Swaying layered bob curtains + sleek parted bangs + brass hairclip (MÂY's signature look!) */}
                    <mesh
                      geometry={GEO.hairCurtain}
                      material={mats.hair}
                      position={[-0.254, -0.03, -0.012]}
                      rotation={[0.04, 0, 0.12 + hairSpring * 0.45]}
                      scale={[0.98, ch.hair === "long" ? 1.55 : 1.12, 1.18]}
                      castShadow
                    />
                    <mesh
                      geometry={GEO.hairCurtain}
                      material={mats.hair}
                      position={[0.254, -0.03, -0.012]}
                      rotation={[0.04, 0, -0.12 + hairSpring * 0.45]}
                      scale={[0.98, ch.hair === "long" ? 1.55 : 1.12, 1.18]}
                      castShadow
                    />
                    <mesh geometry={GEO.hairTuft} material={mats.hairHi} position={[-0.085, 0.205, 0.195]} scale={[1.52, 0.46, 0.36]} rotation={[0.14, 0.22, 0.24]} castShadow />
                    <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.095, 0.205, 0.188]} scale={[1.28, 0.44, 0.36]} rotation={[0.14, -0.22, -0.20]} castShadow />
                    <mesh geometry={GEO.hairClip} material={mats.brass} position={[0.158, 0.172, 0.228]} rotation={[0, 0.45, -0.22]} />
                  </>
                )}
                {(ch.hair === "short" || ch.hair === "parted" || ch.hair === "old") && (
                  <mesh geometry={GEO.hairTuft} material={mats.hairHi} position={[0.03, 0.208, 0.192]} scale={[1.65, 0.46, 0.36]} rotation={[0.14, 0, -0.14]} castShadow />
                )}
                {ch.hair === "curly" && (
                  <>
                    {[-0.18, -0.06, 0.07, 0.18].map((hx, hi) => (
                      <mesh key={hi} geometry={GEO.hairTuft} material={hi % 2 === 0 ? mats.hair : mats.hairHi} position={[hx, 0.245 + (hi % 2) * 0.035, 0.12]} scale={1.0} castShadow />
                    ))}
                  </>
                )}
                {(ch.hair === "ponytail" || ch.hair === "bun") && (
                  <mesh
                    geometry={GEO.hairTuft}
                    material={mats.hair}
                    position={[0, ch.hair === "bun" ? 0.30 : 0.04, ch.hair === "bun" ? -0.06 : -0.31]}
                    rotation={[0, 0, hairSpring * 0.6]}
                    scale={ch.hair === "bun" ? [1.15, 1.1, 1.1] : [0.95, 1.55, 1.05]}
                    castShadow
                  />
                )}
              </group>
            )}

            {/* 3D Brass Spectacles with subtle glass glint (NOINK layer for razor-crisp frames!) */}
            {ch.glasses !== "none" && (
              <group position={[0, 0.018, 0.292]}>
                <mesh geometry={GEO.lensRing} material={ch.glasses === "sunglasses" ? mats.darkGlass : mats.brass} position={[-0.088, 0, 0]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
                <mesh geometry={GEO.lensRing} material={ch.glasses === "sunglasses" ? mats.darkGlass : mats.brass} position={[0.088, 0, 0]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
                {ch.glasses !== "sunglasses" && (
                  <>
                    <mesh geometry={GEO.lensDisc} material={lensMat} position={[-0.088, 0, -0.002]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
                    <mesh geometry={GEO.lensDisc} material={lensMat} position={[0.088, 0, -0.002]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
                  </>
                )}
                <mesh geometry={GEO.bridge} material={mats.brass} position={[0, 0.010, 0]} rotation={[0, 0, Math.PI / 2]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
              </group>
            )}

            {/* Sculpted 3D Hats */}
            {ch.hat === "cap" && (
              <group position={[0, 0.075, 0]}>
                <mesh geometry={GEO.beanie} material={mats.hat} castShadow />
                <mesh geometry={GEO.capBrim} material={mats.hat} position={[0, 0.05, 0.16]} rotation={[0.12, Math.PI / 2, 0]} castShadow />
              </group>
            )}
            {ch.hat === "beanie" && (
              <group position={[0, 0.065, 0]}>
                <mesh geometry={GEO.beanie} material={mats.hat} castShadow />
                <mesh geometry={GEO.pom} material={mats.cream} position={[0, 0.315, -0.02]} castShadow />
              </group>
            )}
            {ch.hat === "hardhat" && (
              <group position={[0, 0.085, 0]}>
                <mesh geometry={GEO.beanie} material={mats.brass} scale={[1.06, 1.04, 1.06]} castShadow />
                <mesh geometry={GEO.capBrim} material={mats.brass} position={[0, 0.04, 0.10]} rotation={[0.08, Math.PI / 2, 0]} scale={[1.08, 1, 1.08]} castShadow />
              </group>
            )}
          </group>
        </group>
      </group>

      {/* ---- Smooth Curved Organic Arms, Rolled Sleeve Cuffs & Expressive Posed Hands ---- */}
      {[
        { sh: lShoulder, ik: lArm, side: -1 as const },
        { sh: rShoulder, ik: rArm, side: 1 as const },
      ].map(({ sh, ik, side }) => (
        <group key={side}>
          <mesh geometry={GEO.joint} material={mats.outfit} position={sh} scale={0.060} castShadow />
          <CurvedLimb
            a={sh}
            mid={ik.mid}
            b={ik.end}
            rStart={0.052}
            rEnd={0.042}
            material={mats.outfit}
            cuffMat={mats.outfitDark}
          />
          <ExpressiveHand
            pos={ik.end}
            forearmDir={ik.end.clone().sub(ik.mid)}
            side={side}
            shape={handShapeFor(side)}
            material={mats.skin}
          />
        </group>
      ))}

      {/* ---- Crisp 2D Motion Smear Accent Arc on Fast Comedic Reactions ---- */}
      {showSmear && (
        <mesh
          geometry={GEO.smearArc}
          position={[shoulderCenter.x, shoulderCenter.y + 0.16, shoulderCenter.z - 0.06]}
          rotation={[0, 0, frame * 0.65]}
          ref={(m) => { if (m) m.layers.set(NOINK); }}
        >
          <meshBasicMaterial color="#fff3cf" transparent opacity={0.44} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
