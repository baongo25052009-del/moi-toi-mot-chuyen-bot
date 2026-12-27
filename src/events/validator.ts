import type { ResolvedShot, Timeline } from "../schema";
import { OBJECT_ANCHORS, SOLID_OBSTACLE_TYPES, evaluateShotEvents, findPropIndex, parseTargetRef } from "./kinematics";
import { axesOf, worldOf } from "../location3d/stage";
import type { LocationData } from "../location3d/schema";

export type ExpectedActionHint = {
  phrase: string;
  verbs: string[];
  requiredPropTypes?: string[];
  needsActorTarget?: boolean;
};

export type AuditIssue = {
  severity: "error" | "warn";
  code:
    | "MISSING_EVENT"
    | "MISSING_PROP"
    | "TIMING_SYNC_DRIFT"
    | "CAUSAL_ORDER"
    | "BODY_PROP_CLIPPING"
    | "ACTOR_OVERLAP"
    | "ACTOR_COUNT_MISMATCH"
    | "MISSING_NAMED_ACTOR"
    | "MISSING_VISUAL_ELEMENT"
    | "SHOT_TOO_DENSE"
    | "GRAVITY_VIOLATION"
    | "EVENT_OVERLAP"
    | "CONTINUITY_JUMP";
  shotIndex: number;
  message: string;
  needsReview?: boolean;
};

const ACTION_PATTERNS: { re: RegExp; hint: ExpectedActionHint }[] = [
  { re: /cởi\s+(?:ngay\s+)?(?:một\s+)?(?:chiếc\s+)?giày/i, hint: { phrase: "cởi giày", verbs: ["takeOff"], requiredPropTypes: ["shoe"] } },
  { re: /ném\s+(?:thật\s+mạnh\s+)?(?:chiếc\s+)?(?:giày|chai|đồ|vật|hòn)/i, hint: { phrase: "ném đồ vật", verbs: ["throw"] } },
  { re: /(?:ấn|nhấn|bấm)\s+(?:mạnh\s+)?(?:vào\s+)?nút/i, hint: { phrase: "ấn nút", verbs: ["pressButton"], requiredPropTypes: ["mystery_button_3d", "glass_pedestal_3d", "button"] } },
  { re: /đóng\s+(?:sầm\s+|chặt\s+)?(?:cánh\s+)?cửa/i, hint: { phrase: "đóng cửa", verbs: ["closeDoor", "pressButton"], requiredPropTypes: ["door", "blast_door_3d"] } },
  { re: /(?:mở|hé\s+mở|đẩy\s+mở)\s+(?:cánh\s+)?cửa/i, hint: { phrase: "mở cửa", verbs: ["openDoor", "pressButton"], requiredPropTypes: ["door", "blast_door_3d"] } },
  { re: /nắm\s+cổ\s+áo|kéo\s+(?:mạnh\s+|cổ\s+)?áo/i, hint: { phrase: "nắm/kéo cổ áo", verbs: ["pullCollar", "pull"], needsActorTarget: true } },
  { re: /nhặt\s+(?:một\s+)?(?:hòn\s+)?sỏi/i, hint: { phrase: "nhặt sỏi", verbs: ["pickUp"], requiredPropTypes: ["pebble"] } },
  { re: /giơ\s+ngang\s+(?:tầm\s+)?mắt/i, hint: { phrase: "giơ ngang tầm mắt", verbs: ["liftToEye"] } },
  { re: /thả\s+(?:nhẹ\s+)?(?:ngón\s+tay|tay|ra)/i, hint: { phrase: "buông/thả tay", verbs: ["drop", "release"] } },
  { re: /(?:bám|chạm)\s+(?:đúng\s+|chặt\s+)?tay\s+nắm\s+cửa/i, hint: { phrase: "bám tay nắm cửa", verbs: ["holdAnchor", "throw", "grab"], requiredPropTypes: ["door"] } },
  { re: /nhặt\s+(?:chiếc\s+)?chìa\s+khóa|cầm\s+(?:chiếc\s+)?chìa\s+khóa/i, hint: { phrase: "nhặt/cầm chìa khóa", verbs: ["pickUp", "grab"], requiredPropTypes: ["key_3d", "key"] } },
  { re: /mở\s+(?:chiếc\s+)?phong\s+bì|rút\s+tấm\s+thiệp/i, hint: { phrase: "cầm/mở phong bì", verbs: ["pickUp", "grab", "liftToEye", "handOver"], requiredPropTypes: ["envelope_3d", "invitation_card_3d", "letter", "card"] } },
  { re: /nhấc\s+(?:chiếc\s+)?va-?li|xách\s+(?:chiếc\s+)?va-?li/i, hint: { phrase: "nhấc vali", verbs: ["pickUp", "grab"], requiredPropTypes: ["briefcase_3d", "suitcase"] } },
  { re: /(?:đưa|trao|gửi)\s+(?:tận\s+tay\s+)?(?:tấm\s+)?(?:thư(?![\p{L}])|lời\s+mời|thiệp|phong\s+bì)/iu, hint: { phrase: "trao lời mời/thiệp", verbs: ["handOver", "grab", "liftToEye"], requiredPropTypes: ["invitation_card_3d", "envelope_3d", "letter", "card"] } },
];

