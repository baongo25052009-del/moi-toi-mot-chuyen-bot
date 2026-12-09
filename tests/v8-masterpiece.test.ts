import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { POSES, EXPRESSIONS, LIGHT_PRESETS, COLOR_GRADES } from "../src/catalog";
import { POSE_DEFS } from "../src/character/poses";
import { rightHand } from "../src/location3d/aim";
import { LIGHTS, LOOK, inferLightPreset } from "../src/location3d/lights";
import { StorySchema } from "../src/schema";
import { LocationSchema } from "../src/location3d/schema";

test("all 79 poses in catalog have valid POSE_DEFS and finite rightHand outputs", () => {
  assert.ok(POSES.length >= 79);
  for (const pose of POSES) {
    assert.ok(POSE_DEFS[pose], `missing POSE_DEFS entry for ${pose}`);
    const r0 = rightHand({ pose, t: 0.25, facing: "right" });
    const r1 = rightHand({ pose, t: 0.55, facing: "front" });
    assert.ok(r0.hand.every(Number.isFinite) && r0.leftRaw.every(Number.isFinite), `non-finite rig for ${pose}`);
    assert.ok(r1.hand.every(Number.isFinite) && r1.leftRaw.every(Number.isFinite), `non-finite rig for ${pose}`);
  }
});

test("v8 animated action poses visibly move across time without freezing", () => {
  for (const pose of ["clap", "cheer", "eat", "cook", "sweep", "dance", "countMoney"] as const) {
    const a = rightHand({ pose, t: 0.05 });
    const b = rightHand({ pose, t: 0.22 });
    const distR = Math.hypot(a.handRaw[0] - b.handRaw[0], a.handRaw[1] - b.handRaw[1]);
    const distL = Math.hypot(a.leftRaw[0] - b.leftRaw[0], a.leftRaw[1] - b.leftRaw[1]);
    assert.ok(distR + distL > 1.5, `pose ${pose} should animate across time (moved ${distR + distL})`);
  }
});

test("all lighting presets and color grades are defined consistently", () => {
  assert.ok(LIGHT_PRESETS.length >= 9);
  assert.ok(COLOR_GRADES.length >= 10);
  assert.ok(EXPRESSIONS.length >= 27);
  for (const name of LIGHT_PRESETS) {
    assert.ok(LIGHTS[name], `missing LIGHTS.${name}`);
    assert.ok(LOOK[name], `missing LOOK.${name}`);
  }
});

test("inferLightPreset auto-detects sunset_crimson and emerald_mystic biomes", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const rooftop = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(root, "locations/open_world_rooftop_sunset.json"), "utf8")));
  const temple = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(root, "locations/open_world_temple_bamboo.json"), "utf8")));
  assert.equal(inferLightPreset(rooftop), "sunset_crimson");
  assert.equal(inferLightPreset(temple), "emerald_mystic");
});

test("masterpiece-openworld-demo.json parses cleanly against StorySchema", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const raw = JSON.parse(fs.readFileSync(path.join(root, "stories/masterpiece-openworld-demo.json"), "utf8"));
  const story = StorySchema.parse(raw);
  assert.ok(story.shots.length >= 7);
});
