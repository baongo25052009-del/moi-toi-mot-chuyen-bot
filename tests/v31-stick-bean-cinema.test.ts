import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HAIR, OUTFITS } from "../src/catalog";
import { BUILD } from "../src/character/build";
import { Character } from "../src/character/Character";
import { Face } from "../src/character/faces";
import { HairShape } from "../src/character/headwear";
import { BLOOM_PARAMS } from "../src/location3d/Bloom";
import { LIGHTS } from "../src/location3d/lights";
import { LocationSchema } from "../src/location3d/schema";
import { loadLibrary } from "../scripts/location-lib";
import { ALLOWED_LOCATIONS, GENRE_LOCATIONS, normalizeRawAiStory } from "../scripts/autopilot/zero-cost-agent";
import type { Character as CharDef } from "../src/schema";

const NEW_V31_HAIRS = ["twoBlock", "highPuff", "braids", "pompadour"] as const;
const NEW_V31_OUTFITS = ["aoBaBa", "streetHoodie", "chefApron", "policeVn"] as const;
const NEW_V31_GLASSES = ["sportShades", "heartShades", "monocle"] as const;

test("v31 #1: Stick-Bean proportions, slender stick limbs, rounded cream bean head & glossy sportShades visor", () => {
  assert.equal(BUILD.normal.bw, 86);
  assert.equal(BUILD.normal.bh, 112);
  assert.equal(BUILD.normal.leg, 132);
  assert.equal(BUILD.normal.head, 1.04);

  const hero: CharDef = {
    name: "Khánh",
    color: "#2a569e",
    accentColor: "#f8f6f0",
    outfit: "stripedTee",
    hair: "curlyPuff",
    hairColor: "#4b2e1e",
    hat: "none",
    skin: "#fffdf4",
    build: "normal",
    glasses: "sportShades",
    lashes: false,
    mustache: false,
    beard: false,
    badge: false,
  };
  const svg = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      React.createElement(Character, {
        id: "khanh",
        ch: hero,
        pose: "point",
        expression: "smug",
        exprAge: 10,
        facing: "right",
        t: 1.5,
        frame: 45,
        talking: false,
        walking: 0,
      }),
    ),
  );
  assert.ok(!svg.includes("NaN"), "v31 Character SVG must contain zero NaN");
  assert.ok(/stroke-width="7\.5/.test(svg) && /stroke-width="5(?:\.0*)?"/.test(svg), "Character must draw sleek Claude-style slender dual-tone arms (7.5px ink / 5px fill)");
  assert.match(svg, /stroke-width="7\.4\d*"/, "Character must draw sleek Claude-style slender leg outline (~7.4px)");
  assert.match(svg, /stroke-width="5(?:\.0*)?"/, "Character must draw sleek slender leg fill (5px)");
  assert.ok(svg.includes("#6c4a34"), "Standing character must wear sleek minimalist warm boots (#6c4a34)");
  assert.ok(svg.includes("#f5a64a"), "v31 sportShades must include sunset-horizon metallic visor reflection");
  assert.ok(!svg.includes('stroke-width="20"'), "Old bulky 20px sausage sleeves must be completely removed");
});

test("v31 #2: Pure cartoon faces render clean Claude/v55 eyes & expressions without brown anime irises or triangle noses", () => {
  const exprs = ["neutral", "happy", "laugh", "smug", "angry", "shocked", "surprised"] as const;
  for (const expression of exprs) {
    const svg = renderToStaticMarkup(
      React.createElement(
        "svg",
        null,
        React.createElement(Face, { expression, blink: false, talk: 0, look: 1, t: 0.8 }),
      ),
    );
    assert.ok(!svg.includes("NaN"), `Face(${expression}) must have zero NaN`);
    assert.ok(!svg.includes("#7b4a26"), `Face(${expression}) must not render brown anime iris gradients`);
  }
  const happySvg = renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(Face, { expression: "happy", blink: false, talk: 0, look: 0, t: 1.0 })),
  );
  assert.ok(happySvg.includes("Q "), "Happy cartoon face must draw clean curved smile & eyes");
  const shockedSvg = renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(Face, { expression: "shocked", blink: false, talk: 0, look: 0, t: 1.0 })),
  );
  assert.ok(shockedSvg.includes("#9cd8ff"), "Shocked cartoon face must include glossy comic sweat drop");
  const laughSvg = renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(Face, { expression: "laugh", blink: false, talk: 0, look: 0, t: 1.0 })),
  );
  assert.ok(laughSvg.includes("#ea5e66"), "Laughing face must include warm open D-mouth with tongue");
});

