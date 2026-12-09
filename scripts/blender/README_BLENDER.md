# HƯỚNG DẪN DÙNG BLENDER VỚI BEANMEN ENGINE (CHUẨN RICKS CLIPS)

## 1. Có BẮT BUỘC phải render bằng Blender để đạt chất lượng Ricks Clips không?

**KHÔNG bắt buộc.** Kênh Ricks Clips và các repo tái tạo thành công nhất (như `claude-animated-shorts`) đều dùng chính stack **Three.js + Remotion** (nhân vật 2D vẽ bằng code + thế giới 3D stylized có viền mực + 2-tone shading + bloom chọn lọc).

**Lý do video cũ của Muse AI xấu KHÔNG PHẢI vì thiếu Blender, mà vì:**
1. Dựng đồ vật phức tạp (xe buýt, nhà, cửa, cây) bằng 2–3 khối `box` phẳng dính vào nhau.
2. Shader `shade.ts` cũ ghi đè `directDiffuse` làm **mất sạch mọi `pointLight`** đèn đêm.
3. Thiếu `cardshade.ts`, dùng `MeshLambertMaterial` thô cho nhân vật nên mặt trắng bị biến thành **màu nâu bùn**.
4. Bật `BILLBOARD_PROBE = true` nhưng viết `if (BILLBOARD_PROBE) continue;` làm **xóa sổ toàn bộ prop 2D** (ghế băng, biển BẾN XE, vô lăng).
5. Bối cảnh bỏ trống 50% khung hình và đặt tòa nhà nền ở `y = 5.1` làm nhà bay lơ lửng trên trời.

## 2. Cách kết hợp Blender TỐI ƯU NHẤT (Hybrid: Blender tạo `.glb` -> Three.js/Remotion render)

Vì VM của Muse AI **KHÔNG có GPU** (chạy CPU), render video 1800 frame bằng Blender Cycles sẽ mất **10–40 tiếng**, còn EEVEE dễ lỗi headless.
Ngược lại, chạy **Blender headless trên CPU để dựng & export model `.glb` chỉ mất 1–2 giây/model!**

### Cài Blender (Ubuntu/Debian Linux):
```bash
sudo apt-get update && sudo apt-get install -y blender
# Hoặc tải Blender 4.2 LTS portable (.tar.xz) để có EEVEE Next + GLTF exporter mới nhất
```

### Tạo model `.glb` bằng Python (`bpy`) không cần mở giao diện:
```bash
blender --background --python scripts/blender/make_bus_glb.py -- public/models/city_bus.glb
```

### Nhúng thẳng model `.glb` vào bất kỳ `locations/*.json` hoặc `locations/_objects.json`:
Engine đã được nâng cấp hỗ trợ sẵn thuộc tính `"gltf"` trong `src/location3d/schema.ts` và `Location3D.tsx`:
```json
{
  "gltf": "models/city_bus.glb",
  "bounds": [7.6, 3.0, 2.4],
  "at": [-4.6, 0, 2.2],
  "turn": -16,
  "scale": 1
}
```
Khi load `.glb`, `Location3D.tsx` sẽ **tự động**:
- Căn đáy model chạm đất chuẩn `y = 0` (không bao giờ bay lơ lửng),
- Áp shader 2-tone (`twoTone`) + ánh sáng đèn ấm (`PointLight`) + viền mực (`InkPass`) đồng bộ với thế giới,
- Bật đổ bóng (`castShadow` & `receiveShadow`),
- Giữ nguyên đèn phát sáng (nếu vật liệu trong Blender có `Emission Strength > 0.5`).

### Nguồn model `.glb` CC0 miễn phí (KHÔNG CẦN tự code từng khối hộp!):
- **Kenney.nl** (`City Kit Commercial`, `Car Kit`, `Furniture Kit`, `Nature Kit`) — CC0 100%, siêu nhẹ, khớp tuyệt đối phong cách Ricks Clips.
- **Quaternius.com** — CC0 stylized low-poly packs.
- **Poly.pizza** — CC0 `.glb` tải trực tiếp vào `public/models/`.

## 3. Khi nào MỚI cần render full bằng Blender EEVEE?
Chỉ khi bạn chạy trên **máy có GPU (NVIDIA RTX / Apple Silicon)** và muốn:
- Nhân vật **3D thật** có bộ xương Armature & biểu cảm shape keys,
- Phản chiếu kính/mặt đường mưa ướt thật (Raytraced Reflections trong EEVEE Next),
- Hiệu ứng Grease Pencil Line Art + Volumetric Fog quang học thật.
Khi đó workflow là: Script/Voice/Whisper timing (giữ nguyên) → Python `bpy` dựng scene + camera + keyframes → `blender -b scene.blend -E BLENDER_EEVEE_NEXT -a` → ghép âm thanh bằng `ffmpeg` + `scripts/master-audio.ts`.
