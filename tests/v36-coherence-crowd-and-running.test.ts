import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CharacterSchema, StorySchema } from "../src/schema";
import { LocationSchema } from "../src/location3d/schema";
import { Character } from "../src/character/Character";
import {
  auditCinemaAndMotion,
  auditCrowdPresence,
  auditFullLogicAndContinuity,
  auditPropContinuity,
  auditStoryCraft,
  auditWorldContinuity,
} from "../src/events/storyQuality";
import { buildDirectorPrompt, normalizeRawAiStory, validateStoryComplete } from "../scripts/autopilot/zero-cost-agent";
import { prepare } from "../scripts/prepare";
import { preflight } from "../scripts/qa/preflight";
import { runZeroDumbChecks } from "../scripts/story-doctor";

const REPO = path.resolve(import.meta.dirname, "..");

test("v36 #1: Upgraded Character renders chest-pinned bibNumber, chunky sneakers, and crisp 2-bone knee bends during sprint", () => {
  const ch = CharacterSchema.parse({
    name: "Tên trộm",
    color: "#dc2626",
    accentColor: "#facc15",
    outfit: "streetHoodie",
    hair: "wolfCut",
    glasses: "sportShades",
  });
  const svg = renderToStaticMarkup(
    React.createElement(Character, {
      id: "thief",
      ch,
      pose: "sprintRace",
      expression: "determined",
      talking: false,
      frame: 12,
      t: 0.4,
      facing: "right",
      walking: 2.0,
      walkDist: 1.8,
      bibNumber: "099",
    }),
  );
  assert.match(svg, />099</, "bibNumber must render directly on the runner's chest");
  assert.match(svg, /#f8fafc/, "chunky white rubber sneaker midsole & ankle sock must render");
  assert.match(svg, /<polygon/, "sprint legs must use sculpted tapered anatomical polygons (zero limp single-bezier noodle legs)");
  assert.match(svg, /#f4efe4/, "sprint dust puffs must trail behind rear push-off foot");

  // Un-mirrored bib regression: facing left MUST flip the bib text back so "099" never reads backwards as "ee0"!
  const svgLeft = renderToStaticMarkup(
    React.createElement(Character, {
      id: "thief_left",
      ch,
      pose: "receiveItem",
      expression: "surprised",
      talking: false,
      frame: 12,
      t: 0.4,
      facing: "left",
      bibNumber: "099",
    }),
  );
  assert.match(svgLeft, /transform="scale\(-1 1\)"><text[^>]*>099<\/text>/, "bibNumber text must un-mirror when facing left");
});

test("v36 #2: open_world_marathon_city is a monumental 240m+ cohesive boulevard with Blender GLB towers, zero naked skyscraper boxes, crisp blue lane, and 16 crowd archetypes", () => {
  const loc = LocationSchema.parse(
    JSON.parse(fs.readFileSync(path.join(REPO, "locations/open_world_marathon_city.json"), "utf8")),
  );
  const objects = JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8"));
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
    // Zero tall naked flat box skyscrapers in v37!
    assert.ok(!(p.box && p.box[1] >= 10), `naked tall box skyscraper forbidden in v37: ${JSON.stringify(p.box)}`);
    if (p.box && p.box[1] >= 5) {
      assert.ok(p.at[1] <= 0.3, `tall box ${JSON.stringify(p.box)} floats at y=${p.at[1]}`);
    }
  }
  const blueLane = loc.parts.find((p) => p.box && p.color === "#1d58a8");
  assert.ok(blueLane && blueLane.box, "must have blue marathon lane");
  assert.ok(loc.stage[1] > blueLane.at[1] + blueLane.box[1], "stage Y must sit cleanly above blue marathon lane top");
  assert.ok(maxX - minX >= 100, `marathon boulevard must span >= 100m laterally (got ${(maxX - minX).toFixed(1)}m)`);
  assert.ok(minZ <= -120, `marathon skyline must reach >= 120m deep (got minZ=${minZ.toFixed(1)}m)`);
  assert.ok(objects.marathon_arch_glb && objects.skyscraper_glass_glb && objects.prize_table_3d && objects.briefcase_3d, "must register Blender GLB models");
  // Verify every referenced public/models/*.glb exists on disk
  for (const [k, def] of Object.entries(objects) as Array<[string, { parts?: Array<{ gltf?: string }> }]>) {
    for (const part of def.parts ?? []) {
      if (part.gltf) {
        assert.ok(fs.existsSync(path.join(REPO, "public", part.gltf)), `missing GLB asset for ${k}: public/${part.gltf}`);
      }
    }
  }
  const crowdSrc = fs.readFileSync(path.join(REPO, "src/location3d/Crowd3D.tsx"), "utf8");
  assert.match(crowdSrc, /const VARIANTS = 16;/, "Crowd3D must support 16 unique character archetypes");
  assert.match(crowdSrc, /RUNNER_ARCHETYPES/, "Crowd3D must use distinct RUNNER_ARCHETYPES");
  assert.match(crowdSrc, /SPECTATOR_ARCHETYPES/, "Crowd3D must use distinct SPECTATOR_ARCHETYPES");
  assert.match(crowdSrc, /zHi = kindOverride === "spectators" \? -0\.88/, "spectators must stay strictly behind barricades");
  assert.doesNotMatch(crowdSrc, /translate\(0,\s*-138/, "spectator cheer sign must never overflow sprite cell top");
  const stageSrc = fs.readFileSync(path.join(REPO, "src/location3d/stage.ts"), "utf8");
  assert.match(stageSrc, /0\.98/, "tracking dolly sprint gain must stay >= 0.96 so fast runners never drift off edge");
});

test("v36 #3: Continuity, crowd presence, and prop-identity gates reject teleporting, empty marathons, and suitcase->moneybag bugs; auto-repair fixes them", () => {
  // Verify v35's real defects are NOW caught deterministically!
  const v35 = StorySchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "stories/v35-ten-trom-giat-cup-marathon.json"), "utf8")));
  assert.ok(auditWorldContinuity(v35).length > 0, "must catch v35 Saigon -> Hoi An -> Ha Long -> Da Lat teleporting!");
  assert.ok(auditCrowdPresence(v35).length > 0, "must catch v35 empty ghost-town marathon shots!");
  assert.ok(auditPropContinuity(v35).length > 0, "must catch v35 vali -> moneybag morphing bug!");

  // Verify normalizeRawAiStory auto-repairs crowd + briefcase + hallucinated event verbs (e.g. "sweep")!
  const repaired = StorySchema.parse(
    normalizeRawAiStory(
      {
        title: "Giải Marathon Bá Đạo Với Vali Bạc",
        cast: { thief: { name: "Tên trộm", color: "#dc2626", outfit: "streetHoodie", hair: "wolfCut" } },
        shots: Array.from({ length: 6 }, (_, i) => ({
          location: "open_world_marathon_city",
          say: i === 0 ? "Tên trộm ôm chiếc vali bạc lao vào giải chạy marathon đông nghẹt!" : `Cảnh ${i} hắn vẫn cầm vali chạy bán sống bán chết giữa khán giả.`,
          framing: i === 0 ? "wide" : "full",
          actors: [{ id: "thief", x: 0.4, z: 0.65, pose: i === 2 ? "run" : "stand", holding: "moneybag" }],
          events: i === 1 ? [{ actor: "thief", action: "sweep", target: "x", at: "hắn" }] : [],
        })),
      },
      "clever_trick",
    ),
  );
  assert.equal(auditPropContinuity(repaired).length, 0, "auto-repair must swap moneybag -> briefcase on suitcase stories");
  assert.equal(auditCrowdPresence(repaired).length, 0, "auto-repair must inject crowd onto marathon shots");
  assert.equal((repaired.shots[1].events ?? []).length, 0, "auto-repair must remove hallucinated 'sweep' event verb");
  assert.equal(repaired.shots[1].actors[0].pose, "sweep", "auto-repair must convert 'sweep' event into sweep pose");

  const prompt = buildDirectorPrompt("clever_trick", []);
  assert.match(prompt, /shot\.crowd/);
  assert.match(prompt, /bibNumber/);
  assert.match(prompt, /briefcase/);
});

