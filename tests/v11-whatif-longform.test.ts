import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { POSES, EXPRESSIONS, PROPS, VIDEO_FORMATS } from "../src/catalog";
import { POSE_DEFS } from "../src/character/poses";
import { rightHand } from "../src/location3d/aim";
import { canvasSize, safeZoneFor } from "../src/theme";
import { StorySchema } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { planShot, projector, shotView } from "../src/location3d/stage";
import { loadLibrary } from "../scripts/location-lib";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import {
  WHATIF_PILLARS,
  VIRAL_IDEAS,
  scaffoldWhatIfStory,
  auditLongForm,
  buildPublishPack,
  type WhatIfPillar,
} from "../scripts/whatif-studio";

test("v11 catalogs define >= 111 poses, 37 expressions, 4 What-If handheld props, and dual 9:16/16:9 formats", () => {
  assert.ok(POSES.length >= 111, `expected >= 111 poses, got ${POSES.length}`);
  assert.equal(EXPRESSIONS.length, 37);
  assert.deepEqual([...VIDEO_FORMATS], ["9:16", "16:9"]);
  for (const prop of ["moneybill", "walkietalkie", "warningnote", "flashlight_prop"] as const) {
    assert.ok((PROPS as readonly string[]).includes(prop), `missing v11 prop ${prop}`);
  }
  for (const pose of POSES) {
    assert.ok(POSE_DEFS[pose], `missing POSE_DEFS.${pose}`);
    const r = rightHand({ pose, t: 0.3, facing: "right" });
    assert.ok(r.hand.every(Number.isFinite) && r.leftRaw.every(Number.isFinite));
  }
});

test("v11 12 new What-If poses animate continuously across time without freezing", () => {
  const newPoses = [
    "handSign", "blushShy", "checkPocket", "hugSelf", "barricade", "radioTalk",
    "buildFire", "pointBrain", "chinSmug", "reachGlass", "protect", "dropMoney",
  ] as const;
  for (const pose of newPoses) {
    const a = rightHand({ pose, t: 0.05 });
    const b = rightHand({ pose, t: 0.25 });
    const moved = Math.hypot(a.handRaw[0] - b.handRaw[0], a.handRaw[1] - b.handRaw[1]) +
      Math.hypot(a.leftRaw[0] - b.leftRaw[0], a.leftRaw[1] - b.leftRaw[1]);
    assert.ok(moved > 1.0, `v11 pose ${pose} should animate smoothly (moved=${moved.toFixed(2)})`);
  }
});

test("v11 world library has >= 96 locations (>= 32 open_world biomes), >= 244 objects, and zero open_world notes", () => {
  const lib = loadLibrary();
  assert.equal(lib.errors.length, 0, lib.errors.join("\n"));
  assert.ok(lib.locations.length >= 96, `expected >= 96 locations, got ${lib.locations.length}`);
  assert.ok(Object.keys(lib.objects).length >= 244, `expected >= 244 objects, got ${Object.keys(lib.objects).length}`);
  const openWorlds = lib.locations.filter((l) => l.name.startsWith("open_world_"));
  assert.ok(openWorlds.length >= 32, `expected >= 32 open_world biomes, got ${openWorlds.length}`);

  for (const name of [
    "open_world_bunker_shelter",
    "open_world_cable_car_sky",
    "open_world_desert_island",
    "open_world_zombie_apocalypse",
    "open_world_prehistoric_wild",
    "open_world_school_corridor",
  ]) {
    assert.ok(lib.locations.some((l) => l.name === name), `missing v11 biome ${name}`);
    assert.equal(lib.notes[name], undefined, `v11 biome ${name} should have zero sun notes: ${lib.notes[name]}`);
  }
});

