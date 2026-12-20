# Hướng Dẫn Pipeline Sản Xuất Tự Động v24 — "Mỗi Tối Một Chuyện"

## 1. Kiến trúc Stack ($0/tháng — Chạy ổn định trên GitHub Actions & Linux headless)
| Tầng | Công nghệ | Lý do chọn |
|---|---|---|
| **3D World + 2D Rig** | Remotion 4 + Three.js + React Three Fiber (`characterStyle: "bean2d"`) | Giữ đúng phong cách nhân vật vẽ tay 2D sắc nét trong thế giới 3D có chiều sâu như Ricks Clips (**cấm tuyệt đối** búp bê nhựa đầu tròn `figurine3d`). |
| **Giọng đọc tiếng Việt** | **VieNeu-TTS v3 Turbo 48kHz (`Ngọc Huyền`)** + đa giọng (`Thiện Minh`, `Quỳnh Anh`) + hỗ trợ nhân bản **Ngọc Huyền 2.0** | Chạy offline trên CPU (`~1.7x` RTF), chất giọng kể chuyện tự nhiên, ngắt nghỉ cảm xúc, hỗ trợ `whisper: true` cho kinh dị đêm khuya. **Fail-closed** (không tự hạ xuống Edge-TTS vô hồn). |
| **Phụ đề Burn-in** | `src/scene/KaraokeCaptions.tsx` + Montserrat Vietnamese 800/900 + `.srt` riêng | Highlight karaoke từng từ, tối đa 2 dòng, từ khóa đổi màu vàng/đỏ, nằm trọn vùng an toàn Shorts (`bottom 24–29%`, `right ≥ 16%`). |
| **Âm thanh & Mastering** | `scripts/gen_audio_assets.py` + `scripts/mix.ts` + `scripts/master-audio.ts` (FFmpeg EBU R128) | Tự tạo nhạc/SFX 100% miễn phí bản quyền, sidechain ducking (`-8.5 dB` dưới giọng, `-4.2 dB` ở khoảng nghỉ), **ngắt im lặng 0.62s trước twist (`silenceDrop: true`)**, master chuẩn `-14.0 LUFS` / `True Peak ≤ -1.5 dBTP`. |
| **Render chống sập** | `scripts/autopilot/chunk-render.ts` | Chia đoạn 300 frame (10s) có checkpoint `.mkv` + kiểm tra số khung hình, tự resume khi lỗi, ghép bằng FFmpeg. |
| **Tự kiểm QA** | `scripts/qa/preflight.ts`, `scripts/quality-gate.ts`, `scripts/qa/self-check.ts` | Xuất bảng khung mỗi 0.5s (`-qa-sheet.png`), đo chuyển động/độ nét/loudness và chấm điểm 1–10 cho **Hình / Động / Âm / Nhịp / Hook**. |

---

## 2. Preset Style & Bản Thiết Kế (Tách khỏi code)
- Bản thiết kế chuẩn: [`references/STYLE_BLUEPRINT.md`](../references/STYLE_BLUEPRINT.md)
- Kho kỹ năng chuẩn đã cài cục bộ: `skills/` (`claude-animated-shorts`, `threejs-skills`, `watch`, `rea-video`, `cinematic-skills`, `webapp-testing`, `video-styles`).
- Preset mặc định cho mọi Shorts mới:
  - `format: "9:16"`, `characterStyle: "bean2d"`, `cleanMode: true`, `burnCaptions: true`, `loopBack: true`, `noTransitionSfx: true`
  - `voice: "Ngọc Huyền"`, `rate: "+6%"`
  - Thời lượng vàng Shorts: **28–44 giây** (`10–13 cảnh`, `125–168 từ`), đổi hình mỗi `2.4–3.8s`, đặt `"silenceDrop": true` trên cảnh chốt twist cuối.

---

## 3. Kích Hoạt Nhân Bản Giọng "Ngọc Huyền 2.0" (Instant Voice Cloning)
Mặc định hệ thống dùng giọng **Ngọc Huyền 48kHz** tích hợp sẵn trong VieNeu-TTS v3 Turbo. Khi muốn nâng lên mẫu giọng nhân bản **Ngọc Huyền 2.0** riêng của bạn:
1. Chuẩn bị file âm thanh sạch 5–15 giây (WAV/MP3, không nhạc nền) lưu tại:
   - `assets/voices/ngoc-huyen-2.0.wav`
   - (Tùy chọn) `assets/voices/ngoc-huyen-2.0.txt` chứa đúng câu nói trong file WAV để tăng độ giống tối đa.
2. Hoặc truyền biến môi trường `VIENEU_REF_AUDIO=/duong-dan/ngoc-huyen-2.0.wav` và `VIENEU_REF_TEXT="..."`.
3. `scripts/tts.py` sẽ tự phát hiện file mẫu, chạy `encode_reference(..., denoise=True)` và tổng hợp giọng nhân bản 48kHz tự động cho mọi tập mới.

---

## 4. Chạy 1 Lệnh Ra Đủ (Video + Phụ Đề + Thumbnail + Metadata + QA Sheet)
### Chạy Agent Tự Động (sáng tác -> render -> QA -> đóng gói metadata -> hẹn lịch YouTube)
```bash
# Chạy thử kịch bản 0 tốn phút render
npm run agent:zero -- --genre=horror --dry-run

# Render trọn bộ cục bộ (ra MP4 + SRT + Thumbnail 1280x720 + metadata.json + QA sheet 0.5s, không upload)
BEAN_GL=swangle npm run agent:zero -- --genre=whatif --skip-upload

# Chạy Full Auto (có hẹn lịch YouTube Studio giờ vàng GMT+7)
BEAN_GL=swangle npm run agent:zero -- --genre=auto
```

### Render nhanh 1 kịch bản có sẵn (preview 540p hoặc bản cuối Full HD 1080×1920)
```bash
# 1. Kiểm tra storyboard + tạo giọng Ngọc Huyền 48kHz
npm run check -- stories/<ten-tap>.json

# 2. Preview nhanh 540p
BEAN_GL=swangle npx tsx scripts/autopilot/chunk-render.ts stories/<ten-tap>.json --lane=shorts --scale=540p --chunk-frames=300

# 3. Bản cuối Full HD 1080x1920 (720p -> Lanczos 1080p siêu nét, tối ưu tốc độ)
BEAN_GL=swangle npx tsx scripts/autopilot/chunk-render.ts stories/<ten-tap>.json --lane=shorts --scale=720p --upscale=1080p --chunk-frames=300

# 4. Tự kiểm QA (bảng khung 0.5s + đo FFmpeg + chấm điểm 1-10)
npx tsx scripts/qa/self-check.ts out/<slug>/<slug>-candidate.mp4
```

### Lưu ý môi trường Python (Bắt buộc)
`requirements.txt` đã khóa `tokenizers>=0.20.0,<1.0.0` để tránh lỗi `tokenizers 1.0.0` làm sập VieNeu-TTS. Nếu cài lại môi trường:
```bash
pip install -r requirements.txt
python3 -c "import tokenizers, vieneu; assert hasattr(tokenizers.Tokenizer, 'encode'); print('OK', tokenizers.__version__)"
```
