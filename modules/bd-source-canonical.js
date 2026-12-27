/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 页面认得的 BD 文件格式之一：规范构筑（数据真源目录 store/builds/ 的形态，或单个构筑排成的列表）。
 * 纯计算：不碰网页元素、不读浏览器存储。Python 转换器为准，这里是它的浏览器版，
 * 只做「拖进文件即时看」；建页时两份对同一批样例逐字段比对（方案 4.5）。
 * 档位＝{profile, name, order, alt}：profile 档位名（'Campaign' 档用来打底子），order 已点节点的先后。
 */
Trees.source('build-canonical', {
  detect: o => (!!o && o.kind === 'builds' && Array.isArray(o.passive)) ||
               (Array.isArray(o) && o.length > 0 && !!o[0] && o[0].kind === 'build'),
  // 同一档位只取第一个变体
  toProfiles: o => {
    const list = Array.isArray(o) ? o : o.passive, seen = new Set(), out = [];
    for (const b of list) {
      const key = (b.profile == null ? b.name : b.profile);
      if (b.tree !== 'passive' || seen.has(key)) continue;
      seen.add(key);
      out.push({ profile: b.profile, name: b.profile, order: b.nodes.slice(), alt: [], ...(b.ascendancy ? { ascendancy: b.ascendancy } : {}) });
    }
    return out;
  },
});
