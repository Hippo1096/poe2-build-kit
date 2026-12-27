/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-27 */
/*
 * 宪法：只在解出的点集旁边补点，不动点集里已有的点；候选永远从原路线量距离（≤2 步封顶，不从新支路尖上继续长）；
 *       判据只从代价表派生，不新设人为参数。
 * 结构：expandRoute 先把原路线 ≤2 步的候选圈定，再逐轮判定「多花 k 个点值不值」——值得的整条并入，
 *       已并入的中间点会让更远的候选变近（k 从 2 降到 1），重判直到圈里没有值得拓展的点。
 *       节点号一律归一成数字再运算（上游 adj／点集里数字与字符串混过，Set.has 对不上会死在通路回溯）。
 * 修改边界：选路模型改 route_solver，排序改 order-by-weight；判定门槛要换口径先过用户。
 *
 * 纯计算：路线旁高价值点拓展（1227 用户定）——「高价值点的补充也纳入需求，每次判定两步远的所有点，
 * 逐点判定『走一步是否值得』『走两步是否值得』；一般情况下不会有走 3 步还值得的点；直到判定中没有任何值得拓展的点。
 * 新长出的点是一个新支路，在点出顺序上与其他分支一样地位，根据权重计算判定先点哪个。」
 *
 * expandRoute(adj, set, costOf, opts)：
 *   adj＝邻接；set＝原路线点集（数组，不含起点；起点另给 opts.hub）；
 *   costOf(id)＝该点代价（代价表口径：越小越受欢迎）；
 *   opts.hub＝起点（职业起点或续档的已点区域锚），与 set 一起构成「原路线」；
 *   opts.goals＝设计稿目标与已点（必选点，不参与算平均值；缺省时按整个点集算）；
 *   opts.blocked＝可省，不许经过／不许点的点；opts.maxRounds＝可省，防病态死循环（默认 10，到顶如实写 log）。
 * 判定（1227 用户定口径：值不值跟「走一步的代价」比＝机会成本，点数预算暂不考虑）：
 *   权重 w＝1÷cost（1227 用户裁定「用同一套权重参数真源」，≡语料被点率÷基线）；
 *   一步的代价＝原路线里非目标点的权重平均值 avg（这一点的别的用法就是接着点路线）；
 *   候选＝离原路线 ≤2 步的点（距离按边数；多路线条取最短）。走 k 步＝多花 k 个点：
 *   k=1（邻点）：w > avg 才值得——比路线自己的平均水准更高才算高价值；
 *   k=2（中间点＋端点）：w > 2·avg 才值得；中间点是通路不算账（1227 用户确认：算了的话中间点够值会把
 *     不够值的端点一起带进来）。
 *   avg 只按原路线算一次，不随并入的点变；已并入的点改变别的候选的距离（2 步变 1 步按 k=1 重判），
 *   迭代到圈里没有值得拓展的点为止；3 步以外的点不进候选。
 *   判例（1227）：早先拿无关小点（代价 1）当参照，而代价表是有用的类别都 <1 的相对刻度，等于「不是垃圾就收」，
 *   骑士侍从稿实测 106→209 点；改跟路线平均比后收少数才正常。
 * 默认关、`--expand` 才开。
 * 返回 { added：按并入次序的节点号（数字）, log：每轮一行报告, avg：平均值 }。
 */
window.TreeAlgos = window.TreeAlgos || {};

TreeAlgos.expandRoute = function (adj, set, costOf, opts) {
  opts = opts || {};
  const blocked = new Set([...(opts.blocked || [])].map(Number));
  const maxRounds = opts.maxRounds || 10;
  // 节点号统一成数字：adj 的出边、起点、点集全部归一，避免 Set.has／对象键因类型对不上
  const A = {};
  for (const k of Object.keys(adj)) A[+k] = (adj[k] || []).map(Number);
  const base = new Set([opts.hub, ...set].map(Number));
  const goals = new Set([...(opts.goals || [])].map(Number));
  const w = id => { const c = costOf(id); return c > 0 ? 1 / c : 0; };
  // 一步的代价：原路线非目标点的权重平均（全是目标时退回整个点集）
  const refs = [...base].filter(id => id !== +opts.hub && !goals.has(id));
  const pool = refs.length ? refs : [...base].filter(id => id !== +opts.hub);
  const avg = pool.length ? pool.reduce((s, id) => s + w(id), 0) / pool.length : 0;
  const log = [];
  if (!(avg > 0)) { log.push('  旁点拓展：原路线算不出权重平均（没有可当替代品的点），不拓展'); return { added: [], log, avg }; }
  log.push(`  一步的代价＝原路线 ${pool.length} 个非目标点的权重平均 ${avg.toFixed(2)}；旁点权重高过它才值得绕（两步要高过两倍）`);
  // 候选圈：离原路线（起点＋点集）≤2 步的点，一次圈定，之后只在圈里判定
  const dist = {};                                   // 候选 → 到原路线的最短边数
  let frontier = [...base], d = 0;
  while (d < 2) {
    d++;
    const next = [];
    for (const x of frontier) for (const y of A[x] || []) {
      if (base.has(y) || blocked.has(y) || y in dist) continue;
      dist[y] = d; next.push(y);
    }
    frontier = next;
  }
  const grown = new Set(base), added = [];
  for (let round = 1; round <= maxRounds; round++) {
    // 一轮一次 BFS：所有候选到当前并入区域的最短边数与通路都一样（原 2 步的候选可能因中间点并入变 1 步）
    const dd0 = {}, prev = {}, q = [...grown];
    for (const x of q) dd0[x] = 0;
    for (let i = 0; i < q.length; i++) {
      const x = q[i];
      if (dd0[x] >= 2) continue;
      for (const y of A[x] || []) if (!blocked.has(y) && !(y in dd0)) { dd0[y] = dd0[x] + 1; prev[y] = x; q.push(y); }
    }
    const take = [];
    for (const id of Object.keys(dist)) {
      const p = +id;
      if (grown.has(p)) continue;
      const dd = dd0[p];
      if (dd == null || dd > 2) continue;
      if (w(p) > dd * avg) {
        const path = [];
        for (let z = p; !grown.has(z); z = prev[z]) path.unshift(z);   // 通路：从端点回溯到已并入区域（不含原路线）
        take.push({ p, k: dd, path });
      }
    }
    if (!take.length) return { added, log, avg };
    for (const t of take) for (const id of t.path) if (!grown.has(id)) { grown.add(id); added.push(id); }
    log.push(`  拓展第 ${round} 轮：${take.length} 个旁点值得绕（1 步 ${take.filter(t => t.k === 1).length}、2 步 ${take.filter(t => t.k === 2).length}），连同通路并入`);
  }
  log.push(`  ⚠ 拓展到 ${maxRounds} 轮还没收敛，按上限停手——值得人工看一眼`);
  return { added, log, avg };
};
