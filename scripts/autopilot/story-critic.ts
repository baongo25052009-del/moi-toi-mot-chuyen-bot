#!/usr/bin/env tsx
// v43 Multi-Dimensional Showrunner Story Critic & Best-of-N Brain (0-VND, Instant CPU Execution)
// Grades every episode across 7 real viral & cinematic dimensions (0-100 score) BEFORE rendering:
//   1. hookStrength       - strong curiosity/conflict opening in shot 1 (<=18 words, zero dull intro)
//   2. antiCliche         - blocks banned cliches & repetitive titles vs recent channel history
//   3. roleStorytelling   - rewards vivid role descriptors ("tên trộm", "lão thợ rèn", ...) vs repeated proper names
//   4. visualActionSync   - verifies beats/events/props/crowd match narrated action verbs 1:1
//   5. cameraCinema       - checks >=4 distinct camAngle & camera moves, no boring consecutive clones
//   6. pacingTwist        - checks >=120 words (>=45s), payoff/twist cues, and pre-climax silence drop
//   7. worldMoodFxSynergy - rewards freshly evolved auto_* worlds, custom 2.5D FX, and custom moods

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CUSTOM_FX_REGISTRY } from "../../src/extensions/custom-fx";
import { CUSTOM_MOODS } from "../../src/extensions/custom-moods";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export type CriticStory = {
  title?: string;
  genre?: string;
  music?: string;
  shots?: Array<{
    say?: string;
    location?: string;
    light?: string;
    grade?: string;
    framing?: string;
    camera?: string;
    camAngle?: string;
    fx?: string[];
    sfx?: string[];
    crowd?: unknown;
    actors?: Array<{ id?: string; pose?: string; expression?: string; moveTo?: unknown }>;
    props?: Array<{ id?: string; type?: string }>;
    beats?: unknown[];
    events?: unknown[];
    silenceDrop?: boolean | number;
  }>;
};

export type CriticReport = {
  totalScore: number;
  grade: "S" | "A" | "B" | "C" | "D";
  pass: boolean;
  dimensions: {
    hookStrength: number;
    antiCliche: number;
    roleStorytelling: number;
    visualActionSync: number;
    cameraCinema: number;
    pacingTwist: number;
    worldMoodFxSynergy: number;
  };
  weaknesses: string[];
  rewriteAdvice: string[];
};

const BORING_INTRO_RE = /^(xin chào|hôm nay|chúng ta sẽ|mình sẽ kể|câu chuyện hôm nay|trong video này)/i;
const HOOK_POWER_RE = /(sẽ ra sao|chuyện gì xảy ra|đừng bao giờ|tại sao|vì sao|bí ẩn|bỗng|đột nhiên|chỉ trong|một luật|không ai ngờ|bật tung|đánh cắp|biến mất|đảo ngược)/i;
const TWIST_CUE_RE = /(hóa ra|ai ngờ|ngược lại|không phải|bất ngờ|sự thật|mới phát hiện|thật ra|lật kèo|chính là|cú ngoặt|nhầm to|bị lừa)/i;
const ROLE_WORD_RE = /\b(tên trộm|lão thợ rèn|viên cảnh sát|ông trọng tài|thanh niên|chủ quán|bà bán|vị khách|thám tử|bác tài|cô giáo|cậu học trò|người gác|lão chủ|phi hành gia|nhà khoa học|kẻ lạ mặt|tên móc túi|anh shipper|ông lão)\b/gi;
const ACTION_VERB_RE = /\b(chạy|lao|phóng|nhảy|mở|đóng|bật|tắt|ném|giật|chụp|ngã|sụp|trao|cầm|đập|trượt|đuổi|trốn|quay|đẩy|kéo|lẻn|rơi|bay)\b/i;
const CROWD_MENTION_RE = /\b(giải chạy|marathon|đám đông|cả phố|chợ đêm|khán giả|hàng trăm người|đoàn người|đường đua)\b/i;

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

const jaccard = (a: string, b: string): number => {
  const sa = new Set(norm(a).split(" ").filter((w) => w.length >= 2));
  const sb = new Set(norm(b).split(" ").filter((w) => w.length >= 2));
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
};

