/* AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16 */
/* 宪法：导出只组装既有设计结果，不改选路、不补天赋、不验证技能强度；缺编号必须报错。
 * 结构：分档递归 → 校验与职业标识 → 数字节点映射为官方字符串 → 生成并回读 .build。
 * 功能预设：宿主注入页面服务与文件能力；模块本身不选路、不读设计稿、不访问游戏目录。
 * 修改边界：输出契约变更须先更新往返专项；多档未升华职业标识只在方向唯一时借用。
 * [BLUEPRINT-MODULE]
 * 提供：exportBuild
 * 需要：无
 * 监听：无
 * 发：无
 */
Trees.module({name:'bd-exporter', api:1, gives:['exportBuild'], inject:{}, listens:[], emits:[]}, function (ctx) {
  const me = {};
  me.exportBuild = function (host, design, passive, out) {
    const {fs, path, ROOT, GGG_TREE, die} = host;
    const parts = host.profileParts(design);
    if (parts) {
      if (parts.length > 1 && out && /[.]build$/i.test(out)) die('多档 .build 请指定目录，不能覆盖同一个文件');
      const names = parts.map(d => d.profiles[0].name?.trim().toLowerCase());
      if (names.some(n => !n) || new Set(names).size !== names.length) die('分档导出需要不同的非空档名');
      if (host.checkPassive(design, {passive})) die('档位校验未通过，未导出');
      const namesForGame = new Set(parts.filter(p => p.ascendancy)
        .map(p => host.ascendancyOf(p, passive, []).name));
      if (parts.some(p => !p.ascendancy) && namesForGame.size !== 1)
        die('未升华档没有唯一的游戏升华标识；请指定目标升华名，history 留空');
      const [planned] = namesForGame;
      for (const part of parts) {
        const gamePart = part.ascendancy ? part : { ...part, ascendancy: { name: planned, history: [] } };
        me.exportBuild(host, gamePart, passive, out);
      }
      return;
    }
    let tree;
    try { tree = JSON.parse(fs.readFileSync(GGG_TREE, 'utf8')); }
    catch (e) { die(`读不了官方树 ${GGG_TREE}：${e.message}`); return; }
    const table = {};
    for (const [k, n] of Object.entries(tree.nodes)) if (n.id) table[k] = n.id;
    const errs = [];
    const asc = host.ascendancyOf(design, passive, errs);
    const ascHist = asc ? host.resolveAscHistory(design, asc, errs, design.class) : [];
    const bd = host.buildBd(design, passive.nodes, passive.ascendancy, errs, design.class, ascHist, asc && asc.name);
    if (errs.length) { errs.forEach(e => console.error('  ✗ ' + e)); process.exit(1); }
    if (!bd.profiles.length) die('设计稿里没有主树档位，没有可导出的点');
    const classIds = [];
    for (const c of tree.classes || []) for (const a of c.ascendancies || []) if (bd.ascendancy && a.name === bd.ascendancy) classIds.push(a.id);
    const pointIds = [...new Set((ascHist || []).map(k => tree.nodes[k] && tree.nodes[k].ascendancyId).filter(Boolean))];
    if (classIds.length > 1 || (pointIds.length > 1) || (classIds.length && pointIds.length && classIds[0] !== pointIds[0])) die(`升华的游戏写法定不下来：按英文名「${bd.ascendancy}」查到 ${classIds.join('、')}，升华点属于 ${pointIds.join('、')}`);
    const ascId = pointIds[0] || classIds[0] || '';
    const single = out && /\.build$/i.test(out);
    const dir = single ? path.dirname(out) : (out || path.join(ROOT, 'out'));
    const missing = {};
    let written = 0;
    bd.profiles.forEach(p => {
      const ids = [], miss = [];
      for (const k of p.passives.variants[0].history) {
        const id = table[k];
        if (id) { if (!ids.includes(id)) ids.push(id); } else miss.push(k);
      }
      if (miss.length) missing[p.name] = miss;
      const name = `${design.name || '自定义BD'}-${p.name}`;
      if (/<\/>/.test(name)) die(`档名里有 </>（游戏会当字面显示）：${name}`);
      const file = single ? out : path.join(dir, `${name}.build`);
      const data = { name, author: 'zcode', ascendancy: ascId, passives: ids.map(id => ({ id })), skills: p.skills || [], inventory_slots: [] };
      const text = JSON.stringify(data, null, 2) + '\n';
      if (text.includes('</>') || (text.match(/{/g) || []).length !== (text.match(/}/g) || []).length) die(`写出的内容不合规范：${file}`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text, 'utf8');
      const back = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (back.passives.length !== ids.length || back.ascendancy !== ascId) die(`写完回读对不上：${file}`);
      written++;
      console.log(`.build：${file}（${ids.length} 点${ascHist.length ? `，其中升华 ${ascHist.length} 点` : ''}；升华 ${ascId || '（没写）'}）`);
    });
    const missAll = Object.values(missing).flat();
    if (missAll.length) {
      console.error(`\n✗ 有 ${missAll.length} 个点在官方树里没有表编号，导不出去（文件里没写这些点）：`);
      for (const [pname, list] of Object.entries(missing)) for (const k of list) {
        const n = passive.nodes[k] || (asc && asc.table[k]);
        console.error(`  档「${pname}」 节点 ${k}  ${n ? n.n : ''}`);
      }
      console.error('  这些点游戏里要手点');
      process.exit(1);
    }
    console.log(`\n共写出 ${written} 个文件`);
  };
  return Object.freeze(me);
});
