/* AI-Provenance: ZCode Hippo1096 [07B1F500] | gpt-6.3-astra | 2026-12-16 */
/* 宪法：转换天赋并透传技能推荐，不猜职业、不添加升华点、不吞失效编号，不修改源对象。
 * 结构：官方树建立双向索引 → 网页逐档拆分主树与升华 / 游戏逐档反查节点 → 交回既有校验器。
 * 功能预设：当前版本、同一职业、逐点历史；技能推荐只做形状校验与原样透传。游戏文件按参数顺序合并。
 * 修改边界：不读写文件，不模拟伤害，不恢复原稿没有记录的属性、装备或选路意图。
 * [BLUEPRINT-MODULE]
 * 提供：fromWeb、fromGame
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({name:'bd-exchange', api:1, gives:['fromWeb','fromGame'], inject:{}, listens:[], emits:[]}, function (ctx) {
  const me = {};
  function index(tree) {
    const ids = new Map(), classes = new Map();
    for (const [key,n] of Object.entries(tree.nodes)) {
      if (!n.id) continue;
      if (ids.has(n.id)) throw Error(`官方节点编号不唯一：${n.id}`);
      ids.set(n.id,Number(key));
    }
    for (const c of tree.classes) for (const a of c.ascendancies || []) {
      if (a.name && a.id) classes.set(a.id,{...a,cls:c.name});
    }
    return {ids,classes};
  }
  function safeName(s) {
    if (typeof s !== 'string' || !s.trim() || /[\\/:*?"<>|\x00-\x1f]|[ .]$/.test(s)) throw Error(`无效的 BD 或阶段名：${s}`);
    return s;
  }
  function unique(names) {
    if (new Set(names.map(s=>safeName(s).toLowerCase())).size !== names.length) throw Error('档名不能重复');
  }
  function cleanSkills(value, label) {
    if (value == null) return [];
    if (!Array.isArray(value)) throw Error(`${label}：skills 须为数组`);
    return value.map((s,i) => {
      if (!s || typeof s.id !== 'string' || !s.id) throw Error(`${label}：第 ${i+1} 个技能缺少 id`);
      if (s.support_skills != null && (!Array.isArray(s.support_skills) || !s.support_skills.every(q => (typeof q === 'string' && q) || (q && typeof q.id === 'string' && q.id))))
        throw Error(`${label}：技能 ${s.id} 的 support_skills 形状无效`);
      if (s.additional_text != null && typeof s.additional_text !== 'string') throw Error(`${label}：技能 ${s.id} 的 additional_text 须为字符串`);
      return JSON.parse(JSON.stringify(s));
    });
  }
  me.fromWeb = function (web, tree) {
    const {classes} = index(tree);
    const name = safeName(web.name), cls = web.class;
    if (!cls || !web.profiles?.length) throw Error('网页稿须有职业和档位');
    unique(web.profiles.map(p=>p.name));
    const profiles = web.profiles.map(p => {
      const variants = p.passives?.variants, h = variants?.[0]?.history;
      if (p.class && p.class !== cls) throw Error('不可混合职业');
      if (variants?.length !== 1 || !Array.isArray(h) || !h.length || !h.every(Number.isSafeInteger))
        throw Error(`${p.name}：只支持单变体数字点序，增删历史请先还原`);
      if (new Set(h).size !== h.length) throw Error(`${p.name}：重复节点`);
      const raw = Object.hasOwn(p,'ascendancy') ? p.ascendancy : web.ascendancy;
      const asc = [...classes.values()].find(a=>a.cls===cls && (a.name===raw || a.id===raw));
      if (raw != null && !asc) throw Error(`${p.name}：职业与升华不符 ${raw}`);
      const main = [], extra = [];
      for (const id of h) {
        const n = tree.nodes[id];
        if (!n?.id) throw Error(`${p.name}：节点 ${id} 无官方编号`);
        if (!n.ascendancyId) main.push(id);
        else if (n.ascendancyId === asc?.id) extra.push(id);
        else throw Error(`${p.name}：升华节点 ${id} 与本档不符`);
      }
      return {name:p.name,passives:{variants:[{history:main}]},route:{attrs:Object.hasOwn(p,'attrs')?p.attrs:web.attrs},
        skills:cleanSkills(p.skills,p.name),ascendancy:asc ? {name:asc.name,history:extra,budget:8} : null};
    });
    return {name,class:cls,profiles};
  };
  me.fromGame = function (builds, tree) {
    if (!builds.length) throw Error('没有游戏文件');
    const {ids,classes} = index(tree);
    const names = builds.map(b=>safeName(b.name)); unique(names);
    const prefix = names[0].slice(0,names[0].lastIndexOf('-')+1);
    const common = prefix && names.every(n=>n.startsWith(prefix) && n.length>prefix.length) ? prefix : '';
    let cls;
    const profiles = builds.map(b => {
      const asc = classes.get(b.ascendancy);
      if (!asc || (cls && asc.cls!==cls)) throw Error(`${b.name}：升华标识失效或混合职业`);
      cls = asc.cls;
      if (!Array.isArray(b.passives) || !b.passives.length) throw Error(`${b.name}：缺少天赋`);
      const history = b.passives.map(p=>{
        const id = ids.get(p?.id);
        if (id === undefined) throw Error(`${b.name}：未知编号 ${p?.id}`);
        const owner = tree.nodes[id].ascendancyId;
        if (owner && owner!==asc.id) throw Error(`${b.name}：节点 ${id} 升华冲突`);
        return id;
      });
      if (new Set(history).size!==history.length) throw Error(`${b.name}：重复点`);
      return {name:b.name.slice(common.length),ascendancy:asc.name,passives:{variants:[{name:'v1',history}]},skills:cleanSkills(b.skills,b.name)};
    });
    return {name:common ? common.slice(0,-1) : cls,class:cls,profiles};
  };
  return Object.freeze(me);
});
