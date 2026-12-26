// v32 ShotDirector 1:1 Narration-to-Visual Sync Compiler & Fail-Closed Auditor
// Ensures every spoken Vietnamese clause has matching on-screen props, poses, facing,
// readable inserts, indoor/outdoor locations, and causal hand-contact IK events —
// eliminating "pointing at empty air", missing buttons/notes, or wrong-room mismatches
// across BOTH manual stories and autonomous AI / fallback bank episodes.
import type { Character, PropSpec, Shot, Story } from "../schema";
import type { LocationData, Objects } from "../location3d/schema";
import { sceneryOf } from "../location3d/bounds";

export type NarrationSyncIssue = {
  severity: "error" | "warn";
  code:
    | "MISSING_SYNC_PROP"
    | "MISSING_PRESS_EVENT"
    | "MISSING_WRITTEN_TEXT_VISUAL"
    | "WRONG_ACTOR_FACING_PROP"
    | "PROP_TOO_FAR_FOR_PORTRAIT"
    | "LOCATION_INDOOR_OUTDOOR_MISMATCH"
    | "MISSING_ALARM_REACTION"
    | "MISSING_EYEWEAR_VISUAL"
    | "MISSING_LIGHT_TOGGLE_STATE"
    | "MISSING_CONTAINER_STATE";
  shotIndex: number;
  message: string;
};

type SyncBinding = {
  id: string;
  label: string;
  re: RegExp;
  negateRe?: RegExp;
  anyProp?: string[];
  anyHolding?: string[];
  anyInsert?: string[];
  anyFx?: string[];
  defaultProp?: { type: string; scale: number; label?: string; color?: string; glow?: boolean };
  preferHolding?: string;
};

const NEGATED_OBJECT_RE = /(?:không\s+có|chẳng\s+thấy|biến\s+mất|không\s+còn)\s*$/i;
const NEGATED_PRESS_RE = /(?:cấm|đừng|không\s+(?:được|nên|dám|hề|bao\s+giờ)|chớ|tuyệt\s+đối\s+cấm)\s*(?:tay\s+|chạm\s+tay\s+vào\s+|chạm\s+|đụng\s+)?$/i;

const INTERACTIVE_PROP_TYPES = new Set([
  "mystery_button_3d",
  "glass_pedestal_3d",
  "button",
  "paper",
  "warningnote",
  "note_card_3d",
  "money_pile_3d",
  "money",
  "moneybag",
  "briefcase_3d",
  "safe_vault_3d",
  "treasure_chest_3d",
  "iron_chest_3d",
  "key_3d",
  "key",
  "door",
  "blast_door_3d",
  "table",
  "desk",
  "liemachine",
  "phone",
  "laptop",
  "cup",
  "mug",
  "ceramic_mug_3d",
  "trophy",
  "chest",
  "box",
  "bomb",
  "magic_lantern_3d",
  "lotus_candle_3d",
  "lantern",
  "lamp",
]);

const LIGHT_PROP_TYPES = new Set(["magic_lantern_3d", "lantern", "lamp", "lotus_candle_3d", "campfire_3d"]);
const CONTAINER_PROP_TYPES = new Set(["treasure_chest_3d", "iron_chest_3d", "safe_vault_3d"]);

const DIRECTIONAL_POSES = new Set([
  "point",
  "inspect",
  "pressButton",
  "reach",
  "openDoor",
  "holdHandle",
  "crouchPick",
  "handOver",
]);

