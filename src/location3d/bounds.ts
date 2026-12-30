// What a location is made of, as far as a camera cares: solid things it must not fly through or hide behind,
// things that give off light, and how high the ground is. No rendering here, so it also runs in the checks.
import * as THREE from "three";
import type { LocationData, Objects, Part } from "./schema";
import { heightOnFacet, scatterPlacements } from "./layout";

export type V3 = [number, number, number];
type Solid = { inv: THREE.Matrix4; min: THREE.Vector3; max: THREE.Vector3; holes?: [number, number, number, number][]; centre: THREE.Vector3; radius: number };
export type Emitter = { at: V3; size: number; color: string; kind: "lamp" | "window" };
/**
 * Something with lettering on it that the viewer must be able to read: a 3D sign (its four corners, and the way it faces),
 * or a flat labelled drawing that always faces the camera (`flat`: where it stands, and its box in drawing units).
 */
export type Sign = {
  text: string;
  corners?: [V3, V3, V3, V3]; centre: V3; normal?: V3;
  flat?: { box: [number, number, number, number]; scale: number };
};
type Field = { area: [number, number, number, number]; keepOut: number; height: number };

export type Scenery = {
  name: string;
  emitters: Emitter[];
  /** Unit vector towards the sun. */
  sun: V3;
  /** True when there is a roof over the stage. */
  indoor: boolean;
  ground: (x: number, z: number) => number;
  /** Lowest height a camera may be at here: above the ground, and above any crop it stands in. */
  floorFor: (x: number, z: number) => number;
  /** How far along a to b the first solid is (0 to 1), or 1 when the way is clear. */
  reach: (a: V3, b: V3) => number;
  /** True when nothing solid and no hill is between `from` and the sun. */
  seesSun: (from: V3) => boolean;
  /** Every 3D sign with lettering that is built into the location. */
  signs: Sign[];
  /** Tall thin things (poles, lamp posts, trunks). A sight line passes beside them, but in the picture they can stand right across a face. */
  posts: { foot: V3; top: V3; r: number }[];
  /** Which flat slab of the place (a road, a path, a track, a rug) lies under a point of the ground: its number, or -1 for open ground. */
  surface: (x: number, z: number) => number;
};

/** The 3D signs inside one library object placed in the world (a road sign set down as a story prop, say). */
export const signsOfObject = (objects: Objects, name: string, at: V3, turnDeg: number, scale: number): Sign[] => {
  const out: Sign[] = [], o = objects[name];
  if (!o) return out;
  const visit = (parts: Part[], parent: THREE.Matrix4) => {
    for (const p of parts) {
      const count = p.repeat?.count ?? 1, step = p.repeat?.step ?? [0, 0, 0], spin = p.repeat?.turn ?? 0;
      const turn = typeof p.turn === "number" ? [0, p.turn, 0] : p.turn, sc = typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
      for (let i = 0; i < count; i++) {
        const m = parent.clone().multiply(new THREE.Matrix4().compose(
          new THREE.Vector3(p.at[0] + step[0] * i, p.at[1] + step[1] * i, p.at[2] + step[2] * i),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(turn[0]), rad(turn[1] + spin * i), rad(turn[2]))),
          new THREE.Vector3(sc[0], sc[1], sc[2]),
        ));
        if (p.use) { const inner = objects[p.use]; if (inner) visit(inner.parts, m); continue; }
        const s = signOf(p, m);
        if (s) out.push(s);
      }
    }
  };
  visit(o.parts, new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rad(turnDeg), 0)), new THREE.Vector3(scale, scale, scale)));
  return out;
};

