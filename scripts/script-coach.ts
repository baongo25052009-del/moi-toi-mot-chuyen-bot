// Muse AI Real-Life Multi-Genre Scriptwriting Coach & Story Scaffolder (Beanmen v10)
// -----------------------------------------------------------------------------
// Teaches & enforces compelling Vietnamese 3D Shorts storytelling built strictly
// from REAL-LIFE events & true videos (ZERO made-up fiction!).
//
// Usage:
//   npx tsx scripts/script-coach.ts --genres
//   npx tsx scripts/script-coach.ts --scaffold --genre=<surprise|comedy|horror|mystery|heartwarming|fantasy> --fact="<sự việc thật>" [--title="..."] [--out=stories/my.json]
//   npx tsx scripts/script-coach.ts --rewrite-check stories/my.json
import fs from "node:fs";
import path from "node:path";
import { StorySchema, type Story } from "../src/schema";

type GenreId = "surprise" | "comedy" | "horror" | "mystery" | "heartwarming" | "fantasy";

type GenreBlueprint = {
  id: GenreId;
  vnName: string;
  tagline: string;
  realLifeRule: string;
  hookFormula: string;
  escalationCurve: string[];
  endingRule: string;
  biomes: string[];
  lights: string[];
  grades: string[];
  poses: string[];
  expressions: string[];
  vfx: string[];
  cameras: string[];
  music: Story["music"];
  sfx: string[];
};

