#!/usr/bin/env python3
"""Chia phụ đề tiếng Việt theo TỪ (không cắt từ ghép), tô màu từ đang đọc, xuất .ass.
  python chia_phu_de.py script.txt words.json --out captions.ass
words.json: [{"w":"Trên","s":0.00,"e":0.18}, ...]  mỗi phần tử một tiếng, theo thứ tự đọc.
"""
import argparse, json, pathlib, re, sys, unicodedata
from difflib import SequenceMatcher

# Cụm hay bị tách nhầm. Thấy lỗi nào thì thêm vào đây.
TU_GHEP = [
    'nhà thiên văn học', 'thiên văn học', 'phi thuyền', 'vũ trụ', 'ánh sáng', 'đôi khi', 'thế giới', 'hiện đại', 'xác nhận',
    'công trình', 'thấu kính', 'nhỏ xíu', 'bí ẩn', 'mặt trăng', 'trái đất', 'người ngoài hành tinh', 'hành tinh', 'tự hành',
    'thỏ ngọc', 'khải hoàn môn', 'dân mạng', 'giả thuyết', 'điều khiển', 'cà rốt', 'quang học', 'kinh điển', 'căn cứ',
    # Cụm từ ghép tiếng Việt đời sống & làng quê (v55)
    'ông chủ ruộng', 'sân gạch đỏ', 'gốc chuối xanh', 'bụi chuối xanh', 'đàn gà trống', 'hết đường chối', 'bơi tụ lại', 'cười tít mắt', 'mỉm cười hiền', 'con trâu già', 'chú trâu đồng', 'chú heo hồng', 'ngã lăn kềnh',
    'mùa gặt', 'vàng ươm', 'ông chủ', 'keo kiệt', 'quỵt sạch', 'tiền công', 'cậu bé',
    'sân gạch', 'trâu bò', 'heo hồng', 'gà trống', 'ngoái cổ', 'hóng chuyện',
    'con trâu', 'trâu già', 'hết nắng', 'mỉm cười', 'ra hiệu', 'gốc chuối', 'đống rơm',
    'trâu đồng', 'hừ mũi', 'thật to', 'mèo vàng', 'chó con', 'đứng chắn', 'lối giếng',
    'ái chà', 'xù nợ', 'ban ngày', 'sáng sớm', 'giấy tờ', 'nói chuyện', 'dấu đỏ', 'đừng hòng', 'một xu',
    'ao sen', 'nở rộ', 'bà cụ', 'thong thả', 'quyển sổ', 'hợp đồng', 'mặt ao', 'trong vắt',
    'đàn vịt', 'cá chép', 'chờ xem', 'lật kèo', 'hết đường', 'hốt hoảng', 'cắm cổ',
    'chạy biến', 'bờ ao', 'trốn nợ', 'bụi chuối', 'vấp phải', 'lăn kềnh', 'nhắc nhẹ', 'khoản phạt',
    'chậm trả', 'ghi rõ', 'trang sổ', 'cả làng', 'chằm chằm', 'run rẩy', 'xấp tiền', 'trả đủ', 'gấp đôi',
    'tít mắt', 'lão chủ', 'mếu máo', 'chiếc dép',
]
NGAT = '.,;:!?…'
BO = '"“”\'()[]'

def chuan(s): return unicodedata.normalize('NFC', s).lower()

def tach_tu(text):
    text = ''.join(c for c in unicodedata.normalize('NFC', text) if c not in BO)
    try:
        from underthesea import word_tokenize
        toks = [t.replace('_', ' ') for t in word_tokenize(text)]
    except ImportError:
        print('(!) Chưa có underthesea, chỉ dùng danh sách TU_GHEP. Cài: pip install underthesea', file=sys.stderr)
        toks = re.findall(rf'[^\s{re.escape(NGAT)}]+|[{re.escape(NGAT)}]+', text)
    ghep = sorted((chuan(g).split() for g in TU_GHEP), key=len, reverse=True)
    i, kq = 0, []
    while i < len(toks):
        for g in ghep:
            j, tieng = i, []
            while j < len(toks) and len(tieng) < len(g) and toks[j][0] not in NGAT:
                tieng += chuan(toks[j]).split(); j += 1
            if tieng == g: kq.append(' '.join(toks[i:j])); i = j; break
        else: kq.append(toks[i]); i += 1
    return kq

