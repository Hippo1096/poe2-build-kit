/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03 */
/*
 * 纯计算：已点通路的权重贪心生长（0103 用户令「按权重贪心，不按手点顺序」）。
 * 与 tree-grow 的 growTree 同一族：按 rootOf 分簇、每簇从起点（或第一个已点）长起、沿最短路接入、不成环。
 * 差别只在每一轮「先接谁」：growTree 取离已连通部分最近的；本算法取权重最大的，
 * 权重相同再比距离（近的优先）。权重＝建页时挂在节点上的 w（1÷代价表类别代价，越高越该早接入）。
 * 用途：主树手动已点的通路（picked-panel/绿点）；BD 档位通路仍走 growTree（作者点击序是权威，1216/1125 定稿）。
 * 返回边的集合，每条边正反两个方向都放（"a|b"），与 growTree 同形。
 * opts.outOrder＝传一个数组进来时，按「玩家实际点击顺序」记录完整点法（接入顺序＋通路过渡点，首次经过才记）——
 * 序号徽章与「导出为BD」都用它。
 */
window.TreeAlgos = window.TreeAlgos || {};

TreeAlgos.growWeighted = function (pickedSet, rootOf, adj, wfn, opts) {
  opts = opts || {};
  const blocked = opts.blocked || new Set(), edges = new Set(), byC = new Map();
  pickedSet.forEach(id => {
    const c = rootOf(id);
    if (c === undefined) return;
    if (!byC.has(c)) byC.set(c, []);
    byC.get(c).push(id);
  });
  // 从已连通一团做 BFS：返回每个待接入点的最短链
  const chainsFrom = (conn, rest, use) => {
    const prev = {}, q = [...conn], seen = new Set(conn), out = [];
    for (let i = 0; i < q.length; i++) {
      const x = q[i];
      for (const y of (use[x] || [])) {
        if (seen.has(y) || blocked.has(y)) continue;
        seen.add(y); prev[y] = x; q.push(y);
        if (!rest.has(y)) continue;
        const chain = [y]; let z = y;
        while (!conn.has(z)) { z = prev[z]; chain.push(z); }
        out.push(chain);
      }
    }
    return out;
  };
  byC.forEach((ids, root) => {
    const rest = new Set(ids), conn = new Set();
    if (root !== null && !rest.has(root)) conn.add(root);
    if (!conn.size && opts.rootless !== false) { conn.add(ids[0]); rest.delete(ids[0]); }
    while (rest.size) {
      let chains = chainsFrom(conn, rest, adj);
      if (!chains.length && opts.fallbackAdj) chains = chainsFrom(conn, rest, opts.fallbackAdj);
      if (!chains.length) break;                       // 剩下的点够不着（孤岛），放弃
      // 权重最大的先接入；同权重比链长（近的优先），再比权重表顺序保持稳定
      chains.sort((a, b) =>
        (wfn(b[0]) - wfn(a[0])) || (a.length - b.length));
      const chain = chains[0];
      for (let i = 0; i < chain.length - 1; i++) {
        edges.add(chain[i] + '|' + chain[i + 1]); edges.add(chain[i + 1] + '|' + chain[i]);
        conn.add(chain[i]); rest.delete(chain[i]);
      }
    }
  });
  // 全树收尾剪枝（0103 用户令「全树最优化」）：后期接了更近的点后，早期路径上 redundant 的
  // 过渡枝反复摘掉（非必选、度=1 的叶子；必选点与起点锚不摘）。边集向全局最优收敛。
  const pruned = opts.pruned || null;
  const deg = new Map();
  const bump = (a, d) => deg.set(a, (deg.get(a) || 0) + d);
  for (const e of edges) { const [a, b] = e.split('|'); bump(a, 1); bump(b, 1); }
  const anchors = opts.skipInOrder || new Set();
  const keep = id => pickedSet.has(id) || anchors.has(id);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, d] of [...deg]) {
      if (d !== 1 || keep(id)) continue;
      for (const e of edges) {
        const [a, b] = e.split('|');
        if (a !== id && b !== id) continue;
        edges.delete(a + '|' + b); edges.delete(b + '|' + a);
        bump(a === id ? b : a, -1); deg.delete(id);
        if (pruned) pruned.push(id);
        changed = true;
        break;
      }
    }
  }
  // outOrder＝规划点击顺序（0103 用户令二轮修正）：行走贪心——从起点出发，每轮走向「最近的未访问必选点」，
  // 沿途经过的过渡点依次记录（也是要点的）。近的新必选点即时排进前面，全树每次改动重算。
  if (opts.outOrder) {
    const routeAdj = {};
    for (const e of edges) { const [a, b] = e.split('|'); (routeAdj[a] = routeAdj[a] || []).push(b); }
    const skip = opts.skipInOrder || new Set();
    const order = [];
    const done = new Set(skip);                         // 起点 anchor 等不占号
    let frontier = [...done];                           // 当前位置（起点；走过的地方都算可达出发点）
    const rest = new Set(pickedSet);
    while (rest.size) {
      // 从已走到的位置多源 BFS，找最近的未访问必选点
      const prev = {}, q = [...frontier], seen = new Set(frontier);
      let hit = null;
      for (let i = 0; i < q.length && !hit; i++) {
        const x = q[i];
        for (const y of (routeAdj[x] || [])) {
          if (seen.has(y)) continue;
          seen.add(y); prev[y] = x; q.push(y);
          if (rest.has(y)) { hit = y; break; }
        }
      }
      if (!hit) break;                                  // 剩余必选点不可达（孤岛），放弃
      const chain = [hit]; let z = hit;
      while (!seen.has(z) || frontier.includes(z)) { const p = prev[z]; if (p === undefined) break; chain.push(p); z = p; }
      for (const x of chain.reverse()) if (!skip.has(x) && !order.includes(x)) order.push(x);
      rest.delete(hit); frontier.push(hit);
    }
    opts.outOrder.length = 0;
    opts.outOrder.push(...order);
  }
  return edges;
};
