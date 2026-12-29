// v34 Story Craft & Originality Gate — Eliminates robotic proper-name spam and stale recycled clichés
// Ensures every autonomous & flagship Vietnamese Short sounds like a witty, vivid human storyteller
// ("một tên trộm", "lão thợ rèn", "thanh niên này", "hắn", "tay bảo vệ"...) instead of droning
// repetitive proper names ("Minh... Mai... Minh...") or recycling "trao chìa khóa / nhận 10 tỷ".
import type { Story } from "../schema";

export type StoryCraftIssue = {
  severity: "error" | "warn";
  code:
    | "PROPER_NAME_SPAM"
    | "RECYCLED_CLICHE_TROPE"
    | "PREMISE_OVERLAP"
    | "RUN_IN_PLACE_BUG"
    | "FLAT_CAMERA_ANGLES"
    | "PREACHY_MORAL_ENDING"
    | "TELEPORT_GEOGRAPHY_BUG"
    | "MISSING_CROWD_BUG"
    | "PROP_MISMATCH_BUG";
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

const STAGE_W_METRES = 4.2;
const STAGE_D_METRES = 3.0;

/**
 * v35 Cinema & Locomotion Quality Gate:
 *  1. Rejects "running in place" (pose: "run" / "sprintRace" with < 1.2m real ground displacement)
 *  2. Enforces true Ricks-Clips-style multi-angle camera diversity (>= 4 distinct camAngle presets across >= 6 shots)
 *  3. Rejects lazy kindergarten fairy-tale moral endings ("từ hôm đó... hết sạch...", "bài học rút ra...")
 */
export function auditCinemaAndMotion(story: Story): StoryCraftIssue[] {
  const issues: StoryCraftIssue[] = [];

  // 1. Zero running-in-place check
  story.shots.forEach((shot, si) => {
    for (const a of shot.actors) {
      const hasRunBeat = shot.beats.some(
        (b) => (b.actor ?? shot.actors[0]?.id) === a.id && (b.pose === "run" || b.pose === "sprintRace"),
      );
      if (a.pose !== "run" && a.pose !== "sprintRace" && !hasRunBeat) continue;

      let travelM = 0;
      if (a.moveTo !== undefined) {
        travelM = Math.max(travelM, Math.abs(a.moveTo - a.x) * STAGE_W_METRES);
      }
      if (a.moves && a.moves.length >= 2) {
        let px = a.x, pz = a.z, acc = 0;
        for (const m of a.moves) {
          const nx = m.x ?? px, nz = m.z ?? pz;
          acc += Math.hypot((nx - px) * STAGE_W_METRES, (nz - pz) * STAGE_D_METRES);
          px = nx; pz = nz;
        }
        travelM = Math.max(travelM, acc);
      }
      if (a.enter === "left" || a.enter === "right" || a.exit === "left" || a.exit === "right") {
        travelM = Math.max(travelM, 3.2);
      }
      for (const ev of shot.events ?? []) {
        if (ev.actor === a.id && (ev.action === "walk" || ev.action === "step")) {
          const dx = ev.targetX !== undefined ? Math.abs(ev.targetX - a.x) : (ev.distance ?? 0);
          const dz = ev.targetZ !== undefined ? Math.abs(ev.targetZ - a.z) : 0;
          travelM = Math.max(travelM, Math.hypot(dx * STAGE_W_METRES, dz * STAGE_D_METRES));
        }
      }

      if (travelM < 1.2) {
        issues.push({
          severity: "error",
          code: "RUN_IN_PLACE_BUG",
          message: `Shot ${si} (${a.id}): cảnh chạy (${a.pose}) nhưng nhân vật chỉ di chuyển ${travelM.toFixed(2)}m (< 1.2m) -> bị lỗi dặm chân tại chỗ! Hãy cho nhân vật chạy thật qua >= 8-16m (VD: x: -1.4, moveTo: 2.0) kết hợp camera: "tracking"!`,
        });
      }
    }
  });

  // 2. Multi-angle cinematography diversity (Ricks Clips standard: never flat all-"eye" stage play!)
  if (story.shots.length >= 6) {
    const distinctAngles = new Set(
      story.shots
        .map((s) => s.camAngle)
        .filter((ang): ang is NonNullable<typeof ang> => Boolean(ang && ang !== "auto")),
    );
    const dramaticAngles = [...distinctAngles].filter((a) => a !== "eye");
    if (distinctAngles.size < 4 || dramaticAngles.length < 3) {
      issues.push({
        severity: "error",
        code: "FLAT_CAMERA_ANGLES",
        message: `Góc quay quá đơn điệu (chỉ có ${distinctAngles.size} góc: ${[...distinctAngles].join(", ") || "mặc định"}) — thiếu góc quay điện ảnh kiểu Ricks Clips! Phải dùng ít nhất 4 góc máy khác nhau (gồm >= 3 góc kịch tính trong: worm, low, high, bird, ots, dutch, pov)!`,
      });
    }
  }

  // 3. Reject dull fairy-tale moralizing endings
  const lastShot = story.shots[story.shots.length - 1];
  if (lastShot) {
    const preachyRe =
      /(?:từ\s+hôm\s+đó[\s\S]{0,40}(?:hết\s+sạch|không\s+còn|bỏ\s+nghề|tởn\s+tới\s+già)|bài\s+học\s+(?:rút\s+ra|đắt\s+giá|nhớ\s+đời)|hãy\s+nhớ\s+rằng|đó\s+là\s+bài\s+học)/i;
    if (preachyRe.test(lastShot.say)) {
      issues.push({
        severity: "error",
        code: "PREACHY_MORAL_ENDING",
        message: `Cảnh cuối kết kiểu đạo lý sách giáo khoa ("${lastShot.say.slice(0, 80)}...") — nghe nhạt! Hãy kết bằng cú lật hài hước, câu thoại chốt sắc bén hoặc nghịch lý cười ra nước mắt kiểu Ricks Clips!`,
      });
    }
  }

  return issues;
}

/** Distinct geographic/city regions — consecutive shots may move inside the same region or adjacent everyday zones, NEVER teleport across distant cities without travel narration! */
const REGION_MAP: Record<string, string> = {
  open_world_marathon_city: "marathon_city",
  stadium: "marathon_city",
  racetrack: "marathon_city",
  open_world_saigon_rooftop_skyline: "saigon",
  open_world_rooftop_sunset: "saigon",
  open_world_penthouse_office: "saigon",
  open_world_hoian_lantern_river: "hoian",
  open_world_halong_floating_village: "halong",
  open_world_dalat_pine_villa: "dalat",
  open_world_cable_car_sky: "dalat",
  open_world_snow_mountain: "mountain",
  open_world_underwater_ocean: "ocean",
  open_world_tropical_beach: "beach",
  open_world_desert_island: "beach",
  open_world_spaceport: "space",
  cockpit: "space",
  open_world_prehistoric_wild: "prehistoric",
  open_world_temple_bamboo: "ancient",
  palace132: "ancient",
  temple: "ancient",
  open_world_haunted_house: "horror",
  open_world_dark_forest: "horror",
  open_world_bunker_shelter: "horror",
  open_world_elevator_13: "horror",
};

const DISTANT_EXCLUSIVE_REGIONS = new Set([
  "saigon",
  "hoian",
  "halong",
  "dalat",
  "marathon_city",
  "ocean",
  "space",
  "prehistoric",
  "mountain",
]);

const TRAVEL_TRANSITION_RE =
  /(?:máy bay|bay tới|bay sang|chuyến tàu|lái xe tới|chạy xe sang|dịch chuyển|xuyên không|giấc mơ|tỉnh giấc|về tới nhà|hôm sau|ngày hôm sau|tuần sau|tháng sau|một năm sau|vài năm sau|nhiều năm sau|chục năm|trăm năm|nghìn năm|ngàn năm|thế kỷ|trôi qua|kiếp sau|du lịch khắp|khắp hành tinh|khắp thế gian)/i;

/**
 * v36 World Geographic Continuity Gate:
 * Prevents nonsensical city teleportation (e.g. Saigon 88th-floor rooftop -> Hoi An -> Ha Long -> Da Lat -> back to Saigon!)
 * inside one continuous scene without any travel/time-skip narration.
 */
export function auditWorldContinuity(story: Story): StoryCraftIssue[] {
  const issues: StoryCraftIssue[] = [];
  const usedDistinctRegions: string[] = [];

  for (let i = 0; i < story.shots.length; i++) {
    const loc = story.shots[i].location;
    if (!loc) continue;
    const reg = REGION_MAP[loc];
    if (reg && DISTANT_EXCLUSIVE_REGIONS.has(reg) && !usedDistinctRegions.includes(reg)) {
      usedDistinctRegions.push(reg);
    }
    if (i === 0) continue;
    const prevLoc = story.shots[i - 1].location;
    if (!prevLoc || prevLoc === loc) continue;
    const prevReg = REGION_MAP[prevLoc];
    if (
      prevReg &&
      reg &&
      prevReg !== reg &&
      DISTANT_EXCLUSIVE_REGIONS.has(prevReg) &&
      DISTANT_EXCLUSIVE_REGIONS.has(reg) &&
      !TRAVEL_TRANSITION_RE.test(story.shots[i].say) &&
      !TRAVEL_TRANSITION_RE.test(story.shots[i - 1].say)
    ) {
      issues.push({
        severity: "error",
        code: "TELEPORT_GEOGRAPHY_BUG",
        message: `Shot ${i - 1} -> ${i}: nhảy bối cảnh phi logic giữa hai vùng xa nhau ("${prevLoc}" [${prevReg}] -> "${loc}" [${reg}]) mà không có cảnh di chuyển! Hãy giữ trọn mạch truyện trong 1 thế giới liền mạch rộng lớn (hoặc các bối cảnh cùng thành phố/khu vực)!`,
      });
    }
  }

  if (usedDistinctRegions.length >= 3) {
    const hasAnyTravel = story.shots.some((s) => TRAVEL_TRANSITION_RE.test(s.say));
    if (!hasAnyTravel) {
      issues.push({
        severity: "error",
        code: "TELEPORT_GEOGRAPHY_BUG",
        message: `Kịch bản dịch chuyển qua ${usedDistinctRegions.length} vùng/thành phố tách biệt (${usedDistinctRegions.join(" -> ")}) trong chưa đầy 1 phút -> rời rạc, phi logic! Hãy chọn 1 đại bối cảnh duy nhất (VD: open_world_marathon_city) hoặc 2 bối cảnh gắn kết chặt chẽ.`,
      });
    }
  }
  return issues;
}

const MASS_CROWD_RE =
  /(?:marathon|giải\s+chạy|cuộc\s+đua|khán\s+giả|cổ\s+động\s+viên|đám\s+đông|hàng\s+trăm\s+người|hàng\s+ngàn\s+người|reo\s+hò|vạch\s+đích|sân\s+vận\s+động|đoàn\s+người|chợ\s+đông)/i;

/**
 * v36 Crowd Presence Gate:
 * Never render a "marathon", "cheering crowd", "finish line", or "busy market" on a completely deserted street with 1-2 actors!
 */
export function auditCrowdPresence(story: Story): StoryCraftIssue[] {
  const issues: StoryCraftIssue[] = [];
  const isMarathonStory = /(?:marathon|giải\s+chạy|cuộc\s+đua)/i.test(
    `${story.title} ${story.shots.map((s) => s.say).join(" ")}`,
  );

  story.shots.forEach((shot, i) => {
    if (shot.framing === "close" || shot.framing === "extreme") return;
    const isMassShot = MASS_CROWD_RE.test(shot.say) || (isMarathonStory && shot.actors.some((a) => a.pose === "run" || a.pose === "sprintRace"));
    if (!isMassShot) return;
    if (shot.actors.length <= 3 && (!shot.crowd || shot.crowd.count < 8)) {
      issues.push({
        severity: "error",
        code: "MISSING_CROWD_BUG",
        message: `Shot ${i}: lời kể nói về sự kiện đông người ("${shot.say.slice(0, 60)}...") nhưng trên màn hình chỉ có ${shot.actors.length} nhân vật (thiếu shot.crowd)! Hãy thêm crowd: { kind: "runners"|"spectators"|"market", count: 16..28, area: "both" }!`,
      });
    }
  });
  return issues;
}

const SUITCASE_TEXT_RE = /(?:vali|va\s+li|cặp\s+táp)/i;
const WRONG_FOR_SUITCASE = new Set(["moneybag", "bag", "box", "bucket"]);

/**
 * v36 Prop Identity & Continuity Gate:
 * Blocks morphing props where narration says "vali" (suitcase) yet the character holds a brown "moneybag" or "bag"!
 */
export function auditPropContinuity(story: Story): StoryCraftIssue[] {
  const issues: StoryCraftIssue[] = [];
  const storyIsSuitcase = SUITCASE_TEXT_RE.test(`${story.title} ${story.shots.map((s) => s.say).join(" ")}`);

  story.shots.forEach((shot, i) => {
    const mentionsSuitcase = SUITCASE_TEXT_RE.test(shot.say);
    for (const a of shot.actors) {
      if (a.holding && WRONG_FOR_SUITCASE.has(a.holding) && (mentionsSuitcase || (storyIsSuitcase && (a.pose === "run" || a.pose === "sprintRace")))) {
        issues.push({
          severity: "error",
          code: "PROP_MISMATCH_BUG",
          message: `Shot ${i} (${a.id}): câu chuyện nói về "chiếc vali" nhưng nhân vật lại cầm "${a.holding}" -> sai đạo cụ (biến vali thành bao tải)! Hãy dùng holding: "briefcase" xuyên suốt để khớp 100% với briefcase_3d!`,
        });
      }
    }
    for (const b of shot.beats) {
      if (b.holding && WRONG_FOR_SUITCASE.has(b.holding) && mentionsSuitcase) {
        issues.push({
          severity: "error",
          code: "PROP_MISMATCH_BUG",
          message: `Shot ${i} beat @ "${b.at}": lời kể nói về "chiếc vali" nhưng beat đổi holding sang "${b.holding}"! Hãy dùng holding: "briefcase"!`,
        });
      }
    }
  });
  return issues;
}

/** Combined v36 Logic, World Continuity, Crowd Presence & Prop Consistency Audit. */
export function auditFullLogicAndContinuity(story: Story): StoryCraftIssue[] {
  return [
    ...auditWorldContinuity(story),
    ...auditCrowdPresence(story),
    ...auditPropContinuity(story),
  ];
}


