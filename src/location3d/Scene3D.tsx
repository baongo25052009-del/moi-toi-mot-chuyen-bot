// A story shot set in a 3D location: stylized 3D world + card-shaded 2D bean characters & props
// living inside the 3D scene with true depth, warm lamp illumination, atmospheric fog, and crisp outlines.
import React, { useMemo, useRef, useState } from "react";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { Character, ContactArm, ContactHand } from "../character/Character";
import { Fx } from "../fx/Fx";
import { InsertGraphic } from "../fx/Insert";
import { WhatIfHud } from "../fx/WhatIfHud";
import { LightShape, Letterbox, gradeFilterFor, resolveActors } from "../scene/Scene";
import { drawProp, HELD, type PropType } from "../scene/props/Props";
import type { Character as CharDef, QaPass, ResolvedShot } from "../schema";
import { H, W, clamp, easeOut, easeOutBack, hashStr, lerp, rand, canvasSize, type VideoFormat } from "../theme";
import { CANVAS, Location3D } from "./Location3D";
import { PostChain } from "./PostChain";
import { Billboards, CharTextureBaker, type BakedCard, type BakedTexState } from "./BillboardProbe";
import { Character3D } from "./Character3D";
import { Crowd3D } from "./Crowd3D";
import { inferLightPreset, isNightLight, type LightName } from "./lights";
import { evaluateWorldRule, RuleSeamFX } from "./RulePhysics";
import { sampleRig, samplePoleAim } from "./rigFrame";
import { poleLengthFor } from "./rigGeometry";
import { evaluateShotEvents } from "../events/kinematics";
import { rot2 } from "./aim";
import { propMoveAt3D } from "../scene/propMoves";
import type { LocationData, Objects } from "./schema";
import { METRE, object3dFor, planShot, projector, sceneryOf, shotView, worldOf, type Extra, type Neighbour, type V3 } from "./stage";
import { StickShadow, ContactShadow, type Figure } from "./StickShadow";

const CHAR_H = 362;
const FLAT_FLOOR = { horizon: 1000 };
const USE_3D_BILLBOARDS = true;
const SIGN_PROPS = new Set(["sign", "board", "arrowsign", "flag", "chart", "map"]);

type Item = { depth: number; node: React.ReactNode };
type Glow = React.ComponentProps<typeof LightShape>["l"];

