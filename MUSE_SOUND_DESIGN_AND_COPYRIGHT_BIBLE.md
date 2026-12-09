# 🎧 GIÁO TRÌNH THIẾT KẾ, GHÉP & TRỘN ÂM THANH TOÀN TẬP CHO KÊNH "MỖI TỐI MỘT CHUYỆN" (BEANMEN v12)

> **Dành riêng cho Muse AI:** Âm thanh chiếm **50% cảm xúc** của một video kể chuyện đêm khuya. Hình ảnh đẹp cỡ nào mà nhạc lạc tông hay lọt 1 tiếng *"ding"* kiểu game đố vui vào giữa đêm tĩnh mịch là khán giả tắt video ngay lập tức.
> Tài liệu này dạy em **từ gốc rễ tư duy đến thông số kỹ thuật thật trong chính engine Beanmen v12**, để em tự quyết định đúng âm thanh cho **mọi video sau này**.

> [!CAUTION]
> **Bắt mạch ngay lỗi thật trong chính file [tieng-dan-luc-nua-dem-tang-tren.json](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/stories/tieng-dan-luc-nua-dem-tang-tren.json) của em:**
> Thầy đã mở kiểm tra file JSON và mã nguồn âm thanh của Beanmen v12 ([gen_audio_assets.py](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/gen_audio_assets.py) & [timeline.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/src/timeline.ts)). Lý do video đêm khuya bị lọt tiếng như *"trả lời đúng đáp án"* là vì ở **Shot 0, Shot 6 và Shot 9**, em ghép `"sfx": "shimmer"` vào từ `"tiếng đàn"` — mà trong `gen_audio_assets.py` (dòng 273), `shimmer` thực chất là **4 tiếng chuông kim loại cao chói 1568–3136 Hz** (giống hệt chuông phép thuật/đố vui)! Cộng thêm ở Shot 2 & 8 em dùng `"thud"` (tiếng vật rơi bịch xuống sàn) thay cho `"knock"` (tiếng gõ cửa có sẵn), và dùng `ambience: "hall"` vốn có tiếng người xì xào giữa hành lang lúc nửa đêm!

---

## PHẦN 1 — NỀN TẢNG: 5 LỚP ÂM THANH & CÁCH QUYẾT ĐỊNH CHO TỪNG VIDEO / TỪNG CẢNH

### 1.1. Một video hoàn chỉnh gồm 5 lớp âm thanh nào?

Đừng bao giờ nghĩ "ghép âm thanh = chọn 1 bài nhạc + nhét đại vài tiếng kêu". Mọi bộ phim chuyên nghiệp đều tách âm thanh thành **5 lớp độc lập**, mỗi lớp làm đúng 1 nhiệm vụ:

| # | Lớp âm thanh | Nó là gì? | Nghe ra sao? | Khác gì với lớp khác? | Trong Beanmen v12 nằm ở đâu? |
|:-:|:---|:---|:---|:---|:---|
| **1** | **Lời kể / Thoại** *(Voiceover / Dialogue — VO)* | Giọng người kể chuyện hoặc lời nhân vật nói | Rõ chữ, ấm, nằm chính giữa (mono/center), **luôn to và rõ nhất** | Là **xương sống truyền nội dung** — mọi lớp khác phải nhường đường cho nó | `story.voice` + `shot.say` (được lọc tại [mix.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/mix.ts)) |
| **2** | **Âm thanh môi trường** *(Ambience / Room Tone)* | Tiếng nền tự nhiên của không gian đang diễn ra cảnh quay | Rất nhỏ, êm, đều, stereo nhẹ (tiếng phòng tĩnh, tiếng dế đêm, mưa rơi đều, tiếng phố xa) | **KHÔNG có giai điệu**, không giật cục; mục đích là để người xem "cảm thấy mình đang đứng trong căn phòng đó" và **không bị khoảng lặng chết** | `location.ambience` (`room`, `night`, `rain`, `town`, `hall`, `forest`, `sea`, `field`, `desert`) |
| **3** | **Tiếng động hành động thật** *(Foley)* | Tiếng vật lý do nhân vật & đồ vật **trong khung hình** trực tiếp tạo ra | Tự nhiên, ngắn, bám khít từng động tác: bước chân, sột soạt chăn, gõ cửa cốc-cốc, bản lề kẽo kẹt, đặt tách trà, **tiếng ông cụ gảy đàn guitar** | **Gắn chặt với hành động nhìn thấy trên hình** (nhân vật trong phim *cũng nghe thấy* — gọi là **Diegetic Sound**) | `shot.sfx` / `beat.sfx` (`knock`, `door`, `footsteps`, `step`, `rustle`, `creak`, `paper`...) + file riêng trong `public/sfx/` |
| **4** | **Hiệu ứng nhấn nhịp / Điện ảnh** *(SFX / Stingers)* | Tiếng cách điệu không có thật ngoài đời, dùng để nhấn cảm xúc hoặc chuyển cảnh | Tiếng `whoosh`/`whip` chuyển cảnh, tiếng `sub` trầm rền đầu phim, tiếng `heartbeat` phóng đại, tiếng `ding`/`boing` hoạt hình | Nhân vật **không nghe thấy** (Non-Diegetic). **Kênh truyện đêm khuya dùng cực ít hoặc tắt hẳn** (`noTransitionSfx: true`), kẻo biến truyện sâu lắng thành clip hài/game show! | `shot.sfx`, `beat.sfx`, `story.noTransitionSfx` và bảng `AUTO_FX_SFX` trong [timeline.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/src/timeline.ts) |
| **5** | **Nhạc nền** *(Background Music — BGM)* | Giai điệu nhạc cụ dẫn dắt mạch cảm xúc cho khán giả | Mượt, không lời hát (instrumental), âm lượng thấp và tự động nhỏ xuống khi có giọng kể (ducking) | Chỉ khán giả nghe thấy (Non-Diegetic). Dẫn **cảm xúc** (buồn, ấm, hồi hộp), **KHÔNG phải cảnh nào cũng cần bật nhạc!** | `story.music` (`sad`, `warm`, `mystery`, `tense`, `curious`, `upbeat`, `none`) hoặc track custom trong `public/music/` |

> [!IMPORTANT]
> **Khái niệm sống còn phải nhớ cho mọi video có nhạc cụ (như đàn guitar, piano, radio):**
> - **Âm thanh Diegetic (trong thế giới nhân vật):** Nhân vật *nghe thấy được* — ví dụ tiếng đàn guitar ông cụ gảy ở tầng trên. Nó **bắt buộc phải thay đổi theo khoảng cách & vật cản** (nghe qua trần nhà thì mờ và nhỏ; mở cửa ra thì rõ và gần).
> - **Âm thanh Non-Diegetic (ngoài thế giới nhân vật):** Chỉ khán giả nghe thấy — ví dụ bản nhạc nền buồn nhẹ ở cuối phim.
> - **QUY TẮC VÀNG:** Không bao giờ để 1 đoạn Diegetic có giai điệu (đàn guitar ông cụ gảy) chạy đè lên 1 bản BGM khác giọng/khác nhịp — tai người sẽ nghe thành **lạc tông, loạn nhạc** ngay lập tức!

---

### 1.2. Checklist 5 câu hỏi quyết định lớp âm thanh cho TỪNG CẢNH

Trước khi gõ bất kỳ dòng `music` hay `sfx` nào, em đọc kỹ kịch bản của **từng shot** và tự trả lời lần lượt 5 câu hỏi sau:

