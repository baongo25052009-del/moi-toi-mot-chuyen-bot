import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { validateWorldGrounding } from "../scripts/autopilot/graphics-coder";
import { loadLibrary } from "../scripts/location-lib";
import { CUSTOM_FX_BLEND, CUSTOM_FX_REGISTRY } from "../src/extensions/custom-fx";
import { ffmpegPath } from "../scripts/qa/ff";

const REPO_ROOT = process.cwd();

test("v47 ALL auto_*.json 3D worlds pass both loadLibrary() and validateWorldGrounding() with 0 issues", () => {
  const lib = loadLibrary();
  const autoFiles = fs
    .readdirSync(path.join(REPO_ROOT, "locations"))
    .filter((f) => f.startsWith("auto_") && f.endsWith(".json"));
  assert.ok(autoFiles.length >= 7, `expected >= 7 auto_* worlds, got ${autoFiles.length}`);

  for (const fn of autoFiles) {
    assert.deepEqual(
      lib.errors.filter((e) => e.startsWith(fn)),
      [],
      `${fn} library errors`,
    );
    const data = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "locations", fn), "utf8")) as {
      parts: Array<Record<string, unknown>>;
    };
    assert.deepEqual(validateWorldGrounding(data.parts), [], `${fn} grounding/stage errors`);
  }
});

test("v47 software WebGL CI shadow map is >= 2048px and optical FX screen blend is active", () => {
  const locSrc = fs.readFileSync(path.join(REPO_ROOT, "src/location3d/Location3D.tsx"), "utf8");
  assert.equal(locSrc.includes("softGl ? 1024"), false, "CI shadow map must not drop back to blocky 1024px");
  assert.ok(locSrc.includes("softGl ? 2048"));

  const fxSrc = fs.readFileSync(path.join(REPO_ROOT, "src/fx/Fx.tsx"), "utf8");
  assert.ok(fxSrc.includes("CUSTOM_FX_BLEND[name]"));
  for (const key of ["goldenSunburst", "cinemaLightLeak", "streetlampVolumetricGlow", "emberSparksRise"]) {
    assert.ok(key in CUSTOM_FX_REGISTRY);
    assert.equal(CUSTOM_FX_BLEND[key], "screen");
  }
});

test("v47 chunk-render CAS+eq cinema filter executes cleanly in real FFmpeg without syntax errors", () => {
  const chunkSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/chunk-render.ts"), "utf8");
  assert.ok(chunkSrc.includes("cas=0.40,eq=saturation=1.06:contrast=1.02"));

  // Real FFmpeg filtergraph execution smoke test (0.2s synthetic frame)
  execFileSync(
    ffmpegPath(),
    [
      "-v", "error",
      "-f", "lavfi", "-i", "color=c=0x3b82f6:s=720x1280:r=30:d=0.2",
      "-vf", "scale=1080:1920:flags=lanczos+accurate_rnd+full_chroma_int:out_range=tv:out_color_matrix=bt709,cas=0.40,eq=saturation=1.06:contrast=1.02,format=yuv420p",
      "-f", "null", "-",
    ],
    { stdio: ["ignore", "pipe", "pipe"], timeout: 15_000 },
  );
});
