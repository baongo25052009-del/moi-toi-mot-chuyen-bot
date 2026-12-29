// Masterpiece v8 Cinematic Lighting Presets for every mood & time of day.
// lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Every preset pairs directional sun/moon key light, cool/warm shadow hue shift,
// Fresnel rim highlights, wet-surface specular reflections, and volumetric atmospheric
// aerial perspective haze so foreground, midground, and horizon pop with cinema depth.
import type { LocationData } from "./schema";
import { CUSTOM_MOODS, type CustomMoodPreset } from "../extensions/custom-moods";

type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  rimCol: C3; rimStr: number;                                                        // stylized Fresnel world rim light
  atmoCol: C3; atmoSunCol: C3; atmoNear: number; atmoFar: number; atmoStr: number;   // volumetric aerial perspective haze
  wet: number; specBoost: number;                                                    // rain/night wetness & specular gleam
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cardshade.ts)
  charRimCol: C3; charRimStr: number;                                                // crisp character edge rim light
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string;
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;
  bias: number; normalBias: number;
};
export type BuiltinLightName =
  | "day"
  | "golden"
  | "night"
  | "dawn"
  | "cyberpunk"
  | "overcast"
  | "dramatic"
  | "sunset_crimson"
  | "emerald_mystic"
  | "horror_moon"
  | "noir_detective"
  | "fantasy_aurora"
  | "diorama_warm";
export type LightName = BuiltinLightName | (string & {});

