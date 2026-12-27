// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 排序的价值按类别给（2026-12-14 晚调度派单「权重一次换到位」；用户原话「并不一定要逐点算出价值，而是看自然分类，再看玩家们有多么喜欢
// 这个类型的点，用数据说话」）。价值不再取方法论卡的人定评分，改成按节点类别查一张类别价值表；同类目标价值相同，先后并列时谁近谁先。
//   一、类别价值表：每个类别的数只来自《121406-代价权重的统计求法》（在路上被点的比例），数据没给信息的类目标「人定，数据无信息」
//   二、排法：同类的目标谁近谁先、一样近按设计稿先后；大点类目标与小点类目标混写时的先后；原评分函数保留（--value legacy）
//   三、真实样本：决斗者·世界切割者设计稿——默认（整数规划）、贪心、求不出退回贪心三条路都是「同类的目标谁近谁先」；升华段同规则
// 设计稿只读；重算在临时目录里做、导出件 --out 到临时目录（不许写 picked/、user/）。用法：node tests/test_value_by_class.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
globalThis.window = globalThis;
require('../algorithms/order-by-weight.js');
const A = window.TreeAlgos;
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-value-class');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
function check(name, got, want, extra) {   // 得到与应为逐项比；extra＝不过时附带的说明
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : ` —— 得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}` + (extra ? '；' + String(extra).slice(0, 300) : '')));
}
const adjOf = es => { const a = {}; es.forEach(([x, y]) => { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); }); return a; };
const legal = (seq, adj, root) => { const seen = new Set([root]); return seq.every(id => !seen.has(id) && adj[id].some(x => seen.has(x)) && !!seen.add(id)); };
const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
delete env.POE2_TREES_SOLVER;
env.POE2_TREES_ENGINE = 'highs';                      // 这里验的是旧表下「证明最优」的行为，指定原内核；CP-SAT 见 test_cpsat.js

const T0 = () => A.LIKED_BY_CLASS || [];   // 改前没有这张表：下面每条都会如实报「不过」，不崩
const like = k => { const r = T0().find(r => r.cls === k) || {}; return typeof r.liked === 'number' ? r.liked : undefined; };

// ---- 一、类别价值表 ----
{
  const T = A.LIKED_BY_CLASS || [];   // 改前没有这张表：下面每条都会如实报「不过」，不崩
  const row = k => T.find(r => r.cls === k) || {};
  check('表里六类都在、不多不少（基石／核心／插槽轮盘选项／珠宝孔等没词条的点／属性小点／其他小点）', T.map(r => r.cls), ['基石', '核心', '插槽/轮盘选项', '珠宝孔等没词条的点', '属性小点', '其他小点']);
  check('属性小点 0.730、其他小点 0.706（统计求法报告第一节「人定类别」表，在路上被点的比例）', [row('属性小点').liked, row('其他小点').liked], [0.730, 0.706]);
  check('有数的两类标明来自数据', [row('属性小点').basis, row('其他小点').basis], ['数据', '数据']);
  check('基石、核心、插槽轮盘选项、珠宝孔：数据无信息、人定', T.filter(r => r.cls !== '属性小点' && r.cls !== '其他小点').map(r => [r.liked, r.basis]), [[null, '人定'], [null, '人定'], [null, '人定'], [null, '人定']]);
  check('人定的几类写明了为什么（真人点了的这类点全被算成目标）', T.filter(r => r.basis === '人定').every(r => /目标/.test(r.why)), true);
  const v = (t, stats, attr) => { const r = A.valueByClass ? A.valueByClass({ t, stats: stats || [] }, attr) : null; return r ? r.value : undefined; };
  check('查表：核心、基石、插槽轮盘选项价值相同', [v(1), v(2), v(3)], [1, 1, 1]);
  check('查表：珠宝孔等没词条的小点与核心同价（都是数据无信息的类）', v(0, []), 1);
  check('查表：属性小点 0.730、其他小点 0.706', [v(0, ['+5 力量'], true), v(0, ['攻击伤害提高 4%'], false)], [0.730, 0.706]);
}

