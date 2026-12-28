import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import {
  diagnoseCiFailure,
  extractRepoFilesFromLog,
} from "../scripts/autopilot/github-ci-healer";
import {
  isAllowedPatchPath,
  scanCodeSafety,
} from "../scripts/autopilot/self-coder";
import {
  CUSTOM_FX_REGISTRY,
} from "../src/extensions/custom-fx";
import {
  CUSTOM_MOODS,
  validateMoodPreset,
  getCustomMood,
} from "../src/extensions/custom-moods";
import {
  detectBlenderBinary,
  validateGeneratedFxEntry,
  validateGeneratedBlenderPy,
} from "../scripts/autopilot/graphics-coder";
import { loadLibrary } from "../scripts/location-lib";

const REPO_ROOT = process.cwd();

test("v42 github-ci-healer diagnoses all 5 failure classes accurately", () => {
  const authDiag = diagnoseCiFailure("Error: YouTube OAuth đã hết hạn (invalid_grant)");
  assert.equal(authDiag.kind, "auth");
  assert.equal(authDiag.shouldRerun, false);

  const ffmpegDiag = diagnoseCiFailure('[chunk-render ERROR] Unable to parse "me_mode" option value "epzs"');
  assert.equal(ffmpegDiag.kind, "known_pattern");
  assert.equal(ffmpegDiag.shouldRerun, true);
  assert.ok((ffmpegDiag.deterministicPatches?.length ?? 0) >= 2);

  const bulbDiag = diagnoseCiFailure("FAIL L4 streetlamp_bulb_aligned offset > 0.15m");
  assert.equal(bulbDiag.kind, "known_pattern");
  assert.ok(bulbDiag.targetFiles.includes("locations/_objects.json"));

  const netDiag = diagnoseCiFailure("Error: ETIMEDOUT connecting to huggingface.co 503 Service Unavailable");
  assert.equal(netDiag.kind, "transient");
  assert.equal(netDiag.shouldRerun, true);

  const codeDiag = diagnoseCiFailure("src/extensions/custom-fx.tsx(44,7): error TS2322: Type string is not assignable to number");
  assert.equal(codeDiag.kind, "code_error");
  assert.ok(codeDiag.targetFiles.includes("src/extensions/custom-fx.tsx"));

  const files = extractRepoFilesFromLog("Error in scripts/autopilot/chunk-render.ts and src/fx/Fx.tsx: oops");
  assert.deepEqual(files, ["scripts/autopilot/chunk-render.ts", "src/fx/Fx.tsx"]);
});

test("v42 self-coder allowlist covers CI healer & graphics targets and blocks unsafe code", () => {
  assert.equal(isAllowedPatchPath("scripts/autopilot/chunk-render.ts"), true);
  assert.equal(isAllowedPatchPath("scripts/autopilot/graphics-coder.ts"), true);
  assert.equal(isAllowedPatchPath("src/fx/Fx.tsx"), true);
  assert.equal(isAllowedPatchPath(".github/workflows/daily-youtube-autopilot.yml"), false);
  assert.equal(isAllowedPatchPath("../../etc/passwd"), false);

  const unsafeHits = scanCodeSafety("src/extensions/custom-fx.tsx", "const x = Math.random(); eval('1')");
  assert.ok(unsafeHits.some((h) => h.includes("Math.random")));
  assert.ok(unsafeHits.some((h) => h.includes("eval")));
});

