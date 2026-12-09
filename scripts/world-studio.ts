// Open-World Animation Studio CLI for Muse AI (v12)
// -----------------------------------------------------------------------------
// Gives Muse AI one clean command-line toolkit to:
//   1. Browse categorized 3D objects (264), locations (102, incl. 38 open_world biomes), VFX (48), lights (12), grades (12), patterns (16), anims (10)
//   2. Procedurally compose brand-new valid 360°-dressed 3D open-world locations in 1 second
//   3. Safely edit & fine-tune shot lighting, color grading, VFX, letterbox, camera & framing in any story JSON
//   4. Inspect any story JSON as a director's shot-by-shot editing board
//
// Usage:
//   npx tsx scripts/world-studio.ts --catalog
//   npx tsx scripts/world-studio.ts --compose my_carnival --biome=carnival --time=cyberpunk --seed=7
//   npx tsx scripts/world-studio.ts --inspect-story stories/v12-ultra-graphics-showcase-16x9.json
//   npx tsx scripts/world-studio.ts --edit-shot stories/my.json 0 --light=horror_moon --grade=horror_cold --add-fx=fogCrawl,bloodVignette --letterbox=true
import fs from "node:fs";
import path from "node:path";
import {
  COLOR_GRADES, FX, LIGHT_PRESETS, CAMERA_MOVES, CAM_ANGLES, LENS_PRESETS, CAM_EASES, CAM_OFFSETS, CAM_SHAKES, DOF_MODES, FRAMINGS, TRANSITIONS,
} from "../src/catalog";
import { StorySchema } from "../src/schema";
import { LocationSchema, type LocationData } from "../src/location3d/schema";
import { loadLibrary } from "./location-lib";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOC_DIR = path.join(ROOT, "locations");

const CATEGORIES: Record<string, string[]> = {
  "Vehicles & Transport": ["city_bus", "car", "taxi", "police_car", "motorbike", "delivery_truck", "ambulance", "bicycle", "train_car", "sailboat", "speedboat", "helicopter", "spaceship", "ferry", "coaster_train", "dashboard_steering", "subway_seat", "subway_strap", "cable_car_cabin"],
  "Buildings & Landmarks": ["vietnam_shophouse", "bus_depot_building", "cafe_shop", "convenience_store", "apartment_block", "skyscraper", "pagoda_gate", "pagoda_temple", "wooden_cabin", "lighthouse", "medieval_tower", "bridge_arch", "gazebo", "house", "barn", "windmill_big", "statue_plaza", "tiki_bar", "water_tower", "antenna_spire", "cable_pylon_3d"],
  "Ultra-Viral Carnival, Ocean, Track, Cinema & Challenge (v12)": ["ferris_wheel_3d", "carnival_booth", "cotton_candy_cart", "coral_reef_3d", "treasure_chest_3d", "jellyfish_glow", "seaweed_cluster", "track_lanes_3d", "school_bleachers", "scoreboard_3d", "cinema_seats_row", "multiverse_screen_3d", "popcorn_stand", "elevator_panel_13", "elevator_door_steel", "mirror_panel_3d", "countdown_wall_3d", "money_vault_glass", "mystery_button_3d", "pedestal_spotlight"],
  "What-If Survival, Zombie & School (v11)": ["bunk_bed_3d", "bunker_vent_fan", "blast_door_3d", "supply_shelf_3d", "emergency_beacon", "cable_car_cabin", "cable_pylon_3d", "driftwood_hut", "sos_sand_sign", "barricade_wood", "radio_station_3d", "zombie_silhouette", "cave_arch_rock", "volcano_peak", "giant_fern", "school_locker_row", "glass_school_door", "ice_cream_counter"],
  "Street, Market & Plaza": ["bus_shelter", "pho_cart", "fruit_stall_vn", "market_umbrella_vn", "hand_cart_vn", "plastic_table_vn", "plastic_stool", "lantern_string", "neon_pho_sign", "neon_cafe_sign", "ac_unit", "rooftop_fence", "rooftop_hvac", "noodle_stall", "market_stall", "cafe_table_set", "traffic_light", "streetlamp", "street_lantern_row", "stone_lantern", "vending_machine", "atm_kiosk", "phone_booth", "billboard_sign", "fountain", "park_arch", "bench", "trash_bin_city", "fire_hydrant", "construction_barrier", "traffic_cone", "newspaper_stand", "road_sign", "mailbox"],
  "Horror, Mystery & Fantasy (v10)": ["grandfather_clock", "candelabra_glow", "cracked_mirror", "tombstone_ancient", "dead_tree_gnarled", "fog_mound", "evidence_board", "banker_lamp", "filing_drawer", "safe_vault_3d", "magic_portal_ring", "floating_crystal", "rune_pillar", "magic_altar", "holo_cylinder", "robot_arm_3d", "bio_tube_neon"],
  "Tools, Workshop & Sci-Fi": ["workbench", "toolbox", "anvil", "forge_furnace", "lab_bench", "server_rack", "crane_hoist", "generator", "camera_tripod", "mic_stand", "stage_mic", "telescope_3d", "easel_studio", "dashboard_steering", "ladder", "crate", "heart_monitor", "iv_stand", "scales_justice", "ski_rack", "surfboard_3d"],
  "Interiors & Living": ["sofa", "coffee_table", "tv_stand", "fireplace", "kitchen_counter", "fridge", "stove_oven", "gaming_desk", "piano", "bar_counter", "hospital_bed", "hospital_bed_3d", "bus_seat", "desk", "executive_desk", "school_desk", "teacher_podium", "chalkboard_3d", "judge_bench", "bookshelf_luxury", "crystal_chandelier", "golden_trophy_stand", "money_pile_3d", "beach_lounger", "chair", "wood_chair", "dining_table", "bed", "nightstand", "wardrobe", "bookshelf", "filing_cabinet", "door", "window_frame", "clock", "picture", "lamp", "ceiling_light", "ceiling_fan", "rug", "bathtub", "suitcase", "whiteboard"],
  "Nature & Fantasy": ["tree", "pine", "snow_pine", "sakura_tree", "autumn_tree", "palm_tree", "bamboo_cluster", "bush", "grass", "flower", "boulder_cluster", "rock", "pebble", "mushroom", "log", "campfire_3d", "tent_camp", "wooden_dock", "waterfall_cliff", "koi_pond", "crystal_cluster", "floating_lantern", "cactus", "wheat", "cloud", "plant"],
};

