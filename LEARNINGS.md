# Bài Học Kỹ Thuật & Quy Tắc Chống Tái Lỗi (`LEARNINGS.md`)

Ghi lại từ vòng kiểm định độc lập **QA-Hình + QA-Âm** và chu kỳ nâng cấp **v24 → v25** của kênh **Mỗi Tối Một Chuyện** (`moi-toi-mot-chuyen-bot`), để mọi lần sửa code sau và agent tự chạy vĩnh viễn KHÔNG bao giờ lặp lại các lỗi cũ.

---

## 1. Âm Thanh, Động Học & Khớp Giọng (Audio & ASR)
1. **Không bao giờ ép nén `LRA` về phẳng (`1.7 LU`):**
   - Hàm `ride()` cũ trong `scripts/master-audio.ts` kéo toàn bộ video về `LRA ≈ 0.9–1.4 LU`, làm mất hoàn toàn tương phản giữa cảnh hồi hộp / thì thầm và cú twist chốt hạ.
   - **Bài học:** Giữ chế độ động học 3 hồi (`applyDynamicContour`) mục tiêu `LRA = 4.5–7.5 LU` (cổng chặn sàn `≥ 4.0 LU`), chỉ kìm khi `LRA > 11 LU`.
2. **Khoảng lặng trước twist phải là im lặng số thật (`< -45 dB` kéo dài `≥ 0.45s`):**
   - Giảm nhạc xuống `0.02` thôi vẫn bị ambient/reverb và `SFX` ở đầu cảnh twist lấp mất khoảng lặng (`silencedetect = 0`).
   - **Bài học:** (a) `prepare.ts` chèn `prePauseSec = 0.72s` trước câu twist; (b) `Video.tsx` nhân cả `music`, `ambience`, và `sfx` với `silenceDropCurve` về `0`; (c) `master-audio.ts` khắc `carveSilenceWindows` (biên độ `0.0`, fade cosine 18ms) kẹp chặt trong `[prevEndSec + 0.04, hitSec - 0.03]` để không bao giờ cắt âm tiết.
3. **Giọng đọc tiếng Việt VieNeu-TTS 48kHz Ngọc Huyền & Whisper WER:**
   - Tốc độ `+6%` kết hợp nhạc nền cao (`-12 dB`) và `whisper` lọc thông thấp sâu làm WER tăng lên `20–34%`.
   - **Bài học:** Mặc định `rate: "+2%"`, nhạc nền dưới giọng `-15 dB`, ambience `-21 dB`, nén giọng nhẹ (`ratio 2.2`, boost presence `+2.8 dB @ 3.2kHz`), bộ lọc thì thầm giữ sáng `8.6 kHz`.

---

## 2. Mã Hóa Video & Chuẩn Màu Phát Sóng (Codec)
4. **Cấm xuất `yuvj420p` / `pc` (full range) / `bt470bg`:**
   - Remotion ghép frame PNG/JPEG mặc định dễ khiến FFmpeg xuất `yuvj420p` full-range làm lệch tương phản trên điện thoại/YouTube.
   - **Bài học:** Mọi nhánh xuất (`chunk-render.ts`, `make.ts`, `smoke-render.ts`) bắt buộc đi qua filter `scale=...:out_range=tv:out_color_matrix=bt709,format=yuv420p` kèm cờ `-pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709`.

---

## 3. Đồ Họa 2D-trên-3D, Rig, Prop Sockets & Camera
5. **Luôn mở ảnh tĩnh (`stills-sheet.png`) xem bằng mắt thật trước khi render Full HD:**
   - Các thông số bounding-box không bắt được lỗi `warningnote` kích thước 272px che mắt nhân vật hay `redSiren` chạm viền tóc trên ở cảnh `close`.
   - **Bài học:** Luôn chạy `make stills STORY=...` và xem trực tiếp `stills-sheet.png` + kiểm tra 1 khung sau mỗi lần chỉnh rig/prop.
6. **Chống prop đè mặt/miệng tuyệt đối (`clampPropClearOfFace`):**
   - Phải tính khoảng cách ngang theo hệ trục stage (`axes.right`, `axes.back`), không bao giờ cộng `+0.06` theo trục Z thế giới vì khi camera xoay góc prop sẽ lao thẳng vào miệng nhân vật.
   - `liftToEye` đặt lệch ngang `0.66m` theo hướng nhìn (`dir`), và `warningnote` giới hạn gọn `184×116` để chữ sắc nét mà vẫn tạo khoảng trống hoàn toàn cạnh khuôn mặt.
