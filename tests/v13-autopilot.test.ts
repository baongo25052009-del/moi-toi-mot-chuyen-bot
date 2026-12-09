import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { StorySchema } from "../src/schema";
import { DEFAULT_CONFIG } from "../scripts/autopilot/types";
import { computeBufferCoverage, pickNextGoldenSlot, preview14DayCalendar } from "../scripts/autopilot/vn-schedule";
import {
  acquireRenderLock,
  cleanPublishedArtifacts,
  getProcessStartTicks,
  inspectRenderLock,
  reclaimDeadOrFrozenLock,
  reconcileAllFromDisk,
  releaseRenderLock,
  writeJsonAtomic,
} from "../scripts/autopilot/lock-and-disk";
import { auditStoryAudio, checkPublishEligibility, emitOwnerNotification } from "../scripts/autopilot/sound-and-publish-gate";
import { decideDispatch, loadOrCreateQueue, markJobPublished, refillLaneBuffer, runTick } from "../scripts/autopilot/orchestrator";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeTmpCfg() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "beanmen-autopilot-test-"));
  return { base, cfg: DEFAULT_CONFIG(base, path.join(base, "state")) };
}

test("v13 Vietnam Golden-Hour Scheduler (Asia/Ho_Chi_Minh): Long-Form 20:00 Wed/Sat, Shorts 21:00 daily -> 11:45 on Long-Form days", () => {
  const { base, cfg } = makeTmpCfg();
  try {
    // Fixed reference: Tuesday 2026-12-01 08:00 VN = 2026-12-01T01:00:00Z
    const now = new Date("2026-12-01T01:00:00.000Z");

    const lf1 = pickNextGoldenSlot("longform", [], cfg, now);
    // Next Wed is 2026-12-02 at 20:00 +07:00
    assert.equal(lf1.vnIso, "2026-12-02T20:00:00+07:00");
    assert.equal(lf1.utcIso, "2026-12-02T13:00:00.000Z");

    // Tuesday Short (non-longform day) -> 21:00 +07:00
    const shTue = pickNextGoldenSlot("shorts", [], cfg, now);
    assert.equal(shTue.vnIso, "2026-12-01T21:00:00+07:00");

    // Wednesday Short (longform day!) -> automatically shifts to 11:45 +07:00 to prevent cannibalization!
    const shWed = pickNextGoldenSlot(
      "shorts",
      [{
        slug: "s1", lane: "shorts", title: "t", storyPath: "", actionsPath: "", outDir: "",
        status: "SCHEDULED", createdAt: "", updatedAt: "", scheduledAtVN: "2026-12-01T21:00:00+07:00", attempts: 0,
      }],
      cfg,
      now,
    );
    assert.equal(shWed.vnIso, "2026-12-02T11:45:00+07:00");

    const cal = preview14DayCalendar(cfg, now);
    assert.equal(cal.length, 14);
    assert.ok(cal.some((r) => r.longformSlot?.startsWith("20:00")));
    assert.ok(cal.some((r) => r.shortsSlot.startsWith("11:45")));
    assert.ok(cal.some((r) => r.shortsSlot.startsWith("21:00")));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("v13 14-Day Buffer Auto-Refill fills 14 Shorts + 4 Long-Form with zero duplicate episodes & refills on publish", () => {
  const { base, cfg } = makeTmpCfg();
  try {
    const now = new Date("2026-12-01T01:00:00.000Z");
    const state = loadOrCreateQueue(cfg);
    const addedS = refillLaneBuffer(state, "shorts", cfg, now, false);
    const addedL = refillLaneBuffer(state, "longform", cfg, now, false);

    assert.equal(addedS.length, 14, "14-day Shorts buffer at 1/day needs 14 items");
    assert.equal(addedL.length, 4, "14-day Long-Form buffer at 2/week needs 4 items");
    assert.equal(new Set(state.usedEpisodeIds).size, 18, "All 18 enqueued episode IDs must be unique");

    // Second refill should add 0 while buffer is full
    assert.equal(refillLaneBuffer(state, "shorts", cfg, now, false).length, 0);
    assert.equal(refillLaneBuffer(state, "longform", cfg, now, false).length, 0);

    // Save queue, mark 1 Short published -> auto-refills +1 Short & emits exactly 1 PUBLISHED notification!
    writeJsonAtomic(path.join(cfg.stateDir, "queue.json"), state);
    const firstShort = addedS[0];
    fs.mkdirSync(path.join(firstShort.outDir, "chunks"), { recursive: true });
    fs.writeFileSync(path.join(firstShort.outDir, "chunks", "chunk_0000.mkv"), "temp");
    const pub = markJobPublished(cfg, firstShort.slug, "dQw4w9WgXcQ", now);
    assert.equal(pub.notified, true);
    assert.equal(pub.cleaned, 1, "Should clean temp chunks/ after confirmed publish");
    assert.equal(pub.refilled, 1, "Should immediately refill +1 Short to keep 14-day buffer full");
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("v13 Crash Recovery: Linux /proc PID-reuse-safe render.lock & Disk-Truth reconciliation override stale worklogs", () => {
  const { base, cfg } = makeTmpCfg();
  try {
    const myTicks = getProcessStartTicks(process.pid);
    assert.ok(myTicks && myTicks.length > 0, "Should read real Linux /proc/<pid>/stat starttime ticks");

    // 1. Acquire live lock -> second acquire must fail (strictly MAX 1 heavy render!)
    const lock = acquireRenderLock(cfg, { slug: "lf_e001", lane: "longform", cmd: "test" });
    assert.ok(lock);
    assert.equal(acquireRenderLock(cfg, { slug: "sh_e002", lane: "shorts", cmd: "test" }), null);
    assert.equal(inspectRenderLock(cfg).state, "ACTIVE");
    releaseRenderLock(cfg);
    assert.equal(inspectRenderLock(cfg).state, "FREE");

    // 2. Simulate VM restart leaving a stale lock with wrong startTimeTicks (even if PID exists!)
    writeJsonAtomic(path.join(cfg.stateDir, "render.lock"), {
      pid: process.pid,
      startTimeTicks: "999999999999",
      slug: "lf_e001",
      lane: "longform",
      cmd: "old-before-reboot",
      startedAt: new Date(Date.now() - 3600000).toISOString(),
      heartbeatAt: new Date(Date.now() - 3600000).toISOString(),
    });
    assert.equal(inspectRenderLock(cfg).state, "STALE_DEAD_PID", "Mismatched startTimeTicks must detect reused PID after VM reboot!");
    const rec = reclaimDeadOrFrozenLock(cfg);
    assert.equal(rec.reclaimed, true);
    assert.equal(inspectRenderLock(cfg).state, "FREE");

    // 3. Disk-Truth Reconciler overrides stale queue status based on real disk files
    const state = loadOrCreateQueue(cfg);
    const out1 = path.join(base, "out", "sh_e001");
    const out2 = path.join(base, "out", "lf_e002");
    fs.mkdirSync(path.join(out1, "chunks"), { recursive: true });
    fs.writeFileSync(path.join(out1, "chunks", "chunk_0000.mkv"), "ok");
    fs.writeFileSync(path.join(out1, "chunks", "chunk_0001.mkv.part"), "partial-must-be-ignored");
    writeJsonAtomic(path.join(out2, "delivery.json"), { readyForDelivery: true });

    state.jobs.push(
      {
        slug: "sh_e001", lane: "shorts", title: "S", storyPath: "", actionsPath: "", outDir: out1,
        status: "SCRIPTED", createdAt: "", updatedAt: "", attempts: 0,
      },
      {
        slug: "lf_e002", lane: "longform", title: "L", storyPath: "", actionsPath: "", outDir: out2,
        status: "RENDERING", createdAt: "", updatedAt: "", attempts: 0,
      },
    );
    const changes = reconcileAllFromDisk(state, cfg);
    assert.equal(state.jobs[0].status, "RENDERING");
    assert.equal(state.jobs[0].renderChunksDone, 1, "Must count ONLY finalized .mkv chunks, ignoring .part");
    assert.equal(state.jobs[1].status, "FINALIZED", "delivery.json must override stale RENDERING worklog");
    assert.equal(changes.length, 2);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("v13 2-Lane Preemption: Long-Form running > 4h or urgent Shorts buffer triggers PREEMPT_FOR_SHORTS cleanly", () => {
  const { base, cfg } = makeTmpCfg();
  try {
    const now = new Date("2026-12-03T10:00:00.000Z");
    const state = loadOrCreateQueue(cfg);
    state.jobs.push(
      {
        slug: "lf_e001", lane: "longform", title: "Long", storyPath: "", actionsPath: "", outDir: path.join(base, "out/lf_e001"),
        status: "RENDERING", createdAt: "", updatedAt: "", scheduledAtUTC: "2026-12-05T13:00:00.000Z", attempts: 0,
      },
      {
        slug: "sh_e002", lane: "shorts", title: "Short", storyPath: "", actionsPath: "", outDir: path.join(base, "out/sh_e002"),
        status: "SCRIPTED", createdAt: "", updatedAt: "", scheduledAtUTC: "2026-12-03T14:00:00.000Z", attempts: 0,
      },
    );

    // Active lock held by Long-Form (with Shorts ready buffer = 0 days <= 3 days)
    const lock = acquireRenderLock(cfg, { slug: "lf_e001", lane: "longform", cmd: "chunk-render" });
    assert.ok(lock);
    const decision = decideDispatch(state, cfg, now);
    assert.equal(decision.action, "PREEMPT_LONGFORM");
    if (decision.action === "PREEMPT_LONGFORM") {
      assert.equal(decision.forShortSlug, "sh_e002");
      assert.equal(decision.longSlug, "lf_e001");
    }
    releaseRenderLock(cfg);

    // Once Long-Form yields and releases lock, Short gets dispatched immediately!
    const nextDec = decideDispatch(state, cfg, now);
    assert.equal(nextDec.action, "START_RENDER");
    if (nextDec.action === "START_RENDER") {
      assert.equal(nextDec.job.slug, "sh_e002");
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("v13 Sound Guard catches Muse AI's real 'shimmer' & 'thud' bugs and 6-Gate Autopublish blocks bad videos while allowing fully verified ones", () => {
  // 1. Real Muse AI midnight guitar story MUST fail Sound Guard (shimmer + thud on gõ cửa!)
  const realGuitarPath = path.join(ROOT, "stories/tieng-dan-luc-nua-dem-tang-tren.json");
  const realGuitar = StorySchema.parse(JSON.parse(fs.readFileSync(realGuitarPath, "utf8")));
  const badAudit = auditStoryAudio(realGuitar);
  assert.equal(badAudit.passed, false, "Must catch shimmer & thud in tieng-dan-luc-nua-dem-tang-tren.json");
  assert.ok(badAudit.errors.some((e) => e.includes("shimmer")));
  assert.ok(badAudit.errors.some((e) => e.includes("thud")));

  // 2. Test strict 6-gate publish checker + silent reporter deduplication
  const { base, cfg } = makeTmpCfg();
  try {
    const outDir = path.join(base, "out/good_ep");
    const storyPath = path.join(base, "good_ep.json");
    const mp4Path = path.join(outDir, "good_ep.mp4");
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(mp4Path, "fake-mp4-bytes");
    const sha = crypto.createHash("sha256").update(fs.readFileSync(mp4Path)).digest("hex");

    // Clean night story (zero blacklisted SFX)
    writeJsonAtomic(storyPath, {
      title: "Tiếng Đàn Đêm Khuya",
      format: "9:16",
      music: "none",
      noTransitionSfx: true,
      cast: { a: { color: "#2d7ce6" } },
      shots: [{ say: "Đêm khuya cô gõ cửa gỗ nhẹ nhàng.", location: "open_world_livingroom", sfx: ["knock"], actors: [{ id: "a", x: 0.5, z: 0.5 }] }],
    });

    // Without delivery/gate/copyright -> MUST BE BLOCKED!
    assert.equal(checkPublishEligibility(outDir, storyPath).eligible, false);

    // Add bad motion (8.12% < 10%) -> STILL BLOCKED!
    writeJsonAtomic(path.join(outDir, "delivery.json"), {
      readyForDelivery: true,
      file: "good_ep.mp4",
      proof: { candidateSha256: sha },
      review: { watchedFullVideo: true, listenedFullAudio: true, checks: [{ passed: true }] },
    });
    writeJsonAtomic(path.join(outDir, "gate.json"), {
      technicalPassed: true,
      results: [
        { id: "motion.median", value: 8.12 },
        { id: "motion.dead", value: 0 },
        { id: "sound.lufs", value: -14.0 },
        { id: "sound.peak", value: -2.0 },
      ],
    });
    writeJsonAtomic(path.join(outDir, "copyright.cleared.json"), {
      slug: "good_ep", checkedAt: new Date().toISOString(), contentIdClean: true, allTracksLicensed: true,
    });
    const blockedLowMotion = checkPublishEligibility(outDir, storyPath);
    assert.equal(blockedLowMotion.eligible, false);
    assert.ok(blockedLowMotion.reasons.some((r) => r.includes("motion.median")));

    // Fix motion to 14.72% -> ALL 6 GATES PASS!
    writeJsonAtomic(path.join(outDir, "gate.json"), {
      technicalPassed: true,
      results: [
        { id: "motion.median", value: 14.72 },
        { id: "motion.dead", value: 0 },
        { id: "sound.lufs", value: -14.02 },
        { id: "sound.peak", value: -2.05 },
      ],
    });
    const passed = checkPublishEligibility(outDir, storyPath);
    assert.equal(passed.eligible, true, `Expected all 6 gates to pass, got: ${passed.reasons.join("; ")}`);

    // Silent reporter cooldown: same NEED_OWNER within 24h is suppressed!
    const t0 = new Date("2026-12-03T10:00:00.000Z");
    const a1 = emitOwnerNotification(cfg, { kind: "NEED_OWNER", dedupKey: "oauth_expired", headline: "Auth", body: "Login" }, t0);
    const a2 = emitOwnerNotification(cfg, { kind: "NEED_OWNER", dedupKey: "oauth_expired", headline: "Auth", body: "Login" }, new Date(t0.getTime() + 3600000));
    assert.equal(a1.emitted, true);
    assert.equal(a2.emitted, false, "Duplicate NEED_OWNER alert within 24h must be suppressed!");

    // Dry-run tick smoke test
    const tick = runTick(cfg, { dryRun: true, writeFiles: false, now: t0 });
    assert.equal(tick.refilledShorts, 14);
    assert.equal(tick.refilledLongform, 4);
    assert.equal(computeBufferCoverage("shorts", loadOrCreateQueue(cfg).jobs, cfg, t0).deficitItems, 0);
    assert.equal(cleanPublishedArtifacts(outDir), 0);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

import {
  consumeQuota,
  publishEpisodeToYouTube,
  QUOTA_COSTS,
  type FetchLike,
} from "../scripts/autopilot/youtube-publish";

function setupFinalizedEpisode(base: string, cfg: ReturnType<typeof DEFAULT_CONFIG>, slug: string, motionMedian = 14.5) {
  const outDir = path.join(base, "out", slug);
  const storyPath = path.join(base, `${slug}.json`);
  const mp4Path = path.join(outDir, `${slug}.mp4`);
  const thumbPath = path.join(outDir, "thumbnail-1280x720.png");
  const srtPath = path.join(outDir, `${slug}.srt`);
  fs.mkdirSync(path.join(outDir, "chunks"), { recursive: true });
  fs.writeFileSync(path.join(outDir, "chunks", "chunk_0000.mkv"), "temp-chunk");
  fs.writeFileSync(mp4Path, "fake-final-mp4-content-1234567890");
  fs.writeFileSync(thumbPath, "fake-png-bytes");
  fs.writeFileSync(srtPath, "1\n00:00:00,000 --> 00:00:03,000\nĐêm khuya cô gõ cửa gỗ nhẹ nhàng.\n");
  const sha = crypto.createHash("sha256").update(fs.readFileSync(mp4Path)).digest("hex");

  writeJsonAtomic(storyPath, {
    title: "Sẽ Ra Sao Nếu Bạn Nghe Thấy Tiếng Đàn Lúc Nửa Đêm?",
    format: "16:9",
    music: "none",
    noTransitionSfx: true,
    cast: { a: { color: "#2d7ce6" } },
    shots: [{ say: "Đêm khuya cô gõ cửa gỗ nhẹ nhàng.", location: "open_world_livingroom", sfx: ["knock"], actors: [{ id: "a", x: 0.5, z: 0.5 }] }],
  });
  writeJsonAtomic(path.join(outDir, "delivery.json"), {
    readyForDelivery: true,
    file: `${slug}.mp4`,
    proof: { candidateSha256: sha },
    review: { watchedFullVideo: true, listenedFullAudio: true, checks: [{ passed: true }] },
  });
  writeJsonAtomic(path.join(outDir, "gate.json"), {
    technicalPassed: true,
    results: [
      { id: "motion.median", value: motionMedian },
      { id: "motion.dead", value: 0 },
      { id: "sound.lufs", value: -14.0 },
      { id: "sound.peak", value: -2.0 },
    ],
  });

  const state = loadOrCreateQueue(cfg);
  state.jobs.push({
    slug,
    lane: "longform",
    title: "Sẽ Ra Sao Nếu Bạn Nghe Thấy Tiếng Đàn Lúc Nửa Đêm?",
    storyPath,
    actionsPath: path.join(base, `${slug}.actions.json`),
    outDir,
    status: "FINALIZED",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    scheduledAtVN: "2026-12-05T20:00:00+07:00",
    scheduledAtUTC: "2026-12-05T13:00:00.000Z",
    attempts: 0,
  });
  writeJsonAtomic(path.join(cfg.stateDir, "queue.json"), state);
  return { outDir, storyPath };
}

test("v13 YouTube Publisher: full resumable upload -> thumbnail -> SRT -> Checks -> VN schedule -> markPublished + crash resume without double upload", async () => {
  const { base, cfg } = makeTmpCfg();
  try {
    const now = new Date("2026-12-03T04:00:00.000Z"); // well before 2026-12-05 20:00 VN
    const { outDir } = setupFinalizedEpisode(base, cfg, "lf_guitar", 14.8);
    const env = { YT_CLIENT_ID: "cid", YT_CLIENT_SECRET: "csec", YT_REFRESH_TOKEN: "rtok" };
    const calls: string[] = [];

    const mockFetch: FetchLike = (async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}`);
      if (url.startsWith("https://oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "ya29.mock", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/upload/youtube/v3/videos") && init?.method === "POST") {
        return new Response("", { status: 200, headers: { location: "https://upload.example/session-1" } });
      }
      if (url === "https://upload.example/session-1" && init?.method === "PUT") {
        return new Response(JSON.stringify({ id: "YT_VID_999" }), { status: 200 });
      }
      if (url.includes("/thumbnails/set")) {
        return new Response(JSON.stringify({ items: [{}] }), { status: 200 });
      }
      if (url.includes("/captions")) {
        return new Response(JSON.stringify({ id: "cap1" }), { status: 200 });
      }
      if (url.includes("/youtube/v3/videos?part=status,processingDetails,contentDetails")) {
        return new Response(JSON.stringify({
          items: [{ status: { uploadStatus: "processed" }, processingDetails: { processingStatus: "succeeded" }, contentDetails: {} }],
        }), { status: 200 });
      }
      if (url.includes("/youtube/v3/videos?part=status") && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        assert.equal(body.status.privacyStatus, "private");
        assert.equal(body.status.publishAt, "2026-12-05T13:00:00.000Z");
        return new Response(JSON.stringify({ id: "YT_VID_999" }), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as FetchLike;

    const res = await publishEpisodeToYouTube(cfg, "lf_guitar", { fetchFn: mockFetch, now, env, pollIntervalMs: 0 });
    assert.equal(res.outcome, "PUBLISHED");
    if (res.outcome === "PUBLISHED") {
      assert.equal(res.videoId, "YT_VID_999");
      assert.equal(res.mode, "SCHEDULED");
      assert.equal(res.publishAt, "2026-12-05T13:00:00.000Z");
      assert.equal(res.thumbnailAttached, true);
      assert.equal(res.captionsAttached, true);
    }
    assert.ok(fs.existsSync(path.join(outDir, "published.marker.json")), "Must write published.marker.json");
    assert.ok(fs.existsSync(path.join(outDir, "copyright.cleared.json")), "Must write copyright.cleared.json");
    assert.equal(fs.existsSync(path.join(outDir, "chunks")), false, "Must auto-clean chunks/ after publish");
    assert.ok(calls.some((c) => c.includes("/thumbnails/set")));
    assert.ok(calls.some((c) => c.includes("/captions")));

    // Second run must be blocked by Gate 0 anti-duplicate!
    const dup = await publishEpisodeToYouTube(cfg, "lf_guitar", { fetchFn: mockFetch, now, env, pollIntervalMs: 0 });
    assert.equal(dup.outcome, "BLOCKED_QUALITY");
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("v13 YouTube Publisher: crash-resume skips re-upload, expired OAuth emits NEED_OWNER, quota guard pauses, and region-block keeps video private", async () => {
  const { base, cfg } = makeTmpCfg();
  try {
    const now = new Date("2026-12-03T04:00:00.000Z");
    const env = { YT_CLIENT_ID: "cid", YT_CLIENT_SECRET: "csec", YT_REFRESH_TOKEN: "rtok" };

    // 1. Pre-upload gate rejects bad motion (<10%) BEFORE touching OAuth/API
    setupFinalizedEpisode(base, cfg, "lf_badmotion", 7.5);
    const badRes = await publishEpisodeToYouTube(cfg, "lf_badmotion", { now, env });
    assert.equal(badRes.outcome, "BLOCKED_QUALITY");

    // 2. Expired OAuth (401 invalid_grant) emits NEED_OWNER alert cleanly
    setupFinalizedEpisode(base, cfg, "lf_auth", 13.2);
    const expiredFetch: FetchLike = (async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })) as FetchLike;
    const authRes = await publishEpisodeToYouTube(cfg, "lf_auth", { fetchFn: expiredFetch, now, env });
    assert.equal(authRes.outcome, "NEED_OWNER_AUTH");
    assert.ok(fs.readdirSync(path.join(cfg.stateDir, "outbox")).some((f) => f.startsWith("need_owner_")));

    // 3. Crash-resume when uploaded-private.json exists + Content ID region-block detected -> NEVER re-uploads AND keeps private!
    const { outDir } = setupFinalizedEpisode(base, cfg, "lf_blocked", 14.0);
    writeJsonAtomic(path.join(outDir, "uploaded-private.json"), {
      slug: "lf_blocked",
      videoId: "YT_EXIST_77",
      uploadedAt: now.toISOString(),
      thumbnailAttached: true,
      captionsAttached: true,
    });
    let uploadAttempted = false;
    const blockedFetch: FetchLike = (async (input) => {
      const url = String(input);
      if (url.startsWith("https://oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "ya29.ok", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/upload/youtube/v3/videos")) {
        uploadAttempted = true;
        throw new Error("Must NOT re-upload when uploaded-private.json already exists!");
      }
      if (url.includes("/youtube/v3/videos?part=status,processingDetails,contentDetails")) {
        return new Response(JSON.stringify({
          items: [{
            status: { uploadStatus: "processed" },
            processingDetails: { processingStatus: "succeeded" },
            contentDetails: { regionRestriction: { blocked: ["VN", "US"] } },
          }],
        }), { status: 200 });
      }
      throw new Error(`Unexpected call: ${url}`);
    }) as FetchLike;
    const blk = await publishEpisodeToYouTube(cfg, "lf_blocked", { fetchFn: blockedFetch, now, env, pollIntervalMs: 0 });
    assert.equal(uploadAttempted, false, "Crash-resume must skip MP4 re-upload!");
    assert.equal(blk.outcome, "BLOCKED_CHECKS");
    assert.equal(fs.existsSync(path.join(outDir, "published.marker.json")), false, "Blocked video must NOT be marked published!");

    // 4. Quota guard pauses safely when daily PT quota is nearly full
    setupFinalizedEpisode(base, cfg, "lf_quota", 15.0);
    consumeQuota(cfg, QUOTA_COSTS.dailyLimit - 500, now);
    const qRes = await publishEpisodeToYouTube(cfg, "lf_quota", { fetchFn: blockedFetch, now, env });
    assert.equal(qRes.outcome, "QUOTA_WAIT");
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
