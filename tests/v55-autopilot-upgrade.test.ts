import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LIGHTS, LOOK } from "../src/location3d/lights";
import { SIZE } from "../src/location3d/stage";
import { LocationSchema } from "../src/location3d/schema";
import { buildCaptionChunks, groupCompoundTokens } from "../src/scene/KaraokeCaptions";
import { GENRE_LOCATIONS } from "../scripts/autopilot/zero-cost-agent";

const REPO = path.resolve(import.meta.dirname, "..");

test("v55 #1: Daily autopilot lighting uses warm late-afternoon sky, purple-tinted cel shadows, and calm saturation", () => {
  assert.equal(LIGHTS.day.top, "#7fa9d6");
  assert.equal(LIGHTS.day.hor, "#ffd9a0");
  assert.ok(LIGHTS.day.sunI >= 3.2, "LIGHTS.day.sunI must stay >= 3.2 for sunlit cast shadows");
  assert.equal(LIGHTS.diorama_warm.top, "#7fa9d6");
  assert.equal(LIGHTS.diorama_warm.hor, "#ffd9a0");
  assert.ok(LOOK.day.sat <= 0.96, `LOOK.day.sat (${LOOK.day.sat}) must stay balanced without neon oversaturation`);
  assert.ok(LOOK.diorama_warm.sat <= 0.96, `LOOK.diorama_warm.sat (${LOOK.diorama_warm.sat}) must stay balanced`);
});

test("v55 #2: Location3D enables bold #241726 3D animal cel outlines, calm 4x2 bricks, and portrait SkyDome; Scene3D locks 0-DOF", () => {
  const locSrc = fs.readFileSync(path.join(REPO, "src/location3d/Location3D.tsx"), "utf8");
  assert.ok(locSrc.includes("animalInkMaterial"), "Location3D must define bold toon outline material for 3D animals");
  assert.ok(locSrc.includes("ANIMAL_3D_RE"), "Location3D must detect 3D animal objects for cel outlining");
  assert.ok(locSrc.includes("smoothstep(0.12, 0.46, h)"), "SkyDome must tune gradient for 9:16 portrait FOV");
  assert.ok(locSrc.includes("const rows = 4, cols = 2"), "bricks texture must use calm 4x2 larger pavers");

  const s3dSrc = fs.readFileSync(path.join(REPO, "src/location3d/Scene3D.tsx"), "utf8");
  assert.ok(s3dSrc.includes("dofStrength: 0"), "Scene3D must enforce 0-DOF sharp faces globally");
  assert.ok(SIZE.medium >= 0.55 && SIZE.medium <= 0.65, `SIZE.medium (${SIZE.medium}) must be in 55-65% portrait target`);
});

test("v55 #3: KaraokeCaptions keeps rural Vietnamese compounds intact (including chú heo hồng / ngã lăn kềnh / tiền công)", () => {
  const sentence =
    "Giữa mùa gặt vàng ươm ông chủ định quỵt sạch tiền công rồi vấp phải chú heo hồng rồi ngã lăn kềnh.";
  const words = sentence.split(/\s+/).map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.18 }));
  const tokens = groupCompoundTokens(words).map((t) => t.text.toLowerCase());
  assert.ok(tokens.includes("chú heo hồng"), `Expected intact 'chú heo hồng', got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("ngã lăn kềnh."), `Expected intact 'ngã lăn kềnh.', got: ${tokens.join(" | ")}`);
  assert.ok(tokens.includes("mùa gặt"), `Expected intact 'mùa gặt', got: ${tokens.join(" | ")}`);

  const chunks = buildCaptionChunks(words).map((c) => c.words.map((w) => w.text).join(" ").toLowerCase());
  for (const ch of chunks) {
    assert.ok(!/heo hồng rồi$/.test(ch), `Must not produce awkward trailing 'heo hồng rồi': "${ch}"`);
    assert.ok(!/\btiền$/.test(ch) && !/^công\b/.test(ch), `Must not split 'tiền công': "${ch}"`);
  }
});

test("v55 #4: Upgraded lang_que_mua_gat_v54 world uses warm afternoon sky, muted #b07a5a bricks, golden paddy, zero mid-courtyard water, and is registered in GENRE_LOCATIONS", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(REPO, "locations/lang_que_mua_gat_v54.json"), "utf8"));
  const parsed = LocationSchema.parse(raw);
  assert.deepEqual(parsed.sky, ["#7fa9d6", "#c8d6e4", "#ffd9a0"]);
  const hasWater = parsed.parts.some((p) => p.pattern === "water");
  assert.equal(hasWater, false, "Harvest courtyard world must not place pond water right behind the brick courtyard");
  const hasMutedBricks = parsed.parts.some((p) => p.pattern === "bricks" && p.color === "#b07a5a");
  assert.equal(hasMutedBricks, true, "Harvest courtyard must use calm muted terracotta #b07a5a bricks");
  assert.ok(GENRE_LOCATIONS.rule_bent.includes("lang_que_mua_gat_v54"));
  assert.ok(GENRE_LOCATIONS.clever_trick.includes("lang_que_mua_gat_v54"));
  assert.ok(GENRE_LOCATIONS.history_weird.includes("lang_que_mua_gat_v54"));
});

test("v55 #5: v55-village fixes (taperedHorn, TorusGeometry nose ring, drawSplatBody, clutchPouch, demandPay, chia_phu_de.py) are intact", () => {
  const animSrc = fs.readFileSync(path.join(REPO, "src/v55-village/animals.ts"), "utf8");
  assert.ok(animSrc.includes("taperedHorn"), "B2 taperedHorn geometry must exist");
  assert.ok(animSrc.includes("TorusGeometry"), "B3 3D circular brass nose ring must exist");
  assert.ok(animSrc.includes("buildSandal"), "A2 contoured sandal mesh must exist");

  const toonSrc = fs.readFileSync(path.join(REPO, "src/v55-village/toon.ts"), "utf8");
  assert.ok(toonSrc.includes("drawSplatBody"), "A1-A3 bespoke splat pose must exist");
  assert.ok(toonSrc.includes('gesture === "demandPay"'), "C1 demandPay gesture must exist");
  assert.ok(toonSrc.includes('gesture === "clutchPouch"'), "C1/D1/D4 clutchPouch gesture must exist");
  assert.ok(toonSrc.includes('mode === "recoil"'), "B4 recoil pose must exist");

  const pySrc = fs.readFileSync(path.join(REPO, "tools/chia_phu_de.py"), "utf8");
  assert.ok(pySrc.includes("chú heo hồng") && pySrc.includes("ngã lăn kềnh"), "chia_phu_de.py must protect chú heo hồng & ngã lăn kềnh");
});