```mermaid
flowchart TD
    A["Đọc Shot hiện tại"] --> Q1{"1. Có lời kể / thoại không?"}
    Q1 -->|Có| L1["Bật LỚP 1: VO (-18 LUFS)<br/>Ưu tiên số 1, không gì được đè"]
    Q1 -->|Không| L1N["Chỉ hình + âm thanh không gian"]
    L1 --> Q2{"2. Cảnh diễn ra ở đâu?<br/>(Phòng ngủ / Hành lang / Ngoài trời)"}
    L1N --> Q2
    Q2 --> L2["Chọn đúng 1 LỚP 2: Ambience<br/>(-16 đến -22 dB dưới VO)<br/>CẤM để im lặng tuyệt đối 0 dB!"]
    L2 --> Q3{"3. Trong hình có hành động vật lý<br/>tạo ra tiếng thật không?"}
    Q3 -->|Có| L3["Thêm LỚP 3: Foley đúng vật liệu<br/>(gỗ=knock, cửa=door, vải=rustle)<br/>Khớp đúng giây hành động xảy ra"]
    Q3 -->|Không| Q4
    L3 --> Q4{"4. Có cần nhấn nhịp điện ảnh<br/>hay nên giữ mộc mạc?"}
    Q4 -->|Truyện đêm khuya trầm| L4A["Bật noTransitionSfx: true<br/>KHÔNG dùng ding/pop/boing/whip"]
    Q4 -->|Cảnh giật mình / kịch tính| L4B["Tối đa 1 SFX trầm tự nhiên<br/>(sub nhẹ / creak / thunder xa)"]
    L4A --> Q5{"5. Cảm xúc cảnh này cần<br/>nhạc dẫn hay cần sự tĩnh lặng?"}
    L4B --> Q5
    Q5 -->|Cần căng thẳng thực tế / cú khựng| L5A["TẮT NHẠC (hoặc chỉ giữ Room Tone + Foley)<br/>Sự im lặng tạo sức nặng gấp 3 lần!"]
    Q5 -->|Cần dẫn cảm xúc ấm/buồn/lắng| L5B["Bật LỚP 5: BGM đồng điệu<br/>(-14 đến -18 dB dưới VO, fade mượt)"]
```

### 1.3. Ma trận quyết định kết hợp các lớp âm thanh (có ví dụ minh họa)

| Tình huống cảnh | Lớp cần dùng | Tại sao? | Ví dụ minh họa cụ thể |
|---|---|---|---|
| **Cú sốc / "Khựng lại" / Câu thoại đắt giá nhất phim** | **Chỉ Lớp 1 (VO) + Lớp 2 (Room Tone siêu nhỏ)** | Ngắt nhạc đột ngột (hoặc fade nhanh 0.4s) khiến người xem nín thở tập trung 100% vào lời nói và biểu cảm. | Khoảnh khắc cô Lan mở cửa thấy ông cụ ôm đàn, mắt đỏ hoe và khẽ nói *"Vợ tôi mất trí nhớ rồi..."*. |
| **Cảnh hành động thực tế, xây dựng không khí đời thường** | **Lớp 1 (VO) + Lớp 2 (Ambience) + Lớp 3 (Foley)** *(KHÔNG cần nhạc nền)* | Giữ cảm giác thật như đang ở hiện trường; chưa tiết lộ cảm xúc quá sớm. | Cô Lan bực bội khoác áo đi lên cầu thang chung cư vắng lúc nửa đêm (`room/night` + `footsteps` + `knock`). |
| **Cảnh dẫn chuyện cảm xúc sâu lắng (cao trào buồn/ấm)** | **Lớp 1 (VO) + Lớp 2 (Ambience) + Lớp 5 (BGM)** *(hoặc Diegetic guitar)* | Nhạc nhẹ nhàng nâng cảm xúc dưới giọng kể mà không bị rối vì quá nhiều tiếng động lặt vặt. | Đoạn kết lắng đọng: *"Đằng sau tiếng ồn làm mình khó chịu, có khi là một câu chuyện khiến mình lặng người."* |
| **Cảnh sống động nhiều tương tác (mở đầu / chuyển biến)** | **Cả 4 lớp: VO + Ambience + Foley + BGM** *(SFX chỉ khi thật sự cần)* | Môi trường đầy đặn nhưng phải tách tầng âm lượng rõ ràng: VO > Foley > BGM > Ambience. | Sáng hôm sau trời ấm, cô Lan mang hộp bánh lên gõ cửa (`birds` cực nhẹ + `knock` nhẹ + nhạc ấm dần vào). |

### 1.4. Cách lập "Bản Đồ Âm Thanh" (Sound Map) cho cả video trong 3 phút

Trước khi mở phần mềm dựng hay sửa JSON, hãy vẽ 1 sơ đồ 3–4 chặng cảm xúc của cả video — **đừng để 1 bài nhạc chạy đều đều từ giây 0 đến giây cuối như máy phát lặp lại!**

Ví dụ công thức Bản Đồ Âm Thanh chuẩn cho kênh **"Mỗi Tối Một Chuyện"** (video 40 giây – 3 phút):
1. **Chặng 1 — Vào chuyện / Khó chịu hoặc Tò mò (0%–25% thời lượng):**
   - Nhạc nền: **Chưa vào** (hoặc rất mỏng).
   - Chủ lực: **Ambience thật + Foley/Diegetic** để kéo khán giả vào đúng không gian đêm khuya.
2. **Chặng 2 — Căng thẳng / Bước ngoặt (25%–50% thời lượng):**
   - Nhạc nền: **Ngắt hẳn hoặc giữ không gian tĩnh** ngay trước khoảnh khắc mở nút.
   - Chủ lực: **1–2 tiếng Foley cực sắc nét** (bước chân, gõ cửa, mở cửa) + **0.5 giây nín thở**.
3. **Chặng 3 — Lật mở sự thật / Cảm xúc dâng (50%–85% thời lượng):**
   - Nhạc nền: **Vào mượt bằng fade-in 1.5–2 giây** đúng ngay sau câu nói chạm tim.
   - Chủ lực: **VO chậm rãi + Nhạc/Tiếng đàn mộc ấm áp** dẫn dòng cảm xúc.
4. **Chặng 4 — Dư âm & Kết (85%–100% thời lượng):**
   - Nhạc nền: **Nâng nhẹ lên `-6` đến `-8 dB` sau câu kết cuối cùng** rồi **fade-out mượt 2–3 giây** (không bao giờ cắt cụt `cut` ở frame cuối!).

---

## PHẦN 2 — CÁCH CHỌN NHẠC NỀN ĐÚNG KHÔNG KHÍ TỪNG CẢNH

### 2.1. Bảng giải mã nhạc nền theo 6 không khí của kênh "Mỗi Tối Một Chuyện"

| Không khí cảnh | Tempo (BPM) | Hòa âm (Giọng) | Nhạc cụ HỢP | Nhạc cụ / Kiểu CẤM | Preset `story.music` trong Beanmen v12 *(và bản chất thật trong `gen_audio_assets.py`)* |
|---|:---:|:---:|---|---|---|
| **Đêm khuya yên tĩnh / Đời thường trầm** | 60–75 BPM | Thứ nhẹ hoặc Trưởng ấm ít hợp âm | Piano đơn nốt thưa, guitar mộc rải chậm, warm pad mỏng, hoặc **chỉ dùng Ambience (`none`)** | Trống điện tử, bass đập, synth chói, nhạc nhanh | **`none`** *(khuyên dùng khi có tiếng đàn/ambience riêng)* hoặc **`sad`** *(72 BPM, A-min, không trống)* |
| **Bí ẩn / Căng thẳng nhẹ (tò mò đêm khuya)** | 70–85 BPM | Thứ (`Am`, `Dm`, `Em`) + hợp âm treo (`sus`) | Dây trầm (cello/pad), piano nốt trầm thưa, âm vang nhẹ | Trống rock, kèn đồng ồn ào, giai điệu vui | **`mystery`** *(80 BPM, A-min/F/Dm/Esus, không trống)* |
| **Buồn lặng / Hoài niệm / Cảm động** | 65–78 BPM | Thứ trầm ấm (`Am – F – C – G`) | Piano mộc chậm, acoustic guitar fingerstyle, violin/cello kéo dài | Trống dồn, synth sắc, nhịp nhảy nhót | **`sad`** *(72 BPM, A-min, không trống)* |
| **Ấm áp / Chữa lành / Sáng hôm sau** | 78–92 BPM | Trưởng dịu (`F – C – Dm – Bb`) | Guitar acoustic nhẹ, piano ấm, kalimba êm (nhưng không chói!) | Nhạc EDM, trống quá to, tiếng chuông game | **`warm`** *(84 BPM, F-maj, không trống)* |
| **Hồi hộp / Kịch tính / Sắp xảy ra biến cố** | 100–115 BPM | Thứ dồn (`Dm – Bb – Asus`) | Bass trầm đập nhịp tim, dây căng, nhịp tick đồng hồ | Nhạc vui, giai điệu trẻ con | **`tense`** *(110 BPM, D-min, có nhịp `pulse`)* |
| **Kể chuyện tò mò / Vui nhẹ ban ngày** | 92–115 BPM | Trưởng sáng (`C`, `G`) | Pluck nhẹ, pizzicato, marimba êm, nhịp nhẹ | Nhạc kinh dị, nhạc buồn thê lương | **`curious`** *(96 BPM, trống nhẹ)* hoặc **`upbeat`** *(118 BPM, trống đầy — CHỈ dùng cảnh vui sôi nổi!)* |

