#!/usr/bin/env tsx
// v43 Closed-Loop Technical + Audience Performance Self-Training Brain for Mỗi Tối Một Chuyện Agents
// Learns from BOTH:
//   1. Technical QA artifacts (`out/*-full-gate.json`, `out/*-visual-qa.json`) -> sharp/audio/motion/layout rules
//   2. REAL YouTube audience performance (`state/trending-topics.json` ownChannelTop + `state/published-history.json`)
//      -> genrePerformance, winningHookPatterns, recommendedGenreWeights (epsilon-greedy bandit!)
// Updates:
//   - state/agent-training-memory.json (v43 schema, 100% backward compatible!)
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
const TRENDS_PATH = path.join(REPO_ROOT, "state", "trending-topics.json");

export type GenrePerf = {
  count: number;
  avgViews: number;
  avgLikes: number;
  score: number;
};

export type TrainingMemory = {
  version: string;
  updatedAt: string;
  qualityTargets: Record<string, number>;
  learnedRules: string[];
  bannedCliches: string[];
  asrLoanwordAliases: Record<string, string>;
  genrePerformance?: Record<string, GenrePerf>;
  winningHookPatterns?: Array<{ pattern: string; avgViews: number; sampleTitle: string }>;
  recommendedGenreWeights?: Record<string, number>;
  critiqueHistory?: Array<{ date: string; title: string; score: number; grade: string; weaknesses: string[] }>;
  runHistory: Array<Record<string, unknown>>;
};

export function loadTrainingMemory(): TrainingMemory {
  if (!fs.existsSync(MEMORY_PATH)) {
    return {
      version: "v43",
      updatedAt: new Date().toISOString(),
      qualityTargets: { width: 1080, height: 1920, fps: 60, laplacianSharpnessMin: 120, lufs: -14, truePeakMax: -2, lraMin: 4 },
      learnedRules: [],
      bannedCliches: [],
      asrLoanwordAliases: {},
      genrePerformance: {},
      winningHookPatterns: [],
      recommendedGenreWeights: {},
      critiqueHistory: [],
      runHistory: [],
    };
  }
  return JSON.parse(fs.readFileSync(MEMORY_PATH, "utf8")) as TrainingMemory;
}

function addRuleUnique(mem: TrainingMemory, rule: string): boolean {
  const norm = rule.trim().toLowerCase();
  if (!norm || mem.learnedRules.some((r) => r.trim().toLowerCase() === norm)) return false;
  mem.learnedRules.unshift(rule.trim());
  mem.learnedRules = mem.learnedRules.slice(0, 24);
  return true;
}

function classifyTitleHookPattern(title: string): string {
  const t = title.toLowerCase();
  if (/sẽ ra sao nếu/.test(t)) return "Sẽ Ra Sao Nếu ...?";
  if (/chuyện gì xảy ra khi/.test(t)) return "Chuyện Gì Xảy Ra Khi ...?";
  if (/tại sao|vì sao/.test(t)) return "Tại Sao / Vì Sao ...?";
  if (/^đừng /.test(t.trim())) return "Đừng [Hành Động] Lúc ...";
  if (/bí ẩn/.test(t)) return "Bí Ẩn [Sự Vật Kỳ Lạ]";
  if (/đấu |vs /i.test(t)) return "[A] Đấu [B]: Ai Thắng?";
  return "Khác / Kể trực diện";
}

