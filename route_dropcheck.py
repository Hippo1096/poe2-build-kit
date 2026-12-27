# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-15
"""某一簇点能不能省：在现有路线上去掉这几个点，看哪些目标和起点断开、接回来最少要另点几个点。只用图上的最短路，不求解。

用法（在本目录下）：python route_dropcheck.py <设计稿.json> <节点号或名字> [节点号或名字 …] [--class 职业]
    路线＝设计稿第一档的点击序；节点可以写号或中文名（重名时全部算进去）。
    接回断开的目标时，已在路线上的点不另花代价，所以数出来的就是「最少另点几个」。
"""
import heapq, json, os, subprocess, sys
from collections import deque

T = os.path.dirname(os.path.abspath(__file__))
a = sys.argv[1:]
cls = a[a.index('--class') + 1] if '--class' in a else None
args = [x for i, x in enumerate(a) if not x.startswith('--') and not (i and a[i - 1] == '--class')]
design_path, want = args[0], set(args[1:])
D = json.load(open(design_path, encoding='utf-8'))
dump = json.loads(subprocess.run([sys.executable, '-X', 'utf8', os.path.join(T, 'build.py'), '--dump', 'passive'], cwd=T, capture_output=True, text=True, encoding='utf-8').stdout)
nodes, edges = dump['nodes'], dump['edges']
name = lambda i: (nodes[i].get('v', {}).get(cls or '', [nodes[i]['n']])[0] if cls and nodes[i].get('v', {}).get(cls) else nodes[i]['n'])
six = {i for i in nodes if i in want or nodes[i]['n'] in want}
adj = {}
for x, y, _path in edges:
    adj.setdefault(str(x), []).append(str(y)); adj.setdefault(str(y), []).append(str(x))
root = str(dump['starts'][D['class']])
goals = {str(x) for x in D['route']['goals']}
on = {str(x) for h in D['profiles'][0]['passives']['variants'][0]['history'] for x in (h if isinstance(h, list) else [h])} | goals
on.discard(root)


def part(extra):
    seen = {root}; q = deque([root])
    while q:
        u = q.popleft()
        for v in adj.get(u, ()):
            if (v in on or v in extra) and v not in six and v not in seen:
                seen.add(v); q.append(v)
    return seen


print('路线 %d 点；点名的 %d 个点都在路线里：%s' % (len(on), len(six), sorted(six)))
new, unrecoverable = set(), set()
for step in range(40):
    R = part(new)
    lost = goals - R
    if not lost:
        break
    d = {v: 0 for v in R}; prev = {}; h = [(0, v) for v in R]; heapq.heapify(h)
    hit = None
    while h:
        c, u = heapq.heappop(h)
        if d.get(u, 1e9) < c:
            continue
        if u in on and u not in R and u not in six:
            hit = u; break
        for v in adj.get(u, ()):
            if v in six:
                continue
            nc = c + (0 if v in on or v in new else 1)
            if nc < d.get(v, 1e9):
                d[v] = nc; prev[v] = u; heapq.heappush(h, (nc, v))
    if hit is None:
        unrecoverable = lost; break
    path = []; x = hit
    while x not in R:
        path.append(x); x = prev[x]
    add = [v for v in path if v not in on]
    new |= set(path)
    print('接回断开的目标 %s：从「%s」接到「%s」，路上 %d 个点，其中原来路线里没有的 %d 个：%s' % (
        '、'.join(name(g) for g in sorted(lost)), name(x), name(hit), len(path), len(add), '、'.join(name(v) for v in add)))
res = on - six | new
if unrecoverable:
    print('结论：不走这 %d 个点，目标「%s」接不回来（它们只能从这里到）。' % (len(six), '、'.join(name(g) for g in sorted(unrecoverable))))
print('结论：原 %d 点 → 去掉这 %d 个点、把断开的接回来后 %d 点，变化 %+d 点。' % (len(on), len(six & on), len(res), len(res) - len(on)))
