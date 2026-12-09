# GRAPHICS UPGRADE GUIDE FOR MUSE AI (Beanmen Engine v41 → v6 Stylized)

Tài liệu này tổng hợp toàn bộ nâng cấp đồ họa đã tích hợp trực tiếp vào engine `beanmen-v41-full`, đồng thời đặt ra **bộ quy tắc bắt buộc** để Muse AI không bao giờ lặp lại các lỗi hình ảnh cũ (khung hình trống, mặt nâu bùn, ghế biến mất, nhà bay lơ lửng, ánh sáng cháy lóa).

---

## 1. Những lỗi gốc đã được sửa triệt để trong Engine

### A. Ánh sáng & Shader Thế giới (`src/location3d/lights.ts`, `shade.ts`, `Bloom.tsx`, `ink.ts`)
- **Sửa preset đêm bị đảo ngược (`lights.ts`)**: Preset `night` cũ đặt `lit` màu nâu sẫm (`[0.90, 0.65, 0.38]`) tối hơn cả vùng bóng tím (`shade + lift`). Đã sửa lại chuẩn hoạt hình đêm (ánh trăng xanh bạc mát + bóng xanh đậm sâu + `rimCol` tách khối + `inferLightPreset(location, explicit)` tự động nhận diện `night` / `golden` / `day` từ độ sáng bầu trời và góc mặt trời — không còn bị lỗi chiếu sáng ban ngày vào cảnh đêm nếu quên set `lightPreset`).
- **Khôi phục toàn bộ `PointLight` thực tế (`shade.ts`, `Location3D.tsx`)**: Shader `TWO_TONE` cũ ghi đè `reflectedLight.directDiffuse`, vô tình **xóa sạch mọi đèn `pointLight`** trong Three.js! Đã viết lại vòng lặp `NUM_POINT_LIGHTS` (tương thích chuẩn `#pragma unroll_loop_start`, có nén Reinhard `ptLight / (1.0 + ptLight * 1.15)` chống cháy lóa trần/tường) để đèn đường, đèn trần xe buýt, đèn bến xe chiếu ánh vàng ấm thực sự lên tường, mặt đường và nhân vật.
- **Selective HDR Bloom (`Bloom.tsx`, `Location3D.tsx`, `Scene3D.tsx`)**: Nâng ngưỡng `threshold: 1.08`, `strength: 0.22`, `radius: 0.42`; chỉ các vật phát sáng thật (`glow: true`, nhân hệ số HDR `1.28`) mới tỏa hào quang mềm; **xóa bỏ lớp SVG radial bloom 2D trùng lặp** từng làm mù mờ mặt nhân vật.
- **Viền mực sạch, không viền kép (`Location3D.tsx`, `ink.ts`, `StickShadow.tsx`)**: Khi `PostChain` (`InkPass`) đang bật, tự động tắt lớp viền `BackSide` hull dư thừa trong `Location3D` để hết lỗi viền dày nhòe và hết chấm đứt nét ở lề đường; đổi màu viền thế giới sang tím-đen ấm `#1a1120` đồng bộ với nét vẽ nhân vật `#271724`; đưa `StickShadow` và `ContactShadow` sang layer `NOINK`.
- **Xóa nón sáng tam giác giấy (`CONE_GEO`) & tia mặt trời ban ngày trên mặt trăng**: Thay `CONE_GEO` bằng vệt sáng tròn mềm dưới chân đèn (`POOL_TEXTURE`); chỉ vẽ tia nắng quay ở cảnh ban ngày/hoàng hôn; nâng cấp `SkyDome` với mây mịn feather mềm và bầu trời sao đêm lấp lánh nhiều tầng.

