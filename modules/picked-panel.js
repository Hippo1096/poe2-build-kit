/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03 */
/*
 * 模块：picked-panel —— 「规划BD」：顶栏「☰规划BD」按钮开/关一个浮动清单，
 * 列出当前已勾节点（序号＋名字＋移除），底部合计点数与「⇩导出必选点」。
 * 定位＝发 node:select（flyto/详情面板自己接）；移除＝调 picked.togglePick（与单击同一通道）。
 * 导出＝把 pickedOrder 打成任务文件（含 class/ascendancy 上下文），供外部重算分阶段路线后回填。
 * 只读已有服务，不改任何旧模块。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：menuToggle
 * 需要：picked（picked、pickedOrder、choices、togglePick）；viewer（byId）；marks（addExtraSource、renderOverlays）；page（weightedOrder）；class-switch（cls、asc）
 * 监听：picked:change
 * 发：node:select
 */
Trees.module({
  name: 'picked-panel',
  gives: ['menuToggle'],
  inject: { picked: ['picked', 'pickedOrder', 'choices', 'togglePick'], viewer: ['byId'], marks: ['addExtraSource', 'renderOverlays'], page: ['weightedOrder'], 'class-switch': ['cls', 'asc'] },
  listens: ['picked:change'],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const btn = document.createElement('button'); btn.id = 'pickedPanelBtn'; btn.textContent = '☰规划BD';
  const box = document.createElement('div'); box.id = 'pickedPanelBox'; box.style.display = 'none';
  box.style.cssText = 'position:fixed;top:52px;left:8px;z-index:60;background:#1b1b1f;color:#eee;'
    + 'border:1px solid #555;border-radius:6px;padding:10px;width:260px;max-height:70vh;'
    + 'overflow:auto;box-shadow:0 2px 8px #000';
  const head = document.createElement('div');
  const listEl = document.createElement('div');
  const foot = document.createElement('div'); foot.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';
  const sum = document.createElement('span');
  const exp = document.createElement('button'); exp.textContent = '⇩导出必选点'; exp.style.flex = '1';
  const expBd = document.createElement('button'); expBd.textContent = '⇩导出为BD'; expBd.style.flex = '1';
  sum.style.flexBasis = '100%';
  foot.appendChild(sum); foot.appendChild(exp); foot.appendChild(expBd);

  function render() {
    // 显示顺序＝规划点击顺序（权重贪心＋DFS 行走序），不再是手点顺序（0103 用户令）
    const plan = ctx.page.weightedOrder || [];
    const rest = (ctx.picked.pickedOrder || []).filter(id => !plan.includes(id));
    const order = [...plan.filter(id => ctx.picked.picked.has(id)), ...rest];
    head.textContent = `已勾 ${order.length} 点`;
    listEl.innerHTML = '';
    order.forEach((id, i) => {
      const node = ctx.viewer.byId[id] || {};
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;padding:2px 0;cursor:pointer';
      const no = document.createElement('span'); no.textContent = (i + 1) + '.'; no.style.cssText = 'color:#aaa;min-width:26px';
      const nm = document.createElement('span'); nm.textContent = node.n || id; nm.style.flex = '1';
      nm.addEventListener('click', () => ctx.emit('node:select', { id }));
      const rm = document.createElement('button'); rm.textContent = '✕';
      rm.addEventListener('click', () => ctx.picked.togglePick(id));
      row.appendChild(no); row.appendChild(nm); row.appendChild(rm);
      listEl.appendChild(row);
    });
    sum.textContent = order.length ? `合计 ${order.length} 点` : '还没勾点：单击图上的点即可勾选';
    exp.style.display = order.length ? '' : 'none';
  }

  exp.addEventListener('click', () => {
    const order = ctx.picked.pickedOrder || [];
    const task = {
      _schema: '必选点任务文件 v1：order=已勾节点（点亮顺序，含抉择由 choices 给）；导出后交 agent 重算分阶段路线，回填为 presets/ 预设。',
      order,
      choices: ctx.picked.choices || {},
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(task, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '必选点-任务文件.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  expBd.addEventListener('click', () => {
    const order = ctx.page.weightedOrder || [];
    if (!order.length) { alert('还没有可导出的点法：先在图上勾点。'); return; }
    const bd = {
      name: `我的BD-按算法${new Date().toISOString().slice(5, 10)}`,
      class: ctx['class-switch'].cls || undefined,
      ascendancy: ctx['class-switch'].asc || undefined,
      profiles: [{ name: '权重贪心', passives: { variants: [{ name: 'v1', history: order.slice() }] } }],
    };
    const blob = new Blob([JSON.stringify(bd, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${bd.name}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  btn.addEventListener('click', () => {
    box.style.display = box.style.display === 'none' ? '' : 'none';
    if (box.style.display !== 'none') render();
  });

  // 算法序号徽章：把 weightedOrder（权重贪心的点击顺序，含通路过渡点）登记成附加标记来源，
  // 每个节点一颗橙色序号徽章＋路线光晕；BD 档位来源每次覆盖自己的部分，互不挤掉
  const syncRoute = () => {
    // 算法序号始终显示（0103 用户令「序号还是要的」）：权重贪心的点击顺序，橙色徽章与 BD 档位徽章按槽位错开
    const order = ctx.page.weightedOrder || [];
    ctx.marks.addExtraSource(order.length ? { ids: order, color: '#e67e22', num: id => order.indexOf(id) + 1 } : null);
    ctx.marks.renderOverlays();
  };
  ctx.on('picked:change', () => { syncRoute(); if (box.style.display !== 'none') render(); });

  box.appendChild(head); box.appendChild(listEl); box.appendChild(foot);
  document.body.appendChild(box);
  ctx.onReady(syncRoute);
  ctx.onReady(() => {
    const bar = document.getElementById('bar');
    if (bar) bar.insertBefore(btn, bar.firstChild);
  });
  me.menuToggle = btn;
  return me;
});