export const NARRATION_SYNC_BINDINGS: SyncBinding[] = [
  {
    id: "magic_lantern",
    label: "chiếc đèn lồng",
    re: /(?:đèn\s+lồng|lồng\s+đèn)/i,
    anyProp: ["magic_lantern_3d", "lantern", "floating_lantern", "hoian_lantern_arch"],
    anyHolding: ["lantern"],
    defaultProp: { type: "magic_lantern_3d", scale: 0.92, glow: true },
  },
  {
    id: "lotus_candle",
    label: "hoa đăng",
    re: /(?:hoa\s+đăng|đèn\s+hoa\s+đăng)/i,
    anyProp: ["lotus_candle_3d", "lantern"],
    anyHolding: ["lantern"],
    defaultProp: { type: "lotus_candle_3d", scale: 1.0, glow: true },
  },
  {
    id: "treasure_chest",
    label: "chiếc rương",
    re: /(?:chiếc\s+rương|cái\s+rương|rương\s+gỗ|rương\s+cổ|nắp\s+rương|rương\s+nặng)/i,
    anyProp: ["treasure_chest_3d", "iron_chest_3d", "chest", "crate"],
    defaultProp: { type: "treasure_chest_3d", scale: 0.84 },
  },
  {
    id: "red_button",
    label: "chiếc nút đỏ / nút bấm",
    re: /(?:nút\s+đỏ|chiếc\s+nút|cái\s+nút|bấm\s+nút|nhấn\s+(?:thẳng\s+|mạnh\s+)?(?:vào\s+)?nút|ấn\s+(?:mạnh\s+)?(?:vào\s+)?nút|chạm\s+(?:tay\s+)?vào\s+nút)/i,
    anyProp: ["mystery_button_3d", "glass_pedestal_3d", "button"],
    defaultProp: { type: "mystery_button_3d", scale: 0.96, glow: true },
  },
  {
    id: "written_note_or_bill",
    label: "tờ giấy / hóa đơn / biên bản / hợp đồng",
    re: /(?:tờ\s+giấy|giấy\s+dán|mảnh\s+giấy|tờ\s+note|hóa\s+đơn|biên\s+bản|hợp\s+đồng|giấy\s+nợ|tờ\s+báo|thông\s+báo\s+dán)/i,
    anyProp: ["paper", "warningnote", "note_card_3d", "letter", "card", "sign", "board", "envelope_3d", "invitation_card_3d"],
    anyHolding: ["paper", "warningnote", "letter", "card", "book"],
    anyInsert: ["document", "bigtext"],
    defaultProp: { type: "paper", scale: 0.96, label: "THÔNG BÁO" },
  },
  {
    id: "money_wealth",
    label: "tập tiền / túi tiền / tiền mặt",
    re: /(?:tập\s+tiền|xấp\s+tiền|cục\s+tiền|túi\s+tiền|vali\s+tiền|tiền\s+mặt|ôm\s+trọn\s+[^,.]{0,18}tỷ|mở\s+[^,.]{0,12}tiền|thỏi\s+vàng)/i,
    anyProp: ["money_pile_3d", "money", "moneybag", "coins", "coin_gold_3d", "briefcase_3d", "gem", "chest"],
    anyHolding: ["money", "moneybag", "moneybill", "coin", "coins", "briefcase"],
    anyFx: ["money"],
    defaultProp: { type: "money_pile_3d", scale: 0.88 },
  },
  {
    id: "gold_key",
    label: "chìa khóa",
    re: /(?:chìa\s+khóa|trao\s+chìa|mở\s+khóa)/i,
    anyProp: ["key_3d", "key", "lock"],
    anyHolding: ["key"],
    defaultProp: { type: "key_3d", scale: 0.85 },
  },
  {
    id: "drink_cup",
    label: "ly cà phê / tách trà / cốc nước",
    re: /(?:ly\s+cà\s+phê|tách\s+cà\s+phê|cốc\s+cà\s+phê|ly\s+trà\s+sữa|tách\s+trà|cốc\s+nước|uống\s+một\s+ngụm)/i,
    anyProp: ["cup", "mug", "ceramic_mug_3d", "water_bottle_3d", "bottle", "glass"],
    anyHolding: ["cup", "mug", "bottle", "glass"],
    defaultProp: { type: "ceramic_mug_3d", scale: 0.92 },
  },
  {
    id: "phone_screen",
    label: "điện thoại / tin nhắn",
    re: /(?:điện\s+thoại|nhắn\s+tin|màn\s+hình\s+điện|cuộc\s+gọi)/i,
    anyProp: ["phone", "laptop", "computer", "monitor_wall_3d"],
    anyHolding: ["phone"],
    anyInsert: ["phone"],
    preferHolding: "phone",
  },
  {
    id: "vault_safe",
    label: "két sắt",
    re: /(?:két\s+sắt|mở\s+két|cửa\s+két)/i,
    anyProp: ["safe_vault_3d", "chest", "box"],
    defaultProp: { type: "safe_vault_3d", scale: 0.86 },
  },
  {
    id: "trophy_award",
    label: "chiếc cúp",
    re: /(?:chiếc\s+cúp|nâng\s+cúp|cúp\s+vàng)/i,
    anyProp: ["trophy"],
    anyHolding: ["trophy"],
    defaultProp: { type: "trophy", scale: 0.92 },
  },
];

