# 🛡️ QUY TRÌNH ZERO-DUMB-BUGS & TỰ KIỂM LỖI TRƯỚC KHI GIAO VIDEO — BEANMEN v10

> **Dành cho Muse AI:** Người xem KHÔNG rảnh làm QA kiểm lỗi hộ bạn mãi! Tài liệu này khóa chặt **từ trong code engine** lẫn **quy trình tự rà lỗi 5 bước** để bạn **KHÔNG BAO GIỜ** lặp lại lỗi ngớ ngẩn kiểu *"lời đọc ngồi mà hình lại đứng"* nữa.

---

## 🔬 1. GIẢI PHẪU LỖI "ĐỌC NGỒI MÀ HÌNH ĐỨNG" & CÁCH v10 DIỆT TẬN GỐC

### Tại sao trưa nay B02 bị lỗi nhân vật đứng phắt dậy trên xe buýt?
- Bạn đặt ban đầu `pose: "sit"` (cho Quân) và `pose: "drive"` (cho Bác Tài) — tưởng là ổn!
- Nhưng giữa câu bạn đặt `beats` đổi sang `pose: "think"`, `"talk"`, `"shrug"`, `"rubEyes"`, `"lookL"`, `"lookR"`, `"nod"`, `"hold"`.
- Trong engine v9 cũ, mọi pose tay đó đều mang chân đứng thẳng (`drop: 0`) -> **chỉ cần beat kích hoạt là cả Quân lẫn Bác Tài nhảy dựng đứng thẳng lên giữa xe buýt đang chạy!**
- File `ngu-quen-tren-xe-buyt.actions.json` của bạn còn ghi nhầm `action: "stand"` cho gần như toàn bộ cảnh ngồi, nên máy kiểm tra tưởng đứng là đúng!

### Beanmen v10 đã khóa vĩnh viễn ở 2 tầng:
1. **Tầng Engine (`src/scene/actorState.ts` + `src/character/poses.ts` + `ActorSchema.seated`):**
   - Bất kỳ nhân vật nào bắt đầu bằng `sit` / `sitLow` / `drive` / `leanBack` **HOẶC** có `"seated": true` sẽ **TỰ ĐỘNG KHÓA TƯ THẾ NGỒI** (chân gập ngồi + độ cao `drop = 58` / `105`) xuyên suốt mọi beat cử chỉ tay (`talk`, `think`, `shrug`, `rubEyes`, `lookL`, `lookR`, `nod`, `hold`, `eat`, `checkWatch`, `jawDrop`, `takeNotes`, `pointUp`...).
   - Nhân vật CHỈ đứng dậy khi bạn chủ động đặt beat đứng/đi/chạy thật (`stand`, `walk`, `run`, `shockJump`...).
2. **Tầng Cổng Gác Tự Động (`npx tsx scripts/story-doctor.ts --zero-dumb`):**
   - Tự quét 7 lỗi ngớ ngẩn chết người trước khi render — chỉ cần còn **1 lỗi đỏ (error)** là trả exit code 1, CẤM render!

---

## 🚨 2. DANH SÁCH 7 LỖI NGỚ NGẨN CẤM MẮC (ZERO-DUMB-BUG CHECKLIST)

