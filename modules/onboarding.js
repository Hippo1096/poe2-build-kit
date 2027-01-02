/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03 */
/*
 * 模块：onboarding —— 新 BD 向导：顶栏「＋新建BD」按钮，选职业（→升华）后生成一份空 BD 并加载，
 * 让后续的勾点、升华显示、入口头像都站在新 BD 上（全自动走 archive.loadBdText，不改任何旧模块）。
 * 没有升华的职业直接完成；换选择重新生成即可（已勾的点在 loadBdText 换 BD 时由档位模块清空）。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：onboardMenu
 * 需要：page（classAsc）；archive（loadBdText）；viewer（adj）
 * 说明：生成的是零路线档位（bd-layers 已支持），生成后定位高亮职业起点——不预点任何节点（0103 用户令）。
 * 监听：无
 * 发：node:select
 */
Trees.module({
  name: 'onboarding',
  gives: ['onboardMenu'],
  inject: { page: ['classAsc'], archive: ['loadBdText'], viewer: ['adj'] },
  listens: [],
  emits: ['node:select'],
}, function (ctx) {
  const me = {};
  const list = ctx.page.classAsc || [];

  const sel = document.createElement('button'); sel.id = 'onboardBtn';
  sel.textContent = '＋新建BD'; sel.className = 'pk-btn bd-ui';
  const box = document.createElement('div'); box.id = 'onboardBox'; box.style.display = 'none';
  box.innerHTML = '<div style="font-weight:bold;margin-bottom:6px">新建 BD：选职业与升华</div>';
  const cSel = document.createElement('select'); cSel.style.width = '100%';
  const aSel = document.createElement('select'); aSel.style.width = '100%'; aSel.style.marginTop = '6px';
  const go = document.createElement('button'); go.textContent = '生成并加载'; go.style.marginTop = '8px';
  const tip = document.createElement('div'); tip.style.cssText = 'color:#888;font-size:12px;margin-top:6px';
  tip.textContent = '生成一份空白 BD：之后单击图上的点即可勾选，自动连成通路。';
  box.style.cssText = 'position:fixed;top:52px;left:8px;z-index:60;background:#1b1b1f;color:#eee;'
    + 'border:1px solid #555;border-radius:6px;padding:10px;width:230px;box-shadow:0 2px 8px #000';

  function fillAsc() {
    const c = list.find(x => x.name === cSel.value);
    aSel.innerHTML = '';
    const none = document.createElement('option'); none.value = ''; none.textContent = c && c.asc.length ? '（暂不选升华）' : '该职业暂无升华';
    aSel.appendChild(none);
    for (const a of (c ? c.asc : [])) {
      const o = document.createElement('option'); o.value = a.id; o.textContent = a.zh; aSel.appendChild(o);
    }
  }
  for (const c of list) {
    const o = document.createElement('option'); o.value = c.name; o.textContent = c.zh; cSel.appendChild(o);
  }
  fillAsc();
  cSel.addEventListener('change', fillAsc);

  sel.addEventListener('click', () => { box.style.display = box.style.display === 'none' ? '' : 'none'; });
  go.addEventListener('click', async () => {
    const c = list.find(x => x.name === cSel.value);
    if (!c) return;
    const bd = {
      name: `我的BD-${c.zh}`,
      class: c.name,
      ascendancy: aSel.value || undefined,
      profiles: [{ name: '从零开始', passives: { variants: [{ name: 'v1', history: [] }] } }],
    };
    try {
      await ctx.archive.loadBdText(JSON.stringify(bd));
      box.style.display = 'none';
      // 定位到本职业起点的第一个邻居（真实节点；起点 hub 不在页面节点表里，定位它会炸）
      const sid = (ctx.data.starts || {})[c.name];
      const near = sid ? (ctx.viewer.adj[sid] || [])[0] : undefined;
      if (near) ctx.emit('node:select', { id: near });
    } catch (e) {
      alert(`新建 BD 失败：${e.message}`);
    }
  });

  box.appendChild(cSel); box.appendChild(aSel); box.appendChild(go); box.appendChild(tip);
  document.body.appendChild(box);
  // 顶栏 #bar 由 search 模块建（id 是页面骨架约定）；挂在最左（与 presets 下拉并排）
  ctx.onReady(() => {
    const bar = document.getElementById('bar');
    if (bar) bar.insertBefore(sel, bar.firstChild);
  });
  me.onboardMenu = sel;
  return me;
});
