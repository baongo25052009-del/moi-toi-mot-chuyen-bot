# Sổ Theo Dõi Lỗi (`defects.md`) — Mỗi Tối Một Chuyện

Cập nhật độc lập từ báo cáo **QA-Hình** (`qa-reports/visual/round0-report.md`) và **QA-Âm** (`qa-reports/audio/round0-report.md`) trên 2 bản gốc v24 (`out/_v24_baseline/v24-whatif.mp4` & `out/_v24_baseline/v24-horror.mp4`).

> **Quy ước mức độ:** `S1` = Chặn đăng (phải sửa 100%) · `S2` = Nặng (phải sửa 100%) · `S3` = Nhẹ (cải thiện tối đa để mọi mục ≥ 8/10).

## 1. Lỗi Chung Cả 2 Video (Kỹ thuật, Âm thanh, Codec, Phụ đề)
| ID | Mức | Video + Giây | Mô tả lỗi (từ QA độc lập) | Trạng thái | Commit |
|---|---|---|---|---|---|
| `SYS-01` | **S1** | Cả 2 (`0–end`) | `pix_fmt=yuvj420p`, `color_range=pc`, `color_space=bt470bg` (cần `yuv420p`, `bt709`, `tv` limited range). | `OPEN` | — |
| `SYS-02` | **S1** | What-If `28.0–28.7s`, Horror `30.0–30.7s` | Không có khoảng lặng chủ đích `< -45 dB` kéo dài `≥ 0.4s` trước twist (`silencedetect` = 0). | `OPEN` | — |
| `SYS-03` | **S1** | Cả 2 (`0–end`) | Âm lượng phẳng quá mức: `LRA = 1.4 LU` (What-If) và `0.9 LU` (Horror) do `master-audio.ts` `ride()` nén về `1.7 LU` (cần `LRA ≥ 4.0 LU`). | `OPEN` | — |
| `SYS-04` | **S1** | Cả 2 (`0–end`) | Whisper ASR tiếng Việt WER quá cao (`20.9%` What-If, `34.1%` Horror; nền/SFX dày cộng thêm `+7.9` đến `+20.4%` WER; tiếng `knock` đè lên từ cuối `"lại!"`). | `OPEN` | — |
| `SYS-05` | **S2** | Cả 2 (`0–end`) | Nhân vật 2D viền đen như "dán" lên nền 3D: bóng tiếp xúc mờ, thiếu đồng bộ màu ánh sáng & hướng rim-light theo bối cảnh 3D. | `OPEN` | — |
| `SYS-06` | **S2** | Cả 2 (`0–end`) | Phụ đề karaoke cắt ngang cụm từ ghép tiếng Việt (`im phăng / phắc`, `lập / tức`, `lập / lòe`, `văn / phòng`, `tăng / lương`, `con / hẻm cũ`) và rơi từ đơn cuối câu (`câu.`, `lại!`). | `OPEN` | — |

## 2. Video Hài / "Sẽ Ra Sao Nếu?" — Nam & Sếp Mai (`v24-whatif.mp4`)
| ID | Mức | Video + Giây | Mô tả lỗi (từ QA-Hình độc lập) | Trạng thái | Commit |
|---|---|---|---|---|---|
| `WI-01` | **S1** | What-If `21.5–24.5s` | Prop phong bì be (`contract_env`) đè thẳng lên miệng/mũi Nam; máy quay chuyển sang Nam trong khi Sếp Mai đang thoại ngoài khung hình. | `OPEN` | — |
| `WI-02` | **S1** | What-If `32.6–33.5s` | Hiệu ứng `comicBam` bệt đục che kín 95–100% mặt và thân trên Nam, để lại vết nhòe trên mặt. | `OPEN` | — |
| `WI-03` | **S1** | What-If `12.5–13.5s` | Nhân vật tiêu điểm Ông Ba (`focus: "ongba"`) bị đẩy cắt khỏi mép phải khung hình khi quay sang Nam. | `OPEN` | — |
| `WI-04` | **S1** | What-If `3.0–3.7s`, `35.0–36.5s` | Pose `slapForehead` / `jawDrop` đâm bàn tay thẳng vào mũi/miệng nhân vật. | `OPEN` | — |
| `WI-05` | **S1** | What-If `10.5–12.0s` | Pose `crouchPick` của Ông Ba nghiêng cứng ~35° sang bên như tấm bìa đổ, không chạm được tập tiền. | `OPEN` | — |
| `WI-06` | **S2** | What-If `29.0–32.5s` | Hạt lấp lánh `sparkle` đè lên mặt/kính Sếp Mai; tay chỉ che miệng; máy quay bất ngờ giật zoom-out 35% giữa cảnh `close`/`pushIn`. | `OPEN` | — |
| `WI-07` | **S2** | What-If `0.0–37.5s` | Thiếu đạo cụ/hiệu ứng **"đèn đỏ trên đầu"** đúng với tiền đề cốt truyện. | `OPEN` | — |
| `WI-08` | **S2** | What-If `17.0–20.0s` | Sếp Mai giơ tay không (`holdUp`) trong khi `bonus_env` nằm dưới sàn giữa hai chân. | `OPEN` | — |
| `WI-09` | **S3** | What-If `0.0–2.5s`, `3.8–8.0s` | Hook 0–2s nhân vật còn nhỏ (`~31%`), dấu `!` đỏ đè trán/mày Nam, thiếu điện thoại cầm tay; cảnh toàn `vast` nhân vật chỉ còn `~4%` chiều cao khung. | `OPEN` | — |
| `WI-10` | **S3** | What-If `25–26s`, `30.5–34.5s` | Tay bấm nút trượt nhẹ khỏi chóp xanh; `phoneLook` cầm không khí; biểu cảm `grin` của Sếp Mai bị nhầm sang răng nghiến căng thẳng. | `OPEN` | — |

