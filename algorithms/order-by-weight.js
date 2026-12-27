/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14 */
/*
 * 宪法：只对给定点集排序，不增加点，不跨禁用点，不读用户存档。价值不代表实战强度。
 * 结构：类别表 → valueByClass 或对照评分 → orderWeight 逐轮最短通行代价（Dijkstra）、按比例选目标。
 * 功能预设：主树默认按类别；同分遵循设计稿顺序。续点时起点代表整片已点区。
 * 修改边界：选路、阶段条件和写回不在这里改；调整并列规则要保留数字节点回归。
 * 纯计算：点集定了之后的先后——按权重就近。
 * 每一步在「从已点区域能走到的目标」里取 V÷C 最高的（C＝该目标到已点集合的最低累计通行代价，每步重算；默认等代价＝步数）；并列按 goals 里写的先后。
 * 用户口径（2026-12-14）：「除非有非常重要的点要先去拿，否则这么近应该顺手拿的，还是要按权重算」——顺路的先拿，价值明显更高才绕远。
 * 价值 V 默认按类别查表（valueByClass，1214 晚「权重一次换到位」；用户原话「并不一定要逐点算出价值，而是看自然分类，再看玩家们
 * 有多么喜欢这个类型的点，用数据说话」）；原来的人定评分 goalValue 降为可选对照（bd_design.js route --value legacy）。
 * 点集不在这里定（整数规划或贪心给），只在这个点集内部走；去目标的路上经过的点（含别的目标）顺路点掉。
 *
 * goalValue(node)（人定评分，对照用）：node.t＝类型（2 基石、1 核心、3 专精／轮盘选项、其余小点），node.stats＝效果文本（按职业看到的那一行）；
 *   分＝基石 40／核心 30／专精 20／小点 10，加效果文本里最大百分数÷10（出处＝资料库《POE2-通用-天赋树点法顺序规划方法论》第二件①）。
 * valueByClass(node, isAttr)（默认）：按节点类别查 LIKED_BY_CLASS；isAttr＝是不是 +5 属性小点。
 *   没有数据的类别不分高低（同一个值），有数据的两类用数据给的数；同类目标价值相同，先后并列时谁近谁先。
 * orderWeight(start, adj, goals, valueOf, chosen, opts)：
 *   start＝职业起点；adj＝邻接；goals＝目标（按设计稿先后）；valueOf(id)＝目标的价值；chosen＝点集（不含起点）；
 *   opts.blocked＝可省，不许经过的点（别的职业起点）；
 *   opts.costOf(id)＝可省，点 id 的通行代价（1216 修：原来只数裸跳数，穿 11 个便宜属性点与穿 3 个贵点同价，
 *   会让属性走廊抢道；主树选路传入真实代价表，已点区域进入代价记 0。不传时等代价 1，即原来的步数）；
 *   opts.lit＝可省，一开始就算已点亮的点（续排：上一档的顺序定为前缀，只生长新增点，前缀不重排）。
 * 返回 { order, at, depth }：order＝点击序（点集里的点全在、各一次）；at＝每个目标排在第几点；
 *   depth＝挑中它那一步它离已点区域的最低通行代价（等代价时＝步数；路上顺路带到的目标按它被带上时算）。
 */
window.TreeAlgos = window.TreeAlgos || {};

/* 类别价值表：这一类点受玩家喜欢的程度。数值只有一个出处——项目 120802《002过程/121406-代价权重的统计求法.md》第一节
 * 「在路上被点的比例」（上版 0.5.5 的 382 份真人 BD；一个点正好在必经之路上时，真人有多大概率把它点了）。不在这里新编任何数。
 * 数据没给信息的类别如实写 null、basis 记「人定」——真人点了的基石／核心／珠宝孔在研究里一律被算成「目标」，
 * 所以「只是路过却顺手点掉的这类点」在数据里不存在（核心 0／184、珠宝孔 0／23），数据说不出它们之间谁更招人喜欢。
 * 研究里的 4 类自然分类（枢纽／其余 × 属性／其他小点：0.902／0.857／0.670／0.483）这里没用上，原因两条：
 * 「枢纽／其余」的成员名单不稳定（2 类解有 173 个和 509 个两种规模）、且是在上版树上聚的，现版 1.0 树上哪个点是枢纽没有数据；
 * 所以小点只用不依赖枢纽名单的「属性小点／其他小点」两行。人定的一处：没数据的几类与大点类同记 1，即大点类目标排在小点类目标前面——
 * 这是个高低方向（沿用原评分「基石／核心高于小点」的方向），不是数据给的数，差距大小未经校准；同类目标之间用不到它。 */
