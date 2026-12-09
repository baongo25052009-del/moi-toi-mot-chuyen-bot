# ✍️ CẨM NANG VIẾT KỊCH BẢN SHORTS HOẠT HÌNH 3D TỪ CHUYỆN THẬT — BEANMEN v10

> **Dành riêng cho Muse AI — Dạy từ gốc, từng bước một, áp dụng ngay cho mọi thể loại video tiếp theo!**

---

## 📜 LUẬT SỐ 1 (BẮT BUỘC TUYỆT ĐỐI): CHUYỆN THẬT 100%, KHÔNG BỊA ĐẶT!

Nhiều AI hiểu nhầm rằng *"viết kịch bản hay = tự bịa thêm tình tiết giật gân"*. **SAI HOÀN TOÀN!**
Khán giả xem kênh chuyện thật rất tinh — chỉ cần cảm thấy bịa đặt là họ lướt đi và mất niềm tin mãi mãi.

**Phân biệt rạch ròi:**
- ❌ **Bịa đặt (CẤM):** Tự thêm nhân vật không có thật, bịa lời thoại trái sự thật, bịa cú twist không xảy ra trong clip/câu chuyện gốc.
- ✅ **Kể chuyện điện ảnh từ sự thật (CHUẨN):**
  1. **Đảo thứ tự thời gian (In Medias Res):** Đưa khoảnh khắc gây tò mò/căng thẳng nhất *có thật* lên **3 giây đầu**, thay vì kể lề mề từ sáng tới tối.
  2. **Chọn chi tiết giác quan thật (Sensory Anchors):** Thay vì nói chung chung *"trời tối"*, *"anh lo"*, *"rất cảm động"*, hãy gọi đúng thứ có thật: **11 giờ đêm**, **ghế xe trống trơn**, **tiếng phanh xe**, **tô hủ tiếu bốc khói**.
  3. **Show, Don't Tell (Tả hành động — Cấm dán nhãn cảm xúc):** Đừng đọc *"Anh lo lắng"*, hãy viết *"Quân liếc đồng hồ, giọng lạc đi..."* và cho nhân vật diễn `checkWatch` + `sweat`!
  4. **Cắt bỏ mỡ thừa:** Shorts dài lý tưởng **30–42 giây (120–165 từ, 9–14 cảnh)**. Mỗi câu **8–15 từ**, gọn như dao cạo!

---

## 🎯 CÔNG THỨC XƯƠNG SỐNG 4 HỒI CHO MỌI VIDEO SHORTS (35–42 GIÂY)

| Hồi | Thời lượng | Mục tiêu tâm lý | Quy tắc vàng cho Muse AI |
|---|---|---|---|
| **Hồi 1: MÓC 3 GIÂY (Hook)** | `0.0 – 3.0s` (1 shot, 8–14 từ) | Khóa tay không cho lướt! | **CẤM** chào hỏi, **CẤM** kể lý lịch (*"Anh X ngủ quên..."*). Ném thẳng **mốc giờ/con số thật + tình huống bất thường** + nhân vật đang diễn ngay khung hình đầu! |
| **Hồi 2: BỐI CẢNH & XUNG ĐỘT** | `3.0 – 13.0s` (2–3 shot) | Người xem hiểu ngay nhân vật đang kẹt ở đâu | Dùng cảnh rộng (`wide`) -> trung cảnh (`medium`) + 1 câu thoại ngắn cực đời. |
| **Hồi 3: LEO THANG (Escalation)** | `13.0 – 25.0s` (3–4 shot) | Đẩy áp lực lên đỉnh (căng hơn / hài hơn / ghê hơn) | Cứ mỗi 3–4 giây phải có **1 biến cố mới** hoặc **1 cú đổi góc/ánh sáng/beat** — KHÔNG được đứng 1 chỗ nói dài! |
| **Hồi 4: CÚ LẬT & DƯ ÂM (Payoff)** | `25.0 – 38.0s` (2–3 shot) | Vỡ òa cảm xúc / bất ngờ / bật cười | Đổi màu ánh sáng tương phản (VD: lạnh -> ấm), cận mặt biểu cảm đỉnh, kết bằng **hình ảnh thật hoặc câu thoại đắt** — **TUYỆT ĐỐI CẤM kết giảng đạo lý kiểu sách giáo khoa!** |

---

