import { partMatrix } from "./partMotion";
// Draws one location from its JSON: painterly textured world, stylized two-tone + warm point lights,
// crisp InkPass outlines, atmospheric sky/stars/soft clouds, and native .glb/.gltf Blender model loader.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { continueRender, delayRender, staticFile } from "remotion";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { INK } from "../theme";
import { FONT_FAMILY, fontReady } from "../font";
import type { QaPass } from "../schema";
import { RNG, fbm, groundHeight, scatterPlacements, smooth, type Terrain } from "./layout";
import type { LocationData, Objects, Part } from "./schema";
import { aimCamera, sceneryOf, type Extra, type View } from "./stage";
import { articulateExtras, inferRoomWallMeta } from "./articulate";
import { CHAR, TONE, twoTone } from "./shade";
import { inferLightPreset, isNightLight, isWarmMagicLight, LIGHTS, LOOK, type LightName } from "./lights";
import { NOINK } from "./ink";

const DPR = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
export const SHADE_DEPTH = 0.62;
const RIM = 1.1;
export const CANVAS = {
  shadows: "soft" as const,
  flat: false,
  dpr: DPR,
  gl: { antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0 },
  camera: { near: 0.1, far: 3000 },
};
const SHADOW_MAP = DPR < 0.6 ? 2048 : 4096;

const SW_GL_CACHE = new WeakMap<THREE.WebGLRenderer, boolean>();
let lastDetectedSoftGl = false;
/** Detects CPU software WebGL (SwiftShader/llvmpipe) so headless CI renders stay fast without degrading GPU builds. */
export function isSoftwareWebGL(gl: THREE.WebGLRenderer): boolean {
  const cached = SW_GL_CACHE.get(gl);
  if (cached !== undefined) return cached;
  let soft = false;
  try {
    const ctx = gl.getContext();
    const dbg = ctx.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER) ?? "",
    );
    soft = /swiftshader|llvmpipe|software|mesa offscreen|lavapipe/i.test(renderer);
  } catch {
    soft = false;
  }
  SW_GL_CACHE.set(gl, soft);
  if (soft) lastDetectedSoftGl = true;
  return soft;
}
const texAniso = (want: number): number => (lastDetectedSoftGl ? Math.min(8, want) : want);

const CACHE = new Map<string, unknown>();
const once = <T,>(key: string, make: () => T): T => {
  if (!CACHE.has(key)) CACHE.set(key, make());
  return CACHE.get(key) as T;
};

