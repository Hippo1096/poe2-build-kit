// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// route 命令的先后按权重就近（2026-12-14 调度派单；1214 晚「权重一次换到位」后这套人定评分降为对照，本测试改用 --value legacy 验它；
// 默认的「按类别价值就近」另见 tests/test_value_by_class.js；用户原话「除非有非常重要的点要先去拿，否则5到33到34,这么近应该顺手拿的，
// 还是要按权重算」）。点集仍由整数规划求，这里只验点集解出来之后的先后。价值＝资料库方法论卡第二件①（基石 40／核心 30／专精 20／
// 小点 10，加效果文本里最大百分数÷10）；距离＝点集内部从已点区域走到它的步数；每步取「价值÷距离」最高的目标，并列按设计稿先后。
//   一、价值分：固定样例（类型基础分、最大百分数、没有百分数）
//   二、排法：小图上答案能手算的几条（顺路先拿、价值明显更高才绕远、并列按设计稿先后、路上经过的目标提前到手、点集不变且步步相邻）
//   三、真实样本：决斗者·世界切割者设计稿——点集仍是 120 点且与照设计稿排法逐点相同；5 号点旁那条支叉（天生优雅→不可触及）
//      紧跟 5 号点完，成为第 6～9 点；原来两种排法加参数仍可用
// 设计稿只读；重算在临时目录里做、导出件 --out 到临时目录（不许写 picked/、user/）。用法：node tests/test_route_order.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
globalThis.window = globalThis;
require('../algorithms/order-by-weight.js');
const { orderWeight, goalValue } = window.TreeAlgos;
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-route-order');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
// 得到与应为逐项比；extra＝不过时附带的说明
function check(name, got, want, extra) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : ` —— 得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}` + (extra ? '；' + String(extra).slice(0, 300) : '')));
}
const adjOf = es => { const a = {}; es.forEach(([x, y]) => { (a[x] = a[x] || []).push(y); (a[y] = a[y] || []).push(x); }); return a; };
// 点击序是否步步相邻、没有重复
const legal = (seq, adj, root) => { const seen = new Set([root]); return seq.every(id => !seen.has(id) && adj[id].some(x => seen.has(x)) && !!seen.add(id)); };

// ---- 一、价值分 ----
{
  const node = (t, stats) => ({ t, stats });
  check('基石 40、没有百分数不加', goalValue(node(2, ['不能闪避', '攻击伤害翻倍'])), 40);
  check('核心 30', goalValue(node(1, ['+10 力量'])), 30);
  check('专精／轮盘选项 20', goalValue(node(3, [''])), 20);
  check('小点 10', goalValue(node(0, ['+5 力量'])), 10);
  check('加效果文本里最大的百分数÷10（两行里 15% 与 25%，取 25%）', goalValue(node(1, ['攻击伤害提高 15%', '范围提高 25%'])), 32.5);
  check('小数百分数照算（12.5% → 1.25）', goalValue(node(1, ['伤害提高 12.5%'])), 31.25);
  check('多行文本里取最大（35%）', goalValue(node(2, ['护甲提高 10%', '若近期未被击中，护甲提高 35%'])), 43.5);
}

