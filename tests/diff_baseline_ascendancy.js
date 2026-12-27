// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 重采基线前的核对：新页面数据与旧基线的差异，必须恰好是「多了升华节点和它们之间的连线」，
// 主树原有的节点、连线一项都不能变。只读。用法：node tests/diff_baseline_ascendancy.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
const env = makeEnv();
new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(env.window);
const D = env.window.Trees.data, B = JSON.parse(fs.readFileSync(path.join(__dirname, 'baseline', 'bd-空状态.json'), 'utf8'));
let bad = 0;
const fail = m => { bad++; console.error('不过：' + m); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 节点
const added = Object.keys(D.nodes).filter(id => !(id in B.nodes));
const gone = Object.keys(B.nodes).filter(id => !(id in D.nodes));
const changed = Object.keys(B.nodes).filter(id => id in D.nodes && !same(B.nodes[id], D.nodes[id]));
// 升华节点的位置是建页时摆的（1213 用户定：放进主树中间的空洞），与基线不同属有意，不算「原有节点变了」
const changedMain = changed.filter(id => !D.nodes[id].asc), movedAsc = changed.filter(id => D.nodes[id].asc);
if (gone.length) fail(`少了 ${gone.length} 个节点`);
if (changedMain.length) fail(`有 ${changedMain.length} 个原有主树节点内容变了：${changedMain.slice(0, 5).join('、')}`);
if (!added.every(id => D.nodes[id].asc)) fail(`新增的节点里有 ${added.filter(id => !D.nodes[id].asc).length} 个不是升华节点`);
// 连线：旧基线每条都还在，多出来的两端都是升华节点
const key = e => e[0] + '|' + e[1];
const cnt = {};
for (const e of B.edges) cnt[key(e)] = (cnt[key(e)] || 0) + 1;
const newEdges = [];
for (const e of D.edges) { const k = key(e); if (cnt[k]) cnt[k]--; else newEdges.push(e); }
const lost = Object.values(cnt).reduce((a, b) => a + b, 0);
if (lost) fail(`少了 ${lost.length !== undefined ? lost : lost} 条原有连线`);
if (!newEdges.every(e => D.nodes[e[0]] && D.nodes[e[0]].asc && D.nodes[e[1]] && D.nodes[e[1]].asc)) fail('多出来的连线里有不是升华节点之间的');
if (!same(D.starts, B.starts)) fail('职业入口变了');
console.log(`原有主树节点 ${Object.keys(B.nodes).filter(id => !B.nodes[id].asc).length} 个、原有连线 ${B.edges.length} 条：${gone.length || changedMain.length ? '有变化' : '都没变'}${movedAsc.length ? `；另有 ${movedAsc.length} 个升华节点换了位置（有意）` : ''}`);
console.log(`新增：升华节点 ${added.length} 个、升华之间的连线 ${newEdges.length} 条`);
console.log(same(D.bounds, B.bounds) ? '初始视图范围没变' : `初始视图范围变了：${JSON.stringify(B.bounds)} → ${JSON.stringify(D.bounds)}`);
if (bad) { console.error(`合计 ${bad} 项不过`); process.exit(1); }
console.log('差异恰好只有升华节点：可以重采基线');
