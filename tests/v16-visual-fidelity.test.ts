import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StorySchema, type StoryInput } from "../src/schema";
import { buildTimeline } from "../src/timeline";
import { axesOf, worldOf } from "../src/location3d/stage";
import { articulateExtras, inferRoomWallMeta } from "../src/location3d/articulate";
import { evaluateShotEvents, estimateActorHandWorld } from "../src/events/kinematics";
import { auditTimelineEvents } from "../src/events/validator";
import { rightHand } from "../src/location3d/aim";
import { Face } from "../src/character/faces";
import type { LocationData, Objects } from "../src/location3d/schema";

const ROOT = path.resolve(import.meta.dirname, "..");
const loadLoc = (name: string): LocationData =>
  JSON.parse(fs.readFileSync(path.join(ROOT, "locations", `${name}.json`), "utf8"));
const loadObjects = (): Objects =>
  JSON.parse(fs.readFileSync(path.join(ROOT, "locations/_objects.json"), "utf8"));

const BASE_CAST: StoryInput["cast"] = {
  ban: { name: "Bạn", color: "#3b82f6", outfit: "hoodie", hair: "short", hairColor: "#231917" },
  tuan: { name: "Tuấn", color: "#ef4444", outfit: "tshirt", hair: "spiky", hairColor: "#1f2937" },
  linh: { name: "Linh", color: "#a855f7", outfit: "sweater", hair: "bob", hairColor: "#2c1c18", lashes: true },
  giamsat: { name: "Người Giám Sát", color: "#1e293b", outfit: "suit", hair: "parted", hairColor: "#475569", glasses: "square" },
};

test("v16 #1: Auto wall-mounts indoor door & blast_door_3d flush to room ceiling with dark corridor recess (zero floating cutouts)", () => {
  const objs = loadObjects();
  const whiteRoom = loadLoc("open_world_white_room_billion");
  const park = loadLoc("open_world_park");

  const roomMeta = inferRoomWallMeta(whiteRoom.parts, false);
  assert.equal(roomMeta.hasWalls, true);
  assert.ok(roomMeta.ceilH >= 4.2);
  const expectedWallColor = whiteRoom.parts[0].color;
  assert.equal(roomMeta.wallColor, expectedWallColor);

  const { objs: artObjs, mapped } = articulateExtras(
    objs,
    [
      { use: "door", at: [1.8, 0, 1.2], turn: -90, scale: 1, state: { open: 1 } },
      { use: "blast_door_3d", at: [0, 0, 0.4], turn: 0, scale: 1, state: { open: 1 } },
    ],
    roomMeta,
    1.0,
  );

  const doorParts = artObjs[mapped[0].use].parts;
  const blastParts = artObjs[mapped[1].use].parts;
  assert.ok(doorParts.some((p) => p.box && p.box[1] >= 4.2 && p.color === expectedWallColor), "door must have floor-to-ceiling matching wall wing");
  assert.ok(doorParts.some((p) => p.box && p.at[2] < -0.8 && p.color === "#0b1019"), "door must have dark recessed corridor behind it");
  assert.ok(blastParts.some((p) => p.box && p.box[1] >= 4.2 && p.color === expectedWallColor), "blast_door_3d must have floor-to-ceiling matching wall wing");
  assert.ok(blastParts.some((p) => p.box && p.at[2] < -0.8 && p.color === "#0b1019"), "blast_door_3d must have dark recessed corridor");
  assert.equal(
    blastParts.some((p) => p.box && Math.abs(p.box[0] - 2.75) < 0.05 && p.box[1] > 2.8),
    false,
    "blast_door_3d solid back slab must be replaced with hollow portal jambs",
  );

  const parkMeta = inferRoomWallMeta(park.parts, false);
  assert.equal(parkMeta.hasWalls, false);
  const { mapped: parkMapped } = articulateExtras(
    objs,
    [{ use: "door", at: [0, 0, 0], turn: 0, scale: 1 }],
    parkMeta,
    0,
  );
  assert.equal(parkMapped[0].use, "door");
});

