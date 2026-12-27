// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
// 升华点预算写进决斗者 BD 设计稿（口径＝资料库《POE2-通用-天赋树点法顺序规划方法论》第九节「预算」段：
// 升华点一共 8 点、每个节点花 1 点，核心点也是 1 点）。
// 验收契约（只认行为不认实现）：
//   1. 设计稿升华段写明 budget＝8、notableCost＝1，并指明来历是方法论卡。
//   2. 现有 8 个节点的升华段按这个口径算正好 8 点，不超预算，校验通过。
//   3. 造一份 9 个节点的升华段：工具报错、退出码 1，并点名超了几个。
//   4. 校验不改设计稿（读前读后逐字节相同）；9 节点那份是临时文件，不碰 user/、picked/。
// 用法：node tests/test_asc_budget.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { makeEnv } = require('./fakedom.js');
const ROOT = path.join(__dirname, '..');
let fails = 0;
function check(name, ok, extra) { if (!ok) { fails++; console.error('不过：' + name + (extra ? '（' + extra + '）' : '')); } else console.log('通过：' + name); }
const draft = path.join(ROOT, 'user', '设计稿-决斗者-世界切割者.json');
const raw = fs.readFileSync(draft), design = JSON.parse(raw.toString('utf8'));
const asc = design.ascendancy || {};
const run = (file, ...args) => spawnSync('node', ['bd_design.js', ...args, file], { cwd: ROOT, encoding: 'utf8' });
const flat = r => (r.stdout + r.stderr).replace(/\s+/g, ' ');

// ---- 1. 设计稿写明了口径与来历 ----
check('设计稿升华段写明 budget＝8', asc.budget === 8, String(asc.budget));
check('设计稿升华段写明 notableCost＝1（核心点也是 1 点）', asc.notableCost === 1, String(asc.notableCost));
const note = JSON.stringify(asc);
check('设计稿升华段指明来历是方法论卡第九节的预算段', /方法论/.test(note) && /第九节|预算/.test(note), note);

// ---- 2. 现有的 8 个节点：正好 8 点，不超预算 ----
const n = (asc.history || []).length;
check('设计稿升华段现在是 8 个节点', n === 8, String(n));
const ok = run(draft, 'check');
check('8 个节点的设计稿：校验通过、退出码 0', ok.status === 0 && !/✗/.test(ok.stdout + ok.stderr), flat(ok).slice(-300));
check('8 个节点按口径算成 8 点（核心点也按 1 点）', /共 8 个节点＝8 点（核心 1 点、小点 1 点/.test(ok.stdout), flat(ok).slice(-300));
check('8 个节点不超预算：没有超预算的报错', !/超过预算/.test(ok.stdout + ok.stderr));

// ---- 2b. 不写 notableCost：按默认 1 点算，结果与写了 1 的那份逐字相同（1214 调度裁定：默认值 2 改 1） ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-nocost-'));
  try {
    const plain = path.join(dir, '不写单价.json'), d2 = JSON.parse(raw.toString('utf8'));
    delete d2.ascendancy.notableCost;
    fs.writeFileSync(plain, JSON.stringify(d2, null, 1), 'utf8');
    const p = run(plain, 'check'), text = p.stdout;
    check('不写单价：校验通过、退出码 0', p.status === 0 && !/✗/.test(text), flat(p).slice(-300));
    check('不写单价：8 个节点算 8 点（核心 1 点、小点 1 点）', /共 8 个节点＝8 点（核心 1 点、小点 1 点/.test(text), flat(p).slice(-300));
    const sec = t => t.slice(t.indexOf('[升华·')).replace(/\s+/g, ' ');
    check('不写单价与写 1：升华段的报告逐字相同', sec(text) === sec(ok.stdout), sec(text).slice(0, 200));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---- 3. 9 个节点：报错、退出码 1、点名超了几个 ----
// 第 9 个点从该升华里挑：不在这 8 个里，且挨着升华起点或这 8 个之一（这样「点得下去」那条校验不先拦，拦它的只有预算）
const env = makeEnv();
const html = fs.readFileSync(path.join(ROOT, 'out', 'BD天赋树.html'), 'utf8');
new Function('window', 'with(window){\n' + [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n') + '\n}')(env.window);
const D = env.window.Trees.data, adj = {};
for (const [a, b] of D.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }   // 与 bd_design.js 取数同一个页面数据
const gname = D.ascNames[asc.name] || asc.name;
const has = new Set([String(D.ascStarts[gname]), ...(asc.history || []).map(String)]);
const ninth = Object.keys(D.nodes).find(id => D.nodes[id].asc === gname && !has.has(id) && (adj[id] || []).some(x => has.has(String(x))));
check('取样：这个升华里找得到第 9 个点（挨着已点的 8 个或起点）', !!ninth, ninth || '没找到');
if (ninth) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-budget-'));   // 临时文件放在系统临时目录，不进工具目录
  try {
    const nine = path.join(dir, '九个节点.json');
    const nineDesign = JSON.parse(raw.toString('utf8'));
    nineDesign.ascendancy.history = [...nineDesign.ascendancy.history, Number(ninth)];
    nineDesign.ascendancy.goals = [...nineDesign.ascendancy.goals, Number(ninth)];   // route 只看目标：目标也加上，两条路才算都是 9 个节点
    fs.writeFileSync(nine, JSON.stringify(nineDesign, null, 1), 'utf8');
    const bad = run(nine, 'check'), text = flat(bad);
    check('9 个节点的设计稿：校验报错、退出码 1', bad.status === 1 && /✗/.test(text), text.slice(-300));
    check('报错里点名超了几个：共 9 点、超过预算 8 点、超了 1 点', /共 9 点，超过预算 8 点/.test(text) && /超了 1 点/.test(text), text.slice(-300));
    const rt = run(nine, 'route'), rtext = flat(rt);
    check('9 个节点：route 这条路也报错、退出码 1、点名超了 1 点', rt.status === 1 && /超过预算 8 点/.test(rtext) && /超了 1 点/.test(rtext), rtext.slice(-300));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---- 4. 校验没改设计稿 ----
check('跑完校验，设计稿逐字节没变', Buffer.compare(fs.readFileSync(draft), raw) === 0);
if (fails) { console.error(`合计 ${fails} 项不过`); process.exit(1); }
console.log('升华点预算：全部通过');
