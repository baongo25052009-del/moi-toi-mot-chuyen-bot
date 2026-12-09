import test from "node:test";
import assert from "node:assert/strict";
import { fixture, stand } from "./fixtures";
import { ObjectSchema, PartSchema } from "../src/location3d/schema";
import { inspectSubject, subjectCorners } from "../scripts/qa/subject-view";
import { resolvePart } from "../src/location3d/targets";
import { checkActions } from "../scripts/qa/action-check";

const project = ([x, y]: [number, number, number]) => ({ x: 540 + x * 300, y: 1100 - y * 300, depth: 10 });
function sleeper() {
  const tl = fixture(); tl.shots[0].actors = [];
  tl.locations!.room.parts.push(
    PartSchema.parse({ id: "head", box: [0.6, 0.6, 0.12], at: [-0.5, 1, -1], color: "#ffffff" }),
    PartSchema.parse({ id: "cover", box: [1.1, 0.5, 0.1], at: [0.2, 0.8, -1], color: "#a85438" }),
  );
  return tl;
}
const sleepRow = () => ({ ...stand(), action: "sleep", target: "part:head", coverTarget: "part:cover" });

test("subject scale is measured on the instantiated parent, not the library definition", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ use: "person", scale: 0.1, at: [0, 1, -1] })];
  const objects = { person: ObjectSchema.parse({ parts: [{ id: "head", ball: 0.3, color: "#ffffff" }] }) };
  const result = inspectSubject({ location: loc, objects, ref: "part:head", from: 0, to: 30, fps: 30, projectAt: () => project });
  assert.match(result.problems.join(), /only 18.0px.*<120px/);
  loc.parts[0].scale = 1;
  assert.equal(inspectSubject({ location: loc, objects, ref: "part:head", from: 0, to: 30, fps: 30, projectAt: () => project }).problems.length, 0);
});

test("one cropped frame between the usual start/middle/end samples rejects the subject", () => {
  const tl = sleeper(), loc = tl.locations!.room;
  const result = inspectSubject({ location: loc, objects: {}, ref: "part:head", from: 0, to: 30, fps: 30,
    projectAt: (f) => (p) => ({ ...project(p), x: project(p).x + (f === 7 ? 2000 : 0) }) });
  assert.match(result.problems.join(), /cropped.*f7/);
  assert.deepEqual(result.frames, [7]); assert.equal(result.checked, 8);
});

test("real global-clock parent motion cannot leave a large stationary subject falsely framed", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ use: "person", anim: { kind: "slideX", dx: 6, t0: 10, t1: 11 } })];
  const objects = { person: ObjectSchema.parse({ parts: [{ id: "head", box: [0.6, 0.6, 0.1], at: [0, 1, 0], color: "#ffffff" }] }) };
  const result = inspectSubject({ location: loc, objects, ref: "part:head", from: 300, to: 330, fps: 30, projectAt: () => project });
  assert.ok(result.problems.length); assert.ok(result.frames[0] > 300 && result.frames[0] < 330);
});

test("profile depth/bevel and a rotated thin cylinder use their actual primitive origins", () => {
  const tl = fixture(), loc = tl.locations!.room;
  loc.parts = [PartSchema.parse({ id: "head", profile: [[-0.2, 0], [0.2, 0], [0.2, 0.4], [-0.2, 0.4]], depth: 0.06, bevel: 0.01, at: [1, 2, 3], color: "#ffffff" })];
  const points = subjectCorners(resolvePart(loc, {}, "part:head", 0));
  assert.ok(Math.abs(Math.min(...points.map((p) => p[2])) - 2.96) < 1e-9);
  assert.ok(Math.abs(Math.max(...points.map((p) => p[1])) - 2.41) < 1e-9);
  loc.parts = [PartSchema.parse({ id: "head", cyl: [0.3, 0.04], turn: [90, 0, 0], color: "#ffffff" })];
  const disc = subjectCorners(resolvePart(loc, {}, "part:head", 0));
  assert.ok(Math.abs(Math.max(...disc.map((p) => p[2])) - 0.04) < 1e-9);
});

