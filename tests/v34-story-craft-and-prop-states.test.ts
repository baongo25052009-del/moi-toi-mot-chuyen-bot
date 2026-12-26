import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { StorySchema } from "../src/schema";
import { LocationSchema, ObjectsSchema } from "../src/location3d/schema";
import { buildTimeline } from "../src/timeline";
import { axesOf } from "../src/location3d/stage";
import { evaluateShotEvents } from "../src/events/kinematics";
import { articulateExtras } from "../src/location3d/articulate";
import { auditNarrationVisualSync, compileShotVisualSync } from "../src/events/narrationSync";
import { auditStoryCraft } from "../src/events/storyQuality";
import { prepare } from "../scripts/prepare";
import { preflight } from "../scripts/qa/preflight";
import { runZeroDumbChecks } from "../scripts/story-doctor";
import { buildDirectorPrompt, validateStoryComplete } from "../scripts/autopilot/zero-cost-agent";
import { PROPS } from "../src/catalog";

const REPO = path.resolve(import.meta.dirname, "..");

test("v34 #1: toggleLight and chest/vault articulation physically extinguish/ignite lanterns and close/open chests", () => {
  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  assert.ok(objs.iron_chest_3d, "iron_chest_3d sculpted decoy chest must exist in _objects.json");

  const hoian = LocationSchema.parse(
    JSON.parse(fs.readFileSync(path.join(REPO, "locations/open_world_hoian_lantern_river.json"), "utf8")),
  );
  const axes = axesOf(hoian);

  const story = StorySchema.parse({
    title: "Kiểm thử tắt bật đèn và mở rương",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: {
      thief: { name: "Tên trộm", color: "#1e293b", outfit: "streetHoodie", hair: "wolfCut" },
    },
    shots: [
      {
        location: "open_world_hoian_lantern_river",
        say: "Hắn thò tay tắt phụt chiếc đèn lồng sáng rực ngay hiên!",
        props: [
          { id: "l1", type: "magic_lantern_3d", x: 0.60, z: 0.50, scale: 0.90, glow: true, initialState: "on" },
        ],
        actors: [{ id: "thief", x: 0.36, z: 0.56, facing: "right", pose: "sneak" }],
        events: [
          { actor: "thief", action: "toggleLight", target: "l1.switch", triggerState: "off", at: "thò", contactAt: "tắt", endAt: "hiên" },
        ],
      },
      {
        location: "open_world_hoian_lantern_river",
        say: "Hắn bẻ khóa rồi bật tung nắp rương sắt cổ trên sàn!",
        props: [
          { id: "c1", type: "iron_chest_3d", x: 0.60, z: 0.50, scale: 0.82, initialState: "closed" },
        ],
        actors: [{ id: "thief", x: 0.34, z: 0.56, facing: "right", pose: "inspect" }],
        events: [
          { actor: "thief", action: "openDoor", target: "c1", at: "bẻ", contactAt: "bật", endAt: "sàn" },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, null, null, null);
  const s0 = tl.shots[0];
  const ev0 = s0.eventsResolved![0];
  const kinBefore = evaluateShotEvents(s0, axes, 0, Math.max(0, ev0.contactFrame - 4), 30);
  const kinAfter = evaluateShotEvents(s0, axes, 0, Math.min(s0.duration - 1, ev0.contactFrame + 6), 30);
  assert.equal(kinBefore.props.get(0)?.renderState.lit, 1, "Lantern must be LIT before contactFrame");
  assert.equal(kinAfter.props.get(0)?.renderState.lit, 0, "Lantern must be OFF after toggleLight contactFrame");
  assert.ok((kinAfter.props.get(0)?.renderState.smokePhase ?? -1) > 0, "Extinguished lantern must emit smoke wisp");

  const roomMeta = { hasWalls: false, ceilH: 4, wallColor: "#eee", wallTile: 1, trimColor: "#ccc" };
  const artBefore = articulateExtras(objs, [{ use: "magic_lantern_3d", at: [0, 0, 0], turn: 0, scale: 1, state: kinBefore.props.get(0)?.renderState }], roomMeta, 0);
  const artAfter = articulateExtras(objs, [{ use: "magic_lantern_3d", at: [0, 0, 0], turn: 0, scale: 1, state: kinAfter.props.get(0)?.renderState }], roomMeta, 1);
  const beforeGlowParts = artBefore.objs[artBefore.mapped[0].use].parts.filter((p) => p.glow);
  const afterGlowParts = artAfter.objs[artAfter.mapped[0].use].parts.filter((p) => p.glow);
  assert.ok(beforeGlowParts.length >= 1, "Lit lantern must have glowing silk/halo parts");
  assert.equal(afterGlowParts.length, 0, "Extinguished lantern must have ZERO glowing parts");

  const s1 = tl.shots[1];
  const ev1 = s1.eventsResolved![0];
  const chestBefore = evaluateShotEvents(s1, axes, 0, Math.max(0, ev1.contactFrame - 3), 30);
  const chestAfter = evaluateShotEvents(s1, axes, 0, s1.duration - 1, 30);
  assert.equal(chestBefore.props.get(0)?.renderState.open, 0, "Chest must start CLOSED before openDoor contact");
  assert.ok((chestAfter.props.get(0)?.renderState.open ?? 0) > 0.9, "Chest lid must swing OPEN after openDoor");

  const closedArt = articulateExtras(objs, [{ use: "iron_chest_3d", at: [0, 0, 0], turn: 0, scale: 1, state: chestBefore.props.get(0)?.renderState }], roomMeta, 0);
  const openArt = articulateExtras(objs, [{ use: "iron_chest_3d", at: [0, 0, 0], turn: 0, scale: 1, state: chestAfter.props.get(0)?.renderState }], roomMeta, 2);
  const closedLid = closedArt.objs[closedArt.mapped[0].use].parts[2];
  const openLid = openArt.objs[openArt.mapped[0].use].parts[2];
  assert.deepEqual(closedLid.turn, [-0, 0, 0], "Closed chest lid must sit flat at 0 deg");
  assert.ok(Array.isArray(openLid.turn) && openLid.turn[0] < -45, "Open chest lid must swing back beyond -45 deg");
});

test("v34 #2: auditStoryCraft & auditNarrationVisualSync reject proper-name spam, recycled key/10-billion clichés, and missing light/chest animations", () => {
  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  const locMap = {
    open_world_hoian_lantern_river: LocationSchema.parse(
      JSON.parse(fs.readFileSync(path.join(REPO, "locations/open_world_hoian_lantern_river.json"), "utf8")),
    ),
  };

  const clicheNameSpam = StorySchema.parse({
    title: "Chiếc Chìa Khóa Vàng Mười Tỷ",
    format: "9:16",
    voice: "Ngọc Huyền",
    rate: "+0%",
    cast: {
      minh: { name: "Minh", color: "#1e5ea8", outfit: "zipJacket", hair: "twoBlock" },
      mai: { name: "Mai", color: "#d97706", outfit: "aoDai", hair: "braids" },
    },
    shots: [
      { location: "open_world_hoian_lantern_river", say: "Minh đi vào tiệm thấy tờ giấy ghi tuyệt đối cấm chạm vào nút đỏ!", actors: [{ id: "minh", x: 0.36, z: 0.56, pose: "point" }], props: [{ id: "b1", type: "mystery_button_3d", x: 0.62, z: 0.52 }] },
      { location: "open_world_hoian_lantern_river", say: "Minh hít sâu rồi thổi tắt chiếc đèn lồng sáng rực ngay hiên!", actors: [{ id: "minh", x: 0.36, z: 0.56, pose: "reach" }], props: [{ id: "l1", type: "magic_lantern_3d", x: 0.60, z: 0.50, glow: true }] },
      { location: "open_world_hoian_lantern_river", say: "Mai nhìn Minh rồi thấy chiếc rương gỗ cổ khóa kín trên sàn.", actors: [{ id: "mai", x: 0.32, z: 0.56, pose: "point" }, { id: "minh", x: 0.68, z: 0.56, pose: "think" }], props: [{ id: "c1", type: "treasure_chest_3d", x: 0.50, z: 0.50 }] },
      { location: "open_world_hoian_lantern_river", say: "Cuối cùng ông chủ trao ngay chiếc chìa khóa vàng cho Mai nhận mười tỷ vì làm đúng luật!", actors: [{ id: "mai", x: 0.34, z: 0.56, pose: "cheer" }], props: [{ id: "k1", type: "key_3d", x: 0.58, z: 0.52 }, { id: "m1", type: "money_pile_3d", x: 0.64, z: 0.52 }] },
    ],
  });

  const craftIssues = auditStoryCraft(clicheNameSpam);
  const craftCodes = new Set(craftIssues.map((x) => x.code));
  assert.ok(craftCodes.has("PROPER_NAME_SPAM"), "Must reject repetitive proper-name spam (Minh/Mai)");
  assert.ok(craftCodes.has("RECYCLED_CLICHE_TROPE"), "Must reject recycled trao chìa khóa / cấm chạm nhận 10 tỷ cliché");

  const syncIssues = auditNarrationVisualSync(clicheNameSpam, locMap, objs);
  const syncCodes = new Set(syncIssues.map((x) => x.code));
  assert.ok(syncCodes.has("MISSING_LIGHT_TOGGLE_STATE"), "Must catch missing toggleLight when turning off lantern");
  assert.ok(syncCodes.has("MISSING_CONTAINER_STATE"), "Must catch missing initialState:'closed' on locked chest");

  // Also test compileShotVisualSync auto-compiles toggleLight & closed chest cleanly
  const rawLightShot: Record<string, unknown> = {
    location: "open_world_hoian_lantern_river",
    say: "Tên trộm thò tay tắt phụt chiếc đèn lồng ngay hiên!",
    actors: [{ id: "thief", x: 0.36, z: 0.56, facing: "right", pose: "sneak" }],
    props: [{ id: "l9", type: "magic_lantern_3d", x: 0.60, z: 0.50, glow: true }],
    beats: [],
    events: [],
    fx: [],
    sfx: [],
  };
  compileShotVisualSync(rawLightShot, { valid2dProps: new Set<string>(PROPS), objects: objs, locations: [locMap.open_world_hoian_lantern_river] });
  assert.ok(
    (rawLightShot.events as Array<Record<string, unknown>>).some((e) => e.action === "toggleLight" && e.triggerState === "off"),
    "compileShotVisualSync must auto-bind toggleLight off event",
  );

  // Verify buildDirectorPrompt enforces archetype narration & bans recycled clichés
  const prompt = buildDirectorPrompt("clever_trick", []);
  assert.match(prompt, /KHÔNG ĐỌC TÊN RIÊNG LẶP ĐI LẶP LẠI/);
  assert.match(prompt, /trao chìa khóa vàng/);
  assert.match(prompt, /toggleLight/);
});

test("v34 #3: Flagship comedy story stories/v34-ten-trom-va-lao-tho-ren.json has 0 name-spam, 0 clichés, 0 syncIssues, 0 offscreenProps & passes full autopilot validation", () => {
  const storyPath = path.join(REPO, "stories/v34-ten-trom-va-lao-tho-ren.json");
  const raw = JSON.parse(fs.readFileSync(storyPath, "utf8"));
  const story = StorySchema.parse(raw);

  // 0 proper-name spam & 0 recycled clichés!
  const craftIssues = auditStoryCraft(story);
  assert.equal(craftIssues.length, 0, `Expected 0 story craft issues, got: ${JSON.stringify(craftIssues)}`);

  // Passes strict AI quality validator too!
  const aiAudit = validateStoryComplete(story, { requireAiQuality: true, genre: "clever_trick" });
  assert.equal(aiAudit.ok, true, `validateStoryComplete failed:\n${!aiAudit.ok ? aiAudit.report : ""}`);

  const doctor = runZeroDumbChecks(story);
  assert.equal(doctor.errors.length, 0, `Story Doctor errors:\n${doctor.errors.join("\n")}`);

  const p = prepare(storyPath, { tts: false, log: () => {} });
  const { facts } = preflight(p);
  assert.equal(facts.places, 4, "Flagship v34 comedy must showcase all 4 brand-new Vietnamese 3D worlds");
  assert.equal(facts.offscreenProps, 0, `Expected 0 offscreenProps, got ${facts.offscreenProps}`);
  assert.equal(facts.syncIssues, 0, `Expected 0 syncIssues, got ${facts.syncIssues}`);
  assert.equal(facts.beanCutFrames, 0, `Expected 0 beanCutFrames, got ${facts.beanCutFrames}`);
  assert.equal(facts.signBadFrames, 0, `Expected 0 signBadFrames, got ${facts.signBadFrames}`);
  assert.equal(facts.lightless.length, 0, `Expected 0 lightless shots, got ${JSON.stringify(facts.lightless)}`);
  assert.equal(facts.shadowless.length, 0, `Expected 0 shadowless shots, got ${JSON.stringify(facts.shadowless)}`);
  assert.ok(facts.longestHold <= 2.35, `Expected longestHold <= 2.35s, got ${facts.longestHold}s`);
});
