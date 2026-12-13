// Pure-Code Ricks-Clips-Style Vast-World 15-Second Comedy Action Short:
// "Chiếc Cốc Rỗng & Nút Điều Khiển" (1080x1920 Full HD, 30fps, 450 frames).
// - MASSIVE 120-meter sunlit 3D open world (open_world_park: shimmering lake, arched bridge, sailboat,
//   sakura & autumn trees, distant buildings, golden sky & 3D clouds via Location3D + PostChain).
// - ZERO plastic 3D clay dolls & ZERO round ball heads: sharp pure-code angular 2D characters (Tít, Mây,
//   and faceted stone-golem Nút) baked at 2x DPI onto true depth-tested, sun-shaded 3D billboards!
// - Exact 3D-to-2D projected IK wrist targets lock 2D 4-finger hands to the real 3D button, 3D mug handle,
//   stretched orange hoodie cloth, and 3D upside-down mug rim with 0.00px contact error!
import React, { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { Character, type HandShape2D } from "../character/Character";
import type { Expression, FaceOverride } from "../character/faces";
import type { Character as CharDef } from "../schema";
import { clamp, easeOut, easeOutBack, lerp } from "../theme";
import { Billboards, CharTextureBaker, type BakedCard, type BakedTexState } from "../location3d/BillboardProbe";
import { NOINK } from "../location3d/ink";
import { CANVAS, Location3D } from "../location3d/Location3D";
import { PostChain } from "../location3d/PostChain";
import type { LocationData, Objects } from "../location3d/schema";
import { projector, type V3, type View } from "../location3d/stage";
import { ContactShadow } from "../location3d/StickShadow";

const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const span = (t: number, a: number, b: number) => clamp((t - a) / Math.max(0.001, b - a), 0, 1);
const smooth = (x: number) => x * x * (3 - 2 * x);
const lerpV3 = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

// Exact sunlit cobblestone lakeside promenade coordinates in locations/open_world_park.json
const FLOOR_Y = 0.08;
const STAGE_Z = 2.60;
const TABLE_X = -0.82;
const TABLE_H = 0.78;
const TABLE_Y = FLOOR_Y + TABLE_H; // 0.86m exact tabletop height
const TABLE_W = 1.14;
const TABLE_D = 0.72;

const INK_MAT = new THREE.MeshBasicMaterial({ color: "#231420", side: THREE.BackSide });

// ---------------- Permanent Cast Definitions (ZERO round heads, sharp iconic silhouettes!)
const TIT_CHAR: CharDef = {
  name: "Tít",
  color: "#ec7026",
  outfit: "hoodie",
  hair: "messy",
  hairColor: "#5e331c",
  hat: "none",
  skin: "#fbd9b6",
  badge: false,
  mustache: false,
  beard: false,
  glasses: "none",
  build: "normal",
  lashes: false,
};

const MAY_CHAR: CharDef = {
  name: "Mây",
  color: "#1f6f70",
  outfit: "jacket",
  hair: "bob",
  hairColor: "#173440",
  hat: "none",
  skin: "#fde0c2",
  accentColor: "#f2ba40",
  badge: false,
  mustache: false,
  beard: false,
  glasses: "square",
  build: "normal",
  lashes: false,
};

const NUT_CHAR: CharDef = {
  name: "Nút",
  color: "#c86c4a",
  outfit: "shirt",
  hair: "none",
  hairColor: "#544038",
  hat: "none",
  skin: "#c86c4a",
  accentColor: "#8ea882",
  species: "creature",
  badge: false,
  mustache: false,
  beard: false,
  glasses: "none",
  build: "kid",
  lashes: false,
};

// ---------------- 3D Interactive Outdoor Table, Red-Brass Control Button & Empty Ceramic Mug
const OutdoorTable3D: React.FC = () => {
  const topMat = useMemo(() => new THREE.MeshToonMaterial({ color: "#a46a42" }), []);
  const trimMat = useMemo(() => new THREE.MeshToonMaterial({ color: "#6d4228" }), []);
  const legMat = useMemo(() => new THREE.MeshToonMaterial({ color: "#4e3020" }), []);
  const lx = TABLE_W * 0.44;
  const lz = TABLE_D * 0.40;
  return (
    <group position={[TABLE_X, FLOOR_Y, STAGE_Z]}>
      <mesh position={[0, TABLE_H - 0.032, 0]} material={topMat} castShadow receiveShadow>
        <boxGeometry args={[TABLE_W, 0.064, TABLE_D]} />
      </mesh>
      <mesh position={[0, TABLE_H - 0.032, 0]} material={INK_MAT} scale={[1.015, 1.12, 1.02]}>
        <boxGeometry args={[TABLE_W, 0.064, TABLE_D]} />
      </mesh>
      <mesh position={[0, TABLE_H - 0.095, 0]} material={trimMat}>
        <boxGeometry args={[TABLE_W * 0.88, 0.07, TABLE_D * 0.82]} />
      </mesh>
      {[
        [-lx, -lz],
        [lx, -lz],
        [-lx, lz],
        [lx, lz],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, (TABLE_H - 0.064) / 2, z]} material={legMat} castShadow receiveShadow>
          <boxGeometry args={[0.064, TABLE_H - 0.064, 0.064]} />
        </mesh>
      ))}
    </group>
  );
};

