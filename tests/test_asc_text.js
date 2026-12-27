// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 升华节点的效果文字与按升华职业切换（项目 121306「流放2升华节点三件」，先红后绿）。
// 验收契约（只认行为不认实现）：
//   1. 「授予技能」型核心点带效果文字：天赋表词条列是空的，效果是「获得技能：某技能」。
//      例：奇塔弗匠师 锻炉热浪 22541 →「获得技能：击中时火焰法术」（与 GGG 官方导出树英文逐个对过）。
//   2. 「从中选一」型核心点带选项：例 骑士 战旗领主 36189 五选一（马拉克斯／卡鲁／瓦尔／艾兹麦／卡尔古）；第五项「瓦尔战旗领主」1214 补齐。
//      选项自己的文字也带上（获得技能：…）。与 Path of Building 社区版 1.0 树的选项逐个对过（488 个节点逐项一致；
//      防御流派 57008 的选项行与母节点不同名，补不上）。1214 同时补了同类的 战争之课 635、成长岁月 30726、清明梦 52395 与异界树 6 个节点（文件末尾验）。
//   3. 补不上的核心点（数据里既没词条、没授予技能、也没有选项行）在悬停提示里标「效果文字待补」；
//      例 女巫猎人 武器大师 8272、武器大师 防御流派 57008。有文字的点不出这一行。
//   4. 按升华职业切换：客户端「升华天赋替换表」13 行——BD 写「深渊巫妖」时，巫妖一组的 13 个节点换成深渊巫妖那一行
//      （例 23352 灵魂破裂 → 撕裂血肉），且显示的是巫妖那一组；BD 写巫妖或不写时是原来那一行；
//      BD 没写深渊巫妖时悬停提示末尾列出深渊巫妖的版本。
// 用法：node tests/test_asc_text.js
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
const plain = s => String(s).replace(/<[^>]+>/g, ' ');
const { S, D } = boot();
const V = S.viewer.byId, tip = id => plain(S.detail.tipText(id));
const bd = (ascName, hist) => JSON.stringify(Object.assign(
  { name: '试', profiles: [{ name: '一档', passives: { variants: [{ name: 'v1', history: hist }] } }] },
  ascName ? { ascendancy: ascName } : {}));
const hidden = id => S.viewer.nodeEls[id] && S.viewer.nodeEls[id].el.classList.contains('iso');

// ---- 契约 1：授予技能 ----
const granted = Object.keys(V).filter(id => V[id].asc && (V[id].s || []).some(s => /^获得技能：/.test(s)));
check('「获得技能」型升华点带上了效果文字（真源实测 65 个：50 个原本没字的＋15 个原本有字又带授予技能的）', granted.length === 65, String(granted.length));
check('锻炉热浪 22541：获得技能：击中时火焰法术', V['22541'] && V['22541'].s.some(s => s === '获得技能：击中时火焰法术'), JSON.stringify(V['22541'] && V['22541'].s));
check('尊崇导师 52006：带「获得技能」', V['52006'] && (V['52006'].s || []).some(s => /^获得技能：/.test(s)), JSON.stringify(V['52006'] && V['52006'].n));
check('授予技能只加在升华点上，主树节点没有因此多出一行', Object.keys(V).filter(id => !V[id].asc && (V[id].s || []).some(s => /^获得技能：/.test(s))).length === 0);
check('骑士 正义堡垒 60095 的原有词条还在（格挡）', /格挡/.test((V['60095'].s || []).join('')));