// ---------------------------------------------------------------- photorealistic painterly surface textures (rich albedo + paired bump relief)
const patternTexture = (pattern: string, tile: number) =>
  once(`pat28:${pattern}:${tile}`, () => {
    const S = 512, c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const r = RNG(pattern.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17));
    g.fillStyle = "#f4f3ef";
    g.fillRect(0, 0, S, S);
    const inkLine = "rgba(32,20,28,0.50)";
    const hiLine = "rgba(255,252,244,0.24)";
    const shadeRect = (x: number, y: number, w: number, h: number, amt: number) => {
      g.fillStyle = r() > 0.5 ? `rgba(255,252,246,${(r() * amt).toFixed(3)})` : `rgba(30,20,28,${(r() * amt).toFixed(3)})`;
      g.fillRect(x, y, w, h);
    };
    const tiled = (draw: (ox: number, oy: number) => void) => {
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) draw(ox, oy);
    };

    if (pattern === "planks") {
      const rows = 6, h = S / rows;
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        const off = r() * S;
        for (let k = 0; k < 2; k++) {
          const x = (off + (k * S) / 2) % S;
          const v = (r() - 0.5) * 0.28;
          const fill = v > 0 ? `rgba(255,246,232,${v.toFixed(3)})` : `rgba(46,24,12,${(-v).toFixed(3)})`;
          g.fillStyle = fill;
          g.fillRect(x, y0, S / 2, h);
          g.fillRect(x - S, y0, S / 2, h);
          // Layered fine hardwood fibers along each board
          for (let s = 0; s < 14; s++) {
            const gy = y0 + 5 + r() * (h - 10);
            g.strokeStyle = r() > 0.34 ? "rgba(44,24,12,0.16)" : "rgba(255,248,236,0.14)";
            g.lineWidth = 1.0 + r() * 1.8;
            g.beginPath();
            g.moveTo(x - S, gy);
            g.bezierCurveTo(x - S + S * 0.3, gy + (r() - 0.5) * 6, x - S + S * 0.7, gy + (r() - 0.5) * 6, x + S, gy);
            g.stroke();
          }
          if (r() > 0.5) {
            const kx = (x + 40 + r() * (S / 2 - 80)) % S, ky = y0 + h * (0.28 + r() * 0.44);
            g.strokeStyle = "rgba(40,22,12,0.26)";
            g.lineWidth = 1.8;
            g.beginPath(); g.ellipse(kx, ky, 15 + r() * 12, 4 + r() * 3, 0, 0, Math.PI * 2); g.stroke();
            g.beginPath(); g.ellipse(kx, ky, 7 + r() * 4, 2 + r() * 1.5, 0, 0, Math.PI * 2); g.stroke();
          }
          // Vertical plank butt joint + subtle nail dots
          g.fillStyle = inkLine;
          g.fillRect(x, y0, 3.5, h);
          g.fillStyle = "rgba(28,18,14,0.42)";
          g.beginPath(); g.arc((x + 12) % S, y0 + h * 0.25, 2.2, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc((x + 12) % S, y0 + h * 0.75, 2.2, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = inkLine;
        g.fillRect(0, y0, S, 3.5);
        g.fillStyle = hiLine;
        g.fillRect(0, y0 + 3.5, S, 2.5);
      }
    } else if (pattern === "wood_fine") {
      // Satin furniture & trim wood grain (smooth cathedral rings + warm micro-fibers, zero plank seams)
      const grad = g.createLinearGradient(0, 0, S, S);
      grad.addColorStop(0, "#faf6f0");
      grad.addColorStop(0.5, "#f0e9df");
      grad.addColorStop(1, "#e7dfd3");
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);
      for (let s = 0; s < 56; s++) {
        const y0 = (s / 56) * S + (r() - 0.5) * 6;
        const amp = 4 + r() * 10;
        g.strokeStyle = r() > 0.42 ? "rgba(62,36,18,0.12)" : "rgba(255,250,242,0.14)";
        g.lineWidth = 1.1 + r() * 2.2;
        tiled((ox, oy) => {
          g.beginPath();
          g.moveTo(ox, y0 + oy);
          g.bezierCurveTo(ox + S * 0.33, y0 + oy + amp, ox + S * 0.66, y0 + oy - amp, ox + S, y0 + oy);
          g.stroke();
        });
      }
      // Subtle wood pores
      for (let i = 0; i < 420; i++) {
        g.fillStyle = "rgba(52,30,16,0.10)";
        g.fillRect(r() * S, r() * S, 6 + r() * 14, 1.2);
      }
    } else if (pattern === "bricks") {
      // v55 Calm 2x larger muted terracotta courtyard pavers (low contrast, gentle warm-clay variation, soft recessed grout!)
      const rows = 4, cols = 2, h = S / rows, w = S / cols;
      g.fillStyle = "#f2ede7";
      g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        for (let i = -1; i <= cols; i++) {
          const x = i * w + (j % 2 ? w / 2 : 0);
          const v = (r() - 0.5) * 0.11;
          g.fillStyle = v > 0 ? `rgba(255,242,226,${v.toFixed(3)})` : `rgba(68,44,36,${(-v).toFixed(3)})`;
          g.fillRect(x, y0, w, h);
          // Subtle soft bevel highlight & calm underside lip
          g.fillStyle = "rgba(255,248,238,0.10)";
          g.fillRect(x + 7, y0 + 7, w - 14, 5);
          g.fillStyle = "rgba(42,26,28,0.10)";
          g.fillRect(x + 7, y0 + h - 8, w - 14, 5);
          // Light weathered clay speckles (subtle, never noisy)
          for (let d = 0; d < 7; d++) {
            g.fillStyle = r() > 0.45 ? "rgba(56,36,30,0.06)" : "rgba(255,246,236,0.06)";
            g.fillRect(x + 12 + r() * (w - 24), y0 + 12 + r() * (h - 24), 4 + r() * 8, 3 + r() * 5);
          }
          // Soft muted clay-plum mortar joint
          g.fillStyle = "rgba(90,62,56,0.34)";
          g.fillRect(x, y0, 4, h);
          g.fillStyle = "rgba(220,206,192,0.22)";
          g.fillRect(x + 4, y0, 2, h);
        }
        g.fillStyle = "rgba(90,62,56,0.36)";
        g.fillRect(0, y0, S, 4.5);
        g.fillStyle = "rgba(220,206,192,0.22)";
        g.fillRect(0, y0 + 4.5, S, 2);
      }
    } else if (pattern === "tiles") {
      const n = 2, sz = S / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = i * sz, y = j * sz;
          shadeRect(x, y, sz, sz, 0.14);
          // Soft mottled stone mineral depth
          for (let m = 0; m < 6; m++) {
            const mx = x + 20 + r() * (sz - 40), my = y + 20 + r() * (sz - 40), mr = 24 + r() * 44;
            const gr = g.createRadialGradient(mx, my, 0, mx, my, mr);
            gr.addColorStop(0, r() > 0.5 ? "rgba(255,252,246,0.06)" : "rgba(32,26,38,0.06)");
            gr.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = gr;
            g.fillRect(x, y, sz, sz);
          }
          for (let k = 0; k < 85; k++) {
            const q = 1.4 + r() * 3.0;
            g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(30,24,34,0.09)";
            g.fillRect(x + 6 + r() * (sz - 12), y + 6 + r() * (sz - 12), q, q);
          }
          g.fillStyle = "rgba(255,255,255,0.20)";
          g.fillRect(x + 4, y + 4, sz - 8, 3.5);
          g.fillRect(x + 4, y + 4, 3.5, sz - 8);
          g.fillStyle = "rgba(28,22,34,0.14)";
          g.fillRect(x + 4, y + sz - 7, sz - 8, 3);
        }
      }
      g.fillStyle = "rgba(32,24,34,0.46)";
      g.fillRect(0, 0, S, 4.5); g.fillRect(0, S / 2, S, 4.5); g.fillRect(0, 0, 4.5, S); g.fillRect(S / 2, 0, 4.5, S);
    } else if (pattern === "checker") {
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          const x = (i * S) / 2, y = (j * S) / 2;
          if ((i + j) % 2 === 0) {
            g.fillStyle = "rgba(36,26,38,0.12)";
            g.fillRect(x, y, S / 2, S / 2);
          } else {
            shadeRect(x, y, S / 2, S / 2, 0.08);
          }
          for (let k = 0; k < 40; k++) {
            g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(30,22,32,0.07)";
            g.fillRect(x + 6 + r() * (S / 2 - 12), y + 6 + r() * (S / 2 - 12), 2.5, 2.5);
          }
          g.fillStyle = "rgba(255,255,255,0.15)";
          g.fillRect(x + 4, y + 4, S / 2 - 8, 3);
        }
      }
      g.fillStyle = "rgba(36,26,38,0.38)";
      g.fillRect(0, 0, S, 4); g.fillRect(0, S / 2, S, 4); g.fillRect(0, 0, 4, S); g.fillRect(S / 2, 0, 4, S);
    } else if (pattern === "siding") {
      const rows = 6, h = S / rows;
      for (let j = 0; j < rows; j++) {
        const y = j * h;
        const grad = g.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, "rgba(255,252,246,0.14)");
        grad.addColorStop(0.72, "rgba(0,0,0,0.02)");
        grad.addColorStop(1, "rgba(34,22,30,0.26)");
        g.fillStyle = grad;
        g.fillRect(0, y, S, h);
        for (let s = 0; s < 6; s++) {
          g.fillStyle = "rgba(40,28,22,0.07)";
          g.fillRect(0, y + 6 + r() * (h - 12), S, 1.4);
        }
        g.fillStyle = "rgba(32,20,28,0.44)";
        g.fillRect(0, y, S, 5);
      }
    } else if (pattern === "shingles") {
      // v57 Calm hand-painted cel roof tiles (lower contrast, warm painted rhythm matching v55/Claude)
      const rows = 5, h = S / rows, w = S / 5;
      for (let j = 0; j < rows; j++) {
        const y = j * h;
        for (let i = -1; i < 6; i++) {
          const x = i * w + (j % 2 ? w / 2 : 0);
          shadeRect(x, y, w, h, 0.12);
          g.fillStyle = "rgba(255,248,236,0.12)";
          g.fillRect(x + 5, y + 6, w - 10, 4);
          g.fillStyle = "rgba(32,20,28,0.14)";
          g.fillRect(x + 5, y + h - 8, w - 10, 6);
          g.fillStyle = "rgba(36,22,32,0.34)";
          g.fillRect(x, y, 3, h);
        }
        g.fillStyle = "rgba(36,22,32,0.38)";
        g.fillRect(0, y, S, 4);
      }
    } else if (pattern === "stucco" || pattern === "plaster_wall") {
      // Realistic weathered architectural plaster/stucco with soft ambient clouds, rainwater streaks & mineral grain
      for (let i = 0; i < 42; i++) {
        const x = r() * S, y = r() * S, rad = 44 + r() * 78;
        const lightWash = r() > 0.48;
        tiled((ox, oy) => {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          gr.addColorStop(0, lightWash ? "rgba(255,250,240,0.048)" : "rgba(38,28,40,0.052)");
          gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        });
      }
      // Subtle vertical weathering / rain drip patina
      for (let i = 0; i < 18; i++) {
        const x = r() * S, w = 8 + r() * 24, len = 90 + r() * 220, y = r() * S;
        tiled((ox, oy) => {
          const gr = g.createLinearGradient(x + ox, y + oy, x + ox, y + oy + len);
          gr.addColorStop(0, "rgba(36,30,38,0.055)");
          gr.addColorStop(1, "rgba(36,30,38,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox, y + oy, w, len);
        });
      }
      for (let i = 0; i < 1300; i++) {
        const x = r() * S, y = r() * S, q = 1.2 + r() * 2.5;
        g.fillStyle = r() > 0.48 ? "rgba(255,252,246,0.085)" : "rgba(32,24,36,0.095)";
        g.fillRect(x, y, q, q);
      }
    } else if (pattern === "asphalt") {
      // Multi-scale photorealistic urban tarmac (macro wear patches + medium aggregate pebbles + hairline tar cracks)
      g.fillStyle = "#ecebf0";
      g.fillRect(0, 0, S, S);
      // Macro weathered road patina & damp patches (reads clearly even at 4-10m grazing angle!)
      for (let i = 0; i < 36; i++) {
        const x = r() * S, y = r() * S, rad = 46 + r() * 88;
        const dark = r() > 0.42;
        tiled((ox, oy) => {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          gr.addColorStop(0, dark ? "rgba(18,16,28,0.20)" : "rgba(255,254,248,0.14)");
          gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        });
      }
      // Subtle weathered concrete/tarmac expansion seam
      g.fillStyle = "rgba(18,16,26,0.22)";
      g.fillRect(0, Math.floor(S * 0.5), S, 3);
      g.fillStyle = "rgba(255,255,255,0.10)";
      g.fillRect(0, Math.floor(S * 0.5) + 3, S, 2);
      // Medium stone aggregate chips (prevents mipmaps averaging asphalt back to flat plastic grey)
      for (let i = 0; i < 620; i++) {
        const x = r() * S, y = r() * S, w = 4 + r() * 8, h = 3 + r() * 6;
        const t = r();
        g.fillStyle = t > 0.55 ? "rgba(255,252,246,0.22)" : t > 0.20 ? "rgba(20,18,30,0.26)" : "rgba(128,124,140,0.20)";
        g.fillRect(x, y, w, h);
      }
      // Dense fine quartz/basalt grit
      for (let i = 0; i < 2800; i++) {
        const x = r() * S, y = r() * S, q = 1.6 + r() * 2.8;
        const t = r();
        g.fillStyle = t > 0.54 ? "rgba(255,253,246,0.24)" : t > 0.22 ? "rgba(14,12,22,0.30)" : "rgba(140,136,150,0.20)";
        g.fillRect(x, y, q, q);
      }
      // Authentic branching tar cracks with sunlit edge highlight
      for (let i = 0; i < 7; i++) {
        let x = r() * S, y = r() * S;
        const pts: [number, number][] = [[x, y]];
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 86; y += (r() - 0.5) * 86; pts.push([x, y]); }
        tiled((ox, oy) => {
          g.strokeStyle = "rgba(14,12,22,0.44)"; g.lineWidth = 2.4;
          g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke();
          g.strokeStyle = "rgba(255,255,255,0.14)"; g.lineWidth = 1.2;
          g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox + 1.8, py + oy + 1.8) : g.moveTo(px + ox + 1.8, py + oy + 1.8))); g.stroke();
        });
      }
    } else if (pattern === "fabric") {
      // Rich woven linen / upholstery warp & weft texture
      const step = 12;
      for (let y = 0; y < S; y += step) {
        g.fillStyle = (y / step) % 2 === 0 ? "rgba(255,252,246,0.10)" : "rgba(28,20,34,0.10)";
        g.fillRect(0, y, S, step / 2);
      }
      for (let x = 0; x < S; x += step) {
        g.fillStyle = (x / step) % 2 === 0 ? "rgba(255,252,246,0.08)" : "rgba(28,20,34,0.10)";
        g.fillRect(x, 0, step / 2, S);
      }
      for (let i = 0; i < 500; i++) {
        g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(24,18,28,0.06)";
        g.fillRect(r() * S, r() * S, 2, 2);
      }
    } else if (pattern === "metal") {
      // Brushed architectural steel / corrugated panels with crisp seams, brushed micro-lines & rivets
      const cols = 4, w = S / cols;
      for (let i = 0; i < cols; i++) {
        const x = i * w;
        const grad = g.createLinearGradient(x, 0, x + w, 0);
        grad.addColorStop(0, "rgba(255,255,255,0.18)");
        grad.addColorStop(0.45, "rgba(240,244,252,0.04)");
        grad.addColorStop(0.85, "rgba(24,22,34,0.14)");
        grad.addColorStop(1, "rgba(20,18,28,0.24)");
        g.fillStyle = grad;
        g.fillRect(x, 0, w, S);
        g.fillStyle = "rgba(24,20,32,0.44)";
        g.fillRect(x, 0, 3.5, S);
        g.fillStyle = "rgba(255,255,255,0.22)";
        g.fillRect(x + 3.5, 0, 2, S);
        for (let y = 32; y < S; y += 96) {
          g.fillStyle = "rgba(24,20,32,0.36)";
          g.beginPath(); g.arc(x + 14, y, 3.2, 0, Math.PI * 2); g.fill();
          g.fillStyle = "rgba(255,255,255,0.25)";
          g.beginPath(); g.arc(x + 13, y - 1, 1.4, 0, Math.PI * 2); g.fill();
        }
      }
      for (let i = 0; i < 160; i++) {
        g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(20,22,34,0.07)";
        g.fillRect(r() * S, r() * S, 2, 22 + r() * 55);
      }
    } else if (pattern === "brushed_metal") {
      // Smooth brushed steel/painted vehicle finish (no heavy corrugated seams!)
      const grad = g.createLinearGradient(0, 0, S, S);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.5, "#eceef2");
      grad.addColorStop(1, "#e2e5ec");
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 360; i++) {
        g.fillStyle = r() > 0.48 ? "rgba(255,255,255,0.09)" : "rgba(22,26,38,0.08)";
        g.fillRect(r() * S, r() * S, 24 + r() * 70, 1.3);
      }
      g.strokeStyle = "rgba(28,32,44,0.16)";
      g.lineWidth = 2;
      g.strokeRect(1, 1, S - 2, S - 2);
    } else if (pattern === "foliage") {
      // Airy high-key Studio Ghibli / Shinkai layered leaf & blossom clusters (stays luminous on sakura pink & lush on green!)
      g.fillStyle = "#e6e9e4";
      g.fillRect(0, 0, S, S);
      // Soft mid-tone canopy depth pockets (never muddy charcoal spots!)
      for (let i = 0; i < 85; i++) {
        const x = r() * S, y = r() * S, rx = 11 + r() * 16, ry = 6 + r() * 10, ang = r() * Math.PI;
        tiled((ox, oy) => {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(ang);
          g.fillStyle = "rgba(116,120,122,0.17)";
          g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
      }
      // Mid-layer dense botanical leaf & petal clusters
      for (let i = 0; i < 280; i++) {
        const x = r() * S, y = r() * S, rx = 7 + r() * 11, ry = 4 + r() * 6, ang = r() * Math.PI;
        const bright = r();
        tiled((ox, oy) => {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(ang);
          g.fillStyle = bright > 0.56 ? "rgba(255,254,248,0.34)" : bright > 0.24 ? "rgba(224,228,224,0.22)" : "rgba(128,132,134,0.14)";
          g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
      }
      // Crisp sunlit outer leaf/blossom-tip flecks
      for (let i = 0; i < 160; i++) {
        const x = r() * S, y = r() * S, rx = 4.5 + r() * 6, ry = 2.6 + r() * 3.8, ang = r() * Math.PI;
        tiled((ox, oy) => {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(ang);
          g.fillStyle = "rgba(255,255,246,0.44)";
          g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
      }
    } else if (pattern === "window_glow") {
      // Photorealistic glowing interior room window (warm ceiling-to-sill gradient + subtle blinds/curtains + crisp mullions + glass sheen!)
      const gr = g.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, "#fff8e4");
      gr.addColorStop(0.28, "#f8e2b2");
      gr.addColorStop(0.72, "#d8ac74");
      gr.addColorStop(1, "#9c724c");
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      // Soft interior ceiling-lamp hotspot glow
      const spot = g.createRadialGradient(S * 0.5, S * 0.24, 14, S * 0.5, S * 0.28, S * 0.48);
      spot.addColorStop(0, "rgba(255,254,242,0.68)");
      spot.addColorStop(0.55, "rgba(255,234,180,0.18)");
      spot.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = spot;
      g.fillRect(0, 0, S, S);
      // Soft draped interior curtains along left & right edges
      const curL = g.createLinearGradient(0, 0, S * 0.24, 0);
      curL.addColorStop(0, "rgba(62,40,36,0.44)");
      curL.addColorStop(0.65, "rgba(74,48,40,0.18)");
      curL.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = curL;
      g.fillRect(0, 0, S * 0.24, S);
      const curR = g.createLinearGradient(S, 0, S * 0.76, 0);
      curR.addColorStop(0, "rgba(62,40,36,0.44)");
      curR.addColorStop(0.65, "rgba(74,48,40,0.18)");
      curR.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = curR;
      g.fillRect(S * 0.76, 0, S * 0.24, S);
      // Faint Venetian blind / shelf horizontal shadow bands
      for (let y = 26; y < S * 0.36; y += 22) {
        g.fillStyle = "rgba(72,48,34,0.12)";
        g.fillRect(0, y, S, 5);
      }
      // Subtle diagonal architectural glass reflection
      g.save();
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.beginPath(); g.moveTo(S * 0.14, 0); g.lineTo(S * 0.30, 0); g.lineTo(0, S * 0.42); g.lineTo(0, S * 0.22); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(S * 0.56, 0); g.lineTo(S * 0.64, 0); g.lineTo(S * 0.12, S); g.lineTo(S * 0.04, S); g.closePath(); g.fill();
      g.restore();
      // Crisp dark architectural window mullions & recessed perimeter frame
      g.fillStyle = "rgba(32,26,32,0.82)";
      g.fillRect(S * 0.5 - 6, 0, 12, S);
      g.fillRect(0, S * 0.52 - 5, S, 10);
      g.strokeStyle = "rgba(26,20,26,0.88)";
      g.lineWidth = 18;
      g.strokeRect(9, 9, S - 18, S - 18);
    } else if (pattern === "window_dark") {
      // Realistic reflective dark glass / night window (diagonal sky reflections + subtle interior silhouette + mullion rim)
      const gr = g.createLinearGradient(0, 0, S, S);
      gr.addColorStop(0, "#d4e0f0");
      gr.addColorStop(0.55, "#8a9ab4");
      gr.addColorStop(1, "#5c6a82");
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      // Diagonal glass specular sky bands
      g.fillStyle = "rgba(255,255,255,0.26)";
      g.beginPath(); g.moveTo(S * 0.10, 0); g.lineTo(S * 0.28, 0); g.lineTo(0, S * 0.46); g.lineTo(0, S * 0.20); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,0.14)";
      g.beginPath(); g.moveTo(S * 0.48, 0); g.lineTo(S * 0.58, 0); g.lineTo(S * 0.06, S); g.lineTo(-S * 0.04, S); g.closePath(); g.fill();
      g.strokeStyle = "rgba(18,22,32,0.55)";
      g.lineWidth = 16;
      g.strokeRect(8, 8, S - 16, S - 16);
    } else if (pattern === "water") {
      for (let i = 0; i < 42; i++) {
        const y = r() * S, x = r() * S, w = 48 + r() * 110, h = 6 + r() * 12;
        const hi = r() > 0.45;
        tiled((ox, oy) => {
          const gr = g.createLinearGradient(x + ox, y + oy, x + ox + w, y + oy);
          gr.addColorStop(0, "rgba(255,255,255,0)");
          gr.addColorStop(0.5, hi ? "rgba(230,250,255,0.22)" : "rgba(12,42,78,0.18)");
          gr.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox, y + oy, w, h);
        });
      }
    } else if (pattern === "cobble") {
      // v57 Calm 2x larger hand-painted storybook courtyard pavers (low contrast, warm sandstone/terracotta clay harmony — ZERO noisy tiny grey pebbles!)
      const rows = 4, h = S / rows, cols = 3, w = S / cols;
      g.fillStyle = "#ece5dc";
      g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        const off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const x0 = i * w + off;
          const pad = 4;
          const rw = w - pad * 2, rh = h - pad * 2;
          const v = (r() - 0.5) * 0.09;
          g.fillStyle = v > 0 ? `rgba(255,246,234,${(0.76 + v).toFixed(2)})` : `rgba(232,222,214,${(0.80 + v).toFixed(2)})`;
          g.beginPath(); g.roundRect(x0 + pad, y0 + pad, rw, rh, 10); g.fill();
          g.fillStyle = "rgba(255,250,242,0.12)";
          g.beginPath(); g.roundRect(x0 + pad + 6, y0 + pad + 5, rw - 12, 6, 4); g.fill();
          g.fillStyle = "rgba(62,42,46,0.10)";
          g.beginPath(); g.roundRect(x0 + pad + 6, y0 + pad + rh - 9, rw - 12, 5, 3); g.fill();
          g.strokeStyle = "rgba(86,62,60,0.28)";
          g.lineWidth = 3.2;
          g.beginPath(); g.roundRect(x0 + pad, y0 + pad, rw, rh, 10); g.stroke();
        }
      }
    } else if (pattern === "marble") {
      const n = 2, sz = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = i * sz, y = j * sz;
        shadeRect(x, y, sz, sz, 0.09);
        g.fillStyle = "rgba(255,255,255,0.20)";
        g.fillRect(x + 3, y + 3, sz - 6, 3);
      }
      for (let v = 0; v < 14; v++) {
        let x = r() * S, y = r() * S;
        const pts: [number, number][] = [[x, y]];
        for (let k = 0; k < 6; k++) { x += 50 + r() * 45; y += (r() - 0.5) * 75; pts.push([x, y]); }
        tiled((ox, oy) => {
          g.strokeStyle = "rgba(76,70,92,0.17)"; g.lineWidth = 1.6 + r() * 2.4;
          g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke();
        });
      }
      g.fillStyle = "rgba(42,36,50,0.34)";
      g.fillRect(0, 0, S, 4); g.fillRect(0, S / 2, S, 4); g.fillRect(0, 0, 4, S); g.fillRect(S / 2, 0, 4, S);
    } else if (pattern === "grass") {
      // Rich sunlit meadow turf with clover patches, deep shadow pockets & crisp multi-tone blades (no blurry green smear!)
      for (let i = 0; i < 38; i++) {
        const x = r() * S, y = r() * S, rad = 36 + r() * 68;
        const sunny = r() > 0.45;
        tiled((ox, oy) => {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          gr.addColorStop(0, sunny ? "rgba(242,255,176,0.15)" : "rgba(14,48,22,0.16)");
          gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        });
      }
      for (let i = 0; i < 820; i++) {
        const x = r() * S, y = r() * S, len = 9 + r() * 16, lean = (r() - 0.5) * 8;
        const tone = r();
        g.strokeStyle = tone > 0.62 ? "rgba(235,255,168,0.26)" : tone > 0.25 ? "rgba(22,64,28,0.28)" : "rgba(12,38,18,0.34)";
        g.lineWidth = 1.8 + r() * 1.2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
      }
    } else if (pattern === "concrete") {
      const n = 2, sz = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = i * sz, y = j * sz;
        shadeRect(x, y, sz, sz, 0.10);
        for (const [tx, ty] of [[32, 32], [sz - 32, 32], [32, sz - 32], [sz - 32, sz - 32]]) {
          g.fillStyle = "rgba(30,26,36,0.26)";
          g.beginPath(); g.arc(x + tx, y + ty, 3.8, 0, Math.PI * 2); g.fill();
        }
      }
      for (let i = 0; i < 950; i++) {
        const x = r() * S, y = r() * S, q = 1.4 + r() * 2.2;
        g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(24,22,30,0.10)";
        g.fillRect(x, y, q, q);
      }
      g.fillStyle = "rgba(32,26,38,0.38)";
      g.fillRect(0, 0, S, 4); g.fillRect(0, S / 2, S, 4); g.fillRect(0, 0, 4, S); g.fillRect(S / 2, 0, 4, S);
    } else if (pattern === "terracotta_roof") {
      // v57 Painterly cel Vietnamese terracotta roof tiles (calm low-noise rhythm, clean sunlit ridges matching v55 paint.ts!)
      const cols = 6, rows = 5, w = S / cols, h = S / rows;
      g.fillStyle = "#ebd8ca";
      g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        for (let i = 0; i < cols; i++) {
          const x0 = i * w;
          const gr = g.createLinearGradient(x0, y0, x0 + w, y0);
          gr.addColorStop(0, "rgba(52,24,20,0.22)");
          gr.addColorStop(0.28, "rgba(255,240,224,0.16)");
          gr.addColorStop(0.54, "rgba(255,250,242,0.22)");
          gr.addColorStop(0.84, "rgba(62,28,22,0.14)");
          gr.addColorStop(1, "rgba(44,20,18,0.26)");
          g.fillStyle = gr;
          g.fillRect(x0, y0, w, h);
          const tint = (r() - 0.5) * 0.12;
          g.fillStyle = tint > 0 ? `rgba(255,228,200,${tint.toFixed(3)})` : `rgba(56,28,22,${(-tint).toFixed(3)})`;
          g.fillRect(x0 + 2, y0 + 2, w - 4, h - 6);
          g.fillStyle = "rgba(44,22,22,0.28)";
          g.beginPath();
          g.arc(x0 + w * 0.5, y0 + h - 4, w * 0.44, 0, Math.PI);
          g.fill();
          g.fillStyle = "rgba(255,246,232,0.20)";
          g.fillRect(x0 + 5, y0 + 4, w - 10, 4);
        }
        g.fillStyle = "rgba(42,22,22,0.32)";
        g.fillRect(0, y0 + h - 4, S, 4);
      }
    } else if (pattern === "lantern_silk") {
      // Luminous ribbed Hoi An hand-woven silk lantern with delicate bamboo ribs & gold damask sheen
      const gr = g.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, "rgba(62,22,14,0.34)");
      gr.addColorStop(0.18, "rgba(255,242,210,0.18)");
      gr.addColorStop(0.50, "rgba(255,254,236,0.38)");
      gr.addColorStop(0.82, "rgba(255,238,200,0.18)");
      gr.addColorStop(1, "rgba(62,22,14,0.38)");
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      const ribs = 12, rw = S / ribs;
      for (let i = 0; i < ribs; i++) {
        const x = i * rw;
        const rg = g.createLinearGradient(x, 0, x + rw, 0);
        rg.addColorStop(0, "rgba(44,18,12,0.34)");
        rg.addColorStop(0.45, "rgba(255,252,240,0.22)");
        rg.addColorStop(1, "rgba(44,18,12,0.34)");
        g.fillStyle = rg;
        g.fillRect(x, 0, rw, S);
        g.fillStyle = "rgba(52,24,14,0.44)";
        g.fillRect(x, 0, 2.5, S);
      }
      // Subtle silk diamond brocade weave
      g.strokeStyle = "rgba(255,234,158,0.22)";
      g.lineWidth = 1.6;
      for (let y = 32; y < S - 24; y += 64) {
        for (let x = 24; x < S; x += 64) {
          g.beginPath();
          g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.closePath();
          g.stroke();
        }
      }
    } else if (pattern === "stone_temple") {
      // Sculpted moss-kissed ancient heritage limestone blocks with chiseled bevels & warm lichen patina
      const rows = 6, cols = 4, h = S / rows, w = S / cols;
      g.fillStyle = "#dedad0";
      g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h, off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const x0 = i * w + off;
          const v = (r() - 0.5) * 0.24;
          g.fillStyle = v > 0 ? `rgba(255,250,238,${v.toFixed(3)})` : `rgba(42,38,48,${(-v).toFixed(3)})`;
          g.fillRect(x0 + 3, y0 + 3, w - 6, h - 6);
          // Chiseled sunlit top-left bevel & deep bottom-right undercut
          g.fillStyle = "rgba(255,252,244,0.24)";
          g.fillRect(x0 + 4, y0 + 4, w - 8, 5);
          g.fillRect(x0 + 4, y0 + 4, 4, h - 8);
          g.fillStyle = "rgba(26,22,32,0.28)";
          g.fillRect(x0 + 4, y0 + h - 8, w - 8, 5);
          // Subtle emerald moss crevices along mortar seams
          if (r() > 0.55) {
            g.fillStyle = "rgba(56,96,48,0.24)";
            g.beginPath(); g.ellipse(x0 + 16 + r() * (w - 32), y0 + h - 5, 14 + r() * 18, 4 + r() * 5, 0, 0, Math.PI * 2); g.fill();
          }
          // Stone mineral grain speckles
          for (let k = 0; k < 16; k++) {
            g.fillStyle = r() > 0.5 ? "rgba(255,252,244,0.14)" : "rgba(32,28,36,0.16)";
            g.fillRect(x0 + 8 + r() * (w - 16), y0 + 8 + r() * (h - 16), 2 + r() * 4, 2 + r() * 3);
          }
          g.fillStyle = "rgba(28,24,34,0.54)";
          g.fillRect(x0, y0, 4, h);
        }
        g.fillStyle = "rgba(28,24,34,0.56)";
        g.fillRect(0, y0, S, 4.5);
      }
    } else if (pattern === "bamboo_slats") {
      // Natural golden-green Vietnamese segmented bamboo poles with node rings & silky sheen
      const poles = 8, pw = S / poles;
      for (let i = 0; i < poles; i++) {
        const x0 = i * pw;
        const gr = g.createLinearGradient(x0, 0, x0 + pw, 0);
        gr.addColorStop(0, "rgba(30,36,16,0.38)");
        gr.addColorStop(0.28, "rgba(255,252,226,0.26)");
        gr.addColorStop(0.62, "rgba(220,224,180,0.08)");
        gr.addColorStop(1, "rgba(26,32,14,0.44)");
        g.fillStyle = gr;
        g.fillRect(x0, 0, pw, S);
        // Bamboo node joints staggered per pole
        const nOff = (i % 2) * (S * 0.24) + r() * 28;
        for (let ny = nOff % (S / 2); ny < S; ny += S / 2) {
          g.fillStyle = "rgba(42,38,18,0.48)";
          g.fillRect(x0 + 1, ny, pw - 2, 5);
          g.fillStyle = "rgba(255,250,218,0.34)";
          g.fillRect(x0 + 2, ny + 5, pw - 4, 3);
        }
        g.fillStyle = "rgba(24,26,12,0.52)";
        g.fillRect(x0, 0, 2.5, S);
      }
    } else if (pattern === "neon_facade") {
      // Sleek high-rise glass curtain wall with delicate horizontal spandrel ribbons, warm office lights & twilight reflections
      const cols = 8, rows = 12, w = S / cols, h = S / rows;
      const baseGr = g.createLinearGradient(0, 0, 0, S);
      baseGr.addColorStop(0, "#2d3b58");
      baseGr.addColorStop(0.5, "#232e48");
      baseGr.addColorStop(1, "#192236");
      g.fillStyle = baseGr;
      g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        const floorLit = r() > 0.36;
        for (let i = 0; i < cols; i++) {
          const x0 = i * w;
          const lit = floorLit ? r() > 0.35 : r() > 0.72;
          const warm = r() > 0.28;
          if (lit) {
            const gr = g.createLinearGradient(x0, y0, x0, y0 + h);
            gr.addColorStop(0, warm ? "#ffefc2" : "#d8f2ff");
            gr.addColorStop(0.75, warm ? "#f2b866" : "#86c8e8");
            gr.addColorStop(1, warm ? "#b87442" : "#44789c");
            g.fillStyle = gr;
            g.fillRect(x0 + 3, y0 + 5, w - 6, h - 10);
          } else {
            const gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h);
            gr.addColorStop(0, "#506488");
            gr.addColorStop(0.55, "#364666");
            gr.addColorStop(1, "#26324c");
            g.fillStyle = gr;
            g.fillRect(x0 + 3, y0 + 5, w - 6, h - 10);
          }
          // Subtle glass mullion highlight
          g.fillStyle = "rgba(255,232,208,0.12)";
          g.fillRect(x0 + 3, y0 + 5, 3, h - 10);
        }
        // Sleek horizontal aluminum spandrel floor band
        g.fillStyle = "rgba(20,24,38,0.88)";
        g.fillRect(0, y0, S, 5);
        g.fillStyle = "rgba(255,214,176,0.14)";
        g.fillRect(0, y0 + 5, S, 1.5);
      }
      // Broad diagonal twilight sky reflection across the glass facade
      g.fillStyle = "rgba(255,210,170,0.12)";
      g.beginPath(); g.moveTo(S * 0.08, 0); g.lineTo(S * 0.34, 0); g.lineTo(0, S * 0.56); g.lineTo(0, S * 0.24); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,220,185,0.08)";
      g.beginPath(); g.moveTo(S * 0.56, 0); g.lineTo(S * 0.72, 0); g.lineTo(S * 0.14, S); g.lineTo(0, S); g.closePath(); g.fill();
    } else {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = "rgba(40,26,18,.16)";
        g.fillRect((i * S) / 4, 0, S / 8, S);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile);
    t.anisotropy = texAniso(8);
    return t;
  });