const PRESS_BUTTON_VERB_RE = /(?:nhấn\s+(?:thẳng|mạnh|ngay|xuống)?|bấm\s+(?:thẳng|mạnh|ngay|xuống)?|ấn\s+(?:thẳng|mạnh|ngay|xuống)?|đập\s+(?:mạnh\s+)?vào)\s*(?:[^,.]{0,16})?(?:nút|cái\s+nút|chiếc\s+nút|một\s+cái)/i;
const LIGHT_OFF_VERB_RE = /(?:thổi\s+(?:mạnh\s+)?tắt|tắt\s+(?:phụt|ngấm|ngay|hết|hẳn|đi)?\s*(?:chiếc\s+|ánh\s+)?(?:đèn|lửa|điện)|dập\s+tắt\s+(?:ngọn\s+lửa|chiếc\s+đèn))/i;
const LIGHT_ON_VERB_RE = /(?:bật\s+(?:sáng|lại|ngay|lên)?\s*(?:lại\s+)?(?:chiếc\s+|ánh\s+)?(?:đèn|điện)|thắp\s+(?:sáng|lại|lên)\s*(?:nó|chiếc\s+đèn|ngọn\s+đèn|lồng\s+đèn)?)/i;
const CHEST_CLOSED_RE = /(?:rương[^,.]{0,20}(?:khóa\s+kín|đóng\s+kín|đậy\s+kín|nặng\s+trịch)|khóa\s+kín[^,.]{0,16}rương)/i;
const CHEST_OPEN_VERB_RE = /(?:bật\s+(?:tung\s+)?nắp\s+rương|mở\s+(?:tung\s+|nắp\s+)?(?:chiếc\s+)?rương|mở\s+(?:tung\s+)?két\s+sắt)/i;
const QUOTED_NOTE_TEXT_RE = /(?:tờ\s+giấy|giấy\s+dán|tấm\s+biển|mảnh\s+giấy|biên\s+bản|hợp\s+đồng)[^,.]{0,28}(?:ghi\s+rõ|viết\s+rõ|in\s+đậm|có\s+dòng\s+chữ)/i;
const ALARM_RE = /(?:còi\s+báo\s+động|báo\s+động\s+hú|còi\s+hú\s+vang|đèn\s+báo\s+động)/i;
const SUNGLASSES_RE = /(?:đeo\s+kính\s+râm|kính\s+râm\s+thể\s+thao|kính\s+mát\s+vào|kính\s+đen\s+vào)/i;
const INDOOR_CUE_RE = /(?:bước\s+vào\s+(?:gian\s+bếp|bên\s+trong|trong\s+tiệm|trong\s+phòng|trong\s+quán|phòng\s+họp|văn\s+phòng)|trong\s+gian\s+bếp|trong\s+phòng\s+kín|trong\s+căn\s+phòng)/i;
const OUTDOOR_CUE_RE = /(?:ngoài\s+phố\s+lớn|ngoài\s+cửa\s+tiệm|trước\s+cửa\s+tiệm|giữa\s+đường\s+phố|ngoài\s+bãi\s+biển|ngoài\s+công\s+viên|trên\s+vỉa\s+hè)/i;

const ALARM_PANIC_POSES = new Set(["shockJump", "jawDrop", "cower", "backAway", "facepalm", "collapse", "dodge", "shiver", "armsUp"]);

function hasAnyProp(shot: Shot, types: string[]): boolean {
  return shot.props.some((p) => types.includes(p.type));
}

function hasAnyHolding(shot: Shot, types: string[]): boolean {
  return (
    shot.actors.some((a) => Boolean(a.holding && types.includes(a.holding))) ||
    shot.beats.some((b) => Boolean(b.holding && types.includes(b.holding)))
  );
}

function hasAnyInsert(shot: Shot, types: string[]): boolean {
  return Boolean(shot.insert && types.includes(shot.insert.type));
}

function hasAnyFx(shot: Shot, types: string[]): boolean {
  return (
    shot.fx.some((f) => types.includes(f)) ||
    shot.beats.some((b) => Boolean(b.fx && types.includes(b.fx)))
  );
}

/**
 * Deterministic 1:1 Narration-to-Visual Audit.
 * Catches missing buttons/notes/money/keys/eyewear/alarms, wrong actor facing,
 * overly-wide actor-prop gaps in 9:16 portrait, and indoor/outdoor mismatches BEFORE rendering.
 */
