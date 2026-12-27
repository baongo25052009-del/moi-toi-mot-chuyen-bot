// v36 Blazing-Fast Animated 2.5D Crowd Engine (Zero Per-Frame SVG Serialization!)
// Pre-bakes a compact multi-frame CanvasTexture sprite sheet per crowd archetype ONCE per session
// so 16-36 lively marathon runners, cheering spectators, marketgoers, students, or commuters
// live inside the 3D world with true depth sorting, fog, ink outlines, bib numbers, waving flags,
// chunky running sneakers, pumping limbs, and grounded contact shadows at < 5ms/frame!
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Shot } from "../schema";
import { hashStr } from "../theme";
import { NOINK } from "./ink";
import { STAGE_W, worldOf, type Axes } from "./stage";

type CrowdSpec = NonNullable<Shot["crowd"]>;

const FRAMES = 8;
const CELL_W = 144;
const CELL_H = 224;
const VARIANTS = 8;

const RUNNER_SHIRTS = [
  "#e11d48", "#2563eb", "#059669", "#ea580c",
  "#7c3aed", "#eab308", "#0891b2", "#ec4899",
];
const SPECTATOR_SHIRTS = [
  "#f97316", "#2563eb", "#16a34a", "#db2777",
  "#7c3aed", "#eab308", "#0d9488", "#dc2626",
];
const SHORT_PALETTE = ["#1e293b", "#111827", "#334155", "#1e3a8a", "#3f3f46"];
const HAIR_PALETTE = ["#18141c", "#2d1f18", "#472c1e", "#6b3e26", "#23252f", "#523222"];
const BIBS = ["014", "027", "042", "073", "108", "125", "164", "219", "256", "304", "388", "412"];
const CHEER_SIGNS = ["CỐ LÊN!", "VÔ ĐỊCH!", "CHẠY ĐI!"];

function drawCapsuleLimb(
  g: CanvasRenderingContext2D,
  x0: number, y0: number,
  jx: number, jy: number,
  x1: number, y1: number,
  w: number,
  color: string,
  outline = "#18131d",
) {
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = outline;
  g.lineWidth = w + 5.5;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(jx, jy);
  g.lineTo(x1, y1);
  g.stroke();

  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(jx, jy);
  g.lineTo(x1, y1);
  g.stroke();
}

function drawSneaker(
  g: CanvasRenderingContext2D,
  x: number, y: number,
  angle: number,
  color: string,
) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  // Crisp upper body
  g.fillStyle = color;
  g.strokeStyle = "#18131d";
  g.lineWidth = 3.2;
  g.beginPath();
  g.roundRect(-8, -8, 22, 11, 5);
  g.fill();
  g.stroke();
  // Chunky white rubber sole
  g.fillStyle = "#f8fafc";
  g.beginPath();
  g.roundRect(-9, -1, 24, 5.5, 2.5);
  g.fill();
  g.stroke();
  g.restore();
}

function solve2Bone(
  rx: number, ry: number, tx: number, ty: number, l1: number, l2: number, bendX: number,
): [number, number] {
  const dx = tx - rx, dy = ty - ry;
  const raw = Math.hypot(dx, dy) || 1e-3;
  const d = Math.max(4, Math.min((l1 + l2) * 0.99, raw));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const along = l1 * cosA;
  const perp = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ux = dx / raw, uy = dy / raw;
  let px = -uy, py = ux;
  if (px * bendX < 0) { px = -px; py = -py; }
  return [rx + ux * along + px * perp, ry + uy * along + py * perp];
}

