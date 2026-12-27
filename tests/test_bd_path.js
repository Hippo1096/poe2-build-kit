// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 加载 BD 后，当前档位的通路线要画出来（根因：1212 用户报「加载好 BD，没有通路显示」——原先通路线只给手动标的已点画，
// BD 档位只画光晕和编号）。口径：只画「左侧面板正在看的那一档」，颜色＝该档的颜色；那一档没点亮就不画。
// 用法：node tests/test_bd_path.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
const env = makeEnv(), w = env.window;
new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w);
const T = w.Trees, S = T.env, L = S['bd-layers'];
const bd = n => S.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).length;
const color = () => env.body.style.getPropertyValue('--bdc');
const show = k => { L.visibleLayers.clear(); if (k) L.visibleLayers.add(k); L.syncMarks(); };
const look = k => { L.setCurLayer(k); L.syncMarks(); };
const n = k => L.LAYERS[k].length;
// 通路线是一棵树：每个点一条边连向起点方向，共「点数」条。「职业起点→第一个点」那 12 条连线 1214 起也画在底图上
// （用户拍板「画」，build.py 给它们生成 path），所以页面上的条数＝点数，通路线从职业起点连贯地亮
const expect = k => n(k);
// 从职业起点分出去的那几条底图连线，此刻有没有被标成通路线
const litFromStart = () => S.viewer.edgeEls.filter(e => e.classList.contains('bdpath') && (S.viewer.startIds.has(e.dataset.a) || S.viewer.startIds.has(e.dataset.b))).length;

S.archive.loadBdText(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8'));
check('取样：波次 BD 三档 32／51／66 点', Object.keys(L.LAYERS).length === 3 && n('p0') === 32 && n('p1') === 51 && n('p2') === 66,
  Object.keys(L.LAYERS).map(k => `${k}=${n(k)}`).join(' '));
// 刚加载完、谁都没碰过：必须已经有「正在看的那一档」（1212 用户实测：加载后点亮芯片，通路和编号都不出来）
check('刚加载完：「正在看的那一档」是第一档，不是空值', L.curLayer === 'p0', String(L.curLayer));
L.visibleLayers.add('p0'); L.syncMarks();
check('刚加载完、只点亮第一档（不改下拉）：通路就画出来', bd() === expect('p0') && expect('p0') === 32, `${bd()} / ${expect('p0')}`);
check('刚加载完、只点亮第一档：编号也标出来（个数＝还要点的人数）', S.marks.overlayLists().badges.length === L.SEQS[L.curLayer].length,
  `${S.marks.overlayLists().badges.length} / ${L.SEQS[L.curLayer] && L.SEQS[L.curLayer].length}`);
L.visibleLayers.clear(); L.syncMarks();
// 再加载一次别的档数的 BD：正在看的那一档要跟着落到新 BD 的第一档
L.setCurLayer('p2');
S.archive.loadBdText(JSON.stringify({ name: 'x', profiles: [{ name: '只有一档', passives: { variants: [{ history: ['4739', '22419', '18407'] }] } }] }));
check('换一份 BD 后：「正在看的那一档」落到新 BD 的第一档', Object.keys(L.LAYERS).length === 1 && L.curLayer === 'p0', Object.keys(L.LAYERS).join(',') + ' / ' + L.curLayer);
S.archive.loadBdText(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8'));
L.visibleLayers.clear();

show(null);
check('一档都没点亮：不画通路线', bd() === 0, String(bd()));
show('p0'); look('p0');
check('点亮并看着波次 1：通路线条数符合规律（波次 1 从起点分 1 枝：32 点 32 条，含起点出去的 1 条）', bd() === expect('p0') && expect('p0') === 32 && litFromStart() === 1, `${bd()} / ${expect('p0')} / 起点出去的亮了 ${litFromStart()} 条`);
check('通路颜色＝波次 1 的颜色', color() === L.LCOLOR.p0, `${color()} / ${L.LCOLOR.p0}`);
show('p2'); look('p2');
check('改看波次 3：通路线跟着换成波次 3 的（波次 3 从起点分 2 枝：66 点 66 条，含起点出去的 2 条）', bd() === expect('p2') && expect('p2') === 66 && litFromStart() === 2, `${bd()} / ${expect('p2')} / 起点出去的亮了 ${litFromStart()} 条`);
check('通路颜色跟着换成波次 3 的颜色', color() === L.LCOLOR.p2, `${color()} / ${L.LCOLOR.p2}`);
look('p1');
check('看着的那一档没点亮：不画通路线', bd() === 0, String(bd()));
check('不画时颜色清空', color() === '', JSON.stringify(color()));
show('p0'); look('p0');
check('重新点亮：通路线回来', bd() === expect('p0'), String(bd()));
check('页面样式表里有通路线的规则（线宽比底图粗）', /path\.edge\.bdpath\{[^}]*stroke:var\(--bdc/.test(html));
check('用户手动标的已点通路线优先于 BD 通路线（样式规则先后）', html.indexOf('path.edge.bdpath{') < html.indexOf('path.edge.picked{'));

// 主动加载 BD：若没有点亮任何档，自动点亮正在看的那一档并记住（否则图上什么都不画）
{
  const text = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8');
  L.visibleLayers.clear();
  w.localStorage.setItem('bdmap_layers_v1', '[]');
  S.archive.loadBdText(text);
  const lit = L.visibleLayers.has(L.curLayer) && w.localStorage.getItem('bdmap_layers_v1') === JSON.stringify([L.curLayer]) && bd() === expect(L.curLayer);
  if (lit) console.log('通过：主动加载 BD 时自动点亮正在看的那一档，并记住'); else { fails++; console.error('不过：主动加载 BD 时自动点亮正在看的那一档（1212 用户实测：加载完三档全灭，图上空白）'); }
}
// 页面打开时恢复记住的 BD：沿用记住的点亮状态，不擅自点亮（2026-11-26 用户令：页面默认不点亮任何 BD 档）
{
  const env2 = makeEnv(), w2 = env2.window;
  const text = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8');
  w2.localStorage.setItem('bdmap_profiles_v1', JSON.stringify(T.toProfiles(JSON.parse(text))));
  w2.localStorage.setItem('bdmap_layers_v1', '[]');
  new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w2);
  const L2 = w2.Trees.env['bd-layers'];
  check('页面打开时恢复记住的 BD：点亮状态照记住的来（记的是都没点亮）', L2.visibleLayers.size === 0 && L2.curLayer === 'p0', `${L2.visibleLayers.size} / ${L2.curLayer}`);
  // 记着「点亮了波次 3」：正在看的要落到点亮着的那一档，刷新完图上直接有显示（1212 真机实测：刷新后看着没点亮的波次 1，一片空白）
  const env3 = makeEnv(), w3 = env3.window;
  w3.localStorage.setItem('bdmap_profiles_v1', JSON.stringify(T.toProfiles(JSON.parse(text))));
  w3.localStorage.setItem('bdmap_layers_v1', JSON.stringify(['p2']));
  new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w3);
  const L3 = w3.Trees.env['bd-layers'], S3 = w3.Trees.env;
  check('页面打开时恢复记住的 BD（记着点亮波次 3）：正在看的就是波次 3，通路已画好', L3.curLayer === 'p2'
    && S3.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).length === 66, `${L3.curLayer} / ${S3.viewer.edgeEls.filter(e => e.classList.contains('bdpath')).length}`);   // 66 点 66 条，含起点出去的 2 条
}
if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('BD 档位通路：全部通过');
