#!/usr/bin/env python3
"""每條路線周邊的設施（登山口廁所、停車場；沿線水源、涼亭、山屋、展望點）與可下撤到道路的位置。
輸入 tools/routes_meta.json 與 routes/r_<id>.json；輸出 routes/poi.json。資料 © OpenStreetMap 貢獻者（ODbL）。"""
import json, os, math, glob, time, socket, requests
import urllib3.util.connection as _uc
_uc.allowed_gai_family = lambda: socket.AF_INET  # 只走 IPv4，避免執行環境 IPv6 不通
PBF_URL = os.environ.get('OSM_PBF', 'https://download.geofabrik.de/asia/taiwan-latest.osm.pbf')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = 0.01  # 格網大小（度）
def hav(a, b, c, d):
    R = 6371000; p1, p2 = math.radians(a), math.radians(c); dp = p2-p1; dl = math.radians(d-b)
    x = math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2; return 2*R*math.asin(math.sqrt(x))
def cls(t):
    a, tr, n = t.get('amenity'), t.get('tourism'), t.get('natural')
    if a == 'toilets': return 'toilet'
    if a == 'parking': return 'parking'
    if a == 'drinking_water' or n == 'spring' or t.get('man_made') == 'water_tap': return 'water'
    if a == 'shelter' or t.get('building') == 'pavilion': return 'shelter'
    if tr in ('alpine_hut', 'wilderness_hut'): return 'hut'
    if tr == 'viewpoint': return 'view'
    if tr == 'camp_site': return 'camp'
    return None
