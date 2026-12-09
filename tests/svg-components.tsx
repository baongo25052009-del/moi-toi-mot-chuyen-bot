// Component-only visual fixture. This does not replace a Story/WebGL MP4 review.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { Character, ContactArm, ContactHand } from "../src/character/Character";
import { drawProp } from "../src/scene/props/Props";
import { PropSchema } from "../src/schema";
import { fixture } from "./fixtures";
import { resolveActors } from "../src/scene/actorState";
import { propMoveAt } from "../src/scene/propMoves";
import { METRE, planShot, projector, worldOf } from "../src/location3d/stage";
import { sampleRig } from "../src/location3d/rigFrame";

const out = path.resolve(process.argv[2] ?? "out/svg-components"); fs.mkdirSync(out, { recursive: true });
const tl = fixture(), shot = tl.shots[0]; shot.actors[0].pose = "lie";
shot.actors[0].grip = { prop: 0, point: [-140, 0], from: 0, to: 4 };
shot.beatsResolved = [{ at: 1.5, frame: 45, actor: "worker", pose: "liePull" }];
shot.props = [PropSchema.parse({ type: "blanket", x: 0.5, z: 0.5, scale: 1.2, moves: [{ at: 0 }, { at: 1 }, { at: 2.5, x: -0.17 }] })];
const plan = planShot(shot, tl.locations!.room, {}), project = projector({ from: [-0.4, 3, 8], look: [-0.5, 0.3, 0], fov: 50, roll: 0 });
for (const frame of [0, 45, 90]) {
  const state = resolveActors(shot, { horizon: 1000 }, frame, shot.duration)[0], rig = sampleRig(shot, tl.story.cast, state, frame, 30, plan.axes, project, plan);
  const p = shot.props[0], stand = plan.props[0] ?? p, mv = propMoveAt(p.moves, frame / 30), wp = worldOf(plan.axes, stand.x + mv.dx, stand.z, ((p.y ?? 0) + mv.dy) / METRE), ps = project(wp), up = project([wp[0], wp[1] + 0.6, wp[2]]), lean = Math.atan2(up.x - ps.x, ps.y - up.y) * 180 / Math.PI;
  const character = <g transform={`translate(${rig.card.x} ${rig.card.y}) rotate(${rig.lean}) scale(${rig.card.s})`}><Character ch={tl.story.cast.worker} id="worker" pose={state.pose} prevPose={state.prevPose} poseT={state.poseAge / 7} expression="sleepy" facing={state.facing} talking={false} t={frame / 30} frame={frame} walking={0} handTarget={rig.hand.handTarget} /></g>;
  const blanket = <g transform={`translate(${ps.x} ${ps.y}) rotate(${lean + p.rotate + mv.rot}) scale(${ps.s * p.scale * mv.scaleMul})`}>{drawProp("blanket", { t: frame / 30, seed: 0 })}</g>;
  const nodes = ps.depth < rig.screen.depth ? <>{character}{blanket}</> : <>{blanket}{character}</>;
  const grip = rig.gripPoint && <><ContactArm curve={rig.rightArm} scale={rig.card.s} /><g transform={`translate(${rig.gripPoint[0]} ${rig.gripPoint[1]}) rotate(${rig.gripAngle ?? rig.lean}) scale(${rig.card.s})`}><ContactHand ch={tl.story.cast.worker} /></g></>;
  const svg = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#e9dfce" />{nodes}{grip}</svg>);
  fs.writeFileSync(path.join(out, `blanket-${frame}.svg`), svg);
}
console.log(out);
