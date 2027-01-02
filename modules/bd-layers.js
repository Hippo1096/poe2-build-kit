/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：bd-layers —— 多 BD 同屏：档位、合法点击序、编号、顶栏档位芯片。
 * 编号口径（2026-11-30 用户令）：开荒档＋用户已点＝已完成的底子，不编号。光晕等叠加层由 marks 画，本模块只登记来源。
 * 浏览器里记住的 BD 与当前版本的树对不上时不恢复，只留一句说明（staleNote），由 archive 模块提示给用户。
 * 按职业切换：档位带 class 的记在 LCLASS；加载 BD、换正在看的档之后请职业切换模块按它决定显示（决斗者与佣兵共用的位置两边词条不同）。
 * 升华（1213，项目 121302）：点法里的升华点不算主树点——主树的合法点击序、编号、通路都只管主树点；升华点另记在 ASCPTS（档位键 → 升华节点号），
 * 档位写的升华职业记在 LASC（档位键 → 升华英文名；Maxroll 导出件写的是编号，按建页数据的 ascNames 换成名字）。换档后请升华模块按它决定显示哪一组。
 * 属性小点建议（1213，项目 121303）：档位带的 attrs 记在 LATTRS（档位键 → {default, pick}），由 attrs 模块按「正在看的那一档」显示；这里只记、换档后通知它重画。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：refund、RAW、SEQS、SEQPOS、LNAMES、LCOLOR、LAYERS、LCLASS、LASC、ASCPTS、ASCSEQ、ASCPOS、ASCSTART、BASE、LATTRS、campKey、curLayer、visibleLayers、inL、staleNote、rebuildBD、renumber、refresh、layerInfoOf、buildChips、syncMarks、setCurLayer、hideLayers、restoreLayers
 * 需要：page（tree、pickedPath、ascStart、ascGroup）；viewer（byId、adj、startIds、edgeEls、clear、applyView、setIsoKeep）；picked（picked）；marks（setSources、renderOverlays）；bd-refund（optional）；attrs（optional）；search（optional）；seqpanel（optional）；class-switch（optional）；ascendancy（optional）
 * 监听：picked:change
 * 发：layer:change
 */
