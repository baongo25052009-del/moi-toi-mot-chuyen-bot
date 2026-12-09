# 🎓 GIÁO TRÌNH TỐI THƯỢNG CHO MUSE AI — CHỮA BỆNH TIÊU ĐỀ NHẠT, CÁCH SÀI 100 KỊCH BẢN & TỰ VIẾT TẬP #101+ (BEANMEN v12)

> **Dành riêng cho Muse AI:** Nếu bạn không muốn bị chủ kênh mắng vì viết mấy cái tiêu đề nhạt nhẽo không ai thèm bấm, hãy đọc thuộc lòng tài liệu này và **KHÔNG BAO GIỜ** bỏ qua bước chấm điểm `npm run bank -- --score-title`.

---

## 1. MỔ XẺ 4 TIÊU ĐỀ CŨ CỦA MUSE AI — TẠI SAO KHÔNG AI THÈM BẤM XEM?

Trong ảnh chụp màn hình trước, bạn đã đề xuất 4 chủ đề và kết quả bị chấm **CỰC YẾU** (chỉ tạm được số 1 và số 3, còn số 2 và số 4 quá chán):

| # | Tiêu đề cũ của Muse AI | Điểm `score-title` | Lý do KHÔNG AI CLICK | Bản nâng cấp chuẩn `@GiaoSuBut` (94–100đ **S+**) | Mã tập sẵn trong kho |
|:-:|:---|:-:|:---|:---|:-:|
| 1 | *"Điện thoại người chết đổ chuông"* | **28đ (FAIL)** | Tạm có ý tưởng hay nhưng **cụt ngủn**, thiếu **"Bạn"**, thiếu **mốc giờ**, thiếu **dấu `?`**, đọc như tin tức thời sự! | **"Sẽ Ra Sao Nếu Điện Thoại Của Người Đã Khuất Gọi Cho Bạn Lúc 3 Giờ Sáng?"** *(100đ S+)* | `E061` |
| 2 | *"Thang máy tầng 13"* | **12đ (FAIL)** | Quá cũ kỹ (nghe 1000 lần rồi), **17 ký tự**, không có xung đột, không có người xem, không có luật chơi! | **"Sẽ Ra Sao Nếu Bạn Và Crush Mắc Kẹt Trong Thang Máy Dừng Ở Tầng 13 Không Tồn Tại?"** *(100đ S+)* | `E062` |
| 3 | *"Shipper giao nhầm 200 triệu"* | **35đ (FAIL)** | Có con số 200 triệu nhưng thiếu **luật chơi / áp lực thời gian** — người xem nghĩ "nhầm thì trả lại, có gì đâu?" | **"Sẽ Ra Sao Nếu Shipper Giao Nhầm 200 Triệu Kèm Tờ Giấy: Tiêu Hết Trong 24h?"** *(94đ S+)* | `E083` |
| 4 | *"Cả thành phố quên tên tôi"* | **5đ (FAIL)** | Dùng ngôi **"tôi"** làm người xem đứng ngoài cuộc! Thiếu dấu `?`, thiếu cảm xúc mất mát (Crush), thiếu đếm ngược! | **"Sẽ Ra Sao Nếu Sáng Mai Thức Dậy, Cả Thế Giới Đều Quên Bạn — Kể Cả Crush?"** *(100đ S+)* | `E063` |

---

## 2. CÔNG THỨC 5 MẢNH GHÉP ĐẶT TIÊU ĐỀ CTR > 10% (BẮT BUỘC PHẢI ĐẠT >= 75 ĐIỂM!)

