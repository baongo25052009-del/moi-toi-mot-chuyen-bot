import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { inferAutoPattern } from "../src/location3d/Location3D";
import { twoTone } from "../src/location3d/shade";
import { InkPass } from "../src/location3d/ink";
import { Character } from "../src/character/Character";
import { HairShape, HatShape } from "../src/character/headwear";
import { Face } from "../src/character/faces";
import type { Character as CharDef } from "../src/schema";

test("v28 #1: inferAutoPattern auto-classifies foliage, glowing windows, dark glass, wood, brushed metal & plaster", () => {
  assert.equal(inferAutoPattern({ blob: 1.4, at: [0, 0, 0] } as any, "#f4a8ca")?.pattern, "foliage");
  assert.equal(inferAutoPattern({ box: [1.2, 1.4, 0.04], glow: true, at: [0, 0, 0] } as any, "#ffd76a")?.pattern, "window_glow");
  assert.equal(inferAutoPattern({ box: [1.3, 1.1, 0.06], at: [0, 0, 0] } as any, "#121826")?.pattern, "window_dark");
  assert.equal(inferAutoPattern({ box: [1.4, 0.8, 0.7], at: [0, 0, 0] } as any, "#8c542e")?.pattern, "wood_fine");
  assert.equal(inferAutoPattern({ box: [2.2, 0.6, 0.5], at: [0, 0, 0] } as any, "#2b323e")?.pattern, "brushed_metal");
  assert.equal(inferAutoPattern({ box: [3.2, 2.8, 0.3], at: [0, 0, 0] } as any, "#e8dfd2")?.pattern, "plaster_wall");
  // Explicit pattern is always preserved verbatim
  assert.deepEqual(inferAutoPattern({ box: [2, 2, 0.2], pattern: "bricks", tile: 1.3, at: [0, 0, 0] } as any, "#a04030"), {
    pattern: "bricks",
    tile: 1.3,
  });
});

test("v28 #2: twoTone shader supports metallic Fresnel, backlit foliage & world-space puddle fallback", () => {
  const mat = twoTone(new THREE.MeshPhongMaterial({ color: "#44aa55" }), 1, {
    specK: 0.42,
    specPow: 38,
    wetK: 0.85,
    metalK: 0.65,
    foliage: 0.75,
  });
  const cacheKey = mat.customProgramCacheKey();
  assert.ok(cacheKey.includes("twoTone28"), `expected v28 shader cache key, got ${cacheKey}`);
  const fakeShader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: "#include <common>\n#include <project_vertex>\n",
    fragmentShader: "#include <common>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>\n",
  };
  (mat.onBeforeCompile as any)(fakeShader, {});
  assert.ok(fakeShader.vertexShader.includes("vTwoToneWp = ( modelMatrix * ttWp ).xyz;"), "vertex shader must compute vTwoToneWp even without alive()");
  assert.ok(fakeShader.fragmentShader.includes("#define METAL_K 0.650"), "fragment shader must inject METAL_K");
  assert.ok(fakeShader.fragmentShader.includes("#define FOLIAGE_K 0.750"), "fragment shader must inject FOLIAGE_K");
  assert.ok(fakeShader.fragmentShader.includes("float puddle"), "fragment shader must include world-space wet puddle mask");
});

test("v28 #3: InkPass integrates view-space SSAO uniform & subtle architectural micro-ink defaults", () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 100);
  const pass = new InkPass(scene, cam, { aoStrength: 0.72 });
  assert.equal((pass as any).compMat.uniforms.aoStrength.value, 0.72);
  pass.set({ aoStrength: 0.55 });
  assert.equal((pass as any).compMat.uniforms.aoStrength.value, 0.55);
  pass.dispose();
});

