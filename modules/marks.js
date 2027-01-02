/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：marks —— 画在节点上面的叠加层：已点绿点、各档彩色光晕、关键点虚线环、序号徽章。
 * 一个节点上同时有几样就各占一个槽位围着节点均分摆开。光晕来源由档位模块登记；已点一变就重画。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：renderOverlays、overlayLists、setSources、addExtraSource、markSources
 * 需要：viewer（el、clear、view）；picked（optional）
 * 监听：picked:change、view:change
 * 发：无
 */
Trees.module({
  name: 'marks',
  gives: ['renderOverlays', 'overlayLists', 'setSources', 'addExtraSource', 'markSources'],
  inject: { viewer: ['el', 'clear', 'view'], picked: 'optional' },
  listens: ['picked:change', 'view:change'],
  emits: [],
}, function (ctx) {
  const me = {};
  const D = ctx.data;
  const R = D.radii || [9, 15, 22, 12];             // 节点半径（按类型：小点、核心、基石、专精），与查看器同一个口径
  // 槽位圆的基准半径：沿用主树页原来的数值，但不小于节点本体（否则盖不住节点）
  const LEGACY = [12, 19, 26, 15];
  const PICK = { picked: true };
  let bdSources = [];                                  // 档位模块登记的来源（setSources 每次整体覆盖）
  let extraSources = [];                               // 附加来源（picked-panel 的算法序号路线）：每次渲染都拼在档位来源之后，不被覆盖
  me.setSources = list => { bdSources = list; me.markSources = bdSources.concat(extraSources); };   // 光晕来源由档位模块登记
  me.markSources = [];                                 // [{ ids: 可遍历的节点号, color, ring: 关键点要不要虚线环, num: id => 序号 }]
  me.addExtraSource = srcs => { extraSources = Array.isArray(srcs) ? srcs : (srcs ? [srcs] : []); me.markSources = bdSources.concat(extraSources); };
  const slotDir = (slot, n) => { const a = (-90 + slot * (360 / n)) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };

  // 三个叠加层放在节点之后、聚焦环之前（聚焦环由定位模块稍后加进来）
  const haloG = ctx.viewer.el('g', {}), ringG = ctx.viewer.el('g', {}), badgeG = ctx.viewer.el('g', {});
  let haloEls = [], ringEls = [], badgeEls = [];

  me.renderOverlays = function () {
    ctx.viewer.clear(haloG); ctx.viewer.clear(ringG); ctx.viewer.clear(badgeG);
    haloEls = []; ringEls = []; badgeEls = [];
    const nodeVis = {};
    for (const src of me.markSources) for (const id of src.ids) (nodeVis[id] = nodeVis[id] || []).push(src);
    if (!document.body.classList.contains('pkhide') && !document.body.classList.contains('refund-mode')) {
      if (ctx.picked) for (const id of ctx.picked.picked) (nodeVis[id] = nodeVis[id] || []).push(PICK);
    }
    for (const id in nodeVis) {
      const n = D.nodes[id], L = nodeVis[id];
      if (!n) continue;
      const base = Math.max(LEGACY[n.t], R[n.t]);
      L.forEach((src, slot) => {
        const isPick = src === PICK;
        const c = ctx.viewer.el('circle', {});
        c.style.pointerEvents = 'none'; c.dataset.id = id;
        if (isPick) c.setAttribute('class', 'pdot');   // 挂上类，「隐藏已点」模式才抓得到绿点
        c.setAttribute('fill', isPick ? '#2ecc40' : src.color); c.setAttribute('fill-opacity', .85);
        c.setAttribute('stroke', isPick ? '#fff' : '#111'); c.setAttribute('stroke-width', 1.5);
        haloG.appendChild(c); haloEls.push([c, n, slot, L.length, base]);
        if (!isPick && src.ring && (src.ringAll || n.t === 1 || n.t === 2)) {
          const r = ctx.viewer.el('circle', { class: 'keyring ring' + (slot % 3), fill: 'none', stroke: src.color });
          r.dataset.id = id;
          ringG.appendChild(r); ringEls.push([r, n, slot, L.length, base]);
        }
        const num = isPick ? 0 : (src.num ? src.num(id) : 0);   // 来源可以只要环不要序号
        if (num) {
          const t = ctx.viewer.el('text', { 'text-anchor': 'middle', class: 'seqnum', fill: src.color });
          t.dataset.id = id; t.textContent = num;
          badgeG.appendChild(t); badgeEls.push([t, n, slot, L.length, base]);
        }
      });
    }
    layout();
  };
  // 光晕、虚线环、徽章的位置与大小都按当前视图算（视图每变一次都要重算）
  function layout() {
    const view = ctx.viewer.view;
    const minHalo = 4 / view.s;
    for (const [c, n, slot, cnt, base] of haloEls) {
      const r = Math.max(base, minHalo);
      const [dx, dy] = cnt > 1 ? slotDir(slot, cnt) : [0, 0];
      c.setAttribute('cx', n.x + dx * r * 0.9); c.setAttribute('cy', n.y + dy * r * 0.9);
      c.setAttribute('r', r);
    }
    // 虚线环：全部与光晕显示半径成比例。环＝光晕×2.2；线宽＝光晕×0.22；虚线段＝环长÷3，隔光晕×0.22
    for (const [r0, n, slot, cnt, base] of ringEls) {
      const rh = Math.max(base, minHalo);
      const rr = rh * 2.2;
      const sw = rh * 0.22;
      r0.setAttribute('cx', n.x); r0.setAttribute('cy', n.y);
      r0.setAttribute('r', rr + slot * sw * 1.5);
      r0.setAttribute('stroke-width', sw);
      r0.setAttribute('stroke-dasharray', `${rr / 3} ${rh * 0.22}`);
    }
    for (const [t, n, slot, cnt, base] of badgeEls) {
      const r = Math.max(base, minHalo);
      const [dx, dy] = cnt > 1 ? slotDir(slot, cnt) : [0, -1];
      const off = r + 11 / view.s;
      t.setAttribute('x', n.x + dx * off); t.setAttribute('y', n.y + dy * off + 4 / view.s);
      t.setAttribute('font-size', Math.max(12, 12 / view.s));
    }
  }
  ctx.on('view:change', layout);
  ctx.on('picked:change', me.renderOverlays);
  // 档位模块登记完来源后叫这个名字重画
  me.overlayLists = () => ({ halos: haloEls, rings: ringEls, badges: badgeEls });

  return me;
});
