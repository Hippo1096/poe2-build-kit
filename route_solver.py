# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
"""宪法：只处理连通与代价；必选点不可丢，未证明的解不得称为全图最优，失败须说明原因。
结构：main 读图 → solve 构造候选与流量模型 → 求解后验连通、排顺序 → 输出 JSON。
功能预设：优先 CP-SAT，否则 HiGHS；默认 60 秒、不列备选。阶段和职业由调用方处理。
修改边界：改变裁图或计价先用共享支路与等价通路反例核验；不读写设计稿，不判断实战收益。

route 命令的求解器：带点权的斯坦纳树（整数规划），求「把职业起点和全部目标连起来」总代价最小的点集。
bd_design.js 在需要时调用它（把图数据、目标、代价表写成一个 JSON 文件交给它，拿回点集与先后）。模型照 2026-12-14 的对照研究
（项目 120802 的 002过程/121402-选路三算法对照表.md），定义出处＝资料库《POE2-通用-天赋树点法顺序规划方法论》第七节。

模型：选点变量 x（终点固定选上，其余 0/1）；每条无向边两个方向各有流量，只能流经被选中的点；
      起点发出 K 份（K＝目标数），每个目标收 1 份；目标函数＝被选中的点的代价之和。
      化成单商品流量（无向图求最小总代价时与「每个目标一份流量」等价）。
小图整图求解；大图多终点只搜索两两最短路的候选子图。共享中转点可能被裁掉，子图证明不等于全图证明。
      仅在没有裁点或单目标最短路时给出全图最优证明。
求解器：装了 OR-Tools 就用 CP-SAT（1214 实测：换新代价表后 HiGHS 报内部错误、SCIP 与自写建模都更慢，CP-SAT 找好解最快，
        但常常证不到最优）；没装用 scipy.optimize.milp（scipy 自带 HiGHS）。环境变量 POE2_TREES_ENGINE=cpsat／highs 可指定。
精确的含义：只有求解器自己证明了「没有更好的解」（optimal=True）才算最优。CP-SAT 证不到时把找到的最好解也交出去
        （ok=True、optimal=False，带下界），调用方如实标「未证明最优」；HiGHS 证不到一律 ok=False，调用方退回贪心。
一题多解（--alts N）：解出之后，把总代价钉在「最低值×(1＋tol) 以内」，逐个排除已找到的解，另外列出最多 N 个点集。
先后不在模型的目标里，这里给出两种不看价值的排法：照目标表的先后（design）、就近先通（near）；另把点集本身（set）交给调用方，
第三种「按权重就近」（现行默认）在 bd_design.js 里排（algorithms/order-by-weight.js，价值分要节点词条，脚本这边没有）。

用法：python route_solver.py <输入 JSON> [--limit 秒] [--alts N] [--tol 比例]      输出一行 JSON
输入：{"root": 起点, "goals": [目标，按设计稿先后], "nodes": {节点号: {"c": 代价}}, "arcs": [[a, b], …],
      "fixed": [必选保留点，可省], "w": {节点号: 权重，可省}}     —— w＝逐点权重（2026-12-27 加）：
      给了且第一阶段证明最优时，在等代价解里按「权重总和最高、序号和兜底」选唯一解（两阶段字典序，
      用户裁定「代价相同的多种结果按逐点权重总和取最高」）；没证明最优时不做第二阶段，如实保持多解现状。
      fixed＝上一档已点的目标（route.keepFrom，2026-12-15 加）：
      与终点一样固定选上，但代价记 0（已点过的点再经过不花钱，也不计入这次的代价合计）。
"""
import heapq
import json
import os
import sys
import time

ENGINE = "auto"          # auto＝有 CP-SAT 就用，没有就用 HiGHS；也可用环境变量 POE2_TREES_ENGINE=cpsat／highs 指定
SCALE = 10000            # CP-SAT 只认整数：代价乘这个数取整


