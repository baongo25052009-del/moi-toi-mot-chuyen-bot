#!/usr/bin/env tsx
// Beanmen v12 — 100 Viral Scripts Bank & Title Quality Scorer CLI
// Gives Muse AI 100 complete, ready-to-produce Vietnamese What-If / VS / Survival / Twist scripts (< 10 min, 16:9)
// keeping 100% Rick's Clips 3D white-head stickmen graphics while applying Giáo Sư Bút's viral storytelling & CTR formula.
//
// Commands:
//   npm run bank -- --list [--cat=1..10]
//   npm run bank -- --view=E001
//   npm run bank -- --export=E001 [--out=stories/e001-moi-nhip-tim-20k.json]
//   npm run bank -- --score-title "Thang máy tầng 13"
//   npm run bank -- --export-markdown=MUSE_100_VIRAL_SCRIPTS_CATALOG.md

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ActorSchema, StorySchema, type Beat, type Shot, type Story } from "../src/schema";
import { SEATED_POSES, STANDING_BREAK_POSES } from "../src/character/poses";
import { CATEGORIES_10, type PropId, type ScriptEpisode } from "./bank/types";
import { EPISODES_01_50 } from "./bank/episodes-01-50";
import { EPISODES_51_100 } from "./bank/episodes-51-100";

type ActorInput = z.input<typeof ActorSchema>;

export { CATEGORIES_10, type ScriptEpisode };

export const ALL_100_EPISODES: ScriptEpisode[] = [...EPISODES_01_50, ...EPISODES_51_100];

// ---------- Automated Viral Title Scorer (rejects boring Muse AI titles < 65!) ----------

export type TitleScoreReport = {
  title: string;
  score: number;
  grade: "S+" | "A" | "B" | "C" | "FAIL";
  passed: boolean;
  hits: string[];
  fixes: string[];
  suggestedRewrite?: string;
};

const HOOK_START_RE = /^(Sẽ Ra Sao Nếu|Nếu Bạn|Chuyện Gì Xảy Ra|Bạn Có Dám|100 Ngày|IQ\s*\d+|1\s+Người|Cả\s+Lớp|Cả\s+Thế\s+Giới|Chỉ\s+Còn|Điều\s+Gì)| Đấu /i;
const HOOK_ANY_RE = /(Sẽ Ra Sao|Nếu Bạn|Nếu |Đấu\s+|VS\b|100 Ngày|00:00|24 Giờ|48 Giờ|7 Ngày|30 Ngày|365 Ngày|Xuyên Không|Vũ Trụ|Thử Thách)/i;
const PERSONAL_OR_CONTRAST_RE = /(Bạn|Cậu|Crush|Đấu|VS|IQ|EQ|1000|Tỷ|Triệu|Nghìn|Ngày|Giờ|Giây|Phút|Vũ Trụ|Zombie|Hầm|Đảo|Thế Giới|Ký Ức|Người Đã Khuất|Tầng 13|Bất Tử|Siêu AI|Học Sinh|Tốc Độ)/i;
const NUMBER_OR_EXTREME_RE = /(\d+|Một|Hai|Mười|Trăm|Nghìn|Triệu|Tỷ|Vĩnh Viễn|Mỗi|Mọi|Tất Cả|Cả Thế Giới|Chỉ Còn|Chỉ Khi|Duy Nhất|Nhất |Cuối Cùng|Đầu Tiên|Bất Tử|Vô Hình|Không Bao Giờ|Biến Mất|Đổi|Mất|Chết|Đọc Được|Nhìn Thấy|Khóa Chặt|Dừng Lại|Đảo Ngược|Điều Khiển|Tự Tách|Bị Hút|Xuyên Về)/i;
const EMOTION_OR_GAP_RE = /(Crush|Suy Nghĩ|Nói Dối|Bí Mật|Phản Bội|Đừng Mở|Tận Thế|Zombie|Người Chết|Người Đã Khuất|Tầng 13|Quên Tên|200 Triệu|Sống Sót|Mắc Kẹt|Kẹt|Cứu|Yêu|Hôn|Gọi|Thở|Trái Đất|Thiên Thần|Ác Quỷ|Tương Lai|Quá Khứ|Thức Tỉnh|Bấm Nút|Trả Giá|Lựa Chọn|Đảo Ngược|Tim|Áo|Bầu Trời|Đại Dương|Sân Trường|Vòng Lặp|Rung Chuông|Shipper|Giấy Ghi|Lạnh|Nóng|Mù|Điếc|Nước|Lửa|Học Sinh|Đề Thi|Điểm|Tiền|Vàng|Kim Cương|Thầy|Cô|Sếp|Bố|Mẹ|Bạn Thân|Kẻ Thù|Thời Tiết|Tâm Trạng|Cười|Quái Vật|Cái Bóng|Quốc Gia|Truyện Tranh|Trà Sữa|Toàn Nữ|Nấu|Lớp Trưởng|Vở Nháp|Hạnh Phúc|Siêu AI|Hệ Thống|Ánh Sáng|Tài Khoản)/i;

