// Muse AI Story Doctor — Zero-Dumb-Bug Gate, Action-Speech Sync Auditor, Cinematography Director (--cinema), Anti-Clipping Guard & Viral Packager (v10)
// Usage:
//   npx tsx scripts/story-doctor.ts --audit stories/my-story.json
//   npx tsx scripts/story-doctor.ts --zero-dumb stories/my-story.json
//   npx tsx scripts/story-doctor.ts --cinema stories/my-story.json
//   npx tsx scripts/story-doctor.ts --viral-pack stories/my-story.json [--out=viral_pack.md]
//   npx tsx scripts/story-doctor.ts --actions
//   npx tsx scripts/story-doctor.ts --camera-guide
import fs from "node:fs";
import path from "node:path";
import { StorySchema, type Story, type Shot } from "../src/schema";
import {
  POSES, EXPRESSIONS, LIGHT_PRESETS, COLOR_GRADES, FX,
  CAMERA_MOVES, CAM_ANGLES, LENS_PRESETS, CAM_EASES, CAM_OFFSETS, CAM_SHAKES, DOF_MODES, FRAMINGS, TRANSITIONS,
} from "../src/catalog";
import { SEATED_POSES, STANDING_BREAK_POSES } from "../src/character/poses";
import { buildTimeline } from "../src/timeline";
import { auditTimelineEvents } from "../src/events/validator";
import { auditNarrationVisualSync } from "../src/events/narrationSync";
import { auditCinemaAndMotion, auditFullLogicAndContinuity, auditStoryCraft } from "../src/events/storyQuality";
import { loadLibrary } from "./location-lib";

type SyncRule = {
  label: string;
  verbs: RegExp;
  expectedPoses: string[];
  expectedExprs?: string[];
  suggestedPose: string;
  suggestedExpr?: string;
  tip: string;
};

