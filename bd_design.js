/* AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09 */
/*
 * 宪法：主程序只协调输入、算法、校验和导出。任何主树路线都必须在原图重放通过；缺依赖不得放宽约束。
 * 结构：main 解析命令 → routeDesign 逐档调度 → routeOne 选路与排序 → route-guard 验证 → 校验后写回。
 * 功能预设：默认仅预览，从职业起点按类别价值就近。continueFrom 保留逐点历史；keepFrom 只保留目标。
 * 修改边界：阶段转换改 route-stage，合法性改 route-guard，排序改 order-by-weight，选路模型改 route_solver。
 * 变更接口先确认契约并加用例；普通选路不加载可选的阶段模块。
 *
 * bd_design.js — 自定义 BD 设计稿 → 《BD天赋树》能加载的文件（＋《异界天赋树》的已点存档）
 *
 * 设计稿不另造格式，直接用 Maxroll 规划器 JSON 的子集。节点可以写节点号，也可以写节点名
 * （中文名或英文名；导出时解析成节点号，对不上就报错）：
 *
 *     {
 *       "name": "我的BD",
 *       "class": "Witch",                    // 可省；省了按起点邻居自动探测
 *       "profiles": [
 *         {"name": "开荒", "passives": {"variants": [
 *           {"history": ["死灵执政官", 26926, {"add": [111, 112], "remove": [90]}]}
 *         ]}}
 *       ],
 *       "atlas": ["摇曳谷物的低语", "34636"]      // 可省；异界天赋，按点的前后写
 *       "atlasChoices": {"塑造锁链": "塑造锁链：强化稀有"}   // 可省；异界多选一的抉择（母节点→选项，名字或节点号都行）；母节点必须在 atlas 里点过
 *     }
 *
 * 用法（在本目录下）：
 *     node bd_design.js find <关键词> [关键词...] [--class 职业] [--asc 升华名]   按中英文名／词条搜主天赋树节点；写了职业就按这个职业看到的词条算；写了 --asc 就只搜那个升华
 *     node bd_design.js find-atlas <关键词> [...]       搜异界天赋树节点
 *     node bd_design.js check <设计稿.json>            校验：名字解析、点数、连通、点法顺序
 *     node bd_design.js export <设计稿.json> [--out 文件] [--atlas-out 文件]
 *         BD 文件默认写到 picked/bd/设计-<name>.json（BD 文件夹）；主树页「📂加载BD」下拉里直接选（已点文件夹授权过就只弹一次权限确认）；
 *         设计稿带 atlas 时默认写 picked/<MMDDNN>-已点-异界.json，《异界天赋树》「导入已点」下拉里能看到。
 *     node bd_design.js route <设计稿.json> [--write] [--method greedy] [--order design|near] [--value legacy] [--limit 秒]
 *         按代价选路：照设计稿里的 route（要哪些点、先要谁、每个点走过去付多少）重算点击序，打印每个目标排在第几点。
 *         默认用整数规划求「总代价最低的点集」（route_solver.py，scipy 自带的 HiGHS，不另装东西）；
 *         点集解出来之后的「先后」默认**按类别价值就近**（1214 晚「权重一次换到位」，algorithms/order-by-weight.js）：从职业起点出发，
 *         每一步在「从已点区域能走到的目标」里按「价值 ÷ 到已点区域的步数」挑下一个，顺路的先拿，并列按设计稿里写的先后。
 *         价值默认按**节点类别**查表（TreeAlgos.LIKED_BY_CLASS，数只来自项目 120802《121406-代价权重的统计求法》；用户 1214 晚原话
 *         「并不一定要逐点算出价值，而是看自然分类，再看玩家们有多么喜欢这个类型的点，用数据说话」）：同类目标价值相同，
 *         所以同一类目标之间＝谁近谁先、一样近按设计稿先后；数据没给信息的类别（基石、核心、珠宝孔等当目标）不分高低、如实标「人定」。
 *         `--value legacy` 换回原来的人定评分当对照（资料库方法论卡第二件①：基石 40／核心 30／专精 20／小点 10，加最大百分数÷10）。
 *         贪心（--method greedy）、求不出退回贪心、升华段的先后都套同一规则（点集各自照旧求，只在点集里排先后）。
 *         原来两种排法保留：`--order design` 照设计稿里目标的顺序排、`--order near` 就近先通（都不看价值；点集不变）；
 *         `--method greedy` 用原来的贪心求点集（按目标先后逐个接入，1214 前的默认做法）；先后仍按上面的默认规则排，
 *         要贪心自带的先后（照目标先后逐个接入）加 --order design。
 *         求解库不在、求解报错、超过时限（默认 60 秒，`--limit` 可改）都会退回贪心，并在输出里写明「这次退回了贪心」和原因。
 *         `--expand` 开**路线旁高价值点拓展**（1227 用户定，algorithms/route-expand.js）：旁点 ≤2 步逐点判定「多花 k 个点值不值」
 *         （判据＝端点权重 1÷代价 > k × 原路线非目标点权重平均——参照物是「走一步的代价」即机会成本，1227 用户定；中间点只当通路不计入），
 *         值得的整条并入点集当新支路、与其他目标同地位按权重排先后，迭代到没有值得拓展的点。
 *         默认关，`--expand` 才开（1227 用户令：早先拿无关小点当参照，等于「不是垃圾就收」，骑士侍从稿 106→209 点；收少数才正常）。
 *         升华段的点集仍用贪心（它是一小组点，图很小），先后同主树。
 *         不带 --write 只预览；带 --write 把算出的顺序写回设计稿，接着校验、导出。
 *     node bd_design.js build <设计稿.json> [--out 目录或文件.build]
 *         导出游戏内 BD 规划器能读的 .build（每个档位一个文件，默认写到 out/<设计稿名>-<档名>.build）。
 *         天赋点写成天赋技能表的字符串编号（如 strength89），编号取自官方树 JSON（poe2-translators/inputs/tree_ggg_1.0.json）；
 *         没有表编号的点导不出去：点名列出、退出码 1，其余照常写出。技能、装备两块留空。放进游戏哪个文件夹、认不认没验。
 *     check、export、route、build 校验有问题时退出码为 1（换游戏版本后可以拿它当闸）。
 *
 * 按代价选路（route）怎么写：点法不再手填，写「要什么」和「怎么算贵」，顺序由工具算（algorithms/route-by-cost.js）。
 *
 *     "route": {
 *       "goals": ["重武神兵", 47363, …],          // 目标点，按先后；名字或节点号
 *       "costs": [                                 // 代价表：从上往下，第一条对上的说了算；越小越愿意走
 *         {"blank": true, "cost": 1.6, "note": "没词条的点不当顺路点"},
 *         {"any": ["双持", "弩"], "unless": ["近战"], "cost": 1.6, "note": "与这套 BD 无关"},
 *         {"goal": true, "cost": 0.4, "note": "点名要的目标，按用得上的大点算"},
 *         {"type": ["核心"], "cost": 0.4, "note": "用得上的大点顺路点掉"},
 *         {"name": ["属性"], "cost": 1.0},
 *         {"any": ["近战", "攻击速度"], "cost": 0.7},
 *         {"cost": 1.0}                             // 兜底：其余的点
 *       ],
 *       "attrs": {"default": "力量", "pick": {"7741": "敏捷"}}   // 可省：属性点（+5 任意属性）建议选哪个
 *       "costTable": "代价表-上版语料.json"        // 二选一：不手填 costs，改引用生成的表（python cost_table.py 从上版真人 BD 算出，写在 user/ 下）
 *       "continueFrom": "已点.json",               // 可省；上一档唯一的逐点主树历史。不支持增删事件，与 keepFrom 互斥。
 *       "keepFrom": "设计稿-…-上一档.json"         // 可省（1215 加）：分阶段续点——写上一档设计稿的文件名（相对本文件），
 *                                                 //   它的目标点全部定为必选、代价记 0（已点过的点再经过不花钱、不计入这次的代价合计）；
 *                                                 //   过路小点仍自由，改道不受限——强度优先，只固定目标才是对的粒度。只看一层（上一档目标里已含更早的档）。
 *     }
 *
 *     costTable 与 costs 只能写一个。生成的表按类别给代价：基石／核心／珠宝孔／没词条／属性点／小点，属性点和小点再分「用得上」「无关」
 *     （用得上＝上版真人 BD 里有 5% 以上点过它，不分职业）；表里没有的点（新版本加的）按「无关」算。报告里每类一行，带样本数与区间。
 *     代价表怎么来、哪几个数是沿用旧值的，看 user/代价表-上版语料.json 的 rules 与 kept 两节。
 *     条件型词条怎么算（1225 用户定「最规范化」）：「周围有友军时」「在场时」这类要满足条件才生效的点，表里照全体真人 BD 的被点比例算，
 *     多数算「无关」——因为表里对它没有观测（1226 查实：周围有友军时攻击伤害 25213／21871 和旁边的 37872，363 份成型 BD 里 0 份点过；
     不是新点（0.5.5 树就有），而是语料里没有一份决斗者升华的 BD，这几个点在决斗者入口，别的职业走不到；表把「没观测」一律记「无关」）。
 *     你的 BD 常驻满足条件时（已召侍从＝友军常在），不改表、不手填代价，直接写进 goals（必拿），并在 route.goal_notes 记「节点号：条件为什么成立」。
 *     代价表只由语料重算；BD 语境只从 goals 进。
 *     规范 SOP（1226 用户定）：①先只用重要点（基石／核心）当 goals 算一遍通路；②排查通路附近有没有高价值小点（表里没观测、或条件常驻满足的）；
 *     ③把它们也写进 goals 重算。高价值小点靠人排查来定，不指望代价表自动带上（代价只管通路怎么走，不会主动去拿死枝上的点）。
 *     条件可以组合（都要成立）：any／unless＝名字或词条含／不含任一词；type＝小点／核心／基石；name／prefix＝名字等于／以…开头；
 *     blank＝没有词条；goal＝是 goals 里点名的目标。词条按设计稿写的职业取（按职业切换的节点，决斗者和佣兵看到的不是同一行）。
 *     某一档自己有一套目标或代价表时，在该档里再写一个 route，整份顶替上面的。
 *
 * 升华花独立点数。顶层为默认，profiles[i].ascendancy 可覆盖，null 表示未升华；route.attrs 同理。
 *
 *     "ascendancy": {
 *       "name": "Master at Arms",               // 升华名：英文名、中文名或编号都行（find --asc <名> 查这一组里有什么）
 *       "goals": ["多面大师", "成长岁月", …],    // 这个升华里要哪些点，按先后；名字或节点号
 *       "costs": [ … ],                           // 可省；不写就用主树的 route.costs（每个点走过去付多少）
 *       "notableCost": 1, "budget": 8,          // 可省；核心点按几点算（默认 1）、升华点预算（写了超了就报错，报错点名超了几个）。
 *                                               //   口径（资料库方法论卡第九节「预算」）：升华点一共 8 点、每个节点 1 点，核心点也是 → 默认值与它一致，budget 默认不写就不查
 *     }
 *
 *     route 会从该升华的起点、只在它自己的点里算通路（同一条按代价选路），--write 把顺序写进 ascendancy.history；
 *     导出的 BD 带升华职业与升华点，页面上升华单独编号、单独画通路。游戏里一个核心点花几点、一共给几点，以游戏为准，这里不猜。
 *
 * 节点表、连线、职业起点全部取自建页脚本的页面数据（python build.py --dump），与页面同一口径；
 * 点法历史的重放、已点存档的写法与文件名也用页面自己的那份代码，这里不另写一套。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const STORE = path.join(ROOT, '..', 'poe2-translators', 'store');
const TYPE_NAME = { 2: '基石', 1: '核心', 3: '插槽/轮盘选项', 0: '小点' };

function die(msg) { console.error(msg); process.exit(1); }

/* 建页脚本的页面数据：与页面逐字段相同 */
function pageData(tree) {
  const r = spawnSync('python', [path.join(ROOT, 'build.py'), '--dump', tree], { encoding: 'utf8', maxBuffer: 1 << 28, cwd: ROOT });
  if (r.status !== 0) die('取页面数据失败（先确认 python build.py 能跑）：\n' + (r.stderr || r.stdout).trim());
  return JSON.parse(r.stdout);
}