export function critiqueStory(
  story: CriticStory,
  ctx: { recentTitles?: string[]; bannedCliches?: string[] } = {},
): CriticReport {
  const shots = Array.isArray(story.shots) ? story.shots : [];
  const weaknesses: string[] = [];
  const rewriteAdvice: string[] = [];

  const title = String(story.title ?? "");
  const allText = `${title} ${shots.map((s) => s.say ?? "").join(" ")}`;
  const words = shots.reduce((acc, s) => acc + String(s.say ?? "").trim().split(/\s+/).filter(Boolean).length, 0);

  // 1. Hook Strength (0-100)
  const s1Say = String(shots[0]?.say ?? "").trim();
  const s1Words = s1Say.split(/\s+/).filter(Boolean).length;
  let hookStrength = 55;
  if (BORING_INTRO_RE.test(s1Say)) {
    hookStrength -= 35;
    weaknesses.push("Mở đầu chậm/giới thiệu sáo rỗng");
    rewriteAdvice.push("Cắt lời chào ở cảnh 1 — ném thẳng vào biến cố hoặc câu hỏi tò mò trong <= 16 từ.");
  }
  if (HOOK_POWER_RE.test(s1Say) || HOOK_POWER_RE.test(title)) hookStrength += 30;
  if (s1Words >= 6 && s1Words <= 20) hookStrength += 15;
  else if (s1Words > 26) {
    hookStrength -= 15;
    weaknesses.push(`Câu mở đầu hơi dài (${s1Words} từ)`);
    rewriteAdvice.push("Rút gọn câu cảnh 1 xuống 10–18 từ để bắt người xem trong 3 giây đầu.");
  }
  hookStrength = Math.max(0, Math.min(100, hookStrength));

  // 2. Anti-Cliche & Anti-Repetition (0-100)
  const bans = ctx.bannedCliches ?? [];
  let antiCliche = 100;
  const lowAll = allText.toLowerCase();
  for (const ban of bans) {
    if (ban && lowAll.includes(ban.toLowerCase())) {
      antiCliche -= 35;
      weaknesses.push(`Dính mô-típ cũ bị cấm: "${ban}"`);
      rewriteAdvice.push(`Thay hoàn toàn ý "${ban}" bằng tình huống đời thường hoặc cú twist mới.`);
    }
  }
  let maxSim = 0;
  for (const rt of ctx.recentTitles ?? []) {
    const sim = jaccard(title, rt);
    if (sim > maxSim) maxSim = sim;
  }
  if (maxSim >= 0.55) {
    antiCliche -= 30;
    weaknesses.push(`Tiêu đề gần giống tập cũ (độ trùng ${(maxSim * 100).toFixed(0)}%)`);
    rewriteAdvice.push("Đổi góc nhìn và bối cảnh để khác hẳn các tập đã đăng gần đây.");
  } else if (maxSim >= 0.38) {
    antiCliche -= 12;
  }
  antiCliche = Math.max(0, Math.min(100, antiCliche));

  // 3. Role Storytelling vs Proper Name Spam (0-100)
  let roleStorytelling = 68;
  const roleMatches = allText.match(ROLE_WORD_RE) ?? [];
  if (roleMatches.length >= 4) roleStorytelling += 32;
  else if (roleMatches.length >= 2) roleStorytelling += 18;
  else {
    weaknesses.push("Ít dùng danh xưng vai trò sinh động");
    rewriteAdvice.push('Gọi nhân vật theo vai trò hài hước ("tên trộm", "lão thợ rèn", "vị khách láu cá") thay vì lặp tên riêng.');
  }
  // Detect repeated Vietnamese capitalized name tokens mid-sentence (simple heuristic)
  const midCapCounts = new Map<string, number>();
  for (const sh of shots) {
    const toks = String(sh.say ?? "").split(/\s+/).slice(1);
    for (const t of toks) {
      const clean = t.replace(/[^A-Za-zÀ-ỹ]/g, "");
      if (clean.length >= 2 && clean.length <= 6 && /^[A-ZĐ]/.test(clean) && !/^(AI|VN|IQ|EQ|TP|HCM)$/.test(clean)) {
        midCapCounts.set(clean, (midCapCounts.get(clean) ?? 0) + 1);
      }
    }
  }
  const maxNameSpam = Math.max(0, ...midCapCounts.values());
  if (maxNameSpam >= 7) {
    roleStorytelling -= 28;
    weaknesses.push(`Lặp tên riêng quá nhiều (${maxNameSpam} lần)`);
  } else if (maxNameSpam >= 5) {
    roleStorytelling -= 12;
  }
  roleStorytelling = Math.max(0, Math.min(100, roleStorytelling));

  // 4. Visual-Action-to-Narration Sync (0-100)
  let syncHits = 0;
  let actionShots = 0;
  let crowdMiss = 0;
  for (const sh of shots) {
    const say = String(sh.say ?? "");
    const hasMotion =
      (sh.beats?.length ?? 0) > 0 ||
      (sh.events?.length ?? 0) > 0 ||
      (sh.actors ?? []).some((a) => Boolean(a.moveTo));
    if (ACTION_VERB_RE.test(say)) {
      actionShots++;
      if (hasMotion) syncHits++;
    } else if (hasMotion) {
      syncHits += 0.5;
    }
    if (CROWD_MENTION_RE.test(say) && !sh.crowd) crowdMiss++;
  }
  let visualActionSync = actionShots > 0 ? Math.round((Math.min(actionShots, syncHits) / actionShots) * 90) + 10 : 65;
  if (crowdMiss > 0) {
    visualActionSync -= Math.min(30, crowdMiss * 15);
    weaknesses.push(`${crowdMiss} cảnh nhắc đám đông/giải chạy nhưng thiếu shot.crowd`);
    rewriteAdvice.push("Gắn `crowd` vào mọi cảnh nói tới giải chạy, chợ đêm, khán giả hay cả phố.");
  }
  if (visualActionSync < 70) {
    rewriteAdvice.push("Thêm `beats` hoặc `events` đúng từ động từ hành động ở mỗi cảnh kể chuyện.");
  }
  visualActionSync = Math.max(0, Math.min(100, visualActionSync));

  // 5. Camera Cinematography Diversity (0-100)
  const angles = new Set(shots.map((s) => s.camAngle || "eye"));
  const moves = new Set(shots.map((s) => s.camera || "static"));
  let dupRuns = 0;
  for (let i = 1; i < shots.length; i++) {
    if (
      (shots[i].framing || "") === (shots[i - 1].framing || "") &&
      (shots[i].camAngle || "eye") === (shots[i - 1].camAngle || "eye") &&
      (shots[i].camera || "") === (shots[i - 1].camera || "")
    ) {
      dupRuns++;
    }
  }
  let cameraCinema = Math.min(45, angles.size * 10) + Math.min(45, moves.size * 10) + 10 - dupRuns * 12;
  if (angles.size < 4) {
    weaknesses.push(`Ít góc quay (${angles.size} góc)`);
    rewriteAdvice.push("Đa dạng hóa tối thiểu 4 góc quay: eye / low / high / worm / bird / dutch / ots.");
  }
  cameraCinema = Math.max(0, Math.min(100, cameraCinema));

  // 6. Pacing & Twist Payoff (0-100)
  const tailText = shots.slice(-2).map((s) => s.say ?? "").join(" ");
  let pacingTwist = 50;
  if (words >= 120 && words <= 215) pacingTwist += 25;
  else if (words < 105) {
    pacingTwist -= 20;
    weaknesses.push(`Kịch bản hơi ngắn (${words} từ, nguy cơ < 45 giây)`);
    rewriteAdvice.push("Mở rộng lên 130–185 từ để video đủ 46–60 giây và câu chuyện tròn trịa.");
  }
  if (TWIST_CUE_RE.test(tailText)) pacingTwist += 20;
  else {
    weaknesses.push("Đoạn kết thiếu cú ngoặt bất ngờ rõ nét");
    rewriteAdvice.push('Bổ sung cú lật kèo rõ ở 2 cảnh cuối (ví dụ: "Hóa ra...", "Ai ngờ...").');
  }
  if (shots.some((s) => Boolean(s.silenceDrop))) pacingTwist += 5;
  pacingTwist = Math.max(0, Math.min(100, pacingTwist));

  // 7. World, Mood & Custom 2.5D FX Synergy (0-100)
  const customFxKeys = new Set(Object.keys(CUSTOM_FX_REGISTRY));
  const customMoodKeys = new Set(Object.keys(CUSTOM_MOODS));
  const usesAutoWorld = shots.some((s) => String(s.location ?? "").startsWith("auto_"));
  const usesCustomFx = shots.some((s) => (s.fx ?? []).some((f) => customFxKeys.has(f)));
  const usesCustomMood = shots.some((s) => customMoodKeys.has(String(s.light ?? "")) || customMoodKeys.has(String(s.grade ?? "")));
  const distinctLocs = new Set(shots.map((s) => s.location).filter(Boolean)).size;
  let worldMoodFxSynergy = 55;
  if (usesAutoWorld) worldMoodFxSynergy += 20;
  if (usesCustomFx) worldMoodFxSynergy += 15;
  if (usesCustomMood) worldMoodFxSynergy += 10;
  if (distinctLocs >= 1 && distinctLocs <= 3) worldMoodFxSynergy += 5;
  else if (distinctLocs > 4) {
    worldMoodFxSynergy -= 15;
    weaknesses.push(`Đổi bối cảnh quá rời rạc (${distinctLocs} địa điểm khác nhau)`);
  }
  worldMoodFxSynergy = Math.max(0, Math.min(100, worldMoodFxSynergy));

  const totalScore = Math.round(
    hookStrength * 0.20 +
      antiCliche * 0.18 +
      roleStorytelling * 0.12 +
      visualActionSync * 0.18 +
      cameraCinema * 0.14 +
      pacingTwist * 0.12 +
      worldMoodFxSynergy * 0.06,
  );
  const grade: CriticReport["grade"] =
    totalScore >= 90 ? "S" : totalScore >= 80 ? "A" : totalScore >= 70 ? "B" : totalScore >= 58 ? "C" : "D";

  return {
    totalScore,
    grade,
    pass: totalScore >= 70 && antiCliche >= 65 && hookStrength >= 55,
    dimensions: {
      hookStrength,
      antiCliche,
      roleStorytelling,
      visualActionSync,
      cameraCinema,
      pacingTwist,
      worldMoodFxSynergy,
    },
    weaknesses,
    rewriteAdvice,
  };
}

