// Renders 6 causal verification frames (prepare -> contact -> mid -> result -> after) per event-bearing shot.
// Usage: npx tsx scripts/qa/event-strips.ts <story.json> [--shots=0,1,2,3] [--scale=0.35] [--out=dir]
import path from "node:path";
import fs from "node:fs";
import { prepare } from "../prepare";
import { openStudio } from "./frames";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const storyPath = args.find((a) => !a.startsWith("--"));
if (!storyPath) {
  console.error("usage: npx tsx scripts/qa/event-strips.ts <story.json> [--shots=0,1,2] [--scale=0.35] [--out=dir]");
  process.exit(1);
}

const p = prepare(storyPath, { tts: !args.includes("--no-tts"), log: (s) => console.log(`▸ ${s}`) });
const wanted = opt("shots")?.split(",").map(Number);
const scale = Number(opt("scale") ?? 0.35);
const outDir = opt("out") ?? path.join(p.outDir, "event_strips");
fs.mkdirSync(outDir, { recursive: true });

const targetShots = p.timeline.shots.filter((s) =>
  wanted ? wanted.includes(s.index) : (s.eventsResolved?.length ?? 0) > 0,
);

type Pick = { label: string; local: number; sec: number; global: number; file: string };
const meta: { shot: number; say: string; picks: Pick[] }[] = [];
const fps = p.timeline.fps;

for (const s of targetShots) {
  const evs = s.eventsResolved ?? [];
  const raw: { label: string; local: number }[] = [];
  if (evs.length >= 3) {
    const [e0, e1, e2] = evs;
    raw.push(
      { label: `1.${e0.action}:contact`, local: Math.max(1, e0.contactFrame - 1) },
      { label: `2.${e0.action}->${e1.action}`, local: Math.round((e0.endFrame + e1.contactFrame) / 2) },
      { label: `3.${e1.action}:hold`, local: Math.max(0, e2.contactFrame - 2) },
      { label: `4.${e2.action}:release`, local: e2.contactFrame + 5 },
      { label: `5.${e2.action}:mid`, local: e2.contactFrame + 11 },
      { label: `6.${e2.action}:result`, local: Math.min(s.duration - 2, e2.contactFrame + 22) },
    );
  } else if (evs.length === 2) {
    const [e0, e1] = evs;
    if (e1.recoil) {
      const rEnd = e1.recoilEndFrame ?? e1.endFrame;
      raw.push(
        { label: `1.pre:${e0.action}`, local: Math.max(2, e0.prepareFrame - 4) },
        { label: `2.${e0.action}:hold`, local: e0.contactFrame + 2 },
        { label: `3.${e1.action}:windup`, local: Math.max(0, e1.contactFrame - 4) },
        { label: `4.${e1.action}:flight`, local: e1.contactFrame + 14 },
        { label: `5.recoil:mid`, local: Math.round((e1.contactFrame + rEnd) / 2) },
        { label: `6.anchor:catch`, local: Math.min(s.duration - 2, rEnd + 2) },
      );
    } else {
      raw.push(
        { label: `1.${e0.action}:prep`, local: e0.prepareFrame + 2 },
        { label: `2.${e0.action}:contact`, local: e0.contactFrame },
        { label: `3.${e0.action}:mid`, local: Math.round((e0.contactFrame + e0.endFrame) / 2) },
        { label: `4.${e1.action}:pre`, local: Math.max(0, e1.contactFrame - 2) },
        { label: `5.${e1.action}:act`, local: Math.round((e1.contactFrame + e1.endFrame) / 2) },
        { label: `6.${e1.action}:done`, local: Math.min(s.duration - 2, e1.endFrame + 5) },
      );
    }
  } else if (evs.length === 1) {
    const [e0] = evs;
    raw.push(
      { label: `1.pre`, local: Math.max(1, e0.prepareFrame - 4) },
      { label: `2.prepare`, local: Math.round((e0.prepareFrame + e0.contactFrame) / 2) },
      { label: `3.contact`, local: e0.contactFrame },
      { label: `4.contact+6`, local: e0.contactFrame + 6 },
      { label: `5.mid`, local: Math.round((e0.contactFrame + e0.endFrame) / 2) },
      { label: `6.done`, local: Math.min(s.duration - 2, e0.endFrame + 4) },
    );
  } else {
    for (let k = 0; k < 6; k++) {
      raw.push({ label: `${k + 1}`, local: Math.round(((k + 0.5) / 6) * s.duration) });
    }
  }

  const perShot = Number(opt("per-shot") ?? 6);
  const chosen = perShot >= raw.length ? raw : Array.from({ length: perShot }, (_, i) => raw[Math.min(raw.length - 1, Math.round(((i + 0.5) / perShot) * (raw.length - 1)))]);

  const picks: Pick[] = chosen.map((r, k) => {
    const loc = Math.max(0, Math.min(s.duration - 1, r.local));
    const g = s.from + loc;
    const file = path.join(outDir, `shot${String(s.index).padStart(2, "0")}_p${k}_f${String(g).padStart(5, "0")}.jpg`);
    return { label: r.label, local: loc, sec: Number((loc / fps).toFixed(2)), global: g, file };
  });
  meta.push({ shot: s.index, say: s.say, picks });
}

const studio = await openStudio(p.uses3d);
const t0 = Date.now();
let count = 0;
for (const m of meta) {
  for (const pk of m.picks) {
    await studio.draw(p.timeline, pk.global, pk.file, scale);
    count++;
  }
}
await studio.close();
fs.writeFileSync(path.join(outDir, "meta.json"), JSON.stringify(meta, null, 2));
console.log(`Rendered ${count} causal frames across ${meta.length} shots in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outDir}`);
process.exit(0);