/* 装入页面的内核与两个文件转换器：重放点法历史用它们，不用自己写的 */
function loadPageSources() {
  globalThis.window = globalThis;
  const run = f => new Function('window', fs.readFileSync(f, 'utf8'))(globalThis);
  // 命令行只运行无界面的服务。显式注入空宿主，不更改内核或浏览器全局对象。
  const kernel = fs.readFileSync(path.join(ROOT, 'kernels', 'core.js'), 'utf8');
  new Function('window', 'document', kernel)(globalThis, { getElementById: () => null });
  fs.readdirSync(path.join(ROOT, 'modules')).filter(f => /^bd-source-.*\.js$/.test(f)).sort()
    .forEach(f => run(path.join(ROOT, 'modules', f)));
  run(path.join(ROOT, 'algorithms', 'archive-format.js'));
  run(path.join(ROOT, 'algorithms', 'order-valid.js'));
  run(path.join(ROOT, 'algorithms', 'route-by-cost.js'));
  run(path.join(ROOT, 'algorithms', 'order-by-weight.js'));
  run(path.join(ROOT, 'algorithms', 'route-expand.js'));
}

/* 主树：页面节点表＋英文名（规范树里的原文名）＋升华节点号。
 * v＝按职业切换的节点（职业 → [名字, 词条]）；设计稿写了职业时按它取，没写按天赋表默认一行 */