7. **Nhân vật 2D hòa nhập vào bối cảnh 3D (chấm dứt cảm giác "dán sticker"):**
   - `lights.ts`: Bối cảnh `night` và `horror_moon` trước đây đặt `charTint ≈ 0.96` & `actorShadow: false` khiến nhân vật sáng rực như ban ngày giữa tàu đêm. Đã chỉnh `charTint` tối ấm/lạnh khớp đèn môi trường, bật `actorShadow: true`, tăng bóng tiếp xúc `StickShadow` (`opacity 0.86`) và thêm `footAo` + `inkIntegrated` + `edgeRim` trong `cardshade.ts`.
8. **Kiểm soát sương mù `fogCrawl`:**
   - 14 lớp gradient đục `fogCrawl` ở đáy khung nuốt sạch sàn và giày ở 8/10 cảnh.
   - **Bài học:** Giảm `fogCrawl` xuống 5 dải mảnh thấp, và trong `sanitizeStoryForCleanShort` tự động cấm dùng `fogCrawl` trong bối cảnh nội thất (toa tàu, lớp học, văn phòng) và tối đa 2 cảnh ngoài trời ban đêm.
9. **Đỉnh tóc bị cắt phẳng (`VB_TOP`) & Camera bỏ rơi người đang thoại:**
   - Khi nhảy `shockJump`, `VB_TOP = 430` cắt ngang tóc xoăn -> mở rộng `VB_TOP = 500, VB_BOTTOM = 28`.
   - Không bao giờ để `stage.ts` tự chuyển reaction-cutaway (`who = others[...]`) khi cảnh có `focus` hoặc `quote`, và không tự bước lùi `step = -1` giữa cảnh `pushIn` / `crashZoom`.
   - Giữ `SIZE.medium = 0.47` (không tự tăng lên `0.48` vì các test biên độ quét/ngủ phụ thuộc ngưỡng này); nâng `SIZE.vast = 0.088` để nhân vật không bị thu thành 3 pixel.

---

## 4. Phụ Đề Tiếng Việt & Vận Hành Vĩnh Viễn 0 Đồng / 0 Hạn Mức Antigravity
10. **Phụ đề không bao giờ tách từ ghép chuỗi tiếng Việt & giữ trọn đến giây cuối:**
    - Chuyển 1 âm tiết sang chunk sau có thể vô tình làm đứt cụm 3 âm tiết (`"im | phăng phắc"`). Đã nâng cấp `buildCaptionChunks` mang cả chuỗi ghép (tối đa 3 tiếng) sang chunk mới, chuẩn hóa Unicode NFC 100%, mở rộng từ điển `BROKEN_COMPOUND_PAIRS`, và giữ chunk cuối sáng đến hết video.
11. **Vận hành vĩnh viễn 0 đồng & 0 hạn mức Antigravity:**
    - Không phụ thuộc bất kỳ lệnh gọi nào từ Antigravity sau khi đẩy code.
    - Dự phòng 5 tầng 0 đồng: `Gemini Free → Groq Free → OpenRouter :free → Ollama local → script-bank-100`.
    - Kiểm định chất lượng tự động fail-closed ngay trong agent: `quality-gate.ts` + `full-gate.ts` (Codec + Loudness + Silence + NFC/Compound Captions + Offline Whisper VI ASR) + `visual-pixel-qa.ts` (CPU bắt khung tối đen, sương mù bệt, đứng hình, mất chữ cuối + optional Gemini Free Vision).
    - Chống GitHub tắt cron sau 60 ngày bằng `.github/workflows/forever-keepalive.yml`; tiết kiệm ~300+ phút CI/tháng bằng bước lọc không cài `npm ci` khi không có bình luận chờ trong `post-publish-engagement.yml`; hỗ trợ chạy không giới hạn phút trên máy cá nhân / Oracle Free VM qua `scripts/autopilot/install-local-forever.sh`.
12. **Cấm auto-`establish` trên cảnh cao trào `silenceDrop` (`src/timeline.ts`):**
    - Nếu bộ lập kế hoạch tự gắn `establish: true` vào cảnh twist có `silenceDrop`, máy quay sẽ lùi lên nóc nhà làm hỏng cao trào giây cuối. Đã bổ sung điểm phạt `+800` cho mọi cảnh `silenceDrop` (khóa bởi unit test).
13. **Tăng tốc render 2.5× không giảm độ nét (`540p → 1080p` Lanczos+unsharp):**
    - Render bằng `BEAN_CONCURRENCY=1 --scale=540p --upscale=1080p --chunk-frames=120` đạt `1.28–1.55s/frame` cục bộ và `~35 phút/Short` trên GitHub Actions (thay vì `2h35p`), giữ `0 soft frames`, đủ chạy ~55 tập Full HD/tháng trong 2.000 phút miễn phí repo Private.
