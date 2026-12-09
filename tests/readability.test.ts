import test from "node:test";
import assert from "node:assert/strict";
import { pointsInFrame, circleInFrame } from "../src/scene/readability";
import { animatedPointDisplacement, resolvePart } from "../src/location3d/targets";
import { ObjectSchema, PartSchema } from "../src/location3d/schema";
import { fixture, stand } from "./fixtures";
import { PropSchema } from "../src/schema";
import { checkActions } from "../scripts/qa/action-check";

test("head centre in frame does not excuse a clipped face or grip", () => {
  assert.equal(pointsInFrame([[30, 500]], 1080, 1920), true);
  assert.equal(circleInFrame([30, 500], 72, 1080, 1920), false);
  assert.equal(circleInFrame([540, 900], 72, 1080, 1920), true);
  assert.equal(circleInFrame([1080, 500], 12, 1080, 1920), false);
  assert.equal(pointsInFrame([[0, 100], [300, 100], [300, 500]], 1080, 1920), false);
  assert.equal(pointsInFrame([[NaN, 100]], 1080, 1920), false);
});

test("camera pan cannot inflate the measured guest wave", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ id: "arm", box: [0.1, 0.3, 0.1], color: "#bd673c", anim: { kind: "waveZ", t0: 0, t1: 1, amp: 20, freq: 2 } })];
  const q = resolvePart(loc, {}, "part:arm", 0.125);
  const still = (p: [number, number, number]) => ({ x: 80 * p[0], y: 80 * p[1] });
  const pan = (p: [number, number, number]) => ({ x: 10000 + 80 * p[0], y: -5000 + 80 * p[1] });
  const a = animatedPointDisplacement(q, [0.05, 0.3, 0], 0.125, still);
  const b = animatedPointDisplacement(q, [0.05, 0.3, 0], 0.125, pan);
  assert.ok(Math.abs(a - b) < 1e-9); assert.ok(a < 5);
});

test("an animated parent is not mistaken for the arm's own signal", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ use: "guest", anim: { kind: "slideX", t0: 0, t1: 1, dx: 5 } })];
  const objects = { guest: ObjectSchema.parse({ parts: [{ id: "arm", box: [0.2, 0.8, 0.1], color: "#bd673c", anim: { kind: "waveZ", t0: 0, t1: 1, amp: 0, freq: 2 } }] }) };
  const q = resolvePart(loc, objects, "part:arm", 0.5);
  const d = animatedPointDisplacement(q, [0.1, 0.8, 0], 0.5, (p) => ({ x: p[0] * 100, y: p[1] * 100 }));
  assert.ok(d < 1e-7);
});

test("a real large arm signal has readable projected displacement", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ id: "arm", box: [0.2, 1, 0.1], color: "#bd673c", turn: 15, scale: 1.2, anim: { kind: "waveZ", t0: 0, t1: 1, amp: 60, freq: 1 } })];
  const q = resolvePart(loc, {}, "part:arm", 0.25);
  const d = animatedPointDisplacement(q, [0.1, 1, 0], 0.25, (p) => ({ x: 100 * p[0], y: 100 * p[1] }));
  assert.ok(d > 80);
});

test("action gate rejects a tiny wave even while the camera pans", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.camera = "panLeft"; shot.actors[0].moveTo = 0.8; shot.actors[0].moveDelay = 2.5;
  tl.locations!.room.parts.push(
    PartSchema.parse({ id: "curtain", box: [0.7, 0.9, 0.03], at: [-0.4, 0.7, -0.8], color: "#aa5500", anim: { kind: "slideX", dx: 0.7, t0: 0.1, t1: 0.8 } }),
    PartSchema.parse({ id: "tiny-arm", box: [0.02, 0.02, 0.01], at: [0.2, 1, -0.8], color: "#bbccaa", anim: { kind: "waveZ", amp: 25, freq: 3, t0: 1, t1: 2 } }),
  );
  const res = checkActions(tl, [{ ...stand(), action: "pull-curtain", target: "part:curtain", signalTarget: "part:tiny-arm" }]);
  assert.equal(res.structuralOk, false);
  assert.match(JSON.stringify(res), /camera pan does not count as a signal/);
});

test("action gate rejects a cropped pull even though the head becomes covered", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.actors[0].pose = "lie"; shot.actors[0].grip = { prop: 0, point: [-140, 0], from: 0, to: 4 };
  shot.beatsResolved = [{ at: 1.5, frame: 45, actor: "worker", pose: "liePull" }];
  shot.props = [PropSchema.parse({ type: "blanket", x: 0.5, z: 0.5, scale: 1.2, moves: [{ at: 0 }, { at: 1 }, { at: 2.5, x: -0.17 }] })];
  const res = checkActions(tl, [{ ...stand(), action: "pull-blanket", target: "prop:0" }]);
  assert.equal(res.structuralOk, false);
  assert.match(JSON.stringify(res), /pull cropped at f/);
  assert.doesNotMatch(JSON.stringify(res), /blanket never covers real head/);
});