### 2.2. Quy trình nghe thử nhạc 15 giây (3-Step Audition Test) — Không bao giờ chọn nhầm nữa!

Khi tìm được 1 bản nhạc trên YouTube Audio Library hay kho miễn phí, **TUYỆT ĐỐI không nghe 5 giây đầu rồi chốt ngay!** Hãy làm đúng 3 bước:
1. **Nhảy thẳng tới giữa bài (0:30 – 1:00):** Rất nhiều bài 10 giây đầu rất êm, nhưng đến giây 25 bỗng nổ trống EDM hoặc solo saxophone chói tai phá tan video!
2. **Bật chạy song song với file giọng đọc VO thật ở mức nhạc `-15 dB`:**
   - Hỏi tai mình: *"Mình có phải căng tai ra mới nghe rõ từng chữ giọng kể không?"*
   - Nếu nhạc có **giọng hát (vocal)**, **guitar solo chạy nốt liên thanh ở dải trung `500 Hz – 3 kHz`**, hoặc **piano đánh quá dày nốt** → **LOẠI NGAY**, vì nó chiếm đúng dải tần số của giọng nói tiếng Việt!
3. **Kiểm tra "Sự vô hình tích cực":** Nhạc nền giỏi là thứ khiến người xem *cảm thấy* buồn/ấm/hồi hộp, chứ không phải khiến họ chú ý vào bài nhạc hơn là câu chuyện.

### 2.3. Tại sao nhạc bị chê "lạc tông"? — 5 lỗi chí mạng cần tránh
1. **Lạc cảm xúc (Mood Clash):** Cảnh đêm khuya cô đơn/căng thẳng nhưng ghép nhạc `curious`/`upbeat` có trống hi-hat lạch cạch.
2. **Lạc tốc độ (Tempo Clash):** Giọng đọc `rate: "+5%"` chậm rãi thủ thỉ (chuẩn kênh "Mỗi Tối Một Chuyện") nhưng ghép nhạc 120 BPM dồn dập.
3. **Đụng giọng / Đụng điệu (Key Clash):** Có tiếng đàn guitar trong cảnh (ví dụ điệu Sol trưởng) nhưng vẫn mở `music: "sad"` (La thứ) chạy đè ở dưới → 2 giai điệu đánh nhau chát chúa!
4. **Một bài chạy cứng từ đầu đến cuối khi tâm trạng đã đổi ngược:** Đầu phim bực bội/rợn người, cuối phim lại ấm áp chữa lành — nếu 1 bài nhạc buồn thê lương chạy từ giây 0 thì đầu phim đã "lộ bài", còn nếu nhạc rợn chạy tới cuối phim thì đoạn kết ấm áp bị lạnh lẽo!
5. **Có lời hát hoặc melody quá bắt tai:** Khán giả vô thức nghe nhạc thay vì nghe truyện.

---

## PHẦN 3 — CÁCH CHỌN TIẾNG ĐỘNG (FOLEY & SFX) & 4 BẪY NGẦM TRONG BEANMEN v12

### 3.1. Nguyên tắc vàng chọn SFX: "Định luật Thế Giới Thật"
Trước khi đặt bất kỳ SFX nào vào `shot.sfx` hay `beat.sfx`, em tự hỏi **2 câu bắt buộc**:
1. **Cái tiếng này có THẬT SỰ phát ra từ hành động/vật thể đang hiện trên màn hình không?** (VD: gõ vào cửa gỗ → `knock`, mở cửa → `door`, lật giấy → `paper`, đi cầu thang → `footsteps`).
2. **Nếu đem tiếng này đặt vào một bộ phim điện ảnh đời thực lúc nửa đêm, khán giả có bị bật cười hoặc tụt cảm xúc không?** Nếu câu trả lời là CÓ (như tiếng `ding`, `shimmer`, `boing`, `pop`, `success`) → **XÓA NGAY LẬP TỨC!**

### 3.2. Phân loại toàn bộ 65 SFX của Beanmen v12 thành BẢNG TRẮNG & BẢNG ĐEN

*(Kiểm chứng trực tiếp từ [src/catalog.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/src/catalog.ts) và dạng sóng thật trong [scripts/gen_audio_assets.py](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/gen_audio_assets.py)!)*

#### ✅ BẢNG TRẮNG — Foley Đời Thực AN TOÀN cho "Mỗi Tối Một Chuyện"
| Nhóm hành động trên hình | Tên SFX trong Beanmen v12 | Cách dùng đúng |
|---|---|---|
| **Đi lại, bước chân** | `footsteps`, `step` | `footsteps` cho đoạn đi cầu thang/hành lang; `step` cho từng bước lẻ (lưu ý: engine tự đặt `step` khi actor có `moveTo` — đừng đặt trùng thành 2 cặp chân!) |
| **Cửa & Nhà cửa** | `knock`, `door`, `creak` | **`knock`** cho gõ cửa gỗ (KHÔNG dùng `thud`!), **`door`** cho mở/đóng cửa, **`creak`** cho cửa cũ/sàn gỗ kẽo kẹt lúc đêm khuya |
| **Đồ vật & Chuyển động cơ thể** | `rustle`, `paper`, `click`, `type`, `shutter`, `stamp`, `thud`, `glass`, `metal` | `rustle`: trở mình trên chăn/khoác áo; `paper`: lật thư/nhật ký; `click`: bật công tắc đèn; `thud`: **CHỈ** khi có đồ vật rơi/đặt mạnh (KHÔNG dùng cho gõ cửa!) |
| **Thời gian & Cơ thể** | `tick`, `clock`, `heartbeat`, `gasp` | `clock`/`tick`: phòng ngủ đêm khuya yên ắng; `heartbeat`: hồi hộp cận mặt; `gasp`: giật mình nhẹ (dùng rất tiết chế!) |
| **Thiên nhiên & Đường phố** | `rain`, `wind`, `thunder`, `water`, `splash`, `fire`, `birds`, `engine`, `horn`, `meow`, `bark` | `birds`: **chỉ cho cảnh sáng hôm sau**; `rain`/`wind`: cảnh đêm mưa; `engine`/`horn`: cảnh xe buýt/đường phố |

#### ⚠️ BẢNG VÀNG — SFX Điện Ảnh (Chỉ dùng khi thật sự có cao trào kịch tính, tối đa 1–2 lần/phim)
`sub`, `rumble`, `suspense`, `riser`, `drop`, `impact`, `boom`, `crash`, `whoosh`, `swoosh`, `swish`, `whip`, `punch`, `gunshot`, `scratch`, `bell`.
- *Lưu ý:* Với truyện đêm khuya tâm tình (như chuyện cô Lan – ông cụ), hãy đặt **`"noTransitionSfx": true`** ở đầu file JSON để tắt toàn bộ tiếng `whip`/`swoosh`/`swish` khi máy quay di chuyển!