// ---- 二、排法 ----
{
  // 顺路先拿：B 离起点 2 步，F 要 4 步；设计稿把 F 写在前面也不管
  const adj = adjOf([['r', 'a'], ['a', 'B'], ['r', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'F']]);
  const all = ['a', 'B', 'c', 'd', 'e', 'F'];
  const r = orderWeight('r', adj, ['F', 'B'], id => ({ B: 31, F: 35 })[id], all);
  check('顺路先拿：近的 B 先到手，设计稿把 F 写在前面也不管', [r.order, r.at.B, r.at.F, r.depth.B], [['a', 'B', 'c', 'd', 'e', 'F'], 2, 6, 2]);
  // F 远一倍（4 步对 2 步）：价值 47.5 → 11.9，不如 B 的 15.5，B 先；价值 65 → 16.25 才排到 B 前面
  check('远一倍、价值只高一半：还是近的 B 先', orderWeight('r', adj, ['F', 'B'], id => ({ B: 31, F: 47.5 })[id], all).order, ['a', 'B', 'c', 'd', 'e', 'F']);
  const r3 = orderWeight('r', adj, ['F', 'B'], id => ({ B: 31, F: 65 })[id], all);
  check('远一倍、价值高出一倍多：F 才排到 B 前面', r3.order, ['c', 'd', 'e', 'F', 'a', 'B']);
  // 价值明显更高且一样近：基石 K（45）先于核心 B（31）
  const r2 = orderWeight('r', adjOf([['r', 'a'], ['a', 'B'], ['r', 'c'], ['c', 'K']]), ['B', 'K'], id => ({ B: 31, K: 45 })[id], ['a', 'B', 'c', 'K']);
  check('价值高得多（45 对 31）且一样近：K 先', r2.order, ['c', 'K', 'a', 'B']);
  // 并列：价值和距离都相同，按设计稿里写的先后
  const es3 = [['r', 'p'], ['p', 'X'], ['r', 'q'], ['q', 'Y']];
  check('并列按设计稿先后（X 写在前）', orderWeight('r', adjOf(es3), ['X', 'Y'], () => 32, ['p', 'X', 'q', 'Y']).order, ['p', 'X', 'q', 'Y']);
  check('并列按设计稿先后（Y 写在前）', orderWeight('r', adjOf(es3), ['Y', 'X'], () => 32, ['p', 'X', 'q', 'Y']).order, ['q', 'Y', 'p', 'X']);
  // 去 K 的路上经过 B：B 顺路提前到手
  const r4 = orderWeight('r', adjOf([['r', 'a'], ['a', 'B'], ['B', 'c'], ['c', 'K'], ['r', 'x'], ['x', 'Y']]), ['Y', 'B', 'K'], id => ({ B: 10, K: 45, Y: 11 })[id], ['a', 'B', 'c', 'K', 'x', 'Y']);
  check('去 K 的路上经过 B：B 顺路提前到手', [r4.order, r4.at.B, r4.at.K], [['a', 'B', 'c', 'K', 'x', 'Y'], 2, 4]);
  check('点集不变（点集里的点都在、没有多的）', [r3.order.length, [...r3.order].sort().join()], [all.length, [...all].sort().join()]);
  check('每一步都挨着起点或更早点过的点、没有重复', legal(r3.order, adj, 'r'), true);
  // 点集里有不在任何目标路上的零散点（代价为 0 的点可能这样）：也得排进去
  const r5 = orderWeight('r', adjOf([['r', 'a'], ['a', 'G'], ['a', 'z']]), ['G'], () => 30, ['a', 'G', 'z']);
  check('点集里的零散点也排进去', [r5.order.length, r5.order.includes('z')], [3, true]);
  check('别的职业起点不当作可走的路', orderWeight('r', adjOf([['r', 's'], ['s', 'G'], ['r', 'a'], ['a', 'b'], ['b', 'G']]), ['G'], () => 30, ['s', 'a', 'b', 'G'], { blocked: new Set(['s']) }).order, ['a', 'b', 'G']);
  check('同样的输入跑两遍结果相同', orderWeight('r', adj, ['F', 'B'], id => ({ B: 31, F: 35 })[id], all).order, r.order);
  // 通行代价（opts.costOf，2026-12-16）：C 从裸跳数换成累计代价——穿一串便宜属性点与穿几个贵点不再同价；不传时等价步数（上面全部用例即默认口径）
  {
    // 到 F 两条路：x,y 两个贵点（各 3）只要 2 步；a,B,c,d 四个便宜点（各 0.5）要走 4 步但合计 2.0
    const adj = adjOf([['r', 'a'], ['a', 'B'], ['B', 'c'], ['c', 'd'], ['d', 'F'], ['r', 'x'], ['x', 'y'], ['y', 'F']]);
    const set = ['a', 'B', 'c', 'd', 'x', 'y', 'F'];
    check('不传 costOf＝步数：短而贵的 x,y 路先走', orderWeight('r', adj, ['F'], () => 1, set).order, ['x', 'y', 'F', 'a', 'B', 'c', 'd']);
    const cost = id => ({ a: 0.5, B: 0.5, c: 0.5, d: 0.5, x: 3, y: 3 }[id] || 1);
    const got = orderWeight('r', adj, ['F'], () => 1, set, { costOf: cost }).order;
    check('传 costOf＝累计代价：长而便宜的 a,B,c,d 路先走', got, ['a', 'B', 'c', 'd', 'F', 'x', 'y']);
    check('带代价同样输入跑两遍结果相同', orderWeight('r', adj, ['F'], () => 1, set, { costOf: cost }).order, got);
    check('带代价时点集不变、步步相邻', [got.length, legal(got, adj, 'r')], [set.length, true]);
  }
}

