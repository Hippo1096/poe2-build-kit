// AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15
// 主树续点只用临时副本。数字号并列、共享支路反例、历史前缀、跨职业和失败禁写。
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
globalThis.window = globalThis;
require('../algorithms/order-by-weight.js');
const root = path.resolve(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stage-'));
const check = (name, f) => { try { f(); console.log('通过：' + name); } catch (e) { process.exitCode = 1; console.error('失败：' + name + ' ' + e.message.slice(0, 360)); } };
const run = (cmd, args, env = {}) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 18000, env: { ...process.env, ...env } });
check('同分按设计顺序而非数字大小', () => {
  const a = {r:['1','9'], '1':['r'], '9':['r']};
  assert.deepEqual(TreeAlgos.orderWeight('r', a, [9,1], () => 1, ['1','9']).order, ['9','1']);
});
check('共享支路代价 3 优于两条单路代价 4', () => {
  const f = path.join(dir,'graph.json');
  fs.writeFileSync(f, JSON.stringify({root:'1',goals:['2'],fixed:['3'],nodes:Object.fromEntries([0,0,0,3,2,2,2].map((c,i)=>[String(i+1),{c}])),arcs:[[1,4],[2,4],[3,4],[1,5],[2,5],[1,6],[3,6],[2,7],[3,7]].map(e=>e.map(String))}));
  const r = run('python', ['-X','utf8','route_solver.py', f,'--limit','3'], {POE2_TREES_ENGINE:'highs'});
  const s = JSON.parse(r.stdout); assert.equal(s.cost,3); assert.equal(s.optimal,true); assert.ok(s.set.includes('4'));
});
const read = f => JSON.parse(fs.readFileSync(f,'utf8'));
const old = read(path.join(root,'user','设计稿-决斗者-充能挥砍-骑士-一二章.json'));
const hist = d => d.profiles[0].passives.variants[0].history;
const prev = path.join(dir,'已点.json');
const file = path.join(dir,'待算.json'), out = path.join(dir,'结果.json');
const execute = (d, flags, env) => {
  fs.writeFileSync(file,JSON.stringify(d));
  return run(process.execPath,['bd_design.js','route',file,'--write','--out',out,...flags],env);
};
const prefix = hist(old).slice(0, 23);
const base = {class:old.class, profiles:[{passives:{variants:[{history:prefix}]}}]};
fs.writeFileSync(prev,JSON.stringify(base));
const cur = {name:'续点样例',class:old.class,profiles:[{name:'续点'}],route:{continueFrom:'已点.json',goals:[prefix[0],46565],costs:[{cost:1}]}};
for (const [tag,flags,env] of [['权重',['--limit','4'],{POE2_TREES_ENGINE:'highs'}],['贪心',['--method','greedy','--order','design']],['回退',['--order','near'],{POE2_TREES_SOLVER:path.join(dir,'缺失.py')}]]) {
  check(tag+'：只点相邻一步，已点 23 个不重收代价', () => {
    const r = execute(cur,flags,env); assert.equal(r.status,0,r.stdout+r.stderr);
    assert.deepEqual(hist(read(file)),[...prefix,46565]); assert.match(r.stdout,/代价合计 1\.0/);
    assert.match(r.stdout,/已点 23 点，新增 1 点/); assert.match(r.stdout,/每步都与已点区域相邻/);
    if(tag==='权重') assert.doesNotMatch(r.stdout,/退回了贪心/);
    if(tag==='回退') assert.match(r.stdout,/退回了贪心/);
  });
}
check('已点目标不重算，不显示空权重',()=>{
  const d = {...cur, route:{...cur.route, goals:[prefix[0]]}};
  const r = execute(d,[]); assert.equal(r.status,0,r.stderr); assert.deepEqual(hist(read(file)),prefix);
  assert.match(r.stdout,/新增 0 点/); assert.doesNotMatch(r.stdout,/undefined/);
});
check('跨职业拒写',()=>{
  fs.writeFileSync(prev,JSON.stringify({...base,class:'Other'}));
  const r = execute(cur,['--method','greedy']); assert.equal(r.status,1); assert.deepEqual(read(file),cur);
});
check('校验失败不能覆盖输入',()=>{
  const d = {...cur,route:{goals:[46565],costs:[{cost:1}],attrs:{default:'错误属性'}}};
  const r = execute(d,['--method','greedy']); assert.equal(r.status,1); assert.deepEqual(read(file),d);
});
if (!process.exitCode) fs.rmSync(dir,{recursive:true});