| # | Lỗi ngớ ngẩn hay gặp | Cách nhận diện | Cách sửa chuẩn v10 |
|---|---|---|---|
| **1** | **Đọc "ngồi" mà hình lại đứng** | Lời có *ngồi / ghế / lái xe / ngả lưng* nhưng actor dùng `stand`/`talk` hoặc beat gọi `stand` | Đặt `pose: "sit"`/`"drive"`/`"leanBack"` **VÀ** thêm `"seated": true` trên actor. |
| **2** | **Đọc "đứng / chạy / bước" mà hình ngồi** | Lời nói *đứng chờ / chạy / đi bộ* mà toàn bộ actor bị kẹt pose ngồi | Đổi sang `stand` / `walk` / `run` + `moveTo` (hoặc beat đứng dậy). |
| **3** | **Shot 0 nhắc nhân vật mà màn hình trống (`actors: []`)** | Lời Shot 0 nói tên người (*"Anh Quân..."*) nhưng không đặt nhân vật nào trong cảnh (lỗi B02 S0!) | Shot 0 PHẢI có nhân vật chính đang diễn hành động mạnh ngay frame 0! |
| **4** | **Đọc cầm/đưa/soi đồ mà tay không** | Lời nói *cầm tô hủ tiếu / soi đèn / cầm kính lúp* nhưng `holding` trống | Gắn `holding: "phobowl"` / `"lantern"` / `"magnifier"` ngay trên actor hoặc beat `holding`. |
| **5** | **Quay lưng khi nói chuyện / quay lưng với vô lăng** | `bactai` ở `x: 0.70` `facing: "left"` trong khi `steeringwheel` ở `x: 0.82` sau lưng! (lỗi B02 S1–S7!) | Tài xế ở `x: 0.70`, `facing: "right"` hướng thẳng về `steeringwheel` ở `x: 0.85, z: 0.45`. Hai người nói chuyện phải quay mặt vào nhau (`left` bên phải, `right` bên trái). |
| **6** | **Có lời thoại trực tiếp mà miệng ngậm im** | Lời có dấu `:` (`"Bác hỏi: ..."`) nhưng quên đặt `quote` hoặc `talking: true` | Luôn thêm `"quote": "<actor_id>"` trên shot (và `"talking": true` trên người nói). |
| **7** | **Tắt sạch âm thanh (`noTransitionSfx: true` + `sfx: []`) & vật đè nhau** | Cả phim im ắng như phim câm; hoặc `bench` có `z: 0.50` bằng actor `z: 0.50` cắt ngang bụng | Đặt `"noTransitionSfx": false`, chèn 6–12 SFX thật; luôn đặt ghế ở `z = actor.z - 0.06` (`0.43` khi actor `0.50`). |

---

## ✅ 3. QUY TRÌNH 5 BƯỚC TỰ KIỂM LỖI BẮT BUỘC (KHÔNG ĐƯỢC BỎ BƯỚC NÀO!)

Trước khi gửi BẤT KỲ video nào cho người xem, Muse AI **BẮT BUỘC** chạy đúng 5 bước này theo thứ tự:

```bash
# BƯỚC 1 — Chấm kịch bản (Hook 3s, Show-Don't-Tell, Cấm kết giáo điều, SFX)
npx tsx scripts/script-coach.ts --rewrite-check stories/tap-cua-ban.json
# -> Bắt buộc >= 80/100 mới đi tiếp!

# BƯỚC 2 — Cổng Zero-Dumb-Bug + Khớp hành động + Chống dính xe/ghế + Dự đoán Motion < 10%
npx tsx scripts/story-doctor.ts --audit stories/tap-cua-ban.json
# -> Bắt buộc 0 errors (0 lỗi đỏ) và điểm >= 85/100!

# BƯỚC 3 — Kiểm tra Đạo diễn Camera & Nhịp dựng (Quy tắc 180°, không lặp 3 shot)
npx tsx scripts/story-doctor.ts --cinema stories/tap-cua-ban.json
# -> Bắt buộc 0 errors và điểm >= 85/100!

# BƯỚC 4 — Preflight 3D (Ánh sáng, 70%+ không gian 3D, không cắt đầu/biển hiệu)
npx tsx scripts/qa/preflight.ts stories/tap-cua-ban.json --no-tts
# -> Bắt buộc: FLOOR: every gate passed!

# BƯỚC 5 — ĐO MOTION THẬT + SOI MẮT 3 KHUNG/CẢNH (QUAN TRỌNG NHẤT!)
# Sau khi render proxy hoặc final MP4:
#   a) Chạy measureVideo() kiểm tra:
#        - motion.medianChange >= 10.0% (mục tiêu 12–17%!)
#        - motion.deadSeconds.length === 0 (KHÔNG có giây nào đứng chết!)
#        - picture.softFrames === 0
#   b) Chụp 3 ảnh tĩnh mỗi shot (đầu shot, giữa shot, ngay sau beat chính) ghép contact sheet
#      và TỰ ĐỌC LẠI TỪNG CÂU LỜI KỂ ĐỐI CHIẾU TỪNG ẢNH:
#        "Lời đọc đang nói NGỒI -> Ảnh có ĐANG NGỒI không?"
#        "Lời đọc đang nói CẦM TÔ -> Tay có ĐANG CẦM TÔ không?"
#        "Mồ hôi / FX có bay lung tung lên trần không?"
#        "Phụ đề có đè lên mặt nhân vật hoặc bị nút YouTube che không?"
```

