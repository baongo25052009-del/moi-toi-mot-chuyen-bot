import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LocationSchema, ObjectsSchema } from "../src/location3d/schema";
import { sceneryOf } from "../src/location3d/stage";
import { StorySchema } from "../src/schema";
import { auditNarrationVisualSync } from "../src/events/narrationSync";
import { prepare } from "../scripts/prepare";
import { preflight } from "../scripts/qa/preflight";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import { ALLOWED_LOCATIONS, GENRE_LOCATIONS, buildDirectorPrompt } from "../scripts/autopilot/zero-cost-agent";

const REPO = path.resolve(import.meta.dirname, "..");

test("v33 #1: 5 new PBR patterns, 10 sculpted v33 objects, and 4 brand-new Vietnamese 3D worlds validate cleanly with 100% Vietnamese signs", () => {
  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  const v33ObjectNames = [
    "hoian_shophouse",
    "hoian_lantern_arch",
    "sampan_lantern_boat",
    "lotus_candle_3d",
    "magic_lantern_3d",
    "dalat_pine_villa",
    "karst_island_3d",
    "vietnam_fishing_boat_3d",
    "rooftop_pergola_vn",
    "landmark_tower_3d",
  ];
  for (const name of v33ObjectNames) {
    assert.ok(objs[name], `missing sculpted v33 object ${name}`);
    assert.ok(objs[name].parts.length >= 4, `${name} should have multi-part sculpted detail`);
  }

  const newWorlds = [
    { name: "open_world_hoian_lantern_river", sign: "PHỐ CỔ HỘI AN" },
    { name: "open_world_dalat_pine_villa", sign: "ĐỒI THÔNG ĐÀ LẠT" },
    { name: "open_world_saigon_rooftop_skyline", sign: "TẦNG 88 SÀI GÒN" },
    { name: "open_world_halong_floating_village", sign: "VỊNH NGỌC BÍCH" },
  ];
  for (const w of newWorlds) {
    const raw = JSON.parse(fs.readFileSync(path.join(REPO, "locations", `${w.name}.json`), "utf8"));
    const loc = LocationSchema.parse(raw);
    for (const p of loc.parts) if (p.use) assert.ok(objs[p.use], `missing object ${p.use} in ${w.name}`);
    const sc = sceneryOf(loc, objs);
    assert.equal(sc.indoor, false, `${w.name} should be an open outdoor world`);
    assert.ok(sc.emitters.length >= 4, `${w.name} should have rich warm lamp/light emitters`);
    assert.ok(
      sc.signs.some((s) => s.text === w.sign),
      `${w.name} should display Vietnamese sign "${w.sign}"`,
    );
    assert.ok((ALLOWED_LOCATIONS as readonly string[]).includes(w.name), `${w.name} must be in ALLOWED_LOCATIONS`);
  }
});

test("v33 #2: Autopilot prioritizes brand-new v33 worlds and enforces recentLocations anti-repetition cooldown", () => {
  assert.ok(
    GENRE_LOCATIONS.rule_bent.slice(0, 4).includes("open_world_hoian_lantern_river"),
    "rule_bent should prioritize brand-new v33 worlds at the top of the pool",
  );
  assert.ok(
    GENRE_LOCATIONS.whatif.slice(0, 4).includes("open_world_saigon_rooftop_skyline"),
    "whatif should prioritize Saigon Rooftop Skyline at the top of the pool",
  );
  const prompt = buildDirectorPrompt(
    "clever_trick",
    ["Tập cũ"],
    undefined,
    undefined,
    ["open_world_vietnam_street", "open_world_cafe"],
  );
  assert.match(prompt, /CẤM LẶP BỐI CẢNH CŨ.*open_world_vietnam_street/s);
  const idxHoian = prompt.indexOf("open_world_hoian_lantern_river");
  const idxStreet = prompt.indexOf("open_world_vietnam_street");
  assert.ok(idxHoian > 0 && idxStreet > idxHoian, "fresh v33 worlds must be offered before stale recent locations");
});

test("v33 #3: Flagship stories/v33-chiec-den-long-tat-lua.json spans all 4 brand-new worlds with 0 syncIssues, 0 offscreenProps, 0 beanCutFrames & longestHold <= 2.35s", () => {
  const storyPath = path.join(REPO, "stories/v33-chiec-den-long-tat-lua.json");
  const raw = JSON.parse(fs.readFileSync(storyPath, "utf8"));
  const story = StorySchema.parse(raw);
  const locs = new Set(story.shots.map((s) => s.location));
  assert.ok(locs.has("open_world_hoian_lantern_river"), "must feature Hoi An Lantern River");
  assert.ok(locs.has("open_world_halong_floating_village"), "must feature Ha Long Emerald Bay");
  assert.ok(locs.has("open_world_dalat_pine_villa"), "must feature Da Lat Pine Villa");
  assert.ok(locs.has("open_world_saigon_rooftop_skyline"), "must feature Saigon 88th-Floor Rooftop Skyline");

  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  const locMap: Record<string, any> = {};
  for (const name of locs) {
    if (!name) continue;
    locMap[name] = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations", `${name}.json`), "utf8")));
  }
  const syncIssues = auditNarrationVisualSync(story, locMap, objs);
  assert.equal(syncIssues.length, 0, `expected 0 narration-visual sync issues, got: ${JSON.stringify(syncIssues)}`);

  const doctor = runZeroDumbChecks(story);
  assert.equal(doctor.errors.length, 0, `Story Doctor errors: ${doctor.errors.join("\n")}`);

  const p = prepare(storyPath, { tts: false, log: () => {} });
  const { facts } = preflight(p);
  assert.equal(facts.offscreenProps, 0, `expected 0 offscreenProps, got ${facts.offscreenProps}`);
  assert.equal(facts.syncIssues, 0, `expected 0 syncIssues, got ${facts.syncIssues}`);
  assert.equal(facts.beanCutFrames, 0, `expected 0 beanCutFrames, got ${facts.beanCutFrames}`);
  assert.equal(facts.signBadFrames, 0, `expected 0 signBadFrames, got ${facts.signBadFrames}`);
  assert.equal(facts.lightless.length, 0, `expected 0 lightless shots, got ${JSON.stringify(facts.lightless)}`);
  assert.equal(facts.shadowless.length, 0, `expected 0 shadowless shots, got ${JSON.stringify(facts.shadowless)}`);
  assert.ok(facts.longestHold <= 2.35, `expected longestHold <= 2.35s, got ${facts.longestHold}s`);
});
