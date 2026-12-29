import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CUSTOM_FX_REGISTRY } from "../src/extensions/custom-fx";
import { validateGeneratedFxEntry, validateWorldGrounding } from "../scripts/autopilot/graphics-coder";
import { PRIORITY_GEMINI_MODELS } from "../scripts/autopilot/gemini-free";
import { loadLibrary } from "../scripts/location-lib";

const REPO_ROOT = process.cwd();

test("v46 streetlampVolumetricGlow and all custom-fx have zero JSX kebab-case bugs and valid scale", () => {
  const fxSrc = fs.readFileSync(path.join(REPO_ROOT, "src/extensions/custom-fx.tsx"), "utf8");
  assert.equal(/\b(transform-origin|stroke-width|stop-opacity|fill-opacity|stroke-dasharray|stroke-linecap)\s*=/.test(fxSrc), false);
  const markup = renderToStaticMarkup(
    React.createElement(
      "svg",
      null,
      CUSTOM_FX_REGISTRY.streetlampVolumetricGlow({
        age: 15,
        fps: 30,
        focus: { x: 540, y: 900 },
        head: { x: 540, y: 760 },
        sz: 1.0,
        seed: 3,
        W: 1080,
        H: 1920,
      }),
    ),
  );
  assert.ok(/style="transform-origin:\d+(\.\d+)?px \d+(\.\d+)?px"/.test(markup), `missing style transformOrigin: ${markup}`);
  assert.ok(markup.includes('r="90"'), `expected full 90px core glow radius at sz=1, got: ${markup}`);
});

test("v46 graphics-coder validators catch kebab-case JSX, floating walls, floating props & stage blockers", () => {
  assert.ok(
    validateGeneratedFxEntry("badJsx", "badJsx: () => (<g><circle transform-origin=\"0 0\" r={5}/></g>),", []).includes(
      "jsx_kebab_case_attribute",
    ),
  );

  const gErrs = validateWorldGrounding([
    { box: [30, 3.5, 1.2], at: [0, 1.75, -12], color: "#333" },
    { use: "road_sign", at: [-7, 4.5, -5] },
    { use: "bench", at: [-2, 0, 1] },
  ]);
  assert.equal(gErrs.length, 3, `expected 3 grounding/stage errors, got: ${gErrs.join(" | ")}`);
});

test("v46 all 3 new monumental 3D worlds pass both loadLibrary() and validateWorldGrounding()", () => {
  const lib = loadLibrary();
  for (const name of ["auto_sky_observatory", "auto_night_market_saigon", "auto_snow_balcony_extreme"]) {
    assert.deepEqual(
      lib.errors.filter((e) => e.startsWith(`${name}.json`)),
      [],
      `${name} library errors`,
    );
    const data = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "locations", `${name}.json`), "utf8")) as {
      parts: Array<Record<string, unknown>>;
    };
    assert.deepEqual(validateWorldGrounding(data.parts), [], `${name} grounding errors`);
  }
});

test("v46 Gemini fast-timeout cap, workflow LLM-stats persistence & prop aliases are locked in", () => {
  assert.equal(PRIORITY_GEMINI_MODELS[0], "gemini-4-hydrogen");
  const gemSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/gemini-free.ts"), "utf8");
  assert.ok(gemSrc.includes("52_000"));

  const wf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/daily-youtube-autopilot.yml"), "utf8");
  assert.ok(wf.includes("state/llm-brain-stats.json"));

  const zca = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  assert.ok(zca.includes('"prize_table_3d"'));
  assert.ok(zca.includes('prize_table: "prize_table_3d"'));
  assert.ok(zca.includes('"trophy_3d"'));
});
