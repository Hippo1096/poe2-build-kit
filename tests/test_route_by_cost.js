// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 按代价选路（algorithms/route-by-cost.js）的固定样例＋真实样本。
//   一、固定样例：小图上答案能手算的几条（走便宜的路、顺路带上后面的目标、别的职业起点不许经过、等代价时结果稳定、够不着的如实报）
//   二、穷举对照：随机小图上，第一个目标的代价与「枚举所有简单路径」的最小值相同
//   三、真实样本：决斗者·骑士侍从（1225 换，已点 40 点续算）——默认整数规划验结构（前 40 点不动、106 点、目标全覆盖、巨剑接上），贪心逐点对黄金样本
// 用法：node tests/test_route_by_cost.js
'use strict';
globalThis.window = globalThis;
require('../algorithms/route-by-cost.js');
const { routeByCost } = window.TreeAlgos;
const adjOf = es => { const a = {}; es.forEach(([x, y]) => { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); }); return a; };
let bad = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? '通过：' : '失败：') + name + (ok ? '' : ` —— 得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`));
  if (!ok) bad++;
};

// ---- 一、固定样例 ----
{
  // 到 g 有两条路：上路两个普通点（各 1），下路两个用得上的点（各 0.4）
  const adj = adjOf([['r', 'a'], ['a', 'b'], ['b', 'g'], ['r', 'p'], ['p', 'q'], ['q', 'g']]);
  const cost = { a: 1, b: 1, p: 0.4, q: 0.4, g: 0.4 };
  const r = routeByCost('r', adj, ['g'], id => cost[id]);
  check('两条路取便宜的那条，目标是第 3 点', [r.order, r.at.g], [['p', 'q', 'g'], 3]);
  check('代价＝路上各点之和（不含起点）', Math.abs(r.cost - 1.2) < 1e-9, true);
  // 后面的目标排在前面的路上：不再另找路，记它实际被接上的那一步
  const r2 = routeByCost('r', adj, ['g', 'q'], id => cost[id]);
  check('前面顺路带上的目标不重复接', [r2.order, r2.at.q, r2.at.g], [['p', 'q', 'g'], 2, 3]);
  // 再接一个后面的点：已经连上的部分经过不花钱
  const adj3 = adjOf([['r', 'a'], ['a', 'b'], ['b', 'g'], ['r', 'p'], ['p', 'q'], ['q', 'g'], ['g', 'h'], ['b', 'h']]);
  const r3 = routeByCost('r', adj3, ['g', 'h'], id => (cost[id] === undefined ? 1 : cost[id]));
  check('接第二个目标时经过已选的点不另计代价（合计＝p、q、g、h 四个点各自的代价）', [r3.order, +r3.cost.toFixed(1)], [['p', 'q', 'g', 'h'], 2.2]);
}
{
  // s 是别的职业起点，夹在近路中间：近路虽便宜也不许走
  const adj = adjOf([['r', 'a'], ['a', 'a2'], ['a2', 'g'], ['r', 's'], ['s', 'g']]);
  const r = routeByCost('r', adj, ['g'], () => 1, { blocked: new Set(['s']) });
  check('别的职业起点不当作可走的路', r.order, ['a', 'a2', 'g']);
  const r2 = routeByCost('r', adj, ['g'], () => 1);
  check('没有拦的时候可以经过它（对照）', r2.order, ['s', 'g']);
}
{
  // 两条路代价相同：节点号小的先；邻接给的先后不同，结果也要相同
  const e1 = [['r', '9'], ['9', 'g'], ['r', '3'], ['3', 'g']];
  const e2 = [['3', 'g'], ['r', '3'], ['g', '9'], ['9', 'r']];
  const a = routeByCost('r', adjOf(e1), ['g'], () => 1).order, b = routeByCost('r', adjOf(e2), ['g'], () => 1).order;
  check('等代价时取节点号小的那条，结果不随邻接先后变', [a, b], [['3', 'g'], ['3', 'g']]);
  check('同样的输入跑两遍结果相同', routeByCost('r', adjOf(e1), ['g'], () => 1).order, a);
  const r = routeByCost('r', adjOf(e1), ['g'], () => 1);
  check('两个队项代价与排序键都相同时不出错', routeByCost('r', adjOf([['r', '3'], ['3', 'g'], ['r', '3']]), ['g'], () => 1).order, ['3', 'g']);
}
{
  const adj = adjOf([['r', 'a'], ['a', 'g'], ['x', 'far']]);
  const r = routeByCost('r', adj, ['g', 'far', 'a'], () => 1);
  check('够不着的目标如实列出，不影响别的目标', [r.order, r.unreachable, r.at.a], [['a', 'g'], ['far'], 1]);
  check('没有目标就没有点', routeByCost('r', adj, [], () => 1).order, []);
  check('目标就是起点时不算点', [routeByCost('r', adj, ['r'], () => 1).order.length, routeByCost('r', adj, ['r'], () => 1).at.r], [0, 0]);
}

