#!/usr/bin/env python3
"""產生每條路線的分享預覽：r/<id>.html（含 og:image）與 r/<id>.jpg（1200×630）。
用法：python3 tools/build_og.py routes_og.json"""
import json, os, sys, math, html
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://franco9298-afk.github.io/Isle-Trails/'
W, H = 1200, 630
SERIF_B = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Black.ttc'
SERIF = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
SANS = '/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc'
SANS_B = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
def F(p, s, idx=0):
    for q in (p, SERIF, SANS):
        if os.path.exists(q):
            try: return ImageFont.truetype(q, s, index=idx)
            except Exception: pass
    return ImageFont.load_default()
TC = 1  # .ttc 內的繁中字型索引（Noto CJK: 0 JP,1 KR,2 SC,3 TC... 依檔案而定，下面自動找）
def tc_index(path):
    try:
        for i in range(10):
            f = ImageFont.truetype(path, 20, index=i)
            if 'TC' in ' '.join(f.getname()): return i
    except Exception: pass
    return 0

PAPER = (244, 237, 224); INK = (42, 39, 35); INK2 = (98, 90, 79); SEAL = (178, 58, 46); LINE = (42, 39, 35, 30)

def merc(lon, lat):
    x = (lon + 180) / 360; s = math.sin(math.radians(lat)); y = .5 - math.log((1 + s) / (1 - s)) / (4 * math.pi); return x, y

def load_line(rid, fallback):
    p = os.path.join(ROOT, 'routes', 'r_%s.json' % rid)
    if os.path.exists(p):
        try:
            d = json.load(open(p)); L = d.get('line') or []
            pts = [q for q in L if q and q[0] is not None]
            if len(pts) >= 2: return pts
        except Exception: pass
    return fallback

def card(r, out):
    sb, ss, sn, snb = tc_index(SERIF_B), tc_index(SERIF), tc_index(SANS), tc_index(SANS_B)
    im = Image.new('RGB', (W, H), PAPER); d = ImageDraw.Draw(im, 'RGBA')
    # 右側地形底：等高線感的同心曲線
    pts = load_line(r['id'], r['line'])
    P = [merc(a, b) for a, b in pts]
    xs = [p[0] for p in P]; ys = [p[1] for p in P]
    bx0, bx1, by0, by1 = 650, 1114, 86, 430
    sx = (bx1 - bx0) / max(1e-9, max(xs) - min(xs)); sy = (by1 - by0) / max(1e-9, max(ys) - min(ys)); s = min(sx, sy)
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    Q = [((bx0 + bx1) / 2 + (x - cx) * s, (by0 + by1) / 2 + (y - cy) * s) for x, y in P]
    panel = Image.new('RGBA', (W, H), (0, 0, 0, 0)); pd = ImageDraw.Draw(panel)
    pd.rounded_rectangle((600, 36, 1164, 594), 36, fill=(234, 225, 207, 255))
    pe = r.get('pe') or []
    if len(pe) >= 2:
        k0, k1 = pe[0][0], pe[-1][0] or 1; e0 = min(e for _, e in pe); e1 = max(e for _, e in pe) or 1
        prof = [(600 + (k - k0) / max(1e-6, k1 - k0) * 564, 594 - 30 - (e - e0) / max(1, e1 - e0) * 120) for k, e in pe]
        pd.polygon([(600, 594)] + prof + [(1164, 594)], fill=(214, 202, 178, 255))
        pd.line(prof, fill=(190, 176, 150, 255), width=3, joint='curve')
    mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).rounded_rectangle((600, 36, 1164, 594), 36, fill=255)
    im.paste(panel, (0, 0), Image.composite(panel, Image.new('RGBA', (W, H)), mask).split()[3])
    d = ImageDraw.Draw(im, 'RGBA')
    if len(Q) >= 2:
        sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).line(Q, fill=(0, 0, 0, 70), width=16, joint='curve'); sh = sh.filter(ImageFilter.GaussianBlur(8)); im.paste(sh, (0, 6), sh)
        d = ImageDraw.Draw(im, 'RGBA')
        d.line(Q, fill=(255, 255, 255, 255), width=15, joint='curve'); d.line(Q, fill=SEAL, width=7, joint='curve')
        a = Q[0]; d.ellipse((a[0] - 13, a[1] - 13, a[0] + 13, a[1] + 13), fill=(255, 255, 255)); d.ellipse((a[0] - 8, a[1] - 8, a[0] + 8, a[1] + 8), fill=(47, 93, 124))
        if r.get('pk'):
            x, y = merc(*r['pk']); X, Y = (bx0 + bx1) / 2 + (x - cx) * s, (by0 + by1) / 2 + (y - cy) * s
            d.polygon([(X, Y - 20), (X + 17, Y + 10), (X - 17, Y + 10)], fill=(255, 255, 255)); d.polygon([(X, Y - 12), (X + 10, Y + 6), (X - 10, Y + 6)], fill=SEAL)
    # 左側文字
    d.text((72, 78), '島嶼山行', font=F(SERIF_B, 30, sb), fill=SEAL)
    d.line((72, 126, 132, 126), fill=(201, 162, 39), width=3)
    grp = ' ・ '.join([x for x in (r.get('group'), r.get('park')) if x])
    d.text((72, 150), grp[:22], font=F(SANS, 26, sn), fill=INK2)
    name = r['name']; fs = 84
    while fs > 48:
        f = F(SERIF_B, fs, sb)
        if d.textlength(name, font=f) <= 500: break
        fs -= 4
    f = F(SERIF_B, fs, sb)
    while d.textlength(name, font=f) > 500 and len(name) > 3: name = name[:-1]
    d.text((70, 196), name, font=f, fill=INK)
    sub = (r.get('sub') or '')
    fsub = F(SANS, 26, sn)
    while d.textlength(sub, font=fsub) > 500 and len(sub) > 3: sub = sub[:-1]
    d.text((72, 210 + fs + 12), sub, font=fsub, fill=INK2)
    st = [('天數', ('%d 天' % r['days']) if r['days'] > 1 else '單日'), ('全程', '%s km' % r['km']), ('爬升', '{:,} m'.format(int(r.get('gain') or 0))), ('最高', '{:,} m'.format(int(r.get('hi') or 0)))]
    y0 = 446
    d.line((72, y0 - 22, 560, y0 - 22), fill=(42, 39, 35, 34), width=2)
    for i, (k, v) in enumerate(st):
        x = (72, 180, 318, 460)[i]
        d.text((x, y0), k, font=F(SANS, 22, sn), fill=(138, 129, 116))
        d.text((x, y0 + 30), v, font=F(SANS_B, 29, snb), fill=INK)
    d.text((72, 566), '路線、天氣、離線地圖與集章', font=F(SANS, 22, sn), fill=(138, 129, 116))
    im.save(out, 'JPEG', quality=86, optimize=True, progressive=True)