export function scoreViralTitle(rawTitle: string): TitleScoreReport {
  const title = rawTitle.trim();
  let score = 0;
  const hits: string[] = [];
  const fixes: string[] = [];

  // 1. Hook formula (+32 pts)
  if (HOOK_START_RE.test(title)) {
    score += 32;
    hits.push("Mở bằng công thức What-If / Đấu Trí / Thử Thách cực mạnh (+32đ)");
  } else if (HOOK_ANY_RE.test(title)) {
    score += 22;
    hits.push("Có từ khóa giả định / đối đầu / thử thách (+22đ)");
  } else {
    fixes.push("THIẾU MÓC WHAT-IF / VS! Đừng viết tên truyện khô khan — hãy mở đầu bằng 'Sẽ Ra Sao Nếu Bạn...', 'Nếu Bạn...', hoặc 'IQ 1000 Đấu...'!");
  }

  // 2. Second-person "Bạn" or strong contrast (+18 pts)
  if (/Bạn/i.test(title)) {
    score += 18;
    hits.push("Gọi thẳng 'Bạn' kéo người xem nhập vai tức thì (+18đ)");
  } else if (PERSONAL_OR_CONTRAST_RE.test(title)) {
    score += 12;
    hits.push("Có nhân vật đối lập / bối cảnh rõ ràng (+12đ)");
    if (/\btôi\b/i.test(title)) {
      score -= 10;
      fixes.push("Đang dùng ngôi 'tôi' xa cách! Đổi 'tôi' -> 'Bạn' để người xem cảm thấy CHÍNH HỌ đang gặp chuyện (tăng CTR +35%)!");
    }
  } else {
    fixes.push("Thiếu đại từ nhập vai 'Bạn' hoặc đối tượng mạnh ('Crush', 'IQ 1000', 'Zombie').");
  }

  // 3. Numbers / extreme rule (+18 pts)
  if (NUMBER_OR_EXTREME_RE.test(title)) {
    score += 18;
    hits.push("Có con số cụ thể / quy luật cực đoan rõ ràng (+18đ)");
  } else {
    fixes.push("Thiếu CON SỐ hoặc QUY LUẬT CỤ THỂ (VD: +20.000đ, 90 ngày, 00:00, 100%, 10 vũ trụ, 50 tỷ)!");
  }

  // 4. Emotional / Curiosity gap (+12 pts)
  if (EMOTION_OR_GAP_RE.test(title)) {
    score += 12;
    hits.push("Chạm cảm xúc / khoảng trống tò mò (Crush, sống còn, bí mật, tiền bạc) (+12đ)");
  } else {
    fixes.push("Thiếu yếu tố cảm xúc / tò mò (Crush, bí mật, cảnh báo 'Đừng Mở', twist sinh tồn).");
  }

  // 5. Punctuation punch (+10 pts)
  if (/[?!]/.test(title)) {
    score += 10;
    hits.push("Có dấu '?' / '!' kích thích phản xạ tò mò muốn bấm (+10đ)");
  } else {
    fixes.push("Kết câu phẳng lỳ không có '?' hoặc '!' — hãy chốt bằng câu hỏi mở khiến não phải bấm xem đáp án!");
  }

  // 6. Length sweet-spot for YouTube 16:9 (+10 pts)
  if (title.length >= 30 && title.length <= 88) {
    score += 10;
    hits.push(`Độ dài vàng ${title.length} ký tự (không bị cắt chữ, đủ bối cảnh) (+10đ)`);
  } else if (title.length >= 24 && title.length <= 100) {
    score += 5;
  } else if (title.length < 24) {
    score -= 15;
    fixes.push(`Quá ngắn (${title.length} ký tự)! Tiêu đề cụt ngủn kiểu tên tập phim truyền hình không ai muốn click — cần 35–75 ký tự.`);
  } else {
    score -= 5;
    fixes.push(`Hơi dài (${title.length} ký tự) — rút gọn dưới 82 ký tự để không bị cắt trên điện thoại.`);
  }

  // 7. Anti-boring double penalty if neither hook nor punctuation
  if (!HOOK_START_RE.test(title) && !HOOK_ANY_RE.test(title) && !/[?!]/.test(title)) {
    score -= 12;
  }

  score = Math.max(0, Math.min(100, score));
  const grade: TitleScoreReport["grade"] =
    score >= 90 ? "S+" : score >= 78 ? "A" : score >= 65 ? "B" : score >= 45 ? "C" : "FAIL";
  const passed = score >= 75;

  const suggestedRewrite = passed
    ? undefined
    : `Sẽ Ra Sao Nếu Bạn Gặp Phải "${title.replace(/[?!.]+$/, "")}" Lúc 00:00 Cùng Crush?`;

  return { title, score, grade, passed, hits, fixes, suggestedRewrite };
}

// ---------- Auto Zero-Dumb-Bug Sync & 1-Click Export (Episode -> 16:9 Story JSON) ----------

