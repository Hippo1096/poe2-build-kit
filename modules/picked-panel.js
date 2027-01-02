/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03 */
/*
 * 模块：picked-panel —— 「我的菜单」：顶栏「☰已点」按钮开/关一个浮动清单，
 * 列出当前已勾节点（序号＋名字＋移除），底部合计点数与「⇩导出必选点」。
 * 定位＝发 node:select（flyto/详情面板自己接）；移除＝调 picked.togglePick（与单击同一通道）。
 * 导出＝把 pickedOrder 打成任务文件（含 class/ascendancy 上下文），供外部重算分阶段路线后回填。
 * 只读已有服务，不改任何旧模块。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：menuToggle
 * 需要：picked（pickedOrder、choices、togglePick）；viewer（byId）
 * 监听：picked:change
 * 发：node:select
 */
Trees.module({
  name: 'picked-panel',
  gives: ['menuToggle'],
  inject: { picked: ['pickedOrder', 'choices', 'togglePick'], viewer: ['byId'] },
  listens: ['picked:change'],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const btn = document.createElement('button'); btn.id = 'pickedPanelBtn'; btn.textContent = '☰已点';
  const box = document.createElement('div'); box.id = 'pickedPanelBox'; box.style.display = 'none';
  box.style.cssText = 'position:fixed;top:52px;left:8px;z-index:60;background:#1b1b1f;color:#eee;'
    + 'border:1px solid #555;border-radius:6px;padding:10px;width:260px;max-height:70vh;'
    + 'overflow:auto;box-shadow:0 2px 8px #000';
  const head = document.createElement('div');
  const listEl = document.createElement('div');
  const foot = document.createElement('div'); foot.style.marginTop = '8px';
  const sum = document.createElement('span');
  const exp = document.createElement('button'); exp.textContent = '⇩导出必选点'; exp.style.marginLeft = '8px';
  foot.appendChild(sum); foot.appendChild(exp);

  function render() {
    const order = ctx.picked.pickedOrder || [];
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

  btn.addEventListener('click', () => {
    box.style.display = box.style.display === 'none' ? '' : 'none';
    if (box.style.display !== 'none') render();
  });

  box.appendChild(head); box.appendChild(listEl); box.appendChild(foot);
  document.body.appendChild(box);
  ctx.onReady(() => {
    const bar = document.getElementById('bar');
    if (bar) bar.insertBefore(btn, bar.firstChild);
  });
  me.menuToggle = btn;
  ctx.on('picked:change', () => { if (box.style.display !== 'none') render(); });
  return me;
});
