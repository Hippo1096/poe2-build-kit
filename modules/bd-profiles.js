/* AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-15 */
/* 宪法：阶段只继承未指定的设置；明确写 null 就清空。绝不把洗点视图写进点法。
 * 结构：分辨逐档模式 → 投影为原有单档输入 → 拼接为一个多档文件。
 * 功能预设：无覆盖时走旧接口；每档升华、属性独立，主树和升华仍沿用原校验器。
 * 修改边界：只转换数据，不写文件、不求解、不碰页面。
 * [BLUEPRINT-MODULE]
 * 提供：split、merge
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({name:'bd-profiles', api:1, gives:['split','merge'], inject:{}, listens:[], emits:[]}, function (ctx) {
  const me = {};
  me.split = function (design) {
    const list = design.profiles || [];
    if (!list.some(p => Object.hasOwn(p,'ascendancy') || Object.hasOwn(p.route || {},'attrs'))) return null;
    return list.map(p => {
      const { ascendancy, route, ...profile } = p;
      const local = route ? { ...route } : { ...design.route };
      if (!Object.hasOwn(local, 'attrs') && design.route?.attrs) local.attrs = design.route.attrs;
      return { ...design, route: local, ascendancy: Object.hasOwn(p,'ascendancy') ? ascendancy : design.ascendancy, profiles:[profile] };
    });
  };
  me.merge = function (design, parts) {
    const profiles = parts.map(part => ({ ...part.profiles[0], ascendancy:part.ascendancy || null, attrs:part.attrs || null }));
    return { name: design.name || '自定义BD', ...(design.class ? {class:design.class} : {}), profiles };
  };
  return Object.freeze(me);
});
