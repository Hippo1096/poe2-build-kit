# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13 | 1220 升华区改「全点满虚拟轮盘」口径时同步更新断言
"""断言：升华区放置符合 1220 定版口径——①底部（轮盘最低点）贴住职业头像；
②头像连接区（300 内）之外的主树点不被升华点压到；③升华连线不穿主树连线（与职业头像相连的主树线豁免，连接区本来就要跨）。
读建页脚本的页面数据。只读。
用法：python asc_placement_check.py <poe2-trees 目录>"""
import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1])
d = json.loads(subprocess.run([sys.executable, '-X', 'utf8', 'build.py', '--dump', 'passive'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8').stdout)
nodes = d['nodes']
main = {k: v for k, v in nodes.items() if not v.get('asc')}
starts = set(d['starts'].values())
asc_names = {v['asc'] for v in nodes.values() if v.get('asc')}
bad = []

# 主树连线（与某职业头像相连的线豁免：连接区本来就跨在头像上）
def turn(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
def seg_hit(p, q, r, s): return (turn(r, s, p) > 0) != (turn(r, s, q) > 0) and (turn(p, q, r) > 0) != (turn(p, q, s) > 0)
mlines = []
for a, b, _ in d['edges']:
    if a in main and b in main:
        mlines.append(((a, b), (main[a]['x'], main[a]['y']), (main[b]['x'], main[b]['y'])))

for name in sorted(asc_names):
    g = {k: v for k, v in nodes.items() if v.get('asc') == name}
    # 该组的职业头像＝组内离某个职业起点最近的那个根
    sk = min(starts, key=lambda s: min(math.hypot(main[s]['x'] - v['x'], main[s]['y'] - v['y']) for v in g.values()))
    avatar = main[sk]
    near = {k for k, v in g.items() if math.hypot(v['x'] - avatar['x'], v['y'] - avatar['y']) < 300}
    # ①底部贴头像：组内最低点（相对头像）应该在连接区里
    if not (near & set(g)):
        bad.append(f'{name} 底部没有点贴住头像（连接区为空）')
    for k, v in g.items():
        if k in near:
            continue
        nmk, nm = min(((mk, m) for mk, m in main.items() if mk != sk), key=lambda t: math.hypot(v['x'] - t[1]['x'], v['y'] - t[1]['y']))
        d0 = math.hypot(v['x'] - nm['x'], v['y'] - nm['y'])
        # 节点半径：核心 22、小点 9；留 6 的间隙
        need = (22 if v['t'] in (1, 2) else 12) + (22 if nm['t'] in (1, 2) else 12) + 6
        if d0 < need:
            bad.append(f'{name} {k} {v["n"]} 离主树点 {nmk} {nm["n"]} 只有 {d0:.0f}（要 ≥{need}）')
    # ③升华连线不穿主树连线
    glines = []
    for a, b, _ in d['ascLinks']:
        if a in g and b in g:
            glines.append(((g[a]['x'], g[a]['y']), (g[b]['x'], g[b]['y'])))
    for a, b, _ in d['edges']:
        if a in g and b in g:
            glines.append(((g[a]['x'], g[a]['y']), (g[b]['x'], g[b]['y'])))
    for (p, q), ea, ax, ay, bx, by in [(g_, e[0], e[1][0], e[1][1], e[2][0], e[2][1]) for g_ in glines for e in mlines if e[0][0] != sk and e[0][1] != sk]:
        if seg_hit(p, q, (ax, ay), (bx, by)):
            bad.append(f'{name} 升华连线 {p}->{q} 穿主树连线 {ea}')
            break
sys.stdout.reconfigure(encoding='utf-8')
print(f'升华组 {len(asc_names)} 个；违例 {len(bad)} 处（口径：底部贴头像，连接区豁免）')
for b in bad[:10]:
    print('  ' + b)
sys.exit(1 if bad else 0)