## 🎭 6 CÔNG THỨC VIẾT KỊCH BẢN THEO 6 THỂ LOẠI CHUYỆN THẬT (KÈM COMBO ENGINE v10)

> Chạy lệnh để tạo khung JSON chuẩn thể loại bất kỳ chỉ trong 1 giây:
> ```bash
> npx tsx scripts/script-coach.ts --genres
> npx tsx scripts/script-coach.ts --scaffold --genre=horror --fact="Camera đêm ghi lại tiếng gõ cửa phòng khóa trong" --out=stories/tap-moi.json
> ```

### 1. 😱 GÂY BẤT NGỜ / PLOT TWIST ĐỜI THẬT (`--genre=surprise`)
- **Móc 3 giây:** `[Chi tiết lạ có thật + Con số cụ thể] + [Điều chưa thể giải thích]`
  - *Ví dụ:* `"Chiếc ví rơi giữa chợ 3 tiếng đồng hồ — nhưng không một ai dám nhặt!"`
- **Cách leo thang:** Dẫn khán giả tin vào giả thuyết hợp lý nhất -> tung 2 chi tiết nhỏ khiến giả thuyết lung lay -> lật 180° bằng sự thật có trong clip gốc.
- **Combo v10:**
  - Map: `open_world_rooftop_sunset`, `open_world_city`, `open_world_vietnam_alley`
  - Pose/Mặt: `jawDrop`, `shockJump`, `freeze`, `pointUp` + `mindBlown`, `shocked`, `smirk`
  - Camera/FX: `crashZoom`, `dollyZoom`, `arcRight` + `shockwave`, `comicBam`, `speedlines` + SFX `gasp`, `riser`, `impact`, `ding`.

### 2. 😂 HÀI HƯỚC ĐỜI THƯỜNG VIỆT NAM (`--genre=comedy`)
- **Móc 3 giây (Công thức Tự Tin -> Quê Độ trong 2 giây):**
  - *Ví dụ:* `"Ông chú tuyên bố chặt dừa 1 phát đứt đôi — và 2 giây sau cả chợ đứng hình!"`
- **Cách đẩy hài (không cần bịa):**
  - Tương phản cực mạnh giữa **vẻ mặt tự tin (`flex` + `smirk`)** và **thực tế phũ phàng (`slapForehead` + `disgusted` + `jawDrop`)**.
  - **Kỹ thuật Deadpan (Đứng hình 1.2 giây):** Đúng giây quê độ nhất, dùng `camera: "locked"` 1.2s + SFX `scratch` hoặc `boing` + `comicBam` -> buồn cười gấp 5 lần!
- **Combo v10:**
  - Map: `open_world_comedy_market`, `open_world_vietnam_alley`, `open_world_cafe`, `open_world_classroom`
  - Pose/Mặt: `flex`, `slapForehead`, `jawDrop`, `beg`, `selfie`, `laughBelly` + `smirk`, `disgusted`, `puppyEyes`, `sweatSmile`
  - SFX: `boing`, `pop`, `scratch`, `fail`, `laugh`, `shutter`.

### 3. 👻 KINH DỊ / RÙNG RỢN CÓ THẬT (`--genre=horror`)
- **Móc 3 giây (Giờ khuya + Địa điểm thật + 1 âm thanh sai chỗ):**
  - *Ví dụ:* `"2 giờ 14 sáng, phòng trọ khóa trái — bỗng vang lên 3 tiếng gõ từ… bên trong tủ!"`
- **Cách làm lạnh gáy thật:** Đừng la hét sớm! Để nhân vật **tự trấn an** trước (`flashlight` soi đèn, `peek` hé nhìn) -> rồi bằng chứng thứ 2 xuất hiện gần hơn (`shiver`, `backAway`, `camAngle: "dutch"`, `dollyZoom`) -> đỉnh điểm `terrified` / `possessed` + `bloodVignette` + `fogCrawl`.
- **Kết chuẩn:** Kết mở lạnh gáy hoặc sự thật còn bỏ ngỏ (KHÔNG bao giờ kết *"hóa ra chỉ là mơ"*!).
- **Combo v10:**
  - Map: `open_world_haunted_house`, `open_world_dark_forest`, `open_world_subway_train`, `open_world_hospital`
  - Light/Grade: `light: "horror_moon"`, `grade: "horror_cold"`
  - Pose/Mặt: `flashlight`, `shiver`, `peek`, `freeze`, `crawl`, `backAway`, `openDoor` + `terrified`, `scared`, `possessed`
  - SFX: `creak`, `knock`, `heartbeat`, `footsteps`, `door`, `suspense`, `thunder`.

