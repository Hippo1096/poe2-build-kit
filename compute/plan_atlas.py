# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-10
"""异界推荐路线：分阶段精确求通路，算一次存档（离线跑，可以慢）。
输入：数据真源里的异界派生数据（节点、连线、各区起点）＋ 用户数据里的路线阶段。
输出：computed/atlas/plan.json —— 两种做法各一份，每阶段：通路、加点的先后、要退的点。
  复用：页面用的这一种。一路不洗点，阶段先后是硬优先级——第一阶段（引路石续航）最早到手，
        其次第二阶段……最终点数最后。取这个口径下的全局最优：逐级把并列最省的方案列全，再往后接。
        口径依据（2026-12-10 用户定）：异界点不能洗，引路石续航断了后面都走不动；
        社区攻略的顺序也是续航→精华→各玩法。一个点都不用退。
        加 --quick：改成逐阶段求（每个阶段在「上一阶段的通路原样保留」的前提下取最省点），几秒出结果，最终多 2 点。
用法：python compute/plan_atlas.py（默认全局最优，实测约 15 分钟）；python compute/plan_atlas.py --quick
  自由：下一阶段自己求最省点；并列时挑与上一阶段重合最多的一棵。不同的点要退，
        顺序是先连通新路、再拆旧路（2026-12-08 用户实机验证的洗点规则）。
洗点费用：退一点的金币随等级变，手里没有官方费率表，这里只报要退几个点。
自由在现行版本走不通（不能洗点），只留作对照。
用法：python compute/plan_atlas.py
"""
import collections
import hashlib
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT.parent / 'poe2-translators' / 'store'
# 开源自包含形态：外部真源不全时退回仓内 data/ 快照（与 build.py 同口径）
if not ((STORE / 'MANIFEST.json').is_file()
        and (STORE / 'derived' / 'atlas-view.json').is_file()):
    STORE = ROOT / 'data'
sys.path.insert(0, str(Path(__file__).resolve().parent))
import steiner_exact  # noqa: E402


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def signature(edges, stages):
    """输入的指纹：连线或阶段清单变了，指纹就变。建页时拿它判断存档是不是过期的。"""
    return hashlib.sha256((json.dumps([sorted(e) for e in edges]) + json.dumps(stages, sort_keys=True, ensure_ascii=False)).encode()).hexdigest()[:12]


def load_inputs():
    """读数据真源里的异界派生数据与用户数据里的路线阶段，返回 (节点, 连线, 起点, 阶段)。"""
    view = read(STORE / 'derived' / 'atlas-view.json')
    route = read(ROOT / 'user' / 'atlas-route.json')
    nodes = list(view['nodes'])
    edges = [tuple(sorted((str(a), str(b)))) for a, b in view['edges']]
    roots = [str(r) for r in view['roots']]
    stages = [{'name': s['name'], 'color': s['color'], 'ids': sorted(str(t) for t in s['ids'])} for s in route['stages']]
    return nodes, edges, roots, stages


def order_stage(prev_tree, tree, roots):
    """从一个阶段的通路走到下一个阶段：先点的新点按先后排，再排要退的点。"""
    def nodes_of(t):
        return {v for e in t for v in e}

    def levels(adj, start):
        d = {v: 0 for v in start}; q = collections.deque(start)
        while q:
            x = q.popleft()
            for y in adj[x]:
                if y not in d:
                    d[y] = d[x] + 1; q.append(y)
        return d

    tadj = collections.defaultdict(set); padj = collections.defaultdict(set)
    for a, b in tree:
        tadj[a].add(b); tadj[b].add(a)
    for a, b in prev_tree:
        padj[a].add(b); padj[b].add(a)
    kept = set(prev_tree) & set(tree)
    lit = nodes_of(kept) | (set(roots) & nodes_of(tree))       # 已点且保留的部分，加上起点
    # 新点：从已点的部分往外一层层长；同一层里节点号小的先。每个新点都紧挨着已点的部分，步步连通
    dist = levels(tadj, lit)
    adds = sorted((v for v in nodes_of(tree) if v not in lit), key=lambda v: (dist[v], int(v)))
    # 要退的点：旧通路里不在新通路上的；离保留部分远的先退，即只能从末端往回退
    pd = levels(padj, lit)
    removes = sorted((v for v in pd if v not in nodes_of(tree)), key=lambda v: (-pd[v], int(v)))
    return adds, removes


