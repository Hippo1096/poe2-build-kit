// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 设计稿引用生成的代价表（route.costTable，2026-12-14「去人为参数」）。验收契约（只认行为不认实现）：
//   1. 表文件在 user/ 下，由 cost_table.py 生成：六类各有被点数／经过数／两个区间／代价，基石与没词条标明「样本为 0，沿用」。
//   2. 设计稿写 costTable、不写 costs：选路跑得通，29 个目标都在；报告里每类一行、带样本数，按代价从小到大；各类点数之和＝总点数。
//   3. costTable 与 costs 同时写：报错、退出码 1。写了读不到的表名：报错、退出码 1。
//   4. 跑完表文件没被改动。
// 一律用贪心（`--method greedy --order design`）：不依赖求解器，秒级、结果确定。重算在临时目录里做，不写 picked/、user/。
// 用法：node tests/test_cost_table.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-cost-table');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const TABLE = path.join(ROOT, 'user', '代价表-上版语料.json');
const sha = () => crypto.createHash('sha1').update(fs.readFileSync(TABLE)).digest('hex');
const live = require('./fixtures/legacy-duelist');
const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
delete env.POE2_TREES_SOLVER;

function run(route, tag) {
  const f = path.join(TMP, tag + '.json');
  fs.writeFileSync(f, JSON.stringify({ name: live.name, class: live.class, route, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] }, null, 1), 'utf8');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--method', 'greedy', '--order', 'design', '--write', '--out', path.join(TMP, tag + '-BD.json')],
    { encoding: 'utf8', maxBuffer: 1 << 26, env });
  const seq = JSON.parse(fs.readFileSync(f, 'utf8')).profiles[0].passives.variants[0].history.map(String);
  return { status: r.status, out: r.stdout + r.stderr, seq };
}

// ---- 1. 表文件 ----
const before = sha();
let t = null;
try { t = JSON.parse(fs.readFileSync(TABLE, 'utf8')); } catch (e) { t = null; }
check('user/ 下有生成的代价表', !!t, '先跑 python cost_table.py');
if (t) {
  check('表：格式标记、参数、语料来历、规则说明都在', t.format === 'poe2-trees 代价表 1' && t.params && t.corpus && t.rules && t.corpus.train_builds > 0 && t.corpus.holdout_builds > 0);
  const need = ['small_irr', 'small_use', 'attr_irr', 'attr_use', 'notable', 'socket'];
  check('表：六类各有 被点数／经过数／两个区间／代价／换表前的手填值', need.every(c => t.classes[c] && Number.isInteger(t.classes[c].picked) && Number.isInteger(t.classes[c].of)
    && t.classes[c].of > 0 && t.classes[c].wilson95 && t.classes[c].boot95 && typeof t.classes[c].cost === 'number' && typeof t.classes[c].hand_before === 'number'), need.filter(c => !t.classes[c]).join());
  check('表：基准＝无关的小点，代价 1.0', Math.abs(t.classes.small_irr.cost - 1) < 1e-9, t.classes.small_irr.cost);
  check('表：代价次序与被点比例次序一致（越常被点越便宜）', JSON.stringify(need.slice().sort((a, b) => t.classes[a].cost - t.classes[b].cost)) === JSON.stringify(need.slice().sort((a, b) => t.classes[b].rate - t.classes[a].rate)));
  check('表：基石与没词条标明样本为 0、沿用旧值', t.kept.keystone && t.kept.noaffix && /样本为 0/.test(t.kept.keystone.note) && /沿用/.test(t.kept.keystone.note));
  check('表：逐点的被点比例在（给现版本的点分用得上／无关用）', t.pick_rate && Object.keys(t.pick_rate).length > 1000);
  const bs = Object.values(t.corpus.train_by_base).reduce((s, x) => s + x, 0);
  check('表：各职业份数之和＝训练份数', bs === t.corpus.train_builds, [bs, t.corpus.train_builds]);
}

// ---- 2. 引用生成的表选路 ----
const goals = live.route.goals.map(String);
const d = run({ goals: live.route.goals, costTable: '代价表-上版语料.json', attrs: live.route.attrs }, '引用表');
check('引用表：贪心跑得通、退出码 0', d.status === 0 && d.seq.length > 0, d.out.slice(-400));
check('引用表：29 个目标都在点集里', d.seq.length > 0 && goals.every(g => d.seq.includes(g)), goals.filter(g => !d.seq.includes(g)).join());
const rows = d.out.split('\n').filter(l => /^\s+代价 [\d.]+（/.test(l));
const costs = rows.map(l => parseFloat(l.match(/代价 ([\d.]+)/)[1]));
const counts = rows.map(l => parseInt(l.match(/→ (\d+) 点/)[1], 10));
check('引用表：报告里每类一行（六类有数据的＋两类沿用的）', rows.length === 8, rows.length + ' 行');
check('引用表：报告按代价从小到大排', costs.every((c, i) => i === 0 || c >= costs[i - 1]), costs.join());
check('引用表：各类点数之和＝总点数', counts.reduce((s, x) => s + x, 0) === d.seq.length, [counts.reduce((s, x) => s + x, 0), d.seq.length]);
check('引用表：每行带被点数与经过数', rows.filter(l => /被点 \d+\/\d+/.test(l)).length === 6 && rows.filter(l => /样本为 0/.test(l)).length === 2);
const byHand = run({ goals: live.route.goals, costs: live.route.costs, attrs: live.route.attrs }, '手填');
check('对照：同一份目标，手填表与生成的表都跑得通', byHand.status === 0 && byHand.seq.length > 0);
console.log('  （生成的表 ' + d.seq.length + ' 点；手填表 ' + byHand.seq.length + ' 点）');

// ---- 3. 写错的情形 ----
const both = run({ goals: live.route.goals, costs: live.route.costs, costTable: '代价表-上版语料.json' }, '两个都写');
check('costTable 与 costs 同时写：报错、退出码 1', both.status === 1 && /只能写一个/.test(both.out), (both.out || '').slice(-300));
const none = run({ goals: live.route.goals, costTable: '没有这张表.json' }, '表读不到');
check('表读不到：报错点名、退出码 1', none.status === 1 && /读不到代价表/.test(none.out), (none.out || '').slice(-300));
const esc = run({ goals: live.route.goals, costTable: '../bd_design.js' }, '写到 user 之外');
check('costTable 写到 user/ 之外：报错、退出码 1', esc.status === 1 && /只能写 user/.test(esc.out), (esc.out || '').slice(-300));

// ---- 4. 表文件没被改动 ----
check('跑完表文件没被改动', sha() === before);
console.log(fails ? `合计 ${fails} 项不过` : '全部通过');
process.exit(fails ? 1 : 0);
