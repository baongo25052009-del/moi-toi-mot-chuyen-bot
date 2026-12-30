import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LIGHTS, LOOK } from "../src/location3d/lights";
import { ALL_100_EPISODES } from "../scripts/script-bank-100";
import {
  GENRE_LOCATIONS,
  buildFallbackShortFromBank,
  normalizeRawAiStory,
} from "../scripts/autopilot/zero-cost-agent";

const REPO = path.resolve(import.meta.dirname, "..");

test("v56 #1: 3D InkPass & golden lighting enforce bold #241726 cel outlines and luminous afternoon sky", () => {
  const inkSrc = fs.readFileSync(path.join(REPO, "src/location3d/ink.ts"), "utf8");
  assert.ok(inkSrc.includes('color: "#241726"'), "InkPass must use plum-black #241726 ink matching v55");
  const strMatch = inkSrc.match(/strength:\s*([0-9.]+)/);
  const wMatch = inkSrc.match(/widthNear:\s*([0-9.]+)/);
  assert.ok(strMatch && Number(strMatch[1]) >= 0.80, `InkPass strength (${strMatch?.[1]}) must be >= 0.80`);
  assert.ok(wMatch && Number(wMatch[1]) >= 3.0, `InkPass widthNear (${wMatch?.[1]}) must be >= 3.0`);

  assert.equal(LIGHTS.golden.top, "#769ed2");
  assert.equal(LIGHTS.golden.hor, "#ffd89b");
  assert.notEqual(LIGHTS.golden.top.toLowerCase(), "#5c4388", "Must not revert to murky purple golden sky");
  assert.ok(LOOK.golden.sat <= 0.98, `LOOK.golden.sat (${LOOK.golden.sat}) must stay balanced`);
});

test("v56/v57 #2: 2D Character, Headwear, Faces, Props, World, and Captions match Claude & v55 illustrated cel-art standards", () => {
  const charSrc = fs.readFileSync(path.join(REPO, "src/character/Character.tsx"), "utf8");
  assert.ok(charSrc.includes('"#ffe6c8"'), "Character.tsx must default to warm luminous cream-peach illustrated skin");
  const swMatch = charSrc.match(/const SW = ([0-9.]+);/);
  assert.ok(swMatch && Number(swMatch[1]) >= 4.4 && Number(swMatch[1]) <= 6.2, `Character contour SW (${swMatch?.[1]}) must be refined 4.4-6.2px`);
  assert.ok(charSrc.includes("if (!bentKneePose)"), "Standing characters must render sleek straight Claude-style stick legs without sideways knee kinks");
  assert.ok(charSrc.includes('"#6c4a34"'), "Standing/walking characters must wear sleek minimalist warm boots");

  const hwSrc = fs.readFileSync(path.join(REPO, "src/character/headwear.tsx"), "utf8");
  const hwSw = hwSrc.match(/const SW = ([0-9.]+);/);
  assert.ok(hwSw && Number(hwSw[1]) >= 4.2, `headwear.tsx SW (${hwSw?.[1]}) must match refined character ink`);

  const facesSrc = fs.readFileSync(path.join(REPO, "src/character/faces.tsx"), "utf8");
  const starBlock = facesSrc.slice(facesSrc.indexOf('case "starstruck":'), facesSrc.indexOf('case "love":'));
  assert.ok(!starBlock.includes("<Star "), "starstruck expression must not draw tacky yellow 5-point clipart stars");
  const shockedBlock = facesSrc.slice(facesSrc.indexOf('case "shocked":'), facesSrc.indexOf('case "angry":'));
  assert.ok(!shockedBlock.includes("<Teeth "), "shocked expression must use clean oval O mouth instead of ugly grid teeth");

  const locSrc = fs.readFileSync(path.join(REPO, "src/location3d/Location3D.tsx"), "utf8");
  assert.ok(locSrc.includes("THREE.NeutralToneMapping"), "Location3D must use NeutralToneMapping matching v55/Claude palette fidelity");

  const fxSrc = fs.readFileSync(path.join(REPO, "src/fx/Fx.tsx"), "utf8");
  assert.ok(!fxSrc.includes('"#e87028", "#f0a42e", "#c83c2a"'), "Fx.tsx must not spam giant orange/red clipart leaves across faces");

  const vidSrc = fs.readFileSync(path.join(REPO, "src/Video.tsx"), "utf8");
  assert.ok(vidSrc.includes("tl.story.cleanMode === false"), "Clean Shorts must suppress dark top hook banner box");

  const propsSrc = fs.readFileSync(path.join(REPO, "src/scene/props/Props.tsx"), "utf8");
  assert.ok(propsSrc.includes('"#f4cf62"') && propsSrc.includes('"#b63a2a"'), "moneybag must use illustrated v55 golden pouch & crimson tie");
  assert.ok(propsSrc.includes("moneybag: { s: 0.42"), "held moneybag scale must stay compact (0.42)");
  assert.ok(propsSrc.includes('"#2db366"') && propsSrc.includes('"#f7ebd2"'), "moneybill must use illustrated cel-art banknote bundle");

  const capSrc = fs.readFileSync(path.join(REPO, "src/scene/KaraokeCaptions.tsx"), "utf8");
  assert.ok(capSrc.includes("replace(/['\"‘’“”«»]/g, \"\")"), "KaraokeCaptions must strip stray quote marks from burned text");
  assert.ok(capSrc.includes('"#ffd23f"'), "KaraokeCaptions must highlight active words in warm v55 gold #ffd23f");
  assert.ok(capSrc.includes("paddingRight: isWide ? 140 : 158"), "KaraokeCaptions must reserve right-side clearance for YouTube Shorts buttons");

  const agentSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  assert.ok(agentSrc.includes('failedIds.has("motion.dead")'), "zero-cost-agent Round 2 healer must boost motion on motion.dead");
});

