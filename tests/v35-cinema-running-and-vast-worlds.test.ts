import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ActorSchema, CharacterSchema, StorySchema } from "../src/schema";
import { LocationSchema, ObjectsSchema } from "../src/location3d/schema";
import { buildTimeline } from "../src/timeline";
import { resolveActors } from "../src/scene/actorState";
import { Character } from "../src/character/Character";
import { rightHand } from "../src/location3d/aim";
import { planShot, shotView } from "../src/location3d/stage";
import { auditCinemaAndMotion, auditStoryCraft } from "../src/events/storyQuality";
import { normalizeRawAiStory, validateStoryComplete, buildDirectorPrompt } from "../scripts/autopilot/zero-cost-agent";
import { prepare } from "../scripts/prepare";
import { preflight } from "../scripts/qa/preflight";
import { runZeroDumbChecks } from "../scripts/story-doctor";

const REPO = path.resolve(import.meta.dirname, "..");

test("v35 #1: Ground-locked running physics compute real metres travelled and drive athletic sprint lean + stride", () => {
  const story = StorySchema.parse({
    title: "Kiểm thử chạy thật bám mặt đất",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: { runner: { name: "Tên trộm", color: "#dc2626", outfit: "streetHoodie", hair: "wolfCut" } },
    shots: [
      {
        location: "open_world_hoian_lantern_river",
        say: "Hắn bung hết tốc lực chạy dọc đại lộ ven sông!",
        actors: [
          ActorSchema.parse({ id: "runner", x: -1.5, moveTo: 2.1, z: 0.56, pose: "sprintRace", facing: "right" }),
        ],
      },
    ],
  });
  const tl = buildTimeline(story, null, null, null);
  const s = tl.shots[0];
  const st0 = resolveActors(s, { horizon: 1000 }, 0, s.duration, 30)[0];
  const stMid = resolveActors(s, { horizon: 1000 }, Math.floor(s.duration * 0.5), s.duration, 30)[0];
  const stEnd = resolveActors(s, { horizon: 1000 }, s.duration, s.duration, 30)[0];

  assert.ok(stMid.walkDistMetres > 5.0, `mid-run should have travelled >5m, got ${stMid.walkDistMetres.toFixed(2)}m`);
  assert.ok(Math.abs(stEnd.walkDistMetres - 3.6 * 4.2) < 0.05, `end walkDistMetres should equal 15.12m, got ${stEnd.walkDistMetres.toFixed(2)}m`);
  assert.ok(stMid.walking >= 1.6, `sprinting should have walking >= 1.6, got ${stMid.walking}`);
  assert.equal(stEnd.walking, 0, "reaching moveTo must stop legs cleanly (zero stomping in place)");
  assert.ok(st0.walkDistMetres < 0.01);

  const rigRun = rightHand({ pose: "run", t: 0.5, walking: 1.9, walkDist: 3.1, facing: "right" });
  assert.ok(rigRun.tilt >= 20, `athletic run forward lean must be >= 20 deg, got ${rigRun.tilt.toFixed(1)}`);

  const ch = CharacterSchema.parse(story.cast.runner);
  const svgA = renderToStaticMarkup(
    React.createElement(Character, {
      id: "runner", ch, pose: "run", expression: "determined", talking: false,
      frame: 20, t: 0.67, facing: "right", walking: 1.9, walkDist: 1.2,
    }),
  );
  const svgB = renderToStaticMarkup(
    React.createElement(Character, {
      id: "runner", ch, pose: "run", expression: "determined", talking: false,
      frame: 20, t: 0.67, facing: "right", walking: 1.9, walkDist: 2.0,
    }),
  );
  assert.notEqual(svgA, svgB, "advancing ground walkDist must visibly advance sprint stride");
  assert.match(svgA, /#f4efe4/, "sprinting character must render crisp trailing dust puffs");
});

test("v35 #2: True Ricks Clips camera angles (worm/low/high/bird/ots/dutch) and real tracking dolly work even with 3D world signs", () => {
  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  const hoian = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/open_world_hoian_lantern_river.json"), "utf8")));

  const story = StorySchema.parse({
    title: "Kiểm thử góc quay điện ảnh và máy quay tracking",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: {
      a: { name: "Tên trộm", color: "#dc2626", outfit: "streetHoodie", hair: "wolfCut" },
      b: { name: "Viên cảnh sát", color: "#1d4ed8", outfit: "policeVn", hair: "short", hat: "cap" },
    },
    shots: [
      { location: "open_world_hoian_lantern_river", say: "Góc thấp sát đất ngước lên bầu trời rộng lớn!", framing: "medium", camAngle: "worm", lens: "ultraWide", actors: [{ id: "a", x: 0.5, z: 0.56, pose: "hero" }] },
      { location: "open_world_hoian_lantern_river", say: "Góc cao từ trên trời nhìn xuống đại lộ ven sông!", framing: "wide", camAngle: "bird", lens: "wide", actors: [{ id: "a", x: 0.5, z: 0.56, pose: "stand" }] },
      { location: "open_world_hoian_lantern_river", say: "Góc qua vai nghiêng ba phần tư đối mặt căng thẳng!", framing: "medium", camAngle: "ots", actors: [{ id: "a", x: 0.34, z: 0.56, pose: "talk", facing: "right" }, { id: "b", x: 0.68, z: 0.54, pose: "crossed", facing: "left" }] },
      { location: "open_world_hoian_lantern_river", say: "Góc nghiêng kịch tính khi mọi thứ đảo lộn!", framing: "medium", camAngle: "dutch", actors: [{ id: "a", x: 0.5, z: 0.56, pose: "shockJump" }] },
      { location: "open_world_hoian_lantern_river", say: "Máy quay lia theo sát nhân vật chạy mười lăm mét dọc bờ sông!", framing: "wide", camera: "tracking", camAngle: "low", lens: "wide", actors: [{ id: "a", x: 0.8, moveTo: 4.4, z: 0.56, pose: "sprintRace", facing: "right" }] },
    ],
  });
  const tl = buildTimeline(story, null, null, null);
  const pWorm = planShot(tl.shots[0], hoian, objs, story.cast);
  const pBird = planShot(tl.shots[1], hoian, objs, story.cast);
  const pOts = planShot(tl.shots[2], hoian, objs, story.cast);
  const pDutch = planShot(tl.shots[3], hoian, objs, story.cast);
  const pTrack = planShot(tl.shots[4], hoian, objs, story.cast);

  assert.ok(pWorm.setups[0].a.el <= -8, `worm angle must look upward (el <= -8), got ${pWorm.setups[0].a.el.toFixed(1)}`);
  assert.ok(pBird.setups[0].a.el >= 28, `bird angle must look steeply down (el >= 28), got ${pBird.setups[0].a.el.toFixed(1)}`);
  assert.ok(Math.abs(pOts.setups[0].a.az) >= 26, `ots angle must pick strong oblique azimuth (|az| >= 26), got ${pOts.setups[0].a.az.toFixed(1)}`);
  assert.ok(Math.abs(pDutch.setups[0].a.roll) >= 7.0, `dutch angle must tilt horizon (|roll| >= 7), got ${pDutch.setups[0].a.roll.toFixed(1)}`);

  const vStart = shotView(tl.shots[4], pTrack, 0);
  const vEnd = shotView(tl.shots[4], pTrack, tl.shots[4].duration - 1);
  const camTravelM = Math.hypot(vEnd.from[0] - vStart.from[0], vEnd.from[2] - vStart.from[2]);
  assert.ok(camTravelM >= 10.0, `tracking camera must physically dolly >= 10m even in worlds with 3D signs (got ${camTravelM.toFixed(2)}m)`);
  // Every sampled frame of a wide tracking shot (including Setup 0!) must keep the runner strictly "in" frame — zero empty tracking frames!
  for (const frac of [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1]) {
    const f = Math.min(tl.shots[4].duration - 1, Math.round((tl.shots[4].duration - 1) * frac));
    const bs = pTrack.beans(shotView(tl.shots[4], pTrack, f), f);
    assert.equal(bs[0], "in", `wide tracking runner must be strictly 'in' frame at frac=${frac} (f=${f}), got '${bs[0]}'`);
  }
});

test("v35 #3: All 4 flagship Vietnamese open worlds span monumental 140-210m cinema depth and towering landmarks", () => {
  const worlds = [
    "open_world_hoian_lantern_river",
    "open_world_saigon_rooftop_skyline",
    "open_world_halong_floating_village",
    "open_world_dalat_pine_villa",
  ];
  for (const name of worlds) {
    const loc = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, `locations/${name}.json`), "utf8")));
    let minX = Infinity, maxX = -Infinity, minZ = Infinity;
    for (const p of loc.parts) {
      const count = p.repeat?.count ?? 1;
      const step = p.repeat?.step ?? [0, 0, 0];
      for (let i = 0; i < count; i++) {
        const x = p.at[0] + step[0] * i;
        const z = p.at[2] + step[2] * i;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
      }
    }
    assert.ok(maxX - minX >= 90, `${name} must span >= 90m laterally (got ${(maxX - minX).toFixed(1)}m)`);
    assert.ok(minZ <= -130, `${name} must reach >= 130m deep horizon (got minZ=${minZ.toFixed(1)}m)`);
  }
});

