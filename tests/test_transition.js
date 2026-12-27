// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 接续规划的测试：固定小样例＋真实存档样本（1.0：BD 设计稿三档之间的升降、开荒存档洗不动的情形）。
// 每一步都逐点模拟合法性：点必须紧挨已点区域；每一步之后已点区域必须连到职业起点；终态必须等于毕业点法。
// 用法：node tests/test_transition.js <建好的主树页面> [基线目录]
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2], 'utf8');
const data = html.match(/const DATA = (\{.*?\});\nconst CONFIG/s)[1];
const D = JSON.parse(data);
globalThis.window = globalThis;
for (const f of ['order-transition.js']) new Function('window', fs.readFileSync(path.join(__dirname, '..', 'algorithms', f), 'utf8'))(globalThis);
const plan = window.TreeAlgos.transition;
let fails = 0;
function ok(name, cond, detail) { if (cond) console.log('通过：' + name); else { fails++; console.error(`不过：${name}${detail ? '\n  ' + JSON.stringify(detail).slice(0, 300) : ''}`); } }
const adjOf = edges => { const a = {}; for (const [x, y] of edges) { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); } return a; };
// 逐点模拟
function simulate(current, target, starts, adj, steps) {
  starts = new Set(starts);
  const main = id => (adj[id] || []).length > 0;             // 升华点不在主树里，不算
  const cur = new Set([...current].filter(main));
  const connected = () => {
    const seen = new Set([...starts]), q = [...starts];
    while (q.length) { const x = q.shift(); for (const y of adj[x] || []) if (cur.has(y) && !seen.has(y)) { seen.add(y); q.push(y); } }
    return [...cur].every(id => seen.has(id));
  };
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.op === 'add') {
      if (cur.has(s.id)) return `第 ${i + 1} 步：${s.id} 已经点过了`;
      if (!(adj[s.id] || []).some(y => cur.has(y) || starts.has(y))) return `第 ${i + 1} 步：点 ${s.id} 时没有紧挨已点区域`;
      cur.add(s.id);
    } else {
      if (!cur.has(s.id)) return `第 ${i + 1} 步：${s.id} 不在已点里，退不了`;
      cur.delete(s.id);
    }
    if (!connected()) return `第 ${i + 1} 步（${s.op} ${s.id}）之后断连`;
    if (s.op === 'remove' && target.includes(s.id) ) return `第 ${i + 1} 步：退了毕业点法里的点`;
  }
  const a = [...cur].sort(), b = [...new Set(target.filter(main))].sort();
  if (JSON.stringify(a) !== JSON.stringify(b)) return `终态与毕业点法不同：多 ${a.filter(x => !b.includes(x))}，少 ${b.filter(x => !a.includes(x))}`;
  return null;
}
const startsOf = obj => [...new Set(Object.values(obj))];