> **NGUYÊN TẮC THÉP:** Nếu bạn chưa tự đối chiếu câu đọc với ảnh chụp khung hình ở Bước 5, **BẠN CHƯA ĐƯỢC PHÉP GIAO VIDEO!**

---

## 🎓 4. SÁU BÀI HỌC TỰ BỔ SUNG MÀ MUSE AI CÒN THIẾU (PROACTIVE BONUS LESSONS)

### Bài học bổ sung 1: Thiết Kế Âm Thanh & Nhịp SFX (Sound Design = 50% Sự Hấp Dẫn!)
Video B02 bản cũ đặt `noTransitionSfx: true` và `sfx: []` ở gần như mọi cảnh -> nghe trơ trọi như đọc sách nói.
- **Quy tắc 3 lớp âm thanh chuẩn Rick's Clips:**
  1. **Lớp nền (Ambience + Music):** Tự động có từ `location.ambience` + `story.music` (`warm` / `tense` / `mystery` / `upbeat` / `curious`).
  2. **Lớp chuyển cảnh (Transition Air):** Để `noTransitionSfx: false` để mỗi cú lia máy (`whip`, `fly`, `wipePass`, `matchCut`) có tiếng gió nhẹ giữ nhịp mắt!
  3. **Lớp điểm nhấn hành động (Punctuation SFX):** Mỗi 3–4 giây cài 1 SFX khớp hình: `gasp` khi giật mình, `knock`/`creak` cho kinh dị, `clock`/`tick` cho áp lực thời gian, `boing`/`scratch`/`pop` cho hài, `chime`/`sparkle` khi ấm áp/phát hiện, `sub`/`impact` ở giây 0.00!

### Bài học bổ sung 2: Nhịp Giọng Đọc & Dấu Ngắt (Voice Pacing với Giọng Hải Đăng)
TTS tiếng Việt đọc theo **dấu câu** — bạn viết câu dài không dấu phẩy thì giọng sẽ đọc tuột 1 hơi cực chán!
- Dùng **dấu gạch ngang dài (`—`)** trước cú lật để giọng tự ngừng 0.25s tạo hồi hộp:
  - ❌ *"Anh mở mắt thấy bác tài đưa cho anh một tô hủ tiếu nóng hổi."*
  - ✅ *"Quân mở mắt — nhưng trước mặt lại là tô hủ tiếu bốc khói nghi ngút!"*
- Câu thoại hỏi dùng `?`, câu bất ngờ/sốc dùng `!`, câu kể hành động tách câu ngắn 8–14 từ (tốc độ đọc `rate: "+8%"` đến `"+14%"`).

### Bài học bổ sung 3: Vùng An Toàn Phụ Đề 9:16 (SRT Safe Zones)
Trên màn hình điện thoại YouTube Shorts / TikTok (`1080×1920`):
- **380px dưới cùng** bị che bởi tiêu đề kênh & thanh mô tả.
- **180px bên phải (nửa dưới)** bị che bởi các nút Like / Comment / Share / Remix.
- **200px trên cùng** bị che bởi thanh tìm kiếm & nút Subscribe.
- **Vùng vàng đặt phụ đề:** Nằm ở `y = 70%–78%` chiều cao khung (cao trên caption nền tảng, dưới ngực nhân vật), tối đa **2 dòng ngắn (4–6 từ/dòng)**, viền đen dày dễ đọc trên mọi nền!