test("v11 16:9 canvas geometry, safe zones, stage planner, and projector produce clean widescreen framing", () => {
  assert.deepEqual(canvasSize("9:16"), { w: 1080, h: 1920 });
  assert.deepEqual(canvasSize("16:9"), { w: 1920, h: 1080 });
  assert.deepEqual(canvasSize(undefined), { w: 1080, h: 1920 });
  const safe16 = safeZoneFor("16:9");
  assert.ok(safe16.right < 1920 && safe16.bottom < 1080 && safe16.bottom > 800);

  const lib = loadLibrary();
  const storyPath = path.resolve(import.meta.dirname, "../stories/whatif-giaosubut-16x9-demo.json");
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(storyPath, "utf8")));
  const tl = buildTimeline(story, null, null, null);
  const loc = lib.locations.find((l) => l.name === "open_world_school_corridor")!;
  const plan = planShot(tl.shots[0], loc, lib.objects, story.cast, "16:9");
  assert.equal(plan.format, "16:9");
  assert.equal(plan.w, 1920);
  assert.equal(plan.h, 1080);

  const view = shotView(tl.shots[0], plan, 15);
  const proj = projector(view, 1920, 1080);
  const pt = proj(plan.axes.stage);
  assert.ok(pt.depth > 0.5 && pt.x > 100 && pt.x < 1820 && pt.y > 100 && pt.y < 1080, `stage center should project cleanly into 1920x1080 (got ${pt.x.toFixed(0)},${pt.y.toFixed(0)})`);
});

test("v11 whatif-studio provides 5 pillars, 30 viral ideas, strict 16:9 scaffolds, retention audit, and >10K publish pack", () => {
  const pillars = Object.keys(WHATIF_PILLARS) as WhatIfPillar[];
  assert.equal(pillars.length, 5);
  assert.ok(VIRAL_IDEAS.length >= 30);

  for (const p of pillars) {
    const s = scaffoldWhatIfStory({ pillar: p, minutes: 8 });
    assert.equal(s.format, "16:9");
    assert.ok(s.thumbnail, `scaffold ${p} must include thumbnail config`);
    assert.ok(s.shots.length >= 6);
    const audit = auditLongForm(s);
    assert.equal(audit.findings.filter((f) => f.level === "FAIL").length, 0, `scaffold ${p} had FAIL findings`);
    assert.equal(audit.dumbBugs.errors.length, 0, `scaffold ${p} had dumb bugs: ${audit.dumbBugs.errors.join("; ")}`);
  }

  // Auditor catches boring intro & 9:16 format mismatch
  const bad = StorySchema.parse({
    title: "Test Bad",
    format: "9:16",
    cast: { a: { color: "#2d7ce6" } },
    shots: [{ say: "Xin chào các bạn hôm nay mình sẽ kể chuyện.", bg: "void", actors: [{ id: "a" }] }],
  });
  const badAudit = auditLongForm(bad);
  assert.ok(badAudit.findings.some((f) => f.level === "FAIL" && f.area === "Format"));
  assert.ok(badAudit.findings.some((f) => f.level === "FAIL" && f.area === "Hook 30 giây đầu"));

  // Publish pack includes titles, chapters, tags, and Shorts funnel
  const demoPath = path.resolve(import.meta.dirname, "../stories/whatif-giaosubut-16x9-demo.json");
  const demoStory = StorySchema.parse(JSON.parse(fs.readFileSync(demoPath, "utf8")));
  const pack = buildPublishPack(demoStory, "stories/whatif-giaosubut-16x9-demo.json");
  assert.ok(pack.includes("10.000 VIEW"));
  assert.ok(pack.includes("npm run thumb"));
  assert.ok(pack.includes("00:00"));
  assert.ok(pack.includes("PHỄU 2 VIDEO SHORTS"));
});

test("v11 flagship whatif-giaosubut-16x9-demo.json passes Schema, Zero-Dumb-Bugs, and Long-Form Audit with 0 FAILs", () => {
  const demoPath = path.resolve(import.meta.dirname, "../stories/whatif-giaosubut-16x9-demo.json");
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(demoPath, "utf8")));
  assert.equal(story.format, "16:9");
  assert.ok(story.thumbnail);
  const dumb = runZeroDumbChecks(story);
  assert.equal(dumb.errors.length, 0, `demo has dumb bugs: ${dumb.errors.join("\n")}`);
  const audit = auditLongForm(story);
  assert.equal(audit.findings.filter((f) => f.level === "FAIL").length, 0, `demo audit failed: ${JSON.stringify(audit.findings)}`);
});
