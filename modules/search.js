/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：search —— 顶栏搜索框与命中列表、顶栏计数，以及顶栏按钮的落位。
 * 回车搜天赋名或效果关键词，点一条＝发 node:select。别的模块的顶栏按钮由本模块插到计数之前。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：count、countEl、bar、updateCount
 * 需要：viewer（ids、byId、nodeEls、clear）；picked（picked、pkToggle）；seqpanel（optional）；atlas-stages（optional）
 * 监听：无
 * 发：node:select
 */
Trees.module({
  name: 'search',
  gives: ['count', 'countEl', 'bar', 'updateCount'],
  inject: { viewer: ['ids', 'byId', 'nodeEls', 'clear'], picked: ['picked', 'pkToggle'], seqpanel: 'optional', 'atlas-stages': 'optional' },
  listens: [],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const byId = ctx.viewer.byId;
  const bar = document.createElement('div'); bar.id = 'bar';
  const q = document.createElement('input'); q.id = 'q'; q.placeholder = '搜索天赋名 / 效果关键词（回车）';
  const cnt = document.createElement('span'); cnt.id = 'cnt';
  bar.appendChild(q); bar.appendChild(cnt);
  const list = document.createElement('div'); list.id = 'list';
  list.style.display = 'none';
  document.body.appendChild(list); document.body.appendChild(bar);
  me.count = cnt;
  ctx.onReady(() => {                                 // 全部模块装入后，把它们各自的顶栏按钮插到计数之前
    const panels = [ctx.seqpanel ? ctx.seqpanel.seqToggle : null, ctx['atlas-stages'] ? ctx['atlas-stages'].seqToggle : null];
    for (const b of [ctx.picked.pkToggle, ...panels]) if (b) bar.insertBefore(b, cnt);
    me.bar = bar; me.countEl = cnt;
  });
  const DATA_N = ctx.viewer.ids.length;
  let lastHits = 0;
  function update() {                                 // 顶栏计数
    cnt.textContent = (ctx.picked.picked && ctx.picked.picked.size ? `已标记 ${ctx.picked.picked.size} / ${DATA_N} · ` : '') + '命中 ' + lastHits;
  }
  me.updateCount = update;
  update();

  q.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const kw = q.value.trim().toLowerCase();
    ctx.viewer.clear(list); list.style.display = 'none';
    const ids = ctx.viewer.ids;
    let hits = ids.filter(id => {
      const n = byId[id];
      return (n.n || '').toLowerCase().includes(kw) || (n.s || []).some(s => s.toLowerCase().includes(kw));
    });
    for (const id of ids) ctx.viewer.nodeEls[id].el.classList.toggle('match', !!kw && hits.includes(id));
    if (!kw) { lastHits = 0; update(); return; }
    lastHits = hits.length;
    update();
    hits = hits.slice(0, 50);
    hits.forEach(id => {
      const div = document.createElement('div');
      div.textContent = (byId[id].n || id) + (byId[id].s && byId[id].s[0] ? ' · ' + byId[id].s[0].slice(0, 40) : '');
      div.onclick = () => ctx.emit('node:select', { id });
      list.appendChild(div);
    });
    if (hits.length) list.style.display = 'block';
  });

  return me;
});
