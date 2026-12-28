import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  recordProviderOutcome,
  rankProviders,
  parseOrRepairJson,
  type LlmBrainStats,
} from "../scripts/autopilot/llm-router";
import {
  critiqueStory,
  selectBestCandidate,
  buildCriticRewritePrompt,
} from "../scripts/autopilot/story-critic";
import {
  trainFromAudienceStats,
  type TrainingMemory,
} from "../scripts/autopilot/self-train";
import { CUSTOM_FX_REGISTRY } from "../src/extensions/custom-fx";
import { CUSTOM_MOODS } from "../src/extensions/custom-moods";

const REPO_ROOT = process.cwd();

test("v43 llm-router circuit breaker, dynamic ranking, and JSON auto-repair", () => {
  const stats: LlmBrainStats = { version: "v43", updatedAt: "", providers: {} };
  const t0 = 1_700_000_000_000;

  // 2 consecutive failures put gemini into 10m cooldown -> groq rises to #1
  recordProviderOutcome(stats, "gemini", false, 9000, "429 quota", t0);
  assert.equal(stats.providers.gemini.cooldownUntil, undefined);
  recordProviderOutcome(stats, "gemini", false, 9000, "429 quota", t0);
  assert.ok(stats.providers.gemini.cooldownUntil);

  const ranked = rankProviders(["gemini", "groq", "openrouter"], stats, "creative", t0 + 1000);
  assert.equal(ranked[0], "groq");
  assert.equal(ranked[ranked.length - 1], "gemini");

  // Once cooldown expires, success clears cooldown cleanly
  recordProviderOutcome(stats, "gemini", true, 1800, undefined, t0 + 11 * 60_000);
  assert.equal(stats.providers.gemini.cooldownUntil, undefined);
  assert.equal(stats.providers.gemini.consecutiveFailures, 0);

  // Flaky history (1/3) means gemini stays cautiously ranked behind healthy priors until proven stable
  const cautiousRank = rankProviders(["groq", "openrouter", "gemini"], stats, "coding", t0 + 11 * 60_000 + 500);
  assert.notEqual(cautiousRank[0], "gemini");
  for (let i = 0; i < 6; i++) recordProviderOutcome(stats, "gemini", true, 1600, undefined, t0 + 11 * 60_000 + 1000 + i * 100);
  const restoredRank = rankProviders(["groq", "openrouter", "gemini"], stats, "coding", t0 + 11 * 60_000 + 3000);
  assert.equal(restoredRank[0], "gemini");

  // JSON auto-repair handles markdown fences, trailing commas, smart quotes, truncated braces
  const r1 = parseOrRepairJson<{ a: number; b: string[] }>("```json\n{\"a\": 1, \"b\": [“x”, \"y\",],}\n```");
  assert.equal(r1.a, 1);
  assert.deepEqual(r1.b, ["x", "y"]);

  const r2 = parseOrRepairJson<{ title: string; shots: Array<{ say: string }> }>(
    "Here is JSON: {\"title\": \"Test\", \"shots\": [{\"say\": \"Xin chào\"}",
  );
  assert.equal(r2.title, "Test");
  assert.equal(r2.shots[0].say, "Xin chào");
});