### 4. 🕵️ BÍ ẨN / TRINH THÁM / PHÁ ÁN CÓ THẬT (`--genre=mystery`)
- **Móc 3 giây (Nghịch lý hiện trường):**
  - *Ví dụ:* `"Két sắt không một vết cạy, chìa khóa vẫn trong túi chủ nhà — vậy 500 triệu biến đi đâu?"`
- **Cách cuốn người xem thành thám tử:** Gieo **2–3 manh mối thật** rõ mồn một trên khung hình (`evidence_board`, `inspect` + `holding: "magnifier"`, `takeNotes`) -> bác bỏ nghi phạm đầu -> tung cú chỉ điểm phá án (`accuse` / `pointUp` + `rackFocus: "snap"` + `crashZoom`).
- **Combo v10:**
  - Map: `open_world_detective_office`, `open_world_courtroom`, `open_world_night_neon`
  - Light/Grade: `light: "noir_detective"`, `grade: "noir"` hoặc `"cinematic"`
  - Pose/Mặt: `inspect`, `takeNotes`, `unlock`, `openDoor`, `peek`, `accuse` + `suspicious`, `determined`, `smirk`
  - VFX/SFX: `spotlightScan`, `dust`, `shockwave` + `clock`, `tick`, `paper`, `suspense`, `ding`.

### 5. 💛 CẢM ĐỘNG / NHÂN VĂN ĐỜI THẬT (`--genre=heartwarming`)
- **Móc 3 giây (Tình thế kẹt lạnh lẽo nhất):** Khán giả chỉ thật sự xúc động khi thấy sự đối lập giữa **lạnh lẽo/bất lực lúc đầu** và **cử chỉ tử tế lặng lẽ lúc sau**.
- **Quy tắc LẠNH -> ẤM:**
  - Nửa đầu: `light: "night"`, `grade: "cool"`, câu thoại cộc lốc/lo lắng.
  - Đúng khoảnh khắc tử tế (VD: bác tài đưa tô hủ tiếu): chuyển sang `light: "golden"`, `grade: "golden_anime"`, thêm `glow`, `bokeh`, `fireflies`, SFX `chime`!
- **CẤM giảng đạo lý ở câu cuối!** Hãy để hành động ấm áp tự nói thay bạn.

### 6. ✨ GIẢ TƯỞNG / KHOA HỌC KỲ ẢO TỪ SỰ KIỆN THẬT (`--genre=fantasy`)
- **Luật thật:** Mọi kịch bản giả tưởng của kênh phải xuất phát từ **hiện tượng tự nhiên có thật** (sét hòn, cực quang, tam giác quỷ, bóng đè, thí nghiệm lượng tử, giấc mơ thật) rồi dùng thế giới 3D kỳ ảo (`open_world_magic_portal`, `open_world_cyber_lab`) để **minh họa trực quan** cho người xem dễ hiểu và choáng ngợp!
- **Combo v10:**
  - Map: `open_world_magic_portal`, `open_world_cyber_lab`, `open_world_spaceport`, `open_world_temple_bamboo`
  - Light/Grade: `light: "fantasy_aurora"` / `"cyberpunk"` + `grade: "fantasy_glow"` / `"neon"`
  - Pose/Mặt: `castSpell`, `levitate`, `summon`, `swordSlash`, `shieldBlock` + `starstruck`, `mindBlown`
  - VFX/SFX: `magicCircle`, `portalSwirl`, `glitch`, `shockwave`, `lensflare` + `magic`, `shimmer`, `zap`, `riser`.

---

## 🔍 MỔ XẺ TỪNG CÂU KỊCH BẢN B02 (ANH QUÂN NGỦ QUÊN XE BUÝT) & VIẾT LẠI CHUẨN v10

> **Giữ nguyên 100% cốt truyện thật:** Quân ngủ quên trên xe buýt -> tỉnh dậy 11h đêm đường lạ -> xe chỉ còn mình anh với bác tài -> hỏi trạm, bác tài nói qua rồi xe về bến -> bác bảo ngủ tiếp tới bến gọi -> Quân mơ đi làm muộn sếp đứng chờ ở cửa -> xe dừng, bác tài vỗ vai gọi dậy đưa tô hủ tiếu nóng hổi -> ăn rồi bắt xe về.

