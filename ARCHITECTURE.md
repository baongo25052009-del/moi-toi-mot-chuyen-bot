# Kiến Trúc Pipeline Hoạt Hình 2D-on-3D — `moi-toi-mot-chuyen-bot` (`ARCHITECTURE.md`)

## 1. Sơ Đồ Tổng Quan Pipeline

```mermaid
flowchart LR
    A["Story JSON + Presets<br/>(presets/*.json)"] --> B["prepare.ts<br/>Hash + TTS + Assets"]
    B --> C["tts.py<br/>VieNeu-TTS 48kHz Ngọc Huyền<br/>+ Multi-Voice + Silence Pause"]
    B --> D["gen_audio_assets.py<br/>65 SFX + 10 Ambience + 6 Music"]
    C --> E["timeline.ts<br/>Word-Clock Align + Setups + Events"]
    D --> E
    E --> F["preflight.ts<br/>Storyboard Floor/Stretch Gates"]
    E --> G["chunk-render.ts<br/>Remotion + Three.js + R3F<br/>Checkpoint .mkv (Resumable)"]
    G --> H["Scene3D.tsx + stage.ts<br/>Auto-Framing + CardShade<br/>+ ContactShadow + Prop Sockets"]
    G --> I["KaraokeCaptions.tsx<br/>Phrase-Aware NFC Captions"]
    G --> J["mix.ts + master-audio.ts<br/>Dynamic Range >= 4 LU<br/>True Silence < -45dB"]
    J --> K["FFmpeg Final Encode<br/>H.264 yuv420p BT.709 tv<br/>AAC 48kHz -14 LUFS"]
    K --> L["full-gate.ts (make qa)<br/>Codec + Loudness + Silence<br/>+ Whisper WER + OCR + SSIM"]
    L --> M["Independent QA-Hình & QA-Âm<br/>0.5s Crops + Audio Audit"]
    M --> N["zero-cost-agent.ts<br/>Metadata + Thumb + YouTube Schedule"]
    R["Autonomous 2.5D R&D Agent<br/>(research-viral-channels.ts<br/>+ evolution-agent.ts)"] -->|"New 3D worlds (locations/auto_*.json)<br/>+ New 2.5D FX (custom-fx.tsx)<br/>+ Fresh Viral Briefs (tsc+test gated)"| A
```

---

## 2. Bản Đồ Thư Mục Chính
- `presets/`: Cấu hình tách rời khỏi code cho từng series (`horror.json`, `comedy.json`, `whatif.json`) + thư viện nghiên cứu R&D tự tiến hóa (`reference-channels.json`, `master-animation-craft.json`, `evolution-briefs.json`).
- `locations/`: Thư viện bối cảnh 3D mở (`open_world_*.json`, `_objects.json` gồm 280+ vật thể 3D) và các thế giới 3D mới do `evolution-agent.ts` tự sáng tạo (`auto_*.json`, tự động nạp bởi `scripts/location-lib.ts`).
- `src/extensions/custom-fx.tsx`: Bộ mở rộng hiệu ứng 2.5D dạng module an toàn (do `evolution-agent.ts` tự viết thêm & kiểm chứng qua `tsc --noEmit` + `npm test`, gắn thẳng vào `Fx.tsx` & `schema.ts`).
- `src/schema.ts` & `src/catalog.ts`: Schema Zod & danh mục 129 poses, 37 expressions, 65 SFX, 50+ FX (gồm cả `CUSTOM_FX_REGISTRY`), camera moves, framing ladder.
- `src/timeline.ts`: Đồng bộ chính xác mốc từ TTS (`words.json`) với shots, beats, causal events (`src/events/resolver.ts`), setups camera và cơ chế khóa `silenceDrop` không bị gán `establish`.
- `src/location3d/`:
  - `stage.ts`: Bộ lập kế hoạch góc máy 6-DoF (`planShot`, `shotView`), auto-framing, giữ nhân vật thoại trong khung, tránh tường/cột.
  - `Scene3D.tsx`: Hợp nhất thế giới 3D PBR-Filmic v28 (`Location3D.tsx` với `inferAutoPattern()`, 20 vật liệu + bump relief, lọc dị hướng `4x` SwiftShader; `shade.ts` `twoTone28` có vũng nước phản chiếu/Fresnel kim loại/xuyên sáng tán lá), nhân vật 2D-trên-3D độ nét cao (`BillboardProbe.tsx` `PX_CHAR=2.15/2.40` + `cardshade.ts`), bóng tiếp xúc 2 vùng (`StickShadow.tsx`), vật lý thế giới (`RulePhysics.tsx`), hậu kỳ điện ảnh (`PostChain.tsx` filmic S-curve + grain 35mm, `ink.ts` tích hợp **SSAO 8-tap** & micro-ink kiến trúc).