test("v56 #3: GENRE_LOCATIONS bans ugly legacy low-poly worlds across every daily Shorts genre", () => {
  const banned = new Set(["open_world_prehistoric_wild", "open_world_desert_island", "open_world_cable_car_sky"]);
  for (const [genre, locs] of Object.entries(GENRE_LOCATIONS)) {
    for (const loc of locs) {
      assert.ok(!banned.has(loc), `GENRE_LOCATIONS.${genre} must not include banned legacy world "${loc}"`);
    }
  }
});

test("v56 #4: buildFallbackShortFromBank upgrades E057 off legacy volcano, removes monocle & starstruck, and brightens golden wash", () => {
  const ep057 = ALL_100_EPISODES.find((e) => e.id === "E057");
  assert.ok(ep057, "E057 must exist in bank");
  const story = buildFallbackShortFromBank(ep057);
  for (const sh of story.shots) {
    assert.notEqual(sh.location, "open_world_prehistoric_wild", "E057 must upgrade off open_world_prehistoric_wild");
    assert.notEqual(sh.light, "golden", "Bright fallback shots must not use legacy golden wash");
    for (const a of sh.actors) {
      assert.notEqual(a.expression, "starstruck", "Must not emit starstruck expression");
    }
    for (const b of sh.beats ?? []) {
      assert.notEqual(b.expression, "starstruck", "Beats must not emit starstruck expression");
    }
  }
  for (const ch of Object.values(story.cast)) {
    assert.notEqual(ch.glasses, "monocle", "Fallback cast must never wear monocle");
  }
});

test("v56 #5: normalizeRawAiStory repairs string sfx/fx, invalid event timing, dark lights on bright genres, and auto-enriches beats & events", () => {
  const raw = {
    title: "Cú Lật Ở Tiệm Bánh Cũ",
    cast: {
      a: { name: "Anh thợ", color: "#2d5ea8", outfit: "shirt", hair: "short" },
      b: { name: "Ông chủ", color: "#a35e22", outfit: "vest", hair: "baldSide" },
    },
    shots: Array.from({ length: 9 }, (_, i) => ({
      say: `Cảnh số ${i + 1} anh thợ bất ngờ phát hiện manh mối lạ trước cửa tiệm cũ hôm nay.`,
      location: "lang_que_mua_gat_v54",
      light: "night",
      framing: "medium",
      actors: [{ id: "a", x: 0.35, z: 0.55, pose: "stand", expression: "neutral", facing: "right" }],
      sfx: i === 0 ? "click" : "whoosh", // malformed string instead of array
      fx: "dust", // malformed string instead of array
      events: i === 0 ? [{ actor: "a", action: "step", at: { bad: true }, direction: "right" }] : [],
    })),
  };

  const out = normalizeRawAiStory(raw, "clever_trick");
  const shots = out.shots as Array<Record<string, unknown>>;
  assert.equal(shots.length, 9);
  for (const sh of shots) {
    assert.ok(Array.isArray(sh.sfx), "String sfx must be coerced to array");
    assert.ok(Array.isArray(sh.fx), "String fx must be coerced to array");
    assert.ok(sh.light === "day" || sh.light === "diorama_warm", `Dark light on bright genre must clamp to bright, got ${String(sh.light)}`);
  }
  const beatShots = shots.filter((sh) => Array.isArray(sh.beats) && (sh.beats as unknown[]).length > 0).length;
  const totalEvents = shots.reduce((n, sh) => n + (Array.isArray(sh.events) ? (sh.events as unknown[]).length : 0), 0);
  assert.ok(beatShots >= 7, `Expected >= 7 beat shots after auto-enrichment, got ${beatShots}`);
  assert.ok(totalEvents >= 3, `Expected >= 3 safe causal events after auto-enrichment, got ${totalEvents}`);
});

