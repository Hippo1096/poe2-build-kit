// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 接到用户正在用的浏览器（调试口 9222）看主树页的现场：只读为主；--act 时才模拟真人操作。
// 用法：node cdp_look.js            只读现场
//       node cdp_look.js --act      先读现场 → 模拟在左侧下拉里依次选三档 → 每选一次读一遍通路线
const PORT = 9222;

async function main() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const page = list.find(t => t.type === 'page' && /BD%E5%A4%A9%E8%B5%8B%E6%A0%91|BD天赋树/.test(decodeURIComponent(t.url)));
  if (!page) { console.log('没找到主树页'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const pending = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  const look = async label => {
    const s = await ev(`(() => { const S = Trees.env, L = S['bd-layers'];
      const names = Object.keys(L.LAYERS).map(k => k + ':' + L.LNAMES[k] + ' 共' + L.LAYERS[k].length + ' 还要点' + L.SEQS[k].length + (L.visibleLayers.has(k) ? ' [点亮]' : '')).join('；');
      return {
        页面版本: [...document.styleSheets].some(sh => { try { return [...sh.cssRules].some(r => r.selectorText === 'path.edge.bdpath'); } catch (e) { return false; } }) ? '新版（有 BD 通路样式）' : '旧版（没有 BD 通路样式，没刷新）',
        档位: names, 正在看: L.curLayer === null ? '（无）' : L.curLayer,
        已点数: S.picked.picked.size,
        BD通路线条数: S.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).length,
        已点通路线条数: S.viewer.edgeEls.filter(e => e.classList.contains('picked')).length,
        通路颜色: getComputedStyle(document.body).getPropertyValue('--bdc').trim(),
        顶栏: [...document.querySelectorAll('#bar .chip')].filter(c => c.style.display !== 'none').map(c => c.tagName === 'SELECT' ? '下拉[' + c.options[c.selectedIndex].textContent + ']' : c.textContent).join(' | '),
        左侧面板第一行: (document.querySelector('#sp .seqrow b') || {}).textContent || '（无）',
        面板标题: (document.querySelector('#sp span[title]') || {}).textContent || '',
        图上编号个数: S.marks.overlayLists().badges.length,
      }; })()`);
    console.log(`\n== ${label}`);
    for (const [k, v] of Object.entries(s)) console.log(`  ${k}：${v}`);
    return s;
  };
  await look('现场');
  if (process.argv.includes('--act')) {
    const rect = async () => ev(`(() => { const s = document.getElementById('seqsel'); if (!s) return null; const b = s.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, [...s.options].map(o => o.value)]; })()`);
    const r = await rect();
    if (!r) { console.log('左侧面板里没有档位下拉'); }
    else {
      // 用真实鼠标事件打开下拉、用方向键换档（下拉是系统画的，脚本点不到选项）
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 });
      for (const k of r[2].concat([r[2][0]])) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await ev(`(() => { const s = document.getElementById('seqsel'); s.focus(); s.value = ${JSON.stringify(k)}; s.dispatchEvent(new Event('change')); return 1; })()`);
        await new Promise(res => setTimeout(res, 800));
        await look('面板下拉改选 ' + k + ' 之后');
      }
    }
  }
  ws.close();
}
main().catch(e => { console.error(e); process.exit(1); });