14. **Chống nhàm chán lặp lại code & cảnh cũ bằng Tác Nhân R&D Tự Tiến Hóa (`evolution-agent.ts`):**
    - Mọi thế giới 3D mới (`locations/auto_*.json`) phải vượt qua `LocationSchema.safeParse()` + `loadLibrary()` không lỗi trước khi giữ lại; mọi FX 2.5D TypeScript mới (`src/extensions/custom-fx.tsx`) bắt buộc vượt qua `npm run typecheck && npm test` (tối đa 3 vòng tự sửa, sai tự động rollback 100%). Video tải về từ kênh triệu view chỉ để trích xuất thông số nhịp cắt/màu CIELAB/LRA rồi **xóa ngay lập tức**, tuyệt đối không dùng tài sản bản quyền.
15. **Âm nhạc & SFX Studio Acoustic v5 (Cấm chiptune saw/square & cấm spam SFX lạc kịch bản):**
    - `gen_audio_assets.py` (v5): thay toàn bộ sóng răng cưa/vuông/nhiễu trắng bằng **Felt Piano, Bowed Warm Strings/Cello, Rosewood Marimba, Upright Bass + Stereo Hall Reverb**, nhiễu hồng/nâu êm dưới vùng thoại, và còi `alarm` hai tông mượt khớp kịch bản.
    - `timeline.ts`: tắt triệt để auto-SFX spam (`rustle`/`pop`/`blip`/30 tiếng bước chân thừa) trong chế độ `noTransitionSfx: true`; cấm tuyệt đối SFX hoạt hình (`pop`/`boing`) trong truyện kinh dị/đêm khuya; `mix.ts` hạ `sfx = 0.46`, `ambience = -24 dB` để giọng kể luôn nổi bật sạch sẽ.
16. **Giọng đọc Ngọc Huyền 48kHz tự nhiên hoàn toàn (`+0%`, không `atempo`, không nhảy giọng lung tung):**
    - `tts.py` + `zero-cost-agent.ts` + `script-bank-100.ts`: dùng `rate = "+0%"` để bỏ qua bộ lọc `ffmpeg atempo` gây méo giọng kim loại; tăng nhịp thở tự nhiên giữa cảnh lên `0.28s`; chỉnh `temperature=0.65, top_k=20, top_p=0.90` giúp ngữ điệu mượt, ấm; bỏ `voiceOverride` trên câu dẫn chuyện ngôi thứ 3; `mix.ts` dùng EQ studio dịu (`+1.2dB @ 2.8kHz`, de-ess `-1.5dB @ 6.8kHz`).
17. **Chuẩn thời lượng đầy đủ ≥ 45 giây (46–58s) & mạch truyện 4 hồi dễ hiểu:**
    - Video dưới 40s quá gấp khiến khán giả khó nắm bối cảnh/mạch truyện. Khóa cứng `story.duration >= 45.0s` trong `full-gate.ts`, `self-check.ts`, `presets/*.json`, và `zero-cost-agent.ts` (`12–15 cảnh`, `195–245 từ`, tối đa 3 địa điểm gắn kết, mọi đạo cụ xuất hiện đều có nhân-quả rõ ràng).
18. **Kiểm định nhanh âm thanh (`make sound`) trước khi render video & thử động học tự nhiên (`scale = 0.0`) trước khi bơm contour:**
    - Khi nền nhạc Studio Acoustic v5 + khoảng thở `0.28s` + lặng `0.70s` đã tự tạo sẵn độ động tự nhiên `5.5–9.5 LU`, nếu `master-audio.ts` vẫn bơm thêm `applyDynamicContour(scale = 1.0)` sẽ làm LRA vọt quá trần `11 LU` (`12.8 LU`) và chặn xuất ở phút cuối.
    - **Bài học:** Luôn đo động học tự nhiên `scale = 0.0` trước (chỉ tăng nhẹ `0.35 → 1.6` khi LRA `< 4.8 LU`), đo LRA ngay sau khi khắc `silenceWindows` bên trong từng vòng `tameExcessiveRange`, và chạy `make sound STORY=...` (15 giây) để kiểm âm trước mọi lần render Full HD.
