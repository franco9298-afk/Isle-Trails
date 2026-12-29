"""步道清理（建完格子之後跑）：
1. 沒有名字的路段只留百岳、小百岳路線經過的
2. 跟其他步道都不相連、整串加起來不到 2 公里的零碎段全部移除（路線上的除外）
可以單獨執行，直接整理 trails/ 裡現有的格子。"""
import json, os, glob, math, sys, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_trails import on_route, length_m

OUT = os.environ.get('TRAIL_DIR') or os.path.join(HERE, '..', 'trails')
MIN_LEN = int(os.environ.get('TRAIL_MIN', '2000'))   # 公尺
JOIN = 25       # 公尺內視為相連

def dec(e):
    pts, lo, la = [], 0, 0
    for i in range(0, len(e), 2):
        lo += e[i]; la += e[i + 1]; pts.append((lo / 1e5, la / 1e5))
    return pts

def main():
    files = sorted(glob.glob(os.path.join(OUT, 'c_*.json')))
    cells = {f: json.load(open(f, encoding='utf-8')) for f in files}
    L = []   # (檔案, 索引, 點, 長度, 在路線上)
    drop_unnamed = 0
    for f, c in cells.items():
        keep = []
        for ln in c['l']:
            pts = dec(ln[3])
            onr = on_route(pts)
            if not ln[1] and not onr: drop_unnamed += 1; continue
            keep.append(ln); L.append([f, ln, pts, length_m(pts), onr])
        c['l'] = keep
    # 相連：任一路段的端點落在另一條路段的任一點附近
    G = {}
    def key(p): return (round(p[0] * 111320 * math.cos(math.radians(p[1])) / JOIN), round(p[1] * 110540 / JOIN))
    for i, it in enumerate(L):
        for p in it[2]:
            k = key(p); G.setdefault(k, set()).add(i)
    par = list(range(len(L)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for i, it in enumerate(L):
        for p in (it[2][0], it[2][-1]):
            k = key(p)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for j in G.get((k[0] + dx, k[1] + dy), ()):
                        if j != i: par[find(i)] = find(j)
    tot, onr = {}, {}
    for i, it in enumerate(L):
        r = find(i); tot[r] = tot.get(r, 0) + it[3]; onr[r] = onr.get(r, False) or it[4]
    dead = {id(it[1]) for i, it in enumerate(L) if tot[find(i)] < MIN_LEN and not onr[find(i)]}
    drop_iso = 0
    idx_p = os.path.join(OUT, 'index.json'); idx = json.load(open(idx_p))
    for f, c in cells.items():
        n0 = len(c['l']); c['l'] = [ln for ln in c['l'] if id(ln) not in dead]; drop_iso += n0 - len(c['l'])
        k = os.path.basename(f)[2:-5]
        if c['l'] or c['p']:
            s = json.dumps(c, ensure_ascii=False, separators=(',', ':'))
            open(f, 'w', encoding='utf-8').write(s)
            idx['cells'][k] = {'n': len(c['l']), 'p': len(c['p']), 'kb': round(len(s.encode()) / 1024)}
        else:
            os.remove(f); idx['cells'].pop(k, None)
    idx['kb'] = sum(v['kb'] for v in idx['cells'].values()); idx['v'] = datetime.date.today().isoformat() + '-p'
    json.dump(idx, open(idx_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'unnamed dropped {drop_unnamed}, isolated dropped {drop_iso}, kept {sum(len(c["l"]) for c in cells.values())}')

if __name__ == '__main__':
    main()
