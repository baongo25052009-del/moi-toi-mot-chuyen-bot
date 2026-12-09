import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures";
import { PartSchema } from "../src/location3d/schema";
import { resolveActors } from "../src/scene/actorState";
import { axesOf, projector } from "../src/location3d/stage";
import { sampleRig, samplePoleAim } from "../src/location3d/rigFrame";
import { createPoleAimSampler } from "../src/location3d/rigGeometry";
import { POLE_TIP_LOCAL } from "../src/location3d/aim";
import { resolvePart, surfaceOf } from "../src/location3d/targets";

function scene() {
  const tl = fixture(), shot = tl.shots[0], location = tl.locations!.room;
  Object.assign(shot.actors[0], { holding: "knockpole", pose: "hammer", scale: 0.62, facing: "left" });
  shot.aim = { actor: "worker", target: [50, 50, 50], surface: "part:glass", poleScale: 2.7 };
  shot.beatsResolved = [{ at: 1, frame: 30, sfx: "knock" }, { at: 2, frame: 60, sfx: "knock" }];
  location.parts.push(PartSchema.parse({ id: "glass", box: [0.8, 1.2, 0.1], at: [1, 2.8, -2], turn: 25, color: "#bbddff" }));
  const project = projector({ from: [0, 3, 8], look: [0, 1, 0], fov: 50, roll: 4 });
  return { tl, shot, location, project };
}
const near = (a: readonly number[], b: readonly number[]) => assert.ok(a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 1e-7), `${a} != ${b}`);

test("camera pole sampler uses the rendered wrist, actor/entrance scales, fixed tool length and bound glass", () => {
  const { tl, shot, location, project } = scene();
  for (const build of ["normal", "kid", "tall"] as const) {
    tl.story.cast.worker.build = build;
    const state = resolveActors(shot, { horizon: 1000 }, 30, shot.duration, 30)[0];
    state.sMul = 0.73; // actual entrance scale must be applied once, alongside actor scale
    const rig = sampleRig(shot, tl.story.cast, state, 30, 30, axesOf(location), project);
    const af = createPoleAimSampler(shot, location, {}, tl.story.cast, 30)({ state, frame: 30, project, footScreen: rig.screen, leanDeg: rig.lean })!;
    near(af.handScreen, rig.wrist);
    assert.equal(af.lenCorrected, 2.7, "use the fixed pole length chosen for this shot");
    const drawnLength = Math.hypot(af.tipCorrected[0] - rig.wrist[0], af.tipCorrected[1] - rig.wrist[1]);
    assert.ok(Math.abs(drawnLength - Math.abs(POLE_TIP_LOCAL[1]) * rig.card.s * 2.7) < 1e-7);
    const glass = surfaceOf(resolvePart(location, {}, "part:glass", 1));
    const centre = project(glass.center);
    near(af.glassScreen, [centre.x, centre.y]); // ignores deliberately stale shot.aim.target
    af.glassPolygon.forEach((p, i) => { const q = project(glass.corners[i]); near(p, [q.x, q.y]); });
    assert.deepEqual(af, samplePoleAim(shot, location, {}, rig, 30, 30), "renderer/QC and camera scoring agree");
  }
});

test("surface binding follows an animated instantiated window on the absolute voice clock", () => {
  const { tl, shot, location, project } = scene();
  shot.from = 240;
  location.parts[1] = PartSchema.parse({ id: "glass", box: [0.8, 1.2, 0.1], at: [0, 2, -2], color: "#bbddff", anim: { kind: "slideX", t0: 8, t1: 9, dx: 1.2 } });
  const poleAt = createPoleAimSampler(shot, location, {}, tl.story.cast, 30);
  for (const [frame, x] of [[0, 0], [30, 1.2], [60, 1.2]]) {
    const state = resolveActors(shot, { horizon: 1000 }, frame, shot.duration, 30)[0];
    const rig = sampleRig(shot, tl.story.cast, state, frame, 30, axesOf(location), project);
    const af = poleAt({ state, frame, project, footScreen: rig.screen, leanDeg: rig.lean })!;
    const q = project([x, 2.6, -1.95]); // box is bottom-anchored; front-face centre adds h/2 and d/2
    near(af.glassScreen, [q.x, q.y]);
  }
});

test("a probe frame is never turned into an invented contact; fps and the complete schedule stay real", () => {
  const { tl, shot, location, project } = scene();
  shot.beatsResolved = [{ at: 1, frame: 24, sfx: "knock" }, { at: 2, frame: 48, sfx: "knock" }];
  const poleAt = createPoleAimSampler(shot, location, {}, tl.story.cast, 24);
  for (const [frame, weight] of [[24, 1], [36, 0], [48, 1]]) {
    const state = resolveActors(shot, { horizon: 1000 }, frame, shot.duration, 24)[0];
    const rig = sampleRig(shot, tl.story.cast, state, frame, 24, axesOf(location), project);
    const af = poleAt({ state, frame, project, footScreen: rig.screen, leanDeg: rig.lean })!;
    assert.ok(Math.abs(af.weight - weight) < 1e-9, `weight at actual frame ${frame}`);
  }
});

test("missing ownership, wrong actor and unsupported lying/grip states never gain a fake aim", () => {
  const { tl, shot, location, project } = scene();
  const state = resolveActors(shot, { horizon: 1000 }, 30, shot.duration, 30)[0];
  const rig = sampleRig(shot, tl.story.cast, state, 30, 30, axesOf(location), project);
  const poleAt = createPoleAimSampler(shot, location, {}, tl.story.cast, 30);
  const sample = { state, frame: 30, project, footScreen: rig.screen, leanDeg: rig.lean };
  assert.equal(poleAt({ ...sample, state: { ...state, holding: undefined } }), undefined);
  assert.equal(poleAt({ ...sample, state: { ...state, a: { ...state.a, id: "guest" } } }), undefined);
  assert.throws(() => poleAt({ ...sample, state: { ...state, pose: "lie" } }), /lying/);
  assert.throws(() => poleAt({ ...sample, state: { ...state, a: { ...state.a, grip: { prop: 0, point: [0, 0], from: 0, to: 2 } } } }), /resolved hand constraint/);
  assert.throws(() => createPoleAimSampler(shot, location, {}, tl.story.cast, 0), /fps/);
});
