/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：atlas-page —— 异界页的页面设定：这页是哪棵树、连线的起点怎么定。
 * 只写两页必须不同的两项；每页一个，必须排在模块清单最前面。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：tree、pickedPath、pickedPathWeighted、weightedOrder
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'atlas-page',
  provides: ['page'],
  gives: ['tree', 'pickedPath', 'pickedPathWeighted', 'weightedOrder'],
  listens: [],
  emits: [],
}, function (ctx) {
  const D = ctx.data;
  const adjOf = es => { const t = {}; es.forEach(([a, b]) => { (t[a] = t[a] || []).push(b); (t[b] = t[b] || []).push(a); }); return t; };
  const me = {
    tree: { key: 'atlasmap', app: 'atlas-tree-map', tag: '异界' },
    // 已点通路：每个分区一簇，从本区起点长树；先沿当前显示的那版分阶段方案的最终通路，走不通再沿地图真实连线
    // 参数：已点先后、{ mode 现在看的是哪版方案（分阶段模块报；没有就按数据自带的默认版） }
    pickedPath(order, opts) {
      const last = D.plan.modes[(opts && opts.mode) || D.mode].stages.slice(-1)[0].tree;
      return TreeAlgos.growTree(order, id => D.home[id] || null, adjOf(last), { fallbackAdj: adjOf(D.edges) });
    },
    // 手动已点走权重贪心（异界树暂无逐点权重，全 0 → 退化为最近优先，与原行为一致）
    pickedPathWeighted(picked, opts) {
      const last = D.plan.modes[(opts && opts.mode) || D.mode].stages.slice(-1)[0].tree;
      me.weightedOrder = [];
      return TreeAlgos.growWeighted(picked, id => D.home[id] || null, adjOf(last), () => 0, { fallbackAdj: adjOf(D.edges), outOrder: me.weightedOrder });
    }
  };

  me.weightedOrder = [];
  return me;
});
