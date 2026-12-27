# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
"""分阶段规划的合法性测试：逐点模拟，每一步之后已点的树都必须连通到本区起点。
规则依据：2026-11-26 与 2026-12-08 的实机验证（每步后须连通；换路先连通新路再拆旧路）。
用法：python tests/test_plan_atlas.py     （先跑 python compute/plan_atlas.py）
"""
import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
view = json.loads((ROOT.parent / 'poe2-translators' / 'store' / 'derived' / 'atlas-view.json').read_text(encoding='utf-8'))
plan = json.loads((ROOT / 'computed' / 'atlas' / 'plan.json').read_text(encoding='utf-8'))
adj = collections.defaultdict(set)
for a, b in view['edges']:
    adj[str(a)].add(str(b)); adj[str(b)].add(str(a))


def connected(picked, roots):
    """每个已点的点都能走到某个起点（只经过已点的点）。"""
    seen = set(r for r in roots if r in picked or any(v in picked for v in adj[r]))
    q = collections.deque(seen)
    while q:
        x = q.popleft()
        for y in adj[x]:
            if y in picked and y not in seen:
                seen.add(y); q.append(y)
    return seen >= picked


fails = 0
for mode, m in plan['modes'].items():
    picked = set()
    for st in m['stages']:
        for step, v in enumerate(st['add_order']):          # 先加点
            if not any(u in picked or u in view['roots'] for u in adj[v]):
                print(f"[{mode}] {st['stage']}：第 {step + 1} 个加点 {v} 没挨着已点的部分"); fails += 1
            picked.add(v)
        want = {v for e in st['tree'] for v in e} - {str(r) for r in view['roots']}
        # 加完之后，多出来的点应当正好是等着要退的那几个（先连通新路，再拆旧路）
        if picked - want != set(st['remove_order']) or want - picked:
            print(f"[{mode}] {st['stage']}：加点后已点集合不对，多 {sorted(picked - want)}，少 {sorted(want - picked)}"); fails += 1
        for step, v in enumerate(st['remove_order']):       # 再退点
            picked.discard(v)
            if not connected(picked, {str(r) for r in view['roots']}):
                print(f"[{mode}] {st['stage']}：第 {step + 1} 个退点 {v} 之后断连"); fails += 1
        if not connected(picked, {str(r) for r in view['roots']}):
            print(f"[{mode}] {st['stage']}：阶段结束时没有全部连通"); fails += 1
        for t in st['targets']:
            if t not in picked:
                print(f"[{mode}] {st['stage']}：目标 {t} 没点上"); fails += 1
    print(f"[{mode}] 最终 {len(picked)} 点；累计退点 {sum(len(s['remove_order']) for s in m['stages'])}")
print('全部合法' if not fails else f'有 {fails} 处不合法')

# 断言（2026-12-10 用户定口径：阶段先后是硬优先级）：
# ① 复用的后一阶段通路必须包含前一阶段的全部边（一路不洗点），全程不退点；
# ② 第一阶段越早到手越好：复用的第一阶段点数＝单独求第一阶段的最少点数（自由做法的第一阶段就是它）；
# ③ 各阶段点数逐级不减。
trees = {mode: [set(map(tuple, st['tree'])) for st in m['stages']] for mode, m in plan['modes'].items()}
for k, (a, b) in enumerate(zip(trees['复用'], trees['复用'][1:])):
    if not a <= b:
        print(f"复用第 {k + 2} 阶段的通路没有保留前一阶段的全部边，少 {sorted(a - b)}"); fails += 1
reuse, free = plan['modes']['复用'], plan['modes']['自由']
if reuse['total_respec'] != 0:
    print('复用不该有退点'); fails += 1
if reuse['stages'][0]['points'] != free['stages'][0]['points']:
    print(f"复用第一阶段 {reuse['stages'][0]['points']} 点，多于最少可能的 {free['stages'][0]['points']} 点"); fails += 1
for k in range(1, len(reuse['stages'])):
    if reuse['stages'][k]['points'] < reuse['stages'][k - 1]['points']:
        print(f'第 {k + 1} 阶段的点数比上一阶段少，不对'); fails += 1
# ④ 按树分开（2026-12-10 用户定「先按点不跨树办」）：异界是一个主树加几个玩法自己的小树，各树的点数不通用。
#    每阶段的加点＝各树加点依次拼起来；每棵树内步步连到自己这棵树已点的部分或自己的起点；各树累计点数逐级不减。
root_names = {str(r) for r in view['roots']}
prev_by_tree = {}
for k, st in enumerate(reuse['stages']):
    adj = collections.defaultdict(set)
    for a, b in st['tree']:
        adj[a].add(b); adj[b].add(a)
    joined = [v for p in st['trees'] for v in p['add']]
    if joined != st['add_order']:
        print(f'第 {k + 1} 阶段的加点顺序不等于各树加点依次拼起来'); fails += 1
    for p in st['trees']:
        lit = {v for e in prev_by_tree.get(p['root'], []) for v in e} | {p['root']}
        for v in p['add']:
            if not any(u in lit for u in adj[v]):
                print(f"第 {k + 1} 阶段 {p['name']}：{v} 点下去时不挨着本树已点的部分"); fails += 1; break
            lit.add(v)
        old = prev_by_tree.get(p['root'])
        old_pts = len({v for e in old for v in e} - root_names) if old else 0
        if p['points'] != old_pts + len(p['add']):
            print(f"第 {k + 1} 阶段 {p['name']}：累计 {p['points']} 点对不上（原 {old_pts}＋本阶段 {len(p['add'])}）"); fails += 1
        prev_by_tree[p['root']] = [tuple(e) for e in st['tree'] if e[0] in lit and e[1] in lit]   # 这棵树到本阶段的全部边
last = reuse['stages'][-1]['trees']
if sum(p['points'] for p in last) != reuse['final_points']:
    print('各树最终点数之和不等于最终点数'); fails += 1
print('按树：' + '，'.join(f"{p['name']} {p['points']} 点" for p in last))
print('口径断言通过' if not fails else f'连同口径断言，共 {fails} 处不通过')
sys.exit(1 if fails else 0)
