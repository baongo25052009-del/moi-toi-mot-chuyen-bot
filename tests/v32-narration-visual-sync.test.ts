import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { StorySchema } from "../src/schema";
import { LocationSchema } from "../src/location3d/schema";
import { planShot, shotView } from "../src/location3d/stage";
import { buildTimeline } from "../src/timeline";
import { auditNarrationVisualSync, compileShotVisualSync } from "../src/events/narrationSync";
import { loadLibrary } from "../scripts/location-lib";
import { prepare } from "../scripts/prepare";
import { preflight } from "../scripts/qa/preflight";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import { ALLOWED_LOCATIONS, GENRE_LOCATIONS, normalizeRawAiStory } from "../scripts/autopilot/zero-cost-agent";
import { PROPS } from "../src/catalog";

test("v32 #1: stage.ts frames 1-actor + interactive hero prop cleanly INSIDE 9:16 portrait (zero off-screen button/prop cropping)", () => {
  const lib = loadLibrary();
  const bakery = lib.locations.find((l) => l.name === "open_world_vietnam_bakery_inside");
  assert.ok(bakery, "open_world_vietnam_bakery_inside.json must exist in library");

  const story = StorySchema.parse({
    title: "Kiểm thử khung nút đỏ 9:16",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: {
      khanh: { name: "Khánh", color: "#2a569e", outfit: "stripedTee", hair: "curlyPuff", glasses: "none" },
    },
    shots: [
      {
        location: "open_world_vietnam_bakery_inside",
        light: "diorama_warm",
        framing: "medium",
        camAngle: "eye",
        camera: "pushIn",
        focus: "khanh",
        say: "Bước vào gian bếp tiệm bánh bên trong, Khánh thấy một chiếc nút đỏ sáng rực trên bệ!",
        props: [{ id: "btn1", type: "mystery_button_3d", x: 0.62, z: 0.54, scale: 1.0, glow: true }],
        actors: [{ id: "khanh", x: 0.36, z: 0.56, facing: "right", pose: "point", expression: "surprised" }],
      },
    ],
  });

  const tl = buildTimeline(story, null, null, null);
  const s0 = tl.shots[0];
  const plan = planShot(s0, bakery, lib.objects, story.cast, "9:16");
  assert.ok(plan.probeProps, "Plan must expose probeProps visibility verifier");
  const midF = Math.floor(s0.duration * 0.5);
  const vis = plan.probeProps!(shotView(s0, plan, midF), midF, 0);
  assert.equal(vis[0], "in", `Hero red button prop must be fully IN frame at 9:16 portrait (got "${vis[0]}")`);
});

test("v32 #2: auditNarrationVisualSync catches missing button, missing pressButton IK, missing note text, wrong actor facing & indoor/outdoor mismatch", () => {
  const lib = loadLibrary();
  const locMap = Object.fromEntries(lib.locations.map((l) => [l.name, l]));

  const brokenStory = StorySchema.parse({
    title: "Kịch bản lỗi lệch lời-hình",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: {
      khanh: { name: "Khánh", color: "#2a569e", outfit: "stripedTee", hair: "curlyPuff", glasses: "none" },
    },
    shots: [
      {
        location: "open_world_vietnam_street",
        say: "Bước vào gian bếp bên trong, Khánh thấy một chiếc nút đỏ trên bàn.",
        actors: [{ id: "khanh", x: 0.38, z: 0.56, facing: "right", pose: "point" }],
        props: [],
      },
      {
        location: "open_world_vietnam_bakery_inside",
        say: "Trên tờ giấy dán cạnh đó ghi rõ tuyệt đối cấm chạm tay vào nút này!",
        actors: [{ id: "khanh", x: 0.38, z: 0.56, facing: "left", pose: "point" }],
        props: [{ id: "b1", type: "mystery_button_3d", x: 0.62, z: 0.54, scale: 1.0 }],
      },
      {
        location: "open_world_vietnam_bakery_inside",
        say: "Khánh đeo kính râm vào rồi nhấn thẳng vào nút đỏ thật mạnh!",
        actors: [{ id: "khanh", x: 0.38, z: 0.56, facing: "right", pose: "point" }],
        props: [{ id: "b2", type: "mystery_button_3d", x: 0.62, z: 0.54, scale: 1.0 }],
      },
    ],
  });

  const issues = auditNarrationVisualSync(brokenStory, locMap, lib.objects);
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has("MISSING_SYNC_PROP"), "Must flag missing red button prop");
  assert.ok(codes.has("LOCATION_INDOOR_OUTDOOR_MISMATCH"), "Must flag outdoor street when narration says inside kitchen");
  assert.ok(codes.has("MISSING_WRITTEN_TEXT_VISUAL"), "Must flag missing document/labeled note when narration reads note text");
  assert.ok(codes.has("WRONG_ACTOR_FACING_PROP"), "Must flag actor pointing away from prop");
  assert.ok(codes.has("MISSING_PRESS_EVENT"), "Must flag missing pressButton IK event when narration says pressing button");
  assert.ok(codes.has("MISSING_EYEWEAR_VISUAL"), "Must flag missing glasses when narration says putting on sunglasses");
});

