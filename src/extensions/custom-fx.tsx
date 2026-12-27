// Modular 2.5D Custom FX Extension Registry (auto-evolvable by scripts/autopilot/evolution-agent.ts)
// Core Fx.tsx remains stable; newly evolved 2.5D FX renderers can be registered here and verified by tsc + npm test.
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
};