#### 🚫 BẢNG ĐEN — CẤM TUYỆT ĐỐI TRONG TRUYỆN ĐÊM KHUYA / CẢM ĐỘNG / ĐỜI THƯỜNG
| Tên SFX bị CẤM | Thực chất nó kêu như thế nào trong `gen_audio_assets.py`? | Vì sao phá hủy video đêm khuya? |
|---|---|---|
| **`ding`** | Chuông sáng chói 1318 Hz (`bell(1318)`) | Nghe y hệt **tiếng trả lời đúng câu hỏi game show / lò vi sóng**! |
| **`shimmer`** | 4 tiếng chuông kim loại 1568→3136 Hz + tiếng xì 6000 Hz | **Thủ phạm thật trong file đàn guitar của em!** Nghe như phép thuật Disney/thông báo nhận thưởng, KHÔNG giống đàn guitar chút nào! |
| **`success`** | Hợp âm Đô trưởng đi lên C5-E5-G5-C6 | Tiếng **thắng màn chơi game**! |
| **`fail`** | 4 nốt kèn cưa đi xuống (`G-F#-F-E`) | Tiếng **thua game hoạt hình hài**! |
| **`boing`** | Tiếng lò xo tưng tưng 180 Hz | Hoạt hình Tom & Jerry! |
| **`pop`**, **`blip`**, **`squeak`**, **`slide`** | Bong bóng nổ / tiếng bíp UI 1300–1900 Hz / tiếng rít chuột | Âm thanh giao diện app / clip hài meme! |
| **`magic`**, **`sparkle`**, **`chime`** | Chuỗi chuông tiên nữ 1046–4186 Hz | Chỉ dùng cho phim giả tưởng/phép thuật, CẤM trong truyện đời thực! |
| **`cash`**, **`coins`**, **`zap`**, **`alarm`**, **`buzz`**, **`beep`**, **`laugh`**, **`crowd`** | Máy tính tiền / điện giật / chuông báo cháy / tiếng cười giả | Trừ khi hình ảnh thật sự có đồng hồ báo thức hay tiền rơi, tuyệt đối không gắn bừa! |

> [!WARNING]
> **4 "CÁI BẪY SFX NGẦM" TRONG ENGINE BEANMEN v12 EM PHẢI BIẾT ([src/timeline.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/src/timeline.ts)):**
> Dù em KHÔNG viết vào JSON, engine vẫn tự động thêm SFX ở 4 chỗ sau:
> 1. **Dòng 210–212 (`timeline.ts`):** Nếu một `beat` đổi `expression` sang `"shocked"`, `"surprised"`, `"scared"` mà em **không ghi `sfx`**, engine tự chèn **`"pop"`** (tiếng nổ hoạt hình)! Còn nếu đổi sang biểu cảm khác mà không có `pose`/`sfx`, engine tự chèn **`"blip"`** (tiếng bíp UI)! → *Cách né:* Trong truyện đêm khuya, luôn kết hợp đổi `pose` cùng `expression` (hoặc đặt biểu cảm ngay ở đầu shot kế tiếp thay vì beat biểu cảm trần).
> 2. **Dòng 104–109 (`AUTO_FX_SFX`):** Dùng `fx: ["question"]` sẽ tự kêu `"boing"`, `fx: ["confetti"]` tự kêu `"success"`, `fx: ["exclaim"]` tự kêu `"pop"`, `fx: ["glow"]` tự kêu `"chime"`, `fx: ["zzz"]` tự kêu `"squeak"`! → *Cách né:* Truyện đêm khuya chỉ dùng FX ánh sáng/không khí (`dust`, `rain`, `bokeh`, `fogCrawl`, `vignettePulse`), tránh FX hoạt hình!
> 3. **Dòng 233 (`timeline.ts`):** Dùng `insert: { type: "counter" }` sẽ tự chèn **`"ding"`** ở frame 34! → *Cách né:* Không dùng `counter` insert trong truyện đêm khuya!
> 4. **Dòng 189 (`timeline.ts`) & Dòng 356 (`gen_audio_assets.py`):** Frame 0 luôn có một tiếng `"sub"` nhỏ (thường ổn nếu nhẹ), còn `ambience: "hall"` trong `chungcu_hanhlang` có sẵn **7 tiếng bước chân lạ + 4 tiếng người xì xào** — rất sai cho hành lang chung cư lúc nửa đêm! Hãy đổi `ambience` của hành lang đêm sang `"room"` hoặc `"night"`.

---

## PHẦN 4 — CÁCH LẬP CUE SHEET TỪNG SHOT (BẢNG KẾ HOẠCH ÂM THANH)

**Cue Sheet** là tờ bản đồ kỹ thuật ghi rõ từng giây, từng shot có tiếng gì vang lên, to bao nhiêu, dừng lúc nào. Lập Cue Sheet **TRƯỚC** khi ghép âm thanh giúp em không bao giờ ghép thừa, ghép thiếu hay ghép lạc tông.

### Mẫu Cue Sheet chuẩn (áp dụng cho mọi video "Mỗi Tối Một Chuyện")

| Shot | Thời gian (ước tính) | Hình ảnh & Hành động | Không khí | Lớp 2: Ambience | Lớp 3–4: Foley / SFX (+ từ khóa khớp) | Lớp 5: Nhạc nền / Diegetic | Lưu ý Mix |
|---|---|---|---|---|---|---|---|
| `S0` | `0:00–0:05` | ... | ... | ... | ... `@ "từ khóa"` | ... | ... |

### 4 nguyên tắc vàng khi điền Cue Sheet
1. **1 hành động chính = Tối đa 1 tiếng Foley đắt giá:** Đừng nhét 4 tiếng động vào 1 shot 3 giây — tai người sẽ bị loãng và ồn.
2. **Đặt SFX khớp ĐÚNG hành động trong hình (hoặc sớm hơn 1–2 frame = 0.05s):** Trong Beanmen v12, dùng `beat.at: "<từ khớp động tác>"` (VD: `"gõ cửa"`, `"vừa mở"`), KHÔNG đặt dồn tất cả SFX ở `shot.sfx` (giây 0 của shot) nếu hành động diễn ra ở giữa câu!
3. **Dùng kỹ thuật J-Cut & L-Cut nhẹ nhàng:**
   - *J-Cut:* Cho tiếng môi trường/tiếng đàn của cảnh sau **vào trước hình 0.3–0.5 giây** (cảm giác chuyển cảnh cực mượt như phim rạp!).
   - *L-Cut:* Cho dư âm tiếng đàn / câu nhạc của cảnh trước **ngân sang cảnh sau 0.5–1 giây** rồi mới nhỏ dần.
4. **Quy tắc "Khoảng thở" (Breathing Room):** Sau câu nói gây xúc động hoặc cú lật bất ngờ, cho **0.4–0.8 giây không có lời kể** để tiếng môi trường hoặc 2 nốt nhạc ấm ngân lên — khán giả mới kịp thấm!

---

## PHẦN 5 — CÁCH TRỘN ÂM THANH (MIXING) & CHUẨN ÂM LƯỢNG YOUTUBE

### 5.1. Bảng chuẩn âm lượng vàng cho YouTube & Beanmen v12

Thầy đối chiếu luôn cả **chuẩn thực tế của ngành YouTube** lẫn **con số đang chạy thật trong code Beanmen v12** ([scripts/mix.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/mix.ts), [src/Video.tsx](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/src/Video.tsx), [scripts/master-audio.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/master-audio.ts), [scripts/qa/gates.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/qa/gates.ts)):