function loadPassive() {
  const d = pageData('passive');
  const raw = JSON.parse(fs.readFileSync(path.join(STORE, 'tree', 'passive.json'), 'utf8')).nodes;
  const adj = {};
  for (const [a, b] of d.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  // 主树与升华分开两张节点表：升华点（页面数据里带 asc）只在升华段里按名字解析，免得主树目标撞上同名的升华点
  const ascendancy = new Set(Object.keys(d.nodes).filter(k => d.nodes[k].asc));
  const ascGroups = {};
  const nodes = {};
  for (const [id, n] of Object.entries(d.nodes)) {
    const row = { n: n.n, en: (raw[id] && raw[id].name) || '', t: n.t, s: n.s, v: n.v || null };
    if (n.asc) (ascGroups[n.asc] = ascGroups[n.asc] || {})[id] = row; else nodes[id] = row;
  }
  return { nodes, adj, starts: d.starts, ascendancy, ascGroups, ascStarts: d.ascStarts || {}, ascZh: d.ascZh || {}, ascNames: d.ascNames || {} };
}

/* 一个节点在某个职业眼里的名字与词条。cls 可省 */
function viewOf(n, cls) {
  const v = cls && n.v && n.v[cls];
  return v ? { name: v[0], stats: v[1] } : { name: n.n, stats: n.s };
}

/* 异界树：页面节点表＋连线＋玩法起点。起点是各区免费的根，已点的点只要挨着起点或更早点过的点就能点 */
function loadAtlas() {
  const d = pageData('atlas');
  const adj = {};
  for (const [a, b] of d.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  const nodes = {};
  for (const [id, n] of Object.entries(d.nodes)) nodes[id] = { n: n.n, en: '', t: n.t, s: n.s, choices: n.choices };   // choices＝多选一的选项
  return { nodes, adj, roots: new Set(d.roots.map(String)) };
}

/* 名字或词条含全部关键词即命中（不分大小写）；轮盘选项不参与搜索。
 * cls 可省：写了就只按这个职业看到的那一行找；没写时按天赋表默认一行找，末尾另列「换个职业才对得上」的节点（按职业切换的节点）。
 * 返回 { rows, via }：rows＝[节点号, 节点]（最多 limit 条）；via＝[节点号, 节点, 职业]（只列前几条，提示用） */
function search(nodes, words, limit = 40, cls = null) {
  const rows = [], via = [];
  const ws = words.map(w => w.toLowerCase());
  const hit = text => ws.every(w => text.toLowerCase().includes(w));
  for (const [id, n] of Object.entries(nodes)) {
    if (n.t === 3) continue;
    // 写了职业：这个节点在它眼里是哪一行，就按哪一行找、按哪一行显示
    const shown = cls && n.v && n.v[cls] ? { ...n, n: n.v[cls][0], s: n.v[cls][1] } : n;
    if (hit(shown.n + ' ' + shown.en + ' ' + shown.s.join(' '))) { rows.push([id, shown]); continue; }
    if (cls) continue;
    const c = n.v && Object.keys(n.v).find(k => hit(n.v[k][0] + ' ' + n.v[k][1].join(' ')));
    if (c) via.push([id, n, c]);
  }
  // 名字正好等于关键词的排最前，其次大点在前、名字
  const phrase = words.join(' ').toLowerCase();
  const by = (x, y) => ((y[1].n || y[2] && y[1].v[y[2]][0]).toLowerCase() === phrase) - ((x[1].n || x[2] && x[1].v[x[2]][0]).toLowerCase() === phrase)
    || (y[1].t - x[1].t) || (x[1].n || x[1].v[x[2]][0]).localeCompare(y[1].n || y[1].v[y[2]][0], 'zh');
  return { rows: rows.sort(by).slice(0, limit), via: via.sort(by) };
}

function printRows(rows) {
  for (const [id, n] of rows) {
    console.log(`${id.padStart(6)}  [${TYPE_NAME[n.t]}]  ${n.n}${n.en ? `  (${n.en})` : ''}`);
    for (const line of n.s) console.log(' '.repeat(16) + line);
  }
}

/* 数字＝节点号；其他按名字找（先中文名精确，再英文名精确，再唯一子串）。主树的升华点单独计数，不进图。
 * cls 可省：写了职业时中文名按这个职业看到的那一行算（按职业切换的节点两边名字不同）。
 * 返回节点号、'ascendancy' 或 null；找不到、有歧义时记进 errs 并返回 null */
function resolve(token, nodes, where, errs, ascendancy, cls) {
  const text = String(token).trim();
  if (/^\d+$/.test(text)) {
    if (ascendancy && ascendancy.has(text)) return 'ascendancy';
    if (nodes[text]) return text;
    errs.push(`${where}：节点号 ${text} 不在树图里（轮盘中心图案不参与连线；升华点要写在 ascendancy 段）`);
    return null;
  }
  const zh = k => viewOf(nodes[k], cls).name;
  const byName = f => Object.keys(nodes).filter(k => f(k));
  let hit = byName(k => zh(k) === text);
  if (hit.length === 1) return hit[0];
  if (!hit.length) hit = byName(k => (nodes[k].en || '').toLowerCase() === text.toLowerCase());
  if (hit.length === 1) return hit[0];
  const part = byName(k => (zh(k) + ' ' + nodes[k].en).toLowerCase().includes(text.toLowerCase()));
  if (part.length > 1) {
    errs.push(`${where}：「${text}」有歧义，请改用节点号：` + part.slice(0, 8).map(k => `${k}=${zh(k)}`).join('、') + (part.length > 8 ? '…' : ''));
    return null;
  }
  if (part.length === 1) return part[0];
  errs.push(`${where}：找不到节点「${text}」，先用 find 查名字`);
  return null;
}

/* 设计稿里的 history → 页面转换器认的 history（全是节点号）。升华点丢掉，只数个数 */
function resolveHistory(history, nodes, where, errs, ascendancy, cls) {
  const out = [];
  let asc = 0;
  const one = (t, at) => {
    const r = resolve(t, nodes, at, errs, ascendancy, cls);
    if (r === 'ascendancy') asc++;
    return r;
  };
  history.forEach((item, i) => {
    const at = `${where} 第${i + 1}步`;
    if (item && typeof item === 'object') {
      const o = {};
      for (const k of ['remove', 'add']) {
        if (!Array.isArray(item[k])) continue;
        const list0 = item[k].map(t => one(t, `${at} ${k}`)).filter(x => x && x !== 'ascendancy');   // 升华点只计数，不进主树历史
        const list = [...new Set(list0)];
        if (list.length) o[k] = list.map(Number);
      }
      if (Object.keys(o).length) out.push(o);
    } else {
      const r = one(item, at);
      if (r && r !== 'ascendancy') out.push(+r);
    }
  });
  return { history: out, asc };
}

/* 设计稿 → Maxroll 形态（节点全部是数字号），页面转换器能直接读 */
function buildBd(design, nodes, ascendancy, errs, cls, ascHist, ascName) {
  // ascHist＝升华点（节点号，按点的先后）、ascName＝升华英文名：升华点接在每一档主树点的后面，页面按节点的升华归属把它们分开
  // 设计稿写了职业就带进 BD 文件：页面按它决定「按职业切换」的节点显示哪一行（决斗者与佣兵共用的位置，两边看到的词条不同）
  const out = { name: design.name || '自定义BD', profiles: [] };
  if (design.class) out.class = design.class;
  if (ascName) out.ascendancy = ascName;
  const at = attrsOf(design, nodes, errs, cls);    // 属性小点建议：页面按它标「力／敏／智」（项目 121303）
  if (at && Object.keys(at).length) out.attrs = at;
  (design.profiles || []).forEach((p, i) => {
    const v0 = ((p.passives || {}).variants || [])[0] || {};
    const r = resolveHistory(v0.history || v0.nodes || [], nodes, `档「${p.name || i + 1}」`, errs, ascendancy, cls);
    out.profiles.push({ name: p.name || `档${i + 1}`, _asc: r.asc + (ascHist || []).length,
      passives: { variants: [{ name: v0.name || 'v1', history: r.history.concat((ascHist || []).map(Number)) }] },
      ...(p.skills ? { skills: p.skills } : {}) });
  });
  return out;
}

/* 属性小点建议：设计稿的 route.attrs → { default: 默认选哪个, pick: {节点号: 选哪个 } }，随导出写进 BD 文件顶层。
 * 写错的记进 errs（导出因此不出去）：选项只有力量／敏捷／智慧；点名改的必须是「+5 任意属性」的小点 */
const ATTRS = ['力量', '敏捷', '智慧'];
const isAttrNode = (nodes, id) => nodes[id] && nodes[id].n === '属性' && nodes[id].s[0] === '+5 任意属性';
function attrsOf(design, nodes, errs, cls) {
  const a = design.route && design.route.attrs;
  if (a == null) return null;
  if (typeof a !== 'object' || Array.isArray(a)) { errs.push('route.attrs：要写成 {"default": "力量", "pick": {"节点号": "敏捷"}}（见文件头）'); return null; }
  const out = {};
  if (a.default != null) {
    if (!ATTRS.includes(a.default)) errs.push(`route.attrs.default：只能写 ${ATTRS.join('／')}，现在是「${a.default}」`);
    else out.default = a.default;
  }
  if (a.pick != null && typeof a.pick === 'object') {
    for (const k of Object.keys(a.pick)) {
      const id = resolve(k, nodes, 'route.attrs.pick', errs, null, cls);
      if (id && !isAttrNode(nodes, id)) errs.push(`route.attrs.pick：${k}（${nodes[id].n}）不是「+5 任意属性」的小点，点不了属性`);
      else if (id && !ATTRS.includes(a.pick[k])) errs.push(`route.attrs.pick：${k} 只能写 ${ATTRS.join('／')}，现在是「${a.pick[k]}」`);
      else if (id) out.pick = Object.assign(out.pick || {}, { [id]: a.pick[k] });
    }
  }
  return out;
}

/* 设计稿的升华段 → { name 英文名, start 起点, table 这一组的节点表 }。没写升华段返回 null；写了但认不出记进 errs 并返回 null。
 * 升华名可以写英文名、中文名或编号（Maxroll 写法，如 Sorceress3） */
function ascendancyOf(design, P, errs) {
  const a = design.ascendancy;
  if (!a) return null;
  if (typeof a !== 'object' || !a.name) { errs.push('ascendancy：要写成 {"name": 升华名, "goals": […]}（见文件头「升华段」）'); return null; }
  const want = String(a.name).trim();
  const zh = Object.keys(P.ascZh).find(k => P.ascZh[k] === want);
  const name = P.ascGroups[want] ? want : (P.ascNames[want] && P.ascGroups[P.ascNames[want]]) ? P.ascNames[want] : zh || null;
  if (!name) { errs.push(`ascendancy：找不到升华「${want}」，可选：` + Object.keys(P.ascGroups).map(k => `${k}（${P.ascZh[k] || k}）`).join('、')); return null; }
  const start = P.ascStarts[name];
  if (!start) { errs.push(`升华「${name}」没有起点，算不了通路`); return null; }
  return { name, start: String(start), table: P.ascGroups[name] };
}

/* 升华点数：核心点 notableCost 点（默认 1，1214 调度裁定与口径对齐），其余 1 点。升华点与主树点不通用，单独算 */
function ascPointCost(n, notableCost) { return n.t === 1 ? notableCost : 1; }

/* 设计稿升华段的 history → 节点号数组（只认这个升华里的点；名字或节点号都行） */
function resolveAscHistory(design, sec, errs, cls) {
  const h = design.ascendancy.history;
  if (!Array.isArray(h)) return [];
  const out = [];
  h.forEach((t, i) => {
    const g = resolve(t, sec.table, `升华「${sec.name}」第${i + 1}步`, errs, null, cls);
    if (g && !out.includes(g)) out.push(g);
  });
  return out;
}

/* 升华通路：目标照参照的先后，每个点走过去付多少照代价表（不写就用主树的），算法与主树同一条（algorithms/route-by-cost.js）。
 * 从这个升华的起点出发，只能在它自己的点里走。返回 { name, order, lines }；问题记进 errs，返回 null */
function routeAscendancy(design, P, errs) {
  const a = design.ascendancy;
  if (!a) return null;
  const cls = design.class;
  const sec = ascendancyOf(design, P, errs);
  if (!sec) return null;
  const title = `升华「${P.ascZh[sec.name] || sec.name}」`;
  if (!Array.isArray(a.goals) || !a.goals.length) { errs.push(`${title}：goals 要写非空数组（这个升华里要哪些点，按先后；名字或节点号）`); return null; }
  const goals = [];
  a.goals.forEach((t, j) => {
    const g = resolve(t, sec.table, `${title} 第 ${j + 1} 个目标`, errs, null, cls);
    if (g && !goals.includes(g)) goals.push(g);
  });
  const main = design.route || (design.profiles || []).find(p => p && p.route);
  const given = a.costs || a.costTable || (main && main.route && (main.route.costs || main.route.costTable)) || (main && main.costs);
  // 主树引用了生成的表：升华点不在表里，按类别算（核心按核心、其余按无关的小点）
  const costOf = typeof given === 'string'
    ? costTableOf(sec.table, given, cls, goals, errs, `${title}的代价表（引用主树的）`)
    // 哪儿都没写代价表：所有点同等，等于按最少步数走（报告里写明，不偷偷给点分高低）
    : makeCostOf(sec.table, given || [{ cost: 1, note: '没写代价表：所有点同等，按最少步数走' }], cls, goals, errs, `${title}的代价表（不写就用主树的）`);
  if (errs.length || !costOf) return null;
  const r = window.TreeAlgos.routeByCost(sec.start, P.adj, goals, costOf, {});
  for (const id of r.unreachable) errs.push(`${title}：目标 ${id} ${sec.table[id].n} 从升华起点走不到`);
  if (errs.length) return null;
  // 先后与主树同一规则：点集（贪心给的）不变，在点集里按类别价值就近排（目标价值相同＝谁近谁先，并列按 goals 里写的先后）
  const valueOf = id => window.TreeAlgos.valueByClass({ t: sec.table[id].t, stats: sec.table[id].s }, sec.table[id].n === '属性').value;
  const w = window.TreeAlgos.orderWeight(sec.start, P.adj, goals, valueOf, r.order, {});
  if (w.order.length === r.order.length) { r.order = w.order; r.at = {}; r.order.forEach((id, k) => { if (!(id in r.at)) r.at[id] = k + 1; }); }
  const nc = typeof a.notableCost === 'number' ? a.notableCost : 1;
  const pts = r.order.reduce((s, id) => s + ascPointCost(sec.table[id], nc), 0);
  const nameOf = id => sec.table[id].n;
  const lines = [`[${title}] 共 ${r.order.length} 个节点＝${pts} 点（核心 ${nc} 点、小点 1 点；升华点另算，不占主树点数）`];
  lines.push('  顺序：' + r.order.map(id => `${id} ${nameOf(id)}(${TYPE_NAME[sec.table[id].t]})`).join(' → '));
  lines.push('  先后按类别价值就近（目标价值相同，谁近谁先；并列按 goals 里写的先后）');
  for (const g of goals) lines.push(`  第 ${String(r.at[g] || 0).padStart(2)} 个节点拿到  ${g} ${nameOf(g)}`);
  if (a.budget != null && pts > a.budget) errs.push(`${title}：共 ${pts} 点，超过预算 ${a.budget} 点（超了 ${pts - a.budget} 点；升华点与主树点不通用）。少要一个目标，或把预算改对`);   // 升华点一共 8 点、每个节点 1 点，口径见资料库方法论卡第九节「预算」
  return { name: sec.name, order: r.order, lines };
}

/* 这个点集挨着哪个职业起点。几个职业共用一个起点时（旧名与新名），职业名一并列出 */
function hubOf(seq, starts, adj) {
  for (const hub of new Set(Object.values(starts))) {
    if ((adj[hub] || []).some(x => seq.includes(x))) {
      return [Object.keys(starts).filter(c => starts[c] === hub).join('／'), hub];
    }
  }
  return [null, null];
}

/* 主树校验。返回问题条数 */
// 分档只包一层：单档保留既有行为，逐档走同一套预算、相邻和属性校验。
function profileParts(design) {
  if (!(design.profiles || []).some(p => Object.hasOwn(p, 'ascendancy') || Object.hasOwn(p.route || {}, 'attrs'))) return null;
  return routeService('bd-profiles').split(design);
}
function exportProfiles(design, passive) {
  const parts = profileParts(design);
  if (parts) return routeService('bd-profiles').merge(design, parts.map(part => exportProfiles(part, passive)));
  const errors = [], asc = ascendancyOf(design, passive, errors);
  const history = asc ? resolveAscHistory(design, asc, errors, design.class) : [];
  const result = buildBd(design, passive.nodes, passive.ascendancy, errors, design.class, history, asc && asc.name);
  if (errors.length) die(errors.join('；'));
  return result;
}
function checkPassive(design, ctx) {
  const parts = profileParts(design);
  if (parts) return parts.reduce((n, part) => n + checkPassive(part, ctx), 0);
  const { nodes, adj, starts, ascendancy } = ctx.passive;
  const errs = [];
  const asc = ascendancyOf(design, ctx.passive, errs);
  const ascHist = asc ? resolveAscHistory(design, asc, errs, design.class) : [];
  const bd = buildBd(design, nodes, ascendancy, errs, design.class, ascHist, asc && asc.name);       // 名字解析阶段的问题都收在这里
  let bad = errs.length;
  errs.forEach(e => console.log('  ✗ ' + e));
  if (bad) return bad;
  // 没写主树档位（只规划异界）是合法的；写了就交给页面转换器重放
  const profiles = bd.profiles.length ? window.Trees.toProfiles(JSON.parse(JSON.stringify(bd))) : [];
  bd.profiles.forEach((p, i) => {
    const seq = profiles[i].order.filter(id => nodes[id]);     // 只看主树点；升华点另有一段校验（见下方升华段）
    const name = profiles[i].name;
    console.log(`\n[${name}]`);
    if (!seq.length) { console.log('  没有主树节点，跳过'); return; }
    const kinds = {};
    for (const id of seq) kinds[nodes[id].t] = (kinds[nodes[id].t] || 0) + 1;
    console.log(`  主树共 ${seq.length} 点（` + Object.keys(kinds).sort().reverse().map(t => `${TYPE_NAME[t]} ${kinds[t]}`).join('、') + '）；参考：开荒通关约 93 点，毕业约 120 余点');
    if (p._asc) console.log(`  另含升华点 ${p._asc} 个（花的是升华点数，另算；见下方升华段）`);
    let [cls, hub] = hubOf(seq, starts, adj);
    if (design.class) {
      if (!starts[design.class]) { console.log(`  ✗ 设计稿写的职业「${design.class}」不存在，可选：${Object.keys(starts).join('、')}`); bad++; return; }
      if (!(adj[starts[design.class]] || []).some(x => seq.includes(x))) console.log(`  ! 设计稿写的职业是 ${design.class}，但点集不挨着它的起点（探测到的是 ${cls}）`);
      hub = starts[design.class];
    }
    if (!hub) { console.log('  ✗ 探测不到职业起点：点集里没有挨着任何起点的点'); bad++; return; }
    console.log(`  职业：${cls}（起点 ${hub}）`);
    const seen = new Set([hub]), stack = [hub];
    while (stack.length) for (const nx of adj[stack.pop()] || []) if (seq.includes(nx) && !seen.has(nx)) { seen.add(nx); stack.push(nx); }
    const orphan = seq.filter(id => !seen.has(id));
    if (orphan.length) {
      console.log(`  ✗ 有 ${orphan.length} 个点从职业起点走不到（断连）：`);
      printRows(orphan.map(id => [id, nodes[id]]));
      bad++;
    } else console.log('  ✓ 全部点从职业起点连通');
    // 点法顺序：按作者的前后，每一步当时是否已挨着已点区域（游戏里只能点相邻的点）
    const alloc = new Set([hub]), jumps = [];
    for (const id of seq) { if (!(adj[id] || []).some(x => alloc.has(x))) jumps.push(id); alloc.add(id); }
    if (jumps.length) console.log(`  点法顺序：${jumps.length} 处跳跃（点的时候还不与已点区域相邻），页面加载时会按连通重排`);
    else console.log('  点法顺序：✓ 每步都与已点区域相邻');
  });
  if (asc) {
    const P = ctx.passive, nc = typeof design.ascendancy.notableCost === 'number' ? design.ascendancy.notableCost : 1;
    const pts = ascHist.reduce((s, id) => s + ascPointCost(asc.table[id], nc), 0);
    console.log(`\n[升华·${P.ascZh[asc.name] || asc.name}] 共 ${ascHist.length} 个节点＝${pts} 点（核心 ${nc} 点、小点 1 点；升华点另算，不占主树点数）`);
    console.log('  ' + ascHist.map(id => `${id} ${asc.table[id].n}`).join(' → '));
    const alloc = new Set([asc.start]), jumps = [];
    for (const id of ascHist) { if (!(adj[id] || []).some(x => alloc.has(x))) jumps.push(id); alloc.add(id); }
    if (jumps.length) { console.log(`  ✗ 有 ${jumps.length} 个点早了（轮到它时还不挨着升华起点或更早点过的升华点）：`); printRows(jumps.map(id => [id, asc.table[id]])); bad++; }
    else console.log('  ✓ 按这个顺序每一步都点得下去');
    if (design.ascendancy.budget != null && pts > design.ascendancy.budget) { console.log(`  ✗ 共 ${pts} 点，超过预算 ${design.ascendancy.budget} 点（超了 ${pts - design.ascendancy.budget} 点）`); bad++; }
  }
  return bad;
}

/* 异界校验：0.5 起异界点不能洗，所以只能一路加——每个点当时必须挨着起点或更早点过的点 */
function checkAtlas(design, ctx) {
  const list = design.atlas || [];
  if (!list.length) return { bad: 0, order: [] };
  const { nodes, adj, roots } = ctx.atlas;
  const errs = [], order = [];
  list.forEach((t, i) => { const r = resolve(t, nodes, `atlas 第${i + 1}个`, errs, null); if (r) order.push(r); });
  const uniq = [...new Set(order)];
  console.log(`\n[异界树] 共 ${uniq.length} 点`);
  let bad = errs.length;
  errs.forEach(e => console.log('  ✗ ' + e));
  const kinds = {};
  for (const id of uniq) kinds[nodes[id].t] = (kinds[nodes[id].t] || 0) + 1;
  console.log('  ' + Object.keys(kinds).sort().reverse().map(t => `${TYPE_NAME[t]} ${kinds[t]}`).join('、'));
  if (uniq.length !== order.length) console.log(`  ! 有 ${order.length - uniq.length} 个点写重了，按一个算`);
  const placed = new Set(roots), early = [];
  for (const id of uniq) {
    if (!(adj[id] || []).some(x => placed.has(x))) early.push(id);
    placed.add(id);
  }
  if (early.length) {
    console.log(`  ✗ 有 ${early.length} 个点写早了（轮到它时还不挨着起点或已点的点；异界点不能洗，顺序必须成立）：`);
    printRows(early.map(id => [id, nodes[id]]));
    bad++;
  } else console.log('  ✓ 按这个顺序每一步都点得下去');
  // 多选一的抉择（可省）：{母节点: 选项}，都可用名字或节点号写。母节点必须在 atlas 里点过，选项必须是它的选项
  const choices = {};
  for (const [k, v] of Object.entries(design.atlasChoices || {})) {
    const where = `atlasChoices「${k}」`, p = resolve(k, nodes, where, errs, null);
    if (!p) continue;
    const list = nodes[p].choices || [], text = String(v).trim();
    const o = list.find(x => x.id === text || x.n === text);
    if (!uniq.includes(p)) errs.push(`${where}：母节点没在 atlas 里点过`);
    else if (!o) errs.push(`${where}：「${text}」不是它的选项（它的选项：${list.map(x => x.n).join('、') || '无'}）`);
    else { choices[p] = o.id; console.log(`  ✓ 抉择 ${nodes[p].n} → ${o.n}`); }
  }
  return { bad, order: uniq, choices };
}

/* 代价表 → 「这个点走过去付多少」的函数。表是从上往下的规则，第一条对上的说了算（见文件头 route 一段）。
 * 词条按职业取；写错的地方记进 errs，返回 null */
function makeCostOf(nodes, rules, cls, goals, errs, where) {
  if (!Array.isArray(rules) || !rules.length) { errs.push(`${where}：costs 要是非空数组，最后一条不写条件当兜底`); return null; }
  const KNOWN = ['any', 'unless', 'type', 'name', 'prefix', 'blank', 'goal', 'cost', 'note'];
  const list = x => (x === undefined ? [] : (Array.isArray(x) ? x : [x]).map(String));
  const compiled = [];
  rules.forEach((r, i) => {
    const at = `${where} 第 ${i + 1} 条`;
    if (!r || typeof r !== 'object' || typeof r.cost !== 'number' || !(r.cost >= 0)) { errs.push(`${at}：要有 cost（不小于 0 的数字）`); return; }
    const unknown = Object.keys(r).find(k => !KNOWN.includes(k));
    if (unknown) { errs.push(`${at}：不认识「${unknown}」，可写的条件是 any／unless／type／name／prefix／blank／goal`); return; }
    const types = list(r.type);
    if (types.some(t => !Object.values(TYPE_NAME).includes(t))) { errs.push(`${at}：type 只能写 ${Object.values(TYPE_NAME).join('／')}`); return; }
    compiled.push({ any: list(r.any), unless: list(r.unless), type: types, name: list(r.name), prefix: list(r.prefix), blank: !!r.blank, goal: !!r.goal, cost: r.cost, note: r.note || '' });
  });
  if (errs.length) return null;
  const explain = {};                                   // 每个点命中了哪条规则，报告里给用户看表写没写偏
  return Object.assign(id => {
    const n = nodes[id];
    const { name, stats } = viewOf(n, cls);
    const text = name + '｜' + stats.join('｜');
    const hit = compiled.find(c => (!c.blank || !stats.length)
      && (!c.goal || goals.includes(id))
      && (!c.any.length || c.any.some(w => text.includes(w)))
      && (!c.unless.length || !c.unless.some(w => text.includes(w)))
      && (!c.type.length || c.type.includes(TYPE_NAME[n.t]))
      && (!c.name.length || c.name.includes(name))
      && (!c.prefix.length || c.prefix.some(w => name.startsWith(w))));
    explain[id] = hit;
    return hit ? hit.cost : 1;
    }, { compiled, explain });
}

/* 设计稿的 route 写了 costTable（user/ 下的文件名）就用生成的表，写了 costs 就用手填规则，两个都写报错。
 * 生成的表由 cost_table.py 从上版语料算出，每个数带样本数与区间；写法见文件头 route 一段 */
function routeCostOf(nodes, route, cls, goals, errs, where) {
  if (route.costTable && route.costs) { errs.push(`${where}：costTable 与 costs 只能写一个（引用生成的表，就不再手填规则）`); return null; }
  return route.costTable ? costTableOf(nodes, route.costTable, cls, goals, errs, where) : makeCostOf(nodes, route.costs, cls, goals, errs, where);
}

/* 引用生成的代价表：每个点先归类，再查该类的代价。
 * 归类＝基石／核心／珠宝孔（按类型）／没词条／属性点（名字叫「属性」）／小点；属性点和小点再分「用得上」「无关」——
 * 用得上＝表里记的这个点被点比例不低于门槛；表里没有的点（新版本加的、升华点）按「无关」算 */
function costTableOf(nodes, file, cls, goals, errs, where) {
  const real = path.resolve(ROOT, 'user', String(file));
  if (path.dirname(real) !== path.join(ROOT, 'user')) { errs.push(`${where}：costTable 只能写 user/ 下的文件名`); return null; }
  let t;
  try { t = JSON.parse(fs.readFileSync(real, 'utf8')); } catch (e) { errs.push(`${where}：读不到代价表「${file}」（先跑 python cost_table.py 生成）`); return null; }
  if (t.format !== 'poe2-trees 代价表 1' || !t.classes || !t.kept || !t.params) { errs.push(`${where}：代价表「${file}」的格式不对（要 cost_table.py 写出的）`); return null; }
  const rate = t.pick_rate || {}, th = t.params.threshold;
  const ruleOf = {};
  const rule = c => {
    if (ruleOf[c]) return ruleOf[c];
    const d = t.classes[c], k = t.kept[c];
    const r = d ? { cost: d.cost, cls: c, zh: d.zh, note: `被点 ${d.picked}/${d.of}（比例 ${d.rate}），代价的自助区间 ${d.cost_boot95[0]}～${d.cost_boot95[1]}` }
      : k ? { cost: k.cost, cls: c, zh: k.zh, note: k.note } : null;
    if (!r) { errs.push(`${where}：代价表「${file}」里没有「${c}」这一类`); return { cost: 1, cls: c, zh: c, note: '' }; }
    return (ruleOf[c] = r);
  };
  const catOf = id => {
    const n = nodes[id];
    if (n.t === 2) return 'keystone';
    if (n.t === 1) return 'notable';
    if (n.t === 3) return 'socket';
    if (!viewOf(n, cls).stats.length) return 'noaffix';
    const use = rate[id] !== undefined && rate[id] >= th;
    return (n.n === '属性' ? 'attr' : 'small') + (use ? '_use' : '_irr');
  };
  // AI 判定覆盖层（1226 用户定）：表里带 ai_pick 就先查它——点号直配优先，再关键词规则（只作用于小点/属性点）。
  // 条目写 cost 就是绝对值（来源＝AI 判定、语料不足非语料计算，锚定全职业表 small_use，标注在表 ai_pick.cost_anchor）；
  // 兼容旧写法 cost_x＝表内 small_use 代价的倍数。查不到再走统计类别，旧表没有 ai_pick 键＝行为不变。
  const ai = t.ai_pick;
  const aiBase = ai && t.classes.small_use ? t.classes.small_use.cost : null;
  const aiResolve = e => e && (e.cost_x != null && aiBase != null ? Math.round(aiBase * e.cost_x * 10000) / 10000 : e.cost);
  const aiMark = 'AI 判定（语料不足，非语料计算' + (ai && ai.cost_anchor ? '；锚定 ' + (ai.cost_anchor.source || '全职业表') : '') + '）';
  const aiOf = (id, cat) => {
    if (!ai) return null;
    const hit = ai.nodes && ai.nodes[String(id)];
    if (hit !== undefined) return { cost: aiResolve(hit) ?? 1, cls: 'ai_pick', zh: (hit && hit.zh) || 'AI 判定', note: aiMark + `（${cat}）` };
    const txt = ((nodes[id].n || '') + ' ' + viewOf(nodes[id], cls).stats.join(' ')).toLowerCase();
    for (const r of (ai.rules || [])) {
      if ((cat === 'small_irr' || cat === 'small_use' || cat === 'attr_irr' || cat === 'attr_use') &&
          (r.any || []).some(k => txt.includes(String(k).toLowerCase())))
        return { cost: aiResolve(r) ?? 1, cls: 'ai_pick', zh: r.zh || 'AI 判定规则', note: aiMark + `；关键词 ${JSON.stringify(r.any)}（${cat}）` };
    }
    return null;
  };
  const explain = {};
  // 八类都列出来（路线上没有的类也占一行、记 0 点），报告里一眼看全
  for (const c of Object.keys(t.classes).concat(Object.keys(t.kept))) rule(c);
  if (ai) { explain.__ai = { cost: 0, cls: 'ai_pick', zh: 'AI 判定覆盖层', note: `规则 ${(ai.rules || []).length} 条＋点名 ${Object.keys(ai.nodes || {}).length} 个` }; }
  const costOf = id => {
    const cat = catOf(id);
    const a = aiOf(id, cat);
    if (a) { explain[id] = a; return a.cost; }
    const r = rule(cat); explain[id] = r; return r.cost;
  };
  // 报告里每类一行，代价从小到大
  Object.defineProperty(costOf, 'compiled', { get: () => Object.values(ruleOf).sort((a, b) => a.cost - b.cost) });
  costOf.explain = explain;
  costOf.table = t;
  return costOf;
}

/* 按代价选路：照设计稿的 route 重算各档点击序。没写 route 的档不动（seqs 里是 null）。
 * 返回 { seqs, reports }：seqs＝各档算出的点击序；reports＝各档的报告行。问题记进 errs */
// 一份 route 算一次点击序。默认用整数规划求「总代价最低的点集」（1214 调度按对照表 121402 裁定；求解在 route_solver.py），
// 点集解出来之后的先后默认按权重就近（1214 晚，用户看页面上 5 号点旁的支叉到第 33 点才回来点；排法在 algorithms/order-by-weight.js），
// opts.order === 'design'／'near' 换成原来两种不看价值的排法；opts.method === 'greedy' 用原来的贪心（按目标先后逐个接入）。
// 求不出就退回贪心，并在 head 里写明「这次退回了贪心」和原因——不许悄悄退回。
// 返回 routeByCost 的形状（order、at、cost、unreachable）外加 head（报告的第一行）、values（按权重就近时各目标的价值：原评分是数字，按类别是类别说明）。
// 贪心与求不出退回贪心时点集照旧由贪心给，先后同样重排（--order design 保留贪心自带的先后）。
const SOLVER = process.env.POE2_TREES_SOLVER || path.join(ROOT, 'route_solver.py');   // 环境变量只给测试换假求解脚本用
const ORDER_NAME = { design: '照设计稿里目标的顺序', near: '就近先通', weight: '按类别价值就近' };
// 排先后用的价值：默认按类别查表（valueByClass），opts.value === 'legacy' 用原来的人定评分当对照。
// 返回 { valueOf, labelOf }：valueOf 给 orderWeight；labelOf 是报告里目标后面括号里的说明
function valueFns(g, opts) {
  const cache = {};
  // 价值只要目标用：类型＋按职业看到的词条（按职业切换的节点两边词条不同；viewOf 只给名字和词条，类型另取）
  const info = id => {
    if (cache[id]) return cache[id];
    const v = viewOf(g.nodes[id], g.cls);
    if (opts.value === 'legacy') { const n = window.TreeAlgos.goalValue({ t: g.nodes[id].t, stats: v.stats }); return (cache[id] = { value: n, label: n }); }
    const r = window.TreeAlgos.valueByClass({ t: g.nodes[id].t, stats: v.stats }, v.name === '属性');
    return (cache[id] = { value: r.value, label: r.liked === null ? r.cls : `${r.cls}，受喜欢 ${r.liked}` });
  };
  return { valueOf: id => info(id).value, labelOf: id => info(id).label };
}
function routeOne(g, opts, title) {
  opts = opts || {};
  const how = opts.order || 'weight';
  // keepFrom 只保证旧目标必选、代价记 0，并不把它们当作已经连通的起点。
  const fixed = g.fixed || new Set();
  const cost0 = id => (fixed.has(id) ? 0 : g.costOf(id));
  // 保留点排进目标最前（不在目标里的补上）：照上一档先点的次序；只挂侧枝的保留点也因此进点击序、写回不丢点
  const goalsWithKept = [...fixed].filter(id => !g.goals.includes(id)).concat(g.goals);
  const greedy = () => window.TreeAlgos.routeByCost(g.hub, g.adj, goalsWithKept, cost0, { blocked: g.blocked });
  const sum = order => order.reduce((s, id) => s + (fixed.has(id) ? 0 : g.costOf(id)), 0);
  const shape = order => { const at = {}; order.forEach((id, k) => { if (!(id in at)) at[id] = k + 1; }); return { order, at, cost: sum(order), unreachable: [] }; };
  const t0 = Date.now();
  // 首行里先后的叫法：按类别（默认）／原评分（对照）／照设计稿／就近先通
  const orderName = () => (how === 'weight' && opts.value === 'legacy') ? '按权重就近（原评分）' : ORDER_NAME[how];
  // 在给定点集里按权重就近重排；点集里有走不到的点就返回 null（调用方照旧退回原来的先后）
  // targets＝要按权重排先后的目标（默认设计稿目标；顺路拓展长出来的点并入后与其他分支同地位，1227 用户定）
  const weigh = (set, targets) => {
    targets = targets || goalsWithKept;
    const { valueOf, labelOf } = valueFns(g, opts);
    const score = how === 'near' ? () => 1 : valueOf;
    const w = window.TreeAlgos.orderWeight(g.hub, g.adj, targets, score, set, { blocked: g.blocked, costOf: cost0 });
    if (w.order.length !== (set.size ?? set.length)) return null;   // set 可能是 Set（拓展后的点集）也可能是数组
    const values = {};
    for (const goal of targets) values[goal] = labelOf(goal);
    return { order: w.order, values: how === 'near' ? undefined : values };
  };
  // 路线旁高价值点拓展（1227 用户定，algorithms/route-expand.js）：点集定了之后，在原路线旁 ≤2 步逐点判定
  // 「多花 k 个点值不值」（端点权重 1÷代价 > k × 原路线非目标点权重平均，参照物＝走一步的代价），值得的整条并入点集当新支路，
  // 迭代到没有值得拓展的点；拓展后的点集与设计稿目标一起按权重重排先后（新支路与其他分支同地位）。
  const expandAfter = r0 => {
    if (opts.expand !== true || !r0.order?.length) return r0;
    const ex = window.TreeAlgos.expandRoute(g.adj, r0.order, cost0, { hub: g.hub, goals: goalsWithKept, blocked: g.blocked });
    r0.expandLines = ex.log;
    if (!ex.added.length) { r0.headExtra = '；旁点拓展：没有值得绕的点'; return r0; }
    const full = [...r0.order, ...ex.added];
    const targets = [...goalsWithKept, ...ex.added.filter(id => !goalsWithKept.includes(id))];
    const q = weigh(new Set(full), targets);
    const r2 = q ? Object.assign(shape(q.order), { values: q.values }) : r0;
    r2.headExtra = `；顺路拓展 +${ex.added.length} 点（旁点逐点判定「多花 k 个点值不值」，参照物＝原路线非目标点权重平均；新支路与其他分支同地位按权重排先后）`
      + (q ? '' : '；⚠ 拓展后的点集排不出先后，退回拓展前的顺序');
    r2.expandLines = [...ex.log, ...ex.added.map(id => `    + ${id} ${viewOf(g.nodes[id], g.cls).name}（代价 ${g.costOf(id)}，权重 ${(g.costOf(id) > 0 ? 1 / g.costOf(id) : 0).toFixed(2)}）`)];
    return r2;
  };
  if (opts.method === 'greedy') {
    const own = how === 'design';               // --order design：保留贪心自带的先后（按目标先后逐个接入）
    const g0 = greedy();
    const q0 = own ? null : weigh(g0.order);
    if (q0) Object.assign(g0, { order: q0.order, values: q0.values });
    const e = expandAfter(g0);
    const r = Object.assign(e, { unreachable: e.unreachable || [] });
    r.head = `[${title}] 按代价选路（贪心，--method greedy）：共 ${r.order.length} 点，代价合计 ${r.cost.toFixed(1)}${e.headExtra ? '；' + e.headExtra : ''}`
      + (own ? '；先后照设计稿里目标的顺序（贪心逐个接入）' : `；先后${orderName()}`);
    return r;
  }
  const s = solveIlp(g, opts.limit, opts.alts);
  if (s.ok) {
    let order = { design: s.order_design, near: s.order_near, weight: s.order_design }[how], values, note = '';
    // near 与 weight 都在 JS 侧按同一套口径重排（1216 修：near 原先直接用求解器里的就近序，还是裸跳数，与通行代价口径分叉）
    if (how === 'weight' || how === 'near') {
      const q = weigh(s.set || s.order_design);
      if (q) { order = q.order; values = q.values; }
      else note = '；点集里有走不到的点，先后退回照设计稿排';
    }
    const e = expandAfter(shape(order));
    if (e.values !== undefined) values = e.values;
    const r = shape(e.order);
    r.values = values;
    r.expandLines = e.expandLines;
    r.alts = s.alternatives || [];
    r.altsInfo = { n: s.alts_limit, tol: s.alts_tol };
    // 最优分两种写法：求解器自己证明了（差距 0）／只是找到的最好解（CP-SAT 常常证不到，如实写，不冒充）
    const scope = s.restricted ? (s.model_optimal ? '仅证明候选子图最优；' : '仅搜索候选子图；') : '';
    const proof = s.optimal ? `求解器证明的最优（差距 ${s.gap}；${s.solver}）`
      : `${scope}没证明是最优（${s.solver}；下界 ${s.dual_bound == null ? '未知' : s.dual_bound.toFixed(1)}）`;
    r.head = `[${title}] 按代价选路（整数规划，先后${orderName()}）：共 ${r.order.length} 点，代价合计 ${r.cost.toFixed(1)}${e.headExtra ? '；' + e.headExtra : ''}${note}；`
      + `${proof}；求解 ${s.seconds} 秒（全图 ${s.scope.full_nodes} 点缩到 ${s.scope.sub_nodes} 点；用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒）`;
    return r;
  }
  const own = how === 'design';                 // --order design：保留贪心自带的先后
  const g0 = greedy();
  const q0 = own ? null : weigh(g0.order);
  if (q0) Object.assign(g0, { order: q0.order, values: q0.values });
  const e = expandAfter(g0);
  const r = Object.assign(e, { unreachable: e.unreachable || [] });
  r.head = `[${title}] 按代价选路：共 ${r.order.length} 点，代价合计 ${r.cost.toFixed(1)}${e.headExtra ? '；' + e.headExtra : ''}\n  ⚠ 这次退回了贪心，原因：${s.reason}（总代价不保证最低；修好后重跑即可）`
    + (own ? '；先后照设计稿里目标的顺序（贪心逐个接入）' : `；先后${orderName()}（在贪心给的点集里排）`);
  return r;
}
// 调 route_solver.py：图数据（主树全部点与代价、不许借道的点已去掉）、目标（按设计稿先后）写成临时文件交给它。
// 求解库不在、脚本报错、超时、没证明最优，都返回 { ok: false, reason }。CP-SAT 找到解但没证明最优时照样返回 ok: true、optimal: false，由上面如实写明。
// alts＞0：另外列出几个代价在最低值附近的点集（一题多解），脚本要多花一倍时间
function solveIlp(g, limit, alts) {
  limit = limit > 0 ? +limit : 60;
  alts = +alts || 0;
  const nodes = {};
  // 逐点权重（1227 用户裁定「用同一套权重参数真源」）：等代价的几套点集里，留「便宜的点装得最多」的那套——
  // 权重＝1÷该点代价，直接由设计稿引用的代价表派生（含 AI 判定覆盖层），不另设权重表；代价记 0 的点权重记 0
  const w = {};
  for (const id of Object.keys(g.nodes)) {
    const c = g.costOf(id);
    nodes[id] = { c };
    w[id] = c > 0 ? 1 / c : 0;
  }
  const arcs = [];
  for (const a of Object.keys(nodes)) for (const b of g.adj[a] || []) if (a < b && nodes[b]) arcs.push([a, b]);
  const file = path.join(os.tmpdir(), `poe2-trees-route-${process.pid}-${Date.now()}.json`);
  let r;
  // 外层再给 10 秒宽限：求解器自己按 limit 收工（列备选解时再给一份 limit），这 10 秒留给建图；脚本卡死就到这里杀掉
  try {
    fs.writeFileSync(file, JSON.stringify(Object.assign({ root: String(g.hub), goals: g.goals.map(String), nodes, arcs, w },
      g.fixed && g.fixed.size ? { fixed: [...g.fixed].map(String) } : {})), 'utf8');
    r = spawnSync('python', ['-X', 'utf8', SOLVER, file, '--limit', String(limit), ...(alts > 0 ? ['--alts', String(alts)] : [])], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: (limit * (alts > 0 ? 2 : 1) + 10) * 1000, env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) });
  } catch (e) { return { ok: false, reason: `调用求解脚本出错：${e.message}` }; }
  finally { try { fs.unlinkSync(file); } catch (e) { /* 临时文件没建出来就算了 */ } }
  if (r.error) return { ok: false, reason: r.error.code === 'ETIMEDOUT' ? `超过时限（${limit} 秒）没有解完，已停`
    : `求解脚本调不起来（${SOLVER}）：${r.error.message}` };
  if (r.signal) return { ok: false, reason: `超过时限（${limit} 秒）没有解完，已停` };
  if (r.status !== 0) return { ok: false, reason: `求解脚本异常退出（退出码 ${r.status}）：${(r.stderr || r.stdout || '').trim().slice(-300)}` };
  const line = (r.stdout || '').trim().split('\n').pop();
  let s;
  try { s = JSON.parse(line); } catch (e) { return { ok: false, reason: `求解脚本的输出读不懂：${String(line).slice(0, 200)}` }; }
  return s.ok ? s : { ok: false, reason: s.reason || '求解脚本没说明原因' };
}