// ---- 契约 2：从中选一 ----
const BL = V['36189'];
// 1214：第五项「瓦尔战旗领主」已补（内部 Id …6c_ 带结尾下划线，建库的选项规则 1214 放宽），与 Path of Building 一致
check('战旗领主 36189：带选项，五选一（马拉克斯／卡鲁／瓦尔／艾兹麦／卡尔古）', BL && (BL.choices || []).length === 5, BL && JSON.stringify((BL.choices || []).map(o => o.n)));
check('战旗领主：第五项 瓦尔战旗领主 带自己的文字', !!BL && (BL.choices || []).some(o => o.n === '瓦尔战旗领主' && /^获得技能：/.test(o.s[0])), BL && JSON.stringify((BL.choices || []).find(o => o.n === '瓦尔战旗领主')));
check('战争之课 635：带选项三项（红刃／静风／布琳洛特），带文字', (V['635'].choices || []).map(o => o.n).join('/') === '红刃/静风/布琳洛特' && V['635'].choices.every(o => (o.s || []).length), JSON.stringify(V['635'].choices));
check('成长岁月 30726：带选项三项（乌旗守卫训练／角斗士／陋巷机谋）', (V['30726'].choices || []).length === 3 && (V['30726'].choices || []).every(o => (o.s || []).length), JSON.stringify(V['30726'].choices));
check('清明梦 52395：带选项三项，含「力量的选择」', (V['52395'].choices || []).length === 3 && (V['52395'].choices || []).some(o => o.n === '力量的选择'), JSON.stringify(V['52395'].choices));
check('战斗传统 34566：仍是图上的三项，没有被防御流派的选项混进来', (V['34566'].choices || []).length === 3 && !(V['34566'].choices || []).some(o => o.n === '克制'), JSON.stringify(V['34566'].choices));
check('战旗领主：选项带自己的文字（获得技能：卡鲁战旗）', !!BL && (BL.choices || []).some(o => o.n === '卡鲁战旗领主' && /^获得技能：/.test(o.s[0])), BL && JSON.stringify((BL.choices || []).find(o => o.n === '卡鲁战旗领主')));
check('战旗领主：悬停提示列出选项', /选项（点后 N 选 1）/.test(tip('36189')) && /马拉克斯战旗领主/.test(tip('36189')), tip('36189').slice(0, 160));
for (const [id, name] of [['60287', '植入宝石'], ['18158', '炼狱之契'], ['57141', '酿造灵药'], ['16433', '寻路者'], ['42416', '投射物近距离专精'], ['3781', '混沌丝缕']]) {
  check(`${name} ${id}：带选项（至少两项）且每项有文字`, !!V[id] && (V[id].choices || []).length >= 2 && V[id].choices.every(o => (o.s || []).length >= 1),
    V[id] ? JSON.stringify((V[id].choices || []).map(o => [o.n, o.s.length])) : '不在页面');
}

// ---- 契约 3：效果文字待补 ----
check('武器大师 8272（女巫猎人）：没有词条也没有选项', !!V['8272'] && !(V['8272'].s || []).length && !(V['8272'].choices || []).length, JSON.stringify(V['8272'] && [V['8272'].n, V['8272'].s]));
check('武器大师 8272：悬停提示标「效果文字待补」', /效果文字待补/.test(tip('8272')), tip('8272').slice(0, 160));
check('防御流派 57008：悬停提示标「效果文字待补」', /效果文字待补/.test(tip('57008')), tip('57008').slice(0, 160));
check('有文字的点不出这一行（正义堡垒、锻炉热浪、战旗领主）', !/效果文字待补/.test(tip('60095')) && !/效果文字待补/.test(tip('22541')) && !/效果文字待补/.test(tip('36189')));
check('升华起点与没有词条的小点不算「待补」（骑士起点 39383）', !!V['39383'] && !/效果文字待补/.test(tip('39383')), tip('39383').slice(0, 120));
// 升华起点（各组第一个点）本来就没有文字，不算缺；页面上起点记在 ascStarts 里
const lack = Object.keys(V).filter(id => V[id].asc && V[id].t === 1 && !Object.values(D.ascStarts).includes(id)
  && !(V[id].s || []).length && !(V[id].choices || []).length && !/效果文字待补/.test(tip(id)));
check('在用升华点里，核心点要么有文字、要么有选项、要么标了待补', lack.length === 0, JSON.stringify(lack.slice(0, 8)));

