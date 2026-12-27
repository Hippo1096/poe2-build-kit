/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13 */
/*
 * 模块：class-switch —— 按职业／按升华切换的节点：按加载的 BD，决定这类节点显示哪一行。
 * 有的位置几个职业共用，游戏里按职业显示不同的一行（决斗者与佣兵共用的起点右出口：决斗者看到攻击伤害，佣兵看到投射物伤害）。
 * 各职业的版本在建页时挂在节点的 v 上（职业名 → [名字, 词条]）；按升华切换的挂在 va 上（升华名 → [名字, 词条]，
 * 1.0 只有巫妖一组：角色选了深渊巫妖时换成另一行）。这里只做一件事：换掉节点上的 n 与 s。
 * 悬停、搜索、顺序面板、导出都读节点上的 n 与 s，所以换一处全都跟着变。
 * 职业与升华只从加载的 BD 来：正在看的那一档写了就用它的；那一档没写，就看别的档有没有写；都没写就显示天赋表里的默认一行。
 * 加载 BD、换正在看的档时由档位模块来喊 followBd。顶栏不设职业下拉（1213 用户定：点上的详情按 BD 展示，手动选职业没用）。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：cls、asc、followBd
 * 需要：viewer（byId、setStartIcon）；bd-layers（curLayer、LCLASS、LASC）；search（optional）；seqpanel（optional）
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'class-switch',
  gives: ['cls', 'asc', 'followBd'],
  inject: { viewer: ['byId', 'setStartIcon'], 'bd-layers': ['curLayer', 'LCLASS', 'LASC'], search: 'optional', seqpanel: 'optional' },
  listens: [],
  emits: [],
}, function (ctx) {
  const me = {};
  const byId = ctx.viewer.byId;
  // 天赋表里的默认一行：BD 没写职业与升华时换回去
  const base = {};
  for (const id in byId) if (byId[id].v || byId[id].va) base[id] = { n: byId[id].n, s: byId[id].s.slice() };
  me.cls = null;                                    // 现在按哪个职业看；null＝BD 没写职业，各节点显示默认一行
  me.asc = null;                                    // 现在按哪个升华看；null＝BD 没写升华
  function apply(cls, asc) {
    for (const id in base) {
      const v = (cls && byId[id].v && byId[id].v[cls]) || (asc && byId[id].va && byId[id].va[asc]);
      byId[id].n = v ? v[0] : base[id].n;
      byId[id].s = v ? v[1].slice() : base[id].s.slice();
    }
    me.cls = cls;
    me.asc = asc;
    if (ctx.viewer.setStartIcon) ctx.viewer.setStartIcon(cls);   // 入口头像跟着当前职业换（1220 用户令「放个职业图标」）
    if (ctx.seqpanel) ctx.seqpanel.renderSeq(ctx['bd-layers'].curLayer);   // 顺序面板里的名字是画上去时抄的，重画一遍
    if (ctx.search) ctx.search.updateCount();   // 计数元素要等全部模块装完才有，所以 search 按可选处理
  }
  // 正在看的那一档写了就用它的；那一档没写，就看别的档有没有写
  function pick(map) {
    const cur = ctx['bd-layers'].curLayer;
    const k = map[cur] ? cur : Object.keys(map)[0];
    return (k ? map[k] : null) || null;
  }
  me.followBd = function () {
    const c = pick(ctx['bd-layers'].LCLASS || {}), a = pick(ctx['bd-layers'].LASC || {});
    if (c === me.cls && a === me.asc) return false;
    apply(c, a);
    return true;
  };
  ctx.onReady(() => me.followBd());   // 开页面：浏览器里记着带职业的 BD 就按它的

  return me;
});
