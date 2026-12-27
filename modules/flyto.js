/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：flyto —— 把视图平滑移到某个节点并居中，同时该节点向外闪三轮黄圈。
 * 太远时拉近到 1.2，已经放得够近就保持；上限 2.5。动画 650 毫秒，先快后慢。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：flyTo
 * 需要：viewer（byId、view、nodeEls、el、applyView）；seqpanel（optional）；atlas-stages（optional）
 * 监听：node:select
 * 发：无
 */
Trees.module({
  name: 'flyto',
  gives: ['flyTo'],
  inject: { viewer: ['byId', 'view', 'nodeEls', 'el', 'applyView'], seqpanel: 'optional', 'atlas-stages': 'optional' },
  listens: ['node:select'],
  emits: [],
}, function (ctx) {
  const me = {};
  const byId = ctx.viewer.byId, view = ctx.viewer.view, g = ctx.host.root;
  const focusEl = ctx.viewer.el('circle', { class: 'focusring', fill: 'none', stroke: '#ffe600', 'stroke-linecap': 'round' });
  focusEl.style.display = 'none';
  let flyAnim = null, pulseId = null, pulseT0 = 0;

  function pulseStep(t) {
    if (!pulseId) return;
    const PERIOD = 850, CYCLES = 3, e = (t - pulseT0) / PERIOD;
    if (e >= CYCLES) { focusEl.style.display = 'none'; pulseId = null; return; }   // 闪三轮即收
    const p = e % 1, n = byId[pulseId];
    focusEl.style.display = '';
    const px = ctx.viewer.nodeEls[pulseId].r * view.s + 10 + 46 * p;          // 从节点边缘向外扩散，按屏幕像素算
    focusEl.setAttribute('cx', n.x); focusEl.setAttribute('cy', n.y);
    focusEl.setAttribute('r', px / view.s); focusEl.setAttribute('stroke-width', (5 - 3 * p) / view.s);
    focusEl.setAttribute('stroke-opacity', (1 - p) * .95);
    requestAnimationFrame(pulseStep);
  }
  function startPulse(id) { pulseId = id; pulseT0 = performance.now(); requestAnimationFrame(pulseStep); }

  function flyTo(id) {
    const n = byId[id];
    // 居中时要让开左边的顺序面板（由 seqpanel 模块报宽度；没装那模块时按旧页面的默认状态算 250）
    const leftW = ctx.seqpanel ? ctx.seqpanel.leftWidth() : ctx['atlas-stages'] ? ctx['atlas-stages'].leftWidth() : 250;
    const cx = (leftW + window.innerWidth) / 2, cy = 46 + (window.innerHeight - 46) / 2;
    const ts = Math.min(2.5, Math.max(view.s, 1.2));
    const from = { s: view.s, x: view.x, y: view.y }, to = { s: ts, x: cx - n.x * ts, y: cy - n.y * ts };
    cancelAnimationFrame(flyAnim);
    let t0 = null;
    const dur = 650;
    const step = t => {
      if (t0 === null) t0 = t;                               // 以首帧时间戳为起点（它可能早于 performance.now()）
      let p = Math.min(1, Math.max(0, (t - t0) / dur)); p = 1 - Math.pow(1 - p, 3);  // 先快后慢
      view.s = from.s + (to.s - from.s) * p; view.x = from.x + (to.x - from.x) * p; view.y = from.y + (to.y - from.y) * p;
      ctx.viewer.applyView();
      if (p < 1) flyAnim = requestAnimationFrame(step);
    };
    flyAnim = requestAnimationFrame(step);
    startPulse(id);
  }
  me.flyTo = flyTo;
  ctx.on('node:select', e => flyTo(e.data.id));

  return me;
});
