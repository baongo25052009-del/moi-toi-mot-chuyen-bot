// Modular 2.5D Custom FX Extension Registry (auto-evolvable by scripts/autopilot/graphics-coder.ts & evolution-agent.ts)
// Core Fx.tsx remains stable; newly evolved 2.5D FX renderers are registered here and verified by tsc + shield + npm test.
import React from "react";

export type CustomFxCtx = {
  age: number;
  fps: number;
  focus: { x: number; y: number };
  head: { x: number; y: number };
  sz: number;
  seed: number;
  W: number;
  H: number;
};

export type CustomFxRenderer = (ctx: CustomFxCtx) => React.ReactNode;

const detHash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

const clampVal = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

const easeOutCubic = (x: number): number => {
  const c = clampVal(x, 0, 1);
  return 1 - Math.pow(1 - c, 3);
};

export const CUSTOM_FX_REGISTRY: Record<string, CustomFxRenderer> = {
  // Example 2.5D anime/Ricks-Clips style speed-halo & aura ring (non-occluding, centered strictly outside head)
  luckyHalo: ({ age, fps, head, sz, W }) => {
    const t = age / fps;
    const x = Math.max(120, Math.min(W - 120, head.x));
    const y = Math.max(80, head.y - 160 * sz);
    const pulse = 0.85 + 0.15 * Math.sin(t * 9);
    return (
      <g opacity={0.9}>
        <ellipse
          cx={x}
          cy={y}
          rx={62 * sz * pulse}
          ry={18 * sz * pulse}
          fill="none"
          stroke="#fde047"
          strokeWidth={7 * sz}
        />
        <ellipse
          cx={x}
          cy={y}
          rx={62 * sz * pulse}
          ry={18 * sz * pulse}
          fill="none"
          stroke="#fffbeb"
          strokeWidth={2.5 * sz}
        />
      </g>
    );
  },
  // Auto-evolved 2.5D FX (2026-12-21)
  neonGlitchFrame: ({ age, fps, W, H, sz }) => {
    const t = age / fps;
    const glitchOffset = Math.sin(t * 25) * 6;
    const opacity = 0.75 + 0.25 * Math.sin(t * 12);
    return (
      <g opacity={opacity}>
        <rect
          x={40 + glitchOffset}
          y={40}
          width={W - 80}
          height={H - 80}
          fill="none"
          stroke="#00f0ff"
          strokeWidth={3 * sz}
          strokeDasharray="120 40 80 20"
        />
        <rect
          x={50}
          y={50 - glitchOffset}
          width={W - 100}
          height={H - 100}
          fill="none"
          stroke="#ff0055"
          strokeWidth={1.5 * sz}
          strokeDasharray="60 80 140 30"
        />
      </g>
    );
  },
  // Auto-evolved 2.5D FX (2026-12-23)
  violetAuraPulse: ({ age, fps, head, sz, W }) => {
    const t = age / fps;
    const x = Math.max(100, Math.min(W - 100, head.x));
    const y = Math.max(70, head.y - 140 * sz);
    const stretch = 1.0 + 0.15 * Math.sin(t * 6);
    const squash = 1.0 - 0.15 * Math.cos(t * 6);
    const opacity = 0.8 + 0.2 * Math.sin(t * 8);
    return (
      <g opacity={opacity}>
        <ellipse
          cx={x}
          cy={y}
          rx={70 * sz * stretch}
          ry={22 * sz * squash}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth={6 * sz}
        />
        <ellipse
          cx={x}
          cy={y}
          rx={55 * sz * squash}
          ry={16 * sz * stretch}
          fill="none"
          stroke="#c4b5fd"
          strokeWidth={2.5 * sz}
        />
      </g>
    );
  },
  // Auto-evolved 2.5D FX (2026-12-27)
  sweatBurstArc: ({ age, fps, head, sz, W }) => {
    const t = age / fps;
    const x = Math.max(80, Math.min(W - 80, head.x));
    const y = head.y - 120 * sz;
    const phase = (t * 4) % (Math.PI * 2);
    const arcX = x + Math.cos(phase) * 50 * sz;
    const arcY = y + Math.sin(phase) * 20 * sz;
    const opacity = 0.85 + 0.15 * Math.sin(t * 10);
    return (
      <g opacity={opacity}>
        <circle
          cx={arcX}
          cy={arcY}
          r={5 * sz}
          fill="#38bdf8"
        />
        <circle
          cx={x - Math.cos(phase) * 45 * sz}
          cy={arcY - 10 * sz}
          r={3.5 * sz}
          fill="#bae6fd"
        />
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #5: radial perimeter anime speed lines (100% open face window)
  kineticSpeedLines: ({ age, fps, focus, seed, W, H, sz }) => {
    const t = age / fps;
    const gradId = `v42-speed-grad-${Math.round(seed * 10)}`;
    const cx = clampVal(focus.x, W * 0.25, W * 0.75);
    const cy = clampVal(focus.y, H * 0.25, H * 0.75);
    const diag = Math.hypot(W, H) * 0.65;
    const innerBase = Math.min(W, H) * 0.34;
    const lines = 28;
    return (
      <g>
        <defs>
          <radialGradient id={gradId} cx={cx} cy={cy} r={diag} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="56%" stopColor="#fef9c3" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.92" />
          </radialGradient>
        </defs>
        {Array.from({ length: lines }).map((_, i) => {
          const baseAngle = (i / lines) * Math.PI * 2 + detHash(i + seed) * 0.18;
          const flutter = 0.04 * Math.sin(t * 18 + i * 2.1);
          const rIn = innerBase + ((i * 29 + Math.floor(t * 16) * 19) % 120) * sz;
          const rOut = diag + 60;
          const halfSpread = (0.008 + detHash(i + 71 + seed) * 0.016) * (0.8 + 0.3 * Math.sin(t * 22 + i));
          const x1 = cx + Math.cos(baseAngle + flutter) * rIn;
          const y1 = cy + Math.sin(baseAngle + flutter) * rIn;
          const x2 = cx + Math.cos(baseAngle - halfSpread) * rOut;
          const y2 = cy + Math.sin(baseAngle - halfSpread) * rOut;
          const x3 = cx + Math.cos(baseAngle + halfSpread) * rOut;
          const y3 = cy + Math.sin(baseAngle + halfSpread) * rOut;
          return (
            <polygon
              key={i}
              points={`${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)}`}
              fill={i % 4 === 0 ? "#fde047" : `url(#${gradId})`}
              opacity={0.38 + 0.42 * detHash(i * 3 + Math.floor(t * 12) + seed)}
            />
          );
        })}
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #6: rotating golden god-ray sunburst halo behind hero (non-occluding)
  goldenSunburst: ({ age, fps, focus, seed, W, H, sz }) => {
    const t = age / fps;
    const gradId = `v42-sunburst-grad-${Math.round(seed * 10)}`;
    const cx = clampVal(focus.x, W * 0.2, W * 0.8);
    const cy = clampVal(focus.y - 40 * sz, H * 0.16, H * 0.7);
    const outerR = Math.min(W, H) * 0.62;
    const innerR = Math.min(W, H) * 0.24;
    const spin = t * 0.42;
    const rays = 14;
    const pulse = 0.92 + 0.08 * Math.sin(t * 4.5);
    return (
      <g opacity={0.44 * pulse}>
        <defs>
          <radialGradient id={gradId} cx={cx} cy={cy} r={outerR} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff7d6" stopOpacity="0" />
            <stop offset="40%" stopColor="#fde047" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        {Array.from({ length: rays }).map((_, i) => {
          const a0 = spin + (i / rays) * Math.PI * 2;
          const a1 = a0 + (Math.PI / rays) * 0.72;
          const x1 = cx + Math.cos(a0) * innerR;
          const y1 = cy + Math.sin(a0) * innerR;
          const x2 = cx + Math.cos(a0) * outerR * pulse;
          const y2 = cy + Math.sin(a0) * outerR * pulse;
          const x3 = cx + Math.cos(a1) * outerR * pulse;
          const y3 = cy + Math.sin(a1) * outerR * pulse;
          const x4 = cx + Math.cos(a1) * innerR;
          const y4 = cy + Math.sin(a1) * innerR;
          return (
            <polygon
              key={i}
              points={`${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)} ${x4.toFixed(1)},${y4.toFixed(1)}`}
              fill={`url(#${gradId})`}
            />
          );
        })}
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #7: double-ring impact shockwave with outer arc ticks (hollow center!)
  shockwaveBurst: ({ age, fps, focus, sz, W, H }) => {
    const t = age / fps;
    const p = easeOutCubic(clampVal(t / 0.65, 0, 1));
    const p2 = easeOutCubic(clampVal((t - 0.08) / 0.72, 0, 1));
    const cx = clampVal(focus.x, W * 0.18, W * 0.82);
    const cy = clampVal(focus.y, H * 0.22, H * 0.78);
    const r1 = (110 + p * 410) * sz;
    const r2 = (90 + p2 * 330) * sz;
    const fade1 = clampVal(1 - t / 0.78, 0, 1);
    const fade2 = clampVal(1 - Math.max(0, t - 0.08) / 0.8, 0, 1);
    return (
      <g>
        <circle cx={cx} cy={cy} r={r1} fill="none" stroke="#fff7ed" strokeWidth={Math.max(1.5, 16 * (1 - p) * sz)} opacity={fade1 * 0.88} />
        <circle cx={cx} cy={cy} r={r2} fill="none" stroke="#fb923c" strokeWidth={Math.max(1, 9 * (1 - p2) * sz)} opacity={fade2 * 0.72} strokeDasharray="38 22" />
        {Array.from({ length: 12 }).map((_, i) => {
          const ang = (i / 12) * Math.PI * 2 + 0.13;
          const d0 = r1 * 0.92;
          const d1 = r1 * 1.12 + 18 * sz;
          return (
            <line
              key={i}
              x1={cx + Math.cos(ang) * d0}
              y1={cy + Math.sin(ang) * d0}
              x2={cx + Math.cos(ang) * d1}
              y2={cy + Math.sin(ang) * d1}
              stroke="#fef08a"
              strokeWidth={Math.max(1, 5 * (1 - p) * sz)}
              strokeLinecap="round"
              opacity={fade1 * 0.85}
            />
          );
        })}
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #8: warm anamorphic corner light-leak bloom (edge-only, zero face haze)
  cinemaLightLeak: ({ age, fps, seed, W, H }) => {
    const t = age / fps;
    const gWarm = `v42-leak-warm-${Math.round(seed * 10)}`;
    const gCool = `v42-leak-cool-${Math.round(seed * 10)}`;
    const driftX = Math.sin(t * 0.9 + seed) * W * 0.08;
    const driftY = Math.cos(t * 0.7 + seed) * H * 0.05;
    const breathe = 0.34 + 0.14 * Math.sin(t * 1.9);
    return (
      <g>
        <defs>
          <radialGradient id={gWarm} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffedd5" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#fb923c" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={gCool} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx={W * 0.06 + driftX} cy={H * 0.12 + driftY} rx={W * 0.42} ry={H * 0.24} fill={`url(#${gWarm})`} opacity={breathe} />
        <ellipse cx={W * 0.94 - driftX * 0.8} cy={H * 0.86 - driftY} rx={W * 0.44} ry={H * 0.25} fill={`url(#${gCool})`} opacity={breathe * 0.85} />
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #9: depth-layered bokeh floating dust motes (pushes away from face center)
  floatingDustMotes: ({ age, fps, seed, W, H, sz }) => {
    const t = age / fps;
    const count = 26;
    return (
      <g>
        {Array.from({ length: count }).map((_, i) => {
          const depth = 0.45 + detHash(i * 5 + seed) * 0.9;
          const rawX = (detHash(i + 11 + seed) * W + Math.sin(t * 0.55 * depth + i * 1.7) * 58 + t * 14 * depth) % W;
          const rawY = (detHash(i + 37 + seed) * H - t * 24 * depth + H * 4) % H;
          // Push motes softly toward left/right edges inside mid-band so protagonist face stays crisp
          const inFaceBand = rawY > H * 0.30 && rawY < H * 0.62 && rawX > W * 0.28 && rawX < W * 0.72;
          const x = inFaceBand ? (rawX < W * 0.5 ? rawX * 0.52 : W - (W - rawX) * 0.52) : rawX;
          const r = (2.8 + detHash(i + 93 + seed) * 7.5) * depth * sz;
          const tw = 0.24 + 0.48 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + i * 2.9), 2);
          return (
            <g key={i} opacity={tw}>
              <circle cx={x} cy={rawY} r={r * 1.8} fill="#fef3c7" opacity={0.22} />
              <circle cx={x} cy={rawY} r={r} fill={i % 3 === 0 ? "#fde68a" : "#fffbeb"} />
            </g>
          );
        })}
      </g>
    );
  },
  // v42 Cinema Multi-Layer FX #10: rising forge/campfire ember sparks with tapered motion tails
  emberSparksRise: ({ age, fps, seed, W, H, sz }) => {
    const t = age / fps;
    const count = 24;
    return (
      <g>
        {Array.from({ length: count }).map((_, i) => {
          const cycle = (t * (0.36 + detHash(i + 17 + seed) * 0.35) + detHash(i + 5 + seed)) % 1;
          const side = i % 2 === 0 ? 0.08 + detHash(i + 23 + seed) * 0.22 : 0.70 + detHash(i + 29 + seed) * 0.22;
          const sway = Math.sin(cycle * Math.PI * 3 + i * 1.3) * 34 * sz;
          const x = side * W + sway;
          const y = H * (0.98 - cycle * 0.92);
          const dx = Math.cos(cycle * Math.PI * 3 + i * 1.3) * 14 * sz;
          const dy = 26 * sz;
          const op = Math.sin(cycle * Math.PI) * 0.92;
          const col = i % 3 === 0 ? "#fef08a" : i % 3 === 1 ? "#fb923c" : "#f97316";
          return (
            <g key={i} opacity={op}>
              <line x1={x} y1={y} x2={x - dx} y2={y + dy} stroke={col} strokeWidth={(2.2 + (1 - cycle) * 2.5) * sz} strokeLinecap="round" opacity={0.55} />
              <circle cx={x} cy={y} r={(2.5 + (1 - cycle) * 3.0) * sz} fill="#fff7ed" />
            </g>
          );
        })}
      </g>
    );
  },
  // Auto-evolved v42 FX (2026-12-28)
  streetlampVolumetricGlow: ({ age, fps, focus, head, sz, seed, W, H }) => {
    const p = Math.min(1, Math.max(0, age / (fps * 2.5)));
    const progress = easeOutCubic(p);
    const h1 = detHash(seed + 1);
    const h2 = detHash(seed + 2);
    
    // Tâm đèn đường chuẩn hóa bám sát cấu trúc streetlamp_pro.glb Bulb [0, 5.0, 0.46]
    const cx = W / 2 + (h1 - 0.5) * 40;
    const cy = H * 0.28 + (h2 - 0.5) * 20;
    
    const maxRadius = clampVal(sz * 180, 120, 450);
    const currentOpacity = clampVal(1 - progress * 0.2, 0.2, 1.0);
    
    return (
      <g opacity={currentOpacity}>
        <defs>
          <radialGradient id={`lampGlow_${seed}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fffcd1" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#ffdd75" stopOpacity="0.6" />
            <stop offset="70%" stopColor="#ff9e3b" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#ff5210" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`coneGrad_${seed}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffecb6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ff9e3b" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Volumetric Light Cone tránh che vùng mặt trung tâm thấp hơn */}
        <polygon 
          points={`${cx},${cy} ${cx - maxRadius * 0.7},${cy + maxRadius * 2.2} ${cx + maxRadius * 0.7},${cy + maxRadius * 2.2}`}
          fill={`url(#coneGrad_${seed})`}
          style={{ mixBlendMode: "screen" }}
        />
        {/* Core Bulb Radial Glow */}
        <circle
          cx={cx}
          cy={cy}
          r={maxRadius * 0.5}
          fill={`url(#lampGlow_${seed})`}
          style={{ mixBlendMode: "screen" }}
        />
        {/* Clean Outer Halo Ring */}
        <circle
          cx={cx}
          cy={cy}
          r={maxRadius * 0.22}
          fill="none"
          stroke="#ffffff"
          strokeWidth={2}
          opacity={0.8 * (1 - progress)}
          transform={`scale(${1 + progress * 0.5})`}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />
      </g>
    );
  },
};

export const CUSTOM_FX_BLEND: Record<string, React.CSSProperties["mixBlendMode"]> = {
  luckyHalo: "screen",
  violetAuraPulse: "screen",
  goldenSunburst: "screen",
  shockwaveBurst: "screen",
  cinemaLightLeak: "screen",
  floatingDustMotes: "screen",
  emberSparksRise: "screen",
  streetlampVolumetricGlow: "screen",
};
