#!/usr/bin/env python3
"""切出每座小百岳周邊的步道、登山口、停車場、公車站與健行路線（route=hiking），供規劃路線用。
輸入 tools/xpeaks.json；輸出 $XOSM_OUT/<山名>.json。資料 © OpenStreetMap 貢獻者（ODbL）。"""
import json, os, time, requests
PBF_URL = os.environ.get('OSM_PBF', 'https://download.geofabrik.de/asia/taiwan-latest.osm.pbf')
OUT = os.environ.get('XOSM_OUT', '/tmp/xosm')
HW = {'path','footway','steps','track','bridleway','unclassified','service','residential','tertiary','secondary','primary','trunk','road','living_street','cycleway','pedestrian'}
def keep_poi(t):
    if t.get('highway') in ('bus_stop','trailhead') or t.get('public_transport') in ('platform','stop_position'): return True
    if t.get('amenity') in ('parking','shelter','toilets','drinking_water','place_of_worship','bench'): return True
    if t.get('tourism') in ('viewpoint','information','alpine_hut','wilderness_hut','camp_site','picnic_site','attraction'): return True
    if t.get('natural') in ('peak','spring','saddle','water','cliff','rock','tree'): return True
    if t.get('information') or t.get('historic') or t.get('man_made') in ('tower','survey_point'): return True
    return False
def main():
    import osmium
    P = json.load(open(os.path.join(os.path.dirname(__file__), 'xpeaks.json'), encoding='utf-8'))
    for p in P: p['b'] = (p['lat']-p.get('pad',.04), p['lon']-p.get('pad',.04)/0.92, p['lat']+p.get('pad',.04), p['lon']+p.get('pad',.04)/0.92)
    path = '/tmp/taiwan.osm.pbf'
    if not os.path.exists(path):
        with requests.get(PBF_URL, timeout=900, stream=True, headers={'User-Agent': 'isle-trails/1.0'}) as r:
            r.raise_for_status()
            with open(path, 'wb') as f:
                for ch in r.iter_content(1 << 20): f.write(ch)
    def boxes_of(la, lo): return [i for i, p in enumerate(P) if p['b'][0] <= la <= p['b'][2] and p['b'][1] <= lo <= p['b'][3]]
    per = [[] for _ in P]; wayhit = {}; rels = []
    class H(osmium.SimpleHandler):
        def node(self, n):
            if not n.location.valid(): return
            t = {x.k: x.v for x in n.tags}
            if not t or not keep_poi(t): return
            for i in boxes_of(n.location.lat, n.location.lon):
                per[i].append({'type':'node','id':n.id,'lat':n.location.lat,'lon':n.location.lon,'tags':t})
        def way(self, w):
            t = {x.k: x.v for x in w.tags}
            if not t: return
            hw = t.get('highway'); poi = keep_poi(t)
            if hw not in HW and not poi: return
            g, ids = [], []
            for nd in w.nodes:
                if not nd.location.valid(): continue
                g.append({'lat':round(nd.location.lat,6),'lon':round(nd.location.lon,6)}); ids.append(nd.ref)
            if len(g) < 2: return
            hit = set()
            for q in g[::max(1,len(g)//40)] + [g[-1]]: hit.update(boxes_of(q['lat'], q['lon']))
            if not hit: return
            keep = {k: t[k] for k in ('highway','name','surface','sac_scale','access','foot','tracktype','bridge','tunnel','natural','tourism','amenity','water','ref') if k in t}
            el = {'type':'way','id':w.id,'nodes':ids,'geometry':g,'tags':keep}
            for i in hit: per[i].append(el)
            wayhit[w.id] = hit
        def relation(self, r):
            t = {x.k: x.v for x in r.tags}
            if t.get('route') not in ('hiking','foot'): return
            rels.append({'type':'relation','id':r.id,'tags':{k:t[k] for k in ('name','route','ref','distance','network') if k in t},'ways':[m.ref for m in r.members if m.type=='w']})
    t0 = time.time(); H().apply_file(path, locations=True, idx='flex_mem'); print('完成 %.0f 秒' % (time.time()-t0), len(rels), '條健行路線', flush=True)
    for r in rels:
        hit = set()
        for wid in r['ways']: hit.update(wayhit.get(wid, ()))
        for i in hit: per[i].append(r)
    os.makedirs(OUT, exist_ok=True)
    for i, p in enumerate(P):
        json.dump({'peak': {k: p[k] for k in ('n','lat','lon') }, 'e': p.get('e'), 'elements': per[i]}, open(os.path.join(OUT, p['n'].replace('/','_') + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',',':'))
    print('輸出', len(P), flush=True)
if __name__ == '__main__': main()