test("v42 custom-fx registry has >= 10 deterministic cinema FX rendering cleanly", () => {
  const keys = Object.keys(CUSTOM_FX_REGISTRY);
  assert.ok(keys.length >= 10, `expected >= 10 custom FX, got ${keys.length}`);
  for (const legacy of ["luckyHalo", "neonGlitchFrame", "violetAuraPulse", "sweatBurstArc"]) {
    assert.ok(keys.includes(legacy), `missing legacy FX ${legacy}`);
  }
  for (const k of [
    "kineticSpeedLines",
    "goldenSunburst",
    "shockwaveBurst",
    "cinemaLightLeak",
    "floatingDustMotes",
    "emberSparksRise",
  ]) {
    assert.ok(keys.includes(k), `missing v42 cinema FX ${k}`);
  }

  const fxSrc = fs.readFileSync(path.join(REPO_ROOT, "src/extensions/custom-fx.tsx"), "utf8");
  assert.equal(/\bMath\.random\s*\(/.test(fxSrc), false, "custom-fx.tsx must never call Math.random()");

  for (const key of keys) {
    const node = CUSTOM_FX_REGISTRY[key]({
      age: 18,
      fps: 30,
      focus: { x: 540, y: 900 },
      head: { x: 540, y: 760 },
      sz: 1.0,
      seed: 7,
      W: 1080,
      H: 1920,
    });
    const markup = renderToStaticMarkup(React.createElement("svg", null, node));
    assert.ok(markup.includes("<g"), `FX ${key} must render valid SVG <g>`);
    assert.equal(markup.includes("NaN"), false, `FX ${key} produced NaN coordinates`);
  }
});

test("v42 custom-moods registry passes strict hex and lighting validation", () => {
  const ids = Object.keys(CUSTOM_MOODS);
  assert.ok(ids.length >= 4);
  for (const id of ids) {
    const mood = getCustomMood(id);
    assert.ok(mood);
    assert.deepEqual(validateMoodPreset(mood), [], `mood ${id} failed validation`);
  }
  const bad = validateMoodPreset({
    ...CUSTOM_MOODS.apollo_blue_moon,
    id: "BAD ID",
    ambient: 0.1,
    sunColor: "red",
  });
  assert.ok(bad.length >= 3);
});

test("v42 graphics-coder validators and Blender probe work safely", () => {
  assert.deepEqual(
    validateGeneratedFxEntry("auroraArc", "auroraArc: () => (<g><circle r={4} /></g>),", ["luckyHalo"]),
    [],
  );
  assert.ok(validateGeneratedFxEntry("luckyHalo", "luckyHalo: () => (<g/>)", ["luckyHalo"]).length > 0);
  assert.ok(validateGeneratedFxEntry("badFx", "badFx: () => (<g>{Math.random()}</g>)", []).length > 0);

  assert.deepEqual(
    validateGeneratedBlenderPy("import bpy\nbpy.ops.export_scene.gltf(filepath='out.glb')"),
    [],
  );
  assert.ok(validateGeneratedBlenderPy("import os\nos.system('rm -rf /')").length > 0);

  const bin = detectBlenderBinary();
  assert.ok(bin === null || typeof bin === "string");
});

test("v42 monumental 3D worlds load cleanly in loadLibrary() with Vietnamese signage", () => {
  const lib = loadLibrary();
  for (const name of ["auto_sky_observatory", "auto_night_market_saigon"]) {
    const errs = lib.errors.filter((e) => e.startsWith(`${name}.json`));
    assert.deepEqual(errs, [], `${name}.json had library errors: ${errs.join("; ")}`);
    const loc = lib.locations.find((l) => l.name === name);
    assert.ok(loc, `missing ${name} in loaded library`);
    assert.ok(loc.parts.length >= 20, `${name} should have >= 20 parts`);
    const signs = loc.parts.filter((p) => "sign" in p && p.sign);
    assert.ok(signs.length >= 2, `${name} should have >= 2 Vietnamese signs`);
    for (const s of signs) {
      assert.ok((s.text ?? "").length >= 4);
      assert.equal(/\b(STOP|OPEN|EXIT|CAFE|MARKET)\b/i.test(s.text ?? ""), false);
    }
  }
});

test("v42 workflows wire autonomous-ci-healer and graphics dispatch mode cleanly", () => {
  const healerWf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/autonomous-ci-healer.yml"), "utf8");
  assert.ok(healerWf.includes("workflow_run:"));
  assert.ok(healerWf.includes("github-ci-healer.ts"));
  assert.ok(healerWf.includes("autoCiHeal"));
  assert.ok(healerWf.includes("actions: write"));

  const rdWf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/autonomous-rd-evolution.yml"), "utf8");
  assert.ok(rdWf.includes("- graphics"));
});
