# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
"""整数规划精确求「把一组目标连到起点，最少点几个点」（图上的斯坦纳树）。
出处：本项目 120802 第 0 步实测；求解器用本机已有的 scipy（HiGHS）。
模型：每个目标一份流量，从本区起点流向它，流量只能走被选中的边；选中的边最少。
      约束用稀疏矩阵存——实测稠密矩阵一次要几十秒到几分钟且占内存，稀疏后不到 1 秒。
solve(节点列表, 边列表[(a,b),...], 起点集合, 目标列表, 必须保留的边=()) →
      (最少点数, 选中的边排序列表[(a,b),...], 用时秒)
必须保留的边：已经点好、不想洗掉的通路，用来算「一路不洗点」的下一阶段。
prefer（上一阶段的通路）：最省点有并列时，挑与它重合最多的一棵，让要退的点最少。
没有 scipy 的机器抛 ImportError，由调用方决定退路。
solve_nested(节点列表, 边列表, 起点集合, 各阶段累计目标列表[[...],[...],...]) →
      ({阶段序号: (点数, 截至该级累计用时秒)}, 各阶段选中的边[[(a,b),...],...], 总用时秒)
      一路不洗点的全局最优：各阶段通路一层套一层（前一阶段的边后一阶段必须保留）。
      默认口径＝阶段先后是硬优先级（第一阶段最早到手，其次第二阶段……最后才是最终点数）；
      final_first=True 改成最终点数优先，只是对照。
"""
import collections
import os
import threading
import time
import warnings


def _proven(res):
    """「精确解」的含义靠这一行保证：只有求解器自己证明了「没有更好的解」（status=0）才算数。
    撞到时间上限时它也会交出一个可行解（status=1），那只是「找到的最好」，不是最优——不能当精确解存档。"""
    if res.x is None:
        raise RuntimeError(f'整数规划无解或超时：{res.status} {res.message}')
    if res.status != 0 or (getattr(res, 'mip_gap', None) is not None and res.mip_gap > 1e-9):
        raise RuntimeError(f'求解器没能证明这是最优解（status={res.status}，差距={getattr(res, "mip_gap", None)}）：{res.message}')


def solve(nodes, edges, roots, terms, forced=(), prefer=()):
    import numpy as np
    from scipy.optimize import milp, LinearConstraint, Bounds
    from scipy.sparse import coo_matrix

    roots = set(roots)
    gadj = collections.defaultdict(set)
    for a, b in edges:
        gadj[a].add(b); gadj[b].add(a)
    comp = {}
    for s in nodes:
        if s in comp:
            continue
        comp[s] = s; q = collections.deque([s])
        while q:
            x = q.popleft()
            for y in gadj[x]:
                if y not in comp:
                    comp[y] = s; q.append(y)
    arcs = list(edges) + [(b, a) for a, b in edges]
    m = len(arcs)
    out_of, in_to = collections.defaultdict(list), collections.defaultdict(list)
    for j, (a, b) in enumerate(arcs):
        out_of[a].append(j); in_to[b].append(j)
    nvar = m * (1 + len(terms))
    R, C, V, lo, hi = [], [], [], [], []
    nr = 0

    def add(ds, l, h):
        nonlocal nr
        for col, val in ds.items():
            R.append(nr); C.append(col); V.append(val)
        lo.append(l); hi.append(h); nr += 1

    terms = sorted(set(terms))
    for k, t in enumerate(terms):
        off = m * (1 + k)
        r = next(r for r in roots if comp[r] == comp[t])
        add({off + j: -1.0 for j in out_of[r]} | {off + j: 1.0 for j in in_to[r]}, -1.0, -1.0)   # 起点净流出 1
        add({off + j: -1.0 for j in out_of[t]} | {off + j: 1.0 for j in in_to[t]}, 1.0, 1.0)     # 目标净流入 1
        for v in nodes:                                                                             # 其余节点流量守恒
            if v in (r, t):
                continue
            add({off + j: 1.0 for j in in_to[v]} | {off + j: -1.0 for j in out_of[v]}, 0.0, 0.0)
        for j in range(m):                                                                          # 流量 ≤ 选边
            add({off + j: 1.0, j: -1.0}, -np.inf, 0.0)
    M = coo_matrix((V, (R, C)), shape=(nr, nvar)).tocsr()
    keep = {tuple(sorted(e)) for e in forced}
    lb = [1.0 if tuple(sorted(arcs[j])) in keep else 0.0 for j in range(m)] + [0.0] * (nvar - m)
    t0 = time.time()

    def run(c):
        options = {"time_limit": 900.0, "disp": False}
        if _highs_single_thread():
            options["threads"] = 1
        res = milp(c, constraints=LinearConstraint(M, np.array(lo), np.array(hi)),
                   integrality=np.concatenate([np.ones(m), np.zeros(nvar - m)]),
                   bounds=Bounds(np.array(lb), np.ones(nvar)),
                   options=options)
        _proven(res)
        # 选中的无向边：同一条边有正反两个变量，按无向边去重。被强制保留的边即使没流量也算选中
        picked = {tuple(sorted(arcs[j])) for j in range(m) if res.x[j] > 0.5}
        return len(picked), sorted(picked)

    fun, tree = run(np.concatenate([np.ones(m), np.zeros(nvar - m)]))
    if prefer:      # 最省点有并列时，挑与「上一阶段的通路」重合最多的一棵，让要退的点最少
        like = {tuple(sorted(e)) for e in prefer}
        big = 10000                                  # 点数乘大数，保证先比点数再比重合数
        c = np.concatenate([np.array([big - (1.0 if tuple(sorted(arcs[j])) in like else 0.0) for j in range(m)]),
                            np.zeros(nvar - m)])
        fun2, tree = run(c)
    return round(fun), tree, time.time() - t0


