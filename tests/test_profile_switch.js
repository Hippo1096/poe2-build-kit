// AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15
// 宪法：只在临时目录导出。结构：逐档导出→真实页面脚本重放→切换与回退。功能预设：模拟有洗点和无洗点两次换档。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('node:assert/strict');
const {spawnSync} = require('child_process'), {makeEnv} = require('./fakedom');
const root = path.join(__dirname,'..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(),'bd-profiles-'));
const src = path.join(tmp,'design.json'), out = path.join(tmp,'bd.json');
const profile = (name, history, asc, attr) => ({name, passives:{variants:[{history}]}, ascendancy:asc, route:{attrs:{default:attr}}});
const knight = {name:'Knight', budget:2, history:[15395,52006]};
const d = {name:'分档验证',class:'Duelist',ascendancy:knight,profiles:[
  profile('开荒',[59779,42350,61438,28510],null,'力量'),
  profile('侍从',[59779,42350],knight,'敏捷'),
  profile('过渡',[59779,42350,61438],knight,'敏捷')]};
function exportFile(){
  fs.writeFileSync(src,JSON.stringify(d));
  return spawnSync(process.execPath,['bd_design.js','export',src,'--out',out],{cwd:root,encoding:'utf8',timeout:20000});
}
const r=exportFile(); assert.equal(r.status,0,r.stdout+r.stderr);
const bd=JSON.parse(fs.readFileSync(out,'utf8'));
assert.deepEqual(bd.profiles.map(p=>p.passives.variants[0].history.length),[4,4,5]);
assert.deepEqual(bd.profiles.map(p=>p.attrs.default),['力量','敏捷','敏捷']);
// 游戏规划器需要职业标识，但开荒绝不能借用后续的升华节点。真实稿没有顶层升华。
const gameDir=path.join(tmp,'game');
const build=()=>spawnSync(process.execPath,['bd_design.js','build',src,'--out',gameDir],{cwd:root,encoding:'utf8',timeout:20000});
const {ascendancy:unused,...staged}=d;
fs.writeFileSync(src,JSON.stringify(staged));
const game=build(); assert.equal(game.status,0,game.stdout+game.stderr);
const files=staged.profiles.map(p=>JSON.parse(fs.readFileSync(path.join(gameDir,`${d.name}-${p.name}.build`),'utf8')));
assert.deepEqual(files.map(b=>b.ascendancy),['Duelist2','Duelist2','Duelist2']);
assert.deepEqual(files.map(b=>b.passives.length),[4,4,5]);
assert.equal(bd.profiles[0].ascendancy,null);
const before=fs.readFileSync(out); d.profiles[1].ascendancy={...knight,budget:1};
assert.equal(exportFile().status,1);assert.deepEqual(fs.readFileSync(out),before);
const env=makeEnv(), w=env.window;
const html=fs.readFileSync(path.join(root,'out','BD天赋树.html'),'utf8');
new Function('window','with(window){\n'+[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n;\n')+'\n}')(w);
const layers=w.Trees.env['bd-layers'], picked=w.Trees.env.picked;
const load = data => layers.rebuildBD(w.Trees.toProfiles(data),{light:true});
load(bd);
assert.equal(new Set(Object.values(layers.LCOLOR)).size,3);
// null 表示明确不升华，不能按缺省逻辑借用下一档的骑士。
assert.equal(layers.LASC.p0,null); assert.equal(w.Trees.env.ascendancy.cur,null); assert.equal(layers.LASC.p1,'Knight');
assert.equal(layers.LATTRS.p1.default,'敏捷');assert.equal(layers.ASCPTS.p0,undefined);
// 下拉框单选，不同于仅改变焦点的内部调用。
const switchTo=k=>layers.setCurLayer(k,true), panel=()=>w.document.getElementById('sp').innerHTML;
picked.togglePick('28510'); const snapshot=[...picked.picked];
const chips=()=>Array.from(w.document.getElementById('chips').children);
const refundChip=key=>chips().find(c=>c.dataset.refund===key);
assert.ok(!panel().includes('value="refund:'));
assert.equal(chips().filter(c=>c.dataset.refund).length,1);
assert.ok(!refundChip('p2'));
refundChip('p1').onclick(); assert.deepEqual(layers.refund.main,['28510','61438']);
assert.ok(refundChip('p1').classList.contains('on'));
assert.ok(panel().includes('洗点') && panel().includes('敏捷'));
assert.deepEqual(w.Trees.env.marks.markSources.flatMap(x=>[...x.ids]).filter(x=>x==='59779'),[]);
assert.ok(!w.Trees.env.viewer.edgeEls.some(e=>e.classList.contains('bdpath')));
w.Trees.emit('node:click',{id:'28510'}); assert.deepEqual([...picked.picked],snapshot);
refundChip('p1').onclick(); assert.equal(layers.refund,null); assert.equal(layers.curLayer,'p0');
switchTo('refund:p2'); assert.equal(layers.refund,null); assert.ok(!panel().includes('无需洗点'));
switchTo('p2');assert.equal(layers.refund,null); assert.ok(layers.visibleLayers.has('p2'));
assert.deepEqual([...picked.picked],snapshot);
load({...bd,profiles:[bd.profiles[1],bd.profiles[0]]}); switchTo('refund:p1');
assert.deepEqual(layers.refund.asc,['52006','15395']);assert.ok(panel().includes('升华'));
load({...bd,profiles:[bd.profiles[0]]});assert.equal(layers.refund,null);assert.ok(!panel().includes('refund:'));
fs.rmSync(tmp,{recursive:true});console.log('通过：逐档升华、属性、预算、配色、非零及零洗点、升华退点、只读与重新加载');
