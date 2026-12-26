import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { propMoveAt } from "../src/scene/propMoves";
import { animOffset } from "../src/location3d/partMotion";
import { PartSchema, ObjectSchema, LocationSchema, ObjectsSchema } from "../src/location3d/schema";
import { partInstances, resolvePart, surfaceOf, pointInPolygon } from "../src/location3d/targets";
import { aimForFrame, angleDelta, characterPoint, rightHand, rot2, strikeSwing, POLE_TIP_LOCAL, type V2 } from "../src/location3d/aim";
import { resolveActors } from "../src/scene/actorState";
import { sampleRig } from "../src/location3d/rigFrame";
import { axesOf, projector, planShot, shotView, worldOf, METRE } from "../src/location3d/stage";
import { HEAD_OUTLINE_HALF, HEAD_R, headCircle, headCircleFromState, headPop, poleLengthFor } from "../src/location3d/rigGeometry";
import { circleInFrame } from "../src/scene/readability";
import { W, H, clamp } from "../src/theme";
import { BUILD } from "../src/character/build";
import { PropSchema, StorySchema, type ResolvedShot } from "../src/schema";
import { verifyMedia } from "../scripts/finalize";
import { buildTimeline } from "../src/timeline";
import { envTestStory } from "../src/dev/envtest";
import { demo } from "../src/dev/demo";
import { checkActions, normalize } from "../scripts/qa/action-check";
import { loadActionManifest, mayRenderCandidate } from "../scripts/qa/action-policy";
import { validateReview, type CandidateProof, type VisualReview } from "../scripts/qa/render-proof";
import { fixture, stand } from "./fixtures";