def nhom(toks, max_tieng=5, max_tu=2):
    ds, cur = [], []
    for t in toks:
        if all(c in NGAT for c in t):
            if cur: cur[-1]['dau'] += t; ds.append(cur); cur = []
            elif ds: ds[-1][-1]['dau'] += t
            continue
        n = len(t.split())
        if cur and (len(cur) >= max_tu or sum(x['n'] for x in cur) + n > max_tieng): ds.append(cur); cur = []
        cur.append({'t': t, 'n': n, 'dau': ''})
    if cur: ds.append(cur)
    return ds

def can_gio(tieng, words):
    """Khớp tiếng trong kịch bản với mốc của máy nghe; chỗ lệch thì nội suy."""
    a = [re.sub(r'[^\w]', '', chuan(x)) for x in tieng]
    b = [re.sub(r'[^\w]', '', chuan(w['w'])) for w in words]
    t = [None] * len(a)
    for i, j, n in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(n): t[i + k] = (words[j + k]['s'], words[j + k]['e'])
    khop = sum(x is not None for x in t)
    if khop < 0.8 * len(t): print(f'(!) Chỉ khớp {khop}/{len(t)} tiếng, kiểm tra lại words.json', file=sys.stderr)
    i = 0
    while i < len(t):
        if t[i] is not None: i += 1; continue
        j = i
        while j < len(t) and t[j] is None: j += 1
        s = t[i - 1][1] if i else words[0]['s']
        e = t[j][0] if j < len(t) else words[-1]['e']
        buoc = max(e - s, 0.05 * (j - i)) / (j - i)
        for k in range(i, j): t[k] = (s + buoc * (k - i), s + buoc * (k - i + 1))
        i = j
    return t

def gio(x):
    cs = int(round(x * 100)); h, cs = divmod(cs, 360000); m, cs = divmod(cs, 6000); s, cs = divmod(cs, 100)
    return f'{h}:{m:02d}:{s:02d}.{cs:02d}'

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('script'); ap.add_argument('words'); ap.add_argument('--out', default='captions.ass')
    ap.add_argument('--font', default='Arial'); ap.add_argument('--co', type=int, default=88); ap.add_argument('--y', type=int, default=1340)
    a = ap.parse_args()
    ds = nhom(tach_tu(pathlib.Path(a.script).read_text(encoding='utf-8')))
    words = json.loads(pathlib.Path(a.words).read_text(encoding='utf-8'))
    t = can_gio([x for g in ds for w in g for x in w['t'].split()], words)
    moc, i = [], 0
    for g in ds:
        gm = []
        for w in g: gm.append((t[i][0], t[i + w['n'] - 1][1])); i += w['n']
        moc.append(gm)
    dong = []
    for gi, (g, gm) in enumerate(zip(ds, moc)):
        het = gm[-1][1] + 0.3
        if gi + 1 < len(ds): het = min(het, moc[gi + 1][0][0])
        for k in range(len(g)):
            s, e = gm[k][0], (gm[k + 1][0] if k + 1 < len(g) else het)
            chu = ' '.join(('{\\c&H00D7FF&}' + w['t'] + '{\\c&HFFFFFF&}' if m == k else w['t']) + w['dau'].replace(',', '') for m, w in enumerate(g))
            dong.append(f'Dialogue: 0,{gio(s)},{gio(max(e, s + 0.08))},S,,0,0,0,,{{\\an5\\pos(540,{a.y})}}{chu}')
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,{a.font},{a.co},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    pathlib.Path(a.out).write_text(head + '\n'.join(dong) + '\n', encoding='utf-8')
    print(f'{len(ds)} lần hiện phụ đề → {a.out}'); print(' | '.join(' '.join(w['t'] for w in g) for g in ds))

if __name__ == '__main__': main()