ROADS = {'track', 'unclassified', 'service', 'residential', 'tertiary', 'secondary', 'primary', 'trunk', 'living_street'}
def main():
    import osmium
    meta = json.load(open(os.path.join(ROOT, 'tools/routes_meta.json'), encoding='utf-8'))
    R = []
    for r in meta:
        f = os.path.join(ROOT, 'routes', 'r_%s.json' % r['id'])
        line = None
        if os.path.exists(f):
            try:
                d = json.load(open(f, encoding='utf-8'))
                if d.get('line'): line = [(p[1], p[0]) for p in d['line']]
            except Exception: pass
        built = line is not None
        if not line: line = [(w[2], w[3]) for w in r['wp']]
        cum = [0.0]
        for i in range(1, len(line)): cum.append(cum[-1]+hav(line[i-1][0], line[i-1][1], line[i][0], line[i][1]))
        R.append({'id': r['id'], 'th': (r['th']['lat'], r['th']['lon']), 'line': line, 'cum': cum, 'built': built, 'th_o': [], 'al': [], 'ex': []})
    grid = {}
    for ri, r in enumerate(R):
        L = r['line']
        for i in range(1, len(L)):
            a, b = L[i-1], L[i]
            for gy in range(int(math.floor(min(a[0], b[0])/G))-1, int(math.floor(max(a[0], b[0])/G))+2):
                for gx in range(int(math.floor(min(a[1], b[1])/G))-1, int(math.floor(max(a[1], b[1])/G))+2):
                    grid.setdefault((gy, gx), []).append((ri, i))
        gy, gx = int(math.floor(r['th'][0]/G)), int(math.floor(r['th'][1]/G))
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): grid.setdefault((gy+dy, gx+dx), []).append((ri, -1))
    def near(la, lo, maxd):
        """回傳 {路線索引: (到路線距離m, 沿線km)}，以及到登山口距離"""
        out = {}; th = {}
        for ri, i in grid.get((int(math.floor(la/G)), int(math.floor(lo/G))), ()):
            r = R[ri]
            if i < 0:
                d = hav(la, lo, r['th'][0], r['th'][1])
                if d < 900: th[ri] = d
                continue
            a, b = r['line'][i-1], r['line'][i]
            kx = math.cos(math.radians(la))*111320; ky = 110574
            ax, ay, bx, by, px, py = a[1]*kx, a[0]*ky, b[1]*kx, b[0]*ky, lo*kx, la*ky
            vx, vy = bx-ax, by-ay; L2 = vx*vx+vy*vy
            t = 0 if L2 == 0 else max(0, min(1, ((px-ax)*vx+(py-ay)*vy)/L2))
            d = math.hypot(px-(ax+vx*t), py-(ay+vy*t))
            if d <= maxd and (ri not in out or d < out[ri][0]):
                out[ri] = (d, (r['cum'][i-1]+(r['cum'][i]-r['cum'][i-1])*t)/1000)
        return out, th
    path = '/tmp/taiwan.osm.pbf'
    for _try in range(4):
        if os.path.exists(path): break
        try:
          with requests.get(PBF_URL, timeout=900, stream=True, headers={'User-Agent': 'isle-trails/1.0'}) as rq:
            rq.raise_for_status()
            with open(path+'.part', 'wb') as f:
                for ch in rq.iter_content(1 << 20): f.write(ch)
          os.rename(path+'.part', path)
        except Exception as e:
          print('下載失敗，重試', e, flush=True); time.sleep(20)
    def add_poi(c, name, la, lo):
        out, th = near(la, lo, 120)
        for ri, d in th.items():
            if c in ('toilet', 'parking', 'water', 'shelter'): R[ri]['th_o'].append((c, name, la, lo, round(d)))
        for ri, (d, k) in out.items():
            if c in ('water', 'shelter', 'toilet', 'hut', 'view', 'camp') and (c != 'toilet' or k > .4): R[ri]['al'].append((c, name, la, lo, round(k, 2), round(d)))
    class H(osmium.SimpleHandler):
        def node(self, n):
            if not n.location.valid() or not n.tags: return
            t = {x.k: x.v for x in n.tags}; c = cls(t)
            if c: add_poi(c, t.get('name', ''), n.location.lat, n.location.lon)
        def way(self, w):
            t = {x.k: x.v for x in w.tags}
            if not t: return
            c = cls(t); hw = t.get('highway')
            pts = [(nd.location.lat, nd.location.lon) for nd in w.nodes if nd.location.valid()]
            if not pts: return
            if c:
                la = sum(p[0] for p in pts)/len(pts); lo = sum(p[1] for p in pts)/len(pts); add_poi(c, t.get('name', ''), la, lo)
            if hw in ROADS and t.get('access') not in ('no', 'private') and t.get('motor_vehicle') != 'no':
                for la, lo in pts[::2]:
                    out, _ = near(la, lo, 45)
                    for ri, (d, k) in out.items():
                        r = R[ri]; tot = r['cum'][-1]/1000
                        if k < .8 or k > tot-.8: continue
                        r['ex'].append((round(k, 2), round(la, 5), round(lo, 5), hw, t.get('name', ''), round(d)))
    t0 = time.time(); H().apply_file(path, locations=True, idx='flex_mem'); print('完成 %.0f 秒' % (time.time()-t0), flush=True)
    res = {}
    for r in R:
        th = {}
        for c, n, la, lo, d in sorted(r['th_o'], key=lambda x: x[4]):
            th.setdefault(c, (c, n, round(la, 5), round(lo, 5), d))
        al = []; seen = []
        for x in sorted(r['al'], key=lambda x: x[4]):
            if any(s[0] == x[0] and abs(s[4]-x[4]) < .25 for s in seen): continue
            seen.append(x); al.append((x[0], x[1], round(x[2], 5), round(x[3], 5), x[4], x[5]))
        ex = []
        for x in sorted(r['ex'], key=lambda x: (x[0])):
            if ex and x[0]-ex[-1][0] < 1.0:
                if x[5] < ex[-1][5]: ex[-1] = x
                continue
            ex.append(x)
        if th or al or ex: res[r['id']] = {'th': list(th.values()), 'al': al[:40], 'ex': [list(e[:5]) for e in ex[:12]], 'b': 1 if r['built'] else 0}
    json.dump({'v': time.strftime('%Y-%m-%d'), 'r': res}, open(os.path.join(ROOT, 'routes', 'poi.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('路線', len(res))
if __name__ == '__main__': main()