def _fits(args):
    """这条边被强制选上时，最省还能不能不超过上限。放在模块顶层：Windows 开子进程要能序列化任务。"""
    nodes, edges, roots, terms, cap, e = args
    return solve(nodes, edges, roots, terms, forced=[e])[0] <= cap


_THREADS_OK = None                     # 本机 scipy 能否把 threads 选项转给 HiGHS：None＝还没查
_PROBE_LOCK = threading.Lock()


def _highs_single_thread():
    """本进程里每一次求解都让 HiGHS 只用一个线程。返回本机 scipy 做不做得到（做不到就保持默认，见 _reduce）。
    为什么全进程统一（2026-12-10 实测）：HiGHS 1.12 的线程调度器全进程共用一个——
      多个求解各用默认线程数同时跑，会卡死（迷你图上 5 趟全卡，69 个线程只用 1 个核）；
      前面用默认值、后面才设 threads=1，之后的求解会全部报「global scheduler has already been initialized」。
    从第一次求解起就统一成 1，两种坏法都没再出现；单次求解用时与默认相当。"""
    global _THREADS_OK
    if _THREADS_OK is None:
        with _PROBE_LOCK:
            if _THREADS_OK is None:
                import numpy as np
                from scipy.optimize import Bounds, milp
                with warnings.catch_warnings(record=True) as caught:
                    warnings.simplefilter('always')
                    milp(np.array([1.0]), integrality=np.array([1]), bounds=Bounds(np.array([0.0]), np.array([1.0])),
                         options={'threads': 1})
                _THREADS_OK = any('passed to HiGHS verbatim' in str(w.message) for w in caught)
                if _THREADS_OK:        # 之后每次求解都会有一句同样的警告，是有意传的，不再打印
                    warnings.filterwarnings('ignore', message='Unrecognized options detected.*passed to HiGHS',
                                            category=RuntimeWarning)
    return _THREADS_OK


def _batch_workers():
    """缩图并发的工人数＝物理核数（没有 psutil 就按逻辑核数的一半估）。"""
    try:
        import psutil
        n = psutil.cpu_count(logical=False)
    except ImportError:
        n = None
    if not n:
        n = (os.cpu_count() or 2) // 2
    return max(1, n)


