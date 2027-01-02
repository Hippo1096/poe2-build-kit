/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-02 */
/*
 * 模块：presets —— 内置示例 BD 下拉（开源网页版访客没有本地文件夹授权时的替代入口）。
 * 数据来自页面 payload 的 presets 键（build.py 读仓内 presets/*.json）；选中即走 archive 的 loadBdText。
 * 没有预设数据时不出界面、不占位。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：presetMenu
 * 需要：page（presets）；archive（loadBdText）
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'presets',
  gives: ['presetMenu'],
  inject: { page: ['presets'], archive: ['loadBdText'] },
  listens: [],
  emits: [],
}, function (ctx) {
  const me = {};
  const list = ctx.page.presets || [];
  const sel = document.createElement('select'); sel.id = 'presetSel'; sel.className = 'bd-ui';
  const ph = document.createElement('option'); ph.value = ''; ph.textContent = list.length ? '示例BD' : '';
  sel.appendChild(ph);
  for (const p of list) {
    const o = document.createElement('option'); o.value = p.name; o.textContent = p.name;
    sel.appendChild(o);
  }
  // 无分组信息时退回平铺；有 class 字段则按职业 optgroup 分组（0103）
  const grouped = list.some(p => p.data && p.data.class);
  if (grouped) {
    const byCls = {};
    for (const p of list) {
      const k = (p.data && p.data.class) || '其他';
      (byCls[k] = byCls[k] || []).push(p);
    }
    while (sel.children.length > 1) sel.removeChild(sel.children[sel.children.length - 1]);
    for (const k of Object.keys(byCls).sort()) {
      const g = document.createElement('optgroup'); g.label = k;
      for (const p of byCls[k]) {
        const o = document.createElement('option'); o.value = p.name; o.textContent = p.name;
        g.appendChild(o);
      }
      sel.appendChild(g);
    }
  }
  sel.addEventListener('change', async () => {
    const name = sel.value;
    if (!name) return;
    const p = list.find(x => x.name === name);
    sel.value = '';
    try {
      await ctx.archive.loadBdText(JSON.stringify(p.data));
    } catch (e) {
      alert(`示例BD「${name}」加载失败：${e.message}`);
    }
  });
  // 顶栏 #bar 由 search 模块建（id 是页面骨架约定）；search 的 me.bar 在 onReady 才挂，
  // 这里直接按 id 插到最左（onReady 后 search 会把其他按钮插到计数之前，不冲突）
  ctx.onReady(() => {
    const bar = document.getElementById('bar');
    if (list.length && bar) bar.insertBefore(sel, bar.firstChild);
  });
  me.presetMenu = sel;
  return me;
});
