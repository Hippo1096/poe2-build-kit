// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 按现行页面重采基线：把主树页与异界页在各种场景下的真实输出存成基线，供 run_page.js / run_atlas.js 逐项比。
// 1.0 起没有旧工具可对照，基线的作用是「防以后改坏」（口径 2026-12-13 用户定），不是「证明与旧工具一致」。
// 只读 out/ 下的两个页面与一份 BD 设计稿，只写 tests/baseline/。用法：node tests/capture_baseline.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const { run } = require('./step2_actions.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'baseline');
const BD = path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json');   // 测试样例 BD（tests/fixtures/，三档递进 32/51/66 点）
const OLD = path.join(__dirname, 'fixtures', '112609-已点开荒全部.json');          // 旧工具留下的 93 点存档（节点号在 1.0 树上全在）
fs.mkdirSync(OUT, { recursive: true });

function opener(file) {
  const html = fs.readFileSync(path.join(ROOT, 'out', file), 'utf8');
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const page = new Function('window', 'with(window){\n' + blocks.join('\n;\n') + '\n}');
  return (picked, profiles) => {
    const env = makeEnv();
    if (picked) env.window.localStorage.setItem('bdmap_picked_v1', JSON.stringify(picked));
    if (picked && file.startsWith('异界')) env.window.localStorage.setItem('atlasmap_picked_v1', JSON.stringify(picked));
    if (profiles) env.window.localStorage.setItem('bdmap_profiles_v1', JSON.stringify(profiles));
    page(env.window);
    return env;
  };
}
const save = (name, obj) => { fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj)); console.log('写出', name); };
const TN = ['small', 'notable', 'keystone', 'mastery'];

