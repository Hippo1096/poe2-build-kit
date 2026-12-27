/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：atlas-stages —— 异界页分阶段方案：左侧面板、阶段虚线环、推荐通路亮金线、点法编号、图例、顶栏「☰面板」。
 * 读计算工具的存档 DATA.plan，只用「复用」一种走法（一个点都不退）：0.5 起游戏取消了异界点退款，「自由」走法在游戏里执行不了（1209 查实），页面不再提供。
 * 2026-12-10 起按树分开（用户定「先按点不跨树办」）：异界是一个主树加几个玩法自己的小树，各树的点数不通用——
 * 点数分开报、不加总；每棵树自己编号（主树白色、小树青色）；小树提示「打这个玩法才给点」。拆树与先后都在计算工具里算好（存档每阶段的 trees）。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：mode、refreshStage、renderStages、leftWidth、seqToggle
 * 需要：viewer（byId、adj、el、clear、view、applyView、edgeEls）；detail（setTip）；page（tree）
 * 监听：view:change
 * 发：node:select
 */
Trees.module({
  name: 'atlas-stages',
  gives: ['mode', 'refreshStage', 'renderStages', 'leftWidth', 'seqToggle'],
  inject: { viewer: ['byId', 'adj', 'el', 'clear', 'view', 'applyView', 'edgeEls'], detail: ['setTip'], page: ['tree'] },
  listens: ['view:change'],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const D = ctx.data, byId = ctx.viewer.byId;
  const TN = { keystone: '基石', notable: '核心', mastery: '专精', small: '小点' };
  const TN2 = ['小点', '核心', '基石', '专精'];
  const R = D.radii;
  me.mode = '复用';                                   // 固定：现行版本异界不能洗点
  let stageSel = D.stages.length - 1;                 // 当前看累计到第几阶段（默认最后一阶段＝完整路线）
  const stageOf = {};                                 // 节点 → 第几阶段（从 0 数）
  D.stages.forEach((s, i) => s.ids.forEach(id => { if (!(id in stageOf)) stageOf[id] = i; }));

  const ringG = ctx.viewer.el('g', {}), badgeG = ctx.viewer.el('g', {});
  let rings = [], badges = [];
  // 虚线环：阶段关键节点一圈
  for (const id in stageOf) {
    const n = byId[id]; if (!n) continue;
    const r = ctx.viewer.el('circle', { class: 'ring' });
    r.dataset.stage = stageOf[id]; r.dataset.id = id;
    ringG.appendChild(r); rings.push([r, n]);
  }
  function stages() { return D.plan.modes[me.mode].stages; }
  // 异界是一个主树加几个玩法自己的小树，各树的点数不通用（0.5 起每种玩法单独发自己那棵树的点），所以：
  // 点数按树分开报、编号按树各自从 1 编起、不把几棵树的点加成一个数。
  const parts = s => s.trees || [{ root: 'main', name: '主树', add: s.add_order, points: s.points }];   // 旧存档没有按树拆开的结果时，当成一棵
  const mainRoot = parts(stages()[stages().length - 1])[0].root;                                        // 点数最多那棵＝主树
  const treeOf = {};                                    // 节点 → 它在哪棵树（名字）
  for (const s of stages()) for (const p of parts(s)) for (const id of p.add) treeOf[id] = p.name;
  const subColor = '#7cc7cf';
  // 累计到第 k 阶段的点法顺序：前面各阶段加过的点，只要还在这一阶段的通路上就留着号；每棵树自己编号
  function routeUpTo(k) {
    const st = stages(), tree = new Set(st[k].tree.flat());
    const seen = new Set(), count = {}, order = [];
    for (let i = 0; i <= k; i++) for (const p of parts(st[i])) for (const id of p.add)
      if (tree.has(id) && !seen.has(id)) {
        seen.add(id); count[p.root] = (count[p.root] || 0) + 1;
        order.push({ id, num: count[p.root], sub: p.root !== mainRoot });
      }
    return order;
  }
  function refreshStage() {
    const st = stages(), k = Math.min(stageSel, st.length - 1);
    const gold = new Set(st[k].tree.map(e => e[0] + '|' + e[1]).concat(st[k].tree.map(e => e[1] + '|' + e[0])));
    for (const e of ctx.viewer.edgeEls) e.classList.toggle('seq', gold.has(e.dataset.a + '|' + e.dataset.b));
    ctx.viewer.clear(badgeG); badges = [];
    for (const o of routeUpTo(k)) {
      const n = byId[o.id]; if (!n) continue;
      const t = ctx.viewer.el('text', { 'text-anchor': 'middle', class: 'seqnum' + (o.sub ? ' seqsub' : '') });
      t.textContent = o.num;
      t.dataset.id = o.id; t.dataset.tree = treeOf[o.id];          // 记下是哪个节点、在哪棵树（小树的编号会与主树重号，靠这个区分）
      badgeG.appendChild(t); badges.push([t, n]);
    }
    ctx.viewer.applyView();
  }
  // 环与编号的位置大小随视图变（屏幕上恒定大小）
  function layout() {
    const v = ctx.viewer.view;
    for (const [r, n] of rings) {
      r.setAttribute('cx', n.x); r.setAttribute('cy', n.y);
      r.setAttribute('r', R[n.t] + 6 / v.s); r.setAttribute('fill', 'none');
      r.setAttribute('stroke', D.stages[+r.dataset.stage].color);
      r.setAttribute('stroke-width', 2); r.setAttribute('stroke-dasharray', '5 4');
    }
    for (const [t, n] of badges) {
      t.setAttribute('x', n.x); t.setAttribute('y', n.y - (n.t === 0 ? 8 : 16) / v.s);
      t.setAttribute('font-size', Math.max(14, 14 / v.s));
    }
  }
  ctx.on('view:change', layout);

  // ---- 左侧面板 ----
  const sp = document.createElement('div'); sp.id = 'sp';
  sp.style.cssText = 'position:fixed;left:10px;top:52px;bottom:210px;width:230px;z-index:11;' +
    'background:rgba(15,15,15,.93);border:1px solid #444;border-radius:6px;overflow-y:auto;padding:6px 0';
  document.body.appendChild(sp);
  const label = id => (byId[id] ? (byId[id].n || byId[id].s[0] || '小点') : id).slice(0, 14);
  function renderPanel() {
    const st = stages();
    const last = st[st.length - 1], all = parts(last);
    const hasTrees = !!last.trees;
    // 各树的点数不通用，不能相加：分开报
    const tally = s => parts(s).filter(p => p.points > 0).map(p => `${p.name} ${p.points} 点`).join(' · ');
    sp.innerHTML = `<div style="padding:4px 10px;color:#9ab;font-size:11.5px;border-bottom:1px solid #333">分阶段方案（计算工具算好存档）</div>
      ${hasTrees
        ? `<div style="padding:3px 10px;color:#bbb;font-size:11.5px">最终：${tally(last)}。<span style="color:#7cc7cf">各树的点不通用，不能相加</span>；每棵树自己编号（小树青色）。全程不退点。</div>`
        : `<div style="padding:2px 10px;color:#666;font-size:11px">最终 ${D.plan.modes[me.mode].final_points} 点，全程不退点（现行版本异界点不能洗）。</div>`}` +
      st.map((s, i) => `<div class="stghdr${i === stageSel ? ' on' : ''}" data-k="${i}" style="padding:5px 10px;cursor:pointer;border-top:1px solid #333;background:${i === stageSel ? '#181820' : 'transparent'}">
        <b style="color:${s.color}">第 ${i + 1} 阶</b> <span style="color:#bbb;font-size:12px">${s.stage.replace(/^P\d\s*/, '')}</span></div>
      ${hasTrees
        ? `<div style="padding:1px 10px 4px;color:#9ab;font-size:11.5px">这一阶段后：${tally(s)}</div>` +
          parts(s).filter(p => p.add.length).map(p => {
            const sub = p.root !== mainRoot, c = sub ? subColor : '#ddd';
            return `<div style="padding:4px 10px 1px;font-size:12px;color:${c}"><b>${p.name}</b> ` +
              `<span style="color:#9ab;font-size:11.5px">加 ${p.add.length} 点，累计 ${p.points}${p.targets ? `，本阶段目标 ${p.targets} 个` : ''}</span></div>` +
              (sub ? `<div style="padding:0 10px 1px;color:#7cc7cf;font-size:11px">这棵树的点只有打这个玩法才给，想打的时候再点</div>` : '') +
              p.add.map((id, j) => `<div class="seqrow" data-id="${id}" style="padding:2px 10px;cursor:pointer;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:${c};display:inline-block;min-width:26px">${p.points - p.add.length + j + 1}</span> <span style="color:#bbb">${label(id)}</span></div>`).join('');
          }).join('')
        : `<div style="padding:1px 10px 4px;color:#9ab;font-size:11.5px">这一阶段：加 ${s.add_order.length} 点${s.remove_order.length ? `，退 ${s.remove_order.length} 点` : ''}</div>
      ${s.add_order.map(id => `<div class="seqrow" data-id="${id}" style="padding:2px 10px;cursor:pointer;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:#8f8">＋</span> <span style="color:#bbb">${label(id)}</span></div>`).join('')}
      ${s.remove_order.map(id => `<div class="seqrow" data-id="${id}" style="padding:2px 10px;cursor:pointer;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:#ff8da1">－</span> <span style="color:#d9a0a8">${label(id)}</span></div>`).join('')}`}`).join('');
    if (sp.querySelectorAll) sp.querySelectorAll('.stghdr').forEach(d => d.addEventListener('click', () => {
      stageSel = +d.dataset.k; renderPanel(); refreshStage();
    }));
    if (sp.querySelectorAll) sp.querySelectorAll('.seqrow').forEach(d => d.addEventListener('click', () => ctx.emit('node:select', { id: d.dataset.id })));
  }
  me.renderStages = renderPanel;
  me.refreshStage = refreshStage;
  // 收拢/展开（顶栏按钮，状态记忆；与主树页一致）
  const toggle = document.createElement('span'); toggle.id = 'seqtoggle'; toggle.className = 'chip';
  toggle.title = '展开/收拢左侧分阶段面板'; toggle.textContent = '☰面板';
  function setSeqPanel(show) {
    sp.style.display = show ? '' : 'none';
    localStorage.setItem(ctx.page.tree.key + '_seqpanel_v1', show ? '1' : '0');
    toggle.classList.toggle('on', show);
  }
  toggle.onclick = () => setSeqPanel(sp.style.display === 'none');
  if (localStorage.getItem(ctx.page.tree.key + '_seqpanel_v1') === '0') setSeqPanel(false); else toggle.classList.add('on');
  me.leftWidth = () => sp.style.display === 'none' ? 10 : 250;
  me.seqToggle = toggle;

  // ---- 左下角图例：逐阶段显隐虚线环 ----
  const lg = document.createElement('div'); lg.id = 'lg';
  lg.style.cssText = 'position:fixed;left:10px;bottom:30px;z-index:11;background:rgba(15,15,15,.92);' +
    'border:1px solid #444;border-radius:6px;padding:8px 12px;font-size:12.5px';
  lg.innerHTML = '<div style="color:#9ab;margin-bottom:4px">推荐路线（攻略共识，非官方）·点击显隐虚线环</div>' +
    (stages()[0].trees ? '<div style="color:#7cc7cf;margin-bottom:4px">编号：主树与各小树各自从 1 编起，各树的点不通用</div>' : '') +
    D.stages.map((s, i) => `<div data-i="${i}" style="cursor:pointer;margin:2px 0"><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${s.color};margin-right:6px"></span>第${i + 1}阶 ${s.name.replace(/^P\d\s*/, '')}（${s.ids.length}点）</div>`).join('');
  document.body.appendChild(lg);
  if (lg.querySelectorAll) lg.querySelectorAll('[data-i]').forEach(d => d.addEventListener('click', () => {
    const i = +d.dataset.i, hide = d.dataset.off !== '1';
    d.dataset.off = hide ? '1' : ''; d.style.opacity = hide ? .35 : 1;
    rings.forEach(([r]) => { if (+r.dataset.stage === i) r.style.display = hide ? 'none' : ''; });
  }));

  // ---- 悬停提示的文字（交给 detail 模块去显示）----
  const stageLine = id => stageOf[id] === undefined ? '' :
    `<span style="color:${D.stages[stageOf[id]].color}"> ◈ 第 ${stageOf[id] + 1} 阶</span>`;
  // 不在主树上的节点（玩法自己的小树）：提示它的点与主树不通用
  const mainName = parts(stages()[stages().length - 1])[0].name;
  const treeLine = id => treeOf[id] && treeOf[id] !== mainName
    ? `<div style="color:#7cc7cf;margin-top:2px">◈ ${treeOf[id]}（点数与主树不通用，打这个玩法才给点）</div>` : '';
  ctx.detail.setTip(id => {
    const n = byId[id];
    const conns = (ctx.viewer.adj[id] || []).map(x => byId[x] ? (byId[x].n || '(小点)') : x).join('、');
    return `<b style="color:#f4a460;font-size:14px">${n.n || '(未命名节点)'}</b>
      <span style="color:#8a8"> ${TN2[n.t]}</span>${stageLine(id)}${treeLine(id)}
      ${conns ? `<div style="color:#7cc7cf;margin:4px 0 2px">连接 ${conns}</div>` : ''}
      ${(n.s || []).slice(0, 2).map(x => `<div style="margin-top:3px;color:#ddd">▸ ${String(x).replace(/\n/g, '<br>')}</div>`).join('')}
      <div style="color:#5a5a5a;margin-top:5px;font-size:11.5px">单击=切换已点标记 · 已点隐藏时点击只看详情</div>`;
  });

  ctx.onReady(() => { refreshStage(); renderPanel(); });

  return me;
});
