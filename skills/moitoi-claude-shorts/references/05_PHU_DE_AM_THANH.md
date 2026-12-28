# 05: Phụ đề và âm thanh

## Giọng
- Dùng giọng đã khoá của kênh. Chưa có thì chọn một giọng Việt rõ, nhanh vừa, rồi giữ cố định.
- Nghỉ 0,2–0,4 giây giữa các nấc chuyện, nhấn từ khoá.
- Lấy mốc thời gian từng tiếng từ TTS nếu có, không thì dùng faster-whisper (`word_timestamps=True`). Chữ lấy từ `script.txt`, máy nghe chỉ cho THỜI GIAN.

## Phụ đề tiếng Việt
- Tách TỪ trước (`underthesea.word_tokenize`), mỗi lần hiện 1–2 từ, khoảng 5 tiếng trở xuống, một dòng.
- Không cắt đôi từ ghép, tên riêng, số kèm đơn vị. Ngắt ở dấu câu.
- Tô màu nguyên từ đang đọc ("thiên văn học", không chỉ "học").
- Font đậm đủ dấu (thử "ữ ặ ỵ ỡ"), chữ trắng viền đen dày, đặt quanh 70% chiều cao.

```
python tools/chia_phu_de.py script.txt words.json --out captions.ass
ffmpeg -i video.mp4 -vf "ass=captions.ass" -c:a copy out.mp4
```
`words.json`: `[{"w":"Trên","s":0.00,"e":0.18}, ...]`, mỗi phần tử một tiếng.

## Âm thanh
- Tiếng nền đúng nơi chốn (mưa, phòng, ngoài trời).
- Hiệu ứng khớp đúng khung hành động: vút khi máy lao, "bụp" khi đồ hiện, bước chân khi đi, cú nhấn khi lật.
- Nhạc được phép dùng, nhỏ hơn giọng, tự hạ khi đang đọc.
- Tổng: -14 LUFS (±1), đỉnh thật không quá -1,5 dBTP: `-af loudnorm=I=-14:TP=-1.5:LRA=11`