// ---- 二、排法 ----
{
  const val = (id, n) => { const r = A.valueByClass ? A.valueByClass(n, n.attr) : null; return r ? r.value : like(n.k, n.attr); };
  // 同类（都是核心）：近的先；设计稿把远的写在前面也不管
  const adj = adjOf([['r', 'a'], ['a', 'B'], ['r', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'F']]);
  const N = { B: { t: 1, k: '核心' }, F: { t: 1, k: '核心' }, a: { t: 0, k: '其他小点' }, c: { t: 0, k: '其他小点' }, d: { t: 0, k: '其他小点' }, e: { t: 0, k: '其他小点' } };
  const r = A.orderWeight('r', adj, ['F', 'B'], id => val(id, N[id]), Object.keys(N));
  check('同类目标：近的 B 先到手（不看百分数）', [r.order, r.at.B, r.at.F], [['a', 'B', 'c', 'd', 'e', 'F'], 2, 6]);
  // 同类、一样近：按设计稿先后（百分数不同也不管——同类价值相同）
  const es3 = [['r', 'p'], ['p', 'X'], ['r', 'q'], ['q', 'Y']];
  const N3 = { p: { t: 0, k: '其他小点' }, q: { t: 0, k: '其他小点' }, X: { t: 1, k: '核心', stats: ['伤害提高 40%'] }, Y: { t: 1, k: '核心', stats: ['伤害提高 5%'] } };
  check('同类、一样近、百分数差很多：仍按设计稿先后（X 写在前）', A.orderWeight('r', adjOf(es3), ['X', 'Y'], id => val(id, N3[id]), Object.keys(N3)).order, ['p', 'X', 'q', 'Y']);
  check('同类、一样近：按设计稿先后（Y 写在前）', A.orderWeight('r', adjOf(es3), ['Y', 'X'], id => val(id, N3[id]), Object.keys(N3)).order, ['q', 'Y', 'p', 'X']);
  // 人定评分（对照保留）：百分数高的先——证明两套价值确实不同
  check('原评分函数保留：核心 40% → 34，核心 5% → 30.5', [A.goalValue(N3.X), A.goalValue(N3.Y)], [34, 30.5]);
  // 大点类与小点类混写：小点类按数据（属性 0.730 高于其他小点 0.706）；小点离得再近也排在同一步数的大点后面
  const es4 = [['r', 'p'], ['p', 's'], ['r', 'q'], ['q', 'b']];
  const N4 = { p: { t: 0, k: '其他小点', stats: ['x'] }, q: { t: 0, k: '其他小点', stats: ['x'] }, s: { t: 0, k: '属性小点', stats: ['+5 力量'], attr: true }, b: { t: 1, k: '核心' } };
  check('一样近的大点与小点：大点先', A.orderWeight('r', adjOf(es4), ['s', 'b'], id => val(id, N4[id]), Object.keys(N4)).order, ['q', 'b', 'p', 's']);
}