export function auditNarrationVisualSync(
  story: Story,
  locations: Record<string, LocationData> = {},
  objects: Objects = {},
): NarrationSyncIssue[] {
  const issues: NarrationSyncIssue[] = [];
  const isPortrait = story.format !== "16:9";

  story.shots.forEach((shot, i) => {
    const say = shot.say ?? "";
    const isPresent = shot.narrativeMode !== "hypothetical" && shot.narrativeMode !== "flashback";
    if (!isPresent) return;

    // 1. Concrete object-to-prop/holding/insert coverage
    for (const rule of NARRATION_SYNC_BINDINGS) {
      const m = rule.re.exec(say);
      if (!m) continue;
      const before = say.slice(Math.max(0, m.index - 24), m.index);
      if (NEGATED_OBJECT_RE.test(before)) continue;
      const okProp = rule.anyProp ? hasAnyProp(shot, rule.anyProp) : false;
      const okHold = rule.anyHolding ? hasAnyHolding(shot, rule.anyHolding) : false;
      const okIns = rule.anyInsert ? hasAnyInsert(shot, rule.anyInsert) : false;
      const okFx = rule.anyFx ? hasAnyFx(shot, rule.anyFx) : false;
      if (!okProp && !okHold && !okIns && !okFx) {
        issues.push({
          severity: "error",
          code: "MISSING_SYNC_PROP",
          shotIndex: i,
          message: `Shot ${i}: lời kể nhắc "${rule.label}" ("${m[0]}") nhưng trên khung hình KHÔNG có đạo cụ/insert tương ứng!`,
        });
      }
    }

    // 2. Pressing a button requires a real pressButton causal event (hand touches button!)
    const pressMatch = PRESS_BUTTON_VERB_RE.exec(say);
    if (pressMatch && hasAnyProp(shot, ["mystery_button_3d", "glass_pedestal_3d", "button"])) {
      const before = say.slice(Math.max(0, pressMatch.index - 32), pressMatch.index);
      if (!NEGATED_PRESS_RE.test(before)) {
        const hasPressEv = (shot.events ?? []).some((ev) => ev.action === "pressButton");
        if (!hasPressEv) {
          issues.push({
            severity: "error",
            code: "MISSING_PRESS_EVENT",
            shotIndex: i,
            message: `Shot ${i}: lời kể nói nhấn/bấm nút ("${pressMatch[0]}") nhưng thiếu sự kiện IK "pressButton" trong shot.events để tay chạm thật vào nút!`,
          });
        }
      }
    }

    // 2b. v34 Turning lights/lanterns OFF or ON MUST actually change visual light state on screen!
    const lightOffMatch = LIGHT_OFF_VERB_RE.exec(say);
    const lightOnMatch = LIGHT_ON_VERB_RE.exec(say);
    const lightProp = shot.props.find((p) => LIGHT_PROP_TYPES.has(p.type));
    if (lightOffMatch && lightProp) {
      const before = say.slice(Math.max(0, lightOffMatch.index - 28), lightOffMatch.index);
      if (!NEGATED_PRESS_RE.test(before)) {
        const hasToggleOff =
          (shot.events ?? []).some(
            (ev) =>
              (ev.action === "toggleLight" || ev.action === "pressButton") &&
              (ev.triggerState === "off" || ev.afterState === "off"),
          ) ||
          lightProp.initialState === "off" ||
          Boolean(shot.worldFx?.blackoutAt !== undefined);
        if (!hasToggleOff) {
          issues.push({
            severity: "error",
            code: "MISSING_LIGHT_TOGGLE_STATE",
            shotIndex: i,
            message: `Shot ${i}: lời kể nói tắt đèn/thổi tắt lửa ("${lightOffMatch[0]}") nhưng đèn "${lightProp.type}" vẫn sáng nguyên (thiếu event "toggleLight" triggerState:"off" hoặc worldFx.blackoutAt)!`,
          });
        }
      }
    }
    if (lightOnMatch && lightProp) {
      const before = say.slice(Math.max(0, lightOnMatch.index - 28), lightOnMatch.index);
      if (!NEGATED_PRESS_RE.test(before)) {
        const hasToggleOn = (shot.events ?? []).some(
          (ev) =>
            (ev.action === "toggleLight" || ev.action === "pressButton") &&
            (ev.triggerState === "on" || ev.afterState === "on"),
        );
        if (!hasToggleOn) {
          issues.push({
            severity: "error",
            code: "MISSING_LIGHT_TOGGLE_STATE",
            shotIndex: i,
            message: `Shot ${i}: lời kể nói bật/thắp sáng đèn ("${lightOnMatch[0]}") nhưng thiếu initialState:"off" + event "toggleLight" triggerState:"on" để đèn thực sự bật sáng lên trên màn hình!`,
          });
        }
      }
    }

    // 2c. v34 Locked/closed chests must NOT show open overflowing gold; opening a chest/safe must animate openDoor!
    const containerProp = shot.props.find((p) => CONTAINER_PROP_TYPES.has(p.type));
    if (containerProp) {
      const openMatch = CHEST_OPEN_VERB_RE.exec(say);
      if (openMatch) {
        const hasOpenAnim =
          (shot.events ?? []).some((ev) => ev.action === "openDoor") || containerProp.initialState === "open";
        if (!hasOpenAnim) {
          issues.push({
            severity: "error",
            code: "MISSING_CONTAINER_STATE",
            shotIndex: i,
            message: `Shot ${i}: lời kể nói mở rương/mở két ("${openMatch[0]}") nhưng thiếu event "openDoor" trên "${containerProp.type}" để nắp/cửa thực sự bật mở!`,
          });
        }
      } else if (CHEST_CLOSED_RE.test(say)) {
        if (containerProp.initialState !== "closed" && containerProp.initialState !== "locked") {
          issues.push({
            severity: "error",
            code: "MISSING_CONTAINER_STATE",
            shotIndex: i,
            message: `Shot ${i}: lời kể nói rương khóa kín/đóng kín nhưng "${containerProp.type}" thiếu initialState:"closed" (khiến nắp rương bị mở sẵn)!`,
          });
        }
      }
    }

    // 3. Narrated written note/sign content MUST be readable visually (document insert OR labeled paper/sign)
    if (QUOTED_NOTE_TEXT_RE.test(say)) {
      const hasReadableDoc =
        hasAnyInsert(shot, ["document", "bigtext"]) ||
        shot.props.some((p) => Boolean(p.label && p.label.trim().length >= 2) && ["paper", "warningnote", "sign", "board", "note_card_3d"].includes(p.type)) ||
        shot.actors.some((a) => Boolean(a.holdingLabel && a.holdingLabel.trim().length >= 2));
      if (!hasReadableDoc) {
        issues.push({
          severity: "error",
          code: "MISSING_WRITTEN_TEXT_VISUAL",
          shotIndex: i,
          message: `Shot ${i}: lời kể đọc nội dung tờ giấy/biển ("${say.slice(0, 56)}...") nhưng không có insert "document" hay đạo cụ giấy/biển có chữ tiếng Việt hiển thị trên hình!`,
        });
      }
    }

    // 4. Alarm / siren chaos must have visible alarm feedback + sound
    if (ALARM_RE.test(say)) {
      const hasAlarmSfx = shot.sfx.includes("alarm") || shot.beats.some((b) => b.sfx === "alarm");
      const hasVisualChaos =
        hasAnyFx(shot, ["flash", "shake", "shockwave", "speedlines", "redCross"]) ||
        Boolean(shot.camShake && shot.camShake !== "none") ||
        shot.actors.some((a) => ALARM_PANIC_POSES.has(a.pose)) ||
        shot.beats.some((b) => Boolean(b.pose && ALARM_PANIC_POSES.has(b.pose)));
      if (!hasAlarmSfx || !hasVisualChaos) {
        issues.push({
          severity: "warn",
          code: "MISSING_ALARM_REACTION",
          shotIndex: i,
          message: `Shot ${i}: lời kể có còi báo động nhưng thiếu sfx "alarm" hoặc hiệu ứng rung/nháy phản ứng rõ rệt!`,
        });
      }
    }

    // 5. Explicit sunglasses mention requires an actor wearing glasses
    if (SUNGLASSES_RE.test(say) && shot.actors.length > 0) {
      const wearsShades = shot.actors.some((a) => {
        const ch = story.cast[a.id];
        return Boolean(ch && ch.glasses && ch.glasses !== "none");
      });
      if (!wearsShades) {
        issues.push({
          severity: "error",
          code: "MISSING_EYEWEAR_VISUAL",
          shotIndex: i,
          message: `Shot ${i}: lời kể nói đeo kính râm nhưng không có nhân vật nào trong shot.actors mang glasses!`,
        });
      }
    }

    // 6. Indoor / Outdoor location sanity
    const loc = shot.location ? locations[shot.location] : undefined;
    if (loc) {
      const indoor = sceneryOf(loc, objects).indoor;
      if (INDOOR_CUE_RE.test(say) && !indoor && !OUTDOOR_CUE_RE.test(say)) {
        issues.push({
          severity: "error",
          code: "LOCATION_INDOOR_OUTDOOR_MISMATCH",
          shotIndex: i,
          message: `Shot ${i}: lời kể diễn ra bên trong nhà/gian bếp nhưng location "${shot.location}" lại là cảnh ngoài trời!`,
        });
      } else if (OUTDOOR_CUE_RE.test(say) && indoor && !INDOOR_CUE_RE.test(say)) {
        issues.push({
          severity: "error",
          code: "LOCATION_INDOOR_OUTDOOR_MISMATCH",
          shotIndex: i,
          message: `Shot ${i}: lời kể diễn ra ngoài phố/ngoài cửa nhưng location "${shot.location}" lại là cảnh trong phòng!`,
        });
      }
    }

    // 7. Interactive prop facing & 9:16 portrait proximity check
    if (shot.actors.length === 1 && shot.props.length > 0) {
      const lead = shot.actors[0];
      const leadDirectional =
        DIRECTIONAL_POSES.has(lead.pose) ||
        shot.beats.some((b) => (b.actor === undefined || b.actor === lead.id) && Boolean(b.pose && DIRECTIONAL_POSES.has(b.pose)));
      const focal = shot.props.find((p) => INTERACTIVE_PROP_TYPES.has(p.type));
      if (focal) {
        const dx = focal.x - lead.x;
        if (leadDirectional && Math.abs(dx) > 0.08) {
          if ((dx > 0 && lead.facing === "left") || (dx < 0 && lead.facing === "right")) {
            issues.push({
              severity: "error",
              code: "WRONG_ACTOR_FACING_PROP",
              shotIndex: i,
              message: `Shot ${i}: nhân vật "${lead.id}" (x=${lead.x}, facing="${lead.facing}") đang quay lưng lại với đạo cụ "${focal.type}" (x=${focal.x})!`,
            });
          }
        }
        if (isPortrait && Math.abs(dx) > 0.38 && shot.framing !== "wide" && shot.framing !== "vast") {
          issues.push({
            severity: "warn",
            code: "PROP_TOO_FAR_FOR_PORTRAIT",
            shotIndex: i,
            message: `Shot ${i}: đạo cụ "${focal.type}" (x=${focal.x}) cách nhân vật "${lead.id}" (x=${lead.x}) tới ${Math.abs(dx).toFixed(2)} đơn vị, dễ bị rìa dọc 9:16 cắt mất (nên giữ <= 0.30)!`,
          });
        }
      }
    }
  });

  return issues;
}

