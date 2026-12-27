// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 浏览器里记住的 BD 与当前版本的树对不上时不恢复（根因：1212 用户看到页面一打开就是一套 0.5 时期的旧 BD，编号从起点外的位置开始）。
// 判据不用任何人为阈值：一份点法在当前树上成立＝它的每个点都能从职业起点沿着它自己的点走到。走不到的点＝旧版本的点法。
// 用法：node tests/test_stale_bd.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }

function boot(stored) {
  const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
  const env = makeEnv(), w = env.window;
  if (stored !== undefined) w.localStorage.setItem('bdmap_profiles_v1', typeof stored === 'string' ? stored : JSON.stringify(stored));
  new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(w);
  const T = w.Trees, S = T.env;
  const toasts = env.body.children.filter(c => c.classList.contains('toast')).map(c => c.textContent);
  return { T, S, L: S['bd-layers'], toasts, w };
}
// 用页面自己的转换器把文件转成档位
const profilesOf = file => boot().T.toProfiles(JSON.parse(fs.readFileSync(file, 'utf8')));
const layers = L => Object.keys(L.LAYERS).map(k => `${L.LNAMES[k] || k}(${L.LAYERS[k].length})`).join('、');

// ---- 一、旧版本的 BD（0.5 时期的点法放到 1.0 树上）：不恢复，并说明 ----
{
  const old = profilesOf(path.join(ROOT, '..', 'poe2-translators', 'inputs', 'BD-瓦拉煞门徒召唤（Maxroll）.json'));
  check('取样：0.5 的 Maxroll 样本读得出档位', old.length >= 4, String(old.length));
  const r = boot(old);
  check('旧版 BD：页面打开后不恢复它（没有任何档位）', Object.keys(r.L.LAYERS).length === 0, layers(r.L));
  check('旧版 BD：出一条说明，指路到「加载BD」', r.toasts.some(t => /旧版本|旧版/.test(t) && /加载BD/.test(t)), r.toasts.join('／'));
}
// ---- 二、手动去加载一份旧版本的 BD：拦住并说明，不显示成错位的编号 ----
{
  const text = fs.readFileSync(path.join(ROOT, '..', 'poe2-translators', 'inputs', 'BD-瓦拉煞门徒召唤（Maxroll）.json'), 'utf8');
  const r = boot();
  let msg = ''; try { r.S.archive.loadBdText(text); } catch (e) { msg = e.message; }
  check('手动加载旧版 BD：拦住', !!msg, msg || '没报错');
  check('手动加载旧版 BD：说明是旧版本树的点法、报出走不到的点数', /旧版本/.test(msg) && /\d+ 个点/.test(msg), msg);
  check('手动加载旧版 BD：页面上没有档位', Object.keys(r.L.LAYERS).length === 0, layers(r.L));
}
// ---- 三、当前版本的 BD：照常恢复 ----
{
  const now = profilesOf(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'));
  const r = boot(now);
  check('当前版 BD：页面打开后照常恢复三档', Object.keys(r.L.LAYERS).length === 3, layers(r.L));
  check('当前版 BD：不出旧版说明', !r.toasts.some(t => /旧版本|旧版/.test(t)), r.toasts.join('／'));
  const first = String(r.L.SEQS[Object.keys(r.L.SEQS)[0]][0]);
  check('当前版 BD：第 1 号紧挨职业起点', (r.S.viewer.adj[first] || []).some(x => r.S.viewer.startIds.has(String(x))), first + '=' + r.S.viewer.byId[first].n);
}
// ---- 四、坏数据照旧忽略，不报错 ----
{
  const r = boot('{不是数组');
  check('坏数据：忽略、不报错、没有档位', Object.keys(r.L.LAYERS).length === 0, layers(r.L));
}
if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('旧版 BD 不恢复：全部通过');