const SIZES = new Map<string, { half: number; top: number }>();
/** How far a library object reaches sideways from the spot it stands on, and how high, in metres at scale 1. */
export const objectSize = (objects: Objects, name: string): { half: number; top: number } => {
  const hit = SIZES.get(name);
  if (hit) return hit;
  let half = 0, top = 0;
  const corner = new THREE.Vector3();
  const visit = (parts: Part[], parent: THREE.Matrix4, depth: number) => {
    for (const p of parts) {
      const count = p.repeat?.count ?? 1, step = p.repeat?.step ?? [0, 0, 0], spin = p.repeat?.turn ?? 0;
      const turn = typeof p.turn === "number" ? [0, p.turn, 0] : p.turn, sc = typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
      for (let i = 0; i < count; i++) {
        const m = parent.clone().multiply(new THREE.Matrix4().compose(
          new THREE.Vector3(p.at[0] + step[0] * i, p.at[1] + step[1] * i, p.at[2] + step[2] * i),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(turn[0]), rad(turn[1] + spin * i), rad(turn[2]))),
          new THREE.Vector3(sc[0], sc[1], sc[2]),
        ));
        if (p.use) { const inner = objects[p.use]; if (inner && depth < 6) visit(inner.parts, m, depth + 1); continue; }
        const e = extent(p);
        if (!e || p.opacity !== undefined) continue;
        for (let c = 0; c < 8; c++) {
          corner.set(c & 1 ? e[1].x : e[0].x, c & 2 ? e[1].y : e[0].y, c & 4 ? e[1].z : e[0].z).applyMatrix4(m);
          half = Math.max(half, Math.hypot(corner.x, corner.z)); top = Math.max(top, corner.y);
        }
      }
    }
  };
  if (objects[name]) visit(objects[name].parts, new THREE.Matrix4(), 0);
  const size = { half, top };
  SIZES.set(name, size);
  return size;
};

/** A part that is a lettered sign, as a rectangle in the world. */
const signOf = (p: Part, m: THREE.Matrix4): Sign | null => {
  if (!p.sign || !p.text || !p.text.trim()) return null;
  const [w, h] = p.sign, at = (x: number, y: number): V3 => { const v = new THREE.Vector3(x, y, 0).applyMatrix4(m); return [v.x, v.y, v.z]; };
  const n = new THREE.Vector3(0, 0, 1).transformDirection(m), c = at(0, h / 2);
  const corners: [V3, V3, V3, V3] = [at(-w / 2, 0), at(w / 2, 0), at(w / 2, h), at(-w / 2, h)];
  // a stencil on a crate or a label on a tin is decoration, not a sign: only a face of 60 cm or more is lettering to be read
  if (Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]) < SIGN_MIN) return null;
  return { text: p.text, corners, centre: c, normal: [n.x, n.y, n.z] };
};
/** The narrowest face that still counts as a sign, in metres. */
export const SIGN_MIN = 0.6;

const rad = (d: number) => (d * Math.PI) / 180;

/** The box a shape fills, in its own space. Thin things (wires, leaves, signs) and glass are left out: a camera may look past them. */
const extent = (p: Part): [THREE.Vector3, THREE.Vector3] | null => {
  const box = (w: number, h: number, d: number): [THREE.Vector3, THREE.Vector3] => [new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2)];
  if (p.box) return box(...p.box);
  if (p.cyl) { const [a, b, h] = p.cyl.length === 2 ? [p.cyl[0], p.cyl[0], p.cyl[1]] : p.cyl; const r = Math.max(a, b); return box(r * 2, h, r * 2); }
  if (p.cone) return box(p.cone[0] * 2, p.cone[1], p.cone[0] * 2);
  if (p.ball !== undefined) return box(p.ball * 2, p.ball * 2, p.ball * 2);
  if (p.rock !== undefined) return box(p.rock * 1.8, p.rock * 1.5, p.rock * 1.8);
  if (p.blob !== undefined) return box(p.blob * 1.8, p.blob * 1.8, p.blob * 1.8);
  if (p.roof) return box(...p.roof);
  if (p.wall) return box(...p.wall);
  if (p.profile) {
    const xs = p.profile.map((q) => q[0]), ys = p.profile.map((q) => q[1]), d = p.depth ?? 0.1;
    return [new THREE.Vector3(Math.min(...xs), Math.min(...ys), -d / 2), new THREE.Vector3(Math.max(...xs), Math.max(...ys), d / 2)];
  }
  if (p.gltf) return box(...(p.bounds ?? [2, 2, 2]));
  return null;
};

