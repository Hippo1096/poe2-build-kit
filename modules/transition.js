/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：transition —— 接续点单：从「现在已经点了的一片」接着算到某一档毕业点法。
 * 分三段列出——接着点、洗点、补到毕业；每一步可点，点了发 node:select。算不出来时如实说卡在哪。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：transition
 * 需要：viewer（byId、adj、startIds）；picked（picked）；bd-layers（LAYERS、LNAMES、campKey）；search（count）
 * 监听：layer:change
 * 发：node:select
 */
Trees.module({
  name: 'transition',
  gives: ['transition'],
  inject: { viewer: ['byId', 'adj', 'startIds'], picked: ['picked'], 'bd-layers': ['LAYERS', 'LNAMES', 'campKey'], search: ['count'] },
  listens: ['layer:change'],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const D = ctx.data;
  const PH = { 1: '接着点', 2: '洗点（要退的点）', 3: '补到毕业' };
  const panel = document.createElement('div'); panel.id = 'trpanel'; panel.style.display = 'none';
  document.body.appendChild(panel);
  const toggle = document.createElement('span'); toggle.id = 'trtoggle'; toggle.className = 'chip bd-ui';
  toggle.title = '从当前已点接着算到某一档：先点什么、哪些要洗、洗完再点什么'; toggle.textContent = '接续点单';
  let last = null;

  function html() {
    const ks = Object.keys(ctx['bd-layers'].LAYERS || {});
    return `<div class="trh">接续点单</div>
      <div class="trrow">目标档：<select id="trtarget">${ks.map(k => `<option value="${k}">${ctx['bd-layers'].LNAMES[k]}</option>`).join('')}</select></div>
      <div class="trrow">还剩几点可点：<input id="trleft" type="number" min="0" style="width:70px;background:#0d0d0d;color:#eee;border:1px solid #444;border-radius:4px">
        <span class="chip" id="trgo" style="padding:1px 8px">算</span></div>
      <div class="trnote">不填剩余点数就不建议洗点，只列出可洗的点。升级和任务给的天赋点数没有官方表，要你自己填。</div>
      <div id="trout"></div>`;
  }
  function render() {
    panel.innerHTML = html();
    const go = () => run(+document.getElementById('trtarget').value, document.getElementById('trleft').value);
    document.getElementById('trgo').onclick = go;
    document.getElementById('trtarget').onchange = go;
    document.getElementById('trleft').onchange = go;
    run(0, '');
  }
  function run(targetIdx, leftText) {
    const k = Object.keys(ctx['bd-layers'].LAYERS)[targetIdx], out = document.getElementById('trout');
    if (!k) { out.innerHTML = ''; return; }
    const current = ctx.picked.picked.size ? [...ctx.picked.picked] : [...(ctx['bd-layers'].LAYERS[ctx['bd-layers'].campKey] || [])];
    const base = ctx.picked.picked.size ? '当前已点' : '开荒档（还没有已点标记）';
    const left = leftText.trim() === '' ? null : Math.max(0, Math.floor(+leftText));
    const r = TreeAlgos.transition(current, ctx['bd-layers'].LAYERS[k], [...ctx.viewer.startIds], ctx.viewer.adj, left);
    last = r;
    const head = `<div class="trnote">从「${base}」到「${ctx['bd-layers'].LNAMES[k]}」</div>`;
    if (r.stuck) { out.innerHTML = head + `<div class="trwarn">卡住：${r.reason}</div>`; return; }
    if (!r.steps.length && r.note !== undefined) {
      out.innerHTML = head + (r.removableTotal
        ? `<div class="trnote">有 ${r.removableTotal} 个已点不在目标里，其中现在就能退的 ${r.removable.length} 个：<br>${r.removable.map(id => ctx.viewer.byId[id] ? (ctx.viewer.byId[id].n || id) : id).join('、')}</div>`
        : `<div class="trnote">目标里的点都已经点上了。</div>`);
      return;
    }
    const by = {}; for (const s of r.steps) (by[s.phase] = by[s.phase] || []).push(s);
    out.innerHTML = head + `<div class="trnote">共 ${r.steps.length} 步，其中要退 ${r.respec} 点（洗点要花金币，这里不报价）</div>` +
      [1, 2, 3].filter(p => by[p]).map(p => `<div class="trph">${PH[p]} · ${by[p].length} 步</div>` +
        by[p].map(s => `<div class="trstep ${s.op}" data-id="${s.id}">${s.op === 'add' ? '＋' : '－'} ${ctx.viewer.byId[s.id] ? (ctx.viewer.byId[s.id].n || ctx.viewer.byId[s.id].s[0] || s.id).slice(0, 16) : s.id}</div>`).join('')).join('');
    out.querySelectorAll('.trstep').forEach(dv => dv.addEventListener('click', () => ctx.emit('node:select', { id: dv.dataset.id })));
  }
  toggle.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; toggle.classList.toggle('on', panel.style.display === 'block'); };
  ctx.onReady(() => {
    const cnt = ctx.search.count;                                // 顶栏计数元素（search 模块建的），把自己插到它前面
    if (cnt && cnt.parentNode) cnt.parentNode.insertBefore(toggle, cnt);
    render();
  });
  ctx.on('layer:change', () => { if (panel.style.display !== 'none') render(); });
  me.transition = { run, get last() { return last; } };

  return me;
});
