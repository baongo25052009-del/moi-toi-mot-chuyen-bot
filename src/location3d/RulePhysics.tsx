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
  const seamPulse = active && age < 1.05 ? age / 1.05 : 0;
  const angleDeg = rule.angleDeg ?? (rule.kind === "gravity_tilt" ? 30 : 0);
  const tiltSign = angleDeg >= 0 ? 1 : -1;
  const camRollDeg = rule.kind === "gravity_tilt"
    ? -tiltSign * Math.min(4.8, Math.abs(angleDeg) * 0.14) * onset * intensity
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
      const slide = clamp(0.5 * accel * dt * dt * 1.9, -0.34, 0.34);
      const tip = easeOutBack(clamp(dt / 0.32)) * -angleDeg * (0.95 + s * 0.45);
      const bounceLift = dt > 0.25 && dt < 0.52 ? Math.sin(((dt - 0.25) / 0.27) * Math.PI) * 18 * intensity : 0;
      return { dx: slide, dy: bounceLift, dz: 0, tiltX: (s - 0.5) * 14 * onset, tiltZ: tip, scaleY: 1 };
    }
    if (rule.kind === "gravity_up") {
      const lift = easeOut(clamp(dt / 1.6)) * (190 + s * 110) * intensity + Math.sin(dt * 2.6 + s * 6) * 16;
      return {
        dx: Math.sin(dt * 1.4 + s * 5) * 0.04,
        dy: lift,
        dz: 0,
        tiltX: Math.sin(dt * 1.9 + s * 4) * 26 * intensity,
        tiltZ: (s > 0.5 ? 1 : -1) * easeOut(clamp(dt / 0.8)) * 34 + Math.cos(dt * 2.1 + s) * 12,
        scaleY: 1,
      };
    }
    if (rule.kind === "zero_friction") {
      const dir = s > 0.5 ? 1 : -1;
      const glide = Math.sin(Math.min(Math.PI * 1.25, dt * 2.2)) * 0.24 * dir * intensity;
      return { dx: glide, dy: 0, dz: 0, tiltX: 0, tiltZ: -dir * Math.cos(dt * 2.2) * 12 * onset, scaleY: 1 };
    }
    if (rule.kind === "time_freeze") {
      const hang = easeOut(clamp(dt / 0.25));
      return { dx: 0, dy: (65 + s * 60) * hang * intensity, dz: 0, tiltX: 14 * hang, tiltZ: (s > 0.5 ? 24 : -24) * hang, scaleY: 1 };
    }
    if (rule.kind === "bounce_world") {
      const cyc = (dt * 2.6 + s) % 1;
      const arc = Math.sin(cyc * Math.PI);
      const squash = cyc < 0.14 || cyc > 0.86 ? 0.78 : 1 + arc * 0.14;
      return { dx: 0, dy: arc * 120 * intensity, dz: 0, tiltX: 0, tiltZ: Math.sin(dt * 4 + s * 5) * 12, scaleY: squash };
    }
    if (rule.kind === "heavy_light") {
      const isLight = index % 2 === 0;
      if (isLight) {
        return { dx: Math.sin(dt * 2 + s * 4) * 0.05, dy: easeOut(clamp(dt / 1.1)) * 165 * intensity, dz: 0, tiltX: 12, tiltZ: Math.sin(dt * 2.5) * 22, scaleY: 1.06 };
      }
      return { dx: 0, dy: 0, dz: 0, tiltX: 0, tiltZ: 0, scaleY: 1 - 0.18 * easeOut(clamp(dt / 0.25)) * intensity };
    }
    if (rule.kind === "magnet_pull") {
      const ox = rule.originX ?? 0.5;
      const pull = (ox - prop.x) * easeOut(clamp(dt / 0.65)) * 0.72 * intensity;
      return { dx: pull, dy: Math.sin(clamp(dt / 0.65) * Math.PI) * 32, dz: 0, tiltX: 0, tiltZ: (pull > 0 ? -18 : 18) * onset, scaleY: 1 };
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

    if (rule.kind === "gravity_tilt") {
      const pull = Math.sin((angleDeg * Math.PI) / 180) * intensity;
      if (isCreature) {
        // Plump creature tucks & calmly slides/rolls along the new gravity vector!
        const slide = clamp(pull * easeOut(clamp(dt / 0.85)) * 0.26, -0.28, 0.28);
        return { dx: slide, dy: 0, rotateDeg: -tiltSign * p * 18, squashY: 0.92, flailWeight: 0 };
      }
      if (isAnchored) {
        // Clinging to table/doorframe: resists sliding while visibly pulled sideways!
        return { dx: pull * 0.03 * p, dy: 0, rotateDeg: -angleDeg * 0.55 * p, squashY: 1.03, flailWeight: 0.35 * p };
      }
      const stumble = clamp(pull * easeOut(clamp(dt / 0.7)) * 0.18, -0.22, 0.22);
      return {
        dx: stumble,
        dy: Math.sin(clamp(dt / 0.4) * Math.PI) * 14,
        rotateDeg: -angleDeg * 0.68 * p + Math.sin(dt * 11) * 4 * p,
        squashY: 1 + Math.sin(clamp(dt / 0.35) * Math.PI) * 0.08,
        flailWeight: clamp(p * 1.1),
      };
    }
    if (rule.kind === "gravity_up") {
      if (isAnchored) return { dx: 0, dy: 12 * p, rotateDeg: Math.sin(dt * 5) * 6 * p, squashY: 1.06, flailWeight: 0.5 * p };
      return {
        dx: Math.sin(dt * 1.8 + index) * 0.03,
        dy: easeOut(clamp(dt / 1.2)) * (isCreature ? 110 : 95) * intensity + Math.sin(dt * 2.4 + index) * 14,
        rotateDeg: Math.sin(dt * 2.2 + index) * 14 * p,
        squashY: 1.05,
        flailWeight: 0.85 * p,
      };
    }
    if (rule.kind === "zero_friction") {
      if (isAnchored) return ZERO_ACTOR;
      const slip = Math.sin(dt * 3.2 + index) * 0.09 * intensity * p;
      return { dx: slip, dy: 0, rotateDeg: -Math.cos(dt * 3.2 + index) * 16 * p, squashY: 0.96, flailWeight: 0.75 * p };
    }
    if (rule.kind === "bounce_world") {
      const cyc = (dt * 2.2 + index * 0.3) % 1;
      const arc = Math.sin(cyc * Math.PI);
      return { dx: 0, dy: arc * 85 * intensity, rotateDeg: 0, squashY: cyc < 0.14 || cyc > 0.86 ? 0.84 : 1 + arc * 0.10, flailWeight: 0.3 * arc };
    }
    return ZERO_ACTOR;
  };

  return { rule, triggerSec, active, age, onset, seamPulse, camRollDeg, propDelta, actorDelta };
}

