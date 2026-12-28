import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isNightLight, isWarmMagicLight } from "../src/location3d/lights";
import { runAntiFlawShield } from "../scripts/qa/anti-flaw-shield";

const REPO_ROOT = process.cwd();

test("v45 isNightLight and isWarmMagicLight classify built-in and custom evolved moods accurately", () => {
  assert.equal(isNightLight("night"), true);
  assert.equal(isNightLight("apollo_blue_moon"), true);
  assert.equal(isNightLight("saigon_neon_rain"), true);
  assert.equal(isNightLight("day"), false);
  assert.equal(isNightLight("golden_forge_dusk"), false);

  assert.equal(isWarmMagicLight("golden"), true);
  assert.equal(isWarmMagicLight("golden_forge_dusk"), true);
  assert.equal(isWarmMagicLight("night"), false);
});

test("v45 8-layer Anti-Flaw Shield guards FFmpeg regression, CI healer, custom FX/moods, and AI brain wiring", () => {
  const rep = runAntiFlawShield();
  assert.ok(rep.totalCount >= 8, `expected >= 8 shield checks, got ${rep.totalCount}`);
  assert.equal(
    rep.passed,
    true,
    `shield failed: ${rep.checks.filter((c) => !c.pass).map((c) => `${c.id}:${c.detail}`).join(" | ")}`,
  );
  assert.ok(rep.checks.some((c) => c.layer === 7 && c.pass));
  assert.ok(rep.checks.some((c) => c.layer === 8 && c.pass));
});

test("v45 autopilot shares llm-router Bayesian ranking and telemetry", () => {
  const zca = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  assert.ok(zca.includes("rankProviders("));
  assert.ok(zca.includes("recordProviderOutcome("));
  assert.ok(zca.includes("saveLlmBrainStats("));
});
