// AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-16
// 宪法：只写本次临时目录。结构：网页→游戏→网页→游戏；预设：一档未升华，一档已升华。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const assert = require('node:assert/strict'), { spawnSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-exchange-'));
const file = n => path.join(tmp,n);
const read = f => JSON.parse(fs.readFileSync(f,'utf8'));
function cli(...args) {
  const r = spawnSync(process.execPath,['bd_design.js',...args],{cwd:path.resolve(__dirname,'..'),encoding:'utf8',timeout:25000});
  if (r.error) throw r.error;
  return r;
}
function ok(...args) { const r=cli(...args); assert.equal(r.status,0,r.stdout+r.stderr); }
const profile = (name,ascendancy,history,skills) => ({name,ascendancy,attrs:{default:'力量'},passives:{variants:[{name:'v1',history}]},...(skills?{skills}:{})});
const sampleSkills = [{id:'Metadata/Items/Gems/SkillGemChargedSlash',support_skills:[{id:'Metadata/Items/Gems/SupportGemPrimalArmament'}],additional_text:'1级可用'}];
const web = {name:'双端测试',class:'Duelist',profiles:[profile('开荒',null,[59779],sampleSkills),profile('侍从','Knight',[59779,42350,15395,52006])]};
const src=file('web.json'), dest=file('back.json');
fs.writeFileSync(src,JSON.stringify(web));
ok('build',src,'--out',file('game'));
const names=web.profiles.map(p=>`${web.name}-${p.name}.build`);
const builds=names.map(n=>file('game/'+n));
assert.deepEqual(builds.map(f=>read(f).ascendancy),['Duelist2','Duelist2']);
assert.deepEqual(builds.map(f=>read(f).passives.length),[1,4]);
assert.deepEqual(read(builds[0]).skills,sampleSkills);
assert.deepEqual(read(builds[1]).skills,[]);
ok('from-build',...builds,'--out',dest);
const back=read(dest);
assert.equal(back.class,'Duelist');
assert.deepEqual(back.profiles.map(p=>p.passives.variants[0].history),web.profiles.map(p=>p.passives.variants[0].history));
assert.deepEqual(back.profiles[0].skills,sampleSkills);
assert.deepEqual(back.profiles[1].skills,[]);
assert.ok(back.profiles.every(p=>!p.attrs));
ok('build',dest,'--out',file('roundtrip'));
for(const n of names)assert.deepEqual(read(file('game/'+n)),read(file('roundtrip/'+n)));
const before=fs.readFileSync(dest);
assert.notEqual(cli('from-build',...builds,'--out',dest).status,0);
assert.deepEqual(before,fs.readFileSync(dest));
const badSkills=JSON.parse(JSON.stringify(web));badSkills.profiles[0].skills=[{id:''}];fs.writeFileSync(file('bad-skills.json'),JSON.stringify(badSkills));
assert.equal(cli('build',file('bad-skills.json'),'--out',file('bad-skills-out')).status,1);
for(const [tag,edit] of [['未知节点',d=>d.passives[0].id='unknown'],['升华冲突',d=>d.ascendancy='Duelist1'],['重复点',d=>d.passives.push(d.passives[0])],['空标识',d=>d.ascendancy='']]) {
  const bad=read(builds[1]);edit(bad);fs.writeFileSync(file('bad.build'),JSON.stringify(bad));
  const r=cli('from-build',file('bad.build'),'--out',file('bad.json'));
  assert.equal(r.status,1,tag);assert.ok(!fs.existsSync(file('bad.json')),tag);
}
fs.rmSync(tmp,{recursive:true}); console.log('通过：网页直转、分档往返、未知编号与错升华拦截、拒绝覆盖');