### Bài học bổ sung 4: Tâm Lý Màu Sắc & Ánh Sáng Kể Chuyện (Color-Emotion Arc)
Đừng giữ 1 tông ánh sáng từ đầu đến cuối video! Hãy dùng **ánh sáng như nhạc nền cho mắt**:
- **Cảm động (như B02):** Nửa đầu cô đơn/lo lắng (`light: "night"`, `grade: "cool"`) -> Đúng giây tử tế bùng sáng (`light: "golden"`, `grade: "golden_anime"`).
- **Kinh dị -> Phá án:** Đêm lạnh rợn người (`horror_moon` + `horror_cold`) -> Văn phòng trinh thám (`noir_detective` + `noir`) -> Phá án vỡ lẽ (`dramatic` + `cinematic`).
- **Hài hước:** Sáng rực tươi tắn (`day` + `warm`) để biểu cảm lố bật nổi bật nhất.

### Bài học bổ sung 5: Kỹ Thuật Giữ `motion.median >= 10%` (Mục tiêu 12–17%)
Hàm QA `measureVideo` đo `medianChange` bằng cách lấy **trung vị mức đổi độ sáng pixel sau mỗi 1 giây** trên khung `90×160`.
Vì sao B02 cũ chỉ đạt `7.39% – 8.12%`?
1. Dùng `camera: "drift"` + `framing: "medium"` lặp lại 9/14 cảnh.
2. Cảnh trong phòng/xe chật chạm tường nên camera tụt về tốc độ `20%`.
3. Xe buýt chạy mà nhà/đèn đường ngoài cửa sổ trôi siêu chậm (`0.43 m/s`).
4. Nhân vật đứng đơ giữa các beat.

**Cách v10 giải quyết triệt để & bạn cần áp dụng cho mọi video mới:**
- Engine v10 đã tăng `SETUP` lên nhịp `1.5–2.6s`, `MOVE = 18` frames, tăng parallax `DRIFT`, và tự chuyển sang `dolly`/`swing` trong phòng hẹp thay vì tụt về `20%`!
- Trong kịch bản JSON của bạn: **ít nhất 60% số cảnh dùng camera năng động** (`pushIn`, `pullOut`, `arcLeft`, `arcRight`, `panLeft`, `panRight`, `craneUp`, `craneDown`, `dollyZoom`, `flyThrough`, `tracking`, `crashZoom`), đổi `framing` liên tục (`close -> wide -> medium -> close -> vast`), và cài **1–2 beat/shot** (kèm `zoom: 1.12–1.20` hoặc `roll` ở khoảnh khắc đắt)!

### Bài học bổ sung 6: Thang Điểm Tự Chấm 100 Điểm Trước Khi Giao Video
| Hạng mục tự chấm | Điểm tối đa | Điều kiện đạt |
|---|---|---|
| 1. Móc 3 giây & Chuyện thật 100% (`script-coach >= 85`) | 20 | Không chào hỏi, không bịa, không kết giáo điều |
| 2. Zero-Dumb-Bug (`story-doctor --audit` 0 error) | 25 | Ngồi/đứng đúng, cầm đồ đúng, hướng mặt đúng, có `quote` |
| 3. Đạo diễn hình ảnh (`story-doctor --cinema >= 85`) | 15 | Đổi cỡ cảnh, đổi góc quay, không lặp 3 shot, đúng 180° |
| 4. Kỹ thuật & Motion (`preflight` PASS + `motion.median >= 10%`) | 25 | `medianChange >= 10%`, `deadSeconds = 0`, `softFrames = 0` |
| 5. Tự soi mắt Contact Sheet + Nghe lại âm thanh/SFX | 15 | Không lỗi lọt mắt, SFX khớp nhịp, âm lượng chuẩn `-14 LUFS` |
| **TỔNG CỘNG** | **100** | **>= 85 điểm & 0 lỗi đỏ mới được giao video!** |
