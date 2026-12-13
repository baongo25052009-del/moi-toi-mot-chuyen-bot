# 🧠 HỒ SƠ KÝ ỨC & BÀN GIAO TOÀN BỘ DỰ ÁN — `moi-toi-mot-chuyen-bot` (Beanmen v16)

> **Dành cho AI Agent ở cuộc trò chuyện / Project mới:** File này tổng hợp toàn bộ yêu cầu của chủ kênh, lịch sử nâng cấp mã nguồn từ v14 → v16, dữ liệu thật của kênh YouTube, kiến trúc Bot 0 đồng trên GitHub Actions, các lỗi đã sửa xong và những việc cần lưu ý tiếp theo. **Không chứa bất kỳ mật khẩu hay token bí mật nào.**

---

## 1. CHỦ KÊNH, PHONG CÁCH LÀM VIỆC & LUẬT CỨNG

- **Kênh YouTube:** **Mỗi Tối Một Chuyện** (`@moitoimotchuyenofficial` | Channel ID: `UCqePLCNoXRa7a0Jd8FThcwA` | Quốc gia: `VN` | > 24.000 lượt xem).
- **Kho GitHub Bot:** `ngongogiabao11-commits/moi-toi-mot-chuyen-bot` (Private).
- **Cách giao tiếp bắt buộc với chủ kênh:**
  - **Trả lời ngắn gọn, dễ hiểu**, không viết tường chữ hay nhồi thuật ngữ kỹ thuật.
  - **Ưu tiên tự làm tối đa** thay vì bắt chủ kênh thao tác rườm rà.
  - **Trung thực 100%:** Chỉ báo hoàn thành phần đã thực sự chạy và kiểm tra; nếu thiếu đạo cụ/động tác hoặc vướng lỗi thì báo rõ, không che giấu.
- **Luật sáng tạo & chất lượng video (tuyệt đối không vi phạm):**
  1. **Cấm làm lặp lại chủ đề Crush / Tình yêu / Hẹn hò, và cấm lặp kinh dị tối om liên tiếp.** Xoay vòng 7 thể loại đa dạng: **`rule_bent` ("Thế Giới Lệch Một Luật" — series chủ lực) → `history_weird` → `whatif` → `clever_trick` → `science_mystery` → `scifi` → `horror`**.
  2. **Không lặp lại các chủ đề đã làm / đã lấy ví dụ:** *mất trọng lực 24h*, *kim loại biến mất 24h*, *2.000đ mỗi lời nói dối*, *thí nghiệm 100 tỷ*, *thời gian sống còn lại*, *IQ vô cực*, *giàu như Elon Musk*, *IQ 1000 vs EQ 1000*, *tầng 13 lúc 3 giờ sáng (`U7xPranEsUE`)*, *mỗi nhịp tim +20.000đ (`wEBwtzSe_qw`)*, *mật mã thí nghiệm phòng 44 (`dJbE_1K8Sac` — đã loại bỏ theo yêu cầu chủ kênh)*, *Olympic 1904*, *đà điểu*, *pachinko*.
  3. **Ngôn ngữ hình ảnh mới (v17 — "Thế Giới Lệch Một Luật"):**
     - **Nhân vật 3D mô hình thủ công (`src/location3d/Character3D.tsx`, `characterStyle: "figurine3d"` mặc định):** khối 3D đất sét/vinyl nhám mịn, tóc/áo/kính/giày điêu khắc 3D + mặt 2D biểu cảm cong ôm đầu siêu nét trên màn hình điện thoại (không còn stickman phẳng 2D!), có archetype sinh vật nhỏ riêng (`species: "creature"`).
     - **Bộ 3 nhân vật cố định:** **Tít** (tò mò hay thử mẹo, hoodie cam đất `#e8943a`, tóc spiky), **Mây** (thực tế hơi cầu toàn, áo len xanh cổ vịt `#2f6f73`, tóc bob + kính tròn đồng), **Nút** (sinh vật nhỏ mập mạp xanh cốm `#c9dab4`, bụng san hô `#eb8066`, chuông đồng cổ).
     - **Biến đổi vật lý thực khi lệch luật (`src/location3d/RulePhysics.tsx`, `shot.worldRule`):** vòng la bàn đồng–san hô (Rule-Seam) + đồ vật rời trượt/lật/bay **trước**, nhân vật mất thăng bằng & bám điểm tựa **sau**.
     - **Ánh sáng chủ đạo:** `diorama_warm` (nắng kem ấm + bóng xanh đá trầm + viền sáng đồng).
     - `cleanMode: true`: **KHÔNG đốt phụ đề vào video**, luôn tải phụ đề rời Tiếng Việt (`.srt`) qua `captions.insert`.
  4. **Hành động khớp 1:1 & chống lỗi CI:**
     - `src/location3d/stage.ts` đã thêm kiểm tra `clearEye` trên mọi đường bay camera giữa các setup và giữa các shot (`flightClean`), loại bỏ triệt để lỗi camera bay xuyên cây thông/tường từng khiến `picture.sharp` FAIL 3 ngày liên tiếp (`48677224426`, `48905306822`, `49037534819`).
     - Chặn toàn bộ transition gây mờ (`dissolve`, `zoom`, `flash`, `wipePass`, `iris`, `whip` → `cut`).
     - `Character3D` bỏ bước bake SVG billboard mỗi frame → render **native HD `720×1280`** nhanh hơn ~2.2× (`~1.65s/frame` trên 2-vCPU, ~35–45 phút/Short 45s trên CI).
  5. **Bảo toàn dữ liệu cũ:** Không tự ý xóa video `public` trên YouTube (`--cancel-scheduled=<id>` có khóa an toàn chỉ xóa video `private`).
  6. **Chi phí bắt buộc: 0 đồng ($0/tháng):** GitHub Actions + Gemini/Groq Free + `edge-tts` + YouTube Data API v3.