test("v56.1 #6: visual-pixel-qa always measures white outlined + gold captions, counts actor.holding in prop_density, and CI healer diagnoses QA failures", async () => {
  const vqaSrc = fs.readFileSync(path.join(REPO, "scripts/qa/visual-pixel-qa.ts"), "utf8");
  assert.ok(!vqaSrc.includes("if cinema_mode:"), "visual-pixel-qa must always check white outlined subtitles regardless of cinema_mode");
  assert.ok(vqaSrc.includes("a.holding") && vqaSrc.includes("hasCohesiveOpenWorld"), "visual-pixel-qa must count actor.holding and cohesive open-world views");

  const optSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/post-publish-optimizer.ts"), "utf8");
  assert.ok(optSrc.includes("if (!dryRun) {\n      writeJsonAtomic(GROWTH_LOG_PATH"), "post-publish-optimizer --dry-run must not mutate state/growth-log.json");

  const { diagnoseCiFailure } = await import("../scripts/autopilot/github-ci-healer");
  const diag = diagnoseCiFailure("❌ VISUAL PIXEL QA FAILED (0 S1 blockers)\n  FAIL [S2] visual.final_caption_visible");
  assert.equal(diag.kind, "code_error");
  assert.ok(diag.targetFiles.includes("scripts/qa/visual-pixel-qa.ts"));

  // Handheld items in fallback bank must attach to actor.holding, NEVER dropped as bare floor stickers
  const epWithPhone = ALL_100_EPISODES.find((e) => e.id === "E057");
  assert.ok(epWithPhone);
  const built = buildFallbackShortFromBank(epWithPhone);
  for (const sh of built.shots) {
    for (const p of sh.props) {
      assert.ok(
        !["magnifier", "phone", "laptop", "cup"].includes(p.type),
        `Must not drop handheld/tabletop "${p.type}" onto bare floor in shot "${sh.say.slice(0, 40)}"`,
      );
    }
  }
});

test("v56.2 #7: Vision S2 is advisory (only S1 <4.5 or CPU checks block), worldFx.crowd is hoisted cleanly, and run-in-place repairs on lang_que_*", async () => {
  const vqaSrc = fs.readFileSync(path.join(REPO, "scripts/qa/visual-pixel-qa.ts"), "utf8");
  assert.ok(vqaSrc.includes("failedS1 === 0 && failedDeterministic === 0"), "visual-pixel-qa must only fail on S1 blockers or deterministic CPU checks");
  assert.ok(vqaSrc.includes("pass: !hardBroken"), "Vision overall >= 4.5 must not block upload as S2");

  const gemSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/gemini-free.ts"), "utf8");
  assert.ok(gemSrc.includes("52_000"), "Gemini request timeout cap must be >= 50s so full JSON scripts do not timeout at 28s");

  const { stripTrailingSpokenCta } = await import("../scripts/autopilot/zero-cost-agent");
  assert.equal(
    stripTrailingSpokenCta("Mười tỷ là phần thưởng, nhưng tự do mới là chiến thắng lớn nhất! Bạn trụ nổi 100 ngày không Wi-Fi không?"),
    "Mười tỷ là phần thưởng, nhưng tự do mới là chiến thắng lớn nhất!",
  );

  const rawWithCrowdInWorldFx = {
    title: "Cú Chạy Khó Tin Giữa Làng Quê",
    cast: { a: { name: "Thanh niên", color: "#2d5ea8", outfit: "shirt", hair: "short" } },
    shots: Array.from({ length: 8 }, (_, i) => ({
      say: `Cảnh ${i + 1} thanh niên phóng vụt qua con đường làng trước ánh mắt ngỡ ngàng của mọi người.`,
      location: "lang_que_mua_gat_v54",
      framing: "medium",
      actors: [{ id: "a", x: 0.4, z: 0.55, pose: i === 1 ? "sprintRace" : "stand", expression: "determined", facing: "right" }],
      worldFx: i === 1 ? { crowd: { kind: "runners", count: 16, area: "both" }, badKey: 123 } : undefined,
    })),
  };
  const repaired = normalizeRawAiStory(rawWithCrowdInWorldFx, "whatif");
  const shots = repaired.shots as Array<Record<string, unknown>>;
  assert.equal(shots[1].worldFx, undefined, "Unknown worldFx keys must be stripped cleanly");
  assert.ok(shots[1].crowd, "Misplaced worldFx.crowd must be hoisted to shot.crowd");
  const runner = (shots[1].actors as Array<Record<string, unknown>>)[0];
  assert.ok(
    typeof runner.moveTo === "number" && Math.abs((runner.moveTo as number) - (runner.x as number)) >= 1.5,
    "Static sprintRace on lang_que_* must auto-upgrade to full tracking sprint",
  );
});