const ControlButton3D: React.FC<{ pos: V3; pressAmt: number; glowAmt: number }> = ({ pos, pressAmt, glowAmt }) => {
  const baseMat = useMemo(() => new THREE.MeshToonMaterial({ color: "#323c4a" }), []);
  const brassMat = useMemo(() => new THREE.MeshToonMaterial({ color: "#f2ba44" }), []);
  const capOff = useMemo(() => new THREE.MeshToonMaterial({ color: "#d63e32" }), []);
  const capOn = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ff6a3c" }), []);
  const capY = 0.036 - pressAmt * 0.022;
  const active = glowAmt > 0.1;

  return (
    <group position={pos}>
      <mesh position={[0, 0.015, 0]} material={baseMat} castShadow>
        <cylinderGeometry args={[0.095, 0.108, 0.030, 18]} />
      </mesh>
      <mesh position={[0, 0.015, 0]} material={INK_MAT} scale={[1.07, 1.15, 1.07]}>
        <cylinderGeometry args={[0.095, 0.108, 0.030, 18]} />
      </mesh>
      <mesh position={[0, 0.030, 0]} rotation={[Math.PI / 2, 0, 0]} material={brassMat}>
        <torusGeometry args={[0.074, 0.012, 10, 22]} />
      </mesh>
      <mesh position={[0, capY + 0.014, 0]} material={active ? capOn : capOff} castShadow>
        <cylinderGeometry args={[0.064, 0.068, 0.034, 20]} />
      </mesh>
      <mesh position={[0, capY + 0.014, 0]} material={INK_MAT} scale={[1.08, 1.14, 1.08]}>
        <cylinderGeometry args={[0.064, 0.068, 0.034, 20]} />
      </mesh>
      {active && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} layers={NOINK}>
          <ringGeometry args={[0.108, 0.155, 28]} />
          <meshBasicMaterial color="#ffd858" transparent opacity={0.85 * glowAmt} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

const EmptyCeramicMug3D: React.FC<{ pos: V3; rot: V3; scale: V3; glowAmt: number }> = ({ pos, rot, scale, glowAmt }) => {
  const ceramic = useMemo(() => new THREE.MeshToonMaterial({ color: "#fdf7ec" }), []);
  const stripe = useMemo(() => new THREE.MeshToonMaterial({ color: "#e8543c" }), []);
  const interior = useMemo(() => new THREE.MeshBasicMaterial({ color: "#3d2b2e" }), []);

  return (
    <group position={pos} rotation={rot} scale={scale}>
      <mesh position={[0, 0.095, 0]} material={ceramic} castShadow receiveShadow>
        <cylinderGeometry args={[0.104, 0.094, 0.190, 26]} />
      </mesh>
      <mesh position={[0, 0.095, 0]} material={INK_MAT} scale={[1.06, 1.03, 1.06]}>
        <cylinderGeometry args={[0.104, 0.094, 0.190, 26]} />
      </mesh>
      {/* Coral rim band so upright vs upside-down orientation reads immediately! */}
      <mesh position={[0, 0.150, 0]} material={stripe}>
        <cylinderGeometry args={[0.107, 0.1055, 0.044, 26]} />
      </mesh>
      {/* Hollow dark empty interior */}
      <mesh position={[0, 0.191, 0]} rotation={[-Math.PI / 2, 0, 0]} material={interior}>
        <circleGeometry args={[0.088, 22]} />
      </mesh>
      <mesh position={[0, 0.190, 0]} rotation={[Math.PI / 2, 0, 0]} material={ceramic}>
        <torusGeometry args={[0.096, 0.011, 10, 24]} />
      </mesh>
      {/* Thick coral D-handle on +X side */}
      <group position={[0.098, 0.096, 0]}>
        <mesh material={stripe} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <torusGeometry args={[0.046, 0.014, 10, 20, Math.PI]} />
        </mesh>
        <mesh material={INK_MAT} rotation={[0, 0, -Math.PI / 2]} scale={[1.15, 1.15, 1.24]}>
          <torusGeometry args={[0.046, 0.014, 10, 20, Math.PI]} />
        </mesh>
      </group>
      {glowAmt > 0.05 && (
        <mesh position={[0, -0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} layers={NOINK}>
          <ringGeometry args={[0.118, 0.156, 28]} />
          <meshBasicMaterial color="#ffd858" transparent opacity={0.85 * glowAmt} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

/** 3D Causal Pulse Beads (Button -> Mug), Whiff Arc, Impact Dust & Bonk Ring (all NOINK so never muddied!) */
const VastEffects3D: React.FC<{
  btnPos: V3;
  mugPos: V3;
  beamAmt: number;
  pulsePhase: number;
  whiffAmt: number;
  dustAmt: number;
  bonkAmt: number;
  sparkleAmt: number;
}> = ({ btnPos, mugPos, beamAmt, pulsePhase, whiffAmt, dustAmt, bonkAmt, sparkleAmt }) => {
  const beads = useMemo(() => {
    if (beamAmt <= 0.05) return [];
    const p0 = new THREE.Vector3(btnPos[0], btnPos[1] + 0.05, btnPos[2]);
    const p2 = new THREE.Vector3(mugPos[0], mugPos[1], mugPos[2]);
    const ctrl = p0.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, 0.22, 0.08));
    const arr: { pos: V3; s: number; op: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const u = (i / 8 + pulsePhase) % 1;
      const inv = 1 - u;
      const x = inv * inv * p0.x + 2 * inv * u * ctrl.x + u * u * p2.x;
      const y = inv * inv * p0.y + 2 * inv * u * ctrl.y + u * u * p2.y;
      const z = inv * inv * p0.z + 2 * inv * u * ctrl.z + u * u * p2.z;
      const env = Math.sin(u * Math.PI);
      arr.push({ pos: [x, y, z], s: 0.017 + env * 0.014, op: env * 0.92 * beamAmt });
    }
    return arr;
  }, [beamAmt, pulsePhase, btnPos, mugPos]);

  return (
    <group>
      {beads.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.s} layers={NOINK}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color="#ffd84d" transparent opacity={b.op} depthWrite={false} />
        </mesh>
      ))}
      {beamAmt > 0.05 && (
        <mesh position={[btnPos[0], btnPos[1] + 0.008, btnPos[2]]} rotation={[-Math.PI / 2, 0, 0]} scale={0.14 + pulsePhase * 0.44} layers={NOINK}>
          <ringGeometry args={[0.88, 1.0, 28]} />
          <meshBasicMaterial color="#ffd24c" transparent opacity={(1 - pulsePhase) * 0.68 * beamAmt} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {whiffAmt > 0.05 && (
        <mesh position={[-0.30, TABLE_Y + 0.30, STAGE_Z + 0.14]} rotation={[0, 0, -0.35]} layers={NOINK}>
          <ringGeometry args={[0.08, 0.13, 18, 1, 0, Math.PI * 0.95]} />
          <meshBasicMaterial color="#fff9e0" transparent opacity={0.9 * whiffAmt} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {dustAmt > 0.01 && dustAmt < 0.99 && (
        <group position={[0.48, FLOOR_Y + 0.04, STAGE_Z + 0.15]}>
          {[
            [-0.48, 0.06, 0.10],
            [-0.18, 0.12, 0.18],
            [0.24, 0.09, 0.14],
            [0.52, 0.06, 0.08],
          ].map(([dx, dy, dz], i) => {
            const sc = (0.05 + Math.sin(dustAmt * Math.PI) * 0.11) * (1 + (i % 2) * 0.25);
            return (
              <mesh key={i} position={[dx * (0.5 + dustAmt * 0.9), dy + dustAmt * 0.18, dz]} scale={sc} layers={NOINK}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color="#f5ebd8" transparent opacity={(1 - dustAmt) * 0.85} depthWrite={false} />
              </mesh>
            );
          })}
        </group>
      )}
      {bonkAmt > 0.01 && bonkAmt < 0.99 && (
        <mesh position={[0.16, FLOOR_Y + 1.24, STAGE_Z + 0.22]} rotation={[-Math.PI / 2, 0, 0]} scale={0.10 + bonkAmt * 0.30} layers={NOINK}>
          <ringGeometry args={[0.78, 1.0, 24]} />
          <meshBasicMaterial color="#ffe46b" transparent opacity={(1 - bonkAmt) * 0.95} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {sparkleAmt > 0.05 && (
        <group position={[-0.90, TABLE_Y + 0.42, STAGE_Z + 0.14]}>
          {[
            [-0.18, 0.06, 0],
            [0.18, 0.10, 0],
            [0.02, 0.16, 0],
          ].map(([dx, dy, dz], i) => (
            <mesh key={i} position={[dx, dy, dz]} rotation={[0, 0, Math.PI / 4]} scale={0.036 * sparkleAmt} layers={NOINK}>
              <planeGeometry args={[1, 1]} />
              <meshBasicMaterial color="#fff4a8" transparent opacity={sparkleAmt} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// ---------------- Main Vast-World 15-Second Comedy Action Composition
export type CupButtonVastProps = {
  location: LocationData;
  objects: Objects;
  audioSrc?: string;
};

export const CupButtonVastShort: React.FC<CupButtonVastProps> = ({ location, objects, audioSrc }) => {
  const frame = useCurrentFrame();
  const { width: cw, height: ch, fps } = useVideoConfig();
  const t = clamp(frame / fps, 0, 15.0);
  const [texState, setTexState] = useState<BakedTexState>(() => ({ frame: -1, map: new Map() }));
  const onFrameRenderedRef = useRef<(f: number) => void>(() => {});

  // ---------------- 1) 3D BUTTON & MUG PHYSICS TIMELINE
  const btnPressOn = easeOutBack(span(t, 0.38, 0.50));
  const btnRelease = easeOutBack(span(t, 9.60, 9.74));
  const pressAmt = clamp(btnPressOn * (1 - btnRelease), 0, 1);
  const btnSlideU = easeInOut(span(t, 13.25, 13.95));
  const btnPos: V3 = [lerp(-0.62, -1.22, btnSlideU), TABLE_Y, STAGE_Z + lerp(0.14, 0.22, btnSlideU)];
  const btnGlow = pressAmt * (0.85 + 0.15 * Math.sin(t * 10));
  const btnTopWorld: V3 = [btnPos[0], TABLE_Y + lerp(0.065, 0.028, pressAmt), btnPos[2]];

  let mugPos: V3 = [-0.30, TABLE_Y, STAGE_Z + 0.08];
  let mugRot: V3 = [0, 0.12, 0];
  let mugScale: V3 = [1, 1, 1];

  if (t < 0.62) {
    const tr = span(t, 0.48, 0.62);
    mugRot = [0, 0.12, Math.sin(t * 52) * 0.08 * tr];
  } else if (t < 2.30) {
    const u1 = smooth(span(t, 0.62, 1.45));
    const u2 = smooth(span(t, 1.45, 2.30));
    mugPos = [lerp(-0.30, -0.26, u2), lerp(TABLE_Y, TABLE_Y + 0.38, u1) + lerp(0, 0.20, u2) + Math.sin(t * 4.5) * 0.015, STAGE_Z + 0.08];
    mugRot = [Math.sin(t * 3.8) * 0.08, 0.12, Math.sin(t * 6.5) * 0.12];
  } else if (t < 5.30) {
    const uGrab = smooth(span(t, 2.30, 2.72));
    const uPull = easeInOut(span(t, 2.72, 5.30));
    mugPos = [lerp(-0.26, -0.44, uPull), lerp(TABLE_Y + 0.58, TABLE_Y + 0.72, uGrab) + lerp(0, 0.54, uPull), STAGE_Z + 0.06];
    mugRot = [0.05, 0.08, -0.14 * uPull + Math.sin(t * 9) * 0.03 * uPull];
  } else if (t < 9.65) {
    const h1 = Math.sin(span(t, 6.75, 7.65) * Math.PI);
    const h2 = Math.sin(span(t, 7.95, 8.95) * Math.PI);
    const tugPull = h1 * 0.75 + h2 * 1.0;
    const vib = Math.sin(t * 28) * 0.008 * clamp(span(t, 6.3, 6.8), 0, 1);
    mugPos = [-0.44 + tugPull * 0.08 + vib, TABLE_Y + 1.26 - tugPull * 0.065 + Math.sin(t * 5) * 0.012, STAGE_Z + 0.06];
    mugRot = [0.06, 0.08, -0.20 - tugPull * 0.16];
  } else if (t < 11.42) {
    // Power cuts! Mug rises briefly then tumbles upside-down right over Tit's seated 2D eyes!
    const uArc = span(t, 9.65, 11.42);
    const dropU = span(t, 10.25, 11.42);
    const fitU = smooth(span(t, 10.55, 11.42));
    const mx = lerp(-0.44, 0.16, easeInOut(uArc));
    const my = dropU <= 0
      ? TABLE_Y + 1.26 + Math.sin(span(t, 9.65, 10.25) * Math.PI) * 0.10
      : lerp(TABLE_Y + 1.26, FLOOR_Y + 1.13, dropU * dropU);
    const flipZ = easeInOut(span(t, 10.15, 11.35)) * Math.PI;
    mugPos = [mx, my, STAGE_Z + lerp(0.06, 0.22, uArc)]; // +0.22m in front of Tit's billboard -> clean 3D occlusion over eyes!
    mugRot = [lerp(0.05, 0.04, fitU), 0.10, flipZ];
    mugScale = [lerp(1, 2.25, fitU), lerp(1, 1.55, fitU), lerp(1, 2.25, fitU)];
  } else if (t < 12.65) {
    // Upside-down mug covering Tit's eyes cleanly (rim hangs down over eyes & nose, dazed mouth peeks out below!)
    const recoil = Math.sin(span(t, 11.42, 11.64) * Math.PI) * 0.03;
    mugPos = [0.16, FLOOR_Y + 1.13 - recoil, STAGE_Z + 0.22];
    mugRot = [0.04, 0.10, Math.PI + 0.04 + Math.sin(span(t, 11.42, 11.70) * Math.PI * 2) * 0.05];
    mugScale = [2.25, 1.55, 2.25];
  } else {
    // 12.65..13.12: Tit lifts the upside-down 3D mug cleanly ABOVE his furious angular eyebrows!
    const liftU = easeOutBack(span(t, 12.65, 13.12));
    mugPos = [0.16, FLOOR_Y + lerp(1.13, 1.58, liftU), STAGE_Z + lerp(0.22, 0.18, liftU)];
    mugRot = [lerp(0.04, -0.08, liftU), 0.10, Math.PI + lerp(0.04, 0.06, liftU)];
    mugScale = [2.25, 1.55, 2.25];
  }

  // Exact world coordinates of mug handle, opposite side, and inverted rim edges
  const mugEuler = new THREE.Euler(mugRot[0], mugRot[1], mugRot[2], "XYZ");
  const mugPt = (lx: number, ly: number, lz: number): V3 => {
    const v = new THREE.Vector3(lx * mugScale[0], ly * mugScale[1], lz * mugScale[2]).applyEuler(mugEuler);
    return [mugPos[0] + v.x, mugPos[1] + v.y, mugPos[2] + v.z];
  };
  const mugHandleWorld = mugPt(0.132, 0.096, 0);
  const mugLeftWorld = mugPt(-0.100, 0.094, 0.04);
  const mugRimRWorld = mugPt(0.106, 0.172, 0.02); // screen-left when inverted
  const mugRimLWorld = mugPt(-0.106, 0.172, 0.02); // screen-right when inverted

  // ---------------- 2) VAST-WORLD CINEMATIC 6-SHOT CAMERA GRAMMAR (shows real 120m lake, bridge, trees, buildings & golden sky!)
  let view: View;
  if (t < 2.30) {
    // S1: Outdoor lakeside tabletop medium -> 100% of Nut + glowing red button + rising mug + Tit's full shocked face & whiffing hand!
    const u = smooth(span(t, 0.55, 2.2));
    view = {
      from: [lerp(-0.42, -0.26, u), TABLE_Y + 0.36, STAGE_Z + lerp(2.88, 3.04, u)],
      look: [lerp(-0.46, -0.28, u), TABLE_Y + 0.22, STAGE_Z],
      fov: 40,
      roll: 0,
    };
  } else if (t < 5.30) {
    // S2: Full-body medium-wide tracking Tit rising onto tiptoes & lifting high off the sunlit promenade against open sky & bridge!
    const u = easeInOut(span(t, 2.75, 5.15));
    view = {
      from: [0.02, FLOOR_Y + lerp(1.12, 1.38, u), STAGE_Z + 3.68],
      look: [-0.02, FLOOR_Y + lerp(1.02, 1.30, u), STAGE_Z],
      fov: 42,
      roll: 0,
    };
  } else if (t < 9.10) {
    // S3: EPIC VAST-SCALE ACTION TWO-SHOT! Dangling Tit + tiny floating mug (clear of face!) + stretched orange hoodie + bracing May with huge lakeside park & golden sky!
    const u = smooth(span(t, 5.30, 6.45));
    const push = smooth(span(t, 6.50, 9.00)) * 0.20;
    view = {
      from: [lerp(0.46, 0.36, u), FLOOR_Y + 1.24, STAGE_Z + lerp(4.88, 4.72, u) - push],
      look: [lerp(0.42, 0.32, u), FLOOR_Y + 1.15, STAGE_Z],
      fov: 43,
      roll: 0,
    };
  } else if (t < 10.35) {
    // S4: Tight lakeside tabletop insert on Nut & glowing red button -> deadpan blink -> calmly lifts paw!
    const u = smooth(span(t, 9.10, 10.30));
    view = {
      from: [-0.74, TABLE_Y + 0.30, STAGE_Z + lerp(1.52, 1.42, u)],
      look: [-0.78, TABLE_Y + 0.18, STAGE_Z],
      fov: 38,
      roll: 0,
    };
  } else if (t < 12.25) {
    // S5: Low cobble-level medium shot -> double butt crash + mug tumbling from golden sky BONK over Tit's eyes!
    const shake = t >= 10.80 && t < 11.02 ? Math.sin(t * 75) * 0.025 * (1 - span(t, 10.80, 11.02)) : 0;
    const bonkShake = t >= 11.42 && t < 11.58 ? Math.sin(t * 85) * 0.016 * (1 - span(t, 11.42, 11.58)) : 0;
    view = {
      from: [0.50 + shake, FLOOR_Y + 0.96 + bonkShake, STAGE_Z + 3.35],
      look: [0.50, FLOOR_Y + 0.82, STAGE_Z],
      fov: 40,
      roll: 0,
    };
  } else if (t < 13.15) {
    // S6A: Tight medium-close on Tit (0.6s dead silence -> grips 3D mug rim & lifts it above his sharp furious eyes!)
    const u = smooth(span(t, 12.60, 13.12));
    view = {
      from: [0.16, FLOOR_Y + 1.12, STAGE_Z + lerp(1.96, 1.88, u)],
      look: [0.16, FLOOR_Y + 1.06, STAGE_Z],
      fov: 38,
      roll: 0,
    };
  } else if (t < 14.25) {
    // S6B: Close-up on faceted stone-golem Nut -> sly side-eye shoving red button left -> giant sparkling innocent puppy eyes!
    const u = smooth(span(t, 13.92, 14.22));
    view = {
      from: [lerp(-0.92, -0.88, u), TABLE_Y + 0.28, STAGE_Z + lerp(1.98, 1.56, u)],
      look: [lerp(-0.96, -0.88, u), TABLE_Y + 0.18, STAGE_Z],
      fov: 38,
      roll: 0,
    };
  } else {
    // S6C: Smash-cut two-shot furious reaction on BOTH Tit (holding lifted mug!) & May (crooked glasses!) with generous margins!
    const punch = easeOut(span(t, 14.25, 14.40)) * 0.12;
    view = {
      from: [0.50, FLOOR_Y + 1.05, STAGE_Z + 3.35 - punch],
      look: [0.50, FLOOR_Y + 0.96, STAGE_Z],
      fov: 39,
      roll: 0,
    };
  }

  // Exact 3D-world -> 2D-character-card local SVG projection helper (inverts scale + squash + torso rotate(tilt 0 yB) for 0.00px contact error!)
  const project = projector(view, cw, ch);
  const worldToCard = (
    foot: V3,
    charScale: number,
    facing: "left" | "right" | "front",
    wp: V3,
    tiltDeg = 0,
    pivotY = -92,
    squashY = 1,
  ): [number, number] => {
    const sf = project(foot);
    const sp = project(wp);
    const s = Math.max(0.01, sf.s * charScale);
    const mirror = facing === "left" ? -1 : 1;
    const sqX = 1 / Math.sqrt(Math.max(0.75, squashY));
    const rx = ((sp.x - sf.x) / s) / (mirror * sqX);
    const ry = ((sp.y - sf.y) / s) / squashY;
    if (Math.abs(tiltDeg) < 0.001) return [rx, ry];
    const rad = (-tiltDeg * Math.PI) / 180;
    const dx = rx;
    const dy = ry - pivotY;
    return [
      dx * Math.cos(rad) - dy * Math.sin(rad),
      pivotY + dx * Math.sin(rad) + dy * Math.cos(rad),
    ];
  };

  // ---------------- 3) CHARACTER ACTING STATES (TÍT, MÂY & NÚT)
  // === A) NÚT (Faceted Stone-Golem Mascot on Tabletop) ===
  const nutScale = 0.42;
  let nutFoot: V3 = [-0.92, TABLE_Y, STAGE_Z + 0.04];
  let nutFacing: "left" | "right" | "front" = "right";
  let nutExpr: Expression = "neutral";
  let nutFaceOv: FaceOverride = { gazeX: 0.4, gazeY: 0 };
  let nutBodyTilt = 0;
  let nutHeadTilt = 0;
  let nutSquash = 1;
  let nutEarTilt = 0;
  let nutPawRWorld: V3 = [-0.74, TABLE_Y + 0.18, STAGE_Z + 0.14];
  let nutPawLWorld: V3 | undefined;

  if (t < 0.45) {
    const wU = smooth(span(t, 0.0, 0.38));
    nutFoot = [lerp(-1.02, -0.90, wU), TABLE_Y + Math.abs(Math.sin(wU * Math.PI * 2)) * 0.025, STAGE_Z + 0.04];
    nutBodyTilt = Math.sin(wU * Math.PI * 2) * 5;
    nutPawRWorld = lerpV3([-0.74, TABLE_Y + 0.22, STAGE_Z + 0.14], [btnTopWorld[0], btnTopWorld[1] + 0.02, btnTopWorld[2]], easeOut(span(t, 0.20, 0.44)));
    nutSquash = 1 - span(t, 0.38, 0.45) * 0.07;
    nutFaceOv = { gazeX: 0.6, gazeY: 0.15 };
  } else if (t < 9.10) {
    nutFoot = [-0.90, TABLE_Y, STAGE_Z + 0.04];
    nutPawRWorld = [btnTopWorld[0], btnTopWorld[1] + 0.02, btnTopWorld[2]];
    nutExpr = t > 1.0 ? "surprised" : "neutral";
    nutFaceOv = { gazeX: 0.75, gazeY: clamp((mugPos[1] - TABLE_Y) * 0.75, 0, 0.95) };
    nutHeadTilt = -clamp((mugPos[1] - TABLE_Y) * 14, 0, 14);
  } else if (t < 10.35) {
    nutFoot = [-0.90, TABLE_Y, STAGE_Z + 0.04];
    const lookDown = smooth(span(t, 9.10, 9.42));
    nutHeadTilt = lerp(-10, 14, lookDown);
    const deadpanBlink = t >= 9.35 && t <= 9.52;
    const liftPawU = easeOutBack(span(t, 9.55, 9.95));
    nutPawRWorld = lerpV3([btnTopWorld[0], btnTopWorld[1] + 0.02, btnTopWorld[2]], [-0.72, TABLE_Y + 0.22, STAGE_Z + 0.14], liftPawU);
    nutFaceOv = { gazeX: 0.65, gazeY: -0.75, blink: deadpanBlink };
    nutEarTilt = liftPawU * 10;
  } else if (t < 13.15) {
    nutFoot = [-0.90, TABLE_Y, STAGE_Z + 0.04];
    nutPawRWorld = [-0.72, TABLE_Y + 0.18, STAGE_Z + 0.14];
    nutFaceOv = { gazeX: 0.85, gazeY: -0.2 };
  } else if (t < 13.95) {
    // Slyly pushes the 3D red button away to the LEFT with guilty side-eye toward Tit!
    nutFoot = [-0.90, TABLE_Y, STAGE_Z + 0.04];
    nutFacing = "front";
    const reachU = smooth(span(t, 13.15, 13.28));
    nutPawRWorld = lerpV3([-0.74, TABLE_Y + 0.18, STAGE_Z + 0.14], [btnPos[0] + 0.09, TABLE_Y + 0.06, btnPos[2]], reachU);
    nutBodyTilt = -btnSlideU * 6;
    nutHeadTilt = btnSlideU * 5;
    nutEarTilt = -12;
    nutFaceOv = { guiltySideEye: true };
  } else {
    // Folds BOTH stone paws neatly & symmetrically under chin + giant shimmering innocent ':3' puppy eyes!
    nutFoot = [-0.90, TABLE_Y, STAGE_Z + 0.04];
    nutFacing = "front";
    const foldU = easeOutBack(span(t, 13.95, 14.16));
    nutPawRWorld = lerpV3([btnPos[0] + 0.09, TABLE_Y + 0.06, btnPos[2]], [-0.84, TABLE_Y + 0.20, STAGE_Z + 0.12], foldU);
    nutPawLWorld = lerpV3([-1.04, TABLE_Y + 0.14, STAGE_Z + 0.10], [-0.96, TABLE_Y + 0.20, STAGE_Z + 0.12], foldU);
    nutHeadTilt = 9 * foldU;
    nutEarTilt = 14 * foldU;
    nutSquash = 1 + Math.sin(span(t, 13.95, 14.22) * Math.PI) * 0.08;
    nutFaceOv = { innocent: true };
  }

  // === B) TÍT (Orange Hoodie — Messy Angular Hair, Full-Body Physical Acting!) ===
  const titScale = 1.02;
  let titFoot: V3 = [0.20, FLOOR_Y, STAGE_Z];
  let titFacing: "left" | "right" | "front" = "left";
  let titExpr: Expression = "neutral";
  let titFaceOv: FaceOverride = { gazeX: 0.4, gazeY: 0 };
  let titBodyTilt = 0;
  let titHeadTilt = 0;
  let titBodyDrop: number | undefined;
  let titSquash = 1;
  let titCustomArms: React.ComponentProps<typeof Character>["customArms"];
  let titCustomLegs: React.ComponentProps<typeof Character>["customLegs"];
  let titStretchLocal: [number, number] | undefined;
  let titStretchAmt = 0;
  let titHairFlatten = 0;

  // World anchor where Tit's stretched orange hoodie pulls out toward May's clenched fists!
  let hoodieGripWorld: V3 = [0.58, FLOOR_Y + 0.90, STAGE_Z + 0.04];

  if (t < 2.30) {
    // S1: Hand rests beside mug -> notices lift -> reaches in & WHIFFS right beneath rising mug!
    titFoot = [0.22, FLOOR_Y, STAGE_Z];
    titFacing = "left";
    const antic = span(t, 1.15, 1.32);
    const snap = easeOutBack(span(t, 1.32, 1.62));
    titBodyTilt = 7 * snap;
    titHeadTilt = -smooth(span(t, 0.85, 1.6)) * 12;
    const handWorld = lerpV3(
      [-0.14 + antic * 0.05, TABLE_Y + 0.05, STAGE_Z + 0.10],
      [-0.28, TABLE_Y + 0.28, STAGE_Z + 0.10],
      snap,
    );
    titCustomArms = {
      rh: worldToCard(titFoot, titScale, titFacing, handWorld, titBodyTilt, -92, titSquash),
      lh: [-52, -165],
      handShapeR: t < 1.30 ? "relaxed" : t < 1.56 ? "open" : "grip",
      handShapeL: "relaxed",
      elbowBendR: -1,
    };
    titExpr = t < 0.85 ? "neutral" : t < 1.45 ? "surprised" : "shocked";
    titFaceOv = { gazeX: 0.7, gazeY: clamp((mugPos[1] - (FLOOR_Y + 1.35)) * 1.4, -0.5, 0.95) };
  } else if (t < 5.30) {
    // S2: Eye leads UP -> knee dip -> GRAB mug handle -> TIPTOES -> BOTH SNEAKERS LIFT HIGH OFF COBBLES!
    const dipAntic = Math.sin(span(t, 2.34, 2.56) * Math.PI);
    const grabU = easeOutBack(span(t, 2.48, 2.72));
    const tiptoeU = smooth(span(t, 3.05, 4.00));
    const liftOffU = easeInOut(span(t, 4.00, 5.20));
    const footLiftY = liftOffU * 0.46; // rises cleanly 46cm off the cobblestone promenade!
    const footX = lerp(0.22, 0.14, liftOffU);
    titFoot = [footX, FLOOR_Y + footLiftY, STAGE_Z];
    titFacing = "left";

    // Inside scale(-1, 1), POSITIVE tilt leans Tit's head & shoulders SCREEN-LEFT toward the rising mug!
    titBodyDrop = dipAntic * 24 - tiptoeU * 14;
    titBodyTilt = 8 * (tiptoeU * 0.4 + liftOffU * 0.9);
    titHeadTilt = -18 * smooth(span(t, 2.36, 2.68));
    titSquash = 1 - dipAntic * 0.07 + (tiptoeU * 0.05 + liftOffU * 0.06);
    const titPivotY = -92 + titBodyDrop;

    const leftJoinU = easeOutBack(span(t, 3.05, 3.40));
    const rhTarget = grabU < 1
      ? lerpV3([-0.24, TABLE_Y + 0.34, STAGE_Z + 0.08], mugHandleWorld, grabU)
      : mugHandleWorld;
    const lhTarget = leftJoinU < 0.05
      ? undefined
      : lerpV3([footX + 0.25, FLOOR_Y + 1.05, STAGE_Z], mugLeftWorld, leftJoinU);

    titCustomArms = {
      rh: worldToCard(titFoot, titScale, titFacing, rhTarget, titBodyTilt, titPivotY, titSquash),
      lh: lhTarget ? worldToCard(titFoot, titScale, titFacing, lhTarget, titBodyTilt, titPivotY, titSquash) : [-64, -185],
      handShapeR: grabU > 0.65 ? "grip" : "open",
      handShapeL: leftJoinU > 0.65 ? "grip" : "splay",
      elbowBendR: 1,
      elbowBendL: 1,
    };

    // Real knee-dip -> full TIPTOE angle -> frantic mid-air kicking sneakers!
    const kick = liftOffU > 0.05 ? Math.sin(t * 15) * 26 * liftOffU : 0;
    titCustomLegs = {
      lf: [-24 + kick * 0.5, -Math.max(0, kick)],
      rf: [26 - kick * 0.5, -Math.max(0, -kick)],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: tiptoeU * 34 + kick * 0.7,
      shoeAngleR: tiptoeU * 34 - kick * 0.7,
    };
    titExpr = t < 2.65 ? "surprised" : "determined";
    titFaceOv = t >= 3.25
      ? { strain: true, sweat: t > 3.5 }
      : { gazeX: 0.75, gazeY: 0.95 };
  } else if (t < 9.65) {
    // S3 & S4: Dangling diagonally UP-LEFT toward tiny floating mug (100% clear of face!) while May pulls his visibly STRETCHED orange hoodie!
    const pullOn = smooth(span(t, 6.25, 6.70));
    const h1 = Math.sin(span(t, 6.75, 7.65) * Math.PI);
    const h2 = Math.sin(span(t, 7.95, 8.95) * Math.PI);
    const tug = h1 * 0.75 + h2 * 1.0;
    const vib = Math.sin(t * 28) * 0.01 * pullOn;

    const footX = 0.14 + pullOn * 0.12 + tug * 0.06 + vib;
    const footY = FLOOR_Y + 0.46 - pullOn * 0.06 - tug * 0.04;
    titFoot = [footX, footY, STAGE_Z];
    titFacing = "left";
    // POSITIVE tilt inside scale(-1, 1) angles Tit diagonally UP-LEFT straight toward the 3D mug handle while keeping his face 100% visible!
    titBodyTilt = 14 + pullOn * 10 + tug * 5;
    titHeadTilt = -10;
    titSquash = 1.05 + pullOn * 0.04 + tug * 0.03;
    const titPivotY = -92;

    const kick = Math.sin(t * 16) * 24;
    titCustomLegs = {
      lf: [-28 + kick * 0.6, -12 - Math.max(0, kick)],
      rf: [22 - kick * 0.6, -12 - Math.max(0, -kick)],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: 28 + kick * 0.8,
      shoeAngleR: 28 - kick * 0.8,
    };
    titCustomArms = {
      rh: worldToCard(titFoot, titScale, titFacing, mugHandleWorld, titBodyTilt, titPivotY, titSquash),
      lh: worldToCard(titFoot, titScale, titFacing, mugLeftWorld, titBodyTilt, titPivotY, titSquash),
      handShapeR: "grip",
      handShapeL: "grip",
      elbowBendR: 1,
      elbowBendL: 1,
    };
    titFaceOv = { strain: true, sweat: true };

    if (t >= 6.15) {
      titStretchAmt = pullOn * (0.85 + tug * 0.15);
      hoodieGripWorld = [footX + 0.36 + tug * 0.06, footY + 0.42 - tug * 0.03, STAGE_Z + 0.03];
      titStretchLocal = worldToCard(titFoot, titScale, titFacing, hoodieGripWorld, titBodyTilt, titPivotY, titSquash);
    }
  } else if (t < 11.42) {
    // S5A: Power cuts -> tumbles & CRASHES onto his butt on the cobbles at 10.82s!
    const fallU = span(t, 9.65, 10.82);
    const landed = t >= 10.82;
    const bounceU = span(t, 10.82, 11.20);
    const bounce = landed ? Math.sin(bounceU * Math.PI) * (1 - bounceU) * 0.10 : 0;
    const footY = !landed ? lerp(FLOOR_Y + 0.34, FLOOR_Y, fallU * fallU) : FLOOR_Y + bounce;
    titFoot = [lerp(0.24, 0.16, easeOut(fallU)), footY, STAGE_Z];
    titFacing = "left";
    titBodyDrop = landed ? 92 : lerp(0, 82, fallU);
    titBodyTilt = landed ? -6 : lerp(22, -14, fallU);
    titHeadTilt = landed ? 6 : -14;
    titSquash = landed ? 1 - Math.sin(span(t, 10.82, 11.08) * Math.PI) * 0.22 : 1.06;

    const legKick = landed ? Math.sin(span(t, 10.82, 11.25) * Math.PI) * 28 : 34;
    titCustomLegs = {
      lf: [56, -legKick],
      rf: [78, -legKick * 0.7],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: -35,
      shoeAngleR: -35,
    };
    const braceU = easeOut(span(t, 10.82, 11.20));
    titCustomArms = {
      rh: [lerp(95, -52, braceU), lerp(-220, -6, braceU)],
      lh: [lerp(-90, -76, braceU), lerp(-210, -6, braceU)],
      handShapeR: landed ? "relaxed" : "splay",
      handShapeL: landed ? "relaxed" : "splay",
    };
    titExpr = landed ? "worried" : "shocked";
    titFaceOv = landed ? { dazed: true } : { gazeX: 0.2, gazeY: 0.85 };
  } else {
    // S5B & S6: Seated on cobbles -> 3D MUG BONKS OVER EYES -> 0.6s DEAD SILENCE -> LIFTS MUG -> FURIOUS DEADPAN GLARE!
    const bonkSquash = Math.sin(span(t, 11.42, 11.66) * Math.PI) * 0.16;
    titFoot = [0.16, FLOOR_Y, STAGE_Z];
    titFacing = "left";
    titBodyDrop = 92;
    titBodyTilt = 2;
    titHeadTilt = bonkSquash * 16;
    titSquash = 1 - bonkSquash;
    titHairFlatten = smooth(span(t, 11.35, 11.50));
    const titPivotY = -92 + titBodyDrop;

    titCustomLegs = {
      lf: [56, 0],
      rf: [78, 0],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: -28,
      shoeAngleR: -28,
    };
    const reachMugU = easeInOut(span(t, 12.45, 12.68));
    const rimRCard = worldToCard(titFoot, titScale, titFacing, mugRimRWorld, titBodyTilt, titPivotY, titSquash);
    const rimLCard = worldToCard(titFoot, titScale, titFacing, mugRimLWorld, titBodyTilt, titPivotY, titSquash);
    titCustomArms = {
      rh: [lerp(-52, rimRCard[0], reachMugU), lerp(-6, rimRCard[1], reachMugU)],
      lh: [lerp(-76, rimLCard[0], reachMugU), lerp(-6, rimLCard[1], reachMugU)],
      handShapeR: reachMugU > 0.6 ? "rim" : "relaxed",
      handShapeL: reachMugU > 0.6 ? "rim" : "relaxed",
      elbowBendR: 1,
      elbowBendL: -1,
    };
    titFaceOv = t < 12.65
      ? { dazed: true }
      : { deadpan: true, gazeX: 0.75, gazeY: 0.05, angerVein: t >= 14.20 };
  }

  // === C) MÂY (Teal Utility Jacket & Mustard Scarf — Athletic Bracing & Sharp Reaction!) ===
  const mayScale = 0.98;
  let mayVisible = t >= 5.25;
  let mayFoot: V3 = [1.55, FLOOR_Y, STAGE_Z + 0.02];
  let mayFacing: "left" | "right" | "front" = "left";
  let mayExpr: Expression = "neutral";
  let mayFaceOv: FaceOverride = { gazeX: 0.6, gazeY: 0.4 };
  let mayBodyTilt = 0;
  let mayHeadTilt = 0;
  let mayBodyDrop: number | undefined;
  let maySquash = 1;
  let mayGlassesTilt = 0;
  let mayCustomArms: React.ComponentProps<typeof Character>["customArms"];
  let mayCustomLegs: React.ComponentProps<typeof Character>["customLegs"];

  if (t >= 5.25 && t < 6.20) {
    // S3A: Sprints in across sunlit promenade with crisp articulated stride -> lunges to grab Tit's hoodie!
    const runU = easeOut(span(t, 5.30, 6.08));
    const walkX = lerp(1.52, 0.94, runU);
    mayFoot = [walkX, FLOOR_Y, STAGE_Z + 0.02];
    const stepPh = span(t, 5.30, 6.08) * Math.PI * 3.0;
    const stride = Math.sin(stepPh) * 44 * (1 - span(t, 5.95, 6.20));
    const lift1 = Math.max(0, Math.cos(stepPh)) * 24 * (1 - span(t, 5.95, 6.20));
    const lift2 = Math.max(0, -Math.cos(stepPh)) * 24 * (1 - span(t, 5.95, 6.20));
    mayBodyDrop = span(t, 5.85, 6.20) * 28;
    mayBodyTilt = 10 * (1 - span(t, 5.90, 6.20));
    mayCustomLegs = {
      lf: [-24 - stride, -lift1],
      rf: [32 + stride, -lift2],
      kneeBendL: 1,
      kneeBendR: 1,
    };
    const grabU = easeOutBack(span(t, 5.82, 6.18));
    const gripCard = worldToCard(mayFoot, mayScale, mayFacing, hoodieGripWorld, mayBodyTilt, -92 + mayBodyDrop, maySquash);
    mayCustomArms = {
      rh: [lerp(22, gripCard[0], grabU), lerp(-180, gripCard[1] - 8, grabU)],
      lh: [lerp(-18, gripCard[0] - 8, grabU), lerp(-172, gripCard[1] + 8, grabU)],
      handShapeR: grabU > 0.72 ? "grip" : "open",
      handShapeL: grabU > 0.72 ? "grip" : "open",
      elbowBendR: -1,
      elbowBendL: -1,
    };
    mayExpr = t < 5.72 ? "shocked" : "determined";
    mayFaceOv = { gazeX: 0.75, gazeY: 0.65 };
  } else if (t >= 6.20 && t < 9.65) {
    // S3B: FULL ATHLETIC TUG-OF-WAR! Boots planted WIDE & FLAT on cobbles, knees deeply bent, torso leaning HARD BACK!
    const pullOn = smooth(span(t, 6.20, 6.68));
    const h1 = Math.sin(span(t, 6.75, 7.65) * Math.PI);
    const h2 = Math.sin(span(t, 7.95, 8.95) * Math.PI);
    const tug = h1 * 0.75 + h2 * 1.0;
    const vib = Math.sin(t * 28 + 1.1) * 0.009 * pullOn;

    // Ground anchor stays 100% locked while upper body drops & leans back (-24°)!
    mayFoot = [0.94 + vib, FLOOR_Y, STAGE_Z + 0.02];
    mayBodyDrop = 28 + pullOn * 28 + tug * 12;
    mayBodyTilt = -(16 * pullOn + 8 * tug); // leans dramatically backward toward +X!
    mayHeadTilt = 10 * pullOn;
    maySquash = 1 - pullOn * 0.04;
    mayGlassesTilt = -7 * pullOn - 4 * tug;
    const mayPivotY = -92 + mayBodyDrop;

    // Wide bracing boots planted flat on cobblestones (ZERO underground clipping & ZERO sliding!)
    mayCustomLegs = {
      lf: [-54, 0], // rear anchor boot
      rf: [56, 0],  // front digging-in boot!
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleR: -10 * pullOn,
    };
    // BOTH clenched fists mathematically welded to Tit's stretched orange hoodie tip (inverts lean tilt!)
    const gripCard = worldToCard(mayFoot, mayScale, mayFacing, hoodieGripWorld, mayBodyTilt, mayPivotY, maySquash);
    mayCustomArms = {
      rh: [gripCard[0], gripCard[1] - 6],
      lh: [gripCard[0] - 6, gripCard[1] + 8],
      handShapeR: "grip",
      handShapeL: "grip",
      elbowBendR: -1,
      elbowBendL: -1,
    };
    mayFaceOv = { strain: true, sweat: true };
  } else if (t >= 9.65 && t < 11.42) {
    // S5A: Pull cuts -> catapults & crashes seated onto cobbles right beside Tit at 10.80s!
    const fallU = span(t, 9.65, 10.80);
    const landed = t >= 10.80;
    const bounceU = span(t, 10.80, 11.20);
    const bounce = landed ? Math.sin(bounceU * Math.PI) * (1 - bounceU) * 0.08 : 0;
    mayFoot = [lerp(0.94, 0.85, easeOut(fallU)), FLOOR_Y + bounce, STAGE_Z + 0.02];
    mayBodyDrop = lerp(56, 92, easeOut(fallU));
    mayBodyTilt = landed ? -6 : lerp(-26, -16, fallU);
    mayHeadTilt = landed ? 6 : 16;
    maySquash = landed ? 1 - Math.sin(span(t, 10.80, 11.06) * Math.PI) * 0.20 : 1.04;
    mayGlassesTilt = -13; // crooked glasses!

    const legKick = landed ? Math.sin(span(t, 10.80, 11.22) * Math.PI) * 26 : 36;
    mayCustomLegs = {
      lf: [52, -legKick],
      rf: [74, -legKick * 0.75],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: -32,
      shoeAngleR: -32,
    };
    const rubU = smooth(span(t, 11.02, 11.42));
    mayCustomArms = {
      rh: [lerp(42, 24, rubU), lerp(-145, -236, rubU)], // smoothly rises to rub dizzy forehead without crossing Tit!
      lh: [lerp(-78, -62, easeOut(span(t, 10.80, 11.15))), lerp(-165, -6, easeOut(span(t, 10.80, 11.15)))],
      handShapeR: landed ? "grip" : "splay",
      handShapeL: landed ? "relaxed" : "splay",
    };
    mayExpr = landed ? "worried" : "shocked";
    mayFaceOv = landed ? { dazed: true } : { gazeX: 0.6, gazeY: 0.3 };
  } else if (t >= 11.42) {
    // S5B & S6: Sits dazed rubbing brow -> snaps into matching deadpan furious glare beside Tit!
    const snapFurious = smooth(span(t, 12.75, 13.05));
    mayFoot = [0.85, FLOOR_Y, STAGE_Z + 0.02];
    mayBodyDrop = 92;
    mayBodyTilt = lerp(-6, 2, snapFurious);
    mayHeadTilt = lerp(6, 0, snapFurious);
    mayGlassesTilt = -12; // keeps crooked glasses for comedy!
    mayCustomLegs = {
      lf: [52, 0],
      rf: [74, 0],
      kneeBendL: 1,
      kneeBendR: 1,
      shoeAngleL: -26,
      shoeAngleR: -26,
    };
    mayCustomArms = {
      rh: [lerp(24, 36, snapFurious), lerp(-236, -28, snapFurious)],
      lh: [-62, -6],
      handShapeR: snapFurious > 0.6 ? "grip" : "relaxed",
      handShapeL: "relaxed",
      elbowBendR: -1,
    };
    mayFaceOv = t < 12.75
      ? { dazed: true }
      : { deadpan: true, gazeX: 0.80, gazeY: 0.05, angerVein: t >= 14.20 };
  }

  // ---------------- 4) BAKE SHARP PURE-CODE 2D CHARACTERS INTO TRUE 3D WORLD BILLBOARDS
  const nutPawRCard = worldToCard(nutFoot, nutScale, nutFacing, nutPawRWorld, nutBodyTilt, -60, nutSquash);
  const nutPawLCard = nutPawLWorld ? worldToCard(nutFoot, nutScale, nutFacing, nutPawLWorld, nutBodyTilt, -60, nutSquash) : undefined;
  const sunLight = { side: -0.65, color: "#ffd288", strength: 0.95 };

  const bakedCards: BakedCard[] = [
    {
      key: "nut",
      foot: nutFoot,
      scale: nutScale,
      vbW: 480,
      vbTop: 340,
      vbBottom: 30,
      node: (
        <Character
          ch={NUT_CHAR}
          id="nut"
          pose="stand"
          expression={nutExpr}
          facing={nutFacing}
          talking={false}
          t={t}
          frame={frame}
          light={sunLight}
          bodyTiltOverride={nutBodyTilt}
          headTiltOverride={nutHeadTilt}
          squashY={nutSquash}
          earTilt={nutEarTilt}
          faceOverride={nutFaceOv}
          customArms={{ rh: nutPawRCard, lh: nutPawLCard }}
        />
      ),
    },
    {
      key: "tit",
      foot: titFoot,
      scale: titScale,
      vbW: 620,
      vbTop: 480,
      vbBottom: 40,
      node: (
        <Character
          ch={TIT_CHAR}
          id="tit"
          pose="stand"
          expression={titExpr}
          facing={titFacing}
          talking={false}
          t={t}
          frame={frame}
          light={sunLight}
          bodyTiltOverride={titBodyTilt}
          headTiltOverride={titHeadTilt}
          bodyDropOverride={titBodyDrop}
          squashY={titSquash}
          customArms={titCustomArms}
          customLegs={titCustomLegs}
          hoodieStretchTarget={titStretchLocal}
          hoodieStretchAmt={titStretchAmt}
          faceOverride={titFaceOv}
          hairFlatten={titHairFlatten}
        />
      ),
    },
  ];

  if (mayVisible) {
    bakedCards.push({
      key: "may",
      foot: mayFoot,
      scale: mayScale,
      vbW: 580,
      vbTop: 460,
      vbBottom: 40,
      node: (
        <Character
          ch={MAY_CHAR}
          id="may"
          pose="stand"
          expression={mayExpr}
          facing={mayFacing}
          talking={false}
          t={t}
          frame={frame}
          light={sunLight}
          bodyTiltOverride={mayBodyTilt}
          headTiltOverride={mayHeadTilt}
          bodyDropOverride={mayBodyDrop}
          squashY={maySquash}
          glassesTilt={mayGlassesTilt}
          customArms={mayCustomArms}
          customLegs={mayCustomLegs}
          faceOverride={mayFaceOv}
        />
      ),
    });
  }

  const stableCards = useMemo(() => bakedCards, [frame]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AbsoluteFill style={{ backgroundColor: "#14101a" }}>
      <ThreeCanvas width={cw} height={ch} {...CANVAS} gl={{ ...CANVAS.gl, antialias: false }}>
        {/* REAL 120-METER VAST SUNLIT 3D PARK WORLD (lake, arched bridge, sailboat, sakura & autumn trees, towers, golden sky & clouds!) */}
        <Location3D location={location} objects={objects} view={view} extras={[]} time={t} shotTime={t} light="golden" postInk={true} />

        {/* Grounded 3D Contact Shadows */}
        <ContactShadow foot={[titFoot[0], FLOOR_Y, titFoot[2]]} scale={clamp(1.05 - (titFoot[1] - FLOOR_Y) * 0.9, 0.38, 1.05)} />
        {mayVisible && <ContactShadow foot={[mayFoot[0], FLOOR_Y, mayFoot[2]]} scale={1.0} />}

        {/* Interactive Foreground 3D Props (Outdoor Table + Tactile Red Button + Hollow Empty Ceramic Mug) */}
        <OutdoorTable3D />
        <ControlButton3D pos={btnPos} pressAmt={pressAmt} glowAmt={btnGlow} />
        <EmptyCeramicMug3D pos={mugPos} rot={mugRot} scale={mugScale} glowAmt={btnGlow * (t < 9.65 ? 1 : 0)} />

        {/* Causal Golden Pulse Beads, Whiff Arc, Impact Dust, Bonk Ring & Innocent Sparkles */}
        <VastEffects3D
          btnPos={btnPos}
          mugPos={mugPos}
          beamAmt={btnGlow * (t < 9.65 ? 1 : 0)}
          pulsePhase={(t * 2.2) % 1}
          whiffAmt={t >= 1.48 && t <= 1.92 ? Math.sin(span(t, 1.48, 1.92) * Math.PI) : 0}
          dustAmt={t >= 10.80 && t <= 11.45 ? span(t, 10.80, 11.45) : 0}
          bonkAmt={t >= 11.42 && t <= 11.82 ? span(t, 11.42, 11.82) : 0}
          sparkleAmt={t >= 14.00 && t <= 14.25 ? Math.sin(span(t, 14.00, 14.25) * Math.PI) : 0}
        />

        {/* Crisp Pure-Code 2D Characters living inside the Vast 3D World with True Depth & Sun Shading! */}
        <Billboards chars={stableCards} texState={texState} frame={frame} onFrameRenderedRef={onFrameRenderedRef} />

        {/* Real 3D Architectural InkPass Outlines + Filmic PostChain */}
        <PostChain ready={texState.frame === frame} />
      </ThreeCanvas>

      {/* Synchronous High-DPI SVG->CanvasTexture Baker */}
      <CharTextureBaker chars={stableCards} frame={frame} onBaked={setTexState} onFrameRenderedRef={onFrameRenderedRef} />

      {audioSrc ? <Audio src={staticFile(audioSrc)} /> : null}
    </AbsoluteFill>
  );
};