export const LIGHTS: Record<string, LightPreset> = {
  day: {
    // v55 Warm late-afternoon cinema daylight: #7FA9D6 -> #FFD9A0 sky, warm oblique sun + velvety purple-tinted cel shadows!
    az: 64, el: 34,
    lit: [1.50, 1.38, 1.16], shade: [0.46, 0.44, 0.62], lift: [0.036, 0.030, 0.072], lambert: 0.36, sideK: 0.87, term: 0.19,
    rimCol: [1.0, 0.93, 0.78], rimStr: 0.36,
    atmoCol: [0.76, 0.80, 0.90], atmoSunCol: [1.0, 0.91, 0.72], atmoNear: 28, atmoFar: 168, atmoStr: 0.28,
    wet: 0.05, specBoost: 0.94,
    charTint: [1.0, 0.985, 0.955], charShade: 0.93, charGrad: 0.06, bodyGrad: 0.12, sideTint: [0.91, 0.90, 0.99],
    charRimCol: [1.0, 0.92, 0.74], charRimStr: 0.32,
    blob: [0.46, 0.42, 0.58], actorShadow: true,
    top: "#7fa9d6", hor: "#ffd9a0", skyCurve: [0.02, 0.48, 0.78], fog: "#eed9be", fogNear: 32, fogFar: 245, sunDisc: "#fff4d2",
    sunCol: "#ffdfa8", sunI: 3.25, sky: "#e6eef8", ground: "#98757a", hemiI: 0.58,
    bias: -0.0003, normalBias: 0.018,
  },
  golden: {
    // v56 Warm luminous late-afternoon golden sun (#769ED2 -> #FFD89B sky, warm honey key + clean violet-slate shadows — ZERO murky dark purple wash!)
    az: 42, el: 24,
    lit: [1.52, 1.30, 0.98], shade: [0.45, 0.42, 0.60], lift: [0.042, 0.032, 0.074], lambert: 0.30, sideK: 0.86, term: 0.14,
    rimCol: [1.0, 0.88, 0.62], rimStr: 0.38,
    atmoCol: [0.84, 0.79, 0.86], atmoSunCol: [1.0, 0.90, 0.68], atmoNear: 26, atmoFar: 158, atmoStr: 0.26,
    wet: 0.05, specBoost: 0.82,
    charTint: [1.0, 0.97, 0.92], charShade: 0.92, charGrad: 0.06, bodyGrad: 0.13, sideTint: [0.90, 0.88, 0.97],
    charRimCol: [1.0, 0.88, 0.60], charRimStr: 0.34,
    blob: [0.46, 0.42, 0.60], actorShadow: true,
    top: "#769ed2", hor: "#ffd89b", skyCurve: [0.02, 0.48, 0.78], fog: "#f0d6b2", fogNear: 34, fogFar: 240, sunDisc: "#ffebc2",
    sunCol: "#ffd896", sunI: 3.4, sky: "#e6edf7", ground: "#987478", hemiI: 0.56,
    bias: -0.0004, normalBias: 0.02,
  },
  night: {
    // Cinematic indigo moonlight + rain-kissed gleaming streets + warm amber streetlamp contrast
    az: 27, el: 16,
    lit: [0.66, 0.80, 1.12], shade: [0.19, 0.24, 0.42], lift: [0.022, 0.034, 0.068], lambert: 0.38, sideK: 0.82, term: 0.24,
    rimCol: [0.56, 0.80, 1.0], rimStr: 0.46,
    atmoCol: [0.10, 0.16, 0.34], atmoSunCol: [0.36, 0.54, 0.88], atmoNear: 12, atmoFar: 82, atmoStr: 0.54,
    wet: 0.58, specBoost: 1.35,
    charTint: [0.80, 0.84, 0.94], charShade: 0.72, charGrad: 0.07, bodyGrad: 0.19, sideTint: [0.60, 0.70, 0.92],
    charRimCol: [1.0, 0.86, 0.58], charRimStr: 0.56,
    blob: [0.40, 0.44, 0.60], actorShadow: true,
    top: "#060c24", hor: "#1b2e5e", skyCurve: [0.0, 0.5, 0.6], fog: "#0f1a38", fogNear: 18, fogFar: 92, sunDisc: "#e8f2ff",
    sunCol: "#b8d4ff", sunI: 2.0, sky: "#16224a", ground: "#2a3040", hemiI: 0.5,
    bias: -0.0006, normalBias: 0.03,
  },
  dawn: {
    // Magical rose-peach morning mist + soft lavender shadow depth + dreamy pastel horizon glow
    az: 18, el: 14,
    lit: [1.44, 1.16, 1.06], shade: [0.34, 0.33, 0.54], lift: [0.06, 0.056, 0.12], lambert: 0.34, sideK: 0.85, term: 0.20,
    rimCol: [1.0, 0.82, 0.76], rimStr: 0.46,
    atmoCol: [0.88, 0.70, 0.82], atmoSunCol: [1.0, 0.86, 0.76], atmoNear: 16, atmoFar: 125, atmoStr: 0.48,
    wet: 0.26, specBoost: 1.12,
    charTint: [1.0, 0.95, 0.94], charShade: 0.90, charGrad: 0.07, bodyGrad: 0.15, sideTint: [0.88, 0.86, 0.98],
    charRimCol: [1.0, 0.84, 0.76], charRimStr: 0.40,
    blob: [0.62, 0.58, 0.74], actorShadow: false,
    top: "#465da6", hor: "#ffc4b8", skyCurve: [0.04, 0.55, 0.9], fog: "#e8b8c8", fogNear: 30, fogFar: 220, sunDisc: "#ffe6d6",
    sunCol: "#ffd0bc", sunI: 3.3, sky: "#e0c8e8", ground: "#8e7d92", hemiI: 0.55,
    bias: -0.0004, normalBias: 0.02,
  },
  cyberpunk: {
    // v29 Balanced cinema night-tech: crisp electric cyan key + warm amber rim + deep indigo shadows (ZERO radioactive purple/magenta wash!)
    az: 35, el: 24,
    lit: [0.84, 1.06, 1.24], shade: [0.18, 0.22, 0.36], lift: [0.026, 0.032, 0.062], lambert: 0.40, sideK: 0.82, term: 0.20,
    rimCol: [1.0, 0.78, 0.36], rimStr: 0.56,
    atmoCol: [0.12, 0.18, 0.32], atmoSunCol: [0.38, 0.84, 1.0], atmoNear: 13, atmoFar: 86, atmoStr: 0.46,
    wet: 0.72, specBoost: 1.45,
    charTint: [0.98, 0.98, 1.0], charShade: 0.88, charGrad: 0.06, bodyGrad: 0.15, sideTint: [0.82, 0.88, 0.98],
    charRimCol: [0.45, 0.94, 1.0], charRimStr: 0.48,
    blob: [0.38, 0.42, 0.58], actorShadow: true,
    top: "#081228", hor: "#1b3658", skyCurve: [0.0, 0.5, 0.7], fog: "#122440", fogNear: 20, fogFar: 96, sunDisc: "#d2f0ff",
    sunCol: "#9ae8ff", sunI: 2.5, sky: "#182c50", ground: "#182030", hemiI: 0.52,
    bias: -0.0005, normalBias: 0.025,
  },
  overcast: {
    // Moody rain-drenched drama: soft silver-slate sky + glossy wet pavements + rich velvety colors
    az: 50, el: 58,
    lit: [1.08, 1.15, 1.24], shade: [0.42, 0.48, 0.60], lift: [0.052, 0.064, 0.098], lambert: 0.44, sideK: 0.88, term: 0.32,
    rimCol: [0.84, 0.92, 1.0], rimStr: 0.36,
    atmoCol: [0.54, 0.62, 0.74], atmoSunCol: [0.82, 0.88, 0.96], atmoNear: 14, atmoFar: 110, atmoStr: 0.50,
    wet: 0.72, specBoost: 1.25,
    charTint: [0.96, 0.97, 0.99], charShade: 0.90, charGrad: 0.05, bodyGrad: 0.13, sideTint: [0.86, 0.90, 0.96],
    charRimCol: [0.88, 0.95, 1.0], charRimStr: 0.32,
    blob: [0.56, 0.58, 0.66], actorShadow: false,
    top: "#4e5e78", hor: "#9aa8be", skyCurve: [0.0, 0.45, 0.7], fog: "#8a99b0", fogNear: 20, fogFar: 145, sunDisc: "#d8e2ee",
    sunCol: "#d8e4f2", sunI: 1.9, sky: "#94a4b8", ground: "#68707c", hemiI: 0.65,
    bias: -0.0003, normalBias: 0.02,
  },
  dramatic: {
    // High-contrast cinema thriller: razor-sharp warm ivory key vs deep theatrical ink-blue shadow pools
    az: 62, el: 34,
    lit: [1.58, 1.38, 1.12], shade: [0.16, 0.19, 0.33], lift: [0.018, 0.024, 0.056], lambert: 0.30, sideK: 0.76, term: 0.13,
    rimCol: [1.0, 0.88, 0.60], rimStr: 0.56,
    atmoCol: [0.14, 0.18, 0.32], atmoSunCol: [1.0, 0.82, 0.52], atmoNear: 14, atmoFar: 98, atmoStr: 0.48,
    wet: 0.42, specBoost: 1.4,
    charTint: [0.99, 0.96, 0.92], charShade: 0.83, charGrad: 0.08, bodyGrad: 0.19, sideTint: [0.76, 0.79, 0.92],
    charRimCol: [1.0, 0.88, 0.58], charRimStr: 0.46,
    blob: [0.42, 0.42, 0.56], actorShadow: true,
    top: "#0e142a", hor: "#343e5e", skyCurve: [0.0, 0.5, 0.7], fog: "#1b223c", fogNear: 20, fogFar: 120, sunDisc: "#ffe6b8",
    sunCol: "#ffe0b0", sunI: 3.5, sky: "#283048", ground: "#222430", hemiI: 0.4,
    bias: -0.0005, normalBias: 0.025,
  },
  sunset_crimson: {
    // Iconic Anime "Your Name" Twilight / Kataware-doki: glowing crimson-gold sky vs velvet plum shadows
    az: 12, el: 8,
    lit: [1.62, 0.86, 0.58], shade: [0.26, 0.18, 0.42], lift: [0.068, 0.036, 0.125], lambert: 0.33, sideK: 0.80, term: 0.14,
    rimCol: [1.0, 0.56, 0.42], rimStr: 0.62,
    atmoCol: [0.84, 0.40, 0.52], atmoSunCol: [1.0, 0.72, 0.40], atmoNear: 13, atmoFar: 108, atmoStr: 0.56,
    wet: 0.30, specBoost: 1.35,
    charTint: [1.0, 0.90, 0.84], charShade: 0.87, charGrad: 0.08, bodyGrad: 0.18, sideTint: [0.84, 0.76, 0.96],
    charRimCol: [1.0, 0.64, 0.46], charRimStr: 0.52,
    blob: [0.64, 0.54, 0.82], actorShadow: true,
    top: "#2f225c", hor: "#ff7e66", skyCurve: [0.04, 0.55, 1.0], fog: "#d86e74", fogNear: 30, fogFar: 220, sunDisc: "#ffba78",
    sunCol: "#ff8c58", sunI: 5.2, sky: "#b87092", ground: "#6c485c", hemiI: 0.5,
    bias: -0.0005, normalBias: 0.025,
  },
  emerald_mystic: {
    // Studio Ghibli enchanted twilight forest / ancient bamboo temple: jade-teal mist + warm golden lantern glow
    az: 40, el: 24,
    lit: [0.96, 1.24, 1.06], shade: [0.16, 0.30, 0.36], lift: [0.024, 0.062, 0.072], lambert: 0.36, sideK: 0.84, term: 0.22,
    rimCol: [0.76, 1.0, 0.78], rimStr: 0.50,
    atmoCol: [0.18, 0.44, 0.44], atmoSunCol: [0.88, 0.96, 0.66], atmoNear: 11, atmoFar: 86, atmoStr: 0.56,
    wet: 0.44, specBoost: 1.2,
    charTint: [0.94, 0.99, 0.95], charShade: 0.88, charGrad: 0.07, bodyGrad: 0.16, sideTint: [0.78, 0.92, 0.90],
    charRimCol: [0.82, 1.0, 0.74], charRimStr: 0.44,
    blob: [0.44, 0.56, 0.56], actorShadow: false,
    top: "#0e2834", hor: "#3e7e78", skyCurve: [0.0, 0.5, 0.8], fog: "#2a5e5c", fogNear: 18, fogFar: 98, sunDisc: "#e8ffca",
    sunCol: "#d4f8c4", sunI: 2.5, sky: "#326664", ground: "#243a34", hemiI: 0.55,
    bias: -0.0005, normalBias: 0.025,
  },
  // ==================== v10 Multi-Genre Lighting Presets (+3 -> 12 total!) ====================
  horror_moon: {
    // Spine-tingling haunted moonlight: pale icy cyan-green key vs dense ink-teal fog & ghostly silver rim
    az: 22, el: 18,
    lit: [0.58, 0.84, 0.92], shade: [0.10, 0.18, 0.26], lift: [0.012, 0.028, 0.044], lambert: 0.34, sideK: 0.78, term: 0.16,
    rimCol: [0.52, 0.94, 0.88], rimStr: 0.58,
    atmoCol: [0.08, 0.18, 0.24], atmoSunCol: [0.44, 0.78, 0.82], atmoNear: 7, atmoFar: 54, atmoStr: 0.66,
    wet: 0.74, specBoost: 1.45,
    charTint: [0.74, 0.86, 0.92], charShade: 0.66, charGrad: 0.08, bodyGrad: 0.21, sideTint: [0.52, 0.70, 0.78],
    charRimCol: [0.56, 0.98, 0.92], charRimStr: 0.68,
    blob: [0.28, 0.38, 0.44], actorShadow: true,
    top: "#040d14", hor: "#16343e", skyCurve: [0.0, 0.5, 0.65], fog: "#0e222a", fogNear: 10, fogFar: 64, sunDisc: "#d6fff6",
    sunCol: "#9ce8e0", sunI: 2.2, sky: "#102832", ground: "#121e22", hemiI: 0.42,
    bias: -0.0005, normalBias: 0.025,
  },
  noir_detective: {
    // Classic neo-noir mystery: razor warm amber desk-lamp key vs charcoal slate shadows & moody rain haze
    az: 54, el: 28,
    lit: [1.34, 1.12, 0.82], shade: [0.14, 0.16, 0.22], lift: [0.016, 0.020, 0.032], lambert: 0.28, sideK: 0.74, term: 0.12,
    rimCol: [1.0, 0.80, 0.46], rimStr: 0.54,
    atmoCol: [0.12, 0.14, 0.20], atmoSunCol: [0.88, 0.70, 0.42], atmoNear: 12, atmoFar: 76, atmoStr: 0.50,
    wet: 0.68, specBoost: 1.5,
    charTint: [0.97, 0.94, 0.89], charShade: 0.78, charGrad: 0.09, bodyGrad: 0.21, sideTint: [0.74, 0.76, 0.84],
    charRimCol: [1.0, 0.82, 0.48], charRimStr: 0.48,
    blob: [0.34, 0.34, 0.40], actorShadow: true,
    top: "#080a10", hor: "#222634", skyCurve: [0.0, 0.48, 0.7], fog: "#161a24", fogNear: 14, fogFar: 82, sunDisc: "#ffdf9e",
    sunCol: "#ffd088", sunI: 3.0, sky: "#1c202c", ground: "#181a20", hemiI: 0.38,
    bias: -0.0005, normalBias: 0.025,
  },
  fantasy_aurora: {
    // Ethereal fantasy portal & aurora realm: iridescent violet-aqua luminescence + radiant starlight rims
    az: 32, el: 26,
    lit: [0.98, 1.16, 1.48], shade: [0.22, 0.18, 0.48], lift: [0.052, 0.038, 0.115], lambert: 0.36, sideK: 0.84, term: 0.20,
    rimCol: [0.58, 1.0, 0.90], rimStr: 0.66,
    atmoCol: [0.24, 0.18, 0.52], atmoSunCol: [0.48, 0.96, 0.88], atmoNear: 12, atmoFar: 94, atmoStr: 0.56,
    wet: 0.52, specBoost: 1.55,
    charTint: [0.96, 0.96, 1.0], charShade: 0.88, charGrad: 0.07, bodyGrad: 0.16, sideTint: [0.84, 0.84, 1.0],
    charRimCol: [0.56, 1.0, 0.92], charRimStr: 0.56,
    blob: [0.46, 0.42, 0.76], actorShadow: false,
    top: "#100c36", hor: "#32788a", skyCurve: [0.02, 0.52, 0.88], fog: "#263668", fogNear: 18, fogFar: 108, sunDisc: "#d2fff8",
    sunCol: "#a8ecff", sunI: 2.8, sky: "#2e3272", ground: "#221e44", hemiI: 0.58,
    bias: -0.0005, normalBias: 0.025,
  },
  diorama_warm: {
    // v55 Warm late-afternoon harvest diorama: #7FA9D6 -> #FFD9A0 sky, oblique honey sun + purple-tinted cel shadows!
    az: 56, el: 30,
    lit: [1.54, 1.36, 1.10], shade: [0.44, 0.41, 0.60], lift: [0.042, 0.032, 0.078], lambert: 0.38, sideK: 0.86, term: 0.18,
    rimCol: [1.0, 0.88, 0.64], rimStr: 0.40,
    atmoCol: [0.80, 0.80, 0.88], atmoSunCol: [1.0, 0.90, 0.70], atmoNear: 24, atmoFar: 152, atmoStr: 0.28,
    wet: 0.04, specBoost: 0.86,
    charTint: [1.0, 0.98, 0.945], charShade: 0.92, charGrad: 0.06, bodyGrad: 0.13, sideTint: [0.90, 0.89, 0.98],
    charRimCol: [1.0, 0.88, 0.64], charRimStr: 0.36,
    blob: [0.44, 0.40, 0.56], actorShadow: true,
    top: "#7fa9d6", hor: "#ffd9a0", skyCurve: [0.02, 0.46, 0.76], fog: "#efd6b4", fogNear: 28, fogFar: 220, sunDisc: "#fff2cc",
    sunCol: "#ffdfa8", sunI: 3.25, sky: "#e6eef8", ground: "#947078", hemiI: 0.56,
    bias: -0.0003, normalBias: 0.02,
  },
};