TreeAlgos.LIKED_BY_CLASS = [
  { cls: '基石', t: 2, liked: null, basis: '人定', why: '真人点了的基石在研究里一律算目标，这类点当目标有多受欢迎数据无信息' },
  { cls: '核心', t: 1, liked: null, basis: '人定', why: '真人点了的核心理由同上，当目标有多受欢迎数据无信息（当路过的点 0／184）' },
  { cls: '插槽/轮盘选项', t: 3, liked: null, basis: '人定', why: '研究没有单列这一类，它当目标有多受欢迎数据无信息' },
  { cls: '珠宝孔等没词条的点', liked: null, basis: '人定', why: '真人点了的珠宝孔一律算目标（当路过的点 0／23），数据无信息' },
  { cls: '属性小点', liked: 0.730, basis: '数据', why: '在路上被点的比例 11455／15692，95% 区间 0.723～0.737' },
  { cls: '其他小点', liked: 0.706, basis: '数据', why: '在路上被点的比例 13905／19685，95% 区间 0.700～0.713' },
];

/* 按类别查价值。node.t＝类型，node.stats＝效果文本（空的算「没词条的点」），isAttr＝是不是 +5 属性小点。
 * 返回 { cls, liked, value }：liked＝数据给的数（没有就是 null）；value＝排序实际用的数（liked 为 null 的记 1，见上）。
 * 属性与其他小点两个数的 95% 区间（0.723～0.737、0.700～0.713）刚好不重叠：数据只够说「属性小点略受欢迎」，差距很小。 */
TreeAlgos.valueByClass = function (node, isAttr) {
  node = node || {};
  const T = TreeAlgos.LIKED_BY_CLASS;
  const found = T.find(r => r.t === node.t)
    || (node.stats && !node.stats.length ? T.find(r => r.cls === '珠宝孔等没词条的点') : T.find(r => r.cls === (isAttr ? '属性小点' : '其他小点')));
  return { cls: found.cls, liked: found.liked, value: found.liked === null ? 1 : found.liked };
};

TreeAlgos.goalValue = function (node) {
  const base = { 2: 40, 1: 30, 3: 20 }[node.t];
  const value = base === undefined ? 10 : base;
  let pct = 0;
  for (const line of node.stats || []) for (const m of String(line).match(/\d+(?:\.\d+)?\s*%/g) || []) pct = Math.max(pct, parseFloat(m));
  return value + pct / 10;
};

TreeAlgos.orderWeight = function (start, adj, goals, valueOf, chosen, opts) {
  opts = opts || {};
  const blocked = opts.blocked || new Set();
  const root = String(start);
  const inSet = new Set([root]);              // 只在点集内部走
  for (const id of chosen) inSet.add(String(id));
  // 数字节点号作为对象键会被按数值重排；Set 才保留设计稿的并列优先序。
  const rank = new Set(goals.map(String));
  const lit = new Set([root]), order = [], at = {}, depth = {};
  for (const id of opts.lit || []) if (inSet.has(String(id))) lit.add(String(id));   // 续排：只接受点集内的已亮点
  const step = u => (adj[u] || []).filter(v => inSet.has(v) && !blocked.has(v));
  const costOf = typeof opts.costOf === 'function' ? opts.costOf : () => 1;
  for (;;) {
    // 从已点区域同时出发（已点区入口代价 0），求点集内部每个点到已点区域的最低累计通行代价与来路。
    // 点集只有百余点，线性取最小值的 Dijkstra 足够快且次序稳定：距离相同保留先遍历者，同分目标仍按 goals 原序。
    const prev = {}, dist = {}, done = new Set();
    for (const s of lit) { prev[s] = null; dist[s] = 0; }
    for (let n = 0; n < inSet.size; n++) {
      let u = null, bestD = Infinity;
      for (const id of inSet) if (!done.has(id) && id in dist && dist[id] < bestD) { bestD = dist[id]; u = id; }
      if (u === null) break;
      done.add(u);
      for (const v of step(u)) {
        if (done.has(v)) continue;
        const nd = bestD + (lit.has(v) ? 0 : costOf(v));
        if (!(v in dist) || nd < dist[v] - 1e-9) { dist[v] = nd; prev[v] = u; }
      }
    }
    let pick = null, best = -Infinity;
    for (const g of rank) {
      if (lit.has(g) || !(g in prev)) continue;
      const score = valueOf(g) / Math.max(dist[g], 1e-9);
      if (score > best + 1e-9) { best = score; pick = g; }        // 严格更高才换人；并列留着先写的那个
    }
    if (!pick) break;
    depth[pick] = dist[pick];
    const path = [];
    for (let x = pick; !lit.has(x); x = prev[x]) path.push(x);
    for (const x of path.reverse()) { lit.add(x); at[x] = order.push(x); }
  }
  // 目标都到手后点集里还有没排进去的（代价为 0 的点可能被求解器多选）：接在连得上它的位置
  for (const x of inSet) {
    if (lit.has(x) || blocked.has(x)) continue;
    const prev = {}, q = [...lit];
    for (const s of q) prev[s] = null;
    for (let h = 0; h < q.length; h++) for (const v of step(q[h])) if (!(v in prev)) { prev[v] = q[h]; q.push(v); }
    const trail = [];                       // 走不到（点集不连通）的不排，如实少掉
    for (let y = x; !lit.has(y) && y in prev; y = prev[y]) trail.push(y);
    for (const y of trail.reverse()) { lit.add(y); order.push(y); }
  }
  return { order, at, depth };
};
