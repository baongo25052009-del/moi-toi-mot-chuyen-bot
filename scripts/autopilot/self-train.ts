#!/usr/bin/env tsx
// 0-VND Closed-Loop Self-Training Learner for Mỗi Tối Một Chuyện Agents
// Reads QA artifacts (full-gate.json, visual-qa.json, board.json) and updates:
//   - state/agent-training-memory.json (runHistory + newly discovered learnedRules)
//   - presets/evolution-briefs.json (syncs top learnedRules so zero-cost-agent learns automatically!)
//
// Usage:
//   npx tsx scripts/autopilot/self-train.ts [out/<slug>]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MEMORY_PATH = path.join(REPO_ROOT, "state", "agent-training-memory.json");
const BRIEFS_PATH = path.join(REPO_ROOT, "presets", "evolution-briefs.json");

export type TrainingMemory = {
  version: string;
  updatedAt: string;
  qualityTargets: Record<string, number>;
  learnedRules: string[];
  bannedCliches: string[];
  asrLoanwordAliases: Record<string, string>;
  runHistory: Array<Record<string, unknown>>;
};

export function loadTrainingMemory(): TrainingMemory {
  if (!fs.existsSync(MEMORY_PATH)) {
    return {
      version: "v38",
      updatedAt: new Date().toISOString(),
      qualityTargets: { width: 1080, height: 1920, fps: 60, laplacianSharpnessMin: 120, lufs: -14, truePeakMax: -2, lraMin: 4 },
      learnedRules: [],
      bannedCliches: [],
      asrLoanwordAliases: {},
      runHistory: [],
    };
  }
  return JSON.parse(fs.readFileSync(MEMORY_PATH, "utf8")) as TrainingMemory;
}

function addRuleUnique(mem: TrainingMemory, rule: string): boolean {
  const norm = rule.trim().toLowerCase();
  if (!norm || mem.learnedRules.some((r) => r.trim().toLowerCase() === norm)) return false;
  mem.learnedRules.unshift(rule.trim());
  mem.learnedRules = mem.learnedRules.slice(0, 20);
  return true;
}

export function trainFromOutDir(targetDir: string): { rulesAdded: number; runsRecorded: number } {
  const absDir = path.resolve(targetDir);
  if (!fs.existsSync(absDir)) return { rulesAdded: 0, runsRecorded: 0 };

  const mem = loadTrainingMemory();
  let rulesAdded = 0;
  let runsRecorded = 0;

  const walkJson = (dir: string, suffix: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkJson(p, suffix));
      else if (ent.name.endsWith(suffix)) out.push(p);
    }
    return out;
  };

  for (const gatePath of walkJson(absDir, "-full-gate.json")) {
    try {
      const g = JSON.parse(fs.readFileSync(gatePath, "utf8")) as {
        slug?: string;
        checks?: Array<{ id: string; pass: boolean; measured: string }>;
        audio?: { integrated?: number; truePeak?: number; range?: number };
        video?: { softFrames?: number; colorfulness?: number; flowMedian?: number; duration?: number };
      };
      const checks = g.checks ?? [];
      const failed = checks.filter((c) => !c.pass);
      for (const f of failed) {
        if (f.id === "motion.sharp" || f.id === "picture.sharpness") {
          if (addRuleUnique(mem, `AUTO-TRAIN SHARP: Phát hiện mờ (${f.measured}) — nâng scale lên native 1080p, bật CAS=0.38 và kiểm tra lại texture DPR.`)) rulesAdded++;
        } else if (f.id === "audio.lufs" || f.id === "audio.peak" || f.id === "audio.lra") {
          if (addRuleUnique(mem, `AUTO-TRAIN AUDIO: Sai chuẩn âm thanh (${f.id}: ${f.measured}) — kiểm tra master-audio.ts giữ -14 LUFS, <= -2 dBTP, LRA >= 4.0 LU.`)) rulesAdded++;
        } else if (f.id === "motion.dead" || f.id === "motion.hold") {
          if (addRuleUnique(mem, `AUTO-TRAIN MOTION: Hình bị đơ (${f.id}: ${f.measured}) — thêm beat hành động & chuyển động camera tracking/dolly mượt <= 2.3s.`)) rulesAdded++;
        } else if (f.id === "layout.beans" || f.id === "layout.light") {
          if (addRuleUnique(mem, `AUTO-TRAIN LAYOUT: Lỗi khung/ánh sáng (${f.id}: ${f.measured}) — kiểm tra framing nhân vật và gắn ball glow:true cho đèn GLB.`)) rulesAdded++;
        }
      }
      const slug = g.slug ?? path.basename(gatePath).replace("-full-gate.json", "");
      mem.runHistory.push({
        version: mem.version,
        date: new Date().toISOString().slice(0, 10),
        slug,
        lufs: g.audio?.integrated ?? null,
        truePeak: g.audio?.truePeak ?? null,
        lra: g.audio?.range ?? null,
        softFrames: g.video?.softFrames ?? null,
        colorfulness: g.video?.colorfulness ?? null,
        flowMedian: g.video?.flowMedian ?? null,
        fullGatePassed: checks.filter((c) => c.pass).length,
        fullGateTotal: checks.length,
        failedIds: failed.map((x) => x.id),
      });
      mem.runHistory = mem.runHistory.slice(-40);
      runsRecorded++;
    } catch {
      // ignore malformed artifact
    }
  }

  for (const vqaPath of walkJson(absDir, "-visual-qa.json")) {
    try {
      const v = JSON.parse(fs.readFileSync(vqaPath, "utf8")) as {
        checks?: Array<{ id: string; pass: boolean; measured: string }>;
        vision?: { s1Defects?: string[] };
      };
      for (const c of (v.checks ?? []).filter((x) => !x.pass)) {
        if (addRuleUnique(mem, `AUTO-TRAIN VISUAL (${c.id}): ${c.measured} — tự động sửa nguyên nhân gốc trước khi render lại.`)) rulesAdded++;
      }
      for (const d of (v.vision?.s1Defects ?? []).slice(0, 2)) {
        if (addRuleUnique(mem, `AUTO-TRAIN VISION-S1: ${d.slice(0, 160)}`)) rulesAdded++;
      }
    } catch {
      // ignore malformed visual qa json
    }
  }

  if (rulesAdded > 0 || runsRecorded > 0) {
    mem.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(MEMORY_PATH), { recursive: true });
    fs.writeFileSync(MEMORY_PATH, JSON.stringify(mem, null, 2) + "\n", "utf8");

    if (fs.existsSync(BRIEFS_PATH)) {
      const briefs = JSON.parse(fs.readFileSync(BRIEFS_PATH, "utf8")) as { styleDirectives?: string[]; updatedAt?: string };
      const existing = new Set((briefs.styleDirectives ?? []).map((s) => s.toLowerCase()));
      const merged = [...(briefs.styleDirectives ?? [])];
      for (const r of mem.learnedRules.slice(0, 4)) {
        if (!existing.has(r.toLowerCase())) {
          merged.unshift(r);
          existing.add(r.toLowerCase());
        }
      }
      briefs.styleDirectives = merged.slice(0, 10);
      briefs.updatedAt = mem.updatedAt;
      fs.writeFileSync(BRIEFS_PATH, JSON.stringify(briefs, null, 2) + "\n", "utf8");
    }
  }
  return { rulesAdded, runsRecorded };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const target = process.argv[2] ?? path.join(REPO_ROOT, "out");
  const res = trainFromOutDir(target);
  console.log(`🧠 Self-Train complete: +${res.rulesAdded} learned rules, ${res.runsRecorded} runs recorded -> state/agent-training-memory.json`);
}