// Paired procedural bump/height map so wood, bricks, cobble, foliage, plaster, metal & asphalt catch crisp real light relief
const patternBumpTexture = (pattern: string, tile: number) =>
  once(`bump28:${pattern}:${tile}`, () => {
    const S = 256, c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const r = RNG(pattern.split("").reduce((a, ch) => a * 37 + ch.charCodeAt(0), 29));
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, S, S);
    if (pattern === "planks") {
      const rows = 6, h = S / rows;
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        const v = 180 + Math.floor(r() * 48);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(0, y0 + 2, S, h - 3);
        for (let s = 0; s < 10; s++) {
          g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.24)" : "rgba(38,38,38,0.28)";
          g.lineWidth = 1.2;
          const gy = y0 + 4 + r() * (h - 8);
          g.beginPath(); g.moveTo(0, gy); g.lineTo(S, gy + (r() - 0.5) * 4); g.stroke();
        }
        g.fillStyle = "#1e1e1e"; g.fillRect(0, y0, S, 3);
        const seam = Math.floor(r() * S);
        g.fillRect(seam, y0, 3, h);
      }
    } else if (pattern === "wood_fine") {
      for (let s = 0; s < 42; s++) {
        const y0 = (s / 42) * S;
        g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.20)" : "rgba(45,45,45,0.22)";
        g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(0, y0); g.bezierCurveTo(S * 0.33, y0 + 4, S * 0.66, y0 - 4, S, y0); g.stroke();
      }
    } else if (pattern === "foliage") {
      g.fillStyle = "#3a3a3a"; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 180; i++) {
        const x = r() * S, y = r() * S, rx = 7 + r() * 11, ry = 4 + r() * 7, ang = r() * Math.PI;
        const v = 115 + Math.floor(r() * 135);
        g.save(); g.translate(x, y); g.rotate(ang);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    } else if (pattern === "bricks") {
      const rows = 4, cols = 2, h = S / rows, w = S / cols;
      g.fillStyle = "#6c6c6c"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h, off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const v = 195 + Math.floor(r() * 34);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(i * w + off + 3, y0 + 3, w - 5, h - 5);
        }
      }
    } else if (pattern === "shingles") {
      const rows = 6, cols = 6, h = S / rows, w = S / cols;
      g.fillStyle = "#181818"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h, off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const v = 185 + Math.floor(r() * 58);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(i * w + off + 3, y0 + 3, w - 5, h - 5);
        }
      }
    } else if (pattern === "cobble") {
      const rows = 8, cols = 6, h = S / rows, w = S / cols;
      g.fillStyle = "#161616"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h, off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const v = 175 + Math.floor(r() * 68);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.beginPath(); g.roundRect(i * w + off + 3, y0 + 3, w - 6, h - 6, 7); g.fill();
        }
      }
    } else if (pattern === "tiles" || pattern === "marble" || pattern === "concrete" || pattern === "checker") {
      g.fillStyle = "#dedede"; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 520; i++) {
        const v = 165 + Math.floor(r() * 75);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * S, r() * S, 2, 2);
      }
      g.fillStyle = "#262626";
      g.fillRect(0, 0, S, 3); g.fillRect(0, S / 2, S, 3); g.fillRect(0, 0, 3, S); g.fillRect(S / 2, 0, 3, S);
    } else if (pattern === "metal" || pattern === "siding") {
      const n = 4, step = S / n;
      for (let i = 0; i < n; i++) {
        const grd = pattern === "metal"
          ? g.createLinearGradient(i * step, 0, (i + 1) * step, 0)
          : g.createLinearGradient(0, i * step, 0, (i + 1) * step);
        grd.addColorStop(0, "#f2f2f2"); grd.addColorStop(0.85, "#a0a0a0"); grd.addColorStop(1, "#242424");
        g.fillStyle = grd;
        if (pattern === "metal") g.fillRect(i * step, 0, step, S);
        else g.fillRect(0, i * step, S, step);
      }
    } else if (pattern === "asphalt") {
      g.fillStyle = "#989898"; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 420; i++) {
        const v = 105 + Math.floor(r() * 135);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * S, r() * S, 3 + r() * 5, 2 + r() * 4);
      }
      for (let i = 0; i < 1600; i++) {
        const v = 70 + Math.floor(r() * 175);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * S, r() * S, 1.5 + r() * 2, 1.5 + r() * 2);
      }
      g.fillStyle = "#222222";
      g.fillRect(0, Math.floor(S * 0.5), S, 2.5);
    } else if (pattern === "brushed_metal") {
      for (let i = 0; i < 240; i++) {
        const v = 150 + Math.floor(r() * 90);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * S, r() * S, 18 + r() * 44, 1.2);
      }
    } else if (pattern === "terracotta_roof") {
      const cols = 8, rows = 6, w = S / cols, h = S / rows;
      g.fillStyle = "#181818"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h;
        for (let i = 0; i < cols; i++) {
          const x0 = i * w;
          const gr = g.createLinearGradient(x0, y0, x0 + w, y0);
          gr.addColorStop(0, "#242424"); gr.addColorStop(0.5, "#f5f5f5"); gr.addColorStop(1, "#242424");
          g.fillStyle = gr;
          g.fillRect(x0 + 1, y0 + 2, w - 2, h - 4);
        }
        g.fillStyle = "#121212"; g.fillRect(0, y0 + h - 3, S, 3);
      }
    } else if (pattern === "stone_temple") {
      const rows = 6, cols = 4, h = S / rows, w = S / cols;
      g.fillStyle = "#161616"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        const y0 = j * h, off = j % 2 ? w * 0.5 : 0;
        for (let i = -1; i <= cols; i++) {
          const v = 182 + Math.floor(r() * 64);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(i * w + off + 3, y0 + 3, w - 6, h - 6);
        }
      }
    } else if (pattern === "bamboo_slats") {
      const poles = 8, pw = S / poles;
      for (let i = 0; i < poles; i++) {
        const x0 = i * pw;
        const gr = g.createLinearGradient(x0, 0, x0 + pw, 0);
        gr.addColorStop(0, "#282828"); gr.addColorStop(0.45, "#f0f0f0"); gr.addColorStop(1, "#222222");
        g.fillStyle = gr;
        g.fillRect(x0, 0, pw, S);
      }
    } else if (pattern === "lantern_silk") {
      const ribs = 12, rw = S / ribs;
      for (let i = 0; i < ribs; i++) {
        const x0 = i * rw;
        const gr = g.createLinearGradient(x0, 0, x0 + rw, 0);
        gr.addColorStop(0, "#404040"); gr.addColorStop(0.5, "#f0f0f0"); gr.addColorStop(1, "#404040");
        g.fillStyle = gr;
        g.fillRect(x0, 0, rw, S);
      }
    } else if (pattern === "neon_facade") {
      const cols = 4, rows = 6, w = S / cols, h = S / rows;
      g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          g.fillStyle = "#909090";
          g.fillRect(i * w + 4, j * h + 5, w - 8, h - 10);
        }
      }
    } else {
      for (let i = 0; i < 1800; i++) {
        const v = 110 + Math.floor(r() * 135);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * S, r() * S, 2.4, 2.4);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile);
    t.anisotropy = lastDetectedSoftGl ? 1 : 4;
    return t;
  });

const signTexture = (text: string, bg: string, fg: string, w: number, h: number) => {
  const ready = fontReady();
  return once(`sign:${text}:${bg}:${fg}:${w}:${h}:${ready}`, () => {
    const R = 512, c = document.createElement("canvas");
    c.height = R;
    c.width = Math.max(R / 2, Math.round((R * w) / h));
    const g = c.getContext("2d")!;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    // Clean subtle inner frame border on signage so signs read as physical painted boards
    g.strokeStyle = "rgba(39,23,36,0.28)";
    g.lineWidth = Math.max(10, R * 0.028);
    g.strokeRect(14, 14, c.width - 28, c.height - 28);
    const lines = text.split("|"), face = `${ready ? `"${FONT_FAMILY}", ` : ""}"Arial Black", Arial, sans-serif`;
    let size = R / (lines.length * 1.32);
    g.font = `900 ${size}px ${face}`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    if (widest > c.width * 0.84) size *= (c.width * 0.84) / widest;
    g.font = `900 ${size}px ${face}`;
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, c.width / 2, R / 2 + (i - (lines.length - 1) / 2) * size * 1.18));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = texAniso(16);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  });
};