PAGE = '''<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>{t}｜島嶼山行</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="{desc}">
<meta property="og:type" content="website"><meta property="og:site_name" content="島嶼山行">
<meta property="og:title" content="{t}｜島嶼山行"><meta property="og:description" content="{desc}">
<meta property="og:image" content="{img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="{url}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F4EDE0"><link rel="icon" href="../favicon-32.png">
<meta http-equiv="refresh" content="0;url=../?r={id}">
<style>body{{margin:0;background:#F4EDE0;color:#2A2723;font-family:-apple-system,"PingFang TC","Noto Sans TC",sans-serif;display:grid;place-items:center;height:100vh}}a{{color:#B23A2E}}</style>
</head><body><p>正在開啟 <a href="../?r={id}">{t}</a>…</p><script>location.replace('../?r='+encodeURIComponent({jid}))</script></body></html>'''

def main():
    src = sys.argv[1]; R = json.load(open(src))
    od = os.path.join(ROOT, 'r'); os.makedirs(od, exist_ok=True)
    for r in R:
        rid = r['id']; card(r, os.path.join(od, rid + '.jpg'))
        desc = '%s・%s・全程 %s km・爬升 %s m。看路線、天氣、水源與撤退點，存到手機離線導航。' % (r.get('group') or '', ('%d 天' % r['days']) if r['days'] > 1 else '單日', r['km'], '{:,}'.format(int(r.get('gain') or 0)))
        open(os.path.join(od, rid + '.html'), 'w').write(PAGE.format(t=html.escape(r['name']), desc=html.escape(desc), img=BASE + 'r/' + rid + '.jpg', url=BASE + 'r/' + rid + '.html', id=rid, jid=json.dumps(rid)))
    print('done', len(R))
if __name__ == '__main__': main()
