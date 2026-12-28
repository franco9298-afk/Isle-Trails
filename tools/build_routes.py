#!/usr/bin/env python3
"""島嶼山行：依 OpenStreetMap 的步道，把每條路線的航點串成實際軌跡，並算出距離與高度剖面。
由 GitHub Actions 每月執行（.github/workflows/trails.yml），也可以在自己電腦執行：
    pip install pillow
    python3 tools/build_routes.py
輸入：routes/source.json（app 內建的路線航點，由 app 打包時產生）
輸出：routes/r_<路線代號>.json、routes/index.json
資料 © OpenStreetMap 貢獻者（ODbL）；地形 Mapzen Terrain Tiles（AWS Open Data）。
"""
import re, heapq, io, json, math, os, sys, time, urllib.parse, urllib.request, datetime

MIRRORS = [u for u in os.environ.get('OVERPASS_URL', '').split(',') if u] or [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
]
DEM = os.environ.get('DEM_URL', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')
DIR = os.environ.get('ROUTES_DIR', 'routes')
SLEEP = float(os.environ.get('ROUTES_SLEEP', '4'))
SNAP_NAME_M = 3000   # 以名稱校正航點的搜尋半徑
SNAP_TRAIL_M = 400   # 航點貼到步道的最大距離
UA = {'User-Agent': 'isle-routes-builder/1.0'}

def hav(a, b):
    R = 6371008.8; p1, p2 = math.radians(a[1]), math.radians(b[1])
    dp, dl = p2 - p1, math.radians(b[0] - a[0])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def post(q):
    last = None
    for attempt in range(2):
        for url in MIRRORS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
                with urllib.request.urlopen(req, timeout=150) as r:
                    return json.load(r)
            except Exception as e:
                last = e; print('  retry', url, e, file=sys.stderr); time.sleep(5 + attempt * 10)
    raise last

def query(bb):
    return ('[out:json][timeout:180];('
            f'way["highway"~"path|footway|steps|track|bridleway|unclassified|service|residential|tertiary|secondary|primary|trunk|road|pedestrian"]({bb});'
            f'nwr["name"]["natural"~"peak|spring|saddle|water|cliff"]({bb});'
            f'nwr["name"]["tourism"~"alpine_hut|wilderness_hut|camp_site|viewpoint|information"]({bb});'
            f'nwr["name"]["amenity"~"shelter|parking"]({bb});nwr["name"]["building"~"hut|cabin"]({bb});'
            f'node["name"]["highway"="trailhead"]({bb});nwr["name"]["water"]({bb});'
            ');out geom qt;')

def norm(s):
    for x in ('（', '(', ' '):
        s = s.split(x)[0]
    return s.replace('台', '臺').strip()

def name_match(a, b):
    a, b = norm(a), norm(b)
    return a and b and (a == b or (len(a) >= 2 and a in b) or (len(b) >= 2 and b in a))

# ---------- 地形 ----------
_tiles = {}
def dem_tile(z, x, y):
    k = (z, x, y)
    if k in _tiles: return _tiles[k]
    try:
        from PIL import Image
        with urllib.request.urlopen(urllib.request.Request(DEM.format(z=z, x=x, y=y), headers=UA), timeout=60) as r:
            im = Image.open(io.BytesIO(r.read())).convert('RGB')
        px = im.load(); _tiles[k] = (px, im.size[0])
    except Exception as e:
        print('  dem fail', k, e, file=sys.stderr); _tiles[k] = None
    return _tiles[k]

def elev(lon, lat, z=12):
    n = 2 ** z; fx = (lon + 180) / 360 * n
    fy = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    t = dem_tile(z, int(fx), int(fy))
    if not t: return None
    px, S = t; u, v = (fx % 1) * S - .5, (fy % 1) * S - .5
    def at(i, j):
        r, g, b = px[min(S - 1, max(0, i)), min(S - 1, max(0, j))]
        return r * 256 + g + b / 256 - 32768
    i, j = int(math.floor(u)), int(math.floor(v)); du, dv = u - i, v - j
    return (at(i, j) * (1 - du) * (1 - dv) + at(i + 1, j) * du * (1 - dv) + at(i, j + 1) * (1 - du) * dv + at(i + 1, j + 1) * du * dv)

# ---------- 圖與最短路 ----------
def build_graph(els, tokens=()):
    adj, coord = {}, {}
    for el in els:
        if el['type'] != 'way' or 'geometry' not in el or 'highway' not in (el.get('tags') or {}): continue
        ids = el.get('nodes') or []
        geom = el['geometry']
        if len(ids) != len(geom): ids = [f"w{el['id']}_{i}" for i in range(len(geom))]
        for i, g in enumerate(geom):
            if not g: continue
            coord[ids[i]] = (g['lon'], g['lat'])
        tg = el.get('tags') or {}; nm = tg.get('name', ''); hw = tg.get('highway')
        # 偏好這條路線的步道（名稱含山名或路線名），避開車道
        mul = 1.0
        if hw in ('primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified', 'road', 'service'): mul = 1.6
        if nm and any(k in nm for k in tokens): mul = .55
        for i in range(len(geom) - 1):
            a, b = ids[i], ids[i + 1]
            if a not in coord or b not in coord: continue
            w = hav(coord[a], coord[b]) * mul
            adj.setdefault(a, []).append((b, w)); adj.setdefault(b, []).append((a, w))
    # OSM 上常有步道端點只差幾公尺卻沒接在一起：25 公尺內的端點互相接上
    ends = set()
    for el in els:
        if el['type'] != 'way' or 'geometry' not in el or 'highway' not in (el.get('tags') or {}): continue
        ids = el.get('nodes') or []
        if len(ids) == len(el['geometry']) and ids:
            ends.add(ids[0]); ends.add(ids[-1])
    grid = {}
    for k, c in coord.items():
        grid.setdefault((int(c[0] / .0003), int(c[1] / .0003)), []).append(k)
    bridged = 0
    for e in ends:
        if e not in coord: continue
        c = coord[e]; gx, gy = int(c[0] / .0003), int(c[1] / .0003)
        nb = set(v for v, _ in adj.get(e, ()))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for k in grid.get((gx + dx, gy + dy), ()):
                    if k == e or k in nb: continue
                    d = hav(c, coord[k])
                    if d <= 25:
                        adj.setdefault(e, []).append((k, d)); adj.setdefault(k, []).append((e, d)); bridged += 1
    return adj, coord

def nearest(coord, adj, p):
    best, bd = None, 1e18
    for k, c in coord.items():
        if k not in adj: continue
        d = (c[0] - p[0]) ** 2 * math.cos(math.radians(p[1])) ** 2 + (c[1] - p[1]) ** 2
        if d < bd: best, bd = k, d
    return best, (hav(coord[best], p) if best else 1e9)

def dijkstra(adj, s, t):
    dist, prev, pq = {s: 0}, {}, [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == t: break
        if d > dist.get(u, 1e18): continue
        for v, w in adj.get(u, ()):
            nd = d + w
            if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
    if t not in dist: return None
    path = [t]
    while path[-1] != s: path.append(prev[path[-1]])
    return path[::-1]

def simplify(pts, tol=3.0):
    if len(pts) < 3: return pts
    k = math.cos(math.radians(pts[0][1])) * 111320
    P = [(p[0] * k, p[1] * 110540) for p in pts]
    keep = [False] * len(P); keep[0] = keep[-1] = True; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop(); ax, ay = P[a]; bx, by = P[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-9
        best, bi = 0, -1
        for i in range(a + 1, b):
            d = abs(dy * (P[i][0] - ax) - dx * (P[i][1] - ay)) / L
            if d > best: best, bi = d, i
        if best > tol: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [p for p, f in zip(pts, keep) if f]

CACHE = os.environ.get('ROUTES_CACHE', 'osm_cache')
SNAP_ANCHOR_M = 1200   # 已用名稱校正的航點，最多往外找多遠的步道
SNAP_APPROX_M = 300    # 概略位置的航點，離步道這麼近才當成必經點

def fetch_osm(r, bb):
    f = os.path.join(CACHE, r['id'] + '.json')
    if os.path.exists(f):
        try:
            j = json.load(open(f, encoding='utf-8'))
            if j.get('bb') == bb or os.environ.get('ROUTES_CACHE_ANY'): return j['elements']
        except Exception: pass
    els = post(query(bb)).get('elements', [])
    os.makedirs(CACHE, exist_ok=True)
    json.dump({'bb': bb, 'elements': els}, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return els

def kind_ok(w, t):
    """名稱一樣還要種類合理：山頂只配山頂，山屋配山屋/避難所/營地。"""
    wt = w.get('t')
    nat, tour = t.get('natural'), t.get('tourism')
    hut = tour in ('alpine_hut', 'wilderness_hut') or t.get('building') in ('hut', 'cabin') or t.get('amenity') == 'shelter'
    water = nat in ('water', 'spring') or 'water' in t
    if wt == 'peak': return nat == 'peak'
    if nat == 'peak': return w['n'].endswith(('山', '峰'))
    if wt == 'hut': return hut
    if wt == 'camp': return hut or tour == 'camp_site'
    if wt in ('lake', 'water'): return water
    if water: return False
    return True

def dijkstra_all(adj, s, limit=None):
    dist, prev, pq = {s: 0}, {}, [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e18): continue
        if limit and d > limit: break
        for v, w in adj.get(u, ()):
            nd = d + w
            if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
    return dist, prev

def near_nodes(coord, adj, p, radius, k=40):
    c = math.cos(math.radians(p[1])); r2 = (radius / 111320) ** 2; out = []
    for n, q in coord.items():
        if n not in adj: continue
        d2 = ((q[0] - p[0]) * c) ** 2 + (q[1] - p[1]) ** 2
        if d2 <= r2: out.append((d2, n))
    out.sort(); return [(n, hav(coord[n], p)) for _, n in out[:k]]

def proj_on_line(line, p):
    """點到折線的最近點：回傳（最近點、距離公尺、沿線公尺）。"""
    best = (None, 1e18, 0); acc = 0.0
    c = math.cos(math.radians(p[1])) * 111320
    for j in range(len(line) - 1):
        a, b = line[j], line[j + 1]
        ax, ay, bx, by, px, py = a[0] * c, a[1] * 110540, b[0] * c, b[1] * 110540, p[0] * c, p[1] * 110540
        dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
        u = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) if L2 else 0
        qx, qy = ax + dx * u, ay + dy * u; d = math.hypot(px - qx, py - qy); L = math.sqrt(L2)
        if d < best[1]: best = ((qx / c, qy / 110540), d, acc + L * u)
        acc += L
    return best

def build_route(r):
    lons = [w['lon'] for w in r['wp']]; lats = [w['lat'] for w in r['wp']]
    pad = .03
    bb = f'{min(lats)-pad:.5f},{min(lons)-pad:.5f},{max(lats)+pad:.5f},{max(lons)+pad:.5f}'
    els = fetch_osm(r, bb)
    named = []
    for el in els:
        t = el.get('tags') or {}
        if 'name' not in t or ('highway' in t and t.get('highway') != 'trailhead'): continue
        nm = t.get('name:zh') or t['name']
        if el['type'] == 'node': named.append((nm, (el['lon'], el['lat']), t))
        elif el.get('center'): named.append((nm, (el['center']['lon'], el['center']['lat']), t))
        elif el.get('geometry'):
            g = [p for p in el['geometry'] if p]
            if g: named.append((nm, (sum(p['lon'] for p in g) / len(g), sum(p['lat'] for p in g) / len(g)), t))
    wps, notes = [], []
    W = r['wp']
    for i, w in enumerate(W):
        p = (w['lon'], w['lat']); src = 'peak' if (w.get('t') == 'peak' and not w.get('a')) else 'approx'
        cands = []
        # 人工指定的 OSM 名稱（o）：已確認是同一地點，直接採用最接近的那一個
        if w.get('o'):
            on = w['o'] if isinstance(w['o'], list) else [w['o']]
            fx = [(hav(p, c), n, c) for n, c, t in named if n in on]
            if fx:
                d, n, c = min(fx)
                if d > 150: notes.append(f"{w['n']} 依 OSM「{n}」校正 {round(d)} 公尺")
                wps.append({'n': w['n'], 'lon': round(c[0], 6), 'lat': round(c[1], 6), 'src': 'osm', 't': w.get('t')}); continue
            notes.append(f"{w['n']}：找不到指定的 OSM 地點「{on[0]}」")
        for n, c, t in named:
            if not kind_ok(w, t) or not name_match(w['n'], n): continue
            d = hav(p, c); exact = norm(n) == norm(w['n'])
            if d > SNAP_NAME_M or not (exact or d <= 800): continue
            # 直線距離不可能比步道里程長：和前後航點對不上的同名地點不採用
            bad = False
            if i > 0:
                q = (wps[-1]['lon'], wps[-1]['lat']); exp = max(0, w.get('k', 0) - W[i - 1].get('k', 0)) * 1000
                if exp and hav(q, c) > exp * 1.15 + (300 if wps[-1]['src'] in ('osm', 'peak') else 1200): bad = True
            if i + 1 < len(W):
                q = (W[i + 1]['lon'], W[i + 1]['lat']); exp = max(0, W[i + 1].get('k', 0) - w.get('k', 0)) * 1000
                if exp and hav(q, c) > exp * 1.15 + (300 if (W[i + 1].get('t') == 'peak' and not W[i + 1].get('a')) else 1200): bad = True
            if bad:
                notes.append(f"{w['n']}：OSM 上的「{n}」和前後航點的距離對不上，未採用"); continue
            cands.append((not exact, d, n, c))
        if cands:
            _, d, n, c = min(cands); p = c; src = 'osm'
            if d > 150: notes.append(f"{w['n']} 依 OSM「{n}」校正 {round(d)} 公尺")
        wps.append({'n': w['n'], 'lon': round(p[0], 6), 'lat': round(p[1], 6), 'src': src, 't': w.get('t')})
    toks = set()
    for s in [r.get('name', '')] + list(r.get('peaks') or []):
        s = norm(s).replace('主峰', '').replace('大山', '山')
        for L in (2, 3):
            for j in range(len(s) - L + 1):
                sub = s[j:j + L]
                if sub not in ('山屋', '山莊', '登山', '步道', '群峰', '橫斷') and not sub.endswith(('・', '（')): toks.add(sub)
    adj, coord = build_graph(els, toks)
    off_km = W[-1].get('k') or 0
    # 必經點：起終點、山頂、OSM 同名校正過的地點。概略航點座標誤差可能好幾公里，不拿來決定路線。
    def anchor_set(skip):
        A = []
        for i, w in enumerate(wps):
            if i in skip: continue
            if i in (0, len(wps) - 1) or w['src'] in ('osm', 'peak'):
                A.append((i, near_nodes(coord, adj, (w['lon'], w['lat']), SNAP_ANCHOR_M)))
        return A
    def route(anchors):
        line, gaps, sn, alongs = [], [], [], {}
        cur = None
        for ai, (i, cand) in enumerate(anchors):
            w = wps[i]; p = (w['lon'], w['lat'])
            prevn = wps[anchors[ai - 1][0]]['n'] if ai else ''
            if cur is None:
                if cand:
                    if ai > 0 and line and hav(line[-1], coord[cand[0][0]]) > 200:
                        gaps.append(i); sn.append(f"{prevn} → {w['n']} 中間沒有步道資料，以直線暫代")
                    cur = cand[0][0]
                    if ai + 1 < len(anchors) and anchors[ai + 1][1]:
                        nxt = set(n for n, _ in anchors[ai + 1][1])
                        for n0, _ in cand[:20]:
                            dist0, _ = dijkstra_all(adj, n0)
                            if nxt & set(dist0): cur = n0; break
                    if not line or hav(line[-1], p) > 1: line.append(p)
                    line.append(coord[cur])
                else:
                    line.append(p)
                alongs[i] = sum(hav(line[j], line[j + 1]) for j in range(len(line) - 1))
                continue
            if not cand:
                gaps.append(i); sn.append(f"{prevn} → {w['n']} 附近沒有步道資料，以直線暫代")
                line.append(p); cur = None
            else:
                dist, prev = dijkstra_all(adj, cur)
                reach = [(dist[n] + d * 3, n, d) for n, d in cand if n in dist]
                if not reach:
                    gaps.append(i); sn.append(f"{prevn} → {w['n']} 步道沒有連通，以直線暫代")
                    line.append(coord[cand[0][0]]); cur = cand[0][0]
                else:
                    _, n, d = min(reach); path = [n]
                    while path[-1] != cur: path.append(prev[path[-1]])
                    line += [coord[k] for k in path[::-1][1:]]; cur = n
            alongs[i] = sum(hav(line[j], line[j + 1]) for j in range(len(line) - 1))
        last = (wps[-1]['lon'], wps[-1]['lat'])
        if hav(line[-1], last) > 30: line.append(last)
        L = sum(hav(line[j], line[j + 1]) for j in range(len(line) - 1))
        return line, gaps, sn, alongs, L
    def badness(L): return abs(L / 1000 / off_km - 1) if off_km else 0
    skip = set(); best = route(anchor_set(skip))
    # 長度和官方差很多時，試著拿掉可疑的同名地點（可能配錯）再算一次
    for _ in range(3):
        if not off_km or badness(best[4]) <= .2: break
        trial = None
        for i, w in enumerate(wps):
            if i in skip or i in (0, len(wps) - 1) or w['src'] != 'osm': continue
            rr = route(anchor_set(skip | {i}))
            if trial is None or badness(rr[4]) < badness(trial[1][4]): trial = (i, rr)
        if not trial or badness(trial[1][4]) >= badness(best[4]) - .05: break
        i, best = trial; skip.add(i)
        notes.append(f"{wps[i]['n']}：OSM 同名地點讓路線繞遠，改為依里程推算位置"); wps[i]['src'] = 'approx'
    line, gaps, sn, alongs, total = best; notes += sn
    # 其他航點：依官方里程比例，放在前後必經點之間的實際路線上
    def at_along(a):
        acc = 0.0
        for j in range(len(line) - 1):
            L = hav(line[j], line[j + 1])
            if acc + L >= a and L > 0:
                f = (a - acc) / L; return (line[j][0] + (line[j + 1][0] - line[j][0]) * f, line[j][1] + (line[j + 1][1] - line[j][1]) * f)
            acc += L
        return line[-1]
    idx = sorted(alongs)
    ks = []
    for i, w in enumerate(wps):
        if i in alongs: ks.append(alongs[i]); continue
        a = max([j for j in idx if j < i], default=None); b = min([j for j in idx if j > i], default=None)
        if a is None or b is None: ks.append(alongs.get(a if a is not None else b, 0)); continue
        ka, kb, ki = W[a].get('k', 0), W[b].get('k', 0), W[i].get('k', 0)
        f = (ki - ka) / (kb - ka) if kb > ka else .5
        along = alongs[a] + max(0, min(1, f)) * (alongs[b] - alongs[a]); ks.append(along)
        q = at_along(along); d = hav(q, (w['lon'], w['lat']))
        if d > 60: notes.append(f"{w['n']} 依官方里程放到步道上（調整 {round(d)} 公尺）")
        w['lon'], w['lat'], w['src'] = round(q[0], 6), round(q[1], 6), 'trail'
    last = 0.0
    for i in range(len(ks)): ks[i] = max(last, ks[i]); last = ks[i]
    for w, k in zip(wps, ks): w['k'] = round(k / 1000, 2)
    # 剖面：每 25 公尺取樣
    prof, acc, gain, loss, prev = [], 0.0, 0.0, 0.0, None
    samples = []
    for j in range(len(line) - 1):
        a, b = line[j], line[j + 1]; L = hav(a, b); n = max(1, int(L // 25))
        for s2 in range(n):
            f = s2 / n; samples.append((acc + L * f, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)))
        acc += L
    samples.append((acc, line[-1]))
    es = [elev(p[0], p[1]) for _, p in samples]
    if all(e is not None for e in es):
        sm = [sum(es[max(0, i - 2):i + 3]) / len(es[max(0, i - 2):i + 3]) for i in range(len(es))]
        for e2 in sm:
            if prev is not None:
                if e2 > prev: gain += e2 - prev
                else: loss += prev - e2
            prev = e2
        step = max(1, len(samples) // 400)
        prof = [[round(samples[i][0] / 1000, 3), round(sm[i])] for i in range(0, len(samples), step)]
        if prof[-1][0] != round(acc / 1000, 3): prof.append([round(acc / 1000, 3), round(sm[-1])])
    else:
        notes.append('地形資料下載失敗，剖面改用航點海拔')
    for w in wps: w.pop('t', None)
    ratio = (acc / 1000) / off_km if off_km else 1
    usable = not gaps
    # 短路線之字坡多，官方里程常是整數概估，容許範圍放寬一些
    hi, lo = (1.4, .65) if off_km and off_km <= 3 else (1.3, .7)
    if off_km and (ratio > hi or ratio < lo):
        notes.append(f"步道資料長度 {acc/1000:.1f} 公里和官方 {off_km} 公里差很多，位置僅供參考，待人工確認")
        gaps.append(-1)
    return {'v': 2, 'id': r['id'], 'ok': not gaps, 'usable': usable, 'gaps': gaps, 'wp': wps, 'km': round(acc / 1000, 2),
            'gain': round(gain) if prof else None, 'loss': round(loss) if prof else None,
            'line': [[round(p[0], 6), round(p[1], 6)] for p in simplify(line)], 'prof': prof, 'notes': notes}

def main():
    src = json.load(open(os.path.join(DIR, 'source.json'), encoding='utf-8'))
    old_path = os.path.join(DIR, 'index.json')
    old = json.load(open(old_path)) if os.path.exists(old_path) else {'routes': {}}
    idx, ok = {}, 0
    only = set(os.environ.get('ROUTES_ONLY', '').split())
    for r in src['routes']:
        if only and r['id'] not in only:
            if r['id'] in old['routes']: idx[r['id']] = old['routes'][r['id']]
            continue
        print('route', r['id'], flush=True)
        fn = os.path.join(DIR, f"r_{r['id']}.json")
        try:
            out = build_route(r); ok += 1
            json.dump(out, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            idx[r['id']] = {'ok': out['ok'], 'km': out['km'], 'gain': out['gain'], 'notes': len(out['notes'])}
            for n in out['notes']: print('  ·', n)
        except Exception as e:
            print('  FAILED', r['id'], e, file=sys.stderr)
            if r['id'] in old['routes'] and os.path.exists(fn): idx[r['id']] = old['routes'][r['id']]
        time.sleep(SLEEP)
    for k, v in old['routes'].items():
        if re.fullmatch(r'x\d{3}[bct]?', k) and k not in idx and os.path.exists(os.path.join(DIR, f'r_{k}.json')): idx[k] = v
    if not ok: sys.exit('all routes failed')
    json.dump({'v': datetime.date.today().isoformat(), 'routes': idx, 'src': '© OpenStreetMap contributors, ODbL'},
              open(old_path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'done: {ok}/{len(src["routes"])}')

if __name__ == '__main__':
    main()
