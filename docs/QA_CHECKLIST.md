# Checklist QA Bắt Buộc & Quy Trình Đăng / A/B Test 30 Ngày

Mọi video của kênh **Mỗi Tối Một Chuyện** (`@moitoimotchuyenofficial`) bắt buộc vượt qua toàn bộ 6 hạng mục dưới đây trước khi phát hành công khai.

## 1. Checklist QA Trước Khi Đăng
### A. Hook & Nhịp Kể
- [ ] **0–2 giây đầu:** Vào thẳng hình ảnh lạ/cao trào + câu hook gây sốc (`≤ 14 từ`). **Không** chào hỏi, **không** *"Tưởng tượng..."*, **không** logo/intro > 0.5s.
- [ ] **Thời lượng Shorts:** **28–44 giây** (`10–13 cảnh`), 1 ý duy nhất. Không lê thê 60s+.
- [ ] **Nhịp thị giác:** Đổi cỡ cảnh / góc máy / beat mỗi `2–3.8 giây`. `motion.dead == 0`, `motion.window == 0`, không tĩnh quá `2.5s`.
- [ ] **Micro-cliffhanger & Loop:** Có cú chững nghi ngờ ở giữa video (`S04–S05`), cú twist ở `3–5s` cuối nối mượt về `S00`. **Không** đọc lời kêu gọi *"Comment / Đăng ký"* bằng giọng nói ở cuối.

### B. Hình Ảnh & Nhân Vật (2D-on-3D)
- [ ] **Khóa phong cách:** `characterStyle: "bean2d"` — tuyệt đối không dùng đầu tròn nhựa `figurine3d`.
- [ ] **Hành động 1:1:** Nhân vật làm đúng lời kể (chạy -> `run` + `moveTo`, ngã -> `fall`, mở cửa/nhặt đồ -> `events`), không vơ tay múa chân vô nghĩa, không xe xuyên người, không đạo cụ xuyên thân.
- [ ] **Đa dạng bối cảnh & góc máy:** ≥ 3 bối cảnh 3D khác nhau, ≥ 3 cỡ cảnh (`wide`/`full`/`medium`/`close`), `picture.sharp == 0`, `picture.beans == 0`, ánh sáng + bóng mềm rõ ràng.
- [ ] **An toàn kiếm tiền:** Kinh dị dọa bằng bóng tối, ánh sáng, âm thanh — **không** máu me lộ liễu.

### C. Âm Thanh & Giọng Ngọc Huyền
- [ ] **Giọng đọc:** Log xác nhận `VieNeu-TTS 48kHz 'Ngọc Huyền'` (hoặc Ngọc Huyền 2.0 clone). **Cấm** dùng Edge-TTS.
- [ ] **Ngắt im lặng trước twist:** Cảnh twist có `"silenceDrop": true` (cắt nền 0.60–0.65s ngay trước câu chốt).
- [ ] **Chuẩn âm lượng:** Integrated `-14.0 ± 0.4 LUFS`, True Peak `≤ -1.5 dBTP`, LRA `≤ 3.5 LU`, không lệch hình–tiếng (`drift < 0.20s`), không méo/clip.

### D. Phụ Đề & Đóng Gói
- [ ] **Phụ đề Burn-in + SRT:** Highlight từng từ tiếng Việt có dấu rõ nét, ≤ 2 dòng, không tràn mép, nằm trọn vùng an toàn Shorts (tránh 24% đáy & 16% phải).
- [ ] **Đóng gói đầy đủ (`metadata.json`):** 3 phương án tiêu đề tự nhiên `≤ 60 ký tự`, mô tả có câu hook + link `?sub_confirmation=1`, hashtag, từ khóa, `ownerComment` bám đúng tập, ảnh bìa `1280×720` tương phản cao.

### E. Tự Chấm Điểm (Bắt buộc qua `scripts/qa/self-check.ts`)
- [ ] Đã mở xem trực tiếp bảng khung 0.5s (`<slug>-qa-sheet.png`) và ảnh thumbnail.
- [ ] Điểm **Hình / Động / Âm / Nhịp / Hook** đều đạt **`≥ 8.0 / 10`**. Hạng mục nào `< 8` bắt buộc sửa và render lại (tối đa 3 vòng).

---

## 2. Lịch Đăng 30 Ngày (GMT+7)
| Thứ | Shorts (Hằng ngày 19:00–21:00) | Tập Dài 16:9 (Thứ 4 & Thứ 7) | Series / Nhận Diện |
|---|---|---|---|
| **Thứ 2** | 19:00 — *Sẽ Ra Sao Nếu?* (`whatif`) | — | Bảng màu ấm / vàng cam |
| **Thứ 3** | 19:00 — *Thế Giới Lệch Một Luật* (`rule_bent` — Tít, Mây, Nút) | — | Bộ 3 Tít–Mây–Nút cố định |
| **Thứ 4** | 20:30 — *Đêm Khuya #n* (`horror`) | 20:00 — Tập dài 3–5 phút (chia chương, hook mỗi 60–90s) | Bảng màu Teal lạnh đêm khuya |
| **Thứ 5** | 19:00 — *Mánh Khóe Thông Minh* (`clever_trick`) | — | Bối cảnh đời thường VN ban ngày |
| **Thứ 6** | 20:30 — *Đêm Khuya #n* (`horror`) | — | Bảng màu Teal lạnh đêm khuya |
| **Thứ 7** | 19:00 — *Chuyện Có Thật Khó Tin* (`history_weird`) | 20:00 — Tập dài 3–5 phút (tổng hợp / phần mở rộng tập hot) | Tông Golden Anime điện ảnh |
| **Chủ Nhật** | 11:15 hoặc 19:30 — *Bí Ẩn Khoa Học / Đời Thường Twist* (`science_mystery`) | — | Giải mã nhanh có bất ngờ |

---

## 3. Quy Trình A/B Test (Tiêu Đề & Hook)
1. **Giờ 0–24:** Đăng với **Tiêu đề A** (trong `metadata.json -> titleVariants[0]`) + gắn bình luận chủ kênh (`ownerComment`) ngay khi công khai.
2. **Kiểm tra sau 24 giờ trong YouTube Studio:**
   - **Viewed vs. Swiped Away (Shorts):** Đạt `< 65%` -> hook 2s đầu yếu (ghi chú rút kinh nghiệm cắt mạnh hơn ở tập sau). Đạt `≥ 72%` -> giữ công thức hook này.
   - **Average % Viewed:** Mục tiêu `≥ 95%` (vượt `100%` nhờ vòng lặp cuối về đầu).
   - **CTR (Tập dài / Browse):** Nếu `< 4.5%` sau 24h -> đổi sang **Tiêu đề B** (`titleVariants[1]`) + đổi thumbnail tương phản cao `≤ 4 chữ`; sau 48h vẫn thấp -> thử **Tiêu đề C**.
3. **Nhân bản tập thắng:** Bất kỳ tập nào vượt `5,000+ view` hoặc kéo `≥ 15 sub/video` -> đưa ngay vào danh sách làm **Tập n+1** cùng series trong tuần kế tiếp.
