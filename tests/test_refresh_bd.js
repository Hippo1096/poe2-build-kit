// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 「刷新当前 BD」按钮（1213 加；1214 用户实测打回后返工）。
// 用户原话：「这次选过bd后，下次打开点刷新bd，还是无效，授权过就正常了。可否去掉连接文件夹按钮，把刷新bd放最右边，
// 点第一次就充当连接文件夹的功能。」根因＝按钮只认这次打开页面后加载过的那一份，页面重开后不知道浏览器记住的 BD 对应哪个文件。
// 验收契约（只认行为不认实现）：
//   1. 浏览器记住了 BD 内容和文件名（页面重开）：点「↻刷新BD」重读那份文件，读到的是硬盘上的新内容。
//      权限被收回（浏览器重启后）只弹权限确认；浏览器从没连过这个文件夹才弹一次选文件夹窗口，连上后重读。
//   2. 浏览器只记住了 BD 内容、没有文件名（旧数据）：出提示，不报错，不弹窗。
//   3. 主树页没有「连接文件夹」按钮（异界页另有一个按需显示的，见 test_atlas_connect.js）；「↻刷新BD」在顶栏最右。没加载过 BD 时点它就是连接文件夹。
//   4. 这次打开页面后从下拉加载过的：改了文件再点读到新内容；文件被改名或删除点名说找不到；内容坏了报原因、原档位不动。
//   5. 选文件窗口那条路（不支持文件夹授权的浏览器）维持原样：说明刷新不了、要重新选。
// 文件夹与文件都在内存里，不碰 picked/、user/。用法：node tests/test_refresh_bd.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const htmlOf = f => fs.readFileSync(path.join(ROOT, 'out', f), 'utf8');
const scripts = f => [...htmlOf(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
const html = htmlOf('BD天赋树.html'), atlasHtml = htmlOf('异界天赋树.html');
const page = new Function('window', 'with(window){\n' + scripts('BD天赋树.html') + '\n}');
const NAME_A = '测试样例-三档递进32-51-66点.json', NAME_B = '决斗者-世界切割者-1212手调.json', NAME_OLD = 'BD-瓦拉煞门徒召唤（Maxroll）.json';
const textA = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', NAME_A), 'utf8');
const textB = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', NAME_B), 'utf8');
const textOld = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', NAME_OLD), 'utf8');
const KEY_BD = 'bdmap_profiles_v1', KEY_NAME = 'bdmap_bdfile_v1';
const wait = ms => new Promise(r => setTimeout(r, ms));
const BTNL = '↻刷新BD', BDMENU = '⇧加载BD', CONN = '连接文件夹';
const abort = () => { throw Object.assign(new Error('用户取消了选文件夹'), { name: 'AbortError' }); };

// 支持文件夹授权的浏览器。o＝这次的前提：
//   stored   浏览器记住的 BD 档位；name＝连同记住的文件名
//   handle   浏览器记着已点文件夹的句柄（false＝从没连过）
//   perm     句柄现在的权限：'granted' 还在／'prompt' 被收回（点按钮时申请，o.deny＝true 则被拒）
//   pick     从没句柄时选文件夹窗口的结果：'picked' 选对／'wrong' 选了个不叫 picked 的／别的＝用户取消
function bootDir(o) {
  o = o || {};
  const env = makeEnv(), kv = new Map(), state = { picker: 0, requests: 0 };
  const req = act => { const q = {}; setTimeout(() => act(q), 0); return q; };
  const os = () => ({ get: k => req(q => { q.result = kv.get(k); q.onsuccess(); }), put: (v, k) => req(q => { kv.set(k, v); q.onsuccess(); }) });
  const db = { createObjectStore() {}, transaction: () => ({ objectStore: os }) };
  env.window.indexedDB = { open: () => req(q => { q.result = db; q.onsuccess(); }) };
  const files = {};
  const fh = name => ({ kind: 'file', name, getFile: async () => ({ text: () => Promise.resolve(files[name]) }) });
  const dir = { name: 'picked', queryPermission: async () => (o.perm === undefined ? 'granted' : o.perm),
    requestPermission: async () => { state.requests++; return o.deny ? 'denied' : 'granted'; },
    entries: async function* () { for (const n of Object.keys(files)) yield [n, fh(n)]; },
    getFileHandle: async (n, f) => { if (!(n in files) && !(f && f.create)) throw Object.assign(new Error('没有这个文件：' + n), { name: 'NotFoundError' }); return fh(n); } };
  dir.getDirectoryHandle = async () => dir;                  // 已点文件夹里的 bd/ 就用它自己代表
  const wrong = { name: '别的文件夹' };
  env.window.showDirectoryPicker = async () => { state.picker++; if (o.pick === 'picked') return dir; if (o.pick === 'wrong') return wrong; return abort(); };
  if (o.stored) env.window.localStorage.setItem(KEY_BD, JSON.stringify(o.stored));
  if (o.name) env.window.localStorage.setItem(KEY_NAME, JSON.stringify({ name: o.name }));
  page(env.window);
  const S = env.window.Trees.env, bar = env.document.getElementById('bar');
  if (o.handle !== false) kv.set('pickedDir', dir);
  const L = () => S['bd-layers'];
  const r = { env, state, files, bar, S, T: env.window.Trees, wait, L,
    deep: () => JSON.stringify(L().LAYERS),
    toasts: () => env.body.children.filter(c => c.classList.contains('toast')).map(c => c.textContent),
    labels: () => bar.children.map(c => c.tag === 'select' ? ((c.children[0] || {}).textContent || '') : c.textContent),
    btn: () => bar.children.find(c => c.tag === 'span' && c.textContent === BTNL),
    menu: () => bar.children.find(c => c.tag === 'select' && c.children[0] && c.children[0].textContent === BDMENU),
    refresh: async () => { r.btn().onclick(); await wait(150); },
    loadA: async () => { r.files[NAME_A] = textA; await S.archive.refreshMenu(); await wait(60); r.menu().value = NAME_A; env.fire(r.menu(), 'change'); await wait(150); },
  };
  return r;
}
// 不支持文件夹授权的浏览器：加载 BD 是选文件窗口
function bootPick() {
  const env = makeEnv();
  page(env.window);
  const S = env.window.Trees.env, bar = env.document.getElementById('bar');
  return { env, S, bar, wait,
    btn: () => bar.children.find(c => c.textContent === BTNL),
    toasts: () => env.body.children.filter(c => c.classList.contains('toast')).map(c => c.textContent) };
}
const profilesOf = bootDir().T.toProfiles(JSON.parse(textA));
const nB = () => bootDir().T.toProfiles(JSON.parse(textB)).length;

(async () => {
  // ---- 3. 顶栏：没有「连接文件夹」；「↻刷新BD」最右；没加载过 BD 时它就是连接文件夹 ----
  {
    const r = bootDir(), lab = r.labels();
    check('主树页：「↻刷新BD」在顶栏最右（计数之前）', lab[lab.length - 2] === BTNL && /命中/.test(lab[lab.length - 1]), lab.join(' | '));
    check('主树页：没有「连接文件夹」按钮', !lab.some(t => t.includes(CONN)), lab.join(' | '));
    check('主树页：「已点文件夹」还在，排在「刷新BD」左边', lab.indexOf('📁已点文件夹') >= 0 && lab.indexOf('📁已点文件夹') < lab.indexOf(BTNL));
    check('异界页的 HTML 里有「🔗连接文件夹」的代码（1214 按需加回；主树页不装这个按钮，见上一条的顶栏检查）', atlasHtml.includes('🔗连接文件夹'));
    const atlas = makeEnv();
    new Function('window', 'with(window){\n' + scripts('异界天赋树.html') + '\n}')(atlas.window);
    check('异界页没有「↻刷新BD」按钮（那页没有加载 BD）', ![...atlas.document.getElementById('bar').children].some(c => c.textContent === BTNL));
  }
  {
    const r = bootDir();
    r.files[NAME_A] = textA; await r.S.archive.refreshMenu(); await wait(60);
    await r.refresh();
    const t = r.toasts().join('／');
    check('没加载过 BD 时点刷新＝连接文件夹：已授权过就不弹窗、不申请权限，说已连接并指到「加载BD」', r.state.picker === 0 && r.state.requests === 0 && /已连接/.test(t) && /加载BD/.test(t), `${r.state.picker}／${r.state.requests}／${t}`);
    check('这一下页面没有档位', Object.keys(r.L().LAYERS).length === 0);
  }
  {
    const r = bootDir({ handle: false, pick: 'cancel' });
    await r.refresh();
    check('没加载过 BD、从没连过、用户取消选文件夹：不报错、不出提示', r.state.picker === 1 && r.toasts().length === 0, `${r.state.picker}／${r.toasts().join('／')}`);
  }
  {
    const r = bootDir({ handle: false, pick: 'picked' });
    r.files[NAME_A] = textA;
    await r.refresh(); await wait(80);
    const t = r.toasts().join('／');
    check('没加载过 BD、从没连过：点刷新弹一次选文件夹窗口，选对后说已连接，下拉里列出 BD', r.state.picker === 1 && /已连接/.test(t) && r.menu().children.some(c => c.textContent.includes(NAME_A)), `${r.state.picker}／${t}`);
    await r.refresh();
    check('连上以后再点不再弹窗', r.state.picker === 1);
  }
  {
    const r = bootDir({ handle: false, pick: 'wrong' });
    await r.refresh();
    check('没加载过 BD、选错文件夹：说明要选 picked，不说已连接', /请选已点文件夹 picked/.test(r.toasts().join('／')) && !r.toasts().some(t => /已连接/.test(t)), r.toasts().join('／'));
  }
  {
    const r = bootDir({ perm: 'prompt', deny: true });
    await r.refresh();
    check('没加载过 BD、权限申请被拒：说这次没给权限，不报错、不弹窗', /没有给权限/.test(r.toasts().join('／')) && r.state.picker === 0 && r.state.requests === 1 && !r.toasts().some(t => /失败/.test(t)), `${r.state.picker}／${r.state.requests}／${r.toasts().join('／')}`);
  }

  // ---- 4. 这次打开页面后从下拉加载过的 ----
  {
    const r = bootDir();
    await r.loadA();
    const a = r.deep();
    if (!r.toasts().some(t => t.includes('已加载 BD') && t.includes(NAME_A))) check('取样：从下拉加载后页面有档位', false, r.toasts().join('／'));
    check('从下拉加载后：浏览器把文件名和 BD 一起记住了', JSON.parse(r.env.window.localStorage.getItem(KEY_NAME)).name === NAME_A, r.env.window.localStorage.getItem(KEY_NAME));
    r.files[NAME_A] = textB;                                   // 用户在硬盘上改了同一个文件（这里换成另一份内容，保证读得出差别）
    await r.refresh();
    check('改了文件再点刷新：页面读到新内容', r.deep() !== a, r.toasts().join('／'));
    check('刷新后档位数与新内容一致', Object.keys(r.L().LAYERS).length === nB(), `${Object.keys(r.L().LAYERS).length} / ${nB()}`);
    check('刷新后提示说出文件名', r.toasts().some(t => /刷新/.test(t) && t.includes(NAME_A)), r.toasts().join('／'));
    check('刷新时权限还在：不弹窗、不申请权限', r.state.picker === 0 && r.state.requests === 0);
    const b = r.deep(); await r.refresh();
    check('内容没变时再点刷新：档位不变', r.deep() === b);
  }
  for (const [what, mutate] of [['删除', f => { delete f[NAME_A]; }], ['改名', f => { f['改名后的.json'] = f[NAME_A]; delete f[NAME_A]; }]]) {
    const r = bootDir();
    await r.loadA();
    mutate(r.files);
    const keep = r.deep();
    await r.refresh();
    const t = r.toasts().join('／');
    check(`文件被${what}：提示里说出找不到这个文件`, /找不到/.test(t) && t.includes(NAME_A), t);
    check(`文件被${what}：页面上原来的档位不动`, r.deep() === keep);
  }
  {
    const r = bootDir();
    await r.loadA();
    const keep = r.deep();
    r.files[NAME_A] = textOld;                                 // 0.5 时期的点法：在 1.0 树上不成立
    await r.refresh();
    check('内容变成旧版本点法：报出原因', r.toasts().some(t => /旧版本/.test(t)), r.toasts().join('／'));
    check('内容变成旧版本点法：原来的档位不动', r.deep() === keep);
    r.files[NAME_A] = '坏文件';
    await r.refresh();
    check('内容变成读不出的东西：报出原因', r.toasts().some(t => /失败|认不得/.test(t)), r.toasts().join('／'));
    check('内容变成读不出的东西：原来的档位不动', r.deep() === keep);
    r.files[NAME_A] = textB;                                   // 改好了再刷新：能恢复
    await r.refresh();
    check('文件修好后再点刷新：读到修好后的内容', r.deep() !== keep);
  }

  // ---- 1. 页面重开：浏览器记住了 BD 内容和文件名 ----
  {
    const r = bootDir({ stored: profilesOf, name: NAME_A });   // 上次从下拉加载的 A；这次打开页面显示的是 A
    r.files[NAME_A] = textB;                                   // 关着页面的这段时间，文件在硬盘上被改成了 B
    await wait(60);
    const before = r.deep();
    check('取样：页面打开时恢复的是浏览器记住的 A（三档）', Object.keys(r.L().LAYERS).length === 3, Object.keys(r.L().LAYERS).length);
    await r.refresh();
    check('页面重开后点刷新：读到硬盘上的新内容', r.deep() !== before && Object.keys(r.L().LAYERS).length === nB(), r.toasts().join('／'));
    check('页面重开后点刷新：权限还在，不弹窗、不申请权限', r.state.picker === 0 && r.state.requests === 0, `${r.state.picker}／${r.state.requests}`);
    check('提示说出文件名', r.toasts().some(t => /刷新/.test(t) && t.includes(NAME_A)), r.toasts().join('／'));
    check('浏览器记住的 BD 也换成了新内容', r.env.window.localStorage.getItem(KEY_BD) === JSON.stringify(r.T.toProfiles(JSON.parse(textB))));
  }
  {
    const r = bootDir({ stored: profilesOf, name: NAME_A, perm: 'prompt' });   // 浏览器重启后权限被收回
    r.files[NAME_A] = textB;
    await wait(60);
    await r.refresh();
    check('权限被收回：点刷新只申请一次权限，不弹选文件夹窗口，读到新内容', r.state.requests === 1 && r.state.picker === 0 && Object.keys(r.L().LAYERS).length === nB(), `${r.state.requests}／${r.state.picker}／${r.toasts().join('／')}`);
  }
  {
    const r = bootDir({ stored: profilesOf, name: NAME_A, perm: 'prompt', deny: true });
    r.files[NAME_A] = textB;
    await wait(60);
    const keep = r.deep();
    await r.refresh();
    check('权限被收回、申请被拒：说这次没给权限，不报错，档位不动', /没有给权限/.test(r.toasts().join('／')) && !r.toasts().some(t => /失败/.test(t)) && r.deep() === keep, r.toasts().join('／'));
  }
  {
    const r = bootDir({ stored: profilesOf, name: NAME_A, handle: false, pick: 'picked' });   // 浏览器从没连过这个文件夹
    r.files[NAME_A] = textB;
    await wait(60);
    await r.refresh(); await wait(80);
    check('从没连过文件夹：点刷新弹一次选文件夹窗口，选对后重读那份文件', r.state.picker === 1 && r.state.requests === 0 && Object.keys(r.L().LAYERS).length === nB(), `${r.state.picker}／${r.toasts().join('／')}`);
    await r.refresh();
    check('连上以后再点不弹窗', r.state.picker === 1);
  }
  {
    const r = bootDir({ stored: profilesOf, name: NAME_A, handle: false, pick: 'wrong' });
    r.files[NAME_A] = textB;
    await wait(60);
    const keep = r.deep();
    await r.refresh();
    check('从没连过、选错文件夹：说明要选 picked，不加载', /请选已点文件夹 picked/.test(r.toasts().join('／')) && r.deep() === keep, r.toasts().join('／'));
  }
  {
    const r = bootDir({ stored: profilesOf, name: '不在了的.json' });       // 文件名记着，文件已经没了
    r.files[NAME_A] = textB;
    await wait(60);
    const keep = r.deep();
    await r.refresh();
    const t = r.toasts().join('／');
    check('页面重开后文件已不在：点名说找不到，档位不动', /找不到/.test(t) && t.includes('不在了的.json') && r.deep() === keep, t);
  }

  // ---- 2. 浏览器只记住了 BD 内容、没有文件名（旧数据） ----
  {
    const r = bootDir({ stored: profilesOf });
    await wait(60);
    check('取样：页面打开时恢复了浏览器记住的档位', Object.keys(r.L().LAYERS).length === 3);
    await r.refresh();
    const t = r.toasts().join('／');
    check('只有 BD 没有文件名：提示还没从文件加载过、指到「加载BD」，不报错', /还没从文件加载过|加载BD/.test(t) && !/失败/.test(t), t);
    check('只有 BD 没有文件名：不弹窗、不申请权限、档位还在', r.state.picker === 0 && r.state.requests === 0 && Object.keys(r.L().LAYERS).length === 3, `${r.state.picker}／${r.state.requests}`);
  }

  // ---- 5. 选文件窗口那条路（不支持文件夹授权的浏览器）：维持原样 ----
  {
    const r = bootPick();
    const kids = r.bar.children, i = kids.findIndex(c => c.textContent === BDMENU);
    check('不支持文件夹授权时也有「↻刷新BD」按钮，且在最右（计数之前）', !!r.btn() && i > 0 && kids[kids.length - 2] === r.btn() && /命中/.test(kids[kids.length - 1].textContent), kids.map(c => c.textContent).join(' | '));
    check('不支持文件夹授权时：没有「连接文件夹」按钮', !kids.some(c => (c.textContent || '').includes(CONN)));
    if (r.btn() && i > 0) {
      r.btn().onclick(); await r.wait(30);
      check('选文件窗口这条路：没加载时点刷新不报错', r.toasts().some(t => /加载/.test(t)) && !r.toasts().some(t => /失败/.test(t)), r.toasts().join('／'));
      kids[i].onclick();
      const input = r.env.all.filter(e => e.tag === 'input' && e.type === 'file').pop();
      input.files = [{ name: NAME_A, text: async () => textA }]; r.env.fire(input, 'change'); await r.wait(60);
      const keep = JSON.stringify(r.S['bd-layers'].LAYERS);
      r.btn().onclick(); await r.wait(30);
      const t = r.toasts().join('／');
      check('选文件窗口加载后点刷新：说明这份刷新不了、要重新选，不报错', /重新选/.test(t) && !/失败/.test(t), t);
      check('提示里说出文件名', t.includes(NAME_A), t);
      check('这之后档位不动', JSON.stringify(r.S['bd-layers'].LAYERS) === keep);
    }
  }
  if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
  console.log('刷新当前 BD：全部通过');
})();
