// v34 Story Craft & Originality Gate — Eliminates robotic proper-name spam and stale recycled clichés
// Ensures every autonomous & flagship Vietnamese Short sounds like a witty, vivid human storyteller
// ("một tên trộm", "lão thợ rèn", "thanh niên này", "hắn", "tay bảo vệ"...) instead of droning
// repetitive proper names ("Minh... Mai... Minh...") or recycling "trao chìa khóa / nhận 10 tỷ".
import type { Story } from "../schema";

export type StoryCraftIssue = {
  severity: "error" | "warn";
  code: "PROPER_NAME_SPAM" | "RECYCLED_CLICHE_TROPE" | "PREMISE_OVERLAP";
  message: string;
};

/** Vivid role / archetype labels that sound natural in Vietnamese storytelling (NEVER penalized as proper-name spam). */
const ROLE_OR_ARCHETYPE_RE =
  /(?:tên\s+trộm|gã\s+trộm|kẻ\s+trộm|thợ\s+rèn|lão\s+thợ|bảo\s+vệ|shipper|giao\s+hàng|ông\s+chủ|bà\s+chủ|chủ\s+quán|chủ\s+tiệm|ông\s+khách|vị\s+khách|khách\s+hàng|thanh\s+niên|anh\s+chàng|cô\s+gái|cậu\s+bé|cậu\s+nhóc|thám\s+tử|cảnh\s+sát|bác\s+sĩ|tài\s+xế|đầu\s+bếp|người\s+bán|kẻ\s+gian|tên\s+lừa|lão\s+nhà\s+giàu|lão\s+già|bà\s+lão|giáo\s+sư|học\s+sinh|sinh\s+viên|nhân\s+viên|thu\s+ngân|hàng\s+xóm|người\s+lạ|phi\s+hành|thuyền\s+trưởng|cư\s+dân|quản\s+lý|giám\s+đốc|nhà\s+vua|hoàng\s+đế|binh\s+lính|tướng\s+quân|người\s+đàn\s+ông|người\s+phụ\s+nữ|thợ\s+sửa|ông\s+lão|chú\s+bảo\s+vệ|anh\s+thợ|gã\s+lừa|tên\s+cướp|trọng\s+tài|luật\s+sư|thẩm\s+phán)/i;

const GENERIC_PRONOUNS = new Set([
  "bạn", "tôi", "anh", "chị", "cậu", "em", "họ", "hắn", "gã", "lão", "ông", "bà", "cô", "chú", "người", "sếp", "vua",
]);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isProperPersonalName(rawName: string): boolean {
  const clean = rawName.trim();
  if (clean.length < 2) return false;
  if (GENERIC_PRONOUNS.has(clean.toLowerCase())) return false;
  if (ROLE_OR_ARCHETYPE_RE.test(clean)) return false;
  return true;
}

/**
 * Audit a story for:
 *  1. Proper-name spam (repeating "Minh / Mai / Nam / Cụ Hòa..." across half the script instead of natural roles/pronouns)
 *  2. Recycled stale clichés ("trao chìa khóa vàng", "tuyệt đối cấm bấm nút/thổi đèn -> nhận 10 tỷ vì làm đúng luật", "rạp thực tế ảo")
 */