const SEATED_TEXT_RE = /(ngồi|trên ghế|ngả lưng|ghế cuối|ghế phụ|cầm lái|vô lăng|lái xe|trên xe buýt)/i;
const STAND_UP_TEXT_RE = /(đứng dậy|đứng lên|bước xuống|bước ra|chạy ra|chạy đi|nhảy lên|đi bộ|bước tới|đứng chờ)/i;
const STANDING_ONLY_TEXT_RE = /(đứng chờ|đứng sững|đứng giữa|bước tới|bước vào|chạy thục mạng|chạy tới|đi bộ|rảo bước)/i;
const HOLD_TEXT_RE = /(cầm tô|đưa cho|cầm bát|cầm đèn|soi đèn|cầm kính lúp|cầm chìa khóa|cầm kiếm|cầm tiền|cầm tờ|cầm điện thoại|cầm tách|cầm ly|cầm cốc|cầm sổ)/i;
const DIALOGUE_TEXT_RE = /[:""“”]|(hỏi|đáp|nói|cười|quát|hét|thì thầm)\s*:/i;

function pickSafeWord(say: string, ratio = 0.45): string | number {
  const words = say.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return 0.9;
  const startIdx = Math.min(words.length - 1, Math.max(1, Math.floor(words.length * ratio)));
  for (let offset = 0; offset < words.length; offset++) {
    const idx = (startIdx + offset) % words.length;
    const cleaned = words[idx].replace(/^[^a-zA-ZÀ-ỹ0-9]+|[^a-zA-ZÀ-ỹ0-9]+$/g, "");
    if (cleaned.length >= 2) return cleaned;
  }
  return 1.1;
}

function detectHoldingProp(say: string, fallback?: PropId): PropId {
  if (/(đèn|soi đèn)/i.test(say)) return "lantern";
  if (/kính lúp/i.test(say)) return "magnifier";
  if (/chìa khóa/i.test(say)) return "key";
  if (/kiếm/i.test(say)) return "sword";
  if (/(tiền|tờ|200 triệu|20\.000|50 tỷ)/i.test(say)) return "moneybill";
  if (/điện thoại/i.test(say)) return "phone";
  if (/(tách|ly|cốc)/i.test(say)) return "cup";
  if (/(sổ|sách|nhật ký)/i.test(say)) return "book";
  if (/(tô|bát)/i.test(say)) return "phobowl";
  return fallback ?? "paper";
}

function makeSafeActorsAndBeats(
  say: string,
  actors: ActorInput[],
  beats: Beat[],
  fallbackProp?: PropId,
): { actors: ActorInput[]; beats: Beat[]; quote?: string } {
  const outActors = actors.map((a) => ({ ...a }));
  let outBeats = beats.map((b) => ({ ...b }));

  const wantsSeated = SEATED_TEXT_RE.test(say) && !STAND_UP_TEXT_RE.test(say);
  const wantsStanding = STANDING_ONLY_TEXT_RE.test(say) && !SEATED_TEXT_RE.test(say);

  if (wantsSeated && outActors.length > 0) {
    const primary = outActors[0];
    primary.seated = true;
    primary.pose = /(lái xe|vô lăng|cầm lái)/i.test(say) ? "drive" : "sit";
    delete primary.moveTo;
    outBeats = outBeats.map((b) => {
      const target = b.actor ?? primary.id;
      if (target === primary.id && b.pose && STANDING_BREAK_POSES.has(b.pose)) {
        return { ...b, pose: "talk" };
      }
      return b;
    });
  } else if (wantsStanding && outActors.length > 0) {
    for (const a of outActors) {
      if (a.pose && SEATED_POSES.has(a.pose)) {
        a.pose = /chạy/i.test(say) ? "run" : "walk";
        a.seated = undefined;
      }
    }
  }

  if (HOLD_TEXT_RE.test(say) && outActors.length > 0 && !outActors.some((a) => a.holding)) {
    outActors[0].holding = detectHoldingProp(say, fallbackProp);
  }

  const quote = DIALOGUE_TEXT_RE.test(say) && outActors.length > 0 ? outActors[0].id : undefined;
  return { actors: outActors, beats: outBeats, quote };
}

function safeNonSeatedPose(pose: NonNullable<ActorInput["pose"]>): NonNullable<ActorInput["pose"]> {
  return SEATED_POSES.has(pose) ? "shockJump" : pose;
}

