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
  1. **Cấm làm lặp lại chủ đề Crush / Tình yêu / Hẹn hò.** Xoay vòng sáng tạo: **Kinh dị đêm khuya → Khoa học viễn tưởng → Giả tưởng "Sẽ Ra Sao Nếu"**.
  2. **Không lặp lại các chủ đề đã làm / đã lấy ví dụ:** *mất trọng lực 24h*, *kim loại biến mất 24h*, *2.000đ mỗi lời nói dối*, *thí nghiệm 100 tỷ*, *thời gian sống còn lại*, *IQ vô cực*, *giàu như Elon Musk*, *IQ 1000 vs EQ 1000*, *tầng 13 lúc 3 giờ sáng (`U7xPranEsUE`)*, *mỗi nhịp tim +20.000đ (`wEBwtzSe_qw`)*, *mật mã thí nghiệm phòng 44 (`dJbE_1K8Sac`)*.
  3. **Phong cách hình ảnh (tham khảo kênh Ricks Clips):**
     - `cleanMode: true`: **KHÔNG đốt phụ đề vào video**, **KHÔNG chèn khung chữ/bảng chữ quá nhiều**. Luôn tải phụ đề rời Tiếng Việt (`.srt`) lên YouTube qua `captions.insert`.
     - Ưu tiên định dạng **Shorts dọc `9:16` (`720×1280`, ~45–55 giây)** vì dữ liệu thực cho thấy Shorts đạt 1.200–9.228 view/video, còn video dài mới chỉ đạt ~10 view trên kênh 23 sub.
  4. **Hành động phải khớp 1:1 với lời kể:**
     - Nhân vật thực sự làm động tác đang kể (*với tay, nắm, kéo, đẩy, cầm, buông, ném, nhấn nút, mở/đóng cửa, bám, bước đi không trượt chân, trôi, rơi, va chạm, trao đồ, xoay camera...*) theo đủ 3 nhịp: **Chuẩn bị → Tiếp xúc → Kết quả**, khóa theo mốc từ của giọng đọc thật (sai số < 0,2–0,3s).
     - Không thay cảnh khó bằng nhân vật đứng vung tay nói chung chung hay rung màn hình.
     - Không để nhân vật đi xuyên vật thể/bệ nút/xe cộ, không để cửa lơ lửng không dính tường, đủ đúng số nhân vật mà lời kể nhắc tới.
  5. **Bảo toàn dữ liệu cũ:** Không ghi đè video cũ và **không tự ý xóa video cũ trên YouTube** (trên kênh có 1 video tải lỗi cũ `PunKd1IU5ys` dài `0 giây / 0 view` trùng tên *Tiếng Chuông Dưới Mộ* — chỉ nhắc chủ kênh tự xóa).
  6. **Chi phí bắt buộc: 0 đồng ($0/tháng):** Chạy hoàn toàn trên GitHub Actions + API miễn phí (Gemini Free / Groq Free + `edge-tts` 0đ + YouTube Data API v3 miễn phí 10.000 quota/ngày).

---

## 2. KIẾN TRÚC MÃ NGUỒN BEANMEN v16 + TỐI ƯU 0-VND CI (ĐÃ KIỂM CHỨNG)

Bộ mã nguồn đã được nâng cấp qua các đợt **v14 → v15 → v16 → 0-VND CI Production Fixes** (`npx tsc --noEmit` = **0 lỗi**, `npm test` = **135/135 PASS**):

### A. Hệ thống sự kiện nhân–quả & đồng bộ giọng đọc (`src/events/`)
- **`src/events/schema.ts`**, **`resolver.ts`**, **`kinematics.ts`**, **`validator.ts`**: chuỗi sự kiện nhân–quả gắn mốc từ TTS (`maxSyncError <= 20ms`), né vật thể `computeWalkDetourZ`, chống trượt chân `walkDist`, kiểm tra va chạm dày mỗi 4 frame (`v16:BODY_PROP_CLIPPING`, `ACTOR_OVERLAP`) và khớp nội dung lời kể (`--zero-dumb`).

### B. Đồ họa 3D & tối ưu tốc độ render CPU SwiftShader (`src/location3d/`, `src/character/`, `src/scene/`)
- **`src/location3d/articulate.ts`**: tự động gắn cửa sát tường/trần + khớp động cho `security_cam_3d`, `cable_run_3d`, `speaker_3d`, `monitor_wall_3d`, `invitation_card_3d`, `glint`.
- **Tối ưu render 2-vCPU SwiftShader (~3× nhanh hơn, giảm từ >130 phút xuống ~48 phút/video):**
  - `src/location3d/shade.ts`: bỏ tính lại ánh sáng Phong/Lambert mặc định của Three.js bị `twoTone` ghi đè.
  - `src/location3d/Location3D.tsx`: `SkyDome` `renderOrder=10` (early-Z), `isSoftwareWebGL(gl)` hạ shadow map `1024` PCF và giới hạn anisotropy `<= 2` trên CPU.
  - `src/location3d/PostChain.tsx`, `Scene3D.tsx`, `ink.ts`, `BillboardProbe.tsx`: tắt MSAA thừa trên SwiftShader, bloom 1/4-res sau `setSize`, `InkPass` dùng `UnsignedByteType` + bỏ pass copy thừa + fast-path pixel không có viền, cache SVG nhân vật không đổi.
- **Đủ 65/65 SFX (`scripts/gen_audio_assets.py` + `scripts/prepare.ts`, `AUDIO_VERSION="4"`):** đã bổ sung tổng hợp `shutter`, `meow`, `bark` và kiểm tra fail-fast sau khi tạo thư viện âm thanh.