def pick_engine():
    e = (os.environ.get("POE2_TREES_ENGINE") or ENGINE).lower()
    if e == "highs":
        return "highs"
    try:
        import ortools  # noqa: F401
        return "cpsat"
    except Exception:
        return "highs"


def solve_cpsat(rows, lo, hi, c, n0, N, K, limit, alts, tol, w=None):
    """w＝可选的逐点权重（长度 n0，与 free 下标对齐；None＝不做并列选解）。"""
    """同一个模型交给 CP-SAT：选点变量 0/1、流量取 0～K 的整数（约束系数本来就是整数）。
    返回 (结果, [备选解的取值向量], 版本号)。结果与 scipy 的返回同形：status 0＝证明最优，1＝有解没证明，4＝没解"""
    import types
    import numpy as np
    import ortools
    from ortools.sat.python import cp_model
    A = rows.tocsr()
    m = cp_model.CpModel()
    vs = [m.NewBoolVar("x%d" % i) if i < n0 else m.NewIntVar(0, K, "f%d" % i) for i in range(N)]
    BIG = 10 ** 9
    for i in range(A.shape[0]):
        s, e = A.indptr[i], A.indptr[i + 1]
        m.AddLinearConstraint(sum(int(round(float(w))) * vs[j] for j, w in zip(A.indices[s:e], A.data[s:e])),
                              int(round(float(lo[i]))) if lo[i] > -BIG else -BIG, int(round(float(hi[i]))) if hi[i] < BIG else BIG)
    obj = [int(round(w * SCALE)) for w in c]
    m.Minimize(sum(obj[i] * vs[i] for i in range(n0)))
    solver = cp_model.CpSolver()
    solver.parameters.log_search_progress = False
    solver.parameters.num_search_workers = 8
    t0 = time.time()
    solver.parameters.max_time_in_seconds = float(limit)
    st = solver.Solve(m)
    res = types.SimpleNamespace(message=solver.StatusName(st))
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        res.status, res.mip_gap, res.x, res.fun, res.mip_dual_bound = 4, None, None, None, None
        res.message = "%s（没有可行解，或没来得及找到）" % solver.StatusName(st)
        return res, [], ortools.__version__
    best = solver.ObjectiveValue()
    res.x = np.array([solver.Value(v) for v in vs])
    res.fun = best / SCALE
    res.mip_dual_bound = float(solver.BestObjectiveBound()) / SCALE
    if st == cp_model.OPTIMAL:
        res.status, res.mip_gap = 0, 0.0
    else:
        res.status, res.mip_gap = 1, 1.0
    # 并列选解（1227 用户裁定「代价相同的多种结果按逐点权重总和取最高」的两阶段字典序收口）：
    # 第一阶段证明最优后，把总代价钉在 z*，第二阶段在等代价解里最大化「权重总和×大权重 − 序号和」——
    # 权重总和定高低、序号和兜底并列，使最优解唯一；解唯一则无论并行搜索走哪条路径，返回的都是同一个。
    # 仅第一阶段证明最优（OPTIMAL）才做第二阶段；没证明时 best 可能随运行漂移，做第二阶段也保不了复现，如实保持原状。
    if w is not None and st == cp_model.OPTIMAL and alts == 0:
        BIGW = n0 * (n0 + 1) // 2 + 1          # 权重差 1 的影响必须盖过序号和的最大可能差
        m.Add(sum(obj[i] * vs[i] for i in range(n0)) <= int(round(best)))
        m.ClearObjective()
        m.Maximize(sum((int(round(w[i] * SCALE)) * BIGW - (i + 1)) * vs[i] for i in range(n0)))
        solver.parameters.max_time_in_seconds = max(1.0, float(limit) - (time.time() - t0))
        st2 = solver.Solve(m)
        if st2 in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            res.x = np.array([solver.Value(v) for v in vs])
    alts_out = []
    if alts > 0:                                   # 一题多解：代价钉在最低值×(1＋tol) 以内，逐个排除已找到的解
        m.Add(sum(obj[i] * vs[i] for i in range(n0)) <= int(round(best * (1 + tol))))
        m.ClearObjective()
        cur = res.x
        while len(alts_out) < alts and time.time() - t0 < 2 * float(limit):
            solver.parameters.max_time_in_seconds = max(1.0, 2 * float(limit) - (time.time() - t0))
            m.AddBoolOr([vs[i].Not() if cur[i] > 0.5 else vs[i] for i in range(n0)])
            st2 = solver.Solve(m)
            if st2 not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                break
            cur = np.array([solver.Value(v) for v in vs])
            alts_out.append(cur.copy())
    return res, alts_out, ortools.__version__


