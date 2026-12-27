// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 已点通路（两页同一个算法：从起点长树）的固定样例。
// 用法：node tests/test_tree_grow.js
'use strict';
globalThis.window = globalThis;
require('../algorithms/tree-grow.js');
const { growTree, nearestStart } = window.TreeAlgos;
const adjOf = es => { const a = {}; es.forEach(([x, y]) => { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); }); return a; };
const n = es => new Set([...es].filter(x => { const [a, b] = x.split('|'); return a < b; })).size;
let bad = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? '通过：' : '失败：') + name + (ok ? '' : ` —— 得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`));
  if (!ok) bad++;
};
const sorted = es => [...es].sort();

// ---- 主树页的用法：整棵树一簇，起点＝离已点最近的职业起点，别的职业起点不许经过 ----
{
  const starts = new Set(['r']);
  const adj = adjOf([['r', 'a'], ['a', 'b'], ['r', 'c'], ['c', 'b']]);
  const main = (picked, st, a) => { const root = nearestStart(new Set(picked), st, a); return growTree(picked, () => root, a, { blocked: st, rootless: false }); };
  check('正方形三个已点长成树（3 条边），不把第四条边也拉进来成环',
    sorted(main(['a', 'c', 'b'], starts, adj)), sorted(['a|b', 'a|r', 'b|a', 'c|r', 'r|a', 'r|c']));
  check('没有已点就没有通路', [...main([], starts, adjOf([['r', 'a']]))], []);
  check('多个起点时取离已点最近的那个',
    sorted(main(['x'], new Set(['r1', 'r2']), adjOf([['r1', 'm'], ['m', 'x'], ['r2', 'x']]))), sorted(['r2|x', 'x|r2']));
  check('够不着的已点放弃，不报错', sorted(main(['a', 'isl'], starts, adjOf([['r', 'a']]))), sorted(['a|r', 'r|a']));
  // r、s 是两个职业起点，夹在中间的 s 不许经过：从 r 接上 a 以后，b 只能经 s 才够得着，于是放弃（不绕别的起点走）
  check('别的职业起点不当作可走的路',
    n(main(['a', 'b'], new Set(['r', 's']), adjOf([['r', 'a'], ['a', 's'], ['s', 'b']]))), 1);
}

// ---- 异界页的用法：按分区成簇，每簇就近接入 ----
{
  // 一条长链：r - a - b - c - d - e，另有一条近路 c - x - e
  const adj = { r: ['a'], a: ['r', 'b'], b: ['a', 'c'], c: ['b', 'd', 'x'], d: ['c', 'e'], x: ['c', 'e'], e: ['d', 'x'] };
  const both = adjOf([['r', 'a'], ['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['c', 'x'], ['x', 'e']]);
  const rootOf = () => 'r';
  check('五个点共 5 条线（含起点那一段），走近路不绕远', n(growTree(['a', 'b', 'c', 'd', 'e'], rootOf, both)), 5);
  const forward = growTree(['a', 'b', 'c', 'd', 'e'], rootOf, both), reverse = growTree(['e', 'd', 'c', 'b', 'a'], rootOf, both);
  check('先后不同，长度相同', [n(forward), n(reverse)], [5, 5]);
  check('每条边都是图上真有的边', [...forward].every(x => { const [a, b] = x.split('|'); return (both[a] || []).includes(b); }), true);
  check('起点只是锚，不占编号但线从它长出', [...forward].some(x => x === 'r|a' || x === 'a|r'), true);
  // 两个分区各连各的起点，不互相拉线
  const two = adjOf([['r1', 'a'], ['a', 'b'], ['r2', 'c'], ['c', 'd'], ['b', 'c']]);
  const home = { a: 'r1', b: 'r1', c: 'r2', d: 'r2' };
  const e2 = growTree(['a', 'b', 'c', 'd'], id => home[id], two);
  check('两个分区各自连到本区起点，之间不拉线', n(e2), 4);
  // 路线里够不着的点，沿全图接上
  const route = { r: ['a'], a: ['r'], z: [] }, full = { r: ['a'], a: ['r', 'z'], z: ['a'] };
  check('只给路线时 z 接不上', n(growTree(['z'], rootOf, route)), 0);
  check('给了全图 z 经 a 接到起点（2 条）', n(growTree(['z'], rootOf, route, { fallbackAdj: full })), 2);
  // 没有起点的一簇：默认从第一个点长起；页面可以不让它长
  check('无起点的两点之间连一条', n(growTree(['p', 'q'], () => null, { p: ['q'], q: ['p'] })), 1);
  check('页面不让无起点的簇自己长', n(growTree(['p', 'q'], () => null, { p: ['q'], q: ['p'] }, { rootless: false })), 0);
}
console.log(bad ? `有 ${bad} 项失败` : '已点通路样例全部通过');
process.exit(bad ? 1 : 0);