/** Learns real genre weights & winning Vietnamese title hook formulas from ownChannelTop YouTube stats. */
export function trainFromAudienceStats(
  mem: TrainingMemory,
  ownTop: Array<{ title?: string; genre?: string; views?: number; likes?: number }>,
): { updated: boolean; topGenre: string | null } {
  if (!ownTop.length) return { updated: false, topGenre: null };

  const byGenre = new Map<string, { n: number; views: number; likes: number }>();
  const byPattern = new Map<string, { n: number; views: number; sample: string }>();

  for (const v of ownTop) {
    const g = String(v.genre || "whatif");
    const views = Math.max(0, Number(v.views) || 0);
    const likes = Math.max(0, Number(v.likes) || 0);
    const prevG = byGenre.get(g) ?? { n: 0, views: 0, likes: 0 };
    prevG.n += 1;
    prevG.views += views;
    prevG.likes += likes;
    byGenre.set(g, prevG);

    const pat = classifyTitleHookPattern(String(v.title || ""));
    const prevP = byPattern.get(pat) ?? { n: 0, views: 0, sample: String(v.title || "") };
    prevP.n += 1;
    prevP.views += views;
    if (views >= prevP.views / prevP.n) prevP.sample = String(v.title || "");
    byPattern.set(pat, prevP);
  }

  const genrePerf: Record<string, GenrePerf> = {};
  let maxScore = 1;
  for (const [g, d] of byGenre.entries()) {
    const avgViews = Math.round(d.views / d.n);
    const avgLikes = Number((d.likes / d.n).toFixed(1));
    const score = Math.round(avgViews + avgLikes * 45);
    genrePerf[g] = { count: d.n, avgViews, avgLikes, score };
    if (score > maxScore) maxScore = score;
  }

  const weights: Record<string, number> = {};
  let topGenre: string | null = null;
  let topScore = -1;
  for (const [g, p] of Object.entries(genrePerf)) {
    // Epsilon-greedy smoothed weight in [0.6, 1.5] so weak genres still explore occasionally
    weights[g] = Number((0.6 + (p.score / maxScore) * 0.9).toFixed(2));
    if (p.score > topScore) {
      topScore = p.score;
      topGenre = g;
    }
  }

  const winningHooks = [...byPattern.entries()]
    .map(([pattern, d]) => ({ pattern, avgViews: Math.round(d.views / d.n), sampleTitle: d.sample }))
    .sort((a, b) => b.avgViews - a.avgViews)
    .slice(0, 5);

  mem.version = "v43";
  mem.genrePerformance = genrePerf;
  mem.winningHookPatterns = winningHooks;
  mem.recommendedGenreWeights = weights;
  if (topGenre && winningHooks[0]) {
    addRuleUnique(
      mem,
      `AUTO-TRAIN AUDIENCE (v43): Chủ đề "${topGenre}" (${genrePerf[topGenre].avgViews} views TB) và mở đầu "${winningHooks[0].pattern}" (${winningHooks[0].avgViews} views TB) đang hút người xem nhất trên kênh.`,
    );
  }
  return { updated: true, topGenre };
}

/** Records a Story Critic evaluation inside agent-training-memory.json so storytelling improves measurably. */
export function recordCritiqueScore(entry: { title: string; score: number; grade: string; weaknesses: string[] }): void {
  try {
    const mem = loadTrainingMemory();
    mem.critiqueHistory = [
      ...(mem.critiqueHistory ?? []),
      { date: new Date().toISOString().slice(0, 10), title: entry.title.slice(0, 80), score: entry.score, grade: entry.grade, weaknesses: entry.weaknesses.slice(0, 4) },
    ].slice(-30);
    mem.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(MEMORY_PATH), { recursive: true });
    fs.writeFileSync(MEMORY_PATH, JSON.stringify(mem, null, 2) + "\n", "utf8");
  } catch {
    // non-fatal
  }
}

export function trainFromOutDir(targetDir: string): { rulesAdded: number; runsRecorded: number; audienceUpdated: boolean } {
  const absDir = path.resolve(targetDir);
  const mem = loadTrainingMemory();
  let rulesAdded = 0;
  let runsRecorded = 0;
  let audienceUpdated = false;

  // 1. Always refresh audience learning from state/trending-topics.json ownChannelTop
  if (fs.existsSync(TRENDS_PATH)) {
    try {
      const tr = JSON.parse(fs.readFileSync(TRENDS_PATH, "utf8")) as {
        ownChannelTop?: Array<{ title?: string; genre?: string; views?: number; likes?: number }>;
      };
      const aud = trainFromAudienceStats(mem, tr.ownChannelTop ?? []);
      audienceUpdated = aud.updated;
    } catch {
      // ignore malformed trends json
    }
  }

  // 2. Learn from QA artifacts when `out/` exists
  if (fs.existsSync(absDir)) {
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
        const today = new Date().toISOString().slice(0, 10);
        const passed = checks.filter((c) => c.pass).length;
        const already = mem.runHistory.some(
          (r) => r.slug === slug && r.date === today && r.fullGatePassed === passed,
        );
        if (!already) {
          mem.runHistory.push({
            version: mem.version,
            date: today,
            slug,
            lufs: g.audio?.integrated ?? null,
            truePeak: g.audio?.truePeak ?? null,
            lra: g.audio?.range ?? null,
            softFrames: g.video?.softFrames ?? null,
            colorfulness: g.video?.colorfulness ?? null,
            flowMedian: g.video?.flowMedian ?? null,
            fullGatePassed: passed,
            fullGateTotal: checks.length,
            failedIds: failed.map((x) => x.id),
          });
          mem.runHistory = mem.runHistory.slice(-40);
          runsRecorded++;
        }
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
  }

  if (rulesAdded > 0 || runsRecorded > 0 || audienceUpdated) {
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
  return { rulesAdded, runsRecorded, audienceUpdated };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const target = process.argv[2] ?? path.join(REPO_ROOT, "out");
  const res = trainFromOutDir(target);
  console.log(`🧠 Self-Train v43 complete: +${res.rulesAdded} rules, ${res.runsRecorded} runs, audienceUpdated=${res.audienceUpdated} -> state/agent-training-memory.json`);
}
