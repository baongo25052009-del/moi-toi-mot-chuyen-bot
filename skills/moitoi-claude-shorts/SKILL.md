---
name: moitoi-claude-shorts
description: Quy trình xưởng làm Shorts hoạt hình tiếng Việt 9:16 (2D-on-3D) theo 12 luật cứng, phân cảnh nói gì thấy nấy, chống bịa nguồn, phụ đề không cắt từ ghép, và cổng soát 100 điểm kèm 3 tool Python (`chia_phu_de.py`, `kiem_tra_video.py`, `render_parts.py`).
---

# Xưởng Làm Shorts Hoạt Hình Tiếng Việt — 12 Luật Cứng

Dùng skill này mỗi khi viết kịch bản, phân cảnh, đạo diễn, sửa phụ đề, render hoặc kiểm tra chất lượng video trong `moi-toi-mot-chuyen-bot`.

Đọc chi tiết trong `references/`:
- `00_PROMPT_CHINH.md`: vai trò, quy trình 9 bước, 12 luật cứng.
- `01_KICH_BAN.md`: chọn đề tài, kiểm chứng 2 nguồn độc lập, cấu trúc nhịp kiểu Rick's Clips.
- `02_PHAN_CANH.md`: "nói gì thấy nấy", nhịp 2–4 giây, 3–4 bối cảnh, trộn cỡ cảnh (>=3 cận mặt, >=2 cận vật chứng), 2 nhân vật đứng chung khung theo luật 180°.
- `03_HOAT_HINH.md`: rig khớp, chuyển động có lấy đà/vượt nhẹ/lắng, bảng ánh xạ động từ -> hành động, đạo cụ gắn bàn tay.
- `04_CODE_RENDER.md`: render tất định theo `t`, cắt nhỏ bằng `tools/render_parts.py`, xuất 1080×1920 CFR sạch (cấm optical-flow `minterpolate` làm nhoè mặt hoạt hình!).
- `05_PHU_DE_AM_THANH.md`: tách từ ghép tiếng Việt trước khi ngắt dòng, tô sáng nguyên từ ghép, -14 LUFS (±1), đỉnh ≤ -1.5 dBTP.
- `06_TU_KIEM_TRA.md`: chấm 100 điểm (móc 20, khớp hình 30, hoạt hình 20, bố cục 10, phụ đề 10, âm thanh 10); đạt khi ≥ 85 và 0 lỗi ở mục khớp hình / đúng người / phụ đề.
- `07_VI_DU_MAU.md`: video mẫu chuẩn *"Căn chòi trên Mặt Trăng"* (Yutu-2, 2021).

## Công cụ kèm theo (`tools/`)
- `python3 tools/chia_phu_de.py script.txt words.json --out captions.ass`
- `python3 tools/kiem_tra_video.py draft.mp4 --out qa`
- `python3 tools/render_parts.py shots.json --cmd "..." --audio mix.wav --out draft.mp4`
