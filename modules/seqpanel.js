/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：seqpanel —— 主树页左侧顺序面板：当前档「还要点的顺序」、档位下拉、档位芯片；顶栏「☰面板」。
 * 行首是固定编号（点在这一档点法里的位置，1213 用户令）：已点的行不列，所以编号会跳号——跳过去的那些是已经点掉的。
 * 面板里点一行＝发 node:select。哪一档点亮，面板就切到哪档。
 * 属性小点（+5 任意属性）那一行末尾写建议选哪项（问 attrs 模块；BD 没写建议就不写）。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：renderSeq、leftWidth、seqToggle
 * 需要：page（tree）；viewer（byId）；bd-layers（refund、SEQS、SEQPOS、LCOLOR、LNAMES、buildChips、setCurLayer、ASCSEQ、ASCPOS、LASC）；bd-refund（optional）；attrs（optional）
 * 监听：无
 * 发：node:select
 */
Trees.module({
  name: 'seqpanel',
  gives: ['renderSeq', 'leftWidth', 'seqToggle'],
  inject: { page: ['tree'], viewer: ['byId'], 'bd-refund': 'optional', 'bd-layers': ['refund', 'SEQS', 'SEQPOS', 'LCOLOR', 'LNAMES', 'buildChips', 'setCurLayer', 'ASCSEQ', 'ASCPOS', 'LASC'], attrs: 'optional' },
  listens: [],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const D = ctx.data, byId = ctx.viewer.byId;
  const sp = document.createElement('div'); sp.id = 'sp';
  sp.style.cssText = 'position:fixed;left:10px;top:52px;bottom:210px;width:230px;z-index:11;' +
    'background:rgba(15,15,15,.93);border:1px solid #444;border-radius:6px;overflow-y:auto;padding:6px 0';
  document.body.appendChild(sp);
  const toggle = document.createElement('span'); toggle.id = 'seqtoggle'; toggle.className = 'chip';
  toggle.title = '展开/收拢左侧点击顺序面板'; toggle.textContent = '☰面板';

  const tip = id => { const to = ctx.attrs ? ctx.attrs.suggestOf(id) : ''; return to ? ` <span style="color:${ctx.attrs.COLORS[ctx.attrs.kindOf(id)]}">→ ${to}</span>` : ''; };   // 属性小点：建议选哪项（默认金色、改过品红）
  me.renderSeq = function (layerKey) {
    const refund = ctx['bd-layers'].refund;
    const keys = Object.keys(ctx['bd-layers'].SEQS);
    // 下拉框只选择实际阶段；洗点是下方芯片的临时高亮，不是角色档位。
    const selected = refund ? refund.returnTo : layerKey;
    const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const option = (key,label,color) => `<option value="${key}" style="color:${color}" ${key === selected ? 'selected' : ''}>${esc(label)}</option>`;
    const options = keys.map(k => option(k,ctx['bd-layers'].LNAMES[k],ctx['bd-layers'].LCOLOR[k])).join('');
    const seq = ctx['bd-layers'].SEQS[layerKey] || [];
    const rows = seq.map((id, i) => {
      const n = byId[id];
      return `<div class="seqrow" data-id="${id}" style="padding:2px 10px;cursor:pointer;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
      <b style="color:${ctx['bd-layers'].LCOLOR[layerKey]}">${ctx['bd-layers'].SEQPOS[layerKey][id] || i + 1}</b> <span style="color:#bbb">${n.n || (n.s[0] || '小点').slice(0, 14)}</span>${tip(id)}</div>`;
    }).join('');
    // 升华单列一节：另编一套号（升1、升2…），花的是升华点数，不占主树点
    const ASEQ = ctx['bd-layers'].ASCSEQ[layerKey] || [], APOS = ctx['bd-layers'].ASCPOS[layerKey] || {};
    const ascName = ctx['bd-layers'].LASC[layerKey];
    const ascRows = ascName ? `<div style="padding:6px 10px 2px;color:#9ab;font-size:11.5px;border-top:1px solid #333" title="升华点另算，不占主树点数；编号与图上升华那一片的徽章一致">升华·${(D.ascZh || {})[ascName] || ascName}（${ASEQ.length} 点，另算）</div>` +
      ASEQ.map(id => { const n = byId[id]; return `<div class="seqrow" data-id="${id}" style="padding:2px 10px;cursor:pointer;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
      <b style="color:${ctx['bd-layers'].LCOLOR[layerKey]}">升${APOS[id]}</b> <span style="color:#bbb">${n.n || (n.s[0] || '小点').slice(0, 14)}</span></div>`; }).join('') : '';
    sp.innerHTML = `<div style="padding:4px 10px;color:#9ab;font-size:11.5px;border-bottom:1px solid #333;display:flex;gap:6px;align-items:center;flex-wrap:wrap">
    <span title="编号固定，不随手动已点变；这里只列还要点的部分，编号与图上徽章一致">${refund ? '换档洗点 · 只读' : seq.length ? '还要点的顺序' : '这一档已全部点好'}</span>
    <select id="seqsel" aria-label="选择阶段" style="max-width:100%;background:#0d0d0d;color:${ctx['bd-layers'].LCOLOR[selected] || '#eee'};border:1px solid #444;border-radius:4px;font-size:12px">
      ${options}
    </select></div>
    <div id="chips" style="display:flex;flex-wrap:wrap;gap:4px;padding:5px 8px;border-bottom:1px solid #333"></div>` + (refund ? ctx['bd-refund'].rows(refund) : rows + ascRows);
    if (ctx['bd-layers']) ctx['bd-layers'].buildChips();
    sp.querySelectorAll('.seqrow').forEach(dv => dv.addEventListener('click', () => ctx.emit('node:select', { id: dv.dataset.id })));
    const sel = document.getElementById('seqsel');
    if (sel) sel.onchange = e => ctx['bd-layers'].setCurLayer(e.target.value,true);
  };
  // 收拢/展开（2026-11-26 用户令：用顶栏按钮，状态记忆）
  function setSeqPanel(show) {
    sp.style.display = show ? '' : 'none';
    localStorage.setItem(ctx.page.tree.key + '_seqpanel_v1', show ? '1' : '0');
    toggle.classList.toggle('on', show);
  }
  toggle.onclick = () => setSeqPanel(sp.style.display === 'none');
  if (localStorage.getItem(ctx.page.tree.key + '_seqpanel_v1') === '0') setSeqPanel(false);
  else toggle.classList.add('on');
  me.leftWidth = () => sp.style.display === 'none' ? 10 : 250;
  me.seqToggle = toggle;                               // 由 search 模块插到顶栏计数之前

  return me;
});