type VisualElementRule = {
  label: string;
  re: RegExp;
  check: (shot: ResolvedShot) => boolean;
  tip: string;
};

const VISUAL_ELEMENT_RULES: VisualElementRule[] = [
  {
    label: "tia kim loại / ánh sáng loáng",
    re: /(?:tia\s+kim\s+loại|sáng\s+loáng|ánh\s+kim|lấp\s+lánh)/i,
    check: (s) =>
      s.props.some((p) => p.glint === true || p.glow === true) ||
      s.fx.includes("metallicGlint") ||
      s.fx.includes("sparkle") ||
      s.beats.some((b) => b.fx === "metallicGlint" || b.fx === "sparkle"),
    tip: "bật glint: true trên prop kim loại (vd key_3d/coin_gold_3d) hoặc thêm fx ['metallicGlint']",
  },
  {
    label: "camera giám sát / ống kính",
    re: /(?:camera|ống\s+kính)/i,
    check: (s) => s.props.some((p) => p.type === "security_cam_3d" || p.type === "camera" || p.type === "camera_tripod"),
    tip: "thêm prop 'security_cam_3d' (có xoay ống kính + tia quét)",
  },
  {
    label: "bó dây tín hiệu / dây đồng",
    re: /(?:bó\s+dây|dây\s+tín\s+hiệu|dây\s+đồng|dây\s+cáp)/i,
    check: (s) => s.props.some((p) => p.type === "cable_run_3d" || p.type === "pipe" || p.type === "rope"),
    tip: "thêm prop 'cable_run_3d' dọc sàn/tường",
  },
  {
    label: "loa trần / loa phát",
    re: /(?:loa\s+trần|loa\s+phát|loa\s+thông\s+báo)/i,
    check: (s) => s.props.some((p) => p.type === "speaker_3d"),
    tip: "thêm prop 'speaker_3d' trên trần/tường",
  },
  {
    label: "rọi đèn pin / ánh đèn quét",
    re: /(?:rọi\s+ánh\s+đèn|rọi\s+đèn|soi\s+đèn|đèn\s+pin)/i,
    check: (s) =>
      s.actors.some((a) => a.pose === "flashlight" || a.holding === "flashlight_prop" || a.holding === "lantern") ||
      s.beats.some((b) => b.pose === "flashlight" || b.holding === "flashlight_prop") ||
      s.fx.includes("spotlightScan"),
    tip: "dùng pose 'flashlight' + holding: 'flashlight_prop' để thấy rõ luồng sáng đèn pin",
  },
  {
    label: "lời mời / phong bì / thiệp mời",
    re: /(?:lời\s+mời|thư\s+mời|phong\s+bì|tấm\s+thiệp)/i,
    check: (s) =>
      s.props.some((p) => p.type === "invitation_card_3d" || p.type === "envelope_3d" || p.type === "letter" || p.type === "card") ||
      s.actors.some((a) => a.holding === "letter" || a.holding === "card") ||
      s.beats.some((b) => b.holding === "letter" || b.holding === "card"),
    tip: "thêm prop 'invitation_card_3d' hoặc 'envelope_3d' (kèm handOver nếu có người trao)",
  },
  {
    label: "cảnh chạy đua",
    re: /chạy\s+đua/i,
    check: (s) =>
      s.actors.some((a) => a.pose === "sprintRace" || a.pose === "run") ||
      s.beats.some((b) => b.pose === "sprintRace" || b.pose === "run"),
    tip: "tách cảnh cutaway chạy đua với pose 'sprintRace' (kèm fx ['redCross'] nếu là 'không cần chạy đua')",
  },
  {
    label: "cảnh đánh nhau",
    re: /(?:đánh\s+nhau|ẩu\s+đả|choảng\s+nhau)/i,
    check: (s) =>
      s.actors.some((a) => a.pose === "brawlFight" || a.pose === "punch" || a.pose === "kick" || a.pose === "swordSlash") ||
      s.beats.some((b) => b.pose === "brawlFight" || b.pose === "punch" || b.pose === "kick"),
    tip: "tách cảnh cutaway đánh nhau với pose 'brawlFight'/'punch' (kèm fx ['redCross'] nếu là 'không cần đánh nhau')",
  },
];

