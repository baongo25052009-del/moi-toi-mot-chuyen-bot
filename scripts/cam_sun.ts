// Dev helper: camera-relative sun direction for a shot's FIRST frame (frozen per shot).
// usage: npx tsx scripts/cam_sun.ts <timelineJson> <shotIndex> <azDeg> <elDeg>
// Prints JSON: { shot, location, from, look, sunDir }
// az = degrees from the shot camera's forward axis (0 = straight ahead = backlight, +90 = screen right);
// el = elevation in degrees. The sun direction is baked into a per-frame timeline variant (location.sun.dir)
// so the render uses exactly this frozen sun for the whole shot.
import fs from "node:fs";
import { planShot, shotView } from "../src/location3d/stage";
import type { Timeline } from "../src/schema";

const [tlPath, shotIdxS, azS, elS] = process.argv.slice(2);
const tl = JSON.parse(fs.readFileSync(tlPath, "utf8")) as Timeline;
const shot = tl.shots[Number(shotIdxS)];
if (!shot) { console.error(`no shot ${shotIdxS}`); process.exit(1); }
const location = tl.locations?.[shot.location ?? ""];
if (!location) { console.error(`no location ${shot.location}`); process.exit(1); }
const objects = tl.objects ?? {};
const cast = tl.story.cast;
const plan = planShot(shot, location, objects, cast);
const planOf = (s: (typeof tl.shots)[number] | undefined) =>
  s?.location && tl.locations?.[s.location] ? planShot(s, tl.locations[s.location], objects, cast) : null;
const before = tl.shots[shot.index - 1];
const after = tl.shots[shot.index + 1];
const nb = before
  ? { plan: planOf(before), samePlace: before.location === shot.location, duration: before.duration, shot: before }
  : undefined;
const na = after
  ? { plan: planOf(after), samePlace: after.location === shot.location, duration: after.duration, flies: after.transition === "fly" || after.transition === "whip", shot: after }
  : undefined;
const view = shotView(shot, plan, 0, nb as never, na as never);
const fx = view.look[0] - view.from[0], fz = view.look[2] - view.from[2];
const fl = Math.hypot(fx, fz) || 1;
const fwd: [number, number] = [fx / fl, fz / fl];
const right: [number, number] = [-fwd[1], fwd[0]];
const az = (Number(azS) * Math.PI) / 180, el = (Number(elS) * Math.PI) / 180;
const hx = fwd[0] * Math.cos(az) + right[0] * Math.sin(az);
const hz = fwd[1] * Math.cos(az) + right[1] * Math.sin(az);
const hLen = Math.hypot(hx, hz) || 1;
const sunDir: [number, number, number] = [
  +((hx / hLen) * 10 * Math.cos(el)).toFixed(2),
  +(10 * Math.sin(el)).toFixed(2),
  +((hz / hLen) * 10 * Math.cos(el)).toFixed(2),
];
console.log(JSON.stringify({ shot: Number(shotIdxS), location: shot.location, from: view.from.map((v) => +v.toFixed(2)), look: view.look.map((v) => +v.toFixed(2)), sunDir }));
