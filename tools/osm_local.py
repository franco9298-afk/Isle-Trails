#!/usr/bin/env python3
"""從 Geofabrik 下載臺灣的 OpenStreetMap 整包資料（.osm.pbf），切出每條路線範圍內的步道與地名，
存成 build_routes.py 能直接讀的快取（格式和 Overpass 回傳的一樣），就不用一條一條去排 Overpass 伺服器。

在 GitHub Actions 執行：
  pip install osmium requests
  python3 tools/osm_local.py      # 產生 $ROUTES_CACHE/<路線>.json
資料 © OpenStreetMap 貢獻者（ODbL）。
"""
import json, os, sys, time
import requests

PBF_URL = os.environ.get('OSM_PBF', 'https://download.geofabrik.de/asia/taiwan-latest.osm.pbf')
CACHE = os.environ.get('ROUTES_CACHE', 'osm_cache')
DIR = os.environ.get('ROUTES_DIR', 'routes')
HW = {'path', 'footway', 'steps', 'track', 'bridleway', 'unclassified', 'service', 'residential', 'tertiary', 'secondary',
      'primary', 'trunk', 'road', 'living_street', 'cycleway', 'pedestrian'}
POI = {'natural': {'peak', 'spring', 'saddle', 'water', 'cliff'}, 'tourism': {'alpine_hut', 'wilderness_hut', 'camp_site', 'viewpoint', 'information'},
       'amenity': {'shelter', 'parking'}, 'building': {'hut', 'cabin'}, 'highway': {'trailhead'}}


def bbox_of(r):
    lons = [w['lon'] for w in r['wp']]; lats = [w['lat'] for w in r['wp']]; pad = float(os.environ.get('OSM_PAD', '.03'))
    b = (min(lats) - pad, min(lons) - pad, max(lats) + pad, max(lons) + pad)
    return b, f'{b[0]:.5f},{b[1]:.5f},{b[2]:.5f},{b[3]:.5f}'


def main():
    import osmium
    src = json.load(open(os.path.join(DIR, 'source.json'), encoding='utf-8'))
    boxes = [(r['id'],) + bbox_of(r) for r in src['routes']]
    U = (min(b[1][0] for b in boxes), min(b[1][1] for b in boxes), max(b[1][2] for b in boxes), max(b[1][3] for b in boxes))
    path = '/tmp/taiwan.osm.pbf'
    if not os.path.exists(path):
        print('下載', PBF_URL, flush=True)
        with requests.get(PBF_URL, timeout=900, stream=True, headers={'User-Agent': 'isle-trails/1.0'}) as r:
            r.raise_for_status()
            with open(path, 'wb') as f:
                for ch in r.iter_content(1 << 20): f.write(ch)
    print('大小', os.path.getsize(path) // (1 << 20), 'MB', flush=True)

    def inside(la, lo, b): return b[0] <= la <= b[2] and b[1] <= lo <= b[3]
    def inU(la, lo): return U[0] <= la <= U[2] and U[1] <= lo <= U[3]

    ways, pois = [], []

    def poi_tags(t):
        if 'name' not in t: return None
        for k, vs in POI.items():
            v = t.get(k)
            if v and (v in vs or (k == 'natural' and v == 'water')): return dict(t)
        if 'water' in t: return dict(t)
        return None

    class H(osmium.SimpleHandler):
        def node(self, n):
            if not n.location.valid() or not inU(n.location.lat, n.location.lon): return
            t = {x.k: x.v for x in n.tags}
            if not t: return
            pt = poi_tags(t)
            if pt: pois.append({'type': 'node', 'id': n.id, 'lat': n.location.lat, 'lon': n.location.lon, 'tags': pt})

        def way(self, w):
            t = {x.k: x.v for x in w.tags}
            if not t: return
            hw = t.get('highway'); pt = poi_tags(t)
            if hw not in HW and not pt: return
            g, ids = [], []
            for nd in w.nodes:
                if not nd.location.valid(): continue
                g.append({'lat': nd.location.lat, 'lon': nd.location.lon}); ids.append(nd.ref)
            if len(g) < 2 and not pt: return
            if not any(inU(p['lat'], p['lon']) for p in g): return
            el = {'type': 'way', 'id': w.id, 'nodes': ids, 'geometry': g, 'tags': t if pt else {'highway': hw, **({'name': t['name']} if 'name' in t else {})}}
            (pois if pt and hw not in HW else ways).append(el)

    t0 = time.time()
    H().apply_file(path, locations=True, idx='flex_mem')
    print('步道', len(ways), '地名', len(pois), '%.0f 秒' % (time.time() - t0), flush=True)
    os.makedirs(CACHE, exist_ok=True)
    for rid, b, bb in boxes:
        els = []
        for w in ways:
            if any(inside(p['lat'], p['lon'], b) for p in w['geometry']): els.append(w)
        for p in pois:
            if p['type'] == 'node':
                if inside(p['lat'], p['lon'], b): els.append(p)
            elif any(inside(q['lat'], q['lon'], b) for q in p['geometry']): els.append(p)
        json.dump({'bb': bb, 'elements': els, 'src': 'geofabrik'}, open(os.path.join(CACHE, rid + '.json'), 'w', encoding='utf-8'),
                  ensure_ascii=False, separators=(',', ':'))
        print(' ', rid, len(els), flush=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('::warning::整包 OSM 資料處理失敗，改用 Overpass：', e)
        sys.exit(0)
