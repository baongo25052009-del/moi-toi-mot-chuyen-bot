import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { POSES, EXPRESSIONS, LIGHT_PRESETS, COLOR_GRADES, FX } from "../src/catalog";
import { POSE_DEFS, poseDefFor } from "../src/character/poses";
import { rightHand } from "../src/location3d/aim";
import { LIGHTS, LOOK, inferLightPreset } from "../src/location3d/lights";
import { GRADE_FILTERS } from "../src/scene/Scene";
import { resolveActors } from "../src/scene/actorState";
import { StorySchema } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { loadLibrary } from "../scripts/location-lib";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import { GENRE_BLUEPRINTS } from "../scripts/script-coach";

test("v10 catalogs define >= 99 poses, >= 33 expressions, >= 12 lighting presets, >= 12 color grades, and >= 45 VFX", () => {
  assert.ok(POSES.length >= 99, `expected >= 99 poses, got ${POSES.length}`);
  assert.ok(EXPRESSIONS.length >= 33, `expected >= 33 expressions, got ${EXPRESSIONS.length}`);
  assert.ok(LIGHT_PRESETS.length >= 12);
  assert.ok(COLOR_GRADES.length >= 12);
  assert.ok(FX.length >= 45);
  for (const pose of POSES) {
    assert.ok(POSE_DEFS[pose], `missing POSE_DEFS.${pose}`);
    const r = rightHand({ pose, t: 0.35, facing: "right" });
    assert.ok(r.hand.every(Number.isFinite) && r.leftRaw.every(Number.isFinite));
  }
  for (const light of LIGHT_PRESETS) {
    assert.ok(LIGHTS[light], `missing LIGHTS.${light}`);
    assert.ok(LOOK[light], `missing LOOK.${light}`);
  }
  for (const grade of COLOR_GRADES) {
    assert.ok(GRADE_FILTERS[grade], `missing GRADE_FILTERS.${grade}`);
  }
});

test("v10 multi-genre poses and live driving animate continuously across time", () => {
  for (const pose of ["shiver", "flashlight", "inspect", "unlock", "takeNotes", "jawDrop", "beg", "flex", "castSpell", "levitate", "swordSlash", "summon", "drive"] as const) {
    const a = rightHand({ pose, t: 0.05 });
    const b = rightHand({ pose, t: 0.23 });
    const moved = Math.hypot(a.handRaw[0] - b.handRaw[0], a.handRaw[1] - b.handRaw[1]) + Math.hypot(a.leftRaw[0] - b.leftRaw[0], a.leftRaw[1] - b.leftRaw[1]);
    assert.ok(moved > 1.2, `v10 pose ${pose} should animate smoothly (moved=${moved.toFixed(2)})`);
  }
});

test("v10 seated posture lock prevents 'đọc ngồi mà hình đứng' across upper-body gesture beats", () => {
  const story = StorySchema.parse({
    title: "Seated Lock Verification",
    cast: { quan: { color: "#4f81a8" }, bactai: { color: "#c96a34" } },
    shots: [
      {
        say: "Quân ngồi trên xe dụi mắt hỏi bác tài rồi đứng dậy bước đi.",
        bg: "void",
        actors: [
          { id: "quan", x: 0.3, z: 0.5, pose: "sit", expression: "sleepy", facing: "right" },
          { id: "bactai", x: 0.7, z: 0.5, seated: true, pose: "drive", expression: "neutral", facing: "right" },
        ],
        beats: [
          { at: "dụi", actor: "quan", pose: "rubEyes", expression: "surprised" },
          { at: "hỏi", actor: "quan", pose: "talk", expression: "worried" },
          { at: "bác", actor: "bactai", pose: "talk", expression: "happy" },
          { at: "đứng", actor: "quan", pose: "stand", expression: "neutral" },
        ],
      },
    ],
  });
  const tl = buildTimeline(story, null, null, null);
  const shot = tl.shots[0];
  const bRub = shot.beatsResolved[0].frame + 10;
  const bTalk = shot.beatsResolved[1].frame + 10;
  const bStand = shot.beatsResolved[3].frame + 10;

  const stRub = resolveActors(shot, { horizon: 1000 }, bRub, shot.duration, 30);
  assert.equal(stRub[0].pose, "rubEyes");
  assert.equal(stRub[0].seated, true, "quan must remain seated during rubEyes beat!");
  assert.equal(poseDefFor(stRub[0].pose, stRub[0].seated, stRub[0].seatedDrop).drop, 58);

  const stTalk = resolveActors(shot, { horizon: 1000 }, bTalk, shot.duration, 30);
  assert.equal(stTalk[0].pose, "talk");
  assert.equal(stTalk[0].seated, true, "quan must remain seated during talk beat!");
  const seatedHeadY = rightHand({ pose: "talk", seated: true, t: 0.5 }).head[1];
  const standingHeadY = rightHand({ pose: "talk", seated: false, t: 0.5 }).head[1];
  assert.ok(seatedHeadY - standingHeadY > 45, `seated head (${seatedHeadY.toFixed(1)}) must stay lowered vs standing (${standingHeadY.toFixed(1)})`);

  // Explicit stand beat unlocks seated posture when actor.seated is not forced
  const stStand = resolveActors(shot, { horizon: 1000 }, bStand, shot.duration, 30);
  assert.equal(stStand[0].pose, "stand");
  assert.equal(stStand[0].seated, false, "explicit stand beat should allow standing up");
  assert.equal(stStand[1].seated, true, "driver with seated:true remains seated across talk beat");
});