// 只在命令行选路时按需装载，借用现有服务注入、版本及依赖契约。模块不接触文件。
function routeService(name) {
  const kernel = window.Trees;
  if (kernel.env[name]) return kernel.env[name];
  const source = fs.readFileSync(path.join(ROOT, 'modules', name + '.js'), 'utf8');
  const before = kernel.modules.length;
  new Function('Trees', source)(kernel);
  const mod = kernel.modules[before];
  if (kernel.modules.length !== before + 1 || mod.manifest.name !== name || mod.manifest.api !== kernel.API)
    throw Error(`模块 ${name} 的登记或版本不符合契约`);
  const service = kernel.use(mod);
  if (!mod.manifest.gives.every(key => typeof service[key] === 'function')) throw Error(`模块 ${name} 缺少声明的接口`);
  return service;
}

function readPrevious(key, file, current) {
  if (typeof file !== 'string' || !file.trim()) throw Error(`${key} 要写上一档文件名`);
  const real = path.resolve(path.dirname(current), file);
  try {
    if (fs.realpathSync(real) === fs.realpathSync(current)) throw Error('不能引用自己');
    return JSON.parse(fs.readFileSync(real, 'utf8'));
  } catch (e) { throw Error(`${key} 读不到上一档设计稿「${file}」（${e.message}）`); }
}