export function auditStoryCraft(
  story: Story,
  opts: { allowTopicText?: string } = {},
): StoryCraftIssue[] {
  const issues: StoryCraftIssue[] = [];
  const allowTopic = (opts.allowTopicText ?? "").toLowerCase();
  const fullText = `${story.title} ${story.shots.map((s) => s.say).join(" ")}`;

  // 1. Proper-name spam detection
  const properNames = Object.values(story.cast)
    .map((c) => (c.name ?? "").trim())
    .filter(isProperPersonalName);

  let totalProperHits = 0;
  let shotsWithProperName = 0;
  const hitCounts: Array<{ name: string; count: number }> = [];

  for (const name of properNames) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, "giu");
    let count = 0;
    for (const s of story.shots) {
      const matches = s.say.match(re);
      if (matches) count += matches.length;
    }
    if (count > 0) {
      hitCounts.push({ name, count });
      totalProperHits += count;
    }
  }

  if (properNames.length > 0) {
    const anyProperRe = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${properNames.map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`,
      "iu",
    );
    for (const s of story.shots) {
      if (anyProperRe.test(s.say)) shotsWithProperName++;
    }
  }

  const maxSingleName = hitCounts.reduce((m, x) => Math.max(m, x.count), 0);
  const properShotRatio = story.shots.length > 0 ? shotsWithProperName / story.shots.length : 0;

  if (
    maxSingleName >= 4 ||
    totalProperHits >= 5 ||
    (story.shots.length >= 4 && properShotRatio >= 0.48 && totalProperHits >= 3)
  ) {
    const breakdown = hitCounts.map((x) => `"${x.name}" (${x.count} lần)`).join(", ");
    issues.push({
      severity: "error",
      code: "PROPER_NAME_SPAM",
      message: `Lời kể lặp tên riêng quá nhiều (${totalProperHits} lần ở ${shotsWithProperName}/${story.shots.length} cảnh: ${breakdown}) — nghe máy móc, nhàm chán! Hãy gọi nhân vật tự nhiên bằng vai trò/biệt danh/đại từ ("tên trộm", "lão thợ rèn", "thanh niên này", "anh shipper", "ông khách", "hắn", "gã", "lão"...) thay vì đọc tên riêng lặp đi lặp lại!`,
    });
  }

  // 2. Recycled stale cliché trope detection (skipped only if user explicitly requested it in customTopic)
  const hasKeyHandoverCliche =
    /(?:trao\s+(?:ngay\s+)?(?:chiếc\s+)?chìa\s+khóa|chìa\s+khóa\s+vàng|trao\s+chìa\s+khóa\s+tiệm)/i.test(fullText) &&
    !/(?:chìa\s+khóa)/i.test(allowTopic);
  if (hasKeyHandoverCliche) {
    issues.push({
      severity: "error",
      code: "RECYCLED_CLICHE_TROPE",
      message: `Kịch bản lặp lại mô-típ cũ "trao chìa khóa / chìa khóa vàng" đã dùng quá nhiều! Hãy viết cốt truyện mới toanh, hài hước hoặc bất ngờ hoàn toàn khác!`,
    });
  }

  const hasDontTouchPrizeCliche =
    /(?:tuyệt\s+đối\s+cấm\s+(?:chạm|bấm|ấn|thổi)|cấm\s+(?:chạm\s+tay|bấm\s+nút|thổi\s+tắt))/i.test(fullText) &&
    /(?:nhận\s+(?:ngay\s+)?(?:phần\s+thưởng|mười\s+tỷ|mười\s+triệu|gia\s+tài|tiền\s+thưởng)|vì\s+làm\s+đúng\s+luật|rạp\s+thực\s+tế\s+ảo|thử\s+lòng)/i.test(
      fullText,
    ) &&
    !/(?:cấm\s+chạm|nút\s+đỏ|mười\s+tỷ)/i.test(allowTopic);
  if (hasDontTouchPrizeCliche) {
    issues.push({
      severity: "error",
      code: "RECYCLED_CLICHE_TROPE",
      message: `Kịch bản lặp lại mô-típ cũ "tờ giấy cấm chạm/bấm/thổi -> nhận thưởng vì làm đúng luật / thử lòng"! Hãy sáng tạo tình huống hài hước, đấu trí đời thường hoặc nghịch lý mới hoàn toàn!`,
    });
  }

  const hasRedButtonBillionCliche =
    /(?:nút\s+đỏ|chiếc\s+nút\s+bí\s+ẩn)/i.test(fullText) &&
    /(?:mười\s+tỷ|một\s+tỷ|trăm\s+tỷ|mười\s+triệu|thử\s+lòng|nhận\s+thưởng)/i.test(fullText) &&
    !/(?:nút\s+đỏ|tỷ)/i.test(allowTopic);
  if (hasRedButtonBillionCliche) {
    issues.push({
      severity: "error",
      code: "RECYCLED_CLICHE_TROPE",
      message: `Kịch bản lặp lại mô-típ "nút đỏ nhận tiền tỷ / thử lòng" đã quá cũ! Hãy chọn một câu chuyện hoàn toàn mới mẻ và hài hước hơn!`,
    });
  }

  const hasVrPrankCliche =
    /(?:rạp\s+thực\s+tế\s+ảo|diễn\s+viên\s+đóng\s+kịch\s+thử\s+lòng|chỉ\s+là\s+trò\s+chơi\s+khăm)/i.test(fullText) &&
    !/(?:thực\s+tế\s+ảo|chơi\s+khăm)/i.test(allowTopic);
  if (hasVrPrankCliche) {
    issues.push({
      severity: "error",
      code: "RECYCLED_CLICHE_TROPE",
      message: `Kịch bản dùng cú twist "thực tế ảo / diễn viên đóng kịch / trò chơi khăm" bị lặp lại và hụt hẫng! Hãy tạo cú lật thực tế, thông minh, cười ra nước mắt!`,
    });
  }

  return issues;
}
