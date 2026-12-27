// v37.2 Zero-Clone 16-Archetype Animated 2.5D Crowd Engine (3x Faster CI + Unique Characters!)
// ONE shared GPU CanvasTexture + ONE shared MeshBasicMaterial per archetype with
// 128 precomputed UV-cell PlaneGeometries (16 distinct characters x 8 animation frames):
// - Distinct body builds (slender, normal, stocky belly, compact kid)
// - Distinct skin tones (cream, warm peach, golden tan)
// - 10 hairstyles (short, spiky, bob, ponytail, bun/bui toc, afro, bangs, buzz, grandpa bald-sides, side-part)
// - Diverse hats/accessories (non la conical hat, backwards cap, visor, bucket hat, glasses, sunglasses, mustache)
// - Diverse outfits (marathon singlet, zip jacket, hoodie, striped tee, volunteer neon vest, photographer vest w/ camera, office shirt w/ tie, floral blouse)
// - Diverse props (Vietnamese flag, "CO LEN!"/"CHAY DI!"/"VO DICH!" chest placard, pom-poms, foam finger, water bottle)
import React, { useMemo } from "react";
import * as THREE from "three";
import type { Shot } from "../schema";
import { hashStr } from "../theme";
import { NOINK } from "./ink";
import { STAGE_W, worldOf, type Axes } from "./stage";

type CrowdSpec = NonNullable<Shot["crowd"]>;

const FRAMES = 8;
const CELL_SCALE = 1.5;
const CELL_W = Math.round(144 * CELL_SCALE); // 216px wide (2.25x sharper at 1080p!)
const CELL_H = Math.round(224 * CELL_SCALE); // 336px tall
const VARIANTS = 16;

type Archetype = {
  shirt: string;
  accent: string;
  shorts: string;
  hair: string;
  skin: string;
  hairStyle: "short" | "spiky" | "bob" | "ponytail" | "bun" | "afro" | "bangs" | "grandpa" | "buzz" | "wave";
  hat: "none" | "nonla" | "cap" | "capBack" | "visor" | "bucket" | "headband";
  outfit: "singlet" | "striped" | "hoodie" | "volunteer" | "camera" | "tie" | "jacket" | "floral";
  build: "normal" | "stocky" | "slender" | "kid";
  glasses: "none" | "round" | "shades";
  mustache: boolean;
  prop: "none" | "flagVN" | "flagGold" | "sign" | "pompom" | "foam" | "bottle";
  bib: string;
  expr: "determined" | "panting" | "shocked" | "cheer" | "laugh";
};

const RUNNER_ARCHETYPES: Archetype[] = [
  { shirt: "#e11d48", accent: "#fef08a", shorts: "#1e293b", hair: "#18141c", skin: "#fff5e8", hairStyle: "spiky", hat: "headband", outfit: "singlet", build: "slender", glasses: "none", mustache: false, prop: "none", bib: "014", expr: "determined" },
  { shirt: "#2563eb", accent: "#ffffff", shorts: "#0f172a", hair: "#3d261c", skin: "#ffe9d2", hairStyle: "ponytail", hat: "visor", outfit: "singlet", build: "normal", glasses: "none", mustache: false, prop: "none", bib: "027", expr: "panting" },
  { shirt: "#059669", accent: "#facc15", shorts: "#1e3a8a", hair: "#18141c", skin: "#f6d7bc", hairStyle: "buzz", hat: "capBack", outfit: "jacket", build: "stocky", glasses: "shades", mustache: true, prop: "none", bib: "042", expr: "shocked" },
  { shirt: "#ea580c", accent: "#fff7ed", shorts: "#1e293b", hair: "#523222", skin: "#fff5e8", hairStyle: "afro", hat: "none", outfit: "singlet", build: "normal", glasses: "none", mustache: false, prop: "none", bib: "073", expr: "panting" },
  { shirt: "#7c3aed", accent: "#fde047", shorts: "#111827", hair: "#1c1917", skin: "#ffe9d2", hairStyle: "bob", hat: "headband", outfit: "striped", build: "slender", glasses: "round", mustache: false, prop: "none", bib: "108", expr: "determined" },
  { shirt: "#eab308", accent: "#1e293b", shorts: "#1e293b", hair: "#6b7280", skin: "#f6d7bc", hairStyle: "grandpa", hat: "none", outfit: "singlet", build: "stocky", glasses: "round", mustache: true, prop: "none", bib: "125", expr: "shocked" },
  { shirt: "#0891b2", accent: "#fef08a", shorts: "#0f172a", hair: "#2d1f18", skin: "#fff5e8", hairStyle: "short", hat: "cap", outfit: "hoodie", build: "normal", glasses: "none", mustache: false, prop: "none", bib: "164", expr: "determined" },
  { shirt: "#ec4899", accent: "#ffffff", shorts: "#334155", hair: "#472c1e", skin: "#ffe9d2", hairStyle: "bun", hat: "none", outfit: "singlet", build: "slender", glasses: "shades", mustache: false, prop: "none", bib: "219", expr: "panting" },
  { shirt: "#16a34a", accent: "#ffffff", shorts: "#18181b", hair: "#18141c", skin: "#f6d7bc", hairStyle: "bangs", hat: "visor", outfit: "singlet", build: "normal", glasses: "none", mustache: false, prop: "bottle", bib: "256", expr: "determined" },
  { shirt: "#f97316", accent: "#1e293b", shorts: "#1e3a8a", hair: "#23252f", skin: "#fff5e8", hairStyle: "wave", hat: "none", outfit: "jacket", build: "normal", glasses: "none", mustache: false, prop: "none", bib: "304", expr: "shocked" },
  { shirt: "#4f46e5", accent: "#fde047", shorts: "#1e293b", hair: "#3d261c", skin: "#ffe9d2", hairStyle: "spiky", hat: "headband", outfit: "striped", build: "kid", glasses: "none", mustache: false, prop: "none", bib: "388", expr: "cheer" },
  { shirt: "#14b8a6", accent: "#fef08a", shorts: "#0f172a", hair: "#18141c", skin: "#f6d7bc", hairStyle: "ponytail", hat: "cap", outfit: "singlet", build: "slender", glasses: "none", mustache: false, prop: "none", bib: "412", expr: "determined" },
  { shirt: "#dc2626", accent: "#ffffff", shorts: "#1f2937", hair: "#523222", skin: "#fff5e8", hairStyle: "short", hat: "none", outfit: "tie", build: "stocky", glasses: "round", mustache: false, prop: "none", bib: "455", expr: "panting" },
  { shirt: "#d946ef", accent: "#fef08a", shorts: "#111827", hair: "#2d1f18", skin: "#ffe9d2", hairStyle: "afro", hat: "headband", outfit: "singlet", build: "normal", glasses: "shades", mustache: false, prop: "none", bib: "501", expr: "determined" },
  { shirt: "#0284c7", accent: "#facc15", shorts: "#1e293b", hair: "#18141c", skin: "#f6d7bc", hairStyle: "buzz", hat: "capBack", outfit: "hoodie", build: "normal", glasses: "none", mustache: false, prop: "none", bib: "618", expr: "shocked" },
  { shirt: "#84cc16", accent: "#1e293b", shorts: "#1e293b", hair: "#472c1e", skin: "#fff5e8", hairStyle: "bob", hat: "none", outfit: "singlet", build: "slender", glasses: "none", mustache: false, prop: "none", bib: "777", expr: "laugh" },
];

