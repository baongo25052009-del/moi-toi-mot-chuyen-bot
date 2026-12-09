import fs from "node:fs";
import { StorySchema } from "../src/schema";
import { LocationSchema } from "../src/location3d/schema";
const T = "/home/hatch/workspace/kenh_youtube/gfx_b02_test";
let fail = 0;
for (const f of [724, 890, 1088]) {
  const tl = JSON.parse(fs.readFileSync(`${T}/timeline_ref3_f${f}.json`, "utf8"));
  const s = StorySchema.safeParse(tl.story);
  console.log(s.success ? `OK f${f} story` : `FAIL f${f} story: ${JSON.stringify(s.error.issues).slice(0, 600)}`);
  if (!s.success) fail++;
  for (const [name, loc] of Object.entries(tl.locations)) {
    const r = LocationSchema.safeParse(loc);
    console.log(r.success ? `OK f${f} loc ${name}` : `FAIL f${f} loc ${name}: ${JSON.stringify(r.error.issues).slice(0, 600)}`);
    if (!r.success) fail++;
  }
}
console.log(fail === 0 ? "ALL REF3 TIMELINES VALID" : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 2);