export function episodeToStory(ep: ScriptEpisode): Story {
  const isVs = !!ep.vs;
  const isHorror = ep.cat === 5 || ep.cat === 7;
  const isLove = ep.cat === 2 || ep.cat === 3;
  const [b0, b1, b2] = ep.biomes;

  const s0Sync = makeSafeActorsAndBeats(
    ep.acts.hook,
    [
      {
        id: "ban",
        x: 0.34,
        z: 0.62,
        pose: safeNonSeatedPose(ep.thumb.leftPose),
        expression: ep.thumb.leftExpr,
        facing: "right",
        holding: ep.thumb.leftHolding,
        holdingLabel: ep.thumb.holdingLabel,
        enter: "pop",
        moveTo: 0.39,
      },
      {
        id: "crush",
        x: 0.68,
        z: 0.56,
        pose: safeNonSeatedPose(ep.thumb.rightPose),
        expression: ep.thumb.rightExpr,
        facing: "left",
        enter: "right",
        moveTo: 0.63,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.hook, 0.5),
        actor: "ban",
        pose: "pointUp",
        expression: "shocked",
        zoom: 1.15,
        sfx: "ding",
      },
    ],
    ep.thumb.leftHolding,
  );

  const s1Sync = makeSafeActorsAndBeats(
    ep.acts.rule,
    [
      {
        id: "ban",
        x: 0.32,
        z: 0.54,
        pose: isVs ? "pointBrain" : ep.cat === 1 ? "checkPocket" : "talk",
        expression: isVs ? "genius" : "surprised",
        facing: "right",
        holding: ep.thumb.leftHolding,
        moveTo: 0.41,
      },
      {
        id: "crush",
        x: 0.68,
        z: 0.52,
        pose: isVs ? "chinSmug" : isLove ? "blushShy" : "lookL",
        expression: isVs ? "smug" : isLove ? "blush" : "happy",
        facing: "left",
        moveTo: 0.60,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.rule, 0.45),
        actor: "crush",
        pose: isVs ? "point" : isLove ? "wave" : "talk",
        expression: isVs ? "cool" : isLove ? "love" : "surprised",
        sfx: "pop",
      },
    ],
    ep.thumb.leftHolding,
  );

  const s2Sync = makeSafeActorsAndBeats(
    ep.acts.crisis,
    [
      {
        id: "ban",
        x: 0.36,
        z: 0.58,
        pose: isHorror ? "shiver" : "freeze",
        expression: isHorror ? "terrified" : "worried",
        facing: "right",
        moveTo: 0.43,
      },
      {
        id: "crush",
        x: 0.65,
        z: 0.52,
        pose: isHorror ? "cower" : "barricade",
        expression: "scared",
        facing: "left",
        moveTo: 0.59,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.crisis, 0.5),
        actor: "ban",
        pose: "facepalm",
        expression: "shocked",
        roll: 6,
        sfx: "gasp",
      },
    ],
    ep.thumb.leftHolding,
  );

  const s3Sync = makeSafeActorsAndBeats(
    ep.acts.dilemmaSay,
    [
      {
        id: "ban",
        x: 0.31,
        z: 0.55,
        pose: "think",
        expression: "determined",
        facing: "right",
        moveTo: 0.38,
      },
      {
        id: "crush",
        x: 0.69,
        z: 0.55,
        pose: isVs ? "crossed" : "reachGlass",
        expression: isVs ? "scheming" : "worried",
        facing: "left",
        moveTo: 0.62,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.dilemmaSay, 0.52),
        actor: "ban",
        pose: "point",
        expression: "determined",
        zoom: 1.12,
        sfx: "tick",
      },
    ],
    ep.thumb.leftHolding,
  );

  const s4Sync = makeSafeActorsAndBeats(
    ep.acts.climax,
    [
      {
        id: "ban",
        x: 0.38,
        z: 0.64,
        pose: isVs ? "accuse" : "protect",
        expression: "determined",
        facing: "right",
        moveTo: 0.45,
      },
      {
        id: "crush",
        x: 0.64,
        z: 0.56,
        pose: isVs ? "jawDrop" : "reachGlass",
        expression: isVs ? "mindBlown" : "cry",
        facing: "left",
        moveTo: 0.57,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.climax, 0.48),
        actor: "ban",
        pose: "armsUp",
        expression: "shocked",
        shake: "impact",
        zoom: 1.18,
        sfx: "impact",
      },
    ],
    ep.thumb.leftHolding,
  );

  const s5Sync = makeSafeActorsAndBeats(
    ep.acts.twist,
    [
      {
        id: "ban",
        x: 0.36,
        z: 0.58,
        pose: "jawDrop",
        expression: "mindBlown",
        facing: "right",
        moveTo: 0.42,
      },
      {
        id: "crush",
        x: 0.62,
        z: 0.58,
        pose: isVs ? "chinSmug" : "blushShy",
        expression: isVs ? "smug" : "love",
        facing: "left",
        moveTo: 0.56,
      },
    ],
    [
      {
        at: pickSafeWord(ep.acts.twist, 0.42),
        actor: "ban",
        pose: "cheer",
        expression: "starstruck",
        fx: "sparkle",
        sfx: "chime",
      },
    ],
    ep.thumb.leftHolding,
  );

  const rawStory = {
    title: ep.title,
    format: "16:9" as const,
    voice: "vi-VN-NamMinhNeural",
    rate: "+18%",
    music: ep.music,
    noTransitionSfx: false,
    loopBack: true,
    thumbnail: {
      headlineWhite: ep.thumb.white,
      headlineAccent: ep.thumb.accent,
      accentColor: "#ffe600",
      mode: ep.thumb.mode,
      location: b0,
      light: ep.light,
      grade: ep.grade,
      badge: ep.acts.crisisBadge,
      callout: ep.thumb.callout,
      leftActor: "ban",
      rightActor: "crush",
      leftPose: ep.thumb.leftPose,
      rightPose: ep.thumb.rightPose,
      leftExpression: ep.thumb.leftExpr,
      rightExpression: ep.thumb.rightExpr,
      leftHolding: ep.thumb.leftHolding,
      holdingLabel: ep.thumb.holdingLabel,
    },
    cast: {
      ban: {
        name: "Bạn",
        color: "#2d7ce6",
        outfit: "hoodie" as const,
        hair: "messy" as const,
        hairColor: "#2a1d15",
        skin: "#ffffff",
        build: "normal" as const,
      },
      crush: isVs
        ? {
            name: ep.vs![1],
            color: "#f5c230",
            outfit: "suit" as const,
            hair: "spiky" as const,
            hairColor: "#1f2937",
            glasses: "square" as const,
            skin: "#ffffff",
            build: "normal" as const,
          }
        : {
            name: "Crush",
            color: "#f5c230",
            outfit: "hoodie" as const,
            hair: "ponytail" as const,
            hairColor: "#3b2314",
            skin: "#ffffff",
            lashes: true,
            build: "skinny" as const,
          },
    },
    shots: [
      {
        say: ep.acts.hook,
        location: b0,
        light: ep.light,
        grade: ep.grade,
        framing: "close" as const,
        focus: "ban",
        camera: "crashZoom" as const,
        lens: "wide" as const,
        camSpeed: 1.35,
        fx: ep.fx,
        sfx: ["whoosh", "gasp"],
        transition: "cut" as const,
        chapter: {
          badge: `TẬP ${ep.id}`,
          title: `${ep.thumb.white} ${ep.thumb.accent}`.trim(),
          subtitle: `${ep.catName} • ~${ep.targetMin} phút`,
          style: ep.thumb.mode === "versus" ? "versus" as const : "survival" as const,
        },
        callout: {
          text: ep.thumb.callout,
          color: "#ffe600",
          target: "ban",
        },
        ...(ep.vs ? { splitLabel: { left: ep.vs[0], right: ep.vs[1], center: "ĐẤU" } } : {}),
        actors: s0Sync.actors,
        beats: s0Sync.beats,
        ...(s0Sync.quote ? { quote: s0Sync.quote } : {}),
      },
      {
        say: ep.acts.rule,
        location: b0,
        light: ep.light,
        grade: ep.grade,
        framing: "medium" as const,
        focus: "ban",
        camera: "orbit" as const,
        lens: "standard" as const,
        camSpeed: 1.25,
        fx: ep.fx.slice(0, 1),
        sfx: ["pop"],
        transition: "whipRight" as const,
        hud: {
          time: ep.hud.timeBadge,
          ...(ep.hud.moneyStart ? { money: ep.hud.moneyStart } : {}),
          ...(ep.hud.moneyDelta ? { moneyDelta: ep.hud.moneyDelta } : {}),
          bars: [
            { label: ep.hud.label1, value: ep.hud.val1, color: "#38bdf8" },
            { label: ep.hud.label2, value: ep.hud.val2, color: "#facc15" },
          ],
        },
        ...(ep.thought ? { thoughtBubble: { text: ep.thought, target: "crush", tint: "#ffe4f0" } } : {}),
        actors: s1Sync.actors,
        beats: s1Sync.beats,
        ...(s1Sync.quote ? { quote: s1Sync.quote } : {}),
      },
      {
        say: ep.acts.crisis,
        location: b1,
        light: isHorror ? "horror_moon" as const : "dramatic" as const,
        grade: isHorror ? "horror_cold" as const : "cinematic" as const,
        framing: "medium" as const,
        focus: "ban",
        camera: "pushIn" as const,
        camAngle: "dutch" as const,
        camRoll: -6,
        camShake: "subtle" as const,
        camSpeed: 1.3,
        fx: ep.fx,
        sfx: ["thunder"],
        transition: "wipePass" as const,
        chapter: {
          badge: ep.acts.crisisBadge,
          title: "BIẾN CỐ BÙNG NỔ!",
          subtitle: `Chi tiết Chekhov: ${ep.acts.chekhov.slice(0, 56)}`,
          style: "countdown" as const,
        },
        hud: {
          time: ep.acts.crisisBadge,
          ...(ep.hud.moneyStart ? { money: ep.hud.moneyStart } : {}),
          bars: [
            { label: ep.hud.label1, value: Math.max(8, Math.round(ep.hud.val1 * 0.32)), color: "#ef4444" },
            { label: ep.hud.label2, value: Math.max(12, Math.round(ep.hud.val2 * 0.48)), color: "#f97316" },
          ],
        },
        actors: s2Sync.actors,
        beats: s2Sync.beats,
        ...(s2Sync.quote ? { quote: s2Sync.quote } : {}),
      },
      {
        say: ep.acts.dilemmaSay,
        location: b1,
        light: ep.light,
        grade: ep.grade,
        framing: "wide" as const,
        focus: "ban",
        camera: "arcRight" as const,
        lens: "wide" as const,
        camSpeed: 1.25,
        fx: [],
        sfx: ["tick"],
        transition: "matchCut" as const,
        choice: {
          prompt: ep.acts.dilemmaPrompt,
          optionA: ep.acts.optA,
          optionB: ep.acts.optB,
          picked: ep.acts.picked,
          revealAt: 2.2,
        },
        ...(ep.vs ? { splitLabel: { left: ep.vs[0], right: ep.vs[1], center: "ĐẤU" } } : {}),
        actors: s3Sync.actors,
        beats: s3Sync.beats,
        ...(s3Sync.quote ? { quote: s3Sync.quote } : {}),
      },
      {
        say: ep.acts.climax,
        location: b2,
        light: "dramatic" as const,
        grade: "teal_orange" as const,
        letterbox: true,
        framing: "close" as const,
        focus: "ban",
        camera: "dollyZoom" as const,
        camAngle: "low" as const,
        camShake: "impact" as const,
        dof: "subtle" as const,
        camSpeed: 1.35,
        fx: [...ep.fx.slice(0, 1), "shockwave"],
        sfx: ["impact"],
        transition: "flash" as const,
        actors: s4Sync.actors,
        beats: s4Sync.beats,
        ...(s4Sync.quote ? { quote: s4Sync.quote } : {}),
      },
      {
        say: ep.acts.twist,
        location: b2,
        light: isHorror ? "dawn" as const : "golden" as const,
        grade: "golden_anime" as const,
        framing: "vast" as const,
        focus: "crush",
        camera: "craneUp" as const,
        lens: "portrait" as const,
        camSpeed: 1.25,
        fx: ["sparkle"],
        sfx: ["chime", "ding"],
        transition: "dissolve" as const,
        chapter: {
          badge: "CÚ TWIST CUỐI",
          title: "SỰ THẬT KHÔNG NGỜ!",
          subtitle: ep.acts.chekhov.slice(0, 68),
          style: "twist" as const,
        },
        callout: {
          text: "BẠN CHỌN A HAY B?!",
          color: "#38bdf8",
          target: "crush",
        },
        ctaOverlay: {
          text: "LIKE & ĐĂNG KÝ ĐỂ XEM TẬP MỚI 19:00!",
          sub: ep.pinnedComment.slice(0, 74),
          startAt: 0.7,
        },
        actors: s5Sync.actors,
        beats: s5Sync.beats,
        ...(s5Sync.quote ? { quote: s5Sync.quote } : {}),
      },
    ] as Shot[],
  };

  return StorySchema.parse(rawStory);
}