test("sparse prop keys preserve x, scale and rotation instead of snapping", () => {
  const keys = [{ at: 0, x: 0.3, scale: 1.2, rotate: 20 }, { at: 1, y: 100 }, { at: 2, y: 200 }];
  assert.deepEqual(propMoveAt(keys, 1.5), { dx: 0.3, dy: 150, scaleMul: 1.2, rot: 20 });
  assert.equal(propMoveAt(keys, 8).dy, 200);
  assert.equal(keys[0].at, 0);
});
test("invalid motion and duplicate times are rejected", () => {
  for (const keys of [[{ at: 0 }, { at: 0 }], [{ at: -1 }], [{ at: 0, x: Infinity }], [{ at: 0, scale: 0 }]]) assert.throws(() => propMoveAt(keys, 1));
  assert.throws(() => propMoveAt([], NaN));
});
test("curtain holds open after t1, including a random seek/chunk", () => {
  const part = { anim: { kind: "slideX" as const, t0: 2, t1: 3, dx: 1.2 } };
  assert.equal(animOffset(part, 1).dx, 0);
  assert.equal(animOffset(part, 3).dx, 1.2);
  assert.equal(animOffset(part, 30).dx, 1.2);
  assert.deepEqual(animOffset(part, 2.5), animOffset(part, 2.5));
  assert.throws(() => animOffset({ anim: { ...part.anim, t1: 2 } }, 2));
});
test("wave returns to rest; fixed transforms retain the end state", () => {
  assert.equal(animOffset({ anim: { kind: "waveZ", t0: 1, t1: 2, amp: 30 } }, 3).dzDeg, 0);
  assert.equal(animOffset({ anim: { kind: "rotZ", t0: 1, t1: 2, deg: 45 } }, 3).dzDeg, 45);
});
test("empty schedule never invents hammer strikes", () => {
  assert.equal(strikeSwing(2.4, []), 0);
  for (const t of [1, 1.4, 1.8]) assert.ok(Math.abs(strikeSwing(t, [1, 1.4, 1.8]) - 1) < 1e-9);
  assert.ok(strikeSwing(1.2, [1, 1.4]) < 1e-9);
  assert.throws(() => strikeSwing(NaN, []));
});
test("aim takes shortest angular route across 180 degrees", () => {
  assert.equal(angleDelta(179, -179), 2);
  assert.equal(angleDelta(-179, 179), -2);
});
test("fixed pole hits a reachable target and cannot stretch to fake a distant hit", () => {
  const hand = { pose: "hammer" as const, t: 1, strikeTimes: [1] }, h = rightHand(hand).hand;
  const project = (p: [number, number, number]) => ({ x: 540 + p[0], y: 1500 - p[1], depth: 5, s: 1 });
  const target: [number, number, number] = [h[0] + Math.abs(POLE_TIP_LOCAL[1]), -h[1], 0];
  const input = { project, footScreen: { x: 540, y: 1500, s: 1 }, leanDeg: 0, hand, targetWorld: target, contactsSec: [1, 1.4], frameRel: 30 };
  const hit = aimForFrame(input);
  assert.ok(Math.hypot(hit.tipCorrected[0] - hit.glassScreen[0], hit.tipCorrected[1] - hit.glassScreen[1]) < 1e-7);
  const far = aimForFrame({ ...input, targetWorld: [target[0] + 200, target[1], 0] });
  assert.equal(far.lenCorrected, 1);
  assert.ok(Math.hypot(far.tipCorrected[0] - far.glassScreen[0], far.tipCorrected[1] - far.glassScreen[1]) > 190);
  assert.equal(aimForFrame({ ...input, frameRel: 36 }).weight, 0);
  assert.throws(() => aimForFrame({ ...input, footScreen: { ...input.footScreen, s: 0 } }));
});
test("liePull stays lying; facing and lying transforms compose in render order", () => {
  assert.deepEqual(characterPoint([10, -300], "lie", "left"), characterPoint([10, -300], "liePull", "left"));
  const p = characterPoint([10, -300], "liePull", "left");
  assert.ok(Math.abs(p[0] + 300) < 1e-6 && Math.abs(p[1] + 50) < 1e-6);
});
test("target is bound to actual nested transformed primitive, not an unused library entry", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ use: "window", at: [4, 2, 1], turn: 90, scale: 2 })];
  const objects = { window: ObjectSchema.parse({ parts: [{ id: "glass", box: [2, 3, 0.1], color: "#bbddff", at: [0, 1, 0] }] }), unused: ObjectSchema.parse({ parts: [{ id: "ghost", box: [1, 1, 1], color: "#ff0000" }] }) };
  const glass = surfaceOf(resolvePart(loc, objects, "part:glass", 0));
  assert.ok(Math.abs(glass.center[0] - 4.1) < 1e-6);
  assert.equal(glass.center[1], 7);
  assert.throws(() => resolvePart(loc, objects, "part:ghost", 0));
  loc.parts.push(loc.parts[0]);
  assert.throws(() => resolvePart(loc, objects, "part:glass", 0));
  assert.equal(resolvePart(loc, objects, "path:0/0", 0).path, "0/0");
});
test("recursive objects fail rather than looping", () => {
  const tl = fixture(), p = PartSchema.parse({ use: "loop" }); tl.locations!.room.parts = [p];
  assert.throws(() => partInstances(tl.locations!.room, { loop: ObjectSchema.parse({ parts: [p] }) }, 0));
});
test("rotated glass polygon excludes points only inside its AABB", () => {
  const polygon: [number, number][] = [[0, 1], [1, 0], [2, 1], [1, 2]];
  assert.equal(pointInPolygon([0.1, 0.1], polygon), false);
  assert.equal(pointInPolygon([1, 1], polygon), true);
});
test("shared actor adapter includes build, actual facing, scale, entrance and fps", () => {
  const tl = fixture(), shot = tl.shots[0]; shot.actors[0] = { ...shot.actors[0], scale: 1.3, moveTo: 0.2, moveDelay: 1 };
  tl.story.cast.worker.build = "kid";
  const s = resolveActors(shot, { horizon: 1000 }, 36, shot.duration, 24)[0];
  const rig = sampleRig(shot, tl.story.cast, s, 36, 24, axesOf(tl.locations!.room), projector({ from: [0, 3, 8], look: [0, 1, 0], fov: 50, roll: 0 }));
  assert.equal(rig.state.facing, "left"); assert.equal(rig.hand.build?.leg, BUILD.kid.leg);
  assert.equal(rig.hand.t, 1.5); assert.equal(rig.card.s, rig.screen.s * 1.3);
  assert.equal(resolveActors(shot, { horizon: 1000 }, 23, shot.duration, 24)[0].walking, 0);
});
test("moving-prop grip holds the actual rendered wrist on the blanket", () => {
  const tl = fixture(), s = tl.shots[0], a = s.actors[0];
  a.pose = "lie"; a.grip = { prop: 0, point: [-140, 0], from: 0, to: 4 };
  s.props = [PropSchema.parse({ type: "blanket", x: 0.5, z: 0.5, scale: 1.2, moves: [{ at: 0 }, { at: 3, x: -0.12 }] })];
  const plan = planShot(s, tl.locations!.room, {}), project = projector({ from: [0, 3, 8], look: [0, 1, 0], fov: 50, roll: 0 });
  for (const f of [0, 30, 60, 90]) {
    const state = resolveActors(s, { horizon: 1000 }, f, s.duration, 30)[0];
    const rig = sampleRig(s, tl.story.cast, state, f, 30, plan.axes, project, plan);
    assert.ok(rig.gripPoint); assert.ok(Math.hypot(rig.wrist[0] - rig.gripPoint[0], rig.wrist[1] - rig.gripPoint[1]) < 1e-7);
  }
  a.grip.point = [-1000, 0];
  assert.throws(() => sampleRig(s, tl.story.cast, resolveActors(s, { horizon: 1000 }, 30, s.duration)[0], 30, 30, plan.axes, project, plan), /arm reach/);
});
test("unknown animation fields and invalid grip intervals fail in the real parser", () => {
  const tl = fixture(), input = JSON.parse(JSON.stringify(tl.story));
  input.shots[0].actors[0].moveDealy = 1;
  assert.throws(() => StorySchema.parse(input));
  delete input.shots[0].actors[0].moveDealy;
  input.shots[0].actors[0].grip = { prop: 0, point: [0, 0], from: 2, to: 1 };
  assert.throws(() => StorySchema.parse(input));
});
test("both code-only default compositions build without private demo JSON", () => {
  for (const story of [demo, envTestStory]) assert.ok(buildTimeline(story, null, null, null).durationInFrames > 0);
});
test("missing cue word cannot silently become a frame-zero action", () => {
  const story = fixture().story; story.shots[0].beats = [{ at: "absent word", pose: "hammer" }];
  assert.throws(() => buildTimeline(story, null, null, null), /absent/);
});
test("real voice cannot silently use estimated or nonfinite word timings", () => {
  const story = fixture().story;
  assert.throws(() => buildTimeline(story, null, "voice.wav", null), /measured word/);
  assert.throws(() => buildTimeline(story, [{ text: "Anh", start: NaN, end: 1 }], "voice.wav", null), /word clock/);
});
test("beats are resolved chronologically, and out-of-shot beats fail", () => {
  const story = fixture().story; story.shots[0].beats = [{ at: 0.8, pose: "wave" }, { at: 0.2, pose: "stand" }];
  const tl = buildTimeline(story, null, null, null);
  assert.deepEqual(tl.shots[0].beatsResolved.map((b) => b.frame), [6, 24]);
  story.shots[0].beats = [{ at: 100, pose: "wave" }]; assert.throws(() => buildTimeline(story, null, null, null), /outside/);
});
test("duration follows long real voice clock, with no 50/60-second cap", () => {
  const words = [{ text: "Anh", start: 0, end: 0.5 }, { text: "đứng", start: 60, end: 61 }, { text: "chờ.", start: 124, end: 125 }];
  const tl = buildTimeline(fixture().story, words, "synthetic-clock.wav", null);
  assert.equal(tl.alignment, "exact"); assert.ok(tl.durationInFrames / tl.fps >= 125); assert.deepEqual(tl.words, words);
});
test("handover metadata cannot teleport a bag between distant hands", () => {
  const tl = fixture(), s = tl.shots[0];
  s.actors.push({ ...s.actors[0], id: "guest", x: 1.1, holding: "bag" });
  s.actors[0].x = -0.1;
  s.beatsResolved = [{ at: 1, frame: 30, actor: "guest", dropHolding: true }, { at: 1, frame: 30, actor: "worker", holding: "bag" }];
  const r = checkActions(tl, [{ ...stand(), action: "handover", target: "actor:worker", giver: "guest", prop: "bag" }]);
  assert.equal(r.structuralOk, false); assert.match(JSON.stringify(r), /teleports prop/);
});
test("word-aligned clause cannot use a convenient but wrong time window", () => {
  const tl = fixture(); tl.voiceSrc = "synthetic-only.wav";
  tl.words = tl.shots[0].words = [{ text: "Anh", start: 0.1, end: 0.4 }, { text: "đứng", start: 0.5, end: 0.9 }, { text: "chờ.", start: 1, end: 1.3 }];
  assert.equal(checkActions(tl, [{ ...stand(), tIn: 2, tOut: 3 }]).structuralOk, false);
  assert.equal(checkActions(tl, [{ ...stand(), tIn: 0.1, tOut: 1.3 }]).structuralOk, true);
});
test("cutting narration or truncating a shot cannot pass", () => {
  const tl = fixture(); tl.durationInFrames = 90;
  assert.equal(checkActions(tl, [stand()]).structuralOk, false);
});
test("corrupt fake MP4 cannot be finalized just because JSON says PASS", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "engine-media-"));
  try {
    const file = path.join(dir, "bad.mp4"); fs.writeFileSync(file, "not a video");
    assert.throws(() => verifyMedia(file, { width: 1080, height: 1920, fps: 30, durationInFrames: 120 } as CandidateProof));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("stand is checked with real actor and full clause coverage", () => {
  const res = checkActions(fixture(), [stand()]);
  assert.equal(res.ok, true, JSON.stringify(res)); assert.equal(res.visualReviewRequired, true);
});
test("empty/undefined/malformed manifests cannot vacuously pass", () => {
  for (const actions of [[], undefined, {}, [{ ...stand(), tOut: NaN }], [{ ...stand(), tIn: 3, tOut: 1 }]]) assert.equal(checkActions(fixture(), actions).structuralOk, false);
});
test("missing actor never falls back to the first actor", () => {
  const r = checkActions(fixture(), [{ ...stand(), actor: "absent" }]);
  assert.equal(r.structuralOk, false); assert.match(JSON.stringify(r), /absent/);
});
test("uncovered narration and repeated clauses cannot disappear from manifest", () => {
  const tl = fixture(); tl.shots[0].say = "Anh đứng chờ. Anh đứng chờ.";
  assert.equal(checkActions(tl, [stand()]).structuralOk, false);
  assert.equal(normalize("GÕ, CỬA!"), normalize("GÕ cửa"));
});
test("walk outside the clause fails even when the actor moves across whole shot", () => {
  const tl = fixture(); tl.shots[0].actors[0].moveTo = 1; tl.shots[0].actors[0].moveDelay = 2;
  const r = checkActions(tl, [{ ...stand(), action: "walk", tOut: 1 }]);
  assert.equal(r.structuralOk, false); assert.match(JSON.stringify(r), /no readable walk/);
});
test("an unbound or imaginary knock target fails, and count is independent", () => {
  for (const extra of [{ target: "part:ghost", count: 3 }, { target: "part:ghost" }]) {
    const r = checkActions(fixture(), [{ ...stand(), action: "knock", ...extra }]); assert.equal(r.structuralOk, false);
  }
});
test("duplicate contact frames fail and cannot count as three strikes", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.aim = { target: [0, 3, -2], surface: "part:glass" }; shot.actors[0].holding = "knockpole"; shot.actors[0].pose = "hammer";
  tl.locations!.room.parts.push(PartSchema.parse({ id: "glass", box: [1, 1, 0.1], at: [0, 2, -2], color: "#bbddff" }));
  shot.beatsResolved = [1, 2, 3].map(() => ({ at: 1, frame: 30, actor: "worker", sfx: "knock" }));
  tl.sfx = [{ name: "knock", frame: 30, volume: 1 }];
  const r = checkActions(tl, [{ ...stand(), action: "knock", target: "part:glass", count: 3 }]);
  assert.equal(r.structuralOk, false); assert.match(JSON.stringify(r), /duplicate\/adjacent/);
});
test("stray knock audio and visually unscheduled strikes fail", () => {
  const tl = fixture(); tl.sfx.push({ name: "knock", frame: 30, volume: 1 });
  assert.match(JSON.stringify(checkActions(tl, [stand()])), /stray-sfx/);
  tl.shots[0].beatsResolved.push({ at: 1, frame: 30, sfx: "knock" });
  assert.match(JSON.stringify(checkActions(tl, [stand()])), /stray-knock/);
});
test("library-name curtain and static blanket never pass", () => {
  for (const action of ["pull-curtain", "pull-blanket"]) assert.equal(checkActions(fixture(), [{ ...stand(), action, target: "prop:0" }]).structuralOk, false);
});
test("armsUp alone cannot be reported as a yawn", () => {
  const tl = fixture(); tl.shots[0].actors[0].pose = "armsUp";
  const r = checkActions(tl, [{ ...stand(), action: "yawn" }]); assert.equal(r.structuralOk, false);
  tl.shots[0].actors[0].expression = "yawn"; assert.equal(checkActions(tl, [{ ...stand(), action: "yawn" }]).structuralOk, true);
});
test("--force does not bypass failed actions, draft stays explicit", () => {
  const r = checkActions(fixture(), []);
  assert.equal(mayRenderCandidate(r, { force: true }), false);
  assert.equal(mayRenderCandidate(r, { draft: true }), true);
});
test("missing manifest is rejected before narration/render, including --force CLI", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "engine-contract-"));
  try {
    const missing = path.join(dir, "story.actions.json"); assert.throws(() => loadActionManifest(missing));
    const run = spawnSync(process.execPath, ["--import", "tsx", "scripts/make.ts", path.join(dir, "story.json"), "--force", "--check"], { encoding: "utf8" });
    assert.equal(run.status, 2, run.stderr); assert.match(run.stderr, /Missing action manifest/); assert.doesNotMatch(run.stdout, /narration|mixing|rendering/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("CLI action failure returns nonzero", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "engine-negative-"));
  try {
    fs.writeFileSync(path.join(dir, "tl.json"), JSON.stringify(fixture())); fs.writeFileSync(path.join(dir, "a.json"), JSON.stringify({ actions: [] }));
    const run = spawnSync(process.execPath, ["--import", "tsx", "scripts/qa/action-check.ts", path.join(dir, "tl.json"), path.join(dir, "a.json")], { encoding: "utf8" });
    assert.equal(run.status, 1, run.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("final review rejects stale hashes, unchecked frames, failed actions and preview", () => {
  const result = checkActions(fixture(), [stand()]);
  const proof: CandidateProof = { version: 1, candidate: "demo-candidate.mp4", candidateSha256: "a", timelineSha256: "b", actionsSha256: "c", engineSha256: "d", technicalPassed: true, width: 1080, height: 1920, fps: 30, durationInFrames: 120 };
  const review: VisualReview = { ...proof, reviewer: "Synthetic test reviewer", watchedFullVideo: true, listenedFullAudio: true, checks: result.rows.map((r) => ({ sentence: r.sentence, action: r.action, passed: true, frames: r.frames!, observations: "Synthetic assertion only; no real video is approved by this test." })) };
  assert.deepEqual(validateReview(proof, result, review), []);
  assert.ok(validateReview(proof, result, { ...review, candidateSha256: "stale" }).length);
  assert.ok(validateReview({ ...proof, width: 540 }, result, review).length);
  assert.ok(validateReview(proof, checkActions(fixture(), []), review).length);
  assert.ok(validateReview(proof, result, { ...review, checks: [{ ...review.checks[0], frames: [] }] }).length);
  assert.ok(validateReview(proof, result, { ...review, listenedFullAudio: false }).length);
});

test("head circle follows the real lying transform instead of the standing box", () => {
  const standHeadY = rightHand({ build: BUILD.normal, pose: "stand", t: 0 }).head[1];
  const expectedRadius = (HEAD_R + HEAD_OUTLINE_HALF) * (BUILD.normal.head ?? 1) * 2;
  const foot = { x: expectedRadius + 16 - 2 * standHeadY, y: 1500, s: 2 };
  const standing = headCircle({ build: BUILD.normal, pose: "stand", t: 0, footScreen: foot, leanDeg: 0, actorScale: 1, sMul: 1 });
  assert.ok(Math.abs(standing.centre[0] - foot.x) < 1e-9 && Math.abs(standing.centre[1] - (foot.y + 2 * standHeadY)) < 1e-9);
  assert.ok(Math.abs(standing.radius - expectedRadius) < 1e-9);
  const lying = headCircle({ build: BUILD.normal, pose: "lie", t: 0, footScreen: foot, leanDeg: 0, actorScale: 1, sMul: 1, exprAge: 999 });
  const pulling = headCircle({ build: BUILD.normal, pose: "liePull", t: 0, footScreen: foot, leanDeg: 0, actorScale: 1, sMul: 1, exprAge: 999 });
  assert.deepEqual(pulling.centre, lying.centre);
  assert.ok(Math.abs(lying.centre[0] - (foot.x + 2 * standHeadY)) < 1e-9 && lying.centre[1] === 1380); // head lies horizontal, left of the feet, near foot height — NOT above them
  assert.ok(Math.abs(lying.radius - expectedRadius) < 1e-9);
  assert.equal(circleInFrame(lying.centre, lying.radius, 1080, 1920), true);
});
test("expression pop enlarges the drawn head envelope, and the outline counts", () => {
  assert.equal(headPop(undefined), 1);
  assert.equal(headPop(0), 1);
  assert.ok(Math.abs(headPop(4) - 1.07) < 1e-9); // peak of 1 + 0.07*sin(exprAge/8*pi)
  assert.equal(headPop(8), 1);
  assert.equal(headPop(999), 1);
  // Lying head at the frame edge: settled, it fits (left edge 16px >= 12); at
  // the pop peak (exprAge 4) the same head is cropped (< 12px).
  // Ignoring the outline/pop would have called both in-frame.
  const standHeadY = rightHand({ build: BUILD.normal, pose: "stand", t: 0 }).head[1];
  const expectedRadius = (HEAD_R + HEAD_OUTLINE_HALF) * (BUILD.normal.head ?? 1) * 2;
  const foot = { x: expectedRadius + 16 - 2 * standHeadY, y: 1500, s: 2 };
  const settled = headCircle({ build: BUILD.normal, pose: "lie", t: 0, footScreen: foot, leanDeg: 0, actorScale: 1, sMul: 1, exprAge: 999 });
  const popping = headCircle({ build: BUILD.normal, pose: "lie", t: 0, footScreen: foot, leanDeg: 0, actorScale: 1, sMul: 1, exprAge: 4 });
  assert.ok(Math.abs(popping.radius - expectedRadius * 1.07) < 1e-9);
  assert.equal(circleInFrame(settled.centre, settled.radius, 1080, 1920), true);
  assert.equal(circleInFrame(popping.centre, popping.radius, 1080, 1920), false);
  assert.equal(circleInFrame(popping.centre, HEAD_R * (BUILD.normal.head ?? 1) * 2, 1080, 1920), true); // ignoring outline/pop misses it
});
test("lying head is left of the feet through the shared sampler, not above them", () => {
  const tl = fixture(), s = tl.shots[0];
  s.actors[0].pose = "lie";
  const plan = planShot(s, tl.locations!.room, {});
  const project = projector({ from: [0, 3, 8], look: [0, 1, 0], fov: 50, roll: 0 });
  const state = resolveActors(s, { horizon: 1000 }, 0, s.duration, 30)[0];
  const foot = project(worldOf(plan.axes, state.x / W, state.a.z, -state.yOff / METRE));
  const footW = worldOf(plan.axes, state.x / W, state.a.z, -state.yOff / METRE);
  const upP = project([footW[0], footW[1] + 0.6, footW[2]]);
  const lean = (Math.atan2(upP.x - foot.x, foot.y - upP.y) * 180) / Math.PI;
  const hc = headCircleFromState(state, tl.story.cast, foot, lean, 0, 30, []);
  assert.ok(foot.x - hc.centre[0] > 100, `head ${hc.centre} should lie well left of foot ${foot.x}`);
  assert.ok(Math.abs(hc.centre[1] - foot.y) < 300, "lying head sits near foot height, not above the feet");
  const oldBoxCentre: [number, number] = [foot.x, foot.y - 0.85 * 362 * foot.s * (state.a.scale ?? 1)];
  assert.ok(Math.hypot(hc.centre[0] - oldBoxCentre[0], hc.centre[1] - oldBoxCentre[1]) > 300, "the old standing box guarded a different place entirely");
});
test("lower-pole needs a raised pose, a lowering beat and a lowered end pose", () => {
  const row = () => ({ ...stand(), action: "lower-pole" as const });
  const tl = fixture(), s = tl.shots[0];
  s.actors[0].holding = "knockpole"; s.actors[0].pose = "hammer";
  s.beatsResolved = [{ at: 1, frame: 30, actor: "worker", pose: "carryPole" }];
  assert.equal(checkActions(tl, [row()]).structuralOk, true, JSON.stringify(checkActions(tl, [row()])));
  s.beatsResolved = [];
  assert.equal(checkActions(tl, [row()]).structuralOk, false); // no pose change, end still hammer
  s.beatsResolved = [{ at: 1, frame: 30, actor: "worker", pose: "carryPole" }];
  s.actors[0].pose = "stand";
  assert.equal(checkActions(tl, [row()]).structuralOk, false); // pole was never raised
});
test("yawn count counts distinct yawning actors, not one face", () => {
  const tl = fixture();
  const r = checkActions(tl, [{ ...stand(), action: "yawn", count: 2 }]);
  assert.equal(r.structuralOk, false);
  tl.shots[0].actors[0].expression = "yawn";
  assert.equal(checkActions(tl, [{ ...stand(), action: "yawn", count: 2 }]).structuralOk, false);
  tl.shots[0].actors.push({ ...tl.shots[0].actors[0], id: "guest", x: 0.7, expression: "yawn" });
  assert.equal(checkActions(tl, [{ ...stand(), action: "yawn", count: 2 }]).structuralOk, true);
});

test("a hidden yawner does not count toward the plural", () => {
  // E22 #17: the check counted 3 yawners while the picture clearly shows 2 —
  // the third one's face is half covered by the worker standing in front of
  // them. A yawner counts only when their face is readable on screen.
  const tl = fixture(), shot = tl.shots[0];
  shot.actors[0].expression = "yawn";
  shot.actors[0].x = 0.5; shot.actors[0].z = 0.5;
  shot.actors.push({ ...shot.actors[0], id: "guest", x: 0.52, z: 0.58, expression: "yawn" });
  const r = checkActions(tl, [{ ...stand(), action: "yawn", count: 2 }]);
  assert.equal(r.structuralOk, false, JSON.stringify(r.rows));
  assert.equal(checkActions(tl, [{ ...stand(), action: "yawn", count: 1 }]).structuralOk, true);
});

test("carried pole never crosses the head circle, any gait phase, build or expression pop", () => {
  // E22 v4: the old carry swing (±24 card units with the gait) put the shaft
  // through the forehead at f49. swingR=0 for carryPole fixed it; this locks it in
  // for every gait phase (f=0..119, seed 0.3), every build, and the expression
  // pop at its peak (head swells 7%, exprAge 4). Radius = (HEAD_R + HEAD_OUTLINE_HALF) * head * pop.
  const segDist = (p: V2, a: V2, b: V2): number => {
    const vx = b[0] - a[0], vy = b[1] - a[1], wx = p[0] - a[0], wy = p[1] - a[1];
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
    return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vy));
  };
  for (const name of Object.keys(BUILD) as (keyof typeof BUILD)[]) {
    const build = BUILD[name];
    const radius = (HEAD_R + HEAD_OUTLINE_HALF) * (build.head ?? 1) * headPop(4);
    for (let f = 0; f <= 119; f++) {
      const rig = rightHand({ pose: "carryPole", t: f / 30, walking: 1, seed: 0.3, build });
      const a: V2 = [rig.held[0] + rot2(0, 102, rig.tilt)[0], rig.held[1] + rot2(0, 102, rig.tilt)[1]];
      const b: V2 = [rig.held[0] + rot2(0, -205.7, rig.tilt)[0], rig.held[1] + rot2(0, -205.7, rig.tilt)[1]];
      const c = segDist(rig.head, a, b) - radius;
      assert.ok(c > 0, `${name} f${f}: carried pole ${c.toFixed(2)} rig-units inside the head circle`);
    }
  }
});
test("pole keeps its declared length across a cut, with or without an aim", () => {
  const tl = fixture(), shot = tl.shots[0];
  assert.equal(poleLengthFor(shot, undefined), 1); // nothing declared: natural length
  shot.poleScale = 1.5;
  assert.equal(poleLengthFor(shot, undefined), 1.5); // no-aim shot must not shrink back to 1
  shot.aim = { target: [0, 3, -2], surface: "part:glass", poleScale: 1.2 };
  assert.equal(poleLengthFor(shot, undefined), 1.5); // shot-level poleScale overrides aim.poleScale
  assert.equal(poleLengthFor(shot, { lenCorrected: 1.2 }), 1.2); // an aim frame's fixed scale wins while aiming
});
test("sweep-pole is a pass-by, not a contact: no aim, no knock, continuous crossing", () => {
  const setup = () => {
    const tl = fixture(), shot = tl.shots[0];
    shot.actors[0].holding = "knockpole"; shot.actors[0].pose = "carryPole";
    shot.actors[0].x = 0.05; shot.actors[0].moveTo = 0.6;
    tl.locations!.room.parts.push(PartSchema.parse({ id: "glass", box: [1, 1, 0.1], at: [0, 2, -2], color: "#bbddff" }));
    return { tl, row: { ...stand(), action: "sweep-pole" as const, target: "part:glass" } };
  };
  const { tl, row } = setup();
  const r = checkActions(tl, [row]);
  assert.equal(r.structuralOk, true, JSON.stringify(r));
  const { tl: tlAim } = setup();
  tlAim.shots[0].beatsResolved = [{ at: 1, frame: 60, actor: "worker", aim: true }];
  assert.equal(checkActions(tlAim, [row]).structuralOk, false); // an aim beat turns the sweep into a knock
  const { tl: tlSfx } = setup();
  tlSfx.sfx = [{ name: "knock", frame: 60, volume: 1 }];
  assert.equal(checkActions(tlSfx, [row]).structuralOk, false); // knock audio during a sweep
  const { tl: tlStill } = setup();
  delete tlStill.shots[0].actors[0].moveTo;
  assert.equal(checkActions(tlStill, [row]).structuralOk, false); // standing still is not passing by
});
test("lower-pole measures a real wrist/tip drop, not just a pose-name change", () => {
  const tl = fixture(), s = tl.shots[0];
  s.actors[0].holding = "knockpole"; s.actors[0].pose = "hammer";
  s.beatsResolved = [{ at: 1, frame: 30, actor: "worker", pose: "carryPole" }];
  const row = { ...stand(), action: "lower-pole" as const };
  const r = checkActions(tl, [row]);
  assert.equal(r.structuralOk, true, JSON.stringify(r));
  assert.match(JSON.stringify(r), /wrist drop \d+px, tip drop \d+px vs head/);
});

test("a part: focus frames the scenery part, not the walking actor (E22 #13)", () => {
  // Shot 11's subject is the sleeper in the next-door window (part:sleeper-head),
  // not the knocker walking on the street: widening the framing only made the
  // walker bigger while the window stayed a speck at the edge. The planner must
  // aim the camera at the real part (resolvePart/surfaceOf) and fit the window,
  // so the sleeper's head lands in frame near the centre at mid-shot (f939).
  const loc = LocationSchema.parse(JSON.parse(fs.readFileSync(new URL("../locations/millstreet-sleeper.json", import.meta.url), "utf8")));
  const objects = ObjectsSchema.parse(JSON.parse(fs.readFileSync(new URL("../locations/_objects.json", import.meta.url), "utf8")));
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(new URL("../stories/knocker-upper.json", import.meta.url), "utf8")));
  assert.equal(story.shots[11].focus, "part:sleeper-head");
  const shot: ResolvedShot = { ...story.shots[11], from: 882, duration: 114, words: [], beatsResolved: [], index: 11, setups: [0] };
  const plan = planShot(shot, loc, objects, story.cast);
  const f = 939 - 882;
  const project = projector(shotView(shot, plan, f));
  const head = project(surfaceOf(resolvePart(loc, objects, "part:sleeper-head", 939 / 30)).center);
  assert.ok(head.depth > 0.2 && head.x >= 0 && head.x <= W && head.y >= 0 && head.y <= H, `sleeper-head off-frame at f939: (${head.x.toFixed(0)},${head.y.toFixed(0)})`);
  assert.ok(Math.abs(head.x - W / 2) < W * 0.4 && Math.abs(head.y - H / 2) < H * 0.4, `sleeper-head not near centre at f939: (${head.x.toFixed(0)},${head.y.toFixed(0)})`);
});