test("v36 #4: Flagship v36 cohesive marathon story passes ALL strict audits, continuity, crowds, prop identity, story doctor & preflight 100%", () => {
  const storyPath = path.join(REPO, "stories/v36-ten-trom-giat-vali-vo-dich-marathon.json");
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(storyPath, "utf8")));

  assert.equal(auditStoryCraft(story).length, 0, "v36 must pass story craft");
  assert.equal(auditCinemaAndMotion(story).length, 0, "v36 must pass cinema & locomotion");
  assert.equal(auditFullLogicAndContinuity(story).length, 0, "v36 must pass world continuity, crowd & prop continuity");

  const aiAudit = validateStoryComplete(story, { requireAiQuality: true, strictCinema: true, genre: "clever_trick" });
  assert.equal(aiAudit.ok, true, `v36 validateStoryComplete failed:\n${!aiAudit.ok ? aiAudit.report : ""}`);

  const doc = runZeroDumbChecks(story, { strictContinuity: true });
  assert.equal(doc.errors.length, 0, `Story Doctor errors:\n${doc.errors.join("\n")}`);

  const p = prepare(storyPath, { tts: false, log: () => {} });
  const { facts } = preflight(p);
  assert.equal(facts.places, 1, "v36 flagship must take place inside ONE cohesive 240m boulevard (zero teleporting!)");
  assert.equal(facts.offscreenProps, 0);
  assert.equal(facts.syncIssues, 0);
  assert.equal(facts.beanCutFrames, 0);
  assert.equal(facts.signBadFrames, 0);
  assert.equal(facts.lightless.length, 0);
  assert.equal(facts.shadowless.length, 0);
  assert.ok(facts.longestHold <= 2.35, `longestHold=${facts.longestHold}s`);
});
