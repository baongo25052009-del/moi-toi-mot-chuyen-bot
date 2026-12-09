import type { COLOR_GRADES, EXPRESSIONS, FX, LIGHT_PRESETS, MUSIC, POSES, PROPS } from "../../src/catalog";

export type PoseId = (typeof POSES)[number];
export type ExprId = (typeof EXPRESSIONS)[number];
export type PropId = (typeof PROPS)[number];
export type FxId = (typeof FX)[number];
export type LightId = (typeof LIGHT_PRESETS)[number];
export type GradeId = (typeof COLOR_GRADES)[number];
export type MusicId = (typeof MUSIC)[number];

export type ScriptEpisode = {
  id: string; // E001 .. E100
  cat: number; // 1 .. 10
  catName: string;
  title: string;
  altTitle: string;
  targetMin: number; // strictly < 10 (6.5 .. 9.5)
  biomes: [string, string, string];
  light: LightId;
  grade: GradeId;
  music: MusicId;
  fx: FxId[];
  thumb: {
    white: string;
    accent: string;
    callout: string;
    mode: "twist" | "versus" | "survival" | "dilemma";
    leftPose: PoseId;
    rightPose: PoseId;
    leftExpr: ExprId;
    rightExpr: ExprId;
    leftHolding?: PropId;
    holdingLabel?: string;
  };
  thought?: string;
  vs?: [string, string];
  hud: {
    timeBadge: string;
    moneyStart?: string;
    moneyDelta?: string;
    label1: string;
    val1: number;
    label2: string;
    val2: number;
  };
  acts: {
    hook: string; // 0:00-0:30 Cold open
    rule: string; // 0:30-2:00 Rule & funny/exciting test
    crisisBadge: string; // e.g. "NGÀY 19", "PHÚT 19", "TẦNG 13", "HIỆP 02"
    crisis: string; // 2:00-4:00 Escalation & dark side
    dilemmaPrompt: string;
    optA: string;
    optB: string;
    picked: "A" | "B";
    dilemmaSay: string; // 4:00-6:00 Midpoint A/B dilemma
    climax: string; // 6:00-7:45 Despair / peak tension
    twist: string; // 7:45-9:00 Unforgettable plot twist + comment bait
    chekhov: string; // Tiny detail planted early that blows minds at the end
  };
  pinnedComment: string;
};

export const CATEGORIES_10: Record<number, string> = {
  1: "Siêu Năng Lực Kiếm Tiền & Quy Luật Kỳ Lạ",
  2: "Crush, Đọc Suy Nghĩ & Lãng Mạn Dở Khóc Dở Cười",
  3: "Sinh Tồn Kẹt Cùng Crush Có Đồng Hồ Đếm Ngược",
  4: "Đại Dương, Sinh Học & Năng Lực Phá Luật Vật Lý",
  5: "Tận Thế Zombie & Thảm Họa + Twist Cảm Xúc",
  6: "Đấu Trí Cực Đoan (VS — Chia Phe Tranh Luận)",
  7: "Kinh Dị Tâm Lý & Bí Ẩn Đêm Khuya (Nâng Cấp Từ Muse AI)",
  8: "Xuyên Không, Đa Vũ Trụ & Vòng Lặp Thời Gian",
  9: "Học Đường Đảo Ngược & Hài Xàm Có Cốt Truyện Chặt",
  10: "Thử Thách 100 Ngày & Tiền Tỷ Đánh Đổi Đạo Đức",
};

/** Compact ergonomic helper so every single one of 100 bespoke scripts stays clean & type-checked. */
export const ep = (
  id: string,
  cat: number,
  title: string,
  altTitle: string,
  targetMin: number,
  biomes: [string, string, string],
  look: [LightId, GradeId, MusicId, FxId[]],
  thumb: [string, string, string, "twist" | "versus" | "survival" | "dilemma", PoseId, PoseId, ExprId, ExprId, PropId?, string?],
  hud: [string, string, number, string, number, string?, string?],
  acts: [string, string, string, string, string, string, string, "A" | "B", string, string, string, string],
  pinnedComment: string,
  extra?: { thought?: string; vs?: [string, string] },
): ScriptEpisode => ({
  id,
  cat,
  catName: CATEGORIES_10[cat],
  title,
  altTitle,
  targetMin,
  biomes,
  light: look[0],
  grade: look[1],
  music: look[2],
  fx: look[3],
  thumb: {
    white: thumb[0],
    accent: thumb[1],
    callout: thumb[2],
    mode: thumb[3],
    leftPose: thumb[4],
    rightPose: thumb[5],
    leftExpr: thumb[6],
    rightExpr: thumb[7],
    leftHolding: thumb[8],
    holdingLabel: thumb[9],
  },
  hud: {
    timeBadge: hud[0],
    label1: hud[1],
    val1: hud[2],
    label2: hud[3],
    val2: hud[4],
    moneyStart: hud[5],
    moneyDelta: hud[6],
  },
  acts: {
    hook: acts[0],
    rule: acts[1],
    crisisBadge: acts[2],
    crisis: acts[3],
    dilemmaPrompt: acts[4],
    optA: acts[5],
    optB: acts[6],
    picked: acts[7],
    dilemmaSay: acts[8],
    climax: acts[9],
    twist: acts[10],
    chekhov: acts[11],
  },
  pinnedComment,
  thought: extra?.thought,
  vs: extra?.vs,
});