test("v16 #2: Routes walking actors smoothly AROUND central floor pedestals with 0 clipping frames across the entire shot", () => {
  const loc = loadLoc("open_world_white_room_billion");
  const story = StorySchema.parse({
    title: "v16 Walk Around Pedestal",
    format: "16:9",
    cast: BASE_CAST,
    shots: [
      {
        say: "Tuấn bước vòng sang bên kia căn phòng để kiểm tra cửa thép.",
        location: "open_world_white_room_billion",
        actors: [{ id: "tuan", x: 0.20, z: 0.48, pose: "stand", facing: "right" }],
        props: [{ id: "btn_1", type: "mystery_button_3d", x: 0.50, z: 0.48, anchored: true }],
        events: [{ actor: "tuan", action: "walk", targetX: 0.80, targetZ: 0.48, at: 0.2, endAt: 2.2 }],
      },
    ],
  });

  const tl = buildTimeline(story, null, null, null);
  const shot = tl.shots[0];
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const midKin = evaluateShotEvents(shot, axes, camTurn, 36, tl.fps);
  const midDelta = midKin.actors.get("tuan")!;
  assert.ok(Math.abs(midDelta.dz) > 0.15, `expected curved Z detour around pedestal, got dz=${midDelta.dz}`);

  const audit = auditTimelineEvents(tl, { open_world_white_room_billion: loc });
  const clips = audit.issues.filter((it) => it.code === "BODY_PROP_CLIPPING");
  assert.equal(clips.length, 0, `unexpected clipping issues: ${clips.map((c) => c.message).join("; ")}`);
});

test("v16 #3: Enforces ergonomic low briefcase carry and persistent GREEN pressed button LED", () => {
  const loc = loadLoc("open_world_cyber_lab");
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const carryPos = estimateActorHandWorld(axes, 0.5, 0.5, 0, "right", "walk", 1, undefined, 0, "briefcase_3d");
  assert.ok(carryPos[1] < 0.65 && carryPos[1] > 0.25, `expected low briefcase carry y~0.44m, got ${carryPos[1]}`);

  const story = StorySchema.parse({
    title: "v16 Persistent Pressed Button",
    format: "16:9",
    cast: BASE_CAST,
    shots: [
      {
        say: "Đèn mạch đã chuyển sang xanh ngọc ổn định.",
        location: "open_world_cyber_lab",
        actors: [{ id: "ban", x: 0.30, z: 0.52, pose: "stand", facing: "right" }],
        props: [{ id: "btn_override", type: "mystery_button_3d", x: 0.62, z: 0.45, initialState: "pressed", anchored: true }],
      },
    ],
  });
  const tl = buildTimeline(story, null, null, null);
  const kin = evaluateShotEvents(tl.shots[0], axes, camTurn, 10, tl.fps);
  const btnRender = kin.props.get(0)!.renderState;
  assert.equal(btnRender.pressed, 1);
  assert.equal(btnRender.glowColor, "#22c55e");
});