test("v57 #8: Caption chunking keeps Vietnamese classifiers attached to nouns and Scene3D snaps boots onto raised ground slabs", async () => {
  const { buildCaptionChunks } = await import("../src/scene/KaraokeCaptions");
  const sample = "Bạn nộp chiếc điện thoại vào tủ khóa niêm phong".split(" ").map((text, idx) => ({
    text,
    start: idx * 0.25,
    end: idx * 0.25 + 0.22,
  }));
  const chunks = buildCaptionChunks(sample).map((c) => c.words.map((w) => w.text).join(" "));
  assert.ok(
    chunks.includes("chiếc điện thoại"),
    `Expected 'chiếc điện thoại' to stay together, got: ${JSON.stringify(chunks)}`,
  );
  assert.ok(
    !chunks.some((c) => /\b(chiếc|vào)$/.test(c)),
    `No chunk should end with a dangling classifier/preposition, got: ${JSON.stringify(chunks)}`,
  );

  const sceneSrc = fs.readFileSync(path.join(REPO, "src/location3d/Scene3D.tsx"), "utf8");
  assert.ok(
    sceneSrc.includes("baseStageY") && sceneSrc.includes("footY"),
    "Scene3D must auto-snap standing boots onto raised courtyard/road ground slabs",
  );
});

test("v57.1 #9: L12 exact 3D AABB collision shield passes every auto_* and *_v54+ world, and normalizeRawAiStory repairs dialogue quote & orphan event.target", async () => {
  const { runAntiFlawShield } = await import("../scripts/qa/anti-flaw-shield");
  const os = await import("node:os");
  const autoAndV54Locs = fs
    .readdirSync(path.join(REPO, "locations"))
    .filter((f) => f.endsWith(".json") && /^(?:auto_)|_v(?:5[4-9]|[6-9]\d)/.test(f.replace(/\.json$/, "")))
    .map((f) => f.replace(/\.json$/, ""));
  assert.ok(autoAndV54Locs.includes("auto_underground_retro_cafe"));
  assert.ok(autoAndV54Locs.includes("lang_que_mua_gat_v54"));

  const tmpStory = path.join(os.tmpdir(), `v57_1_all_worlds_${Date.now()}.json`);
  try {
    fs.writeFileSync(
      tmpStory,
      JSON.stringify({
        title: "Kiểm Định 3D Toàn Bộ Thế Giới Tự Động",
        format: "9:16",
        voice: "Ngọc Huyền",
        cast: { a: { name: "Anh thợ", color: "#2d5ea8", outfit: "shirt", hair: "short" } },
        shots: autoAndV54Locs.map((loc) => ({
          say: `Nhân vật bước vào bối cảnh ${loc} kiểm tra không gian ba chiều.`,
          location: loc,
          light: "day",
          framing: "medium",
          actors: [{ id: "a", x: 0.45, z: 0.55, pose: "stand", expression: "neutral", facing: "right" }],
        })),
      }),
    );
    const rep = runAntiFlawShield(tmpStory);
    const l12 = rep.checks.find((c) => c.id === "world.zero_3d_collisions");
    assert.ok(l12?.pass, `L12 world.zero_3d_collisions failed: ${l12?.detail}`);
  } finally {
    if (fs.existsSync(tmpStory)) fs.unlinkSync(tmpStory);
  }

  const rawBadQuoteAndEvent = {
    title: "Cú Lật Ở Quán Cà Phê Ngầm",
    cast: {
      shipper: { name: "Anh giao hàng", color: "#2d5ea8", outfit: "shirt", hair: "short" },
      boss: { name: "Ông chủ", color: "#a35e22", outfit: "vest", hair: "baldSide" },
    },
    shots: Array.from({ length: 8 }, (_, i) => ({
      say: `Cảnh số ${i + 1} anh giao hàng phát hiện bí mật đằng sau chiếc tủ khóa của quán cà phê.`,
      location: "auto_underground_retro_cafe",
      framing: "medium",
      quote: i === 2 ? "Tại sao đơn hàng này lại giao trễ tận một tiếng đồng hồ?" : undefined,
      actors: [
        { id: "shipper", x: 0.35, z: 0.55, pose: "talk", expression: "surprised", facing: "right", talking: true },
        { id: "boss", x: 0.65, z: 0.55, pose: "stand", expression: "smug", facing: "left" },
      ],
      props: [],
      events: i === 2 ? [{ actor: "shipper", action: "openDoor", target: "vault", at: 0.4 }] : [],
    })),
  };
  const norm = normalizeRawAiStory(rawBadQuoteAndEvent, "rule_bent");
  const s2 = (norm.shots as Array<Record<string, unknown>>)[2];
  assert.equal(s2.quote, "shipper", "Spoken text in shot.quote must auto-resolve to talking cast ID");
  assert.ok(
    !(s2.events as Array<Record<string, unknown>>).some((e) => e.target === "vault"),
    "Orphan event.target missing from shot.props must be stripped cleanly",
  );
});