/** Extract a concise Vietnamese headline for auto-generated document inserts when narration quotes a note/rule. */
function buildAutoNoteInsert(say: string): { type: "document"; title: string; color: string; lines: string[]; highlight: number } {
  const isDanger = /(?:cấm|đừng|nguy|nợ|phạt|khóa|cảnh\s+báo)/i.test(say);
  const title = isDanger ? "CẢNH BÁO!" : /(?:hóa\s+đơn|biên\s+bản|nợ)/i.test(say) ? "BIÊN BẢN" : "GHI CHÚ";
  const color = isDanger ? "#facc15" : "#38bdf8";
  // Extract the clause after "ghi rõ" / "viết rõ" / "dòng chữ" if present
  const m = say.match(/(?:ghi\s+rõ|viết\s+rõ|dòng\s+chữ)[^a-zA-ZÀ-ỹ0-9]*([^.!?]+)/i);
  const rawClause = (m?.[1] ?? say).replace(/^[,:\s"“”]+|["“”]+$/g, "").trim().toUpperCase();
  const words = rawClause.split(/\s+/).filter(Boolean).slice(0, 12);
  const lines: string[] = [];
  for (let idx = 0; idx < words.length; idx += 3) {
    lines.push(words.slice(idx, idx + 3).join(" "));
  }
  const safeLines = lines.length > 0 ? lines.slice(0, 3) : ["TUYỆT ĐỐI", "CẤM CHẠM TAY!"];
  return {
    type: "document",
    title,
    color,
    lines: safeLines,
    highlight: Math.min(1, safeLines.length - 1),
  };
}

