#!/usr/bin/env python3
"""島嶼山行：把全台登山步道與山頭從 OpenStreetMap 抓下來，簡化後存成 trails/ 內建資料。
由 GitHub Actions 每月執行一次（.github/workflows/trails.yml），也可以在自己電腦執行：
    python3 tools/build_trails.py
只用 Python 標準函式庫。資料 © OpenStreetMap 貢獻者，ODbL 授權。
"""
import json, math, os, sys, time, urllib.parse, urllib.request, datetime

MIRRORS = [u for u in os.environ.get('OVERPASS_URL', '').split(',') if u] or [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
]
OUT = os.environ.get('TRAILS_OUT', 'trails')
Z = 9                      # 每個檔案 = 一格 z9 圖磚（約 70×80 公里）
X0, X1, Y0, Y1 = 426, 429, 218, 224   # 台灣本島、綠島、蘭嶼
TOL = 4.0                  # 線條簡化容許誤差（公尺）
SLEEP = float(os.environ.get('TRAILS_SLEEP', '3'))

def x2lon(x): return x / 2**Z * 360 - 180
def y2lat(y):
    n = math.pi - 2 * math.pi * y / 2**Z
    return math.degrees(math.atan(math.sinh(n)))

def query(bb):
    return ('[out:json][timeout:180][maxsize:536870912];('
            f'way["highway"="path"]({bb});'
            f'way["highway"~"footway|steps|track"]["sac_scale"]({bb});'
            f'rel["route"="hiking"]({bb});way(r)({bb});'
            f'node["natural"="peak"]["name"]({bb});'
            ');out tags geom qt;')

def post(q):
    last = None
    for attempt in range(3):
        for url in MIRRORS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(),
                                             headers={'User-Agent': 'isle-trails-builder/1.0'})
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.load(r)
            except Exception as e:
                last = e
                print('  retry', url, e, file=sys.stderr)
                time.sleep(5 + attempt * 10)
    raise last

def simplify(pts):
    """Douglas–Peucker，pts=[(lon,lat)]，誤差以公尺計。"""
    if len(pts) < 3: return pts
    k = math.cos(math.radians(pts[0][1])) * 111320
    P = [(lo * k, la * 110540) for lo, la in pts]
    keep = [False] * len(P); keep[0] = keep[-1] = True
    st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        ax, ay = P[a]; bx, by = P[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-9
        best, bi = 0, -1
        for i in range(a + 1, b):
            d = abs(dy * (P[i][0] - ax) - dx * (P[i][1] - ay)) / L
            if d > best: best, bi = d, i
        if best > TOL: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [p for p, f in zip(pts, keep) if f]

def enc(pts):
    out, plo, pla = [], 0, 0
    for lo, la in pts:
        a, b = round(lo * 1e5), round(la * 1e5)
        out += [a - plo, b - pla]; plo, pla = a, b
    return out

import re
STREET = re.compile(r'(巷|弄|街|路|大道|車道|道路|停車場|通道|走廊|人行道|騎樓|廣場|校園)$')
TRAILY = re.compile(r'步道|古道|山徑|登山|稜線|縱走|林道|健行|親山|小徑|路線|支線')
def length_m(pts):
    s = 0
    for a, b in zip(pts, pts[1:]):
        s += math.hypot((b[0] - a[0]) * math.cos(math.radians(a[1])) * 111320, (b[1] - a[1]) * 110540)
    return s
# 百岳、小百岳路線經過的地方：沒有名字的路段只要在路線上也保留
import glob as _glob
ROUTE_HASH = {}
for _f in _glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'routes', 'r_*.json')):
    try:
        for lo, la in json.load(open(_f, encoding='utf-8')).get('line', []):
            ROUTE_HASH.setdefault((round(lo / .002), round(la / .002)), []).append((lo, la))
    except Exception: pass
def on_route(pts):
    hit = 0
    for lo, la in pts:
        k = (round(lo / .002), round(la / .002))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for q in ROUTE_HASH.get((k[0] + dx, k[1] + dy), ()):
                    if abs(q[0] - lo) * 101000 < 120 and abs(q[1] - la) * 110540 < 120: hit += 1; break
                else: continue
                break
            else: continue
            break
    return hit >= max(1, len(pts) * .4)
