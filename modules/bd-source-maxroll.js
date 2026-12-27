/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 页面认得的 BD 文件格式之一：Maxroll 导出件。纯计算，同 bd-source-canonical.js 的约定。
 * 每个档位取第一个变体。点法历史重放：单项是点了一下，对象项是一次批量加减（先减后加）。
 * alt＝这一档的终态集合，仅当 order 为空时拿来走算法。
 * 契约：升华与属性优先取档内值；缺省继承顶层，明确 null 则不继承。
 */
Trees.source('build-maxroll', {
  detect: o => Array.isArray(o && o.profiles) && o.profiles.length > 0,
  toProfiles: o => {
    // 点法历史里夹着职业起点，起点不是可点的天赋——留给页面在建档时剔除，这里照实重放（与 Python 转换器一致）
    const histOrder = pr => {
      const seq = [];
      for (const x of ((pr.passives && pr.passives.variants && pr.passives.variants[0]) ? pr.passives.variants[0].history : []) || []) {
        if (x && typeof x === 'object') {
          for (const v of (x.remove || [])) { const s = String(v); const i = seq.indexOf(s); if (i >= 0) seq.splice(i, 1); }
          for (const v of (x.add || [])) { const s = String(v); if (seq.indexOf(s) < 0) seq.push(s); }
        } else { const s = String(x); if (seq.indexOf(s) < 0) seq.push(s); }
      }
      return seq;
    };
    // class＝这份 BD 的职业（文件顶层写，或某一档自己写）：页面按它决定「按职业切换」的节点显示哪一行。没写就不带这个键
    return o.profiles.map(p => {
      const v0 = (p.passives && p.passives.variants && p.passives.variants[0]) || {};
      const out = { profile: p.name, name: p.name, order: histOrder(p), alt: (v0.nodes || []).map(String) };
      const cls = p.class || o.class;
      if (typeof cls === 'string' && cls) out.class = cls;
      // ascendancy＝这一档的升华（Maxroll 写的是编号，如 Sorceress3；页面按建页数据换成名字）。升华点就夹在 history 里，靠节点号认
      const asc = Object.hasOwn(p, 'ascendancy') ? p.ascendancy : o.ascendancy;   // 这一档自己写，或整份 BD 顶层写
      if (typeof asc === 'string' && asc) out.ascendancy = asc;
      if (asc === null) out.ascendancy = null;
      const attrs = Object.hasOwn(p, 'attrs') ? p.attrs : o.attrs;
      if (attrs && typeof attrs === 'object') out.attrs = attrs;
      return out;
    });
  },
});
