/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：detail —— 鼠标悬停提示。
 * 选中状态存在 viewer；点空白处取消选中。页面想换悬停提示的说法，把函数交给 setTip。没有右侧面板（2026-12-09 用户令）。
 * 多选一：母节点带 choices 的，提示末尾由本模块统一加选项行（两页同一段代码，页面换提示写法不用管）。
 * 按职业切换：节点带 v 的，没选职业时提示末尾列出各职业看到的版本；选了职业后正文已经是该职业的版本，不再列。
 * 按升华切换：节点带 va 的同理（深渊巫妖）。效果文字待补：升华里数据缺文字的核心点，提示末尾标一行。
 * 属性小点（+5 任意属性）：正在看的那一档写了建议的，提示末尾加一行「建议选：力量」（问 attrs 模块）。
 * 词条里的换行照常换行显示（1214）；中文名没翻的节点名字是英文的，名字后面标「中文未译」（1214，标记由建页数据带给本模块）。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：tipEl、tipText、setTip
 * 需要：viewer（byId、adj、view、ids、select、dragging）；bd-layers（optional）；picked（optional）；class-switch（optional）；attrs（optional）
 * 监听：node:select、node:click
 * 发：无
 */
Trees.module({
  name: 'detail',
  gives: ['tipEl', 'tipText', 'setTip'],
  inject: { viewer: ['byId', 'adj', 'view', 'ids', 'select', 'dragging'], 'bd-layers': 'optional', picked: 'optional', 'class-switch': 'optional', attrs: 'optional' },
  listens: ['node:select', 'node:click'],
  emits: [],
}, function (ctx) {
  const me = {};
  let tipFormatter = null;                                  // 页面换上来的悬停提示写法
  const byId = ctx.viewer.byId, adj = ctx.viewer.adj, view = ctx.viewer.view;
  const TN = ['小点', '核心', '基石', '专精／珠宝孔'];
  const br = x => String(x).replace(/\n/g, '<br>');       // 词条里的换行（建页时已把客户端的分行记号换成真换行）在提示里也换行
  const untr = n => n.untranslated ? '<span style="color:#e0a030">（中文未译）</span>' : '';   // 中文名没翻的节点：名字是英文的，标出来
  const tip = document.createElement('div');
  tip.style.cssText = 'position:fixed;z-index:20;pointer-events:none;display:none;background:rgba(10,10,10,.95);' +
    'border:1px solid #6a5acd;border-radius:6px;padding:8px 10px;max-width:320px;font-size:12.5px;color:#ddd';
  document.body.appendChild(tip);
  me.tipEl = tip;

  // 悬停提示的文字：页面给了 tipHtml 就用它，否则用默认写法（名字、类型、属于哪几档、前两条效果、操作说明）
  // 多选一的选项行：◉ 已选 ○ 未选；已点没选时提示去选。母节点没带 choices 就不出这一行
  function choiceLine(id) {
    const list = (byId[id] || {}).choices;
    if (!list || !list.length) return '';
    const pk = ctx.picked, on = pk && pk.picked.has(id), chosen = pk && pk.choices[id];
    const names = list.map(o => `<span style="color:${o.id === chosen ? '#7fff00' : '#bbb'}">${o.id === chosen ? '◉' : '○'}${o.n}</span>`).join(' ');
    const head = on ? (chosen ? '已选：' : '<span style="color:#f66">未选项：</span>') : '选项（点后 N 选 1）：';
    const pickedOpt = list.find(o => o.id === chosen);
    return `<div style="margin-top:5px;color:#9acd32">${head}${names}</div>`
      + (pickedOpt && pickedOpt.s && pickedOpt.s.length ? `<div style="color:#ddd">▸ ${br(pickedOpt.s[0])}</div>` : '')
      + (on ? '<div style="color:#5a5a5a;font-size:11.5px">Shift＋单击＝换下一项</div>' : '');
  }
  // 按职业切换的版本行：决斗者 攻击伤害（攻击伤害提高 10%）　佣兵 投射物伤害（…）。
  // 节点没带 v、已经选了职业、或各职业的版本与默认一行一字不差（如 护甲和闪避）就不出
  // 按升华切换（节点带 va）同理：BD 没写那个升华时列出（深渊巫妖 撕裂血肉（…）），写了以后正文已是那一行
  function variantLine(id) {
    const n = byId[id] || {}, cs = ctx['class-switch'] || {};
    let out = '';
    const v = n.v;
    if (v && !cs.cls && !Object.values(v).every(x => x[0] === n.n && x[1].join('|') === (n.s || []).join('|'))) {
      const zh = ctx.data.classNames || {};
      const one = c => `${zh[c] || c} ${v[c][0]}${v[c][1] && v[c][1][0] ? `（${br(v[c][1][0])}）` : ''}`;
      out += `<div style="margin-top:5px;color:#8ab4f8">按职业不同：${Object.keys(v).map(one).join('　')}</div>`;
    }
    const a = n.va;
    if (a && !cs.asc && !Object.values(a).every(x => x[0] === n.n && x[1].join('|') === (n.s || []).join('|'))) {
      const zh = ctx.data.ascZh || {};
      const one = c => `${zh[c] || c} ${a[c][0]}${a[c][1] && a[c][1][0] ? `（${br(a[c][1][0])}）` : ''}`;
      out += `<div style="margin-top:5px;color:#8ab4f8">按升华不同：${Object.keys(a).map(one).join('　')}</div>`;
    }
    return out;
  }
  // 效果文字待补：升华里的核心点，数据里既没词条、没「获得技能」、也没有选项行（1213 数据真源实测只剩几个）。
  // 起点与小点本来就没有文字，不算；不编字，如实标出来
  function lackLine(id) {
    const n = byId[id] || {};
    if (!n.asc || n.t !== 1 || (n.s || []).length || (n.choices || []).length) return '';
    return '<div style="margin-top:5px;color:#f66">效果文字待补</div>';
  }
  // 改过的点（品红）多一句「原建议是什么」，用户知道这里是故意换的
  const attrLine = id => { if (!ctx.attrs) return ''; const to = ctx.attrs.suggestOf(id); if (!to) return '';
    const kind = ctx.attrs.kindOf(id), was = ctx.attrs.defaultOf(id);
    return `<div style="margin-top:5px;color:${ctx.attrs.COLORS[kind]}">建议选：${to}${kind === 'pick' && was && was !== to ? `（原建议${was}，为配装备改的）` : ''}</div>`; };
  function tipText(id) {
    const tail = variantLine(id) + choiceLine(id) + lackLine(id) + attrLine(id);
    if (tipFormatter) return tipFormatter(id) + tail;
    const n = byId[id];
    // 这个节点属于哪几档、编号第几：问档位模块；没装那模块就没有这一行
    const L = (ctx['bd-layers'] ? ctx['bd-layers'].layerInfoOf(id) : []).map(x => `<span style="color:${x.color}">${x.name}</span>`).join(' ');
    return `<b style="color:#f4a460;font-size:14px">${n.n || '(小点)'}${untr(n)}</b>
      <span style="color:#8a8">${TN[n.t]}</span>
      ${L ? ` <span>◈ ${L}</span>` : ''}
      ${(n.s || []).slice(0, 2).map(x => `<div style="margin-top:3px;color:#ddd">▸ ${br(x)}</div>`).join('')}
      <div style="color:#5a5a5a;margin-top:5px;font-size:11.5px">单击=切换已点标记 · 已点隐藏时点击只看详情</div>${tail}`;
  }
  me.tipText = tipText;
  me.setTip = fn => { tipFormatter = fn; };   // 页面想换悬停提示的说法
  ctx.on('node:select', e => ctx.viewer.select(e.data.id));
  ctx.on('node:click', e => ctx.viewer.select(e.data.id));
  ctx.host.svg.addEventListener('click', () => {
    ctx.viewer.select(null);
  });   // 点空白处取消选中（点节点时不冒泡）

  ctx.host.svg.addEventListener('mousemove', e => {
    if (ctx.viewer.dragging) { tip.style.display = 'none'; return; }
    let best = null, bd = 1e9;
    for (const id of ctx.viewer.ids) {
      const n = byId[id];
      const sx = n.x * view.s + view.x, sy = n.y * view.s + view.y;
      const dd = (sx - e.clientX) ** 2 + (sy - e.clientY) ** 2;
      if (dd < bd) { bd = dd; best = id; }
    }
    const TH = 26 * 26 * (view.s < 0.3 ? 0.4 : 1);
    if (best && bd < TH) {
      tip.innerHTML = tipText(best);
      tip.style.left = Math.min(e.clientX + 14, window.innerWidth - 340) + 'px';
      tip.style.top = Math.min(e.clientY + 14, window.innerHeight - 140) + 'px';
      tip.style.display = 'block';
    } else tip.style.display = 'none';
  });
  ctx.host.svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; });

  return me;
});