### B. Nhân vật 2D-in-3D & Prop (`src/location3d/cardshade.ts`, `BillboardProbe.tsx`, `Scene3D.tsx`)
- **Thêm `cardshade.ts` (file từng bị thiếu trong engine cũ)**: Nhân vật không còn dùng `MeshLambertMaterial` thô khiến mặt trắng biến thành màu nâu bùn lúc đêm hay đen thui khi ngược sáng. Shader mới giữ mặt trắng sáng biểu cảm, bảo toàn viền mực đậm, hòa sương mù 65%, bắt ánh đèn ấm từ tối đa 6 đèn thực gần nhất (`CHAR.uLampPos`), và ghi độ sâu alpha-cutout chuẩn (`customDepthMaterial`) để viền thế giới không bao giờ cắt ngang mặt nhân vật.
- **Sửa bug xóa sạch prop 2D (`Scene3D.tsx`)**: Code cũ viết `if (BILLBOARD_PROBE) continue;` khiến mọi prop 2D (`bench`, `steeringwheel`, biển `"BẾN XE"`) bị xóa sổ hoàn toàn! Nay mọi prop không có model 3D đều tự động được bake thành 3D billboard chuẩn độ sâu (và các loại biển chữ như `sign`, `board`, `arrowsign` tự động bật `unlit: true` để chữ luôn sắc nét tuyệt đối).
- **Nâng cấp giải phẫu & chuyển động nhân vật (`src/character/limb.ts`, `Character.tsx`, `faces.tsx`, `headwear.tsx`)**:
  - Thêm bộ giải động học ngược 2 khớp đầu gối (**2-bone analytical IK**: `solveJoint2Bone`, `jointedLimbPath`) giúp bước đi, chạy và ngồi có khớp gối gập tự nhiên, mũi giày nhấc khi bước, không còn kiểu chân que gãy đơ.
  - Bàn tay bo tròn kiểu mitten cartoon, bóng đổ dưới cằm, lông mày vát biểu cảm, điểm bắt sáng long lanh trong mắt (`catchlights`).
  - Sửa tỷ lệ mũ lưỡi trai (`cap`) và mũ cảnh sát (`police`) hết lỗi phồng to như quả bóng bay.

### C. Vật liệu thủ tục (Procedural Patterns) & Model `.glb` từ Blender (`schema.ts`, `bounds.ts`, `Location3D.tsx`)
- **4 pattern mới** dùng được ngay trong mọi `locations/*.json` và `locations/_objects.json`:
  - `"stucco"` — tường vữa mờ có hạt mịn
  - `"asphalt"` — mặt đường nhựa đô thị có hạt đá + vết nứt mảnh
  - `"fabric"` — vải dệt (ghế nệm, thảm trải sàn)
  - `"metal"` — tấm tôn/kim loại có đường ghép & đinh tán
  - Các pattern cũ (`planks`, `bricks`, `tiles`, `checker`, `siding`, `shingles`) đều đã được vẽ lại có chiều sâu, vân gỗ, vữa gạch và `checker` hạ độ tương phản (không còn sàn bàn cờ vàng-đen chói mắt).
  - Tự động thêm biến thiên nét cọ theo tọa độ thế giới + tối chân tường (`wallAO` gần `y = 0`) trong `alive()`.
- **Hỗ trợ nạp thẳng model 3D `.glb` / `.gltf`** từ Blender hoặc kho CC0 (Kenney.nl, Quaternius, Poly.pizza):
  ```json
  {
    "gltf": "models/city_bus.glb",
    "bounds": [7.6, 3.0, 2.4],
    "at": [-4.6, 0, 2.2],
    "turn": -16,
    "scale": 1
  }
  ```
  Engine tự động căn đáy chạm đất `y = 0`, bọc shader `twoTone` + `alive`, bật đổ bóng và ăn viền mực `InkPass` đồng bộ 100%. Xem chi tiết tại `scripts/blender/README_BLENDER.md` và script mẫu `scripts/blender/make_bus_glb.py`.

### D. Thư viện Vật thể 3D & 4 Bối cảnh B02 mới (`locations/_objects.json`, `locations/*_b02.json`)
- **Đã nâng cấp**: `door` (khung phào, 2 ô pano gỗ, tay nắm đồng ngang, bậc cửa), `tree` (thân có vân vỏ + rễ + 3 nhánh rẽ + tán 3 tầng sắc độ đậm-trung-sáng), `streetlamp` (cột gang cổ điển có tay uốn + chụp đèn + lồng kính phát sáng).
- **9 vật thể 3D mới tái sử dụng cho mọi tập sau**:
  - `bench` — ghế băng gỗ nan (đã lùi mặt trước về `z = -0.22..-0.60` nên nhân vật ngồi billboard xoay góc không bao giờ bị xuyên bụng!)
  - `steeringwheel` — bảng taplo + đồng hồ phát sáng + trụ lái + vô lăng xe buýt thật (thay vô lăng tàu cướp biển)
  - `bus_seat` — ghế đôi bọc nỉ có tựa đầu & tay vịn
  - `suitcase` — vali du lịch có đai + cần kéo + bánh xe
  - `city_bus` — xe buýt đô thị hoàn chỉnh (kính lái, bảng LED tuyến, cửa gấp, 4 cửa sổ sáng, điều hòa nóc, 4 bánh)
  - `vietnam_shophouse` — nhà phố Việt Nam 2.5 tầng có mái hiên sọc, ban công sắt, cục nóng điều hòa, mái ngói
  - `bus_depot_building` — nhà ga bến xe có mái che tôn, cột thép, 2 ô bán vé sáng đèn, cửa gỗ, đồng hồ, ghế chờ
  - `noodle_stall` — xe hủ tiếu/phở đêm có tủ kính sáng, nồi nước dùng, bàn inox + ghế nhựa xanh/đỏ
  - `bus_shelter` — nhà chờ xe buýt có mái che, hộp đèn bản đồ tuyến, ghế chờ

