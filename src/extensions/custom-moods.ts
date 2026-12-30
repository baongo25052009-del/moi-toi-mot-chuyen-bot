// Modular Lighting, Sky & Atmosphere Mood Extension Registry (auto-evolvable by scripts/autopilot/graphics-coder.ts)
// All presets are validated against strict hex colors and safe numeric ranges (no crushed darks, Ricks-Clips indigo/violet bounce).

export type CustomMoodPreset = {
  id: string;
  label: string;
  sky: [string, string, string];
  sunColor: string;
  sunStrength: number;
  ambient: number;
  fill: number;
  shade: string;
  fogColor: string;
  fogDensity: number;
  bloom: number;
  vignette: number;
  particleColor: string;
  recommendedFx: string[];
};

const HEX_RE = /^#([0-9a-fA-F]{6})$/;

export function validateMoodPreset(m: CustomMoodPreset): string[] {
  const errs: string[] = [];
  if (!/^[a-z0-9_]{3,36}$/.test(m.id)) errs.push(`invalid_id:${m.id}`);
  if (!m.label || m.label.length < 3) errs.push("missing_label");
  if (!Array.isArray(m.sky) || m.sky.length !== 3 || m.sky.some((c) => !HEX_RE.test(c))) errs.push("invalid_sky_triplet");
  if (!HEX_RE.test(m.sunColor)) errs.push("invalid_sunColor");
  if (!HEX_RE.test(m.shade)) errs.push("invalid_shade");
  if (!HEX_RE.test(m.fogColor)) errs.push("invalid_fogColor");
  if (!HEX_RE.test(m.particleColor)) errs.push("invalid_particleColor");
  if (!(m.sunStrength >= 0.6 && m.sunStrength <= 4.0)) errs.push("sunStrength_out_of_range");
  if (!(m.ambient >= 0.65 && m.ambient <= 2.4)) errs.push("ambient_out_of_range");
  if (!(m.fill >= 0.25 && m.fill <= 1.2)) errs.push("fill_out_of_range");
  if (!(m.fogDensity >= 0 && m.fogDensity <= 0.08)) errs.push("fogDensity_out_of_range");
  if (!(m.bloom >= 0 && m.bloom <= 1.0)) errs.push("bloom_out_of_range");
  if (!(m.vignette >= 0 && m.vignette <= 0.6)) errs.push("vignette_out_of_range");
  return errs;
}

export const CUSTOM_MOODS: Record<string, CustomMoodPreset> = {
  apollo_blue_moon: {
    id: "apollo_blue_moon",
    label: "Ánh trăng Apollo xanh thẳm",
    sky: ["#0b132b", "#1c2c54", "#3b5998"],
    sunColor: "#dbeafe",
    sunStrength: 2.0,
    ambient: 1.05,
    fill: 0.62,
    shade: "#26335e",
    fogColor: "#1f325c",
    fogDensity: 0.012,
    bloom: 0.35,
    vignette: 0.24,
    particleColor: "#e0f2fe",
    recommendedFx: ["floatingDustMotes", "cinemaLightLeak"],
  },
  saigon_neon_rain: {
    id: "saigon_neon_rain",
    label: "Đêm phố Sài Gòn rực đèn",
    sky: ["#1a1438", "#3a245e", "#7a3b69"],
    sunColor: "#ffd29d",
    sunStrength: 1.9,
    ambient: 1.18,
    fill: 0.68,
    shade: "#382452",
    fogColor: "#462d5e",
    fogDensity: 0.015,
    bloom: 0.48,
    vignette: 0.22,
    particleColor: "#fde68a",
    recommendedFx: ["cinemaLightLeak", "neonGlitchFrame"],
  },
  golden_forge_dusk: {
    id: "golden_forge_dusk",
    label: "Hoàng hôn lò rèn vàng rực",
    sky: ["#3a2352", "#b84a39", "#ffbe6b"],
    sunColor: "#ffcf85",
    sunStrength: 2.8,
    ambient: 1.24,
    fill: 0.6,
    shade: "#5c3b5e",
    fogColor: "#b86b52",
    fogDensity: 0.011,
    bloom: 0.42,
    vignette: 0.2,
    particleColor: "#fb923c",
    recommendedFx: ["emberSparksRise", "goldenSunburst"],
  },
  jade_mist_dawn: {
    id: "jade_mist_dawn",
    label: "Bình minh sương ngọc bích",
    sky: ["#1e4054", "#4f8a96", "#c6e5d9"],
    sunColor: "#fff1cf",
    sunStrength: 2.4,
    ambient: 1.38,
    fill: 0.64,
    shade: "#4a657a",
    fogColor: "#a8d2c8",
    fogDensity: 0.016,
    bloom: 0.28,
    vignette: 0.14,
    particleColor: "#fef9c3",
    recommendedFx: ["floatingDustMotes", "goldenSunburst"],
  },
  // Auto-evolved v42 Mood (2026-12-28)
  boiling_frost_flare: {
    "id": "boiling_frost_flare",
    "label": "Băng Sôi Huyền Ảo",
    "sky": [
      "#1e1b4b",
      "#4338ca",
      "#7c3aed"
    ],
    "sunColor": "#38bdf8",
    "sunStrength": 2.3,
    "ambient": 1.2,
    "fill": 0.65,
    "shade": "#2e1065",
    "fogColor": "#4f46e5",
    "fogDensity": 0.014,
    "bloom": 0.38,
    "vignette": 0.22,
    "particleColor": "#e0f2fe",
    "recommendedFx": [
      "floatingDustMotes",
      "cinemaLightLeak"
    ]
  },
  // Auto-evolved v42 Mood (2026-12-30)
  office_chaos_violet: {
    "id": "office_chaos_violet",
    "label": "Văn Phòng Tím Mộng Mơ",
    "sky": [
      "#4a2c7a",
      "#6b4a9e",
      "#9d82c4"
    ],
    "sunColor": "#f8e1ff",
    "sunStrength": 2.2,
    "ambient": 1.15,
    "fill": 0.62,
    "shade": "#2e1a47",
    "fogColor": "#3d2a5e",
    "fogDensity": 0.013,
    "bloom": 0.35,
    "vignette": 0.2,
    "particleColor": "#c8a2ff",
    "recommendedFx": [
      "floatingDustMotes",
      "cinemaLightLeak"
    ]
  },
};

export function getCustomMood(id: string): CustomMoodPreset | undefined {
  return CUSTOM_MOODS[id];
}