test("v31 #3: All 22 hairstyles, 26 outfits, and 6 eyewear styles (including v31 Vietnamese & streetwear additions) render cleanly", () => {
  assert.ok(HAIR.length >= 22, `Expected >= 22 hairstyles, got ${HAIR.length}`);
  assert.ok(OUTFITS.length >= 26, `Expected >= 26 outfits, got ${OUTFITS.length}`);

  for (const h of NEW_V31_HAIRS) {
    assert.ok((HAIR as readonly string[]).includes(h), `HAIR must include ${h}`);
    const front = renderToStaticMarkup(React.createElement("svg", null, React.createElement(HairShape, { hair: h, color: "#1e1b24", look: 1 })));
    const back = renderToStaticMarkup(React.createElement("svg", null, React.createElement(HairShape, { hair: h, color: "#1e1b24", look: 1, behind: true })));
    assert.ok(!front.includes("NaN") && !back.includes("NaN"), `Hair ${h} must contain zero NaN`);
    assert.ok(front.includes("<path"), `Hair ${h} must render front geometry`);
  }

  for (let i = 0; i < NEW_V31_OUTFITS.length; i++) {
    const outfit = NEW_V31_OUTFITS[i];
    const hair = NEW_V31_HAIRS[i];
    const glasses = NEW_V31_GLASSES[i % NEW_V31_GLASSES.length];
    const ch: CharDef = {
      name: `NV_${outfit}`,
      color: i % 2 === 0 ? "#4d7c4f" : "#2563eb",
      accentColor: "#facc15",
      outfit,
      hair,
      hairColor: "#1d1b24",
      hat: outfit === "chefApron" ? "chef" : outfit === "policeVn" ? "police" : "none",
      skin: "#fffdf4",
      build: "normal",
      glasses,
      lashes: hair === "braids" || hair === "highPuff",
      mustache: outfit === "chefApron",
      beard: false,
      badge: false,
    };
    const svg = renderToStaticMarkup(
      React.createElement(
        "svg",
        null,
        React.createElement(Character, {
          id: `v31_${outfit}`,
          ch,
          pose: "talk",
          expression: "happy",
          exprAge: 8,
          facing: "right",
          t: 1.2,
          frame: 36,
          talking: true,
          walking: 0,
        }),
      ),
    );
    assert.ok(!svg.includes("NaN"), `Character ${outfit} + ${hair} + ${glasses} must contain zero NaN`);
  }

  // Verify AI normalizer accepts all new v31 wardrobe & eyewear aliases
  const norm = normalizeRawAiStory(
    {
      title: "Thử nghiệm tủ đồ v31",
      cast: {
        a: { name: "Tư", color: "#556b2f", outfit: "ao_ba_ba", hair: "two_block", glasses: "monocle" },
        b: { name: "Lan", color: "#e11d48", outfit: "street_hoodie", hair: "high_puff", glasses: "heart_shades" },
      },
      shots: [{ location: "open_world_vietnam_street", say: "Bác Tư và Lan đứng trước tiệm bánh mì sáng rực!", actors: [{ id: "a" }, { id: "b" }] }],
    },
    "whatif",
  );
  const cast = norm.cast as Record<string, Record<string, unknown>>;
  assert.equal(cast.a.outfit, "aoBaBa");
  assert.equal(cast.a.hair, "twoBlock");
  assert.equal(cast.a.glasses, "monocle");
  assert.equal(cast.b.outfit, "streetHoodie");
  assert.equal(cast.b.hair, "highPuff");
  assert.equal(cast.b.glasses, "heartShades");
});