const TIME_PALETTES: Record<string, { sky: [string, string, string]; haze: [string, number, number]; sun: { dir: [number, number, number]; strength: number; color: string; range: number }; ambient: number; shade: string; ambience?: LocationData["ambience"] }> = {
  day: { sky: ["#3e82d8", "#7cb2ea", "#c8e0f8"], haze: ["#b8d2ec", 32, 130], sun: { dir: [4.2, 3.6, -8.8], strength: 2.5, color: "#fff3dc", range: 32 }, ambient: 1.5, shade: "#9cb2dc" },
  golden: { sky: ["#664a8a", "#cf887c", "#ffd08a"], haze: ["#efb48c", 28, 120], sun: { dir: [-4.2, 2.2, -9.0], strength: 2.8, color: "#ffbd6e", range: 32 }, ambient: 1.35, shade: "#6c5a8a" },
  sunset_crimson: { sky: ["#2e225c", "#ba5a7a", "#ff8462"], haze: ["#d67074", 20, 118], sun: { dir: [-4.5, 2.2, -9.6], strength: 3.4, color: "#ff9e5e", range: 30 }, ambient: 1.15, shade: "#4e345c" },
  dawn: { sky: ["#4e64a8", "#b48ec8", "#ffc4b8"], haze: ["#e8b8c8", 30, 125], sun: { dir: [3.6, 2.5, -9.0], strength: 2.5, color: "#ffd0bc", range: 32 }, ambient: 1.4, shade: "#7c72a4" },
  emerald_mystic: { sky: ["#0d2634", "#225058", "#48867e"], haze: ["#265656", 14, 88], sun: { dir: [-6.4, 2.7, -7.6], strength: 2.4, color: "#daf8c8", range: 28 }, ambient: 1.1, shade: "#1c4044" },
  night: { sky: ["#070e24", "#121f46", "#223462"], haze: ["#121c38", 22, 90], sun: { dir: [4.2, 2.8, -8.8], strength: 2.0, color: "#c2d8ff", range: 26 }, ambient: 0.9, shade: "#1b2440", ambience: "night" },
  cyberpunk: { sky: ["#0a0720", "#18103c", "#32185c"], haze: ["#1a123a", 18, 84], sun: { dir: [-4.0, 3.0, -8.6], strength: 2.1, color: "#88dcff", range: 28 }, ambient: 0.9, shade: "#1b1438", ambience: "night" },
  horror_moon: { sky: ["#040d14", "#0c2028", "#16343e"], haze: ["#0d222a", 9, 58], sun: { dir: [-3.2, 4.2, -10.5], strength: 2.3, color: "#9ce8e0", range: 30 }, ambient: 1.05, shade: "#162c34", ambience: "night" },
  noir_detective: { sky: ["#080a10", "#161a24", "#222634"], haze: ["#161a24", 12, 72], sun: { dir: [-3.0, 2.8, -8.5], strength: 2.4, color: "#ffd088", range: 16 }, ambient: 1.15, shade: "#262a38", ambience: "night" },
  fantasy_aurora: { sky: ["#100c36", "#263274", "#32788a"], haze: ["#243466", 16, 108], sun: { dir: [-2.4, 4.6, -11.0], strength: 2.8, color: "#a8ecff", range: 32 }, ambient: 1.25, shade: "#2c285e" },
};

