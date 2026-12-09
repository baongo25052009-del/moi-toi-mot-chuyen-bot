// Every shot shows a light source (QUALITY_GATES.md, gate 7). Out of doors that is the sun, so the sun has to stand where a
// camera can show it: in front of the location's own front view, and low. A sun high up or behind the camera can never be in a
// picture, whatever the camera planner tries. This file finds such a sun and moves it.
import { H, W } from "../theme";
import type { LocationData, Objects } from "./schema";
import { sceneryOf } from "./bounds";
import { projector, stageView } from "./stage";

/** A sun at most this high, and at most this far to the side of straight ahead, can be put in a frame by the camera planner. Degrees. */
export const SUN_SHOWABLE = { up: 26, side: 50 };
/**
 * Where a sun that cannot be shown may be moved to: so high, and so far to the side of straight ahead. Degrees.
 * The engine tries them all, on the side the sun was on first, and keeps the spot from which the most cameras can show the sun
 * without a sign of the place in the picture (a sign straight behind the stage would have the cast standing in front of it).
 */
export const SUN_SPOTS = { up: [19, 15], side: [14, 24, 32, 40] };

const deg = (r: number) => (r * 180) / Math.PI, rad = (d: number) => (d * Math.PI) / 180;

const frontOf = (l: LocationData) => {
  const c = l.camera, bx = (c.from[0] + c.to[0]) / 2 - c.look[0], bz = (c.from[2] + c.to[2]) / 2 - c.look[2], n = Math.hypot(bx, bz) || 1;
  return { ahead: [-bx / n, -bz / n], right: [bz / n, -bx / n] }; // on the ground: x, z
};

/** How high the sun of a location stands, and how far to the right of straight ahead (the direction its front view looks). Degrees. */
export const sunBearing = (l: LocationData): { up: number; side: number } => {
  const { ahead, right } = frontOf(l), [dx, dy, dz] = l.sun.dir;
  return { up: deg(Math.atan2(dy, Math.hypot(dx, dz))), side: deg(Math.atan2(dx * right[0] + dz * right[1], dx * ahead[0] + dz * ahead[1])) };
};

/** A sun `up` degrees high and `side` degrees to the right of straight ahead, as a direction. */
const sunAt = (l: LocationData, up: number, side: number): [number, number, number] => {
  const { ahead, right } = frontOf(l), k = 10;
  const fx = ahead[0] * Math.cos(rad(side)) + right[0] * Math.sin(rad(side)), fz = ahead[1] * Math.cos(rad(side)) + right[1] * Math.sin(rad(side));
  return [+(fx * k).toFixed(2), +(Math.tan(rad(up)) * k).toFixed(2), +(fz * k).toFixed(2)];
};

/**
 * From how many plain cameras around the stage (three framings, every side, five heights) the sun of this location is in the
 * picture, unhidden, with no sign of the place in the frame.
 */
const showings = (l: LocationData, objects: Objects): number => {
  const scenery = sceneryOf(l, objects);
  let n = 0;
  for (const size of [0.34, 0.47, 0.66]) for (let az = -40; az <= 40; az += 5) for (const el of [-7, -2, 3, 8, 14]) {
    const view = stageView(l, size, az, el), eye = view.from;
    if (eye[1] < scenery.floorFor(eye[0], eye[2])) continue;
    const project = projector(view), s = project([eye[0] + scenery.sun[0] * 1000, eye[1] + scenery.sun[1] * 1000, eye[2] + scenery.sun[2] * 1000]);
    if (!(s.depth > 0 && s.x > W * 0.05 && s.x < W * 0.95 && s.y > H * 0.035 && s.y < H * 0.675) || !scenery.seesSun(eye)) continue; // the same window the planner uses
    const inTheWay = scenery.signs.some((g) => {
      const c = g.centre, nrm = g.normal!, d = Math.hypot(eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]) || 1;
      if ((nrm[0] * (eye[0] - c[0]) + nrm[1] * (eye[1] - c[1]) + nrm[2] * (eye[2] - c[2])) / d < 0.2) return false; // seen from behind
      const ps = g.corners!.map(project);
      if (ps.some((q) => q.depth < 0.2)) return ps.some((q) => q.depth >= 0.2);
      const x0 = Math.min(...ps.map((q) => q.x)), x1 = Math.max(...ps.map((q) => q.x)), y0 = Math.min(...ps.map((q) => q.y)), y1 = Math.max(...ps.map((q) => q.y));
      return x1 > 0 && x0 < W && y1 > 0 && y0 < H && y1 - y0 >= 12;
    });
    if (!inTheWay) n++;
  }
  return n;
};

/**
 * The location with a sun a camera can show. An open place whose sun stands too high or behind the camera gets it moved in front,
 * low; the light, the shadows and the sun in the sky all follow. Rooms are left alone (their light sources are lamps and
 * windows), and so is a place without a sun above the horizon. `note` says what was done, for the checks.
 */
export const showableSun = (l: LocationData, objects: Objects): { location: LocationData; note: string | null } => {
  const { up, side } = sunBearing(l);
  if (up <= 2 || (up <= SUN_SHOWABLE.up && Math.abs(side) <= SUN_SHOWABLE.side) || sceneryOf(l, objects).indoor) return { location: l, note: null };
  // every spot the sun may move to, the side it was on first; the first spot that comes within a tenth of the best one is kept
  const own = side < 0 ? -1 : 1, spots: { up: number; side: number; n: number }[] = [];
  for (const sgn of [own, -own]) for (const sd of SUN_SPOTS.side) for (const u of SUN_SPOTS.up) {
    if (u > up) continue; // never higher than the sun was
    spots.push({ up: u, side: sgn * sd, n: showings({ ...l, sun: { ...l.sun, dir: sunAt(l, u, sgn * sd) } }, objects) });
  }
  if (!spots.length) spots.push({ up: Math.min(up, SUN_SPOTS.up[0]), side: own * SUN_SPOTS.side[0], n: 0 });
  const most = Math.max(...spots.map((q) => q.n)), spot = spots.find((q) => q.n >= most * 0.9)!;
  const dir = sunAt(l, spot.up, spot.side);
  const where = Math.abs(side) > 90 ? "behind the camera" : `${Math.abs(side).toFixed(0)}° to the ${side < 0 ? "left" : "right"} of straight ahead`;
  return {
    location: { ...l, sun: { ...l.sun, dir } },
    note: `${l.name}: its sun stands ${up.toFixed(0)}° up, ${where}: no camera could ever show it. The engine lights the place from ${spot.up}° up, ${Math.abs(spot.side)}° to the ${spot.side < 0 ? "left" : "right"} of straight ahead instead (the spot from which the most cameras can show the sun without a sign of the place in the way). To choose the spot yourself, set "sun": { "dir": [${dir.join(", ")}] } (or another low sun in front) in locations/${l.name}.json`,
  };
};