test("v35 #4: auditCinemaAndMotion rejects run-in-place, flat angles, and preachy morals; normalizeRawAiStory auto-repairs them; flagship v35 marathon story passes 100%", () => {
  const bad = StorySchema.parse({
    title: "Kiểm thử lỗi dặm chân và góc quay phẳng",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: { a: { name: "Tên trộm", color: "#dc2626", outfit: "streetHoodie", hair: "wolfCut" } },
    shots: Array.from({ length: 6 }, (_, i) => ({
      location: "open_world_hoian_lantern_river",
      say: i === 5 ? "Từ hôm đó cả phố hết sạch trộm cắp và đó là bài học đắt giá!" : `Cảnh số ${i} tên trộm chạy dặm chân tại chỗ trên phố.`,
      camAngle: "eye" as const,
      actors: [{ id: "a", x: 0.4, moveTo: i === 1 ? 0.44 : undefined, z: 0.56, pose: i === 1 ? "run" as const : "stand" as const }],
    })),
  });
  const badCodes = new Set(auditCinemaAndMotion(bad).map((x) => x.code));
  assert.ok(badCodes.has("RUN_IN_PLACE_BUG"), "must reject run-in-place (< 1.2m)");
  assert.ok(badCodes.has("FLAT_CAMERA_ANGLES"), "must reject flat all-eye camera angles");
  assert.ok(badCodes.has("PREACHY_MORAL_ENDING"), "must reject preachy fairy-tale ending");

  // normalizeRawAiStory auto-upgrades run-in-place + diversifies flat angles!
  const repaired = StorySchema.parse(normalizeRawAiStory(bad, "clever_trick"));
  const repairedCodes = new Set(auditCinemaAndMotion(repaired).map((x) => x.code));
  assert.equal(repairedCodes.has("RUN_IN_PLACE_BUG"), false, "normalizeRawAiStory must convert run-in-place to real tracking sprint");
  assert.equal(repairedCodes.has("FLAT_CAMERA_ANGLES"), false, "normalizeRawAiStory must diversify flat camera angles");
  assert.equal(repaired.shots[1].camera, "tracking");

  const prompt = buildDirectorPrompt("clever_trick", []);
  assert.match(prompt, /CẤM DẶM CHÂN TẠI CHỖ/);
  assert.match(prompt, /ít nhất 5 góc máy khác nhau/);

  // Flagship v35 story full validation
  const storyPath = path.join(REPO, "stories/v35-ten-trom-giat-cup-marathon.json");
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(storyPath, "utf8")));
  assert.equal(auditStoryCraft(story).length, 0, "v35 flagship must have 0 story craft issues");
  assert.equal(auditCinemaAndMotion(story).length, 0, "v35 flagship must have 0 cinema/locomotion issues");

  const aiAudit = validateStoryComplete(story, { requireAiQuality: true, strictCinema: false, genre: "clever_trick" });
  assert.equal(aiAudit.ok, true, `v35 validateStoryComplete failed:\n${!aiAudit.ok ? aiAudit.report : ""}`);

  const doctor = runZeroDumbChecks(story);
  assert.equal(doctor.errors.length, 0, `Story Doctor errors: ${doctor.errors.join("\n")}`);

  const p = prepare(storyPath, { tts: false, log: () => {} });
  const { facts } = preflight(p);
  assert.equal(facts.places, 4, "v35 flagship must showcase all 4 massively expanded worlds");
  assert.equal(facts.offscreenProps, 0);
  assert.equal(facts.syncIssues, 0);
  assert.equal(facts.beanCutFrames, 0);
  assert.equal(facts.signBadFrames, 0);
  assert.equal(facts.lightless.length, 0);
  assert.equal(facts.shadowless.length, 0);
  assert.ok(facts.longestHold <= 2.35, `longestHold=${facts.longestHold}s`);
});
