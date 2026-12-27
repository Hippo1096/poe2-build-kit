// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 属性小点建议（项目 121303）：+5 任意属性的点，页面上标出建议选哪项（力量／敏捷／智慧）。
// 数据来源＝BD 文件顶层的 attrs（{default: 默认选哪个, pick: {节点号: 选哪个}}），由 bd_design.js export 从设计稿的 route.attrs 带出来；
// 页面不改它，只按「正在看的那一档」显示。建议没写进 BD 的，页面什么都不标（不替用户猜）。
// 用法：node tests/test_attrs.js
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
const { env, S } = boot();
check('页面装了属性点模块', !!S.attrs);
if (S.attrs) {
  const A = S.attrs, V = S.viewer.byId, L = S['bd-layers'];
  const tags = () => env.document.querySelectorAll('text.attrtag').filter(e => e.parentNode);   // 假环境记得造过的每个元素：只数还挂在树上的
  const plain = t => t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const bd = (attrs, hist) => JSON.stringify(Object.assign({ name: '试', profiles: [{ name: '一档', passives: { variants: [{ name: 'v1', history: hist }] } }] }, attrs ? { attrs } : {}));
  // 7741、42500 是决斗者起点右出口下来的两个「+5 任意属性」小点（1213 客户端数据）；59915 是攻击伤害小点
  check('认属性小点：7741 是，攻击伤害小点 59915 不是', A.isAttr('7741') && A.isAttr('42500') && !A.isAttr('59915') && !A.isAttr('59779'));
  check('没加载 BD：没有建议、树上没有标签', A.suggestOf('7741') === '' && tags().length === 0);
  S.archive.loadBdText(bd(null, [59915, 7741, 42500]));
  check('BD 没写建议：页面什么都不标（不替用户猜）', A.suggestOf('7741') === '' && !/建议选/.test(S.detail.tipText('7741')) && tags().length === 0);
  S.archive.loadBdText(bd({ default: '力量' }, [59915, 7741, 42500]));
  check('BD 写了默认力量：两个属性点都建议力量', A.suggestOf('7741') === '力量' && A.suggestOf('42500') === '力量');
  check('档位模块记下了这一档的建议', L.LATTRS.p0 && L.LATTRS.p0.default === '力量');
  check('悬停提示里有「建议选：力量」', /建议选：力量/.test(S.detail.tipText('7741')), plain(S.detail.tipText('7741')));
  check('不是属性点的悬停提示没有这一行', !/建议选/.test(S.detail.tipText('59915')), plain(S.detail.tipText('59915')));
  // 面板行是一整段超文本字符串：取 data-id 等于该节点号的那一段
  const rowText = id => { const m = env.document.getElementById('sp').innerHTML.match(new RegExp(`<div class="seqrow" data-id="${id}"[^>]*>([\\s\\S]*?)</div>`)); return m ? m[1] : ''; };
  check('顺序面板里属性点那一行写着「→ 力量」', /→ 力量/.test(rowText('7741')) && !/→/.test(rowText('59915')), rowText('7741').slice(0, 160));
  const t = tags();
  check('树上给两个属性点各挂了一个「力」标签，别的点没有', t.length === 2 && t.map(x => x.dataset.id).sort().join() === '42500,7741' && t.every(x => x.textContent === '力'), t.map(x => x.dataset.id + ':' + x.textContent).join(' '));
  S.archive.loadBdText(bd({ default: '力量', pick: { 42500: '敏捷' } }, [59915, 7741, 42500]));
  check('点名改一项：42500 改建议敏捷，其余仍是力量', A.suggestOf('42500') === '敏捷' && A.suggestOf('7741') === '力量');
  check('树上标签跟着改（力、敏各一）', tags().map(x => x.textContent).sort().join() === '力,敏', tags().map(x => x.textContent).join(' '));
  // 改过的点要有特殊标记（1213 用户令：为配装备把某个点的力量换成敏捷，这种点要一眼认得出）
  const rings = () => env.document.querySelectorAll('circle.attrring').filter(e => e.parentNode);
  check('默认建议是金色，点名改过的换成另一个颜色', tags().find(x => x.dataset.id === '7741').getAttribute('fill') === A.COLORS.default && tags().find(x => x.dataset.id === '42500').getAttribute('fill') === A.COLORS.pick && A.COLORS.default !== A.COLORS.pick);
  check('只有改过的那个点外面套了一个环', rings().length === 1 && rings()[0].dataset.id === '42500' && rings()[0].getAttribute('stroke') === A.COLORS.pick);
  check('悬停提示说明是改的：建议选敏捷，原建议力量', /建议选：敏捷/.test(S.detail.tipText('42500')) && /原建议力量/.test(S.detail.tipText('42500')), plain(S.detail.tipText('42500')));
  check('没改过的点悬停提示不提「原建议」', !/原建议/.test(S.detail.tipText('7741')));
  // 两档：建议跟着正在看的那一档走
  L.rebuildBD([{ name: '有力', order: [59915, 7741], attrs: { default: '力量' } }, { name: '没写', order: [59915, 7741] }], {});
  check('两档：先看第一档，有建议', A.suggestOf('7741') === '力量' && tags().length === 1);
  L.setCurLayer('p1');
  check('切到没写建议的第二档：建议与标签都清掉', A.suggestOf('7741') === '' && tags().length === 0);
  L.setCurLayer('p0');
  check('切回第一档：建议与标签回来', A.suggestOf('7741') === '力量' && tags().length === 1);
  // 写错的不认：default 不是三项之一
  S.archive.loadBdText(bd({ default: '体质' }, [59915, 7741, 42500]));
  check('建议写成三项以外的（体质）：当作没写', A.suggestOf('7741') === '' && tags().length === 0);
}
// 浏览器里记着带建议的 BD：重新打开照样显示
{
  const T = boot(w => w.localStorage.setItem('bdmap_profiles_v1', JSON.stringify([{ profile: '一档', name: '一档', order: ['59915', '7741'], alt: [], attrs: { default: '力量' } }]))).S;
  check('浏览器里记着带建议的 BD：一打开就有建议', !!(T.attrs && T.attrs.suggestOf('7741') === '力量'));
}
if (fails) { console.error(`合计 ${fails} 条不过`); process.exit(1); }
console.log('全部通过');