| Hạng mục | Chuẩn trộn cho truyện kể đêm khuya ("Mỗi Tối Một Chuyện") | Thông số tự động trong Beanmen v12 | Mục đích |
|---|---|---|---|
| **Tổng âm lượng xuất YouTube (Integrated Loudness)** | **`-14.0 LUFS`** *(dao động cho phép `-14.4` đến `-13.6 LUFS`)* | **`-14.0 LUFS`** *(floor ±0.4, stretch ±0.2)* | Đúng chuẩn YouTube — không bị YouTube tự ép nhỏ tiếng và không bé hơn kênh khác! |
| **Đỉnh âm thực (True Peak)** | **`<= -2.0 dBTP`** *(tối đa `-1.5 dBTP`)* | **`<= -2.0 dBTP`** *(floor `-1.5 dBTP`, oversample 4×)* | Tránh méo rè / vỡ tiếng sau khi YouTube nén AAC/Opus |
| **Độ chênh âm lượng (Loudness Range — LRA)** | **`2.0 – 5.0 LU`** *(truyện đêm khuya êm đều, không lúc quá nhỏ lúc giật mình)* | **`<= 2.0 LU`** *(floor `<= 3.5 LU`)* | Người xem đeo tai nghe nghe trước khi ngủ không bị giật mình! |
| **Lớp 1 — Lời kể (VO)** | **`-16` đến `-18 LUFS`** (trước master); EQ cắt ù `< 75 Hz`, giảm đục `-1.5 dB @ 220 Hz`, tăng rõ lời `+2 dB @ 3.2 kHz`, nén `3.5:1` | **`-18.0 LUFS`** (`polishVoice` trong `mix.ts` làm sẵn 100%!) | Giọng kể ấm, sạch, rõ từng phụ âm dù nghe trên loa điện thoại nhỏ |
| **Lớp 5 — Nhạc nền KHI CÓ LỜI KỂ (Ducking)** | Thấp hơn giọng kể **`-14` đến `-18 dB`** *(tức quanh `-32` đến `-36 LUFS`)* | Mặc định **`-11.5 LU`** dưới VO *(với truyện đêm khuya thủ thỉ, nếu nhạc ngoài hơi dày hãy hạ thêm `-3` đến `-5 dB`!)* | Nâng cảm xúc nhưng **TUYỆT ĐỐI không đè lời kể** |
| **Lớp 5 — Nhạc nền KHI NGHỈ GIỮA CÂU (`>= 0.25s`)** | Nâng mượt lên **`-6` đến `-10 dB`** dưới VO, rồi hạ xuống **trước khi chữ tiếp theo bật ra 100–150 ms** (look-ahead!) | Tự nâng lên **`-4.5 LU`** dưới VO với **look-ahead 4 frames (~133 ms)** trong `Video.tsx`! | Lấp khoảng trống tự nhiên, giữ mạch cảm xúc liền lạc |
| **Lớp 2 — Ambience / Room Tone** | Thấp hơn giọng kể **`-16` đến `-22 dB`** *(crossfade `0.3–0.8s` khi đổi phòng)* | **`-12.0 LU`** dưới VO, crossfade `8 frames (~267 ms)` | Xóa hoàn toàn **khoảng lặng chết (dead air)** (`sound.air >= -22 LUFS`) mà không gây tiếng ù khó chịu |
| **Lớp 3 — Foley / SFX hành động** | Tiếng gần quan trọng (`knock`, `door`): **`-8` đến `-12 dB`** dưới VO<br/>Tiếng nhẹ/xa (`step`, `rustle`, guitar vọng qua trần): **`-15` đến `-22 dB`** dưới VO | Nhân theo `volume` của từng cue (`0.15`–`0.50`) × `mix.sfx` | Đủ rõ để tin là thật nhưng không bao giờ làm khán giả giật nảy người! |

### 5.2. 4 kỹ thuật nhỏ nhưng phân biệt ngay "dân chuyên" với "người mới"
1. **Không bao giờ để "khoảng lặng chết" (Dead Air):** Luôn có 1 lớp Room Tone/Ambience chạy xuyên suốt mỗi cảnh. Khi chuyển giữa 2 phòng, crossfade `0.3–0.8s` chứ không để hổng 0.2s im bặt như mất tín hiệu!
2. **Chống tiếng đột ngột chói tai:**
   - Mọi file SFX/nhạc tự thêm vào phải có **fade-in tối thiểu `5–15 ms`** và **fade-out tối thiểu `50–150 ms`** để không bao giờ phát tiếng nổ *"tách"* (digital click).
   - Với tiếng gõ cửa, tiếng chuông, tiếng đàn chói: dùng **Low-Pass hoặc High-Shelf giảm nhẹ `4–8 kHz` khoảng `-3 dB`** cho ấm tai.
3. **EQ "Đào hố nhường giọng" (Vocal Pocket EQ) cho nhạc nền / tiếng đàn:** Khi tiếng đàn guitar hoặc nhạc nền chạy dưới giọng kể, giảm nhẹ `-2` đến `-3 dB` ở vùng **`1 kHz – 3 kHz`** trên track nhạc/đàn — giọng kể tiếng Việt sẽ lập tức nổi lên rõ mồn một mà không cần vặn nhạc nhỏ tới mức biến mất!
4. **Tận dụng tính năng "Drop-in Override" cực thông minh của Beanmen v12:**
   - Trong [scripts/gen_audio_assets.py](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/gen_audio_assets.py) (dòng 4–5): em chỉ cần thả file `.wav` an toàn bản quyền trùng tên vào `public/music/<mood>.wav`, `public/ambience/<name>.wav`, hoặc `public/sfx/<name>.wav`.
   - Khi chạy `npm run make`, [scripts/mix.ts](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/mix.ts) tự động đo EBU R128 LUFS thực tế của từng file em thả vào và tự tính lại hệ số khuếch đại để giữ đúng tỷ lệ với giọng kể!

---

## PHẦN 6 — NGUỒN NHẠC & SFX MIỄN PHÍ AN TOÀN + QUY TRÌNH BẢN QUYỀN YOUTUBE

### 6.1. Hiểu đúng 4 loại giấy phép trước khi tải bất kỳ file nào

| Loại giấy phép | Được đăng YouTube & bật kiếm tiền không? | Có phải ghi nguồn (Credit) trong mô tả không? | Mức độ an toàn |
|---|:---:|:---:|:---:|
| **1. Tự tạo 100% / Thư viện tổng hợp nội bộ của Beanmen (`gen_audio_assets.py`)** | ✅ Có (100%) | Không cần | 🟢 Tuyệt đối (0% Content ID) |
| **2. Public Domain / CC0** *(không giữ bản quyền)* | ✅ Có | Không bắt buộc *(nhưng vẫn nên ghi trong sổ nội bộ)* | 🟢 Rất cao |
| **3. YouTube Audio Library — "Attribution not required"** | ✅ Có | Không bắt buộc | 🟢 Rất cao (do chính YouTube cấp) |
| **4. Creative Commons CC-BY 4.0** *(YouTube Audio Library "Attribution required", Incompetech, Chosic CC-BY)* | ✅ Có | **⚠️ BẮT BUỘC** copy đúng dòng Credit vào Mô tả YouTube! | 🟡 Cao *(nếu ghi credit đủ)* |
| **5. CC-BY-NC (Non-Commercial) / BBC RemArc / Suno Free / Nhạc thương mại** | ❌ **CẤM TUYỆT ĐỐI** | — | 🔴 Nguy hiểm (dính Claim / mất doanh thu / gậy) |

### 6.2. Danh sách nguồn Nhạc & SFX miễn phí NÊN DÙNG (và cái bẫy cần tránh!)

#### 🎵 Nguồn NHẠC NỀN an toàn
1. **YouTube Audio Library** *(studio.youtube.com → Audio Library)* — **ƯU TIÊN SỐ 1!**
   - Lọc theo *Mood* (`Calm`, `Sad`, `Dark`, `Romantic`) + *Instrument* (`Acoustic Guitar`, `Piano`, `Ambient`).
   - Lọc *License type*: chọn **YouTube Audio Library license** (không cần ghi nguồn, an toàn gần như tuyệt đối). Nếu chọn *Creative Commons Attribution*, copy nguyên văn đoạn credit YouTube đưa sẵn.
2. **Thư viện tổng hợp gốc của Beanmen (`scripts/gen_audio_assets.py`)** — 100% sinh toán học bằng `numpy`, không bên thứ 3 nào sở hữu.
3. **FreePD.com** — Toàn bộ là **CC0 (Public Domain)**, dùng thương mại thoải mái, không cần ghi nguồn.
4. **Incompetech (Kevin MacLeod)** & **Chosic.com** *(chỉ chọn tag `CC0` hoặc `CC-BY`)* — Cực nhiều bài piano/ambient đêm khuya chất lượng, nhớ ghi đúng dòng Attribution với track `CC-BY`.
5. **Musopen.org** — Kho nhạc cổ điển (piano/guitar cổ điển) bản thu **Public Domain / CC0** (phải xem đúng dòng License từng bản thu, KHÔNG tải bản thu có bản quyền biểu diễn!).
6. **Pixabay Music** *(Dùng được NHƯNG PHẢI CẨN THẬN!)* — Nhiều nghệ sĩ trên Pixabay vẫn đăng ký **Content ID** qua bên thứ 3 (như HAAWK / Identifyy / AdRev). Nếu tải từ Pixabay:
   - **BẮT BUỘC tải nút "Download License Certificate" (file PDF)** ngay lúc tải nhạc.
   - Ưu tiên bài có nhãn **"No Content ID / Safe for YouTube"** và luôn test Unlisted trước khi công khai!

