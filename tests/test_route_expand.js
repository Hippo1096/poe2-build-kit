/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-27 */
// 路线旁高价值点拓展（2026-12-27 用户定）：route 点集解出后，在原路线旁 ≤2 步逐点判定「多走 k 步（多花 k 个点）值不值」——
// 参照物＝走一步的代价（机会成本）＝原路线非目标点权重平均 avg，权重＝1÷代价（同一套代价表派生，不新设人为参数）；
// 判据＝端点权重 > k × avg，中间点只当通路不计入；值得的整条并入点集当新支路、与其他目标同地位按权重排先后，迭代到没有值得拓展的点。
// --expand 才开，默认关（1227 用户令：早先拿无关小点当参照等于「不是垃圾就收」，骑士侍从稿 106→209 点；收少数才正常）。验收契约：
//   1. 小图：1 步旁点比路线平均高才值得；不到平均不收；2 步端点不到两倍不收；3 步以外不进候选（哪怕权重极高）。
//   2. 分叉：2 步端点高过两倍时，中间点作为通路一起并入；已并入的点让更远候选变近后收敛。
//   3. 距离只从原路线算：支路尖上不再继续长。
//   4. 同一输入重复调用结果一致。
//   5. CLI 冒烟：骑士侍从设计稿默认跑不带拓展；加 --expand 退出码 0、报告写明平均值与拓展加了几个点。
// 设计稿只读。用法：node tests/test_route_expand.js
'use strict';
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const kernelSrc = fs.readFileSync(path.join(ROOT, 'kernels', 'core.js'), 'utf8');
new Function('window', 'document', kernelSrc)(globalThis, { getElementById: () => null });
new Function('window', fs.readFileSync(path.join(ROOT, 'algorithms', 'route-expand.js'), 'utf8'))(globalThis);
const ER = globalThis.TreeAlgos.expandRoute;
const J = x => JSON.stringify(x);

// 链 1(起点)-2(已点，权重 2)-3-4-5；平均＝2。3（权重 2.5）比平均高 → 值得；4（0.83）不值；
// 5（权重 10）极高但在 3 步外，根本不进候选
{
  const adj = { 1: [2], 2: [1, 3], 3: [2, 4], 4: [3, 5], 5: [4] };
  const cost = id => ({ 2: 0.5, 3: 0.4, 4: 1.2, 5: 0.1 }[id]);
  const ex = ER(adj, [2], cost, { hub: 1 });
  check('小图：平均值取自原路线', ex.avg === 2, ex.avg);
  check('小图：1 步比平均高的并入；2 步不到两倍不收；3 步外权重再高也不进候选', J(ex.added) === '[3]', J(ex.added));
  const ex2 = ER(adj, [2], cost, { hub: 1 });
  check('同一输入重复调用结果一致', J(ex2.added) === J(ex.added) && ex2.avg === ex.avg);
}
// 同一条链，3 的权重（1.67）不到平均 2 → 一个都不收
{
  const adj = { 1: [2], 2: [1, 3], 3: [2, 4], 4: [3, 5], 5: [4] };
  const cost = id => ({ 2: 0.5, 3: 0.6, 4: 1.2, 5: 0.1 }[id]);
  const ex = ER(adj, [2], cost, { hub: 1 });
  check('小图：1 步旁点不到路线平均就不收', J(ex.added) === '[]', J(ex.added));
}
// 分叉：2 已点（权重 2），邻居 3（1.25）与 4（0.83）；3 的邻居 5（权重 5 > 2 步门槛 4）→ 5 值得，中间点 3 一起并入
{
  const adj = { 1: [2], 2: [1, 3, 4], 3: [2, 5], 4: [2], 5: [3] };
  const cost = id => ({ 2: 0.5, 3: 0.8, 4: 1.2, 5: 0.2 }[id]);
  const ex = ER(adj, [2], cost, { hub: 1 });
  check('分叉：2 步端点高过两倍平均，连同通路并入、无重复', J(ex.added) === '[3,5]', J(ex.added));
  check('分叉：报告写明轮次', /拓展第 1 轮/.test(ex.log.join('')), ex.log.join(''));
}
// 距离只从原路线算：新支路尖（5 并入后）不再当 BFS 源往外长——6 挂在 5 上、离原路线 3 步，不进候选
{
  const adj = { 1: [2], 2: [1, 3], 3: [2, 5], 5: [3, 6], 6: [5] };
  const cost = id => ({ 2: 0.5, 3: 0.8, 5: 0.2, 6: 0.1 }[id]);
  const ex = ER(adj, [2], cost, { hub: 1 });
  check('距离从原路线算：支路尖上不再继续长（6 在 3 步外）', J(ex.added) === '[3,5]', J(ex.added));
}
// 目标点不算替代品：点集 {2(权重 2，目标), 7(权重 4，非目标)} → 平均只取 7；3（权重 3）比 2 高、比 4 低 → 不收
{
  const adj = { 1: [2, 7], 2: [1, 3], 7: [1], 3: [2] };
  const cost = id => ({ 2: 0.5, 7: 0.25, 3: 1 / 3 }[id]);
  const ex = ER(adj, [2, 7], cost, { hub: 1, goals: [2] });
  check('目标点不参与平均：平均值只取非目标点', ex.avg === 4, ex.avg);
  check('目标点不参与平均：按 4 判则 3 不收', J(ex.added) === '[]', J(ex.added));
}
// CLI 冒烟：默认关；--expand 跑通、报告写明平均值与拓展
{
  const f = path.join(ROOT, 'user', '设计稿-决斗者-骑士侍从.json');
  const r0 = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f], { encoding: 'utf8', maxBuffer: 1 << 26, cwd: ROOT });
  check('CLI 冒烟：默认不带拓展', r0.status === 0 && !/顺路拓展/.test(r0.stdout + r0.stderr), (r0.stdout + r0.stderr).slice(0, 300));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bd_design.js'), 'route', f, '--limit', '120', '--expand'], { encoding: 'utf8', maxBuffer: 1 << 26, cwd: ROOT });
  const out = r.stdout + r.stderr;
  check('CLI 冒烟：--expand 退出码 0', r.status === 0, out.slice(-300));
  check('CLI 冒烟：报告写明一步的代价（平均值）', /一步的代价＝原路线 \d+ 个非目标点的权重平均 [\d.]+/.test(out), out.slice(0, 400));
  check('CLI 冒烟：报告写明拓展结论（加了几个或没有值得绕的）', /顺路拓展 \+\d+ 点|旁点拓展：没有值得绕的点/.test(out), out.slice(0, 400));
}
process.exit(fails ? 1 : 0);