// ---------------------------------------------------------------- shapes. Every shape's origin is its bottom center.
const leafGeometry = (len: number, width: number) => {
  const g = new THREE.PlaneGeometry(1, 1, 2, 8);
  const p = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = v.y + 0.5, w = Math.sin(Math.pow(t, 0.75) * Math.PI) * (width / 2) * (v.x * 2);
    p.setXYZ(i, w, Math.sin(t * 2.5) * len * 0.5 - Math.abs(w) * 0.25, t * len);
  }
  g.computeVertexNormals();
  return g;
};
const lump = (r: number, detail: number, amount: number) => {
  const base = new THREE.BufferGeometry().setAttribute("position", new THREE.IcosahedronGeometry(1, detail).getAttribute("position"));
  const g = mergeVertices(base, 1e-3), p = g.getAttribute("position"), v = new THREE.Vector3();
  const uvs = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nx = v.x, ny = v.y, nz = v.z;
    uvs[i * 2 + 0] = (Math.atan2(nz, nx) / (Math.PI * 2) + 0.5) * Math.max(1.2, r * 1.4);
    uvs[i * 2 + 1] = (Math.asin(Math.max(-1, Math.min(1, ny))) / Math.PI + 0.5) * Math.max(1.2, r * 1.4);
    v.multiplyScalar(r * (1 - amount + amount * 2 * fbm(v.x * 1.6 + 3, v.y * 1.6 + v.z * 1.3, r * 7)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
};
const scaleUv = (g: THREE.BoxGeometry, [w, h, d]: [number, number, number]) => {
  const uv = g.getAttribute("uv"), sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * sizes[f][0], uv.getY(k) * sizes[f][1]); }
  return g;
};

const geometryOf = (p: Part): THREE.BufferGeometry => {
  const key = JSON.stringify([p.box, p.round, p.cyl, p.cone, p.seg, p.ball, p.rock, p.blob, p.roof, p.wall, p.holes, p.profile, p.depth, p.bevel, p.tube, p.r, p.leaf, p.sign]);
  return once(`geo:${key}`, () => {
    if (p.box) {
      const [w, h, d] = p.box;
      const g = p.round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(p.round, Math.min(w, h, d) / 2 - 1e-4)) : scaleUv(new THREE.BoxGeometry(w, h, d), p.box);
      return g.translate(0, h / 2, 0);
    }
    if (p.cyl) { const [a, b, h] = p.cyl.length === 2 ? [p.cyl[0], p.cyl[0], p.cyl[1]] : p.cyl; return new THREE.CylinderGeometry(a, b, h, p.seg ?? 32).translate(0, h / 2, 0); }
    if (p.cone) { const [r, h] = p.cone; return new THREE.ConeGeometry(r, h, Math.max(16, p.seg ?? 24)).translate(0, h / 2, 0); }
    if (p.ball !== undefined) return new THREE.SphereGeometry(p.ball, 24, 16).translate(0, p.ball, 0);
    if (p.rock !== undefined) return lump(p.rock, 1, 0.35).translate(0, p.rock * 0.65, 0);
    if (p.blob !== undefined) return lump(p.blob, 3, 0.3).translate(0, p.blob * 0.85, 0);
    if (p.roof) {
      const [w, h, d] = p.roof;
      const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
      return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2, 0, 0);
    }
    if (p.wall) {
      const [w, h, t] = p.wall;
      const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]);
      for (const [cx, y, hw, hh] of p.holes ?? []) s.holes.push(new THREE.Path([new THREE.Vector2(cx - hw / 2, y), new THREE.Vector2(cx - hw / 2, y + hh), new THREE.Vector2(cx + hw / 2, y + hh), new THREE.Vector2(cx + hw / 2, y)]));
      return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2);
    }
    if (p.profile) {
      const s = new THREE.Shape(p.profile.map(([x, y]) => new THREE.Vector2(x, y))), d = p.depth ?? 0.1, b = p.bevel ?? 0;
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, -d / 2);
    }
    if (p.tube) return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.tube.map((v) => new THREE.Vector3(...v))), Math.max(8, p.tube.length * 8), p.r ?? 0.02, 8, false);
    if (p.leaf) return leafGeometry(p.leaf[0], p.leaf[1]);
    const [w, h] = p.sign!;
    return new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  });
};

const inkGeometryOf = (g: THREE.BufferGeometry) =>
  once(`ink:${g.uuid}`, () => {
    const src = g.index ? g.toNonIndexed() : g;
    const welded = mergeVertices(new THREE.BufferGeometry().setAttribute("position", src.getAttribute("position").clone()), 1e-3);
    welded.computeVertexNormals();
    return welded;
  });