test("v10 world library has 90 locations (26 open_world biomes), 226 objects, and auto-detects horror_moon & fantasy_aurora", () => {
  const lib = loadLibrary();
  assert.equal(lib.errors.length, 0, lib.errors.join("\n"));
  assert.ok(lib.locations.length >= 90, `expected >= 90 locations, got ${lib.locations.length}`);
  assert.ok(Object.keys(lib.objects).length >= 226, `expected >= 226 objects, got ${Object.keys(lib.objects).length}`);
  const openWorlds = lib.locations.filter((l) => l.name.startsWith("open_world_"));
  assert.ok(openWorlds.length >= 26, `expected >= 26 open_world biomes, got ${openWorlds.length}`);

  const darkForest = lib.locations.find((l) => l.name === "open_world_dark_forest")!;
  const magicPortal = lib.locations.find((l) => l.name === "open_world_magic_portal")!;
  assert.ok(darkForest && magicPortal);
  assert.equal(inferLightPreset(darkForest), "horror_moon");
  assert.equal(inferLightPreset(magicPortal), "fantasy_aurora");
});

test("v10 Zero-Dumb-Bug detector catches B02 bugs and clears v10 flagship demos with 0 errors", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const oldB02 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(root, "stories/ngu-quen-tren-xe-buyt.json"), "utf8")));
  const oldRes = runZeroDumbChecks(oldB02);
  assert.ok(oldRes.errors.length >= 2, "must catch Shot 0 empty actors and steeringwheel back-to-back errors in original B02");
  assert.ok(oldRes.warnings.length >= 3, "must catch missing quote/talking warnings in original B02");
  assert.ok(oldRes.motionRisk.length >= 1, "must flag low-motion drift repetition risk in original B02");

  const demoV10 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(root, "stories/multi-genre-v10-demo.json"), "utf8")));
  const demoRes = runZeroDumbChecks(demoV10);
  assert.equal(demoRes.errors.length, 0, demoRes.errors.join("\n"));
  assert.equal(demoRes.warnings.length, 0, demoRes.warnings.join("\n"));
  assert.equal(demoRes.motionRisk.length, 0, demoRes.motionRisk.join("\n"));

  const b02Fix = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(root, "stories/b02-rewritten-masterclass.json"), "utf8")));
  const fixRes = runZeroDumbChecks(b02Fix);
  assert.equal(fixRes.errors.length, 0, fixRes.errors.join("\n"));
  assert.equal(fixRes.warnings.length, 0, fixRes.warnings.join("\n"));
  assert.equal(fixRes.motionRisk.length, 0, fixRes.motionRisk.join("\n"));
});

test("v10 script-coach defines all 6 real-life genre blueprints", () => {
  assert.deepEqual(Object.keys(GENRE_BLUEPRINTS).sort(), ["comedy", "fantasy", "heartwarming", "horror", "mystery", "surprise"]);
});