---

## 2. QUY TẮC BẮT BUỘC KHI MUSE AI DỰNG TẬP MỚI (ĐỌC KỸ TRƯỚC KHI CODE)

1. **TUYỆT ĐỐI KHÔNG ĐỂ TRỐNG BỐI CẢNH**: Mọi góc camera (trái, giữa, phải, hậu cảnh xa) phải có vật thể 3D khép kín chiều sâu (nhà phố, cây nhiều tầng, quán ven đường, đường chân trời tòa nhà). Không bao giờ để 50% màn hình là bãi đất trống đen sì.
2. **MỌI TÒA NHÀ & ĐỒ VẬT PHẢI CHẠM ĐẤT `y = 0`**: Cấm đặt nhà nền ở `y > 0` (như lỗi cũ `y = 5.1` làm nhà bay trên trời). Dùng chiều cao `box[1]` lớn hơn chứ không nâng `at[1]`.
3. **KHÔNG DÙNG 1–2 KHỐI HỘP PHẲNG LÀM XE / NHÀ / CỬA / CÂY**: Tái sử dụng ngay 99 object trong `locations/_objects.json` (`city_bus`, `vietnam_shophouse`, `bus_depot_building`, `noodle_stall`, `bus_shelter`, `door`, `tree`, `streetlamp`, `bench`, `bus_seat`, `suitcase`, `steeringwheel`), hoặc export `.glb` bằng Blender Python / tải Kenney CC0 `.glb`.
4. **TRÁNH Z-FIGHTING (TRÙNG MẶT PHẲNG)**: Khi gắn cửa sổ, viền sơn, bảng hiệu lên thân xe/tường, luôn tách khoảng cách tối thiểu `0.03m` theo pháp tuyến và không để 2 tấm mỏng đè cùng tọa độ `y`.
5. **TẤT CẢ GHẾ NGỒI 3D PHẢI LÙI SAU `z <= -0.18`**: Vì nhân vật 2D billboard xoay `yaw` theo camera quanh điểm chân `foot`, nếu mặt ghế thò ra `z > -0.15` nó sẽ cắt ngang bụng nhân vật khi nhân vật đứng lệch tâm khung hình.
6. **KHÔNG LẠM DỤNG `glow: true`**: Chỉ gắn `glow: true` cho bóng đèn, đèn pha, ô kính sáng cần tỏa bloom. Không gắn hàng loạt dải sáng nhỏ san sát trên trần nhà (dễ gây lóa).
7. **CHẤT LƯỢNG CẢNH CHUYỆN (GỢI Ý RIÊNG CHO TẬP B02 `stories/ngu-quen-tren-xe-buyt.json`)**:
   - Tập B02 hiện giữ nguyên file `stories/ngu-quen-tren-xe-buyt.json` theo quy tắc không tự ý sửa kịch bản, nhưng khi Muse AI render lại bản cuối của B02 nên chỉnh 2 điểm kịch bản nhỏ:
     - **Shot 0**: đổi `"focus": "part:bin"` thành `"focus": "part:busbody"` (để mở đầu quay thẳng chiếc xe buýt đêm chạy qua nhà chờ thay vì quay cận thùng rác!).
     - **Shot 13**: bỏ `"fx": ["hearts"]` (để kết thúc ấm áp tinh tế, không có trái tim đỏ bay sến).
8. **BẮT BUỘC KIỂM TRA BẰNG MẮT TRÊN FRAME RENDER THẬT**: Sau mỗi lần sửa đồ họa hoặc bối cảnh, phải render still PNG thật (`scale: 0.5`) cho cả cảnh đêm + cảnh trong nhà + cảnh ban ngày (`street` / `second-draw`) và soi từng tấm bằng mắt, không bao giờ chỉ dựa vào `tsc` hay unit test!