def split_by_root(tree, roots):
    """把一个阶段的通路按起点拆成几棵互不相连的树。0.5 起异界是一个主树加几个玩法自己的小树，
    各树的点数不通用（每种玩法单独发自己那棵树的点），所以不能加成一个数。返回 {起点: 这一棵的边}（只列在这棵树里的起点）。"""
    adj = collections.defaultdict(set)
    for a, b in tree:
        adj[a].add(b); adj[b].add(a)
    rs, out = set(roots), {}
    for r in roots:
        if r not in adj:
            continue
        comp, q = {r}, [r]
        while q:
            x = q.pop()
            for y in adj[x]:
                if y not in rs and y not in comp:
                    comp.add(y); q.append(y)
        out[r] = [e for e in tree if e[0] in comp or e[1] in comp]
    covered = {v for es in out.values() for e in es for v in e}
    assert covered == {v for e in tree for v in e}, '有节点不属于任何一个起点长出来的树'
    return out


def order_tree(edges, root, prev_edges, targets):
    """一棵树里这一阶段的加点先后（一个点都不退的走法）。规则＝目标优先：先打通离已点最近的本阶段目标
    （同样近的点号小的先），去目标路过的小点顺路点掉；目标都拿到后，再点剩下的（近的先，同样近点号小的先）。
    每一步都紧挨着已点的部分，步步连通。返回加点的点号列表。"""
    adj = collections.defaultdict(set)
    for a, b in edges:
        adj[a].add(b); adj[b].add(a)
    lit = {v for e in prev_edges for v in e} | {root}          # 已经点好的部分，加上这棵树的起点
    left = {v for e in edges for v in e} - lit

    def walk():                                                # 从已点部分出发每个点几步到、从哪个点来
        d, parent, q = {v: 0 for v in lit}, {}, collections.deque(lit)
        while q:
            x = q.popleft()
            for y in adj[x]:
                if y not in d:
                    d[y] = d[x] + 1; parent[y] = x; q.append(y)
        return d, parent

    adds, todo = [], sorted(set(targets) & left, key=int)
    while todo:
        d, parent = walk()
        t = min(todo, key=lambda v: (d[v], int(v)))
        path, x = [], t
        while x not in lit:
            path.append(x); x = parent[x]
        for v in reversed(path):
            adds.append(v); lit.add(v)
        todo.remove(t)
    d, _ = walk()
    adds += sorted(left - set(adds), key=lambda v: (d[v], int(v)))
    return adds


def tree_label(root, root_names):
    """这棵树叫什么。用户数据里给了显示名就用它；没给就把「X起点」叫成「X树」。"""
    return root_names.get('display', {}).get(root) or (root_names['names'][root].replace('起点', '') + '树')


def add_trees(rows, roots, root_names):
    """给「复用」的每一阶段补上按树拆开的结果（trees），并把 add_order 换成「一棵点完再点下一棵、树内目标优先」的先后。
    点法集合不变，只改先后与记法。树的次序＝最终点数多的在前。"""
    split = [split_by_root([tuple(e) for e in r['tree']], roots) for r in rows]
    size = {root: points_of(es, roots) for root, es in split[-1].items()}
    order = sorted(split[-1], key=lambda r: (-size[r], int(r)))
    prev = {}
    for r, sp in zip(rows, split):
        parts = []
        for root in order:
            if root not in sp:
                continue
            adds = order_tree(sp[root], root, prev.get(root, []), r['targets'])
            prev[root] = sp[root]
            parts.append({'root': root, 'name': tree_label(root, root_names), 'points': points_of(sp[root], roots),
                          'add': adds, 'targets': len(set(r['targets']) & set(adds))})
        r['trees'] = parts
        r['add_order'] = [v for p in parts for v in p['add']]