export function selectBestCandidate<T extends CriticStory>(
  candidates: T[],
  ctx: { recentTitles?: string[]; bannedCliches?: string[] } = {},
): { best: T; report: CriticReport; ranking: Array<{ index: number; score: number; grade: string }> } {
  if (!candidates.length) throw new Error("selectBestCandidate called with empty list");
  const scored = candidates.map((story, index) => ({
    index,
    story,
    report: critiqueStory(story, ctx),
  }));
  scored.sort((a, b) => b.report.totalScore - a.report.totalScore);
  return {
    best: scored[0].story,
    report: scored[0].report,
    ranking: scored.map((s) => ({ index: s.index, score: s.report.totalScore, grade: s.report.grade })),
  };
}

export function buildCriticRewritePrompt(report: CriticReport): string {
  if (report.weaknesses.length === 0) return "";
  return [
    `PHÊ BÌNH TỪ SHOWRUNNER AI (điểm hiện tại: ${report.totalScore}/100, hạng ${report.grade}):`,
    ...report.weaknesses.map((w) => `- Điểm yếu: ${w}`),
    ...report.rewriteAdvice.map((a) => `- Cách sửa bắt buộc: ${a}`),
  ].join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const storyArg = process.argv[2];
  if (!storyArg) {
    console.error("usage: npx tsx scripts/autopilot/story-critic.ts <story.json>");
    process.exit(1);
  }
  const story = JSON.parse(fs.readFileSync(path.resolve(storyArg), "utf8")) as CriticStory;
  let bannedCliches: string[] = [];
  let recentTitles: string[] = [];
  try {
    const mem = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "state/agent-training-memory.json"), "utf8")) as { bannedCliches?: string[] };
    bannedCliches = mem.bannedCliches ?? [];
  } catch {}
  try {
    const hist = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "state/published-history.json"), "utf8")) as { entries?: Array<{ title?: string }> };
    recentTitles = (hist.entries ?? []).slice(-16).map((e) => e.title ?? "").filter(Boolean);
  } catch {}
  console.log(JSON.stringify(critiqueStory(story, { bannedCliches, recentTitles }), null, 2));
}
