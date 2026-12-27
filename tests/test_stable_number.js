// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 编号固定（1213 用户令）：一个点在这一档里的编号＝它在这一档点法里的位置，手动点掉已点之后编号不变，
// 这样用户跟 agent 说「第 37 点」能对上同一个点（原口径「开荒档＋已点不编号」作废）。
// 还要点的清单（面板列表、芯片上的「+N」）照旧扣掉已点，只是行首写的是固定编号。
// 用法：node tests/test_stable_number.js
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
const badges = () => Object.fromEntries(S.marks.overlayLists().badges.map(b => [b[0].dataset.id, b[0].textContent]));
const chipText = () => env.document.getElementById('chips').children.map(c => c.innerHTML).join(' ');
const panelRows = () => [...env.document.getElementById('sp').innerHTML.matchAll(/<b style="color:[^"]+">(\d+)<\/b>/g)].map(m => m[1]);
const bd = JSON.stringify({ name: '试', profiles: [{ name: '一档', passives: { variants: [{ name: 'v1', history: [59915, 7741, 42500] }] } }] });
S.archive.loadBdText(bd);
const look = () => { L.visibleLayers = new Set(['p0']); L.setCurLayer('p0'); };
look();
check('刚加载：三个点的编号就是它们在点法里的位置 1、2、3', JSON.stringify(badges()) === JSON.stringify({ 59915: '1', 7741: '2', 42500: '3' }), JSON.stringify(badges()));
check('面板：三行都要点，行首 1、2、3', panelRows().join() === '1,2,3', panelRows().join());
S.picked.togglePick('59915');
look();
check('手动点掉第 1 点后：它仍显示 1，后两个仍是 2、3（编号不变）', JSON.stringify(badges()) === JSON.stringify({ 59915: '1', 7741: '2', 42500: '3' }), JSON.stringify(badges()));
check('面板：只剩还要点的两行，行首是固定编号 2、3', panelRows().join() === '2,3', panelRows().join());
check('芯片：还差 2 点（「+2」照旧扣掉已点）', /\+2/.test(chipText()), chipText());
check('已点的绿点还在第 1 点上', S.picked.picked.has('59915'));
S.picked.togglePick('59915');
look();
check('取消已点：编号还是 1、2、3', Object.keys(badges()).length === 3 && badges()['59915'] === '1');
// 三档 BD：每一档各自从 1 编起，编号＝点法里的位置
S.archive.loadBdText(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8'));
const ks = Object.keys(L.RAW);
const shared = Object.keys(L.SEQPOS[ks[0]]).filter(id => id in L.SEQPOS[ks[1]]);
check('取样：第一档的点在第二档里都有（递进）', shared.length > 20 && shared.length === Object.keys(L.SEQPOS[ks[0]]).length, `${shared.length} / ${Object.keys(L.SEQPOS[ks[0]]).length}`);
// 各档编号＝该档自己点法里的位置。档与档之间同一个点编号不同，是因为这份 BD 的第二档自己换了先后（如 95：第一档第 20、第二档第 24），工具不替它改序
check('每一档的编号＝这个点在该档点法里的位置', ks.every(k => L.RAW[k].every((id, i) => L.SEQPOS[k][id] === i + 1)));
L.visibleLayers = new Set(ks); L.setCurLayer(ks[2]);
check('图上徽章的个数＝这一档点法的全部点数', S.marks.overlayLists().badges.length === Object.keys(L.SEQPOS[ks[2]]).length, `${S.marks.overlayLists().badges.length} / ${Object.keys(L.SEQPOS[ks[2]]).length}`);
if (fails) { console.error(`合计 ${fails} 条不过`); process.exit(1); }
console.log('全部通过');
