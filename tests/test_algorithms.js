// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 算法固定样例测试：输入与期望输出写死在文件里。用法：node tests/test_algorithms.js

const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'algorithms');
// 浏览器里挂在 window 上的名字就是全局名；这里让 window 指向全局对象来模拟（不能是严格模式）
globalThis.window = globalThis;
for (const f of ['order-valid.js']) new Function('window', fs.readFileSync(path.join(src, f), 'utf8'))(globalThis);
const A = window.TreeAlgos;
let fails = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fails++; console.error(`不过：${name}\n  得到 ${JSON.stringify(got)}\n  应为 ${JSON.stringify(want)}`); }
  else console.log('通过：' + name);
}
const adjOf = edges => { const a = {}; for (const [x, y] of edges) { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); } return a; };

// ---- 合法点击序 ----
{
  const adj = adjOf([['r', 'A'], ['A', 'B'], ['B', 'C']]);
  check('一条链：作者乱序也按能点的先后', A.validOrder(['C', 'A', 'B'], new Set(), ['r'], adj), ['A', 'B', 'C']);
  check('底子里已有的直接占位，不再编号', A.validOrder(['C', 'B', 'A'], new Set(['A']), ['r'], adj), ['B', 'C']);
  check('同一批都能点的，按作者先后', A.validOrder(['b', 'a'], new Set(), ['r'], adjOf([['r', 'a'], ['r', 'b']])), ['b', 'a']);
  check('够不着的点按原序垫在最后', A.validOrder(['z', 'A', 'B'], new Set(), ['r'], adj), ['A', 'B', 'z']);
  check('职业起点按邻居自动认：第二个起点才连着这一档',
    A.validOrder(['x'], new Set(), ['r', 's'], adjOf([['s', 'x']])), ['x']);
}
// ---- 点法顺序缺失时的算法生成 ----
{
  const edges = [['r', 'a'], ['a', 'b'], ['b', 'T1'], ['r', 'c'], ['c', 'T2'], ['c', 'd'], ['d', 'T3']];
  const adj = adjOf(edges);
  const nodes = { r: { t: 0, s: [] }, a: { t: 0, s: [] }, b: { t: 0, s: [] }, c: { t: 0, s: [] }, d: { t: 0, s: [] },
    T1: { t: 1, s: ['伤害提高 20%'] }, T2: { t: 2, s: [] }, T3: { t: 0, s: ['抗性 +5%'] } };
  const terms = ['T1', 'T2', 'T3'];
  const o1 = A.computeOrderAlgo(terms, 'r', adj, nodes), o2 = A.computeOrderAlgo(terms, 'r', adj, nodes);
  check('同样输入两次结果相同', o1, o2);
  // 基石 T2 价值 40 最高，所以第一步朝它走：先点 c，再 T2
  check('三个目标都点到；价值最高的先拿（第一步朝基石走）', [o1.filter(x => terms.includes(x)).length, o1[0], o1[1]], [3, 'c', 'T2']);
  let ok = true; const lit = new Set(['r']);
  for (const x of o1) { if (!(adj[x] || []).some(y => lit.has(y))) { ok = false; break; } lit.add(x); }
  check('每一步都连通', ok, true);
}
if (fails) { console.error(`${fails} 项不过`); process.exit(1); }
console.log('算法样例全部通过');
