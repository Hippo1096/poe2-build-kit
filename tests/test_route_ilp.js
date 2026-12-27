// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// route 命令默认用整数规划求总代价最低的点集（2026-12-14 调度按对照表 121402 裁定；用户原话「bd工具不应该严格按顺序接，
// 以前讨论过要兼顾最短通路，有数学算法」）。验收契约（只认行为不认实现）：
//   1. 默认：决斗者·世界切割者设计稿 120 点、代价 83.4，输出写明是求解器证明的最优、带耗时；再跑一遍结果相同；过 check。
//   2. 先后：`--order design` 照设计稿里目标的顺序排；`--order near` 就近先通——点集相同、顺序不同。（1214 晚起默认先后是按权重就近，
//      见 tests/test_route_order.js；这里只验两种旧排法还可用）
//   3. `--method greedy`：现行贪心保留，结果与改前逐点相同（126 点，样本 tests/fixtures/决斗者-世界切割者-贪心126点.json）。
//   4. 求不出就退回贪心，并在输出里写明「这次退回了贪心」和原因：求解脚本找不到、求解报错、超过时限三种都验。
//      测试用环境变量 POE2_TREES_SOLVER 换一个假的求解脚本、`--limit` 把时限压到很短。
// 设计稿只读；重算一律在临时目录里做、导出件 --out 到临时目录（不许写 picked/、user/）。用法：node tests/test_route_ilp.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-route-ilp');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const live = require('./fixtures/legacy-duelist');
const greedy = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '决斗者-世界切割者-贪心126点.json'), 'utf8')).history.map(String);
const env0 = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
delete env0.POE2_TREES_SOLVER;
env0.POE2_TREES_ENGINE = 'highs';                     // 这里验的是「求解器证明最优」的口径，指定原内核；CP-SAT 见 test_cpsat.js
// 只拿设计稿的 route（目标与代价表）在临时目录重算；env＝换求解脚本用；extra＝别的参数
function run(extra, env, tag, goalsIn) {
  const f = path.join(TMP, (tag || '稿') + '.json');
  const route = goalsIn ? { goals: goalsIn, costs: live.route.costs } : live.route;
  fs.writeFileSync(f, JSON.stringify({ name: live.name, class: live.class, route, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] }, null, 1), 'utf8');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--write', '--no-expand', '--out', path.join(TMP, (tag || '稿') + '-BD.json'), ...(extra || [])],
    { encoding: 'utf8', maxBuffer: 1 << 26, env: env || env0 });
  const seq = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).profiles[0].passives.variants[0].history.map(String) : null;
  return { status: r.status, out: r.stdout + r.stderr, seq };
}
const cost = seq => seq.reduce((s, id) => s + (live.route ? 0 : 0), 0);
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

