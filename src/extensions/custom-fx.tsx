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
};
