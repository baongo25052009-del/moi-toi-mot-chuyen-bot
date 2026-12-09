#!/usr/bin/env tsx
// Beanmen v11 — Giáo Sư Bút / What-If (< 10 phút) Viral Studio CLI
// Teaches & automates high-retention 16:9 long-form (< 10 min) Vietnamese 3D stickmen animation
// keeping the Rick's Clips / Beanmen white-head 3D aesthetic while mastering Giáo Sư Bút's
// storytelling, pacing re-hooks, thumbnails, and > 10,000-view YouTube launch strategy.
//
// Commands:
//   npm run whatif -- --ideas [--pillar=survival|superpower|versus|zombie|timetravel]
//   npm run whatif -- --scaffold --pillar=survival --premise="Kẹt hầm 90 ngày với Crush" --minutes=8 --out=stories/my-whatif.json
//   npm run whatif -- --audit-longform stories/whatif-giaosubut-16x9-demo.json
//   npm run whatif -- --publish-pack stories/whatif-giaosubut-16x9-demo.json [--out=out/launch-pack.md]

import fs from "node:fs";
import path from "node:path";
import { StorySchema, type Story } from "../src/schema";
import { runZeroDumbChecks } from "./story-doctor";

export type WhatIfPillar = "survival" | "superpower" | "versus" | "zombie" | "timetravel";

export type PillarSpec = {
  id: WhatIfPillar;
  label: string;
  biomes: string[];
  defaultLight: "dramatic" | "golden" | "cyberpunk" | "horror_moon" | "day";
  defaultGrade: "cinematic" | "warm" | "neon" | "horror_cold" | "golden_anime";
  music: "tense" | "curious" | "warm" | "sad" | "upbeat";
  hookFormula: string;
  escalationAxis: string;
  viralSecret: string;
};

export const WHATIF_PILLARS: Record<WhatIfPillar, PillarSpec> = {
  survival: {
    id: "survival",
    label: "Sinh Tồn Có Đồng Hồ Đếm Ngược (Với Crush / Bạn Thân)",
    biomes: ["open_world_bunker_shelter", "open_world_cable_car_sky", "open_world_desert_island"],
    defaultLight: "dramatic",
    defaultGrade: "cinematic",
    music: "tense",
    hookFormula: "Ném thẳng người xem ('Bạn...') vào phút khủng hoảng (VD: Phút 19 máy sưởi tắt / Ngày 01 cánh cửa hầm khóa chặt) + móc cảm xúc với Crush.",
    escalationAxis: "Thời gian trôi từng mốc (Ngày 01 → Ngày 19 → Ngày 45 → Ngày 89) song song thanh Tài nguyên tụt dần (Thức ăn, Nước, Oxy, Nhiệt độ).",
    viralSecret: "Khán giả ở lại vì 2 câu hỏi chạy song song: (1) Sống sót kiểu gì? (2) Mối quan hệ với Crush sẽ rạn nứt hay bùng nổ tình cảm?",
  },
  superpower: {
    id: "superpower",
    label: "Siêu Năng Lực Có Mặt Trái / Quy Luật Kỳ Lạ",
    biomes: ["open_world_school_corridor", "open_world_cafe", "open_world_cyber_lab"],
    defaultLight: "golden",
    defaultGrade: "golden_anime",
    music: "curious",
    hookFormula: "Mở bằng 1 quy luật 1 câu siêu dễ hiểu + hậu quả lập tức xảy ra ngay trong 10 giây đầu (VD: Crush nói 'Tớ thích cậu' → túi bạn nổ +2.000đ tiền nói dối!).",
    escalationAxis: "Hài hước kiếm lợi ban đầu → Lạm dụng quy luật → Phát hiện mặt trái rùng mình → Buộc phải đánh đổi điều quý giá nhất.",
    viralSecret: "Cho người xem cảm giác 'Nếu mình có năng lực này thì làm gì?' — bộ đếm tiền/số giây nhảy liên tục trên HUD giữ mắt dính chặt vào màn hình!",
  },
  versus: {
    id: "versus",
    label: "Đấu Trí / Đối Đầu Cực Đoan (IQ 1000 vs EQ 1000)",
    biomes: ["open_world_school_corridor", "open_world_cyber_lab", "open_world_detective_office"],
    defaultLight: "cyberpunk",
    defaultGrade: "neon",
    music: "tense",
    hookFormula: "Đặt 2 thái cực đối lập vào CÙNG 1 thử thách sinh tử hoặc bài test 3 vòng (Vòng 1: Tiền bạc, Vòng 2: Niềm tin, Vòng 3: Sống còn).",
    escalationAxis: "3 hiệp đấu đảo chiều liên tục (A thắng hiệp 1 → B lật kèo hiệp 2 → Hiệp 3 phá luật bằng 1 nước đi không ai ngờ).",
    viralSecret: "Dùng splitLabel tia sét Xanh vs Vàng! Khán giả tự chia 2 phe tranh luận nảy lửa dưới phần bình luận → YouTube đẩy đề xuất cực mạnh.",
  },
  zombie: {
    id: "zombie",
    label: "Tận Thế Zombie + Twist Cảm Xúc",
    biomes: ["open_world_zombie_apocalypse", "open_world_school_corridor", "open_world_bunker_shelter"],
    defaultLight: "horror_moon",
    defaultGrade: "horror_cold",
    music: "tense",
    hookFormula: "Tình huống sinh tử ngay khung hình đầu: tiếng cào ngoài cửa kính, biển 'ĐỪNG MỞ!' — nhưng bóng người ngoài kia lại là người bạn thương nhất.",
    escalationAxis: "Đêm 01 (Phủ nhận) → Ngày 07 (Bảo vệ bí mật) → Ngày 30 (Bị nhóm sinh tồn phát hiện) → Quyết định sống còn ở giây cuối.",
    viralSecret: "Zombie không chỉ để hù dọa — kết hợp bi kịch tình cảm ('Crush là Zombie nhưng vẫn giữ bức ảnh của bạn') tạo sóng cảm xúc khiến người xem phải share!",
  },
  timetravel: {
    id: "timetravel",
    label: "Xuyên Không / Thế Giới Đảo Ngược",
    biomes: ["open_world_prehistoric_wild", "open_world_magic_portal", "open_world_school_corridor"],
    defaultLight: "golden",
    defaultGrade: "warm",
    music: "curious",
    hookFormula: "Bạn tỉnh dậy ở một thế giới sai hoàn toàn quy luật bình thường + chỉ mang theo ĐÚNG 1 món đồ hiện đại (VD: Điện thoại còn 100% pin ở năm 10.000 TCN).",
    escalationAxis: "Hoảng loạn thích nghi → Dùng kiến thức hiện đại làm 'phép màu' → Hiệu ứng cánh bướm phản tác dụng → Lựa chọn ở lại hay quay về.",
    viralSecret: "Mỗi chi tiết khoa học đời thực áp dụng vào bối cảnh cổ đại (làm lửa, lọc nước, la bàn) vừa cuốn vừa khiến người xem thấy 'học được thứ hay'.",
  },
};

export type ViralIdea = {
  id: string;
  pillar: WhatIfPillar;
  title: string;
  thumbWhite: string;
  thumbAccent: string;
  thumbCallout: string;
  biome: string;
  targetMin: number;
  twist: string;
};