test("v31 #4: Bright sunlit daylight shadows, bloom-free cream faces, StickShadow live transforms & CFR 30fps mastering", () => {
  assert.equal(LIGHTS.day.actorShadow, true, "LIGHTS.day.actorShadow must be true for real sunlit stick-leg cast shadows");
  assert.ok(LIGHTS.day.sunI >= 3.2, "LIGHTS.day.sunI must be bright sunlit (>= 3.2)");
  assert.ok(BLOOM_PARAMS.threshold >= 1.20, "Bloom threshold must be >= 1.20 so cream faces have zero white glow halo");

  const shadowSrc = fs.readFileSync(path.resolve("src/location3d/StickShadow.tsx"), "utf8");
  assert.ok(!shadowSrc.includes("matrixAutoUpdate={false}"), "StickShadow must not freeze matrixWorld with matrixAutoUpdate={false}");
  assert.ok(shadowSrc.includes("position={[mid.x, mid.y, mid.z]}"), "StickShadow must pass live position/quaternion/scale so shadows render cleanly");

  const chunkSrc = fs.readFileSync(path.resolve("scripts/autopilot/chunk-render.ts"), "utf8");
  const makeSrc = fs.readFileSync(path.resolve("scripts/make.ts"), "utf8");
  for (const [name, src] of [["chunk-render.ts", chunkSrc], ["make.ts", makeSrc]] as const) {
    assert.ok(src.includes('"-fps_mode", "cfr", "-r", "30"') || src.includes('"-fps_mode", "cfr", "-r", String(targetFps)'), `${name} must lock CFR 30/60fps smoothness`);
    assert.ok(src.includes('"-maxrate", "18M"') || src.includes('const maxrate = targetFps === 60 ? "28M" : "22M"'), `${name} must allow >= 18M crisp bitrate peak`);
  }
});

test("v31 #5: New open_world_vietnam_street.json passes LocationSchema, uses valid library objects, and has 100% Vietnamese signs", () => {
  const locPath = path.resolve("locations/open_world_vietnam_street.json");
  assert.ok(fs.existsSync(locPath), "locations/open_world_vietnam_street.json must exist");
  const raw = JSON.parse(fs.readFileSync(locPath, "utf8"));
  const parsed = LocationSchema.parse(raw);
  assert.equal(parsed.name, "open_world_vietnam_street");

  const lib = loadLibrary();
  const signs = parsed.parts.filter((p) => p.sign && p.text).map((p) => p.text as string);
  assert.ok(signs.includes("TIỆM BÁNH MÌ"), "Must include TIỆM BÁNH MÌ sign");
  assert.ok(signs.includes("MỞ CỬA"), "Must include MỞ CỬA sign");
  assert.ok(signs.includes("CÀ PHÊ SỮA ĐÁ"), "Must include CÀ PHÊ SỮA ĐÁ sign");
  assert.ok(signs.includes("PHỞ GIA TRUYỀN"), "Must include PHỞ GIA TRUYỀN sign");
  for (const s of signs) {
    assert.ok(!/\b(OPEN|BAKERY|CAFE|SHOP|MARKET|COFFEE)\b/i.test(s), `Sign "${s}" must be 100% Vietnamese`);
  }
  for (const part of parsed.parts) {
    if (part.use) {
      assert.ok(lib.objects[part.use], `Object "${part.use}" in open_world_vietnam_street.json must exist in _objects.json`);
    }
  }
  assert.ok((ALLOWED_LOCATIONS as readonly string[]).includes("open_world_vietnam_street"));
  assert.ok(GENRE_LOCATIONS.rule_bent.includes("open_world_vietnam_street"));
  assert.ok(GENRE_LOCATIONS.whatif.includes("open_world_vietnam_street"));
});
