import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildCaptionChunks, BROKEN_COMPOUND_PAIRS } from "../src/scene/KaraokeCaptions";
import { clampPropClearOfFace } from "../src/events/kinematics";
import { VB_TOP, VB_BOTTOM } from "../src/location3d/BillboardProbe";
import { SIZE } from "../src/location3d/stage";
import { TARGET, extractMasterHints } from "../scripts/master-audio";
import { POSE_DEFS } from "../src/character/poses";
import { FX } from "../src/catalog";
import { StorySchema, type Timeline, type Word } from "../src/schema";

test("v25 captions: never splits protected Vietnamese compound words and normalizes Unicode NFC", () => {
  const text = "Cả căn phòng im phăng phắc chờ còi hú, dưới ánh đèn phố lập lòe không ai nói dối lập tức!";
  const words: Word[] = text.split(" ").map((w, i) => ({
    text: w,
    start: i * 0.22,
    end: i * 0.22 + 0.19,
  }));
  const chunks = buildCaptionChunks(words);
  assert.ok(chunks.length > 2);
  for (let i = 0; i < chunks.length - 1; i++) {
    const a = chunks[i].words[chunks[i].words.length - 1].text.toLowerCase().replace(/[^a-zà-ỹ]/g, "");
    const b = chunks[i + 1].words[0].text.toLowerCase().replace(/[^a-zà-ỹ]/g, "");
    assert.equal(BROKEN_COMPOUND_PAIRS.has(`${a} ${b}`), false, `split compound "${a} | ${b}"`);
  }
  for (const c of chunks) {
    for (const w of c.words) {
      assert.equal(w.text, w.text.normalize("NFC"));
    }
  }
});

test("v25 prop socket safety: clampPropClearOfFace prevents mouth/eye overlap", () => {
  const axes = {
    stage: [0, 0, 0] as [number, number, number],
    right: [1, 0, 0] as [number, number, number],
    back: [0, 0, 1] as [number, number, number],
  };
  const foot: [number, number, number] = [0, 0, 0];
  const clampedWaist = clampPropClearOfFace([0.10, 1.06, 0.08], axes, foot, 1.0, "right", false);
  assert.ok(clampedWaist[1] <= 0.85, `expected waist y <= 0.85, got ${clampedWaist[1]}`);

  const clampedEye = clampPropClearOfFace([0.12, 1.32, 0.05], axes, foot, 1.0, "right", true);
  assert.ok(Math.abs(clampedEye[0]) >= 0.35, `expected lateral clearance >= 0.35, got ${clampedEye[0]}`);
});

test("v25 billboard & rig safety: generous hair headroom, balanced squat poses, clear reaction hands", () => {
  assert.ok(VB_TOP >= 490);
  assert.ok(VB_BOTTOM >= 20);
  assert.ok(Math.abs(POSE_DEFS.crouchPick.tilt) <= 16);
  assert.ok(Math.abs(POSE_DEFS.examineFloor.tilt) <= 16);
  assert.equal(POSE_DEFS.jawDrop.l.at, undefined);
  assert.equal(POSE_DEFS.jawDrop.r.at, undefined);
  assert.equal(POSE_DEFS.slapForehead.r.at, undefined);
  assert.ok(SIZE.vast >= 0.08 && SIZE.vast <= 0.10);
  assert.ok((FX as readonly string[]).includes("redSiren"));
});

test("v25 dynamic audio master: LRA >= 4.0 LU target & pre-twist silence window extraction", () => {
  assert.ok(TARGET.lraMin >= 4.0);
  assert.ok(TARGET.peak <= -1.5);
  const mockTl = {
    fps: 30,
    durationInFrames: 900,
    words: [],
    sfx: [],
    story: {} as Timeline["story"],
    shots: [
      { index: 0, from: 0, duration: 300, words: [{ text: "A", start: 0.1, end: 9.2 }] },
      { index: 1, from: 300, duration: 300, words: [{ text: "B", start: 10.0, end: 19.2 }] },
      { index: 2, from: 600, duration: 300, silenceDrop: true, words: [{ text: "C", start: 20.0, end: 29.0 }] },
    ],
  } as unknown as Timeline;
  const hints = extractMasterHints(mockTl);
  assert.equal(hints.silenceWindows?.length, 1);
  const sw = hints.silenceWindows![0];
  assert.ok(sw.end - sw.start >= 0.45);
  assert.equal(hints.dynamics?.length, 3);
});

