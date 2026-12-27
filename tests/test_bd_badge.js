// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 图上的编号徽章只标「左侧面板正在看的那一档」（根因：1212 用户点面板里波次 3 的第 3 项，跳到的点上却摆着波次 2 的「1」——
// 原先所有点亮的档各标各的，几个编号围着节点分角度摆）。与通路线同一口径：正在看的那一档有通路、有编号；别的点亮的档只有光晕。
// 用法：node tests/test_bd_badge.js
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
S.archive.loadBdText(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8'));
const badges = () => S.marks.overlayLists().badges.map(b => b[0]);
const halos = () => S.marks.overlayLists().halos.length;
const look = (cur, shown) => { L.visibleLayers = new Set(shown); L.setCurLayer(cur); };
const all = ['p0', 'p1', 'p2'];

look('p2', all);
let b = badges();
check('三档都点亮、看着波次 3：图上的编号个数＝波次 3 还要点的人数', b.length === L.SEQS.p2.length, `${b.length} / ${L.SEQS.p2.length}`);
const ok3 = b.every(t => String(t.textContent) === String(L.SEQPOS.p2[t.dataset.id]));
check('每个编号都是波次 3 的编号（没有混进别的档的）', ok3);
check('编号颜色是波次 3 的颜色', b.every(t => t.getAttribute('fill') === L.LCOLOR.p2));
const both = Object.keys(L.SEQPOS.p2).find(id => id in L.SEQPOS.p1 && L.SEQPOS.p1[id] !== L.SEQPOS.p2[id]);
check('取样：有一个点在波次 2、波次 3 里编号不同（就是用户遇到的那种点）', !!both, String(both));
check('这个点上只有一个编号，是波次 3 的', b.filter(t => t.dataset.id === both).length === 1 && String(b.find(t => t.dataset.id === both).textContent) === String(L.SEQPOS.p2[both]),
  b.filter(t => t.dataset.id === both).map(t => t.textContent + '/' + t.getAttribute('fill')).join(' '));
const h3 = halos();
look('p1', all);
b = badges();
check('改看波次 2：编号个数与内容都换成波次 2 的', b.length === L.SEQS.p1.length && b.every(t => String(t.textContent) === String(L.SEQPOS.p1[t.dataset.id])), `${b.length} / ${L.SEQS.p1.length}`);
check('光晕没变（别的档的光晕还在）', halos() === h3, `${halos()} / ${h3}`);
look('p1', ['p0', 'p2']);
check('看着的那一档没点亮：不标编号，光晕照旧', badges().length === 0 && halos() > 0);
look('p1', all);
check('重新点亮：编号回来', badges().length === L.SEQS.p1.length);

// ---- 真人路径：点芯片点亮某一档——面板会切到那一档，「正在看」也必须是那一档，通路和编号跟着出来 ----
// （1212 用户实测：点完芯片面板切到了波次 3，通路却不出来；要到下拉里再选一次才出来）
{
  look('p0', []);
  const box = env.document.getElementById('chips');
  const chipOf = k => box.children.find(c => c.dataset.l === k);
  chipOf('p2').onclick();
  check('点「波次3」芯片点亮它：面板在看的＝正在看的＝波次3', L.curLayer === 'p2' && L.visibleLayers.has('p2'), `${L.curLayer} / [${[...L.visibleLayers]}]`);
  check('点完芯片：编号是波次 3 的', badges().length === L.SEQS.p2.length && badges().every(t => String(t.textContent) === String(L.SEQPOS.p2[t.dataset.id])), String(badges().length));
  check('点完芯片：通路线是波次 3 的颜色', env.body.style.getPropertyValue('--bdc') === L.LCOLOR.p2, env.body.style.getPropertyValue('--bdc'));
  chipOf('p2').onclick();
  check('再点一次熄灭它：编号和通路都没了', badges().length === 0 && env.body.style.getPropertyValue('--bdc') === '');
}

if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('BD 编号徽章：全部通过');
