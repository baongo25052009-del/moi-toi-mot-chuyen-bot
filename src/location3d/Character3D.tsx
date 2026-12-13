// Stylized 3D handcrafted clay/vinyl miniature characters with curved 2D expressive cartoon faces.
// Supports both human figurines and the quirky small creature archetype ("Thế Giới Lệch Một Luật"),
// with 2-bone 3D arm/leg IK, ground-locked walk cycles, squash-and-stretch weight, and real 3D shadows.
import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BUILD } from "../character/build";
import type { Expression } from "../character/faces";
import { lerpPose, poseDefFor, type Pose } from "../character/poses";
import type { Character as CharDef } from "../schema";
import { clamp, easeOut, hashStr, mix, shade } from "../theme";
import { NOINK } from "./ink";
import { clayMat } from "./shade";
import type { V3 } from "./stage";

const INK_COL = "#231724";
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------ Shared procedural sculpted geometries (allocated once)
function makeLathe(pts: [number, number][], segs = 22): THREE.LatheGeometry {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  g.computeVertexNormals();
  return g;
}

const GEO = {
  // Human head & features
  head: new THREE.SphereGeometry(0.272, 24, 18),
  ear: new THREE.SphereGeometry(0.052, 12, 10),
  nose: new THREE.SphereGeometry(0.028, 12, 10),
  // Curved front face shell hugging head (phi centered on +Z = PI/2, spanning forehead to chin)
  faceShell: new THREE.SphereGeometry(0.279, 24, 18, Math.PI / 2 - 0.84, 1.68, Math.PI * 0.27, Math.PI * 0.48),
  // Sculpted cozy pear-tapered miniature tunic/hoodie torso (y = 0 .. 0.53)
  torso: makeLathe([
    [0.0, 0.0],
    [0.16, 0.01],
    [0.215, 0.07],
    [0.21, 0.20],
    [0.188, 0.36],
    [0.162, 0.48],
    [0.105, 0.53],
    [0.0, 0.54],
  ], 22),
  pelvis: new THREE.SphereGeometry(0.165, 16, 12),
  neck: new THREE.CylinderGeometry(0.068, 0.082, 0.09, 14),
  collarRing: new THREE.TorusGeometry(0.118, 0.036, 10, 22),
  pocket: new THREE.SphereGeometry(0.115, 14, 10),
  drawstring: new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8),
  button: new THREE.SphereGeometry(0.018, 8, 8),
  strap: new THREE.TorusGeometry(0.195, 0.016, 8, 24),
  // Articulated limb tube (unit height 1.0 along +Y, gently tapered from top to cuff)
  limb: new THREE.CylinderGeometry(0.95, 0.86, 1, 12),
  joint: new THREE.SphereGeometry(1, 12, 10),
  handPalm: new THREE.SphereGeometry(0.056, 14, 10),
  thumb: new THREE.SphereGeometry(0.026, 8, 8),
  // Chunky stylized sneaker
  shoeUpper: new THREE.SphereGeometry(0.078, 14, 10),
  shoeSole: new THREE.CylinderGeometry(0.082, 0.086, 0.032, 16),
  // Hair building blocks (crown cap stays ABOVE eyebrows so 2D face is 100% open & readable, sides wrap seamlessly!)
  hairCap: new THREE.SphereGeometry(0.292, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
  hairBack: new THREE.SphereGeometry(0.290, 20, 14, Math.PI * 0.90, Math.PI * 1.20, Math.PI * 0.16, Math.PI * 0.62),
  hairSpike: new THREE.ConeGeometry(0.068, 0.19, 12),
  hairTuft: new THREE.SphereGeometry(0.082, 12, 10),
  hairCurtain: new THREE.CapsuleGeometry(0.064, 0.15, 6, 10),
  hairClip: new THREE.BoxGeometry(0.065, 0.022, 0.02),
  // Glasses & hats
  lensRing: new THREE.TorusGeometry(0.064, 0.011, 8, 20),
  bridge: new THREE.CylinderGeometry(0.008, 0.008, 0.052, 8),
  capBrim: new THREE.CylinderGeometry(0.24, 0.24, 0.025, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
  beanie: new THREE.SphereGeometry(0.296, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.40),
  pom: new THREE.SphereGeometry(0.062, 12, 10),
  // Creature archetype (NÚT — plump tactile pear-shaped companion!)
  creatureBody: makeLathe([
    [0.0, 0.0],
    [0.14, 0.015],
    [0.225, 0.10],
    [0.24, 0.22],
    [0.215, 0.36],
    [0.185, 0.48],
    [0.125, 0.555],
    [0.0, 0.58],
  ], 24),
  creatureBelly: new THREE.SphereGeometry(0.165, 16, 14),
  creatureFaceShell: new THREE.SphereGeometry(0.214, 20, 14, Math.PI / 2 - 0.85, 1.70, Math.PI * 0.26, Math.PI * 0.44),
  creatureEar: new THREE.CapsuleGeometry(0.062, 0.135, 8, 12),
  creatureEarInner: new THREE.CapsuleGeometry(0.036, 0.095, 6, 10),
  creaturePaw: new THREE.CapsuleGeometry(0.044, 0.07, 6, 10),
  creatureFoot: new THREE.SphereGeometry(0.064, 12, 10),
  creatureTail: new THREE.SphereGeometry(0.055, 10, 8),
  bell: new THREE.SphereGeometry(0.036, 10, 8),
  // 2D motion smear arc accent
  smearArc: new THREE.RingGeometry(0.14, 0.22, 18, 1, 0, Math.PI * 0.85),
};

// ------------------------------------------------ Expressive 2D Face Canvas Drawer (crisp on phone screens!)
const FACE_W = 320;
const FACE_H = 256;

type FaceSurface = {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  lastKey: string;
};

const FACE_CACHE = new Map<string, FaceSurface>();

function paintFaceCanvas(
  g: CanvasRenderingContext2D,
  expression: Expression,
  blink: boolean,
  viseme: number, // 0 = closed/expression default, 1..4 = talking mouth shapes
  lookX: number,  // -1..1 horizontal eye gaze shift
  species: "human" | "creature",
  lashes: boolean,
  mustache: boolean,
  beard: boolean,
) {
  g.clearRect(0, 0, FACE_W, FACE_H);
  const cx = FACE_W / 2 + lookX * 14;
  const isCreature = species === "creature";
  const eyeSep = isCreature ? 56 : 45;
  const ey = isCreature ? 120 : 114;
  const my = isCreature ? 168 : 170;
  const L = cx - eyeSep;
  const R = cx + eyeSep;

  g.lineCap = "round";
  g.lineJoin = "round";

  // 1) Warm rosy cheeks (always subtle on handcrafted clay figurines; amplified on happy/blush)
  const blushAlpha =
    expression === "blush" || expression === "love" || expression === "puppyEyes"
      ? 0.52
      : expression === "happy" || expression === "laugh" || expression === "grin"
        ? 0.34
        : expression === "furious" || expression === "angry"
          ? 0.40
          : 0.20;
  const blushCol = expression === "scared" || expression === "terrified" || expression === "frozenCold"
    ? `rgba(110, 148, 210, 0.30)`
    : `rgba(238, 118, 98, ${blushAlpha})`;
  g.fillStyle = blushCol;
  for (const bx of [L - 12, R + 12]) {
    g.beginPath();
    g.ellipse(bx, ey + 34, 21, 12, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Helpers
  const drawEye = (x: number, y: number, rx: number, ry: number, opts?: { pupilScale?: number; px?: number; py?: number; topLid?: number; botLid?: number; sclera?: boolean }) => {
    const sclera = opts?.sclera ?? !isCreature;
    const ps = opts?.pupilScale ?? 1;
    const px = (opts?.px ?? lookX * 4);
    const py = opts?.py ?? 0;

    g.save();
    // Clip to eye shape when lids are drawn
    if (sclera) {
      g.fillStyle = "#fffcf6";
      g.strokeStyle = INK_COL;
      g.lineWidth = 6.5;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Iris / pupil
      const prx = rx * 0.56 * ps;
      const pry = ry * 0.62 * ps;
      g.fillStyle = INK_COL;
      g.beginPath();
      g.ellipse(x + px, y + py, prx, pry, 0, 0, Math.PI * 2);
      g.fill();

      // Dual crisp glossy catchlights
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(x + px - prx * 0.34, y + py - pry * 0.34, Math.max(3.4, prx * 0.36), 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + px + prx * 0.32, y + py + pry * 0.32, Math.max(1.8, prx * 0.16), 0, Math.PI * 2);
      g.fill();
    } else {
      // Huge glossy button/anime deadpan creature eye
      g.fillStyle = INK_COL;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(x + px * 0.5 - rx * 0.28, y + py * 0.5 - ry * 0.28, Math.max(5.2, rx * 0.33), 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(x + px * 0.5 + rx * 0.26, y + py * 0.5 + ry * 0.28, Math.max(2.6, rx * 0.14), 0, Math.PI * 2);
      g.fill();
    }

    // Eyelids (skin-tinted top/bottom cut with bold cartoon lid line)
    if (opts?.topLid && opts.topLid > 0.02) {
      const cutY = y - ry + opts.topLid * ry * 2;
      g.globalCompositeOperation = "destination-out";
      g.fillRect(x - rx - 8, y - ry - 10, (rx + 8) * 2, Math.max(0, cutY - (y - ry - 10)));
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = INK_COL;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - rx - 3, cutY);
      g.lineTo(x + rx + 3, cutY);
      g.stroke();
    }
    if (opts?.botLid && opts.botLid > 0.02) {
      const cutY = y + ry - opts.botLid * ry * 2;
      g.globalCompositeOperation = "destination-out";
      g.fillRect(x - rx - 8, cutY, (rx + 8) * 2, (y + ry + 10) - cutY);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = INK_COL;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(x - rx - 2, cutY);
      g.lineTo(x + rx + 2, cutY);
      g.stroke();
    }
    if (lashes) {
      g.strokeStyle = INK_COL;
      g.lineWidth = 5;
      const side = x < cx ? -1 : 1;
      g.beginPath();
      g.moveTo(x + side * rx * 0.82, y - ry * 0.45);
      g.lineTo(x + side * (rx + 10), y - ry * 0.72);
      g.stroke();
    }
    g.restore();
  };

  const drawClosedEye = (x: number, y: number, up = true, w = 21) => {
    g.strokeStyle = INK_COL;
    g.lineWidth = 7.5;
    g.beginPath();
    if (up) {
      g.moveTo(x - w, y + 6);
      g.quadraticCurveTo(x, y - 16, x + w, y + 6);
    } else {
      g.moveTo(x - w, y - 5);
      g.quadraticCurveTo(x, y + 14, x + w, y - 5);
    }
    g.stroke();
  };

  const drawBrow = (x: number, y: number, angleDeg: number, len = 34, curve = -6) => {
    g.save();
    g.translate(x, y);
    g.rotate((angleDeg * Math.PI) / 180);
    g.fillStyle = INK_COL;
    const hw = len / 2;
    g.beginPath();
    g.moveTo(-hw, 2);
    g.quadraticCurveTo(0, curve - 4, hw, 0);
    g.quadraticCurveTo(0, curve + 5, -hw, 7);
    g.closePath();
    g.fill();
    g.restore();
  };

  // 2) Eyes & Eyebrows per expression
  const rx = isCreature ? 22 : 21;
  const ry = isCreature ? 24 : 25;

  if (blink && expression !== "shocked" && expression !== "terrified" && expression !== "dead") {
    drawClosedEye(L, ey + 2, false, 18);
    drawClosedEye(R, ey + 2, false, 18);
  } else if (expression === "happy" || expression === "laugh" || expression === "blush") {
    drawClosedEye(L, ey + 3, true, 20);
    drawClosedEye(R, ey + 3, true, 20);
  } else if (expression === "wink") {
    drawEye(L, ey, rx, ry);
    drawClosedEye(R, ey + 3, true, 19);
  } else if (expression === "dead") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 7.5;
    for (const ex of [L, R]) {
      g.beginPath();
      g.moveTo(ex - 15, ey - 14); g.lineTo(ex + 15, ey + 14);
      g.moveTo(ex + 15, ey - 14); g.lineTo(ex - 15, ey + 14);
      g.stroke();
    }
  } else if (expression === "shocked" || expression === "surprised" || expression === "terrified" || expression === "mindBlown") {
    const shrink = expression === "shocked" || expression === "terrified" ? 0.56 : 0.78;
    drawEye(L, ey, rx * 1.18, ry * 1.18, { pupilScale: shrink, sclera: true });
    drawEye(R, ey, rx * 1.18, ry * 1.18, { pupilScale: shrink, sclera: true });
  } else if (expression === "suspicious" || expression === "scheming" || expression === "smug" || expression === "smirk" || expression === "cool" || expression === "genius") {
    drawEye(L, ey, rx, ry, { topLid: 0.36, botLid: expression === "suspicious" ? 0.22 : 0 });
    drawEye(R, ey, rx, ry, { topLid: expression === "smirk" ? 0.22 : 0.36, botLid: expression === "suspicious" ? 0.22 : 0 });
  } else if (expression === "sleepy" || expression === "bored") {
    drawEye(L, ey, rx, ry, { topLid: 0.48 });
    drawEye(R, ey, rx, ry, { topLid: 0.48 });
  } else if (expression === "angry" || expression === "furious" || expression === "determined") {
    drawEye(L, ey, rx, ry, { topLid: 0.26, pupilScale: 0.92 });
    drawEye(R, ey, rx, ry, { topLid: 0.26, pupilScale: 0.92 });
  } else if (expression === "worried" || expression === "scared" || expression === "sad" || expression === "cry") {
    drawEye(L, ey + 2, rx * 1.04, ry * 1.04, { pupilScale: 0.85, py: 3 });
    drawEye(R, ey + 2, rx * 1.04, ry * 1.04, { pupilScale: 0.85, py: 3 });
  } else if (expression === "starstruck" || expression === "puppyEyes") {
    drawEye(L, ey, rx * 1.15, ry * 1.18, { pupilScale: 1.12 });
    drawEye(R, ey, rx * 1.15, ry * 1.18, { pupilScale: 1.12 });
  } else {
    drawEye(L, ey, rx, ry);
    drawEye(R, ey, rx, ry);
  }

  // Eyebrows (skip heavy brows on deadpan creature unless strong emotion)
  if (!isCreature || ["shocked", "surprised", "angry", "suspicious", "worried", "happy"].includes(expression)) {
    const by = ey - ry - (isCreature ? 14 : 18);
    if (expression === "angry" || expression === "furious") {
      drawBrow(L, by + 6, 20, 36);
      drawBrow(R, by + 6, -20, 36);
    } else if (expression === "determined" || expression === "genius") {
      drawBrow(L, by + 4, 12, 34);
      drawBrow(R, by + 4, -12, 34);
    } else if (expression === "worried" || expression === "sad" || expression === "cry" || expression === "scared" || expression === "puppyEyes") {
      drawBrow(L, by + 2, -18, 34);
      drawBrow(R, by + 2, 18, 34);
    } else if (expression === "shocked" || expression === "surprised" || expression === "terrified" || expression === "mindBlown") {
      drawBrow(L, by - 11, -12, 34, -10);
      drawBrow(R, by - 11, 12, 34, -10);
    } else if (expression === "smug" || expression === "smirk" || expression === "scheming") {
      drawBrow(L, by + 4, 10, 34);
      drawBrow(R, by - 7, -14, 34, -9);
    } else if (expression === "suspicious") {
      drawBrow(L, by + 7, 5, 36, 0);
      drawBrow(R, by - 3, -10, 34, -6);
    } else if (expression === "happy" || expression === "laugh" || expression === "grin") {
      drawBrow(L, by - 6, -8, 32, -8);
      drawBrow(R, by - 6, 8, 32, -8);
    } else {
      drawBrow(L, by, -4, 30, -5);
      drawBrow(R, by, 4, 30, -5);
    }
  }

  // 3) Optional mustache / beard
  if (mustache) {
    g.fillStyle = INK_COL;
    g.beginPath();
    g.ellipse(cx - 14, my - 12, 17, 7, -0.15, 0, Math.PI * 2);
    g.ellipse(cx + 14, my - 12, 17, 7, 0.15, 0, Math.PI * 2);
    g.fill();
  }
  if (beard) {
    g.fillStyle = "rgba(35,23,36,0.22)";
    g.beginPath();
    g.ellipse(cx, my + 12, 42, 24, 0, 0, Math.PI);
    g.fill();
  }

  // 4) Expressive 2D Mouth (with 5-viseme talk support)
  const drawOpenMouth = (w: number, h: number, shape: "d" | "o" | "teeth" | "shout" = "d") => {
    g.save();
    g.beginPath();
    if (shape === "o") {
      g.ellipse(cx, my + 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (shape === "teeth") {
      g.roundRect(cx - w / 2, my - h / 2, w, h, h * 0.44);
    } else {
      g.moveTo(cx - w / 2, my - h / 2);
      g.quadraticCurveTo(cx, my - h / 2 + 5, cx + w / 2, my - h / 2);
      g.quadraticCurveTo(cx + w / 2.2, my + h / 2, cx, my + h / 2);
      g.quadraticCurveTo(cx - w / 2.2, my + h / 2, cx - w / 2, my - h / 2);
      g.closePath();
    }
    g.fillStyle = shape === "teeth" ? "#fffef8" : "#6b2324";
    g.fill();
    g.save();
    g.clip();
    if (shape !== "teeth" && shape !== "o") {
      g.fillStyle = "#e86a62";
      g.beginPath();
      g.ellipse(cx, my + h * 0.42, w * 0.34, h * 0.32, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fffef8";
      g.fillRect(cx - w / 2, my - h / 2, w, Math.min(10, h * 0.28));
    } else if (shape === "teeth") {
      g.strokeStyle = INK_COL;
      g.lineWidth = 3;
      for (const tx of [-w * 0.2, 0, w * 0.2]) {
        g.beginPath();
        g.moveTo(cx + tx, my - h / 2);
        g.lineTo(cx + tx, my + h / 2);
        g.stroke();
      }
    }
    g.restore();
    g.strokeStyle = INK_COL;
    g.lineWidth = 6;
    g.stroke();
    g.restore();
  };

  if (viseme > 0) {
    if (viseme === 1) drawOpenMouth(42, 26, "d");
    else if (viseme === 2) drawOpenMouth(28, 30, "o");
    else if (viseme === 3) drawOpenMouth(46, 20, "teeth");
    else {
      g.strokeStyle = INK_COL;
      g.lineWidth = 6.5;
      g.beginPath();
      g.moveTo(cx - 16, my + 2);
      g.quadraticCurveTo(cx, my + 7, cx + 16, my + 2);
      g.stroke();
    }
  } else if (isCreature && (expression === "neutral" || expression === "smug" || expression === "happy")) {
    // Cute miniature ':3' cat/gecko w-mouth!
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 18, my - 2);
    g.quadraticCurveTo(cx - 9, my + 12, cx, my + 2);
    g.quadraticCurveTo(cx + 9, my + 12, cx + 18, my - 2);
    g.stroke();
  } else if (expression === "laugh" || expression === "mindBlown" || expression === "starstruck") {
    drawOpenMouth(50, 34, "d");
  } else if (expression === "grin" || expression === "sweatSmile") {
    drawOpenMouth(48, 22, "teeth");
  } else if (expression === "shocked" || expression === "terrified" || expression === "scared") {
    drawOpenMouth(36, 36, "o");
  } else if (expression === "surprised") {
    drawOpenMouth(22, 24, "o");
  } else if (expression === "happy" || expression === "blush" || expression === "wink" || expression === "love") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 22, my - 3);
    g.quadraticCurveTo(cx, my + 16, cx + 22, my - 3);
    g.stroke();
  } else if (expression === "smug" || expression === "smirk" || expression === "scheming" || expression === "cool" || expression === "genius") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 18, my + 4);
    g.quadraticCurveTo(cx + 4, my + 10, cx + 24, my - 8);
    g.stroke();
  } else if (expression === "angry" || expression === "furious" || expression === "sad" || expression === "cry") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 20, my + 10);
    g.quadraticCurveTo(cx, my - 8, cx + 20, my + 10);
    g.stroke();
  } else if (expression === "worried" || expression === "disgusted") {
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 22, my + 6);
    g.bezierCurveTo(cx - 8, my - 6, cx + 8, my + 14, cx + 22, my + 2);
    g.stroke();
  } else {
    g.strokeStyle = INK_COL;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(cx - 16, my + 2);
    g.quadraticCurveTo(cx, my + 6, cx + 16, my + 2);
    g.stroke();
  }

  // 5) 2D Expressive Comic Accents (sweat drop, shock lines, teardrops)
  if (expression === "worried" || expression === "sweatSmile" || expression === "scared") {
    const sx = R + 34;
    const sy = ey - 32;
    g.fillStyle = "#7dd4f8";
    g.strokeStyle = INK_COL;
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(sx, sy - 16);
    g.quadraticCurveTo(sx + 12, sy + 4, sx, sy + 13);
    g.quadraticCurveTo(sx - 12, sy + 4, sx, sy - 16);
    g.closePath();
    g.fill();
    g.stroke();
  }
  if (expression === "cry") {
    g.fillStyle = "rgba(116, 204, 248, 0.85)";
    for (const tx of [L, R]) {
      g.beginPath();
      g.roundRect(tx - 6, ey + 20, 12, 34, 6);
      g.fill();
    }
  }
  if (expression === "shocked" || expression === "mindBlown") {
    g.strokeStyle = "#f0b84c";
    g.lineWidth = 5;
    for (const [x1, y1, x2, y2] of [
      [L - 36, ey - 46, L - 22, ey - 34],
      [R + 36, ey - 46, R + 22, ey - 34],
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
  blink: boolean,
  viseme: number,
  lookX: number,
  species: "human" | "creature",
  lashes: boolean,
  mustache: boolean,
  beard: boolean,
): THREE.CanvasTexture {
  const lookQ = Math.round(lookX * 4);
  const stateKey = `${expression}|${blink ? 1 : 0}|${viseme}|${lookQ}|${species}|${lashes ? 1 : 0}|${mustache ? 1 : 0}|${beard ? 1 : 0}`;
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
    paintFaceCanvas(ctx, expression, blink, viseme, lookQ / 4, species, lashes, mustache, beard);
    surf.lastKey = stateKey;
    surf.tex.needsUpdate = true;
  }
  return surf.tex;
}

// ------------------------------------------------ Analytical 2-Bone 3D Limb Solver & Capsule Helper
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

  // Law of cosines for elbow/knee bend angle
  const cosA = clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Orthonormal bend direction aligned with poleHint
  const pole = poleHint.clone().addScaledVector(dir, -poleHint.dot(dir));
  if (pole.lengthSq() < 1e-5) pole.set(0, 0, 1);
  else pole.normalize();

  const mid = root
    .clone()
    .addScaledVector(dir, len1 * cosA)
    .addScaledVector(pole, len1 * sinA);
  return { mid, end };
}