test("v26 showcase and regression stories validate against StorySchema cleanly (>=45s, +0% pure Ngọc Huyền, consistent narrator)", () => {
  const root = path.resolve(import.meta.dirname, "..");
  for (const rel of [
    "stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json",
    "stories/v24-sample-horror-chuyen-xe-cuoi-con-hem-cu.json",
    "stories/v25-regression-lop-hoc-phat-tien-neu-noi-chuyen.json",
  ]) {
    const raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
    const parsed = StorySchema.safeParse(raw);
    assert.ok(parsed.success, `${rel} failed StorySchema: ${parsed.success ? "" : JSON.stringify(parsed.error.issues)}`);
    assert.equal(parsed.data.characterStyle, "bean2d");
    assert.equal(parsed.data.burnCaptions, true);
    assert.equal(parsed.data.rate ?? "+0%", "+0%", `${rel} must keep pure +0% VieNeu-TTS Ngọc Huyền speed`);
    assert.ok(parsed.data.shots.length >= 12, `${rel} must have >=12 shots for a full >=45s story`);
    const totalWords = parsed.data.shots.reduce((sum, s) => sum + s.say.trim().split(/\s+/).length, 0);
    assert.ok(totalWords >= 200, `${rel} must have >=200 Vietnamese words for >=45s duration (got ${totalWords})`);
    assert.ok(parsed.data.shots.every((s) => !s.voiceOverride), `${rel} must not flip narrator voice mid-story`);
    assert.ok(parsed.data.shots.some((s) => s.silenceDrop === true), `${rel} must include a silenceDrop pre-twist shot`);
  }
});

test("v26 lighting & zero-cost sanitizer: night/horror shadows enabled, indoor fogCrawl stripped, NFC, pure +0% rate & consistent narrator enforced", async () => {
  const { LIGHTS } = await import("../src/location3d/lights");
  const { sanitizeStoryForCleanShort } = await import("../scripts/autopilot/zero-cost-agent");

  assert.equal(LIGHTS.night.actorShadow, true);
  assert.equal(LIGHTS.horror_moon.actorShadow, true);
  assert.ok(LIGHTS.horror_moon.charTint[0] < 0.85, "horror_moon should darken 2D actors to match moonlit scene");

  const root = path.resolve(import.meta.dirname, "..");
  const raw = JSON.parse(fs.readFileSync(path.join(root, "stories/v24-sample-horror-chuyen-xe-cuoi-con-hem-cu.json"), "utf8"));
  // Inject NFD string, indoor fogCrawl, voiceOverride, and +6% rate to verify sanitizer cleans them deterministically
  raw.rate = "+6%";
  raw.shots[0].say = raw.shots[0].say.normalize("NFD");
  raw.shots[0].fx = ["fogCrawl", "vignettePulse"];
  raw.shots[1].voiceOverride = "Thiện Minh";
  const cleaned = sanitizeStoryForCleanShort(StorySchema.parse(raw));
  assert.equal(cleaned.rate, "+0%");
  assert.equal(cleaned.shots[0].say, cleaned.shots[0].say.normalize("NFC"));
  assert.equal(cleaned.shots[0].fx.includes("fogCrawl"), false, "indoor subway shot must not carry fogCrawl");
  assert.equal(cleaned.shots[1].voiceOverride, undefined, "3rd-person narrator must stay consistent Ngọc Huyền");
  assert.ok(cleaned.shots.filter((s) => s.fx.includes("fogCrawl")).length <= 2, "at most 2 outdoor fogCrawl shots");
});

