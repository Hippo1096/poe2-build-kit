/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13 */
/*
 * 模块：attrs —— 属性小点（+5 任意属性）建议选哪项：树上挂「力／敏／智」标签；顺序面板的行、悬停提示来问建议。
 * 建议来自 BD 文件顶层的 attrs（设计稿的 route.attrs，由 bd_design.js export 带出来），档位模块按档记在 LATTRS。
 * 只给「正在看的那一档」里点了的属性点标；BD 没写建议就什么都不标（不替用户猜）。改建议＝改设计稿，不改代码。
 * 两种标记（1213 用户令）：按默认建议的点是金色字；点名改过的点（为配装备把力量换成敏捷这类，设计稿 route.attrs.pick 里写的）
 * 换成品红色字、外面再套一个同色的环，一眼认得出哪几个是改过的。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：isAttr、suggestOf、defaultOf、kindOf、shortOf、COLORS、render
 * 需要：viewer（el、clear、view、byId）；bd-layers（LATTRS、LAYERS、curLayer）
 * 监听：view:change、layer:change
 * 发：无
 */
Trees.module({
  name: 'attrs',
  gives: ['isAttr', 'suggestOf', 'defaultOf', 'kindOf', 'shortOf', 'COLORS', 'render'],
  inject: { viewer: ['el', 'clear', 'view', 'byId'], 'bd-layers': ['LATTRS', 'LAYERS', 'curLayer'] },
  listens: ['view:change', 'layer:change'],
  emits: [],
}, function (ctx) {
  const me = {};
  const D = ctx.data, byId = ctx.viewer.byId, view = ctx.viewer.view;
  const STAT = '+5 任意属性';                      // 属性小点的词条原文（名字叫「属性」的还有「所有属性提高 3%」，那种不选）
  const OK = { '力量': '力', '敏捷': '敏', '智慧': '智' };   // 三项各标一个字
  me.COLORS = { default: '#ffd54a', pick: '#ff5ecf' };        // 金色＝默认建议；品红＝点名改过的
  const GOLD = me.COLORS.default, PINK = me.COLORS.pick;
  const cur = id => { const k = ctx['bd-layers'].curLayer; return [k, ctx['bd-layers'].LATTRS[k]]; };
  const inLayer = (k, id) => (ctx['bd-layers'].LAYERS[k] || []).some(x => String(x) === String(id));
  me.isAttr = id => { const n = byId[id]; return !!n && n.n === '属性' && n.s[0] === STAT; };
  // 这一点是「点名改过的」吗：正在看的那一档的建议里 pick 写了它，而且写的是三项之一
  me.kindOf = function (id) {
    const [k, a] = cur(id);
    if (!a || !me.isAttr(id) || !inLayer(k, id)) return '';
    if (a.pick && OK[a.pick[id]]) return 'pick';
    return OK[a.default] ? 'default' : '';
  };
  // 这一点在正在看的那一档里建议选哪项（力量／敏捷／智慧）；不是属性点、那一档没点它、没写建议，都返回空串
  me.suggestOf = function (id) {
    const kind = me.kindOf(id);
    if (!kind) return '';
    const a = cur(id)[1];
    return kind === 'pick' ? a.pick[id] : a.default;
  };
  me.shortOf = to => OK[to] || '';               // 力量 → 力
  me.defaultOf = id => { const d = cur(id)[1].default; return me.kindOf(id) && OK[d] ? d : ''; };   // 这一档的默认建议（改过的点悬停时用来说明「原建议」）
  // 树上的标记：字挂在节点正下方（序号徽章在上方）；改过的点外面再套一个环。大小跟徽章同一口径，缩放时不小于 12 像素
  const tagG = ctx.viewer.el('g', {}), ringG = ctx.viewer.el('g', {});
  let tags = [], rings = [];
  me.render = function () {
    ctx.viewer.clear(tagG); ctx.viewer.clear(ringG); tags = []; rings = [];
    const k = ctx['bd-layers'].curLayer;
    if (!k || document.body.classList.contains('refund-mode')) { layout(); return; }
    for (const id of ctx['bd-layers'].LAYERS[k] || []) {
      const kind = me.kindOf(id);
      if (!kind) continue;
      const color = kind === 'pick' ? PINK : GOLD, n = byId[id];
      const t = ctx.viewer.el('text', { 'text-anchor': 'middle', class: 'attrtag', fill: color, stroke: '#111', 'stroke-width': 3, 'paint-order': 'stroke' });
      t.dataset.id = id; t.textContent = OK[me.suggestOf(id)];
      tagG.appendChild(t); tags.push([t, n]);
      if (kind === 'pick') {
        const r = ctx.viewer.el('circle', { class: 'attrring', fill: 'none', stroke: PINK });
        r.dataset.id = id;
        ringG.appendChild(r); rings.push([r, n]);
      }
    }
    layout();
  };
  function layout() {
    for (const [t, n] of tags) {
      t.setAttribute('x', n.x); t.setAttribute('y', n.y + 16 + 13 / view.s);
      t.setAttribute('font-size', Math.max(12, 12 / view.s));
    }
    for (const [r, n] of rings) {
      r.setAttribute('cx', n.x); r.setAttribute('cy', n.y);
      r.setAttribute('r', 25); r.setAttribute('stroke-width', Math.max(2, 3 / view.s));
    }
  }
  ctx.on('view:change', layout);
  ctx.on('layer:change', me.render);
  ctx.onReady(me.render);
  return me;
});