Trees.module({
  name: 'bd-layers',
  gives: ['refund', 'RAW', 'SEQS', 'SEQPOS', 'LNAMES', 'LCOLOR', 'LAYERS', 'LCLASS', 'LASC', 'LATTRS', 'ASCPTS', 'ASCSEQ', 'ASCPOS', 'ASCSTART', 'BASE', 'campKey', 'curLayer', 'visibleLayers', 'inL', 'staleNote', 'rebuildBD', 'renumber', 'refresh', 'layerInfoOf', 'buildChips', 'syncMarks', 'setCurLayer', 'hideLayers', 'restoreLayers'],
  inject: { page: ['tree', 'pickedPath', 'ascStart', 'ascGroup'], viewer:['byId', 'adj', 'startIds', 'edgeEls', 'clear', 'applyView', 'setIsoKeep'], picked: ['picked'], marks: ['setSources', 'renderOverlays'], 'bd-refund': 'optional', search: 'optional', seqpanel: 'optional', 'class-switch': 'optional', 'ascendancy': 'optional', attrs: 'optional' },
  listens: ['picked:change'],
  emits: ['layer:change'],
}, function (ctx) {
  const me = {};
  me.refund = null;
  const D = ctx.data, byId = ctx.viewer.byId, adj = ctx.viewer.adj, startIds = ctx.viewer.startIds;
  // 下面的名字与旧页面一致，基线按这些名字取
  const PALETTE = ['#ff8c1a', '#2dd4bf', '#a78bfa', '#ef4444', '#38bdf8', '#f472b6', '#a3e635', '#fbbf24'];
  const CN_PROFILE = D.names || {};
  const isTalent = id => Object.hasOwn(D.nodes, id) && !startIds.has(id);
  me.RAW = {}; me.LAYERS = {}; me.SEQS = {}; me.SEQPOS = {}; me.LNAMES = {}; me.LCOLOR = {}; me.inL = {};
  me.LCLASS = {};                                    // 档位键 → 这一档的 BD 写的职业（没写的档不在表里）
  me.LASC = {};                                      // 档位键 → 这一档的 BD 写的升华（英文名；没写的档不在表里）
  me.LATTRS = {};                                    // 档位键 → 这一档的 BD 写的属性小点建议（{default, pick}；没写的档不在表里）
  me.ASCPTS = {};                                    // 档位键 → 这一档点法里的升华节点号（花的是升华点数，不进主树编号与通路）
  me.ASCSEQ = {};                                    // 档位键 → 升华的点击序（减去开荒档已点的升华点），从 1 另编
  me.ASCPOS = {};                                    // 档位键 → {升华节点号: 第几点}
  me.ASCSTART = {};                                  // 档位键 → 该升华的起点（升华通路从这里长；起点不占点、不编号）
  const ascOf = id => (isTalent(id) && D.nodes[id].asc) || null;   // 是升华点就给出它的升华英文名
  const ascNames = new Set(Object.values(D.nodes).map(n => n.asc).filter(Boolean));   // 这棵树上有的升华
  me.BASE = new Set(); me.campKey = null; me.curLayer = null; me.visibleLayers = new Set();
  // 档位显示的隐藏/恢复（picked-panel 规划模式用）：隐藏时记住点亮了哪些，恢复时原样点回
  let savedVis = null;                                  // hideLayers 暂存的点亮档
  me.hideLayers = function () {
    savedVis = [...me.visibleLayers];
    me.visibleLayers.clear(); me.curLayer = null; me.syncMarks();
  };
  me.restoreLayers = function () {
    if (!savedVis) return;
    savedVis.forEach(k => me.visibleLayers.add(k));
    localStorage.setItem(ctx.page.tree.key + '_layers_v1', JSON.stringify([...me.visibleLayers]));
    me.curLayer = savedVis[0] || null;
    savedVis = null;
    me.syncMarks();
  };
  // 光晕、虚线环、徽章由 marks 模块画；本模块只在重画前把「点亮了哪些档」登记上去
  me.rebuildBD = function (profiles, opts) {
    me.refund = null;
    document.body.classList.remove('refund-mode');
    me.RAW = {}; me.SEQS = {}; me.LAYERS = {}; me.LNAMES = {}; me.LCOLOR = {}; me.inL = {}; me.LCLASS = {}; me.LASC = {}; me.ASCPTS = {}; me.ASCSEQ = {}; me.ASCPOS = {}; me.ASCSTART = {}; me.LATTRS = {}; me.campKey = null;
    // 第一遍：取各档节点集合，先把底子（开荒档＋用户已点）定下来，第二遍才算合法点击序。
    // 点法历史里夹着职业起点，起点不是可点的天赋，一律剔除。
    const hists = (profiles || []).map(p => p.order.filter(id => isTalent(id) && !ascOf(id)));   // 升华点另记，不进主树
    me.BASE.clear();
    hists.forEach((h, i) => { if (profiles[i].profile === 'Campaign') me.campKey = 'p' + i; });
    if (me.campKey) hists[+me.campKey.slice(1)].forEach(id => me.BASE.add(id));
    ctx.picked.picked.forEach(id => me.BASE.add(id));
    // 合法点击序只把开荒档当底子，不把用户手动标的已点当底子（1214 用户四张截图：点了「↻刷新BD」，岔口那个点没了编号、
    // 后面的点从 1 重数）。validOrder 把底子里的点当成已占据、不写进点法——用户已点一进来，固定编号就跟着少几项；
    // 而页面刚打开那次建档底子里没有用户已点（已点是建完档才恢复的），所以只有刷新这一下会变。底子照旧只管「还要点的清单」
    const ground = new Set(me.BASE);
    ctx.picked.picked.forEach(id => ground.delete(id));
    const hubs = [...new Set(Object.values(D.starts || {}))];
    (profiles || []).forEach((p, i) => {
      const k = 'p' + i;
      let hist = hists[i], algo = false;
      if (!hist.length) {                             // 点法顺序缺失：拿 alt 当终态集合，走算法
        hist = (p.alt || []).map(String).filter(id => !ascOf(id)); algo = true;
      }
      // 职业/升华上下文先落（不依赖路线）：空档位也带着上下文（0103 用户令「从零开始」＝只定职业/升华/起点，不预点节点）
      if (p.class) me.LCLASS[k] = p.class;
      if (p.attrs && typeof p.attrs === 'object') me.LATTRS[k] = p.attrs;
      // 升华：职业写成编号（Maxroll）或英文名都认；这棵树上没有的升华不当它写过。
      // 自己没有节点、借用另一组图的升华（深渊巫妖 → 巫妖）认：LASC 记它本名（面板与节点版本都按本名找），起点用借来那一组的
      if (p.ascendancy === null) me.LASC[k] = null;
      if (typeof p.ascendancy === 'string' && p.ascendancy) {
        const raw = (D.ascNames || {})[p.ascendancy] || p.ascendancy;
        const nm = ctx.page.ascGroup(raw);      // 升华归组与通路起点只由页面模块定义，这里不自己查表
        const st = ctx.page.ascStart(raw);
        if (ascNames.has(nm)) { me.LASC[k] = raw; if (st) me.ASCSTART[k] = st; }
      }
      if (!hist.length) {                             // 空档位合法：零路线（规划面板从它开始勾必选点）
        me.RAW[k] = []; me.LAYERS[k] = [];
        me.LNAMES[k] = (CN_PROFILE[p.name] || p.name || ('BD' + (i + 1)));
        me.LCOLOR[k] = PALETTE[i % PALETTE.length];
        return;
      }
      const hub = hubs.find(h => (adj[h] || []).some(x => hist.includes(x)));
      const seq = algo ? TreeAlgos.computeOrderAlgo(hist, hub || hist[0], adj, D.nodes) : TreeAlgos.validOrder(hist, ground, hubs, adj);
      me.RAW[k] = seq; me.LAYERS[k] = hist.slice();
      me.LNAMES[k] = (CN_PROFILE[p.name] || p.name || ('BD' + (i + 1))) + (algo ? ' ⚙算法' : '');
      me.LCOLOR[k] = PALETTE[i % PALETTE.length];
      hist.forEach(id => (me.inL[id] = me.inL[id] || []).push(k));
      const ascIds = (p.order || []).filter(id => ascOf(id));
      if (ascIds.length) { me.ASCPTS[k] = ascIds; ascIds.forEach(id => (me.inL[id] = me.inL[id] || []).push(k)); }
    });
    refunds.clear();
    for (const k of Object.keys(me.LAYERS)) {
      const diff = refundFor(k);
      if (diff) refunds.set(k, diff);
    }
    me.visibleLayers.clear();
    const QL = new URLSearchParams(location.search).get('layers');
    const stored = localStorage.getItem(ctx.page.tree.key + '_layers_v1');
    if (QL) QL.split(',').forEach(k => { if (me.LAYERS[k]) me.visibleLayers.add(k); });
    else if (stored) JSON.parse(stored).forEach(k => { if (me.LAYERS[k]) me.visibleLayers.add(k); });
    // 默认不点亮任何 BD 档（2026-11-26 用户令）
    me.renumber();
    // 正在看哪一档：原来那一档还在就接着看，不在（新加载的 BD）就看第一档。档位键列表必须在重算编号之后取——
    // 重算之前档位表是空的，先取会得到空列表，把「正在看」设成 undefined，通路和编号就都不画（1212 用户实测）
    const ks = Object.keys(me.SEQS);
    // 主动换到另一份分档稿时，旧文件的 p1、p2 不能套到新文件上。
    if (opts?.light && opts.reset && ks.length > 1) { me.visibleLayers.clear(); me.curLayer = ks[0]; }
    if (!me.RAW[me.curLayer]) me.curLayer = ks[0] || null;
    // 有点亮着的档、而正在看的那一档没点亮：改看第一个点亮着的（没点亮的档什么都不画，刷新完会是一片空白——1212 真机实测）
    if (me.curLayer && !me.visibleLayers.has(me.curLayer) && me.visibleLayers.size) {
      me.curLayer = Object.keys(me.LAYERS).find(k => me.visibleLayers.has(k)) || me.curLayer;
    }
    // 用户主动加载 BD（opts.light）而一档都没点亮：自动点亮正在看的那一档并记住——没点亮的档什么都不画，加载完会是空白（1212 用户实测）。
    // 页面打开时恢复记住的 BD 不走这条，点亮状态照记住的来（2026-11-26 用户令：页面默认不点亮任何 BD 档）
    if (opts && opts.light && me.curLayer && !me.visibleLayers.size) {
      me.visibleLayers.add(me.curLayer);
      localStorage.setItem(ctx.page.tree.key + '_layers_v1', JSON.stringify([...me.visibleLayers]));
    }
    me.syncMarks(); me.buildChips(); if (ctx.seqpanel) ctx.seqpanel.renderSeq(me.curLayer); ctx.viewer.applyView();
    if (ctx.attrs) ctx.attrs.render();
    followClass();
  };

  // 按职业切换的节点跟着 BD 的职业走：职业切换模块装在后面，页面刚打开那一轮这里拿不到它，由它自己装完后来问
  function followClass() { if (ctx['class-switch']) ctx['class-switch'].followBd(); if (ctx.ascendancy) ctx.ascendancy.followBd(); }
  // 切换「当前看哪一档」：本模块记下，再让顺序面板重画（面板的下拉框改选时走这里）；职业也按新一档来
  const refunds = new Map();   // 目标档 → 需要退点的相邻档差异；没有退点就没有入口
  const snapshot = key => ({ key, main:me.LAYERS[key], asc:me.ASCPTS[key] || [], start:me.ASCSTART[key],
    attrs:me.LATTRS[key], hub:D.starts?.[me.LCLASS[key]] });
  // 只在换稿时计算一次；手动已点的变化不影响相邻两档的差集。
  function refundFor(k) {
    const keys = Object.keys(me.LAYERS), i = keys.indexOf(k);
    if (i < 1 || !ctx['bd-refund']) return null;
    const diff = ctx['bd-refund'].compare(snapshot(keys[i-1]),snapshot(k));
    return diff.main.length || diff.asc.length ? diff : null;
  }
  me.setCurLayer = function (key, solo = false) {
    const isRefund = key.startsWith('refund:');
    const to = isRefund ? key.slice(7) : key;
    const keys = Object.keys(me.LAYERS), i = keys.indexOf(to);
    const diff = isRefund && refunds.get(to);
    if (i < 0 || (isRefund && !diff)) return;
    me.refund = isRefund ? { ...diff, returnTo: me.refund?.returnTo || me.curLayer } : null;
    document.body.classList.toggle('refund-mode',isRefund);
    // 洗点时显示来源职业/升华，不把退点当成独立天赋树。
    me.curLayer = isRefund ? keys[i-1] : to;
    // 只有下拉框主动单选才改变可见集合；普通切换焦点不能点亮隐藏档。
    if (!isRefund && solo) {
      me.visibleLayers.clear();
      me.visibleLayers.add(to);
      localStorage.setItem(ctx.page.tree.key + '_layers_v1', JSON.stringify([...me.visibleLayers]));
    }
    me.syncMarks(); followClass();
    if (ctx.seqpanel) ctx.seqpanel.renderSeq(me.curLayer);
    if (ctx.attrs) ctx.attrs.render();
    ctx.viewer.applyView();
  };

  // 编号固定（1213 用户令，原口径「编号＝合法点击序减去底子」作废）：一个点的编号＝它在这一档点法里的位置。
  // 为什么：用户手动点掉已点之后编号不能跳，这样他跟 agent 说「第 37 点」对得上同一个点；递进的几档里同一个点也是同一个号。
  // SEQPOS＝固定编号（这一档的全部点）；SEQS＝还要点的清单（扣掉底子：开荒档已点＋用户已点），芯片上的「+N」与面板列表用它
  me.renumber = function () {
    me.BASE.clear();
    if (me.campKey) me.LAYERS[me.campKey].forEach(id => me.BASE.add(id));
    ctx.picked.picked.forEach(id => me.BASE.add(id));
    me.SEQS = {};
    for (const k in me.SEQPOS) delete me.SEQPOS[k];
    for (const k in me.RAW) {
      me.SEQS[k] = me.RAW[k].filter(id => !me.BASE.has(id));
      me.SEQPOS[k] = {}; me.RAW[k].forEach((id, i) => { me.SEQPOS[k][id] = i + 1; });
    }
    // 升华另编一套号（与主树同一口径，但两套号各数各的）：编号＝在这一档升华点法里的位置；还要点的清单扣掉开荒档已点的升华点
    me.ASCSEQ = {}; me.ASCPOS = {};
    const ascBase = new Set(me.campKey ? me.ASCPTS[me.campKey] || [] : []);
    for (const k in me.ASCPTS) {
      me.ASCSEQ[k] = me.ASCPTS[k].filter(id => !ascBase.has(id));
      me.ASCPOS[k] = {}; me.ASCPTS[k].forEach((id, i) => { me.ASCPOS[k][id] = i + 1; });
    }
  };
  // 已点变了：还要点的清单变了，芯片、面板要跟着变（编号不变）；顶栏计数也重写
  me.refresh = function () {
    if (!Object.keys(me.RAW).length) return;
    me.renumber(); me.syncMarks(); me.buildChips(); if (ctx.seqpanel) ctx.seqpanel.renderSeq(me.curLayer);
    if (ctx.search) ctx.search.updateCount();
    ctx.emit('layer:change', { keys: Object.keys(me.LAYERS) });
  };
  ctx.on('picked:change', me.refresh);

  // 详情面板里「属于哪几档、编号第几」
  me.layerInfoOf = id => (me.inL[id] || []).map(k => ({ name: me.LNAMES[k], color: me.LCOLOR[k], num: (me.SEQPOS[k] || {})[id] || (me.ASCPOS[k] || {})[id] }));

  // 登记光晕来源并让 marks 模块重画：每个点亮的档一层彩色光晕，核心与基石带虚线环，编了号的带序号。
  // 通路线和编号徽章都只给「左侧面板正在看的那一档」（1212 用户点面板里波次 3 的第 3 项，跳到的点上却摆着波次 2 的「1」）：
  // 原先所有点亮的档各标各的，几个编号围着节点分角度摆。现在别的点亮的档只留光晕。颜色＝该档的颜色；那一档没点亮就不画通路、不标编号。
  // 用户手动标的已点通路线（粉色）样式规则在后，同一条件下盖过 BD 通路线
  me.syncMarks = function () {
    if (me.refund) {
      ctx.marks.setSources(ctx['bd-refund'].sources(me.refund));
      ctx.marks.renderOverlays();
      for (const edge of ctx.viewer.edgeEls) edge.classList.remove('bdpath');
      document.body.style.setProperty('--bdc', '');
      return;
    }
    const cur = me.curLayer && me.visibleLayers.has(me.curLayer) && me.LAYERS[me.curLayer] ? me.curLayer : null;
    // 主树各档一层光晕；升华是单独的一段，带升华点的档另记一层（编号另编一套，从该升华的起点走）
    ctx.marks.setSources([].concat(
      Object.keys(me.LAYERS).filter(k => me.visibleLayers.has(k)).map(k => ({
        ids: me.LAYERS[k], color: me.LCOLOR[k], ring: true, num: id => (k === cur && me.SEQPOS[k][id]) || 0 })),
      Object.keys(me.ASCPTS).filter(k => me.visibleLayers.has(k) && me.ASCSEQ[k].length).map(k => ({
        ids: me.ASCPTS[k], color: me.LCOLOR[k], ring: true, num: id => (k === cur && me.ASCPOS[k][id]) || 0 }))));
    ctx.marks.renderOverlays();
    ctx.viewer.setIsoKeep([...ctx.picked.picked, ...Object.keys(me.inL)]);   // BD 里用到的孤点照常显示
    const edges = cur ? ctx.page.pickedPath(new Set(me.LAYERS[cur]), me.RAW[cur], { startIds, adj }) : new Set();
    // 升华是单独的一段：从该升华的起点长树，花的是升华点数；通路与主树的并成一张表
    if (cur && me.ASCSTART[cur] && me.ASCSEQ[cur] && me.ASCSEQ[cur].length) {
      for (const e of TreeAlgos.growTree(me.ASCSEQ[cur], () => me.ASCSTART[cur], adj, { blocked: startIds, rootless: false })) edges.add(e);
    }
    // 通路集合里一条边正反两个方向都记；底图上的连线只按一个固定方向记，所以要两头都问
    for (const e of ctx.viewer.edgeEls) {
      const k = e.dataset.a + '|' + e.dataset.b;
      e.classList.toggle('bdpath', edges.has(k) || edges.has(e.dataset.b + '|' + e.dataset.a));
    }
    document.body.style.setProperty('--bdc', cur ? me.LCOLOR[cur] : '');
  };

  me.buildChips = function () {
    const box = document.getElementById('chips'); if (!box) return;
    ctx.viewer.clear(box);
    Object.keys(me.LAYERS).forEach(k => {
      // 有实际退点才在对应两档之间插入按钮。再点一次恢复原焦点，不改已点或原叠加集合。
      const diff = refunds.get(k);
      if (diff) {
        const active = me.refund?.to === k;
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.refund = k;
        button.className = 'chip' + (active ? ' on' : '');
        button.setAttribute('aria-pressed', String(active));
        button.style.cssText = 'border-color:#ff646e;white-space:normal;' + (active ? 'background:#8a2835;color:white' : 'color:#ff919b');
        button.textContent = `洗点 ${me.LNAMES[diff.from]} → ${me.LNAMES[k]} · ${diff.main.length + diff.asc.length} 点`;
        button.onclick = () => me.setCurLayer(active ? me.refund.returnTo : 'refund:' + k);
        box.appendChild(button);
      }
      const ch = document.createElement('span');
      ch.className = 'chip' + (!me.refund && me.visibleLayers.has(k) ? ' on' : ''); ch.dataset.l = k;
      ch.innerHTML = `<span class="sw" style="background:${me.LCOLOR[k]}"></span>${me.LNAMES[k]} ${me.SEQS[k].length ? '+' + me.SEQS[k].length : '✓已点完'}${me.ASCSEQ[k] && me.ASCSEQ[k].length ? '＋升华' + me.ASCSEQ[k].length : ''}`;
      ch.onclick = () => {
        if (me.refund) { me.setCurLayer(k, true); return; }
        const now = !ch.classList.contains('on');
        ch.classList.toggle('on', now);
        if (now) me.visibleLayers.add(k); else me.visibleLayers.delete(k);
        localStorage.setItem(ctx.page.tree.key + '_layers_v1', JSON.stringify([...me.visibleLayers]));
        // 点亮哪档，面板就切到哪档，「正在看」也必须是哪档（原来只重画面板、没登记「正在看」，通路和编号跟着的还是旧档——1212 用户实测）。
        // 叠加层要走 syncMarks 重登记来源，光晕的编号才会换
        if (now) me.setCurLayer(k); else { me.syncMarks(); ctx.viewer.applyView(); }
      };
      box.appendChild(ch);
    });
  };

  // 启动：浏览器里记过 BD 就用记下的那份；没有就用内嵌的档位列表。
  // 记下的那份必须是给当前版本的树写的（每个点都从职业起点走得通），否则不恢复——换版本后旧点法会原样显示成一套编号从别处开始的档位（1212 实证）
  let bootProfiles = Array.isArray(D.builds) ? D.builds : [];
  try {
    const s = localStorage.getItem('bdmap_profiles_v1');
    if (s) {
      const remembered = JSON.parse(s);
      const stale = remembered.filter(p => TreeAlgos.unreachable((p.order || []).filter(id => !ascOf(id)), startIds, adj).length);
      if (stale.length) me.staleNote = `浏览器里记住的 BD（${stale.map(p => p.name).join('、')}）是旧版本树的点法，没有加载。请在「📂加载BD」里重新选一份`;
      else bootProfiles = remembered;
    }
  } catch (e) { /* 忽略坏数据 */ }
  me.rebuildBD(bootProfiles);
  ctx.onReady(() => { me.buildChips(); if (ctx.seqpanel) ctx.seqpanel.renderSeq(me.curLayer); if (ctx.search) ctx.search.updateCount(); });   // 等顺序面板建好再画第一屏

  return me;
});
