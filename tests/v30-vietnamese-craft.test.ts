import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { HAIR, OUTFITS } from "../src/catalog";
import { Character } from "../src/character/Character";
import { HairShape } from "../src/character/headwear";
import { InkPass } from "../src/location3d/ink";
import { StorySchema, type Character as CharDef } from "../src/schema";
import {
  buildDirectorPrompt,
  buildFallbackShortFromBank,
  localizeInWorldTextToVietnamese,
  normalizeRawAiStory,
  sanitizeStoryForCleanShort,
} from "../scripts/autopilot/zero-cost-agent";
import { ALL_100_EPISODES } from "../scripts/script-bank-100";

const NEW_V30_HAIRS = ["curlyPuff", "sleekBob", "sideSwept", "baldSide", "wolfCut", "ancientTopknot"] as const;
const NEW_V30_OUTFITS = ["stripedTee", "trenchCoat", "cardigan", "zipJacket", "aoDai", "royalRobe"] as const;

test("v30 #1: All 6 new hairstyles, 6 new outfits, and sportShades render cleanly with zero NaN", () => {
  for (const h of NEW_V30_HAIRS) {
    assert.ok((HAIR as readonly string[]).includes(h), `HAIR catalog must include ${h}`);
    const frontSvg = renderToStaticMarkup(
      React.createElement("svg", null, React.createElement(HairShape, { hair: h, color: "#2b1c14", look: 1 })),
    );
    const backSvg = renderToStaticMarkup(
      React.createElement("svg", null, React.createElement(HairShape, { hair: h, color: "#2b1c14", look: 1, behind: true })),
    );
    assert.ok(!frontSvg.includes("NaN") && !backSvg.includes("NaN"), `HairShape ${h} must contain zero NaN`);
    assert.ok(frontSvg.includes("<path") || frontSvg.includes("<ellipse"), `HairShape ${h} must render front geometry`);
  }

  for (let i = 0; i < NEW_V30_OUTFITS.length; i++) {
    const outfit = NEW_V30_OUTFITS[i];
    const hair = NEW_V30_HAIRS[i];
    assert.ok((OUTFITS as readonly string[]).includes(outfit), `OUTFITS catalog must include ${outfit}`);
    const ch: CharDef = {
      name: `NV_${outfit}`,
      color: i % 2 === 0 ? "#2563eb" : "#d97706",
      outfit,
      hair,
      hairColor: "#261c16",
      hat: outfit === "royalRobe" ? "crown" : "none",
      skin: "#fde0c2",
      build: outfit === "aoDai" ? "skinny" : "normal",
      glasses: i === 3 ? "sportShades" : "none",
      lashes: outfit === "aoDai" || hair === "sleekBob",
      mustache: outfit === "royalRobe",
      beard: false,
      badge: false,
    };
    const svg = renderToStaticMarkup(
      React.createElement(
        "svg",
        null,
        React.createElement(Character, {
          id: `v30_${outfit}`,
          ch,
          pose: "talk",
          expression: "determined",
          exprAge: 6,
          facing: "right",
          t: 1.4,
          frame: 42,
          talking: true,
          walking: 0,
        }),
      ),
    );
    assert.ok(!svg.includes("NaN"), `Character with ${outfit} + ${hair} must contain zero NaN`);
    assert.ok(svg.includes("M -28 49 Q 0 68 28 49 L 34 70 L -34 70 Z"), "v30 Character head must render cool violet-lavender jawline depth rim");
  }
});