const THREE_ACTOR_RE = /(?:ba\s+người|cả\s+ba|với\s+hai\s+người|cho\s+cả\s+hai\s+thấy|nói\s+với\s+hai\s+người|hỏi\s+nhỏ[^.]{0,18}hai\s+người)/i;
const TWO_ACTOR_RE = /(?:hai\s+người|cả\s+hai)(?!\s*(?:mươi|trăm|nghìn|tỷ|triệu|giây|phút|giờ|ngày|chiếc|cái|tấm|bước|tay|chân|bên|phía|cánh))/i;
const GENERIC_NAMES = new Set(["bạn", "tôi", "anh", "chị", "cậu", "em", "họ", "người", "cô", "chú", "ông", "bà"]);

const NEGATED_PREFIX_RE = /(?:không|chẳng|chưa|đừng)(?:\s+(?:hề|bao\s+giờ|ai|dám|định|cần)){0,3}\s*$/i;

/** Extract concrete expected physical interactions directly from present-tense Vietnamese narration text. */
export function parseNarrationActions(say: string): ExpectedActionHint[] {
  const out: ExpectedActionHint[] = [];
  for (const { re, hint } of ACTION_PATTERNS) {
    const m = re.exec(say);
    if (!m) continue;
    // Ignore explicitly negated statements (e.g. "tôi không hề định bấm nút")
    const before = say.slice(Math.max(0, m.index - 28), m.index);
    if (NEGATED_PREFIX_RE.test(before)) continue;
    out.push(hint);
  }
  return out;
}

/**
 * Full Beanmen v15/v16 Causal Event, Contact, Dense Collision, Cast Count & Visual Fidelity Audit.
 * Enforces:
 * - No silent fallback to generic scenes when concrete physical actions or visual elements are narrated
 * - Audio-to-event sync within 0.30s
 * - Dense every-4-frame Actor-vs-Solid-Prop AND Actor-vs-Actor non-penetration (catches mid-walk clipping!)
 * - Cast count & named-character presence consistency (e.g. "ba người", "Linh nói với hai người")
 * - Spoken visual element & cutaway coverage (tia kim loại, chạy đua, đánh nhau, camera, dây đồng, lời mời, đèn pin)
 * - Gravity consistency & cross-shot door state continuity
 */