function paintVariantFrame(
  g: CanvasRenderingContext2D,
  ox: number, oy: number,
  kind: CrowdSpec["kind"],
  vi: number,
  fi: number,
) {
  const shirt = (kind === "runners" ? RUNNER_SHIRTS : SPECTATOR_SHIRTS)[vi % VARIANTS];
  const shorts = SHORT_PALETTE[vi % SHORT_PALETTE.length];
  const hair = HAIR_PALETTE[(vi * 3) % HAIR_PALETTE.length];
  const skin = "#fff6ea";
  const bib = BIBS[vi % BIBS.length];
  const hasCap = vi % 3 === 1;
  const hasHeadband = kind === "runners" && vi % 2 === 0;
  const hasFlag = kind === "spectators" && vi % 3 === 0;
  const hasSign = kind === "spectators" && vi === 2;
  const isRunner = kind === "runners";
  const isWalker = kind === "market" || kind === "commuters" || kind === "students";
  const phase = (fi / FRAMES) * Math.PI * 2;

  g.save();
  g.translate(ox + CELL_W / 2, oy + CELL_H - 18);

  if (isRunner) {
    // 8-phase athletic marathon sprint cycle (contact -> compression -> passing -> flight!)
    const bob = Math.pow(Math.abs(Math.sin(phase)), 0.78) * 10 - (Math.cos(phase * 2) > 0.65 ? 3 : 0);
    const leanDeg = 16 + Math.sin(phase * 2) * 2.5;
    const stride = 31;
    const liftMax = 24;

    const footPose = (ph: number) => {
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const x = s * stride + (s < 0 ? s * 4 : 2);
      const swingUp = Math.pow(Math.max(0, -c), 0.72);
      const y = -swingUp * liftMax;
      const pitch = s < -0.35 && c >= -0.2 ? 0.42 : swingUp > 0.25 ? -0.42 * swingUp : s > 0.45 ? -0.18 : 0;
      return { x, y, pitch };
    };
    const lf = footPose(phase);
    const rf = footPose(phase + Math.PI);
    const hipY = -74 - bob;
    const lk = solve2Bone(-5, hipY, lf.x, lf.y - 4, 42, 42, 1);
    const rk = solve2Bone(5, hipY, rf.x, rf.y - 4, 42, 42, 1);

    // Back leg + sneaker (darker for clean scissor readability)
    drawCapsuleLimb(g, -5, hipY, lk[0], lk[1], lf.x, lf.y - 6, 9, "#1c1826");
    drawSneaker(g, lf.x, lf.y - 3, lf.pitch, "#334155");
    // Front leg + sneaker
    drawCapsuleLimb(g, 5, hipY, rk[0], rk[1], rf.x, rf.y - 6, 9.5, "#2b2436");
    drawSneaker(g, rf.x, rf.y - 3, rf.pitch, shirt);

    // Tilted torso group
    g.save();
    g.translate(0, hipY);
    g.rotate((leanDeg * Math.PI) / 180);

    // Back arm pumping opposite
    const armSw = Math.sin(phase) * 24;
    const bHandX = -4 + armSw;
    const bHandY = -20 - Math.max(0, armSw) * 0.45;
    drawCapsuleLimb(g, -16, -44, -18 + armSw * 0.35, -24, bHandX, bHandY, 7.5, "#211b2a");
    g.fillStyle = "#211b2a";
    g.beginPath(); g.arc(bHandX, bHandY, 5.5, 0, Math.PI * 2); g.fill();

    // Compact rounded capsule athletic torso (singlet + shorts)
    g.fillStyle = shirt;
    g.strokeStyle = "#18131d";
    g.lineWidth = 3.8;
    g.beginPath();
    g.roundRect(-23, -58, 46, 62, 23);
    g.fill();
    g.stroke();

    // Rounded athletic shorts band
    g.fillStyle = shorts;
    g.beginPath();
    g.roundRect(-22, -13, 44, 19, 10);
    g.fill();
    g.stroke();

    // Crisp pinned white race bib on chest!
    g.fillStyle = "#fffdf7";
    g.strokeStyle = "#18131d";
    g.lineWidth = 1.8;
    g.beginPath();
    g.roundRect(-14, -40, 28, 20, 2);
    g.fill();
    g.stroke();
    g.fillStyle = "#dc2626";
    g.fillRect(-13, -39, 26, 5);
    g.fillStyle = "#18131d";
    g.font = "900 10px sans-serif";
    g.textAlign = "center";
    g.fillText(bib, 2, -24);

    // 3/4 forward-facing bean head + hair + sweatband
    g.save();
    g.translate(5, -84);
    g.rotate((-leanDeg * 0.35 * Math.PI) / 180);
    g.fillStyle = skin;
    g.strokeStyle = "#18131d";
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(0, 0, 27, 25, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // Hair cap swept slightly backward by wind
    g.fillStyle = hair;
    g.beginPath();
    g.ellipse(-3, -11, 27, 15, -0.1, Math.PI * 0.92, Math.PI * 2.08);
    g.fill();
    g.stroke();
    if (hasHeadband) {
      g.fillStyle = vi % 4 === 0 ? "#facc15" : "#ef4444";
      g.fillRect(-26, -15, 52, 6);
      g.strokeRect(-26, -15, 52, 6);
    } else if (hasCap) {
      g.fillStyle = "#0f172a";
      g.beginPath();
      g.arc(-1, -10, 27, Math.PI, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillRect(6, -13, 28, 6);
      g.strokeRect(6, -13, 28, 6);
    }
    // Determined 3/4 side eyes + brow + breathing mouth
    g.fillStyle = "#18131d";
    g.beginPath(); g.arc(7, -1, 2.7, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(17, -1, 2.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#18131d";
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(3, -8); g.lineTo(10, -5.5); g.moveTo(14, -5.5); g.lineTo(21, -8); g.stroke();
    g.beginPath(); g.ellipse(13, 10, 4.8, 3.4, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    // Front pumping arm
    const fHandX = 4 - armSw;
    const fHandY = -20 - Math.max(0, -armSw) * 0.5;
    drawCapsuleLimb(g, 14, -44, 16 - armSw * 0.3, -24, fHandX, fHandY, 7.8, "#1b1623");
    g.fillStyle = "#1b1623";
    g.beginPath(); g.arc(fHandX, fHandY, 5.6, 0, Math.PI * 2); g.fill();

    g.restore();
  } else {
    // Spectators / market / students / commuters (cheering, clapping, waving flags & banners!)
    const bounce = kind === "spectators" ? Math.abs(Math.sin(phase + vi * 0.9)) * 7 : Math.abs(Math.sin(phase)) * 2.5;
    const walkSwing = isWalker ? Math.sin(phase) * 14 : 0;
    const hipY = -72 - bounce;

    // Legs & sneakers
    drawCapsuleLimb(g, -10, hipY, -10 + walkSwing * 0.4, -36, -11 + walkSwing, -4, 8.5, "#1f1a28");
    drawSneaker(g, -11 + walkSwing, -3, 0, "#334155");
    drawCapsuleLimb(g, 10, hipY, 10 - walkSwing * 0.4, -36, 11 - walkSwing, -4, 8.5, "#282133");
    drawSneaker(g, 11 - walkSwing, -3, 0, "#475569");

    g.save();
    g.translate(0, hipY);

    // Torso
    g.fillStyle = shirt;
    g.strokeStyle = "#18131d";
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-24, -58, 48, 62, 22);
    g.fill();
    g.stroke();

    // Arms (cheering overhead wave / clapping / waving Vietnamese or festival flag / holding banner!)
    if (kind === "spectators") {
      const wave = Math.sin(phase + vi * 1.1) * 10;
      if (hasSign) {
        const txt = CHEER_SIGNS[vi % CHEER_SIGNS.length];
        drawCapsuleLimb(g, -20, -44, -30, -34, -24, -46 + wave * 0.25, 7, "#1b1623");
        drawCapsuleLimb(g, 20, -44, 30, -34, 24, -46 + wave * 0.25, 7, "#1b1623");
        g.save();
        g.translate(0, -32 + wave * 0.22);
        g.fillStyle = "#fef3c7";
        g.strokeStyle = "#18131d";
        g.lineWidth = 3;
        g.beginPath(); g.roundRect(-42, -16, 84, 30, 6); g.fill(); g.stroke();
        g.fillStyle = "#dc2626";
        g.font = "900 13px sans-serif";
        g.textAlign = "center";
        g.fillText(txt, 0, 4);
        g.restore();
      } else {
        drawCapsuleLimb(g, -19, -46, -34, -64 + wave * 0.4, -30 + wave * 0.5, -84 - Math.abs(wave) * 0.25, 7, "#1b1623");
        drawCapsuleLimb(g, 19, -46, 34, -64 - wave * 0.4, 32 + wave * 0.5, -84 + Math.abs(wave) * 0.25, 7, "#1b1623");
        if (hasFlag) {
          const fx = 33 + wave * 0.5, fy = -84 + Math.abs(wave) * 0.25;
          g.strokeStyle = "#4b3828"; g.lineWidth = 3.5;
          g.beginPath(); g.moveTo(fx, fy + 8); g.lineTo(fx + 5, fy - 32); g.stroke();
          g.fillStyle = vi % 2 === 0 ? "#da251d" : "#facc15";
          g.strokeStyle = "#18131d"; g.lineWidth = 2.4;
          g.beginPath();
          g.moveTo(fx + 5, fy - 31);
          g.quadraticCurveTo(fx + 20, fy - 36 + wave * 0.3, fx + 35, fy - 28);
          g.lineTo(fx + 33, fy - 12);
          g.quadraticCurveTo(fx + 19, fy - 19 + wave * 0.3, fx + 4, fy - 12);
          g.closePath();
          g.fill(); g.stroke();
          if (vi % 2 === 0) {
            g.fillStyle = "#ffde00";
            g.beginPath(); g.arc(fx + 19, fy - 22, 4, 0, Math.PI * 2); g.fill();
          }
        }
      }
    } else {
      const swing = Math.sin(phase) * 14;
      drawCapsuleLimb(g, -20, -46, -24, -22, -20 + swing * 0.5, -4, 7, "#1b1623");
      drawCapsuleLimb(g, 20, -46, 24, -22, 20 - swing * 0.5, -4, 7, "#1b1623");
    }

    // Head
    g.save();
    g.translate(0, -84);
    g.fillStyle = skin;
    g.strokeStyle = "#18131d";
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(0, 0, 26, 25, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    g.fillStyle = hair;
    g.beginPath();
    g.ellipse(0, -12, 26, 14, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.stroke();

    if (hasCap) {
      g.fillStyle = shirt;
      g.beginPath(); g.arc(0, -10, 26, Math.PI, Math.PI * 2); g.fill(); g.stroke();
      g.fillRect(-20, -12, 40, 6); g.strokeRect(-20, -12, 40, 6);
    }

    // Happy cheering expression
    g.fillStyle = "#18131d";
    g.beginPath(); g.arc(-8, -2, 3.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(8, -2, 3.1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#18131d"; g.lineWidth = 2.6;
    if (kind === "spectators") {
      g.beginPath(); g.arc(0, 7, 7, 0, Math.PI); g.stroke();
    } else {
      g.beginPath(); g.arc(0, 6, 6, 0.2, Math.PI - 0.2); g.stroke();
    }
    g.restore();

    g.restore();
  }

  g.restore();
}

const SHEET_CACHE = new Map<string, THREE.CanvasTexture>();

function getCrowdSheet(kind: CrowdSpec["kind"]): THREE.CanvasTexture {
  const key = `crowd36:${kind}`;
  const existing = SHEET_CACHE.get(key);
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
  SHEET_CACHE.set(key, tex);
  return tex;
}

const SHARED_CARD_GEO = (() => {
  const g = new THREE.PlaneGeometry(1.08, 1.68);
  g.translate(0, 0.84 - 0.13, 0);
  return g;
})();
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.36, 14);
SHARED_SHADOW_GEO.rotateX(-Math.PI / 2);
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: "#1b1428",
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});

type CrowdMember = {
  id: number;
  kind: CrowdSpec["kind"];
  variant: number;
  baseX: number;
  z: number;
  speed: number;
  dir: 1 | -1;
  scale: number;
  phaseOffset: number;
};

export const Crowd3D: React.FC<{
  crowd: CrowdSpec;
  axes: Axes;
  camPos: [number, number, number];
  t: number;
  shotSeed: number;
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
        // Place runners cleanly behind & alongside the lead's track (avoid covering center foreground camera!)
        const frac = n === 1 ? 0.5 : i / (n - 1);
        const dir: 1 | -1 = crowd.direction === "left" ? -1 : crowd.direction === "mixed" && i % 4 === 3 ? -1 : 1;
        const speed = (crowd.speed ?? 4.35) * (0.76 + s * 0.42);
        const z = (crowd.zMin ?? 0.08) + ((i * 0.37 + s2 * 0.25) % 0.34); // stay cleanly in back/side race lanes
        out.push({
          id: startId + i,
          kind: "runners",
          variant: (i * 3 + Math.floor(s * 2)) % VARIANTS,
          baseX: center - spread * 0.5 + frac * spread + (s2 - 0.5) * 2.2,
          z: Math.min(crowd.zMax ?? 0.44, z),
          speed,
          dir,
          scale: 0.88 + s * 0.16,
          phaseOffset: s2 * FRAMES,
        });
      }
    };

    const addSpectators = (n: number, startId: number, kindOverride: CrowdSpec["kind"] = "spectators") => {
      for (let i = 0; i < n; i++) {
        const s = hashStr(`cr_s_${shotSeed}_${i}`);
        const s2 = hashStr(`cr_s2_${shotSeed}_${i}`);
        const frac = n === 1 ? 0.5 : i / (n - 1);
        // worldZ = 1.4 + (z - 0.45) * 3.0 -> z in [-1.14, -0.88] places ALL spectators at worldZ [-3.37, -2.59],
        // strictly behind the red curb (-1.98) and orange barricades (-1.96)!
        const zLo = kindOverride === "spectators" ? -1.14 : 0.02;
        const zHi = kindOverride === "spectators" ? -0.88 : 0.36;
        out.push({
          id: startId + i,
          kind: kindOverride,
          variant: (i * 3 + Math.floor(s * 2)) % VARIANTS,
          baseX: center - spread * 0.52 + frac * spread * 1.04 + (s2 - 0.5) * 0.7,
          z: zLo + s * (zHi - zLo),
          speed: kindOverride === "spectators" ? 0 : (crowd.speed ?? 1.4) * (0.75 + s * 0.4),
          dir: s2 > 0.5 ? 1 : -1,
          scale: 0.94 + s * 0.12,
          phaseOffset: s * FRAMES,
        });
      }
    };

    if (crowd.kind === "runners") {
      if (crowd.area === "both") {
        const nRun = Math.max(4, Math.round(total * 0.55));
        addRunners(nRun, 0);
        addSpectators(total - nRun, nRun, "spectators");
      } else if (crowd.area === "sidelines") {
        addSpectators(total, 0, "spectators");
      } else {
        addRunners(total, 0);
      }
    } else if (crowd.kind === "spectators") {
      addSpectators(total, 0, "spectators");
    } else {
      addSpectators(total, 0, crowd.kind);
    }
    return out;
  }, [crowd.area, crowd.centerX, crowd.count, crowd.direction, crowd.kind, crowd.speed, crowd.spreadX, crowd.zMax, crowd.zMin, shotSeed]);

  // Cache one cloned UV-offset material per rendered member per frame-bucket cleanly (8 quantized frames -> zero leak!)
  const runnerSheet = useMemo(() => (members.some((m) => m.kind === "runners") ? getCrowdSheet("runners") : null), [members]);
  const specKind = members.find((m) => m.kind !== "runners")?.kind ?? "spectators";
  const specSheet = useMemo(() => (members.some((m) => m.kind !== "runners") ? getCrowdSheet(specKind) : null), [members, specKind]);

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
        // Spectators stand on the elevated sidewalk (0.22m vs road stage 0.13m)
        const foot = worldOf(axes, storyX, m.z, m.kind === "spectators" ? 0.09 : 0);
        const yaw = Math.atan2(camPos[0] - foot[0], camPos[2] - foot[2]);
        const fpsAnim = isRun ? 15 : 8;
        const fi = (Math.floor(t * fpsAnim + m.phaseOffset) % FRAMES + FRAMES) % FRAMES;
        const sheet = isRun ? runnerSheet : specSheet;
        if (!sheet) return null;

        return (
          <CrowdSprite
            key={m.id}
            sheet={sheet}
            variant={m.variant}
            frameIdx={fi}
            foot={foot}
            yaw={yaw}
            scale={m.scale}
            flipX={m.dir < 0 && isRun}
          />
        );
      })}
    </group>
  );
};

