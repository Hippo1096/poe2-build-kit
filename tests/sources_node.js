// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 用页面里的转换器把一份 BD 文件转成档位列表，打印成 JSON（由 check.py 拿去和 Python 转换器的结果逐字段比）。
// 用法：node sources_node.js <建好的主树页面> <BD 文件> [--no-maxroll]   加 --no-maxroll 时不装 Maxroll 转换器（自证用）
'use strict';
const fs = require('fs');
const [HTML, FILE, FLAG] = process.argv.slice(2);
const html = fs.readFileSync(HTML, 'utf8');
const D = JSON.parse(html.match(/const DATA = (\{.*?\});\nconst CONFIG/s)[1]);
globalThis.window = globalThis;
const run = src => new Function('window', src)(globalThis);
run(fs.readFileSync(require('path').join(__dirname, '..', 'kernels', 'core.js'), 'utf8'));
for (const f of fs.readdirSync(require('path').join(__dirname, '..', 'modules')).filter(x => x.startsWith('bd-source-')).sort()) {
  if (FLAG === '--no-maxroll' && f.includes('maxroll')) continue;
  run(fs.readFileSync(require('path').join(__dirname, '..', 'modules', f), 'utf8'));
}
window.Trees.data = { nodes: D.nodes, starts: D.starts };
try { console.log(JSON.stringify(window.Trees.toProfiles(JSON.parse(fs.readFileSync(FILE, 'utf8'))))); }
catch (e) { console.log(JSON.stringify({ error: e.message })); process.exit(3); }