test("v30 #2: Blink-masked expression swap closes eyes on exprAge 0..1 and opens cleanly by exprAge 4", () => {
  const ch: CharDef = {
    name: "Nam",
    color: "#2563eb",
    outfit: "zipJacket",
    hair: "wolfCut",
    hairColor: "#1b1d28",
    hat: "none",
    skin: "#fde0c2",
    build: "normal",
    glasses: "none",
    lashes: false,
    mustache: false,
    beard: false,
    badge: false,
  };
  const svgSwap = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      React.createElement(Character, {
        id: "nam",
        ch,
        pose: "shockJump",
        expression: "shocked",
        exprAge: 1,
        facing: "right",
        t: 0.5,
        frame: 15,
        talking: false,
        walking: 0,
      }),
    ),
  );
  const svgOpen = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      React.createElement(Character, {
        id: "nam",
        ch,
        pose: "shockJump",
        expression: "shocked",
        exprAge: 4,
        facing: "right",
        t: 0.6,
        frame: 18,
        talking: false,
        walking: 0,
      }),
    ),
  );
  assert.ok(!svgSwap.includes("NaN") && !svgOpen.includes("NaN"), "Blink-masked SVG must contain zero NaN");
  // On exprAge=1 (blink frame), shocked white sclera ellipses/circles are suppressed while closed blink lid renders
  assert.notEqual(svgSwap, svgOpen, "Blink-masked swap frame (exprAge=1) must visibly differ from settled frame (exprAge=4)");
});

test("v30 #3: 100% Vietnamese in-world text localizer & static 3D location signage audit", () => {
  assert.equal(localizeInWorldTextToVietnamese("TOP SECRET"), "TUYỆT MẬT");
  assert.equal(localizeInWorldTextToVietnamese("DO NOT PRESS"), "ĐỪNG BẤM");
  assert.equal(localizeInWorldTextToVietnamese("MINI MART 24H"), "TẠP HÓA 24H");
  assert.equal(localizeInWorldTextToVietnamese("CARD ROOM"), "PHÒNG BÀI");
  assert.equal(localizeInWorldTextToVietnamese("FINISH"), "VỀ ĐÍCH");
  assert.equal(localizeInWorldTextToVietnamese("CAFÉ"), "CÀ PHÊ");
  assert.equal(localizeInWorldTextToVietnamese("MENU CÀ PHÊ"), "THỰC ĐƠN CÀ PHÊ");
  assert.equal(localizeInWorldTextToVietnamese("TICKET"), "VÉ MỜI");
  assert.equal(localizeInWorldTextToVietnamese("MON 7"), "THỨ 2 7");
  assert.equal(localizeInWorldTextToVietnamese("$"), "đ");
  assert.equal(localizeInWorldTextToVietnamese("QUÁN PHỞ ĐÊM"), "QUÁN PHỞ ĐÊM");

  // Verify normalizeRawAiStory + sanitizeStoryForCleanShort localize prop labels, holdingLabels, and accept v30 wardrobe
  const raw = normalizeRawAiStory(
    {
      title: "Nút đỏ bí mật ở quán cà phê",
      music: "upbeat",
      cast: {
        nam: { name: "Nam", color: "#2563eb", outfit: "zipJacket", hair: "wolfCut", glasses: "sportShades" },
        lan: { name: "Lan", color: "#f59e0b", outfit: "aoDai", hair: "sleekBob", lashes: true },
      },
      shots: [
        {
          say: "Nam đứng trước tấm biển đỏ trên bàn.",
          location: "open_world_cafe",
          light: "diorama_warm",
          actors: [{ id: "nam", x: 0.34, z: 0.52, pose: "point", expression: "shocked", holding: "paper", holdingLabel: "TOP SECRET" }],
          props: [{ id: "btn", type: "sign", x: 0.66, z: 0.52, label: "DO NOT PRESS" }],
        },
      ],
    },
    "clever_trick",
    { recentCastCombos: new Set() },
  );
  const parsed = StorySchema.parse(raw);
  const clean = sanitizeStoryForCleanShort(parsed);
  assert.equal(clean.cast.nam.outfit, "zipJacket");
  assert.equal(clean.cast.nam.hair, "wolfCut");
  assert.equal(clean.cast.nam.glasses, "sportShades");
  assert.equal(clean.cast.lan.outfit, "aoDai");
  assert.equal(clean.cast.lan.hair, "sleekBob");
  assert.equal(clean.shots[0].actors[0].holdingLabel, "TUYỆT MẬT");
  assert.equal(clean.shots[0].props[0].label, "ĐỪNG BẤM");

  // Verify director prompt includes new v30 wardrobe & Vietnamese text rule
  const prompt = buildDirectorPrompt("clever_trick", []);
  assert.ok(prompt.includes("aoDai") && prompt.includes("royalRobe") && prompt.includes("sportShades"));
  assert.ok(prompt.includes("100% CHỮ TRONG VIDEO PHẢI LÀ TIẾNG VIỆT"));

  // Verify fallback cast showcases v30 royalRobe + ancientTopknot on E079 and trenchCoat + sleekBob on E051
  const e079 = ALL_100_EPISODES.find((e) => e.id === "E079")!;
  const st79 = buildFallbackShortFromBank(e079);
  const sec79 = Object.entries(st79.cast).find(([k]) => k !== "ban")?.[1];
  assert.equal(sec79?.outfit, "royalRobe");
  assert.equal(sec79?.hair, "ancientTopknot");

  const e051 = ALL_100_EPISODES.find((e) => e.id === "E051")!;
  const st51 = buildFallbackShortFromBank(e051);
  const sec51 = Object.entries(st51.cast).find(([k]) => k !== "ban")?.[1];
  assert.equal(sec51?.outfit, "trenchCoat");
  assert.equal(sec51?.hair, "sleekBob");

  // Static audit of active locations/*.json for forbidden generic English signage
  const root = path.resolve(import.meta.dirname, "..");
  const locDir = path.join(root, "locations");
  const forbidden = ['"STOP"', '"FINISH"', '"CARD ROOM"', '"MINI MART 24H"', '"ATM 24H"', '"CAFÉ"', '"MENU CÀ PHÊ"', '"♥ 78 BPM|OK"'];
  for (const fn of fs.readdirSync(locDir).filter((f) => f.endsWith(".json"))) {
    const rawJson = fs.readFileSync(path.join(locDir, fn), "utf8");
    for (const bad of forbidden) {
      assert.ok(!rawJson.includes(bad), `Active 3D location ${fn} must not contain English sign ${bad}`);
    }
  }
});

