import * as THREE from "three";
import type { Part } from "./schema";

const smooth = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };

export type AnimOffset = {
  dx: number;
  dy: number;
  dz: number;
  dxDeg: number;
  dyDeg: number;
  dzDeg: number;
  sMul: number;
};

const ZERO: AnimOffset = { dx: 0, dy: 0, dz: 0, dxDeg: 0, dyDeg: 0, dzDeg: 0, sMul: 1 };

/** Pure voice-clock animation. Slides/rotations hold their final state (or wrap smoothly if loop:true);
 * continuous spins/bobs/sways animate organically without accumulating state across seeks. */
export const animOffset = (p: Pick<Part, "anim">, time: number): AnimOffset => {
  if (!Number.isFinite(time)) throw new Error("part clock must be finite");
  const a = p.anim;
  if (!a) return ZERO;
  if (![a.t0, a.t1, a.dx ?? 0, a.dy ?? 0, a.dz ?? 0, a.deg ?? 0, a.amp ?? 20, a.freq ?? 2].every(Number.isFinite) || a.t0 < 0 || a.t1 <= a.t0) {
    throw new Error("invalid part animation interval or value");
  }
  const span = a.t1 - a.t0;
  const rawU = (time - a.t0) / span;
  const u = a.loop ? ((rawU % 1) + 1) % 1 : smooth(rawU);

  if (a.kind === "slideX") return { ...ZERO, dx: (a.dx ?? 0) * u };
  if (a.kind === "slideY") return { ...ZERO, dy: (a.dy ?? 0) * u };
  if (a.kind === "slideZ") return { ...ZERO, dz: (a.dz ?? 0) * u };
  if (a.kind === "rotZ") return { ...ZERO, dzDeg: (a.deg ?? 0) * u };
  if (a.kind === "spinY") {
    const rate = a.deg ?? 90; // degrees per second when looping, or total deg across [t0,t1]
    return { ...ZERO, dyDeg: a.loop ? rate * Math.max(0, time - a.t0) : rate * u };
  }
  if (a.kind === "spinX") {
    const rate = a.deg ?? 120;
    return { ...ZERO, dxDeg: a.loop ? rate * Math.max(0, time - a.t0) : rate * u };
  }
  if (a.kind === "bobY") {
    const freq = a.freq ?? 0.55;
    const amp = a.amp ?? 0.14;
    const env = a.loop ? 1 : (time >= a.t0 && time <= a.t1 ? 1 : 0);
    return { ...ZERO, dy: Math.sin(2 * Math.PI * freq * Math.max(0, time - a.t0)) * amp * env };
  }
  if (a.kind === "pulse") {
    const freq = a.freq ?? 1.2;
    const amp = a.amp ?? 0.08;
    const env = a.loop ? 1 : (time >= a.t0 && time <= a.t1 ? 1 : 0);
    return { ...ZERO, sMul: 1 + Math.sin(2 * Math.PI * freq * Math.max(0, time - a.t0)) * amp * env };
  }
  if (a.kind === "swayX") {
    const freq = a.freq ?? 0.7;
    const amp = a.amp ?? 6;
    const env = a.loop ? 1 : (time >= a.t0 && time <= a.t1 ? 1 : 0);
    return { ...ZERO, dxDeg: Math.sin(2 * Math.PI * freq * Math.max(0, time - a.t0)) * amp * env };
  }
  // Original "waveZ" exact behavior (for 100% unit test parity)
  if (time < a.t0 || time > a.t1) return ZERO;
  const env = smooth((time - a.t0) / span / 0.25) * smooth((a.t1 - time) / span / 0.25);
  return { ...ZERO, dzDeg: (a.amp ?? 20) * Math.sin(2 * Math.PI * (a.freq ?? 2) * (time - a.t0)) * env };
};

/** The exact transform used by both the location renderer and action probes. */
export const partMatrix = (p: Part, copy: number, time: number): THREE.Matrix4 => {
  const turn = typeof p.turn === "number" ? [0, p.turn, 0] : p.turn;
  const sc = typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
  const step = p.repeat?.step ?? [0, 0, 0], spin = p.repeat?.turn ?? 0;
  const an = animOffset(p, time), rad = (d: number) => (d * Math.PI) / 180;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.at[0] + step[0] * copy + an.dx, p.at[1] + step[1] * copy + an.dy, p.at[2] + step[2] * copy + an.dz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(turn[0] + an.dxDeg), rad(turn[1] + spin * copy + an.dyDeg), rad(turn[2] + an.dzDeg))),
    new THREE.Vector3(sc[0] * an.sMul, sc[1] * an.sMul, sc[2] * an.sMul),
  );
};
