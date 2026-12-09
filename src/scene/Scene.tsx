import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { H, W, FPS, clamp, ease, easeOut, easeOutBack, hashStr, lerp, rand } from "../theme";
import type { Character as CharDef, ResolvedShot, PropSpec, Actor } from "../schema";
import { Character } from "../character/Character";
import type { Pose } from "../character/poses";
import type { Expression } from "../character/faces";
import { drawProp, HELD, type PropType } from "./props/Props";
import { propMoveAt } from "./propMoves";
import { buildEnv, type Env, type Light } from "./backgrounds/environments";
import { X0, X1, Y0, Y1 } from "./backgrounds/parts";
import { Fx } from "../fx/Fx";
import { InsertGraphic } from "../fx/Insert";

const CHAR_H = 362;
const TRANS = 7; // dissolve overlap frames (kept in sync with Video.tsx)

import { resolveActors, stageOf, type ActorState } from "./actorState";
export { resolveActors, stageOf } from "./actorState";

type Placed = { kind: "actor"; z: number; node: React.ReactNode } | { kind: "prop"; z: number; node: React.ReactNode };

const FRAMING = {
  vast: { z: 1, k: 0.5 }, // a flat drawing has no distance to pull back into: `vast` needs a 3D location
  wide: { z: 1, k: 0.5 },
  full: { z: 1.45, k: 0.52 },
  medium: { z: 2.0, k: 0.64 },
  close: { z: 2.9, k: 0.84 },
  extreme: { z: 4.2, k: 0.87 },
} as const;

/** Blur per background layer. All zero: the picture is sharp in every frame, whatever the framing (QUALITY_GATES.md, "sharp"). */
const DOF = { vast: [0, 0, 0], wide: [0, 0, 0], full: [0, 0, 0], medium: [0, 0, 0], close: [0, 0, 0], extreme: [0, 0, 0] } as const;


const propBox = (p: Partial<PropSpec>, env: Env) => {
  const st = stageOf(env);
  const z = p.z ?? 0.45;
  const s = st.s(z) * (p.scale ?? 1);
  return { x: (p.x ?? 0.5) * W, y: st.y(z) - (p.y ?? 0) * st.s(z), s, z };
};