## 3. Video Kinh Dị Tàu Điện (`v24-horror.mp4`)
| ID | Mức | Video + Giây | Mô tả lỗi (từ QA-Hình độc lập) | Trạng thái | Commit |
|---|---|---|---|---|---|
| `HO-01` | **S1** | Horror `23.1–24.75s` | Lỗi xuyên tường nặng: Minh bị tường tối bên trái cắt dọc nửa người suốt 1.65s rồi bật ra ở mép phải. | `OPEN` | — |
| `HO-02` | **S1** | Horror `16.5–19.5s` | Lỗi IK + bật trạng thái `examineFloor`/`crouchPick`: Minh nghiêng cứng 40° trượt phong bì, bật đứng thẳng ở `19.0s` (phong bì dính ngực), rồi giật ngược lại 40° ở `19.25s`. | `OPEN` | — |
| `HO-03` | **S1** | Horror `35.0s` | Đỉnh tóc xoăn của Minh bị cắt phẳng lì theo mép trên khung billboard (`VB_TOP = 430`) khi nhảy `shockJump`. | `OPEN` | — |
| `HO-04` | **S1** | Horror `5.87–7.49s` | 1.6s khung tối đen gần như trống rỗng (Minh nhỏ `<3%` ở góc đáy do `establish`/`vast` kéo xa quá mức). | `OPEN` | — |
| `HO-05` | **S1** | Horror `25.0–26.0s` | Cửa gỗ phòng ngủ tay nắm đồng lạc quẻ giữa toa tàu điện + Minh mang biểu cảm cười tự tin (`determined`) lúc đang chạy trốn hoảng loạn. | `OPEN` | — |
| `HO-06` | **S2** | Horror `34.5–36.03s` | Mất phụ đề ~0.5s cuối sau khi đọc xong, cuối câu thiếu pay-off thị giác (bóng đen sau lưng) khiến cái kết hụt cảm giác rợn. | `OPEN` | — |
| `HO-07` | **S2** | Horror `0–36s` | Hiệu ứng `fogCrawl` (14 lớp sương xám đặc) nuốt 1/3 đáy sàn và xóa sạch bóng tiếp xúc giày ở 8/10 cảnh. | `OPEN` | — |
| `HO-08` | **S2** | Horror `26.5–30.5s` | Tờ giấy cảnh báo then chốt không có chữ đọc được + lỗi z-fighting giấy 3D đè xuyên tờ giấy 2D cầm tay. | `OPEN` | — |
| `HO-09` | **S2** | Horror `9.5–12.5s`, `14.5s` | Ông khách vẫy tay không còn tờ giấy nằm dưới sàn; cảnh `close`/`pushIn` bị giật ngược zoom-out ở `14.5s`; chuyển đột ngột màu↔đen trắng noir. | `OPEN` | — |
| `HO-10` | **S3** | Horror `0–2.5s`, `31–36s` | Hook mở hơi nhỏ (`~22%` dù là `close`); bánh xe đẩy đen lọt sát sau tai Minh ở cảnh cuối. | `OPEN` | — |

## 4. Điểm Baseline Vòng 0 (Trước Sửa)
| Video | Hook | Hình | Động | Âm | Nhịp | Kết | Tổng | Trạng thái |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `v24-whatif.mp4` | 5.0 | 4.5 | 4.0 | 4.5 | 4.5 | 5.0 | **4.6/10** | **FAIL** |
| `v24-horror.mp4` | 4.5 | 3.0 | 2.5 | 4.0 | 3.5 | 4.0 | **3.6/10** | **HARD FAIL** |
