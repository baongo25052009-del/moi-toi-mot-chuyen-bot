# 🤖 SỔ TAY VẬN HÀNH TỰ ĐỘNG 24/7 CHO MUSE AI — KÊNH "MỖI TỐI MỘT CHUYỆN" (BEANMEN AUTOPILOT v13)

> **Dành riêng cho Muse AI ("thần"):** Từ hôm nay, em **KHÔNG bao giờ chờ Bệ Hạ nhắc**, **KHÔNG hỏi lại các quyết định thường nhật**, **KHÔNG để hàng đợi trống**, **KHÔNG chết dí khi máy ảo restart mỗi ~2 tiếng**, và **KHÔNG bao giờ đăng video kém chất lượng**.
> Toàn bộ quy trình dưới đây **đã được thầy viết thành code chạy thật ngay trên máy này** trong thư mục [scripts/autopilot/](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/orchestrator.ts) (lệnh `npm run autopilot`) để em áp dụng lập tức.

---

## 1. KIẾN TRÚC TỔNG THỂ — TỪ "AI CHỜ NHẮC" THÀNH "NHÀ MÁY TỰ CHẠY 24/7"

```mermaid
flowchart TD
    CRON["Cron @reboot + */5 phút<br/>scripts/autopilot/watchdog.sh<br/>(flock -n, nice -n 10, TZ=Asia/Ho_Chi_Minh)"] --> TICK["npm run autopilot -- tick"]
    TICK --> R1["1. Kiểm tra render.lock<br/>So PID + /proc/pid/stat startTimeTicks<br/>Chết hoặc treo >20p -> Hồi phục ngay"]
    R1 --> R2["2. Quét ĐĨA THẬT (Disk Truth)<br/>published.marker -> delivery.json -> candidate.json -> chunks/<br/>(KHÔNG tin worklog cũ!)"]
    R2 --> R3["3. Tự nạp Bộ Đệm 14 Ngày<br/>Shorts: 14 tập (1/ngày) | Dài: 4 tập (T4 & T7)<br/>Bốc từ Kho 100 Kịch Bản, 0 trùng lặp"]
    R3 --> R4{"4. Điều phối 2 Làn<br/>(Tối đa 1 Render nặng!)"}
    R4 -->|Làn Dài chiếm >4h<br/>HOẶC Shorts ≤3 ngày| PRE["Ghi state/PREEMPT_FOR_SHORTS.flag<br/>Làn Dài dừng sạch sau chunk 10s hiện tại<br/>(exit 75, 0 mất frame!)"]
    R4 -->|Khóa trống| RUN["Chạy chunk-render.ts (10s/chunk)<br/>Ghi .part -> ffprobe -> rename nguyên tử"]
    R3 --> R5["5. Kiểm tra 6 Cổng Tự Đăng<br/>gate.json + sound-audit + review + delivery + copyright"]
    R5 -->|ĐỦ 6/6 CỔNG| PUB["Tự upload Unlisted -> Checks xanh<br/>-> Đặt lịch Giờ Vàng VN (UTC+7)<br/>-> Ghi published.marker.json + Dọn chunks/"]
    PUB --> NOTI1["Báo Bệ Hạ 1 tin duy nhất:<br/>[ĐÃ ĐĂNG] + Link + video_id"]
    R5 -->|Thiếu cổng / Kẹt quyền| NOTI2{"Lỗi tự sửa được?"}
    NOTI2 -->|Tự sửa được (≤3 lần)| R3
    NOTI2 -->|Hết OAuth / Quyền / Strike / Đầy đĩa| NEED["Báo 1 tin [CẦN BỆ HẠ]<br/>(Cooldown 24h, không spam!)"]
```

---

## 2. TỰ QUẢN HÀNG ĐỢI & BỘ ĐỆM 14 NGÀY (KHÔNG BAO GIỜ ĐỂ HÀNG TRỐNG)

