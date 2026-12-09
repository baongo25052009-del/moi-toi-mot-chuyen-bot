import test from "node:test";
import assert from "node:assert/strict";
import { fixture, stand } from "./fixtures";
import { PropSchema, StorySchema } from "../src/schema";
import { resolveActors } from "../src/scene/actorState";
import { propMoveAt } from "../src/scene/propMoves";
import { blanketEdgeDistance } from "../src/scene/props/geometry";
import { METRE, planShot, projector, worldOf } from "../src/location3d/stage";
import { sampleRig } from "../src/location3d/rigFrame";
import { checkActions } from "../scripts/qa/action-check";

function gripping() {
  const tl = fixture(), s = tl.shots[0];
  s.actors[0].pose = "lie";
  s.actors[0].grip = { prop: 0, point: [-96.345, -181.195], rotate: -35, from: 0, to: 4 };
  s.beatsResolved = [{ at: 1.5, frame: 45, pose: "liePull" }];
  s.props = [PropSchema.parse({ type: "blanket", x: 0.5, z: 0.5, scale: 0.6, moves: [{ at: 0 }, { at: 1 }, { at: 3, x: -0.17, rotate: -6 }] })];
  return tl;
}

test("a point in the middle of a blanket is not a grip on its pulling edge", () => {
  assert.ok(blanketEdgeDistance([-20, -140]) > 50);
  assert.ok(blanketEdgeDistance([-96.345, -181.195]) < 0.05);
  assert.equal(blanketEdgeDistance([-150, 0]), 0);
  assert.equal(blanketEdgeDistance([NaN, 0]), Infinity);
});

test("visible forearm remains attached to the constrained wrist through lying, pose blend and cloth rotation", () => {
  const tl = gripping(), s = tl.shots[0], loc = tl.locations!.room;
  const plan = planShot(s, loc, {}, tl.story.cast);
  const project = projector({ from: [0, 3, 8], look: [0, 1, 0], fov: 50, roll: 5 });
  for (let f = 0; f <= 90; f++) {
    const state = resolveActors(s, { horizon: 1000 }, f, s.duration, 30)[0];
    const rig = sampleRig(s, tl.story.cast, state, f, 30, plan.axes, project, plan);
    assert.ok(rig.gripPoint);
    assert.ok(Math.hypot(rig.rightArm.end[0] - rig.gripPoint[0], rig.rightArm.end[1] - rig.gripPoint[1]) < 1e-7);
    assert.deepEqual(rig.rightArm.end, rig.wrist);
    assert.ok([rig.rightArm.start, rig.rightArm.control, rig.rightArm.end].flat().every(Number.isFinite));
    const p = s.props[0], stand = plan.props[0] ?? p, mv = propMoveAt(p.moves, f / 30);
    const at = worldOf(plan.axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE);
    const q = project(at), up = project([at[0], at[1] + 0.6, at[2]]);
    const lean = Math.atan2(up.x - q.x, q.y - up.y) * 180 / Math.PI;
    assert.ok(Math.abs(rig.gripAngle! - (lean + p.rotate + mv.rot - 35)) < 1e-9, "fingers follow the cloth edge instead of the camera alone");
  }
});

test("parser retains the grip angle and the action gate rejects a false interior grasp", () => {
  const input = fixture().story;
  input.shots[0].actors[0].grip = { prop: 0, point: [-20, -140], rotate: -35, from: 0, to: 4 };
  assert.equal(StorySchema.parse(input).shots[0].actors[0].grip?.rotate, -35);
  input.shots[0].actors[0].grip.rotate = Infinity;
  assert.throws(() => StorySchema.parse(input));
  const tl = gripping(); tl.shots[0].actors[0].grip!.point = [-20, -140];
  const result = checkActions(tl, [{ ...stand(), action: "pull-blanket", target: "prop:0" }]);
  assert.equal(result.structuralOk, false);
  assert.match(JSON.stringify(result), /inside the blanket instead of on its curved pulling edge/);
});
