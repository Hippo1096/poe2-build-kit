// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
// 页面文字的两处显示毛病（1214 用户报「多面大师」获得技能行像「武器组v每个武器组」、「永动」等四个核心点的名字显示成占位符）。
// ① 客户端词条原文里的「字面换行」（一个反斜杠加字母 n）以前原样显示。现在建页时换成真换行，提示框里显示成换行。
// ② 客户端中文表里没翻的名字是占位符（[DNT-UNUSED] …）。现在中文名是占位符而英文名不是的，显示英文名并标「中文未译」。
//    规则不写死节点号：四个节点号只当判例，另对全树逐个节点过一遍规则。
//    这四个节点没有按职业切换的版本，显示与加载的 BD 的职业无关——换一个职业的 BD 再验一遍。
// 模拟环境＝tests/fakedom.js（写法同 test_class_switch.js）。用法：node tests/test_display_text.js
// 环境变量 PAGES_DIR 可以指定从哪个目录读两个页面（留改前红、改后绿的证据用），默认读 out/。
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.PAGES_DIR || path.join(ROOT, 'out');
const LIT = String.fromCharCode(92) + 'n';          // 字面换行：反斜杠＋n（这里拼出来，免得被当成转义）
const NL = String.fromCharCode(10);
const MARK = '中文未译';
let fails = 0;
function check(name, ok, extra) { if (!ok) fails++; console.log((ok ? '通过：' : '不过：') + name + (ok ? '' : '（' + extra + '）')); }
const scripts = f => [...fs.readFileSync(path.join(OUT, f), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
function boot(file, pre) {
  const env = makeEnv(), w = env.window;
  if (pre) pre(w);
  new Function('window', 'with(window){\n' + scripts(file) + '\n}')(w);
  return { env, S: w.Trees.env, D: w.Trees.data };
}
const texts = n => [n.n].concat(n.s || []).concat((n.choices || []).map(o => o.n).concat((n.choices || []).map(o => o.s || [])))
  .concat(Object.values(n.v || {}).map(x => x[0])).concat(Object.values(n.v || {}).map(x => x[1]))
  .concat(Object.values(n.va || {}).map(x => x[0])).concat(Object.values(n.va || {}).map(x => x[1]));
const withLit = D => Object.keys(D.nodes).filter(id => texts(D.nodes[id]).some(t => typeof t === 'string' && t.includes(LIT)));
const withNl = D => Object.keys(D.nodes).filter(id => (D.nodes[id].s || []).some(t => t.includes(NL)));

// ================= ① 字面换行 =================
{
  const { S, D } = boot('BD天赋树.html');
  const N = S.viewer.byId['50042'];
  check('数据里的判例还在：「多面大师」第一条词条分两行（真换行）', !!N && N.n === '多面大师' && N.s[0].includes(NL) && !N.s[0].includes(LIT), N && JSON.stringify(N.s));
  const tip = S.detail.tipText('50042');
  check('「多面大师」提示里两行分开显示，没有字面换行符', /武器组<br>每个武器组/.test(tip) && !tip.includes(LIT), tip.replace(/<[^>]+>/g, ' ').slice(0, 160));
  const bad = withLit(D);
  check('全树逐个节点过一遍：名字、词条、选项、各职业与各升华的版本里都没有字面换行符', bad.length === 0, bad.slice(0, 10).join('、'));
  check('全树带真换行的节点不少（客户端原文里本来就有分行）', withNl(D).length > 10, String(withNl(D).length));
  for (const id of withNl(D)) { const t = S.detail.tipText(id); if (t.includes(LIT)) { check('提示里没有字面换行符：' + id, false, t.slice(0, 120)); break; } }
  const shown = withNl(D).filter(id => (D.nodes[id].s || []).slice(0, 2).some(t => t.includes(NL)));   // 提示里只列前两条词条
  check('每个带分行的节点，提示里都有换行标签', shown.every(id => S.detail.tipText(id).includes('<br>')), '');
  const c = Object.keys(D.nodes).find(id => (D.nodes[id].choices || []).some(o => (o.s || []).some(t => t.includes(NL))));
  if (c) check('多选一的选项词条也分行显示（' + c + '）', !S.detail.tipText(c).includes(LIT) && (S.picked.picked.add(c), S.detail.tipText(c)).includes('<br>'), c);
  else console.log('跳过：多选一的选项里没有带分行的词条');
}
{
  const { S, D } = boot('异界天赋树.html');
  const bad = withLit(D);
  check('异界页逐个节点过一遍：没有字面换行符', bad.length === 0, bad.slice(0, 10).join('、'));
  const nl = Object.keys(D.nodes).filter(id => (D.nodes[id].s || []).slice(0, 2).some(t => t.includes(NL)));   // 提示里只列前两条词条
  check('异界页带真换行的节点不少', nl.length > 10, String(nl.length));
  check('异界页提示里分行显示、没有字面换行符', nl.length > 0 && nl.every(id => S.detail.tipText(id).includes('<br>') && !S.detail.tipText(id).includes(LIT)), nl[0] && S.detail.tipText(nl[0]).replace(/<[^>]+>/g, ' ').slice(0, 160));
}

// ================= ② 占位符名字 =================
const ZH = {15435:'持久运动',32979:'刀剑宗师',53237:'守刃者',53600:'剑刃王座'};
const CASES = { 15435: 'Perpetual Motion', 53237: 'Bladekeeper', 53600: 'Throne of Blades', 32979: 'Blademaster' };   // 判例（英文名取自客户端英文表）
function nameChecks(tag, S, D) {
  const V = S.viewer.byId;
  for (const id in CASES) {
    const t = S.detail.tipText(id);
    // 国服已有中文：真数据验中文；用同一节点在内存中另验英文回退提示。
    check(tag + '：' + id + ' 使用国服中文名', V[id].n === ZH[id] && !V[id].untranslated && t.includes(ZH[id]) && !t.includes(MARK), V[id].n);
    const saved = V[id];
    V[id] = {...saved, n: CASES[id], untranslated: true};
    const fallback = S.detail.tipText(id);
    V[id] = saved;
    check(tag + '：' + id + ' 显示英文名 ' + CASES[id] + ' 并标「' + MARK + '」', fallback.includes(CASES[id]) && fallback.includes(MARK), V[id].n + '｜' + t.replace(/<[^>]+>/g, ' ').slice(0, 80));
  }
  const bad = Object.keys(D.nodes).filter(id => texts(D.nodes[id]).some(t => typeof t === 'string' && (t.includes('[DNT') || t.includes('Placeholder Notable'))));
  check(tag + '：全树逐个节点过一遍，名字、词条、选项、各版本里都没有占位符', bad.length === 0, bad.slice(0, 10).join('、'));
  check(tag + '：标了「' + MARK + '」的节点都换成了不含占位符的名字', Object.keys(V).every(id => !V[id].untranslated || (V[id].n && !V[id].n.includes('[DNT'))));
  check(tag + '：普通节点的提示不带这一标', !S.detail.tipText('50042').includes(MARK) && S.viewer.byId['50042'].n === '多面大师');
}
let CLASSES = [];
{
  const { S, D } = boot('BD天赋树.html');
  nameChecks('没加载 BD', S, D);
  const flagged = Object.keys(S.viewer.byId).filter(id => S.viewer.byId[id].untranslated);
  check('已翻译节点不再标「' + MARK + '」', Object.keys(CASES).every(id => !flagged.includes(id)), flagged.join('、'));
  CLASSES = Object.keys(D.classNames).filter(c => c !== 'Duelist').slice(0, 2);   // 换两个不是决斗者的职业再验（职业名取自建页数据）
}
for (const cls of ['Witch', 'Mercenary']) {
  const { S, D } = boot('BD天赋树.html', w => w.localStorage.setItem('bdmap_profiles_v1', JSON.stringify([{ profile: '一档', name: '一档', order: ['59915', '7741'], alt: [], class: cls }])));
  check('浏览器里记着 ' + cls + ' 的 BD：职业已按 BD 切换', S['class-switch'] && S['class-switch'].cls === cls, String(S['class-switch'] && S['class-switch'].cls));
  nameChecks('加载 ' + cls + ' 的 BD', S, D);
}
console.log(fails ? fails + ' 项不过' : '全部通过');
process.exit(fails ? 1 : 0);