def _reduce(nodes, edges, roots, terms, cap, workers=None):
    """缩图：把每条边强制选上再求一次，超过上限的边不可能出现在任何一个不超过上限的树里。
    只留这样的边，以及它们连着的点。每条边一个独立小求解，只取点数，所以并发不改变留下哪些边。
    线程池并发（2026-12-10 晚，用户令）：工人数＝物理核数；每次求解都是单线程（见 _highs_single_thread）。
    实测 586 条边：串行约 4 分钟 → 并发约 1 分半。本机 scipy 转不了 threads 选项时自动退回串行。
    别用进程池：Windows 下入口脚本没有 __main__ 保护时必卡（子进程重跑入口再创池），而且每个进程都要重读数据。
    白天记的「求解器不是线程安全的、一并发就死锁」是没验证就下的结论，真相是上面两条线程调度器的坑。
    排查记录与判别流程见技能 highs-parallel-solves。
    workers=1 改回串行（结果与并发逐条相同，可作对照）。"""
    if workers is None:
        workers = _batch_workers() if _highs_single_thread() else 1
    tasks = [(nodes, edges, roots, terms, cap, list(e)) for e in edges]
    if workers <= 1:
        flags = [_fits(t) for t in tasks]
    else:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(workers) as ex:
            flags = list(ex.map(_fits, tasks))
    keep = [tuple(sorted(e)) for e, ok in zip(edges, flags) if ok]
    return keep, sorted({v for e in keep for v in e})


def _greedy(nodes, edges, roots, stage_terms):
    """逐阶段求：每个阶段只顾眼前最省，下一阶段必须保留上一阶段的整棵树。返回各阶段点数。"""
    prev, out = [], []
    for cum in stage_terms:
        _, prev, _ = solve(nodes, edges, roots, cum, forced=prev)
        out.append(len(prev))
    return out


def enumerate_trees(nodes, edges, roots, terms, cap, forced=(), banned=(), progress=None):
    """列出所有「点数不超过 cap」的树，每棵都要含 forced 的边、不用 banned 的边。返回 {边的冻结集合: 点数}。
    做法：求出一棵树，挑树里一条还没定的边分两岔——这条边必有／这条边必无，各自再求。
    树里没有未定的边时它就是唯一解，记下。每棵符合条件的树正好落到一个分岔的末梢，不会漏也不会重。
    progress(已列出的棵数, 求解次数)：每求解一次回调一次，用来打进度和限时。返回 False 表示到此为止（结果不完整）。"""
    def connected(es):
        adj = collections.defaultdict(set)
        for a, b in es:
            adj[a].add(b); adj[b].add(a)
        rs = set(roots)
        for t in terms:
            q, seen = [t], {t}
            while q:
                x = q.pop()
                if x in rs:
                    break
                for y in adj[x]:
                    if y not in seen:
                        seen.add(y); q.append(y)
            else:
                return False
        return True

    out, calls, stop = {}, [0], [False]

    def rec(F, B):
        if stop[0]:
            return
        es = [e for e in edges if e not in B]
        if not connected(es):
            return
        n, tree, _ = solve(nodes, es, roots, terms, forced=list(F))
        calls[0] += 1
        if progress and progress(len(out), calls[0]) is False:
            stop[0] = True
            return
        if n > cap:
            return
        free = [e for e in tree if e not in F]
        if not free:
            out[frozenset(tree)] = n
            return
        rec(F | {free[0]}, B)
        rec(F, B | {free[0]})

    rec(frozenset(tuple(sorted(e)) for e in forced), {tuple(sorted(e)) for e in banned})
    return out


def solve_enum(nodes, edges, roots, stage_terms, log=print, limit=None):
    """一路不洗点的全局最优，阶段先后是硬优先级。靠枚举「打平的方案」求，是精确解。
    第 k 阶段的最优解，必然是「某个第 k-1 阶段的最优方案，原样保留再往外接」里最省的一棵。所以逐级来做：
      ① 本级的点数＝上一级每棵候选各自原样保留再往外接的最省点数里取最小（每棵一次求解，精确）；
      ② 把本级并列最省的方案列全，作为下一级的候选；最后一级不用列。
    本级的点数不会低于「可洗点」那一版，也不会高于逐阶段求那一版，日志里两个数都打出来当对照。
    返回 (各阶段点数列表, 各阶段通路列表（一层套一层）, 各级候选棵数列表)；limit 秒内没做完抛 RuntimeError。"""
    K = len(stage_terms)
    caps = _greedy(nodes, edges, roots, stage_terms)              # 逐阶段求的点数：本级最优一定不超过它
    free = [solve(nodes, edges, roots, t)[0] for t in stage_terms]  # 可洗点那一版：本级最优一定不低于它
    pool, sizes = [(frozenset(), ())], []                          # 本级候选：[(方案, 从第一阶段到上一阶段的路线)]
    t0 = time.time()
    for k in range(K):
        ext = [(p, chain) + solve(nodes, edges, roots, stage_terms[k], forced=list(p))[:2] for p, chain in pool]
        best = min(n for _, _, n, _ in ext)
        sizes.append(sum(1 for _, _, n, _ in ext if n == best))
        log(f'第 {k + 1} 阶段：{best} 点（逐阶段求 {caps[k]} 点，可洗点下限 {free[k]} 点），候选 {len(pool)} 棵里 '
            f'{sizes[-1]} 棵达到这个点数；累计 {time.time() - t0:.0f} 秒')
        if limit and time.time() - t0 > limit:
            raise RuntimeError(f'枚举超过 {limit} 秒：第 {k + 1} 阶段有 {len(pool)} 棵候选，数量太多')
        if k == K - 1:
            p, chain, _, tree = next(e for e in ext if e[2] == best)
            trees = [[sorted(e) for e in t] for t in chain + (tree,)]
            break
        nxt = {}
        for p, chain, n, _ in ext:
            if n == best:
                for t in enumerate_trees(nodes, edges, roots, stage_terms[k], best, forced=p):
                    nxt.setdefault(t, chain + (t,))                 # 同一棵方案从哪条路线来都一样，记一条就够
        pool = list(nxt.items())
    for a, b in zip(trees, trees[1:]):                              # 核对：前一阶段的边后一阶段都在
        assert set(map(tuple, a)) <= set(map(tuple, b)), '枚举结果不是一层套一层'
    return [len(t) for t in trees], trees, sizes


