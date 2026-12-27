// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-15
// route.keepFrom（1215 加）：分阶段续点——设计稿写 route.keepFrom 指向上一档，上一档的目标全部定为必选、代价记 0，
// 这一档是上一档的延伸，不是各算各的（过路小点仍自由，改道不受限）。验收契约（只认行为不认实现）：
//   1. 写了 keepFrom 的档：求解结果包含上一档的全部目标（超集），且过 check（每步相邻、从起点连通）。
//   2. 只挂侧枝的保留点也不丢：上一档目标不在本档新目标的通路上，照样进点击序（写回不丢点）。
//   3. 代价记 0：报告里这份的代价合计不含保留点，输出写明保留了几个。
//   4. 没写 keepFrom：行为与原来一致（各档独立求解）。
//   5. 写错：keepFrom 文件不存在、文件里没有 route.goals → 报错退出码 1，不悄悄放行。
// 设计稿只读；一律在临时目录里做（不许写 picked/、user/）。用法：node tests/test_keep_from.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'poe2-trees-keep-from');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
// 真实代价表取自决斗者世界切割者设计稿；三目标样本与 test_route_ilp 同源：6544 燃烧打击（远）→20397 权威→41512 重武神兵（近）
const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'user', '设计稿-决斗者-世界切割者.json'), 'utf8'));
const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' });
delete env.POE2_TREES_SOLVER;
env.POE2_TREES_ENGINE = 'highs';
// 写一份设计稿（route 整份由调用方给），跑 route --write，返回 { status, out, seq }
function run(file, route, extra) {
  const design = { name: 'keepFrom 测试', class: live.class, route, profiles: [{ name: '重算', passives: { variants: [{ history: [] }] } }] };
  fs.writeFileSync(file, JSON.stringify(design, null, 1), 'utf8');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', file, '--write', '--order', 'design',
    '--out', path.join(TMP, path.basename(file, '.json') + '-BD.json'), ...(extra || [])], { encoding: 'utf8', maxBuffer: 1 << 26, env });
  const seq = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).profiles[0].passives.variants[0].history.map(String) : null;
  return { status: r.status, out: r.stdout + r.stderr, seq };
}
// 真稿用的是生成的代价表（costTable），把它复制进临时目录、按文件名引用——与真稿同一口径
const CT = '代价表-上版语料.json';
fs.copyFileSync(path.join(ROOT, 'user', CT), path.join(TMP, CT));
const costs = { costTable: CT };
const rt = goals => Object.assign({ goals }, costs);
const A = path.join(TMP, '上一档.json'), B = path.join(TMP, '这一档.json'), B2 = path.join(TMP, '这一档-无keepFrom.json');

(async () => {
  // ---- 1. 基本超集：上一档两个目标 + 本档一个更远的目标 ----
  const a = run(A, rt(['41512', '20397']));
  check('上一档跑得通', a.status === 0 && a.seq && a.seq.length > 0, a.out.slice(-300));
  const b = run(B, Object.assign(rt(['6544', '41512', '20397']), { keepFrom: '上一档.json' }));
  const aGoals = ['41512', '20397'];
  check('写了 keepFrom：跑得通', b.status === 0 && b.seq, b.out.slice(-400));
  check('写了 keepFrom：点集是上一档目标的超集', aGoals.every(g => b.seq.includes(g)), b.seq && b.seq.filter(g => aGoals.includes(g)));
  check('写了 keepFrom：点数不少于上一档', b.seq.length >= a.seq.length, [a.seq.length, b.seq.length]);
  // ---- 2. 侧枝保留点不丢：本档只留一个与上一档无关的远目标，上一档目标是否照样全在（靠 keepFrom 兜住）----
  // 上一档目标换成 6544（远端），本档目标换成 41512（近端，不同方向）——6544 大概率不在去 41512 的最短通路上
  const C = path.join(TMP, '侧枝上一档.json'), D = path.join(TMP, '侧枝这一档.json');
  const c = run(C, rt(['6544']));
  const d = run(D, Object.assign(rt(['41512']), { keepFrom: '侧枝上一档.json' }));
  check('侧枝保留点：跑得通', d.status === 0 && d.seq, d.out.slice(-400));
  check('侧枝保留点：上一档目标（6544）不因不在新目标通路上而被丢', c.seq && d.seq.includes('6544'), d.seq && d.seq.length);
  check('侧枝保留点：输出写明保留了几个、全部在点集里', /保留上一档.*1 个目标定为必选.*全部在点集里/.test(d.out), d.out.slice(0, 400));
  // ---- 3. 代价记 0：keepFrom 档的代价合计只算新增 ----
  const mB = b.out.match(/代价合计 ([\d.]+)/), mD = d.out.match(/代价合计 ([\d.]+)/);
  check('代价记 0：keepFrom 档有代价合计且报告写明不含保留点', mB && /代价记 0（这份的代价合计不含它们）/.test(b.out), b.out.slice(0, 400));
  check('代价记 0：侧枝档代价合计小于上一档+本档各算之和', mD && parseFloat(mD[1]) < parseFloat(c.out.match(/代价合计 ([\d.]+)/)[1]) + parseFloat(mB ? mB[1] : 0), mD && mD[1]);
  // ---- 4. 没写 keepFrom：各算各的，本档点集可以不含上一档目标 ----
  const b2 = run(B2, rt(['6544']));
  check('没写 keepFrom：跑得通、行为不变', b2.status === 0 && b2.seq && b2.seq.length > 0, b2.out.slice(-300));
  check('没写 keepFrom：输出里没有「保留上一档」字样', !/保留上一档/.test(b2.out), b2.out.slice(0, 300));
  // ---- 5. 写错的两种 ----
  const bad1 = run(path.join(TMP, '错-文件不存在.json'), Object.assign(rt(['41512']), { keepFrom: '没有这一份.json' }));
  check('keepFrom 文件不存在：报错退出码 1', bad1.status === 1 && /读不到上一档设计稿/.test(bad1.out), bad1.out.slice(-300));
  const empty = path.join(TMP, '没目标的上一档.json');
  fs.writeFileSync(empty, JSON.stringify({ name: '没目标', class: live.class, route: Object.assign(rt([])), profiles: [] }, null, 1), 'utf8');
  const bad2 = run(path.join(TMP, '错-没目标.json'), Object.assign(rt(['41512']), { keepFrom: '没目标的上一档.json' }));
  check('keepFrom 指向的稿没有 goals：报错退出码 1', bad2.status === 1 && /没有 route\.goals/.test(bad2.out), bad2.out.slice(-300));
  // ---- check 闸：写了 keepFrom 的两档都过校验（每步相邻、连通）----
  for (const [tag, f] of [['基本档', B], ['侧枝档', D]]) {
    const c2 = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'check', f], { encoding: 'utf8', maxBuffer: 1 << 26 });
    check(`keepFrom 写回的稿过校验（${tag}）`, c2.status === 0, (c2.stdout + c2.stderr).slice(-400));
  }
  console.log(fails ? `合计 ${fails} 项不过` : 'keepFrom 续点：全部通过');
  process.exit(fails ? 1 : 0);
})();
