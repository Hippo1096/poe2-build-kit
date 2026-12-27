/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 纯计算：已点通路的树式生长，两页同一个算法。
 *   已点按「属于哪一簇」分组（rootOf＝节点 → 簇的起点，返回 null 表示这一簇没有起点）；
 *   每一簇从起点出发，每次把离已连线最近的一个已点按最短路接进来，一碰到已连通的部分就停，所以不成环。
 *   opts.fallbackAdj＝可省，主邻接上一个已点都够不着时改沿它找（标记点不在推荐路线上时）；
 *   opts.blocked＝可省，不许经过的节点（主树页：别的职业起点不当作可走的路）；
 *   opts.rootless＝可省，没有起点的一簇要不要从第一个已点长起（默认要）。
 * 主树页＝整棵树算一簇，起点取离已点最近的职业起点（nearestStart）；异界页＝每个分区一簇，起点是本区起点。
 * 返回边的集合，每条边正反两个方向都放（"a|b"）。
 */
window.TreeAlgos = window.TreeAlgos || {};

/* 离已点集合最近的那个起点：从每个起点出发找最近的已点，比谁更近；一个都够不着返回 null */
TreeAlgos.nearestStart = function (picked, starts, adj) {
  let root = null, bestD = Infinity;
  for (const st of (picked.size ? starts : [])) {
    const d = { [st]: 0 }, q = [st]; let bd = Infinity;
    for (let i = 0; i < q.length && bd === Infinity; i++) {
      const x = q[i];
      if (picked.has(x)) { bd = d[x]; break; }
      for (const y of (adj[x] || [])) { if (!starts.has(y) && !(y in d)) { d[y] = d[x] + 1; q.push(y); } }
    }
    if (bd < bestD) { bestD = bd; root = st; }
  }
  return root;
};

TreeAlgos.growTree = function (pickedOrder, rootOf, adj, opts) {
  opts = opts || {};
  const blocked = opts.blocked || new Set(), edges = new Set(), byC = new Map();
  pickedOrder.forEach(id => {
    const c = rootOf(id);
    if (c === undefined) return;
    if (!byC.has(c)) byC.set(c, []);
    byC.get(c).push(id);
  });
  // 从已连通的一团整体往外扩散，找离它最近的一个待接入点。
  // 返回一串节点：[待接入点, …, 已连通部分里的那个点]；够不着返回 null
  const grow = (conn, rest, use) => {
    const prev = {}, q = [...conn], seen = new Set(conn);
    for (let i = 0; i < q.length; i++) {
      const x = q[i];
      for (const y of (use[x] || [])) {
        if (seen.has(y) || blocked.has(y)) continue;
        seen.add(y); prev[y] = x; q.push(y);
        if (!rest.has(y)) continue;
        const chain = [y]; let z = y;
        while (!conn.has(z)) { z = prev[z]; chain.push(z); }    // 末尾带上已连通部分里的那个点
        return chain;
      }
    }
    return null;
  };
  byC.forEach((ids, root) => {
    const rest = new Set(ids), conn = new Set();
    if (root !== null && !rest.has(root)) conn.add(root);   // 起点是虚拟锚点，不占编号
    if (!conn.size && opts.rootless !== false) { conn.add(ids[0]); rest.delete(ids[0]); }
    while (rest.size) {
      // 先沿主邻接找；一个已点都够不着，再退一步沿 fallbackAdj 找
      const chain = grow(conn, rest, adj) || (opts.fallbackAdj ? grow(conn, rest, opts.fallbackAdj) : null);
      if (!chain) break;                                        // 剩下的点够不着（孤岛），放弃
      for (let i = 0; i < chain.length - 1; i++) {
        edges.add(chain[i] + '|' + chain[i + 1]); edges.add(chain[i + 1] + '|' + chain[i]);
        conn.add(chain[i]); rest.delete(chain[i]);
      }
    }
  });
  return edges;
};