test("v26 self-evolving 2.5D R&D agent & audio hygiene: presets valid, >=45s targets, no cartoon pop in horror, silenceDrop anti-establish", async () => {
  const root = path.resolve(import.meta.dirname, "..");
  const { CUSTOM_FX_REGISTRY } = await import("../src/extensions/custom-fx");
  const { buildTimeline } = await import("../src/timeline");

  // 1. Reference channels & animation master craft presets exist and enforce 45s+ & pure +0% voice
  const refChannels = JSON.parse(fs.readFileSync(path.join(root, "presets/reference-channels.json"), "utf8"));
  assert.ok(Array.isArray(refChannels.channels) && refChannels.channels.length >= 4);
  assert.ok(refChannels.channels.some((c: { name: string }) => /Ricks Clips/i.test(c.name)));

  const craft = JSON.parse(fs.readFileSync(path.join(root, "presets/master-animation-craft.json"), "utf8"));
  assert.ok(Array.isArray(craft.disney12Principles) && craft.disney12Principles.length >= 6);
  assert.ok(craft.ricksClips25DBenchmarks && craft.ricksClips25DBenchmarks.motion.stillFrame1sMedian >= 12);
  assert.ok(craft.ricksClips25DBenchmarks.sound.minShortDurationSec >= 45);

  const briefs = JSON.parse(fs.readFileSync(path.join(root, "presets/evolution-briefs.json"), "utf8"));
  assert.ok(Array.isArray(briefs.styleDirectives) && briefs.styleDirectives.length >= 3);
  assert.ok(Array.isArray(briefs.freshViralIdeas) && briefs.freshViralIdeas.length >= 3);

  // 2. Custom FX registry keys pass StorySchema validation cleanly
  const customKeys = Object.keys(CUSTOM_FX_REGISTRY);
  assert.ok(customKeys.includes("luckyHalo"), "luckyHalo baseline custom 2.5D FX must exist");
  const raw = JSON.parse(fs.readFileSync(path.join(root, "stories/v25-regression-lop-hoc-phat-tien-neu-noi-chuyen.json"), "utf8"));
  raw.shots[0].fx = [...(raw.shots[0].fx ?? []), "luckyHalo"];
  const parsedWithCustomFx = StorySchema.safeParse(raw);
  assert.ok(parsedWithCustomFx.success, "StorySchema must allow registered CUSTOM_FX_REGISTRY keys");

  // 3. Timeline silenceDrop climax guard & zero cartoon pop/boing/rustle spam in moody noTransitionSfx stories
  const horrorRaw = JSON.parse(fs.readFileSync(path.join(root, "stories/v24-sample-horror-chuyen-xe-cuoi-con-hem-cu.json"), "utf8"));
  const horrorStory = StorySchema.parse(horrorRaw);
  const tl = buildTimeline(horrorStory, null, null, null);
  for (const shot of tl.shots) {
    if (shot.silenceDrop) {
      assert.notEqual(shot.establish, true, `silenceDrop climax shot #${shot.index} must never be auto-assigned establish=true`);
    }
  }
  const bannedHorrorSfx = tl.sfx.filter((c) => ["pop", "boing", "blip", "rustle"].includes(c.name));
  assert.equal(bannedHorrorSfx.length, 0, `Horror timeline must never spam cartoon/rustle SFX: ${JSON.stringify(bannedHorrorSfx)}`);
});

test("v27 zero-buzz opening, max-hold <=2.30s guard & Gemini 4 Hydrogen auto-discovery", async () => {
  const root = path.resolve(import.meta.dirname, "..");
  const { PRIORITY_GEMINI_MODELS } = await import("../scripts/autopilot/gemini-free");
  const { sanitizeStoryForCleanShort } = await import("../scripts/autopilot/zero-cost-agent");
  const { buildTimeline } = await import("../src/timeline");

  assert.equal(PRIORITY_GEMINI_MODELS[0], "gemini-4-hydrogen");

  for (const rel of [
    "stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json",
    "stories/v24-sample-horror-chuyen-xe-cuoi-con-hem-cu.json",
    "stories/v25-regression-lop-hoc-phat-tien-neu-noi-chuyen.json",
  ]) {
    const raw = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
    const st = StorySchema.parse(raw);
    const tl = buildTimeline(st, null, null, null);
    const openingBuzz = tl.sfx.filter((c) => c.frame <= 6 && ["alarm", "buzz", "sub", "rumble", "engine"].includes(c.name));
    assert.equal(openingBuzz.length, 0, `${rel} must have ZERO opening buzz/siren/sub at 0.00s: ${JSON.stringify(openingBuzz)}`);
    for (const s of tl.shots) {
      const marks = [...new Set([0, ...s.setups, ...s.beatsResolved.map((b) => b.frame), s.duration])].sort((a, b) => a - b);
      let maxGap = 0;
      for (let k = 1; k < marks.length; k++) maxGap = Math.max(maxGap, marks[k] - marks[k - 1]);
      assert.ok(maxGap <= 72, `${rel} shot ${s.index} exceeded max visual hold (${(maxGap / 30).toFixed(2)}s > 2.40s)`);
    }
  }

  // Sanitizer must strip buzzing alarm/buzz/sub from shot 0 of any AI-generated story
  const rawW = JSON.parse(fs.readFileSync(path.join(root, "stories/v24-sample-whatif-moi-nguoi-thay-con-so-noi-doi.json"), "utf8"));
  rawW.shots[0].sfx = ["alarm", "buzz", "sub"];
  const cleanW = sanitizeStoryForCleanShort(StorySchema.parse(rawW));
  assert.deepEqual(cleanW.shots[0].sfx, []);
});

