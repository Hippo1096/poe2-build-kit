// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 升华节点装进主树页、随 BD 的升华职业自动切换（项目 121302 T-01 先立测试，用户 12-12 令「先立测试再动手」）。
// 验收契约（本项目 AGENT_TASKS T-01/T-02/T-03 的完成判据，测试只认行为不认实现）：
//   1. 页面数据装进升华节点：主树页 byId 里有各升华的点，节点带 asc 字段＝升华英文名；
//      骑士（Knight）16 点、武器大师（Master at Arms）37 点（1213 数据真源实测）。
//   2. 默认（没加载带升华的 BD）：全部升华节点隐藏（复用孤点同一个隐藏类），搜索不到、不进计数。
//   3. 加载带升华的 BD（档位带 ascendancy 字段＝英文名，与 class 字段同写法）：
//      只显示该升华的节点，其他升华照旧隐藏；该升华的点进搜索范围、悬停有词条。
//   4. 换档：两档升华不同时，正在看哪一档就显示哪一档的升华（与职业切换 followBd 同一套路）。
// 若实现另立隐藏类名，只改本文件 hidden() 一处 helper，测试意图不变。
// 用法：node tests/test_ascendancy.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
function boot(pre) {
  const env = makeEnv(), w = env.window;
  if (pre) pre(w);
  new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w);
  return { env, S: w.Trees.env, D: w.Trees.data };
}
const KNIGHT = 'Knight', MAA = 'Master at Arms';
const asc = (S, name) => Object.keys(S.viewer.byId).filter(id => S.viewer.byId[id].asc === name);
const hidden = (S, id) => S.viewer.nodeEls[id] && S.viewer.nodeEls[id].el.classList.contains('iso');
const allHidden = (S, ids) => ids.every(id => hidden(S, id));
const inSearch = (S, ids) => ids.every(id => S.viewer.ids.includes(String(id)));

const { env, S, D } = boot();
// ---- 契约 1：升华节点装进页面 ----
const KN = asc(S, KNIGHT), MA = asc(S, MAA);
check('页面数据装进了骑士的升华节点（数据真源 16 点）', KN.length === 16, String(KN.length));
check('页面数据装进了武器大师的升华节点（数据真源 37 点）', MA.length === 37, String(MA.length));
const allAsc = Object.keys(S.viewer.byId).filter(id => S.viewer.byId[id].asc);
check('升华节点都带 asc 字段，总数与真源一致（排除客户端标了未使用的职业：1213 实测 508 点）',
  allAsc.length === 508 && Object.keys(S.viewer.byId).every(id => !S.viewer.byId[id].asc || typeof S.viewer.byId[id].asc === 'string'), '共 ' + allAsc.length);
check('骑士升华起点在页面上（39383 骑士）', KN.includes('39383'));
check('骑士核心点带词条（正义堡垒 60095：格挡）', !!(S.viewer.byId['60095'] && /格挡/.test((S.viewer.byId['60095'].s || []).join(''))), '60095 ' + (S.viewer.byId['60095'] ? JSON.stringify(S.viewer.byId['60095'].s) : '不在页面数据里'));

// ---- 契约 2：默认全部隐藏、搜索不到 ----
check('默认：升华节点全部隐藏', allHidden(S, allAsc));
check('默认：升华节点不进搜索范围', !inSearch(S, allAsc));
check('默认：主树自己的点数没变（4500 上下）', Object.keys(S.viewer.byId).length > 4400, String(Object.keys(S.viewer.byId).length));

// ---- 契约 3：加载带升华的 BD，只显示该升华 ----
const bd = (ascName, hist) => JSON.stringify(Object.assign(
  { name: '试', profiles: [{ name: '一档', passives: { variants: [{ name: 'v1', history: hist }] } }] },
  ascName ? { ascendancy: ascName } : {}));
S.archive.loadBdText(bd(KNIGHT, ['59915', '7741']));
check('加载带升华（Knight）的 BD：骑士的升华节点全部显示', KN.every(id => !hidden(S, id)));
check('加载带升华（Knight）的 BD：其他升华照旧隐藏', allHidden(S, allAsc.filter(id => !KN.includes(id))));
// 1220 升华根（39383）是通路锚点不是天赋点：不进搜索、不可点、不占点数，其余 15 个真点照旧进搜索
check('加载带升华（Knight）的 BD：骑士的真点进搜索范围、根不进',
      inSearch(S, KN.filter(id => id !== '39383')) && !inSearch(S, ['39383']),
      KN.filter(id => !inSearch(S, [id])));