| Shot cũ | Lời cũ B02 | Tại sao bị NHẠT / LỖI? | Bản viết lại v10 (đỉnh hơn, giữ 100% sự thật!) | Đạo diễn hình ảnh & hành động v10 |
|---|---|---|---|---|
| **S0 + S1** | *"Anh Quân ngủ quên trên xe buýt, tỉnh dậy thấy xe vẫn chạy mà đường thì lạ hoắc."* | 1) Kể tóm tắt bài văn -> không có móc 3s.<br>2) **LỖI CHẾT:** Shot 0 để `actors: []` (chỉ thấy thùng rác ngoài phố, không thấy Quân!). | **S0:** `"11 giờ đêm, Quân tỉnh giấc trên xe buýt giữa đường lạ hoắc!"` *(13 từ — quăng thẳng mốc 11h đêm + tỉnh giấc + đường lạ ngay 2.5s đầu!)* | `xe_buyt_dem_b02`, `framing: "close"`, `camera: "crashZoom"`, `seated: true`, `pose: "leanBack"` -> beat `rubEyes` + `lookR`, SFX `engine + gasp + sub`. |
| **S2 + S3** | *"Anh dụi mắt, nhìn quanh, cả xe chỉ còn mình anh với bác tài xế."* | Nhịp chậm, tách 2 câu rời rạc nhưng hình cả 2 shot đều đứng đơ `drift` + `medium`, bác tài quay lưng với vô lăng! | **S1:** `"Anh dụi mắt nhìn quanh — cả xe trống trơn, chỉ còn mỗi bác tài cầm lái!"` | `framing: "wide"`, `camera: "panRight"`, cả 2 có `seated: true`, `bactai` `facing: "right"` hướng thẳng về `steeringwheel` (`x: 0.85`), đường ngoài cửa sổ chạy vút (`loop: true`)! |
| **S4** | *"Anh hỏi: Bác ơi, tới trạm của cháu chưa ạ? Bác tài cười: Qua rồi, giờ xe chạy về bến."* | Dài 4.7s một góc `medium` đơn điệu, thiếu `quote` nên miệng không nhép, beat `think`/`talk` làm cả 2 **đứng phắt dậy** trên xe! | **S2:** `"Quân hỏi: Bác ơi, tới trạm chưa? Bác tài cười: Qua lâu rồi, xe về bến!"` | `camera: "arcRight"`, `camAngle: "ots"`, `quote: "quan"`, `seated: true` khóa chặt 2 người ngồi ghế suốt beat `talk` & `jawDrop`, SFX `laugh`! |
| **S5** | *"Anh lo lắng: Mười một giờ đêm rồi, bến xe ở đâu hả bác?"* | **Lỗi "Kể nhãn cảm xúc"** (`"Anh lo lắng"`), thiếu `quote`, `sweat` bay tít lên trần xe! | **S3:** `"Quân xem đồng hồ, hỏi gấp: Mười một giờ đêm rồi, bến ở đâu hả bác?"` | `framing: "close"`, `camera: "pushIn"`, `camAngle: "dutch"` (`camRoll: 5`), `pose: "checkWatch"` + `seated: true`, `sweat` v10 bám sát má, SFX `clock + heartbeat`! |
| **S6 + S7** | *"Bác tài đáp: Ngủ tiếp đi, tới bến tao gọi. Anh Quân gật đầu, ngả lưng xuống ghế, ngủ tiếp."* | Tách 2 shot lặp y hệt góc `medium` + `drift` -> `motion.median` tụt mạnh! | **S4:** `"Bác tài đáp cộc lốc: Cứ ngủ tiếp đi! Quân gật đầu, ngả lưng xuống ghế."` *(Từ **"cộc lốc"** tạo độ tương phản cực mạnh cho cú twist tô hủ tiếu ở cuối!)* | `camera: "arcLeft"`, `quote: "bactai"`, beat `nod` -> `leanBack` + `fx: "zzz"` trong khi `seated: true` giữ nguyên dáng ngồi! |
| **S8** | *"Trong mơ, anh thấy mình đi làm muộn, sếp đứng chờ ở cửa."* | Khá tốt nhưng hơi hiền, thiếu cảm giác hoảng loạn của giấc mơ trễ làm. | **S5:** `"Trong giấc mơ, anh chạy bán sống bán chết đi làm muộn, sếp đứng chờ ngay cửa!"` | `phong_sep_b02`, `camera: "dollyZoom"`, `camShake: "run"`, Quân `pose: "run"` + `moveTo`, Sếp `crossed` -> beat `accuse` + `rage`, SFX `alarm + boom`! |
| **S9** | *"Xe dừng lại, bác tài vỗ vai anh: Dậy đi, tới bến rồi."* | Thiếu tiếng phanh/mở cửa xe, thiếu `quote: "bactai"`. | **S6:** `"Xe phanh dừng, bác tài vỗ vai anh: Dậy đi cháu, tới bến rồi!"` | `transition: "flash"`, `camera: "pushIn"`, `grade: "warm"` (bắt đầu chuyển ấm!), `quote: "bactai"`, SFX `thud + door + pop`! |
| **S10** | *"Anh Quân mở mắt, thấy bác tài đưa cho anh một tô hủ tiếu nóng hổi."* | Không có nhịp bất ngờ, giữ nguyên màu xanh đêm lạnh lẽo như đầu phim! | **S7:** `"Quân mở mắt — nhưng trước mặt lại là tô hủ tiếu bốc khói nghi ngút!"` | **ĐỔI MÀU CẢM XÚC:** `ben_xe_b02`, `light: "golden"`, `grade: "golden_anime"`, `letterbox: true`, `camera: "arcRight"`, `camAngle: "low"`, `fx: ["glow","sparkle"]`, SFX `chime + sparkle`! |
| **S11** | *"Bác nói: Thấy mày ngủ say quá, chắc đói, ăn rồi bắt xe về."* | Tự nhiên, gần gũi — chỉ cần gọn nhịp hơn & thêm biểu cảm mắt long lanh của Quân + động tác ăn! | **S8:** `"Bác nói: Thấy mày ngủ say chắc đói meo, ăn nóng rồi bắt xe về!"` | `camera: "pullOut"`, `camAngle: "ots"`, `quote: "bactai"`, Quân `expression: "puppyEyes"` -> beat `eat` + `happy`, `fx: ["bokeh"]`! |
| **S12 + S13** | *"Anh Quân cầm tô hủ tiếu, hơi nóng bốc lên, lòng ấm hẳn. Có những người lạ tốt bụng hơn cả người quen."* | 1) `"lòng ấm hẳn"` = dán nhãn cảm xúc.<br>2) `"Có những người lạ tốt bụng hơn cả người quen"` = **câu triết lý sách giáo khoa sáo rỗng** làm khán giả tụt cảm xúc ở giây cuối! | **S9:** `"Hơi nóng bốc lên cay mắt, Quân cúi đầu cảm ơn khi xe buýt khuất dần trong đêm."` *(100% hình ảnh điện ảnh + giữ trọn sự xúc động thật mà KHÔNG cần giảng đạo!)* | `framing: "vast"`, `camera: "craneUp"`, `camAngle: "high"`, `lens: "ultraWide"`, `letterbox: true`, `fx: ["bokeh","fireflies"]` + beat `nod` + `hearts`! |

> 📁 File JSON hoàn chỉnh đạt **100/100 điểm** để Muse AI đọc học mẫu: [`stories/b02-rewritten-masterclass.json`](stories/b02-rewritten-masterclass.json) và file 6 thể loại mới: [`stories/multi-genre-v10-demo.json`](stories/multi-genre-v10-demo.json).

---

## 🛠️ LỆNH KIỂM TRA KỊCH BẢN TỰ ĐỘNG TRƯỚC KHI DỰNG PHIM

```bash
# 1. Xem công thức 6 thể loại chuyện thật
npx tsx scripts/script-coach.ts --genres

# 2. Tạo khung kịch bản cho video tiếp theo (KHÔNG phải làm lại B02!)
npx tsx scripts/script-coach.ts --scaffold --genre=mystery --fact="Chiếc đồng hồ dừng đúng 3 giờ 07 phút" --out=stories/tap-moi.json

# 3. Chấm điểm kịch bản (Bắt câu mở đầu nhạt, lỗi Show-Don't-Tell, kết giáo điều, thiếu SFX)
npx tsx scripts/script-coach.ts --rewrite-check stories/tap-moi.json
```