- `src/character/`: `Character.tsx` (rig 2D chuẩn studio v28, 16 bộ trang phục có khối/nếp vải, giày sneaker/giày tây mũi bóng + `trimAnkle()` không lòi đế, viseme, micro-motion), `poses.ts`, `faces.tsx` (mống mắt nhiều tầng, 2 điểm sáng, má hồng chuyển sắc), `headwear.tsx` (tóc xoăn uốn khối + mũ 3D có bóng trán), `limb.ts`.
- `src/events/kinematics.ts`: Hệ thống tương tác nhân-quả 3D (`pickUp`, `handOver`, `openDoor`, `pressButton`, `liftToEye`, `walk`) + luật **prop socket không che mặt/miệng**.
- `src/scene/KaraokeCaptions.tsx`: Phụ đề karaoke tiếng Việt từng từ chuẩn NFC, không cắt đôi cụm từ ghép (tới 3 âm tiết liền kề), giữ nguyên câu cuối tới hết video.
- `scripts/`:
  - `tts.py`: Động cơ giọng đọc 48kHz **VieNeu-TTS Ngọc Huyền** tinh khiết `+0%` (bỏ `atempo`, giữ giọng dẫn chuyện xuyên suốt, nhịp thở tự nhiên `0.28s`, tự thu lại câu rớt tối đa 4 lần, fail-closed).
  - `gen_audio_assets.py` (v6 Zero-Buzz): Thư viện **Studio Acoustic v6** (Felt Piano, Bowed Strings/Cello, Rosewood Marimba, Upright Bass + Stereo Hall Reverb, ambience lọc cao `>= 130Hz`, chuông hai nốt tinh khiết thay `alarm` FM, 0 tiếng `"è è è"` đầu video).
  - `mix.ts` & `master-audio.ts`: Phối nhạc/SFX/thoại giữ độ rõ lời (`WER < 5%`) & động học điện ảnh tự nhiên (`scale = 0.0` trước, `LRA 4.0–11.0 LU`, khoảng lặng thật `< -45 dB`).
  - `autopilot/chunk-render.ts`: Render phân đoạn có checkpoint `.mkv` + resume tự động + upscale 540p→1080p Lanczos sắc nét & mã hóa H.264 `yuv420p` BT.709 `tv`.
  - `autopilot/research-viral-channels.ts` & `autopilot/evolution-agent.ts`: Tác nhân R&D 0đ tự tải & phân tích ngược video 2.5D triệu view (Ricks Clips, Fern, Nutshell, What If), tự tạo thế giới 3D mới và tự lập trình FX 2.5D mới kèm test & auto-rollback.
  - `qa/sound-preview.ts` (`make sound`), `qa/full-gate.ts`, `qa/visual-pixel-qa.ts`, `qa/self-check.ts`, `qa/still_frame.py`, `qa/smooth_camera.py`, `qa/preflight.ts`, `qa/gates.ts`: Cổng kiểm tra tự động fail-closed (gồm kiểm âm 15s + chuẩn `ricksclips-style-shorts` + thời lượng `≥ 45s`).

---

## 3. Kết Quả Soát Lỗi Tiềm Ẩn Trong Codebase (Engineer Audit)
1. **Ép nén LRA phẳng trong `scripts/master-audio.ts`:** Hàm `ride()` kéo `LRA` xuống `1.7 LU` khiến mọi video mất tương phản động học và làm mờ khoảng lặng trước twist -> đã tách chế độ `dynamic` bảo toàn `LRA ≥ 4.0 LU` và khóa im lặng `< -55 dB`.
2. **Màu xuất sai dải (`yuvj420p` / `pc` / `bt470bg`) trong `chunk-render.ts` & `make.ts`:** FFmpeg nhận input JPEG/full-range từ Remotion mà không chuyển chuẩn `yuv420p` BT.709 limited (`tv`) -> đã thêm filter chuyển dải tường minh & color metadata tags.
3. **Ngoại lệ bị nuốt trong `zero-cost-agent.ts` (`try { ... } catch {}`):** Một số bước phụ (thumbnail, QA) bắt lỗi chung chung không in nguyên nhân chi tiết -> chuẩn hóa log lỗi rõ ràng và fail-closed ở cổng `full-gate.ts`.
4. **Cắt đỉnh đầu ở `BillboardProbe.tsx` (`VB_TOP = 430`):** Khi nhân vật nhảy `shockJump` hoặc đội mũ cao, SVG vượt `-430` và bị cắt phẳng -> mở rộng `VB_TOP = 500`, `VB_BOTTOM = 28`.
5. **Bỏ rơi nhân vật đang thoại ở `stage.ts` (`k % 2 === 1`):** Camera setup lẻ tự chuyển góc sang nhân vật khác (`who = others[...]`) dù `shot.quote`/`shot.focus` đang trỏ đích danh diễn viên chính, và tự bước lùi `step = -1` giữa cảnh `close`/`pushIn` -> đã khóa bảo vệ `focus`/`quote` và giữ nhịp `pushIn` mượt.
6. **Điểm neo `handOver` dùng cộng tọa độ `+0.06` theo trục Z thế giới thay vì `axes.back` (`kinematics.ts`):** Đẩy phong bì thẳng vào trước mặt/miệng nhân vật nhận khi góc máy xoay -> đã chuẩn hóa theo hệ trục stage + bổ sung bộ kẹp `clampPropClearOfFace()`.
7. **Đường dẫn phụ thuộc `ffprobe` trần trên `PATH` (`chunk-render.ts`):** Đã có fallback sang `ffmpegPath()` và chuẩn hóa lệnh 1 chạm qua `Makefile` (`make video`, `make qa`, `make test`, `make lint`).
