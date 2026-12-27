// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-25
// 手动已点的升华点也要有已点通路（粉线）。根因（1225 用户报「升华树里点了没有紫色连线」）：升华区与主树
// 在邻接上不连通（头像连线只画不进邻接），原 pickedPath 只从职业起点长树，BFS 够不着升华区。
// 修法：升华已点单独成簇、各从该升华的升华根长。用法：node tests/test_asc_picked_path.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
const env = makeEnv(), w = env.window;
new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w);
const S = w.Trees.env, byId = S.viewer.byId, adj = S.viewer.adj;

const ascName = 'Knight';                                   // 骑士：升华根 39383
const root = '39383';                                       // 骑士升华根（ascStarts.Knight）
const group = Object.keys(byId).filter(id => byId[id].asc === ascName && !byId[id].root);
check('取样：骑士升华组有节点', group.length > 3, String(group.length));
check('取样：升华根在邻接里', (adj[root] || []).length > 0, root);

// 沿邻接从根往外取一条链上的三个点（根的直接邻居 → 再往外一步）
const first = adj[root].find(id => byId[id] && byId[id].asc === ascName);
const second = (adj[first] || []).find(id => id !== root && byId[id] && byId[id].asc === ascName);
check('取样：能从根走两步到升华点', Boolean(first && second), first + '→' + second);

S.picked.togglePick(first);
S.picked.togglePick(second);
const lit = S.viewer.edgeEls.filter(e => e.classList.contains('picked'));
check('升华已点：通路画出来（2 个点 2 条边：根→first、first→second）', lit.length === 2, String(lit.length));
check('升华已点：通路含根→第一个点的边', lit.some(e => (e.dataset.a === root && e.dataset.b === first) || (e.dataset.b === root && e.dataset.a === first)));
check('升华已点：绿点标记也在', S.picked.picked.has(first) && S.picked.picked.has(second));

// 主树已点不受影响：点一个主树点，职业起点方向的边也要亮
const main = Object.keys(byId).find(id => !byId[id].asc && !byId[id].root && !S.viewer.startIds.has(id) && (adj[id] || []).some(x => S.viewer.startIds.has(x)));
S.picked.togglePick(main);
const lit2 = S.viewer.edgeEls.filter(e => e.classList.contains('picked'));
check('主树已点照旧亮', lit2.length === 3, String(lit2.length));   // 主树 1 条（起点→该点）＋升华 2 条

process.exit(fails ? 1 : 0);