test("v16 #4: Supports security_cam_3d causal swivel, handOver invitation transfer, 3D metallic glint, multi-viseme lip-sync & talking gestures", () => {
  const loc = loadLoc("open_world_white_room_billion");
  const objs = loadObjects();
  const axes = axesOf(loc);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const story = StorySchema.parse({
    title: "v16 Interactions",
    format: "16:9",
    cast: BASE_CAST,
    shots: [
      {
        say: "Người Giám Sát trao tấm lời mời sang tay Bạn.",
        location: "open_world_white_room_billion",
        actors: [
          { id: "giamsat", x: 0.32, z: 0.52, pose: "stand", facing: "right" },
          { id: "ban", x: 0.62, z: 0.52, pose: "stand", facing: "left" },
        ],
        props: [{ id: "invite_1", type: "invitation_card_3d", x: 0.42, z: 0.52, glint: true }],
        events: [
          { actor: "giamsat", action: "handOver", target: "invite_1", triggerTarget: "actor:ban", at: 0.2, contactAt: 1.0, endAt: 1.8 },
        ],
      },
      {
        say: "Linh thả đồng xu xuống sàn và chiếc camera xoay ống kính theo ngay lập tức.",
        location: "open_world_white_room_billion",
        actors: [{ id: "linh", x: 0.72, z: 0.55, pose: "holdEyeLevel", facing: "left" }],
        props: [
          { id: "coin_1", type: "coin_gold_3d", x: 0.68, z: 0.55, glint: true },
          { id: "cam_1", type: "security_cam_3d", x: 0.16, z: 0.12, y: 420, anchored: true },
        ],
        events: [
          { actor: "linh", action: "liftToEye", target: "coin_1", at: 0.1, contactAt: 0.4, endAt: 0.6 },
          { actor: "linh", action: "drop", target: "coin_1", triggerTarget: "cam_1", at: 0.7, contactAt: 0.9, endAt: 1.8 },
        ],
      },
    ],
  });

  const tl = buildTimeline(story, null, null, null);
  const preHand = evaluateShotEvents(tl.shots[0], axes, camTurn, 15, tl.fps);
  const postHand = evaluateShotEvents(tl.shots[0], axes, camTurn, 36, tl.fps);
  assert.equal(preHand.props.get(0)!.attachedTo?.actorId, "giamsat");
  assert.equal(postHand.props.get(0)!.attachedTo?.actorId, "ban");
  assert.equal(postHand.props.get(0)!.renderState.glint, true);

  // Metallic glint adds 3D glowing star-glint geometry in articulateExtras
  const roomMeta = inferRoomWallMeta(loc.parts, false);
  const { objs: gObjs, mapped: gMap } = articulateExtras(
    objs,
    [{ use: "key_3d", at: [0, 0, 0], turn: 0, scale: 1, state: { glint: true, glintPhase: 0.5 } }],
    roomMeta,
    0.5,
  );
  assert.ok(gObjs[gMap[0].use].parts.length > objs.key_3d.parts.length);

  // security_cam_3d swivels toward dropped coin
  const preCam = evaluateShotEvents(tl.shots[1], axes, camTurn, 10, tl.fps);
  const postCam = evaluateShotEvents(tl.shots[1], axes, camTurn, 50, tl.fps);
  assert.equal(preCam.props.get(1)!.renderState.aimDeg ?? 0, 0);
  assert.ok(Math.abs(postCam.props.get(1)!.renderState.aimDeg ?? 0) > 10);

  // Conversational talking gestures move the hand vs static stand
  const silentStand = rightHand({ pose: "stand", t: 0.4, talking: false });
  const talkingStand = rightHand({ pose: "stand", t: 0.4, talking: true });
  assert.ok(Math.hypot(talkingStand.hand[0] - silentStand.hand[0], talkingStand.hand[1] - silentStand.hand[1]) > 10);

  // Multi-viseme Face produces distinct mouth SVG shapes across time
  const visemes = new Set(
    [0.02, 0.11, 0.20, 0.29, 0.38].map((ts) =>
      renderToStaticMarkup(React.createElement(Face, { expression: "neutral", blink: false, talk: 0.8, look: 0, t: ts })),
    ),
  );
  assert.ok(visemes.size >= 4, `expected >= 4 distinct talking viseme SVGs, got ${visemes.size}`);
});

test("v16 #5: Strict validator catches wrong actor count, missing named actor, missing visual elements & actor overlap", () => {
  const loc = loadLoc("open_world_white_room_billion");
  const brokenStory = StorySchema.parse({
    title: "v16 Broken Audit Demo",
    format: "16:9",
    cast: BASE_CAST,
    shots: [
      {
        say: "Ba người xa lạ nhận được lời mời, không cần chạy đua hay đánh nhau.",
        location: "open_world_white_room_billion",
        actors: [{ id: "ban", x: 0.5, z: 0.5, pose: "stand" }],
      },
      {
        say: "Linh hỏi nhỏ với hai người rồi chỉ về phía Tuấn nhìn tia kim loại sáng loáng dưới camera.",
        location: "open_world_white_room_billion",
        actors: [
          { id: "ban", x: 0.48, z: 0.50, pose: "stand" },
          { id: "linh", x: 0.50, z: 0.50, pose: "stand" },
        ],
      },
    ],
  });

  const tl = buildTimeline(brokenStory, null, null, null);
  const audit = auditTimelineEvents(tl, { open_world_white_room_billion: loc });
  const codes = new Set(audit.issues.map((i) => i.code));

  assert.equal(codes.has("ACTOR_COUNT_MISMATCH"), true);
  assert.equal(codes.has("MISSING_NAMED_ACTOR"), true);
  assert.equal(codes.has("MISSING_VISUAL_ELEMENT"), true);
  assert.equal(codes.has("ACTOR_OVERLAP"), true);
});

test("v16 #6: open_world_city places stage on the safe foreground sidewalk behind zero traffic vehicles", () => {
  const city = loadLoc("open_world_city");
  assert.ok(city.stage[2] >= 6.5, `expected sidewalk stage z >= 6.5, got ${city.stage[2]}`);
  const vehicles = city.parts.filter((p) => p.use === "city_bus" || p.use === "taxi" || p.use === "motorbike");
  assert.ok(vehicles.length >= 3);
  for (const v of vehicles) {
    assert.ok(v.at[2] < city.stage[2] - 2.0, `vehicle ${v.use} at z=${v.at[2]} must pass behind stage z=${city.stage[2]}`);
  }
});

