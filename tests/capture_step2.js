// AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
// 从现行页面的源码里切出搜索、详情、悬停、定位动画四段原代码，在假网页里按操作脚本跑一遍，存成基线。
// 只读现行页面，不写它。用法：node capture_step2.js <旧页面成品 html> <输出json>
'use strict';
const fs = require('fs'), path = require('path');
const [TPL, OUT] = process.argv.slice(2);
if (!TPL || !OUT) { console.error('用法：node capture_step2.js <旧页面成品> <输出json>'); process.exit(2); }
const { makeEnv } = require('./fakedom.js');
const { run } = require('./step2_actions.js');
const env = makeEnv();
const html = fs.readFileSync(TPL, 'utf8');
const a = html.indexOf('<script>') + '<script>'.length;
const script = html.slice(a, html.indexOf('</script>', a));
const between = (src, from, to) => {
  const i = src.indexOf(from); if (i < 0) throw new Error('切不到代码段：' + from);
  const j = src.indexOf(to, i); if (j < 0) throw new Error('切不到代码段结尾：' + to);
  return src.slice(i, j);
};
const di = script.indexOf('const D = ') + 'const D = '.length;   // 页面数据是标准 JSON，一行写完
const D = JSON.parse(script.slice(di, script.indexOf(';\n', di)));
const NS = 'http://www.w3.org/2000/svg';
const SHOW = between(script, 'function show(id){', 'const q=document.getElementById');
const SEARCH = between(script, "q.addEventListener('keydown'", '// ---- 悬停预览');
const TOOLTIP = between(script, 'const tip=document.createElement', '// ---- 顺序编号徽章');
const FLY = between(script, 'let flyAnim=null;', 'const sp=document.createElement');   // flyTo、聚焦环、脉冲三样连在一起
const ci = script.indexOf('function updateCnt(){');
const CNT = script.slice(ci, script.indexOf('\n}\n', ci) + 3);   // 到函数结尾那一行的右花括号为止（函数体里有模板字符串的花括号）
// 铺垫段：旧代码用到的全局量。用普通字符串拼，不用模板字符串（原代码里有反引号）
const HEAD = [
  "const window=env.window, document=env.document, requestAnimationFrame=env.requestAnimationFrame,",
  "      cancelAnimationFrame=env.cancelAnimationFrame, performance=env.performance, localStorage=window.localStorage;",
  "const svg=document.getElementById('svg'), g=document.getElementById('g');",
  "const startIds=new Set(Object.values(D.starts));",
  "const byId={}; for(const id in D.nodes){if(!startIds.has(id))byId[id]=Object.assign({id},D.nodes[id]);}",
  "const adj={}; D.edges.forEach(([a,b])=>{(adj[a]=adj[a]||[]).push(b);(adj[b]=adj[b]||[]).push(a);});",
  "const inL={},SEQPOS={},LNAMES={},LCOLOR={};           // 多 BD 同屏层数据：基线只取没有层的状态",
  "const nodeEls={}; const RT=[9,15,22,12];",
  "for(const id in byId){const c=document.createElementNS(NS,'circle');c.dataset.id=id;nodeEls[id]={el:c,r:RT[byId[id].t]};",
  "  c.addEventListener('click',e=>{e.stopPropagation();if(!e.detail||e.detail===1)togglePick(id);show(id);});}   // 点节点的行为与旧页相同；已点切换在已点模块，基线不含",
  "function togglePick(id){}",
  "let view={s:1,x:0,y:0}, drag=null;",
  "function applyView(){g.setAttribute('transform','translate('+view.x+','+view.y+') scale('+view.s+')');",
  "  const minN=1.6/view.s;for(const id in nodeEls){const o=nodeEls[id];o.el.setAttribute('r',Math.max(o.r,minN));}}",
  "const q=document.createElement('input'),list=document.createElement('div'),cnt=document.createElement('span'),",
  "      p=document.createElement('div'),sp=document.createElement('div');",
  "q.id='q';list.id='list';cnt.id='cnt';p.id='panel';sp.id='sp';",
  "document.body.appendChild(list);document.body.appendChild(p);document.body.appendChild(sp);",
  "const DATA_N=Object.keys(byId).length, picked=new Set();   // 已点为空时的计数",
].join('\n');
const TAIL = "\nreturn actions(env,{q,list,cnt,panel:p,view,nodeEl:id=>nodeEls[id].el,byId});";
const result = new Function('env', 'D', 'NS', 'actions', HEAD + '\n' + CNT + '\n' + SHOW + '\n' + SEARCH + '\n' + TOOLTIP + '\n' + FLY + TAIL)(env, D, NS, run);
fs.writeFileSync(OUT, JSON.stringify(result));
console.log('写出', path.basename(OUT), '搜索命中', result.search.map(s => s.matchedN).join('/'), '悬停', result.tip.length, '帧', result.fly.map(f => f.t.length).join('/'));
