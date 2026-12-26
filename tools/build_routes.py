#!/usr/bin/env python3
"""島嶼山行：依 OpenStreetMap 的步道，把每條路線的航點串成實際軌跡，並算出距離與高度剖面。
由 GitHub Actions 每月執行（.github/workflows/trails.yml），也可以在自己電腦執行：
    pip install pillow
    python3 tools/build_routes.py
輸入：routes/source.json（app 內建的路線航點，由 app 打包時產生）
輸出：routes/r_<路線代號>.json、routes/index.json
資料 © OpenStreetMap 貢獻者（ODbL）；地形 Mapzen Terrain Tiles（AWS Open Data）。
"""
import heapq, io, json, math, os, sys, time, urllib.parse, urllib.request, datetime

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
    for attempt in range(3):
        for url in MIRRORS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.load(r)
            except Exception as e:
                last = e; print('  retry', url, e, file=sys.stderr); time.sleep(5 + attempt * 10)
    raise last

def query(bb):
    return ('[out:json][timeout:180];('
            f'way["highway"~"path|footway|steps|track|bridleway|unclassified|service"]({bb});'
            f'node["name"]["natural"~"peak|spring|saddle"]({bb});'
            f'node["name"]["tourism"~"alpine_hut|wilderness_hut|camp_site|viewpoint"]({bb});'
            f'node["name"]["amenity"="shelter"]({bb});node["name"]["highway"="trailhead"]({bb});'
            f'node["name"]["water"]({bb});node["name"]["natural"="water"]({bb});way["name"]["natural"="water"]({bb});'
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
def build_graph(els):
    adj, coord = {}, {}
    for el in els:
        if el['type'] != 'way' or 'geometry' not in el or 'highway' not in (el.get('tags') or {}): continue
        ids = el.get('nodes') or []
        geom = el['geometry']
        if len(ids) != len(geom): ids = [f"w{el['id']}_{i}" for i in range(len(geom))]
        for i, g in enumerate(geom):
            if not g: continue
            coord[ids[i]] = (g['lon'], g['lat'])
        for i in range(len(geom) - 1):
            a, b = ids[i], ids[i + 1]
            if a not in coord or b not in coord: continue
            w = hav(coord[a], coord[b])
            adj.setdefault(a, []).append((b, w)); adj.setdefault(b, []).append((a, w))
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

def build_route(r):
    lons = [w['lon'] for w in r['wp']]; lats = [w['lat'] for w in r['wp']]
    pad = .03
    bb = f'{min(lats)-pad:.5f},{min(lons)-pad:.5f},{max(lats)+pad:.5f},{max(lons)+pad:.5f}'
    els = post(query(bb)).get('elements', [])
    named = []
    for el in els:
        t = el.get('tags') or {}
        if 'name' not in t or 'highway' in t: continue
        if el['type'] == 'node': named.append((t.get('name:zh') or t['name'], (el['lon'], el['lat']), t))
        elif el.get('geometry'):
            g = [p for p in el['geometry'] if p]; named.append((t.get('name:zh') or t['name'], (sum(p['lon'] for p in g) / len(g), sum(p['lat'] for p in g) / len(g)), t))
    wps, notes = [], []
    for w in r['wp']:
        p = (w['lon'], w['lat']); src = 'peak' if not w.get('a') else 'approx'
        is_peak = w.get('t') == 'peak'
        cands = [(norm(n) != norm(w['n']), hav(p, c), n, c) for n, c, t in named
                 if name_match(w['n'], n) and (t.get('natural') == 'peak') == is_peak]
        cands = [c for c in cands if c[1] <= SNAP_NAME_M]
        if cands:
            _, d, n, c = min(cands); p = c; src = 'osm'
            if d > 150: notes.append(f"{w['n']} 依 OSM「{n}」校正 {round(d)} 公尺")
        elif w.get('a'): notes.append(f"{w['n']} 在 OSM 找不到同名地點，仍為概略位置")
        wps.append({'n': w['n'], 'lon': round(p[0], 6), 'lat': round(p[1], 6), 'src': src})
    adj, coord = build_graph(els)
    line, gaps, seg_km = [], [], []
    snapped = []
    for w in wps:
        k, d = nearest(coord, adj, (w['lon'], w['lat']))
        snapped.append(k if d <= SNAP_TRAIL_M else None)
        w['off'] = round(d) if k else None
    for i in range(len(wps) - 1):
        a, b = snapped[i], snapped[i + 1]
        path = dijkstra(adj, a, b) if a and b else None
        if path:
            seg = [coord[n] for n in path]
            if not line: seg = [(wps[i]['lon'], wps[i]['lat'])] + seg
        else:
            seg = [(wps[i]['lon'], wps[i]['lat']), (wps[i + 1]['lon'], wps[i + 1]['lat'])]
            gaps.append(i); notes.append(f"{wps[i]['n']} → {wps[i+1]['n']} 找不到連通的步道，以直線暫代")
        if i == len(wps) - 2: seg = seg + [(wps[i + 1]['lon'], wps[i + 1]['lat'])]
        L = sum(hav(seg[j], seg[j + 1]) for j in range(len(seg) - 1)); seg_km.append(round(L / 1000, 2))
        line += seg if not line else seg[1:]
    # 剖面：每 25 公尺取樣
    prof, acc, gain, loss, prev = [], 0.0, 0.0, 0.0, None
    samples = []
    for j in range(len(line) - 1):
        a, b = line[j], line[j + 1]; L = hav(a, b); n = max(1, int(L // 25))
        for s in range(n):
            f = s / n; samples.append((acc + L * f, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)))
        acc += L
    samples.append((acc, line[-1]))
    es = [elev(p[0], p[1]) for _, p in samples]
    if all(e is not None for e in es):
        sm = [sum(es[max(0, i - 2):i + 3]) / len(es[max(0, i - 2):i + 3]) for i in range(len(es))]
        for e in sm:
            if prev is not None:
                if e > prev: gain += e - prev
                else: loss += prev - e
            prev = e
        step = max(1, len(samples) // 400)
        prof = [[round(samples[i][0] / 1000, 3), round(sm[i])] for i in range(0, len(samples), step)]
        if prof[-1][0] != round(acc / 1000, 3): prof.append([round(acc / 1000, 3), round(sm[-1])])
    else:
        notes.append('地形資料下載失敗，剖面改用航點海拔')
    km = [0]
    for L in seg_km: km.append(round(km[-1] + L, 2))
    for w, k in zip(wps, km): w['k'] = k
    return {'v': 1, 'id': r['id'], 'ok': not gaps, 'gaps': gaps, 'wp': wps, 'km': km[-1],
            'gain': round(gain) if prof else None, 'loss': round(loss) if prof else None,
            'line': [[round(p[0], 6), round(p[1], 6)] for p in simplify(line)], 'prof': prof, 'notes': notes}

def main():
    src = json.load(open(os.path.join(DIR, 'source.json'), encoding='utf-8'))
    old_path = os.path.join(DIR, 'index.json')
    old = json.load(open(old_path)) if os.path.exists(old_path) else {'routes': {}}
    idx, ok = {}, 0
    for r in src['routes']:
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
    if not ok: sys.exit('all routes failed')
    json.dump({'v': datetime.date.today().isoformat(), 'routes': idx, 'src': '© OpenStreetMap contributors, ODbL'},
              open(old_path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'done: {ok}/{len(src["routes"])}')

if __name__ == '__main__':
    main()
