// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 异界页「🔗连接文件夹」按钮按需显示（用户 1214：「异界天赋树里，连接文件夹按钮还是必要的，可否按需显示，加回来」）。
// 口径：没有可用的文件夹授权时显示，点它走原来的 connect（ensureDir），连上后消失；授权正常时不显示、不占位。
// 「有没有可用授权」沿用下拉列表同一个判定 quietDir（只读探测，拿不到返回 null），不另造。
// 主树页不变：没有这个按钮，「↻刷新BD」在最右兼任连接。
// 模拟环境＝tests/fakedom.js ＋ 假的 IndexedDB／文件夹句柄（写法同 test_refresh_bd.js）。用法：node tests/test_atlas_connect.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
const htmlOf = f => fs.readFileSync(path.join(ROOT, 'out', f), 'utf8');
const scripts = f => [...htmlOf(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
const wait = ms => new Promise(r => setTimeout(r, ms));
const CONN = '连接文件夹', BTNL = '↻刷新BD';
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const abort = () => { throw Object.assign(new Error('用户取消了选文件夹'), { name: 'AbortError' }); };

// 支持文件夹授权的浏览器。page＝'异界天赋树.html'／'BD天赋树.html'；o 的写法同 test_refresh_bd.js：
//   handle  浏览器记着已点文件夹的句柄（false＝从没连过）
//   perm    句柄现在的权限：'granted' 还在／'prompt' 被收回（点按钮时申请，o.deny＝true 则被拒）
//   pick    从没句柄时选文件夹窗口的结果：'picked' 选对／'wrong' 选错／别的＝用户取消
//   files   文件夹里的已点存档（给 dropdown 列内容用）
function bootDir(page, o) {
  o = o || {};
  const env = makeEnv(), kv = new Map(), state = { picker: 0, requests: 0, opts: null };
  const req = act => { const q = {}; setTimeout(() => act(q), 0); return q; };
  const os = () => ({ get: k => req(q => { q.result = kv.get(k); q.onsuccess(); }), put: (v, k) => req(q => { kv.set(k, v); q.onsuccess(); }) });
  const db = { createObjectStore() {}, transaction: () => ({ objectStore: os }) };
  env.window.indexedDB = { open: () => req(q => { q.result = db; q.onsuccess(); }) };
  const files = o.files || {};
  const fh = name => ({ kind: 'file', name, getFile: async () => ({ text: () => Promise.resolve(files[name]) }) });
  let perm = o.perm === undefined ? 'granted' : o.perm;   // 浏览器的规矩：用户批准以后，再查就是 granted
  const dir = { name: 'picked', queryPermission: async () => perm,
    requestPermission: async () => { state.requests++; perm = o.deny ? 'denied' : 'granted'; return perm; },
    entries: async function* () { for (const n of Object.keys(files)) yield [n, fh(n)]; },
    getFileHandle: async n => fh(n), getDirectoryHandle: async () => dir };
  const wrong = { name: '别的文件夹' };
  env.window.showDirectoryPicker = async opts => { state.picker++; state.opts = opts || {}; if (o.pick === 'picked') return dir; if (o.pick === 'wrong') return wrong; return abort(); };
  new Function('window', 'with(window){\n' + scripts(page) + '\n}')(env.window);
  const S = env.window.Trees.env, bar = env.document.getElementById('bar');
  if (o.handle !== false) kv.set('pickedDir', dir);
  const btn = () => bar.children.find(c => c.tag === 'span' && (c.textContent || '').includes(CONN));
  const shown = c => c && c.style.display !== 'none';
  // 开页时有一次探测（异步）：等它跑完再断言显隐
  const settle = () => wait(400);
  return { env, state, bar, S, btn, shown, settle,
    toasts: () => env.body.children.filter(c => c.classList.contains('toast')).map(c => c.textContent),
    click: async () => { btn().onclick(); await wait(400); } };
}

(async () => {
  const boot = async (page, o) => { const r = bootDir(page, o); await r.settle(); return r; };
  // ---- ② 授权正常：按钮在页面里但隐藏，不占位 ----
  {
    const r = await boot('异界天赋树.html');
    check('异界页、授权正常：「连接文件夹」隐藏（display:none，不占位）', r.btn() && !r.shown(r.btn()), r.btn() ? 'display=' + r.btn().style.display : '按钮不在页面里');
    await wait(50);
    check('异界页、授权正常：页面打开时不弹任何窗', r.state.picker === 0 && r.state.requests === 0, JSON.stringify(r.state));
    const at = r => r.bar.children.indexOf(r.btn()), open = r.bar.children.findIndex(c => c.textContent === '📁已点文件夹');
    check('异界页：按钮在顶栏里、排在「已点文件夹」之后、计数之前', at(r) > open && open >= 0 && at(r) < r.bar.children.length - 1, r.bar.children.map(c => c.textContent).join(' | '));
    check('异界页：按钮与旁边按钮同一个样式类（chip），字体字号高度跟着一致', r.btn().classList.contains('chip') && r.bar.children[open].classList.contains('chip'));
    check('异界页没有「↻刷新BD」（那页没有加载 BD，所以要有连接按钮）', !r.bar.children.some(c => c.textContent === BTNL));
  }
  // ---- ① 从没连过：按钮可见；③ 点它走原来的 ensureDir：弹一次选文件夹窗口，连上后按钮消失 ----
  {
    const r = await boot('异界天赋树.html', { handle: false, pick: 'picked' });
    check('异界页、从没连过：「连接文件夹」可见', r.shown(r.btn()), r.btn() ? 'display=' + r.btn().style.display : '按钮不在页面里');
    check('异界页、从没连过：页面打开时不弹窗', r.state.picker === 0);
    await r.click();
    check('从没连过：点按钮弹一次选文件夹窗口，参数与 ensureDir 原来的一样（id、读写）', r.state.picker === 1 && r.state.opts.id === 'poe2-picked' && r.state.opts.mode === 'readwrite', JSON.stringify(r.state));
    check('从没连过：连上后说已连接', /已连接/.test(r.toasts().join('／')), r.toasts().join('／'));
    check('从没连过：连上后按钮消失', !r.shown(r.btn()), 'display=' + (r.btn() && r.btn().style.display));
  }
  // ---- 权限被收回（浏览器重启后）：按钮可见；点它只申请权限，不弹选文件夹窗口，然后消失 ----
  {
    const r = await boot('异界天赋树.html', { perm: 'prompt' });
    check('权限被收回：「连接文件夹」可见', r.shown(r.btn()));
    await r.click();
    check('权限被收回：点按钮只申请一次权限，不弹选文件夹窗口', r.state.picker === 0 && r.state.requests === 1, JSON.stringify(r.state));
    check('权限被收回：连上后按钮消失', !r.shown(r.btn()), 'display=' + (r.btn() && r.btn().style.display));
    check('异界页连接后的提示不提「加载 BD」（那页没有这个功能）', !/加载BD/.test(r.toasts().join('／')), r.toasts().join('／'));
  }
  // ---- 没连上（用户这次没给权限／选错文件夹／取消）：按钮留着，下次还能点 ----
  {
    const a = await boot('异界天赋树.html', { perm: 'prompt', deny: true });
    await a.click();
    check('这次没给权限：按钮还在，提示可以再点一次', a.shown(a.btn()) && /再点一次/.test(a.toasts().join('／')), a.toasts().join('／'));
    const b = await boot('异界天赋树.html', { handle: false, pick: 'wrong' });
    await b.click();
    check('选错文件夹：按钮还在，说明要选 picked', b.shown(b.btn()) && /请选已点文件夹 picked/.test(b.toasts().join('／')), b.toasts().join('／'));
    const c = await boot('异界天赋树.html', { handle: false, pick: 'cancel' });
    await c.click();
    check('用户取消：按钮还在，不报错', c.shown(c.btn()) && c.toasts().length === 0, c.toasts().join('／'));
  }
  // ---- 主树页不变：没有这个按钮（刷新BD 在最右兼任连接） ----
  {
    const r = await boot('BD天赋树.html', { handle: false });
    check('主树页：没有「连接文件夹」按钮，即使从没连过', !r.btn() && r.bar.children.some(c => c.textContent === BTNL), r.bar.children.map(c => c.textContent).join(' | '));
  }
  // ---- 不支持文件夹授权的浏览器：没有这个按钮（退回下载与选文件） ----
  {
    const env = makeEnv();
    new Function('window', 'with(window){\n' + scripts('异界天赋树.html') + '\n}')(env.window);
    const bar = env.document.getElementById('bar');
    check('不支持文件夹授权时：异界页没有「连接文件夹」按钮', ![...bar.children].some(c => (c.textContent || '').includes(CONN)), [...bar.children].map(c => c.textContent).join(' | '));
  }
  console.log(fails ? `合计 ${fails} 项不过` : '异界页连接文件夹按钮：全部通过');
  process.exit(fails ? 1 : 0);
})();
