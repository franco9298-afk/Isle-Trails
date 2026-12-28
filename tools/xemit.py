"""把 xplan.json 轉成 App 讀取的路線檔：routes/r_x###.json，並合併到 routes/index.json。
id 依 tools/xpeaks.json 的順序：x001、x002…（App 端 routes3.js 用同樣的規則）。"""
import json, os, sys, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.environ.get('XPLAN_OUT', '/tmp/keep/xplan.json')
DIR = os.environ.get('ROUTES_DIR', 'routes')
XP = [p for p in json.load(open(os.path.join(HERE, 'xpeaks.json'), encoding='utf-8')) if not p['n'].startswith('__')]
IDS = {p['n']: 'x%03d' % (i + 1) for i, p in enumerate(XP)}
plan = {r['n']: r for r in json.load(open(PLAN, encoding='utf-8'))}
ip = os.path.join(DIR, 'index.json')
idx = json.load(open(ip, encoding='utf-8')) if os.path.exists(ip) else {'routes': {}}
def th_name(peak, st):
    n = st.get('name')
    if not n: return peak + '登山口'
    if any(k in n for k in ('登山口', '步道口', '入口', '登山步道')): return n
    return peak + '登山口（' + n + '）'
n_ok = 0
def emit(rid, name, r):
    global n_ok
    st = r['start']; pk = r['peak']
    wp = [{'n': th_name(name, st), 'lon': st['lon'], 'lat': st['lat'], 'src': 'osm', 'k': 0}]
    wp += [{'n': w['n'], 'lon': w['lon'], 'lat': w['lat'], 'src': 'osm', 'k': w['k']} for w in r['wps']]
    wp.append({'n': name, 'lon': r['line'][-1][0], 'lat': r['line'][-1][1], 'src': 'peak', 'k': r['km']})
    notes = ['路線依 OpenStreetMap 步道自動規劃，從登山口到山頂約 %.1f 公里' % r['km']]
    if r.get('closed'): notes.append('OpenStreetMap 標示此步道封閉')
    out = {'v': 1, 'id': rid, 'ok': True, 'usable': True, 'gaps': [], 'wp': wp, 'km': r['km'], 'gain': r['gain'], 'loss': r['loss'],
           'line': r['line'], 'prof': r['prof'], 'notes': notes}
    json.dump(out, open(os.path.join(DIR, 'r_%s.json' % rid), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    idx['routes'][rid] = {'ok': True, 'km': r['km'], 'gain': r['gain'], 'notes': len(notes)}
    n_ok += 1
for name, rid in IDS.items():
    r = plan.get(name)
    if not r or not r.get('ok') or not r.get('prof'): continue
    emit(rid, name, r)
    for ai, a in enumerate(r.get('alts') or []):
        if a.get('prof'): emit(rid + 'bc'[ai], name, a)
idx['v'] = datetime.date.today().isoformat() + 'x'
json.dump(idx, open(ip, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('emitted', n_ok, '/', len(IDS))