export const cameraFor = (shot: ResolvedShot, env: Env, actors: ActorState[], frame: number, durFrames: number) => {
  const fr = FRAMING[shot.framing];
  let fx = W / 2, fy = H / 2;
  const focusId = shot.focus ?? (shot.actors[0]?.id ?? (shot.props.length ? "prop:0" : undefined));
  if (focusId?.startsWith("prop:")) {
    const pr = shot.props[parseInt(focusId.slice(5), 10) || 0];
    if (pr) {
      const b = propBox(pr, env);
      fx = b.x; fy = b.y - 130 * b.s;
    }
  } else if (focusId) {
    const a = actors.find((x) => x.a.id === focusId) ?? actors[0];
    if (a) {
      // frame the actor at its starting place (not following every step)
      const st = stageOf(env);
      fx = a.a.moveTo !== undefined ? lerp(a.a.x, a.a.moveTo, 0.5) * W : a.a.x * W;
      fy = st.y(a.a.z) - CHAR_H * a.s * fr.k;
      // wider framings keep the whole group in frame: drift toward the actors' centroid
      if (actors.length > 1 && (shot.framing === "wide" || shot.framing === "full" || shot.framing === "medium")) {
        const cxs = actors.map((o) => (o.a.moveTo !== undefined ? lerp(o.a.x, o.a.moveTo, 0.5) : o.a.x) * W);
        const mid = (Math.min(...cxs) + Math.max(...cxs)) / 2;
        fx = lerp(fx, mid, shot.framing === "medium" ? 0.45 : 0.85);
      }
    }
  }
  let zoom = fr.z;
  if (shot.framing === "wide") { fx = lerp(W / 2, fx, 0.35); fy = lerp(H / 2, fy, 0.25); }
  // vertical: keep the subject a bit above center (the platform covers the bottom of a short with its own text)
  fy += 120 / zoom;

  const p = ease(clamp(frame / Math.max(1, durFrames + TRANS)));
  const seed = hashStr(shot.say);
  let dx = 0, dy = 0, dz = 1;
  switch (shot.camera) {
    case "pushIn": dz = 1 + 0.12 * p; break;
    case "pullOut": dz = 1.14 - 0.14 * p; break;
    case "panLeft": dx = 140 * (0.5 - p) * 2 / zoom; dz = 1.04; break;
    case "panRight": dx = -140 * (0.5 - p) * 2 / zoom; dz = 1.04; break;
    case "panUp": dy = 200 * (0.5 - p) * 2 / zoom; dz = 1.04; break;
    case "panDown": dy = -200 * (0.5 - p) * 2 / zoom; dz = 1.04; break;
    case "drift": dx = Math.sin(frame / 40 + seed * 6) * 30 / zoom; dz = 1.03 + 0.04 * p; break;
    case "crashZoom": dz = 1 + 0.55 * easeOut(clamp(frame / 8)); break;
    case "orbit": dx = 260 * (0.5 - p) * 2 / zoom; dz = 1.06; break;
    case "arcLeft": dx = 220 * (0.5 - p) * 2 / zoom; dz = 1.05; break;
    case "arcRight": dx = -220 * (0.5 - p) * 2 / zoom; dz = 1.05; break;
    case "craneUp": dy = 180 * (0.5 - p) * 2 / zoom; dz = 1.12 - 0.12 * p; break;
    case "craneDown": dy = -180 * (0.5 - p) * 2 / zoom; dz = 1 + 0.12 * p; break;
    case "dollyZoom": dz = 1 + 0.16 * Math.sin(p * Math.PI); break;
    case "flyThrough": dz = 1 + 0.22 * p; break;
    case "tracking": dx = -160 * (p - 0.5) / zoom; dz = 1.04; break;
    case "locked": dz = 1; break;
    case "static": dz = 1.01; break;
  }
  // set-ups: the flat camera re-frames on the same words and beats as the 3D one, with a punch in or out and a side step
  {
    const setups = shot.setups?.length ? shot.setups : [0];
    const at = (k: number) => ({ z: k % 2 ? 1.2 : 1, x: (k % 3 === 1 ? 70 : k % 3 === 2 ? -70 : 0) / zoom });
    let k = 0;
    while (k + 1 < setups.length && frame >= setups[k + 1] - 5) k++;
    let su = at(k);
    if (k > 0 && frame < setups[k] + 5) { const u = ease(clamp((frame - (setups[k] - 5)) / 10)), a = at(k - 1); su = { z: lerp(a.z, su.z, u), x: lerp(a.x, su.x, u) }; }
    dz *= su.z * (1 + 0.035 * Math.sin(frame / 31 + seed * 4)); dx += su.x + Math.sin(frame / 47 + seed * 9) * 22 / zoom;
  }
  // beat zoom punches
  for (const b of shot.beatsResolved) {
    if (b.zoom && frame >= b.frame) dz *= 1 + (b.zoom - 1) * easeOut(clamp((frame - b.frame) / 6));
  }
  zoom *= dz;
  // handheld noise
  const hx = Math.sin(frame / 23 + seed * 10) * 3 + Math.sin(frame / 11 + seed) * 1.5;
  const hy = Math.cos(frame / 29 + seed * 7) * 3;
  // shake
  let sx = 0, sy = 0;
  const shakeAt = [
    ...(shot.fx.includes("shake") ? [0] : []),
    ...shot.beatsResolved.filter((b) => b.fx === "shake" || b.fx === "explosion" || b.sfx === "boom" || b.sfx === "impact" || b.sfx === "crash").map((b) => b.frame),
  ];
  for (const f0 of shakeAt) {
    const age = frame - f0;
    if (age >= 0 && age < 14) {
      const k = (1 - age / 14) * 22;
      sx += (rand(frame * 1.7 + f0) - 0.5) * k;
      sy += (rand(frame * 3.1 + f0) - 0.5) * k;
    }
  }
  let cx = fx + dx, cy = fy + dy;
  const hw = W / 2 / zoom, hh = H / 2 / zoom;
  cx = clamp(cx, X0 + hw, X1 - hw);
  cy = clamp(cy, Y0 + hh, Y1 - hh);
  return { cx: cx + (hx + sx) / zoom, cy: cy + (hy + sy) / zoom, zoom };
};

const layerTransform = (cam: { cx: number; cy: number; zoom: number }, d: number) => {
  const z = 1 + (cam.zoom - 1) * d;
  const cx = W / 2 + (cam.cx - W / 2) * d;
  const cy = H / 2 + (cam.cy - H / 2) * d;
  return `translate(${W / 2} ${H / 2}) scale(${z}) translate(${-cx} ${-cy})`;
};

const Layer: React.FC<{ children: React.ReactNode; blur?: number; blend?: React.CSSProperties["mixBlendMode"]; opacity?: number }> = ({ children, blur = 0, blend, opacity }) => (
  <AbsoluteFill style={{ filter: blur > 0.2 ? `blur(${blur}px)` : undefined, mixBlendMode: blend, opacity }}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ overflow: "visible" }}>
      {children}
    </svg>
  </AbsoluteFill>
);