// ================= 主树页 =================
{
  const boot = opener('BD天赋树.html');
  const env = boot(), T = env.window.Trees, D = T.data, S = T.env;
  const profiles = T.toProfiles(JSON.parse(fs.readFileSync(BD, 'utf8')));
  const state = t => { const s = t.env; return { RAW: s['bd-layers'].RAW, SEQS: s['bd-layers'].SEQS, SEQPOS: s['bd-layers'].SEQPOS, LNAMES: s['bd-layers'].LNAMES,
    LCOLOR: s['bd-layers'].LCOLOR, LAYERS: s['bd-layers'].LAYERS, campKey: s['bd-layers'].campKey, BASE: [...s['bd-layers'].BASE].sort(),
    picked: [...s.picked.picked].sort(), pickedOrder: s.picked.pickedOrder.slice(), pickedEdges: [...s.picked.pickedEdgeSet].sort() }; };

  // 探针节点：从职业起点往外走的三步链，全是小点，三条边底图都画。按规则自动挑，不写死节点号。
  const startIds = new Set(Object.values(D.starts));
  const adj = {}; for (const [a, b] of D.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  const drawn = new Set(D.edges.filter(e => e[2]).map(e => [e[0], e[1]].sort().join('|')));
  const chains = [];
  const okNode = id => !startIds.has(id) && D.nodes[id].t === 0;
  for (const st of [...startIds].sort()) for (const a of (adj[st] || []).filter(okNode).sort()) for (const b of (adj[a] || []).filter(x => okNode(x) && x !== st).sort())
    for (const c of (adj[b] || []).filter(x => okNode(x) && x !== a && x !== st && x !== a).sort())
      if (drawn.has([a, b].sort().join('|')) && drawn.has([b, c].sort().join('|'))) chains.push([a, b, c]);
  const dir = new Set(D.edges.filter(e => e[2]).map(e => e[0] + '>' + e[1]));
  const reversed = (s, ids) => [...s.picked.pickedEdgeSet].filter(x => { const [u, v] = x.split('|'); return !dir.has(u + '>' + v); }).length;
  // 链一：点 a、c，再点掉 a，再点 b → 剩 [c, b]，b—c 之间的线亮着
  // 链二：点 a、b、c → 已点通路里有 ≥2 条边与底图连线方向相反（自证「方向相反也要亮」还有效）
  let chain1 = null, chain2 = null;
  for (const ch of chains) {
    if (!chain1) { const e = boot(); for (const id of [ch[0], ch[2], ch[0], ch[1]]) e.fire(e.window.Trees.env.viewer.nodeEls[id].el, 'click', { detail: 1 });
      const s = e.window.Trees.env; if (JSON.stringify(s.picked.pickedOrder) === JSON.stringify([ch[2], ch[1]]) && s.viewer.edgeEls.some(x => x.classList.contains('picked'))) chain1 = ch; }
    if (!chain2) { const e = boot(); for (const id of ch) e.fire(e.window.Trees.env.viewer.nodeEls[id].el, 'click', { detail: 1 });
      const s = e.window.Trees.env; if (reversed(s, ch) >= 2) chain2 = ch; }
    if (chain1 && chain2) break;
  }
  if (!chain1 || !chain2) throw new Error(`挑不出探针链：链一 ${chain1}，链二 ${chain2}（候选链 ${chains.length} 条）`);

  const PK = [...new Set(JSON.parse(fs.readFileSync(OLD, 'utf8')).order)].map(String).filter(id => D.nodes[id]);
  save('bd-已点样本.json', { app: 'bd-treemap', kind: 'picked-nodes', date: '2026-12-13', source: 'fixtures/112609-已点开荒全部.json', order: PK });

  const e0 = boot(); save('bd-空状态.json', { nodes: D.nodes, starts: D.starts, decorations: Object.keys(D.decorations).length, edges: D.edges, builds: D.builds,
    probes: { chain1, chain2, hover: chain1[1], click: [chain1[0], chain1[1], chain1[2]] }, state: state(e0.window.Trees) });

  const e2 = boot(PK); save('bd-带已点.json', { source: 'fixtures/112609-已点开荒全部.json', state: state(e2.window.Trees) });

  // 波次1 全部 ＋ 波次2 里不在波次1 的前 6 个点；同时带着这份 BD 的三个档位启动
  const first = profiles[0].order.map(String), extra = profiles[1].order.map(String).filter(id => !first.includes(id)).slice(0, 6);
  const picks3 = [...first, ...extra];
  const e3 = boot(picks3, profiles);
  save('bd-带已点-加毕业前6点.json', { source: '测试样例 BD「三档递进32-51-66点」波次1 全部 ＋ 波次2 的前 6 点', profiles, extra, state: state(e3.window.Trees) });

  // 搜索、从列表点一条飞过去、点节点、悬停提示
  const e4 = boot();
  { const w = e4.window, doc = e4.document, s4 = w.Trees.env;
    const result = run(e4, { q: doc.getElementById('q'), list: doc.getElementById('list'), cnt: doc.getElementById('cnt'), view: s4.viewer.view,
      nodeEl: id => s4.viewer.nodeEls[id].el, byId: s4.viewer.byId, tipText: s4.detail.tipText, ids: { click: chain1, hover: chain1[1] } });
    delete result.click;
    for (const f of result.fly) { f.frames = f.t.length; delete f.id; delete f.panel; }   // 逐帧数据（t）要留着给比对脚本逐帧比
    save('bd-搜索详情定位.json', result); }

  // 多档同屏：三个档位全打开
  const s3 = e3.window.Trees.env;
  for (const k of Object.keys(s3['bd-layers'].LAYERS)) s3['bd-layers'].visibleLayers.add(k);
  s3['bd-layers'].syncMarks(); s3.viewer.applyView();
  const { halos, rings, badges } = s3.marks.overlayLists();
  const N = v => v === undefined ? undefined : Number(v);   // 与比对脚本的取样口径相同：数值存成数
  save('bd-多BD同屏.json', { layersOn: Object.keys(s3['bd-layers'].LAYERS).filter(k => s3['bd-layers'].visibleLayers.has(k)),
    halos: halos.map(([c, n, slot, cnt, base]) => ({ node: c.dataset.id, x: N(c.attrs.cx), y: N(c.attrs.cy), r: N(c.attrs.r), fill: c.attrs.fill })),
    badges: badges.map(([x, n, slot, cnt, base]) => ({ x: N(x.attrs.x), y: N(x.attrs.y), fs: N(x.attrs['font-size']), num: /^\d+$/.test(String(x.textContent)) ? Number(x.textContent) : x.textContent, fill: x.attrs.fill })),
    rings: rings.map(([r, n, slot, cnt, base]) => ({ x: N(r.attrs.cx), y: N(r.attrs.cy), r: N(r.attrs.r), sw: N(r.attrs['stroke-width']), da: r.attrs['stroke-dasharray'], stroke: r.attrs.stroke })) });
  console.log(`主树页：节点 ${Object.keys(D.nodes).length}，档位 ${profiles.length}，已点样本 ${PK.length} 点，探针链 ${JSON.stringify({ chain1, chain2 })}，候选链 ${chains.length} 条`);
}

// ================= 异界页 =================
{
  const boot = opener('异界天赋树.html');
  const env = boot(), T = env.window.Trees, D = T.data, S = T.env;
  save('atlas-空状态.json', {
    VIEW: [S.viewer.view.s, S.viewer.view.x, S.viewer.view.y],       // 初始视图：现行页面自己的算出来的值
    BAR: env.document.getElementById('bar').children.map(c => c.id),
    nodes: S.viewer.ids.map(id => { const m = D.nodes[id]; return { id, x: m.x, y: m.y, name: m.n, stats: m.s, deg: m.deg, type: TN[m.t] }; }),
    edges: D.edges.map(e => [e[0], e[1]]), ROUTE: D.stages.map((r, i) => ({ stage: r.name, color: r.color, ids: r.ids, missing: D.missing[i] })),
    ROOTS: D.roots, ROOT_NAMES: D.rootNames, TREE: D.edges.map(e => [e[0], e[1]]), HOME: D.home,
  });
  const out = {};
  // 样本＝推荐路线主树的加点次序（前 8 点、全部 15 点）。旧的 1128 两份存档的点在 1.0 异界树上已一个不在，恢复出来是空的，测不出东西
  for (const name of ['路线样本-前8点.json', '路线样本-全部15点.json']) {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
    const e = boot(raw.order), s = e.window.Trees.env;
    out[name] = { source: 'fixtures/' + name, input: raw.order, picked: s.picked.pickedOrder.slice(), edges: [...s.picked.pickedEdgeSet].sort() };
  }
  save('atlas-带已点.json', out);
  console.log(`异界页：节点 ${Object.keys(D.nodes).length}，连线 ${D.edges.length}，阶段 ${D.stages.length}；已点存档 ${Object.keys(out).length} 份（` +
    Object.values(out).map(a => a.input.length + '→' + a.picked.length + ' 点').join('，') + '）');
}
