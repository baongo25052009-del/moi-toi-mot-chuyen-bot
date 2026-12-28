# 04: Code và render

## Kiến trúc
- Mọi khung hình là hàm của thời gian `t`: vẽ khung 512 bao nhiêu lần cũng ra y như nhau. Random phải có seed; không dùng giờ máy.
- Một timeline duy nhất đọc `shots.json` và `words.json`.
- Gợi ý: three.js dựng bối cảnh 3D toon (viền tối, bóng mềm); nhân vật 2D vẽ bằng canvas theo rig rồi đặt lên tấm phẳng trong không gian 3D; Remotion (hoặc Chrome headless chụp từng khung) + ffmpeg.
- Đồ 3D: tự dựng từ khối cơ bản, hoặc bộ CC0 (Kenney, Quaternius). Ghi lại nguồn và giấy phép.
- Đã có bộ kit sẵn thì đọc kỹ tài liệu và ví dụ của kit trước, dùng hết khả năng của nó rồi mới viết thêm.

## Học từ code người khác
Từ khoá tìm trên GitHub: `remotion threejs shorts`, `2d character rig canvas`, `three.js toon outline`, `2d skeletal animation javascript`, `inverse kinematics 2d`.

Nên đọc: https://github.com/mromidev/claude-animated-shorts (giấy phép MIT; nhân vật 2D trong thế giới 3D bằng three.js + Remotion, Shorts 55–70 giây). Học cách kể, máy quay, ánh sáng, cách soát khung.

Luật khi dùng code ngoài:
- Xem giấy phép trước. MIT, Apache, CC0 thì dùng được (giữ ghi công nếu yêu cầu). Không có giấy phép thì chỉ đọc, không chép.
- Đọc code và script cài đặt trước khi chạy. Không chạy lệnh lạ chép từ README.
- Chạy demo nhỏ trước, rồi mới ghép vào.
- Ghi `notes.md`: lấy gì, ở đâu, sửa gì.

## Máy reset giữa chừng
- Render từng cảnh vào `parts/<id>.mp4`: ghi ra file tạm, đủ khung mới đổi tên.
- Máy khởi động lại thì chạy lại đúng lệnh cũ, cảnh đủ khung sẽ được bỏ qua:

```
python tools/render_parts.py shots.json \
  --cmd "node render.js --start {start} --end {end} --out {out}" \
  --audio mix.wav --out draft.mp4
```
- Cảnh nào render quá 10 phút thì chia đôi.
- Đo thời gian mỗi khung ở cảnh đầu để ước tính. Chậm thì tắt đổ bóng cho nền tĩnh ở xa, giảm đa giác và lá cây, render nháp nửa độ phân giải.

## Xuất
1080×1920, 30 fps (60 chỉ khi chuyển động thật sự được vẽ ở 60), H.264 yuv420p CRF 18, AAC 192k, faststart.