function planRoute(graph, route, ctx, opts, title) {
  const guard = routeService('route-guard');
  const modes = ['keepFrom', 'continueFrom'].filter(key => Object.hasOwn(route, key));
  if (modes.length > 1) throw Error('keepFrom 与 continueFrom 只能写一个');
  const key = modes[0];
  const stage = key ? routeService('route-stage') : null;
  const { fixed, prefix } = stage ? stage.prepare(key, readPrevious(key, route[key], ctx.file), graph, token => {
    const errors = [];
    const id = resolve(token, graph.nodes, key, errors, ctx.passive.ascendancy, graph.cls);
    if (errors.length) throw Error(errors.join('；'));
    return id;
  }) : { fixed: [], prefix: [] };
  const input = prefix.length ? stage.contract(graph, prefix) : graph;
  const result = prefix.length && !input.goals.length
    ? { head: `[${title}] 目标均已点，代价合计 0.0`, order: [], cost: 0, unreachable: [] }
    : routeOne({ ...input, fixed: new Set(fixed) }, opts, title);
  const r = prefix.length ? stage.restore(result, prefix) : result;
  if (prefix.length) r.head += `；已点 ${prefix.length} 点，新增 ${result.order.length} 点，合计 ${r.order.length} 点`;
  if (!r.unreachable.length) guard.verify(graph, r.order, fixed, prefix);
  return { r, fixed, prefix };
}