const SPECTATOR_ARCHETYPES: Archetype[] = [
  { shirt: "#f97316", accent: "#fef08a", shorts: "#1e293b", hair: "#18141c", skin: "#fff5e8", hairStyle: "short", hat: "none", outfit: "hoodie", build: "normal", glasses: "none", mustache: false, prop: "flagVN", bib: "", expr: "cheer" },
  { shirt: "#2563eb", accent: "#ffffff", shorts: "#334155", hair: "#3d261c", skin: "#ffe9d2", hairStyle: "ponytail", hat: "cap", outfit: "jacket", build: "slender", glasses: "shades", mustache: false, prop: "foam", bib: "", expr: "laugh" },
  { shirt: "#a3e635", accent: "#1e293b", shorts: "#1e293b", hair: "#18141c", skin: "#f6d7bc", hairStyle: "buzz", hat: "none", outfit: "volunteer", build: "normal", glasses: "none", mustache: false, prop: "sign", bib: "", expr: "cheer" },
  { shirt: "#db2777", accent: "#fde047", shorts: "#1e293b", hair: "#472c1e", skin: "#fff5e8", hairStyle: "bun", hat: "nonla", outfit: "floral", build: "stocky", glasses: "round", mustache: false, prop: "none", bib: "", expr: "laugh" },
  { shirt: "#7c3aed", accent: "#fef08a", shorts: "#111827", hair: "#2d1f18", skin: "#ffe9d2", hairStyle: "spiky", hat: "bucket", outfit: "striped", build: "kid", glasses: "none", mustache: false, prop: "pompom", bib: "", expr: "cheer" },
  { shirt: "#eab308", accent: "#1e293b", shorts: "#374151", hair: "#6b7280", skin: "#f6d7bc", hairStyle: "grandpa", hat: "none", outfit: "tie", build: "stocky", glasses: "round", mustache: true, prop: "flagGold", bib: "", expr: "cheer" },
  { shirt: "#0d9488", accent: "#ffffff", shorts: "#1f2937", hair: "#1c1917", skin: "#fff5e8", hairStyle: "bob", hat: "none", outfit: "camera", build: "normal", glasses: "shades", mustache: false, prop: "none", bib: "", expr: "shocked" },
  { shirt: "#dc2626", accent: "#fde047", shorts: "#1e293b", hair: "#523222", skin: "#ffe9d2", hairStyle: "afro", hat: "capBack", outfit: "hoodie", build: "normal", glasses: "none", mustache: false, prop: "sign", bib: "", expr: "laugh" },
  { shirt: "#38bdf8", accent: "#ffffff", shorts: "#1e3a8a", hair: "#18141c", skin: "#f6d7bc", hairStyle: "bangs", hat: "nonla", outfit: "floral", build: "slender", glasses: "none", mustache: false, prop: "flagVN", bib: "", expr: "cheer" },
  { shirt: "#65a30d", accent: "#fef08a", shorts: "#18181b", hair: "#23252f", skin: "#fff5e8", hairStyle: "wave", hat: "none", outfit: "volunteer", build: "normal", glasses: "none", mustache: false, prop: "bottle", bib: "", expr: "cheer" },
  { shirt: "#be123c", accent: "#fef08a", shorts: "#111827", hair: "#18141c", skin: "#ffe9d2", hairStyle: "ponytail", hat: "visor", outfit: "striped", build: "slender", glasses: "none", mustache: false, prop: "pompom", bib: "", expr: "laugh" },
  { shirt: "#4f46e5", accent: "#ffffff", shorts: "#1e293b", hair: "#472c1e", skin: "#f6d7bc", hairStyle: "short", hat: "bucket", outfit: "camera", build: "stocky", glasses: "round", mustache: true, prop: "none", bib: "", expr: "cheer" },
  { shirt: "#f59e0b", accent: "#1e293b", shorts: "#1e293b", hair: "#3d261c", skin: "#fff5e8", hairStyle: "bob", hat: "none", outfit: "jacket", build: "kid", glasses: "none", mustache: false, prop: "flagVN", bib: "", expr: "laugh" },
  { shirt: "#10b981", accent: "#fef08a", shorts: "#0f172a", hair: "#18141c", skin: "#ffe9d2", hairStyle: "spiky", hat: "cap", outfit: "hoodie", build: "normal", glasses: "shades", mustache: false, prop: "foam", bib: "", expr: "cheer" },
  { shirt: "#9333ea", accent: "#ffffff", shorts: "#1e293b", hair: "#523222", skin: "#f6d7bc", hairStyle: "bun", hat: "none", outfit: "floral", build: "normal", glasses: "round", mustache: false, prop: "sign", bib: "", expr: "cheer" },
  { shirt: "#e11d48", accent: "#facc15", shorts: "#111827", hair: "#18141c", skin: "#fff5e8", hairStyle: "buzz", hat: "nonla", outfit: "tie", build: "stocky", glasses: "none", mustache: true, prop: "flagGold", bib: "", expr: "laugh" },
];