// ------------------------------------------------ Diegetic Brand Motif: Brass-Coral Rule-Seam Compass Ring + Drift Motes
const RING_GEO = new THREE.RingGeometry(0.92, 1.0, 48);
const INNER_RING_GEO = new THREE.RingGeometry(0.62, 0.655, 40);
const TICK_GEO = new THREE.PlaneGeometry(0.055, 0.22);
const MOTE_GEO = new THREE.SphereGeometry(0.026, 8, 6);

export const RuleSeamFX: React.FC<{
  evalRule: EvaluatedWorldRule;
  origin: V3;
  t: number;
}> = ({ evalRule, origin, t }) => {
  const { rule, active, age, seamPulse } = evalRule;
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#f3b94b", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    [],
  );
  const coralMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ef6c57", transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    [],
  );
  const moteMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffdfa0", transparent: true, opacity: 0.82, depthWrite: false }),
    [],
  );

  if (!rule || !active) return null;

  const angleRad = ((rule.angleDeg ?? 28) * Math.PI) / 180;
  const dirX = rule.kind === "gravity_tilt" ? Math.sin(angleRad) : rule.kind === "zero_friction" ? 0.8 : 0;
  const dirY = rule.kind === "gravity_up" ? 1.0 : rule.kind === "gravity_tilt" ? 0.28 : 0.45;

  const expand = seamPulse > 0 ? 0.25 + easeOut(seamPulse) * 2.55 : 0;
  const ringOpacity = seamPulse > 0 ? Math.sin(seamPulse * Math.PI) * 0.85 : 0;
  ringMat.opacity = ringOpacity;
  coralMat.opacity = ringOpacity * 0.78;
  moteMat.opacity = clamp(0.75 - age * 0.14, 0.28, 0.78);

  const motes = Array.from({ length: 10 }, (_, i) => {
    const s = rand(i * 19 + 7);
    const phase = (age * (0.55 + s * 0.35) + s) % 1;
    const bx = (rand(i * 31 + 3) - 0.5) * 3.4;
    const by = 0.2 + rand(i * 47 + 5) * 1.4;
    const bz = (rand(i * 61 + 11) - 0.5) * 1.8;
    const travel = phase * 1.45;
    const sc = Math.sin(phase * Math.PI) * (0.65 + s * 0.7);
    return { pos: [origin[0] + bx + dirX * travel, origin[1] + by + dirY * travel, origin[2] + bz] as V3, sc };
  });

  return (
    <group>
      {seamPulse > 0 && ringOpacity > 0.02 && (
        <group position={[origin[0], origin[1] + 0.03, origin[2]]} rotation={[-Math.PI / 2, 0, age * 1.2]}>
          <mesh geometry={RING_GEO} material={ringMat} scale={[expand, expand, 1]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
          <mesh geometry={INNER_RING_GEO} material={coralMat} scale={[expand * 0.88, expand * 0.88, 1]} ref={(m) => { if (m) m.layers.set(NOINK); }} />
          {[0, 1, 2, 3].map((k) => {
            const a = (k * Math.PI) / 2;
            return (
              <mesh
                key={k}
                geometry={TICK_GEO}
                material={ringMat}
                position={[Math.cos(a) * expand, Math.sin(a) * expand, 0.002]}
                rotation={[0, 0, a - Math.PI / 2]}
                ref={(m) => { if (m) m.layers.set(NOINK); }}
              />
            );
          })}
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