test("a street actor cannot represent a sleeper, and an unbound cover cannot stand in for a person", () => {
  const tl = fixture(); tl.shots[0].actors[0].pose = "carryPole";
  const wrong = checkActions(tl, [{ ...stand(), action: "sleep" }]);
  assert.equal(wrong.structuralOk, false); assert.match(JSON.stringify(wrong), /street walker cannot represent the sleeper/);
  const missing = sleeper();
  assert.equal(checkActions(missing, [{ ...stand(), action: "sleep", target: "part:head" }]).structuralOk, false);
  assert.match(JSON.stringify(checkActions(missing, [{ ...sleepRow(), coverTarget: "path:1" }])), /cannot be the same/);
});

test("a bound readable scenery sleeper works without a fake actor and remains PARTIAL for actual visual review", () => {
  const tl = sleeper();
  const result = checkActions(tl, [sleepRow()]);
  assert.equal(result.structuralOk, true, JSON.stringify(result));
  const row = result.rows.find((r) => r.action === "sleep")!;
  assert.equal(row.status, "PARTIAL"); assert.match(row.evidence.join(), /closed eyes, bed and occlusion/);
  tl.locations!.room.parts[1].scale = 0.03;
  const tiny = checkActions(tl, [sleepRow()]);
  assert.equal(tiny.structuralOk, false); assert.match(JSON.stringify(tiny), /subject only/);
});

test("the scenery route still checks sound/order requirements and rejects invalid beats", () => {
  const tl = sleeper();
  assert.match(JSON.stringify(checkActions(tl, [{ ...sleepRow(), sfx: ["chime"] }])), /missing chime SFX/);
  tl.shots[0].beatsResolved = [{ at: 0, frame: -1, expression: "sleepy" }];
  assert.match(JSON.stringify(checkActions(tl, [sleepRow()])), /beats need sorted/);
});

test("a real large wave cannot excuse a tiny or unbound guest head", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.actors[0].moveTo = 0.8; shot.actors[0].moveDelay = 2.5;
  tl.locations!.room.parts.push(
    PartSchema.parse({ id: "curtain", box: [0.7, 0.9, 0.03], at: [-0.4, 0.7, -0.8], color: "#aa5500", anim: { kind: "slideX", dx: 0.7, t0: 0.1, t1: 0.8 } }),
    PartSchema.parse({ id: "arm", box: [0.2, 1.1, 0.1], at: [0.2, 0.7, -0.8], color: "#bbccaa", anim: { kind: "waveZ", amp: 60, freq: 3, t0: 1, t1: 2 } }),
    PartSchema.parse({ id: "head", box: [0.02, 0.02, 0.01], at: [0.2, 1.3, -0.8], color: "#ffffff" }),
  );
  const row = { ...stand(), action: "pull-curtain", target: "part:curtain", signalTarget: "part:arm", subjectTarget: "part:head" };
  const tiny = checkActions(tl, [row]);
  assert.equal(tiny.structuralOk, false); assert.match(JSON.stringify(tiny), /part:head: subject only/);
  assert.doesNotMatch(JSON.stringify(tiny), /camera pan does not count as a signal/);
  assert.match(JSON.stringify(checkActions(tl, [{ ...row, subjectTarget: "part:arm" }])), /head must be distinct/);
  const { subjectTarget: _, ...unbound } = row;
  assert.match(JSON.stringify(checkActions(tl, [unbound])), /requires subjectTarget/);
});

test("an actual sleeping actor also needs the correct state on intervening frames", () => {
  const tl = fixture(), shot = tl.shots[0];
  shot.actors[0].pose = "lie"; shot.actors[0].expression = "sleepy";
  const result = checkActions(tl, [{ ...stand(), action: "sleep" }]);
  assert.equal(result.structuralOk, true, JSON.stringify(result));
  assert.equal(result.rows.find((r) => r.action === "sleep")?.status, "PARTIAL");
  shot.beatsResolved = [{ at: 7 / 30, frame: 7, expression: "neutral" }, { at: 8 / 30, frame: 8, expression: "sleepy" }];
  const interrupted = checkActions(tl, [{ ...stand(), action: "sleep" }]);
  assert.equal(interrupted.structuralOk, false);
  assert.match(JSON.stringify(interrupted), /actual lying sleepy actor/);
});
