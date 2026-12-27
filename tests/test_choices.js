// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
// 多选一的抉择：存档格式的归一（纯计算）＋页面同一底层的行为（点上→选项→换下一项→存档往返→取消已点带走抉择）。
// 异界页有带选项的母节点，验完整行为；主树页按原口径不装载升华节点（多选一的母节点都在升华里），验页面照常、旧存档照常恢复。
// 用法：node tests/test_choices.js
'use strict';
const fs = require('fs'), path = require('path');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok) {
  if (!ok) { fails++; console.error('不过：' + name); } else console.log('通过：' + name);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function runIn(w, code) { new Function('window', 'with(window){\n' + code + '\n}')(w); }
function boot(file) {
  const html = fs.readFileSync(path.join(ROOT, 'out', file), 'utf8');
  const env = makeEnv();
  runIn(env.window, [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n'));
  return env;
}

// ---- 一、格式：读写只有 parseArchive／archiveData 两个入口 ----
{
  const env = makeEnv();
  runIn(env.window, fs.readFileSync(path.join(ROOT, 'algorithms', 'archive-format.js'), 'utf8'));
  const F = env.window.TreeAlgos;
  check('旧的纯数组存档：认，抉择为空', eq(F.parseArchive('["1","2","1"]'), { order: ['1', '2'], choices: {} }));
  check('只有 order 的对象存档：认', eq(F.parseArchive('{"order":[3]}'), { order: ['3'], choices: {} }));
  check('带 choices 的存档：认，键值归一成字符串号',
    eq(F.parseArchive('{"order":[57514],"choices":{"57514":29003}}'), { order: ['57514'], choices: { '57514': '29003' } }));
  check('choices 里不是「号→号」的条目丢弃', eq(F.parseArchive('{"order":[1],"choices":{"a":"1","2":"x","3":[4],"5":6}}').choices, { '5': '6' }));
  let threw = false; try { F.parseArchive('{"order":5}'); } catch (e) { threw = true; }
  check('order 不是列表：报错', threw);
  check('没有抉择时写出的文件不带 choices 字段', !('choices' in F.archiveData('app', ['1'], '2026-12-12', null, {})));
  check('有抉择时写出 choices，且 _schema 说明它', (d => d.choices['57514'] === '29003' && /choices/.test(d._schema))(
    F.archiveData('app', ['57514'], '2026-12-12', null, { '57514': 29003 })));
  const c = { '1': '9', '2': '8' };
  check('母节点不在已点里：它的抉择被去掉', eq((F.pruneChoices(c, new Set(['2'])), c), { '2': '8' }));
  check('旧调用点 parsePicked 仍只给顺序', eq(F.parsePicked('{"order":[7,8],"choices":{"7":1}}'), ['7', '8']));
}

// ---- 二、两页同一底层的行为 ----
for (const file of ['BD天赋树.html', '异界天赋树.html']) {
  const env = boot(file), T = env.window.Trees, S = T.env, P = S.picked, pk = T.data.nodes;
  const ls = env.window.localStorage, KEY = S.page.tree.key + '_picked_v1';   // 本地存档键问页面设定，不写死
  const parent = S.viewer.ids.find(id => (pk[id].choices || []).length >= 2);
  if (!parent) {
    ls.setItem(KEY, JSON.stringify([S.viewer.ids[0], S.viewer.ids[1]]));
    P.loadPicked();
    check(`${file}：本页没有带选项的母节点；旧数组存档照常恢复、导出不带 choices`,
      P.pickedOrder.length === 2 && Object.keys(P.choices).length === 0 && !('choices' in S.archive.exportData()));
    continue;
  }
  const opts = pk[parent].choices.map(o => o.id);
  const tip = () => S.detail.tipText(parent);
  check(`${file}：没点时提示列出全部选项`, pk[parent].choices.every(o => tip().includes(o.n)) && tip().includes('N 选 1'));
  P.cycleChoice(parent);
  check(`${file}：母节点没点时换项＝先点上并选第一项`, P.picked.has(parent) && P.pickedOrder.includes(parent) && P.choices[parent] === opts[0]);
  check(`${file}：提示标出已选项 ◉ 并写「已选」`, tip().includes('◉' + pk[parent].choices[0].n) && tip().includes('已选：'));
  P.cycleChoice(parent);
  check(`${file}：再按一次换到下一项`, P.choices[parent] === opts[1]);
  for (let i = 2; i < opts.length; i++) P.cycleChoice(parent);
  P.cycleChoice(parent);
  check(`${file}：到末尾绕回第一项`, P.choices[parent] === opts[0]);
  const saved = JSON.parse(ls.getItem(KEY));
  check(`${file}：浏览器本地存档带 choices`, !!saved.choices && saved.choices[parent] === opts[0]);
  check(`${file}：导出数据带 choices`, S.archive.exportData().choices[parent] === opts[0]);
  const stray = opts.find(o => o !== opts[0] && !P.picked.has(o));               // 拿另一个选项号冒充别的母节点的抉择
  const bad = Object.assign({}, saved, { choices: Object.assign({ [stray]: opts[1] }, saved.choices) });
  ls.setItem(KEY, JSON.stringify(bad));
  P.loadPicked();
  check(`${file}：读回时合法抉择保留`, P.choices[parent] === opts[0]);
  check(`${file}：读回时母节点没点的抉择丢弃`, P.choices[stray] === undefined);
  bad.choices[parent] = '1';                                                     // 「1」不是它的选项
  ls.setItem(KEY, JSON.stringify(bad));
  P.loadPicked();
  check(`${file}：读回时不是它的选项的抉择丢弃`, P.choices[parent] === undefined);
  P.cycleChoice(parent);
  P.togglePick(parent);
  check(`${file}：取消已点后抉择一并去掉`, !P.picked.has(parent) && P.choices[parent] === undefined
    && (JSON.parse(ls.getItem(KEY)).choices || {})[parent] === undefined);
}
if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('多选一：全部通过');
