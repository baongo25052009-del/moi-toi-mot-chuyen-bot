# 🎥 KINH THÁNH QUAY PHIM, GÓC MÁY & DỰNG HÌNH ĐIỆN ẢNH CHO MUSE AI (Beanmen v9 Cinematography Bible)

> **BẮT BUỘC ĐỌC KẾT HỢP CÙNG `MUSE_OPEN_WORLD_DIRECTOR_MANUAL.md` VÀ `MUSE_VIRAL_GROWTH_AND_STORYTELLING_BIBLE.md`.**
> Tài liệu này biến Muse AI từ "đặt camera đại khái" thành **Đạo diễn Hình ảnh (Director of Photography — DoP) chuẩn Pixar / Makoto Shinkai / Rick's Clips**: làm chủ toàn bộ **37 thông số quay phim & dựng hình cốt lõi + 12 bí kíp Hollywood bổ sung**, kèm **code JSON thực thi thật trong engine 3D Beanmen v9** và **công cụ chấm điểm tự động `story-doctor.ts --cinema`**.

---

## MỤC LỤC 8 CHƯƠNG ĐẠO DIỄN HÌNH ẢNH
1. [Chuyển Động Camera — 18 Cú Máy, Tỷ Lệ Đứng Yên, Tốc Độ, Thời Điểm & Nhịp Dừng](#phần-1--chuyển-động-camera--18-cú-máy-tỷ-lệ-đứng-yên-tốc-độ--nhịp-dừng)
2. [Độ Cao, Góc Nghiêng, Tiêu Cự Ống Kính & Góc Nhìn (Low, Worm, High, Bird, OTS, POV, Dutch)](#phần-2--độ-cao-góc-nghiêng-tiêu-cự-ống-kính--góc-nhìn-điện-ảnh)
3. [Cỡ Cảnh, Kích Thước, Vị Trí Chủ Thể & Bố Cục 3 Lớp Chiều Sâu (FG–MG–BG)](#phần-3--cỡ-cảnh-kích-thước-quy-tắc-13--chiều-sâu-3-lớp-fg-mg-bg)
4. [Nghệ Thuật Cắt Cảnh & 12 Kiểu Chuyển Cảnh (Cut, Dissolve, WipePass, MatchCut, Whip)](#phần-4--nhịp-cắt-cảnh--12-kiểu-chuyển-cảnh-điện-ảnh)
5. [Hiệu Ứng Quang Học Thật: Action Shake, Rack Focus DoF & Motion Blur](#phần-5--hiệu-ứng-quang-học-thật-rung-theo-hành-động-rack-focus-dof--motion-blur)
6. [Tính Liên Tục Hướng Chuyển Động (Quy Tắc 180°), Đồng Bộ Lời Kể & Chống Lặp](#phần-6--quy-tắc-180-đồng-bộ-lời-kể-chống-lặp--vòng-lặp-đầu-cuối-seamless-loop)
7. [12 Bí Kíp Quay Phim Hollywood Bổ Sung (J-Cut, 30° Rule, Lead Room, Pacing Pyramid, Safe-Zone 9:16)](#phần-7--12-bí-kíp-quay-phim-hollywood-bổ-sung-độc-quyền)
8. [Bộ Lệnh Kiểm Định Quay Phim Tự Động (`story-doctor.ts --cinema`)](#phần-8--quy-trình-kiểm-định-quay-phim-trước-khi-xuất-video)

---

## PHẦN 1 — CHUYỂN ĐỘNG CAMERA: 18 CÚ MÁY, TỶ LỆ ĐỨNG YÊN, TỐC ĐỘ & NHỊP DỪNG

### 1.1. Tỷ Lệ Camera Đứng Yên vs Chuyển Động (Chuẩn Viral Shorts & Kể Chuyện)
| Thể loại video | Tỷ lệ đứng yên (`locked` / `static`) | Tỷ lệ camera chuyển động | Mục đích tâm lý |
|---|---|---|---|
| **Shorts / TikTok / Rick's Clips (30–60s)** | **10% – 20%** *(tối đa 1–2 cảnh/video)* | **80% – 90%** | Giữ não người xem luôn kích thích, không trượt tay lướt qua |
| **Kể chuyện hài / Deadpan twist** | **15% – 25%** | **75% – 85%** | Dùng `locked` đúng 1 cảnh mặt đơ ngay cú punchline để tạo độ "tỉnh" cực hài! |
| **Kể chuyện trầm lắng / Tâm lý / Kinh dị** | **25% – 35%** | **65% – 75%** | Đứng yên tạo áp lực ngột ngạt trước khi `crashZoom` hoặc `dollyZoom` nổ ra |

> **NGUYÊN TẮC VÀNG:** Không bao giờ để `static`/`locked` chiếm quá **30%** số cảnh (video sẽ chết cứng như PowerPoint!), nhưng cũng **đừng quay loạn 100%** ở tốc độ cao — luôn chừa **1 cú `locked` hoặc `camEase: "goThenHold"`** để mắt người xem kịp đọc biểu cảm cú twist!

### 1.2. Toàn Bộ 18 Cú Máy Trong Engine Beanmen v9 (`shot.camera`)
| Nhóm chuyển động | Tên `camera` | Hiệu ứng hình ảnh 3D thật | Dùng khi nào? |
|---|---|---|---|
| **Đứng yên** | `locked` | Tripod khóa chết 0°/s, 0 rung | Cú hài mặt đơ (`deadpan`), đối chất căng thẳng, khung hình đối xứng |
| **Đứng yên nhẹ** | `static` | Cố định cực êm (1.5°/s hơi thở nhẹ) | Nghe câu thoại sâu sắc, nhìn rõ bảng chữ/chi tiết nhỏ |
| **Tiến gần / Lùi xa** | `pushIn` | Tiến dần vào chủ thể (-20%/s) | **Tăng căng thẳng, nhấn mạnh bí mật, tiến vào suy nghĩ nhân vật** |
| | `pullOut` | Lùi dần ra mở rộng không gian (+21%/s) | **Tiết lộ sự thật lớn hơn, cô đơn, kết cảnh mở rộng bối cảnh** |
| | `crashZoom` | Lao zoom cực gắt trong 0.3s đầu | **Cú sốc, phát hiện bất ngờ, gào thét, plot twist cực mạnh!** |
| | `dollyZoom` | **Hiệu ứng Hitchcock Vertigo!** Camera lùi xa đồng thời tiêu cự hẹp lại -> nhân vật giữ nguyên kích thước còn hậu cảnh co giãn méo không gian! | **Khoảnh khắc "chết lặng nhận ra sự thật kinh hoàng" / sốc tâm lý đỉnh cao!** |
| **Quay ngang / Dọc** | `panLeft` / `panRight` | Li máy ngang theo hướng trái/phải | Quét không gian rộng, hé lộ nhân vật thứ 2 ẩn ngoài khung, nối chuyển động chạy |
| | `panUp` / `panDown` | Li máy dọc lên trời / xuống đất | Ngước nhìn tòa nhà khổng lồ, nhìn từ mặt xuống đôi giày/vật rơi |
| | `craneUp` | Cẩu máy bay cao lên + lùi nhẹ | **Mở màn sử thi hoặc kết phim đẹp như anime (sân thượng, bãi biển, chùa)** |
| | `craneDown` | Cẩu máy hạ từ trên cao đáp xuống nhân vật | Dẫn người xem từ thế giới lớn bước thẳng vào câu chuyện cá nhân |
| **Xoay quanh chủ thể** | `orbit` / `arcLeft` / `arcRight` | Xoay vòng cung điện ảnh quanh nhân vật | **Khoảnh khắc anh hùng (`hero`), quyết tâm, hội ngộ, đàm phán 2 người** |
| **Xuyên không gian** | `flyThrough` | Bay xuyên thẳng vào chiều sâu 3D (có nghiêng cánh nhẹ) | Bay dọc con hẻm đêm, xuyên rừng tre, lao vào đường hầm/cửa sổ |
| **Bám theo hành động** | `tracking` | Trượt ngang đồng tốc bám theo nhân vật có `moveTo` | Nhân vật đang chạy (`run`), đi bộ (`walk`) hoặc rón rén (`sneak`) xuyên cảnh |
| **Trôi tự nhiên** | `drift` | Trôi điện ảnh nhẹ nhàng đa trục | Cảnh kể chuyện nhịp chuẩn, dẫn dắt tự nhiên |

### 1.3. Thời Lượng, Tần Suất Cú Máy Dài, Tốc Độ, Thời Điểm Bắt Đầu & Nhịp Di Chuyển–Dừng
Engine v9 cho phép Muse AI điều khiển từng mili-giây bằng 4 tham số mới trên `shot`:

- **`camSpeed` (`0.0` đến `3.0`, mặc định `1.0`):**
  - `0.35 – 0.6`: Trầm lắng, thơ mộng, hoàng hôn, hồi tưởng.
  - `0.9 – 1.2`: Nhịp kể chuyện chuẩn hàng ngày.
  - `1.6 – 2.5`: Kịch tính, rượt đuổi, tranh cãi nảy lửa.
- **`camStart` (giây, mặc định `0`):** **Thời điểm camera bắt đầu di chuyển.**
  - Đặt `camStart: 0.8` -> camera **đứng im 0.8 giây đầu** cho khán giả quan sát khung hình, rồi mới bất ngờ tiến vào đúng lúc nhân vật nói từ khóa!
- **`camDuration` (giây):** **Thời lượng chuyển động camera.**
  - Đặt `camDuration: 1.4` trong shot dài 3.5s -> camera chạy mượt trong 1.4s rồi **dừng khóa gọn (landing)** ở 2.1s còn lại để tôn biểu cảm!
- **`camEase` (Nhịp di chuyển và dừng):**
  - `"linear"`: Đều tăm tắp (máy móc, hồi hộp kiểu Kubrick).
  - `"easeIn"`: Khởi đầu chậm rồi tăng tốc lao vào cao trào.
  - `"easeOut"`: Phóng nhanh đầu cảnh rồi phanh êm dịu.
  - `"easeInOut"`: Mượt điện ảnh chuẩn Pixar (dùng nhiều nhất!).
  - `"punch"`: Giật mạnh tức thì rồi hãm phanh cực gắt (cú đấm, sốc, hài!).
  - `"holdThenGo"`: Đứng im 35% đầu -> bỗng tăng tốc chuyển động ở 65% sau!
  - `"goThenHold"`: Di chuyển 65% đầu -> dừng im tuyệt đối 35% cuối để khán giả "ngấm" câu nói!
- **Tần suất chuyển động camera dài (Long Continuous Take — ≥ 4.0s):**
  - Mỗi video 45–60s nên có **1 cú máy dài liên tục** (`flyThrough`, `arcRight`, `craneUp`, hoặc 2 shot cùng bối cảnh nối bằng `transition: "fly"`) để tạo cảm giác **không gian 3D liền khối choáng ngợp**, xen kẽ với các cụm cắt nhanh 1.2–2.2s ở đoạn cao trào!

```json
{
  "say": "Anh ấy im lặng hai giây... rồi từ từ ngẩng mặt lên với nụ cười lạnh gáy!",
  "camera": "pushIn",
  "camSpeed": 1.3,
  "camStart": 0.6,
  "camDuration": 1.8,
  "camEase": "holdThenGo"
}
```

---

## PHẦN 2 — ĐỘ CAO, GÓC NGHIÊNG, TIÊU CỰ ỐNG KÍNH & GÓC NHÌN ĐIỆN ẢNH

### 2.1. Độ Cao & Góc Quay Chuyên Dụng (`shot.camAngle`)
| `camAngle` | Góc cao độ / Phương vị | Ý nghĩa tâm lý & Cách dùng chuẩn |
|---|---|---|
| `"eye"` | Ngang tầm mắt (`+2°`) | Trung tính, gần gũi, đời thường, đồng cảm ngang hàng |
| `"low"` | **Góc quay thấp** (`-6°`, ngước lên) | Biến nhân vật thành **anh hùng, quyền lực, đáng sợ hoặc tự tin bứt phá** (`hero`, `accuse`, sếp lớn) |
| `"worm"` | **Góc sâu sát mặt đất** (`-10°`) | Choáng ngợp, khổng lồ, tòa nhà/cổng chùa/người khổng lồ đè lên người xem |
| `"high"` | **Góc cao nhìn xuống** (`+20°`) | Nhân vật trở nên **nhỏ bé, cô đơn, yếu thế, bị dồn ép** (`cower`, `cry`, `collapse`) |
| `"bird"` | **Góc chim bay từ trên cao** (`+33°`) | Khai mở toàn bộ bản đồ/con hẻm/đám đông, góc nhìn "thượng đế" khách quan |
| `"ots"` | **Góc quay qua vai (Over-The-Shoulder)** | Tự động đặt máy chéo 3/4 phía sau vai người nghe nhìn sang mặt người nói! Cực đỉnh cho đối thoại 2 người (`x: 0.28` vs `x: 0.72`, kết hợp `camOffset: "leftThird"` / `"rightThird"`) |
| `"pov"` | **Góc nhìn nhân vật (Point-Of-View)** | Đặt máy ngang tầm mắt chính diện + rung hơi thở `handheld` tự nhiên như chính khán giả đang đứng đối diện nhân vật! |
| `"dutch"` | **Góc nghiêng đường chân trời (`±10°`)** | Bất ổn tâm lý, nghi ngờ, âm mưu, hoảng loạn, thế giới đảo lộn! |

### 2.2. Góc Nghiêng Đường Chân Trời Tùy Biến (`shot.camRoll` & `beat.roll`)
- `camRoll: 0`: Ổn định, bình thường.
- `camRoll: 6` đến `12` (hoặc `-6` đến `-12`): Bất an, bí ẩn, phát hiện dấu hiệu lạ.
- `camRoll: 15` đến `22`: Cú sốc lớn, say xỉn, chấn động, ác mộng.
- **Đánh nghiêng ngay giữa câu nói:** dùng `beats: [{ "at": "bất ngờ", "roll": -11, "zoom": 1.18 }]`!

### 2.3. Tiêu Cự Camera / Ống Kính (`shot.lens` hoặc `shot.camFov` & `beat.fov`)
| `lens` | `camFov` | Tương đương ống kính phim | Hiệu ứng chiều sâu & Cảm xúc |
|---|---|---|---|
| `"ultraWide"` | `72°` | **18mm siêu rộng** | Phóng đại chiều sâu không gian 3D cực mạnh! Vật gần to vọt, vật xa hút sâu — tuyệt đỉnh cho hành động, hẻm nhỏ, sân thượng, hài cường điệu! |
| `"wide"` | `60°` | **24mm góc rộng** | Chiều sâu rõ nét, bao quát cả nhân vật lẫn thế giới xung quanh |
| `"standard"` | `48°` | **35mm chuẩn điện ảnh** | Tự nhiên như mắt người — cân bằng giữa nhân vật & bối cảnh |
| `"portrait"` | `36°` | **50mm chân dung** | Tôn khuôn mặt & biểu cảm đẹp nhất, giảm méo phối cảnh |
| `"telephoto"` | `26°` | **85mm ống kính tele** | **Nén không gian hậu cảnh lại sát lưng nhân vật!** Đèn lồng/tòa nhà phía sau trở nên khổng lồ, tách biệt nhân vật cực kịch tính (đặc biệt khi bật thêm `dof: "cinematic"`)! |

> **MẸO KẾT HỢP TIÊU CỰ ĐỈNH CAO:** Mở cảnh bằng `framing: "wide", lens: "ultraWide"` (72°) để khoe độ hoành tráng của thế giới -> cắt thẳng sang `framing: "close", lens: "telephoto", dof: "cinematic"` (26°) khi nhân vật nói câu chốt! Sự tương phản ống kính tạo cảm giác **phim chiếu rạp trăm triệu đô**!

---

## PHẦN 3 — CỠ CẢNH, KÍCH THƯỚC, QUY TẮC 1/3 & CHIỀU SÂU 3 LỚP (FG–MG–BG)

### 3.1. Cỡ Cảnh & Kích Thước Chủ Thể Trong Khung Hình (`shot.framing`)
| `framing` | Tiếng Việt | Chiều cao chủ thể (% khung hình) | Nhiệm vụ kể chuyện |
|---|---|---|---|
| `"vast"` | Đại cảnh cực rộng | **~5.5% – 10%** | Nhấn mạnh sự hùng vĩ của thế giới & sự nhỏ bé của nhân vật (**mỗi phim PHẢI có ít nhất 1–2 cảnh `vast`!**) |
| `"wide"` | Toàn cảnh | **~20%** | Giới thiệu địa điểm, 2–3 nhân vật & đồ vật xung quanh (Establishing Shot) |
| `"full"` | Toàn thân | **~34%** | Thấy rõ cử chỉ toàn thân: chạy (`run`), nhảy (`dance`), đá (`kick`), quỳ (`collapse`) |
| `"medium"` | Trung cảnh | **~47%** | Khung hình kể chuyện chính: thấy rõ cả biểu cảm mặt lẫn cử chỉ tay & đồ vật cầm tay |
| `"close"` | Cận cảnh | **~66%** | Bắt trọn cảm xúc mạnh (`cry`, `shocked`, `scheming`, `starstruck`, `angry`) |
| `"extreme"` | Đặc tả cực cận | **~80%** | Cú sốc tột độ, nháy mắt gian manh, giọt nước mắt, câu thoại sinh tử |

### 3.2. Vị Trí Chủ Thể Trong Khung Hình — Quy Tắc 1/3 & Lead Room (`shot.camOffset`)
- **`camOffset: "center"`:** Uy nghiêm, đối xứng, đối đầu trực diện (`hero`, `pov`, đứng một mình chốt bài học).
- **`camOffset: "leftThird"`:** Đặt chủ thể ở **đường dọc 1/3 bên trái**, chừa 2/3 không gian thở (Lead Room) bên phải! **Dùng khi nhân vật `facing: "right"`** hoặc đang chạy sang phải!
- **`camOffset: "rightThird"`:** Đặt chủ thể ở **đường dọc 1/3 bên phải**, chừa 2/3 không gian bên trái! **Dùng khi nhân vật `facing: "left"`** hoặc đang đối thoại ngược chiều với cảnh trước!

### 3.3. Bố Cục Chiều Sâu 3 Lớp (Tiền Cảnh – Trung Cảnh – Hậu Cảnh)
Đừng bao giờ đặt mọi thứ trên cùng một mặt phẳng `z = 0.5`! Khung hình 3D sâu như phim Pixar luôn có **3 lớp chiều sâu**:
1. **Tiền cảnh (Foreground — `z: 0.72` đến `0.88`):** Đặt 1 vật thể ở rìa trái/phải (`x: 0.08` hoặc `x: 0.92`) như chậu cây (`plant`), ghế bàn, vai nhân vật thứ 2 (cảnh `ots`), cốc cà phê, hoặc cọc rào -> tạo hiệu ứng thị sai (**Parallax**) khi camera lia ngang!
2. **Trung cảnh (Midground — `z: 0.45` đến `0.56`):** Sân khấu chính nơi nhân vật hành động và ánh sáng chính (key light) chiếu vào.
3. **Hậu cảnh (Background — `z: -2` đến `-45` trong map 3D):** Kiến trúc, xe cộ đang chạy (`slideX`/`slideZ`), đèn đường có chùm sáng volumetric, đường chân trời núi mờ & bầu trời mây khối!

---

## PHẦN 4 — NHỊP CẮT CẢNH & 12 KIỂU CHUYỂN CẢNH ĐIỆN ẢNH

### 4.1. Tần Suất Thay Đổi Góc Quay & Tỷ Lệ Cắt Cảnh Chuẩn Viral
- **Nhịp đổi góc quay (Cuts / Set-ups per minute):**
  - Shorts năng lượng cao: **25 – 42 góc/phút** (trung bình mỗi **1.5 – 2.5 giây** có 1 cú đổi góc, beat zoom hoặc chuyển cảnh!).
  - **Không bao giờ giữ nguyên 1 góc tĩnh quá 3.5 giây** mà không có `beat` đổi pose/zoom/roll hoặc đổi set-up!
- **Tỷ lệ loại chuyển cảnh khuyến nghị:**
  - **Cắt trực tiếp (`cut`):** **40% – 55%** *(nhanh, sắc, giữ nhịp mạnh nhất — xương sống của điện ảnh!)*
  - **Chuyển cảnh bằng chuyển động camera (`fly`, `whip`, `whipLeft`, `whipRight`, `whipUp`, `zoom`):** **25% – 35%** *(tạo năng lượng cuốn hút đặc trưng của Shorts hiện đại!)*
  - **Chuyển cảnh sáng tạo (`wipePass`, `matchCut`, `flash`, `iris`):** **10% – 15%** *(điểm nhấn đắt giá tại các mốc chuyển hồi!)*
  - **Chuyển cảnh hòa hình (`dissolve`):** **10% – 20%** *(chỉ dùng cho trôi thời gian, hồi tưởng, chuyển không gian êm dịu — KHÔNG lạm dụng `dissolve` cho mọi cảnh vì sẽ làm video bị chậm & buồn ngủ!)*

### 4.2. Toàn Bộ 12 Kiểu Chuyển Cảnh & Thời Lượng (`shot.transition` + `shot.transitionFrames`)
| `transition` | Loại chuyển cảnh | `transitionFrames` chuẩn | Dùng lúc nào cho "đã mắt"? |
|---|---|---|---|
| `"cut"` | Cắt trực tiếp (Hard Cut) | `0` | Đối thoại qua lại, cú sốc bất ngờ, tăng tốc nhịp hành động |
| `"fly"` | Camera bay mượt 3D | `24` (tự động) | **2 cảnh CÙNG 1 địa điểm** — camera bay 3D liên tục không vết cắt! |
| `"dissolve"` | Hòa hình (Cross-Dissolve) | `6` (nhanh) / `12–18` (thơ mộng) | Chuyển thời gian ("1 tiếng sau..."), hồi tưởng, kết trầm lắng |
| `"wipePass"` | **Chuyển cảnh qua vật thể (Object Wipe)** | `9–12` | Một cột/vật thể tiền cảnh tối quét mượt ngang màn hình kéo sang bối cảnh mới cực tự nhiên! |
| `"matchCut"` | **Chuyển cảnh hình ảnh tương đồng (Match Cut)** | `6–8` | Cắt nối 2 vật/dáng tương đồng vị trí (VD: đang cầm tô phở ở hẻm -> cắt sang cầm chiếc đồng hồ tròn cùng vị trí tâm khung hình!) |
| `"whip"` / `"whipLeft"` / `"whipRight"` / `"whipUp"` | **Chuyển cảnh bằng li máy tốc độ (Whip Pan)** | `5–7` | Quăng máy cực gắt nối 2 địa điểm song song, hoặc chuyển từ mặt đất lên sân thượng (`whipUp`)! |
| `"zoom"` | Zoom xuyên cảnh | `6–8` | Lao vào ký ức / nhảy vào màn hình điện thoại / bước vào thế giới mới |
| `"flash"` | Chớp sáng trắng | `5–6` | Cú lật plot twist bùng nổ, nổ sấm sét, vỡ lẽ ("À há!") |
| `"iris"` | Đóng/mở vòng tròn cổ điển | `12–14` | Cú kết hoạt hình hài hước hoặc tập trung vào 1 đồ vật bí ẩn |

---

## PHẦN 5 — HIỆU ỨNG QUANG HỌC THẬT: RUNG THEO HÀNH ĐỘNG, RACK FOCUS DoF & MOTION BLUR

### 5.1. Rung Camera Theo Hành Động (`shot.camShake` & `beat.shake`)
| `camShake` | Cảm giác thực tế | Khi nào dùng? |
|---|---|---|
| `"none"` | Phẳng lặng tuyệt đối (Tripod) | Cảnh trang nghiêm, deadpan hài, nhìn rõ chi tiết nhỏ |
| `"subtle"` | Thở cực nhẹ (1.5px) | Hội thoại bình thường, cảnh tâm sự |
| `"handheld"` | Cầm tay tài liệu chân thật (5px + micro-roll) | Cảnh `pov`, rình rập, tranh cãi căng thẳng, đời thực |
| `"run"` | **Nhịp bước chân chạy bộ (2.7Hz nhún dọc + lắc ngang)** | Khi nhân vật đang chạy (`pose: "run"` + `camera: "tracking"`)! |
| `"impact"` | **Giật nảy tắt dần theo cú va chạm** | Tung đấm (`punch`), đập bàn, ngã sấp, xe phanh gấp, nổ (`beat.shake: "impact"`)! |
| `"earthquake"` | **Rung chấn dữ dội liên tục** | Động đất, cháy nổ lớn, sếp gầm thét giận dữ (`furious`)! |

### 5.2. Thay Đổi Điểm Lấy Nét & Xóa Phông Quang Học (`shot.dof` & `beat.rackFocus`)
Engine v9 đọc trực tiếp bản đồ độ sâu 3D thật của WebGL và bảo vệ nhân vật trung tâm sắc nét:
- **`dof: "off"`** *(mặc định)*: Nét sâu toàn cảnh (Deep Focus) — ưu tiên cho cảnh rộng có chữ/biển hiệu cần đọc rõ.
- **`dof: "subtle"`**: Làm mềm nhẹ hậu cảnh xa để nhân vật bật nổi lên tinh tế.
- **`dof: "cinematic"`**: Xóa phông bokeh rạp chiếu phim (cực đẹp ở cảnh `close`/`medium` với `lens: "portrait"` hoặc `"telephoto"` trong hẻm đèn lồng, phố neon, rừng đom đóm!).
- **`dof: "rackIn"`**: Đầu cảnh mờ ảo -> **kéo nét (Rack Focus) sắc lẹm vào gương mặt nhân vật** trong 0.65 giây đầu!
- **`dof: "rackOut"`**: Giữ nét nhân vật rồi **nhòe mơ màng ra ở 0.7 giây cuối** (tuyệt đẹp để chuyển sang hồi tưởng hoặc kết phim!).
- **`beat.rackFocus: "in" | "out" | "snap"`**: Kích hoạt cú kéo nét đúng ngay từ khóa đang đọc!

### 5.3. Hiệu Ứng Nhòe Chuyển Động (`shot.motionBlur`: `0` đến `1`)
- Mặc định `0` (nét tuyệt đối từng pixel).
- Đặt `motionBlur: 0.45 – 0.75` trong các cảnh tốc độ cao (`crashZoom`, `flyThrough`, `tracking` chạy nước rút, `arcRight` cực nhanh với `camSpeed: 2.0`) để tạo vệt chuyển động quang học mượt như phim hành động 24fps!

---

## PHẦN 6 — QUY TẮC 180°, ĐỒNG BỘ LỜI KỂ, CHỐNG LẶP & VÒNG LẶP ĐẦU–CUỐI (SEAMLESS LOOP)

### 6.1. Tính Liên Tục Hướng Chuyển Động (Quy Tắc 180° — Screen Direction Continuity)
- **Nhân vật đang di chuyển:** Nếu Cảnh 1 nhân vật chạy từ **Trái -> Phải** (`x: 0.2, moveTo: 0.85, facing: "right"`), thì Cảnh 2 tiếp nối BẮT BUỘC vẫn chạy **Trái -> Phải** (`x: 0.15, moveTo: 0.75, facing: "right"`). Đổi ngược chiều đột ngột khiến khán giả tưởng nhân vật quay đầu bỏ chạy ngược lại!
- **Hướng chuyển cảnh li máy:** Nếu kết Cảnh 1 bằng `panRight`, hãy vào Cảnh 2 bằng `whipRight` hoặc tiếp nối `panRight` — **KHÔNG** đâm ngược `panRight` -> `whipLeft` gây giật ngược mắt!
- **Đối thoại 2 người:** Người A ở bên trái luôn `facing: "right"` (`camOffset: "leftThird"`), Người B ở bên phải luôn `facing: "left"` (`camOffset: "rightThird"`). Không bao giờ nhảy qua trục 180° làm 2 người hoán đổi trái/phải!

### 6.2. Sự Đồng Bộ Camera & Chuyển Cảnh Với Lời Đọc
Mọi chuyển động máy quay & cú cắt **PHẢI ĐÁP ĐÚNG NHỊP TỪ KHÓA (Beat-Synced)**:
| Khi lời kể chạm từ... | Cú máy & Chuyển cảnh đồng bộ chuẩn |
|---|---|
| *"bất ngờ" / "giật mình" / "không thể tin nổi"* | `beat`: `zoom: 1.22`, `roll: -8`, `shake: "impact"`, `rackFocus: "snap"` |
| *"chạy vội" / "lao tới" / "phóng đi"* | `camera: "tracking"`, `camShake: "run"`, `motionBlur: 0.5`, `transition: "whipLeft"` |
| *"nhưng sự thật là..." / "ai ngờ..."* | `transition: "flash"` hoặc `"cut"` đúng ranh câu + `camera: "dollyZoom"` hoặc `"crashZoom"` |
| *"mười phút trước..." / "ngày hôm sau..."* | `transition: "dissolve"`, `transitionFrames: 14`, `dof: "rackIn"` |
| *"nhìn lên bầu trời..." / "từ trên sân thượng..."* | `transition: "whipUp"`, `camera: "craneUp"`, `camAngle: "low"`, `lens: "ultraWide"` |

### 6.3. Chống Lặp Chuyển Động Camera (Anti-Monotony Rule)
- **TUYỆT ĐỐI KHÔNG** dùng cùng 1 kiểu `camera` quá **2 shot liên tiếp** (ví dụ `pushIn -> pushIn -> pushIn` sẽ bị `story-doctor.ts --cinema` trừ điểm!).
- **Công thức xen kẽ "Hít vào – Thở ra" (Push–Pull Contrast):**
  - Shot 1: `wide` + `craneDown` (Mở thế giới)
  - Shot 2: `medium` + `ots` + `camOffset: "leftThird"` + `pushIn` (Đưa vào đối thoại)
  - Shot 3: `close` + `telephoto` + `dof: "cinematic"` + `locked` (Ngắt nhịp mặt đơ / câu chốt!)
  - Shot 4: `full` + `tracking` + `camShake: "run"` + `whipRight` (Bùng nổ hành động!)
  - Shot 5: `close` + `dollyZoom` + `dutch` (Cú lật sốc tâm lý!)
  - Shot 6: `vast` + `craneUp` + `ultraWide` (Kéo rộng ra kết đọng!)

### 6.4. Sự Liền Mạch Giữa Khung Hình Cuối Và Đầu Video (Seamless Loop — Giữ Chân > 105%!)
Thuật toán YouTube Shorts & TikTok **cực thích video có tỷ lệ xem lại > 100%**! Để tạo vòng lặp liền mạch không dấu vết:
1. Bật `"loopBack": true` trong JSON gốc của `story`.
2. **Liền mạch lời đọc (Audio Loop Bridge):**
   - Câu cuối kết thúc bằng nửa vế bỏ lửng nối thẳng sang câu mở đầu!
   - Ví dụ:
     - **Câu cuối:** *"...và đó chính là lý do mà..."*
     - **Câu đầu (Shot 0):** *"nửa đêm đói bụng, Minh giật mình khi nghe tô phở giá năm trăm nghìn!"*
3. **Liền mạch hình ảnh (Visual Loop Match):**
   - Shot cuối quay lại **cùng bối cảnh** (hoặc dùng `transition: "matchCut"` / `whipLeft` kết nối cùng hướng li máy với Shot 0) và kết thúc **không có khoảng im lặng chết quá 0.25s** ở đuôi!

---

## PHẦN 7 — 12 BÍ KÍP QUAY PHIM HOLLYWOOD BỔ SUNG ĐỘC QUYỀN

1. **Quy tắc 30° (30-Degree Rule):** Khi cắt giữa 2 góc quay của cùng 1 nhân vật trong cùng 1 cảnh, góc máy phải thay đổi **ít nhất 30°** hoặc đổi ít nhất **2 bậc cỡ cảnh** (`wide` -> `medium` hoặc `medium` -> `close`). Nếu đổi ít hơn sẽ thành *jump-cut* giật mắt khó chịu!
2. **Motivated Camera (Mọi Cú Máy Phải Có Lý Do):** Không quay vòng `orbit` cho vui khi nhân vật chỉ đang đọc hóa đơn! Chỉ `orbit`/`arc` khi nhân vật thức tỉnh quyết tâm, chỉ `dutch` khi tâm lý bất ổn, chỉ `pushIn` khi bí mật sắp lộ!
3. **Shot–Reverse-Shot (Đánh Bóng Bàn Đối Thoại):** Cảnh A (`ots`, `focus: "minh"`, `camOffset: "leftThird"`) -> Cảnh B (`ots`, `focus: "chuquan"`, `camOffset: "rightThird"`, `transition: "cut"`). Khán giả thấy cuộc cãi vã sống động như phim điện ảnh!
4. **Cầu Âm Thanh J-Cut & L-Cut:** Cho `sfx` (tiếng còi xe, tiếng mở cửa, tiếng sấm `thunder`) nổ ngay **cuối cảnh trước (beat ở từ cuối)** trước khi hình cảnh sau cắt vào (J-Cut) — bộ não khán giả bị kéo sang cảnh mới mượt mà không hề thấy vết cắt!
5. **Kim Tự Tháp Nhịp Dựng (Pacing Pyramid cho Shorts 45s):**
   - **0–3s (Hook):** Cắt cực nhanh (`1.2–1.8s`/góc), `crashZoom` hoặc `flyThrough`.
   - **3–15s (Setup):** Nhịp thở đều (`2.5–3.5s`/góc), `wide`/`medium` cho khán giả hiểu luật chơi.
   - **15–30s (Escalation):** Tăng tốc dần (`1.8–2.2s`/góc), `pushIn` + `ots` + `handheld`.
   - **30–38s (Climax):** Đỉnh nhịp (`0.9–1.5s`/góc), `dollyZoom` + `dutch` + `whip` + `impact`!
   - **38–45s (Twist & Loop):** Đột ngột **hãm phanh** (`locked` hoặc `craneUp`, `2.5–3.5s`) để câu chốt vang vọng rồi nối mượt vào đầu!
6. **Khung Trong Khung (Frame-Within-a-Frame):** Đặt nhân vật đứng nhìn qua khung cửa kính, cổng chùa (`pagoda_gate`), hàng rào sân thượng (`rooftop_fence`), hoặc giữa 2 dãy nhà hẻm đêm để dẫn mắt tuyệt đối vào chủ thể.
7. **Đường Dẫn Thị Giác (Leading Lines):** Lợi dụng vỉa hè hẻm đêm, lối lát đá chùa tre, thảm đỏ phòng xử án, dải vạch vàng tàu điện ngầm kéo thẳng từ cạnh dưới khung hình vào đúng mặt nhân vật.
8. **Chừa Khoảng Thở Đầu & Vùng An Toàn 9:16 (TikTok/Shorts Safe-Zone):**
   - 20% dưới cùng là nơi đặt phụ đề SRT + tên kênh; 15% mép phải dưới có cột nút Like/Comment/Share.
   - Luôn giữ mặt nhân vật chính nằm trong vùng vàng **Y = 22% đến 68%** và **X = 15% đến 82%**!
9. **Tương Phản Quy Mô (Scale Contrast):** Trước khi cho nhân vật làm điều vĩ đại, hãy cắt 1 cảnh `vast` (nhân vật bé xíu 6% trước tòa nhà/biển/núi) rồi `whipUp` sang cảnh `close` góc thấp `low`!
10. **Phản Ứng Quan Trọng Hơn Hành Động (Reaction Shot):** Sau mỗi câu nói gây sốc, chèn 1 beat hoặc 1 shot `close` dài 1.2s chỉ quay **mặt người nghe** (`shocked`, `sweatSmile`, `cry`) — chính phản ứng mới là thứ khiến khán giả bật cười hoặc đồng cảm!
11. **Đóng Khung Bằng Ánh Sáng (Lighting as Composition):** Luôn cho ánh sáng ấm của quán phở/lửa trại/hoàng hôn chiếu vào nhân vật chính, còn hậu cảnh lạnh xanh đêm (`teal_orange`) tự lùi ra sau — tách lớp tự nhiên mà không cần mờ phông!
12. **Nguyên Tắc "Chuyển Động Nối Chuyển Động" (Cut on Action):** Khi nhân vật giơ tay chỉ (`accuse`), đấm (`punch`), hoặc xoay người chạy (`run`), hãy cắt sang góc máy mới **ngay khoảnh khắc tay đang vung ở giữa động tác** (nhờ `beats` ở từ cuối hoặc đầu câu sau) — cú cắt trở nên vô hình!

---

## PHẦN 8 — QUY TRÌNH KIỂM ĐỊNH QUAY PHIM TRƯỚC KHI XUẤT VIDEO

Trước khi render bất kỳ video nào, Muse AI **BẮT BUỘC** chạy 2 lệnh sau để kiểm tra cả **Kịch bản/Hành động** lẫn **Toàn bộ 37 thông số Quay phim & Dựng hình**:

```bash
# 1. Xem nhanh bảng tra cứu 18 cú máy, 9 góc quay, 5 ống kính, 7 nhịp, 6 kiểu rung, 5 DoF, 12 chuyển cảnh
npx tsx scripts/story-doctor.ts --camera-guide

# 2. Kiểm định chuyên sâu Đạo diễn Hình ảnh (Chấm điểm 0–100 cho tỷ lệ đứng yên, nhịp cắt, 180° rule, chống lặp, chiều sâu, DoF & Seamless Loop!)
npx tsx scripts/story-doctor.ts --cinema stories/<ten_phim>.json

# 3. Kiểm định tổng hợp Kịch bản + Hành động + Chống dính xe/ghế + Quay phim (bắt buộc >= 90/100, 0 errors)
npx tsx scripts/story-doctor.ts --audit stories/<ten_phim>.json
```