const BIOME_TEMPLATES: Record<string, string> = {
  city: "open_world_city",
  neon: "open_world_night_neon",
  park: "open_world_park",
  village: "open_world_village",
  harbor: "open_world_harbor",
  cafe: "open_world_cafe",
  livingroom: "open_world_livingroom",
  workshop: "open_world_workshop",
  camp: "open_world_camp_forest",
  spaceport: "open_world_spaceport",
  alley_vn: "open_world_vietnam_alley",
  rooftop: "open_world_rooftop_sunset",
  temple: "open_world_temple_bamboo",
  snow: "open_world_snow_mountain",
  classroom: "open_world_classroom",
  hospital: "open_world_hospital",
  courtroom: "open_world_courtroom",
  subway: "open_world_subway_train",
  beach: "open_world_tropical_beach",
  penthouse: "open_world_penthouse_office",
  haunted: "open_world_haunted_house",
  dark_forest: "open_world_dark_forest",
  detective: "open_world_detective_office",
  portal: "open_world_magic_portal",
  cyber_lab: "open_world_cyber_lab",
  comedy_market: "open_world_comedy_market",
  // v11 Giáo Sư Bút / What-If Biomes (+6 -> 32)
  bunker: "open_world_bunker_shelter",
  cable_car: "open_world_cable_car_sky",
  island: "open_world_desert_island",
  zombie: "open_world_zombie_apocalypse",
  prehistoric: "open_world_prehistoric_wild",
  school_hall: "open_world_school_corridor",
  // v12 Ultra-Viral Biomes (+6 -> 38 total!)
  carnival: "open_world_carnival_ferris",
  underwater: "open_world_underwater_ocean",
  school_track: "open_world_school_track",
  cinema: "open_world_cinema_multiverse",
  elevator13: "open_world_elevator_13",
  white_room: "open_world_white_room_billion",
};

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