check('加载带升华（Knight）的 BD：悬停提示有词条', S.viewer.byId['60095'] && /格挡/.test(S.detail.tipText('60095')), '60095 悬停提示');
S.archive.loadBdText(bd(undefined, ['59915', '7741']));
check('加载不带升华的 BD：全部回到隐藏（不沿用上一个 BD 的升华）', allHidden(S, allAsc));

// ---- 契约 4：换档跟着换 ----
S['bd-layers'].rebuildBD([
  { name: '骑士档', ascendancy: KNIGHT, order: ['59915', '7741'] },
  { name: '武器大师档', ascendancy: MAA, order: ['59915', '7741'] },
], {});
check('两档升华不同：先按正在看的第一档（骑士）', KN.every(id => !hidden(S, id)) && allHidden(S, MA));
S['bd-layers'].setCurLayer('p1');
check('切到第二档：显示武器大师的升华（37 点）', MA.every(id => !hidden(S, id)) && allHidden(S, KN));
S['bd-layers'].setCurLayer('p0');
check('切回第一档：又是骑士', KN.every(id => !hidden(S, id)) && allHidden(S, MA));

// ---- 契约 4 附：升华节点的按职业切换（ascendancypassiveskilloverrides 表）----
// 契约：真源里被替换表覆盖的升华节点，页面上按 BD 的升华显示替换后的那一行；
// 未覆盖、未加载升华时显示天赋表默认一行。具体判例在真源入 store 后补实锚（T-03 一并收）。

