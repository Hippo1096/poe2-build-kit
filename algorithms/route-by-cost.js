/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13 */
/*
 * 宪法：只连接可达目标；不跨禁用点，不隐藏不可达结果，不把贪心当作全局最优。
 * 结构：按序取目标 → 从已选区找最低代价通路 → 记录新增点、位置与费用。
 * 功能预设：目标顺序由调用方给定；相同代价按节点号出队。无文件读写。
 * 修改边界：阶段转换由 route-stage 负责，价值排序由 order-by-weight 负责。
 * 纯计算：按代价选路——给定「要哪些点、先要谁」和「每个点走过去要付多少」，算出一条步步相邻的点击序。
 * 出处＝资料库《POE2-通用-天赋树点法顺序规划方法论》（最简通路，逐个目标接入）；代价表本身由调用方给，这里不判断一个点对某个 BD 有没有用。
 *
 * 做法：目标按先后一个个接进来。每接一个，就从「已经连上的那一片」同时出发找最便宜的路
 *（已选过的点再经过不花钱，没选过的点按它的代价算），取到目标的最便宜的一条，把路上的点按顺序接上。
 * 等价于「带点权的最短路」（多源 Dijkstra）；先接的目标不会被后面的目标改道。
 *
 * start＝职业起点（不占点数）；adj＝邻接；goals＝目标，按先后；costOf(id)＝走这个点要付的代价（数字，0 以上）；
 * opts.blocked＝可省，不许经过的点（别的职业起点）；opts.keyOf＝可省，等代价时谁先出队的排序键（默认按节点号数值）。
 * 上一档已点的保留点（route.keepFrom，2026-12-15 加）由调用方处理：把保留点排进 goals 最前、costOf 对它们返回 0——
 * 算法本身不用知道谁「已点」，代价为零自然优先接上、再经过不花钱。
 * 返回 { order, at, cost, unreachable }：
 *   order＝点击序（不含起点）；at＝每个目标排在第几点（1 起；排在路上的目标记它实际被接上的那一步）；
 *   cost＝所有接进来的点的代价之和；unreachable＝够不着的目标（不报错，如实列出）。
 */
window.TreeAlgos = window.TreeAlgos || {};

TreeAlgos.routeByCost = function (start, adj, goals, costOf, opts) {
  opts = opts || {};
  const blocked = opts.blocked || new Set();
  const keyOf = opts.keyOf || (x => +x);
  const chosen = new Set([String(start)]);
  const pos = {}, order = [], at = {}, unreachable = [];
  let cost = 0;

  // 小顶堆：按（代价，排序键）出队
  const heap = [];
  const less = (a, b) => a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1];
  const push = item => { heap.push(item); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };

  for (const raw of goals) {
    const g = String(raw);
    if (chosen.has(g)) { at[g] = g in pos ? pos[g] : 0; continue; }   // 前面的路已经把它带上了（目标就是起点时记 0）
    const best = {}, prev = {};
    for (const s of chosen) { best[s] = 0; push([0, keyOf(s), s]); }
    let found = false;
    while (heap.length) {
      const [c, , u] = pop();
      if (best[u] !== c) continue;                 // 过期的队项
      if (u === g) { found = true; break; }
      for (const v of adj[u] || []) {
        if (blocked.has(v)) continue;
        const nc = c + (chosen.has(v) ? 0 : costOf(v));
        if (!(v in best) || nc < best[v]) { best[v] = nc; prev[v] = u; push([nc, keyOf(v), v]); }
      }
    }
    heap.length = 0;
    if (!found) { unreachable.push(g); continue; }
    const path = [];
    for (let x = g; !chosen.has(x); x = prev[x]) path.push(x);
    for (const x of path.reverse()) { chosen.add(x); pos[x] = order.push(x); cost += costOf(x); }
    at[g] = pos[g];
  }
  return { order, at, cost, unreachable };
};
