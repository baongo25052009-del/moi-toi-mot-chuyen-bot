import * as THREE from "three";
import type { LocationData, Objects, Part } from "./schema";
import { partMatrix } from "./partMotion";

export type WorldPoint = [number, number, number];
export type PartInstance = { path: string; copy: number; part: Part; matrix: THREE.Matrix4 };

/** Resolve only instantiated scenery, never a similarly named library object.
 * IDs inside repeated/reused objects must be disambiguated with a path. */
export function partInstances(location: LocationData, objects: Objects, time: number): PartInstance[] {
  const out: PartInstance[] = [];
  const visit = (parts: Part[], parent: THREE.Matrix4, prefix: string, stack: string[]) => {
    parts.forEach((part, i) => {
      for (let copy = 0; copy < (part.repeat?.count ?? 1); copy++) {
        const key = `${i}${part.repeat ? `[${copy}]` : ""}`;
        const path = prefix ? `${prefix}/${key}` : key;
        const matrix = parent.clone().multiply(partMatrix(part, copy, time));
        out.push({ path, copy, part, matrix });
        if (part.use) {
          if (stack.includes(part.use)) throw new Error(`recursive object ${part.use}`);
          const obj = objects[part.use];
          if (!obj) throw new Error(`missing object ${part.use} at ${path}`);
          visit(obj.parts, matrix, path, [...stack, part.use]);
        }
      }
    });
  };
  visit(location.parts, new THREE.Matrix4(), "", []);
  return out;
}

export function resolvePart(location: LocationData, objects: Objects, ref: string, time: number): PartInstance {
  const instances = partInstances(location, objects, time);
  const found = ref.startsWith("part:") ? instances.filter((x) => x.part.id === ref.slice(5))
    : ref.startsWith("path:") ? instances.filter((x) => x.path === ref.slice(5)) : [];
  if (found.length !== 1) throw new Error(`target ${ref} resolves to ${found.length} instances (need one part:id or path:0/1)`);
  return found[0];
}

export const transformPoint = (m: THREE.Matrix4, p: WorldPoint): WorldPoint => new THREE.Vector3(...p).applyMatrix4(m).toArray() as WorldPoint;

/** Compare an animated endpoint with its resting pose through the SAME camera
 * and current parent transform. A camera pan or moving parent is not a wave.
 * instance must have been resolved at time; restTime defaults to anim.t0. */
export function animatedPointDisplacement(instance: PartInstance, localPoint: WorldPoint, time: number, project: (p: WorldPoint) => { x: number; y: number }, restTime = instance.part.anim?.t0 ?? time): number {
  const local = partMatrix(instance.part, instance.copy, time);
  if (Math.abs(local.determinant()) < 1e-10) throw new Error("animated part has singular scale");
  const rest = instance.matrix.clone().multiply(local.invert()).multiply(partMatrix(instance.part, instance.copy, restTime));
  const a = project(transformPoint(instance.matrix, localPoint)), b = project(transformPoint(rest, localPoint));
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) throw new Error("invalid projected animation geometry");
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Front face of the actual rendered primitive, with all parent transforms.
 * Explicitly reject unsupported shapes instead of making an imaginary glass. */
export function surfaceOf(instance: PartInstance): { center: WorldPoint; corners: WorldPoint[] } {
  const p = instance.part;
  if ((p.opacity ?? 1) <= 0) throw new Error("target surface is invisible");
  let w: number, h: number, z: number;
  if (p.box) [w, h, z] = [p.box[0], p.box[1], p.box[2] / 2];
  else if (p.sign) [w, h, z] = [p.sign[0], p.sign[1], 0];
  else throw new Error("contact surface must be a box face or sign plane");
  if (!(w > 0 && h > 0)) throw new Error("target surface has no area");
  const corners: WorldPoint[] = [[-w / 2, 0, z], [w / 2, 0, z], [w / 2, h, z], [-w / 2, h, z]];
  return { center: transformPoint(instance.matrix, [0, h / 2, z]), corners: corners.map((q) => transformPoint(instance.matrix, q)) };
}

export function pointInPolygon(p: [number, number], polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
    if (Math.abs(cross) < 1e-5 && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1])) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