/**
 * Deterministic auto-staging compiler for AI-generated & fallback-bank shots.
 * Mutates `shotObj` in-place so narrated buttons, notes, money, keys, alarms,
 * facing direction, 9:16 prop proximity, and pressButton IK events are guaranteed to exist.
 */
export function compileShotVisualSync(
  shotObj: Record<string, unknown>,
  opts: {
    cast?: Record<string, Partial<Character>>;
    valid2dProps: ReadonlySet<string>;
    objects: Objects;
    locations: LocationData[];
  },
): void {
  const sayStr = String(shotObj.say ?? "");
  const narrativeMode = String(shotObj.narrativeMode ?? "present");
  if (narrativeMode === "hypothetical" || narrativeMode === "flashback") return;

  const actors = Array.isArray(shotObj.actors) ? (shotObj.actors as Array<Record<string, unknown>>) : [];
  const props = Array.isArray(shotObj.props) ? (shotObj.props as Array<Record<string, unknown>>) : [];
  const beats = Array.isArray(shotObj.beats) ? (shotObj.beats as Array<Record<string, unknown>>) : [];
  const events = Array.isArray(shotObj.events) ? (shotObj.events as Array<Record<string, unknown>>) : [];
  const fx = Array.isArray(shotObj.fx) ? (shotObj.fx as string[]) : [];
  const sfx = Array.isArray(shotObj.sfx) ? (shotObj.sfx as string[]) : [];
  const lead = actors[0];
  const leadX = typeof lead?.x === "number" ? lead.x : 0.38;
  const leadZ = typeof lead?.z === "number" ? lead.z : 0.56;
  const propCanExist = (t: string) => opts.valid2dProps.has(t) || Boolean(opts.objects[t]);

  // 1. Upgrade any floor-lying standalone 2D "button" without a table into real waist-high 3D pedestal `mystery_button_3d`
  const hasTable = props.some((p) => ["table", "desk", "coffee_table", "bar_counter", "counter", "pedestal"].includes(String(p.type ?? "")));
  for (const p of props) {
    if (String(p.type ?? "") === "button" && !hasTable && !p.label && propCanExist("mystery_button_3d")) {
      p.type = "mystery_button_3d";
      p.glow = true;
      p.scale = typeof p.scale === "number" ? Math.max(0.88, Math.min(1.05, p.scale)) : 0.96;
    }
  }

  // 2. Auto-bind readable Vietnamese document insert FIRST when narration explicitly reads written text on a note/sign/bill
  let insertObj = shotObj.insert as Record<string, unknown> | undefined;
  if (QUOTED_NOTE_TEXT_RE.test(sayStr) && !insertObj) {
    const hasLabeledProp =
      props.some((p) => typeof p.label === "string" && p.label.trim().length >= 2) ||
      actors.some((a) => typeof a.holdingLabel === "string" && a.holdingLabel.trim().length >= 2);
    if (!hasLabeledProp) {
      const autoDoc = buildAutoNoteInsert(sayStr);
      shotObj.insert = autoDoc;
      insertObj = autoDoc;
    }
  }

  // 3. Bind missing narrated objects into concrete visible props/holdings
  const hasPropTypes = (ts: string[]) => props.some((p) => ts.includes(String(p.type ?? "")));
  const hasHoldTypes = (ts: string[]) =>
    actors.some((a) => ts.includes(String(a.holding ?? ""))) ||
    beats.some((b) => ts.includes(String(b.holding ?? "")));
  const hasInsTypes = (ts: string[]) => Boolean(insertObj && ts.includes(String(insertObj.type ?? "")));
  const hasFxTypes = (ts: string[]) =>
    fx.some((f) => ts.includes(f)) || beats.some((b) => ts.includes(String(b.fx ?? "")));

  for (const rule of NARRATION_SYNC_BINDINGS) {
    const m = rule.re.exec(sayStr);
    if (!m) continue;
    const before = sayStr.slice(Math.max(0, m.index - 24), m.index);
    if (NEGATED_OBJECT_RE.test(before)) continue;
    const ok =
      (rule.anyProp ? hasPropTypes(rule.anyProp) : false) ||
      (rule.anyHolding ? hasHoldTypes(rule.anyHolding) : false) ||
      (rule.anyInsert ? hasInsTypes(rule.anyInsert) : false) ||
      (rule.anyFx ? hasFxTypes(rule.anyFx) : false);
    if (ok) continue;

    if (rule.preferHolding && lead && !lead.holding) {
      lead.holding = rule.preferHolding;
      continue;
    }
    if (rule.defaultProp && propCanExist(rule.defaultProp.type) && props.length < 4) {
      const targetX = leadX <= 0.50 ? Math.min(0.72, leadX + 0.24) : Math.max(0.28, leadX - 0.24);
      const id = `sync_${rule.id}_${props.length}`;
      props.push({
        id,
        type: rule.defaultProp.type,
        x: Number(targetX.toFixed(2)),
        z: Number(Math.max(0.46, leadZ - 0.02).toFixed(2)),
        scale: rule.defaultProp.scale,
        rotate: 0,
        glow: Boolean(rule.defaultProp.glow),
        enter: "none",
        float: false,
        count: 1,
        ...(rule.defaultProp.label ? { label: rule.defaultProp.label } : {}),
      });
      shotObj.props = props;
    }
  }

  // 4. Auto-bind real pressButton causal IK event when pressing a button!
  const pressMatch = PRESS_BUTTON_VERB_RE.exec(sayStr);
  if (pressMatch && lead) {
    const before = sayStr.slice(Math.max(0, pressMatch.index - 32), pressMatch.index);
    if (!NEGATED_PRESS_RE.test(before)) {
      const btnProp = props.find((p) => ["mystery_button_3d", "glass_pedestal_3d", "button"].includes(String(p.type ?? "")));
      const alreadyHasPress = events.some((ev) => ev.action === "pressButton");
      if (btnProp && !alreadyHasPress) {
        if (!btnProp.id) btnProp.id = "red_button_sync";
        const tokens = sayStr
          .replace(/[.,!?;:"“”()—–…]/g, " ")
          .split(/\s+/)
          .filter(Boolean);
        const pressIdx = tokens.findIndex((tok) => /^(nhấn|bấm|ấn|đập|chạm)$/i.test(tok));
        const contactWord = tokens[pressIdx >= 0 ? pressIdx : Math.min(tokens.length - 1, Math.floor(tokens.length * 0.55))] ?? tokens[0];
        const prepWord = tokens[Math.max(0, (pressIdx >= 0 ? pressIdx : Math.floor(tokens.length * 0.5)) - 2)] ?? contactWord;
        const endWord = tokens[Math.min(tokens.length - 1, (pressIdx >= 0 ? pressIdx : Math.floor(tokens.length * 0.55)) + 2)] ?? contactWord;
        if (contactWord) {
          events.push({
            id: `ev_press_${String(btnProp.id)}`,
            actor: String(lead.id),
            action: "pressButton",
            target: `${String(btnProp.id)}.button`,
            at: prepWord,
            contactAt: contactWord,
            endAt: endWord,
            sfx: "click",
          });
          shotObj.events = events;
        }
      }
    }
  }

  // 4b. v34 Auto-bind real toggleLight ON/OFF event so lights/lanterns genuinely turn off/on on screen!
  const lightOffMatch = LIGHT_OFF_VERB_RE.exec(sayStr);
  const lightOnMatch = LIGHT_ON_VERB_RE.exec(sayStr);
  const lightPropObj = props.find((p) => LIGHT_PROP_TYPES.has(String(p.type ?? "")));
  if (lightPropObj && lead && (lightOffMatch || lightOnMatch)) {
    const m = lightOffMatch ?? lightOnMatch!;
    const before = sayStr.slice(Math.max(0, m.index - 28), m.index);
    if (!NEGATED_PRESS_RE.test(before)) {
      const wantOff = Boolean(lightOffMatch);
      const alreadyHasToggle = events.some((ev) => ev.action === "toggleLight");
      if (!alreadyHasToggle) {
        if (!lightPropObj.id) lightPropObj.id = "light_sync";
        if (!lightPropObj.initialState) lightPropObj.initialState = wantOff ? "on" : "off";
        const tokens = sayStr
          .replace(/[.,!?;:"“”()—–…]/g, " ")
          .split(/\s+/)
          .filter(Boolean);
        const verbIdx = tokens.findIndex((tok) => (wantOff ? /^(tắt|thổi|dập)$/i : /^(bật|thắp|sáng)$/i).test(tok));
        const contactWord = tokens[verbIdx >= 0 ? verbIdx : Math.min(tokens.length - 1, Math.floor(tokens.length * 0.55))] ?? tokens[0];
        const prepWord = tokens[Math.max(0, (verbIdx >= 0 ? verbIdx : Math.floor(tokens.length * 0.5)) - 2)] ?? contactWord;
        const endWord = tokens[Math.min(tokens.length - 1, (verbIdx >= 0 ? verbIdx : Math.floor(tokens.length * 0.55)) + 2)] ?? contactWord;
        if (contactWord) {
          events.push({
            id: `ev_light_${String(lightPropObj.id)}`,
            actor: String(lead.id),
            action: "toggleLight",
            target: `${String(lightPropObj.id)}.switch`,
            triggerState: wantOff ? "off" : "on",
            at: prepWord,
            contactAt: contactWord,
            endAt: endWord,
            sfx: wantOff ? "whoosh" : "click",
          });
          shotObj.events = events;
        }
      }
    }
  }

  // 4c. v34 Auto-bind closed/open chest & vault states so locked chests never appear pre-opened!
  const containerPropObj = props.find((p) => CONTAINER_PROP_TYPES.has(String(p.type ?? "")));
  if (containerPropObj) {
    const openMatch = CHEST_OPEN_VERB_RE.exec(sayStr);
    if (openMatch && lead) {
      if (!containerPropObj.id) containerPropObj.id = "chest_sync";
      if (!containerPropObj.initialState) containerPropObj.initialState = "closed";
      const alreadyHasOpen = events.some((ev) => ev.action === "openDoor" && String(ev.target ?? "").startsWith(String(containerPropObj.id)));
      if (!alreadyHasOpen) {
        const tokens = sayStr
          .replace(/[.,!?;:"“”()—–…]/g, " ")
          .split(/\s+/)
          .filter(Boolean);
        const verbIdx = tokens.findIndex((tok) => /^(bật|mở|nắp)$/i.test(tok));
        const contactWord = tokens[verbIdx >= 0 ? verbIdx : Math.min(tokens.length - 1, Math.floor(tokens.length * 0.55))] ?? tokens[0];
        const prepWord = tokens[Math.max(0, (verbIdx >= 0 ? verbIdx : Math.floor(tokens.length * 0.5)) - 2)] ?? contactWord;
        const endWord = tokens[Math.min(tokens.length - 1, (verbIdx >= 0 ? verbIdx : Math.floor(tokens.length * 0.55)) + 2)] ?? contactWord;
        if (contactWord) {
          events.push({
            id: `ev_open_${String(containerPropObj.id)}`,
            actor: String(lead.id),
            action: "openDoor",
            target: String(containerPropObj.id),
            at: prepWord,
            contactAt: contactWord,
            endAt: endWord,
            sfx: "creak",
          });
          shotObj.events = events;
        }
      }
    } else if (CHEST_CLOSED_RE.test(sayStr) && !containerPropObj.initialState) {
      containerPropObj.initialState = "closed";
    }
  }

  // 5. Alarm visual/audio sync
  if (ALARM_RE.test(sayStr)) {
    if (!sfx.includes("alarm") && !beats.some((b) => b.sfx === "alarm")) {
      sfx.push("alarm");
      shotObj.sfx = sfx;
    }
    if (!fx.includes("flash") && !fx.includes("shake")) {
      fx.push("flash");
      shotObj.fx = fx;
    }
    if (!shotObj.camShake || shotObj.camShake === "none") {
      shotObj.camShake = "impact";
    }
  }

  // 6. Indoor / Outdoor location auto-alignment when blatantly contradicted by narration
  const curLocName = String(shotObj.location ?? "");
  const curLoc = opts.locations.find((l) => l.name === curLocName);
  if (curLoc) {
    const isIndoor = sceneryOf(curLoc, opts.objects).indoor;
    if (INDOOR_CUE_RE.test(sayStr) && !isIndoor && !OUTDOOR_CUE_RE.test(sayStr)) {
      const wantsBakery = /(?:bánh\s+mì|tiệm\s+bánh|gian\s+bếp|quán\s+cà\s+phê)/i.test(sayStr);
      const preferred = wantsBakery
        ? ["open_world_vietnam_bakery_inside", "open_world_cafe", "open_world_kitchen"]
        : ["open_world_office", "open_world_living_room", "open_world_cafe"];
      const matchLoc = preferred.find((nm) => opts.locations.some((l) => l.name === nm));
      if (matchLoc) shotObj.location = matchLoc;
    } else if (OUTDOOR_CUE_RE.test(sayStr) && isIndoor && !INDOOR_CUE_RE.test(sayStr)) {
      const wantsStreet = /(?:tiệm\s+bánh|cửa\s+tiệm|vỉa\s+hè|phố)/i.test(sayStr);
      const preferred = wantsStreet
        ? ["open_world_vietnam_street", "open_world_city", "open_world_park"]
        : ["open_world_city", "open_world_park"];
      const matchLoc = preferred.find((nm) => opts.locations.some((l) => l.name === nm));
      if (matchLoc) shotObj.location = matchLoc;
    }
  }

  // 7. Portrait 9:16 compact actor-prop proximity & facing alignment (so props NEVER get cropped or pointed away from!)
  if (actors.length === 1 && props.length > 0 && lead) {
    const focal = props.find((p) => INTERACTIVE_PROP_TYPES.has(String(p.type ?? "")));
    if (focal && typeof focal.x === "number") {
      const dx = focal.x - leadX;
      if (Math.abs(dx) > 0.30 && Math.abs(dx) <= 0.55) {
        const sign = dx >= 0 ? 1 : -1;
        const clampedActorX = Math.max(0.32, Math.min(0.68, leadX));
        const clampedPropX = Math.max(0.24, Math.min(0.76, clampedActorX + sign * 0.24));
        lead.x = Number(clampedActorX.toFixed(2));
        focal.x = Number(clampedPropX.toFixed(2));
      }
      const nextDx = Number(focal.x) - Number(lead.x);
      if (Math.abs(nextDx) > 0.06 && (DIRECTIONAL_POSES.has(String(lead.pose ?? "")) || events.some((e) => e.actor === lead.id))) {
        lead.facing = nextDx >= 0 ? "right" : "left";
      }
    }
  }
}
