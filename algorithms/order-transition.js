/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 纯计算：接续规划——开荒点完 → 洗点 → 毕业点法（重写方案第九节，用户 2026-12-08 新增需求）。
 * 从「现在已经点了一片」接着算：先点什么、哪些要洗、洗完再点什么。不碰网页元素。
 *
 * 规则（都有实机依据，不是自造）：
 *   点一个节点必须与已点区域相邻；每一步之后已点区域必须连到职业起点（1126 实机）；
 *   换路要先连通新路、再拆旧路（2026-12-08 实机）——所以只有「退了以后其余点仍连通」的点才能退；
 *   不退毕业点法里的点；费用只收在退点那一侧，这里只报「退几个点」，不报价。
 *
 * plan(current, target, starts, adj, remaining) →
 *   { steps:[{op:'add'|'remove', id, phase}], respec: 退点数 }   阶段 1＝接着点，2＝洗点，3＝补到毕业
 *   { stuck:true, reason }                                         算不出来时不出半截方案
 *   { steps:[], removable:[...], note }                            没给剩余点数：不建议洗点，只列可洗清单
 * current＝现在已点的集合；target＝毕业点法的集合；starts＝职业起点集合；adj＝邻接；
 * remaining＝还能点几个点（null 表示没输入）。
 */
window.TreeAlgos = window.TreeAlgos || {};

TreeAlgos.transition = function (current, target, starts, adj, remaining) {
  starts = new Set(starts);
  // 升华点不进这个算法（1126 实证：升华点是独立预算）。它们不在主树的连线里，认不出来的一律剔掉并单列
  const known = id => starts.has(id) || (adj[id] || []).length > 0;
  const skipped = [...new Set([...current, ...target])].filter(id => !known(id)).sort((a, b) => (+a) - (+b));
  const cur = new Set([...current].filter(id => known(id) && !starts.has(id)));
  const tgt = new Set([...target].filter(id => known(id) && !starts.has(id)));
  const keep = new Set([...cur].filter(id => tgt.has(id)));      // 两边都有的，不动
  const drop = new Set([...cur].filter(id => !tgt.has(id)));     // 已点但毕业点法里没有的：可洗
  const need = new Set([...tgt].filter(id => !cur.has(id)));     // 毕业点法里还没点的
  const has = id => cur.has(id);
  const step = (op, id, phase, out) => { out.push({ op, id, phase }); if (op === 'add') cur.add(id); else cur.delete(id); };

  // 从职业起点出发，只走已点的点，看已点的点是不是全都能到起点
  function connected() {
    const seen = new Set(starts);
    const q = [...starts];
    while (q.length) {
      const x = q.shift();
      for (const y of (adj[x] || [])) if (has(y) && !seen.has(y)) { seen.add(y); q.push(y); }
    }
    for (const id of cur) if (!seen.has(id)) return false;
    return true;
  }
  function removalKeepsConnected(id) {
    cur.delete(id);
    const ok = connected();
    cur.add(id);
    return ok;
  }
  // 已点区域（含起点）多源扩散，只经过「毕业点法里的点和已点且要保留的点」，不经过等着要退的点。
  // 返回每个毕业点法里还没点的节点：要走几步、经过哪些点
  function routes() {
    const prev = {}, dist = {}, q = [];
    for (const s of starts) { dist[s] = 0; prev[s] = null; q.push(s); }
    for (const id of cur) if (!drop.has(id)) { dist[id] = 0; prev[id] = null; q.push(id); }
    for (let i = 0; i < q.length; i++) {
      const x = q[i];
      for (const y of (adj[x] || [])) {
        if (y in dist || !(tgt.has(y) || (cur.has(y) && !drop.has(y)))) continue;
        dist[y] = dist[x] + 1; prev[y] = x; q.push(y);
      }
    }
    const out = {};
    for (const t of need) if (t in dist && dist[t] > 0) {
      const path = []; let x = t;
      while (x !== null && !cur.has(x) && !starts.has(x)) { path.push(x); x = prev[x]; }   // 一碰到已点区域或起点就停
      if (x !== null) out[t] = path.reverse();
    }
    return out;
  }
  const sorted = s => [...s].sort((a, b) => (+a) - (+b));

  if (!connected()) return { stuck: true, reason: '现状的已点区域自己就不连通，先在页面上把已点理顺' };
  if (!drop.size && !need.size) return { steps: [], respec: 0, skipped };
  if (remaining === null || remaining === undefined) {
    // 没给剩余点数：不主动建议洗点。点数够的话多出来的点不碍事，洗不洗是取舍不是必需
    const removable = sorted(drop).filter(removalKeepsConnected);
    return { steps: [], removable, removableTotal: drop.size, skipped, note: drop.size ? '这些点不在毕业点法里，可以洗；给不出剩余点数，不建议洗' : '' };
  }
  let budget = remaining;
  if (budget + drop.size < need.size) {
    return { stuck: true, reason: `点数不够：还差 ${need.size} 点，就算把 ${drop.size} 个可洗的点全退了也只有 ${budget + drop.size} 点` };
  }
  const steps = [];
  let phase = 1, guard = need.size * 4 + drop.size + cur.size + 8;
  while (need.size) {
    if (guard-- <= 0) return { stuck: true, reason: '循环没有收敛' };
    const r = routes();
    const reach = Object.keys(r);
    if (!reach.length) return { stuck: true, reason: '毕业点法里还有点够不着：中间隔着只能先退的点，或两边挂在不同起点上' };
    // 每一波取离已点区域最近的；一样近时节点号小的先
    reach.sort((a, b) => (r[a].length - r[b].length) || ((+a) - (+b)));
    const t = reach[0], path = r[t];
    if (path.length <= budget) {                       // 点数够：沿这条路一路点过去（每一步都紧挨着已点的部分）
      for (const id of path) { step('add', id, phase, steps); need.delete(id); budget--; }
      continue;
    }
    // 点数不够：先洗点腾出点数。只能退「退了以后其余点仍连通」的，节点号小的先
    const cand = sorted(drop).filter(removalKeepsConnected);
    if (!cand.length) return { stuck: true, reason: '要点的新路被旧路挡住，而旧路现在还不能退（退了会断连）：需要人工调整' };
    step('remove', cand[0], 2, steps); drop.delete(cand[0]); budget++; phase = 3;
  }
  // 毕业点法已全部点上。还留着的旧点全部退掉，终态正好等于毕业点法
  while (drop.size) {
    const cand = sorted(drop).filter(removalKeepsConnected);
    if (!cand.length) return { stuck: true, reason: '有旧点退不掉（退了会断连）', leftover: sorted(drop) };
    for (const id of cand) { step('remove', id, 2, steps); drop.delete(id); }
  }
  return { steps, respec: steps.filter(s => s.op === 'remove').length, skipped };
};
