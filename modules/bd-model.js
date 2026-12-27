/* AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16 */
/* 宪法：模型层只校验结构与引用，不改设计、不计算收益、不读取外部文件。
 * 结构：识别 schemaVersion → 校验 BD 基本信息与阶段 → 校验装备段及组合引用。
 * 功能预设：v1 旧稿原样兼容；v2 可携带装备段；equipmentOf 同时接受独立装备输入。
 * 修改边界：新字段先加可选校验，禁止为统一模型强迫旧设计稿迁移。
 * [BLUEPRINT-MODULE]
 * 提供：validate、equipmentOf
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({name:'bd-model', api:1, gives:['validate','equipmentOf'], inject:{}, listens:[], emits:[]}, function (ctx) {
  const me = {};
  function validateEquipment(spec, label) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw Error(`${label}：装备段必须是对象`);
    for (const key of ['price_snapshot','items','bundles','scenarios']) {
      if (!spec[key] || typeof spec[key] !== 'object') throw Error(`${label}：装备段缺少 ${key}`);
    }
    if (!Array.isArray(spec.items) || !spec.items.length) throw Error(`${label}：装备 items 不能为空`);
    const ids = spec.items.map(x => x && x.id);
    if (ids.some(x => typeof x !== 'string' || !x) || new Set(ids).size !== ids.length) throw Error(`${label}：装备 id 缺失或重复`);
    const known = new Set(ids);
    for (const [name, bundle] of Object.entries(spec.bundles)) {
      if (!bundle || !Array.isArray(bundle.items)) throw Error(`${label}：组合 ${name} 缺少 items`);
      const unknown = bundle.items.filter(x => !known.has(x));
      if (unknown.length) throw Error(`${label}：组合 ${name} 引用未知装备 ${unknown.join('、')}`);
    }
    return spec;
  }
  me.validate = function (design) {
    if (!design || typeof design !== 'object' || Array.isArray(design)) throw Error('设计稿必须是对象');
    const version = design.schemaVersion ?? 1;
    if (![1,2].includes(version)) throw Error(`不支持的设计稿 schemaVersion：${version}`);
    if (version === 2) {
      if (typeof design.name !== 'string' || !design.name.trim()) throw Error('v2 设计稿缺少 name');
      if (typeof design.class !== 'string' || !design.class.trim()) throw Error('v2 设计稿缺少 class');
      if (!Array.isArray(design.profiles) || !design.profiles.length) throw Error('v2 设计稿缺少 profiles');
      const names = design.profiles.map(p => p && p.name);
      if (names.some(x => typeof x !== 'string' || !x.trim()) || new Set(names).size !== names.length) throw Error('v2 阶段名缺失或重复');
      if (design.equipment != null) validateEquipment(design.equipment, design.name);
    }
    return design;
  };
  me.equipmentOf = function (input) {
    if (input && input.equipment != null) return validateEquipment(input.equipment, input.name || '设计稿');
    return validateEquipment(input, '装备输入');
  };
  return Object.freeze(me);
});