export const Scene3D: React.FC<{
  shot: ResolvedShot;
  cast: Record<string, CharDef>;
  location: LocationData;
  objects: Objects;
  frame: number;
  fps: number;
  before?: ResolvedShot;
  after?: ResolvedShot;
  locations?: Record<string, LocationData>;
  qa?: QaPass;
  light?: LightName;
  format?: VideoFormat;
  cleanMode?: boolean;
  characterStyle?: "figurine3d" | "bean2d";
}> = ({ shot, cast, location, objects, frame, fps, before, after, locations, qa, light, format = "9:16", cleanMode = false, characterStyle = "bean2d" }) => {
  const { w: cw, h: ch } = canvasSize(format);
  const activeLight = inferLightPreset(location, light);
  const isNight = isNightLight(activeLight);
  const mask = qa === "matte" || qa === "lights";
  const use3dFigs = characterStyle === "figurine3d" && !mask;
  const [texState, setTexState] = useState<BakedTexState>(() => ({ frame: -1, map: new Map() }));
  const onFrameRenderedRef = useRef<(f: number) => void>(() => {});
  const t = frame / fps, clock = (shot.from + frame) / fps;
  const plan = planShot(shot, location, objects, cast, format), axes = plan.axes, scenery = sceneryOf(location, objects);
  const planOf = (s: ResolvedShot | undefined) => (s?.location && locations?.[s.location] ? planShot(s, locations[s.location], objects, cast, format) : null);
  const nb: (Neighbour & { shot: ResolvedShot }) | undefined = before && { plan: planOf(before), samePlace: before.location === shot.location, duration: before.duration, shot: before };
  const na = after && { plan: planOf(after), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after };
  const ruleEval = evaluateWorldRule(shot, t, fps);
  const rawView = shotView(shot, plan, frame, nb, na);
  const view = Math.abs(ruleEval.camRollDeg) > 0.01 ? { ...rawView, roll: rawView.roll + ruleEval.camRollDeg } : rawView;
  const project = projector(view, cw, ch);
  const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;

  const fx = view.look[0] - view.from[0], fz = view.look[2] - view.from[2], fl = Math.hypot(fx, fz) || 1;
  const camRight: V3 = [-fz / fl, 0, fx / fl];
  const sun = location.sun, sunLen = Math.hypot(sun.dir[0], sun.dir[2]) || 1;
  const sunSide = clamp((sun.dir[0] * camRight[0] + sun.dir[2] * camRight[2]) / sunLen, -1, 1);
  const sunAhead = (sun.dir[0] * fx + sun.dir[2] * fz) / (sunLen * fl);

  const lean = (p: V3, s: { x: number; y: number }) => {
    const u = project([p[0], p[1] + 0.6, p[2]]);
    return (Math.atan2(u.x - s.x, s.y - u.y) * 180) / Math.PI;
  };

  // v15: deterministic causal event kinematics (hand-contact IK, prop-hand attachment, ballistic physics, articulated doors/buttons)
  const kin = evaluateShotEvents(shot, axes, camTurn, frame, fps);

  const items: Item[] = [];
  const extras: Extra[] = [];
  const glows: Glow[] = [];
  const baked: BakedCard[] = [];

  // ------------------------------------------------ props: 3D object if available, otherwise 3D billboard (never dropped!)
  const SURFACE_HEIGHT_M: Record<string, number> = {
    table: 0.80,
    prize_table_3d: 0.80,
    dining_table: 0.78,
    desk: 0.78,
    counter: 1.04,
    bar_counter: 1.04,
    pedestal: 1.05,
    water_station: 0.78,
    coffee_table: 0.46,
    bench: 0.46,
    crate: 0.62,
    shelf: 0.90,
  };
  const TABLETOP_PROP_TYPES = new Set([
    "ceramic_mug_3d", "biscuit_jar_3d", "book_stack_3d", "water_bottle_3d",
    "note_card_3d", "envelope_3d", "invitation_card_3d", "key_3d", "coin_gold_3d",
    "money_pile_3d", "briefcase_3d",
    "button", "paper", "letter", "card", "ticket", "warningnote",
    "money", "moneybag", "coin", "coins", "gem", "key", "trophy", "bomb", "gift", "box", "chest",
    "cup", "mug", "coffee", "bowl", "phobowl", "plate", "food", "pizza",
    "book", "laptop", "phone", "lamp", "candle", "clock", "stopwatch", "calendar",
    "bottle", "glass", "jar", "radio", "camera", "liemachine",
  ]);
  const surfaces = shot.props
    .map((sp, spi) => ({
      h: SURFACE_HEIGHT_M[sp.type],
      x: (plan.props[spi] ?? sp).x,
      z: (plan.props[spi] ?? sp).z,
      scale: sp.scale ?? 1,
    }))
    .filter((s) => s.h !== undefined);

  shot.props.forEach((p, pi) => {
    if (plan.hidden(pi, frame)) return;
    const showAtSec = typeof p.showAt === "number" ? p.showAt : undefined;
    const hideAtSec = typeof p.hideAt === "number" ? p.hideAt : undefined;
    if (showAtSec !== undefined && t < showAtSec) return;
    if (hideAtSec !== undefined && t >= hideAtSec) return;
    const pKin = kin.props.get(pi);
    if (pKin && !pKin.visible) return;
    const object = object3dFor(p.type, objects, !p.label && !p.glow), stand = plan.props[pi] ?? p;
    const pr = ruleEval.propDelta(p, pi);
    // Auto-rest tabletop props ON TOP of a nearby table/desk/counter/coffee_table/bench when no explicit elevation y was provided
    let autoTableLiftPx = 0;
    if ((p.y === undefined || p.y === 0) && TABLETOP_PROP_TYPES.has(p.type) && !pKin?.attachedTo) {
      const host = surfaces.find((s) => Math.abs(s.x - stand.x) <= 0.36 * s.scale && Math.abs(s.z - stand.z) <= 0.22 * s.scale);
      if (host) autoTableLiftPx = host.h * host.scale * METRE;
    }
    for (let i = 0; i < p.count; i++) {
      const perRow = Math.min(p.count, 6), row = Math.floor(i / perRow), col = i % perRow;
      const dx = p.count > 1 ? (col - (Math.min(p.count - row * perRow, perRow) - 1) / 2) * 0.13 : 0;
      const zBase = p.count > 1 ? clamp(stand.z - row * 0.06, 0, 1) : stand.z;
      const delay = i * 2;
      const showF = showAtSec !== undefined ? Math.max(0, frame - Math.round(showAtSec * fps)) : frame;
      let sMul = 1, drop = 0, op = 1, slide = 0;
      if (p.enter === "pop" || (object && p.enter === "fade")) sMul = easeOutBack(clamp((showF - delay) / 10));
      else if (p.enter === "drop") { const q = clamp((showF - delay) / 12); drop = (1 - q * q) * 1000; }
      else if (p.enter === "fade") op = clamp((showF - delay) / 10);
      else if (p.enter === "left") slide = -(1 - easeOut(clamp(showF / 14))) * 900;
      else if (p.enter === "right") slide = (1 - easeOut(clamp(showF / 14))) * 900;
      const lift = (p.y ?? 0) + autoTableLiftPx + drop + (p.float ? Math.sin(t * 2.4 + i) * 14 : 0);
      const mv = propMoveAt3D(p.moves, t);
      op *= mv.opacity;
      if (op <= 0.01) continue;
      const z = clamp(zBase + mv.dz + pr.dz, 0, 1);
      const lift2 = lift + mv.dy + pr.dy;
      const rawAt: V3 = (i === 0 && pKin?.overrideWorldAt)
        ? pKin.overrideWorldAt
        : worldOf(axes, stand.x + dx * p.scale + mv.dx + pr.dx + slide / W, z, lift2 / METRE);
      // v50 fix: pull attached hand-held props slightly toward camera so they NEVER slice behind the actor's torso!
      let at: V3 = rawAt;
      if (i === 0 && pKin?.attachedTo) {
        const vx = view.from[0] - rawAt[0], vy = view.from[1] - rawAt[1], vz = view.from[2] - rawAt[2];
        const vl = Math.hypot(vx, vy, vz) || 1;
        at = [rawAt[0] + (vx / vl) * 0.16, rawAt[1] + (vy / vl) * 0.04, rawAt[2] + (vz / vl) * 0.16];
      }
      if (object) {
        const yTurn = camTurn + p.rotate + mv.rot;
        const tx = (p.tiltX ?? 0) + pr.tiltX;
        const tz = (p.tiltZ ?? 0) + pr.tiltZ;
        const turn: Extra["turn"] = (i === 0 && pKin?.overrideRotDeg)
          ? pKin.overrideRotDeg
          : (tx || tz)
            ? [tx, yTurn, tz]
            : yTurn;
        extras.push({
          use: object,
          at,
          turn,
          scale: p.scale * mv.scaleMul * Math.max(0.001, sMul),
          color: p.color,
          state: i === 0 ? pKin?.renderState : undefined,
        });
        continue;
      }
      const s = project(at);
      if (s.depth < 0.2) continue;
      const propEl = drawProp(p.type as PropType, { color: p.color, label: p.label, t, seed: rand(pi * 13 + i), scale: p.scale, openAt: p.openAt, phase: p.phase });
      const handCap = i === 0 && pKin?.attachedTo ? (HELD[p.type as PropType]?.s ?? 0.55) : 1;
      const propScale = p.scale * handCap * mv.scaleMul * Math.max(0.001, sMul);

      // In normal renders, bake 2D props into 3D billboards so they share true depth & fog with characters!
      // Signs get generous vertical viewBox (SIGN_LIFT=470 + 160 = 650) and unlit crisp readability.
      if (USE_3D_BILLBOARDS && !mask) {
        const isSign = SIGN_PROPS.has(p.type) || !!p.label;
        baked.push({
          key: `prop_${pi}_${i}`,
          foot: at,
          node: propEl,
          scale: propScale,
          opacity: op,
          rotateDeg: p.rotate + mv.rot,
          unlit: isSign || p.glow,
          vbW: isSign ? 560 : 520,
          vbTop: isSign ? 660 : 480,
          vbBottom: 24,
        });
      } else {
        items.push({
          depth: s.depth,
          node: (
            <g key={`p${pi}-${i}`} opacity={op} transform={`translate(${s.x} ${s.y}) rotate(${lean(at, s) + p.rotate + mv.rot}) scale(${s.s * propScale})`}>
              {propEl}
            </g>
          ),
        });
      }
      if (p.glow && pKin?.renderState.lit !== 0) glows.push({ kind: "glow", x: s.x, y: s.y - 110 * s.s, r: 380 * s.s, color: p.color ?? "#ffe28a", a: 0.5 + 0.12 * Math.sin(t * 5) });
    }
  });

  // ------------------------------------------------ stylized 3D figurines (default) or legacy 2D bean characters
  const actorRuleMap = new Map<string, { squashY: number; flailWeight: number }>();
  const actors = resolveActors(shot, FLAT_FLOOR, frame, shot.duration, fps).map((s, idx) => {
    const ad = kin.actors.get(s.a.id);
    const basePose = ad?.poseOverride ?? s.pose;
    const ar = ruleEval.actorDelta(s.a, cast[s.a.id], idx, basePose);
    actorRuleMap.set(s.a.id, { squashY: ar.squashY, flailWeight: ar.flailWeight });
    const nextX = s.x + ((ad?.dx ?? 0) + ar.dx) * W;
    const nextZ = clamp(s.zPos + (ad?.dz ?? 0), 0, 1);
    const nextYOff = s.yOff - (ad?.dy ?? 0) - ar.dy;
    const nextPose = basePose;
    const nextPoseAge = ad?.poseAgeFrames !== undefined ? ad.poseAgeFrames : s.poseAge;
    const nextFacing = ad?.facing ?? s.facing;
    const nextWalking = ad?.walkingOverride !== undefined ? ad.walkingOverride : s.walking;
    return {
      ...s,
      x: nextX,
      zPos: nextZ,
      yOff: nextYOff,
      rotateDeg: s.rotateDeg + (ad?.rotateDeg ?? 0) + ar.rotateDeg,
      pose: nextPose,
      prevPose: ad?.poseOverride && ad.poseOverride !== s.pose ? s.pose : s.prevPose,
      poseAge: nextPoseAge,
      facing: nextFacing,
      walking: nextWalking,
    };
  });
  const placed = actors.map((s) => {
    const foot = worldOf(axes, s.x / W, s.zPos, -s.yOff / METRE);
    return { state: s, foot, screen: project(foot) };
  });
  const shadows = qa === "noshadow"
    ? []
    : placed.flatMap(({ state: s, foot }) => {
        const ch = cast[s.a.id];
        if (!ch || s.a.flip || s.opacity < 0.4 || Math.abs(s.yOff) > 140) return [];
        const contactScale = s.a.scale * s.sMul * (ch.species === "creature" ? 0.65 : 1);
        if (use3dFigs) {
          // 3D figurines cast real 3D sun shadows natively; keep crisp ContactShadow grounding under shoes
          return [<ContactShadow key={`c${s.a.id}`} foot={foot} scale={contactScale} />];
        }
        const figure: Figure = { ch, id: s.a.id, pose: s.pose, prevPose: s.prevPose, poseAge: s.poseAge, seated: s.seated, prevSeated: s.prevSeated, seatedDrop: s.seatedDrop, walking: s.walking, facing: s.facing, t };
        return [
          <ContactShadow key={`c${s.a.id}`} foot={foot} scale={contactScale} />,
          <StickShadow key={s.a.id} figure={figure} foot={foot} right={camRight} scale={s.a.scale * s.sMul} />,
        ];
      });

  const figures3d: React.ReactNode[] = [];
  placed.forEach(({ state: s, screen, foot }, i) => {
    const ch = cast[s.a.id];
    if (!ch || screen.depth < 0.2) return;
    const ad = kin.actors.get(s.a.id);

    if (use3dFigs) {
      const ar = actorRuleMap.get(s.a.id);
      const camYaw = Math.atan2(view.from[0] - foot[0], view.from[2] - foot[2]);
      const spokenNow = shot.words.find((w) => clock >= w.start - 0.02 && clock <= w.end + 0.04);
      const isLeadTalk = s.a.talking ?? shot.quote === s.a.id;
      figures3d.push(
        <Character3D
          key={`fig_${s.a.id}_${i}`}
          id={s.a.id}
          ch={ch}
          foot={foot}
          scale={s.a.scale * s.sMul}
          facing={s.facing}
          camYaw={camYaw}
          pose={s.pose}
          prevPose={s.prevPose}
          poseAge={s.poseAge}
          exprAge={s.exprAge}
          seated={s.seated}
          prevSeated={s.prevSeated}
          seatedDrop={s.seatedDrop}
          expression={s.expression}
          talking={isLeadTalk && (shot.words.length === 0 || Boolean(spokenNow))}
          activeWord={spokenNow?.text}
          walking={s.walking}
          walkDist={(s.walkDistMetres + (ad?.walkDistMetres ?? 0)) > 0 ? (s.walkDistMetres + (ad?.walkDistMetres ?? 0)) : undefined}
          rotateDeg={s.rotateDeg}
          squashY={ar?.squashY}
          flailWeight={ar?.flailWeight}
          t={t}
          frame={frame}
          opacity={s.opacity}
          handTargetWorld={ad?.handTargetWorld}
          handWeight={ad?.handWeight}
          leftHandTargetWorld={ad?.leftHandTargetWorld}
          leftHandWeight={ad?.leftHandWeight}
        />,
      );
      return;
    }

    const strikeTimes = shot.beatsResolved.filter((b) => b.sfx === "knock" && (b.actor ?? shot.actors[0]?.id) === s.a.id).map((b) => b.frame / fps);
    let heldAngle: number | undefined;
    const rig = sampleRig(shot, cast, s, frame, fps, axes, project, plan, objects);
    const af = samplePoleAim(shot, location, objects, rig, frame, fps);
    if (af) heldAngle = af.correctedRot;
    const heldLen = poleLengthFor(shot, af);

    // v15: project causal event 3D hand targets directly into character card-local IK coordinates!
    const scale = screen.s * s.a.scale * s.sMul;
    const cardLean = lean(foot, screen) + s.rotateDeg;
    const worldToCardLocal = (wp: V3): [number, number] | undefined => {
      const sp = project(wp);
      if (sp.depth < 0.1 || scale <= 0.001) return undefined;
      const loc = rot2((sp.x - screen.x) / scale, (sp.y - screen.y) / scale, -cardLean);
      return [(s.facing === "left" ? -1 : 1) * loc[0], loc[1]];
    };
    const eventHandTarget = ad?.handTargetWorld && ad.handWeight > 0.01 ? worldToCardLocal(ad.handTargetWorld) : undefined;
    const eventLeftHandTarget = ad?.leftHandTargetWorld && ad.leftHandWeight > 0.01 ? worldToCardLocal(ad.leftHandTargetWorld) : undefined;
    const finalHandTarget = eventHandTarget ?? rig.hand.handTarget;
    const finalHandWeight = eventHandTarget ? ad!.handWeight : 1;
    const useSoftReach = !!eventHandTarget;

    const hasAttachedProp = [...kin.props.values()].some((pk) => pk.visible && pk.attachedTo?.actorId === s.a.id);
    const held = !hasAttachedProp && s.holding
      ? (() => {
          const h = HELD[s.holding as PropType] ?? { s: 0.6, dy: 40 };
          return (
            <g transform={`scale(${h.s * heldLen}) translate(${h.dx ?? 0} ${h.dy})`}>
              {drawProp(s.holding as PropType, { label: s.a.holdingLabel, t, seed: i })}
            </g>
          );
        })()
      : null;
    const ar2d = actorRuleMap.get(s.a.id);
    const spokenNow2d = shot.words.find((w) => clock >= w.start - 0.02 && clock <= w.end + 0.05);
    const silentActingPose =
      s.pose === "jawDrop" ||
      s.pose === "cower" ||
      s.pose === "sneak" ||
      s.pose === "shockJump" ||
      s.pose === "facepalm" ||
      s.pose === "slapForehead" ||
      s.pose === "collapse" ||
      s.pose === "examineFloor" ||
      s.pose === "shiver" ||
      s.pose === "barricade";
    const isLeadTalk2d = shot.quote ? shot.quote === s.a.id : Boolean(s.a.talking) && !silentActingPose;
    const charEl = (
      <Character
        ch={ch}
        id={s.a.id}
        pose={s.pose}
        prevPose={s.prevPose}
        poseT={s.poseAge / 7}
        seated={s.seated}
        prevSeated={s.prevSeated}
        seatedDrop={s.seatedDrop}
        expression={s.expression}
        exprAge={s.exprAge}
        facing={s.facing}
        talking={isLeadTalk2d && (shot.words.length === 0 || Boolean(spokenNow2d))}
        t={t}
        frame={frame}
        walking={s.walking}
        walkDist={(s.walkDistMetres + (ad?.walkDistMetres ?? 0)) > 0 ? (s.walkDistMetres + (ad?.walkDistMetres ?? 0)) : undefined}
        held={held}
        bibNumber={s.a.bibNumber}
        strikeTimes={strikeTimes}
        heldAngle={heldAngle}
        handTarget={finalHandTarget}
        handWeight={finalHandWeight}
        leftHandTarget={eventLeftHandTarget}
        leftHandWeight={eventLeftHandTarget ? ad!.leftHandWeight : undefined}
        softReach={useSoftReach}
        squashY={ar2d && Math.abs(ar2d.squashY - 1) > 0.002 ? ar2d.squashY : undefined}
        flailWeight={ar2d && ar2d.flailWeight > 0.01 ? ar2d.flailWeight : undefined}
        light={{
          side: clamp(sunSide + (screen.x < W / 2 ? 0.25 : -0.25), -1, 1),
          color: isNight ? "#ffdca8" : sun.color,
          strength: isNight ? 0.85 : 0.95 + 0.3 * Math.max(0, sunAhead),
        }}
      />
    );
    if (!USE_3D_BILLBOARDS || mask) {
      items.push({
        depth: screen.depth,
        node: (
          <g key={`a${i}`} opacity={s.opacity} transform={`translate(${screen.x} ${screen.y}) rotate(${lean(foot, screen) + s.rotateDeg}) scale(${scale})`}>
            {charEl}
          </g>
        ),
      });
    } else {
      baked.push({
        key: s.a.id,
        foot,
        node: charEl,
        scale: s.a.scale * s.sMul,
        opacity: s.opacity,
        silhouette: s.silhouette,
        rotateDeg: s.rotateDeg,
      });
    }
    if (rig.gripPoint && rig.gripDepth !== undefined) {
      items.push({
        depth: Math.min(screen.depth, rig.gripDepth) - 0.001,
        node: (
          <g key={`grip${i}`} opacity={s.opacity}>
            <ContactArm curve={rig.rightArm} scale={rig.card.s} />
            <g transform={`translate(${rig.gripPoint[0]} ${rig.gripPoint[1]}) rotate(${rig.gripAngle ?? rig.lean}) scale(${rig.card.s})`}>
              <ContactHand ch={ch} />
            </g>
          </g>
        ),
      });
    }
  });

  const bakedCards = useMemo(() => baked, [frame, shot.index]); // eslint-disable-line react-hooks/exhaustive-deps
  const needsBillboardBake = USE_3D_BILLBOARDS && !mask && bakedCards.length > 0;
  const ruleOrigin = worldOf(axes, shot.worldRule?.originX ?? 0.5, 0.45, 0);
  items.sort((a, b) => b.depth - a.depth);

  // ------------------------------------------------ atmospheric sun/lamp screen glow (daytime sun rays ONLY in day/golden, subtle lunar halo at night)
  const sunAt = project([view.from[0] + scenery.sun[0] * 1000, view.from[1] + scenery.sun[1] * 1000, view.from[2] + scenery.sun[2] * 1000]);
  const sunShown = sunAt.depth > 0 && sunAt.x > -cw * 0.35 && sunAt.x < cw * 1.35 && sunAt.y > -ch * 0.3 && sunAt.y < ch * 0.8 && scenery.seesSun(view.from);
  // 3D PostChain (UnrealBloomPass) already blooms true depth-occluded emitters cleanly;
  // keeping 2D screen-blend bloom empty avoids milky glare washing over foreground characters.
  const bloom: Glow[] = [];

  // ------------------------------------------------ FX anchor
  const lead = placed.find((p) => p.state.a.id === shot.focus) ?? placed[0];
  const scaleOf = (p: (typeof placed)[number]) => p.screen.s * p.state.a.scale;
  const focusProp = shot.focus?.startsWith("prop:") ? shot.props[parseInt(shot.focus.slice(5), 10) || 0] : undefined;
  let focus = { x: cw / 2, y: ch / 2 }, head = { x: cw / 2, y: ch / 2 - 300 }, charScale = 1.25;
  if (focusProp) {
    const fi = shot.props.indexOf(focusProp), stand = plan.props[fi] ?? focusProp;
    const s = project(worldOf(axes, stand.x, stand.z, (focusProp.y ?? 0) / METRE));
    focus = { x: s.x, y: s.y - 120 * s.s }; head = { x: s.x, y: s.y - 200 * s.s }; charScale = s.s;
  } else if (lead) {
    const s = scaleOf(lead);
    const drop = lead.state.seated ? (lead.state.seatedDrop ?? 52) : 0;
    focus = { x: lead.screen.x, y: lead.screen.y - (210 - drop) * s };
    head = { x: lead.screen.x, y: lead.screen.y - (345 - drop) * s };
    charScale = s;
    if (lead.state.pose === "lie" || lead.state.pose === "liePull") {
      focus = { x: lead.screen.x - CHAR_H * s * 0.5, y: lead.screen.y - 60 * s };
      head = { x: lead.screen.x - CHAR_H * s * 0.8, y: lead.screen.y - 140 * s };
    }
  }
  const calloutTarget = shot.callout?.target ? placed.find((p) => p.state.a.id === shot.callout!.target) : undefined;
  const calloutAnchor = calloutTarget
    ? { x: calloutTarget.screen.x, y: calloutTarget.screen.y - (345 - (calloutTarget.state.seated ? (calloutTarget.state.seatedDrop ?? 52) : 0)) * scaleOf(calloutTarget) }
    : head;
  const thoughtTarget = shot.thoughtBubble?.target
    ? placed.find((p) => p.state.a.id === shot.thoughtBubble!.target)
    : placed[1] ?? lead;
  const thoughtAnchor = thoughtTarget
    ? { x: thoughtTarget.screen.x, y: thoughtTarget.screen.y - (345 - (thoughtTarget.state.seated ? (thoughtTarget.state.seatedDrop ?? 52) : 0)) * scaleOf(thoughtTarget) }
    : head;

  // ------------------------------------------------ v24 Cinema Optics (Auto Close-Up Optical DoF + Rack Focus + Motion Blur)
  const cinemaOpts = (() => {
    // v29: keep inked 3D architecture tack-sharp by default (no blurry close-up backgrounds unless explicitly requested)
    const dofMode = shot.dof ?? "off";
    const beatRack = [...shot.beatsResolved].reverse().find((b) => b.rackFocus && frame >= b.frame);
    const mbAmt = shot.motionBlur ?? 0;
    if (dofMode === "off" && !beatRack && mbAmt <= 0) return undefined;

    // 1) Optical Depth-of-Field & Rack Focus plane
    const heroDepth = lead ? lead.screen.depth : 6.0;
    let dofStrength = dofMode === "subtle" ? 0.0042 : dofMode === "off" ? 0 : 0.0090;
    let focusDepth = heroDepth;
    if (dofMode === "rackIn") {
      const q = easeOut(clamp(frame / 20));
      focusDepth = q < 0.2 ? 0.05 : lerp(heroDepth * 2.6, heroDepth, q);
      dofStrength = lerp(0.013, 0.0065, q);
    } else if (dofMode === "rackOut") {
      const rem = shot.duration - frame;
      const q = easeOut(clamp(1 - rem / 22));
      focusDepth = q > 0.55 ? 0.05 : lerp(heroDepth, heroDepth * 0.25, q);
      dofStrength = lerp(0.0055, 0.014, q);
    }
    if (beatRack) {
      const age = clamp((frame - beatRack.frame) / 14);
      if (beatRack.rackFocus === "in") {
        dofStrength = lerp(0.013, 0.0065, easeOut(age));
        focusDepth = age < 0.2 ? 0.05 : heroDepth;
      } else if (beatRack.rackFocus === "out") {
        dofStrength = lerp(0.005, 0.014, easeOut(age));
        focusDepth = age > 0.4 ? 0.05 : heroDepth;
      } else {
        // "snap": crisp pulse defocus then snap sharp onto hero
        const pulse = Math.sin(age * Math.PI);
        dofStrength = 0.006 + pulse * 0.010;
        focusDepth = pulse > 0.65 ? 0.05 : heroDepth;
      }
    }

    // Screen UV capsule around focus hero so character billboard stays tack-sharp
    const fcX = clamp(focus.x / cw, 0.05, 0.95);
    const fcY = clamp(1 - focus.y / ch, 0.05, 0.95);
    const rx = clamp((135 * charScale) / cw, 0.10, 0.34);
    const ry = clamp((230 * charScale) / ch, 0.14, 0.42);

    // 2) GPU Directional Motion Blur along real frame-to-frame camera velocity
    let blurVec: [number, number] = [0, 0];
    if (mbAmt > 0) {
      const prevView = shotView(shot, plan, Math.max(0, frame - 1), nb, na);
      const prevProj = projector(prevView, cw, ch);
      const targetW = lead ? worldOf(axes, lead.state.x / W, lead.state.a.z, 1.0) : view.look;
      const pNow = project(targetW);
      const pPrev = prevProj(targetW);
      const dx = clamp(((pNow.x - pPrev.x) / cw) * 1.8 * mbAmt, -0.025, 0.025);
      const dy = clamp(-((pNow.y - pPrev.y) / ch) * 1.8 * mbAmt, -0.025, 0.025);
      // Add subtle horizontal streak if velocity is tiny but explicit motionBlur requested during fast moves
      const mag = Math.hypot(dx, dy);
      if (mag < 0.002 && (shot.camera === "crashZoom" || shot.camera === "flyThrough" || shot.camera === "arcLeft" || shot.camera === "arcRight" || shot.camera === "panLeft" || shot.camera === "panRight")) {
        blurVec = [0.009 * mbAmt, 0];
      } else {
        blurVec = [dx, dy];
      }
    }

    return {
      dofStrength,
      focusDepth,
      focusRange: Math.max(1.4, heroDepth * 0.22),
      focusCenter: [fcX, fcY] as [number, number],
      focusRadius: [rx, ry] as [number, number],
      blurVec,
    };
  })();

  const hasInsert = shot.insert && shot.insert.type !== "none";
  const matte = qa === "matte", lightsOnly = qa === "lights";
  const solo = matte ? "brightness(0) invert(1)" : lightsOnly ? "brightness(0)" : undefined;
  const flare = sunShown && !mask;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: "#000", filter: mask ? undefined : gradeFilterFor(shot.grade, "3d") }}>
        <AbsoluteFill style={{ visibility: matte ? "hidden" : undefined }}>
          <ThreeCanvas width={cw} height={ch} {...CANVAS} gl={mask ? CANVAS.gl : { ...CANVAS.gl, antialias: false }}>
            <Location3D location={location} objects={objects} view={view} extras={extras} time={clock} shotTime={t} worldFx={shot.worldFx} qa={qa} light={activeLight} postInk={!mask} />
            {shadows}
            {figures3d}
            {!mask && shot.crowd && <Crowd3D crowd={shot.crowd} axes={axes} camPos={view.from} t={t} shotSeed={shot.index * 31 + 7} />}
            {!mask && <RuleSeamFX evalRule={ruleEval} origin={ruleOrigin} t={t} />}
            {needsBillboardBake && <Billboards chars={bakedCards} texState={texState} frame={frame} onFrameRenderedRef={onFrameRenderedRef} />}
            {!mask && <PostChain cinema={cinemaOpts} ready={!needsBillboardBake || texState.frame === frame} />}
          </ThreeCanvas>
        </AbsoluteFill>
        {needsBillboardBake && <CharTextureBaker chars={bakedCards} frame={frame} onBaked={setTexState} onFrameRenderedRef={onFrameRenderedRef} />}
        {flare && (
          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch}>
              <defs>
                <radialGradient id={`sun${shot.index}`}>
                  <stop offset="0" stopColor={isNight ? "#dceaff" : "#fffaf0"} stopOpacity={isNight ? 0.35 : 0.85} />
                  <stop offset="0.16" stopColor={isNight ? "#9ab8f0" : sun.color} stopOpacity={isNight ? 0.16 : 0.45} />
                  <stop offset="0.48" stopColor={isNight ? "#6080c0" : sun.color} stopOpacity={isNight ? 0.05 : 0.12} />
                  <stop offset="1" stopColor={sun.color} stopOpacity={0} />
                </radialGradient>
                {!isNight && (
                  <linearGradient id={`ray${shot.index}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor={sun.color} stopOpacity={0.12} />
                    <stop offset="1" stopColor={sun.color} stopOpacity={0} />
                  </linearGradient>
                )}
              </defs>
              <circle cx={sunAt.x} cy={sunAt.y} r={isNight ? 210 : 380} fill={`url(#sun${shot.index})`} />
              {!isNight &&
                [0, 1, 2, 3, 4, 5, 6].map((k) => {
                  const a = k * 51.4 + clock * 5 + hashStr(location.name) * 90;
                  const len = 540 + 170 * Math.sin(clock * 0.9 + k * 2.1);
                  return (
                    <polygon
                      key={k}
                      points={`0,-5 ${len},-24 ${len},24 0,5`}
                      fill={`url(#ray${shot.index})`}
                      transform={`translate(${sunAt.x} ${sunAt.y}) rotate(${a})`}
                    />
                  );
                })}
            </svg>
          </AbsoluteFill>
        )}
        {items.length > 0 && (
          <AbsoluteFill style={{ filter: solo }}>
            <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} style={{ overflow: "visible" }}>
              {items.map((it) => it.node)}
            </svg>
          </AbsoluteFill>
        )}
        {location.parts.some((p) => p.near) && !matte && !mask && (
          <AbsoluteFill>
            <ThreeCanvas width={cw} height={ch} {...CANVAS}>
              <Location3D location={location} objects={objects} view={view} time={clock} shotTime={t} worldFx={shot.worldFx} qa={qa} layer="near" light={activeLight} postInk={false} />
            </ThreeCanvas>
          </AbsoluteFill>
        )}
        {(glows.length > 0 || bloom.length > 0) && !matte && (
          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch}>
              {[...bloom, ...glows].map((l, i) => (
                <LightShape key={i} l={l} t={t + hashStr(shot.say)} />
              ))}
            </svg>
          </AbsoluteFill>
        )}
        {shot.tint && !mask && <AbsoluteFill style={{ backgroundColor: shot.tint, opacity: 0.22, mixBlendMode: "soft-light" }} />}
        {!lightsOnly && !matte && (() => {
          const CALM_POSES = new Set(["stand", "think", "talk", "read", "inspect", "point", "pointBook", "pointUp", "pointDown", "nod", "shakeHead", "smile", "shrug", "sit", "type", "phoneLook", "laugh", "laughBelly"]);
          const ACTION_FX = new Set(["explosion", "lightning", "shake", "rage", "cracks", "shockwave"]);
          const isCalmShot =
            shot.actors.every((a) => CALM_POSES.has(a.pose ?? "stand") && !a.moveTo) &&
            !shot.fx.some((f) => ACTION_FX.has(f)) &&
            !shot.events?.some((e) => ["throw", "push", "kick", "fall", "drop", "knock"].includes(e.action));
          const dropFx = (f: string) =>
            (f === "godrays" && (scenery.indoor || isNight)) || (f === "speedlines" && isCalmShot);
          const filteredShot = {
            ...shot,
            fx: shot.fx.filter((f) => !dropFx(f)),
            beatsResolved: shot.beatsResolved.map((b) => (b.fx && dropFx(b.fx) ? { ...b, fx: undefined } : b)),
          };
          return (
            <Fx
              shot={filteredShot}
              frame={frame}
              fps={fps}
              focus={focus}
              head={head}
              zoom={charScale / 1.25}
              format={format}
            />
          );
        })()}
        {!mask && shot.letterbox && <Letterbox frame={frame} format={format} />}
      </AbsoluteFill>
      {hasInsert && (
        <AbsoluteFill style={{ filter: solo }}>
          <InsertGraphic insert={shot.insert!} frame={frame} fps={fps} format={format} />
        </AbsoluteFill>
      )}
      {!mask && <WhatIfHud shot={shot} frame={frame} fps={fps} format={format} calloutAnchor={calloutAnchor} thoughtAnchor={thoughtAnchor} cleanMode={cleanMode} />}
    </AbsoluteFill>
  );
};