19. **Cấm tuyệt đối tiếng còi `alarm`/`buzz`/`sub` và ù nền 50Hz ở giây `0.00` (Audio v6 Zero-Buzz):**
    - Sóng FM dao động `660–870Hz` của `alarm.wav` phát ngay tại `0.00s` (cùng ambience `45–60Hz` và pad strings rung đầu giây) tạo tiếng `"è è è"` khó chịu đè câu hook.
    - **Bài học:** Thay `alarm` bằng chuông hai nốt tinh khiết `0.35s`, lọc thông cao toàn bộ ambience `>= 130Hz`, bỏ `warm_strings` ở nhạc `curious`/`upbeat`, thêm fade-in `0.45s` đầu nhạc, và cấm cứng `alarm`/`buzz`/`sub` ở khung `0.00s` trong cả `timeline.ts` lẫn `zero-cost-agent.ts`.
20. **Agent AI tự sửa lỗi toàn diện không chết giữa chừng trên GitHub Actions (v27 Self-Healing):**
    - `scripts/autopilot/gemini-free.ts`: ưu tiên `gemini-4-hydrogen` + tự động dò `/v1beta/models` khi gặp `404`/`429 limit:0` → không bao giờ chết vì Google đổi đời model.
    - `scripts/tts.py`: kiểm tra độ dài + RMS + mật độ tiếng từng câu và tự thử lại tối đa 4 lần với nhiệt độ ổn định → chấm dứt hoàn toàn lỗi VieNeu-TTS rơi mất 1 câu ngẫu nhiên trên CI.
    - `src/timeline.ts`: tự chèn micro-beat khi khoảng giữ khung `> 2.25s` → đảm bảo toán học `motion.hold <= 2.30s` trên 100% video.
    - `scripts/autopilot/zero-cost-agent.ts`: chạy `autoHealStoryBoard()` trước khung 0 (tự sửa `beanCutFrames`, `badSigns`, `lightless`, `vastShots` về `0`) + vòng tự sửa 2 lượt khi hậu kiểm QA phát hiện lỗi.
21. **Nâng cấp đồ họa v28 — Thế giới 3D PBR-Filmic, SSAO, Tự động gán vật liệu & Nhân vật 2D chuẩn Studio (giữ nguyên tốc độ SwiftShader):**
    - **90,3% chi tiết trong `locations/_objects.json` (`2.247 / 2.488`) không khai báo `pattern`** nên render ra đa giác phẳng 1 màu; thêm `inferAutoPattern()` trong `Location3D.tsx` (lưu ý `THREE.Color` lưu giá trị **linear RGB** nên ngưỡng `sat` cho thép tối phải đạt `< 0.60`, nếu để `0.32` thép xanh đen sẽ rơi nhầm sang tường vữa!).
    - **Cân bằng độ sắc nét / tốc độ trên CPU SwiftShader:** `anisotropy = 2` làm mặt đường nhựa/đá cuội góc thấp bị mờ mipmap thành mảng xám phẳng; `anisotropy = 8` trên cả `map` + `bumpMap` gây chậm vượt `30s` khi render khung công viên dày cây. Mức vàng `map = 4x` + `bumpMap = 1x` trên SwiftShader giữ mặt đường/cỏ/gỗ sắc nét 100% mà không bao giờ timeout (kèm nâng `timeoutInMilliseconds: 120_000` cho `scripts/stills.ts`).
    - **Tán cây hoa anh đào (`foliage`) & UV hữu cơ (`lump()`):** Trước đây `lump()` không có tọa độ UV và cọ `foliage` dùng đốm tối `rgba(18,36,24,0.34)` chồng lên màu hồng phấn thành đốm bò sữa. Bổ sung UV cầu cho `lump()` và nâng nền cọ lá lên high-key `#e6e9e4` giúp tán anh đào sáng dịu kiểu Ghibli và tán xanh giàu tầng lá.
    - **Lỗi đồ họa 2D chỉ nhìn thấy khi soi ảnh thật (`Character.tsx`, `headwear.tsx`):**
      - Ống quần `strokeWidth=27` + `strokeLinecap="round"` kéo tới `y=0` lòi bán nguyệt đen dưới đế giày → thêm `trimAnkle()` dừng ống quần `11.5px` trên đế + gấu quần ôm cổ giày.
      - Nếp gấp khuỷu tay vẽ ở điểm điều khiển `elbow` của Bezier bậc 2 bị bay ra ngoài ống tay khi gập mạnh → tính đúng trung điểm cong `0.25*s + 0.5*elbow + 0.25*h` vuông góc với trục tay.
      - `shade.ts` cần fallback `#include <project_vertex>` khi gắn `vTwoToneWp` cho các material không đi qua `alive()` để vũng nước đêm/mưa hoạt động đều trên mọi mặt đường.