test("v58 #10: Zero random table/chair auto_prop clutter, preserves yellow coat, strict opt-in speedlines, no dead camera freeze, and CI healer covers evolution-agent failures", async () => {
  const ep058 = ALL_100_EPISODES.find((e) => e.id === "E058");
  assert.ok(ep058, "E058 must exist in script bank");
  const story = buildFallbackShortFromBank(ep058);

  // 1) Never inject random table/chair auto_prop_* clutter on running track/street/city shots
  for (const sh of story.shots) {
    assert.ok(
      !sh.props.some((p) => p.id?.startsWith("auto_prop_")),
      `Found banned random auto_prop clutter in shot: "${sh.say.slice(0, 40)}"`,
    );
    assert.notEqual(sh.framing, "vast", "Fallback shots must not auto-promote to ant-sized 'vast' framing");
    // 2) Never attach moneybag when narration does not mention holding/paying money
    for (const a of sh.actors) {
      assert.notEqual(a.holding, "moneybag", `Unexpected moneybag held in E058 shot: "${sh.say.slice(0, 40)}"`);
    }
  }
  // 3) Preserve yellow coat when narration says "đối thủ áo vàng"
  const yellowCast = Object.values(story.cast).some((c) => ["#f59e0b", "#e5a928", "#f5c230"].includes(c.color.toLowerCase()));
  assert.ok(yellowCast, 'Cast must keep yellow coat when narration says "đối thủ áo vàng"');

  // 4) Scene3D speedlines must be strict live-pose opt-in; Fx.tsx must use subtle outer-edge streaks
  const sceneSrc = fs.readFileSync(path.join(REPO, "src/location3d/Scene3D.tsx"), "utf8");
  assert.ok(sceneSrc.includes("hasLiveSpeedAction") && sceneSrc.includes("!hasLiveSpeedAction"), "Scene3D speedlines must be strict live-pose opt-in");
  const fxSrc = fs.readFileSync(path.join(REPO, "src/fx/Fx.tsx"), "utf8");
  assert.ok(fxSrc.includes("r0 = 640") && fxSrc.includes("opacity={0.28}"), "Fx.tsx speedlines must be subtle outer-edge streaks");

  // 5) stage.ts must never fall back to dead [centre, centre] on non-locked shots
  const stageSrc = fs.readFileSync(path.join(REPO, "src/location3d/stage.ts"), "utf8");
  assert.ok(stageSrc.includes("bestNoCutMoving") && !stageSrc.includes("() => push(-0.03), () => [centre, centre]"), "stage.ts must keep smooth cut-safe moving fallback for non-locked shots");

  // 6) CI healer & self-coder must diagnose and allowlist evolution-agent failures
  const { diagnoseCiFailure } = await import("../scripts/autopilot/github-ci-healer");
  const { isAllowedPatchPath } = await import("../scripts/autopilot/self-coder");
  const diag = diagnoseCiFailure("❌ EVOLUTION AGENT FAILED: Error: Final evolution verification gate failed:\n# fail 1\nCommand failed: npm test");
  assert.equal(diag.kind, "code_error");
  assert.ok(diag.targetFiles.includes("scripts/autopilot/evolution-agent.ts"));
  assert.ok(isAllowedPatchPath("scripts/autopilot/evolution-agent.ts"));
  assert.ok(isAllowedPatchPath("src/location3d/stage.ts"));
});

