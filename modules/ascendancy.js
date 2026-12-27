/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13 */
/*
 * 模块：ascendancy —— 升华节点随 BD 的升华职业显示。
 * 升华节点在建页时装进节点表（带 asc＝升华英文名），各组在树的外围，默认全部隐藏。
 * 这里只做一件事：按正在看的那一档 BD 写的升华（LASC），只留那一组，其余整批隐藏（交给底图模块的 setHidden，连线一并藏）。
 * 换角色不能看到别人的升华：BD 没写升华时一组都不显示，也不沿用上一份 BD 的升华。
 * 档位写了升华职业但点法里没有升华点的，照样显示这一组（只是上面没有已点的标记）。
 * 自己没有节点的升华（深渊巫妖）借用另一组的图（巫妖）：借哪一组由建页数据里的 ascAlias 给。
 *
 * [BLUEPRINT-MODULE] 自述（与下面清单的一致性由 tests/audit.js 核对；改一处必须同时改另一处）
 * 提供：cur、followBd
 * 需要：page（ascGroup）；viewer（byId、setHidden）；bd-layers（curLayer、LASC）；search（optional）
 * 监听：无
 * 发：无
 */
Trees.module({
  name: 'ascendancy',
  gives: ['cur', 'followBd'],
  inject: { page: ['ascGroup'], viewer: ['byId', 'setHidden'], 'bd-layers': ['curLayer', 'LASC'], search: 'optional' },
  listens: [],
  emits: [],
}, function (ctx) {
  const me = {};
  const byId = ctx.viewer.byId;
  const groups = {};                                    // 升华英文名 → 这一组的节点号
  for (const id in byId) if (byId[id].asc) (groups[byId[id].asc] = groups[byId[id].asc] || []).push(id);
  me.cur = null;                                        // 现在显示哪个升华；null＝一个都不显示
  let ready = false;                                    // 开页面第一轮还没应用过
  function apply(name) {
    const show = ctx.page.ascGroup(name);   // 借组的升华归到借来的那一组：归组只由页面模块定
    const hide = [];
    for (const g in groups) if (g !== show) hide.push(...groups[g]);
    ctx.viewer.setHidden(hide);
    me.cur = name;
    if (ctx.search) ctx.search.updateCount();   // 计数元素要等全部模块装完才有，所以 search 按可选处理
  }
  me.followBd = function () {
    // 正在看的那一档写了升华就用它的；那一档没写，就看别的档有没有写；都没写就一组都不显示
    const cur = ctx['bd-layers'].curLayer;
    const first = Object.keys(ctx['bd-layers'].LASC || {})[0];
    const k = Object.hasOwn(ctx['bd-layers'].LASC || {},cur) ? cur : first;
    const name = k ? ctx['bd-layers'].LASC[k] : null;
    if (name === me.cur && ready) return false;   // 开页面第一轮必须应用一次：开机默认和「一组都不显示」同为空，不能当成没变化
    ready = true;
    apply(name);
    return true;
  };
  ctx.onReady(() => me.followBd());   // 开页面：浏览器里记着带升华的 BD 就按它的

  return me;
});