const SYNC_RULES: SyncRule[] = [
  { label: "Lái xe / cầm vô lăng", verbs: /\b(lái xe|cầm lái|vô lăng|phóng xe|tài xế|driv(e|ing)|steer)\b/i, expectedPoses: ["drive", "rideBike"], suggestedPose: "drive", tip: "Dùng pose 'drive' + seated: true + đặt 'steeringwheel' về ĐÚNG hướng mặt tài xế và z lệch 0.04." },
  { label: "Đạp xe / đi xe máy", verbs: /\b(đạp xe|xe đạp|xe máy|phóng mô tô|cycling|bike|bicycle)\b/i, expectedPoses: ["rideBike", "drive"], suggestedPose: "rideBike", tip: "Dùng pose 'rideBike' để chân tự động đạp vòng tròn nhịp nhàng." },
  { label: "Chạy / bỏ chạy / lao tới", verbs: /(?<!xe\s+(?:đang\s+|vẫn\s+)?)\b(chạy bộ|chạy bán|bỏ chạy|lao tới|phóng đi|rượt|đuổi|sprint|running)\b/i, expectedPoses: ["run", "walk"], suggestedPose: "run", tip: "Dùng pose 'run' kèm moveTo để nhân vật thực sự chạy xuyên cảnh." },
  { label: "Đi bộ / bước tới / rảo bước", verbs: /\b(đi bộ|bước tới|bước vào|rảo bước|dạo|lững thững|walk(ing)?)\b/i, expectedPoses: ["walk", "run", "sneak", "carryPole"], suggestedPose: "walk", tip: "Dùng pose 'walk' + moveTo để bước chân IK khớp với mặt đất." },
  { label: "Lén lút / rón rén", verbs: /\b(lén|rón rén|rình|trốn|nhón chân|sneak|tiptoe)\b/i, expectedPoses: ["sneak", "peek", "cower", "crawl"], suggestedPose: "sneak", tip: "Dùng pose 'sneak' hoặc 'peek' + expression 'scheming' hoặc 'worried'." },
  { label: "Ngồi xuống / ngồi ghế", verbs: /\b(ngồi|ghế|salon|sofa|sit(ting)?|seated)\b/i, expectedPoses: ["sit", "sitLow", "drive", "leanBack", "meditate"], suggestedPose: "sit", tip: "Dùng 'sit'/'sitLow' + seated: true (khóa tư thế ngồi suốt các beat tay!), đặt ghế ở z nhỏ hơn nhân vật 0.05." },
  { label: "Ngủ / ngủ quên / gục", verbs: /\b(ngủ|ngủ quên|thiu thiu|gục|mơ|sleep|nap|asleep)\b/i, expectedPoses: ["leanBack", "lie", "liePull", "sit", "collapse"], expectedExprs: ["sleepy", "yawn"], suggestedPose: "leanBack", suggestedExpr: "sleepy", tip: "Kết hợp pose 'leanBack' (hoặc 'lie') + seated: true + expression 'sleepy' + fx ['zzz']." },
  { label: "Dụi mắt / tỉnh dậy", verbs: /\b(dụi mắt|tỉnh dậy|thức giấc|mở mắt|rub eyes|wake up)\b/i, expectedPoses: ["rubEyes", "shockJump", "lookL", "lookR"], suggestedPose: "rubEyes", suggestedExpr: "surprised", tip: "Dùng beat pose 'rubEyes' ngay từ 'dụi mắt' rồi chuyển 'lookL'/'lookR'." },
  { label: "Nhìn quanh / ngó nghiêng", verbs: /\b(nhìn quanh|ngó|liếc|quan sát|look around)\b/i, expectedPoses: ["lookL", "lookR", "think", "sneak", "peek", "inspect", "flashlight"], suggestedPose: "lookL", tip: "Đặt 2 beat nối tiếp 'lookL' -> 'lookR' cách nhau 0.45s." },
  { label: "Khóc / bật khóc / nước mắt", verbs: /\b(khóc|nước mắt|nức nở|òa khóc|mếu|cry|sob|tears)\b/i, expectedPoses: ["cry", "facepalm", "collapse"], expectedExprs: ["cry", "sad", "puppyEyes"], suggestedPose: "cry", suggestedExpr: "cry", tip: "Dùng pose 'cry' + expression 'cry' để có dòng nước mắt động chảy thật!" },
  { label: "Cười lớn / bật cười / phá lên cười", verbs: /\b(phá lên cười|cười lăn|cười bò|cười lớn|cười sặc|haha|laugh)\b/i, expectedPoses: ["laughBelly", "cheer", "clap", "talk"], expectedExprs: ["laugh", "grin", "happy"], suggestedPose: "laughBelly", suggestedExpr: "laugh", tip: "Dùng pose 'laughBelly' + expression 'laugh' cho cú tấu hài cực đã!" },
  { label: "Giật mình / hết hồn / nhảy dựng", verbs: /\b(giật mình|hết hồn|hoảng hốt|nhảy dựng|tá hỏa|sốc|shock|startle|gasp)\b/i, expectedPoses: ["shockJump", "jawDrop", "freeze", "backAway", "armsUp", "cower", "dodge"], expectedExprs: ["shocked", "surprised", "scared", "terrified", "mindBlown"], suggestedPose: "shockJump", suggestedExpr: "shocked", tip: "Dùng beat pose 'shockJump'/'jawDrop' + expression 'shocked'/'mindBlown' + sfx 'gasp'!" },
  { label: "Ăn / nếm / nhai", verbs: /\b(ăn|húp|nếm|cắn|nhai|thưởng thức|eat|bite|taste)\b/i, expectedPoses: ["eat", "hold", "sit"], suggestedPose: "eat", suggestedExpr: "happy", tip: "Dùng pose 'eat' (tay tự động đưa lên miệng nhịp nhàng) + holding 'phobowl'/'food'/'pizza'." },
  { label: "Uống / nhấp cà phê / uống nước", verbs: /\b(uống|nhấp|hớp|cà phê|trà sữa|bia|drink|sip)\b/i, expectedPoses: ["drink", "hold"], suggestedPose: "drink", tip: "Dùng pose 'drink' + holding 'cup'/'mug'/'bottle'." },
  { label: "Nấu ăn / xào / khuấy nồi", verbs: /\b(nấu|xào|chiên|khuấy|nêm|bếp|cook|stir)\b/i, expectedPoses: ["cook", "hold"], suggestedPose: "cook", tip: "Dùng pose 'cook' (tay khuấy nồi liên tục sống động)." },
  { label: "Đọc sách / xem tài liệu", verbs: /\b(đọc sách|lật trang|tài liệu|đọc báo|tra sổ|read|book)\b/i, expectedPoses: ["read", "pointBook", "pointBook2", "hold", "inspect"], suggestedPose: "read", tip: "Dùng pose 'read' + holding 'book'/'paper'." },
  { label: "Lướt điện thoại / nhắn tin", verbs: /\b(lướt điện thoại|nhắn tin|xem điện thoại|màn hình|tin nhắn|texting|scroll)\b/i, expectedPoses: ["phoneLook", "phone", "hold"], suggestedPose: "phoneLook", tip: "Dùng 'phoneLook' cho lướt/nhắn tin, và 'phone' cho nghe gọi áp tai." },
  { label: "Gọi điện thoại / nghe máy", verbs: /\b(gọi điện|alo|nghe máy|bấm số|call|phone)\b/i, expectedPoses: ["phone", "phoneLook"], suggestedPose: "phone", tip: "Dùng pose 'phone' + holding 'phone'." },
  { label: "Viết / ghi chép / ký tên", verbs: /\b(viết|ghi chép|ghi chú|sổ tay|ký tên|vẽ|làm bài|write|take notes|sign|draw)\b/i, expectedPoses: ["write", "takeNotes", "type"], suggestedPose: "takeNotes", tip: "Dùng pose 'takeNotes' (trinh thám) hoặc 'write' + holding 'pencil'." },
  { label: "Gõ phím / làm việc máy tính", verbs: /\b(gõ phím|máy tính|laptop|code|nhập liệu|type|typing)\b/i, expectedPoses: ["type", "sit"], suggestedPose: "type", tip: "Dùng pose 'type' với prop 'laptop' hoặc 'computer' đặt thấp trước mặt." },
  { label: "Đếm tiền / phát tài / trúng số", verbs: /\b(đếm tiền|tiền tỷ|trúng số|phát tài|giàu|count money|rich)\b/i, expectedPoses: ["countMoney", "cheer", "holdUp"], suggestedPose: "countMoney", suggestedExpr: "starstruck", tip: "Dùng pose 'countMoney' + expression 'starstruck' + fx ['money','sparkle']!" },
  { label: "Vỗ tay / hoan hô / ăn mừng", verbs: /\b(vỗ tay|hoan hô|ăn mừng|chiến thắng|thành công|clap|cheer|celebrate)\b/i, expectedPoses: ["clap", "cheer", "armsUp", "dance"], suggestedPose: "cheer", suggestedExpr: "happy", tip: "Dùng 'clap' hoặc 'cheer' + fx 'confetti' + sfx 'success'." },
  { label: "Cầu xin / van xin / lạy", verbs: /\b(cầu xin|van xin|van nài|năn nỉ|khấn|cầu nguyện|quỳ lạy|pray|beg|please)\b/i, expectedPoses: ["pray", "beg", "bow", "collapse"], suggestedPose: "beg", suggestedExpr: "puppyEyes", tip: "Dùng pose 'beg' hoặc 'pray' + expression 'puppyEyes'/'worried'." },
  { label: "Buộc tội / chỉ thẳng mặt / phản đối", verbs: /\b(phản đối|buộc tội|chỉ thẳng|kẻ gian|thủ phạm|objection|accuse)\b/i, expectedPoses: ["accuse", "point", "pointUp"], suggestedPose: "accuse", suggestedExpr: "determined", tip: "Dùng pose 'accuse' + camera 'crashZoom' + fx ['speedlines','shockwave']!" },
  { label: "Nảy ra ý tưởng / phát hiện / bí mật", verbs: /\b(nảy ra|phát hiện|sáng kiến|à há|bí mật|eureka|idea)\b/i, expectedPoses: ["pointUp", "think", "whisper", "inspect"], suggestedPose: "pointUp", suggestedExpr: "starstruck", tip: "Dùng pose 'pointUp' + fx ['sparkle'] + sfx 'ding'!" },
  { label: "Thì thầm / nói nhỏ", verbs: /\b(thì thầm|nói nhỏ|ghé tai|whisper)\b/i, expectedPoses: ["whisper", "talk"], suggestedPose: "whisper", suggestedExpr: "scheming", tip: "Dùng pose 'whisper' + expression 'scheming'." },
  { label: "Đấm / đánh / đá / né đòn", verbs: /\b(đấm|đánh|tát|đá|né|tung cú|punch|kick|dodge)\b/i, expectedPoses: ["punch", "kick", "dodge", "hammer", "swordSlash", "shieldBlock"], suggestedPose: "punch", suggestedExpr: "furious", tip: "Dùng 'punch'/'kick'/'dodge' + fx ['shockwave','shake'] + sfx 'punch'!" },
  { label: "Nhảy múa / quẩy", verbs: /\b(nhảy múa|nhảy nhót|quẩy|khiêu vũ|dance|groove)\b/i, expectedPoses: ["dance", "cheer"], suggestedPose: "dance", suggestedExpr: "happy", tip: "Dùng pose 'dance' để tay chân và thân nhịp nhàng theo điệu nhạc." },
  { label: "Quét nhà / lau dọn", verbs: /\b(quét|lau dọn|dọn dẹp|sweep|clean)\b/i, expectedPoses: ["sweep", "hold"], suggestedPose: "sweep", tip: "Dùng pose 'sweep' + holding 'broom'." },
  { label: "Chụp ảnh / selfie / quay phim", verbs: /\b(chụp ảnh|chụp hình|selfie|tự sướng|tách|camera|photo)\b/i, expectedPoses: ["photo", "selfie", "holdUp"], suggestedPose: "selfie", tip: "Dùng 'selfie' hoặc 'photo' + fx ['flash'] + sfx 'shutter'!" },
  { label: "Xem đồng hồ / trễ giờ", verbs: /\b(xem đồng hồ|trễ giờ|muộn rồi|check watch|late)\b/i, expectedPoses: ["checkWatch", "shockJump"], suggestedPose: "checkWatch", suggestedExpr: "worried", tip: "Dùng pose 'checkWatch' + sfx 'tick'." },
  { label: "Chào / vẫy tay", verbs: /\b(vẫy tay|chào|tạm biệt|wave|goodbye)\b/i, expectedPoses: ["wave", "salute"], suggestedPose: "wave", tip: "Dùng pose 'wave' (hoặc 'salute' cho cảnh sát/bộ đội/nhân viên)." },
  { label: "Gật đầu / đồng ý", verbs: /\b(gật đầu|gật|đồng ý|ok luôn|nod)\b/i, expectedPoses: ["nod", "bow"], suggestedPose: "nod", tip: "Đặt beat pose 'nod' ngay từ 'gật' rồi chuyển về 'stand'/'sit' sau 0.5s." },
  { label: "Lắc đầu / từ chối", verbs: /\b(lắc đầu|từ chối|không đời nào|shake head)\b/i, expectedPoses: ["shakeHead", "shakeL", "shakeR"], suggestedPose: "shakeHead", tip: "Dùng beat 'shakeHead' hoặc cặp 'shakeL' -> 'shakeR'." },
  { label: "Ngất / gục ngã / quỳ sụp", verbs: /\b(ngất|gục ngã|quỳ sụp|suy sụp|tuyệt vọng|collapse|faint)\b/i, expectedPoses: ["collapse", "fall", "lie"], suggestedPose: "collapse", suggestedExpr: "dead", tip: "Dùng pose 'collapse' + expression 'dead' hoặc 'cry'." },
  // v10 Multi-Genre Rules (Horror / Mystery / Comedy / Fantasy)
  { label: "Run sợ / lạnh cóng (Kinh dị)", verbs: /\b(run rẩy|run bần bật|lạnh gáy|lạnh sống lưng|rùng mình|shiver|tremble)\b/i, expectedPoses: ["shiver", "cower", "freeze"], expectedExprs: ["terrified", "scared", "worried"], suggestedPose: "shiver", suggestedExpr: "terrified", tip: "Dùng pose 'shiver' (tay ôm thân run liên tục!) + expression 'terrified' + fx ['fogCrawl']." },
  { label: "Soi đèn pin / rọi bóng tối", verbs: /\b(đèn pin|soi đèn|rọi đèn|chiếu đèn|flashlight)\b/i, expectedPoses: ["flashlight", "inspect", "peek"], suggestedPose: "flashlight", tip: "Dùng pose 'flashlight' (tay quét tia đèn mượt) + holding 'lantern' + fx ['spotlightScan']." },
  { label: "Đứng hình / đông cứng", verbs: /\b(đứng hình|đông cứng|chết trân|sững người|freeze)\b/i, expectedPoses: ["freeze", "jawDrop", "shockJump"], expectedExprs: ["terrified", "shocked", "mindBlown"], suggestedPose: "freeze", suggestedExpr: "terrified", tip: "Dùng pose 'freeze' + camera 'dollyZoom' hoặc 'locked'!" },
  { label: "Bò / trườn / lùi lại", verbs: /\b(lùi lại|giật lùi|bò ra|trườn|back away|crawl)\b/i, expectedPoses: ["backAway", "crawl", "dodge", "cower"], suggestedPose: "backAway", suggestedExpr: "scared", tip: "Dùng pose 'backAway' hoặc 'crawl' + expression 'scared'/'terrified'." },
  { label: "Soi manh mối / mở cửa / phá khóa", verbs: /\b(manh mối|kính lúp|soi kỹ|mở cửa|vặn nắm cửa|mở khóa|phá khóa|inspect|unlock|open door)\b/i, expectedPoses: ["inspect", "openDoor", "unlock", "peek", "takeNotes"], suggestedPose: "inspect", tip: "Dùng 'inspect' (+ holding 'magnifier'), 'openDoor', hoặc 'unlock' (+ holding 'key')." },
  { label: "Vỗ trán / há hốc mồm / khoe cơ (Hài)", verbs: /\b(vỗ trán|bó tay|há hốc|rớt hàm|gồng cơ|khoe cơ|jaw drop|facepalm|flex)\b/i, expectedPoses: ["slapForehead", "facepalm", "jawDrop", "flex"], suggestedPose: "jawDrop", suggestedExpr: "mindBlown", tip: "Dùng 'jawDrop'/'slapForehead'/'flex' + fx ['comicBam']!" },
  { label: "Phép thuật / bay lơ lửng / chém kiếm / triệu hồi (Giả tưởng)", verbs: /\b(phép thuật|niệm chú|bay lơ lửng|lơ lửng|chém|rút kiếm|đỡ đòn|khiên|triệu hồi|cổng không gian|cast spell|levitate|summon)\b/i, expectedPoses: ["castSpell", "levitate", "swordSlash", "shieldBlock", "summon"], suggestedPose: "castSpell", suggestedExpr: "starstruck", tip: "Dùng 'castSpell'/'levitate'/'summon'/'swordSlash' + fx ['magicCircle','portalSwirl']!" },
  // v11 What-If / Giáo Sư Bút Long-Form Rules
  { label: "Kiểm tra túi / tiền nhảy ra", verbs: /(kiểm tra túi|móc túi|túi áo|nhảy tiền|rơi tiền|hai nghìn|2\.000)/i, expectedPoses: ["checkPocket", "dropMoney", "countMoney", "holdUp"], suggestedPose: "checkPocket", suggestedExpr: "shocked", tip: "Dùng pose 'checkPocket' / 'dropMoney' + holding 'moneybill' + callout '+2.000đ!'." },
  { label: "Ngại ngùng / đỏ mặt với Crush", verbs: /(ngại ngùng|đỏ mặt|thích cậu|crush|thổ lộ|tỏ tình)/i, expectedPoses: ["blushShy", "wave", "talk", "reachGlass"], expectedExprs: ["blush", "love", "happy", "heartbreak"], suggestedPose: "blushShy", suggestedExpr: "blush", tip: "Dùng pose 'blushShy' + expression 'blush'/'love' để Crush siêu dễ thương!" },
  { label: "Lạnh cóng / ôm thân / rét run", verbs: /(lạnh cóng|ôm thân|rét run|đóng băng|máy sưởi tắt)/i, expectedPoses: ["hugSelf", "shiver", "cower"], expectedExprs: ["frozenCold", "scared", "worried"], suggestedPose: "hugSelf", suggestedExpr: "frozenCold", tip: "Dùng pose 'hugSelf' + expression 'frozenCold' (má xanh run lập cập!)." },
  { label: "Chặn cửa / giữ cửa / đè cửa", verbs: /(chặn cửa|giữ cửa|đè cửa|đừng mở|đóng chặt cửa)/i, expectedPoses: ["barricade", "push", "handSign", "protect"], suggestedPose: "barricade", suggestedExpr: "scared", tip: "Dùng pose 'barricade' hoặc 'handSign' (+ holding 'warningnote', holdingLabel: 'ĐỪNG MỞ!')." },
  { label: "Gọi bộ đàm / cứu hộ / nhóm lửa", verbs: /(bộ đàm|cứu hộ|tín hiệu|nhóm lửa|đốt lửa)/i, expectedPoses: ["radioTalk", "buildFire", "phone"], suggestedPose: "radioTalk", tip: "Dùng pose 'radioTalk' (+ holding 'walkietalkie') hoặc 'buildFire'." },
  { label: "Đấu trí IQ / EQ / tự tin chỉ đầu", verbs: /(iq 1000|eq 1000|thiên tài|tính toán|đấu trí|nhếch mép)/i, expectedPoses: ["pointBrain", "chinSmug", "think", "crossed"], expectedExprs: ["genius", "smug", "cool", "scheming"], suggestedPose: "pointBrain", suggestedExpr: "genius", tip: "Dùng 'pointBrain' + 'genius' (IQ) đối đầu 'chinSmug' + 'smug' (EQ) + splitLabel!" },
  { label: "Áp tay lên kính / bảo vệ / che chở", verbs: /(áp tay lên kính|cửa kính|bảo vệ|che chở|đứng chắn)/i, expectedPoses: ["reachGlass", "protect", "barricade"], suggestedPose: "reachGlass", tip: "Dùng 'reachGlass' (áp tay kính cực cảm động!) hoặc 'protect' (đứng chắn bảo vệ!)." },
];