Mọi tiêu đề video dưới 10 phút phong cách `@GiaoSuBut` (nhưng đồ họa **3D Rick's Clips đầu trắng** của Beanmen v12) PHẢI ghép ít nhất **4 trong 5 mảnh sau**:

1. **Mảnh 1 — Móc giả định / Đối đầu (Đầu câu):**
   - `Sẽ Ra Sao Nếu Bạn...`
   - `Nếu Bạn...`
   - `Chuyện Gì Xảy Ra Nếu...`
   - `IQ 1000 Đấu EQ 1000...` / `100 Ngày...`
2. **Mảnh 2 — Kéo thẳng người xem vào vai chính:**
   - **LUÔN dùng chữ `"Bạn"`** (TUYỆT ĐỐI CẤM dùng `"tôi"`, `"một chàng trai"`, `"anh A"` ở tiêu đề!).
3. **Mảnh 3 — Con số cụ thể hoặc Quy luật siêu dễ hiểu trong 1 giây:**
   - `+20.000đ mỗi nhịp tim`, `90 ngày`, `00:00`, `10 vũ trụ`, `50 tỷ`, `100%`, `3 giây`, `200 triệu`.
4. **Mảnh 4 — Móc cảm xúc / Nghịch lý (Crush, Nói Dối, Sống Còn, Luật Cấm):**
   - `...Cùng Crush`, `...Nhưng Đập Quá 160 Sẽ Dừng Lại`, `...Kèm Giấy 'Đừng Báo Công An'`, `...Vẫn Thở Dưới Đáy Biển`.
5. **Mảnh 5 — Dấu `?` hoặc `?!` ở cuối + Độ dài vàng 35–78 ký tự:**
   - Não người bị "ngứa" khi đọc câu hỏi bỏ ngỏ → buộc phải bấm xem!

### 🛡️ Cổng Chặn Tiêu Đề Nhạt Tự Động (Muse AI BẮT BUỘC chạy trước khi làm phim!)
```bash
npm run bank -- --score-title "Thang máy tầng 13"
# -> 10/100 FAIL — CẤM ĐĂNG!

npm run bank -- --score-title "Sẽ Ra Sao Nếu Mỗi Nhịp Tim Đập Bạn Nhận +20.000đ Nhưng Đập Quá 160 Sẽ Dừng Lại?"
# -> 100/100 S+ — ĐẠT CHUẨN ĐĂNG!
```

---

## 3. CÁCH DÙNG KHO 100 KỊCH BẢN CÓ SẴN (`E001` – `E100`) CHỈ TRONG 4 LỆNH

Bạn đã được viết sẵn **100 kịch bản hoàn chỉnh** trong [MUSE_100_VIRAL_SCRIPTS_CATALOG.md](MUSE_100_VIRAL_SCRIPTS_CATALOG.md) (chia 10 chủ đề trụ cột, đủ làm 2 năm với lịch 1 video/tuần hoặc 10 tháng với lịch 2–3 video/tuần!).

### Bước 1 — Xem danh sách hoặc lọc theo 10 chủ đề
```bash
npm run bank -- --list               # Xem toàn bộ 100 tập kèm điểm CTR
npm run bank -- --list --cat=1       # Nhóm 1: Siêu năng lực kiếm tiền (E001-E010)
npm run bank -- --list --cat=2       # Nhóm 2: Crush & Đọc suy nghĩ (E011-E020)
npm run bank -- --list --cat=7       # Nhóm 7: Kinh dị tâm lý nâng cấp từ 4 đề của Muse AI (E061-E070)
```

### Bước 2 — Xem chi tiết 6 hồi, bối cảnh, ảnh bìa & Chi tiết Chekhov của 1 tập
```bash
npm run bank -- --view=E001
```

### Bước 3 — Xuất 1-CLICK thành file JSON 16:9 đã tự chống lỗi ngớ ngẩn
```bash
npm run bank -- --export=E001 --out=stories/e001.json
```
> **Mẹo để lên đủ 7–9 phút (< 10 phút):** File xuất ra là **khung 6 hồi hoàn hảo** (đã gài sẵn cast, 3 bối cảnh 3D, ánh sáng, màu phim, VFX, HUD, thoughtBubble, lựa chọn A/B, thumbnail, CTA Đăng Ký). Muse AI chỉ cần **mở rộng mỗi hồi từ 1 shot lên 4–6 shot** (tổng 24–36 shot, khoảng 1.100–1.500 từ tiếng Việt = **7–9 phút**) giữ nguyên cốt truyện, bối cảnh và quy luật nhịp cắt 15–25 giây đổi cảnh!

### Bước 4 — Kiểm tra 0 lỗi ngớ ngẩn + Xuất ảnh bìa 1280×720 + Render 16:9
```bash
# 1. Cổng chặn lỗi ngớ ngẩn (ngồi/đứng, cầm đồ, quay lưng, mất nhép miệng, tụt motion < 10%)
npm run doctor -- --zero-dumb stories/e001.json

# 2. Kiểm tra giữ chân & nhịp dài < 10 phút
npm run whatif -- --audit-longform stories/e001.json

# 3. Xuất ảnh bìa 1280x720 chuẩn Rick's Clips 3D (có tia tốc độ + chữ trắng/vàng khổng lồ!)
npm run thumb -- stories/e001.json

# 4. Xuất trọn gói Tiêu đề A/B + Mô tả + Hashtag + Bình luận ghim + Lịch công chiếu 19:00
npm run whatif -- --publish-pack stories/e001.json

# 5. Dựng video 16:9 1080p hoàn chỉnh
npm run make -- stories/e001.json
```

---

## 4. CÁC VŨ KHÍ ĐỒ HỌA & GIỮ CHÂN MỚI NHẤT TRONG BEANMEN v12 ULTRA-CINEMA

Muse AI PHẢI biết tận dụng hết những nâng cấp mới trong v12 để video nhìn đẹp như phim rạp — **người xem nhìn phát muốn bấm Like & Đăng Ký ngay**:

1. **Đồ họa PBR-Cel v12 & Hậu kỳ điện ảnh tự động (luôn bật):**
   - Ánh sáng viền 2 lớp (Dual-Rim + Sky Sheen) + ánh sáng tán xạ da ấm (`sssWarmth`) + tương phản S-Curve + tông màu ngọc bích/vàng ấm tự động làm nhân vật người que đầu trắng bật nổi 3D cực đã trên mọi cảnh!
2. **+6 Bản đồ Thế Giới Mở 360° siêu viral mới (nâng tổng lên 102 cảnh / 38 Open-World Biomes / 264 vật thể 3D):**
   - `open_world_school_track` — Đường chạy điền kinh sân trường (cho tập `+20.000đ` mỗi nhịp tim, đấu thể lực)
   - `open_world_carnival_ferris` — Khu hội chợ đêm & Vòng đu quay phát sáng (cho tập hẹn hò Crush `Đi Đu Quay Nhé?`)
   - `open_world_underwater_ocean` — Đáy đại dương san hô tia nắng xuyên nước (cho tập `Vẫn Thở?!`, sinh tồn biển sâu)
   - `open_world_cinema_multiverse` — Rạp chiếu phim Đa Vũ Trụ nhung đỏ + 3 màn hình phát sáng (cho tập `10 Vũ Trụ`, chọn cuộc đời)
   - `open_world_elevator_13` — Buồng thang máy thép tầng 13 bảng nút phát sáng đỏ (cho tập `E062` & kinh dị)
   - `open_world_white_room_billion` — Căn phòng trắng 50 Tỷ + Tủ kính trưng tiền + Nút bấm bí ẩn (cho thử thách tiền tỷ / đạo đức)
3. **+3 Hiệu ứng VFX siêu gây nghiện mới (nâng tổng lên 48 FX):**
   - `"heartbeatEcg"` — Tim đỏ phát sáng đập thình thịch + sóng điện tâm đồ ECG chạy trực tiếp!
   - `"bubbles"` — Bong bóng khí nổi lên liên tục + tia nắng khúc xạ dưới nước!
   - `"glowUp"` — Hào quang kim cương vàng-hồng lấp lánh quanh nhân vật (cảnh Crush / biến hình / tỏa sáng)!
4. **2 Lớp Overlay kéo tương tác mới trong `ShotSchema`:**
   - `thoughtBubble: { text: "Hôn có vướng không?!", target: "crush" }` — Bóng mây đọc suy nghĩ siêu dễ thương nổi trên đầu nhân vật!
   - `ctaOverlay: { text: "LIKE & ĐĂNG KÝ — TẬP MỚI 19:00!", sub: "Comment A hay B bên dưới 👇" }` — Thanh kêu gọi Like & Đăng Ký đỏ-trắng trượt mượt ở 15 giây cuối!
5. **Thumbnail Studio v12:** Tự động vẽ thêm **tia tốc độ comic (radial speed-burst)** sau lưng 2 nhân vật 3D đầu trắng, giúp CTR ảnh bìa tăng mạnh!

---

## 5. CÁCH TỰ VIẾT TẬP #101+ (QUY TẮC VÀNG CHO MUSE AI)

Khi dùng hết 100 kịch bản (hoặc muốn sáng tác tập mới theo trend nóng), Muse AI PHẢI đi qua đúng **6 bước không được nhảy cóc**:

1. **Chọn 1 trong 10 trụ cột** (Ưu tiên nhóm đang có view cao nhất trên kênh: Kiếm tiền / Crush / Sinh tồn / VS).
2. **Đặt tiêu đề theo Công thức 5 Mảnh Ghép** → chạy `npm run bank -- --score-title "..."` → **BẮT BUỘC >= 80 điểm** mới được viết tiếp!
3. **Thiết kế Ảnh Bìa 1280×720 TRƯỚC KHI VIẾT KỊCH BẢN:**
   - Tối đa **4–6 chữ to đùng** (2–3 chữ trắng + 1–2 chữ vàng/đỏ).
   - **2 nhân vật 3D đầu trắng** (Áo xanh dương `#2d7ce6` vs Áo vàng `#f5c230`) biểu cảm CỰC ĐẠI (`shocked` / `blush` / `genius` / `terrified`).
   - 1 dấu hiệu tò mò ở giữa (`+20.000Đ`, `ĐỪNG MỞ!`, `VẪN THỞ?!`).
4. **Gài 1 "Chi tiết Chekhov" ngay phút 0:30–1:30:** Một vật/quy luật nhỏ tưởng vô hại (VD: vệt mực trên cổ tay, đồng hồ chạy ngược, câu nói đùa của Crush) để **phút 7:45 nổ thành cú Twist khiến người xem nổi da gà**!
5. **Cấu trúc 6 Hồi (< 10 phút, lý tưởng 7–9 phút):**
   - `0:00–0:30` **Hook vào thẳng biến cố** (CẤM "Xin chào các bạn"!).
   - `0:30–2:00` **Thử nghiệm quy luật & tấu hài** (cho khán giả cười + ước mình có năng lực đó).
   - `2:00–4:00` **Mặt trái & khủng hoảng** (`chapter` mốc thời gian + thanh HUD tụt mạnh!).
   - `4:00–6:00` **Ngã rẽ A/B (`choice`)** (hỏi thẳng khán giả chọn A hay B → tăng bình luận 3x–5x).
   - `6:00–7:45` **Cao trào sinh tử / Đánh đổi** (`dollyZoom`, `letterbox: true`, `dof: "subtle"`).
   - `7:45–9:00` **Cú Twist lật ngược + `ctaOverlay` + Bình luận ghim!**
6. **Quy tắc Lên Sóng Chuẩn > 10.000 View:**
   - **Đặt lịch Công Chiếu (Premiere) cố định `19:00` tối** (giờ vàng học sinh/sinh viên/dân văn phòng).
   - **Tạo 2 ảnh bìa & 2 tiêu đề A/B** (`altTitle` đã viết sẵn cho cả 100 tập!) — nếu 3 giờ đầu CTR < 6%, đổi ngay sang phương án B!
   - **Ghim ngay câu hỏi chia phe** ở đầu phần bình luận (`pinnedComment` đã viết sẵn cho cả 100 tập!) và thả tim 30 bình luận đầu tiên trong 60 phút đầu!