export const GENRE_BLUEPRINTS: Record<GenreId, GenreBlueprint> = {
  surprise: {
    id: "surprise",
    vnName: "Gây Bất Ngờ / Plot Twist Đời Thật",
    tagline: "Dẫn người xem tin 100% vào một giả thuyết đời thường, rồi lật ngược hoàn toàn bằng sự thật ngoài đời!",
    realLifeRule: "Bắt buộc lấy cú lật từ sự kiện/video có thật (camera ghi lại, tình huống thật, lịch sử/khoa học thật). Tuyệt đối không bịa thêm twist giả.",
    hookFormula: "[Chi tiết lạ có thật + Con số cụ thể] + [Câu hỏi gây tò mò chưa giải thích] (7–14 từ, tối đa 2.5 giây đầu).",
    escalationCurve: [
      "0–3s (Hook): Vào thẳng khoảnh khắc bất thường nhất của chuyện thật — KHÔNG mở đầu kiểu kể lý lịch.",
      "3–12s (Giả thuyết sai hợp lý): Để nhân vật & khán giả cùng suy đoán theo hướng bình thường nhất.",
      "12–25s (Manh mối nhỏ + Tăng áp lực): Tung 2 chi tiết thật khiến tình huống căng hơn.",
      "25–35s (Cú lật thật 180°): Hé lộ sự thật ngoài đời + phản ứng sốc (jawDrop / mindBlown + crashZoom / dollyZoom).",
      "35–40s (Dư âm ngắn gọn): 1 hình ảnh hoặc 1 câu thoại đắt giá đọng lại, KHÔNG giảng đạo lý.",
    ],
    endingRule: "Kết bằng cú lật thật + biểu cảm vỡ òa hoặc câu hỏi gợi tranh luận (tránh 'bài học rút ra là...').",
    biomes: ["open_world_rooftop_sunset", "open_world_city", "open_world_vietnam_alley", "open_world_cafe"],
    lights: ["sunset_crimson", "dramatic", "golden", "night"],
    grades: ["teal_orange", "cinematic", "golden_anime"],
    poses: ["jawDrop", "shockJump", "pointUp", "freeze", "backAway", "inspect", "accuse"],
    expressions: ["mindBlown", "shocked", "surprised", "smirk", "suspicious"],
    vfx: ["shockwave", "comicBam", "speedlines", "flash", "sparkle"],
    cameras: ["crashZoom", "dollyZoom", "arcRight", "pushIn", "craneUp"],
    music: "curious",
    sfx: ["gasp", "impact", "riser", "drop", "ding", "whoosh"],
  },
  comedy: {
    id: "comedy",
    vnName: "Hài Hước Đời Thường Việt Nam",
    tagline: "Tình huống thật ngoài đời, phản ứng đời thường cực gắt, nhịp dựng nhanh + tương phản cảm xúc mạnh!",
    realLifeRule: "Bám sát tình huống dở khóc dở cười thật (đi chợ, đi làm, gọi đồ ăn, giao thông, hàng xóm, thú cưng). Đẩy hài bằng biểu cảm, góc máy & timing — không bịa chuyện phi lý.",
    hookFormula: "[Hành động tự tin quá mức / Lời hứa chắc nịch] -> [Cắt sang thực tế phũ phàng sau đúng 2 giây]!",
    escalationCurve: [
      "0–3s (Tự tin thái quá): Nhân vật cực ngầu (flex / hero / smirk) hoặc tuyên bố chắc như đinh đóng cột.",
      "3–12s (Tai nạn nhẹ #1): Sự cố thật đầu tiên xảy ra, nhân vật cố chữa cháy.",
      "12–24s (Leo thang hỗn loạn #2): Càng chữa càng lố, người xung quanh chứng kiến (mặt disgusted / sweatSmile).",
      "24–33s (Cú chốt Punchline): Đứng hình (locked camera 1.2s!) + slapForehead / jawDrop / laughBelly + comicBam!",
      "33–38s (Dư âm cười): Một câu nói tỉnh bơ hoặc phản ứng phụ của người qua đường.",
    ],
    endingRule: "Cắt gọn ngay sau tiếng cười đỉnh điểm — tuyệt đối không giải thích lại chỗ buồn cười!",
    biomes: ["open_world_comedy_market", "open_world_vietnam_alley", "open_world_cafe", "open_world_classroom"],
    lights: ["day", "golden", "dawn"],
    grades: ["warm", "golden_anime", "default"],
    poses: ["flex", "slapForehead", "jawDrop", "beg", "selfie", "laughBelly", "facepalm", "dance"],
    expressions: ["smirk", "disgusted", "puppyEyes", "sweatSmile", "laugh", "crazy"],
    vfx: ["comicBam", "sweat", "exclaim", "question", "confetti", "speedlines"],
    cameras: ["crashZoom", "locked", "panRight", "pushIn", "tracking"],
    music: "upbeat",
    sfx: ["boing", "pop", "scratch", "gasp", "fail", "laugh", "shutter"],
  },
  horror: {
    id: "horror",
    vnName: "Kinh Dị / Rùng Rợn Có Thật",
    tagline: "Lạnh gáy bằng âm thanh, ánh sáng trăng xanh, bóng tối và chi tiết nhỏ bất thường — KHÔNG cần hù nhảm!",
    realLifeRule: "Kể lại sự việc rùng rợn thật ngoài đời (camera an ninh đêm, trải nghiệm thật lúc đi đêm/nhà cũ/rừng vắng, hiện tượng lạ có nhân chứng). Giữ đúng sự kiện thật.",
    hookFormula: "[Giờ khuya chính xác + Địa điểm vắng thật] + [1 âm thanh/chi tiết nhỏ không nên tồn tại lúc đó]!",
    escalationCurve: [
      "0–3s (Lạnh gáy tức thì): Đưa thẳng giờ khuya & dấu hiệu bất thường ('2 giờ 14 sáng, tiếng gõ cửa tầng 3...').",
      "3–13s (Tự trấn an): Nhân vật soi đèn (flashlight / peek) tự nhủ chắc gió hoặc mèo.",
      "13–24s (Bằng chứng không thể chối cãi): Tiếng động lặp lại gần hơn, vật thể dịch chuyển thật (shiver / backAway / dutch angle).",
      "24–34s (Đỉnh điểm rợn tóc gáy): DollyZoom / RackFocus lộ bóng hoặc chi tiết lạnh xương sống (terrified / possessed + bloodVignette).",
      "34–40s (Kết mở ám ảnh): Sự thật còn bỏ ngỏ khiến người xem rùng mình và tự comment giả thuyết.",
    ],
    endingRule: "Kết bằng một câu hỏi lạnh hoặc chi tiết còn bỏ ngỏ (KHÔNG chốt 'chỉ là giấc mơ' gây hụt hẫng!).",
    biomes: ["open_world_haunted_house", "open_world_dark_forest", "open_world_subway_train", "open_world_hospital"],
    lights: ["horror_moon", "night", "dramatic"],
    grades: ["horror_cold", "cool", "noir"],
    poses: ["flashlight", "shiver", "peek", "freeze", "crawl", "backAway", "openDoor", "cower"],
    expressions: ["terrified", "scared", "possessed", "worried", "shocked"],
    vfx: ["fogCrawl", "bloodVignette", "vignettePulse", "lightning", "darken"],
    cameras: ["dollyZoom", "pushIn", "arcLeft", "panLeft", "craneDown"],
    music: "tense",
    sfx: ["creak", "heartbeat", "door", "knock", "footsteps", "suspense", "thunder", "gasp"],
  },
  mystery: {
    id: "mystery",
    vnName: "Bí Ẩn / Trinh Thám / Phá Án Có Thật",
    tagline: "Biến khán giả thành thám tử: gieo 3 manh mối thật rõ ràng để họ tự đoán trước khi sự thật hé lộ!",
    realLifeRule: "Dựa trên vụ án thật, bí ẩn lịch sử, hiện tượng kỳ lạ có thật hoặc clip điều tra thật ngoài đời. Mọi manh mối phải có thật, không tự chế bằng chứng.",
    hookFormula: "[Hiện trường vô lý / Mâu thuẫn không thể giải thích] -> 'Cảnh sát mất X năm mới nhìn ra 1 chi tiết...'",
    escalationCurve: [
      "0–3s (Nghịch lý mở màn): Nêu ngay điểm vô lý nhất của vụ việc thật (khóa trong mà đồ biến mất, đồng hồ dừng đúng 3:07...).",
      "3–12s (Manh mối #1 & #2): Soi bằng kính lúp (inspect / takeNotes / evidence_board), đặt 2 mảnh ghép trước mắt người xem.",
      "12–23s (Ngõ cụt điều tra): Giả thuyết đầu tiên bị bác bỏ hoàn toàn (unlock / openDoor + spotlightScan).",
      "23–34s (Khoảnh khắc phá án): Chỉ thẳng chi tiết bị bỏ sót (accuse / pointUp + rackFocus + crashZoom).",
      "34–40s (Hỏi khán giả): 'Nếu là bạn ở hiện trường lúc đó, bạn có nhận ra chi tiết này không?'",
    ],
    endingRule: "Chốt sắc gọn bằng sự thật đã được kiểm chứng + mở câu hỏi cho người xem bình luận.",
    biomes: ["open_world_detective_office", "open_world_courtroom", "open_world_night_neon", "open_world_haunted_house"],
    lights: ["noir_detective", "dramatic", "night", "overcast"],
    grades: ["noir", "cinematic", "teal_orange", "cool"],
    poses: ["inspect", "takeNotes", "unlock", "openDoor", "peek", "accuse", "pointUp", "think"],
    expressions: ["suspicious", "determined", "smirk", "shocked", "mindBlown"],
    vfx: ["spotlightScan", "dust", "vignettePulse", "shockwave", "flash"],
    cameras: ["pushIn", "arcRight", "flyThrough", "dollyZoom", "craneDown"],
    music: "mystery",
    sfx: ["clock", "tick", "paper", "door", "suspense", "riser", "ding", "impact"],
  },
  heartwarming: {
    id: "heartwarming",
    vnName: "Cảm Động / Nhân Văn Đời Thật",
    tagline: "Tạo tương phản lạnh -> ấm bằng hành động nhỏ có thật (như B02 tô hủ tiếu đêm), KHÔNG nói đạo lý sáo rỗng!",
    realLifeRule: "Bám 100% chuyện tử tế có thật ngoài đời (như Quân ngủ quên xe buýt gặp bác tài mua hủ tiếu, người lạ che ô, cụ già bán vé số...). Giữ nguyên diễn biến thật.",
    hookFormula: "[Khoảnh khắc bất lực / Cô đơn / Khó khăn cụ thể nhất] (giờ khuya, mưa lạnh, hết tiền, lạc đường) — để khán giả thương nhân vật ngay giây thứ 2!",
    escalationCurve: [
      "0–3s (Tình thế kẹt thật): Đẩy thẳng nỗi lo thật ('11 giờ đêm, xe buýt vẫn lao đi giữa con đường lạ hoắc...').",
      "3–12s (Áp lực tăng): Nhân vật lo lắng, tưởng sắp gặp rắc rối hoặc bị bỏ rơi.",
      "12–22s (Hành động lặng lẽ): Người tốt xuất hiện nhưng ban đầu nói rất cộc lốc/bình thản (tạo tương phản!).",
      "22–32s (Chi tiết làm vỡ òa cảm xúc): Đưa ra món quà/cử chỉ ấm áp (tô hủ tiếu bốc khói, cái áo mưa, tờ tiền lẻ) — đổi màu lạnh -> ấm golden!",
      "32–38s (Dư âm thật): Kết bằng 1 câu thoại mộc mạc của nhân vật hoặc hình ảnh ấm áp — TUYỆT ĐỐI tránh câu giáo điều sáo rỗng!",
    ],
    endingRule: "Chuyển tông ánh sáng Lạnh (night/cool) -> Ấm (golden/warm) đúng khoảnh khắc tử tế để cảm xúc tự chạm tim.",
    biomes: ["xe_buyt_dem_b02", "ben_xe_b02", "open_world_vietnam_alley", "open_world_cafe", "open_world_park"],
    lights: ["night", "golden", "dawn", "sunset_crimson"],
    grades: ["cool", "warm", "golden_anime", "dream"],
    poses: ["sit", "leanBack", "rubEyes", "drive", "nod", "patShoulder", "receive", "eat", "bow", "cry"],
    expressions: ["sleepy", "worried", "surprised", "puppyEyes", "happy", "blush"],
    vfx: ["bokeh", "fireflies", "rain", "glow", "hearts", "sparkle"],
    cameras: ["pushIn", "arcLeft", "pullOut", "craneUp", "panRight"],
    music: "warm",
    sfx: ["engine", "rain", "wind", "chime", "sparkle", "heartbeat", "gasp"],
  },
  fantasy: {
    id: "fantasy",
    vnName: "Giả Tưởng / Khoa Học Kỳ Ảo Từ Sự Kiện Thật",
    tagline: "Xuất phát 100% từ hiện tượng tự nhiên, truyền thuyết địa phương hoặc thí nghiệm khoa học có thật — rồi minh họa bằng hình ảnh kỳ ảo mãn nhãn!",
    realLifeRule: "Gốc câu chuyện PHẢI là hiện tượng có thật (sét hòn, cực quang, thí nghiệm lượng tử, địa danh huyền bí thật, giấc mơ có thật) — dùng bối cảnh giả tưởng để trực quan hóa điều kỳ diệu đó, nói rõ đâu là sự thật, đâu là hình ảnh minh họa.",
    hookFormula: "[Hiện tượng/Thí nghiệm có thật nghe như phép thuật] -> 'Ngoài đời thật từng ghi nhận cảnh tượng giống hệt phim viễn tưởng...'",
    escalationCurve: [
      "0–3s (Móc kỳ ảo từ sự thật): Mở bằng khung cảnh choáng ngợp + sự kiện khoa học/tự nhiên có thật.",
      "3–12s (Bối cảnh thật & Câu hỏi): Chuyện xảy ra ở đâu, năm nào, ai chứng kiến?",
      "12–24s (Trực quan hóa kỳ ảo): Dùng cổng không gian / phép thuật / phòng lab cyber để diễn giải cơ chế kỳ lạ (castSpell / levitate / summon).",
      "24–33s (Khoảnh khắc đỉnh cao): Phép biến hóa / kết quả thí nghiệm bùng nổ (portalSwirl + magicCircle + shockwave + craneUp).",
      "33–40s (Liên hệ đời thật): Nhắc lại sự thật khoa học khiến người xem nổi da gà 'hóa ra nó có thật!'",
    ],
    endingRule: "Quay về sự thật gốc ngoài đời để người xem vừa mãn nhãn vừa tin tưởng kênh!",
    biomes: ["open_world_magic_portal", "open_world_cyber_lab", "open_world_spaceport", "open_world_temple_bamboo"],
    lights: ["fantasy_aurora", "cyberpunk", "emerald_mystic", "dramatic"],
    grades: ["fantasy_glow", "neon", "cinematic"],
    poses: ["castSpell", "levitate", "summon", "swordSlash", "shieldBlock", "meditate", "pointUp"],
    expressions: ["starstruck", "mindBlown", "determined", "possessed", "cool"],
    vfx: ["magicCircle", "portalSwirl", "shockwave", "fireflies", "glitch", "lensflare"],
    cameras: ["flyThrough", "arcRight", "craneUp", "dollyZoom", "orbit"],
    music: "mystery",
    sfx: ["magic", "shimmer", "riser", "boom", "zap", "sub", "sparkle"],
  },
};