// ===================== 升华作为单独的一段（T-04）：有自己的点击序、编号、通路；花升华点，不占主树点 =====================
{
  const { spawnSync } = require('child_process'), os = require('os');
  const store = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'poe2-translators', 'store', 'tree', 'passive.json'), 'utf8'));
  // 从骑士升华的起点走到「正义堡垒」的最短路：样例当场从数据真源取，换版本后照样能跑
  const K = Object.keys(store.nodes).filter(k => store.nodes[k].ascendancyName === KNIGHT), KS = new Set(K);
  const kAdj = {};
  for (const e of store.edges) {
    const a = String(e.from), b = String(e.to);
    if (KS.has(a) && KS.has(b)) { (kAdj[a] = kAdj[a] || []).push(b); (kAdj[b] = kAdj[b] || []).push(a); }
  }
  const kStart = K.find(k => store.nodes[k].isAscendancyStart);
  const prev = { [kStart]: null }, q = [kStart];
  for (let x; (x = q.shift()) !== undefined;) for (const y of kAdj[x] || []) if (!(y in prev)) { prev[y] = x; q.push(y); }
  const GOAL = '60095', way = [];                                   // 60095 正义堡垒（骑士的核心点）
  check('取样：从骑士起点走得到正义堡垒', GOAL in prev && GOAL !== kStart, kStart + ' → ' + (GOAL in prev));
  for (let x = GOAL; x !== kStart; x = prev[x]) way.unshift(x);      // 不含起点
  // 到目标可能有好几条同样短的路：只认「长度相同、终点是目标、从起点每步相连」，不写死走哪一条
  const sameWay = arr => { const a = arr.map(String); let at = kStart;
    if (a.length !== way.length || a[a.length - 1] !== GOAL) return false;
    for (const id of a) { if (!(kAdj[at] || []).includes(id)) return false; at = id; } return true; };
  const MAIN = ['59915', '7741'];

  // ---- 桥接脚本：设计稿只写升华段，route 算出通路，--write 写回，导出的 BD 带升华职业与升华点 ----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-asc-')), design = path.join(dir, '设计稿.json'), bdFile = path.join(dir, 'bd.json');
  fs.writeFileSync(design, JSON.stringify({ name: '升华样例', class: 'Duelist', profiles: [{ name: '一档', passives: { variants: [{ history: MAIN.map(Number) }] } }],
    ascendancy: { name: '骑士', goals: ['正义堡垒'] } }), 'utf8');          // 升华名写中文、目标写名字：都要认
  const run = args => spawnSync('node', ['bd_design.js', ...args], { cwd: ROOT, encoding: 'utf8' });
  const preview = run(['route', design]);
  check('route 预览：算出升华通路，不改设计稿', preview.status === 0 && /升华「骑士」/.test(preview.stdout) && /正义堡垒/.test(preview.stdout) && !JSON.parse(fs.readFileSync(design, 'utf8')).ascendancy.history, preview.stderr.slice(0, 200));
  check('route 预览：报告点数（不写单价：核心、小点都按 1 点）', new RegExp('共 ' + way.length + ' 个节点＝' + way.length + ' 点（核心 1 点、小点 1 点').test(preview.stdout), preview.stdout.slice(-400).replace(/\s+/g, ' ').slice(-200));
  const written = run(['route', design, '--write', '--out', bdFile]);
  const saved = JSON.parse(fs.readFileSync(design, 'utf8'));
  check('route --write：升华顺序写回设计稿的 ascendancy.history', written.status === 0 && sameWay(saved.ascendancy.history), JSON.stringify(saved.ascendancy.history));
  check('route --write：写回后校验没报问题并导出', written.status === 0 && !/✗/.test(written.stdout) && fs.existsSync(bdFile), written.stdout.slice(-300).replace(/\s+/g, ' '));
  const exported = JSON.parse(fs.readFileSync(bdFile, 'utf8'));
  check('导出的 BD：顶层带升华职业（英文名），升华点接在主树点后面', exported.ascendancy === KNIGHT && sameWay(exported.profiles[0].passives.variants[0].history.slice(MAIN.length)) && JSON.stringify(exported.profiles[0].passives.variants[0].history.slice(0, MAIN.length)) === JSON.stringify(MAIN.map(Number)), JSON.stringify(exported.ascendancy));
  const tight = path.join(dir, '紧.json');
  fs.writeFileSync(tight, JSON.stringify({ name: '超预算', class: 'Duelist', profiles: [], ascendancy: { name: 'Knight', goals: ['正义堡垒'], budget: 1 } }), 'utf8');
  const tb = run(['route', tight]);
  check('超过升华点预算：报错、退出码 1、不写回', tb.status === 1 && /超过预算 1 点/.test(tb.stdout + tb.stderr), (tb.stdout + tb.stderr).slice(-200).replace(/\s+/g, ' '));
  check('上一步没把这份设计稿改坏（写回前后一致）', sameWay(JSON.parse(fs.readFileSync(design, 'utf8')).ascendancy.history));
  const found = run(['find', '格挡', '--asc', '武器大师']);
  check('find --asc 只搜那个升华（武器大师里搜「格挡」只出它的点）', found.status === 0 && /升华「武器大师」/.test(found.stdout) && !/正义堡垒/.test(found.stdout), found.stdout.slice(0, 200).replace(/\s+/g, ' '));

  // ---- 页面：加载这份 BD ----
  const T0 = boot(), T = T0.S, env0 = T0.env;
  T.archive.loadBdText(fs.readFileSync(bdFile, 'utf8'));
  const L = T['bd-layers'];
  check('页面：升华点不进主树点集（主树还是那 2 个点）', L.LAYERS.p0.length === MAIN.length && L.SEQS.p0.length === MAIN.length, JSON.stringify(L.LAYERS.p0));
  check('页面：升华有自己的点击序，与算出的通路一致', sameWay(L.ASCSEQ.p0), JSON.stringify(L.ASCSEQ.p0));
  check('页面：升华从 1 另编一套号，主树编号不受影响', L.ASCPOS.p0[way[0]] === 1 && L.ASCPOS.p0[way[way.length - 1]] === way.length && L.SEQPOS.p0[MAIN[0]] === 1, JSON.stringify(L.ASCPOS.p0));
  const lit = T.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).map(e => [e.dataset.a, e.dataset.b]);
  const ascLit = lit.filter(([a, b]) => KS.has(a) && KS.has(b));
  check('页面：升华那一片亮着通路线，条数＝路上每个点各一条', ascLit.length === way.length && way.every(id => ascLit.some(([a, b]) => a === id || b === id)), `${ascLit.length} / ${way.length}`);
  check('页面：升华通路从该升华的起点连出来', ascLit.some(([a, b]) => a === kStart || b === kStart), kStart);
  const badges = T.marks.overlayLists().badges.map(b => b[0] && b[0].dataset ? b[0].dataset.id : (b.dataset && b.dataset.id));
  check('页面：升华点带编号徽章', way.every(id => badges.includes(id)), JSON.stringify(badges.filter(id => KS.has(String(id)))));
  const panel = env0.document.getElementById('sp').innerHTML;
  check('左侧面板：升华单列一节，写着点数与「另算」', /升华·骑士（2 点，另算）/.test(panel) && /升1/.test(panel) && /升2/.test(panel), panel.replace(/<[^>]+>/g, ' ').slice(-200));
  check('左侧面板：主树那一段还在', /还要点的顺序/.test(panel) && panel.includes('攻击伤害'), '');
  // 顶栏芯片的文案（主树点数后标「＋升华N」）在模拟环境里读不到，放到真浏览器测试 boot_real.js 里认
}
if (fails) { console.error(`合计 ${fails} 条不过`); process.exit(1); }
console.log('全部通过');
