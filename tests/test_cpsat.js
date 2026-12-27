// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 求解内核换成 CP-SAT（2026-12-14 深夜「去人为参数」：换新代价表后原内核 HiGHS 报内部错误）。验收契约（只认行为不认实现）：
//   1. 装了 OR-Tools 时默认用 CP-SAT：引用生成的代价表的设计稿跑得通，输出写明内核名；
//   2. 证不到最优时如实写「没证明是最优」并带下界，不冒充「证明的最优」，也不说退回贪心；
//   3. 结果不比贪心差（点数不多于贪心），29 个目标都在，过校验（每步相邻、从起点连通）；
//   4. `--alts N` 列出 N 个代价在最低值 1% 以内的别的点集，每行写明比主解多了谁少了谁；
//   5. 没装 OR-Tools 的机器上这套测试跳过（打印一行说明），由其余测试覆盖原内核。
// CP-SAT 带时限、多线程，每次找到的解可能不同，所以不钉死点数，只验「不比贪心差」与口径。重算在临时目录里做，不写 picked/、user/。
// 用法：node tests/test_cpsat.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-cpsat');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const has = spawnSync('python', ['-c', 'import ortools'], { encoding: 'utf8' });
if (has.status !== 0) { console.log('跳过：这台机器没装 OR-Tools，CP-SAT 的测试不跑（原内核由其余测试覆盖）'); process.exit(0); }
const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'user', '设计稿-决斗者-世界切割者.json'), 'utf8'));
const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
delete env.POE2_TREES_SOLVER; delete env.POE2_TREES_ENGINE;

function run(extra, tag) {
  const f = path.join(TMP, tag + '.json');
  const route = { goals: live.route.goals, costTable: '代价表-上版语料.json', attrs: live.route.attrs };
  fs.writeFileSync(f, JSON.stringify({ name: live.name, class: live.class, route, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] }, null, 1), 'utf8');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--limit', '15', '--write', '--out', path.join(TMP, tag + '-BD.json'), ...(extra || [])],
    { encoding: 'utf8', maxBuffer: 1 << 26, env });
  const seq = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).profiles[0].passives.variants[0].history.map(String) : null;
  return { status: r.status, out: r.stdout + r.stderr, seq, f };
}
const goals = live.route.goals.map(String);
const head = o => (o.out.split('\n').find(l => /按代价选路/.test(l)) || '');

// ---- 1～3. 默认内核 ----
const d = run([], '默认');
check('跑得通、退出码 0', d.status === 0 && d.seq && d.seq.length > 0, d.out.slice(-500));
check('输出写明内核是 CP-SAT', /CP-SAT/.test(head(d)), head(d).slice(0, 200));
check('最优的口径二选一，写明了是哪一种', /求解器证明的最优（差距/.test(head(d)) || /没证明是最优（.*下界/.test(head(d)), head(d).slice(0, 260));
check('裁剪时不得把子图下界当成全图下界', /候选子图/.test(head(d)) ? /下界 未知/.test(head(d)) && !/求解器证明的最优/.test(head(d)) : /求解器证明的最优|下界 [\d.]+/.test(head(d)), head(d).slice(0, 260));
check('没有说退回贪心', !/退回了贪心/.test(d.out), d.out.slice(0, 300));
check('29 个目标都在点集里', d.seq && goals.every(g => d.seq.includes(g)), goals.filter(g => !d.seq.includes(g)).join());
const g = run(['--method', 'greedy'], '贪心');
check('结果不比贪心差（点数不多于贪心）', d.seq && g.seq && d.seq.length <= g.seq.length, [d.seq && d.seq.length, g.seq && g.seq.length]);
const m = head(d).match(/共 (\d+) 点，代价合计 ([\d.]+)/);
check('输出里的点数与写回的点击序一致', m && d.seq && +m[1] === d.seq.length, [m && m[1], d.seq && d.seq.length]);
console.log('  （CP-SAT ' + (d.seq ? d.seq.length : '?') + ' 点；贪心 ' + (g.seq ? g.seq.length : '?') + ' 点）');
const c = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'check', d.f], { encoding: 'utf8', maxBuffer: 1 << 26 });
check('结果过校验（check：每步相邻、从起点连通）', c.status === 0 && c.stdout.includes('每步都与已点区域相邻'), (c.stdout + c.stderr).slice(-400));

// ---- 4. 一题多解 ----
const a = run(['--alts', '3'], '备选');
const alts = a.out.split('\n').filter(l => /^\s+备选 \d+：/.test(l));
check('--alts 3：跑得通', a.status === 0 && a.seq, a.out.slice(-400));
check('限时真树：最多 3 行，逐项核验实际输出', alts.length <= 3, alts.length + ' 行');
// 四条同价路：除主解外恰好三个不同的最优点集，数量断言不依赖大图搜索耗时。
const tiny = path.join(TMP,'四路.json');
const mid = ['2','3','4','5'];
fs.writeFileSync(tiny,JSON.stringify({root:'1',goals:['6'],nodes:Object.fromEntries(['1',...mid,'6'].map(v=>[v,{c:1}])),arcs:mid.flatMap(v=>[['1',v],[v,'6']])}));
const small = JSON.parse(spawnSync('python',['-X','utf8',path.join(ROOT,'route_solver.py'),tiny,'--limit','3','--alts','3'],{env,encoding:'utf8'}).stdout);
const solutions = [small,...small.alternatives];
check('四条等价通路：返回主解及三个不同备选，总代价含目标常数', small.optimal && small.dual_bound === 2 && solutions.length === 4 && new Set(solutions.map(s=>s.set.join())).size === 4 && solutions.every(s=>s.cost===2 && s.set.includes('6') && s.set.length===2),JSON.stringify(small));
check('备选每行写明共几点、代价，以及比主解多了谁少了谁', alts.every(l => /共 \d+ 点、代价 [\d.]+/.test(l) && /比上面(多|没有多的点)/.test(l) && /(比上面少|没有少的点)/.test(l)), alts.join(' ‖ ').slice(0, 300));
const mainCost = +head(a).match(/代价合计 ([\d.]+)/)[1];
const altCosts = alts.map(l => +l.match(/代价 ([\d.]+)/)[1]);
check('备选的代价都在最低值 1% 以内', altCosts.every(x => x <= mainCost * 1.01 + 0.05), [mainCost, altCosts.join()]);
check('说明行列出实际个数与主解代价上限', a.out.includes(`一题多解：列出 ${alts.length} 个代价不超过主解的 101% 的点集，最多 3 个`), a.out.slice(-300));
const bad = run(['--alts', 'abc'], '参数错');
check('--alts 写错：报错、退出码 1', bad.status === 1 && /--alts 要写/.test(bad.out), bad.out.slice(-200));

console.log(fails ? `合计 ${fails} 项不过` : '全部通过');
process.exit(fails ? 1 : 0);