// ---------- Markdown Master Catalog Generator (All 100 Scripts) ----------

export function exportAll100Markdown(): string {
  const lines: string[] = [
    "# 🎬 KHO 100 KỊCH BẢN VIRAL HOẠT HÌNH 3D (< 10 PHÚT — 16:9) CHO MUSE AI",
    "",
    "> **Phong cách nội dung:** Chuẩn công thức triệu view kiểu `@GiaoSuBut` (*\"Sẽ Ra Sao Nếu Bạn...\"*, *\"Nếu Bạn...\"*, *\"IQ 1000 Đấu EQ 1000...\"*, twist sâu sắc, mồi bình luận A/B).",
    "> **Phong cách đồ họa:** Giữ **100% 3D người que đầu trắng siêu nét chuẩn Rick's Clips / Beanmen v12 Ultra-Cinema** (TUYỆT ĐỐI không bắt chước nét vẽ 2D đầu đen).",
    "> **Xuất 1 lệnh thành file chạy ngay:** `npm run bank -- --export=E001 --out=stories/e001.json` → `npm run thumb -- stories/e001.json` → `npm run doctor -- --zero-dumb stories/e001.json`.",
    "",
    "## 📊 MỤC LỤC 10 TRỤ CỘT NỘI DUNG (100 TẬP — 20 THÁNG LÊN SÓNG ĐỀU ĐẶN)",
    "",
    "| Nhóm | Chủ Đề Trụ Cột | Mã Tập | Số Tập |",
    "|:---:|---|:---:|:---:|",
  ];

  for (let c = 1; c <= 10; c++) {
    const start = String((c - 1) * 10 + 1).padStart(3, "0");
    const end = String(c * 10).padStart(3, "0");
    lines.push(`| **${c}** | ${CATEGORIES_10[c]} | \`E${start}–E${end}\` | 10 |`);
  }
  lines.push("");

  for (let c = 1; c <= 10; c++) {
    const group = ALL_100_EPISODES.filter((e) => e.cat === c);
    lines.push(`---`, "", `## 🔥 NHÓM ${c}: ${CATEGORIES_10[c].toUpperCase()}`, "");

    for (const e of group) {
      const score = scoreViralTitle(e.title);
      lines.push(
        `### ${e.id}. ${e.title}`,
        `- **Tiêu đề A/B test:** ${e.altTitle} *(Điểm CTR: **${score.score}/100 — ${score.grade}** | Thời lượng mục tiêu: **${e.targetMin} phút**)*`,
        `- **Ảnh bìa 1280×720 (Rick's Clips 3D):** Trắng \`${e.thumb.white}\` + Vàng \`${e.thumb.accent}\` | Nhãn nổi: \`${e.thumb.callout}\` | Chế độ: \`${e.thumb.mode}\` | Pose: \`${e.thumb.leftPose}\` (${e.thumb.leftExpr}) vs \`${e.thumb.rightPose}\` (${e.thumb.rightExpr})${e.thumb.leftHolding ? ` | Cầm: \`${e.thumb.leftHolding}\`` : ""}`,
        `- **3 Bối cảnh 3D (` + "`locations/`" + `):** \`${e.biomes[0]}\` → \`${e.biomes[1]}\` → \`${e.biomes[2]}\` | Ánh sáng: \`${e.light}\` | Màu: \`${e.grade}\` | Nhạc: \`${e.music}\` | VFX: ${e.fx.map((f) => `\`${f}\``).join(", ")}${e.thought ? ` | 💭 Suy nghĩ: *"${e.thought}"*` : ""}${e.vs ? ` | ⚡ VS: \`${e.vs[0]}\` vs \`${e.vs[1]}\`` : ""}`,
        `- **Chi tiết Chekhov (Gài sớm — Nổ cuối):** ${e.acts.chekhov}`,
        `- **6 Hồi Kể Chuyện (Lời Kể Chuẩn < 10 Phút):**`,
        `  1. **[0:00–0:30 Hook Mở Màn]:** ${e.acts.hook}`,
        `  2. **[0:30–2:00 Quy Luật & Thử Nghiệm]:** ${e.acts.rule}`,
        `  3. **[2:00–4:00 Biến Cố — \`${e.acts.crisisBadge}\`]:** ${e.acts.crisis}`,
        `  4. **[4:00–6:00 Ngã Rẽ A/B — \`${e.acts.dilemmaPrompt}\`]:** *(A: ${e.acts.optA} | B: ${e.acts.optB} — Chọn ${e.acts.picked})* ${e.acts.dilemmaSay}`,
        `  5. **[6:00–7:45 Cao Trào Sinh Tử]:** ${e.acts.climax}`,
        `  6. **[7:45–9:00 Cú Twist Cuối]:** ${e.acts.twist}`,
        `- **Bình luận ghim kéo 5x comment:** *"${e.pinnedComment}"*`,
        `- **Lệnh xuất 1-click:** \`npm run bank -- --export=${e.id} --out=stories/${e.id.toLowerCase()}.json\``,
        "",
      );
    }
  }

  return lines.join("\n");
}

