import test from "node:test";
import assert from "node:assert/strict";
import { ActorSchema } from "../src/schema";
import { resolveActors } from "../src/scene/actorState";
import { checkActions } from "../scripts/qa/action-check";
import { fixture, stand } from "./fixtures";

test("reaching moveTo stops the gait even when the starting pose is walk or run", () => {
  for (const pose of ["walk", "run"] as const) {
    const shot = fixture().shots[0];
    shot.actors = [ActorSchema.parse({ id: "worker", pose, x: 0.2, moveTo: 0.8, moveDelay: 1 })];
    const sample = (f: number) => resolveActors(shot, { horizon: 1000 }, f, 120, 30)[0];
    assert.equal(sample(29).walking, 0, "wait before the delayed path");
    assert.ok(sample(60).walking > 0, "animate the middle of the path");
    for (const f of [119, 120, 150]) assert.equal(sample(f).walking, 0, "no stepping after arrival, including a random seek");
    assert.ok(Math.abs(sample(120).x - 0.8 * 1080) < 1e-9);
  }
});

test("a beat starts an in-place walk/run and a later stand beat actually stops it", () => {
  for (const pose of ["walk", "run"] as const) {
    const shot = fixture().shots[0];
    shot.beatsResolved = [{ at: 1, frame: 30, pose }, { at: 2, frame: 60, pose: "stand" }];
    const sample = (f: number) => resolveActors(shot, { horizon: 1000 }, f, 120, 30)[0];
    assert.equal(sample(29).walking, 0);
    assert.ok(sample(30).walking > 0, "the new pose drives the visible gait");
    assert.equal(sample(59).pose, pose);
    assert.equal(sample(60).walking, 0);
    assert.equal(sample(60).pose, "stand");
  }
});

test("quiet-state checker rejects walking beats and accepts the later actual stop", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.actors[0].pose = "walk";
  shot.beatsResolved = [{ at: 1, frame: 30, pose: "stand" }, { at: 2, frame: 60, pose: "walk" }];
  const row = { ...stand(), action: "wait", tIn: 1.1, tOut: 1.8 };
  assert.equal(checkActions(tl, [row]).structuralOk, true, "waiting follows the stand beat");
  assert.equal(checkActions(tl, [{ ...row, tIn: 2.1, tOut: 2.8 }]).structuralOk, false, "walking during a wait is a content failure");
});

test("in-place gait delay uses fps and does not suppress entrance/exit movement", () => {
  const shot = fixture().shots[0];
  shot.actors = [ActorSchema.parse({ id: "worker", pose: "walk", moveDelay: 1, enter: "left", exit: "right" })];
  const sample = (f: number) => resolveActors(shot, { horizon: 1000 }, f, 120, 24)[0];
  assert.ok(sample(8).walking > 0, "entrance itself moves before the delayed gait");
  assert.equal(sample(23).walking, 0);
  assert.ok(sample(24).walking > 0);
  assert.ok(sample(119).walking > 0, "exit itself still moves");
});