test("v28 #4: Character, HairShape, HatShape & Face render studio-grade v28 SVG with zero NaN & clean ankle trim", () => {
  const chars: CharDef[] = [
    {
      name: "Nam",
      color: "#2252d6",
      outfit: "hoodie",
      hair: "curly",
      hairColor: "#22242c",
      hat: "none",
      skin: "#fde0c2",
      build: "normal",
      glasses: "none",
      lashes: false,
      mustache: false,
      beard: false,
      badge: false,
    },
    {
      name: "Ông Ba",
      color: "#1a7a5a",
      outfit: "suit",
      hair: "old",
      hairColor: "#d8dce4",
      hat: "bowler",
      hatColor: "#463532",
      skin: "#fae0c6",
      build: "big",
      glasses: "none",
      lashes: false,
      mustache: true,
      beard: false,
      badge: false,
    },
    {
      name: "Sếp Mai",
      color: "#dc2458",
      outfit: "jacket",
      hair: "ponytail",
      hairColor: "#382824",
      hat: "beret",
      hatColor: "#f2a628",
      skin: "#fee3c8",
      build: "skinny",
      glasses: "round",
      lashes: true,
      mustache: false,
      beard: false,
      badge: false,
    },
  ];

  for (const ch of chars) {
    const svg = renderToStaticMarkup(
      React.createElement(
        "svg",
        null,
        React.createElement(Character, {
          id: ch.name ?? "actor",
          ch,
          pose: "armsUp",
          expression: "scared",
          facing: "right",
          t: 1.5,
          frame: 45,
          talking: true,
          walking: 0,
        }),
      ),
    );
    assert.ok(!svg.includes("NaN"), `${ch.name} SVG must contain zero NaN coordinates`);
    assert.ok(svg.includes("linearGradient"), `${ch.name} SVG must use studio gradient shading`);
    assert.ok(svg.includes("radialGradient"), `${ch.name} face must use feathered cheek blush & iris shading`);
  }

  const curlySvg = renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(HairShape, { hair: "curly", color: "#22242c", look: 1 })),
  );
  assert.ok(!curlySvg.includes("<circle"), "v28 sculpted curly hair must NOT use primitive broccoli circles");
  assert.ok(curlySvg.includes("linearGradient"), "v28 curly hair must include crown-to-tip gradient sheen");

  const beretSvg = renderToStaticMarkup(
    React.createElement("svg", null, React.createElement(HatShape, { hat: "beret", color: "#f2a628", look: 1 })),
  );
  assert.ok(beretSvg.includes("linearGradient"), "v28 beret must have volumetric crown gradient");

  const faceSvg = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      React.createElement(Face, { expression: "terrified", blink: false, talk: 0.6, look: 1, t: 1.5, irisColor: "#5a3a28" }),
    ),
  );
  assert.ok(!faceSvg.includes("NaN"), "Face SVG must contain zero NaN values");
});

test("v28 #5: All 3D locations, object references, and evolution-agent fallback seeds pass LocationSchema cleanly", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { LocationSchema } = await import("../src/location3d/schema");
  const root = path.resolve(import.meta.dirname, "..");
  const objs = JSON.parse(fs.readFileSync(path.join(root, "locations/_objects.json"), "utf8")) as Record<string, unknown>;
  const validObjs = new Set(Object.keys(objs));
  const locFiles = fs.readdirSync(path.join(root, "locations")).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
  assert.ok(locFiles.length >= 30, "expected >= 30 3D locations");
  for (const f of locFiles) {
    const raw = JSON.parse(fs.readFileSync(path.join(root, "locations", f), "utf8"));
    const res = LocationSchema.safeParse(raw);
    assert.equal(res.success, true, `LocationSchema failed for ${f}: ${res.success ? "" : res.error.message}`);
    const checkParts = (parts: Array<{ use?: string }>) => {
      for (const p of parts ?? []) {
        if (p.use) assert.ok(validObjs.has(p.use), `Missing object "${p.use}" in ${f}`);
      }
    };
    checkParts(raw.parts ?? []);
  }
  const evoSrc = fs.readFileSync(path.join(root, "scripts/autopilot/evolution-agent.ts"), "utf8");
  assert.ok(!evoSrc.includes('pattern: "tile"'), 'evolution-agent fallback seed must use valid "tiles", never invalid "tile"');
});