// ---- 三、真实样本 ----
(async () => {
  const live = require('./fixtures/legacy-duelist');
  const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
  delete env.POE2_TREES_SOLVER;
env.POE2_TREES_ENGINE = 'highs';                      // 这里验的是旧表下「证明最优」的行为，指定原内核；CP-SAT 见 test_cpsat.js
  // 只拿设计稿的 route（目标与代价表）在临时目录重算
  function run(extra, tag) {
    const f = path.join(TMP, tag + '.json');
    fs.writeFileSync(f, JSON.stringify({ name: live.name, class: live.class, route: live.route, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] }, null, 1), 'utf8');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--write', '--no-expand', '--out', path.join(TMP, tag + '-BD.json'), ...(extra || [])], { encoding: 'utf8', maxBuffer: 1 << 26, env });
    const seq = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).profiles[0].passives.variants[0].history.map(String) : null;
    return { status: r.status, out: r.stdout + r.stderr, seq };
  }
  const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const atOf = seq => { const at = {}; seq.forEach((id, k) => { at[id] = k + 1; }); return at; };
  const d = run(['--order', 'design'], '照稿'), n = run(['--order', 'near'], '就近'), w = run(['--value', 'legacy'], '权重');
  check('原评分跑得通、退出码 0', w.status === 0 && !!w.seq, true, w.out.slice(-500));
  check('原评分：120 点', w.seq && w.seq.length, 120);
  check('原评分：点集与照设计稿排法逐点相同（点集不变）', w.seq && d.seq && sameSet(w.seq, d.seq), true);
  check('原评分：输出首行写明「先后按权重就近（原评分）」', /整数规划，先后按权重就近（原评分）/.test(w.out), true, w.out.slice(0, 200));
  check('原评分：输出写明 120 点、代价 83.4、仅证明候选子图最优', /共 120 点，代价合计 83\.4/.test(w.out) && /仅证明候选子图最优/.test(w.out), true, w.out.slice(0, 300));
  check('原评分：目标行带价值分', /44836 天生优雅（价值 32）/.test(w.out), true, w.out.match(/第.*44836.*/));
  check('原评分：没有说退回', !/退回/.test(w.out), true, w.out.slice(0, 300));
  // 那条支叉：5 号点（44605）→ 38779（护甲和闪避小点）→ 44836 天生优雅 → 47150（晕眩阈值小点）→ 56910 不可触及
  check('支叉紧跟 5 号点完：第 5～9 点＝虎胆龙威、小点、天生优雅、小点、不可触及', w.seq && w.seq.slice(4, 9), ['44605', '38779', '44836', '47150', '56910']);
  const goals = live.route.goals.map(String);
  check('原评分：29 个目标都在点集里', w.seq && goals.every(g => w.seq.includes(g)), true);
  check('原评分：再跑一遍结果相同（逐点）', run(['--value', 'legacy'], '权重2').seq, w.seq);
  {
    // 每一步都挨着已点区域：拿页面数据核一遍（不靠 check 的输出文字）
    const pd = JSON.parse(spawnSync('python', [path.join(ROOT, 'build.py'), '--dump', 'passive'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, env }).stdout);
    const adj = {}; for (const [a, b] of pd.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
    check('原评分：每一步都与已点区域相邻、没有重复', legal(w.seq, adj, String(pd.starts[live.class])), true);
  }
  // 原来两种排法保留
  const dd = atOf(d.seq);
  check('--order design：照设计稿里目标的顺序（重武神兵第 14 点、天生优雅第 34 点，与改前相同）', d.status === 0 && [dd['41512'], dd['44836']], [14, 34]);
  check('--order near：跑得通、点集与默认相同', n.status === 0 && sameSet(n.seq, w.seq), true, n.out.slice(-300));
  check('--order design 与 --order near 的输出首行各写明自己的排法', [/先后照设计稿里目标的顺序/.test(d.out), /先后就近先通/.test(n.out)], [true, true]);
  const bad = run(['--order', '乱写'], '乱写');
  check('--order 写了不认识的值：报错、退出码不是 0', bad.status !== 0 && /--order 只能写/.test(bad.out), true, bad.out.slice(0, 200));
  // 对照表：每个目标第几点到手（照设计稿 → 按权重就近）
  const wd = atOf(w.seq);
  console.log('\n每个目标第几点到手（照设计稿 → 按权重就近·原评分）：');
  for (const g of goals) {
    const m = w.out.match(new RegExp(`点  ${g} (.+?)（价值 ([\\d.]+)）`));
    console.log(`  ${g}  ${String(dd[g]).padStart(3)} → ${String(wd[g]).padStart(3)}  ${m ? m[1] + '（价值 ' + m[2] + '）' : '（输出里没找到这一行）'}`);
  }
  console.log(fails ? `合计 ${fails} 项不过` : '先后按权重就近：全部通过');
  process.exit(fails ? 1 : 0);
})();