---

## 2. KIẾN TRÚC MÃ NGUỒN BEANMEN v17 + BOT 0-VND CI

- **`src/location3d/Character3D.tsx`**: nhân vật 3D thủ công (người + sinh vật `creature`), IK 2 xương 3D, mặt 2D CanvasTexture cached, đổ bóng 3D thật.
- **`src/location3d/RulePhysics.tsx`**: vật lý lệch luật `gravity_tilt | gravity_up | zero_friction | time_freeze | bounce_world | heavy_light | magnet_pull` + hiệu ứng nhận diện vòng đồng–san hô `RuleSeamFX`.
- **`src/location3d/shade.ts` & `lights.ts` & `ink.ts`**: hạt đất sét thủ công trong shader, preset `diorama_warm`, viền mực ấm tinh gọn `#231726`, FXAA trên SwiftShader (`PostChain.tsx`).
- **`src/location3d/stage.ts`**: camera theo chuyển động sự kiện + `clearEye` chặn bay xuyên vật cản (`picture.sharp == 0`).
- **`scripts/autopilot/zero-cost-agent.ts`**: xoay vòng 7 thể loại (`rule_bent` đứng đầu), render native `720p`, bộ lọc đa dạng ≥3 bối cảnh / nhân vật khác tạo hình / cấm phòng tối cho thể loại sáng, hỗ trợ `--cancel-scheduled=<id>`.
- **Tập thí điểm mẫu:** `stories/pilot-the-gioi-lech-mot-luat-ep01-sample.json` + đạo cụ 3D mới trong `locations/_objects.json` (`ceramic_mug_3d`, `biscuit_jar_3d`, `book_stack_3d`).

---

## 3. DỮ LIỆU THẬT & TRẠNG THÁI KÊNH YOUTUBE (CẬP NHẬT 13/12/2026)

### A. Playlist công khai trên kênh (`state/playlists.json`)
- `PLZ5lEXIkKfG8` — *👻 Truyện Kinh Dị & Bí Ẩn Đêm Khuya — Hoạt Hình 3D*
- `PLRQ_J2MbCpG4` — *🤯 Sẽ Ra Sao Nếu? — Hoạt Hình Giả Tưởng Kịch Tính*
- `PLZUvwKMGd7mQ` — *🔥 Hoạt Hình 3D Ngắn Xem Là Cuốn — Mỗi Tối Một Chuyện #Shorts*

### B. Khung giờ vàng đã chứng minh từ số liệu kênh
- **20:30 VN (Kinh dị mọi ngày & Thứ 4 / Thứ 6):** Top 1 kênh (`RIAo6I_WE9U`) đạt 9.228 view.
- **19:00 VN (Thứ 2, 3, 5, 7 — Series / Sci-Fi / What-If):** Top 2 kênh (`_N5U1WTH8H0`) đạt 4.770 view.
- **11:15 trưa VN (Chủ Nhật):** `KfIfgGFWuY4` đạt 2.103 view.

### C. Lịch sử video trong `state/published-history.json`
- **`U7xPranEsUE`** (*Đừng Bấm Tầng 13 Lúc 3 Giờ Sáng... #shorts*, `horror`): Đã công khai `20:30` 09/12/2026 (`commentPosted: true`).
- **`wEBwtzSe_qw`** (*Sẽ Ra Sao Nếu Mỗi Lần Tim Đập, Bạn Lại Có Thêm 20.000 Đồng?*, `whatif` long-form): Công khai 10/12/2026 (`commentPosted: true`).
- **`dJbE_1K8Sac`** (*Mật Mã Thí Nghiệm Phòng 44*): Đã gỡ khỏi repo & lịch sử theo yêu cầu chủ kênh (và thêm vào danh sách cấm lặp).

### D. Lưu ý tài khoản YouTube & Google Cloud
- Kênh chưa xác minh số điện thoại trong YouTube Studio nên `thumbnails.set` trả `403` (bot tự bỏ qua nhẹ nhàng).
- Google Cloud `moi-toi-mot-chuyen-uploader`: đảm bảo *OAuth Consent Screen* ở trạng thái **Production** để `YT_REFRESH_TOKEN` không hết hạn sau 7 ngày.
- Video cũ tải lỗi trên kênh `PunKd1IU5ys` (0s / 0 view) chỉ nhắc chủ kênh tự xóa.