function printGenres() {
  console.log(`\n✍️  MUSE AI REAL-LIFE SCRIPTWRITING COACH v10 — 6 THỂ LOẠI CHUYỆN THẬT`);
  console.log("═".repeat(80));
  console.log("🚨 LUẬT SỐ 1 BẮT BUỘC: Mọi kịch bản phải lấy từ VIDEO / CHUYỆN CÓ THẬT NGOÀI ĐỜI.");
  console.log("   Không bịa sự kiện giả — chỉ nâng cấp GÓC KỂ, NHỊP DỰNG, HÌNH ẢNH & CẢM XÚC!\n");
  for (const g of Object.values(GENRE_BLUEPRINTS)) {
    console.log(`🎬 [${g.id.toUpperCase()}] ${g.vnName}`);
    console.log(`   • Bản chất:      ${g.tagline}`);
    console.log(`   • Luật thật:     ${g.realLifeRule}`);
    console.log(`   • Móc 3 giây:    ${g.hookFormula}`);
    console.log(`   • Kết đắt giá:   ${g.endingRule}`);
    console.log(`   • Bối cảnh 3D:   ${g.biomes.join(", ")}`);
    console.log(`   • Ánh sáng/Màu:  light=[${g.lights.join(", ")}] | grade=[${g.grades.join(", ")}]`);
    console.log(`   • Pose/Mặt:      poses=[${g.poses.slice(0, 6).join(", ")}] | expr=[${g.expressions.join(", ")}]`);
    console.log(`   • VFX/Camera:    fx=[${g.vfx.join(", ")}] | cam=[${g.cameras.join(", ")}] | sfx=[${g.sfx.slice(0, 5).join(", ")}]\n`);
  }
  console.log(`💡 Tạo khung kịch bản tự động cho tập mới (từ sự việc thật của bạn):`);
  console.log(`   npx tsx scripts/script-coach.ts --scaffold --genre=horror --fact="Camera đêm ghi lại tiếng gõ cửa tầng 3" --out=stories/tap-moi.json\n`);
}

