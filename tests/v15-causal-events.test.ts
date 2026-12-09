import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StorySchema, type Word } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { evaluateShotEvents, propAnchorWorld } from "../src/events/kinematics";
import { auditTimelineEvents, parseNarrationActions } from "../src/events/validator";
import { axesOf } from "../src/location3d/stage";
import { rightHand } from "../src/location3d/aim";
import { Character } from "../src/character/Character";
import { loadLibrary } from "../scripts/location-lib";

function makeWordTrack(text: string, secPerWord = 0.28): Word[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  return tokens.map((w, i) => ({
    text: w,
    start: Number((i * secPerWord).toFixed(3)),
    end: Number(((i + 1) * secPerWord - 0.02).toFixed(3)),
  }));
}

test("v15 word-clock event resolver locks prepare -> contact -> result to real TTS words and emits contact SFX", () => {
  const say = "Tôi cúi xuống nhặt một hòn sỏi, giơ ngang tầm mắt, rồi thả nhẹ ngón tay. Tách!";
  const words = makeWordTrack(say, 0.30);
  const story = StorySchema.parse({
    title: "v15 Word Sync Test",
    format: "16:9",
    cleanMode: true,
    cast: { hero: { color: "#2d7ce6", outfit: "hoodie" } },
    shots: [
      {
        say,
        location: "open_world_park",
        actors: [{ id: "hero", x: 0.45, z: 0.56, facing: "right" }],
        props: [{ id: "pebble_1", type: "pebble", x: 0.52, z: 0.56, scale: 1.0 }],
        events: [
          { actor: "hero", action: "pickUp", target: "pebble_1", at: "nhặt", prepareSec: 0.35, resultSec: 0.65 },
          { actor: "hero", action: "liftToEye", target: "pebble_1", at: "giơ ngang", prepareSec: 0.35, resultSec: 0.8 },
          { actor: "hero", action: "drop", target: "pebble_1", at: "thả", endAt: "Tách", impactSfx: "thud", prepareSec: 0.15, resultSec: 0.55 },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, words, "voice/test.mp3", null);
  const shot = tl.shots[0];
  assert.ok(shot.eventsResolved && shot.eventsResolved.length === 3);
  const [pick, lift, drop] = shot.eventsResolved;
  assert.ok(pick.prepareFrame < pick.contactFrame && pick.contactFrame <= pick.endFrame);
  assert.ok(pick.contactFrame < lift.contactFrame && lift.contactFrame < drop.contactFrame);
  assert.ok(pick.syncErrorMs <= 50 && lift.syncErrorMs <= 50 && drop.syncErrorMs <= 50, "syncErrorMs must stay tight");
  // Impact SFX should fire cleanly at drop result/end frame
  assert.ok(tl.sfx.some((s) => s.name === "thud" && Math.abs(s.frame - (shot.from + drop.resultFrame)) <= 2));
});

test("v15 Case 0 (pullCollar + closeDoor): lockstep collar drag + articulated door close without clipping", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_livingroom")!;
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const say = "Tôi vội nắm cổ áo anh hàng xóm kéo mạnh vào hành lang, rồi đóng sầm cánh cửa lại.";
  const words = makeWordTrack(say, 0.30);
  const story = StorySchema.parse({
    title: "v15 Case 0",
    format: "16:9",
    cleanMode: true,
    cast: {
      hero: { color: "#2d7ce6" },
      neighbor: { color: "#d97706" },
    },
    shots: [
      {
        say,
        location: "open_world_livingroom",
        actors: [
          { id: "hero", x: 0.44, z: 0.62, facing: "right" },
          { id: "neighbor", x: 0.66, z: 0.62, facing: "left" },
        ],
        props: [
          { id: "door_main", type: "door", x: 0.84, z: 0.44, initialState: "open", anchored: true },
        ],
        events: [
          { actor: "hero", action: "pullCollar", target: "actor:neighbor.collar", at: "nắm cổ áo", direction: "left", distance: 0.22, prepareSec: 0.35, resultSec: 0.9 },
          { actor: "hero", action: "closeDoor", target: "door_main.handle", at: "đóng sầm", targetX: 0.72, targetZ: 0.60, prepareSec: 0.4, resultSec: 0.7, sfx: "door" },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, words, "voice/c0.mp3", null);
  const shot = tl.shots[0];
  const [pullEv, closeEv] = shot.eventsResolved!;

  const atPullMid = evaluateShotEvents(shot, axes, camTurn, Math.floor((pullEv.contactFrame + pullEv.endFrame) / 2), tl.fps);
  const atPullEnd = evaluateShotEvents(shot, axes, camTurn, pullEv.endFrame, tl.fps);
  const atDoorBefore = evaluateShotEvents(shot, axes, camTurn, closeEv.contactFrame - 1, tl.fps);
  const atDoorClosed = evaluateShotEvents(shot, axes, camTurn, closeEv.endFrame, tl.fps);

  assert.ok(atPullEnd.actors.get("neighbor")!.dx < -0.18, "neighbor should be pulled left");
  assert.ok(atPullMid.actors.get("hero")!.handWeight > 0.8, "hero hand must grip collar during pull");
  assert.equal(atDoorBefore.props.get(0)!.renderState.open, 1, "door stays open before hand reaches handle");
  assert.ok((atDoorClosed.props.get(0)!.renderState.open ?? 1) < 0.05, "door closes cleanly after contact");

  const audit = auditTimelineEvents(tl, { open_world_livingroom: loc });
  assert.equal(audit.issues.filter((i) => i.severity === "error").length, 0, JSON.stringify(audit.issues));
});

test("v15 Case 1 (takeOff shoe + throw left + recoil right + grab door handle): causal chain verified", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_livingroom")!;
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const say = "Tôi vội cởi ngay chiếc giày, ném thật mạnh sang trái, cơ thể trôi vọt sang phải rồi bám chặt tay nắm cửa.";
  const words = makeWordTrack(say, 0.30);
  const story = StorySchema.parse({
    title: "v15 Case 1",
    format: "16:9",
    cleanMode: true,
    cast: { hero: { color: "#2d7ce6" } },
    shots: [
      {
        say,
        location: "open_world_livingroom",
        gravityMode: "zeroG",
        actors: [{ id: "hero", x: 0.44, z: 0.60, facing: "left", pose: "floatZeroG" }],
        props: [
          { id: "shoe_1", type: "shoe", x: 0.44, z: 0.60, initialState: "worn" },
          { id: "door_main", type: "door", x: 0.84, z: 0.44, initialState: "closed", anchored: true },
        ],
        events: [
          { actor: "hero", action: "takeOff", target: "shoe_1", at: "cởi", prepareSec: 0.35, resultSec: 0.65 },
          {
            actor: "hero",
            action: "throw",
            target: "shoe_1",
            at: "ném",
            direction: "left",
            distance: 0.65,
            gravity: 0,
            prepareSec: 0.3,
            resultSec: 1.5,
            sfx: "whoosh",
            recoil: { dx: 0.26, dy: 20, dz: -0.02, rotate: -14, grabTarget: "door_main.handle", endAt: "bám" },
          },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, words, "voice/c1.mp3", null);
  const shot = tl.shots[0];
  const [takeOffEv, throwEv] = shot.eventsResolved!;

  const afterTakeOff = evaluateShotEvents(shot, axes, camTurn, takeOffEv.contactFrame + 2, tl.fps);
  const atRelease = evaluateShotEvents(shot, axes, camTurn, throwEv.contactFrame, tl.fps);
  const midFlight = evaluateShotEvents(shot, axes, camTurn, throwEv.contactFrame + 18, tl.fps);
  const atGrab = evaluateShotEvents(shot, axes, camTurn, throwEv.recoilEndFrame!, tl.fps);

  assert.equal(afterTakeOff.props.get(0)!.attachedTo?.actorId, "hero", "shoe must attach to hand after takeOff");
  assert.equal(midFlight.props.get(0)!.attachedTo, undefined, "shoe must detach on throw contact");

  // Shoe travels LEFT along stage right axis while hero recoils RIGHT
  const relW = atRelease.props.get(0)!.overrideWorldAt!;
  const flyW = midFlight.props.get(0)!.overrideWorldAt!;
  const shoeAlongRight = (flyW[0] - relW[0]) * axes.right[0] + (flyW[2] - relW[2]) * axes.right[2];
  assert.ok(shoeAlongRight < -0.5, `shoe must fly LEFT (delta=${shoeAlongRight.toFixed(2)}m)`);
  assert.ok(atGrab.actors.get("hero")!.dx > 0.22, "hero must recoil RIGHT");
  assert.equal(atGrab.actors.get("hero")!.anchored, true, "hero must anchor onto door handle");
  assert.ok(atGrab.actors.get("hero")!.handWeight > 0.9, "hand must reach door handle");

  const audit = auditTimelineEvents(tl, { open_world_livingroom: loc });
  assert.equal(audit.issues.filter((i) => i.severity === "error").length, 0, JSON.stringify(audit.issues));
});

test("v15 Case 2 (pressButton -> blast_door_3d closes): button depresses BEFORE steel door slides shut", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_bunker_shelter")!;
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const say = "Tiến sĩ tiến tới bảng điều khiển, ấn mạnh nút đỏ khiến cánh cửa thép khổng lồ trượt đóng khóa kín.";
  const words = makeWordTrack(say, 0.28);
  const story = StorySchema.parse({
    title: "v15 Case 2",
    format: "16:9",
    cleanMode: true,
    cast: { doc: { color: "#1d4ed8", outfit: "labcoat" } },
    shots: [
      {
        say,
        location: "open_world_bunker_shelter",
        actors: [{ id: "doc", x: 0.24, z: 0.62, facing: "right" }],
        props: [
          { id: "btn_red", type: "mystery_button_3d", x: 0.56, z: 0.58, anchored: true },
          { id: "blast_1", type: "blast_door_3d", x: 0.86, z: 0.34, initialState: "open", anchored: true },
        ],
        events: [
          { actor: "doc", action: "walk", targetX: 0.42, targetZ: 0.62, at: "tiến tới", prepareSec: 0.1, resultSec: 0.7 },
          {
            actor: "doc",
            action: "pressButton",
            target: "btn_red.button",
            triggerTarget: "blast_1",
            triggerState: "closed",
            at: "ấn mạnh",
            endAt: "khóa",
            prepareSec: 0.35,
            resultSec: 1.0,
            sfx: "click",
          },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, words, "voice/c2.mp3", null);
  const shot = tl.shots[0];
  const [, pressEv] = shot.eventsResolved!;

  const beforeContact = evaluateShotEvents(shot, axes, camTurn, pressEv.contactFrame - 1, tl.fps);
  const afterPress = evaluateShotEvents(shot, axes, camTurn, pressEv.contactFrame + 5, tl.fps);
  const afterClose = evaluateShotEvents(shot, axes, camTurn, pressEv.endFrame, tl.fps);

  assert.equal(beforeContact.props.get(0)!.renderState.pressed, 0, "button must NOT depress before hand arrives");
  assert.equal(beforeContact.props.get(1)!.renderState.open, 1, "blast door must NOT close before button contact");
  assert.ok((afterPress.props.get(0)!.renderState.pressed ?? 0) > 0.7, "button dome must depress on contact");
  assert.ok((afterClose.props.get(1)!.renderState.open ?? 1) < 0.05, "blast door must slide completely closed after trigger");

  const expectedBtnW = propAnchorWorld(axes, shot.props[0], { x: 0.56, z: 0.58, liftPx: 0, rotYDeg: camTurn }, "button", afterPress.props.get(0)!.renderState);
  const handW = afterPress.actors.get("doc")!.handTargetWorld!;
  assert.ok(Math.hypot(handW[0] - expectedBtnW[0], handW[1] - expectedBtnW[1], handW[2] - expectedBtnW[2]) < 0.02);

  const audit = auditTimelineEvents(tl, { open_world_bunker_shelter: loc });
  assert.equal(audit.issues.filter((i) => i.severity === "error").length, 0, JSON.stringify(audit.issues));
});

test("v15 Case 3 (pickUp -> liftToEye -> drop pebble): crouch pick, eye-level hold, 9.8 m/s² gravity fall", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_park")!;
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const say = "Tôi cúi xuống nhặt một hòn sỏi, giơ ngang tầm mắt, rồi thả nhẹ ngón tay. Tách!";
  const words = makeWordTrack(say, 0.32);
  const story = StorySchema.parse({
    title: "v15 Case 3",
    format: "16:9",
    cleanMode: true,
    cast: { hero: { color: "#2d7ce6" } },
    shots: [
      {
        say,
        location: "open_world_park",
        actors: [{ id: "hero", x: 0.46, z: 0.58, facing: "right" }],
        props: [{ id: "pebble_1", type: "pebble", x: 0.54, z: 0.58, scale: 1.2 }],
        events: [
          { actor: "hero", action: "pickUp", target: "pebble_1", at: "nhặt", prepareSec: 0.35, resultSec: 0.65 },
          { actor: "hero", action: "liftToEye", target: "pebble_1", at: "giơ ngang", prepareSec: 0.35, resultSec: 0.8 },
          { actor: "hero", action: "drop", target: "pebble_1", at: "thả", endAt: "Tách", gravity: 9.8, prepareSec: 0.1, resultSec: 0.6, impactSfx: "thud" },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, words, "voice/c3.mp3", null);
  const shot = tl.shots[0];
  const [pickEv, , dropEv] = shot.eventsResolved!;

  const atCrouch = evaluateShotEvents(shot, axes, camTurn, pickEv.contactFrame - 2, tl.fps);
  const atEye = evaluateShotEvents(shot, axes, camTurn, dropEv.contactFrame - 1, tl.fps);
  const midDrop = evaluateShotEvents(shot, axes, camTurn, dropEv.contactFrame + 9, tl.fps);
  const atLand = evaluateShotEvents(shot, axes, camTurn, dropEv.contactFrame + 24, tl.fps);

  assert.equal(atCrouch.actors.get("hero")!.poseOverride, "crouchPick");
  assert.equal(atEye.props.get(0)!.attachedTo?.actorId, "hero", "pebble stays held at eye level until exact 'thả'");
  assert.ok(atEye.props.get(0)!.overrideWorldAt![1] > 1.30, "pebble should be lifted to eye level (>1.3m)");
  assert.equal(midDrop.props.get(0)!.attachedTo, undefined, "pebble detaches on drop");
  assert.ok(midDrop.props.get(0)!.overrideWorldAt![1] < atEye.props.get(0)!.overrideWorldAt![1] - 0.25, "pebble accelerates downward");
  assert.ok(atLand.props.get(0)!.overrideWorldAt![1] < 0.14, "pebble lands cleanly on ground");
});

test("v15 distance-locked walkDist prevents foot sliding when stationary and steps cleanly with distance", () => {
  // At fixed t, changing walkDist directly drives stride swing & SVG limb path
  const d0 = rightHand({ pose: "walk", t: 0.5, seed: 1, facing: "right", walking: 1, walkDist: 0 });
  const d1 = rightHand({ pose: "walk", t: 0.5, seed: 1, facing: "right", walking: 1, walkDist: 0.45 });
  assert.ok(Math.abs(d1.hand[0] - d0.hand[0]) > 4, "advancing walkDist must drive real stride phase");
  const ch = StorySchema.parse({ title: "t", cast: { hero: { color: "#2d7ce6" } }, shots: [{ say: "ok" }] }).cast.hero;
  const svg0 = renderToStaticMarkup(React.createElement(Character, {
    id: "hero", ch, pose: "walk", expression: "neutral", talking: false, frame: 15, t: 0.5, facing: "right", walking: 1, walkDist: 0,
  }));
  const svg1 = renderToStaticMarkup(React.createElement(Character, {
    id: "hero", ch, pose: "walk", expression: "neutral", talking: false, frame: 15, t: 0.5, facing: "right", walking: 1, walkDist: 0.45,
  }));
  assert.notEqual(svg0, svg1, "Character SVG legs/arms must step when walkDist advances");
  // softReach gracefully clamps far target instead of throwing
  const reached = rightHand({ pose: "reach", t: 0.3, seed: 1, facing: "right", handTarget: [999, -999], handWeight: 1, softReach: true });
  assert.ok(Number.isFinite(reached.hand[0]) && Number.isFinite(reached.hand[1]));
});

test("v15 validator enforces no-silent-fallback: catches missing props, missing events, clipping, and zero-G walk", () => {
  const lib = loadLibrary();
  const loc = lib.locations.find((l) => l.name === "open_world_livingroom")!;
  const badStory = StorySchema.parse({
    title: "v15 Audit Bad Case",
    format: "16:9",
    cast: { hero: { color: "#2d7ce6" } },
    shots: [
      {
        say: "Tôi vội cởi ngay chiếc giày và ném sang trái.",
        location: "open_world_livingroom",
        gravityMode: "zeroG",
        // Deliberately missing shoe prop, missing events, actor standing inside door, walking in zero-G!
        actors: [{ id: "hero", x: 0.82, z: 0.45, pose: "walk" }],
        props: [{ id: "door_main", type: "door", x: 0.84, z: 0.44, initialState: "closed" }],
      },
    ],
  });

  const hints = parseNarrationActions(badStory.shots[0].say);
  assert.ok(hints.some((h) => h.phrase === "cởi giày"));
  const tl = buildTimeline(badStory, null, null, null);
  const audit = auditTimelineEvents(tl, { open_world_livingroom: loc });
  const codes = new Set(audit.issues.map((i) => i.code));
  assert.ok(codes.has("MISSING_PROP"), "must flag missing shoe prop");
  assert.ok(codes.has("MISSING_EVENT"), "must flag missing structured events");
  assert.ok(codes.has("BODY_PROP_CLIPPING"), "must flag actor clipping inside door");
  assert.ok(codes.has("GRAVITY_VIOLATION"), "must flag walking normally during zeroG");
});
