/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：picked —— 已点标记、已点通路、顶栏「已点显示／隐藏」。
 * 点节点＝切换标记，顺序记在浏览器本地。绿点由 marks 画；起点怎么定问 page；连线算法是 algorithms/tree-grow.js。
 * 多选一（母节点带 choices）：Shift＋单击＝换成下一项选项；抉择记在 choices（母节点号→选项号），与已点同存同取；取消已点时抉择一并去掉。
 * 存档的读写格式只有 algorithms/archive-format.js 一个入口。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：picked、pickedOrder、pickedEdgeSet、choices、cycleChoice、recomputePickedPath、togglePick、loadPicked、pkToggle
 * 需要：page（tree、pickedPathWeighted）；viewer（applyView、startIds、adj、byId、edgeEls）；marks（renderOverlays）；picked-panel（optional）；search（optional）；atlas-stages（optional）
 * 监听：node:click
 * 发：picked:change
 */
Trees.module({
  name: 'picked',
  gives: ['picked', 'pickedOrder', 'pickedEdgeSet', 'choices', 'cycleChoice', 'recomputePickedPath', 'togglePick', 'loadPicked', 'pkToggle'],
  inject: { page: ['tree', 'pickedPathWeighted'], viewer: ['applyView', 'startIds', 'adj', 'byId', 'edgeEls'], marks: ['renderOverlays'], 'picked-panel': 'optional', search: 'optional', 'atlas-stages': 'optional' },
  listens: ['node:click'],
  emits: ['picked:change'],
}, function (ctx) {
  const me = {};
  const KEY = ctx.page.tree.key + '_picked_v1', KEY_MARKS = ctx.page.tree.key + '_pkmarks_v1';
  me.picked = new Set(); me.pickedOrder = []; me.pickedEdgeSet = new Set();
  me.choices = {};                                      // 多选一的抉择：母节点号 → 选项号

  me.recomputePickedPath = function () {
    // 起点怎么定归 page 模块：主树页取最近的职业起点，异界页取本区起点（现在看的是哪版方案由分阶段模块报）
    me.pickedEdgeSet = ctx.page.pickedPathWeighted(me.picked,
      { startIds: ctx.viewer.startIds, adj: ctx.viewer.adj, mode: ctx['atlas-stages'] ? ctx['atlas-stages'].mode : null });
    // 通路集合里一条边正反两个方向都记；底图上的连线只按一个固定方向记，所以要两头都问
    const lit = e => me.pickedEdgeSet.has(e.dataset.a + '|' + e.dataset.b) || me.pickedEdgeSet.has(e.dataset.b + '|' + e.dataset.a);
    for (const e of ctx.viewer.edgeEls) e.classList.toggle('picked', lit(e));
  };
  me.togglePick = function (id) {
    // 规划模式（picked-panel 的 active，可选依赖）：单击归规划必选点集合，已点记录不动
    if (ctx['picked-panel'] && ctx['picked-panel'].active) return;
    if (!ctx.viewer.byId[id] || ctx.viewer.byId[id].root || document.body.classList.contains('pkhide')) return;   // root＝通路锚点不可点
    if (me.picked.has(id)) { me.picked.delete(id); const k = me.pickedOrder.indexOf(id); if (k >= 0) me.pickedOrder.splice(k, 1); }
    else { me.picked.add(id); me.pickedOrder.push(id); }
    commit();
  };
  me.cycleChoice = function (id) {
    // 母节点还没点：先点上再选第一项。已点：换成下一项（到末尾绕回第一项）
    const list = (ctx.viewer.byId[id] || {}).choices;
    if (!list || !list.length) return false;
    if (!me.picked.has(id)) { me.picked.add(id); me.pickedOrder.push(id); }
    const at = list.findIndex(o => o.id === me.choices[id]);
    me.choices[id] = list[(at + 1) % list.length].id;
    commit();
    return true;
  };
  // 改动落盘并通知。存档格式只有 archive-format 一个入口；母节点不在已点里，它的抉择跟着去掉
  function commit() {
    for (const k of Object.keys(me.choices)) if (!me.picked.has(k)) delete me.choices[k];
    localStorage.setItem(KEY, JSON.stringify(TreeAlgos.archiveData(ctx.page.tree.app, me.pickedOrder, new Date().toISOString().slice(0, 10), null, me.choices)));
    me.recomputePickedPath();
    ctx.viewer.applyView();
    ctx.emit('picked:change', { picked: [...me.picked], order: me.pickedOrder.slice(), choices: Object.assign({}, me.choices) });
  };
  ctx.on('node:click', e => { if (document.body.classList.contains('refund-mode')) return; if (e.data.shift && me.cycleChoice(e.data.id)) return; me.togglePick(e.data.id); });
  // 开页面时把上次标的已点恢复回来（要等档位模块先建好档）。存档导入后也走这里
  me.loadPicked = function () {
    me.picked.clear(); me.pickedOrder.length = 0;
    let saved = { order: [], choices: {} };
    try { saved = TreeAlgos.parseArchive(localStorage.getItem(KEY) || '[]'); } catch (e) { /* 忽略坏数据 */ }
    // 升华根不是天赋点：旧存档里误点过的在这里剔除（1220 用户指正后加）
    for (const id of saved.order.filter(id => ctx.viewer.byId[id] && !ctx.viewer.byId[id].root)) { me.picked.add(id); me.pickedOrder.push(id); }
    // 抉择只在「母节点已点、且这个选项确实是它的选项」时才成立
    me.choices = {};
    for (const [k, v] of Object.entries(saved.choices)) {
      const list = ((ctx.viewer.byId[k] || {}).choices || []).map(o => o.id);
      if (me.picked.has(k) && list.includes(v)) me.choices[k] = v;
    }
    me.recomputePickedPath();
    ctx.emit('picked:change', { picked: [...me.picked], order: me.pickedOrder.slice(), choices: Object.assign({}, me.choices) });
    if (ctx.search) ctx.search.updateCount();
  };
  ctx.onReady(() => me.loadPicked());

  // 顶栏「👁已点」开关：记录已点的显示切换（与 BD 显示配套用；规划模式下被整体隐藏，规划勾选不受它影响）
  const toggle = document.createElement('span'); toggle.id = 'pkmarktoggle'; toggle.className = 'chip rec-ui';   // rec-ui＝记录显示开关，规划模式隐藏
  toggle.title = '隐藏/显示图上的已点标记（绿点与通路边），方便对照 BD 档';
  function applyPkMarks() {
    const hidden = localStorage.getItem(KEY_MARKS) === '0';
    document.body.classList.toggle('pkhide', hidden);
    toggle.textContent = hidden ? '👁已点(藏)' : '👁已点';
  }
  toggle.onclick = () => {
    localStorage.setItem(KEY_MARKS, document.body.classList.contains('pkhide') ? '1' : '0');
    applyPkMarks(); ctx.marks.renderOverlays(); ctx.search.updateCount();
  };
  applyPkMarks();
  me.pkToggle = toggle;                               // 由 search 模块插到顶栏计数之前

  return me;
});
