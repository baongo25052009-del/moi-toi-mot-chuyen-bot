#!/usr/bin/env python3
"""Đo video và chụp khung để soát.  python kiem_tra_video.py video.mp4 [--out qa]"""
import argparse, json, pathlib, re, subprocess

def chay(*c):
    r = subprocess.run(c, capture_output=True, text=True, errors='replace'); return r.returncode, r.stdout + r.stderr

ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--out', default='qa'); ap.add_argument('--moi', type=float, default=0.5)
a = ap.parse_args()
out = pathlib.Path(a.out); out.mkdir(exist_ok=True)
info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-of', 'json', '-show_streams', '-show_format', a.video], capture_output=True, text=True).stdout)
v = next(s for s in info['streams'] if s['codec_type'] == 'video'); dai = float(info['format']['duration'])
loi, so = [], [f"- {v['width']}×{v['height']}, {v['r_frame_rate']} fps, {dai:.1f} giây"]
if (v['width'], v['height']) != (1080, 1920): loi.append('Không phải 1080×1920')
if any(s['codec_type'] == 'audio' for s in info['streams']):
    _, s = chay('ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-')
    tom = s[s.rfind('Summary:'):]
    lufs = float(re.search(r'I:\s+(-?[\d.]+) LUFS', tom).group(1)); dinh = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tom).group(1))
    so.append(f'- Âm lượng {lufs} LUFS, đỉnh {dinh} dBFS')
    if not -15 <= lufs <= -13: loi.append(f'Âm lượng {lufs} LUFS (cần -14 ±1)')
    if dinh > -1.5: loi.append(f'Đỉnh {dinh} dBFS (cần ≤ -1,5)')
else: loi.append('Không có tiếng')
_, s = chay('ffmpeg', '-hide_banner', '-i', a.video, '-vf', "select='gt(scene,0.25)',showinfo", '-an', '-f', 'null', '-')
cat = [float(x) for x in re.findall(r'pts_time:([\d.]+)', s)]
moc = [0.0] + cat + [dai]
so.append(f'- {len(moc) - 1} cảnh; điểm cắt: ' + ', '.join(f'{x:.1f}' for x in cat))
loi += [f'Cảnh dài {e - b:.1f} giây ({b:.1f}–{e:.1f}), xem có gì mới không' for b, e in zip(moc, moc[1:]) if e - b > 5]
_, s = chay('ffmpeg', '-hide_banner', '-i', a.video, '-vf', 'freezedetect=n=-50dB:d=1.5,blackdetect=d=0.3', '-an', '-f', 'null', '-')
loi += [f'Đứng hình từ giây {x}' for x in re.findall(r'freeze_start: ([\d.]+)', s)]
loi += [f'Khung đen {b}–{e}' for b, e in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', s)]
luoi = 'tile=6x4:padding=6:color=white'
loc = f"fps=1/{a.moi},scale=270:480,drawtext=text='%{{pts\\:flt}}':x=6:y=6:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.6,{luoi}"
ma, _ = chay('ffmpeg', '-v', 'error', '-y', '-i', a.video, '-vf', loc, str(out / 'sheet_%02d.png'))
if ma: chay('ffmpeg', '-v', 'error', '-y', '-i', a.video, '-vf', f'fps=1/{a.moi},scale=270:480,{luoi}', str(out / 'sheet_%02d.png'))
bang = ['| giây | khớp lời | đúng người | cử động | đồ vật | phụ đề | bố cục | lỗi hình | âm |', '|---|---|---|---|---|---|---|---|---|']
bang += [f'| {b:.1f}–{e:.1f} |  |  |  |  |  |  |  |  |' for b, e in zip(moc, moc[1:])]
(out / 'report.md').write_text('\n'.join([f'# {pathlib.Path(a.video).name}', '', '## Số đo', *so, '', '## Cảnh báo máy', *([f'- {x}' for x in loi] or ['- Không có']),
    '', '## Soát bằng mắt (mở sheet_*.png rồi điền ĐẠT/LỖI)', *bang, '']), encoding='utf-8')
print((out / 'report.md').read_text(encoding='utf-8'))