// ---- 二、穷举对照 ----
{
  let seed = 20261213;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let cases = 0;
  const brute = (adj, cost, r, g) => {      // 枚举所有简单路径，取点代价之和的最小值
    let best = Infinity;
    const walk = (u, seen, c) => { if (u === g) { best = Math.min(best, c); return; } for (const v of adj[u] || []) if (!seen.has(v)) { seen.add(v); walk(v, seen, c + cost[v]); seen.delete(v); } };
    walk(r, new Set([r]), 0); return best;
  };
  for (let t = 0; t < 300; t++) {
    const n = 3 + Math.floor(rnd() * 5), ids = [];
    for (let i = 1; i <= n; i++) ids.push(String(i));
    const es = [];
    for (let i = 1; i <= n; i++) for (let j = i + 1; j <= n; j++) if (rnd() < 0.5) es.push([i === 1 ? 'r' : String(i), String(j)]);
    if (!es.some(e => e.includes('r'))) continue;
    const adj = adjOf(es), cost = {};
    ids.forEach(id => { cost[id] = [0.4, 0.7, 1, 1.6][Math.floor(rnd() * 4)]; });
    const g = ids[ids.length - 1];
    const got = routeByCost('r', adj, [g], id => cost[id]);
    const want = brute(adj, cost, 'r', g);
    if (got.unreachable.length) { if (want !== Infinity) { bad++; console.log(`失败：随机图 ${t}：算法说够不着，穷举却有路`); } continue; }
    cases++;
    const sum = got.order.reduce((s, id) => s + cost[id], 0);
    if (Math.abs(sum - want) > 1e-9) { bad++; console.log(`失败：随机图 ${t}：算法 ${sum}，穷举最小 ${want}；边 ${JSON.stringify(es)}；代价 ${JSON.stringify(cost)}`); }
    // 点出来的每一步都挨着起点或更早点过的点；没有重复
    const seen = new Set(['r']);
    for (const id of got.order) { if (!(adj[id] || []).some(x => seen.has(x))) { bad++; console.log(`失败：随机图 ${t}：${id} 点的时候不挨着已点区域`); break; } if (seen.has(id)) { bad++; console.log(`失败：随机图 ${t}：${id} 重复`); break; } seen.add(id); }
  }
  console.log(`通过：随机小图 ${cases} 个，第一个目标的代价与穷举最小值相同，且步步相邻、无重复（失败 ${bad} 项）`);
}

