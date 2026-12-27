// AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15
// 宪法：不得改动实装模块或用户稿。结构：独立内核 → 契约 → 故障注入。预设：只用临时目录。
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const src = file => fs.readFileSync(path.join(root, file), 'utf8');
const host = {};
new Function('window', 'document', src('kernels/core.js'))(host, {getElementById: () => null});
const kernel = host.Trees;
for (const name of ['route-guard','route-stage']) {
  const text = src(`modules/${name}.js`);
  for (const field of ['宪法','结构','功能预设','修改边界','[BLUEPRINT-MODULE]']) assert.ok(text.includes(field), name + ' 缺 ' + field);
  new Function('Trees', text)(kernel);
}
const [guard, stage] = kernel.modules;
assert.throws(() => kernel.use(stage), /还没有|没有提供/);
for (const mod of [guard, stage]) {
  assert.equal(mod.manifest.api, kernel.API);
  const impl = kernel.use(mod);
  assert.deepEqual(Object.keys(impl).sort(), [...mod.manifest.gives].sort());
}
const graph = {hub:'r', nodes:{r:{},a:{},b:{},c:{}}, adj:{r:['a'],a:['r','b'],b:['a','c'],c:['b']}, blocked:new Set(), goals:['c']};
const verify = kernel.env['route-guard'].verify;
assert.throws(() => verify(graph, ['a','c'], []), /不相邻/);
assert.throws(() => verify(graph, ['a','a'], []), /重复/);
assert.throws(() => verify(graph, ['a','b'], []), /缺少必选/);
const draft = kernel.env['route-stage'];
const old = {class:'Duelist',profiles:[{passives:{variants:[{history:['a','b']}]}}]};
const prepared = draft.prepare('continueFrom', old, {...graph,cls:'Duelist'}, x=>x);
assert.deepEqual(prepared.prefix,['a','b']);
const contracted = draft.contract(graph, prepared.prefix);
assert.deepEqual(contracted.adj.r,['c']); assert.deepEqual(contracted.adj.c,['r']);
assert.deepEqual(graph.adj.r,['a']);
assert.throws(() => draft.prepare('continueFrom', {...old,profiles:[old.profiles[0],old.profiles[0]]}, {...graph,cls:'Duelist'}, x=>x), /单一档位/);
console.log('通过：模块自述、依赖拒载、原图只读、历史及结果校验');
// 仅在子进程中模拟可选模块缺失，不移动源码。普通选路照常走，续点失败不得改写任何稿。
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'route-isolate-'));
try {
  const hook = path.join(dir,'missing.cjs');
  fs.writeFileSync(hook, `const fs=require('node:fs'), read=fs.readFileSync; fs.readFileSync=function(file,...args){if(String(file).endsWith('route-stage.js'))throw Error('模拟续点模块缺失');return read.call(this,file,...args)};`);
  const input = path.join(dir,'input.json'), out = path.join(dir,'out.json');
  const d = {class:'Duelist',route:{goals:[59779],costs:[{cost:1}]},profiles:[{name:'测试'}]};
  const execute = () => spawnSync(process.execPath,['--require',hook,path.join(root,'bd_design.js'),'route',input,'--method','greedy','--write','--out',out],{encoding:'utf8',timeout:15000});
  fs.writeFileSync(input, JSON.stringify(d));
  const normal = execute(); assert.equal(normal.status,0,normal.stderr);
  fs.copyFileSync(input,path.join(dir,'before.json'));
  d.route.continueFrom = 'before.json';
  const before = JSON.stringify(d), original = fs.readFileSync(out);
  fs.writeFileSync(input,before);
  const failed = execute(); assert.equal(failed.status,1); assert.match(failed.stderr,/模拟续点模块缺失/);
  assert.equal(fs.readFileSync(input,'utf8'),before); assert.deepEqual(fs.readFileSync(out),original);
  console.log('通过：缺续点模块时普通选路仍可用，续点拒写，设计稿及导出件不变');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