const inkMaterial = once("inkmat", () => new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { c: { value: new THREE.Color(INK) }, w: { value: 3.6 }, res: { value: new THREE.Vector2(1080, 1920) } },
  vertexShader: `uniform float w; uniform vec2 res;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec4 clip = projectionMatrix * mv;
      vec3 nv = normalize(normalMatrix * normal);
      vec2 dir = normalize((projectionMatrix * vec4(nv.xy, 0.0, 0.0)).xy + vec2(1e-5));
      clip.xy += dir * (w * clamp(18.0 / -mv.z, 0.45, 1.0)) * 2.0 / res * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: "uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}",
}));

// ---------------------------------------------------------------- wind, cloud shadows, and painterly micro-variation + contact AO
const cloudNoise = (() => {
  const S = 256, data = new Uint8Array(S * S * 4), r = RNG(41);
  const layer = (cells: number) => {
    const g = Array.from({ length: cells * cells }, () => r());
    return (x: number, y: number) => {
      const fx = (x / S) * cells, fy = (y / S) * cells, xi = Math.floor(fx), yi = Math.floor(fy);
      const u = smooth(0, 1, fx - xi), v = smooth(0, 1, fy - yi), at = (i: number, j: number) => g[(((yi + j) % cells) * cells) + ((xi + i) % cells)];
      return at(0, 0) * (1 - u) * (1 - v) + at(1, 0) * u * (1 - v) + at(0, 1) * (1 - u) * v + at(1, 1) * u * v;
    };
  };
  const a = layer(6), b = layer(13), c = layer(27), d = layer(54);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = Math.round(255 * (a(x, y) * 0.5 + b(x, y) * 0.27 + c(x, y) * 0.15 + d(x, y) * 0.08)), i = (y * S + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
})();
const LIVE = { uTime: { value: 0 }, uCloud: { value: 0 }, uWind: { value: 1 }, uNoise: { value: cloudNoise } };

type Marks = "grass" | "grit";
const marksTexture = (kind: Marks) =>
  once(`marks:${kind}`, () => {
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d")!, r = RNG(kind === "grass" ? 71 : 113);
    g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = "lighter"; g.lineCap = "round"; g.lineJoin = "round";
    const tiled = (draw: (ox: number, oy: number) => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) draw(ox, oy); };
    if (kind === "grass") {
      for (let i = 0; i < 120; i++) {
        const x = r() * S, y = r() * S, blades = 2 + Math.floor(r() * 2), len = 38 + r() * 46, lean = (r() - 0.5) * 0.7, w = 9 + r() * 5;
        tiled((ox, oy) => {
          g.strokeStyle = "rgb(255,0,0)"; g.lineWidth = w;
          for (let b = 0; b < blades; b++) { const a = lean + (b - (blades - 1) / 2) * 0.55; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.sin(a) * len * 0.4, y + oy - len * 0.6, x + ox + Math.sin(a) * len, y + oy - Math.cos(a) * len); g.stroke(); }
        });
      }
      for (let i = 0; i < 90; i++) {
        const x = r() * S, y = r() * S, a = (r() - 0.5) * 1.2, len = 18 + r() * 20;
        tiled((ox, oy) => { g.strokeStyle = "rgb(190,0,0)"; g.lineWidth = 8; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.sin(a) * len, y + oy - Math.cos(a) * len); g.stroke(); });
      }
      for (let i = 0; i < 46; i++) {
        const x = r() * S, y = r() * S, q = 8 + r() * 12;
        tiled((ox, oy) => { g.fillStyle = "rgb(0,255,0)"; g.beginPath(); g.ellipse(x + ox, y + oy, q, q * (0.55 + r() * 0.3), r() * 3, 0, 7); g.fill(); });
      }
    } else {
      for (let i = 0; i < 84; i++) {
        const x = r() * S, y = r() * S, q = 10 + r() * 18, squash = 0.6 + r() * 0.3, turn = r() * 3;
        tiled((ox, oy) => {
          g.fillStyle = "rgb(255,0,0)"; g.beginPath(); g.ellipse(x + ox, y + oy + q * 0.22, q, q * squash, turn, 0, 7); g.fill();
          g.globalCompositeOperation = "destination-out"; g.beginPath(); g.ellipse(x + ox, y + oy - q * 0.1, q * 0.9, q * squash * 0.86, turn, 0, 7); g.fill();
          g.globalCompositeOperation = "lighter"; g.fillStyle = "rgb(0,255,0)"; g.beginPath(); g.ellipse(x + ox, y + oy - q * 0.1, q * 0.86, q * squash * 0.8, turn, 0, 7); g.fill();
        });
      }
      for (let i = 0; i < 11; i++) {
        let x = r() * S, y = r() * S; const pts: [number, number][] = [[x, y]];
        for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 170; y += (r() - 0.5) * 170; pts.push([x, y]); }
        tiled((ox, oy) => { g.strokeStyle = "rgb(210,0,0)"; g.lineWidth = 6; g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke(); });
      }
      for (let i = 0; i < 220; i++) { const x = r() * S, y = r() * S, q = 3 + r() * 3.5; tiled((ox, oy) => { g.fillStyle = r() > 0.4 ? "rgb(170,0,0)" : "rgb(0,200,0)"; g.beginPath(); g.arc(x + ox, y + oy, q, 0, 7); g.fill(); }); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = texAniso(16); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    return t;
  });

const MARK_TILE: Record<Marks, number> = { grass: 6, grit: 4.4 };
const marksFor = (color: string): Marks => { const k = new THREE.Color(color); return k.g > k.r * 1.04 && k.g > k.b * 1.08 ? "grass" : "grit"; };

const alive = <M extends THREE.Material>(m: M, sway = false, marks: Marks | null = null, water = false): M => {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, LIVE);
    if (marks) shader.uniforms.uMarks = { value: marksTexture(marks) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime, uWind; varying vec3 vWp; varying float vUp;")
      .replace("#include <project_vertex>", `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 wPos = modelMatrix * mvPosition;
        ${sway ? `
        float bend = pow(min(max(position.y, 0.0), 1.6), 1.5);
        float ph = wPos.x * 0.33 + wPos.z * 0.21;
        float gust = sin(uTime * 1.9 + ph) * 0.6 + sin(uTime * 3.1 + ph * 1.7) * 0.4;
        wPos.x += gust * bend * 0.085 * uWind; wPos.z += gust * bend * 0.035 * uWind;` : ""}
        vWp = wPos.xyz;
        vUp = normalize(mat3(modelMatrix) * objectNormal).y;
        mvPosition = viewMatrix * wPos;
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uTime, uCloud; uniform sampler2D uNoise; varying vec3 vWp; varying float vUp;${marks ? " uniform sampler2D uMarks;" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        ${water ? `
        // Masterpiece animated stylized water: layered flowing caustics + Fresnel sky sheen + sparkling glints
        float w1 = texture2D(uNoise, vWp.xz * 0.13 + vec2(uTime * 0.055, uTime * 0.028)).r;
        float w2 = texture2D(uNoise, vWp.xz * 0.29 - vec2(uTime * 0.042, -uTime * 0.048)).r;
        float w3 = texture2D(uNoise, vWp.xz * 0.58 + vec2(-uTime * 0.03, uTime * 0.06)).r;
        float caustic = smoothstep(0.50, 0.78, (w1 + w2) * 0.5);
        float sparkle = smoothstep(0.76, 0.90, w1 * 0.45 + w2 * 0.35 + w3 * 0.35);
        float foam = smoothstep(0.68, 0.85, w1 * 0.6 + w2 * 0.4);
        vec3 deepCol = diffuseColor.rgb * (0.76 + 0.32 * w1);
        vec3 brightCol = diffuseColor.rgb * 1.38 + vec3(0.18, 0.28, 0.34);
        diffuseColor.rgb = mix(deepCol, brightCol, caustic * 0.68);
        diffuseColor.rgb += vec3(0.38, 0.46, 0.52) * foam * 0.42 + vec3(0.75, 0.85, 0.92) * sparkle * 0.52;
        ` : `
        // World-space painterly brush variation + rich ground-contact AO near y=0 for solid physical weight
        float brush = (texture2D(uNoise, (vWp.xz + vWp.xy * 0.7) * 0.22).r - 0.5) * 0.10;
        float wallAO = 1.0 - (1.0 - abs(vUp)) * (1.0 - smoothstep(0.0, 0.62, max(vWp.y, 0.0))) * 0.24;
        diffuseColor.rgb *= (1.0 + brush) * wallAO;
        `}
      }${marks ? `
      {
        vec4 k = texture2D(uMarks, vWp.xz * ${(1 / MARK_TILE[marks]).toFixed(4)});
        float patchy = 0.55 + 0.9 * smoothstep(0.38, 0.62, texture2D(uNoise, vWp.xz * 0.045).r);
        float on = smoothstep(0.55, 0.85, vUp) * (1.0 - smoothstep(8.0, 20.0, distance(vWp, cameraPosition)));
        diffuseColor.rgb *= 1.0 + (texture2D(uNoise, vWp.xz * 0.011).r - 0.5) * 0.14;
        diffuseColor.rgb *= 1.0 + (texture2D(uNoise, vWp.xz * 0.55).r - 0.5) * 0.08;
        diffuseColor.rgb *= 1.0 - ${marks === "grass" ? "0.42" : "0.34"} * k.r * on * min(1.0, patchy);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(1.0), diffuseColor.rgb * ${marks === "grass" ? "vec3(1.30, 1.24, 0.95)" : "vec3(1.20)"}), k.g * on * 0.82);
      }` : ""}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      if (uCloud > 0.0) {
          float f = texture2D(uNoise, vWp.xz * 0.011 + vec2(uTime * 0.014, uTime * 0.006)).r;
          reflectedLight.directDiffuse *= 1.0 - smoothstep(0.52, 0.64, f) * uCloud;
        }`);
  };
  m.customProgramCacheKey = () => `alive8:${(m as THREE.Material).type}:${sway}:${marks}:${water}`;
  return m;
};

// Soft radial light pool texture for ground bounce under streetlamps (NO hard paper triangles!)
const poolTexture = () =>
  once("poolTexture8", () => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!, grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,248,224,0.92)");
    grd.addColorStop(0.32, "rgba(255,222,162,0.44)");
    grd.addColorStop(0.68, "rgba(255,196,120,0.12)");
    grd.addColorStop(1, "rgba(255,180,100,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  });
const POOL_PLANE = once("poolPlane", () => new THREE.PlaneGeometry(1, 1));
const poolMaterial = (color: string, opacity = 0.24) =>
  once(`poolMat8:${color}:${opacity.toFixed(2)}`, () =>
    new THREE.MeshBasicMaterial({
      map: poolTexture(),
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color,
      fog: false,
    }),
  );

// Per-material specular gloss, rain/night wetness sensitivity, metallic Fresnel, foliage translucency & bump relief
type MatProfile = { specK: number; specPow: number; wetK: number; bumpScale: number; metalK?: number; foliage?: number };
const SPEC_PROFILE: Record<string, MatProfile> = {
  water:           { specK: 0.90, specPow: 58, wetK: 1.00, bumpScale: 0.048, metalK: 0.14 },
  marble:          { specK: 0.64, specPow: 48, wetK: 0.65, bumpScale: 0.026 },
  metal:           { specK: 0.72, specPow: 42, wetK: 0.55, bumpScale: 0.042, metalK: 0.74 },
  brushed_metal:   { specK: 0.66, specPow: 46, wetK: 0.50, bumpScale: 0.028, metalK: 0.68 },
  planks:          { specK: 0.36, specPow: 34, wetK: 0.45, bumpScale: 0.056 },
  wood_fine:       { specK: 0.38, specPow: 36, wetK: 0.30, bumpScale: 0.032 },
  asphalt:         { specK: 0.20, specPow: 28, wetK: 1.00, bumpScale: 0.052 },
  cobble:          { specK: 0.34, specPow: 30, wetK: 0.92, bumpScale: 0.078 },
  tiles:           { specK: 0.40, specPow: 38, wetK: 0.68, bumpScale: 0.040 },
  checker:         { specK: 0.34, specPow: 34, wetK: 0.62, bumpScale: 0.036 },
  bricks:          { specK: 0.15, specPow: 20, wetK: 0.25, bumpScale: 0.082 },
  shingles:        { specK: 0.22, specPow: 24, wetK: 0.45, bumpScale: 0.068 },
  terracotta_roof: { specK: 0.34, specPow: 30, wetK: 0.55, bumpScale: 0.088 },
  lantern_silk:    { specK: 0.26, specPow: 22, wetK: 0.10, bumpScale: 0.042 },
  stone_temple:    { specK: 0.22, specPow: 24, wetK: 0.68, bumpScale: 0.084 },
  bamboo_slats:    { specK: 0.32, specPow: 30, wetK: 0.38, bumpScale: 0.064 },
  neon_facade:     { specK: 0.74, specPow: 52, wetK: 0.50, bumpScale: 0.032, metalK: 0.32 },
  concrete:        { specK: 0.16, specPow: 20, wetK: 0.62, bumpScale: 0.044 },
  siding:          { specK: 0.18, specPow: 24, wetK: 0.30, bumpScale: 0.048 },
  stucco:          { specK: 0.10, specPow: 16, wetK: 0.18, bumpScale: 0.034 },
  plaster_wall:    { specK: 0.11, specPow: 16, wetK: 0.18, bumpScale: 0.034 },
  grass:           { specK: 0.09, specPow: 14, wetK: 0.18, bumpScale: 0.038, foliage: 0.38 },
  foliage:         { specK: 0.14, specPow: 18, wetK: 0.15, bumpScale: 0.068, foliage: 0.82 },
  fabric:          { specK: 0.08, specPow: 12, wetK: 0.08, bumpScale: 0.028 },
  window_dark:     { specK: 0.82, specPow: 58, wetK: 0.45, bumpScale: 0.006, metalK: 0.28 },
  window_glow:     { specK: 0.58, specPow: 44, wetK: 0.25, bumpScale: 0.0 },
  stripes:         { specK: 0.18, specPow: 22, wetK: 0.30, bumpScale: 0.026 },
};
const profileFor = (pattern?: string, isGlass?: boolean): MatProfile => {
  if (isGlass) return { specK: 0.78, specPow: 56, wetK: 0.50, bumpScale: 0, metalK: 0.22 };
  if (pattern && SPEC_PROFILE[pattern]) return SPEC_PROFILE[pattern];
  return { specK: 0.16, specPow: 22, wetK: 0.35, bumpScale: 0 };
};

/** Automatically classify the ~90% of 3D object parts that omit `pattern` so foliage, wood furniture,
 * lit windows, dark glass, architecture plaster, and metal surfaces all get tactile albedo + bump relief. */
export function inferAutoPattern(p: Part, color: string): { pattern: string; tile: number } | null {
  if (p.sign) return null;
  if (p.pattern) return { pattern: p.pattern, tile: p.tile ?? 1 };
  const c = new THREE.Color(color);
  const maxC = Math.max(c.r, c.g, c.b);
  const minC = Math.min(c.r, c.g, c.b);
  const sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0;
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  // Lit building/shophouse rectangular glow windows -> rich interior curtains + mullions + glass sheen!
  if (p.glow) {
    if (p.box) {
      const [w, h, d] = p.box;
      const thin = Math.min(w, h, d);
      const wide = Math.max(w, h);
      const mid = w + h + d - thin - wide;
      if (thin <= 0.26 && wide >= 0.55 && mid >= 0.45) {
        return { pattern: "window_glow", tile: Math.max(0.85, Math.min(2.1, wide / Math.max(1, Math.round(wide / 1.45)))) };
      }
    }
    return null;
  }

  // Organic foliage canopies & leaves -> painterly leaf-cluster texture + organic leafy bump relief!
  if (p.blob !== undefined || p.leaf !== undefined) {
    return { pattern: "foliage", tile: 0.85 };
  }
  if (p.rock !== undefined) {
    return { pattern: "concrete", tile: 1.1 };
  }
  if (p.cone !== undefined && c.g > c.r * 1.05 && c.g > c.b * 1.05) {
    return { pattern: "foliage", tile: 0.8 };
  }

  // Transparent or thin very-dark rectangular window glass panes -> diagonal sky reflections!
  if (p.opacity !== undefined) {
    return { pattern: "window_dark", tile: 1.4 };
  }
  if (p.box) {
    const [w, h, d] = p.box;
    const minDim = Math.min(w, h, d);
    const maxDim = Math.max(w, h, d);
    const midDim = w + h + d - minDim - maxDim;
    // Skip micro-details (< 0.16m) so buttons/rivets stay super clean
    if (maxDim < 0.16) return null;
    // Large flat thin dark panel (e.g. subway windows, glass storefronts, TV screens)
    if (minDim <= 0.16 && maxDim >= 0.75 && midDim >= 0.55 && lum < 0.09 && c.b >= c.r * 0.92) {
      return { pattern: "window_dark", tile: Math.max(1.0, Math.min(2.4, maxDim)) };
    }
    // Warm wood furniture / tables / chairs / shelves / pianos / counters
    if (c.r > c.g * 1.08 && c.g > c.b * 1.08 && lum > 0.04 && lum < 0.52 && sat > 0.18) {
      return { pattern: "wood_fine", tile: Math.max(0.7, Math.min(1.8, maxDim * 0.65)) };
    }
    // Dark cool metal / steel / vehicles / frames / subway hulls (accounts for Three.js linear-RGB saturation!)
    if ((lum < 0.14 && sat < 0.60) || (c.b > c.r * 1.05 && sat < 0.38 && lum < 0.42)) {
      return { pattern: "brushed_metal", tile: Math.max(0.8, Math.min(2.0, maxDim * 0.6)) };
    }
    // Structural walls / concrete / pillars / building facades / sidewalks
    if (maxDim >= 0.65) {
      return { pattern: "plaster_wall", tile: Math.max(1.1, Math.min(2.6, maxDim * 0.45)) };
    }
    return { pattern: "stucco", tile: 1.0 };
  }
  if (p.wall || p.roof) {
    return { pattern: p.roof ? "shingles" : "plaster_wall", tile: 1.4 };
  }
  if (p.cyl || p.tube) {
    if (c.r > c.g * 1.1 && c.g > c.b * 1.08 && lum < 0.45) {
      return { pattern: "wood_fine", tile: 0.9 };
    }
    if (lum < 0.28 || sat < 0.24) {
      return { pattern: "brushed_metal", tile: 0.9 };
    }
  }
  return null;
}

const materialOf = (p: Part, color: string, doubleSided: boolean, land = false): THREE.Material => {
  // Smooth sculptural shading on organic foliage blobs; keep crisp facets on chiseled rocks & low-seg cones only
  const facets = p.flat ?? (p.rock !== undefined || (p.cone !== undefined && (p.seg ?? 24) < 14));
  const autoPat = inferAutoPattern(p, color);
  const effPat = autoPat?.pattern;
  const effTile = autoPat?.tile ?? p.tile ?? 1;
  const map = p.sign
    ? signTexture(p.text ?? "", color, p.textColor ?? "#22160e", p.sign[0], p.sign[1])
    : effPat
      ? patternTexture(effPat, effTile)
      : null;
  const bumpMap = !p.sign && !p.glow && effPat && effPat !== "window_glow" ? patternBumpTexture(effPat, effTile) : null;
  const isWater = effPat === "water";
  const isGlass = p.opacity !== undefined;
  const prof = profileFor(effPat, isGlass);
  const marks = land && !p.pattern && !p.glow && !isGlass && p.box && p.box[1] <= 0.3 && p.box[0] >= 1.5 && p.box[2] >= 1.5 ? marksFor(color) : null;
  return once(`mat28:${color}:${p.glow}:${facets}:${map?.uuid}:${bumpMap?.uuid}:${p.opacity}:${doubleSided}:${marks}:${!!p.sign}:${isWater}:${effPat ?? ""}`, () => {
    const common = {
      color: p.sign ? "#ffffff" : color,
      map,
      transparent: isGlass,
      opacity: p.opacity ?? 1,
      depthWrite: !isGlass,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    };
    if (p.glow) {
      // Lit windows, silk lanterns & skyscraper bays keep crisp interior texture detail while still triggering soft bloom
      const c = new THREE.Color(p.sign ? "#ffffff" : color);
      if (!p.sign) {
        const mul = effPat === "window_glow" || effPat === "neon_facade" ? 1.16 : effPat === "lantern_silk" ? 1.24 : 1.38;
        c.multiplyScalar(mul);
      }
      return new THREE.MeshBasicMaterial({ ...common, color: c });
    }
    if (p.sign) {
      return new THREE.MeshBasicMaterial({ ...common, color: new THREE.Color("#f4f2ee") });
    }
    const phong = new THREE.MeshPhongMaterial({
      ...common,
      flatShading: facets,
      bumpMap,
      bumpScale: bumpMap ? prof.bumpScale : 0,
      shininess: prof.specPow,
    });
    return twoTone(alive(phong, false, marks, isWater), 1, {
      specK: prof.specK,
      specPow: prof.specPow,
      wetK: prof.wetK,
      metalK: prof.metalK ?? 0,
      foliage: prof.foliage ?? 0,
    });
  });
};

// ---------------------------------------------------------------- Native GLB/GLTF loader (Blender / Kenney CC0 models)
const GLTF_CACHE = new Map<string, Promise<THREE.Group>>();
const loadGltfNormalized = (url: string): Promise<THREE.Group> => {
  if (!GLTF_CACHE.has(url)) {
    const loader = new GLTFLoader();
    GLTF_CACHE.set(
      url,
      new Promise((resolve, reject) => {
        loader.load(
          url,
          (gltf) => {
            const root = gltf.scene;
            // Ground bottom-center to (0, 0, 0) so placement matches JSON parts
            const box = new THREE.Box3().setFromObject(root);
            const center = box.getCenter(new THREE.Vector3());
            root.position.set(-center.x, -box.min.y, -center.z);
            const wrapper = new THREE.Group();
            wrapper.add(root);
            resolve(wrapper);
          },
          undefined,
          reject,
        );
      }),
    );
  }
  return GLTF_CACHE.get(url)!;
};

type DrawnGltf = { url: string; matrix: THREE.Matrix4; color?: string; cast: boolean };

const GLTF_MAT_CACHE = new WeakMap<THREE.Group, Map<string, THREE.Group>>();
const cloneConvertedGltf = (src: THREE.Group, color: string | undefined, cast: boolean): THREE.Group => {
  const matKey = `${color ?? ""}|${cast ? 1 : 0}`;
  let byKey = GLTF_MAT_CACHE.get(src);
  if (!byKey) {
    byKey = new Map();
    GLTF_MAT_CACHE.set(src, byKey);
  }
  let proto = byKey.get(matKey);
  if (!proto) {
    proto = src.clone(true);
    const tint = color ? new THREE.Color(color) : null;
    proto.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = cast;
      m.receiveShadow = true;
      m.frustumCulled = false;
      const convert = (mat: THREE.Material): THREE.Material => {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.needsUpdate = true;
        }
        if (std.emissive && std.emissiveIntensity > 0.5 && (std.emissive.r + std.emissive.g + std.emissive.b > 0.5 || std.map)) {
          return new THREE.MeshBasicMaterial({
            color: std.map ? new THREE.Color("#ffffff") : std.emissive.clone().multiplyScalar(1.38),
            map: std.map ?? null,
            side: THREE.DoubleSide,
            toneMapped: false,
          });
        }
        const col = std.map ? new THREE.Color("#ffffff") : std.color ? std.color.clone() : new THREE.Color("#cccccc");
        if (tint && !std.map) col.lerp(tint, 0.25);
        const metalness = std.metalness ?? 0.08;
        const hasVtxCol = !std.map && !!m.geometry.getAttribute("color");
        return new THREE.MeshPhongMaterial({
          color: col,
          map: std.map ?? null,
          vertexColors: hasVtxCol,
          shininess: metalness > 0.6 ? 68 : 22,
          specular: new THREE.Color(metalness > 0.6 ? "#fff6dc" : "#404050"),
          transparent: std.transparent,
          opacity: std.opacity,
          side: std.map ? THREE.DoubleSide : std.side,
        });
      };
      m.material = Array.isArray(m.material) ? m.material.map(convert) : convert(m.material);
    });
    proto.updateMatrixWorld(true);
    byKey.set(matKey, proto);
  }
  return proto.clone(true);
};

const GltfBatch: React.FC<{ items: DrawnGltf[] }> = ({ items }) => {
  const [loaded, setLoaded] = useState<Array<THREE.Group | null> | null>(null);
  const advance = useThree((s) => s.advance);
  const lockRef = React.useRef<number | null>(null);
  const key = useMemo(
    () => items.map((it) => `${it.url}|${it.color ?? ""}|${it.cast ? 1 : 0}`).join(";"),
    [items],
  );

  useEffect(() => {
    if (items.length === 0) {
      setLoaded([]);
      return;
    }
    const handle = delayRender(`gltf-batch-${items.length}`);
    lockRef.current = handle;
    let aliveFlag = true;
    Promise.all(
      items.map(async (item) => {
        try {
          const src = await loadGltfNormalized(staticFile(item.url));
          return cloneConvertedGltf(src, item.color, item.cast);
        } catch (err) {
          console.error(`[Location3D] Failed to load gltf ${item.url}:`, err);
          return null;
        }
      }),
    ).then((res) => {
      if (!aliveFlag) {
        if (lockRef.current === handle) {
          lockRef.current = null;
          continueRender(handle);
        }
        return;
      }
      setLoaded(res);
    });
    return () => {
      aliveFlag = false;
      if (lockRef.current === handle) {
        lockRef.current = null;
        continueRender(handle);
      }
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Call R3F advance() EXACTLY ONCE for the entire batch of Blender GLBs (65x faster!)
  useEffect(() => {
    if (!loaded || lockRef.current === null) return;
    const h = lockRef.current;
    lockRef.current = null;
    try {
      advance(performance.now());
    } catch {
      // safe fallback
    }
    continueRender(h);
  }, [loaded, advance]);

  if (!loaded || loaded.length === 0) return null;
  return (
    <group name="blender-glbs">
      {loaded.map((scene, idx) => {
        const it = items[idx];
        if (!scene || !it) return null;
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scl = new THREE.Vector3();
        it.matrix.decompose(pos, quat, scl);
        return (
          <group key={idx} position={pos} quaternion={quat} scale={scl}>
            <primitive object={scene} />
          </group>
        );
      })}
    </group>
  );
};

// ---------------------------------------------------------------- flatten the JSON tree into meshes
const ANIMAL_3D_RE = /(buffalo|cow|pig|chicken|rooster|duck|dog|cat|koi|horse|bird|rabbit|bear|fox|deer|fish)/i;
const animalInkMaterial = once("animalInkMat55", () => new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { c: { value: new THREE.Color("#241726") }, w: { value: 4.0 }, res: { value: new THREE.Vector2(1080, 1920) } },
  vertexShader: `uniform float w; uniform vec2 res;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec4 clip = projectionMatrix * mv;
      vec3 nv = normalize(normalMatrix * normal);
      vec2 dir = normalize((projectionMatrix * vec4(nv.xy, 0.0, 0.0)).xy + vec2(1e-5));
      clip.xy += dir * (w * clamp(16.0 / max(-mv.z, 1.0), 0.55, 1.15)) * 2.0 / res * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: "uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}",
}));

