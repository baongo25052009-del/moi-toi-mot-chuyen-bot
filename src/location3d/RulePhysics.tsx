// Physical rule-shift engine & diegetic brass-coral Rule-Seam signature motif for "Thế Giới Lệch Một Luật".
// Loose props react FIRST (slide/tip/lift/bounce/freeze), then unanchored actors lose balance & grab anchors.
import React, { useMemo } from "react";
import * as THREE from "three";
import type { Actor, Character, PropSpec, ResolvedShot, WorldRule } from "../schema";
import { clamp, easeOut, easeOutBack, hashStr, rand } from "../theme";
import { NOINK } from "./ink";
import type { V3 } from "./stage";

export type PropRuleDelta = {
  dx: number;      // stage-x offset
  dy: number;      // drawing-px upward lift
  dz: number;      // stage-z offset
  tiltX: number;   // degrees
  tiltZ: number;   // degrees
  scaleY: number;  // squash/stretch multiplier
};

export type ActorRuleDelta = {
  dx: number;         // stage-x displacement
  dy: number;         // drawing-px upward lift
  rotateDeg: number;  // body tilt / roll degrees
  squashY: number;    // vertical squash-and-stretch factor
  flailWeight: number;// 0..1 off-balance arm reaction
};

export type EvaluatedWorldRule = {
  rule: WorldRule | null;
  triggerSec: number;
  active: boolean;
  age: number;
  onset: number;      // 0..1 smooth rule onset
  seamPulse: number;  // 0..1 expanding brass-coral Rule-Seam ring phase
  camRollDeg: number; // subtle motivated camera roll (max ±5 deg)
  propDelta: (prop: PropSpec, index: number) => PropRuleDelta;
  actorDelta: (actor: Actor, ch: Character | undefined, index: number, pose: string) => ActorRuleDelta;
};

const ZERO_PROP: PropRuleDelta = { dx: 0, dy: 0, dz: 0, tiltX: 0, tiltZ: 0, scaleY: 1 };
const ZERO_ACTOR: ActorRuleDelta = { dx: 0, dy: 0, rotateDeg: 0, squashY: 1, flailWeight: 0 };

const ANCHOR_POSES = new Set(["holdHandle", "barricade", "sit", "sitLow", "lie"]);

export function resolveRuleTriggerSec(shot: ResolvedShot, rule: WorldRule, fps: number): number {
  if (typeof rule.triggerAt === "number") return rule.triggerAt;
  const needle = rule.triggerAt.toLowerCase().trim();
  const shotStartSec = shot.from / fps;
  const hit = shot.words.find((w) => w.text.toLowerCase().includes(needle));
  return hit ? Math.max(0, hit.start - shotStartSec) : 0.35;
}