def points_of(edges, roots):
    """一棵树到某一阶段累计点过的点数。起点本身不可点，不算。"""
    return len({v for e in edges for v in e} - set(roots))


def main():
    nodes, edges, roots, stages = load_inputs()
    src = signature(edges, stages)
    plan = {'kind': 'atlas-plan', 'algorithm': '整数规划精确解（compute/plan_atlas.py；复用＝一路不洗点的全局最优，逐阶段／自由＝分阶段）',
            'source_hash': src, 'inputs': {'edges': len(edges), 'nodes': len(nodes), 'stages': len(stages)},
            'respec_cost_note': '只报要退几个点；退一点的金币随等级变，没有官方费率表',
            'modes': {}}
    out = ROOT / 'computed' / 'atlas' / 'plan.json'
    root_names = read(ROOT / 'user' / 'atlas-roots.json')
    if '--reorder' in sys.argv:
        # 只重排先后、不重新求解：路线不变时改排序规则用这个，几秒出结果。连线或阶段清单变过会拦下，要去掉这个参数重算
        old = read(out)
        if old['source_hash'] != src:
            sys.exit('连线或阶段清单变过，存档过期：去掉 --reorder 重新求解')
        add_trees(old['modes']['复用']['stages'], roots, root_names)
        out.write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'已按树重排先后并写出 {out}（没有重新求解）')
        return
    cum, cums = [], []
    for s in stages:
        cum = sorted(set(cum) | set(s['ids'])); cums.append(cum)
    plan['algorithm'] = ('阶段优先全局最优：逐级枚举打平的方案（compute/steiner_exact.py 的 solve_enum）；自由＝分阶段精确解'
                         if '--quick' not in sys.argv else '分阶段整数规划精确解（逐阶段求，--quick）')
    for mode in ('复用', '自由'):
        prev, rows = [], []
        if mode == '复用' and '--quick' not in sys.argv:
            # 全局最优（阶段先后是硬优先级）：逐级枚举打平的方案。实测约 21 分钟；加 --quick 改用逐阶段求（几秒，最终会多 2 点）
            t0 = time.time()
            pts, trees, sizes = steiner_exact.solve_enum(nodes, edges, roots, cums, log=print)
            print(f'[复用] 全局最优 {pts} 点；各级打平的方案 {sizes} 棵；用时 {time.time() - t0:.0f} 秒')
        for i, s in enumerate(stages):
            if mode == '复用' and '--quick' not in sys.argv:
                points, tree, secs = pts[i], [tuple(e) for e in trees[i]], 0.0
            else:
                kw = {'forced': prev} if mode == '复用' else {'prefer': prev}
                points, tree, secs = steiner_exact.solve(nodes, edges, roots, cums[i], **kw)
            adds, removes = order_stage(prev, tree, roots)
            rows.append({'stage': s['name'], 'color': s['color'], 'targets': s['ids'], 'points': points,
                         'tree': [list(e) for e in tree], 'add_order': adds, 'remove_order': removes,
                         'seconds': round(secs, 2)})
            print(f"[{mode}] {s['name'][:12]:<12} 累计 {points} 点；这一阶段 加 {len(adds)} 点、退 {len(removes)} 点；用时 {secs:.1f} 秒")
            prev = tree
        plan['modes'][mode] = {'stages': rows, 'final_points': rows[-1]['points'],
                               'total_respec': sum(len(r['remove_order']) for r in rows)}
    add_trees(plan['modes']['复用']['stages'], roots, root_names)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f"已写出 {out}")


if __name__ == '__main__':
    main()
