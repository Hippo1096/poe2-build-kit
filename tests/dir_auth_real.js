// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 真浏览器测试：文件夹授权这条链路。系统自带的「选文件夹」窗口脚本代点不了，所以把它和浏览器授权数据库换成可控的替身，
// 其余（页面、顶栏、下拉、读真实文件夹里的文件）都是真的。替身按浏览器的规矩来：权限参数只认 'read'／'readwrite'，传错就抛错。
// 口径（1212 用户定）：只授权「已点文件夹」picked 一个；BD 放在它里面的 bd/ 子文件夹。已授权过的文件夹恢复权限只弹确认按钮，
// 不弹选文件夹窗口；选文件夹窗口只在从没授权过时出现一次。
// 场景写在网址的 # 后面：
//   granted  已授权，权限还在
//   prompt   已授权，但权限被浏览器收回（重启后），用户点「恢复」时给权限
//   none     什么授权都没有；替身返回 picked 文件夹
//   wrong    什么授权都没有；替身返回一个不叫 picked 的文件夹（选错了）
// 已点文件夹是临时的：测试样例现搭一个叫 picked 的（系统临时目录下），不读、不碰用户的 picked/。
// 用法：node tests/dir_auth_real.js   （在 poe2-trees 目录下；断言全过退出码 0）
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');
// 临时已点文件夹：每次开跑现搭一个（在系统临时目录下），里面放测试样例，不读、不碰用户的 picked/。
// 替身文件夹读的是下面 __pack 里的内容，所以这个文件夹不用真的建在磁盘上；页面只认文件夹名字叫 picked
const TMP = path.join(os.tmpdir(), 'trees-test-' + process.pid, 'picked');
const SAMPLE_BD = path.join(__dirname, 'fixtures', '测试样例-三档递进32-51-66点.json');
const SAMPLE_PICKED = path.join(__dirname, 'fixtures', '112609-已点开荒全部.json');   // 旧工具留下的 93 点存档，节点号在 1.0 树上全在
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9800 + Math.floor(Math.random() * 300);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-dirauth-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }

const FAKE = String.raw`
(() => {
  const sc = (location.hash.match(/scenario=(\w+)/) || [])[1];
  const state = window.__fake = { picker: 0, requests: 0, kv: {}, perm: {}, opts: null };
  const BAD = "The provided value 'mode' is not a valid enum value of type PermissionMode.";
  function dir(abs) {
    return {
      kind: 'directory', name: abs.split('\\').pop(),
      async *entries() { const seen = new Set(); for (const k of Object.keys(window.__pack)) { if (!k.startsWith(abs + '\\')) continue;
        const n = k.slice(abs.length + 1).split('\\')[0]; if (seen.has(n)) continue; seen.add(n); yield [n, { kind: window.__pack[abs + '\\' + n] === null ? 'directory' : 'file' }]; } },
      async getFileHandle(n) { const f = abs + '\\' + n; return { getFile: async () => ({ text: async () => window.__pack[f] }) }; },
      async getDirectoryHandle(n, o) { const d = abs + '\\' + n; if (window.__pack[d] === undefined) { if (!(o && o.create)) throw new Error('NotFoundError'); window.__pack[d] = null; } return dir(d); },
      async queryPermission(d) { if (d.mode !== 'read' && d.mode !== 'readwrite') throw new TypeError(BAD); return state.perm[abs] || 'prompt'; },
      async requestPermission(d) { if (d.mode !== 'read' && d.mode !== 'readwrite') throw new TypeError(BAD); state.requests++; return state.perm[abs] = 'granted'; },
    };
  }
  const open = () => { const r = {}; setTimeout(() => { r.result = { createObjectStore() {}, transaction: (_n, _m) => ({ objectStore: () => ({
    get: k => { const q = { result: state.kv[k] }; setTimeout(() => q.onsuccess && q.onsuccess(), 0); return q; },
    put: (v, k) => { state.kv[k] = v; const q = {}; setTimeout(() => q.onsuccess && q.onsuccess(), 0); return q; } }) }) };
    r.onupgradeneeded && r.onupgradeneeded(); r.onsuccess && r.onsuccess(); }, 0); return r; };
  Object.defineProperty(window, 'indexedDB', { get: () => ({ open }) });
  if (sc === 'granted' || sc === 'prompt') state.kv.pickedDir = dir(window.__PICKED);
  if (sc === 'granted') state.perm[window.__PICKED] = 'granted';
  window.showDirectoryPicker = async o => { state.picker++; state.opts = o || {};
    if (sc === 'none') { state.perm[window.__PICKED] = 'granted'; return dir(window.__PICKED); }
    if (sc === 'wrong') return dir(window.__TOOL);
    throw Object.assign(new Error('cancel'), { name: 'AbortError' }); };
})();
`;