type Drawn = { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4; ink: boolean; forceHullInk?: boolean; cast: boolean; color: string; isGlass?: boolean };

const flatten = (
  parts: Part[],
  objects: Objects,
  parent: THREE.Matrix4,
  main: string | undefined,
  inObject: boolean,
  out: Drawn[],
  gltfs: DrawnGltf[],
  land = false,
  time = 0,
  forceAnimalInk = false,
) => {
  for (const p of parts) {
    const count = p.repeat?.count ?? 1;
    for (let i = 0; i < count; i++) {
      const m = parent.clone().multiply(partMatrix(p, i, time));
      if (p.use) {
        const obj = objects[p.use];
        const isAnimal = forceAnimalInk || ANIMAL_3D_RE.test(p.use);
        if (obj) flatten(obj.parts, objects, m, p.color && p.color !== "main" ? p.color : obj.main, true, out, gltfs, false, time, isAnimal);
        continue;
      }
      if (p.gltf) {
        const color = p.color === "main" ? main : p.color;
        gltfs.push({ url: p.gltf, matrix: m, color, cast: p.shadow });
        continue;
      }
      const color = p.color === "main" ? main ?? "#cccccc" : p.color!;
      const thin = p.leaf !== undefined || p.sign !== undefined || p.tube !== undefined;
      out.push({
        geometry: geometryOf(p),
        material: materialOf(p, color, p.leaf !== undefined, land && !inObject),
        matrix: m,
        color,
        ink: p.ink ?? (inObject && !p.glow && !thin && p.opacity === undefined),
        forceHullInk: forceAnimalInk && !p.glow && !thin && p.opacity === undefined,
        cast: p.shadow && !p.glow && p.opacity === undefined,
        isGlass: p.opacity !== undefined,
      });
    }
  }
};

const Mesh: React.FC<{ d: Drawn; hullInk: boolean; allowAnimalInk?: boolean }> = ({ d, hullInk, allowAnimalInk = true }) => (
  <>
    <mesh
      geometry={d.geometry}
      material={d.material}
      matrix={d.matrix}
      matrixAutoUpdate={false}
      castShadow={d.cast}
      receiveShadow={d.material.type === "MeshLambertMaterial" || d.material.type === "MeshPhongMaterial"}
    />
    {d.ink && (hullInk || (allowAnimalInk && d.forceHullInk)) && (
      <mesh
        geometry={inkGeometryOf(d.geometry)}
        material={d.forceHullInk ? animalInkMaterial : inkMaterial}
        matrix={d.matrix}
        matrixAutoUpdate={false}
      />
    )}
  </>
);

// ---------------------------------------------------------------- terrain
type T = Terrain;
const terrainGeometry = (t: T) =>
  once(`terrain:${JSON.stringify(t)}`, () => {
    const cells = Math.round(t.size / t.cell), o = -Math.round(cells / 2), pos: number[] = [], col: number[] = [];
    const palette = t.colors.map((c) => new THREE.Color(c)), c = new THREE.Color(), r = RNG(t.seed + 40);
    const pushTri = (a: number[], b: number[], d: number[]) => {
      pos.push(...a, ...b, ...d);
      const v = fbm((a[0] + b[0] + d[0]) * 0.012 + 8, (a[2] + b[2] + d[2]) * 0.012, t.seed + 2) * (palette.length - 1) * 1.45 - 0.2;
      const i = Math.max(0, Math.min(palette.length - 1, v)), lo = Math.floor(i), hi = Math.min(palette.length - 1, lo + 1);
      c.copy(palette[lo]).lerp(palette[hi], smooth(0.35, 0.65, i - lo)).multiplyScalar(0.95 + r() * 0.1);
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    };
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const v = (a: number, b: number) => { const x = (o + i + a) * t.cell, z = (o + j + b) * t.cell; return [x, groundHeight(t, x, z), z]; };
      const a = v(0, 0), b = v(1, 0), d = v(0, 1), e = v(1, 1);
      pushTri(a, d, b); pushTri(b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
const terrainMaterial = (kind: Marks) => once(`terrainmat6:${kind}`, () => twoTone(alive(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), false, kind)));

// ---------------------------------------------------------------- scatter
const Scattered: React.FC<{ s: LocationData["scatter"][number]; objects: Objects; terrain?: T; id: string }> = ({ s, objects, terrain, id }) => {
  const mesh = once(`scatter:${id}:${JSON.stringify(s)}`, () => {
    const objDef = objects[s.use];
    if (!objDef) return null;
    const drawn: Drawn[] = [];
    const gltfs: DrawnGltf[] = [];
    flatten(objDef.parts, objects, new THREE.Matrix4(), objDef.main, true, drawn, gltfs);
    // v61 CRITICAL: GLTF-only objects (e.g. tree_stylized_glb) yield drawn=[] — NEVER call mergeGeometries([]) (throws TypeError reading 'index')!
    if (drawn.length === 0) return null;
    const geoms = drawn
      .filter((d) => Boolean(d?.geometry))
      .map((d) => {
        const g = (d.geometry.index ? d.geometry.toNonIndexed() : d.geometry.clone()).applyMatrix4(d.matrix);
        const n = g.getAttribute("position").count, c = new THREE.Color(d.color), col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        for (const a of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(a)) g.deleteAttribute(a);
        return g;
      });
    if (geoms.length === 0) return null;
    const merged = mergeGeometries(geoms);
    if (!merged) return null;
    const m = twoTone(alive(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true));
    const inst = new THREE.InstancedMesh(merged, m, s.count), o = new THREE.Object3D();
    scatterPlacements(s, terrain).forEach((q, i) => {
      o.position.set(q.x, q.y, q.z);
      o.rotation.y = q.turn; o.scale.setScalar(q.scale); o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    });
    inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  });
  if (!mesh) return null;
  return <primitive object={mesh} />;
};

// ---------------------------------------------------------------- sky: Ghibli/Shinkai volumetric painted clouds, distant horizon ridges, Milky Way stars & corona
const SkyDome: React.FC<{
  colors: [string, string, string];
  sun: THREE.Vector3;
  sunColor: string;
  cloudPalette: { lit: string; mid: string; shade: string };
  time: number;
  clouds: number;
  wind: number;
  lightsOnly: boolean;
  isNight: boolean;
  indoor: boolean;
}> = ({ colors, sun, sunColor, cloudPalette, time, clouds, wind, lightsOnly, isNight, indoor }) => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          a: { value: new THREE.Color(colors[0]) },
          b: { value: new THREE.Color(colors[1]) },
          c: { value: new THREE.Color(colors[2]) },
          clLit: { value: new THREE.Color(cloudPalette.lit) },
          clMid: { value: new THREE.Color(cloudPalette.mid) },
          clShd: { value: new THREE.Color(cloudPalette.shade) },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          sunCol: { value: new THREE.Color("#fff2dc") },
          time: { value: 0 },
          cloud: { value: 0 },
          only: { value: 0 },
          isNight: { value: 0 },
          indoor: { value: 0 },
          noise: { value: cloudNoise },
        },
        vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec3 d;
          uniform vec3 a, b, c, clLit, clMid, clShd, sunDir, sunCol;
          uniform float time, cloud, only, isNight, indoor;
          uniform sampler2D noise;

          float hash13(vec3 p){
            p = fract(p * 0.1031);
            p += dot(p, p.zyx + 31.32);
            return fract((p.x + p.y) * p.z);
          }

          void main(){
            vec3 n = normalize(d);
            float h = clamp(n.y, -0.2, 1.0);
            float az = atan(n.x, n.z);

            // v55 Portrait-tuned Rayleigh/Mie sky gradient (shows warm #FFD9A0 horizon -> #7FA9D6 upper sky clearly in 9:16 FOV!)
            vec3 k = mix(c, b, smoothstep(-0.02, 0.16, h));
            k = mix(k, a, smoothstep(0.12, 0.46, h));
            float horBand = exp(-max(h, 0.0) * 11.5);
            k += mix(sunCol * 0.14, vec3(0.08, 0.11, 0.24), isNight) * horBand;

            // Sun / Moon atmospheric Mie scattering & double halo corona
            float s = max(dot(n, sunDir), 0.0);
            float glowScale = mix(1.0, 0.36, isNight);
            vec3 discCol = mix(sunCol, vec3(0.88, 0.94, 1.0), isNight * 0.75);
            k += discCol * (pow(s, 220.0) * 0.55 + pow(s, 26.0) * 0.18 * glowScale + pow(s, 5.0) * 0.08 * glowScale);

            // Multi-scale night starfield + subtle diagonal Milky Way cosmic stardust band
            if (isNight > 0.5 && h > 0.03) {
              float elevMask = smoothstep(0.03, 0.24, h);
              float mwAxis = exp(-pow(n.x * 0.62 + n.y * 0.54 - n.z * 0.42 - 0.12, 2.0) * 12.0);
              float mwTex = texture2D(noise, n.xz * 0.85 + vec2(0.17, 0.31)).r * texture2D(noise, n.xy * 1.65).r;
              k += mix(vec3(0.14, 0.20, 0.42), vec3(0.32, 0.22, 0.52), mwTex) * mwAxis * mwTex * 0.55 * elevMask;

              vec3 sp1 = n * 95.0;
              vec3 id1 = floor(sp1);
              float hs1 = hash13(id1);
              vec3 f1 = fract(sp1) - 0.5;
              vec3 off1 = vec3(hash13(id1 + 1.3), hash13(id1 + 2.7), hash13(id1 + 4.1)) - 0.5;
              float d1 = length(f1 - off1 * 0.65);
              float tw1 = 0.62 + 0.38 * sin(time * 2.4 + hs1 * 42.0);
              float star1 = smoothstep(0.12, 0.015, d1) * step(0.960, hs1) * tw1;

              vec3 sp2 = n * 190.0;
              vec3 id2 = floor(sp2);
              float hs2 = hash13(id2 + 19.0);
              vec3 f2 = fract(sp2) - 0.5;
              vec3 off2 = vec3(hash13(id2 + 5.1), hash13(id2 + 7.7), hash13(id2 + 9.3)) - 0.5;
              float d2 = length(f2 - off2 * 0.65);
              float star2 = smoothstep(0.10, 0.02, d2) * step(0.948, hs2) * (0.45 + 0.55 * fract(hs2 * 13.0));
              vec3 starTint = mix(vec3(0.80, 0.90, 1.0), vec3(1.0, 0.92, 0.78), fract(hs1 * 17.0));
              k += starTint * (star1 * 1.05 + star2 * 0.55) * elevMask;
            }

            // Studio Ghibli / Makoto Shinkai sculpted volumetric cumulus clouds
            float effCloud = cloud > 0.01 ? max(cloud, 0.34) : 0.0;
            float covered = 0.0;
            if (effCloud > 0.0 && h > 0.015) {
              vec2 proj = n.xz / (h + 0.24);
              vec2 uv1 = proj * 0.14 + vec2(time * 0.0018, time * 0.0005);
              vec2 uv2 = proj * 0.29 - vec2(time * 0.0011, time * 0.0009);
              vec2 uv3 = proj * 0.58 + vec2(time * 0.0007, -time * 0.0006);
              float f1 = texture2D(noise, uv1).r;
              float f2 = texture2D(noise, uv2).r;
              float f3 = texture2D(noise, uv3).r;
              float f = f1 * 0.56 + f2 * 0.30 + f3 * 0.14;
              float edge = 0.64 - effCloud * 0.23;
              float body = smoothstep(edge, edge + 0.15, f) * smoothstep(0.02, 0.15, h) * (1.0 - smoothstep(0.76, 0.98, h));
              // Directional cloud self-shadowing (sample shifted toward sun!)
              vec2 sunStep = normalize(sunDir.xz + vec2(0.001)) * 0.024;
              float fSun = texture2D(noise, uv1 + sunStep).r * 0.65 + texture2D(noise, uv2 + sunStep * 1.4).r * 0.35;
              float litBand = smoothstep(edge - 0.02, edge + 0.16, f - (fSun - f) * 1.4);
              float rimGlow = smoothstep(0.08, 0.42, body) * (1.0 - smoothstep(0.42, 0.92, body)) * (0.35 + 0.65 * pow(s, 3.0));
              vec3 cl = mix(clShd, clMid, smoothstep(0.15, 0.65, litBand));
              cl = mix(cl, clLit, smoothstep(0.55, 0.95, litBand));
              cl += discCol * (rimGlow * 0.35 + pow(s, 8.0) * 0.18);
              float maxAlpha = mix(0.84, 0.48, isNight);
              k = mix(k, cl, body * maxAlpha);
              covered = body * maxAlpha;
            }

            // Crisp radiant sun or moon disc
            float disc = smoothstep(0.99915, 0.99950, s);
            k = mix(k, discCol * mix(1.32, 1.12, isNight), disc * (1.0 - covered * 0.68));

            // 360-deg misty layered distant horizon ridges (eliminates bare empty horizon cut!)
            if (indoor < 0.5 && h > -0.04 && h < 0.13) {
              float rFar = 0.030 + 0.022 * sin(az * 3.0 + 0.7) + 0.014 * sin(az * 7.0 - 1.2) + 0.008 * cos(az * 13.0 + 2.1);
              float rNear = 0.016 + 0.013 * sin(az * 5.0 + 2.4) + 0.009 * cos(az * 11.0 + 0.5);
              float mFar = (1.0 - smoothstep(rFar - 0.004, rFar + 0.005, h)) * smoothstep(-0.02, 0.002, h);
              float mNear = (1.0 - smoothstep(rNear - 0.003, rNear + 0.004, h)) * smoothstep(-0.02, 0.002, h);
              vec3 farCol = mix(c, a * 0.62 + vec3(0.06, 0.07, 0.14), 0.36);
              vec3 nearCol = mix(c, a * 0.44 + vec3(0.04, 0.05, 0.11), 0.56);
              k = mix(k, farCol, mFar * 0.68);
              k = mix(k, nearCol, mNear * 0.78);
            }

            if (only > 0.5) k = vec3(disc);
            gl_FragColor = vec4(k, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [colors],
  );
  material.uniforms.clLit.value.set(cloudPalette.lit);
  material.uniforms.clMid.value.set(cloudPalette.mid);
  material.uniforms.clShd.value.set(cloudPalette.shade);
  material.uniforms.sunDir.value.copy(sun);
  material.uniforms.sunCol.value.set(sunColor);
  material.uniforms.time.value = time * Math.max(0.25, wind);
  material.uniforms.cloud.value = clouds;
  material.uniforms.only.value = lightsOnly ? 1 : 0;
  material.uniforms.isNight.value = isNight ? 1 : 0;
  material.uniforms.indoor.value = indoor ? 1 : 0;
  return (
    <mesh
      material={material}
      scale={1400}
      renderOrder={10}
      frustumCulled={false}
      ref={(m) => {
        if (m) m.layers.set(NOINK);
      }}
    >
      <sphereGeometry args={[1, 48, 24]} />
    </mesh>
  );
};

// ---------------------------------------------------------------- Real 3D Fresnel-Faded Volumetric Light Cones & Firelight Halos
const BEAM_CONE_GEO = once("beamCone8", () => {
  // Open tapered cylinder: narrow top (0.14) -> wide soft base (1.0), origin at TOP so it hangs down from lamps!
  const g = new THREE.CylinderGeometry(0.12, 1.0, 1.0, 24, 1, true);
  g.translate(0, -0.5, 0);
  return g;
});
const BEAM_HALO_GEO = once("beamHalo8", () => new THREE.SphereGeometry(1, 20, 14));

const makeBeamConeMaterial = (color: string, opacity: number) =>
  once(`beamConeMat8:${color}:${opacity.toFixed(2)}`, () =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          // Ultra-soft Fresnel radial edge fade (zero hard cone edges!) + smooth vertical dissipation
          float fres = pow(abs(dot(vNormalV, vViewDir)), 2.2);
          float vFade = smoothstep(0.0, 0.58, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float a = fres * vFade * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    }),
  );

