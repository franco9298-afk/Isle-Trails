#!/usr/bin/env python3
"""把內政部 20 公尺網格數值地形模型（DTM）切成路線周邊的 Terrarium 高程圖塊。

資料：內政部地政司「全臺灣20公尺網格數值地形模型DTM資料」，政府資料開放授權條款-第1版。
輸出：dem/13/{x}/{y}.png（Terrarium 編碼，1 公尺精度）與 dem/index.json。

在 GitHub Actions 執行：
  pip install numpy pillow rasterio requests
  python3 tools/build_dtm.py

環境變數：
  DTM_LIST   資料清單 CSV 的網址（預設為政府資料開放平臺上的清單）
  DTM_URL    直接指定資料檔網址（可多個，以空白分隔），有設定就不讀清單
  DTM_BUF_M  路線兩側要涵蓋的距離，預設 3500 公尺
  DTM_FORCE  設為 1 時一律重新產生
"""
import csv, glob, hashlib, io, json, math, os, re, shutil, sys, tempfile, time, zipfile

import numpy as np
import requests
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dem')
Z = 13
BUF = float(os.environ.get('DTM_BUF_M', '3500'))
LIST = os.environ.get('DTM_LIST', 'https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/91C8DD53-6D5C-48DB-A548-FB27683FBC4B/resource/9F4010ED-4EDD-4347-93EE-A3445AE4AF0D/download')
UA = {'User-Agent': 'isle-trails-dtm/1.0 (GitHub Actions; open data)'}


def log(*a):
    print(*a, flush=True)


# ---------- 1. 路線周邊要涵蓋的圖塊 ----------
def lon2x(lo): return (lo + 180) / 360
def lat2y(la):
    s = math.sin(math.radians(la)); return .5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)
def x2lon(x): return x * 360 - 180
def y2lat(y):
    n = math.pi - 2 * math.pi * y; return math.degrees(math.atan(.5 * (math.exp(n) - math.exp(-n))))


def route_points():
    pts = []
    src = json.load(open(os.path.join(ROOT, 'routes', 'source.json'), encoding='utf-8'))
    for r in src['routes']:
        for w in r['wp']:
            pts.append((w['lat'], w['lon']))
        f = os.path.join(ROOT, 'routes', 'r_%s.json' % r['id'])
        if os.path.exists(f):
            try:
                for lo, la in json.load(open(f, encoding='utf-8')).get('line', []):
                    pts.append((la, lo))
            except Exception:
                pass
    # 小百岳路線（tools/xemit.py 產生）
    for f in sorted(glob.glob(os.path.join(ROOT, 'routes', 'r_x[0-9][0-9][0-9]*.json'))):
        try:
            L = json.load(open(f, encoding='utf-8')).get('line', [])
            pts.append(None); pts.extend((la, lo) for lo, la in L[::4] + L[-1:])
        except Exception:
            pass
    return pts