(async () => {
  let list = null;
  for (let i = 0; i < 40 && !list; i++) { await sleep(250); try { list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); } catch (e) {} }
  const page = list.find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  // 页面里没有 require：先把临时已点文件夹的内容打包进去，替身照着它回答。文件夹本身记 null。
  // 已点存档要按页面的存档命名规则（MMDDNN-已点-树名.json）才列进「导入已点」，所以换一个名字放
  const prelude = (() => {
    const bd = path.join(TMP, 'bd');
    const pack = { [TMP]: null, [bd]: null, [path.join(bd, path.basename(SAMPLE_BD))]: fs.readFileSync(SAMPLE_BD, 'utf8'),
      [path.join(TMP, '122001-已点-主树.json')]: fs.readFileSync(SAMPLE_PICKED, 'utf8') };
    return 'window.__pack = ' + JSON.stringify(pack) + '; window.__PICKED = ' + JSON.stringify(TMP) + '; window.__TOOL = ' + JSON.stringify(ROOT) + ';';
  })();
  await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude + FAKE });
  const url = pathToFileURL(path.join(ROOT, 'out', 'BD天赋树.html')).href;
  // 只改 # 后面的字不算重新打开页面，先回空白页再进，场景才会换
  const go = async sc => { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url: url + '#scenario=' + sc }); await sleep(2500); };
  const counts = async () => `弹窗 ${await ev('window.__fake.picker')} 次，申请权限 ${await ev('window.__fake.requests')} 次`;
  const toasts = () => ev("[...document.querySelectorAll('.toast')].map(t => t.textContent).join('／')");
  // 顶栏上看得见的项，按从左到右；下拉写成 下拉[选项…]
  const bar = async () => ev("[...document.querySelectorAll('#bar .chip')].filter(c => c.style.display !== 'none').map(c => c.tagName === 'SELECT' ? '下拉[' + [...c.options].map(o => o.textContent).join(',') + ']' : c.textContent).join(' | ')");
  // 用真实鼠标事件点：选文件夹窗口和权限申请都要求「用户正在操作」，脚本直接调 click() 浏览器不认
  const click = async text => {
    const r = await ev(`(() => { const c = [...document.querySelectorAll('#bar .chip')].find(c => c.tagName === 'SPAN' && c.textContent === ${JSON.stringify(text)}); if (!c) return null; const b = c.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (!r) return '找不到按钮';
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    return '点了';
  };
  // 在某个下拉里选一项（按选项文字找），也算真人操作
  const choose = async (placeholder, text) => {
    const r = await ev(`(() => { const s = [...document.querySelectorAll('#bar select.chip')].find(s => s.options[0].textContent === ${JSON.stringify(placeholder)}); if (!s) return null; const o = [...s.options].find(o => o.textContent.includes(${JSON.stringify(text)})); if (!o) return null; s.focus(); const b = s.getBoundingClientRect(); return [b.left + 20, b.top + b.height / 2, o.index]; })()`);
    if (!r) return '找不到选项';
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await ev(`(() => { const s = document.activeElement; s.selectedIndex = ${r[2]}; s.dispatchEvent(new Event('change')); return 1; })()`);
    return '选了';
  };
  const PICK = '⇧导入已点', BD = '⇧加载BD', RESTORE = '恢复文件夹权限';
  const hasPicked = b => new RegExp('下拉\\[' + PICK + ',📄 ');
  const hasBd = b => new RegExp('下拉\\[' + BD + ',.*测试样例-三档递进32-51-66点\\.json');

  // ---- 顶栏顺序（1214 用户定：去掉「连接文件夹」按钮，「↻刷新BD」放最右）：加载BD 是下拉，在「已点文件夹」左边 ----
  const REFRESH = '↻刷新BD', CONN = '连接文件夹';
  await go('granted');
  const b1 = await bar();
  const pos = t => b1.indexOf(t);
  check('顶栏顺序：导出已点 < 导入已点 < 加载BD < 已点文件夹 < 刷新BD（最右），没有「连接文件夹」',
    pos('⇩导出已点') < pos('下拉[' + PICK) && pos('下拉[' + PICK) < pos('下拉[' + BD) && pos('下拉[' + BD) < pos('📁已点文件夹')
    && pos('📁已点文件夹') < pos(REFRESH) && b1.indexOf('|', pos(REFRESH)) === -1 && !b1.includes(CONN), b1);
  check('已授权：已点下拉列出存档', hasPicked(b1).test(b1), b1);
  check('已授权：加载BD 是下拉，列出已点文件夹 bd/ 里的 BD', hasBd(b1).test(b1), b1);
  check('已授权：页面打开时不弹任何窗', (await counts()) === '弹窗 0 次，申请权限 0 次');
  await click(REFRESH); await sleep(1200);
  check('已授权、还没加载过 BD：点「刷新BD」就是连接文件夹，不弹窗，说已连接', (await counts()) === '弹窗 0 次，申请权限 0 次' && /已连接/.test(await toasts()), (await counts()) + '；' + await toasts());

  // ---- 浏览器重启后权限被收回：下拉还在，里面带「恢复」项；选它只弹确认按钮 ----
  await go('prompt');
  const b2 = await bar();
  check('权限被收回：两个下拉还在，各带一项「恢复文件夹权限」', /下拉\[⇧导入已点,[^|]*恢复文件夹权限/.test(b2) && /下拉\[⇧加载BD,[^|]*恢复文件夹权限/.test(b2), b2);
  check('权限被收回：页面打开时不弹任何窗', (await counts()) === '弹窗 0 次，申请权限 0 次');
  await choose(PICK, RESTORE); await sleep(1500);
  check('权限被收回：在「导入已点」里选恢复——只申请权限，不弹选文件夹窗口', (await counts()) === '弹窗 0 次，申请权限 1 次', (await counts()) + '；' + await toasts());
  const b3 = await bar();
  check('权限被收回：恢复后已点、BD 两个下拉都列出内容', hasPicked(b3).test(b3) && hasBd(b3).test(b3), b3);
  await choose(BD, '测试样例-三档递进32-51-66点'); await sleep(1500);
  check('下拉里选测试样例 BD：加载出三档', (await ev("Object.keys(Trees.env['bd-layers'].LAYERS).length")) === 3, await toasts());

  // ---- 页面重开（浏览器记住了 BD 和文件名）、权限又被收回：点「刷新BD」只申请权限，重读那份文件，不弹选文件夹窗口（1214 用户实测打回后返工） ----
  await go('prompt');
  check('页面重开后：浏览器记住的 BD 还在', (await ev("Object.keys(Trees.env['bd-layers'].LAYERS).length")) === 3, await toasts());
  await click(REFRESH); await sleep(1500);
  check('页面重开后权限被收回：点「刷新BD」只申请一次权限，不弹选文件夹窗口，说已刷新', (await counts()) === '弹窗 0 次，申请权限 1 次' && /已刷新 BD/.test(await toasts()), (await counts()) + '；' + await toasts());
  check('刷新后档位还在', (await ev("Object.keys(Trees.env['bd-layers'].LAYERS).length")) === 3);

  // ---- 浏览器从没连过这个文件夹（但记着 BD 和文件名）：点「刷新BD」弹一次选文件夹窗口，选 picked；之后重读那份 BD，再点不再弹 ----
  await go('none');
  check('无授权：页面打开时不弹窗', (await counts()) === '弹窗 0 次，申请权限 0 次');
  await click(REFRESH); await sleep(2000);
  check('无授权：点「刷新BD」弹一次选文件夹窗口，选对后重读 BD', (await counts()) === '弹窗 1 次，申请权限 0 次' && /已刷新 BD/.test(await toasts()), (await counts()) + '；' + await toasts());
  const b4 = await bar();
  check('无授权：选完之后已点、BD 都是下拉且有内容', hasPicked(b4).test(b4) && hasBd(b4).test(b4), b4);
  await click(REFRESH); await sleep(1500);
  check('无授权：连上以后再点「刷新BD」不再弹窗', (await counts()) === '弹窗 1 次，申请权限 0 次', (await counts()) + '；' + await toasts());

  // ---- 选错了文件夹：说明、不保存；下次点还会弹（不能悄悄记下一个错的） ----
  await go('wrong');
  await click(REFRESH); await sleep(1500);
  check('选错文件夹：说明要选 picked，不报已连接', /请选已点文件夹 picked/.test(await toasts()) && !/已连接|已刷新/.test(await toasts()), await toasts());
  const b5 = await bar();
  check('选错文件夹：没有保存下来（下拉里仍只有恢复项）', b5.includes('下拉[⇧导入已点,🔁恢复文件夹权限]') && b5.includes('下拉[⇧加载BD,🔁恢复文件夹权限]'), b5);

  check('全程页面脚本无未捕获报错', errors.length === 0, errors.join('；'));
  chrome.kill();
  if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
  console.log('文件夹授权：全部通过');
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
