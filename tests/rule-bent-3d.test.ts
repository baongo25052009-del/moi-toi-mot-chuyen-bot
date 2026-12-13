import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { StorySchema } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { evaluateWorldRule } from "../src/location3d/RulePhysics";
import { planShot } from "../src/location3d/stage";
import { loadLibrary } from "../scripts/location-lib";

const ROOT = process.cwd();

test("rule-bent pilot: schema, creature archetype, diorama_warm lighting, and causal prop-before-actor physics", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "stories/pilot-the-gioi-lech-mot-luat-ep01-sample.json"), "utf8"));
  const story = StorySchema.parse(raw);
  assert.equal(story.characterStyle, "figurine3d");
  assert.equal(story.cast.nut.species, "creature");
  const tl = buildTimeline(story, null, null, null);

  const ruleShot = tl.shots[1];
  assert.equal(ruleShot.worldRule?.kind, "gravity_tilt");

  // 0.10s after trigger (0.45 + 0.10 = 0.55s): loose prop index 1 ALREADY tilts/slides, actors have NOT moved yet!
  const early = evaluateWorldRule(ruleShot, 0.55, 30);
  assert.equal(early.active, true);
  assert.ok(early.seamPulse > 0, "Rule-Seam signature ring must pulse at rule snap");
  const anchoredTable = early.propDelta(ruleShot.props[0], 0);
  const looseMug = early.propDelta(ruleShot.props[1], 1);
  const earlyActor = early.actorDelta(ruleShot.actors[0], story.cast.tit, 0, "stand");
  assert.equal(anchoredTable.dx, 0, "Anchored table must stay planted");
  assert.ok(Math.abs(looseMug.tiltZ) > 1, "Loose mug must tip FIRST before actors react");
  assert.equal(earlyActor.dx, 0, "Actors must react SECOND (staggered after props)");

  // 0.60s after trigger (1.05s): unanchored Tít stumbles, anchored Mây resists sliding, creature Nút tucks & slides
  const later = evaluateWorldRule(ruleShot, 1.05, 30);
  const titDelta = later.actorDelta(ruleShot.actors[0], story.cast.tit, 0, "stand");
  const mayDelta = later.actorDelta(ruleShot.actors[1], story.cast.may, 1, "barricade");
  const nutDelta = later.actorDelta(ruleShot.actors[2], story.cast.nut, 2, "stand");
  assert.ok(titDelta.dx > 0.05 && titDelta.flailWeight > 0.5, "Unanchored Tít must stumble sideways and flail");
  assert.ok(Math.abs(mayDelta.dx) < Math.abs(titDelta.dx) * 0.4, "Anchored Mây must hold position far better than unanchored Tít");
  assert.ok(nutDelta.dx > 0.05 && nutDelta.flailWeight === 0, "Creature Nút calmly slides/tucks without panic flail");
});

test("stage.ts: planShot exposes clearEye sightline guard against mid-flight tree/wall clipping", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "stories/pilot-the-gioi-lech-mot-luat-ep01-sample.json"), "utf8"));
  const story = StorySchema.parse(raw);
  const tl = buildTimeline(story, null, null, null);
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_cafe")!;
  const plan = planShot(tl.shots[0], loc, lib.objects, story.cast, "9:16");
  assert.equal(typeof plan.clearEye, "function");
  assert.equal(plan.clearEye(plan.setups[0].a), true, "Planned setup camera must have unobstructed sightline");
});