const CHEER_SIGNS = ["CỐ LÊN!", "VÔ ĐỊCH!", "CHẠY ĐI!"];

function drawTaperedLimb(
  g: CanvasRenderingContext2D,
  x0: number, y0: number, jx: number, jy: number, x1: number, y1: number,
  wTop: number, wKnee: number, wBot: number, fill: string, outline = "#18131d",
) {
  const seg = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number) => {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    return [[ax + nx * wa, ay + ny * wa], [bx + nx * wb, by + ny * wb], [bx - nx * wb, by - ny * wb], [ax - nx * wa, ay - ny * wa]];
  };
  g.lineJoin = "round"; g.lineCap = "round";
  const t = seg(x0, y0, jx, jy, wTop * 0.5, wKnee * 0.5);
  const s = seg(jx, jy, x1, y1, wKnee * 0.48, wBot * 0.5);
  for (const [col, lw] of [[outline, 4.2], [fill, 0]] as const) {
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = lw;
    for (const poly of [t, s]) {
      g.beginPath(); g.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < 4; i++) g.lineTo(poly[i][0], poly[i][1]);
      g.closePath(); g.fill(); if (lw > 0) g.stroke();
    }
    g.beginPath(); g.arc(jx, jy, wKnee * 0.5 + (lw > 0 ? lw * 0.45 : 0), 0, Math.PI * 2); g.fill();
  }
}

function drawCapsuleLimb(
  g: CanvasRenderingContext2D,
  x0: number, y0: number, jx: number, jy: number, x1: number, y1: number,
  w: number, color: string, outline = "#18131d",
) {
  g.lineCap = "round"; g.lineJoin = "round";
  g.strokeStyle = outline; g.lineWidth = w + 5.0;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(jx, jy); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = color; g.lineWidth = w;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(jx, jy); g.lineTo(x1, y1); g.stroke();
}

function drawSneaker(g: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string, hasSock = true) {
  g.save(); g.translate(x, y); g.rotate(angle);
  if (hasSock) {
    g.fillStyle = "#f8fafc"; g.strokeStyle = "#18131d"; g.lineWidth = 2.6;
    g.beginPath(); g.roundRect(-5, -15, 10, 9, 2); g.fill(); g.stroke();
  }
  g.fillStyle = color; g.strokeStyle = "#18131d"; g.lineWidth = 3.2;
  g.beginPath(); g.roundRect(-9, -9, 25, 12, 5.5); g.fill(); g.stroke();
  g.fillStyle = "#f8fafc";
  g.beginPath(); g.roundRect(-10, -1, 27, 6, 3); g.fill(); g.stroke();
  g.strokeStyle = "#ffffff"; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(-2, -5); g.lineTo(9, -3); g.stroke();
  g.restore();
}

function solve2Bone(rx: number, ry: number, tx: number, ty: number, l1: number, l2: number, bendX: number): [number, number] {
  const dx = tx - rx, dy = ty - ry, raw = Math.hypot(dx, dy) || 1e-3;
  const d = Math.max(4, Math.min((l1 + l2) * 0.99, raw));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const along = l1 * cosA, perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ux = dx / raw, uy = dy / raw;
  let px = -uy, py = ux;
  if (px * bendX < 0) { px = -px; py = -py; }
  return [rx + ux * along + px * perp, ry + uy * along + py * perp];
}

