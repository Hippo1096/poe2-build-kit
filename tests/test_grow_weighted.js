// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-03
// 权重贪心生长：权重大的已点先接入；同权重退化为最近优先（与 growTree 同边集）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const window = { TreeAlgos: {} };
const sandbox = { window };
vm.createContext(sandbox);
for (const f of ['tree-grow.js', 'tree-grow-weighted.js'])
  vm.runInContext('with(window){' + fs.readFileSync(path.join(__dirname, '..', 'algorithms', f), 'utf8') + '\n}', sandbox);
const TreeAlgos = window.TreeAlgos;

let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }

// 拓扑：S(起点)-a；S-S2-b。a 是小点(w=1)，b 是核心(w=1.93)。
// 手动已点＝{a, b}：b 权重高，应先沿 S-S2 接 b，a 再连 S。
const adj = { S: ['a', 'S2'], a: ['S'], S2: ['S', 'b'], b: ['S2'] };
const wfn = id => ({ S: 0, S2: 0, a: 1, b: 1.93 }[id] || 0);
const picked = new Set(['a', 'b']);
const rootOf = () => 'S';

const edges = TreeAlgos.growWeighted(picked, rootOf, adj, wfn, { rootless: false });
check('接入了全部已点', ['a', 'b'].every(id => [...edges].some(e => e.split('|').includes(id))));
check('b 的通路走 S2（先接高权重）', edges.has('b|S2') && edges.has('S2|b'));
check('a 连到 S', edges.has('a|S'));

// 全同权重：退化为最近优先（与 growTree 同边集）
const edges2 = TreeAlgos.growWeighted(new Set(['a', 'b']), rootOf, adj, () => 0, { rootless: false });
const g2 = TreeAlgos.growTree(['a', 'b'], rootOf, adj, { rootless: false });
check('同权重退化为最近优先（与 growTree 同边集）', [...edges2].sort().join() === [...g2].sort().join());

process.exit(fails ? 1 : 0);