### C. Bộ Bot Tự Động 0 Đồng (`scripts/autopilot/` & `.github/workflows/`)
- **`scripts/autopilot/zero-cost-agent.ts`** (`npm run agent:zero`):
  - Xoay vòng `horror → scifi → whatif`, tự chặn chủ đề crush & toàn bộ chủ đề đã xuất bản.
  - Chuỗi model AI miễn phí: `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite` (+ retry 503/timeout, 4 vòng tự sửa lỗi, `normalizeRawAiStory`, `validateStoryComplete` kiểm tra Schema + Zero-Dumb + Sound-Audit + Preflight trước khi render).
  - Tự chọn `concurrency=1` trên runner 2-vCPU, render nội bộ `540p` → upscale Lanczos HD `720×1280` trong `chunk-render.ts`, xuất phụ đề tiếng Việt rời `.srt` (`scripts/autopilot/srt.ts`), kiểm định `quality-gate.ts`, trích thumbnail `1280×720`, gắn playlist thật (`PL...` 13+ ký tự), hẹn lịch khung giờ vàng VN.
- **`scripts/autopilot/youtube-upload-direct.ts`**: resumable 8 MB/chunk (retry 5xx + timeout), tự fallback `videos.update` nếu `publishAt` bị từ chối lúc init, gắn `.srt` qua `captions.insert`, bỏ gọi `commentThreads.insert` khi video còn `private`.
- **`.github/workflows/daily-youtube-autopilot.yml`**: chạy hàng ngày `07:00 UTC` (**14:00 VN**), `timeout-minutes: 120`, lưu MP4 + Thumbnail + SRT vào Artifacts 7 ngày, commit `state/published-history.json`, `state/playlists.json`, `stories/auto-*.json` với retry `git pull --rebase`.
- **`.github/workflows/post-publish-engagement.yml`**: chạy sau các khung giờ vàng (`19:05`, `20:35`, `21:05`, `11:20 CN` giờ VN) để tự đăng bình luận kéo tương tác sau khi video chuyển sang `public`.

---

## 3. DỮ LIỆU THẬT & TRẠNG THÁI KÊNH YOUTUBE (CẬP NHẬT 09/12/2026)

### A. Playlist công khai trên kênh (`state/playlists.json`)
- `PLZ5lEXIkKfG8` — *👻 Truyện Kinh Dị & Bí Ẩn Đêm Khuya — Hoạt Hình 3D*
- `PLRQ_J2MbCpG4` — *🤯 Sẽ Ra Sao Nếu? — Hoạt Hình Giả Tưởng Kịch Tính*
- `PLZUvwKMGd7mQ` — *🔥 Hoạt Hình 3D Ngắn Xem Là Cuốn — Mỗi Tối Một Chuyện #Shorts*

### B. Khung giờ vàng đã chứng minh từ số liệu kênh
- **20:30 VN (Kinh dị mọi ngày & Thứ 4 / Thứ 6):** Top 1 kênh (`RIAo6I_WE9U`) đạt 9.228 view.
- **19:00 VN (Thứ 2, 3, 5, 7 — Sci-Fi / What-If):** Top 2 kênh (`_N5U1WTH8H0`) đạt 4.770 view.
- **11:15 trưa VN (Chủ Nhật — Sci-Fi / What-If):** `KfIfgGFWuY4` đạt 2.103 view.

### C. Lịch sử video mới nhất (đã ghi đồng bộ trong `state/published-history.json`)
- **`U7xPranEsUE`** (*Đừng Bấm Tầng 13 Lúc 3 Giờ Sáng... #shorts*, `horror`): **Đã công khai `20:30` 09/12/2026**, đã có bình luận chủ kênh (`UgzTZj04PnBMs7q5F4N4AaABAg`, `commentPosted: true`).
- **`wEBwtzSe_qw`** (*Sẽ Ra Sao Nếu Mỗi Lần Tim Đập, Bạn Lại Có Thêm 20.000 Đồng?*, `whatif` long-form 5p38s): Hẹn công khai **20:00 Thứ Năm, 10/12/2026** (`2026-12-10T13:00:00.000Z`, `commentPosted: true`).
- **`dJbE_1K8Sac`** (*Mật Mã Thí Nghiệm Phòng Bốn Mươi Tư #shorts*, `scifi` 38.37s HD 720×1280 — chạy thật thành công ở GitHub Actions run `48305163116`, `48m26s`, FLOOR PASS 100%, SRT đã upload): Hẹn công khai **19:00 Thứ Năm, 10/12/2026** (`2026-12-10T12:00:00Z`, `commentPosted: false` — chờ tự đăng bình luận sau khi công khai).
  - *Lưu ý:* `dJbE_1K8Sac` (19:00 10/12) và `wEBwtzSe_qw` (20:00 10/12) nằm cùng tối Thứ Năm 10/12 — chủ kênh có thể dời `dJbE_1K8Sac` sang `20:30 Thứ Sáu 11/12` trong YouTube Studio nếu muốn tránh trùng tối. Video tự động tiếp theo sẽ tự xếp từ **11/12/2026** trở đi.

### D. Lưu ý tài khoản YouTube & Google Cloud
- Kênh chưa xác minh số điện thoại trong YouTube Studio nên `thumbnails.set` trả `403` (bot tự bỏ qua nhẹ nhàng, Shorts vẫn lấy ảnh khung hình tự động).
- Google Cloud `moi-toi-mot-chuyen-uploader`: đảm bảo *OAuth Consent Screen* ở trạng thái **Production** để `YT_REFRESH_TOKEN` không hết hạn sau 7 ngày.
- Video cũ tải lỗi trên kênh `PunKd1IU5ys` (0s / 0 view, trùng tên *Tiếng Chuông Dưới Mộ*) chỉ nhắc chủ kênh tự xóa, bot không tự xóa.