test("v43 story-critic scores strong vs cliché stories accurately and selects best candidate", () => {
  const weak = {
    title: "Bật đèn tắt đèn trao chìa khóa vàng",
    shots: [
      { say: "Xin chào các bạn hôm nay mình sẽ kể chuyện giải chạy marathon thật thú vị.", location: "room", camera: "static", camAngle: "eye" },
      { say: "Rồi mọi người đi bộ bình thường thôi.", location: "room", camera: "static", camAngle: "eye" },
    ],
  };
  const strong = {
    title: "Sẽ Ra Sao Nếu Tên Trộm Giật Vali Giữa Giải Chạy Marathon?",
    shots: [
      {
        say: "Sẽ ra sao nếu một tên trộm bỗng lao thẳng vào giải chạy marathon đông nghẹt?",
        location: "auto_night_market_saigon",
        light: "saigon_neon_rain",
        camera: "pushIn",
        camAngle: "low",
        fx: ["kineticSpeedLines"],
        crowd: { count: 80 },
        beats: [{ at: "lao" }],
        actors: [{ id: "thief", moveTo: [0.8, 0.5] }],
      },
      {
        say: "Lão thợ rèn và viên cảnh sát lập tức đuổi theo sát gót khi tên trộm bật tung nắp vali bạc!",
        location: "auto_night_market_saigon",
        camera: "tracking",
        camAngle: "worm",
        events: [{ action: "openDoor" }],
      },
      {
        say: "Ông trọng tài giơ cao còi vàng, còn thanh niên bán nước vội kéo xe chắn ngang lối rẽ bất ngờ!",
        location: "auto_night_market_saigon",
        camera: "arcRight",
        camAngle: "high",
        beats: [{ at: "kéo" }],
      },
      {
        say: "Giữa con phố rực đèn, tên trộm trượt chân ngã nhào khi đám đông khán giả vây kín mọi ngả đường đua!",
        location: "auto_night_market_saigon",
        camera: "dollyBack",
        camAngle: "bird",
        crowd: { count: 100 },
        events: [{ action: "fall" }],
        silenceDrop: true,
      },
      {
        say: "Hóa ra bên trong chiếc vali bạc không hề có vàng, ai ngờ toàn bộ chỉ là hàng trăm đôi tất trắng của ban tổ chức giải chạy! Tên trộm ngơ ngác cười trừ giữa tiếng vỗ tay rần rần!",
        location: "auto_night_market_saigon",
        camera: "zoomOut",
        camAngle: "dutch",
        fx: ["goldenSunburst"],
        beats: [{ at: "cười" }],
      },
    ],
  };

  // Pad strong story words slightly to verify full 45s+ pacing threshold
  strong.shots.push({
    say: "Cả phố bật cười sảng khoái vì cú lật kèo ngoạn mục nhất năm, còn viên cảnh sát lặng lẽ trao cho tên trộm một chiếc khăn lau mồ hôi đầy trớ trêu ngay trên vạch đích sáng rực!",
    location: "auto_night_market_saigon",
    camera: "orbit",
    camAngle: "ots",
    fx: ["floatingDustMotes"],
    beats: [{ at: "trao" }],
  });

  const ctx = {
    bannedCliches: ["trao chìa khóa vàng", "bật đèn tắt đèn"],
    recentTitles: ["Bật đèn tắt đèn trao chìa khóa vàng ở tầng 13"],
  };
  const weakRep = critiqueStory(weak, ctx);
  const strongRep = critiqueStory(strong, ctx);

  assert.equal(weakRep.pass, false);
  assert.ok(weakRep.totalScore < 50, `expected weak < 50, got ${weakRep.totalScore}`);
  assert.ok(buildCriticRewritePrompt(weakRep).includes("Điểm yếu:"));

  assert.equal(strongRep.pass, true);
  assert.ok(strongRep.totalScore >= 85, `expected strong >= 85, got ${strongRep.totalScore}`);
  assert.equal(selectBestCandidate([weak, strong], ctx).best.title, strong.title);
});

test("v43 self-train learns real genrePerformance, winningHookPatterns, and smoothed bandit weights", () => {
  const mem: TrainingMemory = {
    version: "v38",
    updatedAt: "",
    qualityTargets: {},
    learnedRules: [],
    bannedCliches: [],
    asrLoanwordAliases: {},
    runHistory: [],
  };
  const res = trainFromAudienceStats(mem, [
    { title: "Sẽ Ra Sao Nếu Bạn Có Thể Thở Dưới Nước?", genre: "history_weird", views: 1389, likes: 7 },
    { title: "Chuyện Gì Xảy Ra Khi Mọi Ma Sát Biến Mất?", genre: "rule_bent", views: 1265, likes: 11 },
    { title: "Đừng Bấm Tầng 13 Lúc 3 Giờ Sáng", genre: "horror", views: 1242, likes: 6 },
  ]);
  assert.equal(res.updated, true);
  assert.equal(mem.version, "v43");
  assert.ok(mem.genrePerformance?.history_weird.avgViews === 1389);
  assert.ok((mem.winningHookPatterns?.length ?? 0) >= 3);
  assert.equal(mem.winningHookPatterns?.[0].pattern, "Sẽ Ra Sao Nếu ...?");
  for (const w of Object.values(mem.recommendedGenreWeights ?? {})) {
    assert.ok(w >= 0.6 && w <= 1.5, `weight ${w} out of smoothed [0.6, 1.5] band`);
  }
});

test("v43 integration: evolved assets (11+ FX, 5+ moods, snow balcony), router & critic wired cleanly", () => {
  assert.ok(Object.keys(CUSTOM_FX_REGISTRY).length >= 11, "expected >= 11 FX including streetlampVolumetricGlow");
  assert.ok(Object.keys(CUSTOM_MOODS).length >= 5, "expected >= 5 moods including boiling_frost_flare");
  assert.ok(fs.existsSync(path.join(REPO_ROOT, "locations/auto_snow_balcony_extreme.json")));

  const zca = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/zero-cost-agent.ts"), "utf8");
  assert.ok(zca.includes("CUSTOM_MOODS"));
  assert.ok(zca.includes("critiqueStory"));
  assert.ok(zca.includes("recordCritiqueScore"));

  const rvc = fs.readFileSync(path.join(REPO_ROOT, "scripts/autopilot/research-viral-channels.ts"), "utf8");
  assert.ok(rvc.includes("callSmartFreeLlm"));
  assert.ok(rvc.includes("parseOrRepairJson"));

  const wf = fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/autonomous-rd-evolution.yml"), "utf8");
  assert.ok(wf.includes("- train"));
  assert.ok(wf.includes("state/llm-brain-stats.json"));
});
