# 🤖 Bot Tự Động Làm & Đăng Video YouTube 3D — 0 Đồng (`@moitoimotchuyenofficial`)

Kho này chạy **hoàn toàn miễn phí (0 đồng/tháng)** trên **GitHub Actions** — tắt máy tính/điện thoại vẫn tự động sản xuất, kiểm định chất lượng, tự lên lịch vào **khung giờ vàng dễ được đề xuất nhất của chính kênh**, và tự động bình luận kéo tương tác ngay sau khi video công khai!

---

## ⏰ Lịch Chạy & Khung Giờ Vàng Thông Minh (Theo Dữ Liệu Thực Của Kênh)
1. **14:00 mỗi ngày (giờ VN)** — Workflow `Daily 0-VND YouTube 3D Shorts Autopilot` tự động thức dậy:
   - Xoay vòng thể loại: **Kinh dị → Khoa học viễn tưởng → Giả tưởng "Sẽ Ra Sao Nếu"** (tự chặn tuyệt đối chủ đề crush/tình yêu, không đốt phụ đề vào hình).
   - **Tạo kịch bản mới 0đ:** Tự gọi **Gemini Free API** (`GEMINI_API_KEY`) hoặc **Groq Free API** (`GROQ_API_KEY`) viết kịch bản 3D v16 mới hoàn toàn + tự sửa tối đa 3 vòng nếu `story-doctor --zero-dumb` báo lỗi. Nếu chưa gắn LLM key, bot tự rút tập sạch (giữ trọn câu, không cắt cụt) từ kho 70+ tập phi-crush trong `script-bank-100.ts`.
   - **Đọc giọng 0đ:** `edge-tts` (`vi-VN-HoaiMyNeural`).
   - **Render HD `720×1280` (9:16) + master `-14,0 LUFS` + trích ảnh bìa `1280×720` + kiểm định `quality-gate.ts`** (tự hủy upload nếu đứng hình/mờ/sai chuẩn âm thanh để bảo vệ chất lượng kênh!).
   - **Tự chọn khung giờ vàng dễ ăn đề xuất nhất theo từng ngày & thể loại:**
     - **Kinh dị (mọi ngày) & Thứ 4 / Thứ 6:** **20:30 VN** *(top 1 kênh đạt 9.228 view lúc 20:48 Thứ 4)*
     - **Thứ 2 / Thứ 3 / Thứ 5 / Thứ 7 (Sci-Fi / What-If):** **19:00 VN** *(top 2 kênh đạt 4.770 view lúc 19:00 Thứ 7)*
     - **Chủ Nhật (Sci-Fi / What-If):** **11:15 trưa VN** *(đạt 2.103 view lúc 11:00 CN)*
   - Tự tải lên YouTube, gắn phụ đề rời `.srt` tiếng Việt, xếp vào đúng **2 Playlist công khai** (`Kinh Dị` / `Sẽ Ra Sao Nếu` + `Shorts`), lưu lịch sử chống trùng bài vào `state/published-history.json`, và đính kèm MP4 + Thumbnail + SRT trong **Actions Artifacts** (lưu 7 ngày).
2. **19:05 / 20:35 / 11:20 CN (giờ VN)** — Workflow `Post-Publish Auto-Comment Engagement Bot`:
   - Tự kiểm tra sau 5 phút kể từ lúc video công khai → tự động đăng bình luận câu hỏi kích tương tác / kéo xem lại (rewatch loop) từ chính chủ kênh!

---

## 🔧 2 Thao Tác Nhỏ Để Bot Mạnh Tối Đa Quanh Năm (Đều 0 Đồng)

1. **(Khuyên làm — 1 phút) Bật AI tự sáng tác kịch bản mới vô hạn 0đ:**
   - Mở https://aistudio.google.com/apikey → bấm **Create API key** (miễn phí, không cần thẻ).
   - Vào kho GitHub này → **Settings → Secrets and variables → Actions → New repository secret**:
     - Name: `GEMINI_API_KEY` | Secret: dán mã `AIza...` → **Add secret**.
   - *(Tùy chọn thêm dự phòng miễn phí: tạo thêm `GROQ_API_KEY` tại https://console.groq.com/keys).*
2. **(Quan trọng — 1 phút) Giữ kết nối YouTube chạy quanh năm không hết hạn sau 7 ngày:**
   - Vào https://console.cloud.google.com → chọn project `moi-toi-mot-chuyen-uploader` → **APIs & Services → OAuth consent screen** → bấm **Publish App** (chuyển từ *Testing* sang *Production*, hoàn toàn miễn phí).
   - Xác minh SĐT trong **YouTube Studio → Cài đặt → Kênh → Điều kiện sử dụng tính năng (Bậc trung)** để bot tự gắn luôn ảnh bìa `1280×720` mỗi ngày.

---

## 📱 Cách Bấm Chạy Tay Bất Cứ Lúc Nào Trên Điện Thoại
Vào tab **Actions → Daily 0-VND YouTube 3D Shorts Autopilot → Run workflow** → chọn thể loại (`auto` / `horror` / `scifi` / `whatif`), chọn khung giờ (`auto` hoặc gõ `20:30`), rồi bấm **Run workflow**!