def solve_nested(nodes, edges, roots, stage_terms, final_first=False):
    """一路不洗点的全局最优（各阶段通路一层套一层）。见文件头的说明。
    分级求，每一级都要求求解器证明完毕；后一级带着前一级已证明的最优值当上限，所以前一级的结论不会被牺牲。
    final_first=False（默认）——阶段先后是硬优先级：第一阶段越早到手越好，其次第二阶段……最后才轮到最终点数。
        依据：异界点不能洗，引路石续航断了后面都走不动；社区攻略的顺序也是续航→精华→各玩法
        （2026-12-10 用户定「第一阶段引路石续航最优先」）。它比逐阶段求只会更好：逐阶段求把上一阶段的
        「整棵树」锁死，这里只锁死「点数」，树还可以为后面让路。
    final_first=True——最终点数优先，靠前阶段其次。只是对照口径，页面不用。
    现状（2026-12-10，真实异界树 586 条边）：两种顺序在迷你图上都自测通过，在真实图上都还没做成——
      阶段优先：缩图后各级求解没在时限内出结果；最终优先：缩图前能出（65/74/93/96），与用户口径相反。
      页面因此暂用逐阶段求（每阶段在保留上一阶段通路的前提下最省）：保证第一阶段最早到手，
      但不保证后面的阶段在「前面点数不变」的前提下最省。"""
    import numpy as np
    from scipy.optimize import milp, LinearConstraint, Bounds
    from scipy.sparse import coo_matrix, vstack

    full_nodes, full_edges = list(nodes), [tuple(sorted(e)) for e in edges]
    gadj = collections.defaultdict(set)
    for a, b in full_edges:
        gadj[a].add(b); gadj[b].add(a)
    comp = {}
    for s in full_nodes:
        if s in comp:
            continue
        comp[s] = s; q = collections.deque([s])
        while q:
            x = q.popleft()
            for y in gadj[x]:
                if y not in comp:
                    comp[y] = s; q.append(y)
    roots = set(roots)
    K = len(stage_terms)
    order = [K - 1] + list(range(K - 1)) if final_first else list(range(K))
    graph = [full_nodes, full_edges]                 # 当前用的图；最终点数的上限一旦知道就换成缩小后的图

    def index():
        """给当前用的图编号：变量排布＝选边 x[层, 边] 在前，然后每个目标一份流量（每个有向边一个），只走它所在那一层的选边。"""
        nodes, edges = graph
        ne = len(edges)
        arcs = [(e, a, b) for e, (a, b) in enumerate(edges)] + [(e, b, a) for e, (a, b) in enumerate(edges)]
        out_of, in_to = collections.defaultdict(list), collections.defaultdict(list)
        for j, (_, a, b) in enumerate(arcs):
            out_of[a].append(j); in_to[b].append(j)
        return nodes, edges, ne, arcs, out_of, in_to

    def model(layers):
        """只建用得到的那几层：某一层「最少是多少」只受它前面的层和最终那一层约束，中间的层建进去只会让求解变慢。"""
        nodes, edges, ne, arcs, out_of, in_to = index()
        pos = {k: i for i, k in enumerate(layers)}
        terms = [(k, t) for k in layers for t in sorted(set(stage_terms[k]))]
        m, nx, nf = len(arcs), len(layers) * ne, len(terms) * len(arcs)
        R, C, V, lo, hi = [], [], [], [], []
        nr = 0

        def add(ds, l, h):
            nonlocal nr
            for col, val in ds.items():
                R.append(nr); C.append(col); V.append(val)
            lo.append(l); hi.append(h); nr += 1

        for i, (k, t) in enumerate(terms):
            off = nx + m * i
            r = next(r for r in roots if comp[r] == comp[t])
            add({off + j: -1.0 for j in out_of[r]} | {off + j: 1.0 for j in in_to[r]}, -1.0, -1.0)   # 起点净流出 1
            add({off + j: -1.0 for j in out_of[t]} | {off + j: 1.0 for j in in_to[t]}, 1.0, 1.0)     # 目标净流入 1
            for v in nodes:                                                                             # 其余节点流量守恒
                if v in (r, t):
                    continue
                add({off + j: 1.0 for j in in_to[v]} | {off + j: -1.0 for j in out_of[v]}, 0.0, 0.0)
            for j, (e, _, _) in enumerate(arcs):                                                        # 流量 ≤ 本阶段的选边
                add({off + j: 1.0, pos[k] * ne + e: -1.0}, -np.inf, 0.0)
        for i in range(len(layers) - 1):                                                                # 套层：前一阶段选的边，后一阶段必须还在
            for e in range(ne):
                add({i * ne + e: 1.0, (i + 1) * ne + e: -1.0}, -np.inf, 0.0)
        return (coo_matrix((V, (R, C)), shape=(nr, nx + nf)).tocsr(), np.array(lo), np.array(hi),
                np.concatenate([np.ones(nx), np.zeros(nf)]), nx, nf, pos, ne)

    t0 = time.time()
    best, res, pos = {}, None, None
    if final_first:
        best[K - 1], _, _ = solve(full_nodes, full_edges, roots, stage_terms[-1])
        graph[1], graph[0] = _reduce(full_nodes, full_edges, roots, stage_terms[-1], best[K - 1])
    else:
        # 阶段优先：每一级都在缩小的图上求。第 j 阶段的树不会超过逐阶段求的第 j 阶段点数，
        # 所以「强制选上这条边后，连第 j 阶段的目标都超过那个点数」的边，不可能出现在第 j 阶段及以后的树里。
        # 求第 k 级时只留第 k 阶段及以后各级还可能用到的边。
        # 实测（2026-12-10，异界树 586 条边）：不缩图时第二级十几分钟找不到可行解
        caps = _greedy(full_nodes, full_edges, roots, stage_terms)
        cand = {j: set(_reduce(full_nodes, full_edges, roots, stage_terms[j], caps[j])[0]) for j in range(K)}
    for k in order:
        if not final_first:
            graph[1] = sorted(set().union(*(cand[j] for j in range(k, K))))
            graph[0] = sorted({v for e in graph[1] for v in e})
        layers = list(range(k + 1)) if (k == K - 1 or K - 1 not in best) else sorted(set(range(k + 1)) | {K - 1})
        M, lo, hi, integrality, nx, nf, pos, ne = model(layers)
        known = [j for j in best if j in pos]          # 已证明的最优值当上限
        if known:
            rows = [coo_matrix((np.ones(ne), (np.zeros(ne, dtype=int), np.arange(ne) + pos[j] * ne)), shape=(1, nx + nf)).tocsr() for j in known]
            M = vstack([M] + rows).tocsr()
            lo = np.concatenate([lo, np.full(len(rows), -np.inf)])
            hi = np.concatenate([hi, np.array([best[j] for j in known], dtype=float)])
        c = np.zeros(nx + nf)
        c[pos[k] * ne:(pos[k] + 1) * ne] = 1.0
        options = {"time_limit": 900.0, "disp": False}
        if _highs_single_thread():          # 与 solve() 统一：整个进程的求解都是单线程，不能混用
            options["threads"] = 1
        res = milp(c, constraints=LinearConstraint(M, lo, hi), integrality=integrality,
                   bounds=Bounds(np.zeros(nx + nf), np.ones(nx + nf)),
                   options=options)
        _proven(res)
        if k in best and round(res.fun) != best[k]:
            raise RuntimeError(f'第 {k + 1} 阶段这一级求出的 {round(res.fun)} 与此前证明的 {best[k]} 对不上')
        best[k] = int(round(res.fun))
    for k in range(K):                                 # 核对：最后一次解里每一层的点数都等于已证明的最优值
        got = sum(1 for e in range(ne) if res.x[pos[k] * ne + e] > 0.5)
        if got != best[k]:
            raise RuntimeError(f'第 {k + 1} 阶段的解与已证明的最优值对不上：{got} 对 {best[k]}')
    trees = [[graph[1][e] for e in range(ne) if res.x[pos[k] * ne + e] > 0.5] for k in range(K)]
    return {k: (best[k], round(time.time() - t0, 2)) for k in range(K)}, trees, time.time() - t0