const BORING_HOOK_RE = /^(xin chào|chào các bạn|chào mừng|hôm nay (mình|chúng ta|tôi)|trong video này|hello everyone|welcome back|today we)/i;
const VEHICLE_PROPS = new Set(["steeringwheel", "wheel", "car", "truck", "bike", "train", "motorbike"]);
const SEAT_PROPS = new Set(["bench", "chair", "stool", "couch", "bed"]);

// v10 Zero-Dumb-Bug Detectors (Vietnamese diacritic-safe — no ASCII \b traps!)
const SEATED_TEXT_RE = /(ngồi|trên ghế|ngả lưng|ghế cuối|ghế phụ|cầm lái|vô lăng|lái xe|trên xe buýt)/i;
const STAND_UP_TEXT_RE = /(đứng dậy|đứng lên|bước xuống|bước ra|chạy ra|chạy đi|nhảy lên|đi bộ|bước tới|đứng chờ)/i;
const STANDING_ONLY_TEXT_RE = /(đứng chờ|đứng sững|đứng giữa|bước tới|bước vào|chạy thục mạng|chạy tới|đi bộ|rảo bước)/i;
const HOLD_TEXT_RE = /(cầm tô|đưa cho|cầm bát|cầm đèn|soi đèn|cầm kính lúp|cầm chìa khóa|cầm kiếm|cầm tiền|cầm tờ|cầm điện thoại|cầm tách|cầm ly|cầm cốc|cầm sổ)/i;
const DIALOGUE_TEXT_RE = /[:""“”]|(hỏi|đáp|nói|cười|quát|hét|thì thầm)\s*:/i;

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export type DumbBugResult = {
  errors: string[];
  warnings: string[];
  motionRisk: string[];
};

