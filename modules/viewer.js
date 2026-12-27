/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：viewer —— 底图（连线、轮盘图案、职业入口、节点）、缩放平移、选中红圈，并维护连接数与共用的画元素函数。
 * 画法与旧页面逐项相同（半径、类名、次序），基线 tests/baseline 是对照标准。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：byId、ids、adj、startIds、view、dragging、selected、select、nodeEls、edgeEls、startIconEls、setStartIcon、el、clear、applyView、setIsoKeep、setHidden
 * 需要：无
 * 监听：picked:change
 * 发：view:change、node:enter、node:leave、node:click
 * 另管：不连线的点（数据里一个邻居都没有的节点：涂油天赋、涂油给的珠宝插口、任务奖励）不画在树上、搜不到；已点进去的、BD 里用到的照常显示（setIsoKeep 由已点／档位模块登记）
 * 整批隐藏（setHidden，由升华模块登记）：这一批节点和沾着它们的连线都不画、搜不到，用来只显示当前升华的那一组升华节点
 */
Trees.module({
  name: 'viewer',
  gives: ['byId', 'ids', 'adj', 'startIds', 'view', 'dragging', 'selected', 'select', 'nodeEls', 'edgeEls', 'startIconEls', 'setStartIcon', 'el', 'clear', 'applyView', 'setIsoKeep', 'setHidden'],
  listens: ['picked:change'],
  emits: ['view:change', 'node:enter', 'node:leave', 'node:click'],
}, function (ctx) {
  const me = {};
  const NS = 'http://www.w3.org/2000/svg';
  const D = ctx.data;
  const svg = ctx.host.svg, g = ctx.host.root;
  const startIds = new Set(Object.values(D.starts));
  const byId = {};
  // 节点先后：异界页由建页时给定（数字号进对象后会按号码重排）；主树页沿用对象次序，与旧页相同
  for (const id of (D.order || Object.keys(D.nodes))) if (!startIds.has(id)) byId[id] = Object.assign({ id }, D.nodes[id]);
  // 节点号是数字串，对象的键会被浏览器按号码重排。要按数据给的先后遍历时用这个数组（搜索命中顺序、悬停取最近点）
  // 升华根（root＝通路锚点不是天赋点）也不进搜索/悬停最近点（1220 用户指正「这个点不应该是一个可点的点」）
  me.ids = (D.order || Object.keys(D.nodes)).filter(id => !startIds.has(id) && !(D.nodes[id] && D.nodes[id].root));
  me.byId = byId;
  me.startIds = startIds;
  me.nodeEls = {};
  me.view = { s: 1, x: 0, y: 0 };
  me.dragging = false;
  // 邻接：全部连线（含职业入口连线），用于路径搜索与「连接数」
  const adj = {};
  for (const [a, b] of D.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  me.adj = adj;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    (parent || g).appendChild(e);
    return e;
  }
  me.el = el;
  me.clear = el => { while (el.firstChild) el.removeChild(el.firstChild); };

  // 连线：职业入口的连线用于路径搜索，不画
  me.edgeEls = [];
  for (const [a, b, path] of D.edges) {
    if (!path) continue;
    const edge = el('path', { class: 'edge', d: path });
    edge.dataset.a = a; edge.dataset.b = b;
    me.edgeEls.push(edge);
  }
  // 头像→升华根的连接线（ascLinks）：只画不进邻接（寻路不串升华区）；端点挂在节点上，
  // 升华模块整批隐藏别组时 setHidden 按端点把别组的连接线一并藏掉（1220 用户令「升华树接上头像起点」）
  for (const [a, b, path] of (D.ascLinks || [])) {
    if (!path) continue;
    const edge = el('path', { class: 'edge', d: path });
    edge.dataset.a = a; edge.dataset.b = b;
    me.edgeEls.push(edge);
  }
  // 轮盘中心图案与职业入口：菱形，没有点击目标
  function marker(id, n, kind) {
    const r = kind === 'wheel-art' ? 12 : 20;
    const m = el('path', { class: kind, d: `M ${n.x} ${n.y - r} l ${r} ${r} l ${-r} ${r} l ${-r} ${-r} Z` });
    m.dataset.id = id;
  }
  for (const id in D.decorations) marker(id, D.decorations[id], 'wheel-art');
  for (const id of startIds) marker(id, D.nodes[id], 'class-start');
  // 节点：半径随页面走（主树 9/15/22/12，异界树 11/20/26/17，由建页时放进数据）
  const TN = ['small', 'notable', 'keystone', 'mastery'];
  const R = D.radii || [9, 15, 22, 12];
  for (const id in byId) {
    const n = byId[id];
    const c = el('circle', { class: 'node ' + TN[n.t], r: R[n.t], cx: n.x, cy: n.y });
    c.dataset.id = id;
    if (!n.root) {                                       // 升华根只画不响应：不可点、无悬停详情
      c.addEventListener('click', e => {
        e.stopPropagation();
        if (!e.detail || e.detail === 1) ctx.emit('node:click', { id, shift: e.shiftKey });
      });
      c.addEventListener('mouseenter', () => ctx.emit('node:enter', { id }));
      c.addEventListener('mouseleave', () => ctx.emit('node:leave', { id }));
    }
    me.nodeEls[id] = { el: c, r: R[n.t] };
  }
  // 职业入口头像（1220 用户令）：客户端解包的官方职业插画盖在菱形入口上。6 个入口位 12 个职业两两共用，
  // 显示哪个＝class-switch 的当前职业（setStartIcon 由它喊）；没选职业时显示共用对里名字靠前的那个。
  me.startIconEls = {};                              // startId → { el, names: [类名...] }
  if (D.classIcons) {
    const byStart = {};                              // startId → [类名...]
    for (const cname in D.starts) (byStart[D.starts[cname]] = byStart[D.starts[cname]] || []).push(cname);
    for (const id of startIds) {
      const names = (byStart[id] || []).sort();
      const uri = D.classIcons[names[0]];
      if (!uri) continue;
      const half = 34;
      const img = el('image', { class: 'start-ico', href: uri, x: D.nodes[id].x - half, y: D.nodes[id].y - half, width: half * 2, height: half * 2 });
      me.startIconEls[id] = { el: img, names };
    }
    me.setStartIcon = function (cls) {
      for (const id in me.startIconEls) {
        const o = me.startIconEls[id];
        const pick = o.names.includes(cls) ? cls : o.names[0];
        o.el.setAttribute('href', D.classIcons[pick]);
      }
    };
  }
  // 不连线的点：数据里一个邻居都没有——涂油天赋、涂油给的珠宝插口、任务奖励，都不是玩家在树上点出来的，
  // 所以不画在树上，也搜不到（1212 用户令「不是我手动点的，不必做在天赋树上」；此前它们画成一颗颗孤零零的小圆，像树断了线）。
  // 例外：已点进去的、BD 里用到的照常显示，登记在 isoKeep 里
  const allIds = me.ids.slice();                  // 不连线的点以外的全部节点，setHidden 按它重排搜索范围
  const lone = new Set(me.ids.filter(id => !(adj[id] || []).length));
  me.ids = me.ids.filter(id => !lone.has(id));            // 搜索、悬停取最近点都按这个范围，它们就不在内
  const isoKeep = new Set();
  me.setIsoKeep = ids => { isoKeep.clear(); ids.forEach(id => isoKeep.add(id)); };
  // 已点模块是先重画、后通知，所以这里登记完要再画一次
  ctx.on('picked:change', e => { me.setIsoKeep(e.data.picked); applyView(); });
  // 整批隐藏：登记一批节点号，它们和沾着它们的连线都不画，也从搜索范围里拿掉。数组原地改，别处存下的引用照样有效
  const searchIds = me.ids, hidden = new Set();
  me.setHidden = set => {
    hidden.clear(); set.forEach(id => hidden.add(id));
    searchIds.length = 0; allIds.filter(id => !lone.has(id) && !hidden.has(id)).forEach(id => searchIds.push(id));
    for (const e of me.edgeEls) e.classList.toggle('iso', hidden.has(e.dataset.a) || hidden.has(e.dataset.b));
    applyView();
  };

  // ---- 视图：缩放平移。初始视图把整棵树放进窗口 ----
  const view = me.view;
  const [x0, y0, x1, y1] = D.bounds;
  (function fit() {
    const pad = 200, minX = x0 - pad, maxX = x1 + pad, minY = y0 - pad, maxY = y1 + pad;
    const s = Math.min((window.innerWidth - 360) / (maxX - minX), (window.innerHeight - 60) / (maxY - minY));
    view.s = s; view.x = (window.innerWidth - 330 - (maxX - minX) * s) / 2 - minX * s;
    view.y = 46 + (window.innerHeight - 46 - (maxY - minY) * s) / 2 - minY * s;
  })();
  function applyView() {
    g.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.s})`);
    const minN = 1.6 / view.s;      // 缩得很小时节点在屏幕上不小于 1.6 像素
    for (const id in me.nodeEls) { const o = me.nodeEls[id];
      o.el.setAttribute('r', Math.max(o.r, minN));                     // 已点的绿点由 marks 模块画成叠加的圆
      o.el.classList.toggle('iso', (lone.has(id) && !isoKeep.has(id)) || hidden.has(id));   // 不连线的点默认不画；整批隐藏的也不画
      o.el.classList.toggle('sel', me.selected === id); }               // 选中的节点加红圈
    ctx.emit('view:change', { s: view.s, x: view.x, y: view.y });
  }
  me.applyView = applyView;
  // 选中状态归本模块（红圈由 applyView 画）；别的模块要点名或取消选中只能走 select
  me.select = function (id) { me.selected = id; applyView(); };
  // 选中状态归本模块（红圈由 applyView 画）；别的模块要点名或取消选中只能走 select
  me.select = function (id) { me.selected = id; applyView(); };
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const f = e.deltaY < 0 ? 1.15 : 0.87, ns = Math.min(2.5, Math.max(0.05, view.s * f));   // 缩放范围与步长同旧页
    view.x = e.clientX - (e.clientX - view.x) * (ns / view.s);
    view.y = e.clientY - (e.clientY - view.y) * (ns / view.s);
    view.s = ns; applyView();
  }, { passive: false });
  let drag = null;
  svg.addEventListener('mousedown', e => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; me.dragging = true; svg.style.cursor = 'grabbing'; });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; applyView();
  });
  window.addEventListener('mouseup', () => { drag = null; me.dragging = false; svg.style.cursor = 'grab'; });
  // 点在已点绿点或档位光晕上（它们不接收点击，事件落到空白处），一律当作点中了所属的节点
  // （多槽位时绿点和节点圆心是错开的，只认节点本体会点不中——2026-12-09 用户报「点了取消没反应」）
  let downAt = null;
  svg.addEventListener('mousedown', e => { downAt = [e.clientX, e.clientY]; });
  svg.addEventListener('click', e => {
    if (e.target.classList && e.target.classList.contains('node')) return;   // 节点本体自己处理
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;   // 拖动过的算平移
    for (const c of svg.querySelectorAll('circle[data-id]')) {
      if (c.classList.contains('node')) continue;
      const b = c.getBoundingClientRect();
      if (Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2) <= b.width / 2) {
        if (!me.nodeEls[c.dataset.id]) continue;
        e.stopImmediatePropagation();
        ctx.emit('node:click', { id: c.dataset.id, shift: e.shiftKey });
        return;
      }
    }
  }, true);
  applyView();

  return me;
});