const LimbSegment: React.FC<{
  a: THREE.Vector3;
  b: THREE.Vector3;
  radius: number;
  material: THREE.Material;
}> = ({ a, b, radius, material }) => {
  const dir = b.clone().sub(a);
  const len = Math.max(0.01, dir.length());
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  return (
    <mesh position={mid} quaternion={q} scale={[radius, len, radius]} geometry={GEO.limb} material={material} castShadow receiveShadow />
  );
};

// ------------------------------------------------ Main Stylized 3D Character Component
export type Character3DProps = {
  id: string;
  ch: CharDef;
  foot: V3;
  scale: number;
  facing: "left" | "right" | "front";
  camYaw: number;       // camera facing yaw (radians) so characters orient naturally to camera plane
  pose: Pose;
  prevPose?: Pose;
  poseAge: number;
  seated?: boolean;
  prevSeated?: boolean;
  seatedDrop?: number;
  expression: Expression;
  talking: boolean;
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
  const { id, ch, foot, scale, facing, camYaw, pose, prevPose, poseAge, expression, talking, walking, t, frame } = p;
  const seed = hashStr(id);
  const isCreature = ch.species === "creature";

  // Natural warm ceramic-peach skin when legacy white "#ffffff" is specified
  const skinHex = ch.skin.toLowerCase() === "#ffffff" || ch.skin.toLowerCase() === "#fff" ? "#ffdfc2" : ch.skin;
  const outfitHex = ch.color;
  const accentHex = ch.accentColor ?? (ch.tie || ch.bowtie || mix(outfitHex, "#f0b84c", 0.45));
  const pantsHex = shade(mix(outfitHex, "#2b374a", 0.78), -0.18);
  const shoeHex = mix(outfitHex, "#3a2b34", 0.45);
  const hairHex = ch.hairColor;

  const mats = useMemo(
    () => ({
      skin: clayMat(skinHex, { specK: 0.08, specPow: 15, liftK: 1.45 }),
      nose: clayMat(mix(skinHex, "#e88a72", 0.24), { specK: 0.10, specPow: 16, liftK: 1.3 }),
      outfit: clayMat(outfitHex, { specK: 0.11, specPow: 16 }),
      outfitDark: clayMat(shade(outfitHex, -0.22), { specK: 0.10, specPow: 15 }),
      accent: clayMat(accentHex, { specK: 0.14, specPow: 20 }),
      cream: clayMat("#f9f3e8", { specK: 0.10, specPow: 18 }),
      pants: clayMat(pantsHex, { specK: 0.08, specPow: 14 }),
      shoe: clayMat(shoeHex, { specK: 0.14, specPow: 22 }),
      hair: clayMat(hairHex, { specK: 0.13, specPow: 20 }),
      brass: clayMat("#efb648", { specK: 0.42, specPow: 34 }),
      hat: clayMat(ch.hatColor ?? accentHex, { specK: 0.12, specPow: 18 }),
      innerEar: clayMat("#ed9684", { specK: 0.08, specPow: 14 }),
      darkGlass: clayMat("#241b2a", { specK: 0.48, specPow: 38 }),
    }),
    [skinHex, outfitHex, accentHex, pantsHex, shoeHex, hairHex, ch.hatColor],
  );

  // Blink & lip-sync state
  const blinkPhase = (t + seed * 4.7) % 3.4;
  const blink = blinkPhase > 3.24 && blinkPhase < 3.36;
  const viseme = talking ? ((Math.floor(t * 11.5 + seed * 5) % 4) + 1) : 0;
  const lookX = facing === "right" ? 0.35 : facing === "left" ? -0.35 : 0;

  const faceTex = getFaceTexture(
    `${id}_${isCreature ? "c" : "h"}`,
    expression,
    blink,
    viseme,
    lookX,
    isCreature ? "creature" : "human",
    ch.lashes,
    ch.mustache,
    ch.beard,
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

  // Smooth facing 3/4 yaw relative to camera (charming 3D readability — never flat sideways!)
  const facingYaw = facing === "right" ? 0.56 : facing === "left" ? -0.56 : 0;
  const rootYaw = camYaw + facingYaw;

  // Pose interpolation
  const dropSeat = p.seatedDrop ?? 58;
  const targetPd = poseDefFor(pose, !!p.seated, dropSeat);
  const fromPd = prevPose ? poseDefFor(prevPose, p.prevSeated ?? !!p.seated, dropSeat) : targetPd;
  const pd = lerpPose(fromPd, targetPd, easeOut(clamp(poseAge / 7)));

  const stridePhase = p.walkDist !== undefined && walking > 0.05
    ? (p.walkDist / 0.85) * Math.PI * 2 + seed * 10
    : t * Math.PI * 2 * (walking > 1.2 ? 2.5 : 1.75) + seed * 10;

  // Squash-and-stretch + living idle bounce
  const breathe = Math.sin(t * 2.4 + seed * 6) * 0.015;
  const talkNod = talking ? Math.sin(t * 9.5 + seed * 3) * 0.055 : 0;
  const walkBob = walking > 0.05 ? Math.abs(Math.sin(stridePhase)) * (walking > 1.2 ? 0.055 : 0.032) : 0;
  const jumpLift = pose === "shockJump" ? 0.14 : pose === "cheer" ? Math.abs(Math.sin(t * 9)) * 0.09 : 0;
  const baseSquashY = (p.squashY ?? 1) * (1 + breathe) * (pose === "shockJump" ? 1.07 : 1);
  const squashXZ = 1 / Math.sqrt(Math.max(0.65, baseSquashY));
  const rollRad = -((p.rotateDeg ?? 0) * Math.PI) / 180;
  const flail = p.flailWeight ?? 0;

  // ======================================================== CREATURE ARCHETYPE (NÚT)
  if (isCreature) {
    const waddle = walking > 0.05 ? Math.sin(stridePhase) * 0.16 : Math.sin(t * 2.2 + seed * 5) * 0.03;
    const hop = walking > 0.05 ? Math.abs(Math.sin(stridePhase)) * 0.05 : 0;
    const earBounce = Math.sin(t * 4.5 + seed * 7) * 0.06 + (walking > 0.05 ? Math.sin(stridePhase * 2) * 0.12 : 0) + flail * 0.18;
    const pawWave = pose === "armsUp" || pose === "cheer" || pose === "hold" || pose === "holdUp" ? 0.75 : talking ? Math.sin(t * 9) * 0.25 : 0;
    const s = scale * 1.05;

    return (
      <group position={foot} rotation={[0, rootYaw, rollRad]} scale={[s * squashXZ, s * baseSquashY, s * squashXZ]}>
        {/* Plump pear body tilted slightly with waddle */}
        <group position={[0, 0.04 + hop, 0]} rotation={[pd.tilt * 0.012, 0, waddle]}>
          <mesh geometry={GEO.creatureBody} material={mats.outfit} castShadow receiveShadow />
          {/* Soft coral/accent belly patch */}
          <mesh
            geometry={GEO.creatureBelly}
            material={mats.accent}
            position={[0, 0.165, 0.132]}
            scale={[0.90, 0.86, 0.72]}
            castShadow
            receiveShadow
          />
          {/* Curved 2D giant deadpan/curious face plate on upper body */}
          <mesh
            geometry={GEO.creatureFaceShell}
            material={faceMat}
            position={[0, 0.375, 0.022]}
            rotation={[talkNod, 0, 0]}
            ref={(m) => { if (m) m.layers.set(NOINK); }}
          />
          {/* Bouncy oversized rounded ears with coral inner pads */}
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[side * 0.135, 0.52, 0.01]}
              rotation={[0.08, 0, side * (-0.36 - earBounce)]}
            >
              <mesh geometry={GEO.creatureEar} material={mats.outfit} position={[0, 0.08, 0]} castShadow receiveShadow />
              <mesh geometry={GEO.creatureEarInner} material={mats.innerEar} position={[0, 0.075, 0.032]} />
            </group>
          ))}
          {/* Tiny brass signature collar bell */}
          <mesh geometry={GEO.bell} material={mats.brass} position={[0, 0.258, 0.228]} castShadow />
          {/* Stubby expressive paws */}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              geometry={GEO.creaturePaw}
              material={mats.outfitDark}
              position={[side * 0.215, 0.255 + (side > 0 ? pawWave * 0.08 : 0), 0.08]}
              rotation={[0.3 - pawWave * 0.6, 0, side * (-0.55 - pawWave * 0.5)]}
              castShadow
            />
          ))}
          {/* Bouncy stubby curled tail */}
          <mesh
            geometry={GEO.creatureTail}
            material={mats.accent}
            position={[0, 0.14, -0.23]}
            rotation={[0, Math.sin(t * 7) * 0.3, 0]}
            scale={[0.85, 0.9, 1.35]}
            castShadow
          />
        </group>
        {/* Chunky waddling feet grounded at y=0 */}
        {[-1, 1].map((side) => {
          const step = walking > 0.05 ? Math.sin(stridePhase + (side > 0 ? Math.PI : 0)) : 0;
          const lift = walking > 0.05 ? Math.max(0, -Math.cos(stridePhase + (side > 0 ? Math.PI : 0))) * 0.045 : 0;
          return (
            <mesh
              key={side}
              geometry={GEO.creatureFoot}
              material={mats.shoe}
              position={[side * 0.095, 0.042 + lift, 0.04 + step * 0.06]}
              scale={[0.92, 0.65, 1.25]}
              castShadow
              receiveShadow
            />
          );
        })}
      </group>
    );
  }

  // ======================================================== HUMAN HANDCRAFTED FIGURINE ARCHETYPE
  const build = BUILD[ch.build] ?? BUILD.normal;
  const hMul = build.bh / 150;
  const wMul = build.bw / 104;
  const headScale = build.head;
  const dropM = (pd.drop / 362) * 1.45;
  const hipY = Math.max(0.24, 0.58 - dropM + walkBob + jumpLift);
  const torsoLeanX = clamp(((pd.tilt + (walking > 0.05 ? 4 : 0)) * Math.PI) / 180, -0.42, 0.46);
  const headPitch = ((pd.headTilt * 0.65) * Math.PI) / 180 + talkNod;
  const headYaw = facing === "right" ? 0.12 : facing === "left" ? -0.12 : Math.sin(t * 1.3 + seed * 8) * 0.05;

  // Map 2D pose arm targets into natural 3D shoulder-relative targets (with depth +Z!)
  const shoulderY = hipY + 0.44 * hMul;
  const shoulderX = 0.185 * wMul;
  const upperArmLen = 0.215;
  const foreArmLen = 0.205;

  const worldToLocal = (wp: V3): THREE.Vector3 => {
    const v = new THREE.Vector3(wp[0] - foot[0], wp[1] - foot[1], wp[2] - foot[2]);
    v.divideScalar(Math.max(0.05, scale));
    v.applyAxisAngle(UP, -rootYaw);
    return v;
  };

  const armTargetFor = (side: -1 | 1): THREE.Vector3 => {
    const sh = new THREE.Vector3(side * shoulderX, shoulderY, 0.01);
    const armSpec = side < 0 ? pd.l : pd.r;

    // 1) Causal event 3D IK target takes highest priority for exact physical contact!
    const eventWp = side > 0 ? p.handTargetWorld : p.leftHandTargetWorld;
    const eventW = side > 0 ? (p.handWeight ?? 0) : (p.leftHandWeight ?? 0);

    // 2) Pose-based 3D hand target
    let tx = sh.x + side * (armSpec.out / 340);
    let ty = sh.y - (armSpec.dy / 340);
    let tz = 0.11 + (Math.abs(armSpec.out) > 45 ? 0.16 : 0.04);

    if (armSpec.at === "chin") {
      tx = side * 0.05; ty = hipY + 0.58 * hMul; tz = 0.24;
    } else if (armSpec.at === "face") {
      tx = side * 0.06; ty = hipY + 0.68 * hMul; tz = 0.26;
    } else if (armSpec.at === "ear") {
      tx = side * 0.24; ty = hipY + 0.70 * hMul; tz = 0.06;
    } else if (pose === "push" || pose === "barricade" || pose === "holdHandle") {
      tx = side * 0.14; ty = shoulderY - 0.04; tz = 0.34;
    } else if (pose === "hold" || pose === "receive" || pose === "receiveItem") {
      tx = side * 0.11; ty = shoulderY - 0.13; tz = 0.26;
    } else if (pose === "hips") {
      tx = side * 0.19; ty = hipY + 0.08; tz = 0.06;
    } else if (pose === "crossed") {
      tx = -side * 0.08; ty = shoulderY - 0.16; tz = 0.22;
    } else if (pose === "walk" || pose === "run" || pose === "sprintRace" || walking > 0.05) {
      const swing = Math.sin(stridePhase + (side > 0 ? Math.PI : 0)) * (walking > 1.2 ? 0.24 : 0.15);
      tx = side * (shoulderX + 0.04);
      ty = shoulderY - 0.32 + Math.abs(swing) * 0.25;
      tz = swing;
    } else if (talking && side > 0 && pose === "stand") {
      // Natural lively gesture when talking (never frozen arms!)
      tx = shoulderX + 0.08;
      ty = shoulderY - 0.14 + Math.sin(t * 7.2 + seed) * 0.05;
      tz = 0.21 + Math.cos(t * 5.1) * 0.04;
    }

    // Rule-shift off-balance arm flail
    if (flail > 0.05 && pose !== "holdHandle" && pose !== "barricade") {
      const wave = Math.sin(t * 14 + side * 2.1) * 0.12;
      tx += side * 0.18 * flail;
      ty += (0.24 + wave) * flail;
      tz += 0.12 * flail;
    }

    const poseTarget = new THREE.Vector3(tx, ty, tz);
    if (eventWp && eventW > 0.02) {
      return poseTarget.lerp(worldToLocal(eventWp), clamp(eventW));
    }
    return poseTarget;
  };

  const lShoulder = new THREE.Vector3(-shoulderX, shoulderY, 0.01);
  const rShoulder = new THREE.Vector3(shoulderX, shoulderY, 0.01);
  const lArm = solveTwoBone3D(lShoulder, armTargetFor(-1), upperArmLen, foreArmLen, new THREE.Vector3(-0.7, -0.35, -0.55));
  const rArm = solveTwoBone3D(rShoulder, armTargetFor(1), upperArmLen, foreArmLen, new THREE.Vector3(0.7, -0.35, -0.55));

  // Legs with ground-locked stride & forward knee pole
  const hipX = 0.092 * wMul;
  const thighLen = 0.27;
  const shinLen = 0.27;
  const legFor = (side: -1 | 1) => {
    const hip = new THREE.Vector3(side * hipX, hipY, 0);
    const ph = stridePhase + (side > 0 ? Math.PI : 0);
    const stepZ = walking > 0.05 ? Math.sin(ph) * (walking > 1.2 ? 0.24 : 0.16) : 0;
    const liftY = walking > 0.05 ? Math.max(0, -Math.cos(ph)) * (walking > 1.2 ? 0.12 : 0.07) : 0;
    const seatZ = p.seated ? 0.18 : 0;
    const braceX = pose === "push" || pose === "barricade" ? side * 0.05 : 0;
    const braceZ = pose === "push" || pose === "barricade" ? (side > 0 ? 0.16 : -0.14) : 0;
    const ankle = new THREE.Vector3(side * hipX + braceX, 0.068 + liftY + jumpLift * 0.6, stepZ + seatZ + braceZ);
    const ik = solveTwoBone3D(hip, ankle, thighLen, shinLen, new THREE.Vector3(side * 0.12, 0.1, 1.0));
    return { hip, knee: ik.mid, ankle: ik.end, footYaw: side * 0.08 };
  };
  const lLeg = legFor(-1);
  const rLeg = legFor(1);

  const headY = hipY + 0.56 * hMul + 0.26 * headScale;
  const showSmear = flail > 0.45 || pose === "shockJump" || pose === "throwArm" || pose === "punch";

  return (
    <group position={foot} rotation={[0, rootYaw, rollRad]} scale={[scale * squashXZ, scale * baseSquashY, scale * squashXZ]}>
      {/* ---- Articulated 3D Legs & Chunky Sneakers (grounded cleanly at y = 0) ---- */}
      {[lLeg, rLeg].map((lg, idx) => (
        <group key={idx}>
          <LimbSegment a={lg.hip} b={lg.knee} radius={0.066 * wMul} material={mats.pants} />
          <mesh geometry={GEO.joint} material={mats.pants} position={lg.knee} scale={0.058 * wMul} castShadow />
          <LimbSegment a={lg.knee} b={lg.ankle} radius={0.056 * wMul} material={mats.pants} />
          {/* Chunky miniature sneaker */}
          <group position={[lg.ankle.x, lg.ankle.y - 0.036, lg.ankle.z + 0.032]} rotation={[0, lg.footYaw, 0]}>
            <mesh geometry={GEO.shoeSole} material={mats.cream} position={[0, -0.015, 0]} scale={[1, 1, 1.32]} castShadow receiveShadow />
            <mesh geometry={GEO.shoeUpper} material={mats.shoe} position={[0, 0.022, -0.004]} scale={[0.96, 0.72, 1.38]} castShadow receiveShadow />
          </group>
        </group>
      ))}

      {/* ---- Upper Body Group (leans with effort/walk/push) ---- */}
      <group position={[0, hipY, 0]} rotation={[torsoLeanX * 0.65, 0, 0]}>
        {/* Sculpted pelvis bridge */}
        <mesh geometry={GEO.pelvis} material={mats.pants} position={[0, 0.02, 0]} scale={[1.02 * wMul, 0.68, 0.88]} castShadow receiveShadow />

        {/* Sculpted Pear-Tapered Tunic / Hoodie / Cardigan Torso */}
        <mesh geometry={GEO.torso} material={mats.outfit} position={[0, 0.01, 0]} scale={[wMul, hMul, 0.92 * wMul]} castShadow receiveShadow />

        {/* Outfit-specific handcrafted 3D sculptural trim */}
        <mesh
          geometry={GEO.collarRing}
          material={ch.outfit === "hoodie" ? mats.outfitDark : mats.cream}
          position={[0, 0.515 * hMul, -0.005]}
          rotation={[Math.PI / 2 + 0.14, 0, 0]}
          scale={[wMul, wMul, 1]}
          castShadow
        />
        {(ch.outfit === "hoodie" || ch.outfit === "apron" || ch.outfit === "overalls") && (
          <>
            <mesh geometry={GEO.pocket} material={mats.outfitDark} position={[0, 0.14 * hMul, 0.195 * wMul]} scale={[0.92, 0.48, 0.34]} castShadow />
            {ch.outfit === "hoodie" && (
              <>
                <mesh geometry={GEO.drawstring} material={mats.cream} position={[-0.042, 0.415 * hMul, 0.185 * wMul]} rotation={[0.12, 0, 0.08]} />
                <mesh geometry={GEO.drawstring} material={mats.cream} position={[0.042, 0.415 * hMul, 0.185 * wMul]} rotation={[0.12, 0, -0.08]} />
              </>
            )}
          </>
        )}
        {(ch.outfit === "sweater" || ch.outfit === "shirt" || ch.outfit === "labcoat" || ch.outfit === "vest") && (
          <>
            {[0.40, 0.29, 0.18].map((by, bi) => (
              <mesh key={bi} geometry={GEO.button} material={mats.brass} position={[0, by * hMul, 0.205 * wMul]} />
            ))}
          </>
        )}

        {/* Warm sculpted neck */}
        <mesh geometry={GEO.neck} material={mats.skin} position={[0, 0.54 * hMul, 0]} castShadow />

        {/* ---- Sculpted 3D Head + Curved Expressive 2D Face Plate + 3D Hair & Glasses ---- */}
        <group position={[0, headY - hipY, 0.015]} rotation={[headPitch, headYaw, 0]} scale={[headScale, headScale, headScale]}>
          {/* Slightly plump ceramic-clay sculpted head */}
          <mesh geometry={GEO.head} material={mats.skin} scale={[1.04, 0.96, 0.98]} castShadow receiveShadow />
          {/* Soft sculpted ears */}
          <mesh geometry={GEO.ear} material={mats.skin} position={[-0.272, -0.015, -0.01]} scale={[0.75, 1.0, 0.72]} castShadow />
          <mesh geometry={GEO.ear} material={mats.skin} position={[0.272, -0.015, -0.01]} scale={[0.75, 1.0, 0.72]} castShadow />
          {/* Subtle cute 3D button nose catching warm key light */}
          <mesh geometry={GEO.nose} material={mats.nose} position={[0, -0.025, 0.268]} scale={[1.0, 0.85, 0.9]} />

          {/* Curved 2D Expressive Face Plate (NOINK layer -> zero black smudge over eyes/mouth!) */}
          <mesh
            geometry={GEO.faceShell}
            material={faceMat}
            scale={[1.04, 0.96, 0.985]}
            ref={(m) => { if (m) m.layers.set(NOINK); }}
          />

          {/* Sculpted 3D Hair Volumes (crown sits cleanly ABOVE eyebrows so eyes & brows pop!) */}
          {ch.hair !== "none" && (
            <group>
              <mesh geometry={GEO.hairCap} material={mats.hair} position={[0, 0.025, -0.014]} rotation={[-0.18, 0, 0]} scale={[1.05, 0.98, 1.02]} castShadow receiveShadow />
              <mesh geometry={GEO.hairBack} material={mats.hair} position={[0, 0.0, -0.015]} scale={[1.06, 0.98, 1.02]} castShadow />
              {(ch.hair === "spiky" || ch.hair === "messy" || ch.hair === "mohawk") && (
                <>
                  <mesh geometry={GEO.hairSpike} material={mats.hair} position={[-0.09, 0.275, 0.08]} rotation={[0.45, 0, 0.42]} scale={[1.05, 1.05, 1.05]} castShadow />
                  <mesh geometry={GEO.hairSpike} material={mats.hair} position={[0.02, 0.305, 0.06]} rotation={[0.32, 0, -0.15]} scale={[1.22, 1.25, 1.15]} castShadow />
                  <mesh geometry={GEO.hairSpike} material={mats.hair} position={[0.14, 0.255, 0.05]} rotation={[0.36, 0, -0.58]} scale={[1.0, 1.05, 1.0]} castShadow />
                  <mesh geometry={GEO.hairSpike} material={mats.hair} position={[-0.01, 0.225, 0.195]} rotation={[1.02, 0, 0.22]} scale={[0.85, 0.85, 0.85]} castShadow />
                  <mesh geometry={GEO.hairTuft} material={mats.hair} position={[-0.24, 0.08, -0.01]} scale={[0.48, 1.15, 0.82]} castShadow />
                  <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.24, 0.08, -0.01]} scale={[0.48, 1.15, 0.82]} castShadow />
                </>
              )}
              {(ch.hair === "bob" || ch.hair === "long") && (
                <>
                  {/* Sculpted framing side curtains behind cheekbones + high swept bangs + brass hairclip */}
                  <mesh geometry={GEO.hairCurtain} material={mats.hair} position={[-0.248, -0.02, -0.025]} rotation={[0, 0, 0.10]} scale={[1.0, ch.hair === "long" ? 1.55 : 1.05, 1.18]} castShadow />
                  <mesh geometry={GEO.hairCurtain} material={mats.hair} position={[0.248, -0.02, -0.025]} rotation={[0, 0, -0.10]} scale={[1.0, ch.hair === "long" ? 1.55 : 1.05, 1.18]} castShadow />
                  <mesh geometry={GEO.hairTuft} material={mats.hair} position={[-0.07, 0.215, 0.175]} scale={[1.55, 0.56, 0.62]} rotation={[0.18, 0, 0.20]} castShadow />
                  <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.10, 0.215, 0.165]} scale={[1.25, 0.52, 0.58]} rotation={[0.18, 0, -0.18]} castShadow />
                  <mesh geometry={GEO.hairClip} material={mats.brass} position={[0.155, 0.175, 0.225]} rotation={[0, 0.45, -0.22]} />
                </>
              )}
              {(ch.hair === "short" || ch.hair === "parted" || ch.hair === "old") && (
                <mesh geometry={GEO.hairTuft} material={mats.hair} position={[0.03, 0.215, 0.175]} scale={[1.75, 0.55, 0.65]} rotation={[0.15, 0, -0.12]} castShadow />
              )}
              {ch.hair === "curly" && (
                <>
                  {[-0.18, -0.06, 0.07, 0.18].map((hx, hi) => (
                    <mesh key={hi} geometry={GEO.hairTuft} material={mats.hair} position={[hx, 0.245 + (hi % 2) * 0.035, 0.12]} scale={1.0} castShadow />
                  ))}
                </>
              )}
              {(ch.hair === "ponytail" || ch.hair === "bun") && (
                <mesh
                  geometry={GEO.hairTuft}
                  material={mats.hair}
                  position={[0, ch.hair === "bun" ? 0.30 : 0.04, ch.hair === "bun" ? -0.06 : -0.31]}
                  scale={ch.hair === "bun" ? [1.15, 1.1, 1.1] : [0.95, 1.55, 1.05]}
                  castShadow
                />
              )}
            </group>
          )}

          {/* 3D Brass Spectacles / Glasses (NOINK so rims stay super clean & delicate!) */}
          {ch.glasses !== "none" && (
            <group position={[0, 0.022, 0.282]}>
              <mesh geometry={GEO.lensRing} material={ch.glasses === "sunglasses" ? mats.darkGlass : mats.brass} position={[-0.086, 0, 0]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
              <mesh geometry={GEO.lensRing} material={ch.glasses === "sunglasses" ? mats.darkGlass : mats.brass} position={[0.086, 0, 0]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
              <mesh geometry={GEO.bridge} material={mats.brass} position={[0, 0.010, 0]} rotation={[0, 0, Math.PI / 2]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
            </group>
          )}

          {/* Sculpted 3D Hats */}
          {ch.hat === "cap" && (
            <group position={[0, 0.07, 0]}>
              <mesh geometry={GEO.beanie} material={mats.hat} castShadow />
              <mesh geometry={GEO.capBrim} material={mats.hat} position={[0, 0.05, 0.16]} rotation={[0.12, Math.PI / 2, 0]} castShadow />
            </group>
          )}
          {ch.hat === "beanie" && (
            <group position={[0, 0.06, 0]}>
              <mesh geometry={GEO.beanie} material={mats.hat} castShadow />
              <mesh geometry={GEO.pom} material={mats.cream} position={[0, 0.31, -0.02]} castShadow />
            </group>
          )}
          {ch.hat === "hardhat" && (
            <group position={[0, 0.08, 0]}>
              <mesh geometry={GEO.beanie} material={mats.brass} scale={[1.06, 1.04, 1.06]} castShadow />
              <mesh geometry={GEO.capBrim} material={mats.brass} position={[0, 0.04, 0.10]} rotation={[0.08, Math.PI / 2, 0]} scale={[1.08, 1, 1.08]} castShadow />
            </group>
          )}
        </group>
      </group>

      {/* ---- Articulated 2-Bone 3D Arms & Sculpted Mitten Hands ---- */}
      {[
        { sh: lShoulder, ik: lArm, side: -1 },
        { sh: rShoulder, ik: rArm, side: 1 },
      ].map(({ sh, ik, side }) => (
        <group key={side}>
          <mesh geometry={GEO.joint} material={mats.outfit} position={sh} scale={0.062} castShadow />
          <LimbSegment a={sh} b={ik.mid} radius={0.052} material={mats.outfit} />
          <mesh geometry={GEO.joint} material={mats.outfitDark} position={ik.mid} scale={0.048} castShadow />
          <LimbSegment a={ik.mid} b={ik.end} radius={0.045} material={mats.outfit} />
          {/* Sculpted warm clay mitten hand + thumb */}
          <group position={ik.end}>
            <mesh geometry={GEO.handPalm} material={mats.skin} scale={[1, 0.92, 1.1]} castShadow />
            <mesh geometry={GEO.thumb} material={mats.skin} position={[-side * 0.042, 0.018, 0.024]} castShadow />
          </group>
        </group>
      ))}

      {/* ---- Optional 2D Motion Smear Accent Arc on Fast Comedic Beats ---- */}
      {showSmear && (
        <mesh
          geometry={GEO.smearArc}
          position={[0, shoulderY + 0.15, -0.05]}
          rotation={[0, 0, frame * 0.6]}
          ref={(m) => { if (m) m.layers.set(NOINK); }}
        >
          <meshBasicMaterial color="#fff4d6" transparent opacity={0.42} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