#### 🔊 Nguồn TIẾNG ĐỘNG (FOLEY & SFX) an toàn
1. **YouTube Audio Library — tab Sound Effects** — Miễn phí, an toàn tuyệt đối cho YouTube.
2. **Freesound.org** — Kho foley đời thực lớn nhất thế giới (có đủ tiếng gõ cửa gỗ, mở cửa chung cư, guitar acoustic mộc, phòng ngủ đêm!). **BẮT BUỘC bật bộ lọc License = `Creative Commons 0 (CC0)`** ở cột bên trái trước khi tìm!
3. **Sonniss GDC Game Audio Bundles** — Gói SFX chuyên nghiệp miễn phí hằng năm, giấy phép Royalty-Free cho phép dùng thương mại (lưu file PDF/TXT giấy phép đi kèm gói).
4. **ZapSplat.com** — Kho foley rất sạch *(gói miễn phí BẮT BUỘC ghi credit `Sound effects obtained from https://www.zapsplat.com` trong mô tả YouTube)*.
5. **⚠️ CẢNH BÁO BẪY BBC Sound Effects:** Giấy phép *RemArc* của BBC **CHỈ cho mục đích cá nhân/giáo dục/nghiên cứu — CẤM dùng cho kênh YouTube thương mại/bật kiếm tiền!** Đừng tải nhầm!

### 6.3. Danh sách âm thanh CẤM TUYỆT ĐỐI khi đăng YouTube
- ❌ Mọi bài nhạc thương mại (V-Pop, US-UK, K-Pop, OST phim, nhạc Lofi của các hãng đĩa) — **kể cả chỉ lấy 3–5 giây!** (Content ID nhận diện được chỉ trong vài giây — không có "luật 5 giây miễn phí" nào trên YouTube cả!).
- ❌ Nhạc **cover, karaoke, slowed + reverb, sped-up, nightcore** của bài hát có bản quyền *(vẫn vi phạm quyền tác giả giai điệu/composition!)*.
- ❌ Nhạc tải lại từ **TikTok, CapCut, hoặc các kênh YouTube tự ghi "No Copyright Music / Nhạc không bản quyền"** mà không có link giấy phép gốc chính chủ (rất nhiều kênh lừa đảo gắn Content ID sau khi video bạn lên view!).
- ❌ Nhạc tạo bằng **AI gói miễn phí** (như Suno Free / Udio Free) không cấp quyền thương mại (Commercial Rights) — muốn dùng nhạc AI bật kiếm tiền bắt buộc phải có gói trả phí cấp quyền thương mại và lưu hóa đơn + ngày tạo!

### 6.4. Quy trình kiểm tra Content ID TRƯỚC KHI ĐĂNG & Cách xử lý khi bị Claim

#### ✅ Quy trình 3 bước kiểm tra Content ID trước khi công khai (Bắt buộc 100%)
1. **Bước 1 (Test sớm track nhạc mới):** Nếu mới tải 1 bản nhạc từ Pixabay/Chosic/Freesound, trước khi dựng cả video 10 phút, em ghép thử bản nhạc đó với 1 màn hình đen dài đúng độ dài bài, upload lên YouTube ở chế độ **Không công khai (Unlisted)** hoặc **Riêng tư (Private)**.
2. **Bước 2 (Chờ YouTube Checks chạy xong 100%):** Mở **YouTube Studio → Content → cột Restrictions (Hạn chế)**. Chờ 10–30 phút (tốt nhất để qua 1–2 tiếng) cho bước **Checks / Copyright** chạy xong. Phải thấy dấu tích xanh **"No issues found" (Không phát hiện vấn đề nào)** mới được đưa vào video chính thức!
3. **Bước 3 (Upload video thật luôn ở chế độ Unlisted/Scheduled trước ít nhất 2 giờ):** Chỉ bật Công khai / Công chiếu `19:00` sau khi bước Checks báo xanh tuyệt đối!

#### 🛠️ Nếu lỡ bị thông báo bản quyền — xử lý bình tĩnh theo đúng 2 loại:
- **Phân biệt rõ:**
  - **Content ID Claim (Khiếu nại Content ID):** Không làm chết kênh, không tính gậy, chỉ chia/chuyển doanh thu quảng cáo sang chủ nhạc (hoặc chặn ở vài quốc gia).
  - **Copyright Strike (Cảnh cáo / Gậy bản quyền):** Nghiêm trọng (3 gậy khóa kênh) — thường chỉ xảy ra khi cố tình dùng trái phép hoặc tranh chấp gian dối!
- **Cách xử lý 2 tình huống Content ID Claim:**
  - **Trường hợp A — Em CHẮC CHẮN có giấy phép hợp lệ trong tay** *(VD: tải từ Pixabay có file License Certificate PDF, hoặc CC0 Freesound, hoặc YouTube Audio Library)*:
    1. Mở YouTube Studio → nhấn vào dòng Claim → chọn **Actions → Dispute (Tranh chấp)**.
    2. Chọn lý do **License (Tôi có giấy phép sử dụng nội dung này)** hoặc **Public Domain** (nếu CC0).
    3. Dán đầy đủ: Tên bài, tác giả, URL trang gốc, Mã số chứng chỉ giấy phép (Certificate ID), đường dẫn/nội dung điều khoản cấp phép, khẳng định lịch sự rõ ràng. Với Pixabay, bên Content ID (thường là HAAWK/Identifyy) sẽ tự gỡ Claim trong 1–5 ngày!
  - **Trường hợp B — Em KHÔNG chắc chắn hoặc tải nhầm nhạc không rõ nguồn:**
    - **TUYỆT ĐỐI KHÔNG bấm Dispute bừa!** (Thua tranh chấp hoặc kháng cáo sai có thể dẫn tới Copyright Strike!).
    - Dùng ngay tính năng **Replace Song / Mute Song** có sẵn trong YouTube Studio để đổi sang nhạc của YouTube Audio Library, hoặc thay track sạch trong Beanmen rồi xuất lại video (nếu chưa công khai).

### 6.5. Cách lưu Hồ Sơ Giấy Phép (License Ledger) để chứng minh bất cứ lúc nào

Tạo thư mục `licenses/` trong máy (hoặc Google Drive kênh) với quy tắc đặt tên theo từng tập:
```text
licenses/
├── LICENSE_LEDGER.csv              <-- Bảng tổng hợp mọi track đã dùng trên toàn kênh
└── B03_tieng-dan-nua-dem/
    ├── guitar_acoustic_cc0_freesound_screenshot.png
    ├── warm_pad_pixabay_certificate.pdf
    └── credit_youtube_description.txt
```

**Mẫu bảng `LICENSE_LEDGER.csv` (ghi ngay NGAY LÚC TẢI FILE, đừng để làm xong mới nhớ lại!):**

| Mã Tập | Tên file trong máy | Tên gốc & Tác giả | Nguồn URL | Loại giấy phép | Cần Credit? | File chứng từ đã lưu | Ngày tải | Kết quả Test Unlisted |
|---|---|---|---|---|:---:|---|---|:---:|
| `B03` | `sfx/guitar_muffled.wav` | *Soft Acoustic Arpeggio in Am* — UserX | `https://freesound.org/s/...` | CC0 1.0 | Không | `guitar_cc0_screenshot.png` | `2026-12-03` | ✅ No issues |
| `B03` | `music/warm_night.wav` | *Midnight Comfort* — ArtistY | YouTube Audio Library | YTAL (No Attr) | Không | *(ID lưu trong YTAL)* | `2026-12-03` | ✅ No issues |

---

## PHẦN 7 — QUY TRÌNH TỰ KIỂM TRA BẰNG TAI (EAR-CHECK QA) TRƯỚC KHI GIAO VIDEO

### 7.1. Vũ khí kiểm tra nhanh của riêng Beanmen v12: chế độ `--sound`!
Đừng chờ render cả video 3D nặng mất 10 phút rồi mới nghe âm thanh! Beanmen v12 có sẵn lệnh **chỉ xuất & đo âm thanh trong vài giây**:
```bash
npm run make -- stories/tieng-dan-luc-nua-dem-tang-tren.json --sound
```
Lệnh này xuất file `out/<slug>/<slug>-sound.m4a` đã qua đủ dây chuyền trộn + master `-14 LUFS`, và tự động in ra bảng kiểm tra 6 cổng âm thanh (`sound.lufs`, `sound.peak`, `sound.lra`, `sound.bed`, `sound.air`, `sound.width`)!

