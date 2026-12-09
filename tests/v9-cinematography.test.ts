import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CAMERA_MOVES, CAM_ANGLES, LENS_PRESETS, CAM_EASES, CAM_OFFSETS, CAM_SHAKES, DOF_MODES, TRANSITIONS,
} from "../src/catalog";
import { StorySchema } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { loadLibrary } from "../scripts/location-lib";
import { applyCamEase, effectiveFov, LENS_FOV, planShot, shotView } from "../src/location3d/stage";

test("v9 cinematography catalogs define full 18 camera moves, 9 angles, 5 lenses, 7 eases, 6 shakes, 5 DoF, 12 transitions", () => {
  assert.equal(CAMERA_MOVES.length, 18);
  assert.equal(CAM_ANGLES.length, 9);
  assert.equal(LENS_PRESETS.length, 5);
  assert.equal(CAM_EASES.length, 7);
  assert.equal(CAM_OFFSETS.length, 3);
  assert.equal(CAM_SHAKES.length, 6);
  assert.equal(DOF_MODES.length, 5);
  assert.equal(TRANSITIONS.length, 12);
});

test("v9 camEase curves satisfy boundary and rhythm properties (holdThenGo / goThenHold / punch)", () => {
  for (const kind of CAM_EASES) {
    assert.ok(Number.isFinite(applyCamEase(0, kind)));
    assert.ok(Number.isFinite(applyCamEase(0.5, kind)));
    assert.ok(Number.isFinite(applyCamEase(1, kind)));
  }
  assert.equal(applyCamEase(0.2, "holdThenGo"), 0, "holdThenGo stays locked during initial 35% hold");
  assert.ok(applyCamEase(0.8, "holdThenGo") > 0.5, "holdThenGo accelerates after hold");
  assert.equal(applyCamEase(0.8, "goThenHold"), 1, "goThenHold lands cleanly and holds after 65%");
  assert.ok(applyCamEase(0.3, "punch") > 0.75, "punch launches briskly");
});

test("v9 lens presets, Hitchcock dollyZoom FOV, camRoll, camAngle low/high, camOffset, locked stillness, and camShake run cleanly in 3D stage", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_rooftop_sunset")!;
  assert.ok(loc, "open_world_rooftop_sunset must exist");

  const story = StorySchema.parse({
    title: "v9 Camera Unit Test",
    loopBack: true,
    cast: { a: { color: "#2d78d0" }, b: { color: "#d8523e" } },
    shots: [
      {
        say: "Test low heroic ultraWide.",
        location: "open_world_rooftop_sunset",
        framing: "medium",
        camera: "locked",
        camAngle: "low",
        lens: "ultraWide",
        camOffset: "leftThird",
        camShake: "none",
        actors: [{ id: "a", x: 0.5, z: 0.5, pose: "hero", expression: "cool" }],
      },
      {
        say: "Test Vertigo dollyZoom with Dutch tilt and beat FOV.",
        location: "open_world_rooftop_sunset",
        framing: "close",
        camera: "dollyZoom",
        camAngle: "dutch",
        camRoll: 12,
        lens: "standard",
        camSpeed: 1.5,
        dof: "cinematic",
        motionBlur: 0.5,
        transition: "wipePass",
        transitionFrames: 10,
        actors: [{ id: "a", x: 0.5, z: 0.5, pose: "shockJump", expression: "shocked" }],
        beats: [{ at: "Vertigo", roll: -8, fov: 28, shake: "impact", rackFocus: "snap" }],
      },
      {
        say: "Test high angle telephoto portrait.",
        location: "open_world_rooftop_sunset",
        framing: "medium",
        camera: "arcRight",
        camAngle: "high",
        lens: "telephoto",
        camStart: 0.4,
        camDuration: 1.5,
        camEase: "holdThenGo",
        camShake: "handheld",
        transition: "matchCut",
        actors: [{ id: "a", x: 0.35, z: 0.5, pose: "talk", expression: "happy" }, { id: "b", x: 0.65, z: 0.5, pose: "think", expression: "neutral" }],
      },
    ],
  });

  const tl = buildTimeline(story, null, null, null);
  // 1. Locked ultraWide low angle: FOV == 72, zero jitter between consecutive frames
  const s0 = tl.shots[0];
  assert.equal(effectiveFov(s0, loc), LENS_FOV.ultraWide);
  const p0 = planShot(s0, loc, lib.objects, story.cast);
  assert.equal(p0.fov, 72);
  const v0a = shotView(s0, p0, 20);
  const v0b = shotView(s0, p0, 25);
  assert.ok(Math.abs(v0a.from[0] - v0b.from[0]) < 1e-4, "locked camera must remain stationary");

  // 2. Hitchcock dollyZoom: FOV must dynamically change across frames as distance changes
  const s1 = tl.shots[1];
  const p1 = planShot(s1, loc, lib.objects, story.cast);
  const v1Start = shotView(s1, p1, 2);
  const v1End = shotView(s1, p1, s1.duration - 2);
  assert.ok(Math.abs(v1End.fov - v1Start.fov) > 1.0, `dollyZoom must shift FOV dynamically (start=${v1Start.fov.toFixed(2)}, end=${v1End.fov.toFixed(2)})`);
  assert.ok(Math.abs(v1Start.roll) > 6, `Dutch camRoll must tilt horizon (got ${v1Start.roll.toFixed(2)})`);

  // 3. High angle telephoto: FOV == 26, camera elevation significantly higher than low angle shot
  const s2 = tl.shots[2];
  const p2 = planShot(s2, loc, lib.objects, story.cast);
  assert.equal(p2.fov, 26);
  const v2 = shotView(s2, p2, 15);
  assert.ok(v2.from[1] > v0a.from[1] + 0.5, `high angle camera Y (${v2.from[1].toFixed(2)}) should be higher than low angle (${v0a.from[1].toFixed(2)})`);
});

test("cinematography-masterclass-demo.json parses cleanly against v9 StorySchema", () => {
  const demoPath = path.resolve(import.meta.dirname, "../stories/cinematography-masterclass-demo.json");
  const raw = JSON.parse(fs.readFileSync(demoPath, "utf8"));
  const parsed = StorySchema.parse(raw);
  assert.equal(parsed.loopBack, true);
  assert.ok(parsed.shots.length >= 7);
});
