/* AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15 */
/* 宪法：已点区域必须连通。续点保留原序，只对新增点计费；允许改道不等于已经点过。绝不修改输入。
 * 结构：prepare 解析上一档 → contract 收缩已点区 → restore 还原完整点序、位置及备选。
 * 功能预设：未指定阶段时不装载。keepFrom 仅保留上一档目标；continueFrom 采用唯一逐点历史，两者互斥。
 * 修改边界：这里只做图变换；文件交给命令行、合法性交给校验模块、权重交给排序算法。契约变更先确认并补测试。
 * [BLUEPRINT-MODULE]
 * 提供：prepare、contract、restore
 * 需要：route-guard（verify）
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'route-stage', api: 1, gives: ['prepare', 'contract', 'restore'],
  inject: { 'route-guard': ['verify'] }, listens: [], emits: [],
}, function (ctx) {
  const me = {};
  me.prepare = function (key, ref, graph, resolveId) {
    if (!['keepFrom', 'continueFrom'].includes(key)) throw Error(`未知阶段模式 ${key}`);
    if (ref?.class !== graph.cls) throw Error(`${key} 职业与本档不一致`);
    if (ref.profiles != null && (!Array.isArray(ref.profiles) || ref.profiles.length > 1)) throw Error(`${key} 请先选出上一档的单一档位`);
    const profile = ref.profiles?.[0], variants = profile?.passives?.variants;
    const exact = key === 'continueFrom';
    if (exact && (!Array.isArray(variants) || variants.length !== 1)) throw Error('continueFrom 要求唯一主树历史');
    const source = exact ? variants[0]?.history : (profile?.route || ref.route)?.goals;
    if (!Array.isArray(source) || !source.length) throw Error(`${key} 没有 ${exact ? '有效 history' : 'route.goals'}`);
    const ids = source.map(token => {
      if (!['string', 'number'].includes(typeof token)) throw Error(`${key} 需要逐点序列；增删事件请先还原为连通的实树`);
      const id = resolveId(token);
      if (!Object.hasOwn(graph.nodes, id) || graph.blocked.has(id) || id === graph.hub) throw Error(`${key} 非法主树点 ${token}`);
      return id;
    });
    if (!exact) return { prefix: [], fixed: [...new Set(ids)] };
    // 上一档无需包含尚未点亮的新目标。
    ctx['route-guard'].verify({ ...graph, goals: [] }, ids);
    return { prefix: ids, fixed: [] };
  };
  me.contract = function (graph, prefix) {
    const owned = new Set([graph.hub, ...prefix]);
    const goals = graph.goals.filter(id => !owned.has(id));
    const nodes = {}, adj = {};
    for (const id of Object.keys(graph.nodes)) {
      if (graph.blocked.has(id) || (id !== graph.hub && owned.has(id))) continue;
      nodes[id] = graph.nodes[id];
      const edges = id === graph.hub ? [...owned].flatMap(x => graph.adj[x] || []) : graph.adj[id] || [];
      adj[id] = [...new Set(edges.map(x => owned.has(x) ? graph.hub : x)
        .filter(x => x !== id && graph.nodes[x] && !graph.blocked.has(x)))];
    }
    return { ...graph, nodes, adj, goals };
  };
  me.restore = function (result, prefix) {
    const order = prefix.concat(result.order);
    const at = Object.fromEntries(order.map((id, i) => [id, i + 1]));
    const alts = (result.alts || []).map(alt => {
      const set = prefix.concat(alt.set);
      return { ...alt, set, points: set.length };
    });
    return { ...result, order, at, alts };
  };
  return Object.freeze(me);
});
