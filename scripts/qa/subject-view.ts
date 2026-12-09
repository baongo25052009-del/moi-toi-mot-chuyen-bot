// A framing prerequisite, never proof that a part depicts a human or is asleep.
// Dimensions use the actual primitive, bottom-centre origin, parent transform
// and voice-clock animation used by Location3D. Conservative bounding corners
// can reject a tight crop; they must not approve a cut-off silhouette.
import type { LocationData, Objects } from "../../src/location3d/schema";
import { resolvePart, transformPoint, type PartInstance, type WorldPoint } from "../../src/location3d/targets";
import { pointsInFrame } from "../../src/scene/readability";
import { H, W } from "../../src/theme";

export const SUBJECT_MIN_PIXELS = 120;
export const COVER_MIN_PIXELS = 80;
type Projection = (p: WorldPoint) => { x: number; y: number; depth: number };

export function subjectCorners(q: PartInstance): WorldPoint[] {
  const p = q.part;
  if ((p.opacity ?? 1) < 0.9) throw new Error("subject is transparent");
  let lo: WorldPoint, hi: WorldPoint;
  if (p.box) {
    const [w, h, d] = p.box;
    if (![w, h, d].every((v) => Number.isFinite(v) && v > 0)) throw new Error("invalid subject box");
    lo = [-w / 2, 0, -d / 2]; hi = [w / 2, h, d / 2];
  } else if (p.ball !== undefined) {
    const r = p.ball;
    if (!Number.isFinite(r) || r <= 0) throw new Error("invalid subject ball");
    lo = [-r, 0, -r]; hi = [r, 2 * r, r];
  } else if (p.cyl) {
    const [a, b, h] = p.cyl.length === 2 ? [p.cyl[0], p.cyl[0], p.cyl[1]] : p.cyl;
    if (![a, b, h].every((v) => Number.isFinite(v) && v > 0)) throw new Error("invalid subject cylinder");
    const r = Math.max(a, b); lo = [-r, 0, -r]; hi = [r, h, r];
  } else if (p.profile) {
    const d = p.depth ?? 0.1, b = p.bevel ?? 0;
    const xs = p.profile.map((v) => v[0]), ys = p.profile.map((v) => v[1]);
    if (![d, b, ...xs, ...ys].every(Number.isFinite) || d <= 0 || b < 0) throw new Error("invalid subject profile");
    lo = [Math.min(...xs) - b, Math.min(...ys) - b, -d / 2 - b];
    hi = [Math.max(...xs) + b, Math.max(...ys) + b, d / 2 + b];
  } else throw new Error("subject must bind an instantiated box, ball, cylinder or profile, not a library group/name");
  return Array.from({ length: 8 }, (_, i) => transformPoint(q.matrix, [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]));
}

export function inspectSubject(o: {
  location: LocationData; objects: Objects; ref: string; from: number; to: number; fps: number;
  projectAt: (absoluteFrame: number) => Projection; minimum?: number;
}): { problems: string[]; frames: number[]; checked: number; smallest: number } {
  if (!Number.isInteger(o.from) || !Number.isInteger(o.to) || o.to < o.from || !Number.isFinite(o.fps) || o.fps <= 0) throw new Error("invalid subject frame interval");
  const minimum = o.minimum ?? SUBJECT_MIN_PIXELS;
  let smallest = Infinity, checked = 0;
  for (let f = o.from; f <= o.to; f++) {
    const q = resolvePart(o.location, o.objects, o.ref, f / o.fps), project = o.projectAt(f);
    const points = subjectCorners(q).map(project); checked++;
    const xy = points.map((p) => [p.x, p.y] as [number, number]);
    if (points.some((p) => !Number.isFinite(p.depth) || p.depth <= 0.2) || !pointsInFrame(xy, W, H)) return { problems: [`${o.ref}: whole subject cropped/behind camera at f${f}`], frames: [f], checked, smallest };
    const extent = Math.min(Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)));
    smallest = Math.min(smallest, extent);
    if (extent < minimum) return { problems: [`${o.ref}: subject only ${extent.toFixed(1)}px (<${minimum}px) at f${f}; a visible street actor cannot stand in for this subject`], frames: [f], checked, smallest };
  }
  return { problems: [], frames: [o.from, Math.floor((o.from + o.to) / 2), o.to], checked, smallest };
}