export type WorldLook = {
  sky: { c: string[]; e: number[] };
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;
  sat: number;
  cloud: { lit: string; mid: string; shade: string };
};

export const LOOK: Record<string, WorldLook> = {
  day: {
    sky: { c: ["#ffd9a0", "#f4d4aa", "#c8d6e4", "#98bae0", "#7fa9d6"], e: [0, 2.5, 8, 16, 36] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.46, 0.46, 0.68] },
    cloud: { lit: "#fff8ec", mid: "#efe3d6", shade: "#c6c8d8" },
    bounce: [0.048, 0.036, 0.028],
    sat: 0.92,
  },
  golden: {
    sky: { c: ["#ffd89b", "#f4d2a4", "#cad4e2", "#9bbbe0", "#769ed2"], e: [0, 3, 9, 18, 38] },
    water: { near: "#2490a6", mid: "#28769c", far: "#5086aa", crest: "#c8e8ec", trough: "#185674", glint: "#fff0cf", shade: [0.44, 0.44, 0.68] },
    cloud: { lit: "#fff6e4", mid: "#f0dcc0", shade: "#c6bdd4" },
    bounce: [0.055, 0.036, 0.022],
    sat: 0.94,
  },
  night: {
    sky: { c: ["#1f305c", "#17254c", "#101b3b", "#0a122c", "#060b1d"], e: [0, 3, 8, 16, 40] },
    water: { near: "#0e1a30", mid: "#0c1626", far: "#0a1220", crest: "#1a2c4a", trough: "#060a14", glint: "#ffd9a2", shade: [0.3, 0.34, 0.5] },
    bounce: [0.045, 0.036, 0.03],
    sat: 1.06,
    cloud: { lit: "#344674", mid: "#212e54", shade: "#111932" },
  },
  dawn: {
    sky: { c: ["#ffc4b8", "#f4b4be", "#c29cd2", "#7884c2", "#4e64a8"], e: [0, 4, 10, 20, 40] },
    water: { near: "#2e7898", mid: "#3e6498", far: "#b48ea8", crest: "#f2c8cc", trough: "#22466e", glint: "#ffe4dc", shade: [0.46, 0.48, 0.68] },
    cloud: { lit: "#ffe6dc", mid: "#eab8d0", shade: "#988ec0" },
    bounce: [0.06, 0.042, 0.042],
    sat: 1.04,
  },
  cyberpunk: {
    sky: { c: ["#2a1858", "#1e1244", "#140e34", "#0c0a26", "#070618"], e: [0, 3, 8, 16, 40] },
    water: { near: "#142442", mid: "#101638", far: "#1a103a", crest: "#32d8f0", trough: "#080818", glint: "#ff58c8", shade: [0.28, 0.24, 0.48] },
    cloud: { lit: "#5a328e", mid: "#301e5e", shade: "#161032" },
    bounce: [0.035, 0.03, 0.075],
    sat: 1.16,
  },
  overcast: {
    sky: { c: ["#9aa8bc", "#8898ae", "#72849e", "#60728c", "#52627c"], e: [0, 4, 10, 20, 40] },
    water: { near: "#2e5c72", mid: "#284c64", far: "#3e5870", crest: "#9eb4c4", trough: "#1c3448", glint: "#dce6f0", shade: [0.44, 0.50, 0.60] },
    cloud: { lit: "#d6e0ea", mid: "#9aa8ba", shade: "#6a798e" },
    bounce: [0.03, 0.035, 0.042],
    sat: 1.0,
  },
  dramatic: {
    sky: { c: ["#343e5c", "#26304c", "#1c243e", "#141b32", "#0c1122"], e: [0, 4, 10, 20, 40] },
    water: { near: "#12243a", mid: "#0e1c30", far: "#10182a", crest: "#5a7294", trough: "#080e1a", glint: "#ffdfa8", shade: [0.24, 0.28, 0.40] },
    cloud: { lit: "#747c98", mid: "#3c4460", shade: "#1c2238" },
    bounce: [0.048, 0.036, 0.025],
    sat: 1.06,
  },
  sunset_crimson: {
    sky: { c: ["#ff8266", "#ec6672", "#a85284", "#5c3876", "#2c2056"], e: [0, 4, 10, 20, 40] },
    water: { near: "#2a2858", mid: "#5c3a6e", far: "#e87e68", crest: "#ffb88c", trough: "#1c163a", glint: "#ffd296", shade: [0.36, 0.28, 0.54] },
    cloud: { lit: "#ffc48a", mid: "#e86e74", shade: "#5e3c78" },
    bounce: [0.08, 0.035, 0.03],
    sat: 1.12,
  },
  emerald_mystic: {
    sky: { c: ["#40827a", "#2e6868", "#1e4c54", "#143844", "#0c2430"], e: [0, 4, 10, 20, 40] },
    water: { near: "#165c58", mid: "#12464c", far: "#2e6864", crest: "#7ef0c8", trough: "#0a2a30", glint: "#f2ffc4", shade: [0.26, 0.44, 0.46] },
    cloud: { lit: "#c6f0d4", mid: "#528c88", shade: "#1c4048" },
    bounce: [0.03, 0.055, 0.048],
    sat: 1.08,
  },
  horror_moon: {
    sky: { c: ["#183842", "#112832", "#0b1c24", "#07121a", "#040a10"], e: [0, 3, 8, 16, 40] },
    water: { near: "#081c22", mid: "#06151c", far: "#0a1e24", crest: "#468a88", trough: "#030b10", glint: "#b8fff0", shade: [0.20, 0.34, 0.38] },
    cloud: { lit: "#4c787c", mid: "#223c44", shade: "#0c1820" },
    bounce: [0.02, 0.045, 0.048],
    sat: 0.96,
  },
  noir_detective: {
    sky: { c: ["#262a38", "#1c202c", "#141720", "#0d1016", "#07090e"], e: [0, 3, 8, 16, 40] },
    water: { near: "#141822", mid: "#10131c", far: "#181a24", crest: "#787c8a", trough: "#080a10", glint: "#ffd88c", shade: [0.22, 0.24, 0.30] },
    cloud: { lit: "#686c7a", mid: "#363a48", shade: "#161820" },
    bounce: [0.042, 0.034, 0.024],
    sat: 0.94,
  },
  fantasy_aurora: {
    sky: { c: ["#348092", "#3a4c8e", "#2d2a74", "#1b1652", "#100c34"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1a3c64", mid: "#28286a", far: "#386e86", crest: "#7effe0", trough: "#121036", glint: "#d8fff8", shade: [0.30, 0.36, 0.62] },
    cloud: { lit: "#a2ffe8", mid: "#6c76c8", shade: "#2c2264" },
    bounce: [0.04, 0.06, 0.085],
    sat: 1.16,
  },
  diorama_warm: {
    sky: { c: ["#ffd9a0", "#f4d4aa", "#c8d6e4", "#98bae0", "#7fa9d6"], e: [0, 2.5, 8, 16, 36] },
    water: { near: "#3898a8", mid: "#287696", far: "#4c7c9e", crest: "#c8ece8", trough: "#1e4e6e", glint: "#fff6dc", shade: [0.44, 0.42, 0.62] },
    cloud: { lit: "#fff7e8", mid: "#efe2d2", shade: "#c2c2d6" },
    bounce: [0.058, 0.038, 0.028],
    sat: 0.94,
  },
};

const parseHexRgb = (hex: string): [number, number, number] => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
};
const luma = (hex: string) => {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Automatically detect lighting mood from the location's sky & sun,
 * while always respecting an explicit shot or timeline preset override. */
export const inferLightPreset = (loc: LocationData, explicit?: LightName): LightName => {
  if (explicit) return explicit;
  const skyTop = typeof loc.sky === "string" ? loc.sky : loc.sky[0];
  const skyHor = typeof loc.sky === "string" ? loc.sky : loc.sky[2];
  const avgLuma = (luma(skyTop) + luma(skyHor)) * 0.5;
  const [hr, hg, hb] = parseHexRgb(skyHor);
  const [tr, tg, tb] = parseHexRgb(skyTop);
  if (loc.ambience === "night" || avgLuma < 0.20 || luma(skyTop) < 0.12) {
    // Eerie dark teal-cyan sky -> horror_moon automatically!
    if (hg > hr * 1.45 && hb > hr * 1.45 && hg > 0.14 && hr < 0.16) return "horror_moon";
    // Aurora violet-cyan sky -> fantasy_aurora automatically!
    if (hb > 0.36 && hg > 0.32 && tb > tr * 1.35) return "fantasy_aurora";
    // Purple-violet neon horizon -> cyberpunk preset automatically!
    if (hr > hg * 1.25 && hb > hg * 1.4 && hb > 0.22) return "cyberpunk";
    return "night";
  }
  // Enchanted emerald-teal forest/temple sky -> emerald_mystic automatically!
  if (hg > hr * 1.3 && hb > hr * 1.2 && tg > tr * 1.2 && avgLuma < 0.42) return "emerald_mystic";
  const [dx, dy, dz] = loc.sun.dir;
  const elDeg = (Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI;
  // Crimson-coral dramatic anime dusk
  if (hr > 0.72 && hr > hg * 1.45 && tb > tg * 1.15 && elDeg < 22) return "sunset_crimson";
  if (hr > hb * 1.25 && hr > 0.55 && hg < hr * 0.92 && elDeg < 26) return "golden";
  if (hr > 0.72 && hb > 0.58 && hg < hr * 0.85 && elDeg < 28) return "dawn";
  return "day";
};

function customMoodToLightPreset(m: CustomMoodPreset): LightPreset {
  const [sr, sg, sb] = parseHexRgb(m.sunColor);
  const [hr, hg, hb] = parseHexRgb(m.shade);
  const [fr, fg, fb] = parseHexRgb(m.fogColor);
  const [pr, pg, pb] = parseHexRgb(m.particleColor);
  const isBright = luma(m.sky[2]) > 0.42;
  const k = Math.max(0.85, Math.min(1.55, m.ambient * 1.05));
  return {
    az: isBright ? 46 : 32,
    el: isBright ? 32 : 20,
    lit: [sr * 1.38 * k, sg * 1.32 * k, sb * 1.28 * k],
    shade: [Math.max(0.24, hr * 0.95), Math.max(0.24, hg * 0.95), Math.max(0.32, hb * 1.05)],
    lift: [hr * 0.06, hg * 0.06, hb * 0.09],
    lambert: 0.38,
    sideK: 0.86,
    term: 0.22,
    rimCol: [pr, pg, pb],
    rimStr: 0.34 + m.bloom * 0.35,
    atmoCol: [fr, fg, fb],
    atmoSunCol: [sr, sg, sb],
    atmoNear: Math.max(14, Math.round(0.45 / Math.max(0.008, m.fogDensity))),
    atmoFar: 165,
    atmoStr: Math.min(0.48, 0.20 + m.fogDensity * 14),
    wet: m.bloom >= 0.42 ? 0.26 : 0.08,
    specBoost: 1.0 + m.bloom * 0.35,
    charTint: [0.96 + sr * 0.05, 0.96 + sg * 0.05, 0.96 + sb * 0.05],
    charShade: isBright ? 0.92 : 0.88,
    charGrad: 0.06,
    bodyGrad: 0.13,
    sideTint: [0.90 + hr * 0.10, 0.90 + hg * 0.10, 0.94 + hb * 0.06],
    charRimCol: [pr, pg, pb],
    charRimStr: 0.28 + m.bloom * 0.28,
    blob: [Math.max(0.28, hr * 0.8), Math.max(0.28, hg * 0.8), Math.max(0.38, hb * 0.9)],
    actorShadow: true,
    top: m.sky[0],
    hor: m.sky[2],
    skyCurve: [0.02, 0.5, 0.78],
    fog: m.fogColor,
    fogNear: 26,
    fogFar: 220,
    sunDisc: m.sunColor,
    sunCol: m.sunColor,
    sunI: Math.max(1.4, Math.min(4.6, m.sunStrength * 1.35)),
    sky: m.sky[1],
    ground: m.shade,
    hemiI: Math.max(0.42, Math.min(0.85, m.fill)),
    bias: -0.00035,
    normalBias: 0.02,
  };
}

function customMoodToWorldLook(m: CustomMoodPreset): WorldLook {
  const [hr, hg, hb] = parseHexRgb(m.shade);
  return {
    sky: { c: [m.sky[2], m.sky[2], m.sky[1], m.sky[0], m.sky[0]], e: [0, 3, 10, 20, 40] },
    water: {
      near: m.sky[1],
      mid: m.fogColor,
      far: m.sky[0],
      crest: m.particleColor,
      trough: m.shade,
      glint: m.sunColor,
      shade: [Math.max(0.22, hr * 0.9), Math.max(0.24, hg * 0.9), Math.max(0.32, hb * 1.0)],
    },
    cloud: { lit: m.sunColor, mid: m.sky[2], shade: m.shade },
    bounce: [hr * 0.06, hg * 0.06, hb * 0.08],
    sat: 1.16,
  };
}

// Register every auto-evolved mood from src/extensions/custom-moods.ts into live 3D rendering!
for (const [id, mood] of Object.entries(CUSTOM_MOODS)) {
  if (!(id in LIGHTS)) LIGHTS[id] = customMoodToLightPreset(mood);
  if (!(id in LOOK)) LOOK[id] = customMoodToWorldLook(mood);
}

export const ALL_LIGHT_NAMES = Object.keys(LIGHTS);

/** True for built-in night moods AND any dark auto-evolved CUSTOM_MOOD (activates stars, lamps, night shadows). */
export const isNightLight = (name: string): boolean => {
  if (name === "night" || name === "cyberpunk" || name === "horror_moon" || name === "noir_detective") return true;
  const p = LIGHTS[name];
  if (!p) return false;
  return luma(p.top) < 0.16 && luma(p.sky) < 0.24;
};

/** True for golden/dawn/dusk/aurora moods and warm-dusk custom moods. */
export const isWarmMagicLight = (name: string): boolean => {
  if (name === "golden" || name === "sunset_crimson" || name === "dawn" || name === "emerald_mystic" || name === "fantasy_aurora") return true;
  const p = LIGHTS[name];
  if (!p || isNightLight(name)) return false;
  const [hr, hg, hb] = parseHexRgb(p.hor);
  return hr > hb * 1.18 && hr > 0.55 && hg < hr * 0.96;
};