export const VIRAL_IDEAS: ViralIdea[] = [
  // ---- SURVIVAL (6) ----
  {
    id: "S1", pillar: "survival", targetMin: 8.5, biome: "open_world_bunker_shelter",
    title: "Sẽ Ra Sao Nếu Bạn Kẹt Dưới Hầm 90 Ngày Với Crush?",
    thumbWhite: "KẸT 90 NGÀY", thumbAccent: "VỚI CRUSH?!", thumbCallout: "NGÀY 89",
    twist: "Ngày 89 mới phát hiện cửa hầm KHÔNG hề hỏng — chính Crush đã khóa để cứu bạn khỏi thảm họa bên ngoài.",
  },
  {
    id: "S2", pillar: "survival", targetMin: 7.5, biome: "open_world_cable_car_sky",
    title: "Sẽ Ra Sao Nếu Cáp Treo Ngừng Giữa Trời Đêm Cùng Crush?",
    thumbWhite: "MÁY SƯỞI TẮT", thumbAccent: "LÚC 00:19!", thumbCallout: "-12°C",
    twist: "Bạn nhường chiếc áo khoác cuối cùng cho Crush; sáng hôm sau đội cứu hộ đến và bạn tìm thấy mảnh giấy Crush viết lúc tưởng không qua khỏi.",
  },
  {
    id: "S3", pillar: "survival", targetMin: 8.0, biome: "open_world_desert_island",
    title: "Sẽ Ra Sao Nếu Bạn Mắc Kẹt Trên Đảo Hoang 60 Ngày Với Người Ghét Mình?",
    thumbWhite: "60 NGÀY", thumbAccent: "ĐẢO HOANG!", thumbCallout: "S.O.S",
    twist: "Ngày 45 có tàu cứu hộ nhưng chỉ còn 1 chỗ — kẻ từng ghét bạn nhất lại đẩy bạn lên xuồng trước.",
  },
  {
    id: "S4", pillar: "survival", targetMin: 7.0, biome: "open_world_bunker_shelter",
    title: "Sẽ Ra Sao Nếu Cả Thành Phố Mất Điện 30 Ngày Và Chỉ Nhà Bạn Có Điện?",
    thumbWhite: "CẢ PHỐ TỐI ĐEN", thumbAccent: "TRỪ NHÀ BẠN!", thumbCallout: "ĐỪNG MỞ!",
    twist: "Tiếng gõ cửa đêm thứ 14 không phải kẻ cướp mà là bác bảo vệ mang đến 1 túi thuốc cứu sống cả nhà bạn.",
  },
  {
    id: "S5", pillar: "survival", targetMin: 8.5, biome: "open_world_desert_island",
    title: "Sẽ Ra Sao Nếu Bạn Phải Sống 100 Ngày Trên Đảo Hoang Để Nhận 10 Tỷ?",
    thumbWhite: "100 NGÀY", thumbAccent: "LẤY 10 TỶ!", thumbCallout: "NGÀY 99",
    twist: "Ngày 99 bạn phát hiện nút bấm 'BỎ CUỘC' thực ra là nút cứu người chơi cùng đảo đang kiệt sức.",
  },
  {
    id: "S6", pillar: "survival", targetMin: 6.5, biome: "open_world_cable_car_sky",
    title: "Sẽ Ra Sao Nếu Bạn Kẹt Trong Thang Máy 72 Giờ Với Kẻ Trộm?",
    thumbWhite: "72 GIỜ KẸT", thumbAccent: "CÙNG TRỘM!", thumbCallout: "HẾT OXY!",
    twist: "Trong túi hắn không phải vàng bạc mà là hộp thuốc cấp cứu hắn lấy cho em gái — hai người hợp sức leo lỗ thoát hiểm.",
  },
  // ---- SUPERPOWER (6) ----
  {
    id: "P1", pillar: "superpower", targetMin: 8.0, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Bạn Kiếm Được 2.000đ Mỗi Khi Ai Đó Nói Dối?",
    thumbWhite: "TỚ THÍCH CẬU", thumbAccent: "+2.000đ?!", thumbCallout: "+2.000đ",
    twist: "Khi Crush nói 'Tớ ghét cậu lắm!' mà túi bạn LẠI NỔ +2.000đ — cú lật ngọt ngào nhất cả tập!",
  },
  {
    id: "P2", pillar: "superpower", targetMin: 8.5, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Bạn Nhìn Thấy Thời Gian Sống Còn Lại Trên Đầu Mọi Người?",
    thumbWhite: "TRÊN ĐẦU CRUSH", thumbAccent: "CÒN 00:05!", thumbCallout: "00:05",
    twist: "Con số trên đầu Crush đột ngột nhảy từ 60 năm xuống còn 5 phút ngay lúc hai người chuẩn bị sang đường.",
  },
  {
    id: "P3", pillar: "superpower", targetMin: 7.5, biome: "open_world_cafe",
    title: "Sẽ Ra Sao Nếu Mỗi Nhịp Tim Đập Bạn Được Cộng 1.000đ?",
    thumbWhite: "1 NHỊP TIM", thumbAccent: "= +1.000đ!", thumbCallout: "180 BPM",
    twist: "Càng giàu bạn càng phải giữ tim bình tĩnh vì vượt 190 BPM sẽ mất toàn bộ — đúng lúc Crush nắm tay bạn!",
  },
  {
    id: "P4", pillar: "superpower", targetMin: 8.0, biome: "open_world_cyber_lab",
    title: "Sẽ Ra Sao Nếu Bạn Có Thể Dừng Thời Gian Nhưng Chỉ 60 Giây Mỗi Ngày?",
    thumbWhite: "DỪNG THỜI GIAN", thumbAccent: "60 GIÂY!", thumbCallout: "00:01",
    twist: "Ngày thứ 30 bạn dừng thời gian và giật mình thấy CÓ MỘT NGƯỜI KHÁC VẪN ĐANG DI CHUYỂN nhìn thẳng vào bạn!",
  },
  {
    id: "P5", pillar: "superpower", targetMin: 7.0, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Mọi Lời Bạn Nói Dối Đều Biến Thành Sự Thật Sau 10 Giây?",
    thumbWhite: "NÓI DỐI LÀ", thumbAccent: "THÀNH THẬT!", thumbCallout: "10 GIÂY",
    twist: "Bạn lỡ miệng nói đùa 'Tớ ước cậu đừng bao giờ nhớ đến tớ nữa' và phải chạy đua 10 giây để rút lại!",
  },
  {
    id: "P6", pillar: "superpower", targetMin: 8.5, biome: "open_world_detective_office",
    title: "Sẽ Ra Sao Nếu Bạn Nghe Được Suy Nghĩ Của Mọi Người Trong Bán Kính 5 Mét?",
    thumbWhite: "ĐỌC SUY NGHĨ", thumbAccent: "TRONG 5 MÉT!", thumbCallout: "NÓI DỐI!",
    twist: "Người duy nhất bạn KHÔNG nghe thấy suy nghĩ lại là cô bạn bàn bên — vì cô ấy cũng có cùng siêu năng lực!",
  },
  // ---- VERSUS (6) ----
  {
    id: "V1", pillar: "versus", targetMin: 8.5, biome: "open_world_school_corridor",
    title: "IQ 1000 Đấu EQ 1000: Ai Mới Là Người Thắng Trong Cuộc Sống?",
    thumbWhite: "IQ 1000", thumbAccent: "VS EQ 1000!", thumbCallout: "ĐẤU TRÍ",
    twist: "IQ 1000 giải mọi bài toán nhưng chỉ khi hợp tác với EQ 1000 cả hai mới thoát khỏi vòng cuối.",
  },
  {
    id: "V2", pillar: "versus", targetMin: 8.0, biome: "open_world_bunker_shelter",
    title: "Người May Mắn Nhất Thế Giới Đấu Kẻ Thông Minh Nhất Thế Giới!",
    thumbWhite: "MAY MẮN 100%", thumbAccent: "VS IQ 999!", thumbCallout: "AI THẮNG?",
    twist: "Kẻ IQ 999 giăng 100 cái bẫy hoàn hảo, nhưng một vỏ chuối ngẫu nhiên lại phá sạch toàn bộ kế hoạch.",
  },
  {
    id: "V3", pillar: "versus", targetMin: 7.5, biome: "open_world_cyber_lab",
    title: "Người Nhìn Thấy Tương Lai 5 Giây Đấu Người Quay Ngược Thời Gian 5 Giây!",
    thumbWhite: "NHÌN TƯƠNG LAI", thumbAccent: "VS TUA NGƯỢC!", thumbCallout: "5 GIÂY!",
    twist: "Cả hai tạo ra vòng lặp vô tận — người thắng là kẻ chấp nhận CHỊU THUA 1 nhịp để phá vòng lặp!",
  },
  {
    id: "V4", pillar: "versus", targetMin: 7.5, biome: "open_world_detective_office",
    title: "Thám Tử Số 1 Thế Giới Đấu Kẻ Nói Dối Hoàn Hảo Nhất!",
    thumbWhite: "THÁM TỬ #1", thumbAccent: "VS TRÙM DỐI!", thumbCallout: "BỊ LỘ!",
    twist: "Manh mối duy nhất làm kẻ nói dối sập bẫy là... hắn trả lời QUÁ hoàn hảo, không có lấy 1 sai số tự nhiên.",
  },
  {
    id: "V5", pillar: "versus", targetMin: 8.0, biome: "open_world_school_corridor",
    title: "Học Sinh Giàu Nhất Trường Đấu Học Sinh Nghèo Nhưng Có Hệ Thống!",
    thumbWhite: "100 TỶ", thumbAccent: "VS HỆ THỐNG!", thumbCallout: "LEVEL 99",
    twist: "Thiếu gia không hề xấu — anh ta cố tình thách đấu để ép cậu bạn mở khóa kỹ năng cứu cả lớp.",
  },
  {
    id: "V6", pillar: "versus", targetMin: 7.0, biome: "open_world_cyber_lab",
    title: "Con Người Cuối Cùng Đấu Trí Với AI Thông Minh Nhất Hành Tinh!",
    thumbWhite: "CON NGƯỜI", thumbAccent: "VS SIÊU AI!", thumbCallout: "LỖI 404",
    twist: "Bạn đánh bại siêu AI bằng một câu hỏi cảm xúc phi logic khiến nó tự ngắt nguồn để bảo vệ bạn.",
  },
  // ---- ZOMBIE (6) ----
  {
    id: "Z1", pillar: "zombie", targetMin: 8.5, biome: "open_world_zombie_apocalypse",
    title: "Sẽ Ra Sao Nếu Crush Biến Thành Zombie Nhưng Vẫn Nhớ Đến Bạn?",
    thumbWhite: "CRUSH LÀ", thumbAccent: "ZOMBIE?!", thumbCallout: "ĐỪNG MỞ!",
    twist: "Cô ấy gõ cửa kính KHÔNG phải để cắn bạn — mà để đặt lại chiếc móc khóa bạn làm rơi giữa đàn Zombie.",
  },
  {
    id: "Z2", pillar: "zombie", targetMin: 8.0, biome: "open_world_zombie_apocalypse",
    title: "Sẽ Ra Sao Nếu Bạn Phải Sinh Tồn 60 Ngày Trên Sân Thượng Giữa Dịch Zombie?",
    thumbWhite: "60 NGÀY", thumbAccent: "SÂN THƯỢNG!", thumbCallout: "NGÀY 60",
    twist: "Tín hiệu đèn pin đối diện tòa nhà không phải trực thăng mà là lớp học cũ đang ra hiệu giải cứu bạn.",
  },
  {
    id: "Z3", pillar: "zombie", targetMin: 7.5, biome: "open_world_bunker_shelter",
    title: "Sẽ Ra Sao Nếu Bạn Miễn Nhiễm Với Virus Zombie Nhưng Bị Cả Thế Giới Truy Lùng?",
    thumbWhite: "MIỄN NHIỄM", thumbAccent: "DUY NHẤT!", thumbCallout: "BỊ TRUY LÙNG",
    twist: "Đàn Zombie KHÔNG tấn công bạn vì chúng coi bạn là thủ lĩnh — bạn dùng điều đó mở đường máu cho nhóm người sống sót.",
  },
  {
    id: "Z4", pillar: "zombie", targetMin: 7.5, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Dịch Zombie Bùng Phát Đúng Giờ Kiểm Tra Học Kỳ?",
    thumbWhite: "ZOMBIE VÀO", thumbAccent: "PHÒNG THI!", thumbCallout: "KHÓA CỬA!",
    twist: "Thầy giám thị khó tính nhất trường hóa ra là cựu lính cứu hộ, mở lối thoát bí mật cho cả lớp.",
  },
  {
    id: "Z5", pillar: "zombie", targetMin: 8.5, biome: "open_world_zombie_apocalypse",
    title: "Sẽ Ra Sao Nếu Chỉ Còn 24 Giờ Trước Khi Tận Thế Zombie Và Chỉ Mình Bạn Biết?",
    thumbWhite: "CÒN 24 GIỜ", thumbAccent: "ĐẾN TẬN THẾ!", thumbCallout: "00:59",
    twist: "Không ai tin bạn cho đến phút 59 — nhưng tất cả đồ bạn âm thầm chuẩn bị đã cứu sống cả khu phố.",
  },
  {
    id: "Z6", pillar: "zombie", targetMin: 7.0, biome: "open_world_bunker_shelter",
    title: "Sẽ Ra Sao Nếu Zombie Chỉ Tấn Công Khi Bạn Phát Ra Tiếng Động?",
    thumbWhite: "IM LẶNG", thumbAccent: "HOẶC CHẾT!", thumbCallout: "0 dB",
    twist: "Đúng lúc điện thoại reo báo thức, Crush lao ra ném nó đi hướng khác — bạn dùng ngôn ngữ ký hiệu dẫn cả hai thoát nạn.",
  },
  // ---- TIMETRAVEL (6) ----
  {
    id: "T1", pillar: "timetravel", targetMin: 8.5, biome: "open_world_prehistoric_wild",
    title: "Sẽ Ra Sao Nếu Bạn Xuyên Về 10.000 Năm Trước Với 1 Chiếc Điện Thoại 100% Pin?",
    thumbWhite: "10.000 NĂM TRƯỚC", thumbAccent: "PIN 100%!", thumbCallout: "CÒN 3% PIN",
    twist: "3% pin cuối cùng không dùng để soi đường mà để ghi lại bản đồ sao — giúp bạn phát hiện cánh cổng quay về!",
  },
  {
    id: "T2", pillar: "timetravel", targetMin: 8.0, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Bạn Là Nam Sinh Duy Nhất Trong Ngôi Trường Toàn Nữ?",
    thumbWhite: "NAM SINH", thumbAccent: "DUY NHẤT!", thumbCallout: "1 vs 1000",
    twist: "Ngỡ là thiên đường nhưng hóa ra bạn phải giải mã bí ẩn vì sao tất cả nam sinh khác đều biến mất sau lễ khai giảng!",
  },
  {
    id: "T3", pillar: "timetravel", targetMin: 7.5, biome: "open_world_school_corridor",
    title: "Sẽ Ra Sao Nếu Bạn Hoán Đổi Cơ Thể Với Crush Trong 7 Ngày?",
    thumbWhite: "ĐỔI CƠ THỂ", thumbAccent: "VỚI CRUSH!", thumbCallout: "NGÀY 07",
    twist: "Bạn mở quyển nhật ký trong cặp Crush và chết lặng: hóa ra cô ấy đã thích thầm bạn suốt 2 năm!",
  },
  {
    id: "T4", pillar: "timetravel", targetMin: 8.0, biome: "open_world_magic_portal",
    title: "Sẽ Ra Sao Nếu Bạn Sống Lặp Lại Đúng 1 Ngày Thứ Hai Mãi Mãi?",
    thumbWhite: "LẶP LẠI", thumbAccent: "NGÀY THỨ 2!", thumbCallout: "LẦN 999",
    twist: "Bạn thử mọi cách nhưng vòng lặp chỉ vỡ khi bạn chịu nói lời xin lỗi mà mình đã trốn tránh suốt 1 năm.",
  },
  {
    id: "T5", pillar: "timetravel", targetMin: 8.5, biome: "open_world_prehistoric_wild",
    title: "Sẽ Ra Sao Nếu Bạn Quay Về Quá Khứ Gặp Lại Chính Mình Năm 10 Tuổi?",
    thumbWhite: "GẶP LẠI", thumbAccent: "BẢN THÂN 10T!", thumbCallout: "ĐỪNG NÓI!",
    twist: "Bạn không được phép tiết lộ tương lai — nhưng 1 câu động viên nhỏ đã thay đổi cả cuộc đời bạn ở hiện tại.",
  },
  {
    id: "T6", pillar: "timetravel", targetMin: 7.5, biome: "open_world_magic_portal",
    title: "Sẽ Ra Sao Nếu Bạn Thức Dậy Ở Thế Giới Mà Mọi Quy Tắc Đều Ngược Lại?",
    thumbWhite: "THẾ GIỚI", thumbAccent: "ĐẢO NGƯỢC!", thumbCallout: "SAI HẾT?!",
    twist: "Ở thế giới bị điểm 0 mới là học sinh giỏi, bạn cố làm bài sai hết nhưng lại vô tình trở thành thủ khoa!",
  },
];

