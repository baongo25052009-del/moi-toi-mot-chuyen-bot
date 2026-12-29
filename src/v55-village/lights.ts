// Light presets per time of day. The sun is CAMERA-RELATIVE and frozen per shot (world.ts update()):
// az = degrees from the shot camera's forward axis (0 = sun straight ahead = backlight, +90 = screen right,
// 180 = behind camera), el = elevation. lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Field names follow lighting.md 9.1 exactly (the CHAR and POST agents read them); values are tuned on renders.
type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cast.ts)
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string; // depth.md 6.5
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;         // three lights (unpatched mats only)
  bias: number; normalBias: number;
};
export const LIGHTS: Record<"day" | "golden", LightPreset> = {
  day: {
    // Warm raking front-3/4 late-afternoon harvest sun (nắng xiên ấm chiếu vào ruộng lúa & mặt trước, bóng ngả tím chéo lên sân!)
    az: 122, el: 28,
    lit: [1.34, 1.22, 1.04], shade: [0.44, 0.36, 0.58], lift: [0.05, 0.03, 0.10], lambert: 0.12, sideK: 0.88, term: 0.06,
    charTint: [1.0, 0.94, 0.88], charShade: 0.86, charGrad: 0.08, bodyGrad: 0.18, sideTint: [0.90, 0.86, 0.96],
    blob: [0.56, 0.46, 0.72], actorShadow: false,
    top: "#7fa9d6", hor: "#ffd9a0", skyCurve: [0.0, 0.45, 0.75], fog: "#f3d8b4", fogNear: 34, fogFar: 165, sunDisc: "#ffe6b8",
    sunCol: "#ffdfa8", sunI: 2.8, sky: "#f3dec4", ground: "#8f6f76", hemiI: 0.52,
    bias: -0.00025, normalBias: 0.015,
  },
  golden: {
    az: 6, el: 7,
    lit: [1.5, 0.68, 0.24], shade: [0.15, 0.15, 0.3], lift: [0.04, 0.06, 0.17], lambert: 0.35, sideK: 0.82, term: 0.07,
    charTint: [1.0, 0.78, 0.56], charShade: 0.88, charGrad: 0.1, bodyGrad: 0.25, sideTint: [0.85, 0.80, 0.95],
    blob: [0.75, 0.74, 0.9], actorShadow: true,
    top: "#6a4f8c", hor: "#ffd08a", skyCurve: [0.05, 0.6, 1.0], fog: "#efb489", fogNear: 50, fogFar: 380, sunDisc: "#ffcf9e",
    sunCol: "#ffab5e", sunI: 5.5, sky: "#d8b0b8", ground: "#8a6a60", hemiI: 0.5,
    bias: -0.0006, normalBias: 0.03,
  },
};

/** world-only look per light (sky stops by elevation in degrees, river colours, cloud palette). All colours are
 *  ON-SCREEN targets under the current PBR-Neutral tone map; world.ts pre-inverts the tone map (shade.ts untone). */
export type WorldLook = {
  sky: { c: string[]; e: number[] };                         // 5 stops: c[i] at elevation e[i] (deg), smoothstep between
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;                                                 // shade.ts uBounce: albedo x bounce on shaded faces turned to the lens
  sat: number;                                                // shade.ts uSat: world albedo saturation (1 = as painted)
  cloud: { lit: string; mid: string; shade: string };
};
export const LOOK: Record<"day" | "golden", WorldLook> = {
  day: {
    // Late-afternoon harvest sky tuned for 9:16 portrait FOV (18-21° top elevation): #FFD9A0 horizon smoothly to #7FA9D6 sky!
    sky: { c: ["#ffd9a0", "#f6d7ac", "#c8d6e4", "#9bbce0", "#7fa9d6"], e: [0, 3.5, 8.5, 14, 21] },
    water: { near: "#2e9ea6", mid: "#247e94", far: "#3e7d99", crest: "#a5e1e4", trough: "#1c5e74", glint: "#fff0cf", shade: [0.46, 0.44, 0.68] },
    cloud: { lit: "#fff5e2", mid: "#f0ddc2", shade: "#cfc0d4" },
    bounce: [0.03, 0.015, 0.0],
    sat: 0.92,
  },
  golden: {
    // sunset, not dusk: #ffd08a horizon, peach/orange through ~10 deg, warm rose at 20, muted warm mauve only near the top
    // (the golden grade adds ~+11/255 blue to shadows/mids, so these lean warm)
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.1,
  },
};