### 7.2. Quy trình nghe 3 vòng (3-Pass Ear Test) — Làm đủ 3 vòng mới được giao!
1. **Vòng 1 — Nghe mù bằng tai nghe (Nhắm mắt, KHÔNG nhìn màn hình):**
   - Bật `out/<slug>/<slug>-sound.m4a`. Nghe từ giây `0:00` đến hết.
   - Đánh dấu ngay từng giây nào khiến em thấy: *"Ủa tiếng gì chói/vô duyên/lạc quẻ thế này?"* hoặc *"Đoạn này bị im bặt ghê quá"* hoặc *"Không nghe rõ chữ vừa đọc"*.
2. **Vòng 2 — Nghe kèm hình ở 3 mức loa khác nhau:**
   - **Loa điện thoại mức nhỏ (30%):** Lời kể có rõ 100% không? Nếu phải căng tai → hạ nhạc nền xuống thêm `3 dB`!
   - **Tai nghe mức chuẩn (70%):** Kiểm tra tiếng tách/click lúc chuyển cảnh, kiểm tra Foley (`knock`, `door`, `footsteps`) có khớp từng nhịp tay/chân trên hình không, kiểm tra 2 track nhạc có đánh nhau không.
   - **Loa to (100%):** Kiểm tra có âm nào đột ngột nổ gắt làm giật mình hoặc rè méo không.
3. **Vòng 3 — Rà bảng 10 lỗi âm thanh thường gặp (dính dù chỉ 1 mục = SỬA NGAY!):**
   - [ ] **1.** Lọt SFX bảng đen (`ding`, `shimmer`, `success`, `fail`, `boing`, `pop`, `blip`) vào truyện đêm khuya?
   - [ ] **2.** Nhạc nền sai tâm trạng hoặc chạy quá nhanh/ồn so với giọng kể?
   - [ ] **3.** Nhạc nền lấn át giọng kể (không ducking đủ `-14` đến `-18 dB`)?
   - [ ] **4.** Có 2 nguồn nhạc (VD: tiếng đàn + nhạc nền) khác tông/khác nhịp đánh nhau?
   - [ ] **5.** Foley sai vật liệu/hành động (gõ cửa mà kêu `thud` rơi đồ, mở cửa mà không có tiếng `door`)?
   - [ ] **6.** Tiếng động bị lệch thời điểm (tay gõ xong 1 giây mới kêu cốc-cốc)?
   - [ ] **7.** Có khoảng lặng chết (`dead air` im bặt như tắt loa) giữa 2 shot?
   - [ ] **8.** Tiếng cắt cụt ngang hoặc phát tiếng nổ *"tách"* khi bắt đầu/kết thúc?
   - [ ] **9.** Tổng âm lượng lệch khỏi `-14 LUFS` hoặc đỉnh quá `-1.5 dBTP` (kiểm bằng `--sound`)?
   - [ ] **10.** Thiếu hồ sơ chứng minh bản quyền hoặc chưa chạy test Content ID (Unlisted) cho track ngoài?

---

## PHẦN 8 — VÍ DỤ THỰC CHIẾN TOÀN DIỆN: VIDEO TRUYỆN ĐÊM KHUYA "TIẾNG ĐÀN LÚC NỬA ĐÊM TẦNG TRÊN"