test("v32 #3: compileShotVisualSync & normalizeRawAiStory auto-stage mystery_button_3d, pressButton IK, document insert, bakery indoor set & facing", () => {
  const lib = loadLibrary();
  const valid2d = new Set<string>(PROPS);
  const rawShot: Record<string, unknown> = {
    location: "open_world_vietnam_street",
    say: "Bước vào gian bếp tiệm bánh, trên tờ giấy dán ghi rõ cấm chạm rồi Khánh nhấn thẳng vào nút đỏ!",
    actors: [{ id: "khanh", x: 0.36, z: 0.56, facing: "left", pose: "point" }],
    props: [],
    beats: [],
    events: [],
    fx: [],
    sfx: [],
  };
  compileShotVisualSync(rawShot, { valid2dProps: valid2d, objects: lib.objects, locations: lib.locations });
  assert.equal(rawShot.location, "open_world_vietnam_bakery_inside", "Must switch outdoor street to indoor bakery set");
  assert.ok(
    (rawShot.props as Array<Record<string, unknown>>).some((p) => p.type === "mystery_button_3d"),
    "Must auto-stage waist-high 3D red button pedestal",
  );
  assert.ok(
    (rawShot.events as Array<Record<string, unknown>>).some((ev) => ev.action === "pressButton"),
    "Must auto-bind pressButton IK event",
  );
  assert.equal((rawShot.insert as Record<string, unknown>)?.type, "document", "Must auto-bind Vietnamese document insert when reading note text");
  assert.equal((rawShot.actors as Array<Record<string, unknown>>)[0].facing, "right", "Must flip actor facing toward the button prop");

  // Also verify normalizeRawAiStory preserves diegetic document inserts!
  const norm = normalizeRawAiStory(
    {
      title: "Thử insert v32",
      cast: { khanh: { name: "Khánh", color: "#2a569e", outfit: "stripedTee", hair: "curlyPuff" } },
      shots: [
        {
          location: "open_world_vietnam_bakery_inside",
          say: "Trên tờ giấy dán cạnh đó ghi rõ cấm chạm vào nút đỏ!",
          insert: { type: "document", title: "CẢNH BÁO!", color: "#facc15", lines: ["TUYỆT ĐỐI", "CẤM CHẠM!"], highlight: 1 },
          actors: [{ id: "khanh", x: 0.36, z: 0.56, facing: "right", pose: "think" }],
        },
      ],
    },
    "rule_bent",
  );
  const s0 = (norm.shots as Array<Record<string, unknown>>)[0];
  assert.equal((s0.insert as Record<string, unknown>)?.type, "document", "normalizeRawAiStory must preserve diegetic document inserts");
});

test("v32 #4: open_world_vietnam_bakery_inside.json and upgraded open_world_cafe.json are valid, 100% Vietnamese, and have zero camera-hijacking taxi loops", () => {
  const lib = loadLibrary();
  const bakeryRaw = JSON.parse(fs.readFileSync(path.resolve("locations/open_world_vietnam_bakery_inside.json"), "utf8"));
  const bakery = LocationSchema.parse(bakeryRaw);
  assert.equal(bakery.name, "open_world_vietnam_bakery_inside");
  assert.ok(bakery.parts.some((p) => p.use === "bar_counter"), "Bakery interior must feature bar_counter");
  assert.ok(bakery.parts.some((p) => p.sign && p.text === "BÁNH MÌ NÓNG"), "Bakery interior must have Vietnamese BÁNH MÌ NÓNG sign");
  assert.ok(!bakery.parts.some((p) => p.use === "piano"), "Bakery interior must NOT have a random piano");
  for (const part of bakery.parts) {
    if (part.use) assert.ok(lib.objects[part.use], `Bakery part "${part.use}" must exist in _objects.json`);
  }
  assert.ok((ALLOWED_LOCATIONS as readonly string[]).includes("open_world_vietnam_bakery_inside"));
  assert.ok(GENRE_LOCATIONS.rule_bent.includes("open_world_vietnam_bakery_inside"));

  const cafeRaw = JSON.parse(fs.readFileSync(path.resolve("locations/open_world_cafe.json"), "utf8"));
  const cafe = LocationSchema.parse(cafeRaw);
  const taxi = cafe.parts.find((p) => p.use === "taxi");
  assert.ok(!taxi?.anim, "open_world_cafe taxi must not carry a looping anim that hijacks the camera");
});

test("v32 #5: Flagship stories/v32-tiem-banh-mi-muoi-ty.json passes StorySchema, Story Doctor, 0 offscreenProps, 0 syncIssues, 0 beanCutFrames & 0 badSigns", () => {
  const storyPath = path.resolve("stories/v32-tiem-banh-mi-muoi-ty.json");
  const p = prepare(storyPath, { tts: false, log: () => {} });
  const dumb = runZeroDumbChecks(p.story);
  assert.equal(dumb.errors.length, 0, `v32 demo story must have 0 Story Doctor errors, got:\n${dumb.errors.join("\n")}`);

  const { facts, changes } = preflight(p);
  assert.equal(facts.syncIssues, 0, "v32 demo story must have 0 narration-visual sync issues");
  assert.equal(facts.offscreenProps, 0, `v32 demo story must have 0 off-screen props, got changes:\n${changes.join("\n")}`);
  assert.equal(facts.beanCutFrames, 0, "v32 demo story must have 0 cut bean frames");
  assert.equal(facts.signBadFrames, 0, "v32 demo story must have 0 bad sign frames");
  assert.equal(facts.lightless.length, 0, "v32 demo story must have 0 lightless shots");
  assert.equal(facts.shadowless.length, 0, "v32 demo story must have 0 shadowless shots");
  assert.equal(facts.hookProblems.length, 0, "v32 demo story must have 0 hook problems");
});
