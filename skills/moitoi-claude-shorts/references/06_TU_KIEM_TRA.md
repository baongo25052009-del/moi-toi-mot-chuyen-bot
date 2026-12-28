# 06: Cổng chất lượng

## Máy đo
```
python tools/kiem_tra_video.py draft.mp4
```
Ra `qa/report.md` (kích thước, âm lượng, đoạn đứng hình, cảnh dài) và `qa/sheet_*.png` (mỗi 0,5 giây một khung).

## Mắt soát (bắt buộc mở ảnh sheet)
Mỗi cảnh trả lời ĐẠT/LỖI, ghi vào báo cáo kèm giây:
1. Tắt tiếng, che chữ: đoán được câu đang nói?
2. Đúng người, đúng cảm xúc?
3. Tay, chân, mặt cử động thật (không chỉ trượt hay zoom)?
4. Đồ vật nằm trong tay hoặc trên mặt phẳng, không che mặt, không cắt mép?
5. Phụ đề đủ dấu, không cắt từ, không đè mặt?
6. Nhân vật đủ to, không sàn trống?
7. Không xuyên hình, chấm đèn lơ lửng, mặt nhoè méo, chữ sai?
8. Giọng rõ hơn nhạc, hiệu ứng đúng lúc?

## Chấm điểm (100)
Móc 3 giây đầu 20, hình khớp lời 30, hoạt hình 20, bố cục 10, phụ đề 10, âm thanh 10.

Đạt khi từ 85 điểm VÀ không còn lỗi ở mục 1, 2, 5. Chưa đạt thì sửa đúng cảnh lỗi, render lại cảnh đó, soát lại. Tối đa 3 vòng rồi báo chủ kênh chỗ còn kẹt.

## Báo cáo gửi chủ kênh
- File video, điểm từng mục, 3 khung minh hoạ.
- Đã sửa gì, còn yếu gì, cần chủ kênh quyết gì.
- Thứ chưa chạy hay chưa mở xem thì không được ghi "đã kiểm tra".