const makeFireHaloMaterial = (color: string, opacity: number) =>
  once(`fireHaloMat8:${color}:${opacity.toFixed(2)}`, () =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      fog: false,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        void main() {
          float core = pow(max(dot(vNormalV, vViewDir), 0.0), 2.8);
          float a = core * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    }),
  );

// ---------------------------------------------------------------- True 3D Floating Atmospheric Depth Particles (Bokeh dust / fireflies / neon mist)
const Atmosphere3D: React.FC<{
  stage: [number, number, number];
  seed: number;
  lightName: LightName;
  indoor: boolean;
  time: number;
}> = ({ stage, seed, lightName, indoor, time }) => {
  const count = indoor ? 56 : 84;
  const { geo, mat } = useMemo(() => {
    const r = RNG(seed + 911);
    const pos = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    const sz = new Float32Array(count);
    const spanX = indoor ? 7.5 : 16;
    const spanY = indoor ? 3.2 : 7.5;
    const spanZ = indoor ? 7.5 : 16;
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 0] = stage[0] + (r() - 0.5) * spanX;
      pos[i * 3 + 1] = stage[1] + 0.35 + r() * spanY;
      pos[i * 3 + 2] = stage[2] + (r() - 0.5) * spanZ;
      ph[i] = r() * Math.PI * 2;
      sz[i] = 0.65 + r() * 1.15;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color("#fff0c4") },
        uColorB: { value: new THREE.Color("#ffd082") },
        uAlpha: { value: 0.34 },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        varying float vTwinkle;
        varying float vMix;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aPhase) * 0.32;
          p.y += sin(uTime * 0.32 + aPhase * 1.7) * 0.22;
          p.z += cos(uTime * 0.38 + aPhase * 1.3) * 0.28;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(1.2, -mv.z);
          gl_PointSize = clamp(aSize * (52.0 / dist), 2.5, 22.0);
          vTwinkle = 0.45 + 0.55 * sin(uTime * 2.2 + aPhase * 3.1);
          vMix = fract(aPhase * 1.618);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA, uColorB;
        uniform float uAlpha;
        varying float vTwinkle;
        varying float vMix;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float glow = pow(1.0 - d, 2.2);
          vec3 col = mix(uColorA, uColorB, vMix);
          float a = glow * vTwinkle * uAlpha;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    return { geo: g, mat: m };
  }, [stage[0], stage[1], stage[2], seed, indoor, count]);

  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  const palette: Record<LightName, [string, string, number]> = {
    day:            ["#fff7df", "#dff4ff", indoor ? 0.14 : 0.06],
    golden:         ["#ffe194", "#ffb05c", indoor ? 0.22 : 0.08],
    night:          ["#ffdf80", "#9cc8ff", 0.30],
    dawn:           ["#ffe4d4", "#f8c0e4", 0.10],
    cyberpunk:      ["#38f2ff", "#ff4fd8", 0.34],
    overcast:       ["#d4e4f8", "#a8c0dc", 0.06],
    dramatic:       ["#ffd898", "#88a4d4", 0.14],
    sunset_crimson: ["#ffc884", "#ff7a7a", 0.10],
    emerald_mystic: ["#c8ff8c", "#58ffd0", 0.36],
    horror_moon:    ["#74ffe8", "#98b8d0", 0.30],
    noir_detective: ["#ffd488", "#949cb0", 0.20],
    fantasy_aurora: ["#6effec", "#c47eff", 0.40],
    diorama_warm:   ["#ffe6a8", "#f4b898", indoor ? 0.18 : 0.08],
  };
  const [cA, cB, alpha] = palette[lightName];
  mat.uniforms.uTime.value = time;
  mat.uniforms.uColorA.value.set(cA);
  mat.uniforms.uColorB.value.set(cB);
  mat.uniforms.uAlpha.value = alpha;

  return (
    <points
      geometry={geo}
      material={mat}
      frustumCulled={false}
      renderOrder={2}
      ref={(p) => {
        if (p) p.layers.set(NOINK);
      }}
    />
  );
};

const clockGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
const clockMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });

type LocalLamp = { at: [number, number, number]; color: string; intensity: number; distance: number; isFire?: boolean; rawY: number };

const applyLight = (name: LightName, indoor: boolean, sunDir: THREE.Vector3, camera: THREE.Camera, lamps: LocalLamp[]) => {
  const p = LIGHTS[name] ?? LIGHTS.day, look = LOOK[name] ?? LOOK.day;
  TONE.uLitCol.value.set(p.lit[0], p.lit[1], p.lit[2]);
  TONE.uShadeCol.value.set(p.shade[0], p.shade[1], p.shade[2]);
  TONE.uShadeLift.value.set(p.lift[0], p.lift[1], p.lift[2]);
  TONE.uLambert.value = p.lambert;
  TONE.uSideK.value = p.sideK;
  TONE.uTerm.value = p.term;
  TONE.uBounce.value.set(look.bounce[0], look.bounce[1], look.bounce[2]);
  TONE.uSat.value = look.sat;
  TONE.uRimCol.value.set(p.rimCol[0], p.rimCol[1], p.rimCol[2]);
  TONE.uRimStr.value = indoor ? p.rimStr * 0.58 : p.rimStr;
  TONE.uIndoor.value = indoor ? 1.0 : 0.0;
  TONE.uAtmoCol.value.set(p.atmoCol[0], p.atmoCol[1], p.atmoCol[2]);
  TONE.uAtmoSunCol.value.set(p.atmoSunCol[0], p.atmoSunCol[1], p.atmoSunCol[2]);
  TONE.uAtmoNear.value = p.atmoNear;
  TONE.uAtmoFar.value = p.atmoFar;
  TONE.uAtmoStr.value = p.atmoStr;
  TONE.uWet.value = indoor ? p.wet * 0.15 : p.wet;
  TONE.uSpecBoost.value = p.specBoost;

  // Sync character card uniforms so characters share scene lighting, silhouette rim & up to 8 warm nearby lamps
  CHAR.uCharTint.value.set(p.charTint[0], p.charTint[1], p.charTint[2]);
  CHAR.uCharShade.value = p.charShade;
  CHAR.uGrad.value = p.charGrad;
  CHAR.uBodyGrad.value = p.bodyGrad;
  CHAR.uSideTint.value.set(p.sideTint[0], p.sideTint[1], p.sideTint[2]);
  CHAR.uCharRimCol.value.set(p.charRimCol[0], p.charRimCol[1], p.charRimCol[2]);
  CHAR.uCharRimStr.value = p.charRimStr;
  CHAR.uSunDirV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  const count = Math.min(8, lamps.length);
  CHAR.uLampCount.value = count;
  for (let i = 0; i < count; i++) {
    const l = lamps[i];
    const c = new THREE.Color(l.color);
    CHAR.uLampPos.value[i].set(l.at[0], l.at[1], l.at[2]);
    CHAR.uLampCol.value[i].set(c.r, c.g, c.b);
    CHAR.uLampDist.value[i] = l.distance;
  }
};

const isFireHue = (hex: string): boolean => {
  const c = new THREE.Color(hex);
  return c.r > 0.78 && c.g > 0.18 && c.g < 0.75 && c.b < 0.32;
};

// v14 Story-Reactive 3D World Spectacles (real 3D flood plane, aurora ribbons, meteor streaks, red sun, eclipse)
const FLOOD_GEO = new THREE.PlaneGeometry(260, 260);
const STRUCTURAL_RE = /wall|floor|roof|ceiling|house|building|skyscraper|apartment|shophouse|temple|tower|bridge|cliff|mountain|road|ground|gate|arch|cabin|bunker|depot|store|cafe_shop/i;

const WorldFxLayer: React.FC<{ worldFx: import("../schema").WorldFx; shotTime: number; time: number; stage: [number, number, number] }> = ({ worldFx, shotTime, time, stage }) => {
  const nodes: React.ReactNode[] = [];

  if (worldFx.flood) {
    const fl = worldFx.flood;
    const rawU = (shotTime - (fl.at ?? 0)) / Math.max(0.01, fl.duration ?? 4);
    const u = smooth(0, 1, Math.max(0, Math.min(1, rawU)));
    const y = fl.fromY + (fl.toY - fl.fromY) * u + Math.sin(time * 2.8) * 0.045;
    const col = fl.color ?? "#1b78a8";
    nodes.push(
      <mesh
        key="wfx_flood"
        geometry={FLOOD_GEO}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[stage[0], y, stage[2]]}
        renderOrder={3}
        ref={(m) => { if (m) m.layers.set(NOINK); }}
      >
        <meshPhongMaterial color={col} emissive="#0a3a58" emissiveIntensity={0.28} specular="#c8f2ff" shininess={90} transparent opacity={0.74} depthWrite={false} />
      </mesh>,
    );
  }

  if (worldFx.skyEvent === "aurora") {
    const colors = ["#2affb0", "#42d9ff", "#b86bff"];
    colors.forEach((col, i) => {
      const sway = Math.sin(time * 0.9 + i * 1.7) * 5;
      nodes.push(
        <mesh
          key={`wfx_aurora_${i}`}
          position={[stage[0] + (i - 1) * 18 + sway, stage[1] + 24 + i * 4, stage[2] - 42 - i * 10]}
          rotation={[0.25, (i - 1) * 0.22, Math.sin(time * 0.6 + i) * 0.14]}
          renderOrder={2}
          ref={(m) => { if (m) m.layers.set(NOINK); }}
        >
          <planeGeometry args={[58, 12]} />
          <meshBasicMaterial color={col} transparent opacity={0.34 + 0.08 * Math.sin(time * 1.8 + i)} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>,
      );
    });
  } else if (worldFx.skyEvent === "meteorShower") {
    for (let i = 0; i < 8; i++) {
      const cycle = ((time * (0.45 + (i % 3) * 0.16) + i * 0.37) % 1);
      const x = stage[0] - 45 + cycle * 95 + (i - 4) * 8;
      const y = stage[1] + 38 - cycle * 32 + (i % 3) * 4;
      const z = stage[2] - 48 - (i % 4) * 10;
      nodes.push(
        <group key={`wfx_meteor_${i}`} position={[x, y, z]} rotation={[0, 0, -0.58]}>
          <mesh ref={(m) => { if (m) m.layers.set(NOINK); }}>
            <coneGeometry args={[0.45, 7.5, 6]} />
            <meshBasicMaterial color="#ff9d2e" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh position={[0, -3.5, 0]} ref={(m) => { if (m) m.layers.set(NOINK); }}>
            <sphereGeometry args={[0.62, 8, 8]} />
            <meshBasicMaterial color="#fff8d6" />
          </mesh>
        </group>,
      );
    }
  } else if (worldFx.skyEvent === "redSun") {
    nodes.push(
      <group key="wfx_redsun" position={[stage[0], stage[1] + 18, stage[2] - 85]}>
        <mesh ref={(m) => { if (m) m.layers.set(NOINK); }}>
          <circleGeometry args={[18, 32]} />
          <meshBasicMaterial color="#ff3b1f" />
        </mesh>
        <mesh position={[0, 0, -0.2]} ref={(m) => { if (m) m.layers.set(NOINK); }}>
          <circleGeometry args={[26, 32]} />
          <meshBasicMaterial color="#ff7324" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>,
    );
  } else if (worldFx.skyEvent === "eclipse") {
    nodes.push(
      <group key="wfx_eclipse" position={[stage[0], stage[1] + 22, stage[2] - 75]}>
        <mesh position={[0, 0, -0.3]} ref={(m) => { if (m) m.layers.set(NOINK); }}>
          <ringGeometry args={[8.5, 13.5, 36]} />
          <meshBasicMaterial color="#ffd26a" transparent opacity={0.82} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh ref={(m) => { if (m) m.layers.set(NOINK); }}>
          <circleGeometry args={[8.6, 36]} />
          <meshBasicMaterial color="#05060b" />
        </mesh>
      </group>,
    );
  }
  return <>{nodes}</>;
};