let lid = 0;
export const LightShape: React.FC<{ l: Light; t: number }> = ({ l, t }) => {
  const id = React.useMemo(() => `lt${++lid}`, []);
  const flick = 1 + Math.sin(t * 7 + lid) * 0.03;
  if (l.kind === "glow")
    return (
      <g>
        <defs>
          <radialGradient id={id}>
            <stop offset="0" stopColor={l.color} stopOpacity={l.a * flick} />
            <stop offset="0.35" stopColor={l.color} stopOpacity={l.a * 0.45} />
            <stop offset="1" stopColor={l.color} stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={l.x} cy={l.y} r={l.r} fill={`url(#${id})`} />
      </g>
    );
  if (l.kind === "cone") {
    const a = (l.dir * Math.PI) / 180, sp = (l.spread * Math.PI) / 360;
    const p1 = [l.x + Math.cos(a - sp) * l.len, l.y + Math.sin(a - sp) * l.len];
    const p2 = [l.x + Math.cos(a + sp) * l.len, l.y + Math.sin(a + sp) * l.len];
    return (
      <g>
        <defs>
          <radialGradient id={id} cx={l.x} cy={l.y} r={l.len} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={l.color} stopOpacity={l.a * flick} />
            <stop offset="0.6" stopColor={l.color} stopOpacity={l.a * 0.35} />
            <stop offset="1" stopColor={l.color} stopOpacity={0} />
          </radialGradient>
        </defs>
        <polygon points={`${l.x - 10},${l.y} ${l.x + 10},${l.y} ${p2[0]},${p2[1]} ${p1[0]},${p1[1]}`} fill={`url(#${id})`} />
      </g>
    );
  }
  const [a0, a1, a2, a3] = l.pts;
  return (
    <g>
      <defs>
        <linearGradient id={id} x1={a0[0]} y1={a0[1]} x2={(a2[0] + a3[0]) / 2} y2={(a2[1] + a3[1]) / 2} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={l.color} stopOpacity={l.a * 1.2} />
          <stop offset="1" stopColor={l.color} stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <polygon points={[a0, a1, a2, a3].map((q) => q.join(",")).join(" ")} fill={`url(#${id})`} />
    </g>
  );
};