export function auditTimelineEvents(
  timeline: Timeline,
  locations: Record<string, LocationData> = {},
): { issues: AuditIssue[]; checkedEvents: number; maxSyncErrorMs: number } {
  const issues: AuditIssue[] = [];
  let checkedEvents = 0;
  let maxSyncErrorMs = 0;

  const doorStateByLoc = new Map<string, number>();

  // Prepare named cast lookup for MISSING_NAMED_ACTOR checks
  const namedCast: { id: string; label: string; re: RegExp }[] = [];
  for (const [id, ch] of Object.entries(timeline.story?.cast ?? {})) {
    const raw = (ch.name ?? "").trim();
    if (!raw || raw.length < 3) continue;
    if (GENERIC_NAMES.has(raw.toLowerCase())) continue;
    const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    namedCast.push({
      id,
      label: raw,
      re: new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, "iu"),
    });
  }

  for (const shot of timeline.shots) {
    const events = shot.eventsResolved ?? [];
    checkedEvents += events.length;

    // 1. Narration-to-event & required-prop coverage check (Rule 6: no silent generic fallback; Rule 3: distinguish present vs hypothetical/flashback!)
    const isPresentAction = shot.narrativeMode !== "hypothetical" && shot.narrativeMode !== "flashback";
    const hints = isPresentAction ? parseNarrationActions(shot.say) : [];
    for (const hint of hints) {
      const hasEvent = events.some((ev) => {
        if (hint.verbs.includes(ev.action)) return true;
        if (hint.phrase === "bám tay nắm cửa" && ev.recoil?.grabTarget) return true;
        return false;
      });
      if (!hasEvent) {
        issues.push({
          severity: "warn",
          code: "MISSING_EVENT",
          shotIndex: shot.index,
          needsReview: true,
          message: `Shot ${shot.index}: lời kể có hành động "${hint.phrase}" nhưng thiếu sự kiện cấu trúc (${hint.verbs.join("/")}) trong shot.events`,
        });
      }
      if (hint.requiredPropTypes?.length) {
        const hasProp = shot.props.some((p) => hint.requiredPropTypes!.includes(p.type));
        if (!hasProp) {
          issues.push({
            severity: "error",
            code: "MISSING_PROP",
            shotIndex: shot.index,
            needsReview: true,
            message: `Shot ${shot.index}: lời kể nhắc "${hint.phrase}" nhưng thiếu đạo cụ bắt buộc (${hint.requiredPropTypes.join(" | ")})`,
          });
        }
      }
    }

    // 1b. v16 Cast Count & Named Cast Consistency Gate
    if (isPresentAction && shot.actors.length > 0) {
      if (THREE_ACTOR_RE.test(shot.say) && shot.actors.length < 3) {
        issues.push({
          severity: "error",
          code: "ACTOR_COUNT_MISMATCH",
          shotIndex: shot.index,
          needsReview: true,
          message: `Shot ${shot.index}: lời kể nói về 3 người ("${shot.say.slice(0, 64)}...") nhưng chỉ có ${shot.actors.length} nhân vật trên khung hình`,
        });
      } else if (TWO_ACTOR_RE.test(shot.say) && shot.actors.length < 2) {
        issues.push({
          severity: "error",
          code: "ACTOR_COUNT_MISMATCH",
          shotIndex: shot.index,
          needsReview: true,
          message: `Shot ${shot.index}: lời kể nói về 2 người ("${shot.say.slice(0, 64)}...") nhưng chỉ có ${shot.actors.length} nhân vật trên khung hình`,
        });
      }
      const actorIds = new Set(shot.actors.map((a) => a.id));
      for (const nc of namedCast) {
        if (nc.re.test(shot.say) && !actorIds.has(nc.id)) {
          issues.push({
            severity: "error",
            code: "MISSING_NAMED_ACTOR",
            shotIndex: shot.index,
            needsReview: true,
            message: `Shot ${shot.index}: lời kể nhắc trực tiếp nhân vật "${nc.label}" (id: ${nc.id}) nhưng không có mặt trong shot.actors`,
          });
        }
      }
    }

    // 1c. v16 Spoken Visual Element & Cutaway Coverage Gate
    let visualCueMatches = 0;
    for (const rule of VISUAL_ELEMENT_RULES) {
      if (!rule.re.test(shot.say)) continue;
      visualCueMatches++;
      if (!rule.check(shot)) {
        issues.push({
          severity: "error",
          code: "MISSING_VISUAL_ELEMENT",
          shotIndex: shot.index,
          needsReview: true,
          message: `Shot ${shot.index}: lời kể có "${rule.label}" nhưng hình ảnh không thể hiện — ${rule.tip}`,
        });
      }
    }

    // 1d. v16 Pacing / Beat Density Guard (prevents cramming 4 actions into one static 14s shot!)
    const wc = shot.say.trim().split(/\s+/).filter(Boolean).length;
    if (wc > 28 && (visualCueMatches >= 2 || hints.length >= 3)) {
      issues.push({
        severity: "warn",
        code: "SHOT_TOO_DENSE",
        shotIndex: shot.index,
        message: `Shot ${shot.index}: quá dài (${wc} từ) và nhồi ${visualCueMatches} hình ảnh / ${hints.length} hành động vào 1 góc máy — nên cắt thành các cảnh 3–5 giây chuẩn Ricks Clips`,
      });
    }

    // 2. Audio sync accuracy & event density / causality check (Rule 4)
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.syncErrorMs > maxSyncErrorMs) maxSyncErrorMs = ev.syncErrorMs;
      if (ev.syncErrorMs > 300) {
        issues.push({
          severity: "warn",
          code: "TIMING_SYNC_DRIFT",
          shotIndex: shot.index,
          message: `Shot ${shot.index} event #${i} (${ev.action}): lệch mốc lời kể ${ev.syncErrorMs}ms (> 300ms)`,
        });
      }
      if (i > 0 && ev.contactFrame < events[i - 1].contactFrame) {
        issues.push({
          severity: "error",
          code: "CAUSAL_ORDER",
          shotIndex: shot.index,
          message: `Shot ${shot.index}: thứ tự nhân quả sai — event #${i} (${ev.action}) tiếp xúc trước event #${i - 1} (${events[i - 1].action})`,
        });
      }
      if (i > 0 && ev.actor === events[i - 1].actor && ev.contactFrame - events[i - 1].contactFrame < 6) {
        issues.push({
          severity: "warn",
          code: "EVENT_OVERLAP",
          shotIndex: shot.index,
          message: `Shot ${shot.index}: 2 động tác liên tiếp (${events[i - 1].action} -> ${ev.action}) quá sát nhau (< 0.2s)`,
        });
      }
      // Verify target prop/actor actually exists
      const tref = parseTargetRef(ev.target);
      if (tref?.kind === "prop" && findPropIndex(shot.props, tref.id) < 0) {
        issues.push({
          severity: "error",
          code: "MISSING_PROP",
          shotIndex: shot.index,
          needsReview: true,
          message: `Shot ${shot.index} event #${i}: target "${ev.target}" không khớp đạo cụ nào trong shot.props`,
        });
      }
    }

    // 3. Zero-G consistency rule (Rule 3)
    const isZeroG = shot.gravityMode === "zeroG" || (shot.worldFx?.zeroG !== undefined && (shot.worldFx.zeroG.at ?? 0) <= 0.1);
    if (isZeroG) {
      for (const a of shot.actors) {
        if ((a.pose === "walk" || a.pose === "run") && a.gravityMode !== "anchored") {
          issues.push({
            severity: "warn",
            code: "GRAVITY_VIOLATION",
            shotIndex: shot.index,
            message: `Shot ${shot.index}: nhân vật "${a.id}" đang đi/chạy bình thường (${a.pose}) trong cảnh mất trọng lực mà không có điểm bám`,
          });
        }
      }
    }

    // 4. v16 DENSE EVERY-4-FRAME 3D Actor-vs-Solid-Prop AND Actor-vs-Actor penetration / overlap check!
    const loc = shot.location ? locations[shot.location] : undefined;
    if (loc && shot.actors.length > 0 && (shot.props.length > 0 || shot.actors.length > 1)) {
      const axes = axesOf(loc);
      const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;
      const sampleSet = new Set<number>();
      for (let f = 0; f < shot.duration; f += 4) sampleSet.add(f);
      sampleSet.add(Math.max(0, shot.duration - 1));
      for (const e of events) {
        sampleSet.add(e.prepareFrame);
        sampleSet.add(e.contactFrame);
        sampleSet.add(e.endFrame);
      }
      const sampleFrames = [...sampleSet].sort((a, b) => a - b);
      const reportedProp = new Set<string>();
      const reportedActor = new Set<string>();
      // Pairs intentionally in close contact (pullCollar / brawlFight)
      const contactPairs = new Set<string>();
      for (const e of events) {
        if (e.action === "pullCollar" || e.action === "pull") {
          const tr = parseTargetRef(e.target);
          if (tr?.kind === "actor") {
            contactPairs.add([e.actor, tr.id].sort().join("|"));
          }
        }
      }

      for (const f of sampleFrames) {
        const kin = evaluateShotEvents(shot, axes, camTurn, f, timeline.fps);
        const actorWorlds: { id: string; pose: string; pos: [number, number, number] }[] = [];
        for (const a of shot.actors) {
          const ad = kin.actors.get(a.id);
          const ax = a.x + (ad?.dx ?? 0);
          const az = a.z + (ad?.dz ?? 0);
          const ay = (ad?.dy ?? 0) / 212.94;
          const aPos = worldOf(axes, ax, az, ay);
          actorWorlds.push({ id: a.id, pose: ad?.poseOverride ?? a.pose, pos: aPos });

          const actorPose = ad?.poseOverride ?? a.pose;
          const actorSeated = a.seated === true || actorPose === "sit" || actorPose === "sitLow" || actorPose === "drive" || actorPose === "leanBack";
          for (let pi = 0; pi < shot.props.length; pi++) {
            const p = shot.props[pi];
            if (!SOLID_OBSTACLE_TYPES.has(p.type)) continue;
            if (actorSeated && (p.type === "chair" || p.type === "sofa")) continue;
            const ps = kin.props.get(pi);
            // If door is open (> 0.6), passage is clear
            if ((p.type === "door" || p.type === "blast_door_3d") && (ps?.renderState.open ?? 0) > 0.6) continue;
            const hb = OBJECT_ANCHORS[p.type]?.halfBox;
            if (!hb) continue;
            const pPos = worldOf(axes, p.x, p.z, (p.y ?? 0) / 212.94);
            const rx = aPos[0] - pPos[0];
            const rz = aPos[2] - pPos[2];
            const alongRight = Math.abs(rx * axes.right[0] + rz * axes.right[2]);
            const alongBack = Math.abs(rx * axes.back[0] + rz * axes.back[2]);
            const clearX = hb[0] * p.scale * 0.85;
            const clearZ = hb[2] * p.scale * 0.85;
            if (alongRight < clearX && alongBack < clearZ) {
              const key = `${a.id}:${pi}`;
              if (!reportedProp.has(key)) {
                reportedProp.add(key);
                issues.push({
                  severity: "error",
                  code: "BODY_PROP_CLIPPING",
                  shotIndex: shot.index,
                  message: `Shot ${shot.index} (f=${f}): thân nhân vật "${a.id}" bị xuyên vào vật thể "${p.id ?? p.type}" (khoảng cách ngang=${alongRight.toFixed(2)}m, sâu=${alongBack.toFixed(2)}m)`,
                });
              }
            }
          }
        }

        // Pairwise actor-vs-actor overlap check (catches characters standing/walking through each other!)
        for (let i = 0; i < actorWorlds.length; i++) {
          for (let j = i + 1; j < actorWorlds.length; j++) {
            const A = actorWorlds[i];
            const B = actorWorlds[j];
            const pairKey = [A.id, B.id].sort().join("|");
            if (contactPairs.has(pairKey) || A.pose === "brawlFight" || B.pose === "brawlFight") continue;
            const rx = A.pos[0] - B.pos[0];
            const rz = A.pos[2] - B.pos[2];
            const alongRight = Math.abs(rx * axes.right[0] + rz * axes.right[2]);
            const alongBack = Math.abs(rx * axes.back[0] + rz * axes.back[2]);
            if (alongRight < 0.34 && alongBack < 0.28 && !reportedActor.has(pairKey)) {
              reportedActor.add(pairKey);
              issues.push({
                severity: "error",
                code: "ACTOR_OVERLAP",
                shotIndex: shot.index,
                message: `Shot ${shot.index} (f=${f}): nhân vật "${A.id}" và "${B.id}" bị đi/đứng chồng xuyên thân nhau (ngang=${alongRight.toFixed(2)}m, sâu=${alongBack.toFixed(2)}m)`,
              });
            }
          }
        }
      }
    }

    // 5. Cross-shot door state continuity check
    if (shot.location) {
      for (const p of shot.props) {
        if ((p.type === "door" || p.type === "blast_door_3d") && p.id) {
          const key = `${shot.location}:${p.id}`;
          const prev = doorStateByLoc.get(key);
          const init = p.initialState === "open" ? 1 : p.initialState === "closed" || p.initialState === "locked" ? 0 : undefined;
          if (prev !== undefined && init !== undefined && Math.abs(prev - init) > 0.5 && shot.narrativeMode !== "flashback" && shot.narrativeMode !== "hypothetical") {
            issues.push({
              severity: "warn",
              code: "CONTINUITY_JUMP",
              shotIndex: shot.index,
              message: `Shot ${shot.index}: cửa "${p.id}" đổi trạng thái đột ngột (${prev === 1 ? "mở" : "đóng"} -> ${init === 1 ? "mở" : "đóng"}) mà không có hành động mở/đóng`,
            });
          }
          // Record ending state after shot events
          const loc = locations[shot.location];
          if (loc) {
            const axes = axesOf(loc);
            const camTurn = (Math.atan2(axes.back[0], axes.back[2]) * 180) / Math.PI;
            const endKin = evaluateShotEvents(shot, axes, camTurn, Math.max(0, shot.duration - 1), timeline.fps);
            const pi = shot.props.indexOf(p);
            const endOpen = endKin.props.get(pi)?.renderState.open;
            if (endOpen !== undefined) doorStateByLoc.set(key, endOpen);
            else if (init !== undefined) doorStateByLoc.set(key, init);
          }
        }
      }
    }
  }

  return { issues, checkedEvents, maxSyncErrorMs };
}
