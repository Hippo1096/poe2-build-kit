// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
// 第 2 步的操作脚本：搜什么、点哪里、鼠标放哪里、时间怎么拨。旧页面与新建页面各跑一遍，结果逐项比。
// api：{ q, list, cnt, panel, view, nodeEl(id) }。view 是视图对象（s、x、y），可直接改。
'use strict';
function run(env, api) {
  const { q, list, cnt, panel, view, nodeEl } = api;
  const out = { search: [], fly: [], click: [], tip: [] };
  const r3 = v => Math.round(v * 1000) / 1000;                 // 浮点留三位，避免两种写法的末位差
  const snapView = () => ({ s: r3(view.s), x: r3(view.x), y: r3(view.y) });
  const snapFocus = () => { const f = env.focus(); return f ? { display: f.style.display, cx: f.getAttribute('cx'), cy: f.getAttribute('cy'),
    r: f.getAttribute('r') === undefined ? undefined : r3(+f.getAttribute('r')), sw: f.getAttribute('stroke-width') === undefined ? undefined : r3(+f.getAttribute('stroke-width')),
    so: f.getAttribute('stroke-opacity') === undefined ? undefined : r3(+f.getAttribute('stroke-opacity')) } : null; };

  // 一、搜索：命中哪些、计数、列表文字
  view.s = 0.1; view.x = 5; view.y = 7;
  const results = {};
  for (const kw of ['召唤', '伤害', '抗性', '不存在的词xyz', '']) {
    q.value = kw; env.fire(q, 'keydown', { key: 'Enter' });
    results[kw] = { matched: env.document.querySelectorAll('circle.match').map(c => c.dataset.id), cnt: cnt.textContent,
      listDisplay: list.style.display, items: list.children.map(d => d.textContent) };
    out.search.push({ kw, matchedN: results[kw].matched.length, first: results[kw].matched.slice(0, 12), cnt: results[kw].cnt,
      listDisplay: results[kw].listDisplay, itemN: results[kw].items.length, items: results[kw].items.slice(0, 6) });
  }
  // 二、从列表点一条：飞行各帧、聚焦环各帧（从很远飞过去）
  q.value = '伤害'; env.fire(q, 'keydown', { key: 'Enter' });
  list.children[0].onclick();
  const frames = { id: env.window.Trees.env.viewer.selected, view0: snapView(), t: [] };
  for (const t of [1000, 1162, 1325, 1487, 1650, 1850, 2062, 2275, 2487, 2700, 2900, 3112, 3325, 3600]) {
    env.run(t); frames.t.push({ view: snapView(), focus: snapFocus() });
  }
  out.fly.push(frames);
  // 三、已经放得很大时点一条：保持当前缩放
  view.s = 2; view.x = 0; view.y = 0;
  list.children[1].onclick();
  const f2 = { id: env.window.Trees.env.viewer.selected, view0: snapView(), t: [] };
  for (const t of [5000, 5325, 5650, 8300]) { env.run(t); f2.t.push({ view: snapView(), focus: snapFocus() }); }
  out.fly.push(f2);
  // 四、直接点节点：选中它，悬停提示里要有它的名字和效果（节点号由调用方给；不给就用 0.5 时期的那三个）
  const clickIds = (api.ids && api.ids.click) || ['4', '52', '55'];
  const hoverId = (api.ids && api.ids.hover) || '52';
  for (const id of clickIds) { env.fire(nodeEl(id), 'click', { detail: 1 }); out.click.push({ id, tip: api.tipText(id), selected: env.window.Trees.env.viewer.selected === id }); }
  // 五、悬停提示：正中、偏 10 像素、偏 20 像素、远处；放大与缩小时各来一遍
  for (const s of [1, 0.2]) {
    view.s = s; view.x = 0; view.y = 0;
    const n = api.byId[hoverId];
    // 偏移取在感应边界两侧：放大时边界是 26 像素，缩小时是 26×√0.4≈16.4 像素
    for (const dx of (s === 1 ? [0, 10, 26.5] : [0, 10, 16.6, 20])) {
      env.fire(env.svg, 'mousemove', { clientX: n.x * s + dx, clientY: n.y * s });
      const tip = env.tip();
      out.tip.push({ s, dx, display: tip.style.display, html: tip._html, left: tip.style.left, top: tip.style.top });
    }
    env.fire(env.svg, 'mousemove', { clientX: -99999, clientY: -99999 });
    out.tip.push({ s, far: env.tip().style.display });
  }
  return out;
}
module.exports = { run };