const CACHE = new Map<string, Scenery>();

export const sceneryOf = (location: LocationData, objects: Objects): Scenery => {
  const cacheKey = `${location.name}|${location.sun.dir.join(",")}`; // the same place under another sun is another scenery
  const hit = CACHE.get(cacheKey);
  if (hit) return hit;
  const solids: Solid[] = [], emitters: Emitter[] = [], fields: Field[] = [], signs: Sign[] = [], posts: Scenery["posts"] = [];
  const slabs: { inv: THREE.Matrix4; hx: number; hz: number; topY: number }[] = [];
  const corner = new THREE.Vector3();

  const add = (p: Part, m: THREE.Matrix4, color: string) => {
    const sign = signOf(p, m);
    if (sign) signs.push(sign);
    // a wide, flat box lying on the ground is a surface to stand on: a road, a path, a running track, a rug
    // v60 CRITICAL: Never treat ceilings, roofs, or elevated shelves (y >= stage + 0.95m) as floorFor() slabs!
    if (p.box && p.box[1] <= 0.55 && Math.max(p.box[0], p.box[2]) >= 1.5 && Math.min(p.box[0], p.box[2]) >= 0.8 && p.opacity === undefined && !p.glow) {
      const botPt = new THREE.Vector3(0, 0, 0).applyMatrix4(m);
      const topPt = new THREE.Vector3(0, p.box[1], 0).applyMatrix4(m);
      if (botPt.y <= location.stage[1] + 0.55 && topPt.y <= location.stage[1] + 0.95) {
        slabs.push({ inv: m.clone().invert(), hx: p.box[0] / 2, hz: p.box[2] / 2, topY: topPt.y });
      }
    }
    const e = extent(p);
    if (!e) return;
    const [min, max] = e, centre = min.clone().add(max).multiplyScalar(0.5).applyMatrix4(m);
    let radius = 0;
    for (let i = 0; i < 8; i++) { corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(m); radius = Math.max(radius, corner.distanceTo(centre)); }
    if (p.glow) { emitters.push({ at: [centre.x, centre.y, centre.z], size: radius, color, kind: "lamp" }); return; }
    if (p.opacity !== undefined || radius < 0.12) return;
    solids.push({ inv: m.clone().invert(), min, max, holes: p.wall ? p.holes : undefined, centre, radius });
    const wide = Math.max(max.x - min.x, max.z - min.z), tall = max.y - min.y;
    if (tall >= 1.8 && wide <= 0.8 && tall / wide >= 4) {
      const foot = new THREE.Vector3((min.x + max.x) / 2, min.y, (min.z + max.z) / 2).applyMatrix4(m), top = new THREE.Vector3((min.x + max.x) / 2, max.y, (min.z + max.z) / 2).applyMatrix4(m);
      if (Math.abs(top.y - foot.y) >= 1.6) posts.push({ foot: [foot.x, foot.y, foot.z], top: [top.x, top.y, top.z], r: wide / 2 });
    }
    // an opening in a wall lets the daylight in: a window is a light source too
    if (p.wall) for (const [cx, y0, w, h] of p.holes ?? []) { const c = corner.set(cx, y0 + h / 2, 0).applyMatrix4(m); emitters.push({ at: [c.x, c.y, c.z], size: Math.max(w, h) / 2, color: "#ffffff", kind: "window" }); }
  };
  const walk = (parts: Part[], parent: THREE.Matrix4, main: string | undefined, top = false) => {
    for (const p of parts) {
      // Round 4 (planner-aware occlusion): a part flagged `near` is drawn on its own layer in front of the cast so it can
      // cover a bean, and it is FIXED: it may not change where the camera stands. It is therefore left out of the scenery
      // the camera planner measures (sight lines, settle, posts, sun): the set-ups come out exactly as they would with the
      // prop absent, and the picture gains a foreground layer instead of a re-framed shot. Nested parts of an object are
      // drawn in the main layer as before, so only the top level is filtered (the near layer filters the same way).
      if (top && p.near) continue;
      const count = p.repeat?.count ?? 1, step = p.repeat?.step ?? [0, 0, 0], spin = p.repeat?.turn ?? 0;
      const turn = typeof p.turn === "number" ? [0, p.turn, 0] : p.turn, sc = typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
      for (let i = 0; i < count; i++) {
        const m = parent.clone().multiply(new THREE.Matrix4().compose(
          new THREE.Vector3(p.at[0] + step[0] * i, p.at[1] + step[1] * i, p.at[2] + step[2] * i),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(turn[0]), rad(turn[1] + spin * i), rad(turn[2]))),
          new THREE.Vector3(sc[0], sc[1], sc[2]),
        ));
        if (p.use) { const o = objects[p.use]; if (o) walk(o.parts, m, p.color && p.color !== "main" ? p.color : o.main); continue; }
        add(p, m, p.color === "main" ? main ?? "#cccccc" : p.color ?? "#cccccc");
      }
    }
  };
  walk(location.parts, new THREE.Matrix4(), undefined, true);

  // scattered objects: tall ones (trees) are solid, short ones (wheat, grass) only set how low a camera may go among them
  const heightOf = (name: string): number => {
    let top = 0;
    const probe = (parts: Part[], parent: THREE.Matrix4) => {
      for (const p of parts) {
        const turn = typeof p.turn === "number" ? [0, p.turn, 0] : p.turn, sc = typeof p.scale === "number" ? [p.scale, p.scale, p.scale] : p.scale;
        const m = parent.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(turn[0]), rad(turn[1]), rad(turn[2]))), new THREE.Vector3(sc[0], sc[1], sc[2])));
        if (p.use) { const o = objects[p.use]; if (o) probe(o.parts, m); continue; }
        const e = extent(p) ?? (p.leaf ? [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, p.leaf[0] * 0.6, p.leaf[0])] as [THREE.Vector3, THREE.Vector3] : null);
        if (!e) continue;
        for (let i = 0; i < 8; i++) top = Math.max(top, corner.set(i & 1 ? e[1].x : e[0].x, i & 2 ? e[1].y : e[0].y, i & 4 ? e[1].z : e[0].z).applyMatrix4(m).y);
      }
    };
    if (objects[name]) probe(objects[name].parts, new THREE.Matrix4());
    return top;
  };
  for (const s of location.scatter) {
    const h = heightOf(s.use);
    if (h * s.scale[1] < 1.6) { if (h > 0.25) fields.push({ area: s.area, keepOut: s.keepOut, height: h * s.scale[1] }); continue; }
    const o = objects[s.use];
    for (const q of scatterPlacements(s, location.terrain)) {
      if (Math.hypot(q.x - location.stage[0], q.z - location.stage[2]) > 90) continue; // too far to get in a camera's way
      walk(o.parts, new THREE.Matrix4().compose(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q.turn, 0)), new THREE.Vector3(q.scale, q.scale, q.scale)), o.main);
    }
  }

  const terrain = location.terrain;
  const ground = (x: number, z: number) => (terrain ? heightOnFacet(terrain, x, z) : 0);
  const slabProbe = new THREE.Vector3();
  const floorFor = (x: number, z: number) => {
    let baseY = ground(x, z);
    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i];
      slabProbe.set(x, 0, z).applyMatrix4(s.inv);
      if (Math.abs(slabProbe.x) <= s.hx + 0.6 && Math.abs(slabProbe.z) <= s.hz + 0.6 && s.topY > baseY) {
        baseY = s.topY;
      }
    }
    let h = Math.max(baseY, location.stage[1]) + 0.36;
    for (const f of fields) if (x >= f.area[0] && x <= f.area[2] && z >= f.area[1] && z <= f.area[3] && Math.abs(x) >= f.keepOut) h = Math.max(h, ground(x, z) + f.height + 0.3);
    return h;
  };

  // Sort emitters nearest-to-stage first so lightFrom() hits a visible foreground lamp in O(1) instead of scanning 100+ distant horizon lanterns
  const st = location.stage;
  emitters.sort((u, v) =>
    Math.hypot(u.at[0] - st[0], u.at[2] - st[2]) - Math.hypot(v.at[0] - st[0], v.at[2] - st[2]),
  );

  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), la = new THREE.Vector3(), lb = new THREE.Vector3(), tmp = new THREE.Vector3();
  const reach = (from: V3, to: V3): number => {
    const fx = from[0], fy = from[1], fz = from[2];
    const tx = to[0], ty = to[1], tz = to[2];
    const minX = fx < tx ? fx : tx, maxX = fx > tx ? fx : tx;
    const minY = fy < ty ? fy : ty, maxY = fy > ty ? fy : ty;
    const minZ = fz < tz ? fz : tz, maxZ = fz > tz ? fz : tz;
    a.set(fx, fy, fz); b.set(tx, ty, tz); d.subVectors(b, a);
    const len2 = d.lengthSq() || 1e-9;
    let best = 1;
    for (let si = 0; si < solids.length; si++) {
      const s = solids[si];
      const r = s.radius;
      const cx = s.centre.x, cy = s.centre.y, cz = s.centre.z;
      // Fast pure-scalar AABB reject skips >95% of distant open-world solids in nanoseconds
      if (cx + r < minX || cx - r > maxX || cz + r < minZ || cz - r > maxZ || cy + r < minY || cy - r > maxY) continue;
      // quick reject: how close does the segment pass to the solid's bounding ball?
      const t = Math.min(1, Math.max(0, tmp.subVectors(s.centre, a).dot(d) / len2));
      if (tmp.copy(a).addScaledVector(d, t).distanceToSquared(s.centre) > r * r) continue;
      la.copy(a).applyMatrix4(s.inv); lb.copy(b).applyMatrix4(s.inv);
      let t0 = 0, t1 = 1, miss = false;
      for (const k of ["x", "y", "z"] as const) {
        const o = la[k], dir = lb[k] - la[k];
        if (Math.abs(dir) < 1e-9) { if (o < s.min[k] || o > s.max[k]) { miss = true; break; } continue; }
        let n = (s.min[k] - o) / dir, f = (s.max[k] - o) / dir;
        if (n > f) [n, f] = [f, n];
        t0 = Math.max(t0, n); t1 = Math.min(t1, f);
        if (t0 > t1) { miss = true; break; }
      }
      if (miss || t0 >= best) continue;
      if (s.holes) { // a wall with windows: the ray passes if it crosses the wall inside an opening
        const tm = (t0 + t1) / 2, x = la.x + (lb.x - la.x) * tm, y = la.y + (lb.y - la.y) * tm;
        if (s.holes.some(([cxH, y0, w, h]) => Math.abs(x - cxH) < w / 2 && y > y0 && y < y0 + h)) continue;
      }
      best = t0;
    }
    return best;
  };

  const local = new THREE.Vector3();
  const surface = (x: number, z: number): number => {
    let found = -1;
    slabs.forEach((s, i) => { local.set(x, 0, z).applyMatrix4(s.inv); if (Math.abs(local.x) <= s.hx && Math.abs(local.z) <= s.hz) found = i; }); // the last one drawn lies on top
    return found;
  };
  const sl = Math.hypot(...location.sun.dir) || 1;
  const sun: V3 = [location.sun.dir[0] / sl, location.sun.dir[1] / sl, location.sun.dir[2] / sl];
  const seesSun = (from: V3): boolean => {
    if (sun[1] <= 0.01) return false;
    if (reach(from, [from[0] + sun[0] * 300, from[1] + sun[1] * 300, from[2] + sun[2] * 300]) < 1) return false;
    if (terrain) for (let s = 6; s < 320; s += 6) if (ground(from[0] + sun[0] * s, from[2] + sun[2] * s) > from[1] + sun[1] * s) return false;
    return true;
  };
  const scenery: Scenery = { name: location.name, emitters, sun, indoor: reach([st[0], st[1] + 1.5, st[2]], [st[0], st[1] + 40, st[2]]) < 1, ground, floorFor, reach, seesSun, signs, posts, surface };
  CACHE.set(cacheKey, scenery);
  return scenery;
};