if (args.includes("--catalog") || args.length === 0) {
  const lib = loadLibrary();
  if (lib.errors.length) { console.error(lib.errors.join("\n")); process.exit(1); }
  const openWorlds = lib.locations.filter((l) => l.name.startsWith("open_world_")).map((l) => l.name);
  console.log(`\n=== BEANMEN v12 ULTRA-CINEMA & 100-SCRIPTS STUDIO CATALOG ===`);
  console.log(`Locations: ${lib.locations.length} | 3D Objects: ${Object.keys(lib.objects).length} | VFX: ${FX.length} | Lights: ${LIGHT_PRESETS.length} | Grades: ${COLOR_GRADES.length}\n`);
  console.log(`OPEN-WORLD BIOME LOCATIONS (${openWorlds.length} ready-to-shoot 360° worlds):`);
  console.log(`  ${openWorlds.join(", ")}\n`);
  for (const [cat, names] of Object.entries(CATEGORIES)) {
    const avail = names.filter((n) => !!lib.objects[n]);
    console.log(`[${cat}] (${avail.length}):\n  ${avail.join(", ")}`);
  }
  console.log(`\nLIGHTING PRESETS (shot.light): ${LIGHT_PRESETS.join(", ")}`);
  console.log(`COLOR GRADES (shot.grade):     ${COLOR_GRADES.join(", ")}`);
  console.log(`VFX (shot.fx / beat.fx):       ${FX.join(", ")}`);
  console.log(`PATTERNS (part.pattern):       planks, bricks, tiles, siding, shingles, stripes, checker, stucco, asphalt, fabric, metal, water, cobble, marble, grass, concrete`);
  console.log(`3D ANIMATIONS (part.anim):     slideX, slideY, slideZ, rotZ, waveZ, spinY, spinX, bobY, pulse, swayX (+ loop: true)`);
  console.log(`CAMERA MOVES (${CAMERA_MOVES.length}):             ${CAMERA_MOVES.join(", ")}`);
  console.log(`CAMERA ANGLES (${CAM_ANGLES.length}):             ${CAM_ANGLES.join(", ")}`);
  console.log(`LENS PRESETS (${LENS_PRESETS.length}):              ${LENS_PRESETS.join(", ")} (or exact shot.camFov 20..85)`);
  console.log(`MOTION EASES (${CAM_EASES.length}):              ${CAM_EASES.join(", ")} (+ camSpeed, camStart, camDuration)`);
  console.log(`RULE OF THIRDS (${CAM_OFFSETS.length}):            ${CAM_OFFSETS.join(", ")}`);
  console.log(`ACTION SHAKES (${CAM_SHAKES.length}):             ${CAM_SHAKES.join(", ")}`);
  console.log(`OPTICAL DoF (${DOF_MODES.length}):               ${DOF_MODES.join(", ")} (+ motionBlur 0..1)`);
  console.log(`FRAMINGS (${FRAMINGS.length}):                  ${FRAMINGS.join(", ")}`);
  console.log(`TRANSITIONS (${TRANSITIONS.length}):              ${TRANSITIONS.join(", ")} (+ transitionFrames 2..24)\n`);
  process.exit(0);
}

if (args.includes("--compose")) {
  const idx = args.indexOf("--compose");
  const name = args[idx + 1];
  const biome = flag("biome") ?? "city";
  const time = flag("time") ?? "day";
  const seed = Number(flag("seed") ?? "1") || 1;
  if (!name || !/^[a-z0-9_-]+$/i.test(name)) {
    console.error("Provide a valid alphanumeric location name: --compose my_plaza --biome=city --time=golden");
    process.exit(1);
  }
  const tplName = BIOME_TEMPLATES[biome];
  if (!tplName) {
    console.error(`Unknown biome "${biome}". Choose: ${Object.keys(BIOME_TEMPLATES).join(", ")}`);
    process.exit(1);
  }
  const palette = TIME_PALETTES[time];
  if (!palette) {
    console.error(`Unknown time "${time}". Choose: ${Object.keys(TIME_PALETTES).join(", ")}`);
    process.exit(1);
  }
  const base: LocationData = JSON.parse(fs.readFileSync(path.join(LOC_DIR, `${tplName}.json`), "utf8"));
  const rng = (k: number) => {
    const x = Math.sin(seed * 9301 + k * 49297) * 233280;
    return x - Math.floor(x);
  };
  const shophousePalettes = ["#d8be9a", "#a4bcc6", "#d6aa98", "#b4c4a2", "#cfc0ad", "#c8b2c8"];
  const carPalettes = ["#d24242", "#2d64a4", "#e6b432", "#3a8c68", "#8e4ca4", "#e4e6ec"];
  const cloned: LocationData = {
    ...base,
    name,
    sky: palette.sky,
    haze: palette.haze,
    sun: palette.sun,
    ambient: palette.ambient,
    shade: palette.shade,
    ...(palette.ambience && !["cafe", "livingroom", "workshop"].includes(biome) ? { ambience: palette.ambience } : {}),
    parts: base.parts.map((p, i) => {
      if (p.use === "vietnam_shophouse" || p.use === "apartment_block") {
        return { ...p, color: shophousePalettes[Math.floor(rng(i + 1) * shophousePalettes.length)] };
      }
      if (p.use === "car" || p.use === "motorbike") {
        return { ...p, color: carPalettes[Math.floor(rng(i + 17) * carPalettes.length)] };
      }
      return p;
    }),
  };
  const check = LocationSchema.safeParse(cloned);
  if (!check.success) {
    console.error("Validation failed:", check.error.issues);
    process.exit(1);
  }
  const outPath = path.join(LOC_DIR, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(cloned, null, 1) + "\n");
  console.log(`Composed valid 3D open-world location: locations/${name}.json (biome=${biome}, time=${time}, seed=${seed}, parts=${cloned.parts.length})`);
  process.exit(0);
}