function routeDesign(design, ctx, errs, opts) {
  const { nodes, adj, starts, ascendancy } = ctx.passive;
  const cls = design.class;
  const profiles = design.profiles || [];
  const mainRoute = !!(design.route || profiles.some(p => p && p.route));     // 主树写没写 route（只写升华段也算一份正当的设计稿）
  if (!mainRoute && !design.ascendancy) errs.push('设计稿里没有 route：至少写一份 goals 与 costs（见文件头），或在某一档里写');
  if (!cls && mainRoute) errs.push('按代价选路要知道从哪个职业起点出发：设计稿里写 class');
  else if (cls && !starts[cls]) errs.push(`设计稿写的职业「${cls}」不存在，可选：${Object.keys(starts).join('、')}`);
  if (errs.length) return null;
  const hub = cls ? starts[cls] : null;
  const blocked = new Set(Object.values(starts).filter(h => h !== hub));     // 别的职业起点不是能点的点，不许借道
  const nameOf = id => viewOf(nodes[id], cls).name;
  const seqs = [], reports = [];
  profiles.forEach((p, i) => {
    const route = p.route || design.route;
    const title = p.name || `档${i + 1}`;
    if (!route) { seqs.push(null); return; }
    const at = `档「${title}」`;
    const goals = [];
    (route.goals || []).forEach((t, j) => {
      const g = resolve(t, nodes, `${at} 第 ${j + 1} 个目标`, errs, ascendancy, cls);
      if (g === 'ascendancy') errs.push(`${at} 第 ${j + 1} 个目标：升华点不在主树上，不能当选路的目标`);
      else if (g && !goals.includes(g)) goals.push(g);
    });
    const costOf = routeCostOf(nodes, route, cls, goals, errs, `${at}的代价表`);
    if (!costOf) { seqs.push(null); return; }
    if (errs.length || goals.some(id => blocked.has(id) || id === hub)) {
      if (!errs.length) errs.push(`${at}：职业起点不能当作目标`);
      seqs.push(null); return;
    }
    let planned;
    try { planned = planRoute({ hub, adj, nodes, goals, costOf, blocked, cls }, route, ctx, opts, title); }
    catch (e) { errs.push(`${at}：${e.message}`); seqs.push(null); return; }
    const { r, fixed, prefix } = planned;
    for (const id of r.unreachable) errs.push(`${at}：目标 ${id} ${nameOf(id)} 从 ${cls} 起点走不到（路上只有别的职业起点，或它不在主树连线里）`);
    seqs.push(r.order);
    // 报告：每个目标第几点到（按权重就近时带价值：原评分的分，或按类别的类别）；代价表每条规则各吃掉哪些点（一条没命中、或兜底吃掉一大半，都说明表写偏了）
    const lines = [r.head];
    if (r.expandLines?.length) lines.push(...r.expandLines);   // 路线旁高价值点拓展：加了谁、几轮收敛（1227 用户定）
    if (fixed.length) {
      const missing = fixed.filter(id => !r.order.includes(id));
      lines.push(`  保留上一档（keepFrom＝${route.keepFrom}）：${fixed.length} 个目标定为必选、代价记 0（这份的代价合计不含它们）`
        + (missing.length ? `；⚠ 有 ${missing.length} 个保留点没进点集：` + missing.map(nameOf).join('、') : '，全部在点集里'));
    }
    // 一题多解（--alts N）：代价在最低值附近的别的点集，和上面这份比多了谁、少了谁
    for (const [k, a] of (r.alts || []).entries()) {
      const more = a.set.filter(id => !r.order.includes(id)), less = r.order.filter(id => !a.set.includes(id));
      lines.push(`  备选 ${k + 1}：共 ${a.points} 点、代价 ${a.cost.toFixed(1)}——${more.length ? '比上面多：' + more.map(nameOf).join('、') : '没有多的点'}；${less.length ? '比上面少：' + less.map(nameOf).join('、') : '没有少的点'}`);
    }
    if (r.altsInfo?.n) lines.push(`  （一题多解：列出 ${r.alts.length} 个代价不超过主解的 ${(100 + r.altsInfo.tol * 100).toFixed(0)}% 的点集，最多 ${r.altsInfo.n} 个；只比点集，先后不列）`);
    const freeIds = new Set([...prefix, ...fixed]);
    for (const g of goals) {
      const v = r.values?.[g];
      const hint = r.unreachable.includes(g) ? '（走不到）' : prefix.includes(g) ? '（已点）' : v == null ? '' : typeof v === 'number' ? `（价值 ${v}）` : `（类别 ${v}）`;
      lines.push(`  第 ${String(r.at[g] || 0).padStart(3)} 点  ${g} ${nameOf(g)}${hint}`);
    }
    for (const c of costOf.compiled) {
      const ids = r.order.filter(id => !freeIds.has(id) && costOf.explain[id] === c);
      const how = c.cls ? c.zh : [c.blank && '没有词条', c.goal && '点名的目标', c.type.join('／'), c.any.length && '含 ' + c.any.join('、'), c.unless.length && '不含 ' + c.unless.join('、'),
        c.name.length && '名叫 ' + c.name.join('、'), c.prefix.length && '名字以 ' + c.prefix.join('、') + ' 开头'].filter(Boolean).join('，') || '其余';
      lines.push(`  代价 ${c.cost}（${how}${c.note ? '；' + c.note : ''}）→ ${ids.length} 点` + (ids.length && ids.length <= 8 ? '：' + ids.map(nameOf).join('、') : ''));
    }
    // 属性点建议：+5 任意属性的点按点击序列出。route.attrs = {default: 默认选哪个, pick: {节点号: 选哪个}}
    const attrs = route.attrs || {}, pick = attrs.pick || {};
    const attrRows = r.order.map((id, k) => [k + 1, id]).filter(([, id]) => nameOf(id) === '属性');
    if (attrRows.length) {
      const tally = {};
      const cells = attrRows.map(([k, id]) => { const to = pick[id] || attrs.default || ''; tally[to || '没建议'] = (tally[to || '没建议'] || 0) + 1; return `第${k}点${to ? '→' + to : ''}`; });
      lines.push(`  属性点 ${attrRows.length} 个，每个 +5（换一项属性的价格是洗点的一半）：` + Object.entries(tally).map(([k, v]) => `${k} ${v} 个`).join('、'));
      lines.push('    ' + cells.join('、'));
    }
    reports.push(lines);
  });
  // 升华段：同一套算法，从该升华的起点、只在它自己的点里走
  const perAsc = [];
  for (const [i,p] of profiles.entries()) {
    if (!p.ascendancy?.goals) continue;
    const a = routeAscendancy({ ...design, route:p.route || design.route, ascendancy:p.ascendancy }, ctx.passive, errs);
    if (a) { perAsc.push([i,a.order.map(Number)]); reports.push([`档「${p.name || i+1}」`, ...a.lines]); }
  }
  const asc = design.ascendancy && (!profiles.length || profiles.some(p => !Object.hasOwn(p,'ascendancy')))
    ? routeAscendancy(design, ctx.passive, errs) : null;
  if (asc) reports.push(asc.lines);
  // 相邻两档的差：前一档有、后一档没有的＝从前一档走到后一档要洗掉的点
  const done = seqs.map(s => s ? new Set(s) : null);
  for (let i = 1; i < done.length; i++) {
    if (!done[i] || !done[i - 1]) continue;
    const out = [...done[i - 1]].filter(id => !done[i].has(id)), add = [...done[i]].filter(id => !done[i - 1].has(id));
    const say = ids => ids.length ? `${ids.length} 点：` + ids.map(nameOf).join('、') : '0 点';
    reports.push([`从「${profiles[i - 1].name || `档${i}`}」走到「${profiles[i].name || `档${i + 1}`}」：要洗掉 ${say(out)}；要补上 ${say(add)}`]);
  }
  return { seqs, reports, asc, perAsc };
}