export const Location3D: React.FC<{
  location: LocationData;
  objects: Objects;
  t?: number;
  view?: View;
  extras?: Extra[];
  time?: number;
  shotTime?: number;
  worldFx?: import("../schema").WorldFx;
  qa?: QaPass;
  layer?: "main" | "near";
  light?: LightName;
  postInk?: boolean;
}> = ({ location, objects, t = 0, view, extras = [], time = 0, shotTime = 0, worldFx, qa, layer = "main", light, postInk = false }) => {
  const activeLight = inferLightPreset(location, light);
  const isNight = isNightLight(activeLight);
  const isWarmMagic = isWarmMagicLight(activeLight);
  const near = layer === "near";
  const { name, sky, ground, terrain, haze, sun, ambient, shade, camera: cam, parts, scatter } = location;
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const softGl = isSoftwareWebGL(gl);
  if (softGl && gl.shadowMap.type === THREE.PCFSoftShadowMap) gl.shadowMap.type = THREE.PCFShadowMap;
  const shadowMapSize = softGl ? 2048 : SHADOW_MAP;
  if (view) aimCamera(camera, view);
  else {
    camera.position.set(...cam.from).lerp(new THREE.Vector3(...cam.to), t);
    camera.up.set(0, 1, 0);
    camera.lookAt(...cam.look);
    if (camera.fov !== cam.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  }
  camera.updateMatrixWorld();

  const scenery = useMemo(() => sceneryOf(location, objects), [location, objects]);
  const indoor = scenery.indoor;
  const sunDir = useMemo(() => new THREE.Vector3(...sun.dir).normalize(), [sun.dir]);

  // v14 mid-shot blackout lamp flicker & emergency dim
  const blackoutMul = (() => {
    if (worldFx?.blackoutAt === undefined || shotTime < worldFx.blackoutAt) return 1;
    const dt = shotTime - worldFx.blackoutAt;
    if (dt < 0.25) return Math.sin(dt * 75) > 0 ? 0.85 : 0.12;
    return 0.14;
  })();

  // Collect up to 8 real local point lights (Hoi An lanterns, streetlamps, neon signs, villa pendants, firelight!)
  const localLamps = useMemo<LocalLamp[]>(() => {
    if (near) return [];
    const st = location.stage;
    const raw = scenery.emitters
      .filter((e) => e.kind === "lamp" && e.at[1] >= 0.12)
      .map((e) => ({
        at: e.at,
        color: e.color,
        size: e.size,
        fire: isFireHue(e.color) && e.at[1] < 1.85,
        dist: Math.hypot(e.at[0] - st[0], e.at[1] - (st[1] + 1.4), e.at[2] - st[2]),
      }))
      .sort((a, b) => (a.fire !== b.fire ? (a.fire ? -1 : 1) : a.dist - b.dist));
    const picked: LocalLamp[] = [];
    for (const e of raw) {
      if (picked.length >= 8) break;
      if (picked.some((p) => Math.hypot(p.at[0] - e.at[0], p.at[1] - e.at[1], p.at[2] - e.at[2]) < 1.4)) continue;
      // Keep firelight lifted slightly above logs; pull ceiling/street lamps cleanly off walls/ceilings
      const y = e.fire ? Math.max(0.55, e.at[1] + 0.25) : Math.max(0.65, Math.min(e.at[1] - (indoor ? 0.34 : 0.16), 5.2));
      // v33 Physically calibrated candela intensities (with decay=1.65) so lanterns & lamps richly illuminate walls, water & floors
      const baseInt = e.fire
        ? (isNight || indoor ? 9.5 : 5.4)
        : isNight
          ? (indoor ? 5.2 : 7.8)
          : isWarmMagic
            ? (indoor ? 4.2 : 5.2)
            : indoor
              ? 3.2
              : 2.0;
      picked.push({
        at: [e.at[0], y, e.at[2] + (indoor && !e.fire ? 0.26 : 0)],
        color: e.color,
        intensity: baseInt,
        distance: e.fire ? 12.0 : indoor ? 9.6 : 16.0,
        isFire: e.fire,
        rawY: e.at[1],
      });
    }
    return picked;
  }, [scenery, location.stage, indoor, isNight, isWarmMagic, near]);

  const dark = qa === "lights";
  // v34: Dynamic real PointLights for interactive lit extra props (magic_lantern_3d, lantern, lamp, lotus_candle_3d, campfire_3d)
  // When toggled OFF (state.lit <= 0.5), the PointLight immediately extinguishes so nearby ground & characters visibly darken!
  const dynamicExtraLamps: LocalLamp[] = [];
  if (!near && !dark && extras.length > 0) {
    for (const e of extras) {
      const isLightProp =
        e.use === "magic_lantern_3d" ||
        e.use === "lantern" ||
        e.use === "lamp" ||
        e.use === "lotus_candle_3d" ||
        e.use === "campfire_3d" ||
        e.use === "umbrella_glow_3d";
      if (!isLightProp) continue;
      if (e.state?.lit !== undefined && e.state.lit <= 0.5) continue;
      const isUmbrella = e.use === "umbrella_glow_3d";
      const yOff = isUmbrella ? 1.98 * e.scale : e.use === "magic_lantern_3d" ? 0.92 * e.scale : e.use === "lotus_candle_3d" ? 0.22 * e.scale : 0.42 * e.scale;
      dynamicExtraLamps.push({
        at: [e.at[0], e.at[1] + yOff, e.at[2] + 0.12],
        color: e.color ?? (isUmbrella ? "#ff9f3b" : "#ffb840"),
        intensity: isUmbrella ? 4.4 : isNight ? 10.5 : isWarmMagic ? 7.2 : 5.0,
        distance: isUmbrella ? 6.2 : 11.0,
        isFire: true,
        rawY: e.at[1] + yOff,
      });
    }
  }
  const baseEffectiveLamps = blackoutMul < 0.5 ? localLamps.filter((l) => l.isFire) : localLamps;
  const effectiveLamps = dynamicExtraLamps.length > 0
    ? [...dynamicExtraLamps, ...baseEffectiveLamps].slice(0, 8)
    : baseEffectiveLamps;
  applyLight(activeLight, indoor, sunDir, camera, dark ? [] : effectiveLamps);

  const hasAnim = useMemo(() => {
    const scan = (ps: Part[]): boolean => ps.some((p) => p.anim || (p.use && objects[p.use] && scan(objects[p.use].parts)));
    return scan(parts);
  }, [parts, objects]);
  const hasWorldPartFx = !!(worldFx?.hideParts?.length || worldFx?.zeroG || worldFx?.quake);
  const animTime = hasAnim ? time : 0;

  // Apply v14/v15 dynamic worldFx transforms (hideParts, zeroG float, quake shake) without mutating location data
  const transformPart = (p: Part, idx: number, isExtra = false, ignoreZeroG = false): Part | null => {
    if (!isExtra && worldFx?.hideParts?.length) {
      const key = `${p.id ?? ""} ${p.use ?? ""}`.toLowerCase();
      for (const h of worldFx.hideParts) {
        if (shotTime >= h.at && key.includes(h.match.toLowerCase())) return null;
      }
    }
    let out = p;
    if (!ignoreZeroG && worldFx?.zeroG && shotTime >= (worldFx.zeroG.at ?? 0) && (isExtra || (p.use && !STRUCTURAL_RE.test(p.use)))) {
      const dt = shotTime - (worldFx.zeroG.at ?? 0);
      const u = smooth(0, 1, Math.min(1, dt / 2.2));
      const h = ((idx * 37 + 13) % 19) / 19;
      const lift = (worldFx.zeroG.lift ?? 1.8) * (0.55 + h * 0.75) * u + Math.sin(time * (1.3 + h) + idx) * 0.22 * u;
      const spin = (worldFx.zeroG.spin ?? 18) * dt * (idx % 2 === 0 ? 1 : -1) * (0.6 + h * 0.6);
      const baseTurn: [number, number, number] = typeof out.turn === "number" ? [0, out.turn, 0] : [out.turn[0], out.turn[1], out.turn[2]];
      out = {
        ...out,
        at: [out.at[0], out.at[1] + lift, out.at[2]],
        turn: [baseTurn[0] + spin * 0.5, baseTurn[1] + spin, baseTurn[2] + spin * 0.35],
      };
    }
    if (worldFx?.quake && shotTime >= (worldFx.quake.at ?? 0)) {
      const amp = worldFx.quake.intensity ?? 0.18;
      const jx = Math.sin(time * 28 + idx * 1.7) * amp;
      const jz = Math.cos(time * 24 + idx * 2.3) * amp * 0.7;
      out = { ...out, at: [out.at[0] + jx, out.at[1], out.at[2] + jz] };
    }
    return out;
  };

  // v16 architectural wall metadata for flush floor-to-ceiling door mounting & indoor continuity
  const roomWallMeta = useMemo(() => inferRoomWallMeta(parts, indoor), [parts, indoor]);

  const { drawn, gltfs } = useMemo(() => {
    const out: Drawn[] = [];
    const g: DrawnGltf[] = [];
    const filtered: Part[] = [];
    parts.forEach((p, idx) => {
      if (!!p.near !== near) return;
      const tp = hasWorldPartFx ? transformPart(p, idx, false) : p;
      if (tp) filtered.push(tp);
    });
    flatten(filtered, objects, new THREE.Matrix4(), undefined, false, out, g, !indoor, animTime);
    return { drawn: out, gltfs: g };
  }, [parts, objects, indoor, near, animTime, hasWorldPartFx ? shotTime : 0, worldFx]); // eslint-disable-line react-hooks/exhaustive-deps

  const extraDrawn: Drawn[] = [];
  const extraGltfs: DrawnGltf[] = [];
  if (!near) {
    const { objs: extraObjs, mapped } = articulateExtras(objects, extras, roomWallMeta, time);
    const extraParts = mapped
      .map((e, idx) => transformPart({ ...e, glow: false, shadow: true } as Part, idx + 100, true, !!e.state?.ignoreZeroG))
      .filter((p): p is Part => p !== null);
    flatten(extraParts, extraObjs, new THREE.Matrix4(), undefined, false, extraDrawn, extraGltfs);
  }

  const len = Math.hypot(...sun.dir), r = sun.range;
  const floor = typeof ground === "string" ? { color: ground, pattern: undefined, tile: 1 } : ground;
  const floorSize = 400;
  const floorEffPattern = floor?.pattern ?? (floor ? (marksFor(floor.color) === "grass" ? "grass" : indoor ? "tiles" : "asphalt") : undefined);
  const floorEffTile = floor?.pattern ? floor.tile : floorEffPattern === "grass" ? 2.4 : 1.8;
  const floorMap = floorEffPattern ? patternTexture(floorEffPattern, floorEffTile) : null;
  const floorBump = floorEffPattern ? patternBumpTexture(floorEffPattern, floorEffTile) : null;
  const floorIsWater = floorEffPattern === "water";
  const floorProf = profileFor(floorEffPattern, false);
  const floorGeo = once(`floor:${floorSize}`, () => {
    const g = new THREE.PlaneGeometry(floorSize, floorSize);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * floorSize, uv.getY(i) * floorSize);
    return g;
  });
  const floorMaterial = once(
    `floormat28:${floor?.color}:${floorMap?.uuid}:${floorBump?.uuid}:${indoor}:${floorIsWater}:${floorEffPattern ?? ""}`,
    () =>
      twoTone(
        alive(
          new THREE.MeshPhongMaterial({
            color: floor?.color ?? "#888888",
            map: floorMap,
            bumpMap: floorBump,
            bumpScale: floorBump ? floorProf.bumpScale : 0,
            shininess: floorProf.specPow,
          }),
          false,
          floor?.pattern || indoor ? null : marksFor(floor?.color ?? "#888888"),
          floorIsWater,
        ),
        1,
        {
          specK: floorProf.specK,
          specPow: floorProf.specPow,
          wetK: floorProf.wetK,
          metalK: floorProf.metalK ?? 0,
          foliage: floorProf.foliage ?? 0,
        },
      ),
  );

  // Soft radial light pools on ground under overhead & fire lamps
  const lightPools = !near && !dark
    ? effectiveLamps
        .filter((l) => l.at[1] > 0.35 && l.at[1] < 6.0)
        .map((l, i) => {
          const rad = l.isFire ? 3.8 : indoor ? 3.1 : 4.6;
          const flick = l.isFire ? 0.92 + 0.14 * Math.sin(time * 8.5 + i * 2.1) : 1.0;
          return (
            <mesh
              key={`pool${i}`}
              geometry={POOL_PLANE}
              material={poolMaterial(l.color, l.isFire ? 0.34 : isNight ? 0.28 : 0.18)}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[l.at[0], 0.015, l.at[2]]}
              scale={[rad * 2 * flick, rad * 2 * flick, 1]}
              renderOrder={1}
              ref={(m) => {
                if (m) m.layers.set(NOINK);
              }}
            />
          );
        })
    : null;

  // Real 3D Fresnel-faded volumetric light cones (streetlamps, pendant lamps) & firelight halos (campfires, fireplaces)
  const volumetricBeams = !near && !dark
    ? effectiveLamps.map((l, i) => {
        if (l.isFire) {
          const pulse = 1.0 + 0.09 * Math.sin(time * 9.0 + i * 1.7);
          const rad = (indoor ? 1.55 : 2.15) * pulse;
          return (
            <mesh
              key={`vfire${i}`}
              geometry={BEAM_HALO_GEO}
              material={makeFireHaloMaterial(l.color, isNight || indoor ? 0.30 : 0.18)}
              position={[l.at[0], Math.max(0.55, l.rawY + 0.25), l.at[2]]}
              scale={[rad, rad * 0.85, rad]}
              renderOrder={2}
              ref={(m) => {
                if (m) m.layers.set(NOINK);
              }}
            />
          );
        }
        if (l.rawY >= 2.0 && l.rawY <= 6.8 && (isNight || indoor || isWarmMagic)) {
          const h = Math.min(l.rawY, 5.2);
          const rad = indoor ? 1.55 : 2.15;
          return (
            <mesh
              key={`vcone${i}`}
              geometry={BEAM_CONE_GEO}
              material={makeBeamConeMaterial(l.color, isNight ? 0.14 : indoor ? 0.11 : 0.08)}
              position={[l.at[0], l.rawY - 0.06, l.at[2]]}
              scale={[rad, h, rad]}
              renderOrder={2}
              ref={(m) => {
                if (m) m.layers.set(NOINK);
              }}
            />
          );
        }
        return null;
      })
    : null;

  const live = { time, cloud: indoor || qa === "noshadow" || isNight ? 0 : location.clouds * 0.75, wind: location.wind };
  const hullInk = !postInk;
  const presetFog = LIGHTS[activeLight] ?? LIGHTS.day;
  const fogArgs: [string, number, number] | null = haze
    ? [haze[0], haze[1], haze[2]]
    : !indoor
      ? [presetFog.fog, presetFog.fogNear, presetFog.fogFar]
      : null;
  const locSeed = name.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17);

  return (
    <>
      <mesh
        geometry={clockGeometry}
        material={clockMaterial}
        renderOrder={-1000}
        frustumCulled={false}
        onBeforeRender={() => {
          LIVE.uTime.value = live.time;
          LIVE.uCloud.value = live.cloud;
          LIVE.uWind.value = live.wind;
        }}
      />
      {near ? null : typeof sky === "string" ? (
        <color attach="background" args={[dark ? "#000000" : sky]} />
      ) : (
        <SkyDome
          colors={sky}
          sun={sunDir}
          sunColor={sun.color}
          cloudPalette={(LOOK[activeLight] ?? LOOK.day).cloud}
          time={time}
          clouds={indoor ? location.clouds * 0.5 : location.clouds}
          wind={location.wind}
          lightsOnly={dark}
          isNight={isNight}
          indoor={indoor}
        />
      )}
      {fogArgs && !dark && !near && <fog attach="fog" args={fogArgs} />}
      <ambientLight intensity={dark ? 0 : ambient * (indoor ? 1 : SHADE_DEPTH) * blackoutMul} color={shade} />
      <directionalLight
        position={sun.dir.map((v) => (v / len) * 220) as [number, number, number]}
        intensity={dark ? 0 : sun.strength * (indoor ? blackoutMul : Math.max(0.25, blackoutMul))}
        color={isNight ? presetFog.sunCol : sun.color}
        castShadow={qa !== "noshadow"}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-radius={2.0}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-left={-(softGl ? Math.min(r, 16) : r)}
        shadow-camera-right={softGl ? Math.min(r, 16) : r}
        shadow-camera-top={softGl ? Math.min(r, 16) : r}
        shadow-camera-bottom={-(softGl ? Math.min(r, 16) : r)}
        shadow-camera-near={10}
        shadow-camera-far={500}
      />
      <directionalLight
        position={[camera.position.x - cam.look[0], Math.max(2, camera.position.y) + 3, camera.position.z - cam.look[2]]}
        intensity={dark ? 0 : location.fill * blackoutMul}
        color={isNight ? "#8aa6d8" : "#ffe2b8"}
      />
      <directionalLight
        position={[cam.look[0] + (cam.look[0] - camera.position.x) * 4, 9, cam.look[2] + (cam.look[2] - camera.position.z) * 4]}
        intensity={dark ? 0 : (indoor ? 0.36 : RIM) * Math.max(0.3, blackoutMul)}
        color={isNight ? "#b8d0ff" : indoor ? "#e2eeff" : sun.color}
        castShadow={false}
      />
      {/* Up to 8 real local PointLights (including dynamic interactive lanterns/lamps from effectiveLamps!) */}
      {!dark &&
        !near &&
        effectiveLamps.map((l, i) => {
          const flick = l.isFire ? 0.90 + 0.16 * Math.sin(time * 9.5 + i * 2.1) + 0.08 * Math.sin(time * 17.3 + i) : blackoutMul;
          return (
            <pointLight
              key={`pt${i}`}
              position={l.at}
              color={l.color}
              intensity={l.intensity * flick}
              distance={l.distance}
              decay={1.65}
            />
          );
        })}
      {floor && !near && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow geometry={floorGeo} material={floorMaterial} />}
      {lightPools}
      {volumetricBeams}
      {!dark && !near && worldFx && <WorldFxLayer worldFx={worldFx} shotTime={shotTime} time={time} stage={location.stage} />}
      {!dark && !near && <Atmosphere3D stage={location.stage} seed={locSeed} lightName={activeLight} indoor={indoor} time={time} />}
      {terrain && !near && <mesh geometry={terrainGeometry(terrain)} material={terrainMaterial(marksFor(terrain.colors[Math.floor(terrain.colors.length / 2)]))} receiveShadow />}
      {drawn.map((d, i) => (
        <Mesh key={i} d={d} hullInk={hullInk} allowAnimalInk={!dark && qa !== "matte"} />
      ))}
      {extraDrawn.map((d, i) => (
        <Mesh key={`x${i}`} d={d} hullInk={hullInk} allowAnimalInk={!dark && qa !== "matte"} />
      ))}
      {(gltfs.length > 0 || extraGltfs.length > 0) && <GltfBatch items={[...gltfs, ...extraGltfs]} />}
      {!near && scatter.map((s, i) => <Scattered key={i} s={s} objects={objects} terrain={terrain} id={`${name}${i}`} />)}
    </>
  );
};
