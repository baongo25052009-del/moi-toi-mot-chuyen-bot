#!/usr/bin/env python3
"""Render từng cảnh rồi ghép. Máy reset thì chạy lại đúng lệnh cũ, cảnh đã đủ khung được bỏ qua.
shots.json: [{"id":"s01","start":0,"end":3.5}, ...]   --cmd dùng được {id} {start} {end} {dur} {out}
"""
import argparse, json, pathlib, subprocess, time

def so_khung(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', str(p)], capture_output=True, text=True)
    try: return int(r.stdout.strip().split(',')[0])
    except ValueError: return 0

ap = argparse.ArgumentParser()
ap.add_argument('shots'); ap.add_argument('--cmd', required=True); ap.add_argument('--out', default='draft.mp4')
ap.add_argument('--parts', default='parts'); ap.add_argument('--fps', type=int, default=30); ap.add_argument('--audio')
a = ap.parse_args()
shots = json.loads(pathlib.Path(a.shots).read_text(encoding='utf-8'))
parts = pathlib.Path(a.parts); parts.mkdir(exist_ok=True)
for s in shots:
    out, tmp = parts / f"{s['id']}.mp4", parts / f"{s['id']}.tmp.mp4"
    # tính khung theo mốc tuyệt đối để làm tròn không cộng dồn, lệch tiếng
    can = round(s['end'] * a.fps) - round(s['start'] * a.fps)
    if out.exists() and so_khung(out) == can: print('bỏ qua', s['id']); continue
    t = time.time()
    subprocess.run(a.cmd.format(id=s['id'], start=s['start'], end=s['end'], dur=can / a.fps, out=tmp), shell=True, check=True)
    co = so_khung(tmp)
    if co != can: raise SystemExit(f"{s['id']}: cần {can} khung, được {co}")
    tmp.replace(out); print(f"xong {s['id']}: {co} khung, {time.time() - t:.0f}s")
lst = parts / 'list.txt'
lst.write_text(''.join(f"file '{s['id']}.mp4'\n" for s in shots))
cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst)]
if a.audio: cmd += ['-i', a.audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-shortest']
subprocess.run(cmd + ['-c:v', 'copy', '-movflags', '+faststart', a.out], check=True)
print('ghép xong:', a.out)
