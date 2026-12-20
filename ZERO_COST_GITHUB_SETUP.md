# 🤖 Agent Tự Động Làm, Kiểm Định & Đăng Video 3D Vĩnh Viễn — 0 Đồng, 0 Hạn Mức Antigravity (`@moitoimotchuyenofficial`)

Hệ thống chạy **hoàn toàn tự động vĩnh viễn (0 đồng/tháng, 0 hạn mức Antigravity)** — tắt máy tính/điện thoại và đóng Antigravity hoàn toàn, bot vẫn tự sáng tác kịch bản, tổng hợp giọng đọc **VieNeu-TTS 48kHz Ngọc Huyền**, render **Full HD 1080×1920 BT.709**, chạy **cổng QA độc lập (Codec + LRA + Silence + Whisper VI ASR + Pixel Visual QA + Free Vision QA)**, tự tạo thumbnail & metadata A/B, hẹn lịch khung giờ vàng YouTube và đăng bình luận kéo tương tác.

---

## 🔄 Kiến Trúc Chạy Vĩnh Viễn 0 Đồng / 0 Hạn Mức Antigravity

1. **Chuỗi sáng tác kịch bản 5 tầng 0 đồng (không bao giờ kẹt quota):**
   - Tầng 1: **Google Gemini Free Tier** (`GEMINI_API_KEY` — tự xoay `gemini-2.5-flash` → `2.5-flash-lite` → `2.0-flash`)
   - Tầng 2: **Groq Free Tier** (`GROQ_API_KEY` — `llama-3.3-70b-versatile`)
   - Tầng 3: **OpenRouter Free Tier** (`OPENROUTER_API_KEY` — các model `:free` 0 đồng)
   - Tầng 4: **Ollama Local** (`OLLAMA_URL` — chạy 100% offline nếu dùng máy riêng)
   - Tầng 5: **Kho nội bộ 100 tập `script-bank-100.ts`** — 0 API, chạy vĩnh viễn ngay cả khi không đặt bất kỳ API key nào!
2. **Tổng hợp giọng & âm thanh 100% cục bộ miễn phí:**
   - **VieNeu-TTS 48kHz Ngọc Huyền** (ONNX CPU, pin `tokenizers<1.0`) + đa giọng hội thoại (`Thiện Minh`, `Quỳnh Anh`).
   - Tự tạo 65 SFX + 10 ambience + 6 nhạc nền procedural không bản quyền (`scripts/gen_audio_assets.py`).
   - Master động học `master-audio.ts`: `-14.0 LUFS`, `true peak ≤ -2.0 dBTP`, **`LRA ≥ 4.0 LU`**, khắc **khoảng lặng số thật `< -45 dB` kéo dài `≥ 0.45s`** ngay trước twist.
3. **Cổng kiểm định tự động Fail-Closed ngay trong Agent (không cần Antigravity ngồi canh):**
   - `scripts/quality-gate.ts`: motion, độ nét, đồng bộ khung hình.
   - `scripts/qa/full-gate.ts`: khóa cứng `1080×1920`, `30fps`, `H.264 yuv420p BT.709 tv`, `AAC 48kHz`, `-14 LUFS`, `LRA ≥ 4 LU`, khoảng lặng `< -45 dB`, phụ đề Unicode NFC không tách từ ghép tiếng Việt, và **Offline `faster-whisper` tiếng Việt** kiểm độ rõ lời & kết trọn câu.
   - `scripts/qa/visual-pixel-qa.ts`: tự quét khung hình mỗi 0.5s bằng CPU bắt khung tối đen, sương mù xám bệt đáy, đứng hình `> 2.5s`, mất phụ đề giây cuối; nếu có `GEMINI_API_KEY` sẽ gọi thêm **Gemini 2.5 Flash Free Vision** chấm bảng ảnh 0.5s với chi phí 0 đồng!
   - Nếu bất kỳ cổng nào **FAIL** → tự hủy đăng YouTube để bảo vệ chất lượng kênh.
4. **Chống ngủ đông & tiết kiệm phút chạy vĩnh viễn:**
   - `.github/workflows/daily-youtube-autopilot.yml`: chạy mỗi 3 giờ, `studio-guard.mjs` (<1s) chỉ render khi kho video hẹn lịch thiếu so với `targetBufferVideos`.
   - `.github/workflows/post-publish-engagement.yml`: đã gắn bộ lọc 1 giây bỏ qua `npm ci` khi không có bình luận chờ → tiết kiệm ~300+ phút CI/tháng.
   - `.github/workflows/forever-keepalive.yml`: tự chạy `make test` ngày 1 & 15 hàng tháng và ghi nhịp tim chống luật tự tắt cron sau 60 ngày không commit của GitHub!

---

## ⚙️ Chọn 1 Trong 2 Cách Chạy Vĩnh Viễn (Đều 0 Đồng & 0 Quota Antigravity)

### Cách 1: Chạy trực tiếp trên GitHub Actions (Không cần bật máy)
- **Lưu ý hạn mức GitHub:** Kho đang ở chế độ **Private** có **2.000 phút Actions miễn phí/tháng** (đủ chạy mượt ~1 video Full HD mỗi ngày với cấu hình mặc định `videosPerDay: 1`). Nếu muốn chạy 24/24 không giới hạn phút miễn phí trên GitHub Actions, chuyển kho sang **Public** (không chứa secret vì toàn bộ key nằm trong GitHub Secrets) hoặc dùng Cách 2 bên dưới!
- **Cài Secret miễn phí (Settings → Secrets and variables → Actions):**
  1. `GEMINI_API_KEY` (lấy 0đ tại https://aistudio.google.com/apikey — dùng cho cả viết kịch bản & chấm Vision QA)
  2. *(Dự phòng tùy chọn 0đ)* `GROQ_API_KEY` (https://console.groq.com/keys) và/hoặc `OPENROUTER_API_KEY` (https://openrouter.ai/keys)
  3. *(Tự đăng YouTube)* `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` — nhớ chuyển Google Cloud OAuth Consent Screen từ *Testing* sang **Production** (miễn phí) để token không hết hạn sau 7 ngày!

### Cách 2: Chạy không giới hạn phút trên máy Linux cá nhân hoặc Oracle Cloud Always-Free VM
Chạy đúng 1 lệnh (cài cron hoặc systemd timer tự chạy mỗi 3 giờ + tự khởi động lại sau reboot, có checkpoint chống mất tiến độ):
```bash
bash scripts/autopilot/install-local-forever.sh --install-cron
# Hoặc bằng systemd user timer:
bash scripts/autopilot/install-local-forever.sh --install-systemd
```
Điền key miễn phí (tùy chọn) vào `.env.autopilot` (file đã được `.gitignore` ẩn hoàn toàn khỏi git).

---

## 🧪 Lệnh 1 Chạm Cho Chủ Kênh / Dev
```bash
make lint                                      # Type-check + kiểm cú pháp Python
make test                                      # Chạy toàn bộ 133+ unit tests
make smoke                                     # Smoke render 5s + kiểm BT.709 + SSIM
make stills STORY=stories/<ten>.json           # Xuất bảng ảnh tĩnh từng cảnh
make video STORY=stories/<ten>.json            # Render Full HD 1080x1920 + SRT + master -14 LUFS
make qa MP4=out/<slug>/<slug>-candidate.mp4    # Chạy toàn bộ cổng kiểm định tự động
```
