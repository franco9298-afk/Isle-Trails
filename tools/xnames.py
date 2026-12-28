"""小百岳登山口名稱整理（App 與路線檔共用）。"""
import re
def clean(n):
    if not n: return ''
    n = n.strip()
    m = re.match(r'^(?:指示牌|指標|導覽圖)\s*[（(](.+?)[)）]$', n) or re.search(r'導覽圖\s*[（(](.+?)[)）]$', n)
    if m: n = m.group(1)
    n = re.sub(r'^.*?指標[:：]\s*', '', n)
    n = re.split(r'[；;/]', n)[0].strip()
    n = re.sub(r'^區域步道往', '', n)
    n = re.sub(r'[（(][^）)]*[）)]+$', '', n).strip() if re.search(r'(水位|九隻|二)[)）]+$', n) else n
    n = n.replace('))', ')').replace(' (', '（').replace('(', '（').replace(')', '）').replace(' （', '（')
    if n.count('（') != n.count('）'): n = n.replace('（', '').replace('）', '')
    n = re.sub(r'(登山口)\d+$', r'\1', n).replace('） ', '）').replace(' 入口', '入口')
    return n.strip()
def pname(peak, n):
    if re.match(r'^(第?[一二三四五六七八九十0-9]+號?|[0-9.]+K)(登山|步道|入口)', n): return re.sub(r'[（(].*$', '', peak) + n
    return n
GENERIC = {'', '登山口', '汽車停車處', '停車場', '入口', '步道口'}
def th_name(peak, st):
    n = pname(peak, clean(st.get('name')))
    if not n: return peak + '登山口'
    if any(k in n for k in ('登山口', '步道口', '入口', '登山步道')): return n
    return peak + '登山口（' + n + '）'
