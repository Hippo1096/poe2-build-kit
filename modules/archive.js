/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 模块：archive —— 已点存档的导出与导入；页面能重建档位时另有「加载 BD」。
 * 已点文件夹：两页共用一个（工具目录的 picked/），靠存档里的来源标记区分是哪棵树的。只授权这一个文件夹：已点存档直接放在里面，
 * BD 文件放在它里面的 bd/ 子文件夹。授权过之后，「导出已点」直接写进文件夹，「导入已点」「加载BD」是两个下拉列表，都不再弹选文件的窗口；
 * 浏览器重启后权限会被收回，这时下拉里多一项「恢复文件夹权限」，选它只弹一个权限确认。从没授权过才弹一次选文件夹窗口（选 picked）。
 * 没有单独的「连接文件夹」按钮（1214 用户定去掉）：没加载过 BD 时点最右的「↻刷新BD」就是连接文件夹。
 * 例外＝异界页（没有「↻刷新BD」，1214 用户要求加回）：顶栏有「🔗连接文件夹」，按需显示——没有可用的文件夹授权时才显示
 * （判定与下拉列表同一个 quietDir），点它走原来的 connect，连上后消失；授权正常时隐藏、不占位。
 * 「↻刷新BD」：从下拉加载过的 BD，浏览器连文件名一起记住；页面重开后点它，自己恢复文件夹连接（权限被收回就弹权限确认，
 * 从没连过才弹选文件夹窗口）并重读那份文件（改完 BD 文件不用再在下拉里找一遍）。
 * 存档文件名带树名（MMDDNN-已点-主树.json／MMDDNN-已点-异界.json）；旧名 MMDDNN-已点.json，格式与旧工具写的存档相同。
 * 浏览器不支持文件夹授权时，退回「下载」与「选文件」。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：exportData、exportPicked、importPickedText、loadBdText、refreshMenu
 * 需要：page（tree）；picked（pickedOrder、choices、loadPicked）；viewer（byId、adj、startIds、applyView）；search（count）；bd-layers（optional）
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'archive',
  gives: ['exportData', 'exportPicked', 'importPickedText', 'loadBdText', 'refreshMenu'],
  inject: { page: ['tree'], picked: ['pickedOrder', 'choices', 'loadPicked'], viewer: ['byId', 'adj', 'startIds', 'applyView'], search: ['count'], 'bd-layers': 'optional' },
  listens: [],
  emits: [],
}, function (ctx) {
  const me = {};
  const KEY_BD = ctx.page.tree.key + '_profiles_v1';
  const KEY_BDF = ctx.page.tree.key + '_bdfile_v1';        // 最近一次从文件加载的 BD 叫什么（与 KEY_BD 一起记），「↻刷新BD」靠它知道重读哪一份
  const CAN_DIR = typeof window.showDirectoryPicker === 'function' && typeof window.indexedDB === 'object';
  const DIR_KEY = 'pickedDir';                            // 已点文件夹的凭据在 IndexedDB 里的键。只授权这一个文件夹：BD 放在它里面的 bd/ 子文件夹
  const IS_ARCHIVE = /^\d{6}-已点(-[^.]+)?\.json$/;   // 新名带树名（已点-主树／已点-异界）；旧名不带
  const IS_BD = /\.json$/;                               // BD 文件名不限定，只是不认已点存档那种
  const MENU_MAX = 10;                                   // 下拉列表最多列最近几份
  const RESTORE = '恢复文件夹权限';
  const RESTORE_KEY = '__restore';                        // 下拉里「恢复」那一项的值（文件名不会以两个下划线开头）                       // 下拉里的一项：浏览器重启后会把文件夹权限收回，选它只弹一个权限确认，不选文件夹

  // ---- 已点文件夹：凭据存在 IndexedDB。取用时先查权限；没有记录或权限被收回，由用户这一次点击补上 ----
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('trees_fs', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function idbStore(mode, act) {
    return idb().then(db => new Promise((res, rej) => {
      const q = db.transaction('kv', mode).objectStore('kv')[act.name](...act.args);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    }));
  }
  const dirGet = () => idbStore('readonly', { name: 'get', args: [DIR_KEY] }).catch(() => null);
  const dirSet = h => idbStore('readwrite', { name: 'put', args: [h, DIR_KEY] });
  // 已授权的已点文件夹里的一个子位置：sub＝'picked'＝已点文件夹本身；'bd'＝它里面的 bd/ 子文件夹（没有、且这次带写入时才建）
  async function subOf(h, sub, create) {
    if (sub === 'picked') return h;
    return h.getDirectoryHandle('bd', { create: !!create });
  }
  // 已授权的文件夹，不再弹选文件夹窗口。mode＝'read' 或 'readwrite'（原样传给浏览器，必须是这两个字符串之一）；
  // canRequest＝这次是用户点击，权限被收回后允许弹一个权限确认（不是选文件夹窗口）。
  // 返回子位置／null（没有记录或已失效）／false（用户这次没给权限，再点一次可重试）
  async function grantedDir(mode, sub, canRequest) {
    const h = await dirGet();
    if (!h) return null;
    try {
      if (await h.queryPermission({ mode }) === 'granted') return await subOf(h, sub, false);
      if (canRequest && await h.requestPermission({ mode }) === 'granted') return await subOf(h, sub, mode === 'readwrite');
      return false;
    } catch (e) { throw new Error(`已点文件夹「${h.name}」：${e.message}`); }   // 不吞：参数错了、或建不了 bd/ 都要看得见
  }
  // 取子位置。授权过（哪怕权限被收回）就只弹权限确认；从没授权过才弹一次选文件夹窗口。用户取消抛 AbortError，这次没给权限返回 null
  async function ensureDir(mode, sub) {
    const got = await grantedDir(mode, sub, true);
    if (got === false) return null;
    if (got) return got;
    // 选文件夹窗口停在哪，浏览器按 id 记：一直用同一个 id，下次就开在上次选的 picked 里
    const h = await window.showDirectoryPicker({ id: 'poe2-picked', mode: 'readwrite' });
    if (h.name !== 'picked') throw new Error(`选的是「${h.name}」。请选已点文件夹 picked（D:\\agent-workspace\\002-tools\\poe2-trees\\picked）`);   // 选错不保存
    await dirSet(h);
    return subOf(h, sub, true);
  }
  // 只读：不弹任何窗。没授权、没权限、bd/ 还没建，都返回 null
  async function quietDir(sub) {
    const got = await Promise.race([grantedDir('read', sub, false), new Promise(r => setTimeout(() => r(null), 800))]);
    return got && got !== false ? got : null;
  }

  async function textFiles(dir, test) {
    const out = [];
    for await (const [name, h] of dir.entries()) if (test.test(name) && h.kind === 'file') out.push(name);
    return out.sort((a, b) => b.localeCompare(a));        // 新的在前
  }
  const archiveFiles = dir => textFiles(dir, IS_ARCHIVE);
  async function readText(dir, name) {
    const f = await dir.getFileHandle(name);
    return (await f.getFile()).text();
  }
  const readArchive = readText;
  // BD 下拉列表：只列页面读得出档位的文件
  async function loadableBds(dir) {
    const out = [];
    for (const name of await textFiles(dir, IS_BD)) {
      if (IS_ARCHIVE.test(name)) continue;
      try { if (Trees.toProfiles(JSON.parse(await readText(dir, name))).length) out.push(name); } catch (e) { /* 不是 BD，跳过 */ }
    }
    return out;
  }
  // 下拉列表只列本树的存档：读每份的来源标记来分。读不出来的（空文件、坏文件、别的格式）跳过不列
  async function ownArchives(dir) {
    const out = [];
    for (const name of await archiveFiles(dir)) {
      try { if (TreeAlgos.archiveApp(await readArchive(dir, name)) === ctx.page.tree.app) out.push(name); } catch (e) { /* 跳过 */ }
    }
    return out;
  }

  // ---- 导出（已点顺序＋多选一的抉择）：有已点文件夹就直接写进去（当天第几份自动编号）；没有文件夹授权就退回浏览器下载 ----
  me.exportData = () => TreeAlgos.archiveData(ctx.page.tree.app, ctx.picked.pickedOrder, new Date().toISOString().slice(0, 10),
    ctx['bd-layers'] ? { names: Object.values(ctx['bd-layers'].LNAMES), on: [...ctx['bd-layers'].visibleLayers].map(k => ctx['bd-layers'].LNAMES[k] || k) } : null, ctx.picked.choices);
  me.exportPicked = async () => {
    const data = JSON.stringify(me.exportData(), null, 1);
    const blob = new Blob([data], { type: 'application/json' });
    if (!CAN_DIR) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = TreeAlgos.archiveName([], new Date());
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(a.href);
      return null;
    }
    const dir = await ensureDir('readwrite', 'picked');
    if (!dir) return null;
    const name = TreeAlgos.archiveName(await archiveFiles(dir), new Date(), ctx.page.tree.tag);
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable();   // 真浏览器里这两步都返回 Promise
    await w.write(blob);
    await w.close();
    await me.refreshMenu();
    return name;
  };
  // ---- 导入：按存档里的 order 恢复已点。另一棵树写的存档直接拒收（两棵树的节点号会撞号，硬导只会悄悄丢掉大半） ----
  me.importPickedText = text => {
    const from = TreeAlgos.archiveApp(text);
    if (from && from !== ctx.page.tree.app) throw new Error(`这是另一棵树的已点存档（${from}），不能导到这里`);
    const arc = TreeAlgos.parseArchive(text);
    arc.order = arc.order.filter(id => ctx.viewer.byId[id]);
    localStorage.setItem(ctx.page.tree.key + '_picked_v1', JSON.stringify(TreeAlgos.archiveData(ctx.page.tree.app, arc.order, '', null, arc.choices)));
    ctx.picked.loadPicked();
    ctx.viewer.applyView();
    return arc.order.length;
  };
  // ---- 加载 BD：页面能重建档位（主树页）才有 ----
  // fileName：从已点文件夹的 bd/ 里加载时带上，浏览器连文件名一起记住，下次打开页面「↻刷新BD」才知道重读哪一份；不带来历不明
  if (ctx['bd-layers']) me.loadBdText = (text, fileName) => {
    const d = JSON.parse(text);
    if (!Array.isArray(d) && String(d.kind || '').startsWith('picked-nodes')) throw new Error('这是已点存档，不是 BD。请用旁边的「⇧导入已点」下拉列表选它');
    const profiles = Trees.toProfiles(d);
    if (!profiles.length) throw new Error('文件里没有 BD 档位');
    // 旧版本树的点法（换版本后同一个节点号指向别处的节点）：不加载，免得显示成一套编号从别处开始的档位
    // 升华点不在主树上，不算「走不到」
    const main = p => p.order.filter(id => !(ctx.viewer.byId[id] && ctx.viewer.byId[id].asc));
    const stale = profiles.map(p => [p.name, TreeAlgos.unreachable(main(p), ctx.viewer.startIds, ctx.viewer.adj).length]).filter(x => x[1]);
    if (stale.length) throw new Error(`这是旧版本树的点法，没有加载：${stale.map(x => `「${x[0]}」有 ${x[1]} 个点从职业起点走不到`).join('；')}`);
    // 换文件从第一档看起；刷新同一份时保留正在看的档位。
    let lastFile;
    try { lastFile = JSON.parse(localStorage.getItem(KEY_BDF) || 'null')?.name; } catch (_) { /* 缺记录视作新载入 */ }
    ctx['bd-layers'].rebuildBD(profiles, { light: true, reset: !fileName || lastFile !== fileName });
    try {
      localStorage.setItem(KEY_BD, JSON.stringify(profiles));
      if (fileName) localStorage.setItem(KEY_BDF, JSON.stringify({ name: fileName }));
    }
    catch (e) { throw new Error('BD 已加载，但浏览器没能记住这份档案'); }
    return profiles.length;
  };

  // ---- 顶栏 ----
  function toast(msg, ms) {                               // 轻提示：出现在顶栏下方，到时自动消失
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms || 3500);
  }
  function chip(label, title, onClick) {
    const c = document.createElement('span'); c.className = 'chip'; c.textContent = label; c.title = title;
    c.onclick = onClick; return c;
  }
  function picker(accept, onText, fail) {                 // 选文件窗口（不支持文件夹授权时用；加载 BD 也用它）
    const input = document.createElement('input'); input.type = 'file'; input.accept = accept; input.hidden = true;
    document.body.appendChild(input);
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0]; input.value = '';
      if (!file) return;
        try { onText(await file.text(), file); } catch (e) { fail(e); }
    });
    return () => input.click();
  }
  // ---- 刷新当前 BD：认两处的文件名——这次打开页面后加载过的（bdFile），和浏览器记住的（KEY_BDF，上次从下拉加载时写的）。
  // 文件夹每次都重新拿：权限还在就直接用；权限被收回（浏览器重启后）弹一个权限确认；浏览器从没连过这个文件夹才弹一次选文件夹窗口。
  // 选文件窗口选的文件只在选的那一刻读得到，那一路（bdFile.picker）刷新时让用户重新选 ----
  let bdFile = null;
  const storedBdFile = () => { try { const f = JSON.parse(localStorage.getItem(KEY_BDF)); return f && f.name ? { name: String(f.name) } : null; } catch (e) { return null; } };
  const refreshBd = connect => run(async () => {
    const f = bdFile || storedBdFile();
    if (!f) return CAN_DIR ? connect() : toast('还没从文件加载过 BD：先在「⇧加载BD」里选一份', 7000);   // 还没从文件加载过：这次点击当作「连接文件夹」
    if (f.picker) { toast(`「${f.name}」是从选文件窗口选的，刷新不了：请在「⇧加载BD」里重新选一次`, 7000); return; }
    const dir = await ensureDir('read', 'bd');
    if (!dir) { toast('这次没有给权限，再点一次可重试'); return; }
    await me.refreshMenu();                                // 刚连上文件夹时，两个下拉也跟着有内容
    let text;
    try { text = await readText(dir, f.name); }
    catch (e) {
      if (e && e.name === 'NotFoundError') throw new Error(`BD 文件夹里找不到「${f.name}」：文件被改名或删掉了。请在「⇧加载BD」里重新选`);
      throw new Error(`读不到「${f.name}」：${e && e.message}`);
    }
    bdFile = { name: f.name };
    toast(`已刷新 BD：${me.loadBdText(text, f.name)} 个档位（${f.name}）`);
  }, () => {});
  // 点一次按钮：用户取消就悄悄的，别的错才提示
  async function run(act, ok) {
    try { ok(await act()); } catch (e) { if (!(e && e.name === 'AbortError')) toast('操作失败：' + e.message, 9000); }
  }
  let menu = null, bdMenu = null;
  function option(value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; }
  // 重排一个下拉：第一项是标题；有内容列内容（最多最近几份）；拿不到内容时列一项「恢复文件夹权限」，选它只弹权限确认。
  // dir＝已点文件夹里对应的子位置（fillMenu 探测一次传进来），null＝现在没有可用的授权
  async function fillList(sel, title, dir, read, note) {
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    sel.appendChild(option('', title));
    let names = [];
    try { if (dir) names = await read(dir); } catch (e) { names = []; }
    for (const n of names.slice(0, MENU_MAX)) sel.appendChild(option(n, '📄 ' + n));
    if (names.length > MENU_MAX) sel.appendChild(option('', `（还有 ${names.length - MENU_MAX} 份较早的没列出）`));
    sel.value = '';
    if (!names.length) sel.appendChild(option(RESTORE_KEY, `🔁${RESTORE}`));
    sel.title = names.length || !CAN_DIR ? note : `${note}。现在拿不到内容（浏览器重启后权限会被收回）：在下拉里选「${RESTORE}」`;
    return names.length;
  }
  // 下拉的选择：选了文件→onFile(文件夹, 文件名)；选了「恢复」→onRestore()。选完回到第一项
  function onChoose(sel, onFile, onRestore) {
    sel.addEventListener('change', () => run(async () => {
      const v = sel.value; sel.value = '';
      if (v === RESTORE_KEY) return onRestore();
      const dir = v ? await ensureDir('read', sel === menu ? 'picked' : 'bd') : null;
      if (dir && v) await onFile(dir, v);
    }, () => {}));
  }
  let menuQ = Promise.resolve();
  // 探测一次「有没有可用的文件夹授权」：只读、不弹窗。探测本身出错按没有算
  async function probeDir(sub) {
    try { return CAN_DIR ? await quietDir(sub) : null; } catch (e) { return null; }
  }
  let connChip = null;                                     // 异界页的「🔗连接文件夹」：没有可用授权才显示（有这个按钮的页面才有）
  const fillMenu = async () => {                          // 两个下拉：按已点文件夹（picked/、它里面的 bd/）里现有的文件重排
    const dir = await probeDir('picked');
    if (menu) await fillList(menu, '⇧导入已点', dir, ownArchives, '从已点文件夹里挑一份本树的存档恢复');
    if (bdMenu) await fillList(bdMenu, '⇧加载BD', await probeDir('bd'), loadableBds, '从 BD 文件夹（已点文件夹里的 bd/）里挑一份加载');
    if (connChip) connChip.style.display = dir ? 'none' : '';
  };
  me.refreshMenu = () => (menuQ = menuQ.then(fillMenu, fillMenu));   // 排队，两次刷新叠在一起不会排出重复项
  ctx.onReady(() => {
    const fail = e => toast('导入失败：' + e.message, 9000);
    // 恢复／连接已点文件夹：授权过就只弹权限确认；从没授权过才弹一次选文件夹窗口。用户取消选文件夹是悄悄的，别的错才提示。
    // 顶栏没有单独的按钮：下拉里的「恢复文件夹权限」、没加载过 BD 时的「↻刷新BD」走这里
    const connect = () => run(async () => {
      const dir = await ensureDir('readwrite', 'bd');
      if (!dir) { toast('这次没有给权限，再点一次可重试'); return; }
      await me.refreshMenu();
      toast(me.loadBdText ? '已连接已点文件夹：导出已点、导入已点、加载 BD 都能直接用了。还没加载过 BD：在「⇧加载BD」里选一份'
        : '已连接已点文件夹：导出已点、导入已点都能直接用了');
    }, () => {});
    const chips = [
      chip('⇩导出已点', '把当前已点存成 JSON 文件，直接写进已点文件夹（MMDDNN-已点-树名.json）',
        () => run(me.exportPicked, n => { if (n) toast(`已导出 ${n}`); else if (!CAN_DIR) toast('已下载已点存档'); })),
    ];
    if (CAN_DIR) {
      menu = document.createElement('select'); menu.className = 'chip';
      onChoose(menu, async (dir, v) => toast(`已导入 ${me.importPickedText(await readArchive(dir, v))} 个已点（${v}）`), connect);
      chips.push(menu);
    } else {
      chips.push(chip('⇧导入已点', '选一个已点存档文件，按里面的顺序恢复已点',
        picker('.json', t => toast(`已导入 ${me.importPickedText(t)} 个已点`), fail)));
    }
    if (me.loadBdText && Object.keys(Trees.sources).length) {
      if (CAN_DIR) {
        bdMenu = document.createElement('select'); bdMenu.className = 'chip';
        onChoose(bdMenu, async (dir, v) => {
          const n = me.loadBdText(await readText(dir, v), v);
          bdFile = { name: v };
          toast(`已加载 BD：${n} 个档位（${v}）`);
        }, connect);
        chips.push(bdMenu);
      } else {
        chips.push(chip('⇧加载BD', '选一份 BD 文件（规范构筑或 Maxroll 导出 JSON），即时换成这份的档位',
          picker('.json', (t, file) => {
            const n = me.loadBdText(t);
            bdFile = file && file.name ? { name: file.name, picker: true } : null;
            toast(`已加载 BD：${n} 个档位`);
          }, e => toast('BD 加载失败：' + e.message, 9000))));
      }
    }
    if (CAN_DIR) {
      chips.push(chip('📁已点文件夹', '在资源管理器里打开已点文件夹（工具目录下的 picked/；BD 文件在它里面的 bd/），方便手动清理旧的存档',
        () => { location.href = 'poe2trees-picked://open'; }));   // 网页打不开资源管理器，借外部协议；登记办法见 register_protocol.py
    }
    // 异界页没有「↻刷新BD」兼任连接，所以按需留一个「🔗连接文件夹」（1214 用户要求加回）：开页先藏起来，refreshMenu 探测完再决定显隐
    if (CAN_DIR && !me.loadBdText) {
      connChip = chip('🔗连接文件夹', '连接已点文件夹（工具目录下的 picked/）：授权过就只弹权限确认，从没授权过才选一次文件夹。连上后这个按钮会消失', connect);
      connChip.style.display = 'none';
      chips.push(connChip);
    }
    if (me.loadBdText && Object.keys(Trees.sources).length)       // 最右（1214 用户定）：重读上次加载的那份 BD；没加载过时当作连接文件夹
      chips.push(chip('↻刷新BD', '重新读一遍上次加载的那份 BD 文件（在硬盘上改过它以后用）。还没加载过 BD 时，点它连接已点文件夹', () => refreshBd(connect)));
    const cnt = ctx.search.count;
    if (cnt && cnt.parentNode) for (const c of chips) cnt.parentNode.insertBefore(c, cnt);
    me.refreshMenu();
    if (ctx['bd-layers'] && ctx['bd-layers'].staleNote) toast(ctx['bd-layers'].staleNote, 15000);   // 浏览器记住的是旧版本树的 BD：档位模块没恢复，这里告诉用户
  });


  return me;
});