// ---- 三、真实样本 ----
(async () => {
  const live = require('./fixtures/legacy-duelist');
  const pd = JSON.parse(spawnSync('python', ['-X', 'utf8', path.join(ROOT, 'build.py'), '--dump', 'passive'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, env }).stdout);
  const adj = {}; for (const [a, b] of pd.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  const hub = String(pd.starts[live.class]);
  const goals = live.route.goals.map(String);
  function run(extra, tag, env2) {   // 只拿设计稿的 route 在临时目录重算
    const f = path.join(TMP, tag + '.json');
    fs.writeFileSync(f, JSON.stringify({ name: live.name, class: live.class, route: live.route, ascendancy: live.ascendancy, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] }, null, 1), 'utf8');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--write', '--out', path.join(TMP, tag + '-BD.json'), ...(extra || [])], { encoding: 'utf8', maxBuffer: 1 << 26, env: env2 || env });
    const d = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
    return { status: r.status, out: r.stdout + r.stderr, seq: d ? d.profiles[0].passives.variants[0].history.map(String) : null, asc: d ? d.ascendancy.history.map(String) : null, f };
  }
  const atOf = seq => { const at = {}; seq.forEach((id, k) => { at[id] = k + 1; }); return at; };
  // 「同类的目标谁近谁先」的独立判据：拿页面数据自己算——每一步被点到的目标里，第一个不属于「离已点区域 1 步的」都不许出现……
  // 这里用更直接的一条：把点击序逐点重放，每拿一个目标时，记下它离当时已点区域的步数 d；再检验「没有别的还没拿到、步数更小的目标」
  function nearestFirstOk(seq) {
    const lit = new Set([hub]);
    for (const id of seq) {
      const dist = {}, q = []; for (const s of lit) { dist[s] = 0; q.push(s); }
      for (let h = 0; h < q.length; h++) for (const v of adj[q[h]] || []) if (!(v in dist) && seq.includes(v)) { dist[v] = dist[q[h]] + 1; q.push(v); }
      const pending = goals.filter(g => !lit.has(g));
      if (pending.includes(id)) {        // 这一步拿到一个目标：它的步数必须等于所有没拿到的目标里最小的
        const mine = dist[id], min = Math.min(...pending.map(g => dist[g] === undefined ? Infinity : dist[g]));
        if (mine !== min) return false;
      }
      lit.add(id);
    }
    return true;
  }
  const cls = run([], '类别'), legacy = run(['--value', 'legacy'], '原评分');
  check('默认跑得通、退出码 0', cls.status === 0 && !!cls.seq, true, cls.out.slice(-500));
  check('默认：输出首行写明「先后按类别价值就近」', /整数规划，先后按类别价值就近/.test(cls.out), true, cls.out.slice(0, 200));
  check('默认：120 点、代价 83.4、仅证明候选子图最优、没有说退回', cls.seq && cls.seq.length === 120 && /共 120 点，代价合计 83\.4/.test(cls.out) && /仅证明候选子图最优/.test(cls.out) && !/退回/.test(cls.out), true, cls.out.slice(0, 300));
  check('默认：29 个目标都在点集里、点集与原评分排法逐点相同', cls.seq && legacy.seq && goals.every(g => cls.seq.includes(g)) && JSON.stringify([...cls.seq].sort()) === JSON.stringify([...legacy.seq].sort()), true);
  check('默认：每一步都与已点区域相邻、没有重复', legal(cls.seq, adj, hub), true);
  check('默认：目标行写类别、不写人定价值分', /44836 天生优雅（类别 核心）/.test(cls.out) && !/（价值 \d/.test(cls.out), true, (cls.out.match(/第.*44836.*/) || [''])[0]);
  check('默认：同类的目标谁近谁先（拿页面数据独立重放核）', nearestFirstOk(cls.seq), true);
  check('--value legacy：仍用原评分（天生优雅价值 32）、输出首行写明原评分', /先后按权重就近（原评分）/.test(legacy.out) && /44836 天生优雅（价值 32）/.test(legacy.out), true, legacy.out.slice(0, 300));
  check('--value legacy 与默认的先后确实不同（原评分里百分数还在起作用）', JSON.stringify(legacy.seq) !== JSON.stringify(cls.seq), true);
  check('--value 写了不认识的值：报错、退出码不是 0', (() => { const b = run(['--value', '乱写'], '乱写'); return b.status !== 0 && /--value 只能写/.test(b.out); })(), true);
  // 贪心：点集还是贪心给的，先后套同一规则
  const g = run(['--method', 'greedy'], '贪心'), gd = run(['--method', 'greedy', '--order', 'design'], '贪心照稿');
  check('贪心：跑得通、126 点，输出首行写明「先后按类别价值就近」', g.status === 0 && g.seq && g.seq.length === 126 && /贪心，--method greedy）：共 126 点，代价合计 91\.2；先后按类别价值就近/.test(g.out), true, g.out.slice(0, 300));
  check('贪心：点集与贪心照稿相同、先后与贪心照稿不同（原来照目标先后逐个接入）', JSON.stringify([...g.seq].sort()) === JSON.stringify([...gd.seq].sort()) && JSON.stringify(g.seq) !== JSON.stringify(gd.seq), true);
  check('贪心：同类的目标谁近谁先', nearestFirstOk(g.seq), true);
  check('贪心 --order design：仍照设计稿顺序（逐个接入）', /先后照设计稿里目标的顺序/.test(gd.out), true, gd.out.slice(0, 300));
  // 求不出退回贪心：先后也套同一规则
  const broken = path.join(TMP, '坏的求解脚本.py'); fs.writeFileSync(broken, 'raise SystemExit(3)\n', 'utf8');
  const fb = run([], '退回', Object.assign({}, env, { POE2_TREES_SOLVER: broken }));
  check('退回贪心：写明退回，先后与直接用贪心逐点相同', fb.status === 0 && /退回了贪心/.test(fb.out) && JSON.stringify(fb.seq) === JSON.stringify(g.seq), true, fb.out.slice(0, 400));
  // 升华段：同规则；这份稿的升华是一条单链，先后与原来相同
  check('升华段：输出写明先后按类别价值就近', /升华「武器大师」[\s\S]*先后按类别价值就近/.test(cls.out), true, (cls.out.match(/升华「武器大师」[\s\S]{0,200}/) || [''])[0]);
  check('升华段：8 个节点、与原评分排法相同', [cls.asc && cls.asc.length, JSON.stringify(cls.asc) === JSON.stringify(legacy.asc)], [8, true]);
  check('升华段：同类的目标谁近谁先', (() => {   // 升华的邻接与起点取页面数据；目标＝升华段 goals
    const name = live.ascendancy.name, table = {};
    for (const [id, n] of Object.entries(pd.nodes)) if (n.asc === name) table[id] = n;
    const sec = { table, start: pd.ascStarts[name] };
    const gids = live.ascendancy.goals.map(n => String(Object.entries(table).find(([id, v]) => v.n === n || id === n)[0]));
    const lit = new Set([String(sec.start)]);
    for (const id of cls.asc) {
      const dist = {}, q = []; for (const s of lit) { dist[s] = 0; q.push(s); }
      for (let h = 0; h < q.length; h++) for (const v of adj[q[h]] || []) if (!(v in dist) && cls.asc.includes(v)) { dist[v] = dist[q[h]] + 1; q.push(v); }
      const pending = gids.filter(x => !lit.has(x));
      if (pending.includes(id) && dist[id] !== Math.min(...pending.map(x => dist[x] === undefined ? Infinity : dist[x]))) return false;
      lit.add(id);
    }
    return true;
  })(), true);
  // 对照表：每个目标第几点到手（原评分 → 按类别）
  const ca = atOf(cls.seq), la = atOf(legacy.seq);
  console.log('\n每个目标第几点到手（原评分 → 按类别）：');
  for (const g of goals) console.log(`  ${g}  ${String(la[g]).padStart(3)} → ${String(ca[g]).padStart(3)}`);
  console.log(fails ? `合计 ${fails} 项不过` : '价值按类别给：全部通过');
  process.exit(fails ? 1 : 0);
})();