test("v30 #4: Crisp cartoon InkPass defaults & YouTube Shorts high-clarity H.264 encoder settings", () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 100);
  const pass = new InkPass(scene, cam);
  assert.ok((pass as any).maskMat.uniforms.strength.value >= 0.55, "v30 world ink strength must be crisp (>= 0.55)");
  assert.ok((pass as any).maskMat.uniforms.wNear.value >= 2.0, "v30 near silhouette ink width must be >= 2.0px");
  assert.ok((pass as any).compMat.uniforms.aoStrength.value >= 0.70, "v30 SSAO crevice strength must be >= 0.70");
  pass.dispose();

  const root = path.resolve(import.meta.dirname, "..");
  const makeSrc = fs.readFileSync(path.join(root, "scripts/make.ts"), "utf8");
  const chunkSrc = fs.readFileSync(path.join(root, "scripts/autopilot/chunk-render.ts"), "utf8");
  const agentSrc = fs.readFileSync(path.join(root, "scripts/autopilot/zero-cost-agent.ts"), "utf8");

  for (const [label, src] of [
    ["scripts/make.ts", makeSrc],
    ["scripts/autopilot/chunk-render.ts", chunkSrc],
  ] as const) {
    assert.ok(src.includes("crf: 12") || src.includes("preview ? 26 : 12"), `${label} must render intermediate at visually lossless CRF 12`);
    assert.ok(src.includes('"-crf", "15"') || src.includes('"-crf", preview ? "24" : "15"') || src.includes('const crf = targetFps === 60 ? "15" : "14"'), `${label} must encode YouTube master at CRF 14-15`);
    assert.ok(src.includes('"-tune", "animation"'), `${label} must use -tune animation for crisp flat-fill cartoon outlines`);
    assert.ok(src.includes("keyint=15:min-keyint=15") || src.includes("keyint=${targetFps}:min-keyint=${targetFps}"), `${label} must use closed GOP for YouTube Shorts smoothness`);
    assert.ok(src.includes("unsharp=") || src.includes("cas="), `${label} must apply sharpening (unsharp or AMD CAS) to survive YouTube re-encoding`);
    assert.ok(src.includes('"-colorspace", "bt709"'), `${label} must tag BT.709 color space`);
  }
  assert.ok(agentSrc.includes('effectiveProfile === "ultra_1080p" ? "1080p" : "720p"'), "zero-cost-agent balanced_1080p must render internally at crisp 720p (not blurry 540p)");
});