// ---------- CLI Entrypoint ----------

function printEpisode(ep: ScriptEpisode) {
  const s = scoreViralTitle(ep.title);
  console.log(`\n🎬 [${ep.id}] ${ep.title}`);
  console.log("═".repeat(78));
  console.log(`📂 Nhóm ${ep.cat}: ${ep.catName} | ⏱️ Mục tiêu: ${ep.targetMin} phút | 🏆 Điểm Tiêu Đề: ${s.score}/100 (${s.grade})`);
  console.log(`🔁 A/B Tiêu đề 2: ${ep.altTitle}`);
  console.log(`🖼️ Ảnh bìa 1280x720: [${ep.thumb.white}] + [${ep.thumb.accent}] | Callout: ${ep.thumb.callout} | Mode: ${ep.thumb.mode}`);
  console.log(`🌍 3 Bối cảnh 3D: ${ep.biomes.join(" -> ")} | Light: ${ep.light} | Grade: ${ep.grade} | FX: [${ep.fx.join(", ")}]`);
  console.log(`🎯 Chi tiết Chekhov: ${ep.acts.chekhov}`);
  console.log(`\n📜 6 HỒI KỂ CHUYỆN (< 10 PHÚT):`);
  console.log(`  1. [0:00-0:30 HOOK]:     ${ep.acts.hook}`);
  console.log(`  2. [0:30-2:00 QUY LUẬT]: ${ep.acts.rule}`);
  console.log(`  3. [2:00-4:00 ${ep.acts.crisisBadge}]:  ${ep.acts.crisis}`);
  console.log(`  4. [4:00-6:00 NGÃ RẼ]:   ${ep.acts.dilemmaPrompt} (A: ${ep.acts.optA} | B: ${ep.acts.optB} -> ${ep.acts.picked})`);
  console.log(`                           ${ep.acts.dilemmaSay}`);
  console.log(`  5. [6:00-7:45 CAO TRÀO]: ${ep.acts.climax}`);
  console.log(`  6. [7:45-9:00 TWIST]:    ${ep.acts.twist}`);
  console.log(`\n💬 Ghim bình luận: "${ep.pinnedComment}"`);
  console.log(`⚡ Xuất thành JSON chạy ngay: npm run bank -- --export=${ep.id} --out=stories/${ep.id.toLowerCase()}.json\n`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(`
🎬 BEANMEN v12 — KHO 100 KỊCH BẢN VIRAL & BỘ CHẤM ĐIỂM TIÊU ĐỀ CHO MUSE AI
═══════════════════════════════════════════════════════════════════════════
Lệnh sử dụng:
  npm run bank -- --list [--cat=1..10]             Xem danh sách 100 tập (hoặc lọc nhóm 1-10)
  npm run bank -- --view=E001                      Xem chi tiết toàn bộ 6 hồi + cảnh + ảnh bìa
  npm run bank -- --export=E001 --out=stories/e001.json   Xuất 1-click thành Story JSON 16:9 chạy ngay!
  npm run bank -- --score-title "Thang máy tầng 13"       Chấm điểm tiêu đề (chặn tiêu đề nhạt < 75đ!)
  npm run bank -- --export-markdown=MUSE_100_VIRAL_SCRIPTS_CATALOG.md  Xuất đủ 100 kịch bản ra Markdown
`);
    return;
  }

  const scoreIdx = args.findIndex((a) => a === "--score-title" || a.startsWith("--score-title="));
  if (scoreIdx !== -1) {
    const raw = args[scoreIdx].includes("=")
      ? args[scoreIdx].split("=").slice(1).join("=")
      : (args[scoreIdx + 1] ?? "");
    const report = scoreViralTitle(raw);
    console.log(`\n🎯 CHẤM ĐIỂM TIÊU ĐỀ VIRAL — "${report.title}"`);
    console.log("═".repeat(74));
    console.log(`🏆 ĐIỂM: ${report.score}/100 — XẾP HẠNG: ${report.grade} ${report.passed ? "✅ ĐẠT CHUẨN ĐĂNG!" : "❌ QUÁ NHẠT — CẤM ĐĂNG!"}`);
    if (report.hits.length) {
      console.log("\n✅ Điểm mạnh:");
      report.hits.forEach((h) => console.log("   • " + h));
    }
    if (report.fixes.length) {
      console.log("\n🚨 Lỗi khiến KHÔNG AI BẤM XEM (cần sửa ngay):");
      report.fixes.forEach((f) => console.log("   • " + f));
    }
    if (report.suggestedRewrite) {
      console.log(`\n✨ Gợi ý viết lại chuẩn triệu view:\n   👉 "${report.suggestedRewrite}"`);
    }
    console.log("");
    if (!report.passed) process.exitCode = 1;
    return;
  }

  const mdArg = args.find((a) => a.startsWith("--export-markdown="));
  if (mdArg) {
    const outPath = path.resolve(mdArg.split("=").slice(1).join("="));
    fs.writeFileSync(outPath, exportAll100Markdown(), "utf8");
    console.log(`✅ Đã xuất ĐỦ ${ALL_100_EPISODES.length} kịch bản hoàn chỉnh ra: ${outPath}`);
    return;
  }

  const viewArg = args.find((a) => a.startsWith("--view="));
  if (viewArg) {
    const id = viewArg.split("=")[1].toUpperCase();
    const ep = ALL_100_EPISODES.find((e) => e.id === id);
    if (!ep) {
      console.error(`❌ Không tìm thấy mã tập '${id}'. Hãy chọn từ E001 đến E100.`);
      process.exit(1);
    }
    printEpisode(ep);
    return;
  }

  const exportArg = args.find((a) => a.startsWith("--export="));
  if (exportArg) {
    const id = exportArg.split("=")[1].toUpperCase();
    const ep = ALL_100_EPISODES.find((e) => e.id === id);
    if (!ep) {
      console.error(`❌ Không tìm thấy mã tập '${id}'. Hãy chọn từ E001 đến E100.`);
      process.exit(1);
    }
    const outArg = args.find((a) => a.startsWith("--out="));
    const outPath = path.resolve(outArg ? outArg.split("=").slice(1).join("=") : `stories/${id.toLowerCase()}.json`);
    const story = episodeToStory(ep);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(story, null, 2) + "\n", "utf8");
    console.log(`✅ Đã xuất [${ep.id}] "${ep.title}" -> ${outPath}`);
    console.log(`   👉 Bước tiếp theo:`);
    console.log(`      1) Kiểm tra 0 lỗi ngớ ngẩn: npm run doctor -- --zero-dumb ${path.relative(process.cwd(), outPath)}`);
    console.log(`      2) Tạo ảnh bìa 1280x720:    npm run thumb -- ${path.relative(process.cwd(), outPath)}`);
    console.log(`      3) Dựng video 16:9 1080p:   npm run make -- ${path.relative(process.cwd(), outPath)}`);
    return;
  }

  if (args.includes("--list")) {
    const catArg = args.find((a) => a.startsWith("--cat="));
    const catNum = catArg ? Number(catArg.split("=")[1]) : null;
    const list = catNum ? ALL_100_EPISODES.filter((e) => e.cat === catNum) : ALL_100_EPISODES;
    console.log(`\n📚 KHO 100 KỊCH BẢN VIRAL BEANMEN v12 (${list.length} tập${catNum ? ` — Nhóm ${catNum}: ${CATEGORIES_10[catNum]}` : ""})`);
    console.log("═".repeat(94));
    for (const e of list) {
      const s = scoreViralTitle(e.title);
      console.log(`${e.id} [${s.score}đ/${s.grade}] (${e.targetMin.toFixed(1)}p) | ${e.title}`);
      console.log(`     🌍 ${e.biomes[0]} | 🖼️ [${e.thumb.white} ${e.thumb.accent}] (${e.thumb.callout})`);
    }
    console.log("");
    return;
  }

  console.error(`❌ Cờ không hợp lệ. Chạy 'npm run bank -- --help' để xem hướng dẫn.`);
  process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
