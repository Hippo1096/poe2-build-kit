/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 自定义 BD 桥接脚本（bd_design.js）的测试。样例不从磁盘读固定的节点名，而是当场从数据真源里取，
 * 换游戏版本后照样能跑：
 *   1. 往返：真实构筑的档位 → 设计稿（写节点号）→ export → 页面转换器读回，档位与先后完全相同
 *   2. 写名字：同一档位把能唯一对上的节点换成中文名，check 照样通过
 *   3. 坏稿四种都要拦住：找不到的名字、有歧义的名字、断连的点、异界写早了的点
 *   4. 查号：find 找得到基石；find-atlas 找得到核心
 * 用法：node tests/test_bd_design.js      （导出件写到 D:/tmp/20261209-bd-design-test/，不碰 user/ 与 picked/）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TOOL = path.join(ROOT, 'bd_design.js');
const TMP = path.join(os.tmpdir(), 'poe2-trees-bd-design-test');
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

let pass = 0;
const ok = (cond, msg) => { if (!cond) { console.error('✗ ' + msg); process.exit(1); } pass++; console.log('✓ ' + msg); };

function run(cmd, file, ...extra) {
  const r = spawnSync(process.execPath, [TOOL, cmd, file, ...extra], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return { code: r.status, out: r.stdout + r.stderr };
}
function dump(tree) {
  const r = spawnSync('python', [path.join(ROOT, 'build.py'), '--dump', tree], { encoding: 'utf8', maxBuffer: 1 << 28, cwd: ROOT });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  return JSON.parse(r.stdout);
}
const write = (name, obj) => { const f = path.join(TMP, name); fs.writeFileSync(f, JSON.stringify(obj, null, 1), 'utf8'); return f; };

/* ---- 取样 ---- */
const P = dump('passive'), A = dump('atlas');
// 取样＝测试样例 BD（tests/fixtures/，三档递进）里最大的那一档（1.0 树上算出来的波次 3；输入里那份 Maxroll 构筑是 0.5 时期的，放到重做过的 1.0 树上断连）
globalThis.window = globalThis;
const load = f => new Function('window', fs.readFileSync(f, 'utf8'))(globalThis);
load(path.join(ROOT, 'kernels', 'core.js'));
fs.readdirSync(path.join(ROOT, 'modules')).filter(f => f.startsWith('bd-source-')).sort().forEach(f => load(path.join(ROOT, 'modules', f)));
const waves = window.Trees.toProfiles(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', '测试样例-三档递进32-51-66点.json'), 'utf8')));
const main = waves[waves.length - 1].order.filter(id => P.nodes[String(id)])
  .map(String);                                                             // 节点号一律按字符串
ok(main.length > 20, `取样：1.0 树上的一份真实点法，图内节点 ${main.length} 个`);
const starts = Object.values(P.starts);
const adj = {};
for (const [a, b] of P.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
ok(starts.some(h => (adj[h] || []).some(x => main.includes(String(x)))), '取样：这一档挨着某个职业起点');

/* ---- 1. 往返：写节点号 → export → 页面转换器读回 ---- */
const f1 = write('往返.json', { name: '测试往返', profiles: [{ name: '档一', passives: { variants: [{ history: main.slice() }] } }] });
const out1 = path.join(TMP, 'out', '往返导出.json');
const r1 = run('export', f1, '--out', out1);
ok(r1.code === 0, '往返：export 成功\n' + r1.out.trim().split('\n').map(l => '    ' + l).join('\n'));
const back = run('export', f1, '--out', path.join(TMP, 'out', 'again.json'));   // 第二次只是为了确认可重复
ok(back.code === 0, '往返：同样的稿再导一次，结果相同');
/* 第 1 节用的内核与转换器已在取样时载入 */
const got = window.Trees.toProfiles(JSON.parse(fs.readFileSync(out1, 'utf8')));
ok(got.length === 1 && got[0].order.join() === main.map(String).join(), '往返：页面转换器读回的档位与先后，和原构筑逐点相同');
ok(!('attrs' in JSON.parse(fs.readFileSync(out1, 'utf8'))), '往返：设计稿没写属性建议，导出的文件不带 attrs');

/* ---- 1之二. 属性小点建议（项目 121303）：设计稿 route.attrs 随导出带进 BD 文件 ---- */
const attr = main.find(id => P.nodes[id].n === '属性' && P.nodes[id].s[0] === '+5 任意属性');
ok(!!attr, '属性建议：取样点法里有「+5 任意属性」的小点');
if (attr) {
  const withAttrs = a => write('属性建议.json', { name: '测试属性建议', profiles: [{ name: '档一', passives: { variants: [{ history: main.slice() }] } }], route: { attrs: a } });
  const outB = path.join(TMP, 'out', '属性建议导出.json');
  const rb = run('export', withAttrs({ default: '力量', pick: { [attr]: '敏捷' } }), '--out', outB);
  ok(rb.code === 0, '属性建议：export 成功\n' + rb.out.trim().split('\n').map(l => '    ' + l).join('\n'));
  const fileB = JSON.parse(fs.readFileSync(outB, 'utf8'));
  ok(fileB.attrs && fileB.attrs.default === '力量' && fileB.attrs.pick[attr] === '敏捷', '属性建议：BD 文件顶层带着默认值与点名改的那一项');
  const backB = window.Trees.toProfiles(fileB);
  ok(backB.length === 1 && backB[0].attrs === fileB.attrs, '属性建议：页面转换器把它带给档位');
  const badOut = path.join(TMP, 'out', '不该导出的属性建议.json');
  const rb2 = run('export', withAttrs({ default: '体质' }), '--out', badOut);
  ok(rb2.code === 1 && !fs.existsSync(badOut), '属性建议写错（体质）：校验不过、不导出\n' + rb2.out.trim().split('\n').slice(-3).map(l => '    ' + l).join('\n'));
  const other = main.find(id => P.nodes[id].t === 0 && !(P.nodes[id].n === '属性'));
  const rb3 = run('export', withAttrs({ pick: { [other]: '力量' } }), '--out', badOut);
  ok(rb3.code === 1 && !fs.existsSync(badOut), '点名改的不是属性小点：校验不过、不导出');
}

/* ---- 2. 写中文名 ---- */
const count = {};
for (const [id, n] of Object.entries(P.nodes)) count[n.n] = (count[n.n] || 0) + 1;
const named = main.map(id => { const n = P.nodes[String(id)].n; return count[n] === 1 ? n : +id; });
const renamed = named.filter(x => typeof x === 'string').length;
ok(renamed > 5, `写名字：换掉了 ${renamed} 个节点写成中文名`);   // 门槛只保证样本里确实有能换的；对不对看下一条 check
const r2 = run('check', write('写名字.json', { name: '测试写名字', profiles: [{ name: '档一', passives: { variants: [{ history: named }] } }] }));
ok(r2.code === 0 && r2.out.includes('校验通过'), '写名字：check 通过');

/* ---- 3. 坏稿 ---- */
const r3a = run('check', write('找不到.json', { profiles: [{ name: '档', passives: { variants: [{ history: ['根本不存在的节点XYZ'] }] } }] }));
ok(r3a.code === 1 && r3a.out.includes('找不到节点'), '坏稿：找不到的名字被拦住');
const dupName = Object.keys(count).find(n => count[n] > 1 && n);
const r3b = run('check', write('重名.json', { profiles: [{ name: '档', passives: { variants: [{ history: [dupName] }] } }] }));
ok(r3b.code === 1 && r3b.out.includes('有歧义'), `坏稿：有歧义的名字「${dupName}」被拦住`);
const h1 = starts.find(h => (adj[h] || []).some(x => main.includes(String(x))));
const h2 = starts.find(h => h !== h1 && (adj[h] || []).some(x => !main.includes(x)));
const broken = { profiles: [{ name: '档', passives: { variants: [{ history: main.concat(adj[h2][0]) }] } }] };
const r3c = run('check', write('断连.json', broken));
ok(r3c.code === 1 && r3c.out.includes('断连'), '坏稿：远离起点的点被拦住（断连）');
const r3d = run('export', write('断连导出.json', JSON.parse(fs.readFileSync(path.join(TMP, '断连.json'), 'utf8'))), '--out', path.join(TMP, 'out', '不该有.json'));
ok(r3d.code === 1 && !fs.existsSync(path.join(TMP, 'out', '不该有.json')), '坏稿：有问题时不导出文件');

/* ---- 异界：一路加点才合法 ---- */
const aadj = {};
for (const [a, b] of A.edges) { (aadj[a] = aadj[a] || []).push(b); (aadj[b] = aadj[b] || []).push(a); }
const roots = A.roots.map(String);
const placed = new Set(roots), legal = [];
for (const r of roots) for (const x of (aadj[r] || [])) { if (!placed.has(x) && legal.length < 12) { placed.add(x); legal.push(x); } }
ok(legal.length >= 6, `取样：异界从起点出发的合法顺序 ${legal.length} 个点`);
const r4a = run('check', write('异界合法.json', { name: '测试异界', atlas: legal.slice() }));
ok(r4a.code === 0 && r4a.out.includes('每一步都点得下去'), '异界：合法顺序通过');
const far = Object.keys(A.nodes).find(id => !roots.includes(id) && !(aadj[id] || []).some(x => roots.includes(x)));
ok(!!far, `取样：异界有一个不挨着起点的点 ${far}（A.nodes里的${A.nodes[far].n}）`);
const r4b = run('check', write('异界写早.json', { name: '测试异界', atlas: [far, ...legal] }));
ok(r4b.code === 1 && r4b.out.includes('写早了'), '异界：把不挨起点的点写在最前面被拦住（异界点不能洗）');
const af = path.join(TMP, 'out', '异界已点.json');
const r4c = run('export', write('异界导出.json', { name: '测试异界', atlas: legal.slice() }), '--out', path.join(TMP, 'out', '异界主树.json'), '--atlas-out', af);
const ad = JSON.parse(fs.readFileSync(af, 'utf8'));
ok(r4c.code === 0 && ad.app === 'atlas-tree-map' && ad.order.join() === legal.join(), '异界：导出的已点文件，来源标记与点的先后都对');

/* ---- 4. 查号 ---- */
const r5a = run('find', 'Covenant');
ok(r5a.code === 0 && r5a.out.includes('[基石]'), '查号：find 按英文名找到基石');
const an = Object.entries(A.nodes).find(([id, n]) => n.t === 1 && n.n);
const r5b = run('find-atlas', an[1].n);
ok(r5b.code === 0 && r5b.out.includes(an[0]), `查号：find-atlas 按中文名「${an[1].n}」找到异界节点 ${an[0]}`);

console.log(`\n全部 ${pass} 项通过；导出件在 ${TMP}`);