def keep_line(name, t, inrel, pts):
    """只留真正的登山步道：有登山分級、屬於登山路線，或名字像步道；街巷、沒名字的小路都拿掉。"""
    if t.get('access') in ('private', 'no') and t.get('foot') not in ('yes', 'designated'): return False
    if inrel: return True
    if not name and on_route(pts): return True
    sac = t.get('sac_scale', '')
    if name:
        if STREET.search(name) and not TRAILY.search(name): return False
        return sac != '' or TRAILY.search(name) is not None or length_m(pts) >= 200
    if sac not in ('', 'strolling') and length_m(pts) >= 150: return True
    return on_route(pts)

def build_cell(x, y):
    w, e, n, s = x2lon(x), x2lon(x + 1), y2lat(y), y2lat(y + 1)
    j = post(query(f'{s:.5f},{w:.5f},{n:.5f},{e:.5f}'))
    lines, peaks, seen = [], [], set()
    # 登山路線（route=hiking）的成員路段：沒有名字的就用路線名稱
    rel = {}
    for el in j.get('elements', []):
        t = el.get('tags') or {}
        if el['type'] == 'relation' and t.get('route') == 'hiking':
            rn = t.get('name:zh') or t.get('name') or ''
            for m in el.get('members', []):
                if m.get('type') == 'way': rel.setdefault(m['ref'], rn)
    drop = 0
    for el in j.get('elements', []):
        t = el.get('tags') or {}
        if el['type'] == 'way' and el.get('geometry') and el['id'] not in seen:
            seen.add(el['id'])
            pts = simplify([(g['lon'], g['lat']) for g in el['geometry'] if g])
            if len(pts) < 2: continue
            name = t.get('name:zh') or t.get('name') or ''
            inrel = el['id'] in rel
            if not name and inrel: name = rel[el['id']]
            if not keep_line(name, t, inrel, pts): drop += 1; continue
            lines.append([el['id'], name, t.get('sac_scale', ''), enc(pts)])
        elif el['type'] == 'node' and t.get('name'):
            try: ele = int(float(str(t.get('ele', '0')).split()[0].replace(',', '')))
            except ValueError: ele = 0
            peaks.append([el['id'], t.get('name:zh') or t['name'], ele, round(el['lat'], 6), round(el['lon'], 6)])
    print(f'  {len(lines)} lines kept, {drop} dropped', flush=True)
    return {'v': 2, 'z': Z, 'x': x, 'y': y, 'l': lines, 'p': peaks}

def main():
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    old = json.load(open(idx_path)) if os.path.exists(idx_path) else {'cells': {}}
    cells, ok, fail = {}, 0, 0
    for y in range(Y0, Y1 + 1):
        for x in range(X0, X1 + 1):
            k = f'{x}_{y}'; fn = os.path.join(OUT, f'c_{k}.json')
            print('cell', k, flush=True)
            try:
                c = build_cell(x, y); ok += 1
                if c['l'] or c['p']:
                    s = json.dumps(c, ensure_ascii=False, separators=(',', ':'))
                    open(fn, 'w', encoding='utf-8').write(s)
                    cells[k] = {'n': len(c['l']), 'p': len(c['p']), 'kb': round(len(s.encode()) / 1024)}
                elif os.path.exists(fn): os.remove(fn)
            except Exception as e:
                fail += 1; print('  FAILED', k, e, file=sys.stderr)
                if k in old['cells'] and os.path.exists(fn): cells[k] = old['cells'][k]   # 保留上次的資料
            time.sleep(SLEEP)
    if not ok: sys.exit('all cells failed')
    idx = {'v': datetime.date.today().isoformat(), 'z': Z, 'cells': cells,
           'kb': sum(c['kb'] for c in cells.values()), 'src': '© OpenStreetMap contributors, ODbL'}
    json.dump(idx, open(idx_path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'done: {ok} ok, {fail} failed, {idx["kb"]} KB')

if __name__ == '__main__':
    main()