def solve(G, limit, alts=0, tol=0.01, w=None):
    import numpy as np
    import scipy
    from scipy.optimize import Bounds, LinearConstraint, milp

    root, goals, nodes = G["root"], G["goals"], G["nodes"]
    goals = list(dict.fromkeys(str(v) for v in goals if str(v) != root))
    fixed = list(dict.fromkeys(str(v) for v in (G.get('fixed') or []) if str(v) != root))
    unknown = [v for v in fixed if v not in nodes and v != root]
    if unknown:
        return {"ok": False, "reason": "保留点不在主树里：%s" % "、".join(unknown)}
    extra = [v for v in fixed if v not in goals]              # 保留点里不在本次目标里的：照样是终点（已点上的点不能丢）
    cost = {v: float(n["c"]) for v, n in nodes.items()}
    for v in fixed:
        cost[v] = 0.0
    adj = {}
    for a, b in G["arcs"]:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    T = [root] + goals + extra

    def dijkstra(s):
        d = {s: 0.0}
        h = [(0.0, s)]
        while h:
            c, u = heapq.heappop(h)
            if d[u] < c:
                continue
            for v in adj.get(u, ()):
                nc = c + cost[v]
                if v not in d or nc < d[v] - 1e-12:
                    d[v] = nc
                    heapq.heappush(h, (nc, v))
        return d

    t_all = time.time()
    dist = {t: dijkstra(t) for t in T}
    if any(g not in dist[root] for g in goals):
        return {"ok": False, "reason": "有目标从职业起点走不到"}
    lost = [v for v in fixed if v not in dist[root]]
    if lost:
        return {"ok": False, "reason": "保留点从职业起点走不到：%s" % "、".join(lost)}
    keep = set(T)
    for i in range(len(T)):
        for j in range(i + 1, len(T)):
            dij = dist[T[i]][T[j]]
            for v, civ in dist[T[i]].items():
                if v in dist[T[j]] and civ + dist[T[j]][v] <= dij + cost[v] + 1e-9:
                    keep.add(v)
    # 小图不裁；三终点的最优树可在一个分叉点拆成三条最短路。
    # 枚举分叉点补回共享路径，代价包含终点时扣掉重复收的两次分叉点代价。
    if len(dist[root]) <= 128:
        keep = set(dist[root])
    elif len(T) == 3:
        joint = min(sorted(dist[root]), key=lambda v: sum(dist[t][v] for t in T) - 2 * cost[v])
        back = dijkstra(joint)
        for t in T:
            # 距离计入终点、不计起点；反向搜索需扣掉重复的 v，补上分叉点。
            keep.update(v for v, d in dist[t].items() if d + back[v] - cost[v] + cost[joint] <= dist[t][joint] + 1e-9)
    complete = len(keep) == len(dist[root]) or len(T) <= 3
    sub = sorted(keep)
    idx = {v: k for k, v in enumerate(sub)}
    sub_adj = {v: [u for u in adj.get(v, ()) if u in idx] for v in sub}
    edges = [(u, v) for u in sub for v in sub_adj[u] if u < v]
    K = len(goals) + len(extra)          # 每份流量收一个终点；保留点也是终点，也要收一份
    term = set(T)
    free = [v for v in sub if v not in term]
    xcol = {v: k for k, v in enumerate(free)}
    n0 = len(free)
    fcol = {}
    for e, (u, v) in enumerate(edges):
        fcol[(u, v)] = n0 + 2 * e
        fcol[(v, u)] = n0 + 2 * e + 1
    N = n0 + 2 * len(edges)
    c = np.zeros(N)
    for v in free:
        c[xcol[v]] = cost[v]
    nrow = len(sub) + 4 * len(edges)
    rows = np.zeros((nrow, N))
    lo = np.zeros(nrow)
    hi = np.zeros(nrow)
    for v in sub:
        r = idx[v]
        hi[r] = lo[r] = K if v == root else (-1 if v in term else 0)
        for (a, b), col in fcol.items():
            if a == v:
                rows[r, col] += 1
            if b == v:
                rows[r, col] -= 1
    r = len(sub)
    for (u, v) in edges:
        for s, t in ((u, v), (v, u)):
            # 每个方向两条不等式：流量 ≤ K×出发点的选中、流量 ≤ K×到达点的选中。端点是终点（固定选中）时不用建这条
            for end in (s, t):
                if end in term:
                    continue
                rows[r, fcol[(s, t)]] = 1
                rows[r, xcol[end]] = -K
                lo[r] = -np.inf
                hi[r] = 0
                r += 1
    rows, lo, hi = rows[:r], lo[:r], hi[:r]
    from scipy.sparse import csr_matrix
    rows = csr_matrix(rows)
    wmap = G.get("w") or {}                    # 逐点权重（1227 并列选解用；缺省＝不选解，保持旧行为）
    w = [float(wmap.get(v, 0.0)) for v in free] if wmap else None
    engine = pick_engine()
    alternatives, eng_info = [], {}
    t_model = time.time()
    if engine == "cpsat":
        res, alternatives, ver = solve_cpsat(rows, lo, hi, c, n0, N, K, limit, alts, tol, w=w)
        solver_name = "OR-Tools CP-SAT %s" % ver
    else:
        res = milp(c, constraints=LinearConstraint(rows, lo, hi), integrality=np.concatenate([np.ones(n0), np.zeros(2 * len(edges))]),
                   bounds=Bounds(np.zeros(N), np.concatenate([np.ones(n0), np.full(2 * len(edges), K)])),
                   options={"time_limit": float(limit), "mip_rel_gap": 0, "disp": False})
        solver_name = "scipy %s milp (HiGHS)" % scipy.__version__
    model_s = time.time() - t_model
    proven = res.x is not None and res.status == 0 and float(getattr(res, "mip_gap", 1) or 0) <= 1e-9
    info = {"solver": solver_name, "engine": engine, "status": int(res.status), "message": str(res.message), "seconds": round(model_s, 2), **eng_info,
            "scope": {"full_nodes": len(nodes), "full_arcs": len(G["arcs"]), "sub_nodes": len(sub), "sub_arcs": len(edges), "integer_vars": n0}}
    if res.x is None or (not proven and engine != "cpsat"):
        if res.x is None or res.status == 1:
            return {"ok": False, "reason": "超过时限（%g 秒），求解器没证明最优" % float(limit), **info}
        if res.status != 0:
            return {"ok": False, "reason": "求解器没给出最优解：%s" % res.message, **info}
        return {"ok": False, "reason": "求解器没有把差距收到 0，不算证明的最优", **info}
    x = res.x
    chosen = set(T) | {v for v in free if x[xcol[v]] > 0.5}

    def connected(S):
        seen = {root}
        q = [root]
        while q:
            u = q.pop(0)
            for v in sub_adj[u]:
                if v in S and v not in seen:
                    seen.add(v)
                    q.append(v)
        return seen == S

    # 解后自检：满足全部约束；选中的点全连着起点
    val = rows @ x
    if any(val[k] < lo[k] - 1e-6 or val[k] > hi[k] + 1e-6 for k in range(len(lo))):
        return {"ok": False, "reason": "解出来的点集不满足模型约束", **info}
    if not connected(chosen):
        return {"ok": False, "reason": "解出来的点集没有全连着职业起点", **info}
    key = lambda v: int(v) if v.isdigit() else v
    alts_out = []
    for a in alternatives:                        # 一题多解的每一个都过同样的连通自检
        S = set(T) | {v for v in free if a[xcol[v]] > 0.5}
        if connected(S):
            alts_out.append({"points": len(S) - 1, "cost": round(sum(cost[v] for v in S if v != root), 6), "set": sorted(S - {root}, key=key)})

    def order_by(pick, order_goals=None):
        """先后：pick(left, prev)＝这一轮先打通哪个目标；路上顺路点掉。
        order_goals＝参与排先后的终点清单，默认 design goals；保留点排最前（上一档先点的次序），
        不然只挂在侧枝上的保留点不在任何目标的通路上，会被漏出点击序、写回丢点。"""
        if order_goals is None:
            order_goals = goals
        lit, order, at = {root}, [], {}
        while True:
            prev = {root: None}
            q = [root]
            while q:
                u = q.pop(0)
                for v in sub_adj[u]:
                    if v in chosen and v not in prev:
                        prev[v] = u
                        q.append(v)
            left = [g for g in order_goals if g not in lit]
            if not left:
                break
            path = []
            x_ = pick(left, prev, lit)
            while x_ not in lit:
                path.append(x_)
                x_ = prev[x_]
            for y in path[::-1]:
                lit.add(y)
                at[y] = len(order) + 1
                order.append(y)
        return order, at

    def depth(g, prev, lit):
        k = 0
        while prev[g] is not None and prev[g] not in lit:
            g = prev[g]
            k += 1
        return k

    goals_order = extra + goals                                                 # 排先后用的清单：保留点在前，目标照设计稿
    design, _ = order_by(lambda left, prev, lit: left[0], goals_order)          # 照目标表的先后
    near, _ = order_by(lambda left, prev, lit: min(left, key=lambda g: (depth(g, prev, lit), goals_order.index(g))), goals_order)   # 就近先通：离已点最近的目标
    bound = getattr(res, "mip_dual_bound", None)
    # 优化变量只包含自由点；对外的下界和总价都要补上终点常数。裁图时下界不适用于全图。
    terminal_cost = sum(cost[v] for v in term if v != root)
    exact_scale = engine != 'cpsat' or all(abs(cost[v] * SCALE - round(cost[v] * SCALE)) < 1e-8 for v in free)
    certified = complete and exact_scale and proven
    return {"ok": True, **info, "optimal": bool(certified), "gap": (0.0 if certified else None),
            "restricted": not complete, "model_optimal": bool(proven),
            "dual_bound": (float(bound) + terminal_cost if complete and exact_scale and bound is not None else None),
            "kept": len(fixed),
            "alternatives": alts_out, "alts_limit": int(alts), "alts_tol": float(tol),
            "points": len(design), "cost": round(sum(cost[x_] for x_ in design), 6),
            "set": sorted(chosen - {root}, key=key),   # 点集本身（不含起点）
            "order_design": design, "order_near": near, "all_seconds": round(time.time() - t_all, 2)}


def main():
    args = sys.argv[1:]
    limit, alts, tol = 60.0, 0, 0.01
    for flag, cast in (("--limit", float), ("--alts", int), ("--tol", float)):
        if flag in args:
            i = args.index(flag)
            if flag == "--limit":
                limit = cast(args[i + 1])
            elif flag == "--alts":
                alts = cast(args[i + 1])
            else:
                tol = cast(args[i + 1])
            del args[i:i + 2]
    G = json.loads(open(args[0], encoding="utf-8").read())
    out = solve(G, limit, alts, tol)
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:                      # 求解库不在、读不了输入、求解器抛错……都如实报给调用方，由它退回贪心
        print(json.dumps({"ok": False, "reason": "%s: %s" % (type(e).__name__, e)}, ensure_ascii=False))