export function runZeroDumbChecks(story: Story, opts: { strictContinuity?: boolean } = {}): DumbBugResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const motionRisk: string[] = [];
  const castNames = Object.entries(story.cast).flatMap(([id, c]) => [id, ...(c.name ? c.name.split(/\s+/).filter((w) => w.length >= 2) : [])]);

  let staticOrRepeatStreak = 0;
  let totalManualSfx = 0;

  story.shots.forEach((shot, i) => {
    totalManualSfx += shot.sfx.length + shot.beats.filter((b) => b.sfx).length;

    // DUMB BUG #1: Shot 0 mentions a character yet actors: [] (exact B02 S0 bug!)
    if (i === 0 && shot.actors.length === 0) {
      const mentionsPerson = /\b(anh|chị|ông|bà|bác|cô|chú|cậu|em|nhân vật)\b/i.test(shot.say)
        || castNames.some((nm) => new RegExp(`\\b${nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(shot.say));
      if (mentionsPerson) {
        errors.push(`❌ Shot 0 [LỖI NGỚ NGẨN #1 — NHẮC NGƯỜI NHƯNG MÀN HÌNH TRỐNG]: Lời đọc nói về nhân vật ("${shot.say.slice(0, 48)}...") nhưng actors: [] (không có ai trên khung hình)!`);
      }
    }

    // DUMB BUG #2: "ĐỌC NGỒI MÀ HÌNH ĐỨNG" (or beat forces standing while text says sitting!)
    if (shot.actors.length > 0 && SEATED_TEXT_RE.test(shot.say) && !STAND_UP_TEXT_RE.test(shot.say)) {
      const anySeatedActor = shot.actors.some((a) => a.seated === true || SEATED_POSES.has(a.pose) || a.pose === "meditate");
      if (!anySeatedActor) {
        errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #2 — ĐỌC NGỒI MÀ HÌNH ĐỨNG]: Lời đọc nói đang ngồi/lái xe ("${shot.say.slice(0, 52)}...") nhưng KHÔNG có nhân vật nào dùng pose ngồi (sit/sitLow/drive/leanBack) hay seated: true!`);
      }
      // Also catch explicit standing beat during a seated line
      for (const b of shot.beats) {
        if (!b.pose) continue;
        const targetId = b.actor ?? shot.actors[0]?.id;
        const actor = shot.actors.find((a) => a.id === targetId);
        if (actor && (actor.seated === true || SEATED_POSES.has(actor.pose)) && STANDING_BREAK_POSES.has(b.pose)) {
          errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #2 — BEAT LÀM NHÂN VẬT ĐỨNG PHẮT DẬY]: Nhân vật "${actor.id}" đang ngồi (${actor.pose}) nhưng beat @ "${b.at}" đổi sang pose đứng "${b.pose}" dù lời không nói đứng dậy!`);
        }
      }
    }

    // DUMB BUG #3: "ĐỌC ĐỨNG / ĐI / CHẠY MÀ HÌNH NGỒI"
    if (shot.actors.length > 0 && STANDING_ONLY_TEXT_RE.test(shot.say) && !SEATED_TEXT_RE.test(shot.say)) {
      const allStuckSeated = shot.actors.every((a) => {
        const startsSeated = SEATED_POSES.has(a.pose);
        const standsInBeat = shot.beats.some((b) => (b.actor ?? shot.actors[0]?.id) === a.id && b.pose && STANDING_BREAK_POSES.has(b.pose));
        const walks = a.moveTo !== undefined && Math.abs(a.moveTo - a.x) > 0.02;
        return startsSeated && !standsInBeat && !walks;
      });
      if (allStuckSeated) {
        errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #3 — ĐỌC ĐỨNG/ĐI/CHẠY MÀ HÌNH NGỒI]: Lời đọc nói đứng/đi/chạy ("${shot.say.slice(0, 52)}...") nhưng toàn bộ nhân vật đang ngồi im!`);
      }
    }

    // DUMB BUG #4: "ĐỌC CẦM / ĐƯA / SOI ĐÈN MÀ TAY KHÔNG"
    if (shot.actors.length > 0 && HOLD_TEXT_RE.test(shot.say)) {
      const hasHolding = shot.actors.some((a) => !!a.holding) || shot.beats.some((b) => !!b.holding) || shot.props.length > 0;
      if (!hasHolding) {
        errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #4 — ĐỌC CẦM ĐỒ MÀ TAY KHÔNG]: Lời đọc nói cầm/đưa/soi vật ("${shot.say.slice(0, 52)}...") nhưng không có actor.holding, beat.holding hay prop nào!`);
      }
    }

    // DUMB BUG #5: Conversation facing away OR driver facing away from steeringwheel (exact B02 bactai bug!)
    if (shot.actors.length >= 2 && (shot.quote || DIALOGUE_TEXT_RE.test(shot.say))) {
      const sorted = [...shot.actors].sort((a, b) => a.x - b.x);
      const left = sorted[0], right = sorted[sorted.length - 1];
      const bothBackToBack = left.facing === "left" && right.facing === "right" && left.pose !== "drive" && right.pose !== "drive";
      if (bothBackToBack) {
        errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #5 — ĐỐI THOẠI QUAY LƯNG VÀO NHAU]: "${left.id}" (x:${left.x}) quay trái còn "${right.id}" (x:${right.x}) quay phải -> hai người nói chuyện nhưng quay lưng vào nhau!`);
      }
    }
    const wheel = shot.props.find((p) => p.type === "steeringwheel");
    if (wheel) {
      const driver = shot.actors.find((a) => a.pose === "drive" || shot.beats.some((b) => b.actor === a.id && b.pose === "drive"));
      if (driver) {
        if ((wheel.x > driver.x + 0.04 && driver.facing === "left") || (wheel.x < driver.x - 0.04 && driver.facing === "right")) {
          errors.push(`❌ Shot ${i} [LỖI NGỚ NGẨN #5 — TÀI XẾ QUAY LƯNG VỚI VÔ LĂNG]: "${driver.id}" (x:${driver.x}, facing:"${driver.facing}") nhưng steeringwheel ở x:${wheel.x} nằm SAU LƯNG tài xế!`);
        }
      }
    }

    // DUMB BUG #6: Direct spoken dialogue without `quote` or `talking: true`
    if (shot.actors.length > 0 && DIALOGUE_TEXT_RE.test(shot.say)) {
      const anyoneTalking = !!shot.quote || shot.actors.some((a) => a.talking === true);
      if (!anyoneTalking) {
        warnings.push(`⚠️  Shot ${i} [MẤT NHÉP MIỆNG]: Có lời thoại trực tiếp ("${shot.say.slice(0, 48)}...") nhưng quên set \`quote: "<actor_id>"\` hoặc \`talking: true\` -> miệng nhân vật sẽ ngậm im khi nói!`);
      }
    }

    // LOW-MOTION RISK PREDICTOR (predicts motion.median < 10% BEFORE rendering!)
    const isLowMotionCam = shot.camera === "static" || shot.camera === "locked" || (shot.camSpeed !== undefined && shot.camSpeed < 0.5);
    const sameCamAsPrev = i > 0 && shot.camera === story.shots[i - 1].camera && shot.framing === story.shots[i - 1].framing;
    if (isLowMotionCam || (shot.camera === "drift" && shot.beats.length === 0 && shot.actors.every((a) => a.moveTo === undefined))) {
      staticOrRepeatStreak++;
      if (staticOrRepeatStreak >= 3) {
        motionRisk.push(`⚠️  Shot ${i - 2}..${i} [RỦI RO MOTION < 10%]: 3 cảnh liên tiếp quá tĩnh (ít beat, không moveTo, camera ít đổi) -> dễ kéo motion.median tụt dưới sàn 10%! Hãy xen kẽ pushIn/arcRight/craneUp/dollyZoom + thêm beat zoom/hành động.`);
      }
    } else if (!sameCamAsPrev) {
      staticOrRepeatStreak = 0;
    }
  });

  // DUMB BUG #7: Silent soundscape
  if (story.noTransitionSfx && totalManualSfx < 3) {
    warnings.push(`⚠️  [LỖI ÂM THANH PHIM CÂM]: Bật \`noTransitionSfx: true\` nhưng cả phim chỉ có ${totalManualSfx} tiếng SFX -> video mất hẳn nhịp chuyển cảnh! Đặt \`noTransitionSfx: false\` và thêm 6–10 SFX đúng hành động.`);
  }

  // Global motion diversity risk
  const driftOnlyRatio = story.shots.filter((s) => s.camera === "drift" || s.camera === "static" || s.camera === "locked").length / Math.max(1, story.shots.length);
  if (story.shots.length >= 5 && driftOnlyRatio > 0.65) {
    motionRisk.push(`⚠️  [RỦI RO MOTION < 10%]: ${Math.round(driftOnlyRatio * 100)}% số cảnh chỉ dùng drift/static/locked! Để chắc chắn đạt motion.median >= 10% (mục tiêu 12–17%), tối thiểu 50% số cảnh nên dùng pushIn, pullOut, arcLeft, arcRight, panLeft, panRight, craneUp, craneDown, flyThrough, tracking, dollyZoom hoặc crashZoom.`);
  }

  // v15 Causal Event, Clipping & Continuity Audit (Rule 1-6)
  try {
    const usedLocs = [...new Set(story.shots.flatMap((s) => (s.location ? [s.location] : [])))];
    const lib = usedLocs.length ? loadLibrary() : null;
    const locMap = lib
      ? Object.fromEntries(lib.locations.filter((l) => usedLocs.includes(l.name)).map((l) => [l.name, l]))
      : {};
    const tl = buildTimeline(story, null, null, null);
    const evAudit = auditTimelineEvents(tl, locMap);
    const usesV15Events = story.shots.some((s) => (s.events?.length ?? 0) > 0);
    for (const issue of evAudit.issues) {
      const isHardStructural =
        issue.code === "CAUSAL_ORDER" ||
        issue.code === "BODY_PROP_CLIPPING" ||
        issue.code === "ACTOR_OVERLAP" ||
        (usesV15Events &&
          (issue.code === "MISSING_PROP" ||
            issue.code === "ACTOR_COUNT_MISMATCH" ||
            issue.code === "MISSING_NAMED_ACTOR" ||
            issue.code === "MISSING_VISUAL_ELEMENT")) ||
        (issue.code === "MISSING_PROP" && issue.message.includes('target "'));
      if (issue.severity === "error" && isHardStructural) {
        errors.push(`❌ [v16:${issue.code}] ${issue.message}`);
      } else {
        warnings.push(`⚠️  [v16:${issue.code}${issue.needsReview ? " — CẦN KIỂM TRA" : ""}] ${issue.message}`);
      }
    }
    // v32/v34 ShotDirector 1:1 Narration-to-Visual & Prop-State Sync Audit
    const syncIssues = auditNarrationVisualSync(story, locMap, lib?.objects ?? {});
    for (const si of syncIssues) {
      const hardSync =
        si.code === "WRONG_ACTOR_FACING_PROP" ||
        si.code === "MISSING_PRESS_EVENT" ||
        si.code === "MISSING_WRITTEN_TEXT_VISUAL" ||
        si.code === "MISSING_EYEWEAR_VISUAL" ||
        si.code === "MISSING_LIGHT_TOGGLE_STATE" ||
        si.code === "MISSING_CONTAINER_STATE";
      if (si.severity === "error" && hardSync) {
        errors.push(`❌ [v34:${si.code}] ${si.message}`);
      } else {
        warnings.push(`⚠️  [v34:${si.code}] ${si.message}`);
      }
    }
    // v36 Logic, World Continuity, Crowd Presence & Prop Consistency Audit
    const logicIssues = auditFullLogicAndContinuity(story);
    for (const li of logicIssues) {
      if (li.severity === "error" && opts.strictContinuity) errors.push(`❌ [v36:${li.code}] ${li.message}`);
      else warnings.push(`⚠️  [v36:${li.code}] ${li.message}`);
    }
  } catch {
    // Non-fatal fallback if library files are unavailable in isolated unit tests
  }

  return { errors, warnings, motionRisk };
}

function auditStory(story: Story, filePath: string, zeroDumbOnly = false) {
  console.log(`\n🩺 STORY DOCTOR v10 AUDIT — "${story.title}" (${path.basename(filePath)})`);
  console.log("═".repeat(76));

  const dumb = runZeroDumbChecks(story, { strictContinuity: true });
  let errors = dumb.errors.length;
  let warnings = dumb.warnings.length + dumb.motionRisk.length;
  const syncHits: string[] = [];
  const clipHits: string[] = [];
  const pacingHits: string[] = [];

  if (zeroDumbOnly) {
    console.log(`\n🚨 ZERO-DUMB-BUG GATE (${dumb.errors.length} lỗi ngớ ngẩn, ${dumb.warnings.length} cảnh báo, ${dumb.motionRisk.length} rủi ro motion):`);
    if (!dumb.errors.length && !dumb.warnings.length && !dumb.motionRisk.length) {
      console.log("   ✅ TUYỆT ĐỐI SẠCH LỖI NGỚ NGẨN! Tư thế ngồi/đứng, cầm đồ, hướng mặt, nhép miệng, SFX và độ động motion >= 10% đều đạt chuẩn!\n");
    } else {
      dumb.errors.forEach((e) => console.log("   " + e));
      dumb.warnings.forEach((w) => console.log("   " + w));
      dumb.motionRisk.forEach((m) => console.log("   " + m));
      console.log("");
    }
    if (dumb.errors.length > 0) process.exitCode = 1;
    return;
  }

  const locations = new Set<string>();
  const lightSet = new Set<string>();
  let totalWords = 0;
  let totalBeats = 0;
  let totalFx = 0;

  story.shots.forEach((shot: Shot, i: number) => {
    const wc = wordCount(shot.say);
    totalWords += wc;
    totalBeats += shot.beats.length;
    totalFx += shot.fx.length + shot.beats.filter((b) => b.fx).length;
    if (shot.location) locations.add(shot.location);
    if (shot.light) lightSet.add(shot.light);

    // 1. Hook audit (Shot 0)
    if (i === 0) {
      if (BORING_HOOK_RE.test(shot.say.trim())) {
        errors++;
        pacingHits.push(`❌ Shot 0 (HOOK): Mở đầu nhàm chán ("${shot.say.slice(0, 42)}...")! CẤM chào hỏi/giới thiệu — vào thẳng cú sốc/tình huống nghịch lý trong 2 giây đầu!`);
      }
      if (wc > 18) {
        warnings++;
        pacingHits.push(`⚠️  Shot 0 (HOOK): ${wc} từ hơi dài cho 2.5 giây đầu (chuẩn viral: 7–15 từ sắc lẹm + hành động mạnh ngay frame 0).`);
      }
      if (shot.actors.length > 0 && shot.actors.every((a) => a.pose === "stand" && a.expression === "neutral") && shot.beats.length === 0) {
        warnings++;
        pacingHits.push(`⚠️  Shot 0 (HOOK): Nhân vật đứng 'stand' + mặt 'neutral' quá tĩnh ở giây đầu — hãy đổi sang pose & biểu cảm kịch tính ngay!`);
      }
    }

    // 2. 3D Location check
    if (!shot.location && shot.bg !== "void") {
      warnings++;
      pacingHits.push(`⚠️  Shot ${i}: Đang dùng nền 2D phẳng (bg="${shot.bg}") — nên chuyển sang 1 trong 26 map 3D 'open_world_*' để có chiều sâu điện ảnh!`);
    }

    // 3. Pacing & Beat density check
    if (wc > 22 && shot.beats.length === 0) {
      warnings++;
      pacingHits.push(`⚠️  Shot ${i}: Câu thoại dài ${wc} từ nhưng có 0 beats — người xem sẽ thấy nhân vật đứng đơ! Hãy thêm 1–2 beat đổi pose/expression/zoom giữa câu.`);
    }

    // 4. Action-to-Speech Sync Audit
    const posesInShot = new Set<string>();
    const exprsInShot = new Set<string>();
    shot.actors.forEach((a) => {
      posesInShot.add(a.pose);
      exprsInShot.add(a.expression);
      if (a.moveTo !== undefined && Math.abs(a.moveTo - a.x) > 0.03) posesInShot.add("walk");
    });
    shot.beats.forEach((b) => {
      if (b.pose) posesInShot.add(b.pose);
      if (b.expression) exprsInShot.add(b.expression);
    });

    if (shot.actors.length > 0) {
      for (const rule of SYNC_RULES) {
        if (!rule.verbs.test(shot.say)) continue;
        const poseOk = rule.expectedPoses.some((p) => posesInShot.has(p));
        const exprOk = !rule.expectedExprs || rule.expectedExprs.some((e) => exprsInShot.has(e));
        if (!poseOk || !exprOk) {
          warnings++;
          const m = shot.say.match(rule.verbs);
          const cue = m ? m[0] : rule.label;
          const beatFix = JSON.stringify({
            at: cue,
            actor: shot.actors[0].id,
            pose: rule.suggestedPose,
            ...(rule.suggestedExpr ? { expression: rule.suggestedExpr } : {}),
          });
          syncHits.push(
            `⚠️  Shot ${i} [${rule.label}]: Lời kể có "${cue}" nhưng nhân vật chỉ có pose [${[...posesInShot].join(", ")}] / mặt [${[...exprsInShot].join(", ")}].\n` +
            `      → Gợi ý beat chuẩn: ${beatFix}\n` +
            `      → Mẹo: ${rule.tip}`
          );
        }
      }
    }

    // 5. Anti-Clipping & Vehicle-Collision Guard (kills "bánh xe dính lên nhân vật"!)
    for (let a1 = 0; a1 < shot.actors.length; a1++) {
      const A = shot.actors[a1];
      for (let a2 = a1 + 1; a2 < shot.actors.length; a2++) {
        const B = shot.actors[a2];
        if (Math.abs(A.x - B.x) < 0.14 && Math.abs(A.z - B.z) < 0.08) {
          errors++;
          clipHits.push(`❌ Shot ${i}: Nhân vật "${A.id}" (${A.x},${A.z}) và "${B.id}" (${B.x},${B.z}) đứng đè lên nhau! Hãy tách x cách nhau tối thiểu 0.22.`);
        }
      }
      shot.props.forEach((p, pi) => {
        const dx = Math.abs(A.x - p.x);
        const dz = Math.abs(A.z - p.z);
        if (VEHICLE_PROPS.has(p.type)) {
          if (dx < 0.10 && dz < 0.06) {
            errors++;
            clipHits.push(
              `❌ Shot ${i}: LỖI DÍNH XE/VÔ LĂNG! Prop "${p.type}"[${pi}] tại (x:${p.x}, z:${p.z}) đè thẳng lên nhân vật "${A.id}" (x:${A.x}, z:${A.z})!\n` +
              `      → Sửa ngay: với 'steeringwheel', đặt lệch x khoảng ±0.15 về phía mặt lái xe và z nhỏ hơn 0.04 (hoặc dùng 3D 'dashboard_steering' trong map).`
            );
          }
        } else if (SEAT_PROPS.has(p.type)) {
          if (dx < 0.12 && p.z >= A.z && (A.seated === true || SEATED_POSES.has(A.pose))) {
            warnings++;
            clipHits.push(
              `⚠️  Shot ${i}: Ghế "${p.type}"[${pi}] có z=${p.z} >= z nhân vật "${A.id}" (${A.z}) -> thanh ghế có thể cắt ngang bụng nhân vật!\n` +
              `      → Sửa ngay: đặt ghế ở z=${Math.max(0.1, Number((A.z - 0.05).toFixed(2)))} (nằm sau nhân vật 0.05).`
            );
          }
        }
      });
    }
  });

  // 6. Global Viral Retention Checks
  if (story.shots.length < 4) {
    warnings++;
    pacingHits.push(`⚠️  Tổng số shot chỉ có ${story.shots.length} — video Shorts cuốn hút nên có 8–16 shot (đổi góc/cảnh mỗi 2.5–4 giây).`);
  }
  if (locations.size < 2 && story.shots.length >= 4) {
    warnings++;
    pacingHits.push(`⚠️  Toàn bộ câu chuyện chỉ dùng ${locations.size} bối cảnh — nên chuyển ít nhất 2–3 bối cảnh 3D để tạo cảm giác thế giới mở cuốn hút.`);
  }
  const lastSay = story.shots[story.shots.length - 1]?.say ?? "";
  if (/\b(hãy like|nhớ đăng ký|bấm subscribe|đừng quên nhấn chuông|smash that like)\b/i.test(lastSay)) {
    warnings++;
    pacingHits.push(`⚠️  Shot cuối có câu xin like/sub lộ liễu ("${lastSay.slice(0, 48)}...") — khán giả Shorts thường vuốt đi ngay! Hãy dùng câu kết Twist/Loop + để CTA nhẹ ở bình luận ghim.`);
  }

  // Print Report
  console.log(`📊 Thống kê nhanh: ${story.shots.length} shots | ${totalWords} từ (~${Math.round(totalWords / 3.1)}s) | ${locations.size} bối cảnh 3D | ${totalBeats} beats | ${totalFx} FX`);

  console.log(`\n🚨 0. ZERO-DUMB-BUG GATE (${dumb.errors.length} lỗi ngớ ngẩn, ${dumb.warnings.length} cảnh báo, ${dumb.motionRisk.length} rủi ro motion):`);
  if (!dumb.errors.length && !dumb.warnings.length && !dumb.motionRisk.length) {
    console.log("   ✅ Tuyệt đối sạch lỗi ngớ ngẩn (ngồi/đứng, cầm đồ, hướng mặt, nhép miệng, SFX, motion >= 10%)!");
  } else {
    dumb.errors.forEach((h) => console.log("  " + h));
    dumb.warnings.forEach((h) => console.log("  " + h));
    dumb.motionRisk.forEach((h) => console.log("  " + h));
  }

  console.log(`\n🎬 1. KIỂM TRA KHỚP HÀNH ĐỘNG – LỜI NÓI (${syncHits.length} cảnh báo):`);
  if (!syncHits.length) console.log("   ✅ Tuyệt vời! Mọi động từ hành động đều khớp pose & biểu cảm!");
  else syncHits.forEach((h) => console.log("  " + h));

  console.log(`\n🚗 2. CHỐNG DÍNH BÁNH XE / GHẾ / CHỒNG NHÂN VẬT (${clipHits.length} vấn đề):`);
  if (!clipHits.length) console.log("   ✅ Sạch bóng! Không có lỗi bánh xe/vô lăng hay ghế đè lên nhân vật.");
  else clipHits.forEach((h) => console.log("  " + h));

  console.log(`\n🔥 3. KIỂM TRA HOOK, NHỊP DỰNG & GIỮ CHÂN NGƯỜI XEM (${pacingHits.length} lưu ý):`);
  if (!pacingHits.length) console.log("   ✅ Nhịp dựng & Hook đạt chuẩn Viral Shorts!");
  else pacingHits.forEach((h) => console.log("  " + h));

  const craftIssues = auditStoryCraft(story);
  warnings += craftIssues.length;
  console.log(`\n✍️  4. CHỐNG SPAM TÊN RIÊNG & CHỐNG LẶP MÔ-TÍP CŨ v34 (${craftIssues.length} vấn đề):`);
  if (!craftIssues.length) console.log("   ✅ Kể chuyện tự nhiên bằng vai trò/biệt danh, cốt truyện mới mẻ không lặp mô-típ!");
  else craftIssues.forEach((c) => console.log(`  ⚠️  [v34:${c.code}] ${c.message}`));

  const cinemaIssues = auditCinemaAndMotion(story);
  warnings += cinemaIssues.length;
  console.log(`\n🎥 5. KIỂM ĐỊNH GÓC QUAY RICKS CLIPS & CHẠY THẬT v35 (${cinemaIssues.length} vấn đề):`);
  if (!cinemaIssues.length) console.log("   ✅ Đầy đủ góc quay điện ảnh (worm/low/high/bird/ots/dutch) & chạy thật không dặm chân tại chỗ!");
  else cinemaIssues.forEach((c) => console.log(`  ⚠️  [v35:${c.code}] ${c.message}`));

  const score = Math.max(0, 100 - errors * 18 - warnings * 6);
  const rank = score >= 90 ? "S+ KIỆT TÁC VIRAL 🏆" : score >= 75 ? "A RẤT TỐT (chỉnh thêm chút là bùng nổ)" : score >= 55 ? "B TRUNG BÌNH (cần sửa các cảnh báo trên)" : "C CẦN SỬA GẤP TRƯỚC KHI RENDER";
  console.log("\n" + "═".repeat(76));
  console.log(`⭐ ĐIỂM STORY DOCTOR: ${score}/100  —  XẾP HẠNG: ${rank}`);
  console.log(`   Lỗi nghiêm trọng (errors): ${errors} | Cảnh báo tối ưu (warnings): ${warnings}\n`);
  if (errors > 0) process.exitCode = 1;
}

function buildViralPack(story: Story): string {
  const fullText = story.shots.map((s) => s.say).join(" ");
  const hookLine = story.shots[0]?.say ?? story.title;
  const twistLine = story.shots[Math.max(0, story.shots.length - 2)]?.say ?? story.shots[story.shots.length - 1]?.say ?? "";
  const titleClean = story.title.trim();
  const locs = [...new Set(story.shots.map((s) => s.location).filter(Boolean))];
  const castNames = Object.keys(story.cast);
  const wordCnt = wordCount(fullText);
  const estSec = Math.max(15, Math.round(wordCnt / 3.1));

  // Derive topic tags smartly from content
  const rawTopicTags: string[] = [];
  if (/phở|quán|cà phê|ăn|uống/i.test(fullText)) rawTopicTags.push("#amthucviet", "#chuyenvui");
  if (/xe buýt|tài xế|xe máy|tàu điện|đường/i.test(fullText)) rawTopicTags.push("#chuyendoidaythuvi", "#giaothong");
  if (/sếp|công sở|lương|tiền|chủ tịch|tỷ phú/i.test(fullText)) rawTopicTags.push("#congso", "#baihoccuocsong");
  if (/tòa án|luật|cảnh sát|bí ẩn|ma|đêm/i.test(fullText)) rawTopicTags.push("#bian", "#plottwist");
  if (/trường|lớp|học|thầy|cô/i.test(fullText)) rawTopicTags.push("#hocduong", "#tuoitho");
  if (!rawTopicTags.length) rawTopicTags.push("#chuyenla", "#khampha");
  const topicTags = [...new Set(rawTopicTags)].slice(0, 2);

  const lines = [
    `# 🚀 GÓI BÙNG NỔ TRIỆU VIEW (VIRAL LAUNCH PACKAGE) — "${titleClean}"`,
    ``,
    `- **Thời lượng dự kiến:** ~${estSec} giây (${wordCnt} từ, ${story.shots.length} cảnh)`,
    `- **Bối cảnh 3D:** ${locs.length ? locs.join(", ") : "(2D)"}`,
    `- **Nhân vật:** ${castNames.join(", ")}`,
    ``,
    `---`,
    ``,
    `## 1. 5 CÔNG THỨC TIÊU ĐỀ KÉO CLICK (CTR > 10% — Chọn 1 để test A/B)`,
    `1. **[Khoảng trống tò mò — Curiosity Gap]:** \`${titleClean} — Cái kết ở giây cuối khiến ai cũng đứng hình! 😱\``,
    `2. **[Đối lập sốc — Contrast Shock]:** \`Tưởng chuyện bình thường cho đến khi sự thật về "${titleClean}" lộ diện...\``,
    `3. **[Kể chuyện cuốn hút — Rick's Clips Style]:** \`Chuyện gì đã thực sự xảy ra khi: ${hookLine.slice(0, 60)}${hookLine.length > 60 ? "..." : ""}\``,
    `4. **[Góc nhìn đời thường Việt Nam — Relatable]:** \`99% người từng gặp cảnh này nhưng KHÔNG AI ngờ tới cái kết! 🤯\``,
    `5. **[Ngắn gọn cực gắt cho TikTok/Shorts]:** \`${titleClean} (Đừng bỏ lỡ 3 giây cuối!) 🔥\``,
    ``,
    `> **Quy tắc vàng tiêu đề:** Giữ dưới 58 ký tự để không bị cắt trên điện thoại, đặt **từ khóa mạnh nhất ở 4 từ đầu**, chỉ dùng tối đa 1 emoji có chủ đích.`,
    ``,
    `---`,
    ``,
    `## 2. 3 CONCEPT THUMBNAIL HÚT MẮT TRONG 0.3 GIÂY`,
    `- **Concept A (Biểu cảm sốc + Đối tượng trung tâm):** Cận mặt nhân vật chính dùng \`expression: "shocked"\` hoặc \`"starstruck"\` (chiếm 40% chiều cao bên phải), vật thể gây tò mò phát sáng bên trái, nền ánh sáng \`sunset_crimson\` hoặc \`cyberpunk\`, **chỉ 2–3 chữ to viền dày:** \`"SỰ THẬT SỐC!"\` hoặc \`"KHÔNG NGỜ!"\`.`,
    `- **Concept B (Trước / Sau chia đôi):** Chia khung dọc/ngang 2 màu đối lập (Cam Vàng vs Xanh Đêm): bên trái bình thản (\`happy\`), bên phải vỡ òa (\`shockJump\` + \`exclaim\`), mũi tên đỏ chỉ thẳng chi tiết twist.`,
    `- **Concept C (Tò mò ẩn giấu):** Che mờ 1 chi tiết quan trọng bằng dấu \`?\` vàng phát sáng + nhân vật nhìn chằm chằm với biểu cảm \`suspicious\` / \`scheming\`.`,
    ``,
    `---`,
    ``,
    `## 3. MÔ TẢ VIDEO CHUẨN SEO (Copy-Paste Đăng Ngay)`,
    "```text",
    `${hookLine}`,
    `Nhưng không ai ngờ tới cú lật ở đoạn cuối... 👀`,
    ``,
    `Nếu bạn là nhân vật chính trong câu chuyện "${titleClean}", bạn sẽ xử lý ra sao? Bình luận ngay bên dưới để mọi người cùng tranh luận nhé! 👇`,
    ``,
    `🔔 Bấm ĐĂNG KÝ kênh và bật chuông để không bỏ lỡ những thước phim hoạt hình 3D siêu cuốn, kịch tính và hài hước mới nhất mỗi ngày!`,
    ``,
    `#hoathinh #hoathinh3d #kechuyen #shorts #viral ${topicTags.join(" ")}`,
    "```",
    ``,
    `---`,
    ``,
    `## 4. BÌNH LUẬN GHIM MỒI TƯƠNG TÁC (Tăng 3x–5x Comment -> Đẩy Thuật Toán!)`,
    `- **Mẫu 1 (Hỏi quan điểm):** *"Thật lòng đi, tới đoạn '${twistLine.slice(0, 50)}...' bạn có đoán ra trước không hay cũng bị lừa giống mình? 😂👇"*`,
    `- **Mẫu 2 (Bình chọn A/B):** *"Đội A: Quá thông minh! 🔥 | Đội B: Quá liều lĩnh! 😱 — Bạn chọn đội nào? Comment A hoặc B ngay!"*`,
    `- **Mẫu 3 (Gợi ý tập sau):** *"Tập sau mọi người muốn làm câu chuyện về chủ đề gì? Comment bên dưới, bình luận nhiều tim nhất sẽ lên sóng ngay tuần này! 🎬"*`,
    ``,
    `---`,
    ``,
    `## 5. CHIẾN LƯỢC HASHTAG 3 TẦNG (Tổng 5–7 thẻ — TUYỆT ĐỐI KHÔNG SPAM 20 THẺ!)`,
    `- **Tầng 1 (Phủ rộng — 2 thẻ):** \`#shorts\` \`#viral\` (TikTok đổi thành \`#xuhuong\` \`#fyp\`)`,
    `- **Tầng 2 (Ngách hoạt hình & kể chuyện — 3 thẻ):** \`#hoathinh3d\` \`#kechuyen\` \`#phimngan\``,
    `- **Tầng 3 (Đúng chủ đề tập này — 2 thẻ):** ${topicTags.map((t) => `\`${t}\``).join(" ")}`,
    ``,
    `---`,
    ``,
    `## 6. CHECKLIST 60 GIÂY TRƯỚC KHI BẤM ĐĂNG (GIỜ VÀNG VN)`,
    `- [ ] **Giờ vàng đăng bài (Giờ Việt Nam GMT+7):** Trưa **11:30–12:30** | Chiều **17:30–18:30** | Tối vàng **20:00–21:30** (T6–CN cực mạnh!).`,
    `- [ ] **3 giây đầu:** Không chào hỏi, có chuyển động + đổi góc/beat + SFX ngay trong 1.5 giây đầu.`,
    `- [ ] **Phụ đề SRT rời:** Không cháy chữ lên mặt nhân vật, đặt vùng an toàn dưới (cao ~4% khung).`,
    `- [ ] **Vòng lặp (Seamless Loop):** Câu cuối cắt gọn sạch không im lặng quá 0.3s để tự động phát lại mượt mà!`,
    `- [ ] **Tương tác 30 phút đầu:** Ghim ngay bình luận mồi + thả tim trả lời 10 comment đầu tiên để kích hoạt sóng đề xuất!`,
  ];
  return lines.join("\n") + "\n";
}