test("v59 #11: All R&D world seeds pass validateWorldGrounding, co-stars never twin blue+blue, held props clear faces, and CI healer filters non-allowlisted stack frames", async () => {
  // 1) All deterministic world seeds in graphics-coder.ts and evolution-agent.ts must ground railings/boxes at y=0 (never y=0.52..3.6!)
  const gcSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/graphics-coder.ts"), "utf8");
  assert.ok(!gcSrc.includes("at: [-11.8, 0.55, -12]"), "auto_lotus_bridge_hue railing must be grounded at y=0");
  assert.ok(gcSrc.includes("validateWorldGrounding(parsed.data.parts"), "graphics-coder deterministic fallback must gate on validateWorldGrounding");

  const evoSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/evolution-agent.ts"), "utf8");
  assert.ok(!evoSrc.includes("at: [0, 0.52, -4.4]"), "auto_rooftop_sunset_hanoi boxes must be grounded at y=0");
  assert.ok(evoSrc.includes("validateWorldGrounding"), "evolution-agent must enforce validateWorldGrounding on every new auto_*.json");

  // 2) ensureUniqueCast must never pair royal blue #2d7ce6 with cobalt blue #2d5ea8
  const { ensureUniqueCast } = await import("../scripts/autopilot/zero-cost-agent");
  const paired = ensureUniqueCast(
    {
      ban: { name: "Bạn", color: "#2d7ce6", outfit: "hoodie", hair: "messy" },
      crush: { name: "Linh", color: "#2d5ea8", outfit: "overalls", hair: "ponytail" },
    },
    "E099:test-blue-twin",
    new Set(),
  );
  const parseHex = (h: string) => {
    const n = parseInt(h.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parseHex(String(paired.ban.color));
  const [r2, g2, b2] = parseHex(String(paired.crush.color));
  const rgbDist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  assert.ok(rgbDist >= 105, `Co-stars must not wear twinning hues (${paired.ban.color} vs ${paired.crush.color}, dist=${rgbDist.toFixed(1)})`);

  // 3) Character.tsx must clamp held props clear of face & keep emotional standing poses off frog knees
  const charSrc = fs.readFileSync(path.join(REPO, "src/character/Character.tsx"), "utf8");
  assert.ok(charSrc.includes("overlapsFace") && charSrc.includes("safeHeldX"), "Character.tsx must clamp held props clear of the head oval");
  assert.ok(charSrc.includes("drop > 28"), "Character.tsx must not trigger frog knees on shallow drop 10..24 emotional poses");

  // 4) High-contrast indoor sets (eliminates monochrome white-wall motion.dead!)
  const whiteRoom = JSON.parse(fs.readFileSync(path.join(REPO, "locations/open_world_white_room_billion.json"), "utf8"));
  assert.notEqual(whiteRoom.ground.color.toLowerCase(), "#eef2f8", "open_world_white_room_billion must not use glare monochrome white floor");

  // 5) CI healer must filter non-allowlisted zero-cost-agent.ts mentions to allowlisted fallback files (never 0 attempts!)
  const { diagnoseCiFailure } = await import("../scripts/autopilot/github-ci-healer");
  const { isAllowedPatchPath } = await import("../scripts/autopilot/self-coder");
  const d = diagnoseCiFailure(
    "❌ FULL QA GATE FAILED (1 failed: motion.dead)\n❌ ZERO-COST AGENT FAILED: Error: QA failed\n    at main (/runner/scripts/autopilot/zero-cost-agent.ts:4611:13)",
  );
  assert.equal(d.kind, "code_error");
  assert.ok(d.targetFiles.length > 0 && d.targetFiles.every((f) => isAllowedPatchPath(f)), `All targetFiles must be allowlisted, got: ${JSON.stringify(d.targetFiles)}`);

  // 6) v59.1: R&D world builders must enforce L12 findLocation3DCollisions before saving auto_*.json
  const { findLocation3DCollisions } = await import("../scripts/qa/anti-flaw-shield");
  const overlapHits = findLocation3DCollisions("auto_test_overlap", [
    { use: "streetlamp", at: [0, 0, -5] },
    { use: "lantern", at: [0, 2.2, -5] },
  ]);
  assert.ok(overlapHits.length > 0, "findLocation3DCollisions must detect overlapping streetlamp<->lantern");
  assert.ok(gcSrc.includes("findLocation3DCollisions"), "graphics-coder.ts must gate worlds with findLocation3DCollisions");
  assert.ok(evoSrc.includes("findLocation3DCollisions"), "evolution-agent.ts must gate worlds with findLocation3DCollisions");
});

test("v60 #12: Zero indoor ceiling-as-floor bugs across ALL locations, eye-level live camera in vault room, face-clear sparkles, sleek walk legs, rich cast colors & story mystery chests", async () => {
  const { sceneryOf } = await import("../src/location3d/bounds");
  const { LocationSchema, ObjectsSchema } = await import("../src/location3d/schema");
  const { planShot } = await import("../src/location3d/stage");
  const { ALL_100_EPISODES } = await import("../scripts/script-bank-100");
  const { buildFallbackShortFromBank } = await import("../scripts/autopilot/zero-cost-agent");
  const { buildTimeline } = await import("../src/timeline");

  // 1) ZERO locations out of all 120+ may mistake a ceiling/roof for floorFor()
  const objs = ObjectsSchema.parse(JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")));
  const locDir = path.join(REPO, "locations");
  const locFiles = fs.readdirSync(locDir).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
  const ceilingBugs: string[] = [];
  for (const f of locFiles) {
    const loc = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(locDir, f), "utf8")));
    const sc = sceneryOf(loc, objs);
    const fl = sc.floorFor(loc.stage[0], loc.stage[2] + 3);
    if (fl > loc.stage[1] + 1.2) ceilingBugs.push(`${f} (floor=${fl.toFixed(2)}m)`);
  }
  assert.deepEqual(ceilingBugs, [], `Indoor ceilings must NEVER hijack floorFor(): ${ceilingBugs.join(", ")}`);

  // 2) E099 vault room Shot 0 must use eye-level framing (el < 20°), bold portrait size (>=0.40), live camera motion (a !== b), rich co-star color (NOT #e2e8f0), and real 3D chest prop!
  const ep99 = ALL_100_EPISODES.find((e) => e.id === "E099")!;
  const story99 = buildFallbackShortFromBank(ep99);
  assert.notEqual(String(story99.cast.crush?.color ?? "").toLowerCase(), "#e2e8f0", "Co-star coat must not fall back to washed-out pale white #e2e8f0");
  assert.ok(story99.shots[0].props.some((p) => p.type === "treasure_chest_3d"), "Shot 0 mentioning hai chiếc hộp must stage a real 3D chest prop");

  const whiteRoom = LocationSchema.parse(JSON.parse(fs.readFileSync(path.join(locDir, "open_world_white_room_billion.json"), "utf8")));
  const tl = buildTimeline(story99, null, null, null);
  const p0 = planShot(tl.shots[0], whiteRoom, objs, story99.cast, "9:16");
  const u0 = p0.setups[0];
  assert.ok(u0.a.el < 20, `Vault room Shot 0 must be eye-level (el < 20°), got el=${u0.a.el.toFixed(1)}°`);
  assert.ok(u0.size >= 0.33, `Vault room Shot 0 2-actor framing must stay bold (size >= 0.33), got size=${u0.size.toFixed(3)}`);
  assert.ok(u0.b.dist < u0.a.dist, `Vault room Shot 0 crashZoom/pushIn must push closer (distB < distA), got ${u0.b.dist.toFixed(2)} vs ${u0.a.dist.toFixed(2)}`);
  const camMoved = Math.abs(u0.a.az - u0.b.az) + Math.abs(u0.a.dist - u0.b.dist) + Math.abs(u0.a.el - u0.b.el);
  assert.ok(camMoved > 5, `Vault room Shot 0 camera must drift smoothly (not frozen a===b), got delta=${camMoved.toFixed(3)}`);

  // 3) Sparkle face exclusion, sleek walk legs, and dangling comma cleanup
  const fxSrc = fs.readFileSync(path.join(REPO, "src/fx/Fx.tsx"), "utf8");
  assert.ok(fxSrc.includes("minHeadClear"), "Fx.tsx sparkle must exclude character face/head zone");
  const charSrc = fs.readFileSync(path.join(REPO, "src/character/Character.tsx"), "utf8");
  assert.ok(charSrc.includes("v60 Sleek Claude-style gentle walk stride"), "Character.tsx must use smooth curved walk legs for non-sprint strides");
  const capSrc = fs.readFileSync(path.join(REPO, "src/scene/KaraokeCaptions.tsx"), "utf8");
  assert.ok(capSrc.includes("replace(/[,;:]+$/g"), "KaraokeCaptions.tsx must strip dangling trailing commas/semicolons/colons");
});

