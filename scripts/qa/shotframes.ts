// Prints each shot's global frame range and the frame the stills sheet uses (0.6 of the set-up).
import { prepare } from "../prepare";
const p = prepare(process.argv[2], { tts: false, log: () => {} });
for (const s of p.timeline.shots) {
  const starts = s.setups?.length ? s.setups : [0];
  const frames = starts.map((f, k) => s.from + f + Math.floor(((starts[k + 1] ?? s.duration) - f) * 0.6));
  console.log(s.index, (s.location ?? "flat").padEnd(8), `from=${s.from}`, `dur=${s.duration}`, `setups=[${starts.join(",")}]`, `stills=[${frames.join(",")}]`);
}
