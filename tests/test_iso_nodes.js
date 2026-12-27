// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 不连线的点（数据里一个邻居都没有的节点，1212 实测 42 个）不画在树上、没有开关、搜不到、不进计数。
// 口径（1212 用户令「不是我手动点的，不必做在天赋树上」）：它们是涂油天赋、涂油给的珠宝插口、任务奖励，
// 都不是玩家在树上点出来的。网上的叫法与出处见项目交接日志同日条目。
// 例外：已点进去的、BD 里用到的照常显示（免得方案里的点凭空消失）。
// 用法：node tests/test_iso_nodes.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
const boot = iso => {
  const env = makeEnv(), w = env.window;
  if (iso !== undefined) w.localStorage.setItem('trees_iso_v1', iso);
  new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w);
  return { env, S: w.Trees.env };
};
const { env, S } = boot();
const V = S.viewer;
// 升华节点归升华模块管（默认整批隐藏，见 test_ascendancy.js），这里只看主树自己的点（1213 起）
const main = () => Object.keys(V.byId).filter(id => !V.byId[id].asc);
const lone = () => main().filter(id => !V.startIds.has(id) && !(V.adj[id] || []).length);
const N = lone().length;
check('取样：数据里不连线的点有几十个（1212 实测 42）', N > 30 && N < 60, String(N));
const isoShown = () => lone().filter(id => !V.nodeEls[id].el.classList.contains('iso')).length;
check('默认：不连线的点都带上隐藏标记', isoShown() === 0, String(isoShown()));
check('连着线的点不带隐藏标记', main().filter(id => !lone().includes(id) && V.nodeEls[id].el.classList.contains('iso')).length === 0);
check('页面样式表里有隐藏规则', /circle\.node\.iso\{[^}]*display:none/.test(html));
// 没有开关：浏览器里哪怕记着旧版的「显示」，也照样不画
check('没有「孤点」开关（不画在树上，不需要开关）', !V.isoToggle && !/孤点/.test(env.document.body.innerHTML || ''));
{
  const S2 = boot('1').S;
  check('浏览器里留着旧版「显示」的记录：照样不画', Object.keys(S2.viewer.byId).filter(id => !S2.viewer.startIds.has(id) && !(S2.viewer.adj[id] || []).length && !S2.viewer.nodeEls[id].el.classList.contains('iso')).length === 0);
}
// 搜不到、不进计数
check('搜索不到不连线的点（搜索范围里没有它们）', lone().every(id => !V.ids.includes(id)) && V.ids.length === main().length - N, `${V.ids.length} / ${main().length - N}`);
// 已点进去的孤点要照常显示
const one = lone()[0];
S.picked.togglePick(one);
check('已点了一个孤点：它照常显示（不隐藏）', !V.nodeEls[one].el.classList.contains('iso') && isoShown() === 1, `${isoShown()} / ${N}`);
S.search.updateCount();
check('顶栏计数的天赋总数不含它们', /^已标记 \d+ \/ (\d+)/.exec(S.search.count.textContent)[1] === String(Object.keys(V.byId).length - N), S.search.count.textContent);
S.picked.togglePick(one);
check('取消已点：又隐藏回去', isoShown() === 0, String(isoShown()));
// BD 里用到的孤点照样显示（当前没有这样的 BD，这里手工塞一档）
const bd = lone().slice(0, 2);
S['bd-layers'].rebuildBD([{ name: '含孤点', order: bd }], {});
check('BD 里用到的孤点照常显示，其余照旧隐藏', bd.every(id => !V.nodeEls[id].el.classList.contains('iso')) && isoShown() === 2, String(isoShown()));
// 芯片：还要点的个数为 0 时显示「✓已点完」，不再显示「+0」（1212 用户问「波次 1 为什么只有 0 点」）
{
  const L = S['bd-layers'], text = k => [...env.document.getElementById('chips').children].find(c => c.dataset.l === k).innerHTML;
  L.rebuildBD([{ name: '一档', order: ['4739', '22419', '18407'] }], {});
  check('芯片：还有要点时显示「+N」', text('p0').includes('+3'), text('p0'));
  ['4739', '22419', '18407'].forEach(id => S.picked.picked.add(id));   // 这三个用户都已点：成了底子，这档不用再点
  L.refresh();
  check('芯片：不用再点时显示「✓已点完」', text('p0').includes('✓已点完') && !text('p0').includes('+0'), text('p0'));
}
if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('不连线的点：全部通过');
