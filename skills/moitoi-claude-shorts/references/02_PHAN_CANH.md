# 02: Phân cảnh, mỗi câu một hình

## Nguyên tắc số 1: nói gì thấy nấy
Thử: tắt tiếng, che phụ đề, đưa 1 khung cho người lạ. Họ đoán được câu đang nói không? Không thì vẽ lại.

- "nhìn bức ảnh" → bức ảnh to giữa khung, khoanh đỏ chỗ lạ
- "phóng to góc trái" → máy zoom thật vào góc trái bức ảnh
- "hạt bụi trên ống kính" → cận ống kính có hạt bụi
- "các nhà khoa học" → nhiều nhà khoa học, không phải ai khác đứng một mình

## Mỗi cảnh một mục trong `shots.json`
```json
{"id":"s03","start":10.0,"end":15.0,
 "loi":"Camera bỗng bắt được một khối vuông vức...",
 "thay_gi":"khung ngắm của xe zoom vào khối vuông xa tít",
 "nhan_vat":[],"hanh_dong":"xe khựng lại, đầu camera nghiêng",
 "do_vat":[],"boi_canh":"mặt sau Mặt Trăng, trời đen",
 "co_canh":"POV","may_quay":"zoom chậm","am_thanh":["zoom","bip"]}
```
`start`/`end` lấy từ mốc giọng trong `words.json`, không tự đoán.

## Nhịp
- Mỗi ý một cảnh, 2–4 giây, trong cảnh luôn có chuyển động.
- Máy quay lướt liên tục, ít cắt gắt; khi cắt thì cắt ở ranh giới câu.
- Đổi nơi theo ý: một video có ít nhất 3–4 bối cảnh.
- Trộn cỡ cảnh: toàn (nơi chốn), trung (hành động), cận mặt (cảm xúc), cận vật (vật chứng). Ít nhất 3 cận mặt, 2 cận vật.

## Bố cục 1080×1920
- Tránh 10% trên, 20% dưới và mép phải (nút của app che).
- Mặt nhân vật quanh 30–50% chiều cao; cảnh trung thì nhân vật cao 45–65% khung.
- Phụ đề quanh 68–74% chiều cao, không đè mặt hay vật chứng.
- Sàn trống quá 1/4 khung: hạ máy, tiến gần, thêm đạo cụ tiền cảnh.
- Nền đơn giản và dịu hơn nhân vật để nhân vật nổi.

## Hình khối và ánh sáng
- Nhân vật: đầu tròn to, mắt chấm, thân hạt đậu, chân que, viền tối dày (thiết kế riêng của kênh, không chép nhân vật kênh khác).
- Bối cảnh 3D tô kiểu toon, có chiều sâu: tiền cảnh, giữa, hậu cảnh.
- Nắng xiên ấm, bóng xanh tím, bóng không đen kịt. Máy thấp, góc rộng.
- Đổi tông màu phải có lý do (đêm, hồi tưởng, tưởng tượng).

## Hai nhân vật
- Người đang nói hoặc được nhắc là tâm điểm; người kia phản ứng.
- Phải có lúc đứng chung khung: nhìn nhau, chỉ, đưa đồ.
- Giữ nguyên trái–phải giữa các cảnh (luật 180°).

## Hiệu ứng
- Tia tốc độ chỉ cho cú giật mình hay lao tới. Đèn, hạt, chấm sáng phải gắn vào vật thật.
- Chữ trong cảnh (biển, màn hình) đúng chính tả, đọc được; không cần thì bỏ.
- Không dùng chuyển cảnh nhoè làm méo mặt.