export function evaluateWorldRule(shot: ResolvedShot, t: number, fps: number): EvaluatedWorldRule {
  const rule = shot.worldRule ?? null;
  if (!rule) {
    return {
      rule: null,
      triggerSec: 0,
      active: false,
      age: 0,
      onset: 0,
      seamPulse: 0,
      camRollDeg: 0,
      propDelta: () => ZERO_PROP,
      actorDelta: () => ZERO_ACTOR,
    };
  }
  const triggerSec = resolveRuleTriggerSec(shot, rule, fps);
  const age = Math.max(0, t - triggerSec);
  const active = t >= triggerSec;
  const intensity = rule.intensity ?? 1;
  const onset = active ? easeOut(clamp(age / 0.42)) : 0;
  const seamPulse = active && age < 0.65 ? age / 0.65 : 0;
  const angleDeg = rule.angleDeg ?? (rule.kind === "gravity_tilt" ? 30 : 0);
  const tiltSign = angleDeg >= 0 ? 1 : -1;
  const camRollDeg = rule.kind === "gravity_tilt"
    ? -tiltSign * Math.min(4.2, Math.abs(angleDeg) * 0.12) * onset * intensity
    : 0;

  const propDelta = (prop: PropSpec, index: number): PropRuleDelta => {
    if (!active || prop.anchored) return ZERO_PROP;
    // Props move FIRST (staggered 0.00..0.14s by index so light clutter reacts before actors)
    const delay = (index % 4) * 0.045;
    const dt = Math.max(0, age - delay);
    if (dt <= 0) return ZERO_PROP;
    const s = hashStr(prop.id ?? `${prop.type}_${index}`);

    if (rule.kind === "gravity_tilt") {
      const accel = Math.sin((angleDeg * Math.PI) / 180) * 0.46 * intensity;
      const slide = clamp(0.5 * accel * dt * dt * 1.9, -0.30, 0.30);
      const tip = easeOutBack(clamp(dt / 0.32)) * -angleDeg * (0.95 + s * 0.45);
      const bounceLift = dt > 0.25 && dt < 0.52 ? Math.sin(((dt - 0.25) / 0.27) * Math.PI) * 16 * intensity : 0;
      return { dx: slide, dy: bounceLift, dz: 0, tiltX: (s - 0.5) * 14 * onset, tiltZ: tip, scaleY: 1 };
    }
    if (rule.kind === "gravity_up") {
      const lift = easeOut(clamp(dt / 1.6)) * (180 + s * 95) * intensity + Math.sin(dt * 2.1 + s * 6) * 12;
      return {
        dx: Math.sin(dt * 1.2 + s * 5) * 0.03,
        dy: lift,
        dz: 0,
        tiltX: Math.sin(dt * 1.5 + s * 4) * 20 * intensity,
        tiltZ: (s > 0.5 ? 1 : -1) * easeOut(clamp(dt / 0.9)) * 26 + Math.cos(dt * 1.7 + s) * 9,
        scaleY: 1,
      };
    }
    if (rule.kind === "zero_friction") {
      // Heavy support tables/desks stay planted while tabletop mugs/jars glide visibly across them
      if (["table", "desk", "coffee_table", "bench", "sofa", "bookshelf", "fountain", "safe_vault_3d"].includes(prop.type)) {
        return ZERO_PROP;
      }
      // Smooth continuous one-way ice-glide slide (not erratic metronome shaking!)
      const dir = s > 0.5 ? 1 : -1;
      const glide = easeOut(clamp(dt / 1.35)) * 0.19 * dir * intensity;
      return { dx: glide, dy: 0, dz: 0, tiltX: 0, tiltZ: -dir * Math.exp(-dt * 1.6) * 8 * onset, scaleY: 1 };
    }
    if (rule.kind === "time_freeze") {
      const hang = easeOut(clamp(dt / 0.25));
      return { dx: 0, dy: (65 + s * 60) * hang * intensity, dz: 0, tiltX: 14 * hang, tiltZ: (s > 0.5 ? 24 : -24) * hang, scaleY: 1 };
    }
    if (rule.kind === "bounce_world") {
      const cyc = (dt * 2.4 + s) % 1;
      const arc = Math.sin(cyc * Math.PI);
      const squash = cyc < 0.14 || cyc > 0.86 ? 0.82 : 1 + arc * 0.12;
      return { dx: 0, dy: arc * 105 * intensity, dz: 0, tiltX: 0, tiltZ: Math.sin(dt * 3.2 + s * 5) * 9, scaleY: squash };
    }
    if (rule.kind === "heavy_light") {
      const isLight = index % 2 === 0;
      if (isLight) {
        return { dx: Math.sin(dt * 1.8 + s * 4) * 0.04, dy: easeOut(clamp(dt / 1.1)) * 155 * intensity, dz: 0, tiltX: 10, tiltZ: Math.sin(dt * 2.1) * 16, scaleY: 1.05 };
      }
      return { dx: 0, dy: 0, dz: 0, tiltX: 0, tiltZ: 0, scaleY: 1 - 0.16 * easeOut(clamp(dt / 0.25)) * intensity };
    }
    if (rule.kind === "magnet_pull") {
      const ox = rule.originX ?? 0.5;
      const pull = (ox - prop.x) * easeOut(clamp(dt / 0.65)) * 0.68 * intensity;
      return { dx: pull, dy: Math.sin(clamp(dt / 0.65) * Math.PI) * 26, dz: 0, tiltX: 0, tiltZ: (pull > 0 ? -14 : 14) * onset, scaleY: 1 };
    }
    return ZERO_PROP;
  };

  const actorDelta = (actor: Actor, ch: Character | undefined, index: number, pose: string): ActorRuleDelta => {
    if (!active) return ZERO_ACTOR;
    // Actors react SECOND (0.16..0.26s AFTER loose props start moving!)
    const isCreature = ch?.species === "creature";
    const isAnchored = actor.gravityMode === "anchored" || ANCHOR_POSES.has(pose);
    const delay = isCreature ? 0.22 : 0.16 + (index % 3) * 0.04;
    const dt = Math.max(0, age - delay);
    if (dt <= 0) return ZERO_ACTOR;
    const p = easeOut(clamp(dt / 0.45));
    // Realistic human balance recovery: initial impulse peaks around 0.3..0.6s, then damps smoothly instead of endless flailing
    const recoverDamp = dt > 0.65 ? Math.max(0.18, Math.exp(-(dt - 0.65) * 1.4)) : 1;

    if (rule.kind === "gravity_tilt") {
      const pull = Math.sin((angleDeg * Math.PI) / 180) * intensity;
      if (isCreature) {
        const slide = clamp(pull * easeOut(clamp(dt / 0.85)) * 0.22, -0.24, 0.24);
        return { dx: slide, dy: 0, rotateDeg: -tiltSign * p * 14, squashY: 0.94, flailWeight: 0 };
      }
      if (isAnchored) {
        return { dx: pull * 0.025 * p, dy: 0, rotateDeg: -angleDeg * 0.42 * p, squashY: 1.02, flailWeight: 0.22 * p * recoverDamp };
      }
      const stumble = clamp(pull * easeOut(clamp(dt / 0.7)) * 0.15, -0.18, 0.18);
      return {
        dx: stumble,
        dy: Math.sin(clamp(dt / 0.4) * Math.PI) * 10,
        rotateDeg: -angleDeg * 0.52 * p + Math.sin(dt * 7) * 2.2 * p * recoverDamp,
        squashY: 1 + Math.sin(clamp(dt / 0.35) * Math.PI) * 0.06,
        flailWeight: clamp(p * 0.85 * recoverDamp),
      };
    }
    if (rule.kind === "gravity_up") {
      if (isAnchored) return { dx: 0, dy: 10 * p, rotateDeg: Math.sin(dt * 3.2) * 4 * p, squashY: 1.04, flailWeight: 0.25 * p * recoverDamp };
      return {
        dx: Math.sin(dt * 1.4 + index) * 0.025,
        dy: easeOut(clamp(dt / 1.2)) * (isCreature ? 95 : 82) * intensity + Math.sin(dt * 2.0 + index) * 10,
        rotateDeg: Math.sin(dt * 1.6 + index) * 9 * p,
        squashY: 1.03,
        flailWeight: 0.35 * p * recoverDamp,
      };
    }
    if (rule.kind === "zero_friction") {
      if (isAnchored) return ZERO_ACTOR;
      // Controlled ice-skating glide within safe 9:16 screen margin (never throws actors off-screen or windmills arms nonstop!)
      const dir = index % 2 === 0 ? 1 : -1;
      const slip = easeOut(clamp(dt / 1.1)) * 0.048 * dir * intensity;
      const lean = -dir * 6.5 * p * Math.exp(-Math.max(0, dt - 0.4) * 1.2);
      const briefBalance = 0.36 * p * Math.exp(-Math.max(0, dt - 0.35) * 1.9);
      return { dx: slip, dy: 0, rotateDeg: lean, squashY: 0.98, flailWeight: briefBalance };
    }
    if (rule.kind === "bounce_world") {
      const cyc = (dt * 2.0 + index * 0.3) % 1;
      const arc = Math.sin(cyc * Math.PI);
      return { dx: 0, dy: arc * 72 * intensity, rotateDeg: 0, squashY: cyc < 0.14 || cyc > 0.86 ? 0.88 : 1 + arc * 0.08, flailWeight: 0.22 * arc };
    }
    return ZERO_ACTOR;
  };

  return { rule, triggerSec, active, age, onset, seamPulse, camRollDeg, propDelta, actorDelta };
}

