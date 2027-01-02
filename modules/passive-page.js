/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：passive-page —— 主树页的页面设定：这页是哪棵树、连线的起点怎么定。
 * 只写两页必须不同的项：这页是哪棵树、连线的起点怎么定（主树取最近的职业起点；升华各取自己的升华根）、升华怎么归组。每页一个，必须排在模块清单最前面。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：tree、pickedPath、pickedPathWeighted、weightedOrder、ascGroup、ascStart、presets、classAsc
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'passive-page',
  provides: ['page'],
  gives: ['tree', 'pickedPath', 'pickedPathWeighted', 'weightedOrder', 'ascGroup', 'ascStart', 'presets', 'classAsc'],
  listens: [],
  emits: [],
}, function (ctx) {
  const me = {
    // 这页是哪棵树：各处沿用的旧叫法——存储键前缀（旧存的已点照样认得）、已点存档里的来源标记（app）
    tree: { key: 'bdmap', app: 'bd-treemap', tag: '主树' },
    // 已点通路：主树与各个升华区各算一簇（它们在邻接上互不连通——头像连线只画不进邻接，防寻路串区），每簇从自己的起点长。
    // 主树簇的起点＝离已点最近的职业起点（别的职业起点不当作可走的路）；升华簇的起点＝该升华的升华根（ascStart）。
    // 升华根是 null（这棵树上没有它的起点连线）时这一簇不画通路
    // 参数：已点集合、已点先后、{ startIds 职业起点, adj 邻接 }
    // 内置示例 BD：build.py 从仓内 presets/ 拼进 payload，presets 模块按它出下拉
    presets: ((ctx.data || {}).presets) || [],
    // 职业→可选升华（onboarding 模块的新 BD 向导用）
    classAsc: ((ctx.data || {}).classAsc) || [],
    // 手动已点的算法点击顺序（pickedPathWeighted 每次重算时更新；序号徽章/导出为BD 用）
    weightedOrder: [],
    pickedPath(picked, order, opts) {
      const root = TreeAlgos.nearestStart(picked, opts.startIds, opts.adj);
      const nodes = (ctx.data || {}).nodes || {};
      const startOf = id => { const g = (nodes[id] || {}).asc; return g ? me.ascStart(g) : root; };
      return TreeAlgos.growTree(order, startOf, opts.adj, { blocked: opts.startIds, rootless: false });
    },
    // 手动已点的通路（0103 用户令）：权重贪心——每轮接入权重最大的已点（权重=建页 w=1÷代价表类别代价），同权重比距离。
    // 与 BD 档位通路（pickedPath，作者点击序权威）分开，各走各的
    pickedPathWeighted(picked, opts) {
      const root = TreeAlgos.nearestStart(picked, opts.startIds, opts.adj);
      const nodes = (ctx.data || {}).nodes || {};
      const startOf = id => { const g = (nodes[id] || {}).asc; return g ? me.ascStart(g) : root; };
      const wfn = id => (nodes[id] || {}).w || 0;
      me.weightedOrder = [];
      const pruned = [];
      const es = TreeAlgos.growWeighted(picked, startOf, opts.adj, wfn, { blocked: opts.startIds, rootless: false, outOrder: me.weightedOrder, skipInOrder: opts.startIds, pruned });
      if (pruned.length) { const dead = new Set(pruned); me.weightedOrder = me.weightedOrder.filter(id => !dead.has(id)); }
      return es;
    },
    // 升华归组（唯一的定义处）：升华英文名 → 它实际用的那一组的名字。自己没有节点的升华（深渊巫妖）借另一组的图（巫妖），
    // 归到借来的那一组；借谁由建页数据的 ascAlias 给。升华的显示、通路起点、档位校验都先过这里
    ascGroup(name) { return ((ctx.data || {}).ascAlias || {})[name] || name; },
    // 升华通路的起点：升华英文名 → 升华根节点号（起点不占点、不编号）；这棵树上没有就 null
    ascStart(name) {
      const st = name ? ((ctx.data || {}).ascStarts || {})[me.ascGroup(name)] : null;
      return st ? String(st) : null;
    }
  };

  return me;
});