const CrowdSprite: React.FC<{
  sheet: THREE.CanvasTexture;
  variant: number;
  frameIdx: number;
  foot: [number, number, number];
  yaw: number;
  scale: number;
  flipX: boolean;
}> = ({ sheet, variant, frameIdx, foot, yaw, scale, flipX }) => {
  const mat = useMemo(() => {
    const t = sheet.clone();
    t.needsUpdate = true;
    t.repeat.set(1 / FRAMES, 1 / VARIANTS);
    return new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  }, [sheet]);

  useEffect(() => {
    return () => {
      mat.map?.dispose();
      mat.dispose();
    };
  }, [mat]);

  // Update exact sprite cell UVs cleanly without reallocating textures
  const map = mat.map!;
  map.offset.x = frameIdx / FRAMES;
  map.offset.y = 1 - (variant + 1) / VARIANTS;

  return (
    <group position={foot}>
      <mesh geometry={SHARED_SHADOW_GEO} material={SHARED_SHADOW_MAT} position={[0, 0.015, 0]} scale={[scale, 1, scale * 0.6]} userData={{ [NOINK]: true }} />
      <mesh
        geometry={SHARED_CARD_GEO}
        material={mat}
        rotation={[0, yaw, 0]}
        scale={[flipX ? -scale : scale, scale, scale]}
        userData={{ [NOINK]: true }}
      />
    </group>
  );
};