Áp dụng toàn bộ kiến thức trên vào **chính câu chuyện 11 shot của em** ([stories/tieng-dan-luc-nua-dem-tang-tren.json](file:///home/antigravity/beanmen_work/src/beanmen-v41-full/stories/tieng-dan-luc-nua-dem-tang-tren.json)):

### 8.1. Chẩn đoán 4 lỗi thật đang có trong file JSON hiện tại
1. **Shot 0, Shot 6, Shot 9 dùng `"sfx": "shimmer"`** → Ra tiếng chuông game show/phép thuật 1568–3136 Hz! **PHẢI XÓA 100%** và thay bằng tiếng đàn guitar acoustic thật!
2. **Shot 2 & Shot 8 dùng `"sfx": "thud"` cho `"gõ cửa"`** → Ra tiếng vật nặng rơi bịch! **PHẢI ĐỔI sang `"knock"`**.
3. **Shot 3 `"Cửa vừa mở"` thiếu `"door"`**, nên cánh cửa mở ra im re thiếu chân thực.
4. **`chungcu_hanhlang` gắn `ambience: "hall"`** → Hành lang lúc nửa đêm lại có tiếng người xì xào và 7 tiếng bước chân ma! Đêm khuya phải đổi sang `room` yên tĩnh (hoặc `night` cực nhỏ).

### 8.2. Chiến lược Nhạc Nền & Xử Lý Tiếng Đàn Guitar (Cốt lõi để video hay như phim!)

- **Tuyệt chiêu chống lạc tông:** Trong câu chuyện này, **tiếng đàn guitar chính là nhân vật thứ 3**! Vì vậy:
  - Chọn **1 bản thu duy nhất** tiếng guitar acoustic fingerstyle chậm rãi, ấm, **điệu La thứ (`A minor`, 65–72 BPM)** từ Freesound (CC0) hoặc YouTube Audio Library.
  - **Không bật nhạc nền synth/piano nào đè lên từ Shot 0 đến Shot 3** (để tránh lạc tông và giữ cảm giác thực tế đêm khuya!).
  - Nếu muốn thêm nhạc nền ấm nhẹ ở **Shot 5 → Shot 10**, CHỈ dùng 1 lớp **warm pad / soft strings cùng điệu La thứ (`A minor`)** rất mỏng (`-18` đến `-20 dB` dưới VO) hòa làm nền cho chính cây đàn guitar — hoặc dùng **`story.music: "none"`** và để riêng tiếng guitar mộc + room tone gánh trọn cảm xúc (cực kỳ điện ảnh và mộc mạc cho kênh *"Mỗi Tối Một Chuyện"*!).

- **Xử lý 3 tầng khoảng cách cho ĐÚNG CÙNG 1 FILE TIẾNG ĐÀN GUITAR** *(tạo ra bằng 2 dòng lệnh FFmpeg từ 1 file gốc `guitar_clean.wav` — 100% cùng tông, không bao giờ lệch điệu!)*:
  1. **Tầng 1 — Vọng qua trần bê tông (`guitar_upstairs.wav`, dùng cho Shot 0–1):** Lọc bỏ dải cao (low-pass `950 Hz`) + giảm dải trầm ù (`highpass 140 Hz`) + hạ nhỏ (`-18` đến `-22 dB` dưới VO). Tai người nghe lập tức thấy *"à, tiếng đàn từ tầng trên vọng xuống xuyên trần nhà!"*.
  2. **Tầng 2 — Nghe ngoài hành lang sau cánh cửa (`guitar_hallway.wav`, dùng cho Shot 2):** Lọc nhẹ hơn (low-pass `1800 Hz`) + âm lượng vừa (`-15 dB` dưới VO) — to và rõ dần khi cô Lan bước tới cửa!
  3. **Tầng 3 — Cận cảnh trong phòng khách ông cụ (`guitar_close.wav`, dùng cho Shot 6–7 & 9–10):** Mở sạch toàn dải ấm, đào nhẹ hố giọng `-2.5 dB @ 2.2 kHz` để nhường lời kể cô Lan/người kể (`-12` đến `-14 dB` dưới VO, tự nâng lên `-7 dB` ở khoảng nghỉ!).

```bash
# Tạo bản tiếng đàn vọng xuyên trần bê tông (Shot 0-1) từ file gốc guitar_clean.wav:
ffmpeg -y -i guitar_clean.wav -af "highpass=f=140,lowpass=f=950,volume=-4dB" public/sfx/guitar_upstairs.wav

# Tạo bản tiếng đàn nghe sau cánh cửa hành lang (Shot 2):
ffmpeg -y -i guitar_clean.wav -af "highpass=f=110,lowpass=f=1800,volume=-2dB" public/sfx/guitar_hallway.wav

# Tạo bản tiếng đàn mộc cận cảnh đã đào hố nhường giọng kể (Shot 6-7, 9-10):
ffmpeg -y -i guitar_clean.wav -af "highpass=f=90,equalizer=f=2200:t=q:w=1.2:g=-2.5,highshelf=f=5500:g=-2" public/sfx/guitar_close.wav
```

### 8.3. Cue Sheet hoàn chỉnh cho cả 11 Shot ("Tiếng Đàn Lúc Nửa Đêm Tầng Trên")

*Cấu hình chung trong JSON:* `"noTransitionSfx": true` *(tắt sạch tiếng vút whip/swoosh)*, `"music": "none"` *(nếu tự điều khiển guitar + pad theo từng hồi — hoặc `"sad"` ở bản đơn giản sau khi đã thay `public/music/sad.wav` bằng 1 track guitar/pad A-minor cực êm và xóa toàn bộ `shimmer`!).*

| Shot | Lời kể & Hành động chính | Không khí | Lớp 2: Ambience | Lớp 3: Foley / SFX (+ khớp từ) | Xử lý Tiếng đàn & Nhạc nền | Ghi chú sửa lỗi |
|:-:|---|---|---|---|---|---|
| **S0** | *"Nửa đêm, tiếng đàn guitar vọng xuống từ tầng trên, cô Lan trở mình mãi mà không ngủ được."* | Đêm khuya tĩnh, hơi khó chịu | `room` (`-20 dB`) + `clock` tích tắc siêu nhỏ | `rustle` `@ "trở mình"` (`-16 dB`) | **`guitar_upstairs`** (mờ, low-pass 950 Hz, `-18 dB` `@ "tiếng đàn"`) — **CHƯA bật nhạc nền!** | ❌ Bỏ `shimmer`! |
| **S1** | *"Đàn lúc nửa đêm thế này, ai mà ngủ cho nổi."* | Bực dọc, mất ngủ | `room` (`-20 dB`) | `rustle` `@ "ngủ cho nổi"` (kéo chăn) | Giữ **`guitar_upstairs`** rải đều rất nhỏ (`-18 dB`) để khán giả thấy nỗi bực của cô Lan | Không thêm tiếng bíp hay tiếng thở dài lố |
| **S2** | *"Cô khoác áo, đi lên cầu thang, định gõ cửa mắng cho một trận."* | Hơi căng thẳng, bước đi dứt khoát | `room` tĩnh *(KHÔNG dùng `hall` có tiếng xì xào!)* | `footsteps` `@ "đi lên cầu thang"` (`-14 dB`)<br/>**`knock`** `@ "gõ cửa"` (`-9 dB`) | **`guitar_hallway`** (low-pass 1800 Hz, `-15 dB`) **NGỪNG BẶT ngay sau tiếng `knock`!** | ❌ Đổi `thud` → **`knock`**! Không để 2 bộ bước chân trùng nhau |
| **S3** | *"Cửa vừa mở, cô khựng lại. Ông cụ tầng trên ôm cây đàn guitar, mắt đỏ hoe."* | **Cú khựng — Lặng người** | `room` cực tĩnh (`-22 dB`) | **`door`** (mở nhẹ, `-11 dB`) `@ "Cửa vừa mở"` | **IM LẶNG NHẠC & ĐÀN!** (0.5s thở yên ắng ngay lúc *"khựng lại"*) | ✅ Thêm `door`! Sự im lặng tạo sức nặng cực lớn! |
| **S4** | *"Ông khẽ nói, tôi tập đàn cho vợ tôi nghe. Bà ấy mất trí nhớ rồi, chỉ còn nhớ mỗi bài này thôi."* | Nghẹn ngào, chạm tim | `room` ấm tĩnh (`-22 dB`) | Không cần SFX thừa *(chỉ giữ giọng kể thủ thỉ)* | Cuối câu (`"chỉ còn nhớ mỗi bài này thôi"`) bắt đầu **fade-in rất êm** 1 lớp warm pad A-min (`-20 dB`) | Giọng kể là Vua — tuyệt đối không chen tiếng động lặt vặt |
| **S5** | *"Cô Lan đứng lặng một lúc, rồi ngồi xuống, nghe hết bài đàn."* | Lắng xuống, đồng cảm | `room` (`-22 dB`) | `rustle` siêu nhẹ `@ "ngồi xuống"` (`-19 dB`, ngồi lên ghế sofa) | Pad ấm giữ rất nhỏ; chuẩn bị **J-Cut** tiếng dây đàn đầu tiên vào 0.3s trước S6 | Không để `thud` khi ngồi ghế! |
| **S6** | *"Tiếng đàn chậm rãi, buồn buồn, mà ấm lạ thường, như ru người ta ngủ."* | **Đỉnh cảm xúc — Ấm & Mộc** | `room` (`-22 dB`) | *(Bỏ `shimmer`!)* | **`guitar_close`** (mộc, sạch, ấm, `-13 dB` dưới VO, nâng lên `-7 dB` ở đoạn nghỉ sau `"ấm lạ thường"`) | ❌ Bỏ `shimmer`! Đây là khoảnh khắc tiếng đàn tỏa sáng nhất |
| **S7** | *"Cô nghe mà quên cả cơn giận ban nãy, quên cả đêm mất ngủ."* | Thư thái, chữa lành | `room` (`-22 dB`) | Không cần SFX | Giữ mạch **`guitar_close`** liên tục từ S6 (**không restart lại từ đầu!**) + pad cực mỏng | Cuối S7 **fade out 1.0s** để chuyển qua sáng hôm sau |
| **S8** | *"Sáng hôm sau, cô mang một hộp bánh lên gõ cửa."* | Sáng ấm, tươi dịu | `room` + **`birds`** cực nhẹ ngoài cửa sổ (`-20 dB`) | `paper` nhẹ `@ "hộp bánh"` (`-17 dB`)<br/>**`knock`** nhẹ nhàng `@ "gõ cửa"` (`-11 dB`) | Nhạc sáng ấm rất nhẹ (`warm` acoustic `-17 dB`), không trống | ❌ Đổi `thud` → **`knock`**! `birds` chỉ xuất hiện từ S8 để báo hiệu đã sang sáng hôm sau |
| **S9** | *"Từ hôm đó, tối nào tầng trên cũng có hai người ngồi nghe đàn."* | Ấm áp, hạnh phúc dịu | `room` (`-21 dB`) | *(Bỏ `shimmer`!)* | **`guitar_close`** quay lại êm ái + pad ấm A-minor hòa cùng (`-14 dB` dưới VO) | ❌ Bỏ `shimmer`! |
| **S10** | *"Đằng sau tiếng ồn làm mình khó chịu, có khi là một câu chuyện khiến mình lặng người."* | Dư âm sâu lắng | `room` (`-21 dB`) | Không cần SFX | Giọng kể kết xong → **`guitar_close` nâng nhẹ lên `-7 dB` trong 1.2s** rồi **fade-out mượt 2.5s về 0**! | Không bao giờ cắt ngang nhạc ở frame cuối! |

### 8.4. Tóm tắt nhanh: SFX NÊN DÙNG vs CẤM cho video tiếng đàn đêm khuya
- **✅ NÊN DÙNG (chỉ 5 tiếng tự nhiên):** `room` (ambience), `rustle` (trở mình/ngồi ghế), `footsteps` (lên cầu thang), `knock` (gõ cửa), `door` (mở cửa), `birds` (siêu nhỏ riêng ở cảnh sáng hôm sau S8), cộng **3 phiên bản của đúng 1 file tiếng guitar mộc CC0** (`guitar_upstairs`, `guitar_hallway`, `guitar_close`).
- **🚫 CẤM TUYỆT ĐỐI:** `shimmer`, `ding`, `chime`, `sparkle`, `magic`, `success`, `fail`, `boing`, `pop`, `blip`, `squeak`, `thud` (khi gõ cửa), `whip`/`swoosh`/`swish` (bật `noTransitionSfx: true`), `hall` (có tiếng người xì xào lúc nửa đêm), và nhạc có trống dập hoặc khác giọng với cây đàn guitar!