(async () => {
  // ---- 1. 默认：整数规划 ----
  const d1 = run([], null, '默认');
  check('默认跑得通、退出码 0', d1.status === 0 && d1.seq, d1.out.slice(-500));
  check('默认：120 点', d1.seq && d1.seq.length === 120, d1.seq && d1.seq.length);
  check('默认：输出写明 120 点、代价 83.4', /共 120 点，代价合计 83\.4/.test(d1.out), d1.out.slice(0, 300));
  check('默认：证明仅限于候选子图', /仅证明候选子图最优；没证明是最优/.test(d1.out) && !/求解器证明的最优/.test(d1.out), d1.out.slice(0, 300));
  check('默认：输出带求解耗时', /求解.{0,12}[\d.]+ ?秒/.test(d1.out), d1.out.slice(0, 300));
  check('默认：没有说退回', !/退回/.test(d1.out), d1.out.slice(0, 300));
  const goals = live.route.goals.map(String);
  check('默认：29 个目标都在点集里', d1.seq && goals.every(g => d1.seq.includes(g)));
  const d1b = run([], null, '默认2');
  check('默认：再跑一遍结果相同（逐点）', JSON.stringify(d1b.seq) === JSON.stringify(d1.seq));
  // 「先后照设计稿」不能拿整份稿硬验：后面的目标若正好躺在去前面目标的路上，会顺路提前到手（正确行为）。
  // 所以另用一份三个目标的小稿验：目标故意倒着写（最远的写在前），--order design 与 --order near 两种排法必须分得开
  const three = ['6544', '20397', '41512'];                   // 燃烧打击（远）→权威→重武神兵（近）
  const p1 = run(['--order', 'design'], null, '小稿', three), p2 = run(['--order', 'near'], null, '小稿就近', three);
  check('--order design（小稿，目标倒着写）：三个目标按写的顺序依次到手', p1.status === 0 && p1.seq && p1.seq.filter(id => three.includes(id)).join() === three.join(), p1.out.slice(0, 200));
  const pa = {}; p1.seq.forEach((id, k) => { pa[id] = k + 1; });
  const pb = {}; p2.seq.forEach((id, k) => { pb[id] = k + 1; });
  check('小稿：点集 32 点两种排法相同', p2.status === 0 && p1.seq.length === 32 && sameSet(p1.seq, p2.seq), [p1.seq && p1.seq.length, p2.out.slice(0, 200)]);
  check('就近先通（小稿）：最近的重武神兵先到手（不照写的顺序）', pb['41512'] < pb['20397'] && pb['20397'] < pb['6544'] && pa['6544'] < pa['20397'] && pa['20397'] < pa['41512'], [pa['6544'], pa['20397'], pa['41512'], pb['6544'], pb['20397'], pb['41512']]);
  const c = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'check', path.join(TMP, '默认.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  check('默认结果过校验（check：每步相邻、从起点连通）', c.status === 0 && c.stdout.includes('每步都与已点区域相邻'), (c.stdout + c.stderr).slice(-400));
  // ---- 2. 就近先通 ----
  const n = run(['--order', 'near'], null, '就近');
  check('--order near：跑得通、点集与默认相同', n.status === 0 && n.seq && sameSet(n.seq, d1.seq), n.out.slice(-300));
  // 当前样本同类目标等权；按同一并列规则，等权时应与就近相同。异权用可手算的两条支路单验。
  check('旧表同权样本：默认和就近逐点一致', JSON.stringify(n.seq) === JSON.stringify(d1.seq),
    '首个分歧 ' + (() => { for (let i = 0; i < Math.min(n.seq.length, d1.seq.length); i++) if (n.seq[i] !== d1.seq[i]) return `第${i + 1}号 默认=${d1.seq[i]} 就近=${n.seq[i]}`; return '无'; })());
  globalThis.window = globalThis;
  require('../algorithms/order-by-weight.js');
  const fork = {r:['1','3'], '1':['r','2'], '2':['1'], '3':['r','4'], '4':['3','5'], '5':['4']};
  const first = value => TreeAlgos.orderWeight('r', fork, ['2','5'], value, ['1','2','3','4','5']).order.find(x => x === '2' || x === '5');
  check('同权先走两步支路，远端价值翻倍后 2/3 大于 1/2，改走三步支路', first(() => 1) === '2' && first(id => id === '5' ? 2 : 1) === '5');
  const nearAt = {}; n.seq.forEach((id, k) => { nearAt[id] = k + 1; });
  const firstAt = seq => { const at = {}; seq.forEach((id, k) => { at[id] = k + 1; }); return Math.min(...goals.map(g => at[g])); };
  check('--order near：第一个到手的目标不比默认晚', firstAt(n.seq) <= firstAt(d1.seq), [firstAt(n.seq), firstAt(d1.seq)]);
  // ---- 3. 贪心保留 ----
  const g = run(['--method', 'greedy', '--order', 'design'], null, '贪心');
  check('--method greedy：与改前逐点相同（126 点，样本）', g.status === 0 && JSON.stringify(g.seq) === JSON.stringify(greedy), g.seq && g.seq.length);
  check('--method greedy：输出写明 126 点、代价 91.2', /共 126 点，代价合计 91\.2/.test(g.out), g.out.slice(0, 300));
  check('--method greedy：不说自己是求解器证明的最优、也没说退回', !/证明/.test(g.out) && !/退回/.test(g.out), g.out.slice(0, 300));
  // ---- 4. 退回：三种原因 ----
  const bad = run(['--order','design'], Object.assign({}, env0, { POE2_TREES_SOLVER: path.join(TMP, '没有这个求解脚本.py') }), '退回1');
  check('求解脚本找不到：仍出结果，且与贪心逐点相同', bad.status === 0 && JSON.stringify(bad.seq) === JSON.stringify(greedy), bad.out.slice(-500));
  check('求解脚本找不到：输出写明「退回了贪心」和原因', /退回了贪心/.test(bad.out) && /原因/.test(bad.out) && !/证明的最优/.test(bad.out), bad.out.slice(0, 400));
  const broken = path.join(TMP, '坏的求解脚本.py');
  fs.writeFileSync(broken, 'import json\nprint(json.dumps({"ok": False, "reason": "注入失败：求解器报错"}))\n', 'utf8');
  const bad2 = run(['--order','design'], Object.assign({}, env0, { POE2_TREES_SOLVER: broken }), '退回2');
  check('求解报错：仍出结果（与贪心相同），输出写明退回和原因', bad2.status === 0 && JSON.stringify(bad2.seq) === JSON.stringify(greedy) && /退回了贪心/.test(bad2.out) && /注入失败/.test(bad2.out), bad2.out.slice(0, 400));
  const slow = path.join(TMP, '慢的求解脚本.py');
  fs.writeFileSync(slow, 'import time\nprint("开始", flush=True)\ntime.sleep(30)\n', 'utf8');
  const t0 = Date.now();
  const bad3 = run(['--order','design','--limit', '2'], Object.assign({}, env0, { POE2_TREES_SOLVER: slow }), '退回3');
  check('超过时限：到时限加宽限就停（--limit 2 实测约 21 秒，含建图、退回贪心、导出；1226 重采）、仍出结果（与贪心相同），输出写明退回和原因', bad3.status === 0 && Date.now() - t0 < 30000 && JSON.stringify(bad3.seq) === JSON.stringify(greedy) && /退回了贪心/.test(bad3.out) && /时限|超时/.test(bad3.out),
    (Date.now() - t0) + ' 毫秒；' + bad3.out.slice(0, 400));
  console.log(fails ? `合计 ${fails} 项不过` : '整数规划选路：全部通过');
  process.exit(fails ? 1 : 0);
})();
