import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LIGHTS, LOOK, ALL_LIGHT_NAMES } from "../src/location3d/lights";
import { CUSTOM_MOODS } from "../src/extensions/custom-moods";
import { StorySchema } from "../src/schema";
import { pickNextGenre } from "../scripts/autopilot/zero-cost-agent";

const REPO_ROOT = process.cwd();

test("v44 every auto-evolved CUSTOM_MOOD is live in Three.js LIGHTS and LOOK", () => {
  for (const id of Object.keys(CUSTOM_MOODS)) {
    assert.ok(ALL_LIGHT_NAMES.includes(id), `missing ${id} in ALL_LIGHT_NAMES`);
    const p = LIGHTS[id];
    const lk = LOOK[id];
    assert.ok(p, `missing LIGHTS[${id}]`);
    assert.ok(lk, `missing LOOK[${id}]`);
    assert.ok(Number.isFinite(p.sunI) && p.sunI >= 1.0);
    assert.ok(Number.isFinite(p.hemiI) && p.hemiI >= 0.3);
    assert.equal(p.lit.length, 3);
    assert.equal(p.shade.length, 3);
    assert.equal(lk.sky.c.length, 5);
    assert.ok(lk.cloud.lit.startsWith("#"));
  }
});

test("v44 StorySchema accepts auto-evolved custom moods (boiling_frost_flare, saigon_neon_rain) in shots and thumbnail", () => {
  const sample = {
    title: "Thử Nghiệm Bảng Màu Mới",
    cast: { hero: { color: "#ff5500" } },
    thumbnail: { headlineWhite: "BĂNG SÔI!", light: "saigon_neon_rain" },
    shots: [
      {
        say: "Trời đổ tuyết xanh huyền ảo dưới ánh trăng rực sáng.",
        location: "auto_snow_balcony_extreme",
        light: "boiling_frost_flare",
        actors: [{ id: "hero", x: 0.5, z: 0.55 }],
      },
    ],
  };
  const parsed = StorySchema.safeParse(sample);
  assert.equal(parsed.success, true, parsed.success ? "" : parsed.error.message);
  if (parsed.success) {
    assert.equal(parsed.data.shots[0].light, "boiling_frost_flare");
    assert.equal(parsed.data.thumbnail?.light, "saigon_neon_rain");
  }
  const bad = StorySchema.safeParse({
    ...sample,
    shots: [{ ...sample.shots[0], light: "not_a_real_mood_xyz" }],
  });
  assert.equal(bad.success, false);
});

test("v44 pickNextGenre applies audience bandit weights and forbids back-to-back repeats", () => {
  const hist = {
    entries: [
      {
        id: "1",
        slug: "s1",
        title: "t1",
        genre: "horror" as const,
        source: "gemini-free" as const,
        storyPath: "",
        videoId: "v1",
        scheduledAtUTC: "2026-12-20T00:00:00Z",
        scheduledAtVN: "2026-12-20T07:00:00+07:00",
        commentPosted: true,
        createdAt: "2026-12-20T00:00:00Z",
      },
      {
        id: "2",
        slug: "s2",
        title: "t2",
        genre: "rule_bent" as const,
        source: "gemini-free" as const,
        storyPath: "",
        videoId: "v2",
        scheduledAtUTC: "2026-12-21T00:00:00Z",
        scheduledAtVN: "2026-12-21T07:00:00+07:00",
        commentPosted: true,
        createdAt: "2026-12-21T00:00:00Z",
      },
      {
        id: "3",
        slug: "s3",
        title: "t3",
        genre: "history_weird" as const,
        source: "gemini-free" as const,
        storyPath: "",
        videoId: "v3",
        scheduledAtUTC: "2026-12-22T00:00:00Z",
        scheduledAtVN: "2026-12-22T07:00:00+07:00",
        commentPosted: true,
        createdAt: "2026-12-22T00:00:00Z",
      },
    ],
  };

  // Last genre is history_weird -> MUST NOT pick history_weird again!
  // Equal count (1 each), rule_bent has weight 1.50 vs horror 0.70 -> MUST prefer rule_bent!
  const picked = pickNextGenre("auto", hist, ["horror", "rule_bent", "history_weird"], {
    horror: 0.7,
    rule_bent: 1.5,
    history_weird: 1.5,
  });
  assert.equal(picked, "rule_bent");
});

test("v44 zero-cost-agent wires active critic rewrite loop, JSON repair, and custom moods", () => {
  const zca = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  assert.ok(zca.includes("buildCriticRewritePrompt"));
  assert.ok(zca.includes("parseOrRepairJson"));
  assert.ok(zca.includes("bestDraft"));
  assert.ok(zca.includes("evolvedMoodKeys"));
});
