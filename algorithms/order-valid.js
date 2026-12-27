/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 纯计算：合法点击序、点法顺序缺失时的算法生成。出处＝资料库《POE2-通用-天赋树点法顺序规划方法论》。
 * 不碰网页元素、不读浏览器存储，所以能在 Node 里测试。
 */
window.TreeAlgos = window.TreeAlgos || {};

/* 一份点法在当前版本的树上成不成立：每个点都应能从职业起点、沿着这份点法自己的点走到。
   走不到的点＝这份点法不是给这棵树写的（换版本后同一个节点号指向别处的节点）。返回走不到的点，空数组＝成立。
   seq＝点法（节点号）；starts＝职业起点（数组或集合）；adj＝邻接 */
TreeAlgos.unreachable = function (seq, starts, adj) {
  const inSet = new Set(seq.map(String)), seen = new Set(), q = [];
  for (const h of starts) { const s = String(h); if (!seen.has(s)) { seen.add(s); q.push(s); } }
  while (q.length) for (const y of adj[q.pop()] || []) if (inSet.has(String(y)) && !seen.has(String(y))) { seen.add(String(y)); q.push(String(y)); }
  return [...inSet].filter(id => !seen.has(id));
};

/* 合法点击序：从职业起点沿最终集合逐点扩张，同一批可点的里面按作者原来的先后优先。
   直接重排作者顺序会留下「被洗掉的点占过位」的断档（首点不是 1，1125 实证）。
   seq＝作者的顺序；base＝已点好的底子（开荒档＋用户已点），直接视为已占据；starts＝职业起点；adj＝邻接。 */
TreeAlgos.validOrder = function (seq, base, starts, adj) {
  const idx = {}; seq.forEach((id, i) => idx[id] = i);
  const inSet = new Set(seq), order = [], alloc = new Set(), frontier = new Set();
  // 入口自动探测：哪个职业起点的邻居落在这一档的集合里（Maxroll 的 class 字段是内部码，不可靠）
  let hub = null;
  for (const h of starts) { if ((adj[h] || []).some(x => inSet.has(x))) { hub = h; break; } }
  if (hub) alloc.add(hub);
  for (const id of seq) if (base.has(id)) alloc.add(id);
  if (!alloc.size && seq.length) alloc.add(seq[0]);
  for (const a of alloc) (adj[a] || []).forEach(x => { if (inSet.has(x) && !alloc.has(x)) frontier.add(x); });
  while (frontier.size) {
    let best = null, bi = 1e9;
    for (const x of frontier) { if (idx[x] < bi) { bi = idx[x]; best = x; } }
    frontier.delete(best); order.push(best); alloc.add(best);
    (adj[best] || []).forEach(x => { if (inSet.has(x) && !alloc.has(x)) frontier.add(x); });
  }
  seq.forEach(id => { if (!alloc.has(id)) order.push(id); });   // 兜底：理论不连通的残余按原序
  return order;
};

/* 点法顺序缺失时的算法生成（真方法移植自 112201 异界树项目，禁简化版）。
   ①价值 V＝类型基础分（基石 40／核心 30／专精 20／小点 10）＋强度微调（效果里最大百分数÷10）
   ②最简通路＝终端两两最短路逐步并起来，再剪掉只连一个非终端的枝
   ③多波次：每波取 V÷C 最高的目标（C＝到已点集合的动态步数），沿树点亮到它
   terminals＝这一档的终态集合；hubId＝职业起点；adj＝邻接；nodes＝节点表（要类型 t 与效果 s）。 */
TreeAlgos.computeOrderAlgo = function (terminals, hubId, adj, nodes) {
  const bfsAll = (src) => {
    const d = { [src]: 0 }, prev = { [src]: null }, q = [src];
    while (q.length) { const x = q.shift(); for (const y of (adj[x] || [])) { if (!(y in d)) { d[y] = d[x] + 1; prev[y] = x; q.push(y); } } }
    return [d, prev];
  };
  const terms = [...new Set([hubId, ...terminals])];
  const dists = {}; for (const t of terms) dists[t] = bfsAll(t)[0];
  // ② 最简通路：逐步并入
  const inT = new Set([hubId]), rest = new Set(terms); rest.delete(hubId);
  const te = new Set();
  while (rest.size) {
    let best = null;
    for (const a of inT) for (const b of rest) { const dv = dists[a][b] ?? 1e9; if (!best || dv < best[0]) best = [dv, a, b]; }
    const [, a, b] = best;
    const prev = bfsAll(b)[1];
    let x = a; const path = [];
    while (x != null) { path.push(x); x = prev[x]; }
    for (let i = 0; i < path.length - 1; i++) te.add([path[i], path[i + 1]].sort().join('|'));
    inT.add(b); rest.delete(b);
  }
  // 剪枝：只连一个非终端的枝反复去掉
  const tset = new Set(terms);
  let eList = [...te].map(e => e.split('|'));
  const deg = {};
  eList.forEach(([a, b]) => { deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; });
  let changed = true;
  while (changed) {
    changed = false;
    for (const v of Object.keys(deg)) {
      if (deg[v] === 1 && !tset.has(v)) {
        const ei = eList.findIndex(([a, b]) => a === v || b === v);
        if (ei >= 0) { const [a, b] = eList[ei]; eList.splice(ei, 1); const o = a === v ? b : a; deg[o] = (deg[o] || 1) - 1; deg[v] = 0; changed = true; }
      }
    }
  }
  const tadj = {};
  eList.forEach(([a, b]) => { (tadj[a] = tadj[a] || []).push(b); (tadj[b] = tadj[b] || []).push(a); });
  // ① 价值
  const PBASE = { 2: 40, 1: 30, 3: 20, 0: 10 };
  const strength = (id) => {
    let best = 0;
    for (const s of (nodes[id].s || [])) { for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*%/g)) best = Math.max(best, parseFloat(m[1])); }
    return Math.min(best, 100);
  };
  const V = {}; for (const t of terminals) V[t] = (PBASE[nodes[t].t] ?? 10) + Math.round(strength(t) / 10);
  // 树距
  const distT = { [hubId]: 0 }; { const q = [hubId]; while (q.length) { const x = q.shift(); for (const y of (tadj[x] || [])) { if (!(y in distT)) { distT[y] = distT[x] + 1; q.push(y); } } } }
  // ③ 多波次生长
  const lit = new Set([hubId]), order = [], pending = new Set(terminals);
  const pathToLit = (t) => {
    const prev = { [t]: null }, q = [t];
    while (q.length) {
      const x = q.shift();
      if (lit.has(x)) { const p = []; let y = x; while (y != null) { p.push(y); y = prev[y]; } return p; }
      for (const y of (tadj[x] || [])) { if (!(y in prev)) { prev[y] = x; q.push(y); } }
    }
    return [t];
  };
  while (pending.size) {
    let best = null;
    for (const t of pending) {
      const path = lit.has(t) ? [t] : pathToLit(t);
      const cc = path.filter(x => !lit.has(x)).length;
      const r = (V[t] || 10) / Math.max(cc, 1);
      if (!best || r > best[0]) best = [r, t, path];
    }
    const [, t, path] = best;
    for (const x of path) { if (!lit.has(x)) { lit.add(x); order.push(x); } }
    pending.delete(t);
  }
  for (const x of terminals) if (!lit.has(x)) order.push(x);
  return order;
};