function buildScaffold(genreId: GenreId, fact: string, title?: string): Story {
  const g = GENRE_BLUEPRINTS[genreId];
  const locA = g.biomes[0];
  const locB = g.biomes[1] ?? g.biomes[0];
  const lightA = g.lights[0] as any;
  const lightB = (g.lights[1] ?? g.lights[0]) as any;
  const gradeA = g.grades[0] as any;
  const gradeB = (g.grades[1] ?? g.grades[0]) as any;
  const cleanFact = fact.trim() || "Tình huống có thật ngoài đời";

  const raw = {
    title: title?.trim() || `[CHUYỆN THẬT] ${cleanFact.slice(0, 48)}`,
    voice: "hai-dang-vieneu",
    rate: "+8%",
    music: g.music,
    noTransitionSfx: false,
    loopBack: true,
    cast: {
      hero: { name: "Nhân Vật Chính", color: "#2d78d0", outfit: "hoodie", hair: "short", hairColor: "#241e1c", build: "normal" },
      witness: { name: "Người Chứng Kiến", color: "#c96a34", outfit: "shirt", hair: "parted", hairColor: "#3a2e28", build: "normal" },
    },
    shots: [
      {
        say: `[MÓC 3 GIÂY — ĐIỀN CHI TIẾT LẠ NHẤT CỦA SỰ VIỆC THẬT]: ${cleanFact}!`,
        location: locA,
        light: lightA,
        grade: gradeA,
        framing: "close",
        focus: "hero",
        camera: g.cameras[0] ?? "crashZoom",
        camAngle: genreId === "horror" ? "dutch" : "low",
        lens: "wide",
        camShake: genreId === "horror" ? "handheld" : "subtle",
        dof: "cinematic",
        letterbox: true,
        fx: [g.vfx[0] ?? "shockwave"],
        sfx: [g.sfx[0] ?? "gasp", "sub"],
        transition: "cut",
        actors: [{ id: "hero", x: 0.5, z: 0.52, pose: g.poses[0] ?? "shockJump", expression: g.expressions[0] ?? "shocked", facing: "front" }],
        beats: [{ at: 0.9, actor: "hero", pose: g.poses[1] ?? "freeze", expression: g.expressions[1] ?? "surprised", zoom: 1.15 }],
      },
      {
        say: "[BỐI CẢNH THẬT — 3 ĐẾN 9 GIÂY]: Ghi rõ thời gian, địa điểm thật và chuyện ban đầu tưởng hoàn toàn bình thường.",
        location: locA,
        light: lightA,
        grade: gradeA,
        framing: "wide",
        focus: "hero",
        camera: "arcRight",
        camAngle: "eye",
        lens: "standard",
        camOffset: "leftThird",
        fx: [],
        sfx: [g.sfx[1] ?? "footsteps"],
        transition: "fly",
        actors: [
          { id: "hero", x: 0.34, z: 0.5, pose: "walk", moveTo: 0.44, expression: "neutral", facing: "right" },
          { id: "witness", x: 0.72, z: 0.46, pose: "stand", expression: "neutral", facing: "left" },
        ],
        beats: [{ at: 1.4, actor: "hero", pose: "lookR", expression: "suspicious" }],
      },
      {
        say: "[LEO THANG #1 — 9 ĐẾN 17 GIÂY]: Chi tiết bất thường đầu tiên xuất hiện trong video thật, nhân vật tiến lại kiểm tra.",
        location: locA,
        light: lightA,
        grade: gradeA,
        framing: "medium",
        focus: "hero",
        camera: "pushIn",
        camAngle: "ots",
        lens: "portrait",
        dof: "rackIn",
        fx: g.vfx[1] ? [g.vfx[1]] : [],
        sfx: [g.sfx[2] ?? "suspense"],
        transition: "wipePass",
        actors: [
          { id: "hero", x: 0.38, z: 0.52, pose: g.poses[2] ?? "inspect", expression: "suspicious", facing: "right" },
          { id: "witness", x: 0.68, z: 0.48, pose: "talk", expression: "worried", facing: "left" },
        ],
        quote: "witness",
        beats: [
          { at: 1.0, actor: "hero", pose: g.poses[3] ?? "peek", expression: "worried", rackFocus: "snap" },
          { at: 2.1, actor: "witness", pose: "point", expression: "surprised" },
        ],
      },
      {
        say: "[LEO THANG #2 — 17 ĐẾN 25 GIÂY]: Tình huống căng lên đỉnh điểm, nhân vật nói một câu thoại ngắn cực đời.",
        location: locB,
        light: lightB,
        grade: gradeB,
        framing: "medium",
        focus: "hero",
        camera: "dollyZoom",
        camAngle: "dutch",
        camRoll: genreId === "comedy" ? 0 : 7,
        lens: "standard",
        camShake: "handheld",
        fx: g.vfx[2] ? [g.vfx[2]] : [],
        sfx: [g.sfx[3] ?? "riser"],
        transition: "whipRight",
        actors: [
          { id: "hero", x: 0.42, z: 0.5, pose: g.poses[4] ?? "backAway", expression: g.expressions[2] ?? "scared", facing: "right" },
          { id: "witness", x: 0.72, z: 0.48, pose: "armsUp", expression: "shocked", facing: "left" },
        ],
        quote: "hero",
        beats: [{ at: 1.5, actor: "hero", pose: g.poses[0] ?? "jawDrop", expression: g.expressions[0] ?? "shocked", roll: genreId === "comedy" ? 0 : -6, shake: "impact" }],
      },
      {
        say: "[CÚ LẬT THẬT 180° — 25 ĐẾN 33 GIÂY]: Hé lộ chính xác sự thật diễn ra trong clip ngoài đời khiến ai cũng đứng hình!",
        location: locB,
        light: lightB,
        grade: gradeB,
        framing: "close",
        focus: "hero",
        camera: "arcLeft",
        camAngle: "low",
        lens: "telephoto",
        dof: "cinematic",
        letterbox: true,
        fx: [g.vfx[0] ?? "shockwave", "sparkle"],
        sfx: [g.sfx[4] ?? "impact", "gasp"],
        transition: "matchCut",
        actors: [{ id: "hero", x: 0.5, z: 0.5, pose: g.poses[0] ?? "jawDrop", expression: g.expressions[0] ?? "mindBlown", facing: "front" }],
        beats: [{ at: 1.2, actor: "hero", pose: "pointUp", expression: "starstruck", zoom: 1.22 }],
      },
      {
        say: "[DƯ ÂM / VÒNG LẶP — 33 ĐẾN 38 GIÂY]: Chốt bằng 1 hình ảnh hoặc câu hỏi thật gợi tranh luận, KHÔNG giảng đạo lý...",
        location: locB,
        light: lightB,
        grade: gradeB,
        framing: "vast",
        focus: "hero",
        camera: "craneUp",
        camAngle: "high",
        lens: "ultraWide",
        fx: ["bokeh"],
        sfx: [g.sfx[5] ?? "chime"],
        transition: "dissolve",
        transitionFrames: 10,
        actors: [
          { id: "hero", x: 0.42, z: 0.5, pose: "stand", expression: genreId === "horror" ? "worried" : "happy", facing: "right" },
          { id: "witness", x: 0.62, z: 0.5, pose: "talk", expression: genreId === "horror" ? "scared" : "grin", facing: "left" },
        ],
        beats: [{ at: 1.3, actor: "hero", pose: "nod", expression: genreId === "horror" ? "scared" : "happy" }],
      },
    ],
  };

  return StorySchema.parse(raw);
}

