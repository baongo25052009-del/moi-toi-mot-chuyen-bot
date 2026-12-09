import type { Character, ResolvedShot } from "../schema";
import type { ActorState } from "../scene/actorState";
import { BUILD } from "../character/build";
import { W, hashStr } from "../theme";
import { characterPoint, rightHand, toScreen, rot2, type HandOpts, type V2 } from "./aim";
import { propMoveAt } from "../scene/propMoves";
import { METRE, object3dFor, worldOf, type Axes, type Plan, type projector } from "./stage";
import { createPoleAimSampler } from "./rigGeometry";
import type { LocationData, Objects } from "./schema";

/** One adapter for renderer and QA: actual build, facing, walk, entrance,
 * actor scale, pose blend and voice-clock strike schedule. */
export function sampleRig(shot: ResolvedShot, cast: Record<string, Character>, state: ActorState, frame: number, fps: number, axes: Axes, project: ReturnType<typeof projector>, plan?: Plan, objects: Objects = {}) {
  const ch = cast[state.a.id];
  if (!ch) throw new Error(`actor ${state.a.id} has no cast definition`);
  const foot = worldOf(axes, state.x / W, state.a.z, -state.yOff / METRE);
  const screen = project(foot);
  const up = project([foot[0], foot[1] + 0.6, foot[2]]);
  const lean = Math.atan2(up.x - screen.x, screen.y - up.y) * 180 / Math.PI;
  const card = { ...screen, s: screen.s * state.a.scale * state.sMul };
  const strikes = shot.beatsResolved.filter((b) => (b.actor ?? shot.actors[0]?.id) === state.a.id && b.sfx === "knock").map((b) => b.frame / fps);
  const hand: HandOpts = { pose: state.pose, prevPose: state.prevPose, poseAge: state.poseAge, seated: state.seated, prevSeated: state.prevSeated, seatedDrop: state.seatedDrop, build: BUILD[ch.build], seed: hashStr(state.a.id), t: frame / fps, walking: state.walking, strikeTimes: strikes, facing: state.facing };
  let gripPoint: V2 | undefined;
  let gripDepth: number | undefined;
  let gripAngle: number | undefined;
  const grip = state.a.grip;
  if (grip && frame / fps >= grip.from && frame / fps <= grip.to) {
    const p = shot.props[grip.prop], stand = plan?.props[grip.prop] ?? p;
    // Deliberately bounded support: never accept a constraint the renderer
    // cannot reproduce. Animated entrances/repeated/3D props need their own rig.
    if (!plan || !p || p.count !== 1 || p.enter !== "none" || p.float || state.a.flip || plan.hidden(grip.prop, frame) || object3dFor(p.type, objects, !p.label && !p.glow)) throw new Error("grip requires a visible single flat prop without entrance/float/tumble");
    const mv = propMoveAt(p.moves, frame / fps), at = worldOf(axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE), ps = project(at);
    const pu = project([at[0], at[1] + 0.6, at[2]]), pl = Math.atan2(pu.x - ps.x, ps.y - pu.y) * 180 / Math.PI;
    gripPoint = toScreen({ ...ps, s: ps.s * p.scale * mv.scaleMul }, pl + p.rotate + mv.rot, grip.point);
    gripDepth = ps.depth;
    gripAngle = pl + p.rotate + mv.rot + (grip.rotate ?? 0);
    let local = rot2((gripPoint[0] - card.x) / card.s, (gripPoint[1] - card.y) / card.s, -lean);
    if (state.pose === "lie" || state.pose === "liePull") local = rot2(local[0], local[1] + 60, 90);
    hand.handTarget = [(state.facing === "left" ? -1 : 1) * local[0], local[1]];
  }
  const rig = rightHand(hand);
  const point = (q: [number, number]) => toScreen(card, lean, characterPoint(q, state.pose, state.facing));
  const rightArm = { start: point(rig.rightArm.start), control: point(rig.rightArm.control), end: point(rig.rightArm.end) };
  return { state, foot, screen, card, lean, hand, strikes, rig, head: point(rig.head), wrist: point(rig.hand), held: point(rig.held), rightArm, gripPoint, gripDepth, gripAngle, project };
}
export type RigFrame = ReturnType<typeof sampleRig>;

export function samplePoleAim(shot: ResolvedShot, location: LocationData, objects: Objects, rig: RigFrame, frame: number, fps: number) {
  return createPoleAimSampler(shot, location, objects, undefined, fps)({
    state: rig.state, frame, project: rig.project, footScreen: rig.screen, leanDeg: rig.lean, hand: rig.hand,
  });
}