if __name__ == '__main__':
    # 自测：两个迷你图
    def check(name, got, want):
        assert got == want, f'{name}：得到 {got}，应为 {want}'
        print(f'自测通过：{name}')
    check('一条链上两个目标', solve(['r', 'a', 'b'], [('r', 'a'), ('a', 'b')], ['r'], ['b'])[0], 2)
    check('两个目标共用一段路', solve(['r', 'a', 'x', 'y'], [('r', 'a'), ('a', 'x'), ('a', 'y')],
                                 ['r'], ['x', 'y'])[0], 3)
    v, tree, secs = solve(['r', 'a', 'b'], [('r', 'a'), ('a', 'b')], ['r'], ['b'], forced=[('a', 'b')])
    check('必须保留的边被保留', ('a', 'b') in tree, True)
    # 套层：目标 x 的最短路是 r-a-x（2 点），但它是条死胡同，去 t 还得补 2 点，逐阶段求共 4 点。
    # 绕一点走 r-b-b2-x（3 点）顺路到 t，共 4 点——两种求法打平；本例验证的是套层关系与两种优先顺序各自成立
    g_nodes = ['r', 'a', 'x', 'b', 'b2', 't']
    g_edges = [('r', 'a'), ('a', 'x'), ('r', 'b'), ('b', 'b2'), ('b2', 'x'), ('b2', 't')]
    check('逐阶段求（第二阶段必须保留第一阶段的边）', solve(g_nodes, g_edges, ['r'], ['x', 't'], forced=[('r', 'a'), ('a', 'x')])[0], 4)
    pts, layers, _ = solve_nested(g_nodes, g_edges, ['r'], [['x'], ['x', 't']])
    check('套层求：最终点数等于全部目标一起求', [pts[0][0], pts[1][0]], [2, 4])
    check('套层求：前一阶段的边后一阶段都在', set(layers[0]) <= set(layers[1]), True)
    pts, layers, _ = solve_nested(g_nodes, g_edges, ['r'], [['x'], ['x', 't']], final_first=False)
    check('套层求：先保前期时第一阶段取最短', [pts[0][0], pts[1][0]], [2, 4])
    check('套层求：三个阶段', [v[0] for _, v in sorted(solve_nested(g_nodes, g_edges, ['r'], [['x'], ['x', 't'], ['x', 't']])[0].items())], [2, 4, 4])
    # 逐阶段求会多点的图：第一阶段去 3 的最短路只有 2 点，但照它走，后面去 5 和 2 要补到 4 点；
    # 一开始就为后面让路，第一阶段同样 2 点，最终只要 3 点（程序穷举小图找到的例子，2026-12-10）
    h_nodes = [str(i) for i in range(6)]
    h_edges = [('2', '4'), ('0', '4'), ('4', '5'), ('2', '3'), ('0', '5'), ('3', '4'), ('0', '2'), ('1', '5'), ('3', '5'), ('1', '2')]
    h_first = solve(h_nodes, h_edges, ['0'], ['3'])[1]
    check('有差距的图：逐阶段求最终点数', solve(h_nodes, h_edges, ['0'], ['3', '5', '2'], forced=h_first)[0], 4)
    pts, layers, _ = solve_nested(h_nodes, h_edges, ['0'], [['3'], ['3', '5', '2']])
    check('有差距的图：套层求各阶段点数', [pts[0][0], pts[1][0]], [2, 3])
    check('有差距的图：最终点数等于全部目标一起求', pts[1][0], solve(h_nodes, h_edges, ['0'], ['3', '5', '2'])[0])
