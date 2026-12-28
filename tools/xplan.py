#!/usr/bin/env python3
"""小百岳路線規劃：替每座山挑一條主要登山路線（最常見的登山口上山、原路下山），
量出實際步道長度、高度、沿途地標、交通與停車資訊，輸出 plan.json 供 app 路線資料使用。

輸入：$XOSM_DIR/<山名>.json（tools/xosm.py 產生）、tools/xoverrides.json（人工指定）
輸出：$XPLAN_OUT（預設 xroutes/plan.json）
資料 © OpenStreetMap 貢獻者（ODbL）；地形 © Mapzen terrarium。"""
import json, math, os, sys, heapq, io, urllib.request

XDIR = os.environ.get('XOSM_DIR', '/tmp/xosm')
OUTF = os.environ.get('XPLAN_OUT', 'xroutes/plan.json')
DEM = os.environ.get('DEM_URL', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')
HERE = os.path.dirname(os.path.abspath(__file__))
XP = {p['n']: (p['lat'], p['lon']) for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'xpeaks.json'), encoding='utf-8')) if not p['n'].startswith('__')}
OVR = json.load(open(os.path.join(HERE, 'xoverrides.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'xoverrides.json')) else {}

def hav(a, b):
    R = 6371000; la1, la2 = math.radians(a[1]), math.radians(b[1]); dl = math.radians(b[0] - a[0]); dp = la2 - la1
    return 2 * R * math.asin(math.sqrt(math.sin(dp / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dl / 2) ** 2))

WALK = {'path': 1.0, 'footway': 1.0, 'steps': 1.05, 'bridleway': 1.0, 'track': 1.15, 'pedestrian': 1.1, 'cycleway': 1.3,
        'service': 1.7, 'unclassified': 1.8, 'residential': 1.8, 'living_street': 1.6, 'road': 1.8,
        'tertiary': 3.0, 'secondary': 4.0, 'primary': 5.0, 'trunk': 8.0}
CAR = {'service', 'unclassified', 'residential', 'living_street', 'road', 'tertiary', 'secondary', 'primary', 'trunk', 'track'}
TRAIL = {'path', 'footway', 'steps', 'bridleway', 'pedestrian'}

# ---------- 地形 ----------
_tiles = {}
def dem_tile(z, x, y):
    k = (z, x, y)
    if k in _tiles: return _tiles[k]
    try:
        from PIL import Image
        with urllib.request.urlopen(urllib.request.Request(DEM.format(z=z, x=x, y=y), headers={'User-Agent': 'isle-trails/1.0'}), timeout=60) as r:
            im = Image.open(io.BytesIO(r.read())).convert('RGB')
        _tiles[k] = im.load()
    except Exception as e:
        print('  dem fail', k, e, file=sys.stderr); _tiles[k] = None
    return _tiles[k]
def elev(lon, lat, z=14):
    n = 2 ** z; fx = (lon + 180) / 360 * n * 256; la = math.radians(lat); fy = (1 - math.log(math.tan(la) + 1 / math.cos(la)) / math.pi) / 2 * n * 256
    tx, ty = int(fx // 256), int(fy // 256); px = dem_tile(z, tx, ty)
    if px is None: return None
    r, g, b = px[int(fx % 256), int(fy % 256)]
    return r * 256 + g + b / 256 - 32768

def plan_one(fn):
    D = json.load(open(fn, encoding='utf-8')); pk = dict(D['peak']); name = pk['n']
    if name in XP: pk['lat'], pk['lon'] = XP[name]
    P0 = (pk['lon'], pk['lat']); ov = OVR.get(name, {})
    E = D['elements']
    ways = [e for e in E if e['type'] == 'way' and e['tags'].get('highway') in WALK]
    pois = []
    for e in E:
        t = e.get('tags') or {}
        if e['type'] == 'node': c = (e['lon'], e['lat'])
        elif e['type'] == 'way' and e.get('geometry') and e['tags'].get('highway') not in WALK:
            g = e['geometry']; c = (sum(p['lon'] for p in g) / len(g), sum(p['lat'] for p in g) / len(g))
        else: continue
        pois.append((t, c))
    rels = [e for e in E if e['type'] == 'relation']
    # 圖：節點座標、鄰接
    coord, adj, wkind = {}, {}, {}
    for w in ways:
        t = w['tags']; hw = t['highway']
        if t.get('access') in ('private', 'no') and t.get('foot') not in ('yes', 'designated') and not ov.get('closed'): continue
        if t.get('foot') == 'no': continue
        f = WALK[hw]
        if hw == 'track' and t.get('tracktype') in ('grade4', 'grade5'): f = 1.05
        ids, g = w['nodes'], w['geometry']
        for i in range(len(g)): coord[ids[i]] = (g[i]['lon'], g[i]['lat'])
        for i in range(len(g) - 1):
            a, b = ids[i], ids[i + 1]; L = hav(coord[a], coord[b])
            adj.setdefault(a, []).append((b, L, f, hw)); adj.setdefault(b, []).append((a, L, f, hw))
            wkind.setdefault(a, set()).add(hw); wkind.setdefault(b, set()).add(hw)
    if not coord: return {'n': name, 'ok': False, 'why': '附近沒有步道資料'}
    def nearest(p, maxd=1e9, filt=None):
        best, bd = None, maxd
        for n, c in coord.items():
            if filt and not filt(n): continue
            d = hav(p, c)
            if d < bd: best, bd = n, d
        return best, bd
    top, td = nearest(P0, 600)
    if top is None: return {'n': name, 'ok': False, 'why': '山頂附近 600 公尺內沒有步道'}
    # 從山頂出發的最短路（成本＝長度×路型係數）
    dist, prev, real = {top: 0.0}, {}, {top: 0.0}
    pq = [(0.0, top)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]: continue
        if d > 40000: break
        for v, L, f, hw in adj.get(u, ()):
            nd = d + L * f
            if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = u; real[v] = real[u] + L; heapq.heappush(pq, (nd, v))
    # 候選登山口
    cands = []
    nm = name.replace('(', '（').split('（')[0]
    core = nm[:-1] if nm.endswith('山') and len(nm) > 2 else nm
    for t, c in pois:
        n = t.get('name', '')
        is_th = t.get('highway') == 'trailhead' or any(k in n for k in ('登山口', '步道口', '步道入口', '登山步道入口'))
        if not is_th: continue
        nn, d = nearest(c, 150, lambda x: x in dist)
        if nn is None: continue
        bonus = 900 if core in n else 300
        cands.append({'node': nn, 'name': n, 'kind': 'trailhead', 'bonus': bonus, 'c': c})
    # 步道和車道的交會點
    for n_, ks in wkind.items():
        if n_ not in dist: continue
        if ks & TRAIL and ks & (CAR - {'track'}): cands.append({'node': n_, 'name': None, 'kind': 'junction', 'bonus': 0, 'c': coord[n_]})
    for t, c in pois:
        if t.get('amenity') == 'parking':
            nn, d = nearest(c, 120, lambda x: x in dist)
            if nn is not None: cands.append({'node': nn, 'name': t.get('name'), 'kind': 'parking', 'bonus': 150, 'c': c})
    all_cands = None
    # 人工指定
    if ov.get('start'):
        S = ov['start']
        fixed = [x for x in cands if x['name'] and x['name'] == S] or [x for x in cands if x['name'] and S in x['name']]
        if not fixed:
            for e in E:
                t = e.get('tags') or {}
                if S not in t.get('name', ''): continue
                if e['type'] == 'node':
                    nn, d = nearest((e['lon'], e['lat']), 300, lambda x: x in dist)
                    if nn: fixed.append({'node': nn, 'name': t.get('name'), 'kind': 'override', 'bonus': 0, 'c': (e['lon'], e['lat'])})
                elif e['type'] == 'way' and t.get('highway') in WALK:
                    ns = [n for n in e['nodes'] if n in real and real[n] < 14000]
                    if ns: far = max(ns, key=lambda n: real[n]); fixed.append({'node': far, 'name': None, 'kind': 'trail-end', 'bonus': 0, 'c': coord[far], 'trail': t['name']})
                elif e['type'] == 'way' and e.get('geometry'):
                    g = e['geometry']; c = (sum(q['lon'] for q in g) / len(g), sum(q['lat'] for q in g) / len(g))
                    nn, d = nearest(c, 300, lambda x: x in dist)
                    if nn: fixed.append({'node': nn, 'name': t.get('name'), 'kind': 'override', 'bonus': 0, 'c': c})
            te = [x for x in fixed if x['kind'] == 'trail-end']
            if te: fixed = [max(te, key=lambda x: real.get(x['node'], 0))]
        if fixed: all_cands = cands; cands = [dict(x, bonus=100000) for x in fixed]
        else: print('  ! 找不到指定登山口', name, S, flush=True)
    best = None
    for cd in cands:
        n_ = cd['node']; L = real.get(n_, 0)
        if (L < 250 and not ov.get('start')) or L > 14000 or (L < 60): continue
        # 車道佔比
        x, road = n_, 0.0
        while x != top:
            p_ = prev[x]
            for v, LL, f, hw in adj[x]:
                if v == p_:
                    if hw in CAR - {'track'}: road += LL
                    break
            x = p_
        score = dist[n_] - cd['bonus'] + road * 0.8
        if cd['kind'] == 'junction': score += 250
        if best is None or score < best[0]: best = (score, cd, road)
    if best is None: return {'n': name, 'ok': False, 'why': '找不到合適的登山口'}
    def path_of(n_):
        pth = [n_]
        while pth[-1] != top: pth.append(prev[pth[-1]])
        return pth
    def road_of(n_):
        x, road = n_, 0.0
        while x != top:
            p_ = prev[x]
            for v, LL, f, hw in adj[x]:
                if v == p_:
                    if hw in CAR - {'track'}: road += LL
                    break
            x = p_
        return road
    def build(cd, road):
        # 路徑（登山口 → 山頂）
        path = [cd['node']]
        while path[-1] != top: path.append(prev[path[-1]])
        line = [coord[n] for n in path]
        if hav(line[-1], P0) > 25: line.append(P0)
        cum = [0.0]
        for i in range(1, len(line)): cum.append(cum[-1] + hav(line[i - 1], line[i]))
        L = cum[-1]
        # 沿途地標
        def along(c):
            bi, bd = 0, 1e9
            for i in range(0, len(line)):
                d = hav(line[i], c)
                if d < bd: bi, bd = i, d
            return cum[bi], bd
        wps = []
        for t, c in pois:
            n = t.get('name')
            if not n or n == name or cd['name'] and n == cd['name']: continue
            a, d = along(c)
            if d > 45 or a < 150 or a > L - 120: continue
            if t.get('amenity') == 'shelter' or '亭' in n: typ = 'view'
            elif t.get('tourism') == 'viewpoint' or '觀景' in n or '展望' in n: typ = 'view'
            elif t.get('natural') == 'peak': typ = 'view'
            elif t.get('natural') == 'saddle' or t.get('information') in ('guidepost',) : typ = 'jct'
            elif t.get('natural') in ('spring',) or t.get('amenity') == 'drinking_water': typ = 'water'
            elif t.get('amenity') == 'place_of_worship' or t.get('historic'): typ = 'view'
            elif t.get('natural') == 'cliff': typ = 'risk'
            else: continue
            if any(ch.isdigit() for ch in n) and ('K' in n or 'k' in n or '公里' in n): continue
            wps.append({'n': n, 't': typ, 'a': a, 'c': c, 'pri': {'view': 2, 'jct': 1, 'water': 2, 'risk': 3}[typ] + (1 if t.get('natural') == 'peak' else 0)})
        wps.sort(key=lambda w: (-w['pri'], w['a']))
        keep = []
        for w in wps:
            if len(keep) >= 4: break
            if all(abs(w['a'] - k['a']) > max(250, L * .12) for k in keep): keep.append(w)
        keep.sort(key=lambda w: w['a'])
        # 高度
        samp, prof = [], []
        step = 25
        for i in range(len(line) - 1):
            a, b = line[i], line[i + 1]; l = hav(a, b); n = max(1, int(l // step))
            for s in range(n): f = s / n; samp.append((cum[i] + l * f, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)))
        samp.append((L, line[-1]))
        hs = [elev(p[0], p[1]) for _, p in samp]
        has_dem = sum(h is not None for h in hs) > len(hs) * .8
        if has_dem:
            last = next(h for h in hs if h is not None)
            hs = [last := (h if h is not None else last) for h in hs]
            k = 3; sm = [sum(hs[max(0, i - k):i + k + 1]) / len(hs[max(0, i - k):i + k + 1]) for i in range(len(hs))]
            sm[-1] = D.get('e') or sm[-1]
        else:
            sm = [None] * len(hs)
        def e_at(a):
            if not has_dem: return None
            for i in range(len(samp)):
                if samp[i][0] >= a: return round(sm[i])
            return round(sm[-1])
        gain = loss = 0.0; steep = 0.0; run = 0.0
        if has_dem:
            for i in range(1, len(sm)):
                dh = sm[i] - sm[i - 1]; dd = samp[i][0] - samp[i - 1][0] or 1
                if dh > 0: gain += dh
                else: loss -= dh
                if abs(dh) / dd > .32: run += dd
                else: steep = max(steep, run); run = 0
            steep = max(steep, run)
        # 交通：附近車道名稱、停車場、公車站
        sc = coord[cd['node']]
        road_name = None; rd = 1e9
        for w in ways:
            if w['tags'].get('highway') in CAR - {'track'} and w['tags'].get('name'):
                for p in w['geometry'][::2]:
                    d = hav(sc, (p['lon'], p['lat']))
                    if d < rd: rd, road_name = d, w['tags']['name']
        if rd > 600: road_name = None
        park = None; pd = 1e9
        for t, c in pois:
            if t.get('amenity') == 'parking':
                d = hav(sc, c)
                if d < pd: pd, park = d, (t.get('name') or '停車場', round(d))
        if pd > 700: park = None
        bus = None; bd = 1e9
        for t, c in pois:
            if t.get('highway') == 'bus_stop' or t.get('public_transport') == 'platform':
                d = hav(sc, c)
                if d < bd and t.get('name'): bd, bus = d, (t['name'], round(d))
        if bd > 1200: bus = None
        steps_len = 0.0
        out = {'n': name, 'ok': True, 'km': round(L / 1000, 2), 'road': round(road / 1000, 2), 'start': {'name': cd['name'], 'kind': cd['kind'], 'lon': round(sc[0], 6), 'lat': round(sc[1], 6), 'e': e_at(0)},
               'peak': {'lon': pk['lon'], 'lat': pk['lat'], 'e': D.get('e')}, 'summit_gap': round(td),
               'wps': [{'n': w['n'], 't': w['t'], 'k': round(w['a'] / 1000, 2), 'lon': round(w['c'][0], 6), 'lat': round(w['c'][1], 6), 'e': e_at(w['a'])} for w in keep],
               'gain': round(gain), 'loss': round(loss), 'steep': round(steep), 'dem': has_dem,
               'road_name': road_name, 'park': park, 'bus': bus, 'line': [[round(p[0], 6), round(p[1], 6)] for p in line[::max(1, len(line) // 400)]] + [[round(line[-1][0], 6), round(line[-1][1], 6)]],
               'closed': bool(ov.get('closed')), 'prof': ([[round(samp[i][0] / 1000, 3), round(sm[i])] for i in range(0, len(samp), max(1, len(samp) // 240))] + [[round(L / 1000, 3), round(sm[-1])]]) if has_dem else None, 'rels': sorted(set(r['tags'].get('name', '') for r in rels if r['tags'].get('name'))) [:6]}
        return out
    _, cd, road = best
    out = build(cd, road)
    # 其他登山口：要有名字、從不同方向上山（和已選路線共用的路段不到一半）、單程 0.4–10 公里
    chosen = [set(path_of(cd['node']))]; heads = [coord[cd['node']]]; alts = []
    pool = []
    for c2 in (all_cands or cands):
        n_ = c2['node']; L2 = real.get(n_, 0)
        if not c2.get('name') or c2['kind'] not in ('trailhead', 'parking', 'override') or L2 < 400 or L2 > 10000: continue
        if c2['kind'] == 'parking' and not any(k in c2['name'] for k in ('登山', '步道', '古道')): continue
        r2 = road_of(n_)
        if r2 > L2 * .6: continue
        pool.append((dist[n_] - c2['bonus'] * .5 + r2 * .8, c2, r2))
    pool.sort(key=lambda x: x[0])
    for sc2, c2, r2 in pool:
        if len(alts) >= 2: break
        pth = path_of(c2['node']); ps = set(pth)
        if any(hav(coord[c2['node']], h) < 500 for h in heads): continue
        if any(len(ps & ch) > len(ps) * .5 for ch in chosen): continue
        try: o2 = build(c2, r2)
        except Exception as e: print('  alt fail', name, e, flush=True); continue
        alts.append(o2); chosen.append(ps); heads.append(coord[c2['node']])
    out['alts'] = alts
    return out

def main():
    files = sorted(f for f in os.listdir(XDIR) if f.endswith('.json') and not f.startswith('__'))
    res = []
    for f in files:
        try: res.append(plan_one(os.path.join(XDIR, f)))
        except Exception as e: res.append({'n': f[:-5], 'ok': False, 'why': 'error: %s' % e})
        r = res[-1]; print(r['n'], r.get('km'), r.get('start', {}).get('name') if r.get('ok') else r.get('why'), flush=True)
    os.makedirs(os.path.dirname(OUTF) or '.', exist_ok=True)
    json.dump(res, open(OUTF, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('ok', sum(1 for r in res if r.get('ok')), '/', len(res))

if __name__ == '__main__': main()