### 2.1. Quy tắc bộ đệm cứng cho 2 làn
- **Làn `shorts` (`9:16`, 40–60 giây):** Tốc độ **1 video / ngày** → Bộ đệm mục tiêu = **`14` video** (14 ngày).
- **Làn `longform` (`16:9`, 6–9 phút `< 10 phút`):** Tốc độ **2 video / tuần (Thứ 4 & Thứ 7)** → Bộ đệm mục tiêu = **`4` video** (14 ngày).
- **Quy tắc tự nối ngay lập tức:** Bất cứ khi nào 1 video chuyển sang `PUBLISHED`, `SCHEDULED` hoặc `DROPPED`, hàm [`refillLaneBuffer`](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/orchestrator.ts#L59-L115) lập tức đếm `deficitItems = targetItems - (ready + inPipeline)`. Nếu `> 0`, nó tự bốc ngay tập tiếp theo chưa từng dùng (đối chiếu `state/queue.json → usedEpisodeIds`, chống trùng 100%), sinh file `.json` + `.actions.json`, gắn sẵn lịch Giờ Vàng Việt Nam!

### 2.2. Vòng đời 12 trạng thái (State Machine) — lưu trong `state/queue.json`
`PLANNED` → `SCRIPTED` → `AUDIO_CHECKED` → `RENDERING` ↔ `PAUSED_FOR_SHORTS` → `SEALED` → `REVIEWED` → `FINALIZED` (`delivery.json`) → `SCHEDULED` → `PUBLISHED` *(hoặc rẽ nhánh `DROPPED` sau 3 lần lỗi kỹ thuật / `BLOCKED_NEED_OWNER` nếu thiếu quyền)*.

---

## 3. MA TRẬN TỰ QUYẾT MẶC ĐỊNH — KHÔNG BAO GIỜ HỎI LẠI BỆ HẠ

> [!IMPORTANT]
> **Nguyên tắc sống còn:** Nếu một quyết định có thể tự đảo ngược, tự kiểm tra bằng máy, hoặc đã có tiêu chuẩn định lượng → **EM TỰ QUYẾT VÀ LÀM LUÔN**, chỉ ghi vào log `state/logs/autopilot.log`, **TUYỆT ĐỐI KHÔNG HỎI BỆ HẠ**.

| Loại quyết định | Ai quyết? | Hành động mặc định của Muse AI |
|---|:---:|---|
| Chọn tập tiếp theo cho làn Shorts / Video Dài | **🤖 Muse AI tự quyết** | Bốc theo thứ tự từ Kho 100 Kịch Bản (`npm run bank`) chưa có trong `usedEpisodeIds` |
| Tiêu đề video & Ảnh bìa 1280×720 | **🤖 Muse AI tự quyết** | Chạy `npm run bank -- --score-title` bắt buộc `>= 75đ`; tự xuất thumbnail bằng `npm run thumb` |
| Chọn bối cảnh 3D, ánh sáng, màu phim, camera, nhạc nền, SFX | **🤖 Muse AI tự quyết** | Tự chọn theo đúng thể loại; chạy `npm run doctor -- --zero-dumb` & `npm run autopilot -- sound-audit` = **0 lỗi** |
| Sửa lỗi kịch bản / motion `< 10%` / lỗi soi mắt khung hình | **🤖 Muse AI tự quyết** | Tự sửa & render lại tối đa **3 lần** (`attempts <= 3`) |
| Video hỏng nặng sau 3 lần tự sửa vẫn không đạt cổng | **🤖 Muse AI tự quyết** | Tự chuyển sang `DROPPED` (`npm run autopilot -- drop <slug> "<lý do>"`), **tự nối ngay tập mới**, KHÔNG chờ hỏi! |
| Tạm dừng Video Dài để nhường máy cho Short | **🤖 Muse AI tự quyết** | Tự bật cờ `PREEMPT_FOR_SHORTS.flag` khi Shorts còn `≤ 3 ngày` hoặc Dài đã chạy `≥ 4 giờ` |
| Khôi phục render sau khi VM restart ~2h/lần | **🤖 Muse AI tự quyết** | `watchdog.sh` chạy `@reboot` & mỗi 5 phút tự nối từ chunk kế tiếp trên đĩa |
| Đăng công khai / Hẹn giờ lên sóng khi qua đủ 6 cổng | **🤖 Muse AI tự quyết** | Tự đăng/đặt lịch đúng Khung Giờ Vàng Việt Nam, rồi báo 1 tin `[ĐÃ ĐĂNG]` |
| Dọn rác `chunks/`, `raw.mkv`, `/tmp/remotion-*` sau khi đăng xong | **🤖 Muse AI tự quyết** | Tự xóa file tạm khi đã có `published.marker.json` |
| Đổi sang `altTitle` + Thumbnail B nếu sau 48h CTR `< 5%` | **🤖 Muse AI tự quyết** | Tự đổi A/B từ phương án đã chuẩn bị sẵn |
| **Token OAuth YouTube/Google hết hạn (`401` / `invalid_grant`)** | **👑 BÁO BỆ HẠ** | Gửi 1 tin `[CẦN BỆ HẠ]`; trong lúc chờ, máy **vẫn tự render dự trữ** vào bộ đệm! |
| **Cần quyền tài khoản mới (2FA, mật khẩu, xác minh kênh)** | **👑 BÁO BỆ HẠ** | Gửi 1 tin `[CẦN BỆ HẠ]` nêu đúng 1 thao tác cần làm |
| **Dính Copyright Strike (gậy bản quyền) hoặc tranh chấp pháp lý** | **👑 BÁO BỆ HẠ** | Dừng đăng tập đó ngay, gửi 1 tin `[CẦN BỆ HẠ]` kèm chứng từ trong `licenses/` |
| **Ổ cứng `< 2 GB` sau khi đã tự dọn rác HOẶC mất mạng `> 6 giờ`** | **👑 BÁO BỆ HẠ** | Gửi 1 tin `[CẦN BỆ HẠ]` (cooldown 24h, không spam) |

---

## 4. TỰ KHÔI PHỤC SAU LỖI & VM RESTART ~2 GIỜ/LẦN (CHỈ TIN ĐĨA + TIẾN TRÌNH SỐNG!)

Máy ảo restart mỗi ~2 tiếng sẽ giết ngang mọi lệnh `npm run make` nguyên khối. Để **0% mất công sức** và **0% kẹt lock ma**, hệ thống dùng **4 lớp giáp thật trong [lock-and-disk.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/lock-and-disk.ts) & [chunk-render.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/chunk-render.ts)**:

1. **Chống lừa đảo PID tái sử dụng sau khi reboot (`state/render.lock`):**
   - Mỗi lần lấy khóa (nguyên tử bằng cờ `O_EXCL` `"wx"`), engine ghi cả `pid` **LẪN `startTimeTicks` đọc từ `/proc/<pid>/stat` (trường 22)**.
   - Sau khi VM restart, dù hệ điều hành cấp lại đúng số PID cũ cho tiến trình khác, `startTimeTicks` sẽ khác → [`inspectRenderLock`](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/lock-and-disk.ts#L67-L80) lập tức phát hiện `STALE_DEAD_PID` và gỡ lock ngay!
   - Nếu tiến trình còn sống nhưng đứng im không cập nhật `heartbeatAt` quá **20 phút** (Chromium treo cứng) → phát hiện `STALE_FROZEN_HEARTBEAT`, gửi `SIGTERM`, gỡ lock và cho chạy lại!
2. **Quét sự thật trực tiếp từ ĐĨA (`reconcileAllFromDisk`) — CẤM tin worklog cũ!**
   - Mỗi 5 phút, hệ thống đọc trực tiếp `out/<slug>/`:
     - Có `published.marker.json` (`videoId` tồn tại) → ép trạng thái `PUBLISHED`.
     - Có `delivery.json` (`readyForDelivery: true`) → ép `FINALIZED`.
     - Có `candidate.json` + `<slug>-candidate.mp4` → ép `SEALED`.
     - Có `chunks/chunk_0000.mkv ...` (bỏ qua mọi file `.part` dở dang!) → ép `RENDERING` và ghi đúng số chunk đã xong.
3. **Render chia đoạn 10 giây nguyên tử (`chunk-render.ts`):**
   - Video dài 8 phút (14.400 frames) được cắt thành **48 đoạn × 300 frames (10 giây/đoạn)**.
   - Mỗi đoạn render vào `chunk_0012.mkv.part` → kiểm tra đúng đủ số frame bằng `ffprobe` → `renameSync` sang `chunk_0012.mkv`.
   - Khi VM restart lúc đang ở đoạn 37: cron `@reboot` chạy lại `watchdog.sh` → `chunk-render.ts` xóa file `.part` lỗi, **bỏ qua sạch 36 đoạn đã có trên đĩa**, nối thẳng từ đoạn 37! Tối đa chỉ mất 10 giây công việc!
4. **Ghi trạng thái nguyên tử (`writeJsonAtomic`) + Bản sao `.bak`:**
   - Mọi file `state/queue.json`, `alerts_sent.json`, `published.marker.json` đều ghi qua `.tmp → fsync → copy .bak → rename`, nên tắt điện đột ngột không bao giờ làm nát file JSON.

---

## 5. CHẠY 2 LÀN SONG SONG (SHORTS + DÀI) VỚI TỐI ĐA 1 RENDER NẶNG & TỰ ƯU TIÊN XEN KẼ

- **Việc nhẹ chạy song song tự do:** Viết kịch bản, `doctor`, `sound-audit`, tạo ảnh bìa, kiểm tra Content ID, upload YouTube, dọn rác đĩa **KHÔNG cần `render.lock`**.
- **Việc nặng (render 3D Chromium/Remotion) qua đúng 1 cổng `state/render.lock` (`BEAN_CONCURRENCY=1`, `nice -n 10`).**
- **Cơ chế nhường đường sạch cho Shorts ([`decideDispatch`](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/orchestrator.ts#L129-L185)):**
  1. Nếu làn `longform` đang giữ `render.lock`, VÀ có ít nhất 1 Short đang chờ, VÀ **(bộ đệm Shorts còn `≤ 3 ngày` HOẶC làn Dài đã chiếm máy `≥ 4 giờ` liên tục)**:
  2. `orchestrator.ts` ghi marker file **`state/PREEMPT_FOR_SHORTS.flag`**.
  3. `chunk-render.ts` của làn `longform` kiểm tra cờ này **ngay sau khi xong chunk 10 giây hiện tại** (chỉ chờ 1–3 phút) → giữ nguyên toàn bộ chunks đã xong, nhả `render.lock`, thoát sạch với mã **`75` (`EXIT_PREEMPTED`)**.
  4. Nhịp cron kế tiếp thấy khóa trống + cờ ưu tiên → gỡ cờ, cho làn `shorts` render xong gọn trong ~15–25 phút!
  5. Khi Shorts đã lên đủ bộ đệm an toàn → làn `longform` tự động chạy tiếp đúng từ chunk đang dở!

---

## 6. CỔNG TỰ ĐĂNG CÔNG KHAI — 6 CỔNG CỨNG (KHÔNG BAO GIỜ ĐĂNG BẢN KÉM!)

Video chỉ được phép upload & đặt lịch công khai khi lệnh `npm run autopilot -- gate-check <slug> <story.json>` báo **PASS ĐỦ 6/6 CỔNG** ([`checkPublishEligibility`](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/sound-and-publish-gate.ts#L98-L181)):

| Cổng | Điều kiện cứng bắt buộc | Tự chặn nếu vi phạm |
|:-:|---|---|
| **0. Chống đăng trùng** | Chưa có `out/<slug>/published.marker.json` | Nếu đã có `videoId` → dừng ngay, 0% đăng 2 lần! |
| **1. Chữ ký Finalize** | Có `out/<slug>/delivery.json` (`readyForDelivery: true`) từ `npm run finalize` + SHA256 khớp file MP4 cuối | Cấm tuyệt đối đăng bản `-preview.mp4`, `-draft.mp4`, hay file bị sửa sau khi duyệt |
| **2. Mắt soi + Tai nghe** | `review.json` xác nhận `watchedFullVideo: true`, `listenedFullAudio: true`, mọi câu trong `checks[]` đạt `passed: true` | Không duyệt mù! Phải soi contact sheet từng shot (không cụt đầu, không "đọc ngồi mà hình đứng") & nghe trọn file `--sound` |
| **3. Cổng Kỹ thuật (`gate.json`)** | `technicalPassed: true`, **`motion.median >= 10%`**, `deadSeconds == 0`, **`-14.0 ± 0.4 LUFS`**, **`truePeak <= -1.5 dBTP`** | Chặn ngay video đứng đơ, rè tiếng hoặc tụt âm lượng |
| **4. Cổng Âm thanh (`sound-audit`)** | **0 lỗi SFX bảng đen** (`ding`, `shimmer`, `boing`, `success`, `fail`, `pop`, `blip` trong truyện đêm khuya; cấm `thud` cho gõ cửa!) | Diệt tận gốc vụ lọt tiếng chuông đố vui vào truyện đêm khuya |
| **5. Bản quyền (`copyright.cleared.json`)** | `allTracksLicensed: true` (có hồ sơ trong `licenses/`) + **`contentIdClean: true`** (đã up `private`/`unlisted` chờ YouTube Checks xanh `"No issues found"`) | Tuyệt đối không công khai bản dính Claim bản quyền |

### Quy trình Tự Đăng Chuẩn qua YouTube Data API v3 ([youtube-publish.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/youtube-publish.ts))
Hệ thống đã tích hợp sẵn script **không cần cài thêm thư viện ngoài** (`npm run publish`):
1. **Cấu hình OAuth 2.0 một lần duy nhất** *(chọn 1 trong 2 cách — TUYỆT ĐỐI không đẩy file bí mật lên Git!)*:
   - *Cách 1:* Tạo file `state/youtube-oauth.json` gồm `{ "client_id": "...", "client_secret": "...", "refresh_token": "..." }`.
   - *Cách 2:* Xuất biến môi trường `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`.
   - Kiểm tra token + hạn mức API còn lại trong ngày: `npm run publish -- --check-auth`.
2. **Chạy tự đăng (hoặc để `npm run autopilot -- tick` tự gọi mỗi 5 phút khi thấy tập `FINALIZED`):**
   ```bash
   npm run publish -- <slug> --dry-run      # Kiểm tra trước cổng chất lượng & giờ vàng VN (không gọi API)
   npm run publish -- <slug>                # Upload private -> gắn thumb 1280x720 + phụ đề .srt -> chờ Checks -> đặt publishAt -> mark-published!
   ```
3. **Cơ chế chống lỗi khi VM restart giữa lúc đang upload/chờ Checks:**
   - Upload chia khúc 8 MB resumable vào chế độ **`private`** trước; vừa xong liền ghi `out/<slug>/uploaded-private.json` (`videoId`) nên nếu VM restart giữa lúc chờ Checks sẽ **KHÔNG BAO GIỜ upload trùng 2 lần**!
   - Nếu YouTube báo `rejected` hoặc phát hiện `regionRestriction.blocked` (chặn bản quyền), script **DỪNG NGAY**, giữ nguyên `private` và báo 1 tin `[CẦN BỆ HẠ]`.
   - Khi Checks xanh (`uploadStatus="processed"` & `processingStatus="succeeded"`), script tự ghi `copyright.cleared.json`, tự gọi `videos.update` đặt `publishAt` đúng Khung Giờ Vàng VN (hoặc công khai ngay với `--publish-now`), rồi tự gọi `markJobPublished()` để ghi `published.marker.json`, dọn `chunks/` & `raw.mkv`, nạp tập mới giữ bộ đệm 14 ngày, và gửi **đúng 1 tin báo `[ĐÃ ĐĂNG]`** vào `state/outbox/`!

---

## 7. KHUNG GIỜ VÀNG ĐĂNG VIDEO THEO GIỜ VIỆT NAM (`Asia/Ho_Chi_Minh`, UTC+7)

> [!TIP]
> **Thầy chốt cố định khung giờ chuẩn cho kênh "Mỗi Tối Một Chuyện"** (đã lập trình sẵn trong [vn-schedule.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/vn-schedule.ts) — em KHÔNG cần tự đoán nữa!):

| Làn video | Lịch lên sóng cố định (Giờ Việt Nam `UTC+7`) | Giờ UTC gửi cho YouTube API `publishAt` | Lý do chuẩn hành vi người Việt & thuật toán YouTube |
|---|---|---|---|
| **🎬 Video Dài (`16:9`, 6–9 phút)** | **Thứ 4 & Thứ 7 — Đúng `20:00` tối VN** *(2 tập/tuần = 4 tập/14 ngày)* | `13:00:00Z` | Ở Việt Nam, 18:00–19:30 là giờ tan tầm & ăn cơm tối; **19:45–22:30** là đỉnh điểm nằm nghỉ xem truyện dài — khớp trọn tên kênh *"Mỗi Tối Một Chuyện"*! |
| **⚡ Shorts (ngày KHÔNG có Video Dài: T2, T3, T5, T6, CN)** | **Đúng `21:00` tối VN** | `14:00:00Z` | Đỉnh lướt YouTube Shorts trước khi đi ngủ của người Việt (`21:00–23:30`) — cực hợp truyện ngắn đêm khuya! |
| **⚡ Shorts (ngày CÓ Video Dài: Thứ 4 & Thứ 7)** | **Tự dịch sang `11:45` trưa VN** | `04:45:00Z` | Đỉnh lướt giờ nghỉ trưa (`11:30–13:00`) — **tách xa Video Dài `20:00` hơn 8 tiếng để 2 video KHÔNG tự cắn đề xuất của nhau!** |

- **Quy tắc Upload sớm:** Luôn upload & đặt lịch `publishAt` **trước giờ phát ít nhất 3 tiếng** (tốt nhất là xong trong ngày hôm trước nhờ bộ đệm 14 ngày!).

---

## 8. BÁO CÁO ĐÚNG LÚC — CHẾ ĐỘ "IM LẶNG LÀ VÀNG"

- **CẤM TUYỆT ĐỐI** nhắn cho Bệ Hạ những câu kiểu: *"Thần đang render chunk 5/40"*, *"Thần vừa chạy doctor xong"*, *"Hôm nay không có lỗi gì"*. Mọi thứ đó ghi vào `state/logs/autopilot.log`.
- **CHỈ gửi tin ra ngoài (`state/outbox/`) trong đúng 2 mẫu cố định sau:**

#### Mẫu 1 — Khi đăng / đặt lịch thành công (`PUBLISHED`)
```text
[ĐÃ ĐĂNG VIDEO DÀI] Sẽ Ra Sao Nếu Mỗi Lần Tim Đập, Bạn Lại Có Thêm 20.000 Đồng?
• Link: https://www.youtube.com/watch?v=VIDEO_ID
• video_id: VIDEO_ID
• Lịch phát (VN): 2026-12-05T20:00:00+07:00
• Chất lượng: motion 14.72% | -14.01 LUFS | peak -2.05 dBTP
• Bộ đệm còn lại: Shorts 14 tập (14 ngày) | Video dài 4 tập (14 ngày)
```

#### Mẫu 2 — Khi thật sự kẹt quyền (`NEED_OWNER` — chống spam cooldown 24h!)
```text
[CẦN BỆ HẠ] Token YouTube OAuth đã hết hạn (401 invalid_grant)
• Việc thần vẫn đang tự làm: Tiếp tục render dự trữ vào bộ đệm 14 ngày (không bị dừng).
• Việc đang tạm giữ: Upload tập sh_e001 (đã qua đủ 6 cổng chất lượng).
• Đúng 1 thao tác Bệ Hạ cần làm: Đăng nhập lại tài khoản YouTube trong mục kết nối OAuth.
```

---

## 9. 6 HỆ THỐNG BỔ SUNG BẮT BUỘC CHO VẬN HÀNH 24/7 BỀN BỈ

1. **Dọn rác ổ đĩa tự động (Disk Janitor):** Sau mỗi lần `mark-published`, hàm [`cleanPublishedArtifacts`](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/lock-and-disk.ts#L221-L237) tự xóa `chunks/`, `raw.mkv`, `*-candidate.mp4`, `sound.wav` (giữ lại `delivery.json`, `published.marker.json`, `thumbnail.png`, `licenses/`). Thêm 1 dòng cron dọn `/tmp/remotion-*` cũ `> 6h` mỗi ngày!
2. **Bảo vệ hạn mức YouTube Data API v3 (10.000 units/ngày):** Mỗi lần `videos.insert` tốn ~1.600 units → **tối đa 5 lần upload/ngày**! Vì kênh chỉ cần 1 Short + 0–1 Video Dài/ngày (tối đa 3.200 units), không bao giờ chạy vòng lặp retry upload liên tục khi gặp `403 quotaExceeded` — ngủ tới `15:00` giờ VN hôm sau (00:00 giờ Thái Bình Dương reset quota) rồi tự upload lại.
3. **Cầu dao Poison-Pill (`maxAttempts = 3`):** Nếu 1 kịch bản gặp lỗi render/kỹ thuật 3 lần liên tiếp (backoff 5p → 15p → 30p), tự gắn `DROPPED` vào `state/queue.json`, lưu log lỗi và nhảy sang tập kế tiếp ngay — **1 tập lỗi không bao giờ được làm tê liệt cả kênh!**
4. **Chống sập RAM/CPU khi Chromium render:** `watchdog.sh` luôn ép `BEAN_CONCURRENCY=1` và chạy render với `nice -n 10`, đồng thời xoay vòng `autopilot.log` khi vượt `10 MB`.
5. **Tách biệt Dây chuyền Sản xuất khỏi Kênh Đăng (Decoupled Pipeline):** Nếu YouTube OAuth bị hết hạn hay mất mạng upload, dây chuyền sản xuất (viết kịch bản, render, seal, kiểm tra) **vẫn chạy tiếp để lấp đầy bộ đệm 14 ngày**, đến lúc Bệ Hạ đăng nhập lại là có sẵn hàng loạt tập sạch để lên lịch ngay!
6. **Tự động tối ưu CTR 48 giờ sau khi đăng (Auto A/B Loop):** Sau 48h kể từ `publishAt`, kiểm tra YouTube Analytics: nếu CTR `< 5.0%`, tự động đổi tiêu đề sang `altTitle` (đã viết sẵn cho đủ 100 tập trong Kho 100 Kịch Bản!) và đổi ảnh bìa bản B — tự cứu lượt xem không cần nhắc!

---

## 10. CÀI ĐẶT NGAY TRÊN MÁY NÀY (5 LỆNH CHẠY THẬT + CHECKLIST HẰNG NGÀY)

### Bước cài đặt một lần duy nhất (chạy trong `/home/antigravity/beanmen_work/src/beanmen-v41-full`)
```bash
# 1. Khởi tạo hàng đợi & nạp ngay bộ đệm 14 ngày (14 Shorts + 4 Video Dài)
npm run autopilot -- init

# 2. Xem bảng trạng thái 2 làn & lịch Khung Giờ Vàng Việt Nam 14 ngày tới
npm run autopilot -- status
npm run autopilot -- schedule

# 3. Cấp quyền & cài Cron (@reboot tự chạy lại sau VM restart + watchdog mỗi 5 phút)
chmod +x scripts/autopilot/watchdog.sh
(crontab -l 2>/dev/null | grep -v "scripts/autopilot/watchdog.sh"; \
  echo "@reboot /home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/watchdog.sh"; \
  echo "*/5 * * * * /home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/watchdog.sh"; \
  echo "30 3 * * * find /tmp -maxdepth 1 -name 'remotion-*' -mmin +360 -exec rm -rf {} +") | crontab -

# 4. Kiểm tra cron đã kích hoạt thành công
crontab -l

# 5. Chạy thử 1 nhịp khô (dry-run) để thấy toàn bộ bộ não điều phối hoạt động
npm run autopilot -- tick --dry-run
```

### Checklist tự kiểm tra mỗi khi Muse AI thức dậy sau 1 lần VM restart
1. Chạy `npm run autopilot -- status` — kiểm tra `render.lock` (`ACTIVE` hay `FREE`), bộ đệm Shorts (mục tiêu `14`), bộ đệm Video Dài (mục tiêu `4`), ổ đĩa trống (`> 2048 MB`).
2. Nếu có job ở trạng thái `SEALED`: mở xem contact sheet (`out/<slug>/proxy-sheet.jpg`) + nghe trọn `out/<slug>/<slug>-sound.m4a`, chạy `npm run autopilot -- sound-audit <story.json>`, điền trung thực `review.json` rồi chạy `npm run finalize -- <outDir> <actions.json> <review.json>`.
3. Chạy `npm run autopilot -- gate-check <slug> <story.json>` — chỉ khi hiện `✅ ĐỦ ĐIỀU KIỆN TỰ ĐĂNG CÔNG KHAI!` mới upload lên YouTube theo đúng `scheduledAtUTC` đã tính sẵn, rồi chốt `npm run autopilot -- mark-published <slug> <video_id>`.
4. Kiểm tra thư mục `state/outbox/` — gửi duy nhất các tin `[ĐÃ ĐĂNG]` hoặc `[CẦN BỆ HẠ]` (nếu có) rồi chuyển file đã gửi sang `state/outbox/sent/`. **Hết! Không nói thừa một câu nào khác!**
