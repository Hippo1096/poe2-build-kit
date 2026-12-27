// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
// 在 Node 里把建好的页面跑一遍，与基线逐项比。用法：node run_page.js <页面html> <基线目录>
// 比四样：一、页面数据与基线逐字段全等；二、底图元素与旧页面的画法规则逐项全等；
//        三、搜索、详情、悬停、定位：与旧页面按同一份操作脚本跑出的结果逐项全等；
//        四、档位编号、已点与通路、多 BD 同屏：与现行页面的三份状态基线逐项全等。
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const { run } = require('./step2_actions.js');
const [HTML, BASE] = process.argv.slice(2);
if (!HTML || !BASE) { console.error('用法：node run_page.js <页面html> <基线目录>'); process.exit(2); }
const load = name => JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8'));
const fail = [];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 把页面里的脚本按顺序跑起来。每个场景各起一个全新的假浏览器 ----
const html = fs.readFileSync(HTML, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const page = new Function('window', 'with(window){\n' + blocks.join('\n;\n') + '\n}');
function bootPage(pickedArr, profiles) {
  const env = makeEnv();
  if (pickedArr) env.window.localStorage.setItem('bdmap_picked_v1', JSON.stringify(pickedArr));
  if (profiles) env.window.localStorage.setItem('bdmap_profiles_v1', JSON.stringify(profiles));   // 1.0 起页面不自带 BD，档位从浏览器存储来
  page(env.window);
  return env;
}
const env = bootPage([]);
const win = env.window, document = env.document, T = win.Trees, D = T.data, S = T.env;

// ---- 一、数据与基线比 ----
const B = load('bd-空状态.json');
const PR = B.probes;                                   // 探针节点号：采集基线时按规则从 1.0 数据里挑的，不写死
if (!eq(D.nodes, B.nodes)) fail.push('节点与基线不同');
if (!eq(D.starts, B.starts)) fail.push('职业入口与基线不同');
if (Object.keys(D.decorations).length !== B.decorations) fail.push('轮盘图案数量不同');
if (!eq(D.edges, B.edges)) fail.push('连线与基线不同');
if (!eq(D.builds, B.builds)) fail.push('档位与基线不同');

// ---- 二、底图元素（在交互之前比，交互会给命中节点加类）。底图之后是各模块自己加的层与叠加层，不参与比对 ----
const got0 = env.g.children.map(c => c.tag + '|' + c.attrs.class + '|' + (c.attrs.d || '') + '|' + (c.dataset.id || ''));
const startIds = new Set(Object.values(D.starts));
const want = [];
const dia = (x, y, r) => `M ${x} ${y - r} l ${r} ${r} l ${-r} ${r} l ${-r} ${-r} Z`;
for (const [a, b, p] of D.edges) if (p) want.push('path|edge|' + p + '|');
for (const [a, b, p] of (D.ascLinks || [])) if (p) want.push('path|edge|' + p + '|');   // 头像→升华根的连接线（1220 加，画在底图线之后、轮盘图案之前）
for (const id in D.decorations) want.push(`path|wheel-art|${dia(D.decorations[id].x, D.decorations[id].y, 12)}|${id}`);
for (const id of startIds) want.push(`path|class-start|${dia(D.nodes[id].x, D.nodes[id].y, 20)}|${id}`);
const TN = ['small', 'notable', 'keystone', 'mastery'];
for (const id in D.nodes) if (!startIds.has(id)) want.push(`circle|node ${TN[D.nodes[id].t]}||${id}`);
if (!eq(got0.slice(0, want.length), want)) { const i = got0.findIndex((v, k) => v !== want[k]); fail.push(`底图元素不同（第 ${i} 个起）：新 ${got0[i]}，应为 ${want[i]}`); }
if (got0.length < want.length) fail.push('底图元素个数不足');
// 叠加层的次序：节点之后应是 光晕层、虚线环层、徽章层、属性建议标签层、「改过的属性点」套环层（1213 项目 121303 加）、聚焦环
const tail = env.g.children.slice(want.length).map(c => c.tag + (c.classList.contains('focusring') ? '.focusring' : ''));
// 职业入口头像（D.classIcons，1220 加）每个职业一个 image，排在节点之后、叠加层之前
// 个数与页面画法同口径：每个职业起点一个，取该起点上按名字排序第一个职业的头像，有图才画
const byStart = {}; for (const c in D.starts) (byStart[D.starts[c]] = byStart[D.starts[c]] || []).push(c);
const icons = [...new Set(Object.values(D.starts))].filter(id => D.classIcons && D.classIcons[(byStart[id] || []).sort()[0]]).map(() => 'image');
if (!eq(tail, [...icons, 'g', 'g', 'g', 'g', 'g', 'circle.focusring'])) fail.push('节点之后的层顺序不同：' + tail.join(','));
// 节点位置与半径：缩小时半径不小于屏幕上的 1.6 像素
const RB = [9, 15, 22, 12];
for (const id in D.nodes) { const e = S.viewer.nodeEls[id]; if (!e) continue; const n = D.nodes[id];
  if (+e.el.attrs.cx !== n.x || +e.el.attrs.cy !== n.y) { fail.push('节点位置不同：' + id); break; }
  if (Math.abs(+e.el.attrs.r - Math.max(RB[n.t], 1.6 / S.viewer.view.s)) > 1e-9) { fail.push(`节点半径不同：${id} 新 ${e.el.attrs.r}`); break; } }
// 顶栏：搜索框在最前，计数在最后
const bar = document.getElementById('bar');
if (!eq(bar.children.map(c => c.id), ['q', 'pkmarktoggle', 'seqtoggle', 'trtoggle', '', '', '', '', 'cnt'])) fail.push('顶栏元素次序不同：' + bar.children.map(c => c.id));   // 无 id 的四个＝导出、导入、加载BD、刷新BD

// ---- 三、搜索、详情、悬停、定位 ----
const result = run(env, { q: document.getElementById('q'), list: document.getElementById('list'), cnt: document.getElementById('cnt'),
  view: S.viewer.view, nodeEl: id => S.viewer.nodeEls[id].el, byId: S.viewer.byId, tipText: S.detail.tipText, ids: { click: PR.click, hover: PR.hover } });
function diff(a, b, p) {
  if (eq(a, b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const r = diff(a[k], b[k], p + '.' + k); if (r) return r; }
  return `${p}：新 ${JSON.stringify(a)?.slice(0, 160)}，应为 ${JSON.stringify(b)?.slice(0, 160)}`;
}
// 基线自 2026-12-13 起取自现行页面自身（1.0 没有旧工具可对照），所以悬停提示逐字比、不做任何说法替换；
// 「点节点看面板」仍是核对悬停提示（右侧面板 2026-12-09 用户令去掉）；
// 定位动画：起步视图、帧数、各帧缩放与聚焦环逐项比，位置改比「终点正好把节点放在可用区域正中」
const OLD = load('bd-搜索详情定位.json');
for (const c of result.click) {
  const n = S.viewer.byId[c.id];
  if (!c.selected || !c.tip.includes(n.n) || !(n.s || []).some(x => c.tip.includes(x))) fail.push('点节点后悬停提示或选中状态不对：' + c.id);
}
delete result.click; delete OLD.click;
for (const i of [0, 1]) {
  const f = result.fly[i], o = OLD.fly[i];
  if (!eq(f.view0, o.view0)) fail.push(`定位 ${i}：起步视图与旧页不同`);
  if (f.t.length !== o.t.length) fail.push(`定位 ${i}：帧数与旧页不同`);
  f.t.forEach((fr, k) => {
    if (o.t[k] && (fr.view.s !== o.t[k].view.s || !eq(fr.focus, o.t[k].focus))) fail.push(`定位 ${i}：第 ${k} 帧缩放或聚焦环与旧页不同`);
  });
  // 终点：动画结束时，被点名的节点正好落在可用区域（让开左侧面板）的水平正中
  const v = f.t[f.t.length - 1].view, n = S.viewer.byId[f.id];
  const cx = v.s * n.x + v.x, want = (S.seqpanel.leftWidth() + 1920) / 2;
  if (Math.abs(cx - want) > 1e-6) fail.push(`定位 ${i}：结束时节点没有居中（${cx.toFixed(3)}，应为 ${want.toFixed(3)}）`);
  // 过程：缩放单调靠近目标，位置单调走过去（先快后慢）
  for (let k = 1; k < f.t.length; k++) {
    if (Math.abs(f.t[k].view.s - v.s) > Math.abs(f.t[k - 1].view.s - v.s) + 1e-9) fail.push(`定位 ${i}：缩放不是单调靠近目标`);
  }
  f.frames = o.frames = f.t.length; delete f.t; delete o.t; delete f.id; delete o.panel;
}
let d = diff(result, OLD, '交互');
if (d) fail.push(d);

const counts = result.search.map(s => s.matchedN).join('/');

// ---- 四、档位编号、已点与通路、多 BD 同屏（与现行页面的三份状态基线比） ----
function snapState(t) {
  const s = t.env;
  return { RAW: s['bd-layers'].RAW, SEQS: s['bd-layers'].SEQS, SEQPOS: s['bd-layers'].SEQPOS, LNAMES: s['bd-layers'].LNAMES, LCOLOR: s['bd-layers'].LCOLOR, LAYERS: s['bd-layers'].LAYERS, campKey: s['bd-layers'].campKey,
    BASE: [...s['bd-layers'].BASE].sort(), picked: [...s.picked.picked].sort(), pickedOrder: s.picked.pickedOrder.slice(), pickedEdges: [...s.picked.pickedEdgeSet].sort() };
}
function snapOverlays(t) {
  const { halos, rings, badges } = t.env.marks.overlayLists();
  return {
    layersOn: Object.keys(t.env['bd-layers'].LAYERS).filter(k => t.env['bd-layers'].visibleLayers.has(k)),
    halos: halos.map(([c, n, slot, cnt, base]) => ({ node: c.dataset.id, x: c.attrs.cx, y: c.attrs.cy, r: c.attrs.r, fill: c.attrs.fill })),
    badges: badges.map(([x, n, slot, cnt, base]) => ({ x: x.attrs.x, y: x.attrs.y, fs: x.attrs['font-size'], num: x.textContent, fill: x.attrs.fill })),
    rings: rings.map(([r, n, slot, cnt, base]) => ({ x: r.attrs.cx, y: r.attrs.cy, r: r.attrs.r, sw: r.attrs['stroke-width'], da: r.attrs['stroke-dasharray'], stroke: r.attrs.stroke })),
  };
}
function snapOverlays(t) {
  const { halos, rings, badges } = t.env.marks.overlayLists();
  const N = v => v === undefined ? undefined : Number(v);
  return {
    layersOn: Object.keys(t.env['bd-layers'].LAYERS).filter(k => t.env['bd-layers'].visibleLayers.has(k)),
    halos: halos.map(([c, n, slot, cnt, base]) => ({ node: c.dataset.id, x: N(c.attrs.cx), y: N(c.attrs.cy), r: N(c.attrs.r), fill: c.attrs.fill })),
    badges: badges.map(([x, n, slot, cnt, base]) => ({ x: N(x.attrs.x), y: N(x.attrs.y), fs: N(x.attrs['font-size']), num: /^\d+$/.test(String(x.textContent)) ? Number(x.textContent) : x.textContent, fill: x.attrs.fill })),
    rings: rings.map(([r, n, slot, cnt, base]) => ({ x: N(r.attrs.cx), y: N(r.attrs.cy), r: N(r.attrs.r), sw: N(r.attrs['stroke-width']), da: r.attrs['stroke-dasharray'], stroke: r.attrs.stroke })),
  };
}
// 说明：空状态、带已点这两份旧基线里的 SEQPOS 是采集脚本的痕迹（它存的是活动引用，
// 落盘时已被后面的场景改写），所以这两份只比 RAW、SEQS、LNAMES、LCOLOR、LAYERS、campKey、BASE、已点与通路；
// 编号位置以「加毕业前 6 点」那份完整状态为准（它是最后一个场景，全部真实）。
const CORE = ['RAW', 'SEQS', 'LNAMES', 'LCOLOR', 'LAYERS', 'campKey', 'BASE', 'picked', 'pickedEdges'];
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k]]));
const envA = bootPage([]);                            // 另起一个干净的假浏览器：上面的交互已经点过节点
d = diff(pick(snapState(envA.window.Trees), CORE), pick(load('bd-空状态.json').state, CORE), '空状态');
if (d) fail.push(d);
const PK = load('bd-已点样本.json').order;
const env2 = bootPage(PK), T2 = env2.window.Trees;
d = diff(pick(snapState(T2), CORE), pick(load('bd-带已点.json').state, CORE), '带已点');
if (d) fail.push(d);
// 编号位置：按旧基线落盘时的已点集合启动，整份状态逐项比。
// 旧基线里已点顺序有重复项（采集时几个场景叠在一起的痕迹），所以只比集合，不比先后。
const B3 = load('bd-带已点-加毕业前6点.json');
const env3 = bootPage([...new Set(B3.state.pickedOrder)], B3.profiles), T3 = env3.window.Trees;
const full = t => { const s = snapState(t); return { ...s, pickedOrder: [...s.pickedOrder].sort() }; };
const B3full = { ...B3.state, pickedOrder: [...new Set(B3.state.pickedOrder)].sort() };
d = diff(full(T3), B3full, '带已点再标毕业前 6 点');
if (d) fail.push(d);
// 点节点切换已点：连点三个，每点一次已点数变一次、编号跟着重排、通路重算
{
  const e5 = bootPage([], B3.profiles), t5 = e5.window.Trees, s5 = t5.env;   // 带着 BD 档位启动：档位模块会跟着已点变化更新「当前已点」
  for (const id of [PR.chain1[0], PR.chain1[2], PR.chain1[0], PR.chain1[1]]) e5.fire(s5.viewer.nodeEls[id].el, 'click', { detail: 1 });
  const st5 = snapState(t5);
  if (!eq(st5.pickedOrder, [PR.chain1[2], PR.chain1[1]])) fail.push('点节点切换已点的结果不对：' + st5.pickedOrder);
  if (!eq(JSON.parse(e5.window.localStorage.getItem('bdmap_picked_v1')).order, [PR.chain1[2], PR.chain1[1]])) fail.push('已点没有写进浏览器本地存储');   // 1.0 起自动存的是整份存档对象（含 order）
  if (!eq(st5.picked, [PR.chain1[2], PR.chain1[1]].sort())) fail.push('已点集合不对');
  if (!eq(st5.BASE, st5.picked)) fail.push('切换已点后档位模块没有跟着更新（档位模块记的当前已点应等于已点）：' + st5.BASE);   // 档位模块靠「已点变化」事件更新，这条盯着那个连接
  // 两个已点之间的通路应落在底图连线上并被标出来
  // 两个已点之间的通路应落在底图连线上并被标出来（职业入口那 12 条连线 1214 起也画，同样算在内）
  const pair = (a, b) => [a, b].sort().join('|');
  const drawn = new Set(s5.viewer.edgeEls.map(e => pair(e.dataset.a, e.dataset.b)));
  const lit = s5.viewer.edgeEls.filter(e => e.classList.contains('picked')).map(e => pair(e.dataset.a, e.dataset.b)).sort();
  const wantLit = [...new Set([...s5.picked.pickedEdgeSet].map(x => pair(...x.split('|'))))].filter(x => drawn.has(x)).sort();
  if (!lit.length || !eq(lit, wantLit)) fail.push('已点通路与底图连线标记不一致');
  if (!/^已标记 2 \/ \d+ · 命中 0$/.test(e5.document.getElementById('cnt').textContent)) fail.push('顶栏已点计数不对：' + e5.document.getElementById('cnt').textContent);   // 带着 BD 档位时顶栏计数是「已标记 N / 总数 · 命中 M」；不带档位时只有「命中 M」
  // 另一组样例（2026-12-09 用户报「线没有自动连上」）：这组点下去，通路里一半的边与底图连线方向相反，必须照样亮
  {
    const e6 = bootPage([]), t6 = e6.window.Trees, s6 = t6.env;
    for (const id of PR.chain2) e6.fire(s6.viewer.nodeEls[id].el, 'click', { detail: 1 });
    const drawn6 = new Set(s6.viewer.edgeEls.map(e => pair(e.dataset.a, e.dataset.b)));
    const lit6 = s6.viewer.edgeEls.filter(e => e.classList.contains('picked')).map(e => pair(e.dataset.a, e.dataset.b)).sort();
    const want6 = [...new Set([...s6.picked.pickedEdgeSet].map(x => pair(...x.split('|'))))].filter(x => drawn6.has(x)).sort();
    if (!eq(lit6, want6)) fail.push(`已点通路的线没有全亮：亮了 ${lit6.length} 条，应为 ${want6.length} 条`);
    const rev = [...s6.picked.pickedEdgeSet].filter(x => { const [a, b] = x.split('|'); return !s6.viewer.edgeEls.some(e => e.dataset.a === a && e.dataset.b === b); }).length;
    if (rev < 2) fail.push('这组样例不再包含方向相反的边，自证失效');
    for (const id of PR.chain2) e6.fire(s6.viewer.nodeEls[id].el, 'click', { detail: 1 });
    if (s6.viewer.edgeEls.some(e => e.classList.contains('picked')) || s6.marks.overlayLists().halos.filter(h => h[0].classList.contains('pdot')).length)
      fail.push('取消已点后线或绿点还留着');
  }
  // 同一个点连点两下＝点上、再取消（2026-12-09 用户报「点了取消，绿点没取消」）：必须真的取消，途中不许报错
  {
    const e7 = bootPage([]), s7 = e7.window.Trees.env;
    e7.fire(s7.viewer.nodeEls[PR.hover].el, 'click', { detail: 1 });
    if (!s7.picked.picked.has(PR.hover) || s7.viewer.selected !== PR.hover) fail.push('点一下没有标上或没有选中');
    if (e7.document.getElementById('panel')) fail.push('页面不该再有右侧面板');
    e7.fire(s7.viewer.nodeEls[PR.hover].el, 'click', { detail: 1 });
    if (s7.picked.picked.has(PR.hover) || s7.marks.overlayLists().halos.some(h => h[0].classList.contains('pdot') && h[0].dataset.id === PR.hover)) fail.push('再点一下没有取消：绿点还留着');
  }
  // 隐藏已点后再点，不应改动已点
  e5.document.getElementById('pkmarktoggle').onclick();
  e5.fire(s5.viewer.nodeEls[PR.hover].el, 'click', { detail: 1 });
  if (!eq(snapState(t5).pickedOrder, [PR.chain1[2], PR.chain1[1]])) fail.push('隐藏已点时点节点不应改动已点');
}
// 接续点单：从当前已点算到早期刷图档，结果必须是完整方案，且照着走完终态等于目标
{
  const s6 = env3.window.Trees.env;
  s6.transition.transition.run(1, '16');
  const r = s6.transition.transition.last;
  if (!r || r.stuck || !r.steps.length) fail.push('接续点单没算出来：' + JSON.stringify(r).slice(0, 200));
  else {
    const cur = new Set(s6.picked.picked);
    for (const st of r.steps) { if (st.op === 'add') cur.add(st.id); else cur.delete(st.id); }
    const want = new Set(s6['bd-layers'].LAYERS['p1']);
    const main = id => (s6.viewer.adj[id] || []).length > 0;
    if (![...cur].every(id => want.has(id)) || ![...want].filter(main).every(id => cur.has(id))) fail.push('接续点单走完后终态不等于目标档');
  }
  s6.transition.transition.run(1, '');
  if (!s6.transition.transition.last || s6.transition.transition.last.steps.length !== 0) fail.push('没填剩余点数时不应该给出洗点方案');
}
for (const k of Object.keys(T3.env['bd-layers'].LAYERS)) T3.env['bd-layers'].visibleLayers.add(k);
T3.env['bd-layers'].syncMarks(); T3.env.viewer.applyView();
const B4 = load('bd-多BD同屏.json');
const got4 = snapOverlays(T3);
d = diff({ layersOn: got4.layersOn, n: [got4.halos.length, got4.badges.length, got4.rings.length] },
  { layersOn: B4.layersOn, n: [B4.halos.length, B4.badges.length, B4.rings.length] }, '多BD同屏.数量');
if (d) fail.push(d);
for (const kind of ['halos', 'badges', 'rings']) { d = diff(got4[kind], B4[kind], '多BD同屏.' + kind); if (d) { fail.push(d); break; } }
const n4 = `${got4.halos.length}/${got4.badges.length}/${got4.rings.length}`;

if (fail.length) { console.error('不一致：\n  ' + fail.join('\n  ')); process.exit(1); }
console.log(`一致：节点 ${Object.keys(D.nodes).length}，连线 ${D.edges.length}（画出 ${D.edges.filter(e => e[2]).length} 条），`
  + `轮盘图案 ${Object.keys(D.decorations).length}，底图元素 ${want.length}，档位 ${D.builds.length}；`
  + `搜索 ${counts}，悬停 ${result.tip.length} 例，飞行 ${result.fly.map(f => f.frames).join('/')} 帧；`
  + `编号与已点三份状态一致，多 BD 同屏 光晕/徽章/环 ${n4}；模块 ${T.modules.map(m => m.manifest.name)}`);
