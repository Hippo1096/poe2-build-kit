/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03 */
/*
 * 模块：picked-panel —— 「规划BD」模式开关＋规划清单。
 * 点开 ☰规划BD＝进入规划模式：body.planning 类让顶栏其他控件（加载BD/示例BD/新建BD/刷新BD/已点记录显示等）全部隐藏，
 * 节点单击改为勾选「规划必选点」（独立于已点记录的 planSet），路线与序号按权重贪心＋剪枝即时全树重算。
 * 关闭面板＝退出规划模式：顶栏与已点记录恢复原样（👁已点 开关与 BD 显示配套，归 picked/search 模块）。
 * 规划集持久在 localStorage（tree 键 + _plan_v1），关页面不丢。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：active、menuToggle
 * 需要：viewer（byId、adj、startIds、applyView、edgeEls）；picked（recomputePickedPath）；marks（addExtraSource、renderOverlays）；page（pickedPathWeighted、weightedOrder、tree）；bd-layers（hideLayers、restoreLayers）；class-switch（cls、asc）
 * 监听：node:click
 * 发：node:select
 */
Trees.module({
  name: 'picked-panel',
  gives: ['active', 'menuToggle'],
  inject: { viewer: ['byId', 'adj', 'startIds', 'applyView', 'edgeEls'], picked: ['recomputePickedPath'], marks: ['addExtraSource', 'renderOverlays'], page: ['pickedPathWeighted', 'weightedOrder', 'tree'], 'bd-layers': ['hideLayers', 'restoreLayers'], 'class-switch': ['cls', 'asc'] },
  listens: ['node:click'],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const KEY_PLAN = ctx.page.tree.key + '_plan_v1';
  let planning = false;
  let savedLayers = null;
  let planSet = new Set();
  let planOrder = [];

  // 样式：规划模式下按标记隐藏（bd-ui＝BD 加载类控件；rec-ui＝已点记录显示开关）与已点记录标记本体。
  // 只认显式标记，不做顶栏整体白名单——新增控件默认可见，想被规划模式藏起来就自己标 bd-ui
  const style = document.createElement('style');
  style.textContent = 'body.planning .bd-ui,body.planning .rec-ui,body.planning .pdot{display:none!important}';
  document.body.appendChild(style);

  // 规划集存取
  const save = () => localStorage.setItem(KEY_PLAN, JSON.stringify([...planSet]));
  try { planSet = new Set(JSON.parse(localStorage.getItem(KEY_PLAN) || '[]')); } catch (e) { planSet = new Set(); }

  const recompute = () => {
    const es = ctx.page.pickedPathWeighted(planSet, { startIds: ctx.viewer.startIds, adj: ctx.viewer.adj });
    planOrder = ctx.page.weightedOrder || [];
    // 规划路线连线：pkhide 会藏已点记录的线，规划线单独用 planedge 类（shell 里有不受 pkhide 影响的样式）
    const lit = e => es.has(e.dataset.a + '|' + e.dataset.b) || es.has(e.dataset.b + '|' + e.dataset.a);
    for (const e of ctx.viewer.edgeEls) e.classList.toggle('planedge', planning && lit(e));
    ctx.marks.addExtraSource(planning && planOrder.length ? [
      { ids: planOrder, color: '#e67e22', num: id => planOrder.indexOf(id) + 1 },          // 序号＋路线光晕（全部）
      { ids: [...planSet], color: '#35d0ff', ring: true, ringAll: true },                  // 必选点旋转虚线环
    ] : null);
    ctx.marks.renderOverlays();
  };

  const btn = document.createElement('button'); btn.id = 'planningBtn'; btn.textContent = '☰规划BD';
  const box = document.createElement('div'); box.id = 'planBox'; box.style.display = 'none';
  box.style.cssText = 'position:fixed;top:52px;left:8px;z-index:60;background:#1b1b1f;color:#eee;'
    + 'border:1px solid #555;border-radius:6px;padding:10px;width:270px;max-height:70vh;'
    + 'overflow:auto;box-shadow:0 2px 8px #000';
  const tip = document.createElement('div'); tip.style.cssText = 'color:#8ab4f8;font-size:12px;margin-bottom:6px';
  tip.textContent = '规划中：单击图上的点＝勾选必选点，路线与序号即时重算。';
  const head = document.createElement('div');
  const listEl = document.createElement('div');
  const foot = document.createElement('div'); foot.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';
  const sum = document.createElement('span'); sum.style.flexBasis = '100%';
  const exp = document.createElement('button'); exp.textContent = '⇩导出必选点'; exp.style.flex = '1';
  const expBd = document.createElement('button'); expBd.textContent = '⇩导出为BD'; expBd.style.flex = '1';

  function render() {
    head.textContent = `规划必选点 ${planSet.size} 个`;
    listEl.innerHTML = '';
    planOrder.forEach((id, i) => {
      const node = ctx.viewer.byId[id] || {};
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;padding:2px 0;cursor:pointer';
      const no = document.createElement('span'); no.textContent = (i + 1) + '.'; no.style.cssText = 'color:#aaa;min-width:30px';
      const isTarget = planSet.has(id);
      const nm = document.createElement('span'); nm.textContent = (isTarget ? '★' : '·') + (node.n || id); nm.style.flex = '1';
      nm.addEventListener('click', () => ctx.emit('node:select', { id }));
      const rm = document.createElement('button'); rm.textContent = '✕';
      rm.style.display = isTarget ? '' : 'none';
      rm.addEventListener('click', () => { planSet.delete(id); save(); recompute(); render(); });
      row.appendChild(no); row.appendChild(nm); row.appendChild(rm);
      listEl.appendChild(row);
    });
    sum.textContent = planSet.size ? `必选 ${planSet.size} 点（·＝通路过渡点，跟着点）` : '还没勾必选点：单击图上的点即可';
    exp.style.display = planOrder.length ? '' : 'none';
    expBd.style.display = planOrder.length ? '' : 'none';
  }

  function enter() {
    planning = true;
    me.active = true;
    document.body.classList.add('planning');          // CSS 按标记隐藏 BD/记录控件与绿点
    // 记录路线与底图共用同一批连线元素：进入规划先摘掉记录路线类，免得底图线被误藏；退出时重画回来
    for (const e of ctx.viewer.edgeEls) e.classList.remove('picked');
    // BD 档位显示一并隐藏（通路/序号/光晕都是 BD 的，会跟规划混淆）；退出恢复原样
    ctx['bd-layers'].hideLayers();
    btn.textContent = '☰规划中…';
    box.style.display = '';
    recompute(); render();
  }
  function exit() {
    planning = false;
    me.active = false;
    document.body.classList.remove('planning');
    for (const e of ctx.viewer.edgeEls) e.classList.remove('planedge');   // 摘掉规划连线
    ctx['bd-layers'].restoreLayers();
    if (ctx.picked) ctx.picked.recomputePickedPath();                     // 记录路线重画回底图
    btn.textContent = '☰规划BD';
    box.style.display = 'none';
    ctx.marks.addExtraSource(null);
    ctx.marks.renderOverlays();
    ctx.viewer.applyView();
  }
  btn.addEventListener('click', () => (planning ? exit() : enter()));

  // 规划模式下：单击节点＝勾/取消必选点（已点模块在 planning 类下自行跳过）
  ctx.on('node:click', e => {
    if (!planning) return;
    const id = e.data && e.data.id;
    if (!id || !ctx.viewer.byId[id]) return;
    if (planSet.has(id)) planSet.delete(id); else planSet.add(id);
    save(); recompute(); render();
  });

  // 导出：浏览器支持「另存为」就弹文件管理器选路径；不支持（或用户取消）退回标准下载
  const saveFile = async (name, text) => {
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }] });
        const w = await h.createWritable(); await w.write(text); await w.close();
        return;
      } catch (e) { if (e && e.name === 'AbortError') return; }   // 用户在选框里点了取消：不下载
    }
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  exp.addEventListener('click', () => {
    if (!planOrder.length) return;
    const task = {
      _schema: '必选点任务文件 v1：order=规划点击顺序（含通路过渡点），choices 不适用规划集；交 agent 重算精确分阶段路线后回填。',
      order: planOrder.slice(),
      exportedAt: new Date().toISOString(),
    };
    saveFile('必选点-任务文件.json', JSON.stringify(task, null, 2));
  });

  expBd.addEventListener('click', () => {
    if (!planOrder.length) { alert('还没有可导出的点法：先在图上勾必选点。'); return; }
    const bd = {
      name: `规划BD-${new Date().toISOString().slice(5, 10)}`,
      class: ctx['class-switch'].cls || undefined,
      ascendancy: ctx['class-switch'].asc || undefined,
      profiles: [{ name: '权重贪心', passives: { variants: [{ name: 'v1', history: planOrder.slice() }] } }],
    };
    saveFile(`${bd.name}.json`, JSON.stringify(bd, null, 2));
  });

  foot.appendChild(sum); foot.appendChild(exp); foot.appendChild(expBd);
  box.appendChild(tip); box.appendChild(head); box.appendChild(listEl); box.appendChild(foot);
  document.body.appendChild(box);
  ctx.onReady(() => {
    const bar = document.getElementById('bar');
    if (bar) bar.insertBefore(btn, bar.firstChild);
    if (planSet.size) recompute();
  });
  me.menuToggle = btn;
  return me;
});