if (args.includes("--inspect-story")) {
  const idx = args.indexOf("--inspect-story");
  const file = args[idx + 1];
  if (!file) { console.error("Usage: --inspect-story <story.json>"); process.exit(1); }
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  console.log(`\n=== DIRECTOR EDITING BOARD: "${story.title}" (${story.shots.length} shots, music=${story.music}) ===`);
  story.shots.forEach((s, i) => {
    const loc = s.location ?? `2D:${s.bg}`;
    const light = s.light ?? "auto";
    const grade = s.grade ?? "default";
    const fx = s.fx.length ? s.fx.join("+") : "-";
    const lb = s.letterbox ? " [CINEMA-BARS]" : "";
    console.log(`  [${String(i).padStart(2, "0")}] ${loc.padEnd(22)} | ${s.framing.padEnd(7)} ${s.camera.padEnd(9)} -> ${s.transition.padEnd(8)} | light:${light.padEnd(9)} grade:${grade.padEnd(9)} fx:${fx}${lb}`);
    console.log(`       "${s.say.slice(0, 76)}${s.say.length > 76 ? "…" : ""}" (actors:${s.actors.length} props:${s.props.length} beats:${s.beats.length})`);
  });
  console.log("");
  process.exit(0);
}

if (args.includes("--edit-shot")) {
  const idx = args.indexOf("--edit-shot");
  const file = args[idx + 1];
  const shotIndex = Number(args[idx + 2]);
  if (!file || !Number.isInteger(shotIndex)) {
    console.error("Usage: --edit-shot <story.json> <shotIndex> [--light=...] [--grade=...] [--letterbox=true|false] [--add-fx=...] [--remove-fx=...] [--camera=...] [--framing=...] [--transition=...] [--tint=...]");
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!raw.shots || !raw.shots[shotIndex]) {
    console.error(`Shot index ${shotIndex} out of range (0..${(raw.shots?.length ?? 1) - 1})`);
    process.exit(1);
  }
  const shot = raw.shots[shotIndex];
  const light = flag("light");
  const grade = flag("grade");
  const letterbox = flag("letterbox");
  const addFx = flag("add-fx");
  const removeFx = flag("remove-fx");
  const camera = flag("camera");
  const framing = flag("framing");
  const transition = flag("transition");
  const tint = flag("tint");

  if (light) shot.light = light;
  if (grade) shot.grade = grade;
  if (letterbox !== undefined) shot.letterbox = letterbox === "true";
  if (camera) shot.camera = camera;
  if (framing) shot.framing = framing;
  if (transition) shot.transition = transition;
  if (tint) shot.tint = tint;
  if (addFx) {
    shot.fx = [...new Set([...(shot.fx ?? []), ...addFx.split(",").filter(Boolean)])];
  }
  if (removeFx) {
    const rm = new Set(removeFx.split(",").filter(Boolean));
    shot.fx = (shot.fx ?? []).filter((f: string) => !rm.has(f));
  }

  const parsed = StorySchema.safeParse(raw);
  if (!parsed.success) {
    console.error("Edit rejected by StorySchema validation:", parsed.error.issues);
    process.exit(1);
  }
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
  console.log(`Updated shot ${shotIndex} in ${file} (schema validated OK!)`);
  process.exit(0);
}