/** Estimate Vietnamese spoken duration in seconds (at ~2.9 words/sec + 0.45s breath per shot). */
export const estimateDurationSec = (story: Story): number => {
  let words = 0;
  for (const s of story.shots) {
    words += s.say.trim().split(/\s+/).filter(Boolean).length;
  }
  return Math.round(words / 2.85 + story.shots.length * 0.45);
};

export const formatClock = (sec: number): string => {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

/** Generate a complete, strict StorySchema-valid 16:9 (< 10 min) What-If blueprint! */
export const scaffoldWhatIfStory = (opts: {
  pillar: WhatIfPillar;
  premise?: string;
  minutes?: number;
  title?: string;
}): Story => {
  const spec = WHATIF_PILLARS[opts.pillar];
  const mins = Math.min(9.5, Math.max(5, opts.minutes ?? 8));
  const title = opts.title ?? opts.premise ?? VIRAL_IDEAS.find((i) => i.pillar === opts.pillar)!.title;
  const b0 = spec.biomes[0];
  const b1 = spec.biomes[1] ?? b0;
  const b2 = spec.biomes[2] ?? b0;
  const isVs = opts.pillar === "versus";

  const raw = {
    title,
    format: "16:9" as const,
    voice: "vi-VN-NamMinhNeural",
    rate: "+16%",
    music: spec.music,
    loopBack: false,
    thumbnail: {
      headlineWhite: isVs ? "IQ 1000" : "ĐỪNG BỎ LỠ",
      headlineAccent: isVs ? "VS EQ 1000!" : "CÚ TWIST!",
      accentColor: "#ffe600",
      mode: isVs ? ("versus" as const) : opts.pillar === "survival" ? ("survival" as const) : ("twist" as const),
      location: b0,
      light: spec.defaultLight,
      grade: spec.defaultGrade,
      badge: `DƯỚI ${Math.ceil(mins)} PHÚT`,
      callout: isVs ? "ĐẤU TRÍ!" : opts.pillar === "superpower" ? "+2.000đ" : "NGÀY 01",
      leftActor: "ban",
      rightActor: "crush",
      leftPose: isVs ? "pointBrain" : "jawDrop",
      rightPose: isVs ? "chinSmug" : "blushShy",
      leftExpression: isVs ? "genius" : "shocked",
      rightExpression: isVs ? "smug" : "love",
      leftHolding: opts.pillar === "superpower" ? "moneybill" : opts.pillar === "zombie" ? "flashlight_prop" : "walkietalkie",
    },
    cast: {
      ban: {
        name: "BẠN",
        color: "#2d7ce6",
        outfit: "hoodie",
        skin: "#f7f5f2",
        build: "normal",
        hair: "spiky",
        hairColor: "#1f242c",
      },
      crush: {
        name: isVs ? "ĐỐI THỦ" : "CRUSH",
        color: "#f5c230",
        outfit: "hoodie",
        skin: "#f7f5f2",
        build: "skinny",
        hair: "bob",
        hairColor: "#3a2820",
        lashes: !isVs,
      },
    },
    shots: [
      // ACT 1: 0:00-0:30 COLD OPEN HOOK
      {
        say: `Hãy tưởng tượng điều này xảy ra ngay với bạn: ${title}. Ngay giây thứ mười chín, mọi thứ xung quanh bỗng đảo lộn hoàn toàn và không còn đường lui!`,
        location: b0,
        light: spec.defaultLight,
        grade: spec.defaultGrade,
        framing: "medium",
        camera: "crashZoom",
        camEase: "punch",
        camShake: "impact",
        transition: "cut",
        focus: "ban",
        chapter: {
          badge: isVs ? "HIỆP 01" : "PHÚT 01",
          title: title.slice(0, 38),
          subtitle: `Kịch bản < ${Math.ceil(mins)} phút • Tỉ lệ 16:9`,
          style: isVs ? "versus" : "survival",
        },
        callout: {
          text: isVs ? "BẮT ĐẦU!" : "CHUYỆN GÌ VẬY?!",
          color: "#ffe600",
          target: "ban",
        },
        sfx: ["whoosh", "gasp"],
        actors: [
          { id: "ban", x: 0.34, z: 0.52, pose: "jawDrop", expression: "shocked", facing: "right" },
          { id: "crush", x: 0.66, z: 0.54, pose: isVs ? "chinSmug" : "shiver", expression: isVs ? "smug" : "worried", facing: "left" },
        ],
        beats: [
          { at: "mười", actor: "ban", pose: "backAway", expression: "scared", sfx: "boom", zoom: 1.16 },
          { at: "đảo", actor: "crush", pose: isVs ? "pointBrain" : "reachGlass", expression: isVs ? "genius" : "surprised" },
        ],
      },
      // ACT 2: 0:30-2:00 RULE & FIRST TEST (LIVE HUD!)
      {
        say: "Ban đầu, bạn tưởng mọi chuyện thật đơn giản. Bạn kiểm tra túi áo, quan sát xung quanh và thử quy luật mới ngay trước mặt người đối diện.",
        location: b0,
        light: "day",
        grade: "golden_anime",
        framing: "wide",
        camera: "orbit",
        camSpeed: 1.15,
        transition: "fly",
        focus: "ban",
        hud: {
          time: isVs ? "HIỆP 1 / 3" : "NGÀY 01 / 90",
          money: opts.pillar === "superpower" ? "2.000đ" : undefined,
          moneyDelta: opts.pillar === "superpower" ? "+2.000đ" : undefined,
          bars: [
            { label: isVs ? "LỢI THẾ BẠN" : "NĂNG LƯỢNG", value: 92, color: "#3b82f6" },
            { label: isVs ? "LỢI THẾ ĐỐI THỦ" : "TIN TƯỞNG", value: 64, color: "#facc15" },
          ],
        },
        actors: [
          { id: "ban", x: 0.32, z: 0.54, pose: "checkPocket", expression: "suspicious", facing: "right", holding: opts.pillar === "superpower" ? "moneybill" : "walkietalkie" },
          { id: "crush", x: 0.68, z: 0.54, pose: "talk", expression: "happy", facing: "left" },
        ],
        beats: [
          { at: "kiểm", actor: "ban", pose: "point", expression: "smug", sfx: "ding" },
          { at: "thử", actor: "crush", pose: "blushShy", expression: "surprised" },
        ],
      },
      // ACT 3: 2:00-4:00 ESCALATION MILESTONE (RE-HOOK #1!)
      {
        say: "Nhưng đến ngày thứ mười chín, mọi thứ không còn là trò đùa nữa. Tài nguyên cạn dần, áp lực đè nặng và mặt trái đáng sợ bắt đầu lộ diện!",
        location: b1,
        light: spec.defaultLight,
        grade: spec.defaultGrade,
        framing: "medium",
        camera: "pushIn",
        camAngle: "dutch",
        camSpeed: 1.2,
        transition: "whipLeft",
        focus: "ban",
        chapter: {
          badge: isVs ? "HIỆP 02" : "NGÀY 19",
          title: "BIẾN CỐ BẮT ĐẦU",
          subtitle: "Cảnh báo: Chỉ số giảm mạnh!",
          style: "countdown",
        },
        hud: {
          time: isVs ? "HIỆP 2 / 3" : "NGÀY 19 / 90",
          bars: [
            { label: isVs ? "LỢI THẾ BẠN" : "NĂNG LƯỢNG", value: 38, color: "#f59e0b" },
            { label: isVs ? "LỢI THẾ ĐỐI THỦ" : "TIN TƯỞNG", value: 42, color: "#ef4444" },
          ],
        },
        sfx: ["suspense"],
        actors: [
          { id: "ban", x: 0.36, z: 0.52, pose: "hugSelf", expression: "worried", facing: "right" },
          { id: "crush", x: 0.66, z: 0.52, pose: "barricade", expression: "scared", facing: "left" },
        ],
        beats: [
          { at: "cạn", actor: "ban", pose: "facepalm", expression: "cry", sfx: "boom" },
          { at: "lộ", actor: "crush", pose: "protect", expression: "angry", zoom: 1.14 },
        ],
      },
      // ACT 4: 4:00-6:00 MIDPOINT A/B DILEMMA (COMMENT MAGNET + RE-HOOK #2!)
      {
        say: "Đứng trước ngã rẽ sinh tử, bạn chỉ có đúng hai lựa chọn: giữ an toàn cho riêng mình, hay mạo hiểm tất cả để cứu người kia? Nếu là bạn, bạn chọn phương án nào?",
        location: b1,
        light: spec.defaultLight,
        grade: "cinematic",
        framing: "medium",
        camera: "arcRight",
        camSpeed: 1.15,
        transition: "cut",
        focus: "ban",
        splitLabel: isVs ? { left: "IQ 1000", right: "EQ 1000", center: "ĐẤU", leftColor: "#3b82f6", rightColor: "#facc15" } : undefined,
        choice: {
          prompt: "BẠN SẼ CHỌN CÁCH NÀO?",
          optionA: "Giữ an toàn cho bản thân",
          optionB: "Mạo hiểm tất cả vì Crush",
          picked: "B",
          revealAt: 2.8,
        },
        sfx: ["tick"],
        actors: [
          { id: "ban", x: 0.34, z: 0.50, pose: "think", expression: "sweatSmile", facing: "front" },
          { id: "crush", x: 0.68, z: 0.54, pose: "reachGlass", expression: "puppyEyes", facing: "left" },
        ],
        beats: [
          { at: "mạo", actor: "ban", pose: "protect", expression: "determined", sfx: "ding", zoom: 1.15 },
        ],
      },
      // ACT 5: 6:00-7:45 DARKEST DESPAIR CLIMAX (RE-HOOK #3!)
      {
        say: "Mọi ánh đèn vụt tắt. Bạn nghĩ tất cả đã kết thúc thật rồi, cho đến khi bàn tay run rẩy của người ấy bất ngờ nắm chặt lấy tay bạn trong bóng tối.",
        location: b2,
        light: "horror_moon",
        grade: "horror_cold",
        framing: "close",
        camera: "dollyZoom",
        camEase: "easeInOut",
        camShake: "handheld",
        dof: "cinematic",
        transition: "dissolve",
        focus: "ban",
        hud: {
          time: isVs ? "HIỆP CUỐI" : "NGÀY 89 / 90",
          bars: [
            { label: "HY VỌNG", value: 12, color: "#ef4444" },
          ],
        },
        sfx: ["heartbeat"],
        actors: [
          { id: "ban", x: 0.38, z: 0.48, pose: "collapse", expression: "heartbreak", facing: "right" },
          { id: "crush", x: 0.62, z: 0.48, pose: "handSign", expression: "cry", facing: "left", holding: "warningnote", holdingLabel: "ĐỪNG SỢ" },
        ],
        beats: [
          { at: "bất", actor: "ban", pose: "pointUp", expression: "shocked", sfx: "whoosh" },
          { at: "nắm", actor: "crush", pose: "reachGlass", expression: "love", zoom: 1.18 },
        ],
      },
      // ACT 6: 7:45-8:45 EMOTIONAL PLOT TWIST & COMMENT-BAIT ENDING
      {
        say: "Và cú lật cuối cùng khiến bạn chết lặng: suốt thời gian qua, người bảo vệ bạn thầm lặng nhất chính là người bạn từng nghi ngờ. Bạn sẽ chọn A hay B nếu rơi vào tình huống này? Hãy bình luận bên dưới nhé!",
        location: b0,
        light: "golden",
        grade: "warm",
        framing: "wide",
        camera: "craneUp",
        camSpeed: 1.1,
        transition: "flash",
        focus: "ban",
        chapter: {
          badge: "CÚ TWIST CUỐI",
          title: "SỰ THẬT ĐẰNG SAU TẤT CẢ",
          subtitle: "Comment lựa chọn của bạn bên dưới!",
          style: "twist",
        },
        callout: {
          text: "BẠN CHỌN A HAY B?!",
          color: "#ffe600",
          target: "crush",
        },
        sfx: ["magic", "ding"],
        actors: [
          { id: "ban", x: 0.38, z: 0.52, pose: "blushShy", expression: "happy", facing: "right" },
          { id: "crush", x: 0.62, z: 0.52, pose: "wave", expression: "love", facing: "left" },
        ],
        beats: [
          { at: "chết", actor: "ban", pose: "cheer", expression: "love", sfx: "ding" },
          { at: "bình", actor: "crush", pose: "point", expression: "wink" },
        ],
      },
    ],
  };

  return StorySchema.parse(raw);
};

export type AuditFinding = {
  level: "PASS" | "WARN" | "FAIL";
  area: string;
  message: string;
  fix?: string;
};

export const auditLongForm = (story: Story): {
  score: number;
  estSec: number;
  findings: AuditFinding[];
  dumbBugs: ReturnType<typeof runZeroDumbChecks>;
} => {
  const findings: AuditFinding[] = [];
  const estSec = estimateDurationSec(story);
  let score = 100;

  // 1) Format check
  if (story.format === "16:9") {
    findings.push({ level: "PASS", area: "Format", message: "Chuẩn màn hình ngang 16:9 (1920x1080) cho YouTube dài." });
  } else {
    score -= 20;
    findings.push({
      level: "FAIL",
      area: "Format",
      message: `Đang đặt format="${story.format}". Video phong cách Giáo Sư Bút (< 10 phút) trên YouTube cần format: "16:9"!`,
      fix: 'Thêm "format": "16:9" vào cấp cao nhất của file story JSON.',
    });
  }

  // 2) Duration < 10 minutes rule (Sweet spot 5:30 - 9:30)
  if (estSec > 600) {
    score -= 25;
    findings.push({
      level: "FAIL",
      area: "Duration (< 10 phút)",
      message: `Thời lượng ước tính ~${formatClock(estSec)} (> 10:00)! Quá dài sẽ tụt AVD và vi phạm mục tiêu dưới 10 phút.`,
      fix: "Cắt bớt câu kể rườm rà, giữ tổng số từ khoảng 950–1.550 từ (~5:30–9:30 phút).",
    });
  } else if (estSec < 300) {
    score -= 8;
    findings.push({
      level: "WARN",
      area: "Duration (< 10 phút)",
      message: `Thời lượng ước tính ~${formatClock(estSec)} (dưới 5 phút — phù hợp bản Demo/Teaser; bản đăng chính thức nên kéo lên 5:30–9:30 phút để YouTube chấm Watch Time cao!).`,
      fix: "Mở rộng thêm các mốc leo thang (Ngày 1 → 15 → 45 → 89) và thêm 1 tình huống dở khóc dở cười ở Hồi 2.",
    });
  } else {
    findings.push({
      level: "PASS",
      area: "Duration (< 10 phút)",
      message: `Thời lượng vàng ~${formatClock(estSec)} (nằm gọn trong điểm ngọt 5:30–9:30 phút, < 10 phút!).`,
    });
  }

  // 3) 30-second Hook Gate (Shot 0 & Shot 1)
  const firstTwo = story.shots.slice(0, 2).map((s) => s.say.toLowerCase()).join(" ");
  if (/(xin chào|chào mừng|hôm nay mình|chào các bạn|kênh của mình)/i.test(firstTwo)) {
    score -= 20;
    findings.push({
      level: "FAIL",
      area: "Hook 30 giây đầu",
      message: "Phát hiện lời chào nhàm chán ('Xin chào / Hôm nay mình sẽ...') ngay đầu video! 45% người xem sẽ bấm thoát trong 5 giây.",
      fix: "Xóa sạch lời chào! Vào thẳng câu hỏi 'Sẽ ra sao nếu bạn...' hoặc tình huống khủng hoảng giây thứ 1.",
    });
  } else {
    findings.push({ level: "PASS", area: "Hook 30 giây đầu", message: "Mở màn thẳng vào tình huống — không bị loãng bởi lời chào thừa." });
  }

  if (/(bạn|cậu|tưởng tượng|sẽ ra sao|nếu)/i.test(firstTwo)) {
    findings.push({ level: "PASS", area: "Ngôi kể thứ 2", message: "Sử dụng ngôi kể nhập vai 'Bạn...' kéo người xem trực tiếp vào câu chuyện." });
  } else {
    score -= 10;
    findings.push({
      level: "WARN",
      area: "Ngôi kể thứ 2",
      message: "2 shot đầu chưa dùng đại từ 'Bạn' / 'Tưởng tượng' theo phong cách Giáo Sư Bút.",
      fix: "Đổi ngôi kể từ 'Anh ấy/Nó' sang 'Bạn...' để người xem tự nhập vai!",
    });
  }

  // 4) Re-Hook & Interactive Overlay Density
  const chapters = story.shots.filter((s) => s.chapter).length;
  const huds = story.shots.filter((s) => s.hud).length;
  const choices = story.shots.filter((s) => s.choice).length;
  const callouts = story.shots.filter((s) => s.callout || s.splitLabel).length;
  const locs = new Set(story.shots.map((s) => s.location ?? s.bg)).size;
  const cams = new Set(story.shots.map((s) => s.camera)).size;

  if (chapters >= 2 && huds >= 1) {
    findings.push({ level: "PASS", area: "Nhịp leo thang & HUD", message: `Có ${chapters} mốc Chapter + ${huds} shot HUD sống động + ${callouts} Callout/VS.` });
  } else {
    score -= 12;
    findings.push({
      level: "WARN",
      area: "Nhịp leo thang & HUD",
      message: `Thiếu mốc dẫn nhịp (chapters=${chapters}, hud=${huds}). Video > 5 phút không có cột mốc thời gian/chỉ số sẽ rất dễ tụt retention ở phút thứ 3.`,
      fix: "Thêm chapter ('NGÀY 01', 'NGÀY 19'...) mỗi 60–90 giây và hud (tiền/năng lượng/thời gian) ở các cảnh cao trào.",
    });
  }

  if (choices >= 1) {
    findings.push({ level: "PASS", area: "Tương tác chọn A/B", message: `Có ${choices} thanh chọn phương án A/B (choice) giúp tăng bình luận gấp 3–5 lần!` });
  } else {
    score -= 6;
    findings.push({
      level: "WARN",
      area: "Tương tác chọn A/B",
      message: "Chưa có câu hỏi chọn lựa A/B (shot.choice) ở giữa video.",
      fix: 'Thêm 1 shot có "choice": { "prompt": "BẠN CHỌN CÁCH NÀO?", "optionA": "...", "optionB": "...", "picked": "B" }.',
    });
  }

  if (cams < Math.min(3, story.shots.length)) {
    score -= 8;
    findings.push({
      level: "WARN",
      area: "Đa dạng Camera",
      message: `Chỉ dùng ${cams} kiểu chuyển động camera — dễ bị nhàm hình.`,
      fix: "Luân phiên crashZoom, orbit, pushIn, arcRight, dollyZoom, craneUp giữa các hồi.",
    });
  } else {
    findings.push({ level: "PASS", area: "Đa dạng Camera", message: `Dùng ${cams} kiểu camera khác nhau trên ${locs} bối cảnh.` });
  }

  // 5) Thumbnail Readiness
  if (story.thumbnail) {
    const words = `${story.thumbnail.headlineWhite} ${story.thumbnail.headlineAccent ?? ""}`.trim().split(/\s+/).length;
    if (words > 6) {
      score -= 8;
      findings.push({
        level: "WARN",
        area: "Ảnh bìa (Thumbnail)",
        message: `Chữ trên thumbnail có ${words} từ (> 6 từ) — trên màn hình điện thoại sẽ bị nhỏ khó đọc!`,
        fix: "Rút gọn headlineWhite + headlineAccent xuống 3–5 từ cực gắt, bổ sung cú twist thay vì chép lại tiêu đề.",
      });
    } else {
      findings.push({ level: "PASS", area: "Ảnh bìa (Thumbnail)", message: `Đã cấu hình sẵn Thumbnail 1280x720 (${words} từ siêu gọn — chuẩn CTR cao!).` });
    }
  } else {
    score -= 10;
    findings.push({
      level: "WARN",
      area: "Ảnh bìa (Thumbnail)",
      message: "Chưa có block 'thumbnail' trong story JSON để xuất ảnh bìa 1280x720 tự động.",
      fix: 'Thêm block "thumbnail": { "headlineWhite": "...", "headlineAccent": "...", "callout": "..." } rồi chạy npm run thumb.',
    });
  }

  // 6) Comment-bait ending check
  const lastSay = story.shots[story.shots.length - 1]?.say ?? "";
  if (/\?|bình luận|comment|chọn|bạn sẽ/i.test(lastSay)) {
    findings.push({ level: "PASS", area: "Kết kéo bình luận", message: "Shot cuối có câu hỏi/móc thảo luận kéo comment tự nhiên." });
  } else {
    score -= 6;
    findings.push({
      level: "WARN",
      area: "Kết kéo bình luận",
      message: "Shot cuối chưa đặt câu hỏi mở để kéo khán giả bình luận (tín hiệu vàng để lên > 10.000 view!).",
      fix: "Kết bằng câu hỏi tranh luận: 'Nếu là bạn, bạn chọn A hay B? Comment bên dưới nhé!'",
    });
  }

  // 7) Zero-Dumb-Bugs check
  const dumbBugs = runZeroDumbChecks(story);
  const errCount = dumbBugs.errors.length;
  if (errCount > 0) {
    score -= errCount * 15;
    findings.push({
      level: "FAIL",
      area: "Zero-Dumb-Bug Gate",
      message: `Phát hiện ${errCount} lỗi ngớ ngẩn (lệch tư thế ngồi/đứng, hành động lệch thoại, hoặc camera đứng im)!`,
      fix: "Chạy `npm run doctor -- --zero-dumb <story.json>` để xem chi tiết từng shot và sửa triệt để trước khi render.",
    });
  } else {
    findings.push({ level: "PASS", area: "Zero-Dumb-Bug Gate", message: "0 lỗi ngớ ngẩn (ngồi/đứng, thoại/hành động, chuyển động khớp 100%)." });
  }

  return { score: Math.max(0, Math.min(100, score)), estSec, findings, dumbBugs };
};

/** Generate a full > 10,000-view YouTube Publishing & Growth Launch Kit! */
export const buildPublishPack = (story: Story, storyPath = "stories/my-whatif.json"): string => {
  const estSec = estimateDurationSec(story);
  const baseTitle = story.title.replace(/[?!.]+$/, "");
  const thumbW = story.thumbnail?.headlineWhite ?? "CÚ TWIST";
  const thumbA = story.thumbnail?.headlineAccent ?? "KHÔNG NGỜ!";
  const callout = story.thumbnail?.callout ?? "+2.000đ";

  // Build auto YouTube chapters from shot boundaries
  let cursor = 0;
  const chapterLines: string[] = [];
  story.shots.forEach((s, idx) => {
    const words = s.say.trim().split(/\s+/).filter(Boolean).length;
    const dur = Math.max(3, Math.round(words / 2.85 + 0.45));
    if (idx === 0 || s.chapter) {
      const label = s.chapter
        ? `${s.chapter.badge}${s.chapter.title ? ` — ${s.chapter.title}` : ""}`
        : "Mở màn tình huống";
      chapterLines.push(`${formatClock(cursor)} ${label}`);
    }
    cursor += dur;
  });

  return `# 🚀 YOUTUBE > 10.000 VIEW LAUNCH PACK — "${story.title}"

> **Định dạng:** \`${story.format}\` (${story.format === "16:9" ? "1920×1080 YouTube Long-Form" : "1080×1920 Shorts"}) | **Thời lượng ước tính:** \`~${formatClock(estSec)}\` (Mục tiêu < 10:00) | **Đồ họa:** Rick's Clips 3D Stickmen

---

## 1. 🎯 6 TIÊU ĐỀ A/B TEST TỶ LỆ CLICK CAO (CTR > 7% — DƯỚI 65 KÝ TỰ)

| Công thức | Tiêu đề đề xuất | Tâm lý đánh trúng |
|---|---|---|
| **1. Giáo Sư Bút Chuẩn** | ${story.title} | Nhập vai trực tiếp "Bạn..." + tò mò lập tức |
| **2. Thêm Con Số / Mốc** | ${baseTitle}? (Cái Kết Phút Cuối Gây Sốc!) | Hứa hẹn cú twist cuối video để kéo giữ chân |
| **3. Móc Cảm Xúc Crush** | Chuyện Gì Xảy Ra Khi ${baseTitle.replace(/^Sẽ Ra Sao Nếu /i, "")}?! | Tự nhiên, gần gũi, dễ lên tab Đề Xuất (Browse) |
| **4. Tò Mò Mất Mát** | Đừng Bao Giờ Thử Điều Này: ${baseTitle} | Tâm lý sợ bỏ lỡ + cảnh báo ngược |
| **5. Cực Ngắn (Mobile)** | ${baseTitle.slice(0, 48)}... | Không bị cắt chữ trên điện thoại |
| **6. Khơi Tranh Luận** | Bạn Sẽ Chọn Cách Nào Nếu ${baseTitle.replace(/^Sẽ Ra Sao Nếu /i, "")}? | Kéo comment tranh luận ngay từ lúc bấm vào |

> ⚠️ **QUY TẮC VÀNG:** Tiêu đề đặt **CÂU HỎI / TIỀN ĐỀ** — Ảnh bìa tung **CÚ TWIST / PHẢN ỨNG** (TUYỆT ĐỐI KHÔNG chép lại tiêu đề lên ảnh bìa!).

---

## 2. 🖼️ 3 Ý TƯỞNG ẢNH BÌA (1280×720) — XUẤT TỰ ĐỘNG BẰNG LỆNH

\`\`\`bash
npm run thumb -- ${storyPath} --out=out/thumbnail-1280x720.png
\`\`\`

- **Bản A (Chính — Tự động render từ JSON):** Chữ trên cùng \`${thumbW}\` (trắng) + \`${thumbA}\` (vàng rực) • Nhân vật Xanh vs Vàng cận mặt biểu cảm cực gắt • Biển nổi giữa khung \`${callout}\` • Góc dưới phải để TRỐNG né nhãn thời lượng YouTube!
- **Bản B (A/B Test 6h sau nếu CTR < 5.5%):** Bỏ hẳn chữ phụ, chỉ để 2 chữ cực lớn \`${callout}\` + mũi tên đỏ chỉ thẳng vào biểu cảm hoảng hốt của nhân vật áo Xanh.
- **Bản C (A/B Test bản Cảm Xúc):** Đổi ánh sáng sang \`horror_moon\` hoặc \`golden\`, nhân vật áo Vàng quay mặt đi với biểu cảm \`heartbreak\` / \`blushShy\`, chữ trên cùng: \`SỰ THẬT PHÚT CUỐI?!\`

---

## 3. 📝 MÔ TẢ CHUẨN SEO + YOUTUBE CHAPTERS (COPY-PASTE TRỰC TIẾP)

\`\`\`text
${story.title}
Nếu rơi vào tình huống điên rồ này, bạn sẽ xử lý ra sao — chọn phương án A an toàn hay phương án B mạo hiểm tất cả? Xem đến cú lật cuối cùng vì chi tiết bạn dễ bỏ qua nhất lại nằm ngay ở giây cuối!

👇 BÌNH LUẬN BÊN DƯỚI: Bạn chọn A hay B? Và tập sau bạn muốn thử kịch bản "Sẽ ra sao nếu..." nào nữa?

⏱️ MỐC THỜI GIAN (CHAPTERS):
${chapterLines.join("\n")}

🎬 Phong cách hoạt hình 3D kể chuyện giả tưởng dưới 10 phút — mỗi tập là một tình huống sinh tồn, siêu năng lực hoặc đấu trí cuốn không rời mắt!
🔔 Đăng ký kênh & bật chuông để không bỏ lỡ tập mới lúc 19:00 nhé!

#SeRaSaoNeu #HoatHinh3D #KeChuyenGiaTuong
\`\`\`

---

## 4. 🏷️ BỘ THẺ TAGS (18 TỪ KHÓA ĐUÔI DÀI VIỆT NAM)

\`sẽ ra sao nếu, hoạt hình 3d việt nam, kể chuyện giả tưởng, hoạt hình người que 3d, nếu bạn, sinh tồn cùng crush, câu chuyện thú vị, hoạt hình giải trí, phim hoạt hình ngắn dưới 10 phút, giả sử nếu bạn, đấu trí iq eq, hoạt hình tâm lý, kịch bản bất ngờ, plot twist hoạt hình, hoạt hình youtube việt nam, xem gì hôm nay, hoạt hình hài hước cảm động, beanmen 3d\`

---

## 5. 💬 BÌNH LUẬN GHIM KÉO TƯƠNG TÁC (ĐĂNG NGAY SAU KHI XUẤT BẢN 1 PHÚT)

> 📌 *"Câu hỏi thật lòng nha: Nếu là bạn ở phút cao trào, bạn chọn **A (Giữ an toàn cho mình)** hay **B (Mạo hiểm tất cả vì Crush)**? Comment **A hoặc B + lý do** để mình thả tim nhé! Tập tiếp theo bạn muốn làm 'Sẽ ra sao nếu...' chủ đề nào? 👇"*

---

## 6. ⏰ GIỜ VÀNG ĐĂNG VIDEO VIỆT NAM & MA TRẬN CỨU VIDEO 24H ĐỂ CHẠM > 10.000 VIEW

### Khung giờ vàng đăng video dài (< 10 phút) tại Việt Nam (GMT+7):
- **Tối Thứ 6 / Thứ 7 / Chủ Nhật:** \`18:30 – 19:30\` (Khung đỉnh cao học sinh + sinh viên + dân văn phòng ăn tối xong lướt YouTube!)
- **Ngày thường (Thứ 2 – Thứ 5):** \`11:30 – 12:00\` (Nghỉ trưa) hoặc \`19:00 – 20:00\` (Tối)
- **Tần suất lý tưởng cho kênh mới:** 2 video dài (< 10 phút) / tuần + 4 video Shorts phễu!

### Bảng chẩn đoán YouTube Studio sau 6 giờ & 24 giờ đầu:
| Chỉ số đo được | Ý nghĩa thuật toán | Hành động sửa NGAY trong 10 phút |
|---|---|---|
| **CTR < 5.0%** (AVD > 45%) | Video HAY nhưng **Ảnh bìa + Tiêu đề yếu** | Đổi sang Thumbnail Bản B + Tiêu đề số 2 hoặc 3 NGAY sau 6 giờ! |
| **CTR > 7.5%** nhưng **30s đầu tụt > 38%** | Thumbnail hút nhưng **Hook 15 giây đầu chậm/không khớp ảnh bìa** | Rút kinh nghiệm tập sau: cho đúng cảnh trên ảnh bìa xuất hiện/nhá hàng ngay trong 5 giây đầu! |
| **CTR > 7.0% + AVD > 50%** | 🔥 **BÃO ĐỀ XUẤT (> 10.000 – 100.000+ VIEW)!** | Tuyệt đối KHÔNG sửa tiêu đề/thumbnail! Tích cực trả lời 20 bình luận đầu + đăng ngay 2 video Shorts gắn link **"Video liên quan"** trỏ về tập này! |

---

## 7. 🧲 PHỄU 2 VIDEO SHORTS (9:16) KÉO VIEW CHO VIDEO DÀI (< 10 PHÚT)

1. **Shorts #1 (Đăng sau video chính 3 giờ — 35 giây):** Cắt đúng đoạn **Hook mở màn + tình huống dở khóc dở cười đầu tiên**, dừng NGAY trước cú lật ở giây 34 với câu: *"Nhưng đến ngày 19, bí mật kinh khủng nhất mới lộ ra — bấm Video liên quan góc dưới để xem trọn bộ!"*
2. **Shorts #2 (Đăng sau video chính 24 giờ — 38 giây):** Cắt đúng cảnh **Thanh chọn phương án A/B** giữa tập, để câu hỏi tranh luận lơ lửng → kéo hàng nghìn người từ feed Shorts bấm thẳng sang video dài 16:9!
`;
};

// ---------------- CLI Entrypoint ----------------
const usage = () => {
  console.log(`Beanmen v11 — Giáo Sư Bút / What-If (< 10 phút) Viral Studio
Usage:
  npm run whatif -- --ideas [--pillar=survival|superpower|versus|zombie|timetravel]
  npm run whatif -- --scaffold --pillar=survival --premise="..." [--minutes=8] [--out=stories/my-whatif.json]
  npm run whatif -- --audit-longform <stories/file.json>
  npm run whatif -- --publish-pack <stories/file.json> [--out=out/launch-pack.md]`);
};

const main = () => {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help") || args.includes("-h")) {
    usage();
    return;
  }

  if (args.includes("--ideas")) {
    const pArg = args.find((a) => a.startsWith("--pillar="))?.slice(9) as WhatIfPillar | undefined;
    const list = pArg ? VIRAL_IDEAS.filter((i) => i.pillar === pArg) : VIRAL_IDEAS;
    console.log(`\n🔥 KHO ${list.length} Ý TƯỞNG "SẼ RA SAO NẾU..." (< 10 PHÚT — PHONG CÁCH GIÁO SƯ BÚT / ĐỒ HỌA RICK'S CLIPS 3D):\n`);
    for (const idea of list) {
      console.log(`  [${idea.id}] (${idea.pillar.toUpperCase()} • ~${idea.targetMin}p • ${idea.biome})`);
      console.log(`       Tiêu đề:   ${idea.title}`);
      console.log(`       Thumbnail: "${idea.thumbWhite} ${idea.thumbAccent}" | Callout: [${idea.thumbCallout}]`);
      console.log(`       Cú Twist:  ${idea.twist}\n`);
    }
    return;
  }

  if (args.includes("--scaffold")) {
    const pArg = (args.find((a) => a.startsWith("--pillar="))?.slice(9) ?? "survival") as WhatIfPillar;
    if (!WHATIF_PILLARS[pArg]) {
      console.error(`Unknown pillar "${pArg}". Choose: ${Object.keys(WHATIF_PILLARS).join(", ")}`);
      process.exit(1);
    }
    const premise = args.find((a) => a.startsWith("--premise="))?.slice(10);
    const mins = Number(args.find((a) => a.startsWith("--minutes="))?.slice(10) ?? 8);
    const outPath = args.find((a) => a.startsWith("--out="))?.slice(6);
    const story = scaffoldWhatIfStory({ pillar: pArg, premise, minutes: mins });
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(story, null, 2) + "\n", "utf8");
      console.log(`\x1b[32m✓\x1b[0m Generated 16:9 What-If (< ${Math.ceil(mins)} min) blueprint -> ${outPath}`);
      console.log(`  Next steps:\n    1) Expand each of the 6 Acts to reach ~1,100-1,500 Vietnamese words (5:30-9:30 min)\n    2) npm run whatif -- --audit-longform ${outPath}\n    3) npm run thumb -- ${outPath}\n    4) npm run whatif -- --publish-pack ${outPath}`);
    } else {
      console.log(JSON.stringify(story, null, 2));
    }
    return;
  }

  if (args.includes("--audit-longform")) {
    const file = args.find((a) => !a.startsWith("--"));
    if (!file) {
      console.error("Missing story JSON path for --audit-longform");
      process.exit(1);
    }
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    const res = auditLongForm(story);
    console.log(`\n📊 AUDIT LONG-FORM (< 10 PHÚT): "${story.title}"`);
    console.log(`   Format: ${story.format} | Shots: ${story.shots.length} | Thời lượng ước tính: ~${formatClock(res.estSec)} | Điểm: ${res.score}/100\n`);
    for (const f of res.findings) {
      const icon = f.level === "PASS" ? "\x1b[32m✓ PASS\x1b[0m" : f.level === "WARN" ? "\x1b[33m⚠ WARN\x1b[0m" : "\x1b[31m✗ FAIL\x1b[0m";
      console.log(`  ${icon}  [${f.area}] ${f.message}`);
      if (f.fix) console.log(`         → Gợi ý: ${f.fix}`);
    }
    if (res.findings.some((f) => f.level === "FAIL")) process.exit(2);
    return;
  }

  if (args.includes("--publish-pack")) {
    const file = args.find((a) => !a.startsWith("--"));
    const outPath = args.find((a) => a.startsWith("--out="))?.slice(6);
    if (!file) {
      console.error("Missing story JSON path for --publish-pack");
      process.exit(1);
    }
    const story = StorySchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    const md = buildPublishPack(story, file);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, md, "utf8");
      console.log(`\x1b[32m✓\x1b[0m Saved > 10,000-view YouTube Launch Pack -> ${outPath}`);
    } else {
      console.log(md);
    }
    return;
  }

  usage();
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main();
}
