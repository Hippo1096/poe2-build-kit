/* AI-Provenance: ZCode | 2026-12-15 */
/* 宪法：只比较相邻两档的完整点集，不把手动已点当成筛选条件，不从起点补路，不写用户存档。
 * 结构：分类求差 → 每退一点复核剩余连通 → 生成只读面板和图上编号。
 * 功能预设：红色退点，金色改属性；不能直接退的点单独提示，不给虚假执行顺序。
 * 修改边界：只生成视图，档位状态归 bd-layers，真实点数调度归接续点单。
 * [BLUEPRINT-MODULE]
 * 提供：compare、sources、rows
 * 需要：viewer（adj、startIds、byId）
 * 监听：无
 * 发：无
 */
Trees.module({name:'bd-refund', api:1, gives:['compare','sources','rows'],
  inject:{viewer:['adj','startIds','byId']}, listens:[], emits:[]}, function (ctx) {
  const me = {}, red = '#ff646e', gold = '#ffd166';
  const text = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  // 反向优先退末端；两条替代路径不能仅凭单点可退就整批退。
  function removals(before, after, roots) {
    const left = new Set(before), target = new Set(after), order = [];
    const pending = [...left].reverse().filter(id => !target.has(id));
    function safe(id) {
      const seen = new Set(roots);
      for (const x of seen) for (const y of ctx.viewer.adj[x] || []) if (y !== id && left.has(y)) seen.add(y);
      return [...left].every(x => x === id || seen.has(x));
    }
    while (pending.length) {
      const i = pending.findIndex(safe);
      if (i < 0) break;
      const id = pending.splice(i,1)[0]; order.push(id); left.delete(id);
    }
    return { ids:order.concat(pending), locked:new Set(pending) };
  }
  me.compare = function (from, to) {
    const main = removals(from.main,to.main,from.hub ? [from.hub] : ctx.viewer.startIds);
    const asc = removals(from.asc,to.asc,from.start ? [from.start] : []);
    const changed = [];
    const pick = (a,id) => a?.pick?.[id] || a?.default;
    for (const id of from.main) {
      const n = ctx.viewer.byId[id];
      if (!to.main.includes(id) || n?.n !== '属性' || n.s?.[0] !== '+5 任意属性') continue;
      const a = pick(from.attrs,id), b = pick(to.attrs,id);
      if (a && b && a !== b) changed.push({id,a,b});
    }
    return {from:from.key,to:to.key,main:main.ids,asc:asc.ids,changed,locked:new Set([...main.locked,...asc.locked])};
  };
  me.sources = function (r) {
    const ids = [...r.main,...r.asc], attrs = r.changed.map(c => c.id);
    return [{ids,color:red,ring:true,num:id=>r.locked.has(id)?'!':ids.indexOf(id)+1},
      {ids:attrs,color:gold,ring:true,num:id=>'改'+(attrs.indexOf(id)+1)}];
  };
  me.rows = function (r) {
    const count = r.main.length + r.asc.length;
    const row = (id,label,color) => `<div class="seqrow" data-id="${id}" style="cursor:pointer;padding:4px 9px;font-size:12px"><b style="color:${color}">${text(label)}</b> ${text(ctx.viewer.byId[id]?.n || id)} · ${id}</div>`;
    const list = (ids,kind,base) => ids.map((id,i)=>row(id,r.locked.has(id)?'! 先接新路':`退${base+i+1} ${kind}`,red)).join('');
    return `<div style="padding:7px 9px;color:${count?red:'#52d8b0'};font-size:13px">${count?`主树退 ${r.main.length} · 升华退 ${r.asc.length}`:'无需洗点'}${r.changed.length?' · 改属性 '+r.changed.length:''}</div>` +
      (r.locked.size?'<div style="color:#ffcc87;padding:5px 9px">标 ! 的点现在退会断路。先接通新路，再用接续点单核对。</div>':'') +
      list(r.main,'主树',0) + list(r.asc,'升华',r.main.length) +
      r.changed.map((v,i)=>row(v.id,`改${i+1} ${v.a} → ${v.b}`,gold)).join('') +
      '<div style="padding:8px 9px;color:#aab;font-size:11px">按两档方案对比 · 只读，点击行定位。实际点法不同请用接续点单。</div>';
  };
  return me;
});