def wanted_tiles():
    n = 2 ** Z; T = set(); pts = route_points()
    # 相鄰點之間補點，避免長直線中間漏掉
    dense = []
    for i, p in enumerate(pts):
        if p is None: continue
        dense.append(p)
        if i and pts[i - 1] is not None:
            q = pts[i - 1]; d = math.hypot((p[0] - q[0]) * 110574, (p[1] - q[1]) * 101500)
            if d < 30000:
                k = int(d // 800)
                for j in range(1, k):
                    dense.append((q[0] + (p[0] - q[0]) * j / k, q[1] + (p[1] - q[1]) * j / k))
    for la, lo in dense:
        dla = BUF / 110574; dlo = BUF / (111320 * math.cos(math.radians(la)))
        for a in (la - dla, la, la + dla):
            for b in (lo - dlo, lo, lo + dlo):
                T.add((int(lon2x(b) * n), int(lat2y(a) * n)))
    return sorted(T)



# TWD97 TM2（中央經線 121°E，EPSG:3826）的經緯度 → 平面坐標，GRS80 橢球
def tm2(lon, lat):
    a = 6378137.0; f = 1 / 298.257222101; e2 = f * (2 - f); k0 = 0.9999; lon0 = math.radians(121); E0f = 250000.0
    ep2 = e2 / (1 - e2)
    la = np.radians(lat); lo = np.radians(lon)
    N = a / np.sqrt(1 - e2 * np.sin(la) ** 2); T = np.tan(la) ** 2; C = ep2 * np.cos(la) ** 2; A = (lo - lon0) * np.cos(la)
    e4, e6 = e2 * e2, e2 * e2 * e2
    M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * la - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * np.sin(2 * la)
             + (15 * e4 / 256 + 45 * e6 / 1024) * np.sin(4 * la) - (35 * e6 / 3072) * np.sin(6 * la))
    x = E0f + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120)
    y = k0 * (M + N * np.tan(la) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y

# ---------- 2. 下載內政部 DTM ----------
def list_urls():
    if os.environ.get('DTM_URL'):
        return os.environ['DTM_URL'].split()
    r = requests.get(LIST, headers=UA, timeout=120); r.raise_for_status(); raw = r.content
    if raw[:2] == b'PK':  # 清單本身是壓縮檔
        z = zipfile.ZipFile(io.BytesIO(raw)); raw = z.read(z.namelist()[0])
    text = None
    for enc in ('utf-8-sig', 'cp950', 'big5', 'utf-16'):
        try:
            text = raw.decode(enc); break
        except Exception:
            continue
    if text is None:
        raise RuntimeError('讀不懂資料清單的編碼')
    log('資料清單前 400 字：', text[:400].replace('\n', ' | '))
    urls = re.findall(r'https?://[^\s",<>]+', text)
    good = [u for u in urls if re.search(r'\.(zip|7z|tif|tiff|grd|asc|xyz|csv|txt)(\?|$)', u, re.I) or 'download' in u.lower()]
    good = [u for u in good if u != LIST]
    # 優先新版、優先 DTM（排除 DSM 地表模型）
    good = [u for u in good if 'dsm' not in u.lower()] or good
    if not good:
        raise RuntimeError('資料清單裡找不到下載網址')
    return list(dict.fromkeys(good))


def download(url, d):
    name = re.sub(r'[^\w.\-]', '_', url.split('?')[0].rstrip('/').split('/')[-1]) or 'dtm.bin'
    path = os.path.join(d, name)
    log('下載', url)
    for attempt in range(4):
        try:
            with requests.get(url, headers=UA, timeout=600, stream=True) as r:
                r.raise_for_status()
                cd = r.headers.get('content-disposition', '')
                m = re.search(r'filename\*?=(?:UTF-8\'\')?"?([^";]+)', cd)
                if m:
                    path = os.path.join(d, re.sub(r'[^\w.\-]', '_', requests.utils.unquote(m.group(1))))
                with open(path, 'wb') as f:
                    for ch in r.iter_content(1 << 20):
                        f.write(ch)
            log('  完成', os.path.getsize(path) // (1 << 20), 'MB', os.path.basename(path))
            return path
        except Exception as e:
            log('  失敗', attempt + 1, e)
            if '403' in str(e): raise
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('下載失敗：' + url)


def expand(path, d):
    out = []
    with open(path, 'rb') as f:
        head = f.read(4)
    if head[:2] == b'PK':
        z = zipfile.ZipFile(path)
        sub = os.path.join(d, os.path.basename(path) + '_x'); os.makedirs(sub, exist_ok=True)
        z.extractall(sub); os.remove(path)
        for p in glob.glob(os.path.join(sub, '**', '*'), recursive=True):
            if os.path.isfile(p):
                out += expand(p, d) if p.lower().endswith('.zip') else [p]
        return out
    return [path]


# ---------- 3. 讀成 TWD97 TM2 (EPSG:3826) 的 20 公尺格網 ----------
# 涵蓋臺灣本島：E 140 000–360 000、N 2 410 000–2 810 000
E0, N1, RES = 140000.0, 2810000.0, 20.0
NE, NN = int((360000 - E0) / RES), int((N1 - 2410000) / RES)


def load_grid(files):
    G = np.full((NN, NE), -32768, dtype=np.int16)  # 公尺 × 8，-32768 = 無資料
    used = 0
    rasters = [f for f in files if f.lower().endswith(('.tif', '.tiff', '.asc', '.grd', '.img'))]
    texts = [f for f in files if f.lower().endswith(('.xyz', '.csv', '.txt', '.dat'))]
    if rasters:
        import rasterio
        from rasterio.warp import reproject, Resampling
        from rasterio.transform import from_origin
        dst_t = from_origin(E0, N1, RES, RES)
        for f in rasters:
            try:
                with rasterio.open(f) as src:
                    log('  格網檔', os.path.basename(f), src.crs, src.res, src.shape)
                    tmp = np.full((NN, NE), np.nan, dtype=np.float32)
                    reproject(rasterio.band(src, 1), tmp, src_nodata=src.nodata, dst_transform=dst_t, dst_crs='EPSG:3826',
                              dst_nodata=np.nan, resampling=Resampling.bilinear, src_crs=src.crs or 'EPSG:3826')
                    m = np.isfinite(tmp) & (tmp > -100) & (tmp < 4200)
                    G[m] = np.clip(np.round(tmp[m] * 8), -32000, 32767).astype(np.int16); used += 1
                    del tmp
            except Exception as e:
                log('  略過', f, e)
    for f in texts:
        try:
            n = 0
            for chunk in _xyz_chunks(f):
                e, nn, h = chunk[:, 0], chunk[:, 1], chunk[:, 2]
                if e.max() < 1000:  # 經緯度格式
                    e, nn = tm2(e, nn)
                c = np.round((e - E0) / RES).astype(np.int64); r = np.round((N1 - nn) / RES).astype(np.int64)
                ok = (c >= 0) & (c < NE) & (r >= 0) & (r < NN) & (h > -100) & (h < 4200)
                G[r[ok], c[ok]] = np.round(h[ok] * 8).astype(np.int16); n += ok.sum()
            if n:
                used += 1
            log('  點位檔', os.path.basename(f), n, '點')
        except Exception as e:
            log('  略過', f, e)
    if not used:
        raise RuntimeError('下載的檔案裡沒有能讀的地形資料：' + ', '.join(os.path.basename(f) for f in files[:20]))
    return G


def _xyz_chunks(f, size=2_000_000):
    with open(f, 'rb') as fh:
        buf = []
        for line in fh:
            s = line.replace(b',', b' ').split()
            if len(s) < 3:
                continue
            try:
                buf.append((float(s[0]), float(s[1]), float(s[2])))
            except ValueError:
                continue
            if len(buf) >= size:
                yield np.array(buf); buf = []
        if buf:
            yield np.array(buf)


# ---------- 4. 切成 Terrarium 圖塊 ----------
def make_tiles(G, tiles):
    n = 2 ** Z; ok = {}
    if os.path.isdir(os.path.join(OUT, str(Z))):
        shutil.rmtree(os.path.join(OUT, str(Z)))
    for k, (tx, ty) in enumerate(tiles):
        px = (tx + (np.arange(256) + .5) / 256) / n; py = (ty + (np.arange(256) + .5) / 256) / n
        lon = px * 360 - 180; lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * py))))
        LO, LA = np.meshgrid(lon, lat); e, nn = tm2(LO, LA)
        fc = (e - E0) / RES; fr = (N1 - nn) / RES
        c0 = np.clip(np.floor(fc).astype(np.int64), 0, NE - 2); r0 = np.clip(np.floor(fr).astype(np.int64), 0, NN - 2)
        a = np.clip(fc - c0, 0, 1); b = np.clip(fr - r0, 0, 1)
        v00 = G[r0, c0].astype(np.float32); v10 = G[r0, c0 + 1].astype(np.float32); v01 = G[r0 + 1, c0].astype(np.float32); v11 = G[r0 + 1, c0 + 1].astype(np.float32)
        bad = (v00 == -32768) | (v10 == -32768) | (v01 == -32768) | (v11 == -32768)
        if bad.mean() > .02:  # 有缺資料（海面或範圍外）就交給 App 改用國際高程
            continue
        h = (v00 * (1 - a) * (1 - b) + v10 * a * (1 - b) + v01 * (1 - a) * b + v11 * a * b) / 8.0
        v = np.round(np.clip(h, -100, 4200)) + 32768
        R = np.floor(v / 256); Gc = v % 256
        im = np.dstack([R, Gc, np.zeros_like(R)]).astype(np.uint8)
        d = os.path.join(OUT, str(Z), str(tx)); os.makedirs(d, exist_ok=True)
        Image.fromarray(im, 'RGB').save(os.path.join(d, '%d.png' % ty), optimize=True)
        ok['%d/%d' % (tx, ty)] = 1
        if k % 50 == 0:
            log('  圖塊', k, '/', len(tiles))
    return ok


