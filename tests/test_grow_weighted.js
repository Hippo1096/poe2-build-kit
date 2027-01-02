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


// 剪枝：先经 t 接远点 d，再直接接 u（u 本身是必选点），t 变成冗余叶子 → 应被摘掉
{
  const adj2 = { S: ['t', 'u'], t: ['S', 'u'], u: ['S', 't', 'd'], d: ['u'] };
  const order = [];
  const pruned = [];
  const e3 = TreeAlgos.growWeighted(new Set(['d', 'u']), () => 'S', adj2, () => 1, { rootless: false, outOrder: order, skipInOrder: new Set(['S']), pruned });
  check('剪枝：冗余过渡点 t 被摘掉', !e3.has('t|u') && !e3.has('u|t'));
  check('剪枝：必选点 d、u 都还连通', [...e3].some(e => e.split('|').includes('d')) && [...e3].some(e => e.split('|').includes('u')));
    check('剪枝：点击序列不含 t', !order.includes('t'));
  check('剪枝：序列是必选点优先的行走序', order.slice(0, 2).join() === 'u,d');
}
{
  // 权重贪心序：高权重核心 b 先于低权重小点 a（过渡点 S2 在 b 之前被点）
  const order = [];
  TreeAlgos.growWeighted(new Set(['a', 'b']), rootOf, adj, wfn, { rootless: false, outOrder: order, skipInOrder: new Set(['S']) });
  check('权重序：b（高权重）先于 a', order.indexOf('b') < order.indexOf('a'));
  check('权重序：过渡点 S2 在 b 前', order.indexOf('S2') < order.indexOf('b'));
}
process.exit(fails ? 1 : 0);