// ------------------------------------------------ Subtle Diegetic Physics Ripple (brief 0.65s shimmer — zero gaudy floor target rings!)
const RING_GEO = new THREE.RingGeometry(0.95, 1.0, 48);
const INNER_RING_GEO = new THREE.RingGeometry(0.68, 0.70, 40);
const MOTE_GEO = new THREE.SphereGeometry(0.020, 8, 6);

export const RuleSeamFX: React.FC<{
  evalRule: EvaluatedWorldRule;
  origin: V3;
  t: number;
}> = ({ evalRule, origin }) => {
  const { rule, active, age, seamPulse } = evalRule;
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#f6d488", transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }),
    [],
  );
  const coralMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    [],
  );
  const moteMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#fff1c6", transparent: true, opacity: 0.45, depthWrite: false }),
    [],
  );

  if (!rule || !active) return null;

  const angleRad = ((rule.angleDeg ?? 28) * Math.PI) / 180;
  const dirX = rule.kind === "gravity_tilt" ? Math.sin(angleRad) : rule.kind === "zero_friction" ? 0.7 : 0;
  const dirY = rule.kind === "gravity_up" ? 1.0 : rule.kind === "gravity_tilt" ? 0.24 : 0.4;

  const expand = seamPulse > 0 ? 0.28 + easeOut(seamPulse) * 1.95 : 0;
  const ringOpacity = seamPulse > 0 ? Math.sin(seamPulse * Math.PI) * 0.26 : 0;
  ringMat.opacity = ringOpacity;
  coralMat.opacity = ringOpacity * 0.6;
  moteMat.opacity = clamp(0.45 - age * 0.14, 0.12, 0.45);

  const motes = Array.from({ length: 6 }, (_, i) => {
    const s = rand(i * 19 + 7);
    const phase = (age * (0.48 + s * 0.28) + s) % 1;
    const bx = (rand(i * 31 + 3) - 0.5) * 3.0;
    const by = 0.25 + rand(i * 47 + 5) * 1.3;
    const bz = (rand(i * 61 + 11) - 0.5) * 1.6;
    const travel = phase * 1.15;
    const sc = Math.sin(phase * Math.PI) * (0.55 + s * 0.55);
    return { pos: [origin[0] + bx + dirX * travel, origin[1] + by + dirY * travel, origin[2] + bz] as V3, sc };
  });

  return (
    <group>
      {seamPulse > 0 && ringOpacity > 0.015 && (
        <group position={[origin[0], origin[1] + 0.02, origin[2]]} rotation={[-Math.PI / 2, 0, age * 0.8]}>
          <mesh geometry={RING_GEO} material={ringMat} scale={[expand, expand, 1]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
          <mesh geometry={INNER_RING_GEO} material={coralMat} scale={[expand * 0.88, expand * 0.88, 1]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
        </group>
      )}
      {motes.map((m, i) => (
        <mesh
          key={i}
          geometry={MOTE_GEO}
          material={moteMat}
          position={m.pos}
          scale={[m.sc, m.sc, m.sc]}
          ref={(o) => { if (o) o.layers.set(NOINK); }}
        />
      ))}
    </group>
  );
};