const TELLING_PHRASES = [
  { re: /(?:^|[\s,.;:!?])(anh|chị|cô|ông|cậu|nó)\s+(lo lắng|rất lo|hoảng sợ|rất sợ|buồn bã|vui mừng|hạnh phúc|bất ngờ|ngạc nhiên|tức giận)(?=$|[\s,.;:!?])/i, advice: "ĐỪNG 'kể nhãn cảm xúc' (Show, Don't Tell)! Thay vì 'anh lo lắng', hãy viết hành động + chi tiết thật: 'Quân nhìn đồng hồ — 11 giờ 18 phút, tay siết chặt quai ba lô...'" },
  { re: /(lòng ấm hẳn|cảm thấy ấm áp|thấy thật hạnh phúc|vô cùng cảm động|rất xúc động)/i, advice: "Tránh câu sáo 'lòng ấm hẳn / vô cùng cảm động' — hãy tả hành động cụ thể của cơ thể (hơi nóng bốc lên kính, giọng khàn đi, mắt cay xè, gật đầu không nói nổi)." },
];

const PREACHY_ENDINGS = [
  /(có những người lạ|bài học rút ra|qua câu chuyện này|từ câu chuyện này|hãy luôn sống tốt|ở đời đôi khi|đừng bao giờ đánh giá|cuộc sống luôn có)/i,
];