export const Scene: React.FC<{ shot: ResolvedShot; cast: Record<string, CharDef>; frame: number; fps: number }> = ({ shot, cast, frame, fps }) => {
  if (shot.actors.some((a) => a.grip)) throw new Error("moving-prop grip requires a loaded 3D location");
  const t = frame / fps;
  const seed = hashStr(shot.say + shot.index);
  const E = buildEnv(shot.bg, { time: shot.time, t, wallColor: shot.wall, seed });
  const dur = shot.duration;
  const actors = resolveActors(shot, E, frame, dur, fps);
  const cam = cameraFor(shot, E, actors, frame, dur);
  const dof = DOF[shot.framing];
  const st = stageOf(E);

  // ------------------------------------------------ world items
  const items: Placed[] = [];
  const allProps: Partial<PropSpec>[] = [...E.set.map((p) => ({ ...p, _set: true })), ...shot.props];
  const extraLights: Light[] = [];
  allProps.forEach((p, pi) => {
    const count = p.count ?? 1;
    for (let i = 0; i < count; i++) {
      const perRow = Math.min(count, 6);
      const row = Math.floor(i / perRow), col = i % perRow;
      const dx = count > 1 ? (col - (Math.min(count - row * perRow, perRow) - 1) / 2) * 0.13 : 0;
      const mv = propMoveAt(p.moves, t); // keyframed motion (E22 v4 blanket pull)
      const pp = { ...p, x: (p.x ?? 0.5) + dx * (p.scale ?? 1) + mv.dx, z: clamp((p.z ?? 0.45) - row * 0.06, 0, 1), y: (p.y ?? 0) + mv.dy, scale: (p.scale ?? 1) * mv.scaleMul, rotate: (p.rotate ?? 0) + mv.rot };
      const b = propBox(pp, E);
      let sMul = 1, yOff = 0, op = 1, xOff = 0;
      const ent = p.enter ?? "none";
      const delay = i * 2;
      if (ent === "pop") sMul = easeOutBack(clamp((frame - delay) / 10));
      else if (ent === "drop") { const q = clamp((frame - delay) / 12); yOff = -(1 - q * q) * 1000; }
      else if (ent === "fade") op = clamp((frame - delay) / 10);
      else if (ent === "left") xOff = -(1 - easeOut(clamp(frame / 14))) * 900;
      else if (ent === "right") xOff = (1 - easeOut(clamp(frame / 14))) * 900;
      if (p.float) yOff += Math.sin(t * 2.4 + i) * 14;
      const node = (
        <g key={`p${pi}-${i}`} opacity={op} transform={`translate(${b.x + xOff} ${b.y + yOff}) scale(${b.s * Math.max(0.001, sMul)}) rotate(${p.rotate ?? 0})`}>
          {drawProp(p.type as PropType, { color: p.color, label: p.label, t, seed: rand(pi * 13 + i), openAt: p.openAt, phase: p.phase })}
        </g>
      );
      items.push({ kind: "prop", z: pp.z, node });
      if (p.glow) extraLights.push({ kind: "glow", x: b.x + xOff, y: b.y + yOff - 110 * b.s, r: 380 * b.s, color: p.color ?? "#ffe28a", a: 0.65 + 0.15 * Math.sin(t * 5) });
    }
  });

  actors.forEach((s, i) => {
    const ch = cast[s.a.id];
    if (!ch) return;
    const lightSide = clamp(E.rim.side + (s.x < W / 2 ? 0.25 : -0.25), -1, 1);
    let held: React.ReactNode = null;
    if (s.holding) {
      const h = HELD[s.holding as PropType] ?? { s: 0.6, dy: 40 };
      held = <g transform={`scale(${h.s}) translate(${h.dx ?? 0} ${h.dy})`}>{drawProp(s.holding as PropType, { label: s.a.holdingLabel, t, seed: i })}</g>;
    }
    const talking = s.a.talking ?? shot.quote === s.a.id;
    const strikeTimes = shot.beatsResolved.filter((b) => b.sfx === "knock" && (b.actor ?? shot.actors[0]?.id) === s.a.id).map((b) => b.frame / FPS);
    const node = (
      <g key={`a${i}`} opacity={s.opacity} transform={`translate(${s.x} ${s.y}) scale(${s.s}) ${s.a.flip ? `rotate(${t * 400})` : ""}`}>
        <Character
          ch={ch} id={s.a.id} pose={s.pose} prevPose={s.prevPose} poseT={s.poseAge / 7}
          seated={s.seated} prevSeated={s.prevSeated} seatedDrop={s.seatedDrop}
          expression={s.expression} exprAge={s.exprAge} facing={s.facing} talking={talking}
          t={t} frame={frame} walking={s.walking} held={held} strikeTimes={strikeTimes}
          light={{ side: lightSide, color: E.rim.color, strength: E.rim.strength }}
        />
      </g>
    );
    items.push({ kind: "actor", z: s.a.z + 0.001, node });
  });
  items.sort((a, b) => a.z - b.z);
  // soft back-light behind the subject so characters pop off the background (like a rim/key light pass)
  {
    const fa = actors.find((a) => a.a.id === shot.focus) ?? actors[0];
    if (fa) extraLights.push({ kind: "glow", x: fa.x, y: fa.y - CHAR_H * fa.s * 0.75, r: 560 * fa.s, color: E.rim.color, a: 0.2 });
  }

  // focus point in screen space for fx
  const focusWorld = (() => {
    const fa = actors.find((a) => a.a.id === shot.focus) ?? actors[0];
    if (shot.focus?.startsWith("prop:")) {
      const pr = shot.props[parseInt(shot.focus.slice(5), 10) || 0];
      if (pr) { const b = propBox(pr, E); return { x: b.x, y: b.y - 120 * b.s, head: b.y - 200 * b.s }; }
    }
    if (fa) {
      const drop = fa.seated ? (fa.seatedDrop ?? 52) : 0;
      return { x: fa.x, y: fa.y - (210 - drop) * fa.s, head: fa.y - (345 - drop) * fa.s };
    }
    return { x: W / 2, y: H / 2, head: H / 2 - 300 };
  })();
  const toScreen = (x: number, y: number) => ({ x: (x - cam.cx) * cam.zoom + W / 2, y: (y - cam.cy) * cam.zoom + H / 2 });
  const fScreen = toScreen(focusWorld.x, focusWorld.y);
  const hScreen = toScreen(focusWorld.x, focusWorld.head);

  const T1 = layerTransform(cam, 1);
  const hasInsert = shot.insert && shot.insert.type !== "none";

  return (
    <AbsoluteFill>
    <AbsoluteFill style={{ backgroundColor: "#000", filter: gradeFilterFor(shot.grade, "2d") }}>
      {E.sky && <Layer blur={dof[0]}><g transform={layerTransform(cam, 0.15)}>{E.sky}</g></Layer>}
      {E.far && <Layer blur={dof[1]}><g transform={layerTransform(cam, 0.45)}>{E.far}</g></Layer>}
      <Layer blur={dof[2]}>
        <g transform={T1}>
          {E.wall}
          {E.floor}
        </g>
      </Layer>
      <Layer>
        <g transform={T1}>{items.map((it) => it.node)}</g>
      </Layer>
      {E.fore && <Layer><g transform={layerTransform(cam, 1.35)}>{E.fore}</g></Layer>}
      <Layer blend="screen">
        <g transform={T1}>
          {[...E.lights, ...extraLights].map((l, i) => <LightShape key={i} l={l} t={t} />)}
        </g>
      </Layer>
      {E.ambient.map((a, i) => (
        <AbsoluteFill key={i} style={{ backgroundColor: a.color, opacity: a.a, mixBlendMode: a.mode }} />
      ))}
      {shot.tint && <AbsoluteFill style={{ backgroundColor: shot.tint, opacity: 0.22, mixBlendMode: "soft-light" }} />}
      <Fx shot={shot} frame={frame} fps={fps} focus={fScreen} head={hScreen} zoom={cam.zoom} />
      {shot.letterbox && <Letterbox frame={frame} />}
    </AbsoluteFill>
      {hasInsert && <InsertGraphic insert={shot.insert!} frame={frame} fps={fps} />}
    </AbsoluteFill>
  );
};