function printActionsCatalog() {
  console.log(`\n🎭 MUSE AI MASTER ACTION & EXPRESSION CATALOG v10`);
  console.log("═".repeat(76));
  console.log(`POSES (${POSES.length}):`);
  const groups: Record<string, string[]> = {
    "Cơ bản & Giao tiếp": ["stand", "talk", "wave", "nod", "shakeHead", "shakeL", "shakeR", "lookL", "lookR", "shrug", "think", "crossed", "hips", "bow", "salute", "whisper"],
    "Chỉ trỏ & Tương tác": ["point", "pointUp", "pointDown", "pointDownLow", "pointBook", "pointBook2", "pointMap", "pointKnob", "accuse", "reach", "push", "patShoulder", "placeUp", "placeCard", "fix", "fixTurn"],
    "Di chuyển & Xe cộ": ["walk", "run", "sneak", "drive", "rideBike", "carryPole", "fall", "dodge", "shockJump"],
    "Ngồi & Nằm (hỗ trợ seated: true!)": ["sit", "sitLow", "leanBack", "lie", "liePull", "meditate", "collapse", "cower"],
    "Đời sống & Công việc": ["read", "phoneLook", "phone", "eat", "drink", "cook", "write", "type", "sweep", "photo", "checkWatch", "countMoney", "hammer", "strum", "hold", "receive", "holdUp", "holdUmbrella"],
    "Cảm xúc mạnh & Hành động": ["cheer", "clap", "armsUp", "dance", "hero", "laughBelly", "cry", "pray", "facepalm", "rubEyes", "punch", "kick"],
    "Kinh dị & Trinh thám (v10)": ["shiver", "peek", "flashlight", "freeze", "crawl", "backAway", "inspect", "openDoor", "unlock", "takeNotes"],
    "Hài hước & Bất ngờ (v10)": ["jawDrop", "slapForehead", "beg", "flex", "selfie"],
    "Giả tưởng & Hành động sử thi (v10)": ["castSpell", "levitate", "swordSlash", "shieldBlock", "summon"],
  };
  for (const [k, v] of Object.entries(groups)) {
    console.log(`  • ${k} (${v.length}): ${v.join(", ")}`);
  }
  console.log(`\nEXPRESSIONS (${EXPRESSIONS.length}):\n  ${EXPRESSIONS.join(", ")}`);
  console.log(`\nLIGHT_PRESETS (${LIGHT_PRESETS.length}):\n  ${LIGHT_PRESETS.join(", ")}`);
  console.log(`\nCOLOR_GRADES (${COLOR_GRADES.length}):\n  ${COLOR_GRADES.join(", ")}`);
  console.log(`\nFX (${FX.length}):\n  ${FX.join(", ")}\n`);
}

