// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 在 Node 里把建好的异界页跑一遍，与基线逐项比。用法：node run_atlas.js <页面html> <基线目录>
// 比：一、页面数据与现行异界页基线逐字段全等；二、已点恢复与已点通路算法（拿旧基线里的旧通路来回放，逐项全等）；
//    三、搜索按旧规则；四、分阶段方案面板与图上高亮、编号。（右侧详情面板与「到根通路」2026-12-09 用户令去掉）
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const [HTML, BASE] = process.argv.slice(2);
if (!HTML || !BASE) { console.error('用法：node run_atlas.js <页面html> <基线目录>'); process.exit(2); }
const load = name => JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8'));
const fail = [];
let d = null;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function diff(a, b, p) {
  if (eq(a, b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const r = diff(a[k], b[k], p + '.' + k); if (r) return r; }
  return `${p}：新 ${JSON.stringify(a)?.slice(0, 160)}，应为 ${JSON.stringify(b)?.slice(0, 160)}`;
}
const html = fs.readFileSync(HTML, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const page = new Function('window', 'with(window){\n' + blocks.join('\n;\n') + '\n}');
function bootPage(pickedArr) {
  const env = makeEnv();
  if (pickedArr) env.window.localStorage.setItem('atlasmap_picked_v1', JSON.stringify(pickedArr));
  page(env.window);
  return env;
}
const env = bootPage([]), T = env.window.Trees, D = T.data, S = T.env, B = load('atlas-空状态.json');

// ---- 一、数据 ----
d = diff(S.viewer.ids, B.nodes.map(n => n.id), '节点次序'); if (d) fail.push(d);
for (const n of B.nodes) {
  const m = D.nodes[n.id];
  d = diff([m.x, m.y, m.n, m.s, m.deg], [n.x, n.y, n.name, n.stats, n.deg], '节点.' + n.id); if (d) { fail.push(d); break; }
}
if (!eq(D.edges.map(e => [e[0], e[1]].slice().sort()), B.edges.map(e => e.slice().sort()))) fail.push('连线与基线不同');
d = diff([D.stages.map(x => [x.name, x.color, x.ids]), D.missing], [B.ROUTE.map(r => [r.stage, r.color, r.ids]), B.ROUTE.map(r => r.missing)], '阶段'); if (d) fail.push(d);
if (!eq(D.roots, B.ROOTS)) fail.push('起点与基线不同');
if (!eq(D.rootNames, B.ROOT_NAMES)) fail.push('起点名与基线不同');
// 底图元素：连线条数、节点类名与半径
if (S.viewer.edgeEls.length !== B.edges.length) fail.push('画出的连线数不同');
const R = D.radii, TN = ['small', 'notable', 'keystone', 'mastery'];
for (const id in D.nodes) {
  const e = S.viewer.nodeEls[id].el, n = D.nodes[id];
  if (e.attrs.class !== 'node ' + TN[n.t] || +e.attrs.r !== Math.max(R[n.t], 1.6 / S.viewer.view.s) || +e.attrs.cx !== n.x || +e.attrs.cy !== n.y) { fail.push('节点画法不同：' + id); break; }
}
// 初始视图与顶栏结构：1.0 没有旧页算式可对照，直接比基线里存的现行页面初始视图（2026-12-13 重采）
{
  if (!eq([S.viewer.view.s, S.viewer.view.x, S.viewer.view.y], B.VIEW)) fail.push('初始视图与基线不同：' + [S.viewer.view.s, S.viewer.view.x, S.viewer.view.y]);
  const bar = env.document.getElementById('bar');
  if (!eq(bar.children.map(c => c.id), B.BAR)) fail.push('顶栏元素次序不同：' + bar.children.map(c => c.id));
}

// ---- 二、已点恢复、已点通路算法（拿基线里的已点存档回放） ----
const BP = load('atlas-带已点.json');
globalThis.window = globalThis;
new Function('window', fs.readFileSync(path.join(__dirname, '..', 'algorithms', 'tree-grow.js'), 'utf8'))(globalThis);
const chain = (ids, rootOf, tadj) => window.TreeAlgos.growTree(ids, rootOf, tadj);
const oldTadj = {}; B.TREE.forEach(([a, b]) => { (oldTadj[a] = oldTadj[a] || []).push(b); (oldTadj[b] = oldTadj[b] || []).push(a); });
let archives = 0;
for (const name of Object.keys(BP)) {
  const a = BP[name];
  const e2 = bootPage(a.input), t2 = e2.window.Trees, s2 = t2.env;
  if (!eq(s2.picked.pickedOrder, a.picked)) { fail.push(`存档 ${name}：恢复后的已点顺序与基线不同`); continue; }
  // 算法单独回放：喂页面用的同一份输入（各点所属簇的起点、全部连线），必须得到页面的边
  const rootOf = id => B.HOME[id] || null;
  const norm = es => [...es].map(x => { const [p, q] = x.split('|'); return p < q ? p + '|' + q : q + '|' + p; }).sort();   // 算法返回集合；两边都按「小编号在前」规范化后再比
  const got = norm(chain(a.picked, rootOf, oldTadj));
  if (!eq(got, norm(a.edges))) { fail.push(`存档 ${name}：已点通路算法回放与页面不同：新 ${got.slice(0, 4)}，应为 ${norm(a.edges).slice(0, 4)}`); continue; }
  // 页面自己：已点通路的每条边必须是底图上真实存在的连线，并且标了类
  const drawn = new Set(S.viewer.edgeEls.map(e => [e.dataset.a, e.dataset.b].sort().join('|')));
  for (const x of s2.picked.pickedEdgeSet) if (!drawn.has(x.split('|').sort().join('|'))) { fail.push(`存档 ${name}：已点通路里有底图没有的连线 ${x}`); break; }
  // 页面上标出来的已点通路，要把每个已点的点经本区起点连起来（起点是通路的锚）
  {
    const ta = {}; for (const x of s2.picked.pickedEdgeSet) { const [u, v] = x.split('|'); (ta[u] = ta[u] || []).push(v); }
    const seen = new Set(Object.keys(ta)), q = [...seen];
    while (q.length) { const x = q.shift(); for (const y of ta[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y); } }
    const miss = s2.picked.pickedOrder.filter(id => !seen.has(id));
    if (miss.length) fail.push(`存档 ${name}：已点 ${miss[0]} 没有被已点通路连起来`);
    // 底图上标出来的连线，必须正好是已点通路里画得出来的那几条
    const marked = s2.viewer.edgeEls.filter(e => e.classList.contains('picked')).map(e => [e.dataset.a, e.dataset.b].sort().join('|')).sort();
    const wantMarked = [...new Set([...s2.picked.pickedEdgeSet].map(x => x.split('|').sort().join('|')))].filter(x => drawn.has(x)).sort();
    if (!eq(marked, wantMarked)) fail.push(`存档 ${name}：底图上标的已点连线与通路不一致：标了 ${marked.length} 条，应为 ${wantMarked.length} 条`);
  }
  archives++;
}

// 二补之二、同一个点连点两下＝点上、再取消（2026-12-09 用户报「点了取消，绿点没取消」）
{
  const e4 = bootPage([]), s4 = e4.window.Trees.env;
  e4.fire(s4.viewer.nodeEls[D.roots[0] ? D.stages[0].ids[0] : D.order[0]].el, 'click', { detail: 1 });
  if (e4.document.getElementById('panel')) fail.push('页面不该再有右侧面板');
  const id4 = s4.picked.pickedOrder[0];
  if (!id4 || s4.viewer.selected !== id4) fail.push('点一下没有标上或没有选中');
  e4.fire(s4.viewer.nodeEls[id4].el, 'click', { detail: 1 });
  if (s4.picked.picked.has(id4) || s4.marks.overlayLists().halos.some(h => h[0].classList.contains('pdot') && h[0].dataset.id === id4)) fail.push('再点一下没有取消：绿点还留着');
}

// 二补、不在推荐路线上的两个相邻点，也要连起来（2026-12-09 用户报「绿点没连上」）
{
  const e3 = bootPage([]), s3 = e3.window.Trees.env;
  // 找一对地图上相邻、但推荐路线最终树里不相邻的点
  const gold = new Set(D.plan.modes['复用'].stages.slice(-1)[0].tree.map(e => [e[0], e[1]].sort().join('|')));
  const pairOff = D.edges.map(e => e.slice(0, 2)).find(([a, b]) => !gold.has([a, b].sort().join('|')) && s3.viewer.byId[a] && s3.viewer.byId[b]);
  if (!pairOff) fail.push('找不到路线外的相邻点对，这项检查失效');
  else {
    for (const id of pairOff) e3.fire(s3.viewer.nodeEls[id].el, 'click', { detail: 1 });
    const lit = s3.viewer.edgeEls.filter(e => e.classList.contains('picked')).map(e => [e.dataset.a, e.dataset.b].sort().join('|'));
    // 亮线里还有「本区起点 → 第一个点」的几段，所以只要求：这两个点被亮线连通
    const t = {}; lit.forEach(x => { const [u, v] = x.split('|'); (t[u] = t[u] || []).push(v); (t[v] = t[v] || []).push(u); });
    const seen = new Set([pairOff[0]]), q = [pairOff[0]];
    while (q.length) { const x = q.shift(); for (const y of t[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y); } }
    if (!lit.length || !seen.has(pairOff[1])) fail.push(`路线外的相邻两点没连上：亮线 ${JSON.stringify(lit)}，点 ${JSON.stringify(pairOff)}`);
  }
}

// ---- 三、搜索（两页同一套：名字或效果包含，最多 50 条，文字「名字 · 第一条效果」） ----
{
  const q = env.document.getElementById('q'), list = env.document.getElementById('list');
  for (const kw of ['精华', '稀有度', '不存在的词xyz']) {
    q.value = kw; env.fire(q, 'keydown', { key: 'Enter' });
    const hits = B.nodes.filter(n => (n.name || '').toLowerCase().includes(kw) || n.stats.some(s => s.toLowerCase().includes(kw)));
    const want = hits.slice(0, 50).map(n => (n.name || n.id) + (n.stats[0] ? ' · ' + n.stats[0].slice(0, 40) : ''));
    d = diff(list.children.map(c => c.textContent), want, '搜索列表.' + kw); if (d) { fail.push(d); break; }
    const marked = env.document.querySelectorAll('circle.match').map(c => c.dataset.id);
    d = diff(marked.slice().sort(), hits.map(n => n.id).sort(), '命中加圈.' + kw); if (d) { fail.push(d); break; }
    if (list.style.display !== (hits.length ? 'block' : 'none')) { fail.push('搜索列表显隐不对：' + kw); break; }
  }
}

// ---- 四、分阶段方案 ----
{
  const plan = D.plan;
  if (plan.source_hash !== D.signature) fail.push('存档指纹与页面数据对不上');
  const goldEdges = () => S.viewer.edgeEls.filter(e => e.classList.contains('seq')).map(e => [e.dataset.a, e.dataset.b]).sort();
  const last = plan.modes['复用'].stages.slice(-1)[0];
  if (!eq(goldEdges(), last.tree.map(e => e.slice()).sort())) fail.push('默认亮金线应是「复用」最终阶段的通路');
  const stageIds = {}; D.stages.forEach(s => s.ids.forEach(id => { stageIds[id] = 1; }));
  // 编号按树各自从 1 编起（2026-12-10 起；各树的点数不通用，不能加成一条线）。主树白色，小树青色（seqsub）
  const treeNames = last.trees.map(p => p.name);
  const mainTree = last.trees[0].name;
  const routeOf = {};                                      // 编号 → 主树上的节点
  const routeSub = {};                                     // 小树名|编号 → 节点
  const subNums = {};                                      // 小树名 → 图上出现的编号
  { const st = D.plan.modes['复用'].stages, seen = new Set();
    for (const s of st) for (const p of s.trees) for (const id of p.add) if (!seen.has(id)) {
      seen.add(id);
      if (p.name === mainTree) routeOf[+routeOf.n + 1] = id, routeOf.n = (routeOf.n || 0) + 1;
      else subNums[p.name] = (subNums[p.name] || 0) + 1, routeSub[p.name + '|' + subNums[p.name]] = id;
    } }
  const mainPts = last.trees[0].points;
  const texts = env.all.filter(e => e.tag === 'text' && e.classList.contains('seqnum'));
  const mainNums = texts.filter(t => !t.classList.contains('seqsub')).map(t => +t.textContent);
  if (!eq(mainNums, Array.from({ length: mainPts }, (_, i) => i + 1))) fail.push('主树编号不是 1..N 连续：' + mainNums.length + ' 对 ' + mainPts);
  for (const p of last.trees.slice(1)) {
    const got = texts.filter(t => t.dataset.tree === p.name).map(t => +t.textContent).sort((a, b) => a - b);
    if (!eq(got, Array.from({ length: p.points }, (_, i) => i + 1))) fail.push('小树「' + p.name + '」图上编号不对：' + got.length + ' 个，应为 ' + p.points);
  }
  if (texts.length !== last.trees.reduce((a, p) => a + p.points, 0)) fail.push('图上编号总数不等于各树点数之和');
  // 虚线环：套在阶段关键节点上，离节点边缘 6 像素，颜色是所属阶段的颜色
  const ringEls = env.all.filter(e => e.tag === 'circle' && e.classList.contains('ring'));
  if (ringEls.length !== Object.keys(stageIds).length) fail.push('虚线环个数不等于阶段关键节点数');
  for (const r of ringEls) {
    const n = D.nodes[r.dataset.id];
    if (+r.attrs.cx !== n.x || +r.attrs.cy !== n.y || Math.abs(+r.attrs.r - (R[n.t] + 6 / S.viewer.view.s)) > 1e-9 || r.attrs.stroke !== D.stages[+r.dataset.stage].color) { fail.push('虚线环画法不对：' + r.dataset.id); break; }
  }
  // 编号：在节点正上方（小点高 8 像素，其余 16 像素），屏幕上不小于 14 号；编号与节点对得上（按存档里每棵树的先后）
  const numOf = {};                                       // 节点 → 它在自己那棵树里的编号
  { const cnt = {}; for (const s of D.plan.modes['复用'].stages) for (const p of s.trees) for (const id of p.add) numOf[id] = cnt[p.name] = (cnt[p.name] || 0) + 1; }
  for (const t of texts) {
    const id = t.dataset.id, n = D.nodes[id];
    if (!n || numOf[id] !== +t.textContent) { fail.push('图上编号与存档对不上：' + id); break; }
    if (+t.attrs.x !== n.x || Math.abs(+t.attrs.y - (n.y - (n.t === 0 ? 8 : 16) / S.viewer.view.s)) > 1e-9 || +t.attrs['font-size'] !== Math.max(14, 14 / S.viewer.view.s)) { fail.push('编号位置不对：' + id); break; }
  }
  const sp = env.document.getElementById('sp');
  // 面板按树分开报点数（各树的点不通用，不能相加），并写明全程不退点
  for (const p of last.trees) if (!sp.innerHTML.includes(p.name + ' ' + p.points + ' 点')) fail.push('面板没写出「' + p.name + '」的点数');
  if (!sp.innerHTML.includes('全程不退点') || !sp.innerHTML.includes('不通用')) fail.push('面板没写明不退点与各树的点不通用');
  // 页面只走「复用」：没有切换按钮，改不了走法（0.5 起异界不能洗点，「自由」在游戏里执行不了）
  if (sp.innerHTML.includes('modechips') || sp.innerHTML.includes('自由')) fail.push('面板还在提供「自由」走法');
  if (plan.modes['复用'].total_respec !== 0) fail.push('「复用」走法里有退点');

}

if (fail.length) { console.error('不一致：\n  ' + fail.join('\n  ')); process.exit(1); }
console.log(`一致：异界节点 ${Object.keys(D.nodes).length}，连线 ${D.edges.length}，阶段 ${D.stages.length}，起点 ${D.roots.length}；`
  + `已点存档 ${archives} 份（恢复顺序与通路算法回放均相同）；分阶段方案（只走复用）${D.plan.modes['复用'].final_points} 点；`
  + `模块 ${T.modules.map(m => m.manifest.name)}`);
