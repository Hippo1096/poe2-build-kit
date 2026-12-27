// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 真浏览器：手动标了已点之后点「↻刷新BD」，路线、编号、正在看的档、手动已点都不变（2026-12-14 用户四张截图：
// 「前三张点下去都正常的，一点刷新bd按钮，就变成第四图」——岔口那个点变成已点没编号，后面的点重新从 1 数起，通路换了一条）。
// 文件夹授权用替身（与 dir_auth_real.js 同一套：只换「选文件夹」窗口与授权数据库，其余都是真的），BD 放在临时的 bd/ 里，不碰用户的 picked/。
// 两个入口都验：点「↻刷新BD」重读文件；页面重开（浏览器记着 BD、文件名与已点）。
// 环境变量 POE2_TREES_BD＝换一份 BD 文件来跑（只读，内容打包进页面）；不设就用测试样例。
// 用法：node tests/refresh_real.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');
const SAMPLE_BD = process.env.POE2_TREES_BD || path.join(__dirname, 'fixtures', '测试样例-三档递进32-51-66点.json');
const SHOTS = process.env.POE2_TREES_SHOTS || '';                 // 给了目录就把刷新前后的截图放进去（复现留证用；目录不在这里现建）
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(os.tmpdir(), 'trees-test-' + process.pid, 'picked');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9700 + Math.floor(Math.random() * 90);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-refresh-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }

const FAKE = String.raw`
(() => {
  const state = window.__fake = { kv: {}, perm: {} };
  function dir(abs) {
    return {
      kind: 'directory', name: abs.split('\\').pop(),
      async *entries() { const seen = new Set(); for (const k of Object.keys(window.__pack)) { if (!k.startsWith(abs + '\\')) continue;
        const n = k.slice(abs.length + 1).split('\\')[0]; if (seen.has(n)) continue; seen.add(n); yield [n, { kind: window.__pack[abs + '\\' + n] === null ? 'directory' : 'file' }]; } },
      async getFileHandle(n) { const f = abs + '\\' + n; return { getFile: async () => ({ text: async () => window.__pack[f] }) }; },
      async getDirectoryHandle(n, o) { const d = abs + '\\' + n; if (window.__pack[d] === undefined) { if (!(o && o.create)) throw new Error('NotFoundError'); window.__pack[d] = null; } return dir(d); },
      async queryPermission() { return 'granted'; },
      async requestPermission() { return 'granted'; },
    };
  }
  const open = () => { const r = {}; setTimeout(() => { r.result = { createObjectStore() {}, transaction: () => ({ objectStore: () => ({
    get: k => { const q = { result: state.kv[k] }; setTimeout(() => q.onsuccess && q.onsuccess(), 0); return q; },
    put: (v, k) => { state.kv[k] = v; const q = {}; setTimeout(() => q.onsuccess && q.onsuccess(), 0); return q; } }) }) };
    r.onupgradeneeded && r.onupgradeneeded(); r.onsuccess && r.onsuccess(); }, 0); return r; };
  Object.defineProperty(window, 'indexedDB', { get: () => ({ open }) });
  state.kv.pickedDir = dir(window.__PICKED); state.perm[window.__PICKED] = 'granted';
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
  const name = '设计-刷新测试.json';
  const prelude = 'window.__pack = ' + JSON.stringify({ [TMP]: null, [path.join(TMP, 'bd')]: null, [path.join(TMP, 'bd', name)]: fs.readFileSync(SAMPLE_BD, 'utf8') })
    + '; window.__PICKED = ' + JSON.stringify(TMP) + ';';
  await send('Page.addScriptToEvaluateOnNewDocument', { source: prelude + FAKE });
  const url = pathToFileURL(path.join(ROOT, 'out', 'BD天赋树.html')).href;
  const go = async () => { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url }); await sleep(2500); };
  const toasts = () => ev("[...document.querySelectorAll('.toast')].map(t => t.textContent).join('／')");
  const click = async text => {
    const r = await ev(`(() => { const c = [...document.querySelectorAll('#bar .chip')].find(c => c.tagName === 'SPAN' && c.textContent === ${JSON.stringify(text)}); if (!c) return null; const b = c.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (!r) return false;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    return true;
  };
  const chooseBd = async () => {
    const r = await ev(`(() => { const s = [...document.querySelectorAll('#bar select.chip')].find(s => s.options[0].textContent === '⇧加载BD'); const o = s && [...s.options].find(o => o.textContent.includes(${JSON.stringify(name)})); if (!o) return null; s.focus(); const b = s.getBoundingClientRect(); return [b.left + 20, b.top + b.height / 2, o.index]; })()`);
    if (!r) return false;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await ev(`(() => { const s = document.activeElement; s.selectedIndex = ${r[2]}; s.dispatchEvent(new Event('change')); return 1; })()`);
    await sleep(1200);
    return true;
  };
  const shot = async tag => { if (!SHOTS) return; const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, tag + '.png'), Buffer.from(s.result.data, 'base64')); };
  // 页面现状：正在看的档、点亮了哪些档、固定编号（节点号→第几点，按号排）、BD 通路线（两头小到大）、手动已点、编号徽章数
  const look = async () => ev(`(() => { const S = Trees.env, L = S['bd-layers'], k = L.curLayer;
    return { 正在看: String(k), 档名: k ? L.LNAMES[k] : '', 点亮: [...L.visibleLayers].join(','), 下拉: (document.getElementById('seqsel') || {}).value,
      编号: k ? Object.keys(L.SEQPOS[k]).sort((a, b) => L.SEQPOS[k][a] - L.SEQPOS[k][b]).slice(0, 8).map(id => id + ':' + L.SEQPOS[k][id]) : [],
      通路: S.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).map(e => [e.dataset.a, e.dataset.b].sort((x, y) => x - y).join('-')).sort(),
      已点: [...S.picked.picked], 徽章: S.marks.overlayLists().badges.length }; })()`);
  const brief = s => JSON.stringify({ 正在看: s.正在看, 档名: s.档名, 点亮: s.点亮, 编号: s.编号, 通路条数: s.通路.length, 已点: s.已点, 徽章: s.徽章 });
  const same = (a, b) => a.正在看 === b.正在看 && a.档名 === b.档名 && a.点亮 === b.点亮 && JSON.stringify(a.编号) === JSON.stringify(b.编号) && JSON.stringify(a.通路) === JSON.stringify(b.通路);

  await go();
  check('下拉里选 BD：加载出来', await chooseBd() && (await ev("Object.keys(Trees.env['bd-layers'].LAYERS).length")) >= 1, await toasts());
  const a = await look(); await shot('1-刚加载');
  console.log('刚加载：' + brief(a));
  // 手动点 1 号、2 号（点节点＝切换已点，走页面自己的 togglePick）
  const first = await ev(`(() => { const L = Trees.env['bd-layers'], k = L.curLayer; const ids = [L.RAW[k][0], L.RAW[k][1]]; ids.forEach(id => Trees.env.picked.togglePick(id)); return ids; })()`);
  await sleep(600);
  const b = await look(); await shot('2-手动点了1号2号');
  console.log('手动点 ' + first.join('、') + ' 后：' + brief(b));
  check('手动标已点后编号不跳（12-13 用户令，现有行为）', same(a, b) && b.已点.length === 2, brief(a) + ' → ' + brief(b));
  // 点「↻刷新BD」
  check('找到「↻刷新BD」并真人点击', await click('↻刷新BD')); await sleep(1500);
  const c = await look(); await shot('3-点了刷新BD');
  console.log('点刷新BD 后：' + brief(c) + '；提示：' + await toasts());
  console.log('刷新前后通路不同的条数：' + [...new Set([...a.通路, ...c.通路])].filter(e => !a.通路.includes(e) || !c.通路.includes(e)).length);
  check('刷新BD 后：正在看的档、编号、BD 通路与刷新前一致', same(a, c), brief(a) + ' → ' + brief(c));
  check('刷新BD 后：手动标的已点还在', JSON.stringify(c.已点) === JSON.stringify(first), JSON.stringify(c.已点));
  check('刷新BD 后：提示说已刷新', /已刷新 BD/.test(await toasts()), await toasts());
  // 页面重开（浏览器记着 BD、文件名、已点、点亮状态）
  await go(); await sleep(500);
  const d = await look(); await shot('4-页面重开');
  console.log('页面重开后：' + brief(d));
  check('页面重开后：正在看的档、编号、BD 通路与刷新前一致，手动已点还在', same(a, d) && JSON.stringify(d.已点) === JSON.stringify(first), brief(a) + ' → ' + brief(d));
  check('全程页面脚本无未捕获报错', errors.length === 0, errors.join('；'));
  chrome.kill();
  if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
  console.log('手动标已点后刷新BD（真浏览器）：全部通过');
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