test("v23 #7: Zero vehicle-to-actor collisions and zero head-on lane collisions across ALL open_world_*.json locations", () => {
  const VEHICLE_USES = new Set(["city_bus", "taxi", "police_car", "motorbike", "car", "truck", "van"]);
  const locDir = path.join(ROOT, "locations");
  const openWorldFiles = fs.readdirSync(locDir).filter((f) => f.startsWith("open_world_") && f.endsWith(".json")).sort();
  assert.ok(openWorldFiles.length >= 10);

  for (const file of openWorldFiles) {
    const loc: LocationData = JSON.parse(fs.readFileSync(path.join(locDir, file), "utf8"));
    const axes = axesOf(loc);
    // Compute world-space actor stage rectangle for x in [0.15, 0.85], z in [0.20, 0.80]
    const corners: Array<[number, number]> = [];
    for (const sx of [0.15, 0.85]) {
      for (const sz of [0.2, 0.8]) {
        const [wx, , wz] = worldOf(axes, sx, sz, 0);
        corners.push([wx, wz]);
      }
    }
    const stageXMin = Math.min(...corners.map((c) => c[0]));
    const stageXMax = Math.max(...corners.map((c) => c[0]));
    const stageZMin = Math.min(...corners.map((c) => c[1]));
    const stageZMax = Math.max(...corners.map((c) => c[1]));

    const movingVehicles = loc.parts.filter(
      (p) => p.use && VEHICLE_USES.has(p.use) && p.anim && (p.anim.kind === "slideX" || p.anim.kind === "slideZ"),
    );

    for (const v of movingVehicles) {
      const anim = v.anim as { kind: "slideX" | "slideZ"; dx?: number; dz?: number; amp?: number };
      const dist = anim.kind === "slideX" ? (anim.dx ?? anim.amp ?? 0) : (anim.dz ?? anim.amp ?? 0);
      const halfPad = 1.1;
      const vxMin = (anim.kind === "slideX" ? Math.min(v.at[0], v.at[0] + dist) : v.at[0]) - halfPad;
      const vxMax = (anim.kind === "slideX" ? Math.max(v.at[0], v.at[0] + dist) : v.at[0]) + halfPad;
      const vzMin = (anim.kind === "slideZ" ? Math.min(v.at[2], v.at[2] + dist) : v.at[2]) - halfPad;
      const vzMax = (anim.kind === "slideZ" ? Math.max(v.at[2], v.at[2] + dist) : v.at[2]) + halfPad;
      const intersectsStage = vxMax >= stageXMin && vxMin <= stageXMax && vzMax >= stageZMin && vzMin <= stageZMax;
      assert.equal(
        intersectsStage,
        false,
        `${file}: vehicle "${v.use}" sweep x=[${vxMin.toFixed(1)},${vxMax.toFixed(1)}], z=[${vzMin.toFixed(1)},${vzMax.toFixed(1)}] collides with actor stage x=[${stageXMin.toFixed(1)},${stageXMax.toFixed(1)}], z=[${stageZMin.toFixed(1)},${stageZMax.toFixed(1)}]`,
      );
    }

    // Ensure no two slideX vehicles share the same Z lane going opposite directions
    const slideXVehicles = movingVehicles.filter((v) => v.anim?.kind === "slideX");
    for (let i = 0; i < slideXVehicles.length; i++) {
      for (let j = i + 1; j < slideXVehicles.length; j++) {
        const a = slideXVehicles[i];
        const b = slideXVehicles[j];
        const dxA = (a.anim as { dx?: number; amp?: number }).dx ?? (a.anim as { amp?: number }).amp ?? 0;
        const dxB = (b.anim as { dx?: number; amp?: number }).dx ?? (b.anim as { amp?: number }).amp ?? 0;
        if (Math.sign(dxA) !== Math.sign(dxB)) {
          assert.ok(
            Math.abs(a.at[2] - b.at[2]) >= 1.3,
            `${file}: opposite-direction vehicles "${a.use}" (z=${a.at[2]}) and "${b.use}" (z=${b.at[2]}) collide head-on!`,
          );
        }
      }
    }
  }

  // Ensure skyscraper object uses architectural tiled glass instead of blinding daylight neon strips
  const objs = loadObjects();
  const glowingSkyscraperStrips = objs.skyscraper.parts.filter((p) => p.glow === true && Boolean(p.box));
  assert.equal(glowingSkyscraperStrips.length, 0, "skyscraper must not have daylight glowing neon strips");
});