function printCameraGuide() {
  console.log(`\n🎥 MUSE AI HOLLYWOOD CINEMATOGRAPHY & CAMERA GUIDE v9`);
  console.log("═".repeat(78));
  console.log(`CAMERA MOVES (${CAMERA_MOVES.length}):`);
  console.log(`  • Đứng yên / Deadpan:     locked (0°/s), static (êm nhẹ)`);
  console.log(`  • Tiến / Lùi / Sốc:       pushIn, pullOut, crashZoom, dollyZoom (Hitchcock Vertigo!)`);
  console.log(`  • Quay ngang / Dọc / Cẩu: panLeft, panRight, panUp, panDown, craneUp, craneDown`);
  console.log(`  • Xoay / Xuyên / Bám:     orbit, arcLeft, arcRight, flyThrough, tracking, drift`);
  console.log(`\nCAMERA ANGLES (${CAM_ANGLES.length} — shot.camAngle):`);
  console.log(`  ${CAM_ANGLES.join(", ")}`);
  console.log(`\nLENS PRESETS (${LENS_PRESETS.length} — shot.lens hoặc shot.camFov 20..85°):`);
  console.log(`  ultraWide (72° ~18mm) | wide (60° ~24mm) | standard (48° ~35mm) | portrait (36° ~50mm) | telephoto (26° ~85mm)`);
  console.log(`\nMOTION RHYTHM & TIMING (shot.camSpeed, shot.camStart, shot.camDuration, shot.camEase):`);
  console.log(`  Eases (${CAM_EASES.length}): ${CAM_EASES.join(", ")}`);
  console.log(`\nCOMPOSITION & DEPTH (shot.camOffset, shot.camRoll, shot.dof, shot.motionBlur):`);
  console.log(`  Rule of Thirds (${CAM_OFFSETS.length}): ${CAM_OFFSETS.join(", ")}`);
  console.log(`  Action Shake (${CAM_SHAKES.length}):   ${CAM_SHAKES.join(", ")}`);
  console.log(`  Rack Focus DoF (${DOF_MODES.length}):  ${DOF_MODES.join(", ")}`);
  console.log(`\nFRAMINGS (${FRAMINGS.length}):    ${FRAMINGS.join(", ")}`);
  console.log(`TRANSITIONS (${TRANSITIONS.length}): ${TRANSITIONS.join(", ")} (+ shot.transitionFrames: 2..24)`);
  console.log(`BEAT CAMERA SYNC:  beat.zoom | beat.roll | beat.fov | beat.shake | beat.rackFocus | beat.focus`);
  console.log(`SEAMLESS LOOP:     story.loopBack: true (khớp lời cuối -> lời đầu + cùng bối cảnh/chuyển cảnh)\n`);
}

