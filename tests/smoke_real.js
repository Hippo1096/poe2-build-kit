// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 无头浏览器真实加载冒烟：页面有无报错、顶栏新按钮在、加载 BD 后档位数正确、导出下载能触发。
// 用法：node smoke_real.js <页面html> <passive|atlas> <Maxroll 导出件>
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const [HTML, TREE, MAXROLL] = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333 + Math.floor(Math.random() * 500);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-smoke-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let list = null;
  for (let i = 0; i < 40 && !list; i++) { await sleep(250); try { list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); } catch (e) {} }
  const page = list.find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pending = new Map(), errors = [], logs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' '));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') logs.push('log: ' + d.params.entry.text);
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value; };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Page.navigate', { url: pathToFileURL(path.resolve(HTML)).href });
  await sleep(2500);
  const out = {};
  out.title = await ev('document.title');
  out.bar = await ev("[...document.getElementById('bar').children].map(c => c.id || c.textContent).join(' | ')");
  out.toastStyle = await ev("!![...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => r.selectorText === '.toast'); } catch (e) { return false; } })");
  out.layersBefore = await ev(`Trees.env['bd-layers'] ? Object.keys(Trees.env['bd-layers'].LAYERS).length : '（异界页无档位）'`);
  if (TREE === 'passive') {
    // 点「加载BD」→ 选文件那一步无头浏览器里没法替用户点，这里把同一份文本喂给按钮背后的同一个函数
    const text = JSON.stringify(fs.readFileSync(MAXROLL, 'utf8'));
    out.loaded = await ev(`Trees.env.archive.loadBdText(${text})`);
    out.layersAfter = await ev(`Object.keys(Trees.env['bd-layers'].LAYERS).length`);
    out.remembered = await ev('JSON.parse(localStorage.getItem("bdmap_profiles_v1")).length');
    out.badFile = await ev("(function(){ try { Trees.env.archive.loadBdText('{\"hello\":1}'); return '没报错'; } catch (e) { return e.message; } })()");
  }
  out.exported = await ev("(function(){ const d = Trees.env.archive.exportData(); return Object.keys(d).sort().join(',') + ' / 已点 ' + d.order.length; })()");
  out.nodes = await ev('Object.keys(Trees.data.nodes).length');
  out.errors = errors; out.logs = logs;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  process.exit(errors.length || logs.length ? 1 : 0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(2); });