def main():
    os.makedirs(OUT, exist_ok=True)
    tiles = wanted_tiles()
    corr = hashlib.sha1(json.dumps(tiles).encode()).hexdigest()[:12]
    idxp = os.path.join(OUT, 'index.json')
    old = {}
    try:
        old = json.load(open(idxp, encoding='utf-8'))
    except Exception:
        pass
    if os.environ.get('DTM_FORCE') != '1' and old.get('corr') == corr and old.get('tiles') and time.time() - old.get('t', 0) < 180 * 86400:
        log('路線範圍沒變、資料還新，略過'); return
    log('需要', len(tiles), '個圖塊（z%d）' % Z)
    tmp = tempfile.mkdtemp(prefix='dtm_')
    try:
        files = []
        urls = list_urls()
        whole = [u for u in urls if '不分幅' in requests.utils.unquote(u)]
        for u in (whole[:1] or urls):
            try:
                files += expand(download(u, tmp), tmp)
            except Exception as e:
                log('略過', u, e)
                if '403' in str(e):
                    raise RuntimeError('資料伺服器拒絕從 GitHub 下載（403），可能只開放臺灣境內連線')
        log('檔案', len(files), '個：', ', '.join(os.path.basename(f) for f in files[:12]))
        G = load_grid(files)
        ok = make_tiles(G, tiles)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if not ok:
        raise RuntimeError('沒有產生任何圖塊')
    idx = {'v': time.strftime('%Y%m%d') + '-' + corr[:6], 'z': Z, 't': int(time.time()), 'corr': corr, 'tiles': ok,
           'src': '內政部 20 公尺網格數值地形模型（DTM）', 'license': '政府資料開放授權條款-第1版'}
    json.dump(idx, open(idxp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log('完成：', len(ok), '個圖塊')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        log('::warning::20 公尺地形沒有更新：', e)
        sys.exit(0 if os.environ.get('DTM_STRICT') != '1' else 1)