const FLAT_OPENER_RE = /^(anh|chị|ông|bà|cô|chú|một người đàn ông|một cô gái|có một|ngày xưa|hôm nay|xin chào)\s+\S+\s+(ngủ quên|đi làm|đi chơi|đang đi|sống ở|là một)/i;

function rewriteCheck(story: Story, filePath: string) {
  console.log(`\n✍️  SCRIPT COACH v10 — CHẤM ĐIỂM KỊCH BẢN & ĐỘ CUỐN HÚT: "${story.title}" (${path.basename(filePath)})`);
  console.log("═".repeat(80));

  let penalties = 0;
  const issues: string[] = [];
  const praises: string[] = [];

  const shots = story.shots;
  const allText = shots.map((s) => s.say).join(" ");
  const totalWords = allText.trim().split(/\s+/).filter(Boolean).length;
  const estSec = totalWords / 3.1;

  // 1. Hook 3s
  const s0 = shots[0]?.say.trim() ?? "";
  const s0Words = s0.split(/\s+/).filter(Boolean).length;
  if (FLAT_OPENER_RE.test(s0)) {
    penalties += 18;
    issues.push(`❌ MÓC 3 GIÂY ĐẦU NHẠT (Shot 0): "${s0}"\n      → Đang kể tóm tắt kiểu bài tập làm văn ('Anh X ngủ quên...').\n      → Sửa chuẩn Shorts: Đẩy NGAY chi tiết nghịch lý / giờ khuya / cảm giác mạnh vào 5 từ đầu! VD: "11 giờ đêm, xe buýt vẫn lao vút — mà ngoài cửa sổ toàn đường lạ hoắc!"`);
  } else if (s0Words <= 16 && /[?!—]|(\d+|giờ|đêm|sáng|tỷ|triệu|giây|phút)/i.test(s0)) {
    praises.push(`✅ Móc 3 giây đầu sắc bén (${s0Words} từ, có chi tiết cụ thể/tạo tò mò)!`);
  } else {
    penalties += 8;
    issues.push(`⚠️  Móc 3 giây đầu (Shot 0) hơi hiền (${s0Words} từ) — thêm 1 con số thật / mốc giờ / dấu hỏi căng thẳng để giữ chân 75%+ người xem qua giây thứ 3.`);
  }

  // 2. Concrete Real-Life Details (Numbers, Time, Sensory Anchors)
  const hasNumbersOrTime = /(\d+|mười một|hai giờ|ba giờ|nửa đêm|rạng sáng|tờ mờ|đồng hồ|tô hủ tiếu|hơi nóng|khói|tiếng gõ|mưa)/i.test(allText);
  if (!hasNumbersOrTime) {
    penalties += 12;
    issues.push(`⚠️  THIẾU CHI TIẾT ĐỜI THẬT CỤ THỂ: Kịch bản chưa có mốc giờ, con số hoặc chi tiết giác quan (âm thanh, mùi vị, ánh sáng) -> dễ bị nhạt & chung chung.`);
  } else {
    praises.push(`✅ Có chi tiết đời thật & giác quan cụ thể (giờ giấc / vật thể / âm thanh).`);
  }

  // 3. Show-Don't-Tell Detector
  shots.forEach((s, i) => {
    for (const t of TELLING_PHRASES) {
      const m = s.say.match(t.re);
      if (m) {
        penalties += 10;
        issues.push(`⚠️  Shot ${i} BỊ LỖI "KỂ NHÃN CẢM XÚC" ("${m[0]}"):\n      → ${t.advice}`);
      }
    }
  });

  // 4. Preachy Ending Detector
  const lastSay = shots[shots.length - 1]?.say ?? "";
  if (PREACHY_ENDINGS.some((re) => re.test(lastSay))) {
    penalties += 14;
    issues.push(`❌ KẾT BỊ GIÁO ĐIỀU / SÁO RỖNG (Shot ${shots.length - 1}): "${lastSay}"\n      → Khán giả Shorts cực dị ứng câu triết lý đóng khung kiểu sách giáo khoa!\n      → Sửa ngay: Kết bằng 1 hình ảnh đắt (khói bốc lên, nụ cười bác tài quay đi), 1 câu thoại mộc mạc thật, hoặc câu hỏi mở gợi comment!`);
  } else {
    praises.push(`✅ Câu kết gọn tự nhiên, không bị giáo điều sách giáo khoa.`);
  }

  // 5. Dialogue & Contrast Check
  const dialogueShots = shots.filter((s) => /[:""“”]|\b(hỏi|đáp|cười|nói|quát|thì thầm)\b/i.test(s.say)).length;
  if (dialogueShots >= 2) {
    praises.push(`✅ Có lời thoại nhân vật sống động (${dialogueShots} cảnh) — tạo nhịp đối đáp đời thật.`);
  } else {
    penalties += 8;
    issues.push(`⚠️  Ít lời thoại trực tiếp (${dialogueShots} cảnh) — thêm 2–3 câu thoại ngắn cực đời (5–10 từ) để nhân vật sống như người thật.`);
  }

  // 6. Sound Drama Check (No Silent Movie!)
  const manualSfx = shots.reduce((n, s) => n + s.sfx.length + s.beats.filter((b) => b.sfx).length, 0);
  if (story.noTransitionSfx && manualSfx < 3) {
    penalties += 14;
    issues.push(`❌ PHIM CÂM ÂM THANH: Đang bật "noTransitionSfx: true" VÀ chỉ có ${manualSfx} tiếng SFX cả phim!\n      → Tắt "noTransitionSfx: false" và chèn ít nhất 6–10 SFX đúng điểm nhấn (engine, gasp, chime, heartbeat, impact...) để video có hồn như Rick's Clips!`);
  } else if (manualSfx >= 4) {
    praises.push(`✅ Thiết kế âm thanh tốt (${manualSfx} điểm nhấn SFX).`);
  } else {
    penalties += 6;
    issues.push(`⚠️  Hơi ít điểm nhấn SFX thủ công (${manualSfx}) — thêm 4–8 SFX ăn khớp hành động/cảm xúc.`);
  }

  // 7. Length & Shot Cadence
  if (estSec < 22 || estSec > 58) {
    penalties += 6;
    issues.push(`⚠️  Thời lượng ước tính ~${Math.round(estSec)}s (${totalWords} từ) — điểm ngọt Shorts Việt Nam là 28–45 giây (115–175 từ, 9–15 cảnh).`);
  } else {
    praises.push(`✅ Độ dài chuẩn điểm ngọt Shorts (~${Math.round(estSec)}s, ${totalWords} từ, ${shots.length} cảnh).`);
  }

  const score = Math.max(0, 100 - penalties);
  const grade = score >= 88 ? "S+ KỊCH BẢN HÚT VIEW 🏆" : score >= 72 ? "A KHÁ CUỐN (chỉnh vài chỗ là bùng nổ)" : score >= 52 ? "B HƠI NHẠT (cần viết lại Hook/Cảm xúc/Kết)" : "C NHẠT — CẦN VIẾT LẠI TRƯỚC KHI LÀM PHIM";

  console.log(`📊 Tổng quan: ${shots.length} cảnh | ${totalWords} từ (~${Math.round(estSec)}s) | SFX chủ động: ${manualSfx}`);
  if (praises.length) {
    console.log(`\n✨ ĐIỂM MẠNH:`);
    praises.forEach((p) => console.log("   " + p));
  }
  console.log(`\n🔧 CHỖ CẦN NÂNG CẤP KỊCH BẢN (${issues.length}):`);
  if (!issues.length) console.log("   ✅ Quá đỉnh! Kịch bản đủ Móc 3s, chi tiết thật, Show-Don't-Tell, SFX và Kết đọng!");
  else issues.forEach((x) => console.log("   " + x));
  console.log("\n" + "═".repeat(80));
  console.log(`⭐ ĐIỂM KỊCH BẢN (SCRIPT SCORE): ${score}/100  —  ${grade}\n`);
  if (score < 60) process.exitCode = 1;
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

  if (!args.length || args.includes("--help") || args.includes("-h")) {
    console.log(`Usage:
  npx tsx scripts/script-coach.ts --genres
  npx tsx scripts/script-coach.ts --scaffold --genre=<surprise|comedy|horror|mystery|heartwarming|fantasy> --fact="<sự việc thật>" [--title="..."] [--out=stories/my.json]
  npx tsx scripts/script-coach.ts --rewrite-check <story.json>`);
    return;
  }
  if (args.includes("--genres")) {
    printGenres();
    return;
  }
  if (args.includes("--scaffold")) {
    const genreRaw = (flag("genre") ?? "surprise").toLowerCase() as GenreId;
    if (!GENRE_BLUEPRINTS[genreRaw]) {
      throw new Error(`Unknown genre "${genreRaw}". Choose one of: ${Object.keys(GENRE_BLUEPRINTS).join(", ")}`);
    }
    const fact = flag("fact") ?? "Tình huống có thật ngoài đời";
    const title = flag("title");
    const story = buildScaffold(genreRaw, fact, title);
    const json = JSON.stringify(story, null, 2) + "\n";
    const out = flag("out");
    if (out) {
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.writeFileSync(out, json, "utf8");
      console.log(`✅ Đã tạo khung kịch bản thể loại [${genreRaw}] -> ${out}`);
      console.log(`👉 Bước tiếp theo: Điền chi tiết CÓ THẬT từ video gốc vào các ô [...], rồi chạy:`);
      console.log(`   npx tsx scripts/script-coach.ts --rewrite-check ${out}`);
      console.log(`   npx tsx scripts/story-doctor.ts --audit ${out}`);
      console.log(`   npx tsx scripts/story-doctor.ts --cinema ${out}`);
    } else {
      console.log(json);
    }
    return;
  }
  const rcIdx = args.indexOf("--rewrite-check");
  if (rcIdx >= 0) {
    const file = args[rcIdx + 1];
    if (!file) throw new Error("Missing story JSON path after --rewrite-check");
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    rewriteCheck(story, file);
    return;
  }
  throw new Error(`Unknown option: ${args[0]}. Run with --help.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main();
}