// ---- 小样例 ----
{
  // r—a（已点）—b（毕业）；旧枝 r—c—d（已点，要洗）
  const adj = adjOf([['r', 'a'], ['a', 'b'], ['r', 'c'], ['c', 'd']]);
  let p = plan(['a', 'c', 'd'], ['a', 'b'], ['r'], adj, 0);
  // 预算 0：必须先退一个点腾出点数才能点 b。算法选了退 d（退一个就够），点完 b 再退 c
  ok('点数不够时先洗再点：第一步必须是退点，共退 2 点，b 是在退点之后才点上的',
    p.steps[0].op === 'remove' && p.respec === 2 && p.steps.findIndex(s => s.id === 'b') > 0, p);
  ok('小样例一逐步合法且终态正确', simulate(['a', 'c', 'd'], ['a', 'b'], ['r'], adj, p.steps) === null, simulate(['a', 'c', 'd'], ['a', 'b'], ['r'], adj, p.steps));
  p = plan(['a', 'c'], ['a', 'b', 'c'], ['r'], adj, 1);
  ok('点数够就只接着点，不洗', p.steps.length === 1 && p.steps[0].id === 'b' && p.steps[0].phase === 1, p);
  p = plan(['a', 'c', 'd'], ['a', 'b'], ['r'], adj, null);
  ok('没给剩余点数：不建议洗点，只列可洗清单', p.steps.length === 0 && p.removable.join() === 'd' && p.removableTotal === 2, p);
  // r—a—b 是独木桥：要退 a 就得先让 b 不靠它；b 在毕业点法里且没别的路，退不了
  const adj2 = adjOf([['r', 'a'], ['a', 'b']]);
  p = plan(['a', 'b'], ['b'], ['r'], adj2, 0);
  ok('退了会断连的旧路：如实报卡住，不出半截方案', p.stuck === true, p);
  // 环：旧路 r—a—x，新路 r—c—x。要先连通 c，才能退 a
  const adj3 = adjOf([['r', 'a'], ['a', 'x'], ['r', 'c'], ['c', 'x']]);
  p = plan(['a', 'x'], ['c', 'x'], ['r'], adj3, 1);
  ok('换路：先连通新路再拆旧路', JSON.stringify(p.steps) === JSON.stringify([{ op: 'add', id: 'c', phase: 1 }, { op: 'remove', id: 'a', phase: 2 }]), p);
  ok('小样例二逐步合法且终态正确', simulate(['a', 'x'], ['c', 'x'], ['r'], adj3, p.steps) === null);
  const adj4 = adjOf([['r', 'a'], ['u', 'v']]);            // v 与现状不在同一片，够不着
  p = plan(['a'], ['v'], ['r'], adj4, 5);
  ok('现状和目标没有共同通路：如实报卡住', p.stuck === true, p);
  p = plan(['a'], ['a', '升华点'], ['r'], adj4, 5);
  ok('升华点不进算法：认不出的点剔掉并单列，不算卡住', p.stuck === undefined && p.skipped.join() === '升华点', p);
}
// ---- 真实样本（2026-12-13 换成 1.0 树上的）：测试样例 BD「三档递进32-51-66点」（源设计稿同在 fixtures/）三档递进（32/51/66 点，同一条线）＋旧工具的 93 点开荒存档 ----
// 档位数据取自基线 bd-带已点-加毕业前6点.json（采集时存下的、页面转换后的档位）。用法：node tests/test_transition.js <主树页面html> <基线目录>
{
  const starts = startsOf(D.starts), adj = adjOf(D.edges);
  const inTree = ids => ids.map(String).filter(id => (adj[id] || []).length > 0);
  const B = JSON.parse(fs.readFileSync(path.join(process.argv[3] || path.join(__dirname, 'baseline'), 'bd-带已点-加毕业前6点.json'), 'utf8'));
  const P = B.profiles.map(p => inTree(p.order));
  const old = inTree(JSON.parse(fs.readFileSync(path.join(__dirname, 'baseline', 'bd-已点样本.json'), 'utf8')).order);
  const cases = [   // 名字、现状、目标、应不应该出方案
    ['波次1→波次2', P[0], P[1], true], ['波次2→波次3', P[1], P[2], true], ['波次1→波次3', P[0], P[2], true],
    ['波次3→波次2', P[2], P[1], true],                                  // 往下洗：退掉的每一步都不能让已点区域断连
    ['开荒93点→波次1', old, P[0], false], ['开荒93点→波次2', old, P[1], false],   // 两套点法不嵌套，洗不动：必须如实报卡住
  ];
  if (!(P.length === 3 && old.length === 93)) { console.error(`真实样本不对：档位 ${P.length} 个，开荒存档 ${old.length} 点`); process.exit(1); }
  for (const [name, cur, target, want] of cases) {
    const drop = cur.filter(id => !target.includes(id)).length, add = target.filter(id => !cur.includes(id)).length;
    const p = plan(cur, target, starts, adj, add - drop);        // 不洗点时还差几个点；洗完 drop 个之后点数刚好够
    const head = `真实样本 ${name}（现 ${cur.length} 点 → 目标 ${target.length} 点，退 ${drop}、点 ${add}）`;
    ok(head + (want ? '出得来方案' : '如实报卡住'), want ? !p.stuck : p.stuck === true, p.stuck ? String(p.stuck) : p);
    if (want ? p.stuck : !p.stuck) continue;
    if (p.stuck) { if ((p.steps || []).length) { fails++; console.error(`不过：${head} 卡住了却还给出了 ${p.steps.length} 步`); } continue; }   // 卡住时算法不给步骤表
    // 退的只能是不在目标里的旧点；加的只能是不在现状里的目标点；步数正好等于两者之和
    const bad = p.steps.filter(s => (s.op === 'remove') === target.includes(s.id) || (s.op === 'add') === cur.includes(s.id));
    ok(head + '每一步退的都是旧点、加的都是目标点', bad.length === 0 && p.steps.length === drop + add, { bad: bad.slice(0, 3), n: p.steps.length });
    const r = simulate(cur, target, starts, adj, p.steps);
    ok(head + `逐步合法且终态等于目标（共 ${p.steps.length} 步，退 ${p.respec}）`, r === null, r);
  }
}
if (fails) { console.error(`${fails} 项不过`); process.exit(1); }
console.log('接续规划测试全部通过');
