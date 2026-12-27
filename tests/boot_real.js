// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 真浏览器、不带替身：浏览器里记着一份 BD 和点亮状态时，页面打开/刷新后「正在看哪一档、通路画没画」对不对。
// 与 dir_auth_real.js 不同：这里不替换任何浏览器能力，只是先在页面里把「记住的 BD／点亮状态」写进本地存储，再刷新。
// 用法：node tests/boot_real.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9900 + Math.floor(Math.random() * 90);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-boot-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }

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
  const url = pathToFileURL(path.join(ROOT, 'out', 'BD天赋树.html')).href;
  await send('Page.navigate', { url }); await sleep(2500);
  // 让页面自己算出要记住的东西：用真实文件走一遍真实的「加载BD」，点亮状态再手动改
  const bdText = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8')));
  const reload = async () => { await send('Page.reload'); await sleep(2500); };
  const look = async () => ev(`(() => { const S = Trees.env, L = S['bd-layers'];
    return { 通路: S.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).length, 编号: S.marks.overlayLists().badges.length,
      点亮: [...L.visibleLayers].join(','), 正在看: String(L.curLayer), 下拉: (document.getElementById('seqsel') || {}).value }; })()`);

  // ---- 一、主动加载 BD（没有任何档点亮过）：自动点亮正在看的那一档，通路直接出来 ----
  await ev(`localStorage.setItem('bdmap_layers_v1', '[]'); Trees.env.archive.loadBdText(${JSON.stringify(bdText)}); 1`);
  await sleep(500);
  let s = await look();
  check('主动加载 BD：自动点亮波次 1、正在看波次 1，通路 32 条（含职业起点出去的 1 条）、编号 32 个', s.点亮 === 'p0' && s.正在看 === 'p0' && s.通路 === 32 && s.编号 === 32, JSON.stringify(s));   // 这个浏览器里没有手动标的已点，整档都编号
  check('主动加载 BD：点亮状态记进了浏览器', (await ev(`localStorage.getItem('bdmap_layers_v1')`)) === '["p0"]');
  // ---- 二、刷新：记住的 BD 与点亮状态都恢复，通路直接出来 ----
  await reload(); s = await look();
  check('刷新后：恢复波次 1，通路直接在（不用再点任何东西）', s.点亮 === 'p0' && s.正在看 === 'p0' && s.通路 === 32, JSON.stringify(s));
  // ---- 三、记着「只点亮波次 3」：刷新后正在看的就是波次 3 ----
  await ev(`localStorage.setItem('bdmap_layers_v1', '["p2"]'); 1`);
  await reload(); s = await look();
  check('记着点亮波次 3：刷新后正在看波次 3，通路 66 条（含职业起点出去的 2 条）、编号 66 个', s.点亮 === 'p2' && s.正在看 === 'p2' && s.通路 === 66 && s.编号 === 66, JSON.stringify(s));
  // ---- 四、真人点击芯片：点哪档、面板看哪档、正在看哪档，三者一致 ----
  const click = async text => {
    const r = await ev(`(() => { const c = [...document.querySelectorAll('.chip[data-l]')].find(c => c.textContent.startsWith(${JSON.stringify(text)})); if (!c) return null; const b = c.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (!r) return false;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await sleep(800); return true;
  };
  check('找到「波次2」芯片并真人点击', await click('波次2')); s = await look();
  check('点「波次2」芯片后：正在看波次 2、下拉显示波次 2、通路 51 条（含职业起点出去的 1 条）、编号 51 个', s.正在看 === 'p1' && s.下拉 === 'p1' && s.通路 === 51 && s.编号 === 51, JSON.stringify(s));
  // ---- 六、两个下拉与旁边的按钮同一种字（原生外观关掉，文字由页面自己画；1212 用户报「导入已点」比「加载BD」字大） ----
  {
    const f = await ev(`(() => { const g = e => { const c = getComputedStyle(e); return [c.appearance, c.fontFamily, c.fontSize, e.getBoundingClientRect().height]; };
      const sels = [...document.querySelectorAll('#bar select')], span = document.querySelector('#bar span.chip');
      return { sels: sels.map(g), span: g(span), n: sels.length }; })()`);
    // 两个下拉＝导入已点、加载BD（职业下拉 1213 用户令去掉）；数目要卡住：多一个少一个都说明顶栏变了
    check('两个下拉（导入已点、加载BD）都不用原生外观，字体字号高度与旁边按钮一致', f.n === 2 && f.sels.every(s => s[0] === 'none' && s[1] === f.span[1] && s[2] === f.span[2] && Math.abs(s[3] - f.span[3]) < 1), JSON.stringify(f));
    await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1100, height: 46, scale: 2 } }).then(s => fs.writeFileSync(path.join(os.tmpdir(), 'trees-bar.png'), Buffer.from(s.result.data, 'base64')));
  }
  // ---- 五、顶栏：搜索框窄（约 150），窗口不够时它先让位；按钮不换行、不出界（1212 用户报「有点太宽了，左边搜索框一半足够」） ----
  for (const w of [1600, 1266, 1100]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300);
    const bar = await ev(`(() => { const q = document.getElementById('q').getBoundingClientRect(), kids = [...document.querySelectorAll('#bar > *')];
      return { q: q.width, tall: kids.filter(k => k.getBoundingClientRect().height > 34).length, out: kids.filter(k => k.getBoundingClientRect().right > innerWidth + 1).length }; })()`);
    check(`窗口 ${w}：搜索框不超过 160、顶栏按钮都不换行、不出界`, bar.q <= 160 && bar.q >= 100 && bar.tall === 0 && bar.out === 0, JSON.stringify(bar));
  }
  chrome.kill();
  if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
  console.log('页面打开与芯片点击（真浏览器，无替身）：全部通过');
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