test("an animated location part stays in frame while it moves (E22 #12)", () => {
  // The guest window's curtain slides open and the guest waves while the
  // knocker waits below: a side camera keeps the actor centred and pushes
  // the far-wall window ~550px off-frame (parallax), so the pull-curtain
  // check fails 29/29 frames. The planner must pick a viewpoint that keeps
  // the animated parts in frame at their sample times — the same steep miss
  // penalty as the knock aim, never traded for a light bonus.
  const loc = LocationSchema.parse(JSON.parse(fs.readFileSync(new URL("../locations/millstreet-curtain-customer.json", import.meta.url), "utf8")));
  const objects = ObjectsSchema.parse(JSON.parse(fs.readFileSync(new URL("../locations/_objects.json", import.meta.url), "utf8")));
  const story = StorySchema.parse(JSON.parse(fs.readFileSync(new URL("../stories/knocker-upper.json", import.meta.url), "utf8")));
  const shot: ResolvedShot = { ...story.shots[10], from: 780, duration: 102, words: [], beatsResolved: [{ at: "hiệu", frame: 60, actor: "knocker", expression: "happy", sfx: "chime" }], index: 10, setups: [0] };
  const plan = planShot(shot, loc, objects, story.cast);
  for (const [ref, times] of [["part:guest-curtain", [26.64, 27.12, 27.6]], ["part:guest-arm", [27.7, 28.1, 28.5]]] as const) {
    for (const t of times) {
      const f = clamp(Math.round(t * 30 - shot.from), 0, shot.duration - 1);
      const project = projector(shotView(shot, plan, f));
      const s = project(surfaceOf(resolvePart(loc, objects, ref, t)).center);
      assert.ok(s.depth > 0.2 && s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H, `${ref} off-frame at t=${t}: (${s.x.toFixed(0)},${s.y.toFixed(0)})`);
    }
  }
});