function auditCinema(story: Story, filePath: string) {
  const shots = story.shots;
  const n = Math.max(1, shots.length);
  let warnings = 0;
  let errors = 0;
  const notes: string[] = [];

  const shotSecs = shots.map((s) => Math.max(1.2, wordCount(s.say) / 3.1));
  const totalSec = shotSecs.reduce((a, b) => a + b, 0);

  // 1) Tỷ lệ camera đứng yên vs chuyển động
  const staticCount = shots.filter((s) => s.camera === "static" || s.camera === "locked" || s.camSpeed === 0).length;
  const staticPct = Math.round((staticCount / n) * 100);
  if (staticPct > 30) {
    warnings++;
    notes.push(`⚠️ Tỷ lệ camera đứng yên cao (${staticPct}% = ${staticCount}/${n} cảnh; chuẩn Shorts <= 20%) -> Hãy thêm pushIn/tracking/arcRight/craneUp để cảnh sống động hơn.`);
  }

  // 2) Tần suất đổi góc quay & chuyển động camera dài
  const longMoves = shots.filter((s, i) => shotSecs[i] >= 3.8 && s.camera !== "static" && s.camera !== "locked").length;
  const totalBeats = shots.reduce((acc, s) => acc + s.beats.length, 0);
  const anglesPerMin = Math.round(((n + totalBeats * 0.7) / Math.max(10, totalSec)) * 60);
  if (anglesPerMin < 18) {
    warnings++;
    notes.push(`⚠️ Tần suất đổi góc/nhịp hơi chậm (${anglesPerMin} góc/phút; chuẩn Shorts 24–42 góc/phút) -> Thêm beat zoom/roll hoặc tách shot dài > 5s.`);
  }

  // 3) Chống lặp chuyển động camera & cỡ cảnh (3 shot liên tiếp giống hệt nhau)
  for (let i = 2; i < n; i++) {
    if (shots[i].camera === shots[i - 1].camera && shots[i - 1].camera === shots[i - 2].camera) {
      warnings++;
      notes.push(`⚠️ Shot ${i - 2}..${i}: Lặp chuyển động camera "${shots[i].camera}" 3 cảnh liên tiếp -> Hãy xen kẽ nhịp Hít vào – Thở ra (VD: pushIn -> locked -> tracking).`);
    }
    if (shots[i].framing === shots[i - 1].framing && shots[i - 1].framing === shots[i - 2].framing) {
      warnings++;
      notes.push(`⚠️ Shot ${i - 2}..${i}: Lặp cỡ cảnh "${shots[i].framing}" 3 cảnh liên tiếp -> Đổi cỡ cảnh (wide -> medium -> close) để tạo tương phản quy mô!`);
    }
  }

  // 4) Tỷ lệ cắt trực tiếp vs hòa hình & chuyển cảnh sáng tạo
  const transShots = shots.slice(1);
  const tCount = Math.max(1, transShots.length);
  const cutCount = transShots.filter((s) => s.transition === "cut").length;
  const dissolveCount = transShots.filter((s) => s.transition === "dissolve").length;
  const camTransCount = transShots.filter((s) => ["fly", "whip", "whipLeft", "whipRight", "whipUp", "zoom", "wipePass", "matchCut"].includes(s.transition)).length;
  const dissolvePct = Math.round((dissolveCount / tCount) * 100);
  if (transShots.length >= 3 && dissolvePct > 45) {
    warnings++;
    notes.push(`⚠️ Lạm dụng hòa hình dissolve (${dissolvePct}%) khiến nhịp bị chậm -> Chỉ nên giữ dissolve <= 25% cho chuyển thời gian, ưu tiên cut/fly/wipePass/matchCut/whip!`);
  }

  // 5) Tính liên tục hướng chuyển động (Quy tắc 180° — Screen Direction Continuity)
  for (let i = 1; i < n; i++) {
    const prevMove = shots[i - 1].actors.find((a) => a.moveTo !== undefined);
    const curMove = shots[i].actors.find((a) => a.moveTo !== undefined && a.id === prevMove?.id);
    if (prevMove && curMove) {
      const prevDir = Math.sign((prevMove.moveTo ?? prevMove.x) - prevMove.x);
      const curDir = Math.sign((curMove.moveTo ?? curMove.x) - curMove.x);
      if (prevDir !== 0 && curDir !== 0 && prevDir !== curDir && shots[i].location === shots[i - 1].location) {
        errors++;
        notes.push(`❌ Shot ${i - 1}→${i}: PHẠM QUY TẮC 180°! Nhân vật "${curMove.id}" đang di chuyển chiều ${prevDir > 0 ? "Trái→Phải" : "Phải→Trái"} bỗng đảo ngược chiều đột ngột cùng bối cảnh!`);
      }
    }
    if ((shots[i - 1].camera === "panRight" && shots[i].transition === "whipLeft") || (shots[i - 1].camera === "panLeft" && shots[i].transition === "whipRight")) {
      warnings++;
      notes.push(`⚠️ Shot ${i - 1}→${i}: Ngược hướng li máy (${shots[i - 1].camera} -> ${shots[i].transition}) -> Đổi hướng whip đồng chiều để mắt người xem trượt mượt!`);
    }
  }

  // 6) Đa dạng cỡ cảnh, độ cao góc quay, tiêu cự & chiều sâu tiền cảnh (FG-MG-BG)
  const framings = new Set(shots.map((s) => s.framing));
  const angles = new Set(shots.map((s) => s.camAngle).filter((x) => x && x !== "auto"));
  const lenses = new Set(shots.map((s) => s.lens ?? (s.camFov ? `${s.camFov}deg` : undefined)).filter(Boolean));
  const hasFgLayer = shots.some((s) => s.props.some((p) => p.z >= 0.70) || s.camAngle === "ots");
  const hasOptics = shots.some((s) => (s.dof && s.dof !== "off") || (s.motionBlur ?? 0) > 0 || s.beats.some((b) => !!b.rackFocus || b.roll !== undefined || b.fov !== undefined));
  if (n >= 5 && framings.size < 3) {
    warnings++;
    notes.push(`⚠️ Ít đa dạng cỡ cảnh (chỉ dùng ${framings.size} loại: ${[...framings].join(", ")}) -> Kết hợp đủ wide/vast + medium + close để có chiều sâu điện ảnh.`);
  }
  if (n >= 5 && angles.size === 0) {
    warnings++;
    notes.push(`⚠️ Chưa khai thác camAngle chuyên dụng (low, ots, pov, dutch, high) -> Thêm góc thấp low cho cảnh khí chất hoặc ots cho đối thoại!`);
  }
  if (n >= 5 && !hasFgLayer) {
    notes.push(`💡 Gợi ý bố cục 3 lớp (FG–MG–BG): Thêm 1 vật tiền cảnh ở z: 0.75–0.85 (hoặc góc camAngle: "ots") để tăng cảm giác 3D parallax rõ rệt.`);
  }

  // 7) Kiểm tra đồng bộ camera với lời kể & hành động (chạy -> tracking/run shake)
  shots.forEach((s, i) => {
    const isRunning = s.actors.some((a) => a.pose === "run" && a.moveTo !== undefined);
    if (isRunning && (s.camera === "static" || s.camera === "locked")) {
      warnings++;
      notes.push(`⚠️ Shot ${i}: Nhân vật đang chạy xuyên cảnh nhưng camera lại "${s.camera}" -> Đổi sang camera: "tracking" + camShake: "run" + motionBlur: 0.5 cho đã mắt!`);
    }
  });

  // 8) Kiểm tra Liền mạch Đầu–Cuối (Seamless Loop)
  const firstSay = shots[0]?.say.trim() ?? "";
  const lastSay = shots[n - 1]?.say.trim() ?? "";
  const loopBridge = /(\.\.\.|…|vì thế|từ đó|bắt đầu từ|lý do mà|nhưng rồi)\s*$/i.test(lastSay) || story.loopBack === true;
  if (story.loopBack && !/(\.\.\.|…|,)\s*$/i.test(lastSay)) {
    notes.push(`💡 Đã bật loopBack: true — hãy để câu cuối kết lửng bằng "..." nối thẳng sang câu mở đầu ("${firstSay.slice(0, 32)}...") để đạt vòng lặp âm thanh 100% vô hình!`);
  }

  const score = Math.max(0, 100 - errors * 20 - warnings * 7);
  const rank = score >= 90 ? "S+ ĐẠO DIỄN HOLLYWOOD 🏆" : score >= 75 ? "A RẤT ĐIỆN ẢNH" : score >= 55 ? "B KHÁ (tối ưu thêm góc máy)" : "C CẦN DÀN DỰNG LẠI CAMERA";

  console.log(`\n🎥 CINEMATOGRAPHY DIRECTOR AUDIT v9 — "${story.title}" (${path.basename(filePath)})`);
  console.log("═".repeat(78));
  console.log(`📐 Tỷ lệ đứng yên:       ${staticPct}% (${staticCount}/${n} cảnh) | Cú máy dài (>=3.8s): ${longMoves}`);
  console.log(`⚡ Nhịp đổi góc quay:    ~${anglesPerMin} góc/phút (~${Math.round(totalSec)}s, ${n} shots, ${totalBeats} beats)`);
  console.log(`✂️  Chuyển cảnh:          cut ${cutCount} | dissolve ${dissolveCount} (${dissolvePct}%) | camera/sáng tạo ${camTransCount}`);
  console.log(`🔭 Đa dạng hình ảnh:     ${framings.size} cỡ cảnh [${[...framings].join(", ")}] | ${angles.size} góc máy [${[...angles].join(", ") || "auto"}] | ${lenses.size} ống kính [${[...lenses].join(", ") || "mặc định"}]`);
  console.log(`🎞️  Chiều sâu & Quang học: Lớp tiền cảnh (FG/OTS): ${hasFgLayer ? "✅ Có" : "— Chưa"} | DoF/MotionBlur/Beat-Cam: ${hasOptics ? "✅ Có" : "— Chưa"} | Seamless Loop: ${loopBridge ? "✅ Có" : "— Tắt"}`);
  console.log("\n📋 NHẬN XÉT CHI TIẾT ĐẠO DIỄN HÌNH ẢNH:");
  if (!notes.length) console.log("   ✅ Xuất sắc! Tỷ lệ đứng yên, quy tắc 180°, cỡ cảnh, góc máy, ống kính, chiều sâu 3 lớp & nhịp dựng đều chuẩn điện ảnh!");
  else notes.forEach((x) => console.log("   " + x));
  console.log("\n" + "═".repeat(78));
  console.log(`⭐ ĐIỂM QUAY PHIM (CINEMA SCORE): ${score}/100  —  ${rank}`);
  console.log(`   Lỗi nghiêm trọng: ${errors} | Gợi ý tối ưu: ${warnings}\n`);
  if (errors > 0) process.exitCode = 1;
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help") || args.includes("-h")) {
    console.log(`Usage:
  npx tsx scripts/story-doctor.ts --audit <story.json>
  npx tsx scripts/story-doctor.ts --zero-dumb <story.json>
  npx tsx scripts/story-doctor.ts --cinema <story.json>
  npx tsx scripts/story-doctor.ts --viral-pack <story.json> [--out=pack.md]
  npx tsx scripts/story-doctor.ts --actions
  npx tsx scripts/story-doctor.ts --camera-guide`);
    return;
  }
  if (args.includes("--actions")) {
    printActionsCatalog();
    return;
  }
  if (args.includes("--camera-guide")) {
    printCameraGuide();
    return;
  }
  const positionalFile = (flagIdx: number) => {
    const next = args[flagIdx + 1];
    if (next && !next.startsWith("--")) return next;
    return args.find((a) => !a.startsWith("--"));
  };
  const zdIdx = args.indexOf("--zero-dumb");
  if (zdIdx >= 0) {
    const file = positionalFile(zdIdx);
    if (!file) throw new Error("Missing story JSON path for --zero-dumb");
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    auditStory(story, file, true);
    return;
  }
  const cinemaIdx = args.indexOf("--cinema");
  if (cinemaIdx >= 0) {
    const file = positionalFile(cinemaIdx);
    if (!file) throw new Error("Missing story JSON path for --cinema");
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    auditCinema(story, file);
    return;
  }
  const auditIdx = args.indexOf("--audit");
  if (auditIdx >= 0) {
    const file = positionalFile(auditIdx);
    if (!file) throw new Error("Missing story JSON path for --audit");
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    auditStory(story, file);
    return;
  }
  const packIdx = args.indexOf("--viral-pack");
  if (packIdx >= 0) {
    const file = positionalFile(packIdx);
    if (!file) throw new Error("Missing story JSON path for --viral-pack");
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    const md = buildViralPack(story);
    const outArg = args.find((a) => a.startsWith("--out="));
    if (outArg) {
      const outPath = outArg.slice("--out=".length);
      fs.writeFileSync(outPath, md, "utf8");
      console.log(`✅ Saved viral launch package -> ${outPath}`);
    } else {
      console.log(md);
    }
    return;
  }
  throw new Error(`Unknown option: ${args[0]}. Run with --help.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main();
}
