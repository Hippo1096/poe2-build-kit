// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 按职业切换的节点：同一个位置，不同职业看到的名字与词条不同（1213 用户游戏内截图实证）。
// 判例：决斗者与雇佣兵共用起点，右出口 59915 决斗者看到「攻击伤害提高 10%」、雇佣兵看到「投射物伤害提高 10%」。
// 数据来自客户端「职业天赋替换表」，建库时挂在节点的 variants 上；页面上这类节点显示哪一行，只由加载的 BD 的职业决定。
// 事实出处：Path of Building 的 1.0 树里同一节点带 isSwitchable 与各职业 options，本库与它共有的 221 对全部一致。
// 用法：node tests/test_class_switch.js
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
const { env, S, D } = boot();
check('页面装了职业切换模块', !!S['class-switch']);
if (S['class-switch']) {
  const C = S['class-switch'], V = S.viewer.byId, N = V['59915'];
  const sw = Object.keys(V).filter(id => V[id].v);
  check('带各职业版本的节点有一百多个（1213 客户端数据：建库时 156 个，页面上不含专精图案与升华点）', sw.length > 120 && sw.length <= 156, String(sw.length));
  check('没加载 BD：59915 显示天赋表里的默认一行（投射物伤害）', C.cls === null && N.n === '投射物伤害' && /投射物.*伤害提高 10%/.test(N.s[0]), N.n + ' ' + N.s[0]);
  check('顶栏没有职业下拉（1213 用户定：职业只跟 BD 走）', !env.document.getElementById('classsel') && !S['class-switch'].setClass);
  // 悬停提示
  const tip = () => S.detail.tipText('59915');
  check('BD 没写职业：悬停提示列出各职业的版本', /按职业不同：决斗者 攻击伤害/.test(tip()) && /佣兵 投射物伤害/.test(tip()), tip().replace(/<[^>]+>/g, ' ').slice(0, 200));
  check('BD 没写职业：不按职业切换的节点不出这一行（左出口 护甲和闪避）', !/按职业不同/.test(S.detail.tipText('59779')));
  const bd = (cls, hist) => JSON.stringify(Object.assign({ name: '试', profiles: [{ name: '一档', passives: { variants: [{ name: 'v1', history: hist }] } }] }, cls ? { class: cls } : {}));
  S.archive.loadBdText(bd('Duelist', [59915, 7741, 42500]));
  check('加载带职业（Duelist）的 BD：自动按决斗者显示', C.cls === 'Duelist' && N.n === '攻击伤害' && N.s[0] === '攻击伤害提高 10%', String(C.cls) + ' ' + N.n + ' ' + N.s[0]);
  check('选了决斗者：下游 2455 变成攻击伤害提高 8%', V['2455'].n === '攻击伤害' && V['2455'].s[0] === '攻击伤害提高 8%', V['2455'].n + ' ' + V['2455'].s[0]);
  check('选了决斗者：不按职业切换的节点不变（左出口 护甲和闪避）', V['59779'].n === '护甲和闪避' && V['59779'].s.length === 2, V['59779'].n + ' ' + V['59779'].s.join('|'));
  check('选了决斗者：两个出口的词条没有残留投射物', !/投射物/.test(N.s.join('')));
  check('按决斗者显示：悬停提示正文就是攻击伤害，不再列各职业版本', /攻击伤害提高 10%/.test(tip()) && !/按职业不同/.test(tip()), tip().replace(/<[^>]+>/g, ' ').slice(0, 200));
  // 顺序面板读的也是同一份节点文字：换职业时面板要重画一遍
  let redrawn = 0;
  const draw = S.seqpanel.renderSeq; S.seqpanel.renderSeq = k => { redrawn++; return draw(k); };
  S['bd-layers'].rebuildBD([{ name: '佣兵档', class: 'Mercenary', order: ['4739', '22419', '18407'] }], {});
  check('换成带职业（Mercenary）的 BD：59915 回到投射物伤害提高 10%', C.cls === 'Mercenary' && N.n === '投射物伤害' && /投射物.*伤害提高 10%/.test(N.s[0]), N.n + ' ' + N.s[0]);
  check('换职业：左侧顺序面板重画了一遍', redrawn >= 1, String(redrawn));
  S.seqpanel.renderSeq = draw;
  S.archive.loadBdText(bd(undefined, [59915, 7741, 42500]));
  check('加载不带职业的 BD：回到默认一行（不再沿用上一个 BD 的职业）', C.cls === null && N.n === '投射物伤害', String(C.cls) + ' ' + N.n);
  // 两档、职业不同：正在看哪一档就按哪一档的职业
  S['bd-layers'].rebuildBD([{ name: '决斗者档', class: 'Duelist', order: [59915, 7741] }, { name: '佣兵档', class: 'Mercenary', order: [59915, 7741] }], {});
  check('两档职业不同：先按正在看的第一档（决斗者）', C.cls === 'Duelist');
  S['bd-layers'].setCurLayer('p1');
  check('切到第二档：按第二档的职业（佣兵）', C.cls === 'Mercenary' && N.n === '投射物伤害', String(C.cls));
  S['bd-layers'].setCurLayer('p0');
  check('切回第一档：又是决斗者', C.cls === 'Duelist' && N.n === '攻击伤害');
}
{
  const T = boot(w => w.localStorage.setItem('bdmap_profiles_v1', JSON.stringify([{ profile: '一档', name: '一档', order: ['59915', '7741'], alt: [], class: 'Duelist' }]))).S;
  check('浏览器里记着带职业的 BD：一打开就按决斗者显示', T['class-switch'].cls === 'Duelist' && T.viewer.byId['59915'].n === '攻击伤害', String(T['class-switch'].cls) + ' ' + T.viewer.byId['59915'].n);
  check('旧版浏览器里记着的「上次手动选的职业」不再生效', !T['class-switch'].setClass);
}
{
  const T = boot(w => w.localStorage.setItem('bdmap_class_v1', 'Duelist')).S;
  check('只有旧版记的手动职业、没有 BD：按没选处理', T.viewer.byId['59915'].n === '投射物伤害' && T['class-switch'].cls === null, String(T['class-switch'].cls));
}
if (fails) { console.error(`合计 ${fails} 条不过`); process.exit(1); }
console.log('全部通过');