// ---- 三、真实样本 ----
{
  const fs = require('fs'), path = require('path'), os = require('os');
  const { spawnSync } = require('child_process');
  const ROOT = path.join(__dirname, '..');
  const TMP = path.join(os.tmpdir(), 'poe2-trees-route-test');
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
  // 真实样本 1225 换成决斗者·骑士侍从（现行 BD，已点 40 点续算 66 点）；世界切割者已退役，只留作别的套的样本。
  // 它的旧树断言（重算＝12-12 手调稿 116 点、旧贪心 123 点）随 1.0001.3.0 换树作废。
  const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'user', '设计稿-决斗者-骑士侍从.json'), 'utf8'));
  const picked = JSON.parse(fs.readFileSync(path.join(ROOT, 'user', live.route.continueFrom), 'utf8')).profiles[0].passives.variants[0].history.map(String);
  // route --write 之后会接着导出 BD：默认写进用户的 picked/bd/、文件名与他的 BD 相同，会把他的文件覆盖掉
  // （1213 实证：全量测试跑完，用户带升华的 BD 被换成了只有主树的版本）。测试一律 --out 到临时目录。
  // continueFrom 写的是相对设计稿所在目录的文件名，所以两份一起拷进临时目录再重算
  const bdOut = n => ['--out', path.join(TMP, n)];
  const copy = n => { const f = path.join(TMP, n); fs.copyFileSync(path.join(ROOT, 'user', '设计稿-决斗者-骑士侍从.json'), f); return f; };
  fs.copyFileSync(path.join(ROOT, 'user', live.route.continueFrom), path.join(TMP, live.route.continueFrom));
  const hist = f => JSON.parse(fs.readFileSync(f, 'utf8')).profiles[0].passives.variants[0].history.map(String);
  const run = (f, ...more) => spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--write', ...more, ...bdOut(path.basename(f) + '.BD.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const ok = (f, r) => r.status === 0 && /每步都与已点区域相邻/.test(spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'check', f], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
  if (!live.route) { bad++; console.log('失败：骑士侍从设计稿里没有 route（目标与代价表），无法重算'); }
  else {
    // 甲、默认做法（整数规划）验结构：点集每次可能落在不同的等代价解上（1225 实测 5 次 3 种，代价都是 95.3），不能逐点比
    const fa = copy('默认.json'), ra = run(fa);
    const seq = hist(fa), liveSeq = live.profiles[0].passives.variants[0].history.map(String);
    check('默认选路跑得通、过校验', ok(fa, ra), true);
    check('已点的 40 点原样排在最前（续算不洗点）', seq.slice(0, picked.length), picked);
    check('总点数与现行稿相同（106）', seq.length, liveSeq.length);
    check('覆盖全部目标', live.route.goals.every(id => seq.includes(String(id))), true);
    check('巨剑（10048、37084）都接上了', [seq.includes('10048'), seq.includes('37084')], [true, true]);
    // 乙、贪心照稿重算：逐点稳定，当黄金样本（fixtures/决斗者-骑士侍从-贪心108点.json）
    const fb = copy('贪心.json'), rb = run(fb, '--method', 'greedy', '--order', 'design');
    check('贪心重算跑得通、过校验', ok(fb, rb), true);
    check('贪心重算与黄金样本逐点相同（108 点）', hist(fb).join(), require('./fixtures/决斗者-骑士侍从-贪心108点.json').history.map(String).join());
    const rb2 = run(fb, '--method', 'greedy', '--order', 'design');
    check('贪心再跑一遍结果相同', hist(fb).join(), require('./fixtures/决斗者-骑士侍从-贪心108点.json').history.map(String).join());
    // 丙、现行稿本身连通
    const liveCheck = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'check', path.join(ROOT, 'user', '设计稿-决斗者-骑士侍从.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
    check('现行稿连通且逐步相邻', liveCheck.status === 0 && liveCheck.stdout.includes('每步都与已点区域相邻'), true);
  }
}
{
  // 查号认职业：同一个位置决斗者看到的是「攻击伤害」，天赋表默认一行是「投射物伤害」
  const path = require('path');
  const ROOT = path.join(__dirname, '..');
  const spawn = (...a) => require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const f1 = spawn('find', '攻击伤害', '--class', 'Duelist');
  const f0 = spawn('find', '攻击伤害');
  const fm = spawn('find', '攻击伤害', '--class', 'Mercenary');
  check('find 写了职业：决斗者按「攻击伤害」找得到 59915，并显示它的职业版词条', f1.status === 0 && /59915[\s\S]{0,80}攻击伤害提高 10%/.test(f1.stdout), true);
  check('find 写了别的职业：佣兵看到的是投射物伤害，按「攻击伤害」找不到 59915', fm.status === 0 && !/^\s*59915\s/m.test(fm.stdout), true);
  check('find 没写职业：默认一行找不到 59915，末尾提醒有换职业才对得上的节点', f0.status === 0 && !/^\s*59915\s/m.test(f0.stdout) && /另有 \d+ 个节点换个职业才对得上/.test(f0.stdout), true);
}
console.log(bad ? `有 ${bad} 项失败` : '按代价选路样例全部通过');
process.exit(bad ? 1 : 0);