export const GRADE_FILTERS: Record<string, string> = {
  default: "saturate(1.14) contrast(1.05)",
  cinematic: "saturate(1.18) contrast(1.11) brightness(0.99)",
  warm: "saturate(1.24) contrast(1.06) sepia(0.14) hue-rotate(-6deg)",
  cool: "saturate(1.10) contrast(1.07) hue-rotate(8deg) brightness(0.98)",
  noir: "grayscale(0.88) contrast(1.28) brightness(0.94)",
  neon: "saturate(1.42) contrast(1.15) brightness(1.02)",
  vintage: "sepia(0.28) saturate(0.94) contrast(1.08) brightness(0.97)",
  dream: "saturate(1.22) contrast(0.97) brightness(1.06)",
  golden_anime: "saturate(1.30) contrast(1.08) sepia(0.10) hue-rotate(-5deg) brightness(1.02)",
  teal_orange: "saturate(1.26) contrast(1.12) hue-rotate(-4deg) brightness(1.00)",
  horror_cold: "saturate(0.76) contrast(1.22) hue-rotate(14deg) brightness(0.92)",
  fantasy_glow: "saturate(1.36) contrast(1.07) hue-rotate(-6deg) brightness(1.05)",
};

export const gradeFilterFor = (grade?: string, mode: "2d" | "3d" = "3d"): string => {
  if (!grade || grade === "default") return mode === "2d" ? "saturate(1.14) contrast(1.06)" : GRADE_FILTERS.default;
  return GRADE_FILTERS[grade] ?? GRADE_FILTERS.default;
};

export const Letterbox: React.FC<{ frame: number; format?: "9:16" | "16:9" }> = ({ frame, format = "9:16" }) => {
  const maxBar = format === "16:9" ? 84 : 135;
  const h = Math.round(maxBar * easeOut(clamp(frame / 10)));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: h, backgroundColor: "#06060c" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: h, backgroundColor: "#06060c" }} />
    </AbsoluteFill>
  );
};

export const PostFX: React.FC<{ frame: number }> = ({ frame }) => (
  <>
    {/* subtle cinematic edge vignette (keeps top/center clean and open) */}
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 84% 72% at 50% 48%, rgba(0,0,0,0) 64%, rgba(6,4,14,0.22) 100%)", pointerEvents: "none" }} />
    {/* subtle warm highlight / cool shadow contrast lift */}
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(255,244,226,0.03), rgba(10,12,26,0.04))", mixBlendMode: "overlay", pointerEvents: "none" }} />
    {/* ultra-fine film texture (kept subtle at 0.025 so compression stays clean) */}
    <Img src={staticFile("grain.png")} style={{ display: "none" }} />
    <AbsoluteFill style={{
      opacity: 0.025, mixBlendMode: "overlay", pointerEvents: "none",
      backgroundImage: `url(${staticFile("grain.png")})`, backgroundRepeat: "repeat",
      backgroundPosition: `${-Math.floor(rand(frame * 1.3) * 512)}px ${-Math.floor(rand(frame * 2.7) * 512)}px`,
    }} />
  </>
);