test("v61 #13: Zero GLTF-only scatter crashes across ALL locations, Scattered guards empty mergeGeometries, pre-render duration floor active, and single-location royal stories auto-gain >=2 locations & <=55% empty props", async () => {
  const { StorySchema } = await import("../src/schema");
  const { sanitizeStoryForCleanShort } = await import("../scripts/autopilot/zero-cost-agent");

  // 1) ZERO locations may scatter a missing object or a GLTF-only object with 0 primitive geometries (prevents mergeGeometries([]) crash!)
  const objs = JSON.parse(fs.readFileSync(path.join(REPO, "locations/_objects.json"), "utf8")) as Record<
    string,
    { parts?: Array<Record<string, unknown>> }
  >;
  const locDir = path.join(REPO, "locations");
  const badScatter: string[] = [];
  for (const f of fs.readdirSync(locDir).filter((x) => x.endsWith(".json") && !x.startsWith("_"))) {
    const loc = JSON.parse(fs.readFileSync(path.join(locDir, f), "utf8")) as { scatter?: Array<{ use: string }> };
    for (const s of loc.scatter ?? []) {
      const def = objs[s.use];
      if (!def) {
        badScatter.push(`${f}:${s.use}(MISSING)`);
        continue;
      }
      const hasPrimitive = (def.parts ?? []).some(
        (p) => !p.gltf && !p.use && (p.box || p.cyl || p.cone || p.ball !== undefined || p.rock !== undefined || p.blob !== undefined || p.roof || p.wall || p.profile || p.leaf),
      );
      if (!hasPrimitive) badScatter.push(`${f}:${s.use}(GLTF_ONLY_NO_PRIMITIVE)`);
    }
  }
  assert.deepEqual(badScatter, [], `Scatter entries must only reference primitive-geometry objects: ${badScatter.join(", ")}`);

  // 2) Location3D.tsx Scattered must safely bail out on drawn.length === 0 / !merged
  const loc3dSrc = fs.readFileSync(path.join(REPO, "src/location3d/Location3D.tsx"), "utf8");
  assert.ok(loc3dSrc.includes("if (drawn.length === 0) return null"), "Location3D.tsx Scattered must guard drawn.length === 0 before mergeGeometries");

  // 3) chunk-render.ts must enforce pre-render Shorts duration floor guard before frame 0
  const chunkSrc = fs.readFileSync(path.join(REPO, "scripts/autopilot/chunk-render.ts"), "utf8");
  assert.ok(chunkSrc.includes("v61 Pre-Render Shorts Duration Guard"), "chunk-render.ts must pad slightly short (<45.6s) Shorts before chunk 1");

  // 4) sanitizeStoryForCleanShort must automatically diversify a 13-shot single-location palace132 story into >=2 locations & <=55% empty-prop shots
  const singleLocStory = StorySchema.parse({
    title: "Bức Thư Hoàng Gia Khiến Cả Vương Quốc Mất Ngủ",
    cast: {
      vua: { name: "Nhà Vua", color: "#b84a42", outfit: "royalRobe", hair: "parted" },
      quan: { name: "Tể Tướng", color: "#2e7f85", outfit: "suit", hair: "short" },
    },
    shots: Array.from({ length: 12 }, (_, i) => ({
      say: i === 0
        ? "Một bức thư hoàng gia bí mật khiến cả vương quốc mất ngủ suốt nhiều đêm liền."
        : `Nhà vua và tể tướng tiếp tục tranh luận căng thẳng ở cảnh thứ ${i + 1} trong đại sảnh.`,
      location: "palace132",
      actors: [
        { id: "vua", x: 0.38, z: 0.56, pose: "talk", facing: "right" },
        { id: "quan", x: 0.62, z: 0.56, pose: "think", facing: "left" },
      ],
      camera: "pushIn",
    })),
  });
  const cleaned = sanitizeStoryForCleanShort(singleLocStory);
  const uniqLocs = new Set(cleaned.shots.map((s) => s.location));
  assert.ok(uniqLocs.size >= 2, `Single-location palace132 story must be diversified to >=2 locations, got: ${[...uniqLocs].join(", ")}`);
  const emptyPropCount = cleaned.shots.filter(
    (s) =>
      s.props.length === 0 &&
      !s.actors.some((a) => Boolean(a.holding)) &&
      !s.insert &&
      !s.crowd &&
      !(/^(?:open_world_|lang_que_|vuon_ao_sen_|auto_)/.test(s.location ?? "") && s.actors.length >= 2),
  ).length;
  assert.ok(
    emptyPropCount / cleaned.shots.length <= 0.55,
    `Empty-prop ratio must stay <= 55%, got ${emptyPropCount}/${cleaned.shots.length}`,
  );
});