function readDesign(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { die(`读不了设计稿 ${file}：${e.message}`); return null; }
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const write = rest.includes('--write');                       // route 用：把算出的顺序写回设计稿
  const args = rest.filter(a => a !== '--write');
  const flag = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const hasFlag = name => { const i = args.indexOf(name); return i >= 0 ? (args.splice(i, 1), true) : false; };
  const out = flag('--out'), atlasOut = flag('--atlas-out');
  if (cmd === 'from-build') {
    if (!args.length || !out || !/\.json$/i.test(out) || write) die('用法：node bd_design.js from-build <按档序排列的 .build 文件…> --out <新文件.json>');
    loadPageSources();
    try {
      const tree = readDesign(GGG_TREE), passive = loadPassive();
      const exchange = routeService('bd-exchange');
      const web = exchange.fromGame(args.map(readDesign), tree);
      const draft = exchange.fromWeb(web, tree);
      if (checkPassive(draft, {passive})) die('反查后的档位无效，不写文件');
      const text = JSON.stringify(web, null, 1) + '\n';
      const back = window.Trees.toProfiles(JSON.parse(text));
      if (back.length !== args.length || back.some((p,i) => p.order.join() !== web.profiles[i].passives.variants[0].history.join())) die('页面转换器回读不一致');
      fs.mkdirSync(path.dirname(out), {recursive:true});
      fs.writeFileSync(out, text, {encoding:'utf8',flag:'wx'});
      console.log(`已合并 ${back.length} 档：${out}。技能推荐按原样保留；不还原属性建议、装备或选路意图。`);
      return;
    } catch (e) { die(`游戏天赋反查失败：${e.message}`); }
  }
  if (!['find', 'find-atlas', 'check', 'export', 'route', 'build'].includes(cmd) || (cmd !== 'find' && cmd !== 'find-atlas' && !args.length)) {
    console.error('用法见文件头：node bd_design.js find|find-atlas|check|export|route|build ...'); process.exit(2);
  }
  loadPageSources();
  if (cmd === 'find' || cmd === 'find-atlas') {
    const cls = flag('--class'), asc = flag('--asc');
    const P = cmd === 'find' ? loadPassive() : null;
    let nodes = cmd === 'find' ? P.nodes : loadAtlas().nodes;
    if (asc) {                                  // 只搜某一个升华（名字写法同升华段）
      const sec = ascendancyOf({ ascendancy: { name: asc } }, P, []);
      if (!sec) { console.error(`找不到升华「${asc}」，可选：` + Object.keys(P.ascGroups).map(k => `${k}（${P.ascZh[k] || k}）`).join('、')); process.exit(1); }
      console.log(`升华「${P.ascZh[sec.name] || sec.name}」共 ${Object.keys(sec.table).length} 点，起点 ${sec.start}`);
      nodes = sec.table;
    }
    const { rows, via } = search(nodes, args, 40, cls);
    if (rows.length) printRows(rows); else console.log('没查到。');
    // 按职业切换的节点：默认一行对不上、换个职业才对得上的，列在末尾提醒
    if (via.length) {
      console.log(`另有 ${via.length} 个节点换个职业才对得上（天赋表默认一行不是这个）：加 --class <职业> 按那个职业查。前几个：`);
      for (const [id, n, c] of via.slice(0, 12)) console.log(`${id.padStart(6)}  [${TYPE_NAME[n.t]}]  ${n.v[c][0]}（${c} 眼里；默认一行是「${n.n}」）`);
    }
    return;
  }
  const design = readDesign(args[0]);
  routeService('bd-model').validate(design);
  const passive = loadPassive();
  if (cmd === 'build') {
    // 网页成品把升华点混在逐点序列里，设计稿另有升华段；只在游戏出口适配。
    const web = typeof design.ascendancy === 'string' || (design.profiles || []).some(p =>
      typeof p.ascendancy === 'string' || Object.hasOwn(p, 'attrs'));
    if (!web) return exportBuild(design, passive, out);
    try {
      const draft = routeService('bd-exchange').fromWeb(design, readDesign(GGG_TREE));
      return exportBuild(draft, passive, out);
    } catch (e) { die(`网页天赋转换失败：${e.message}`); }
  }
  if (cmd === 'route') {
    // 按代价选路：先算并打印报告；带 --write 才写回设计稿，然后接着走下面的校验与导出
    const errs = [];
    const method = flag('--method'), orderOpt = flag('--order'), valueOpt = flag('--value'), limit = flag('--limit'), altsOpt = flag('--alts');
    const expand = hasFlag('--expand');    // 路线旁高价值点拓展，默认关（判据待重定，1227 用户令回退）
    if (altsOpt && !(/^\d+$/.test(altsOpt) && +altsOpt <= 200)) die(`--alts 要写 0～200 的整数（一题多解：另外列出几个代价在最低值附近的点集），现在是「${altsOpt}」`);
    if (valueOpt && !['legacy', 'class'].includes(valueOpt)) die(`--value 只能写 class（按类别查表，默认）或 legacy（原来的人定评分，对照用），现在是「${valueOpt}」`);
    if (method && !['greedy', 'ilp'].includes(method)) die(`--method 只能写 greedy（贪心）或 ilp（整数规划，默认），现在是「${method}」`);
    if (orderOpt && !['design', 'near', 'weight'].includes(orderOpt)) die(`--order 只能写 weight（按权重就近，默认）、design（照设计稿里目标的顺序）或 near（就近先通），现在是「${orderOpt}」`);
    if (limit && !(+limit > 0)) die(`--limit 要写一个大于 0 的秒数，现在是「${limit}」`);
    const r = routeDesign(design, { passive, file: path.resolve(args[0]) }, errs, { method, order: orderOpt, value: valueOpt, limit, alts: altsOpt === undefined ? 0 : +altsOpt, expand });
    if (r) r.reports.forEach(lines => console.log(lines.join('\n')));
    if (errs.length || !r) { errs.forEach(e => console.error('  ✗ ' + e)); process.exit(1); }
    if (!write) { console.log('\n（只是预览；加 --write 才写回设计稿并导出）'); return; }
    r.seqs.forEach((seq, i) => { if (seq) design.profiles[i].passives = { variants: [{ history: seq.map(Number) }] } });
    if (r.asc) design.ascendancy.history = r.asc.order.map(Number);
    for (const [i,h] of r.perAsc) design.profiles[i].ascendancy.history = h;
    // 仅暂存在内存，主树、升华和异界全部校验成功才写回。
  }
  const atlas = (design.atlas || []).length ? loadAtlas() : { nodes: {}, adj: {}, roots: new Set() };
  const ctx = { passive, atlas };
  console.log(`设计稿：${design.name || '（未命名）'}`);
  const bad = checkPassive(design, ctx);
  const a = checkAtlas(design, ctx);
  const total = bad + a.bad;
  if (cmd === 'check') {
    console.log(total ? `\n✗ 共 ${total} 处问题` : '\n✓ 校验通过');
    process.exit(total ? 1 : 0);
  }
  if (total) { console.log(`\n✗ 有 ${total} 处问题，没有导出。先改设计稿或运行 check 看详情`); process.exit(1); }

  if (cmd === 'route' && write) {
    fs.writeFileSync(args[0], JSON.stringify(design, null, 1) + '\n', 'utf8');
    console.log(`已写回设计稿：${args[0]}`);
  }
  // 导出 BD（设计稿写了主树档位才导）：写完立刻用页面转换器读回来，读不出档位就不算成功
  const bd = exportProfiles(design, passive);
  if (bd.profiles.length) {
    const outFile = out || path.join(ROOT, 'picked', 'bd', `设计-${design.name || 'BD'}.json`);   // BD 文件夹＝已点文件夹里的 bd/ 子文件夹：页面「加载BD」下拉列表读这里
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    const text = JSON.stringify(bd, (k, v) => (k === '_asc' ? undefined : v), 1);
    fs.writeFileSync(outFile, text, 'utf8');
    const back = window.Trees.toProfiles(JSON.parse(text));
    if (!back.length) die(`导出的文件页面读不出档位：${outFile}`);
    console.log(`
BD 文件：${outFile}（${back.length} 档）——在《BD天赋树》顶栏「📂加载BD」选它`);
  }

  // 导出异界已点：写法与文件名用页面自己的那份
  if (a.order.length) {
    const pickedDir = path.join(ROOT, 'picked');
    fs.mkdirSync(pickedDir, { recursive: true });
    const names = fs.readdirSync(pickedDir);
    const file = atlasOut || path.join(pickedDir, window.TreeAlgos.archiveName(names, new Date(), '异界'));
    const data = window.TreeAlgos.archiveData('atlas-tree-map', a.order, new Date().toISOString().slice(0, 10), null, a.choices);   // 抉择走同一个格式入口
    data.auto = true;
    fs.writeFileSync(file, JSON.stringify(data, null, 1), 'utf8');
    console.log(`异界树已点文件：${file}（${a.order.length} 点）——《异界天赋树》「导入已点」下拉里能看到`);
  }
}
// 导出 .build（游戏内 BD 规划器的文件）：规范＝资料库《POE2-BD配装文件规范模板》（LF、UTF-8、没有 </>、花括号配平、
// passives[].id 是天赋技能表的字符串编号、ascendancy 首字母大写如 Sorceress3）。编号来源＝官方树 JSON 的 nodes[节点号].id，
// 没有 id 的点导不出去，点名列出、退出码 1。
// 技能、装备两块本机设计稿没有，留空数组。只是按格式写文件，游戏认不认没在这里验。
// （1.0 实测：主树节点全有 id；没有 id 的 171 个＝10 个未启用升华的点 170 个＋根节点 1 个，页面本来就不装它们）
// 环境变量 POE2_TREES_GGG_TREE 只给测试换一份改过的官方树用
const GGG_TREE = process.env.POE2_TREES_GGG_TREE || path.join(ROOT, '..', 'poe2-translators', 'inputs', 'tree_ggg_1.0.json');
function exportBuild(design, passive, out) {
  return routeService('bd-exporter').exportBuild({
    fs, path, ROOT, GGG_TREE, die, profileParts, checkPassive, ascendancyOf,
    resolveAscHistory, buildBd,
  }, design, passive, out);
}

main();
