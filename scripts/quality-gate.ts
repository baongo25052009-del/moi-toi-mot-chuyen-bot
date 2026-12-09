// Checks a finished video against the quality gates in QUALITY_GATES.md.
//
//   npm run gate -- out/<slug>/<slug>.mp4      measure one video. Reads board.json and proxy.json beside it when they exist
//   npm run gate -- <a.mp4> <b.mp4> ...        measure several, one summary line each
//   npm run gate -- --refs                     measure every MP4 in references/ (how the floor was calibrated)
//   npm run gate -- --doc                      write the gate table into QUALITY_GATES.md (between its two markers)
//
//   --strict   a missed stretch target fails the run too
//   --json     also write <video>.gates.json
//
// Exit code: 0 = every floor gate passed, 2 = a floor gate failed, 3 = --strict and a stretch target was missed.
import path from "node:path";
import fs from "node:fs";
import { evaluate, markdownTable, report, verdict, type BoardFacts, type Facts, type ProxyFacts } from "./qa/gates";
import { measureAudio, measureVideo } from "./qa/metrics";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const files = args.filter((a) => !a.startsWith("--"));

const readJson = <T,>(file: string): T | undefined => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as T) : undefined);

export const gateFile = async (file: string, extra: Partial<Facts> = {}): Promise<{ facts: Facts; results: ReturnType<typeof evaluate> }> => {
  const dir = path.dirname(file);
  const [video, audio] = await Promise.all([measureVideo(file), measureAudio(file)]);
  const facts: Facts = { video, audio, board: extra.board ?? readJson<BoardFacts>(path.join(dir, "board.json")), proxy: extra.proxy ?? readJson<ProxyFacts>(path.join(dir, "proxy.json")) };
  return { facts, results: evaluate(facts) };
};

const main = async () => {
  if (flag("--doc")) {
    // QUALITY_GATES.md carries the table between two markers, so the document cannot drift from the code
    const table = markdownTable(), file = path.join(root, "QUALITY_GATES.md"), open = "<!-- gates:start -->", close = "<!-- gates:end -->";
    const doc = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "", a = doc.indexOf(open), b = doc.indexOf(close);
    if (a >= 0 && b > a) { fs.writeFileSync(file, `${doc.slice(0, a)}${open}\n${table}\n${doc.slice(b)}`); console.log("QUALITY_GATES.md: gate table updated"); }
    else console.log(table);
    return 0;
  }
  const list = flag("--refs") ? fs.readdirSync(path.join(root, "references")).filter((f) => f.endsWith(".mp4")).sort().map((f) => path.join(root, "references", f)) : files;
  if (!list.length) { console.error("usage: npm run gate -- out/<slug>/<slug>.mp4 [--strict] [--json]   |   --refs   |   --doc"); return 1; }
  let worst = 0;
  const many = list.length > 1;
  if (many) console.log(`${"video".padEnd(44)} change: med  p10  min dead | flow still% | LUFS  LRA   TP  | bed   air  width | detail colour | floor`);
  for (const file of list) {
    const { facts, results } = await gateFile(file);
    const v = verdict(results), { video, audio } = facts;
    if (flag("--json")) fs.writeFileSync(file.replace(/\.mp4$/, "") + ".gates.json", JSON.stringify({ file: path.basename(file), facts, results: results.map((r) => ({ id: r.gate.id, value: r.value, floor: r.floor, stretch: r.stretch })) }, null, 1));
    if (many) {
      // a reference video has no storyboard, so only what the MP4 itself shows counts here
      const measured = results.filter((r) => r.gate.from === "mp4" && r.floor === "fail");
      console.log(`${path.basename(file).slice(0, 43).padEnd(44)} ${video!.medianChange.toFixed(1).padStart(11)} ${video!.p10Change.toFixed(1).padStart(4)} ${video!.minChange.toFixed(1).padStart(4)} ${String(video!.deadSeconds.length).padStart(4)} | ${video!.flowMedian.toFixed(2)} ${video!.stillPct.toFixed(1).padStart(5)}  | ${audio!.integrated.toFixed(1)} ${audio!.range.toFixed(1).padStart(4)} ${audio!.truePeak.toFixed(1).padStart(5)} | ${audio!.momentaryP5.toFixed(1)} ${audio!.momentaryMin.toFixed(1)} ${audio!.stereoWidth.toFixed(1).padStart(5)} | ${video!.detail.toFixed(2).padStart(6)} ${video!.colorfulness.toFixed(0).padStart(6)} | ${measured.length ? "FAIL " + measured.map((r) => r.gate.id).join(",") : "pass"}`);
      if (measured.length) worst = Math.max(worst, 2);
    } else {
      console.log(`\n${path.relative(root, file)} — ${video!.duration}s`);
      console.log(report(results, process.stdout.isTTY ?? false));
      if (v.floorFailed.length) worst = 2;
      else if (flag("--strict") && v.stretchMissed.length) worst = 3;
    }
  }
  return worst;
};

// only when run directly, so make.ts can import gateFile
if (path.resolve(process.argv[1] ?? "") === path.resolve(import.meta.filename)) main().then((code) => process.exit(code), (e) => { console.error(e.message ?? e); process.exit(1); });