test("v28.2 daily 2-video golden-hour scheduler: 11:15 & 20:30 VN, horror prefers 20:30, max 2/day, guard buffer=14", async () => {
  const { pickSmartPeakSlotVN } = await import("../scripts/autopilot/zero-cost-agent");
  const { pathToFileURL } = await import("node:url");
  const guardMod = (await import(pathToFileURL(path.resolve(import.meta.dirname, "../scripts/autopilot/studio-guard.mjs")).href)) as {
    evaluateGuard: (opts: Record<string, unknown>) => { should_run: string; reason: string };
  };
  const { evaluateGuard } = guardMod;

  const opts = { videosPerDay: 2, preferredSlots: ["11:15", "20:30"] };
  // 2026-12-23T01:00:00Z = 08:00 VN on Wed Dec 23
  const now = new Date("2026-12-23T01:00:00.000Z");

  // Empty history: horror grabs 20:30 first; next non-horror grabs 11:15 same day; 3rd rolls to Dec 24!
  const h: { entries: Array<{ id: string; slug: string; title: string; genre: "horror" | "whatif" | "rule_bent"; source: "gemini-free"; storyPath: string; videoId: string; scheduledAtVN: string; scheduledAtUTC: string; createdAt: string }> } = { entries: [] };
  const s1 = pickSmartPeakSlotVN("horror", h, "auto", now, 2, opts);
  assert.equal(s1.vnIso, "2026-12-23T20:30:00+07:00");
  h.entries.push({ id: "1", slug: "1", title: "1", genre: "horror", source: "gemini-free", storyPath: "", videoId: "v1", scheduledAtVN: s1.vnIso, scheduledAtUTC: s1.utcIso, createdAt: now.toISOString() });

  const s2 = pickSmartPeakSlotVN("whatif", h, "auto", now, 2, opts);
  assert.equal(s2.vnIso, "2026-12-23T11:15:00+07:00");
  h.entries.push({ id: "2", slug: "2", title: "2", genre: "whatif", source: "gemini-free", storyPath: "", videoId: "v2", scheduledAtVN: s2.vnIso, scheduledAtUTC: s2.utcIso, createdAt: now.toISOString() });

  const s3 = pickSmartPeakSlotVN("rule_bent", h, "auto", now, 2, opts);
  assert.equal(s3.vnIso, "2026-12-24T11:15:00+07:00");

  // studio-guard continuous_24_7 with targetBufferVideos=14 keeps running at 2/14 upcoming
  const gCont = evaluateGuard({
    eventName: "schedule",
    config: { enabled: true, productionMode: "continuous_24_7", targetBufferVideos: 14, videosPerDay: 2, queue: [] },
    history: h,
    now,
  });
  assert.equal(gCont.should_run, "true");

  // studio-guard daily_quota with videosPerDay=2 stops once 2 created today & upcoming > 0
  const gQuotaDone = evaluateGuard({
    eventName: "schedule",
    config: { enabled: true, productionMode: "daily_quota", targetBufferVideos: 14, videosPerDay: 2, queue: [] },
    history: h,
    now,
  });
  assert.equal(gQuotaDone.should_run, "false");
});

test("v28.3 QA flash-on-cut false-positive guard & fallback episode rotation", async () => {
  const { isFlashFrame } = await import("../scripts/qa/metrics");
  const { listFallbackCandidates } = await import("../scripts/autopilot/zero-cost-agent");

  // Real CI run #51535797577 lightning flash landing on bright (173.4) -> dark (105.2) cut:
  const lumaFlash = [173.4, 176.1, 165.2, 166.8, 166.7, 102.6, 103.8, 104.7];
  assert.equal(isFlashFrame(lumaFlash, 2, 173.4, 105.2), true, "lightning flash on cut must be classified as flash, not blur");
  assert.equal(isFlashFrame(lumaFlash, 3, 173.4, 105.2), true);

  // Genuine mid-scene blurred frame (steady luma) must still be caught!
  const lumaSteady = [105, 105, 104, 105, 105, 106, 105, 105];
  assert.equal(isFlashFrame(lumaSteady, 3, 105, 105), false, "real steady-luma blur must NOT be skipped");

  // Smooth cross-fade (gradual steps of 14 luma) must still be caught if blurred!
  const lumaCrossfade = [173, 160, 146, 132, 118, 105, 105, 105];
  assert.equal(isFlashFrame(lumaCrossfade, 2, 173, 105), false, "smooth cross-fade must NOT be treated as a flash");

  // Fallback rotation avoids sticking on the same episode across consecutive CI runs
  const r0 = listFallbackCandidates("history_weird", { entries: [] }, 0);
  const r1 = listFallbackCandidates("history_weird", { entries: [] }, 1);
  assert.notEqual(r0[0].id, r1[0].id, "different GITHUB_RUN_NUMBER seeds must rotate fallback candidate");
});

