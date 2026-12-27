/* AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15 */
/* 宪法：把错误挡在写回之前。只读原图，按原图重放，不接受跳步、重复、禁用点、缺目标或前缀漂移。
 * 结构：verify 先按序检查前缀与相邻性，再核必选点；成功不改数据，失败抛出首个错误。
 * 功能预设：普通选路只查本档目标；续点另查保留目标及不可变前缀。无文件读写、评分或修路。
 * 修改边界：变更合法点序的定义需先确认契约并补反例；不得由求解器绕过此检查。
 * [BLUEPRINT-MODULE]
 * 提供：verify
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'route-guard', api: 1, gives: ['verify'], inject: {}, listens: [], emits: [],
}, function (ctx) {
  const me = {};
  me.verify = function (graph, order, fixed = [], prefix = []) {
    const { hub, nodes, blocked, adj, goals } = graph;
    if (prefix.some((id, i) => order[i] !== id)) throw Error('已点序列被改变或截断');
    const seen = new Set([hub]);
    for (const id of order) {
      if (seen.has(id)) throw Error(`重复节点 ${id}`);
      if (!Object.hasOwn(nodes, id) || blocked.has(id)) throw Error(`非法主树点 ${id}`);
      if (!(adj[id] || []).some(n => seen.has(n))) throw Error(`节点 ${id} 与已点区域不相邻`);
      seen.add(id);
    }
    for (const id of new Set([...goals, ...fixed])) {
      if (!seen.has(id)) throw Error(`缺少必选点 ${id}`);
    }
  };
  return Object.freeze(me);
});