function drawHairBack(g: CanvasRenderingContext2D, a: Archetype, sideView: boolean) {
  const ox = sideView ? -2 : 0;
  g.fillStyle = a.hair; g.strokeStyle = "#18131d"; g.lineWidth = 3.6;
  if (a.hairStyle === "bob") {
    g.beginPath(); g.ellipse(ox, 2, 31, 29, 0, Math.PI * 0.65, Math.PI * 2.35); g.fill(); g.stroke();
  } else if (a.hairStyle === "ponytail") {
    g.beginPath(); g.ellipse(ox - (sideView ? 25 : 22), -2, 13, 8, -0.45, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (a.hairStyle === "bun") {
    g.beginPath(); g.arc(ox - (sideView ? 12 : 0), -29, 11, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (a.hairStyle === "afro") {
    g.beginPath(); g.arc(ox, -6, 33, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

function drawHairFrontAndHat(g: CanvasRenderingContext2D, a: Archetype, sideView: boolean) {
  const ox = sideView ? -2 : 0;
  g.fillStyle = a.hair; g.strokeStyle = "#18131d"; g.lineWidth = 3.4;
  // Strictly keep top hair crown above y = -8 so eyes & smile always read crisply!
  if (a.hairStyle === "bob") {
    g.beginPath(); g.ellipse(ox, -13, 27, 13, 0, Math.PI * 0.96, Math.PI * 2.04); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(ox - 23, 0, 6.5, 16, 0.12, 0, Math.PI * 2); g.fill();
  } else if (a.hairStyle === "ponytail") {
    g.beginPath(); g.ellipse(ox, -13, 26, 13, 0, Math.PI * 0.96, Math.PI * 2.04); g.fill(); g.stroke();
  } else if (a.hairStyle === "bun") {
    g.beginPath(); g.ellipse(ox, -13, 26, 13, 0, Math.PI, Math.PI * 2); g.fill(); g.stroke();
  } else if (a.hairStyle === "afro") {
    g.beginPath(); g.ellipse(ox, -14, 28, 13, 0, Math.PI * 0.94, Math.PI * 2.06); g.fill(); g.stroke();
  } else if (a.hairStyle === "spiky") {
    g.beginPath();
    g.moveTo(-25, -11); g.lineTo(-18, -32); g.lineTo(-6, -22); g.lineTo(2, -34);
    g.lineTo(12, -22); g.lineTo(22, -30); g.lineTo(26, -11); g.closePath();
    g.fill(); g.stroke();
  } else if (a.hairStyle === "grandpa") {
    g.beginPath(); g.arc(-24, -1, 8.5, 0.3, Math.PI * 1.6); g.fill(); g.stroke();
    g.beginPath(); g.arc(24, -1, 8.5, -0.6, Math.PI * 0.8); g.fill(); g.stroke();
  } else if (a.hairStyle === "bangs" || a.hairStyle === "wave") {
    g.beginPath(); g.ellipse(ox, -13, 27, 14, -0.06, Math.PI * 0.96, Math.PI * 2.04); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(ox + 6, -15, 13, 6.5, 0.2, 0, Math.PI); g.fill();
  } else if (a.hairStyle === "buzz") {
    g.beginPath(); g.ellipse(ox, -15, 24, 9.5, 0, Math.PI, Math.PI * 2); g.fill(); g.stroke();
  } else {
    g.beginPath(); g.ellipse(ox, -13, 26, 13, 0, Math.PI * 0.96, Math.PI * 2.04); g.fill(); g.stroke();
  }

  // Hat layer
  if (a.hat === "nonla") {
    // Iconic Vietnamese conical bamboo hat (kept comfortably below sprite top!)
    g.fillStyle = "#f2d68b"; g.strokeStyle = "#18131d"; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(-38, -12); g.lineTo(0, -34); g.lineTo(38, -12); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = "#b08946"; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-22, -20); g.lineTo(22, -20); g.moveTo(-11, -27); g.lineTo(11, -27); g.stroke();
  } else if (a.hat === "headband") {
    g.fillStyle = a.accent === "#fef08a" ? "#facc15" : "#ef4444"; g.strokeStyle = "#18131d"; g.lineWidth = 2.4;
    g.fillRect(-26, -16, 52, 6); g.strokeRect(-26, -16, 52, 6);
  } else if (a.hat === "cap" || a.hat === "capBack") {
    const dir = a.hat === "capBack" ? -1 : 1;
    g.fillStyle = a.shirt; g.strokeStyle = "#18131d"; g.lineWidth = 3;
    g.beginPath(); g.arc(0, -12, 26, Math.PI, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#1e293b";
    g.fillRect(dir > 0 ? 4 : -32, -14, 28, 6); g.strokeRect(dir > 0 ? 4 : -32, -14, 28, 6);
  } else if (a.hat === "visor") {
    g.fillStyle = a.accent; g.strokeStyle = "#18131d"; g.lineWidth = 2.6;
    g.fillRect(-25, -16, 50, 6); g.strokeRect(-25, -16, 50, 6);
    g.fillStyle = "#0f172a"; g.beginPath(); g.roundRect(6, -14, 24, 6, 2); g.fill(); g.stroke();
  } else if (a.hat === "bucket") {
    g.fillStyle = "#e2d4b7"; g.strokeStyle = "#18131d"; g.lineWidth = 2.8;
    g.beginPath(); g.roundRect(-24, -27, 48, 16, 6); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(0, -12, 32, 6.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

function drawOutfitDetail(g: CanvasRenderingContext2D, a: Archetype, tw: number) {
  if (a.outfit === "striped") {
    g.fillStyle = "#ffffff";
    for (let y = -48; y < -10; y += 11) g.fillRect(-tw + 3, y, tw * 2 - 6, 4.5);
  } else if (a.outfit === "hoodie") {
    g.strokeStyle = "#f8fafc"; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-6, -54); g.lineTo(-6, -34); g.moveTo(6, -54); g.lineTo(6, -34); g.stroke();
    g.strokeStyle = "#18131d"; g.lineWidth = 2; g.beginPath(); g.roundRect(-14, -24, 28, 12, 4); g.stroke();
  } else if (a.outfit === "volunteer") {
    g.fillStyle = "#f8fafc";
    g.fillRect(-tw + 2, -26, tw * 2 - 4, 5);
    g.fillRect(-tw + 2, -38, tw * 2 - 4, 5);
  } else if (a.outfit === "tie") {
    g.fillStyle = "#dc2626"; g.strokeStyle = "#18131d"; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-4, -52); g.lineTo(4, -52); g.lineTo(6, -24); g.lineTo(0, -18); g.lineTo(-6, -24); g.closePath();
    g.fill(); g.stroke();
  } else if (a.outfit === "camera") {
    g.strokeStyle = "#111827"; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-12, -52); g.lineTo(0, -28); g.lineTo(12, -52); g.stroke();
    g.fillStyle = "#1e293b"; g.strokeStyle = "#18131d"; g.lineWidth = 2.2;
    g.beginPath(); g.roundRect(-10, -34, 20, 14, 3); g.fill(); g.stroke();
    g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(0, -27, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (a.outfit === "jacket") {
    g.strokeStyle = a.accent; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -56); g.lineTo(0, -2); g.stroke();
  } else if (a.outfit === "floral") {
    g.fillStyle = "#fef08a";
    for (const [fx, fy] of [[-10, -40], [8, -44], [-6, -22], [11, -26]]) {
      g.beginPath(); g.arc(fx, fy, 3.6, 0, Math.PI * 2); g.fill();
    }
  }
}

function paintVariantFrame(g: CanvasRenderingContext2D, ox: number, oy: number, kind: CrowdSpec["kind"], vi: number, fi: number) {
  const isRunner = kind === "runners";
  const a = (isRunner ? RUNNER_ARCHETYPES : SPECTATOR_ARCHETYPES)[vi % VARIANTS];
  const isWalker = kind === "market" || kind === "commuters" || kind === "students";
  const phase = (fi / FRAMES) * Math.PI * 2;
  const tw = a.build === "stocky" ? 28 : a.build === "slender" ? 20 : a.build === "kid" ? 19 : 23;
  const sc = a.build === "kid" ? 0.78 : a.build === "stocky" ? 1.04 : 1.0;

  g.save();
  g.translate(ox + CELL_W / 2, oy + CELL_H - 18 * CELL_SCALE);
  g.scale(sc * CELL_SCALE, sc * CELL_SCALE);

  if (isRunner) {
    const bob = Math.pow(Math.abs(Math.sin(phase)), 0.72) * 14 - (Math.cos(phase * 2) > 0.62 ? 4 : 0);
    const leanDeg = 19 + Math.sin(phase * 2) * 3.0;
    const footPose = (ph: number) => {
      const s = Math.sin(ph), c = Math.cos(ph);
      const x = s * 35 + (s < 0 ? s * 5 : 3);
      const swingUp = Math.pow(Math.max(0, -c), 0.68);
      return { x, y: -swingUp * 28, pitch: s < -0.35 && c >= -0.2 ? 0.48 : swingUp > 0.25 ? -0.46 * swingUp : s > 0.45 ? -0.20 : 0 };
    };
    const lf = footPose(phase), rf = footPose(phase + Math.PI);
    const hipY = -74 - bob;
    const lk = solve2Bone(-5, hipY, lf.x, lf.y - 6, 42, 42, 1);
    const rk = solve2Bone(5, hipY, rf.x, rf.y - 6, 42, 42, 1);

    g.strokeStyle = "rgba(255,255,255,0.48)"; g.lineCap = "round"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-48, hipY - 38); g.lineTo(-28, hipY - 38); g.moveTo(-54, hipY - 22); g.lineTo(-32, hipY - 22); g.stroke();

    drawTaperedLimb(g, -5, hipY, lk[0], lk[1], lf.x, lf.y - 8, 14, 11, 8, "#1c1826");
    drawSneaker(g, lf.x, lf.y - 3, lf.pitch, "#475569", true);
    drawTaperedLimb(g, 5, hipY, rk[0], rk[1], rf.x, rf.y - 8, 15, 11.5, 8.5, "#2b2436");
    drawSneaker(g, rf.x, rf.y - 3, rf.pitch, a.shirt, true);

    g.save();
    g.translate(0, hipY);
    g.rotate((leanDeg * Math.PI) / 180);

    const armSw = Math.sin(phase) * 26;
    drawCapsuleLimb(g, -tw * 0.7, -45, -tw * 0.78 + armSw * 0.35, -24, -3 + armSw, -22 - Math.max(0, armSw) * 0.5, 7.4, "#211b2a");
    g.fillStyle = "#211b2a"; g.beginPath(); g.arc(-3 + armSw, -22 - Math.max(0, armSw) * 0.5, 5.5, 0, Math.PI * 2); g.fill();

    g.fillStyle = a.shirt; g.strokeStyle = "#18131d"; g.lineWidth = 3.8;
    g.beginPath(); g.roundRect(-tw, -58, tw * 2, 60, a.build === "stocky" ? 26 : 21); g.fill(); g.stroke();
    drawOutfitDetail(g, a, tw);

    g.fillStyle = a.shorts;
    g.beginPath(); g.roundRect(-tw + 1, -13, (tw - 1) * 2, 21, 9); g.fill(); g.stroke();
    g.fillStyle = "#f8fafc"; g.fillRect(-tw + 3, -4, 4, 10);

    g.fillStyle = "#fffdf7"; g.strokeStyle = "#18131d"; g.lineWidth = 1.8;
    g.beginPath(); g.roundRect(-14, -40, 28, 20, 2); g.fill(); g.stroke();
    g.fillStyle = "#dc2626"; g.fillRect(-13, -39, 26, 5);
    g.fillStyle = "#18131d"; g.font = "900 10px sans-serif"; g.textAlign = "center"; g.fillText(a.bib, 2, -24);

    // 3/4 bean head + unique hair/hat/eyewear/mustache (back hair BEFORE skin so bob/afro never cover faces!)
    g.save();
    g.translate(5, -84);
    g.rotate((-leanDeg * 0.35 * Math.PI) / 180);
    drawHairBack(g, a, true);
    g.fillStyle = a.skin; g.strokeStyle = "#18131d"; g.lineWidth = 4;
    g.beginPath(); g.ellipse(0, 0, 27, 25, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.62)"; g.beginPath(); g.ellipse(-10, -11, 8, 4, -0.45, 0, Math.PI * 2); g.fill();
    drawHairFrontAndHat(g, a, true);
    if (a.glasses === "shades") {
      g.fillStyle = "#0f172a"; g.strokeStyle = "#facc15"; g.lineWidth = 1.8;
      g.beginPath(); g.roundRect(0, -6, 23, 10, 3); g.fill(); g.stroke();
    } else {
      g.fillStyle = "#18131d";
      g.beginPath(); g.arc(7, -1, a.expr === "shocked" ? 3.5 : 2.7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(17, -1, a.expr === "shocked" ? 3.3 : 2.6, 0, Math.PI * 2); g.fill();
      if (a.glasses === "round") {
        g.strokeStyle = "#18131d"; g.lineWidth = 2.0;
        g.beginPath(); g.arc(7, -1, 5.5, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(17, -1, 5.5, 0, Math.PI * 2); g.stroke();
      }
    }
    if (a.mustache) {
      g.fillStyle = a.hair; g.beginPath(); g.ellipse(12, 6, 8, 3, 0, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#18131d"; g.lineWidth = 2.4;
    if (a.expr === "panting") {
      g.fillStyle = "#e11d48"; g.beginPath(); g.ellipse(12, 12, 5.5, 4.2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (a.expr === "shocked") {
      g.beginPath(); g.arc(12, 12, 4.4, 0, Math.PI * 2); g.stroke();
    } else {
      g.beginPath(); g.arc(12, 10, 5.0, 0.15, Math.PI - 0.15); g.stroke();
    }
    if (fi % 2 === 0 && vi % 2 === 1) {
      g.fillStyle = "#38bdf8"; g.beginPath(); g.ellipse(-18, -2, 3.2, 4.8, -0.3, 0, Math.PI * 2); g.fill();
    }
    g.restore();

    const fhx = 4 - armSw, fhy = -22 - Math.max(0, -armSw) * 0.52;
    drawCapsuleLimb(g, tw * 0.65, -45, tw * 0.72 - armSw * 0.3, -24, fhx, fhy, 7.6, "#1b1623");
    g.fillStyle = "#1b1623"; g.beginPath(); g.arc(fhx, fhy, 5.5, 0, Math.PI * 2); g.fill();
    if (a.prop === "bottle") {
      g.fillStyle = "#38bdf8"; g.strokeStyle = "#18131d"; g.lineWidth = 2;
      g.beginPath(); g.roundRect(fhx - 3, fhy - 12, 8, 13, 2); g.fill(); g.stroke();
    }
    g.restore();
  } else {
    const bounce = kind === "spectators" ? Math.abs(Math.sin(phase + vi * 0.9)) * 7 : Math.abs(Math.sin(phase)) * 2.5;
    const walkSw = isWalker ? Math.sin(phase) * 14 : 0;
    const hipY = -72 - bounce;

    drawTaperedLimb(g, -9, hipY, -9 + walkSw * 0.4, -36, -10 + walkSw, -6, 12, 9.5, 7.5, "#1f1a28");
    drawSneaker(g, -10 + walkSw, -3, 0, "#334155", false);
    drawTaperedLimb(g, 9, hipY, 9 - walkSw * 0.4, -36, 10 - walkSw, -6, 12, 9.5, 7.5, "#282133");
    drawSneaker(g, 10 - walkSw, -3, 0, "#475569", false);

    g.save(); g.translate(0, hipY);
    g.fillStyle = a.shirt; g.strokeStyle = "#18131d"; g.lineWidth = 4;
    g.beginPath(); g.roundRect(-tw, -58, tw * 2, 62, a.build === "stocky" ? 26 : 21); g.fill(); g.stroke();
    drawOutfitDetail(g, a, tw);

    if (kind === "spectators") {
      const wave = Math.sin(phase + vi * 1.1) * 10;
      if (a.prop === "sign") {
        const txt = CHEER_SIGNS[vi % CHEER_SIGNS.length];
        drawCapsuleLimb(g, -tw + 3, -44, -tw - 8, -34, -22, -44 + wave * 0.25, 7, "#1b1623");
        drawCapsuleLimb(g, tw - 3, -44, tw + 8, -34, 22, -44 + wave * 0.25, 7, "#1b1623");
        g.save(); g.translate(0, -32 + wave * 0.22);
        g.fillStyle = "#fef3c7"; g.strokeStyle = "#18131d"; g.lineWidth = 3;
        g.beginPath(); g.roundRect(-42, -16, 84, 30, 6); g.fill(); g.stroke();
        g.fillStyle = "#dc2626"; g.font = "900 13px sans-serif"; g.textAlign = "center"; g.fillText(txt, 0, 4);
        g.restore();
      } else {
        drawCapsuleLimb(g, -tw + 4, -46, -tw - 10, -64 + wave * 0.4, -tw - 6 + wave * 0.5, -82 - Math.abs(wave) * 0.25, 7, "#1b1623");
        drawCapsuleLimb(g, tw - 4, -46, tw + 10, -64 - wave * 0.4, tw + 6 + wave * 0.5, -82 + Math.abs(wave) * 0.25, 7, "#1b1623");
        const fx = tw + 7 + wave * 0.5, fy = -82 + Math.abs(wave) * 0.25;
        if (a.prop === "flagVN" || a.prop === "flagGold") {
          g.strokeStyle = "#4b3828"; g.lineWidth = 3.5;
          g.beginPath(); g.moveTo(fx, fy + 8); g.lineTo(fx + 5, fy - 30); g.stroke();
          g.fillStyle = a.prop === "flagVN" ? "#da251d" : "#facc15"; g.strokeStyle = "#18131d"; g.lineWidth = 2.4;
          g.beginPath(); g.moveTo(fx + 5, fy - 29); g.quadraticCurveTo(fx + 20, fy - 34 + wave * 0.3, fx + 34, fy - 26);
          g.lineTo(fx + 32, fy - 11); g.quadraticCurveTo(fx + 18, fy - 18 + wave * 0.3, fx + 4, fy - 11); g.closePath();
          g.fill(); g.stroke();
          if (a.prop === "flagVN") { g.fillStyle = "#ffde00"; g.beginPath(); g.arc(fx + 18, fy - 21, 4, 0, Math.PI * 2); g.fill(); }
        } else if (a.prop === "pompom") {
          for (const [px, py] of [[-tw - 6 + wave * 0.5, -82 - Math.abs(wave) * 0.25], [fx, fy]]) {
            g.fillStyle = a.accent; g.strokeStyle = "#18131d"; g.lineWidth = 2;
            g.beginPath(); g.arc(px, py, 11, 0, Math.PI * 2); g.fill(); g.stroke();
          }
        } else if (a.prop === "foam") {
          g.fillStyle = "#ef4444"; g.strokeStyle = "#18131d"; g.lineWidth = 2.4;
          g.beginPath(); g.roundRect(fx - 7, fy - 22, 16, 22, 5); g.fill(); g.stroke();
          g.fillStyle = "#fef08a"; g.font = "900 9px sans-serif"; g.textAlign = "center"; g.fillText("#1", fx + 1, fy - 7);
        }
      }
    } else {
      const swing = Math.sin(phase) * 14;
      drawCapsuleLimb(g, -tw + 4, -46, -tw, -22, -tw + 4 + swing * 0.5, -4, 7, "#1b1623");
      drawCapsuleLimb(g, tw - 4, -46, tw, -22, tw - 4 - swing * 0.5, -4, 7, "#1b1623");
    }

    g.save(); g.translate(0, -84);
    drawHairBack(g, a, false);
    g.fillStyle = a.skin; g.strokeStyle = "#18131d"; g.lineWidth = 4;
    g.beginPath(); g.ellipse(0, 0, 26, 25, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.58)"; g.beginPath(); g.ellipse(-10, -10, 7.5, 3.6, -0.45, 0, Math.PI * 2); g.fill();
    drawHairFrontAndHat(g, a, false);
    if (a.glasses === "shades") {
      g.fillStyle = "#0f172a"; g.strokeStyle = "#facc15"; g.lineWidth = 1.8;
      g.beginPath(); g.roundRect(-18, -7, 36, 10, 3); g.fill(); g.stroke();
    } else {
      g.fillStyle = "#18131d";
      g.beginPath(); g.arc(-8, -2, 3.0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(8, -2, 3.0, 0, Math.PI * 2); g.fill();
      if (a.glasses === "round") {
        g.strokeStyle = "#18131d"; g.lineWidth = 2.0;
        g.beginPath(); g.arc(-8, -2, 6, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(8, -2, 6, 0, Math.PI * 2); g.stroke();
      }
    }
    if (a.mustache) { g.fillStyle = a.hair; g.beginPath(); g.ellipse(0, 5, 10, 3, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = "#18131d"; g.lineWidth = 2.6;
    if (a.expr === "laugh") { g.fillStyle = "#e11d48"; g.beginPath(); g.arc(0, 8, 7, 0, Math.PI); g.closePath(); g.fill(); g.stroke(); }
    else if (a.expr === "shocked") { g.beginPath(); g.arc(0, 10, 4.5, 0, Math.PI * 2); g.stroke(); }
    else { g.beginPath(); g.arc(0, 8, 7, 0.15, Math.PI - 0.15); g.stroke(); }
    g.restore();

    g.restore();
  }
  g.restore();
}

const MAT_CACHE = new Map<string, THREE.MeshBasicMaterial>();
const CELL_GEOS: THREE.PlaneGeometry[] = (() => {
  const list: THREE.PlaneGeometry[] = [];
  for (let vi = 0; vi < VARIANTS; vi++) {
    for (let fi = 0; fi < FRAMES; fi++) {
      const geo = new THREE.PlaneGeometry(1.08, 1.68);
      geo.translate(0, 0.84 - 0.13, 0);
      const u0 = fi / FRAMES, u1 = (fi + 1) / FRAMES;
      const v0 = 1 - (vi + 1) / VARIANTS, v1 = 1 - vi / VARIANTS;
      const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
      uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
      uv.needsUpdate = true;
      list.push(geo);
    }
  }
  return list;
})();

function getCrowdMaterial(kind: CrowdSpec["kind"]): THREE.MeshBasicMaterial {
  const key = `crowd372:${kind}`;
  const existing = MAT_CACHE.get(key);
  if (existing) return existing;
  const cv = document.createElement("canvas");
  cv.width = FRAMES * CELL_W;
  cv.height = VARIANTS * CELL_H;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, cv.width, cv.height);
  for (let vi = 0; vi < VARIANTS; vi++) {
    for (let fi = 0; fi < FRAMES; fi++) {
      paintVariantFrame(g, fi * CELL_W, vi * CELL_H, kind, vi, fi);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false,
  });
  MAT_CACHE.set(key, mat);
  return mat;
}

const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.36, 14);
SHARED_SHADOW_GEO.rotateX(-Math.PI / 2);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: "#1b1428", transparent: true, opacity: 0.30, depthWrite: false,
});

type CrowdMember = {
  id: number; kind: CrowdSpec["kind"]; variant: number; baseX: number; z: number;
  speed: number; dir: 1 | -1; scale: number; phaseOffset: number;
};

export const Crowd3D: React.FC<{
  crowd: CrowdSpec; axes: Axes; camPos: [number, number, number]; t: number; shotSeed: number;
}> = ({ crowd, axes, camPos, t, shotSeed }) => {
  const members = useMemo<CrowdMember[]>(() => {
    const out: CrowdMember[] = [];
    const total = Math.max(4, Math.min(36, crowd.count));
    const spread = crowd.spreadX ?? (crowd.kind === "runners" ? 24 : 18);
    const center = crowd.centerX ?? 0;

    const addRunners = (n: number, startId: number) => {
      for (let i = 0; i < n; i++) {
        const s = hashStr(`cr_r_${shotSeed}_${i}`);
        const s2 = hashStr(`cr_r2_${shotSeed}_${i}`);
        const frac = n === 1 ? 0.5 : i / (n - 1);
        const dir: 1 | -1 = crowd.direction === "left" ? -1 : crowd.direction === "mixed" && i % 4 === 3 ? -1 : 1;
        out.push({
          id: startId + i, kind: "runners",
          variant: (i * 5 + Math.floor(s * 3)) % VARIANTS,
          baseX: center - spread * 0.5 + frac * spread + (s2 - 0.5) * 2.2,
          z: Math.min(crowd.zMax ?? 0.44, (crowd.zMin ?? 0.08) + ((i * 0.37 + s2 * 0.25) % 0.34)),
          speed: (crowd.speed ?? 4.35) * (0.76 + s * 0.42),
          dir, scale: 0.88 + s * 0.16, phaseOffset: s2 * FRAMES,
        });
      }
    };

    const addSpectators = (n: number, startId: number, kindOverride: CrowdSpec["kind"] = "spectators") => {
      for (let i = 0; i < n; i++) {
        const s = hashStr(`cr_s_${shotSeed}_${i}`);
        const s2 = hashStr(`cr_s2_${shotSeed}_${i}`);
        const frac = n === 1 ? 0.5 : i / (n - 1);
        const zLo = kindOverride === "spectators" ? -1.14 : 0.02;
        const zHi = kindOverride === "spectators" ? -0.88 : 0.36;
        out.push({
          id: startId + i, kind: kindOverride,
          variant: (i * 5 + Math.floor(s * 3)) % VARIANTS,
          baseX: center - spread * 0.52 + frac * spread * 1.04 + (s2 - 0.5) * 0.7,
          z: zLo + s * (zHi - zLo),
          speed: kindOverride === "spectators" ? 0 : (crowd.speed ?? 1.4) * (0.75 + s * 0.4),
          dir: s2 > 0.5 ? 1 : -1, scale: 0.94 + s * 0.12, phaseOffset: s * FRAMES,
        });
      }
    };

    if (crowd.kind === "runners") {
      if (crowd.area === "both") {
        const nRun = Math.max(4, Math.round(total * 0.55));
        addRunners(nRun, 0);
        addSpectators(total - nRun, nRun, "spectators");
      } else if (crowd.area === "sidelines") addSpectators(total, 0, "spectators");
      else addRunners(total, 0);
    } else if (crowd.kind === "spectators") addSpectators(total, 0, "spectators");
    else addSpectators(total, 0, crowd.kind);
    return out;
  }, [crowd.area, crowd.centerX, crowd.count, crowd.direction, crowd.kind, crowd.speed, crowd.spreadX, crowd.zMax, crowd.zMin, shotSeed]);

  const runnerMat = useMemo(() => (members.some((m) => m.kind === "runners") ? getCrowdMaterial("runners") : null), [members]);
  const specKind = members.find((m) => m.kind !== "runners")?.kind ?? "spectators";
  const specMat = useMemo(() => (members.some((m) => m.kind !== "runners") ? getCrowdMaterial(specKind) : null), [members, specKind]);
  const spread = crowd.spreadX ?? (crowd.kind === "runners" ? 24 : 18);
  const center = crowd.centerX ?? 0;

  return (
    <group name="crowd3d">
      {members.map((m) => {
        const isRun = m.kind === "runners";
        const travel = m.speed > 0 ? m.dir * m.speed * t : 0;
        const wrappedOffset = m.speed > 0
          ? ((((m.baseX + travel - (center - spread * 0.5)) % spread) + spread) % spread) + (center - spread * 0.5)
          : m.baseX;
        const storyX = 0.5 + wrappedOffset / STAGE_W;
        const foot = worldOf(axes, storyX, m.z, m.kind === "spectators" ? 0.09 : 0);
        const yaw = Math.atan2(camPos[0] - foot[0], camPos[2] - foot[2]);
        const fpsAnim = isRun ? 15 : 8;
        const fi = (Math.floor(t * fpsAnim + m.phaseOffset) % FRAMES + FRAMES) % FRAMES;
        const mat = isRun ? runnerMat : specMat;
        if (!mat) return null;
        const geo = CELL_GEOS[m.variant * FRAMES + fi];
        const shadowPulse = isRun ? 1 - Math.abs(Math.sin((fi / FRAMES) * Math.PI)) * 0.22 : 1;

        return (
          <group key={m.id} position={foot}>
            <mesh geometry={SHARED_SHADOW_GEO} material={SHARED_SHADOW_MAT} position={[0, 0.015, 0]} scale={[m.scale * shadowPulse, 1, m.scale * 0.6 * shadowPulse]} userData={{ [NOINK]: true }} />
            <mesh geometry={geo} material={mat} rotation={[0, yaw, 0]} scale={[m.dir < 0 && isRun ? -m.scale : m.scale, m.scale, m.scale]} userData={{ [NOINK]: true }} />
          </group>
        );
      })}
    </group>
  );
};
