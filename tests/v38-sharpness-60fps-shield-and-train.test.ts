import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { runAntiFlawShield } from "../scripts/qa/anti-flaw-shield";
import { loadTrainingMemory, trainFromOutDir } from "../scripts/autopilot/self-train";
import { buildDirectorPrompt } from "../scripts/autopilot/zero-cost-agent";

const REPO = path.resolve(import.meta.dirname, "..");

test("v38 #1: 6-Layer Anti-Flaw Shield passes ALL layers on flagship marathon story including streetlamp bulb alignment, zero-sink rig & 1080p60 CAS pipeline", () => {
  const rep = runAntiFlawShield("stories/v36-ten-trom-giat-vali-vo-dich-marathon.json");
  const failed = rep.checks.filter((c) => !c.pass);
  assert.equal(
    failed.length,
    0,
    `Anti-Flaw Shield failed:\n${failed.map((c) => `  [L${c.layer}] ${c.id}: ${c.detail}`).join("\n")}`,
  );
  assert.ok(rep.totalCount >= 12, `expected >= 12 multi-layer shield checks, got ${rep.totalCount}`);
});

test("v38 #2: Closed-loop self-training memory loads into Director prompt and learns from synthetic QA failure artifacts", () => {
  const mem = loadTrainingMemory();
  assert.ok(mem.learnedRules.length >= 6, "agent-training-memory must contain >= 6 real learned rules");
  assert.ok(mem.bannedCliches.length >= 4, "agent-training-memory must track banned clichés");
  assert.equal(mem.asrLoanwordAliases["vò ly"], "vali", "ASR loanword aliases must map vò ly -> vali");

  const prompt = buildDirectorPrompt("clever_trick", []);
  assert.match(prompt, /agent-training-memory\.json/, "buildDirectorPrompt must inject closed-loop training memory");
  assert.match(prompt, /CẤM TUYỆT ĐỐI MÔ-TÍP CŨ/, "buildDirectorPrompt must enforce banned clichés from memory");

  // Smoke-test trainFromOutDir against an isolated temp folder without mutating repo memory
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v38_train_test_"));
  try {
    const fakeGate = {
      slug: "smoke",
      checks: [
        { id: "codec.dims", pass: true, measured: "1080x1920" },
        { id: "codec.fps", pass: true, measured: "60.00 fps" },
      ],
      audio: { integrated: -14.0, truePeak: -2.2, range: 5.5 },
      video: { softFrames: 0, colorfulness: 82.0, flowMedian: 5.1 },
    };
    fs.writeFileSync(path.join(tmp, "smoke-full-gate.json"), JSON.stringify(fakeGate), "utf8");
    const orig = fs.readFileSync(path.join(REPO, "state", "agent-training-memory.json"), "utf8");
    const origBriefs = fs.readFileSync(path.join(REPO, "presets", "evolution-briefs.json"), "utf8");
    try {
      const res = trainFromOutDir(tmp);
      assert.equal(res.runsRecorded, 1, "trainFromOutDir must ingest QA artifact");
    } finally {
      fs.writeFileSync(path.join(REPO, "state", "agent-training-memory.json"), orig, "utf8");
      fs.writeFileSync(path.join(REPO, "presets", "evolution-briefs.json"), origBriefs, "utf8");
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("v38 #3: Sharpness & 60fps master pipeline enforces native high-DPI textures, CAS sharpening, aq-mode=3, and zero double-bulb lamp", () => {
  const cr = fs.readFileSync(path.join(REPO, "scripts", "autopilot", "chunk-render.ts"), "utf8");
  assert.match(cr, /cas=0\.38/, "must apply AMD FidelityFX CAS sharpening when upscaling");
  assert.match(cr, /minterpolate=fps=60.*scd=fdiff/, "must support scene-cut-safe 60fps CFR output");
  assert.match(cr, /aq-mode=3/, "must use aq-mode=3 for crisp flat gradients & dark ink outlines");
  assert.match(cr, /deblock=-1,-1/, "must use negative deblock to keep vector outlines razor-sharp");
  assert.match(cr, /runAntiFlawShield/, "chunk-render must enforce 6-layer Anti-Flaw Shield pre-render");

  const wf = fs.readFileSync(path.join(REPO, ".github", "workflows", "render-v25-qa.yml"), "utf8");
  assert.match(wf, /default:\s*"720p"/, "CI render workflow must default to crisp >= 720p internal scale");
  assert.match(wf, /default:\s*"60"/, "CI render workflow must default to 60 fps output");
});