// ---- 契约 4：按升华职业切换 ----
const sw = Object.keys(V).filter(id => V[id].va);
check('带「深渊巫妖」版本的节点共 13 个（客户端替换表 13 行）', sw.length === 13, String(sw.length));
check('这 13 个都在巫妖一组', sw.every(id => V[id].asc === 'Lich'), JSON.stringify([...new Set(sw.map(id => V[id].asc))]));
const N = V['23352'];
check('BD 没写升华巫妖：23352 是天赋表里的默认一行（灵魂破裂）', N.n === '灵魂破裂' && N.va && N.va['Abyssal Lich'][0] === '撕裂血肉', N.n + ' ' + JSON.stringify(N.va));
check('BD 没写：悬停提示末尾列出深渊巫妖的版本', /按升华不同：深渊巫妖 撕裂血肉/.test(tip('23352')), tip('23352').replace(/.*单击=切换已点标记 · 已点隐藏时点击只看详情/, '').slice(0, 120));
S.archive.loadBdText(bd('Abyssal Lich', ['59915', '7741']));
check('加载写深渊巫妖的 BD：23352 换成 撕裂血肉', N.n === '撕裂血肉' && /33% 的几率爆炸/.test(N.s.join('')), N.n + ' ' + N.s[0]);
check('加载写深渊巫妖的 BD：13 个节点全部换成深渊巫妖那一行', sw.every(id => V[id].n === V[id].va['Abyssal Lich'][0]), JSON.stringify(sw.filter(id => V[id].n !== V[id].va['Abyssal Lich'][0])));
check('加载写深渊巫妖的 BD：显示的是巫妖那一组（深渊巫妖自己没有节点，用的是巫妖的图）', !hidden('23352') && sw.every(id => !hidden(id)));
check('加载写深渊巫妖的 BD：换了版本就不再列各版本', !/按升华不同/.test(tip('23352')));
check('加载写深渊巫妖的 BD：别组的升华照旧隐藏', hidden('60095') && hidden('22541'));
S.archive.loadBdText(bd('Lich', ['59915', '7741']));
check('换成写巫妖的 BD：回到原来那一行（灵魂破裂）', N.n === '灵魂破裂' && sw.every(id => V[id].n !== V[id].va['Abyssal Lich'][0] || V[id].va['Abyssal Lich'][0] === V[id].n), N.n);
S.archive.loadBdText(bd(undefined, ['59915', '7741']));
check('加载不带升华的 BD：还是原来那一行（不沿用上一个 BD 的升华）', N.n === '灵魂破裂');
S['bd-layers'].rebuildBD([{ name: '巫妖档', ascendancy: 'Lich', order: ['59915', '7741'] }, { name: '深渊档', ascendancy: 'Abyssal Lich', order: ['59915', '7741'] }], {});
check('两档升华不同：先按正在看的第一档（巫妖）', N.n === '灵魂破裂');
S['bd-layers'].setCurLayer('p1');
check('切到第二档：按第二档的升华（深渊巫妖）', N.n === '撕裂血肉');

// ---- 1214：异界树 6 个多选一节点补齐漏掉的选项（建库选项规则原先不认带结尾下划线的后缀）。选项名以真源的为准 ----
{
  const htmlA = fs.readFileSync(path.join(ROOT, 'out', '异界天赋树.html'), 'utf8');
  const envA = makeEnv();
  new Function('window', 'with(window){\n' + [...htmlA.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(envA.window);
  const A = envA.window.Trees.data.nodes;
  const want = [['4871', 4, '印戒果实'], ['39561', 5, '感染'], ['51877', 3, '经验'], ['965', 4, '混乱'], ['182', 2, '速度'], ['379', 6, '山地', true]];
  for (const [id, n, has, noText] of want) {
    const ch = (A[id] && A[id].choices) || [];
    // 耕耘海洋的选项在真源里词条全空（数据源如此，改前那 5 项也空），只验项数与名字
    check(`异界树 ${A[id] ? A[id].n : id} ${id}：选项 ${n} 项，含「${has}」`, ch.length === n && ch.some(o => (o.n || '').includes(has) && (noText || (o.s || []).length)),
      JSON.stringify(ch.map(o => o.n)));
  }
  // 这两个原来一项都没有：悬停提示要列出选项，不再标「效果文字待补」
  const SA = envA.window.Trees.env, tipA = id => plain(SA.detail.tipText(id));
  check('战略优势 182：补上后提示里列得出两个选项', /速度/.test(tipA('182')) && /冲击/.test(tipA('182')));
}
if (fails) { console.error(`合计 ${fails} 条不过`); process.exit(1); }
console.log('全部通过');
