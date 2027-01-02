---
machine: Hippo1096 [07B1F500]
model: GLM-5.4
date: 2026-12-08
status: Active
summary: 流放2 天赋树工具（重写版）——数据与壳分离、模块可拔插；现状、用法、验收。
---

# poe2-trees — 流放2 天赋树工具（重写版）

> **开源许可（对外发布版）**：代码采用 [PolyForm Noncommercial 1.0.0](LICENSE)（禁止商业使用）；
> 文档与数据采用 [CC BY-NC-SA 4.0](LICENSE-DATA)。游戏数据版权归 Grinding Gear Games，
> 详见 `LICENSE-DATA` 的来源注记。
> **全量数据包**：BD 语料与榜单样本（`corpus/` 数据部分）不入仓，随 GitHub / Gitee 的
> Release 附件分发全量 zip；仓库本体即精简包，克隆后即可建页与选路。
>
> **三套功能对照**：算权重＝`corpus/*.py`（语料统计与拟合）＋`user/代价表*.json`＋`bd_profile.py`；
> 出BD＝`bd_design.js route`（整数规划选路 `route_solver.py`）＋`split_stage_paths.py`＋`compute/`；
> BD展示＝`build.py` 建出的主树/异界交互页面（`kernels/`＋`modules/`＋`algorithms/`）。

## 在线版

**主入口（国内快）：https://poe2.stair1123.cn/**（腾讯云 EdgeOne Pages，Gitee push 自动部署）
备用入口：https://hippo1096.github.io/poe2-build-kit/（GitHub Pages，主树页在根路径，异界页在 atlas.html）。
由 `.github/workflows/deploy-pages.yml` 自动建页发布（push 即部署）；顶栏「示例BD」下拉是内置预设
（仓内 `presets/*.json`，加一份 JSON 就多一个预设）。数据快照在 `data/`，客户端更新后跑
`python sync_data.py` 刷新并随代码提交。

把 BD 主树对照图和异界树工具按「数据与壳分离、加一个功能只加一个文件」的方式重写。
旧的两个工具（`bd-treemap`、`atlas-tree-map`）2026-12-09 已退役，移进工作区垃圾箱隔离区。

模块化照技能库的范本 `modular-plugin-blueprint` 做：每个模块带清单自述（提供什么、需要谁、监听什么、发什么），内核按声明注入服务，审计脚本核对自述、清单、代码三者一致。

## 现状（2026-12-09）

| 部分 | 状态 |
|---|---|
| 主树页：底图、缩放平移 | 已做，与现行页面基线逐项一致 |
| 主树页：搜索、悬停提示、定位动画 | 已做，与现行页面同一份操作脚本结果逐项一致 |
| 主树页：档位编号、已点与通路、多 BD 同屏、顺序面板 | 已做，与现行页面的状态基线逐项一致 |
| 存档导出、导入；加载 BD 文件 | 已做；字段与现行页面相同，文件转换器与建页用的转换器逐字段对过 |
| 只授权「已点文件夹」`picked/` 一个 | 已做（1212 用户定）；BD 文件放 `picked/bd/`。第一次点「导出已点」选一次 `picked` 并允许（主树页也可以点最右的「↻刷新BD」）；之后「导出已点」直接写入，「导入已点」「加载BD」是两个下拉。浏览器重启后权限被收回：下拉里选「🔁恢复文件夹权限」，只弹一个权限确认，不选文件夹。单独的「连接文件夹」按钮 1214 按用户意见从主树页去掉了。**异界页按需保留**（1214 用户要求加回）：顶栏有「🔗连接文件夹」，没有可用的文件夹授权时才显示（从没连过、或浏览器重启后权限被收回），点它走原来的连接流程，连上后消失；授权正常时隐藏、不占位。测试 `tests/test_atlas_connect.js` |
| 「↻刷新BD」按钮（1213 用户令保留，1214 按实测返工） | 已做；主树页顶栏最右。从「加载BD」下拉加载过以后，浏览器把 BD 和文件名一起记住；以后打开页面点它就重读那份文件（在硬盘上改完 BD 不用再在下拉里找）。权限被收回（浏览器重启后）只弹权限确认；浏览器从没连过这个文件夹才弹一次选文件夹窗口。没加载过 BD 时点它＝连接文件夹。浏览器只记住了 BD、没记住文件名（旧数据）的只出提示；从选文件窗口加载的说明刷新不了、要重新选；文件被改名或删掉时点名说找不到；文件内容坏了报原因、页面上原来的档位不动。**手动标了已点再刷新，编号、通路、正在看的档、手动已点都不变**（1214 晚修：原来重建档位时把用户已点也当成「底子」从点法里剔掉，点一下刷新编号就从 1 重数；现在合法点击序只把开荒档当底子）。测试 `tests/test_refresh_bd.js`（模拟环境）＋`tests/dir_auth_real.js`、`tests/refresh_real.js`（真浏览器） |
| 接续点单（开荒点完→洗点→毕业） | 已做；真实样本逐步模拟合法 |
| 页面文字（1214 修） | 客户端词条原文里的分行记号（一个反斜杠加字母 n）建页时换成真换行，提示里分行显示（主树 47 个节点、异界 29 个，如「多面大师」的获得技能行）；中文名是占位符（`[DNT-UNUSED] …`，客户端没翻）而英文名不是的节点，显示英文名并在名字后标「中文未译」（现在四个：永动 Perpetual Motion、Bladekeeper、Throne of Blades、Blademaster）。规则只看名字本身，不写死节点号，与职业无关。测试 `tests/test_display_text.js` |
| 升华节点装进主树页、随 BD 的升华职业切换（1213 做） | 已做：508 个升华节点（排除客户端标了未使用的职业）装进页面，默认全部隐藏；加载 BD 后只显示该档升华的那一组，换档跟着换，BD 没写升华就一组都不显示。Maxroll 导出件每档带 `ascendancy`（编号如 `Sorceress3`），升华点夹在点法历史里，靠节点号认，已与主树点分开记。升华点的通路与编号、设计稿升华段已做；未尽见短期记忆仓根的总未尽账本 |
| 异界页面 | 已做；与现行异界页基线逐项一致（推荐顺序换成分阶段方案；已点连线在路线走不通时沿地图连线接上，均为有意偏离） |
| 异界分阶段规划（计算工具） | 已做；页面用的「复用」一路不洗点、**阶段先后是硬优先级**（第一阶段引路石续航最早到手）：**主树 95 点、深渊树 8 点、裂隙树 4 点**（0.5 起各树的点数不通用，不能相加；三棵合起来就是 57/70/98/107 那个数），是这个口径下的**全局最优**——逐级把并列最省的方案列全、各自往后接着算（`compute/plan_atlas.py`，约 20 分钟；加 `--quick` 几秒出结果，最终多 2 点；只改先后不重算加 `--reorder`）。编号每棵树自己从 1 编起，树内目标优先（先打通本阶段目标，路过的小点顺路点掉）；「自由」只作对照（现行版本不能洗点） |
| 自定义 BD 桥接脚本（`bd_design.js`） | 已做：手写设计稿的查号、校验、导出（测试 18 项）；按代价选路 `route`（测试含决斗者真实样本） |

重写方案与进度在项目 `120802-流放2天赋树工具重写/`（`002过程/120802-重写方案.md`）。

## 目录

- `build.py` 建页：读数据真源 ＋ 拼内核与模块 → `out/` 下的单文件页面。每次建页先跑审计。
  数据在建页时打进页面，不让网页去读文件：本地网页直接读旁边的文件会被浏览器拦（Chrome 实测 `fetch`、`XHR` 都失败），要直读就得常驻一个本地服务，不值得。
- `check.py` 一致性检查：新页面与 `tests/baseline/` 逐项比，并先证明检查本身能报错。
- `kernels/core.js` 页面内核（约 100 行）：模块登记、按声明注入服务、事件、装载校验。事件名只在这里登记。
- `algorithms/` 纯计算，一个算法一个文件：合法点击序与点法缺失时的算法生成、已点通路（`tree-grow.js`，两页同一个长树算法）、接续规划、存档读写、按代价选路（`route-by-cost.js`）、点集定了之后的先后（`order-by-weight.js`），这两个只给 `bd_design.js` 用，不装进页面）。
- `modules/` 页面模块，一个文件一件事；`build.py` 按配置装入。
- `modules/*-page.js` 页面设定：每页一个、必须排最前面，只写两页**必须**不同的两项——这页是哪棵树（存储键前缀、存档来源标记）、连线的起点怎么定；画法、标记方法、搜索规则、连线算法两页同一套，在共用模块里。
- `modules/marks.js` 叠加层：已点绿点、档位光晕、关键点虚线环、序号徽章，两页同一种画法。
- `modules/bd-source-*.js` 文件格式转换器：认得哪种 BD 文件就装哪个；页面其余部分只接触转换后的档位列表。
- `modules/class-switch.js` 按职业切换的节点：有的位置几个职业共用，游戏里按职业显示不同的一行（决斗者与佣兵共用的起点右出口：决斗者看到攻击伤害，佣兵看到投射物伤害）。**职业跟着加载的 BD 走**：BD 文件写了职业（`bd_design.js export` 会把设计稿的 `class` 带出来）就自动按它显示，两档职业不同时按正在看的那一档；BD 没写职业时各节点显示天赋表里的默认一行（不沿用上一个 BD 的职业），悬停提示末尾列出各职业的版本。顶栏不设职业下拉（1213 用户定：点上的详情按 BD 展示）。
- 升华的位置（1213 用户定：在天赋树中间；1220 三次定口径，终版＝「预设全点满虚拟轮盘」）：每个职业取其全部升华组以各自根对齐的点集并集（点满虚拟点法）定区域大小，同职业各组共用缩放与落点；轮盘最低点贴住职业头像（头像→升华根的跨区连线进 ascLinks 只画不进邻接）；缩放自 1.35 向下取「连接区外节点不压主树点、升华连线不穿主树连线」的最大值。约束豁免头像连接区（300 内的点＋与头像相连的线）——空洞不是圆，贴头像必然「出圆」。`tests/asc_placement_check.py` 按此口径断言。
- `modules/ascendancy.js` 升华节点：各组在树的外围，只显示正在看的那一档 BD 写的升华；隐藏交给底图模块的 `setHidden`（节点与连线一起藏、不进搜索范围）。
- 职业入口头像（1220 用户令）：客户端解包的官方职业插画（assets/class-illustrations/ 12 张 dds，解自国服 Bundles2 的 Art/2DArt/BaseClassIllustrations）缩 256 转 data URI 内嵌，盖在入口菱形上（图在最上层，根节点小圆被盖住不露）；入口 6 位 12 职业两两共用，显示哪个跟 class-switch 的当前职业。升华根（isAscendancyStart）是通路锚点不是天赋点：建页打 root 标——不可点、不进搜索、悬停无详情、误点回读自动剔除，BD 计数从不含它（tests/test_ascendancy.js 断言）。
- 升华点的效果文字（1213 做，项目 121306）：数据来自真源，页面不补字。三种形态——①「获得技能：某技能」（天赋表词条列是空的约 50 个核心点，如 锻炉热浪、尊崇导师）；②「从中选一」（战旗领主、植入宝石、酿造灵药、炼狱之契、寻路者等 13 个，悬停提示列选项，与主树的多选一同一种操作）；③数据里确实没有的，悬停提示标一行红字「效果文字待补」（在用的只剩 武器大师、防御流派、无限弹药 等 4 个）——不编字。
- 按升华职业切换（1213 做）：与按职业切换同一张做法。BD 的升华写「深渊巫妖」时，巫妖一组的 13 个节点换成深渊巫妖那一行（数据在客户端「升华天赋替换表」）；深渊巫妖自己没有节点，显示的是巫妖的图。BD 没写时显示原行，悬停提示末尾列出深渊巫妖的版本。
- 已知漏配（核对 Path of Building 时发现，未改，会动到异界树）：选项行的内部 Id 带结尾下划线的，建库的选项规则不认——骑士「战旗领主」少第五项「瓦尔战旗领主」；异界树有 6 个多选一节点同样漏选项（繁育计划、旅人之殇、精密投资、力量均衡、战略优势、耕海）。补法与证据记在项目「121306-流放2升华节点三件」。
- 升华段（1213 做）：设计稿顶层写 `"ascendancy": {"name": 升华名, "goals": […目标，按先后], "costs": 可省, "budget": 可省}`，`route --write` 用同一条按代价选路、从该升华的起点算出通路并写回 `ascendancy.history`；导出的 BD 带升华职业与升华点。页面上升华单独编号（面板「升1、升2…」）、单独画通路，花升华点、不占主树点。`find --asc <升华名>` 查某个升华里有什么。升华点单价：每个节点 1 点、核心点也是 1 点，一共 8 点（口径见资料库方法论卡第九节「预算」）；`notableCost`、`budget` 可省，默认就是 1 和不查，写了预算超了会报错并点名超了几个。
- `bd_profile.py` 给 BD 画像、按画像筛升华点（1213 做）：`python -X utf8 bd_profile.py <BD 文件> [升华英文名 …]`。画像＝已点主树的词条按类别数出来的权重（打什么伤害、靠什么承伤、吃什么加成），不手填；升华点分相关／混合／不相关／判不了（没有词条的门槛点）。选升华点先跑它，再用 `bd_design.js route` 的升华段算通路。关键词字典目前只覆盖攻击／近战／护甲类。
- `bd_design.js` 自定义 BD 桥接脚本：设计稿里节点写名字或节点号都行，`find`／`find-atlas` 查号，`check` 校验（点数、从起点连通、点法顺序、异界只能一路加），`export` 导出成主树页能加载的文件（`picked/bd/设计-<名字>.json`）和异界已点存档（`picked/`）。节点表取自建页脚本的页面数据（`build.py --dump`），点法重放与存档写法用页面自己的代码，校验不过退出码为 1，换游戏版本后可以当闸。示例稿看 `user/设计稿-决斗者-世界切割者.json`（0.5 时期的示例稿已清退：它的点法在 1.0 树上不成立）。
- `bd_design.js route` **按代价选路**（1213 做）：设计稿不手填顺序，改写 `route`——`goals`（要哪些点、先要谁）＋`costs`（代价表：从上往下的规则，第一条对上的说了算，越小越愿意走）。换了 BD 只改 `route`，选路规则不用重写。**默认做法（1214 按对照表 121402 裁定换成整数规划）**：点集由整数规划一次求出「总代价最低」（`route_solver.py`，scipy 自带的 HiGHS，不另装东西；求解器自己证明了最优才算数），先后默认**按权重就近**（1214 晚改，`algorithms/order-by-weight.js`；1216 修：距离从裸跳数换成**累计通行代价**——原先穿一串便宜属性点与穿几个贵点同价，会让属性走廊抢道；`--order near` 同一口径、只是不看价值；点集不变）：从职业起点出发，每一步在「从已点区域能走到的目标」里按「价值 ÷ 到已点区域的最低累计通行代价」挑下一个，顺路的先拿，价值明显更高才绕远；并列时按设计稿里写的先后。价值＝资料库方法论卡第二件①的评分（基石 40／核心 30／专精 20／小点 10，加效果文本里最大百分数÷10，词条按职业取）。起因＝用户在页面上看出：5 号点旁挂着一条只能从它进的死胡同支叉，路线却到第 33 点才回来点。原来的两种排法保留：`--order design` 照设计稿里目标的顺序、`--order near` 就近先通（都不看价值）。对照数字：决斗者这份稿贪心 123 点／代价 89.1，整数规划 117 点／81.3。原来的贪心保留，`--method greedy` 可选。**求不出就退回贪心**——求解库不在、求解报错、超过时限（默认 60 秒，`--limit 秒` 可改），输出里会写明「这次退回了贪心」和原因。升华段仍用贪心。词条按设计稿写的职业取（按职业切换的节点，默认一行是别的职业看到的）。不带 `--write` 只预览并报告每个目标第几点到、每条规则各吃掉哪些点、属性点建议；带 `--write` 把顺序写回设计稿并接着校验、导出。范例＝`user/设计稿-决斗者-世界切割者.json`（1214 已按整数规划重算）。`find` 加 `--class 职业` 按那个职业看到的词条查。
- `split_stage_paths.py` **纯几何通路切分（1218 做，取代 `_work/` 旧硬编码切分脚本）**：成型稿主树点序不动，按「新点接入点≠上一击序点即开新通路」拆成一档一条通路的分步稿（累计前缀、分批给）；自动识别主树末尾升华点与升华名，内置客户端宝石 ID 审计闸。用法：`python split_stage_paths.py --design <成型稿.json> --out user/设计-<BD名>-分步.json --name <前缀> --from 1 --to 6 --skills user/技能-<BD名>-分步.json [--asc-start <末档号>]`；技能配置支持数字键起始档与 `<档位号>_append`。活范本＝`user/设计-决斗者-世界切割者-分步.json`＋`user/技能-决斗者-世界切割者-分步.json`。
- 属性小点建议（1213 做，项目 121303）：+5 任意属性的小点，页面上标出建议选哪项。建议写在设计稿的 `route.attrs`（`{"default": "力量", "pick": {"节点号": "敏捷"}}`，换建议改设计稿不改代码），`export` 把它写进 BD 文件顶层；页面上只有「正在看的那一档」里点了的属性点带标记——节点下方挂一个金字（力／敏／智）、左侧面板那一行末尾写「→ 力量」、悬停提示加一行「建议选」。BD 没写建议就什么都不标（不替用户猜）。建议只有力量／敏捷／智慧三项，写错或不点属性的小点被点名，导出会拦下。
  **两种标记**：按默认建议的点是金色字；点名改过的点（为配装备把某个点的力量换成敏捷这类，写在 `pick` 里）是品红色字、外面再套一个同色的环，悬停时说明「原建议什么、为配装备改的」。
- **编号固定**（1213 用户令，原口径「开荒档＋已点不编号」作废）：一个点的编号＝它在这一档点法里的位置。手动点掉已点之后编号不跳，递进沟通时说「第 37 点」对得上同一个点；图上已点的点也带着自己的编号。「还要点几处」（面板列表、芯片上的「+N」）照旧扣掉已点，所以面板里的行首编号会跳号——跳过去的是已经点掉的。升华点另编一套（升1、升2…），同一口径。- `compute/` 计算工具，离线跑；产物进 `computed/<名字>/plan.json`，带出处。侍从配装可跑 `python -X utf8 compute/plan_companion_gear.py "user/设计稿-决斗者-充能挥砍-骑士.json" --out "computed/companion-gear/plan.json"`（读取 v2 设计稿的 `equipment` 段）；只算有出处的机制、组合依赖与价格快照，不补面板 DPS，专项测试＝`python -X utf8 tests/test_companion_gear_plan.py`。
- **v2 统一模型与轻量编排**：设计稿可写 `schemaVersion: 2` 并携带 `equipment` 段（旧稿按 v1 兼容），`bd-model` 只做结构/引用校验；`bd-exporter` 独立负责游戏 `.build` 组装，主程序只注入页面与文件服务。完整重算到临时目录用 `python -X utf8 compute/plan_bd.py "user/设计稿-决斗者-充能挥砍-骑士.json" --out "D:/tmp/bd-plan"`：模型/天赋校验与装备计算并行，网页导出与游戏导出/回读依次执行，写 `orchestration.json`；专项＝`python -X utf8 tests/test_bd_orchestrator.py`。
- `user/` 用户数据：档位中文名、异界路线阶段、各区起点名（含页面上每棵树的显示名）。改这里不用改代码。
- `tests/audit.js` 静态审计：核对自述、清单、代码三者一致、没有私通，并把每一页真装一遍。
- `tests/` 基线与测试；`tests/fixtures/` 存测试样例（Maxroll 原始导出件、旧页面留下的已点存档）。

## 模块怎么交互

模块名＝命名空间＝服务名。入口 `apply(ctx)` 返回的对象就是它对外的全部服务，挂在 `Trees.env.<模块名>` 下。

用别人的服务只有两条路：

- **要服务**：在清单 `inject` 里声明，内核注入 `ctx.<服务名>`；写法 `{ 服务名: 'required' | 'optional' | [用到的成员…] }`。写了成员名就逐个核对，缺一个拒载。
- **收事件**：在清单 `listens` 里声明。事件带信封 `{ id, type, source, time, data }`，发布者不知道谁在听。

三条硬规矩，由审计脚本把关：

- 只能写自己的服务。要改别人的状态，让对方提供函数。
- 用别人的服务必须原样写 `ctx.谁.名字`，不许先存到变量里（存了就查不出来）。
- 文件头的 `[BLUEPRINT-MODULE]` 自述块必须与清单逐项相同。

### 交互总表

下表由 `node tests/audit.js --table` 从清单派生，改了清单要重新生成贴在这里。

| 模块 | 提供 | 需要 | 监听 → 发 |
|---|---|---|---|
| archive | exportData、exportPicked、importPickedText、loadBdText、refreshMenu | page（tree）；picked（pickedOrder、choices、loadPicked）；viewer（byId、adj、startIds、applyView）；search（count）；bd-layers（optional） | — → — |
| ascendancy | cur、followBd | viewer（byId、setHidden）；bd-layers（curLayer、LASC）；search（optional） | — → — |
| atlas-page | tree、pickedPath | — | — → — |
| atlas-stages | mode、refreshStage、renderStages、leftWidth、seqToggle | viewer（byId、adj、el、clear、view、applyView、edgeEls）；detail（setTip）；page（tree） | view:change → node:select |
| attrs | isAttr、suggestOf、defaultOf、kindOf、shortOf、COLORS、render | viewer（el、clear、view、byId）；bd-layers（LATTRS、LAYERS、curLayer） | view:change、layer:change → — |
| bd-exchange | fromWeb、fromGame | — | — → — |
| bd-exporter | exportBuild | — | — → — |
| bd-model | validate、equipmentOf | — | — → — |
| bd-layers | RAW、SEQS、SEQPOS、LNAMES、LCOLOR、LAYERS、LCLASS、LASC、LATTRS、ASCPTS、ASCSEQ、ASCPOS、ASCSTART、BASE、LATTRS、campKey、curLayer、visibleLayers、inL、staleNote、rebuildBD、renumber、refresh、layerInfoOf、buildChips、syncMarks、setCurLayer | page（tree、pickedPath）；viewer（byId、adj、startIds、edgeEls、clear、applyView、setIsoKeep）；picked（picked）；marks（setSources、renderOverlays）；search（optional）；seqpanel（optional）；class-switch（optional）；ascendancy（optional）；attrs（optional） | picked:change → layer:change |
| class-switch | cls、asc、followBd | viewer（byId）；bd-layers（curLayer、LCLASS、LASC）；search（optional）；seqpanel（optional） | — → — |
| detail | tipEl、tipText、setTip | viewer（byId、adj、view、ids、select、dragging）；bd-layers（optional）；picked（optional）；class-switch（optional）；attrs（optional） | node:select、node:click → — |
| flyto | flyTo | viewer（byId、view、nodeEls、el、applyView）；seqpanel（optional）；atlas-stages（optional） | node:select → — |
| marks | renderOverlays、overlayLists、setSources、markSources | viewer（el、clear、view）；picked（optional） | picked:change、view:change → — |
| passive-page | tree、pickedPath | — | — → — |
| picked | picked、pickedOrder、pickedEdgeSet、choices、cycleChoice、recomputePickedPath、togglePick、loadPicked、pkToggle | page（tree、pickedPath）；viewer（applyView、startIds、adj、byId、edgeEls）；marks（renderOverlays）；search（optional）；atlas-stages（optional） | node:click → picked:change |
| search | count、countEl、bar、updateCount | viewer（ids、byId、nodeEls、clear）；picked（picked、pkToggle）；seqpanel（optional）；atlas-stages（optional） | — → node:select |
| seqpanel | renderSeq、leftWidth、seqToggle | page（tree）；viewer（byId）；bd-layers（SEQS、SEQPOS、LCOLOR、LNAMES、buildChips、setCurLayer、ASCSEQ、ASCPOS、LASC）；attrs（optional） | — → node:select |
| transition | transition | viewer（byId、adj、startIds）；picked（picked）；bd-layers（LAYERS、LNAMES、campKey）；search（count） | layer:change → node:select |
| viewer | byId、ids、adj、startIds、view、dragging、selected、select、nodeEls、edgeEls、el、clear、applyView、setIsoKeep、setHidden | — | picked:change → view:change、node:enter、node:leave、node:click |

## 用法

```
python build.py                 # 出页面到 out/（先跑审计，不过就不出页）
python check.py                 # 与基线比对＋存档模块＋转换器对账＋自证（先故意改坏，确认真能报错）
python build.py --dump passive|atlas   # 只输出这一页的页面数据（JSON）；bd_design.js 用它，与页面同一口径
node bd_design.js find|find-atlas|check|export|route|build ...   # 自定义 BD：查号／校验／导出／按代价选路／导出 .build，用法见文件头
# 双端转换（仅天赋）：在本工具根目录运行，使用 Node.js、Python 和同版本的 poe2-translators/inputs 与 store。
# 设计稿是编辑源。export 生成一份网页多档 JSON；build 可直接吃该网页成品或设计稿，分档写出 .build。
# 请使用空输出目录，build 可覆盖同名件。退出码非 0 时整批勿部署，即使已有部分输出。
node bd_design.js build "picked/bd/设计-决斗者-充能挥砍-骑士.json" --out "out/骑士导出"
node bd_design.js from-build "out/骑士导出/决斗者-充能挥砍-骑士-开荒.build" "out/骑士导出/决斗者-充能挥砍-骑士-侍从解锁.build" "out/骑士导出/决斗者-充能挥砍-骑士-进图过渡.build" --out "out/骑士回读.json"
node tests/test_bd_exchange.js    # 只写临时目录；反查拒绝覆盖。另测未升华档：node tests/test_profile_switch.js
# 测试口径（1216 用户定）：默认只跑受影响模块的专项测试与边界测试；全量回归约八分钟，今后不默认跑，确需时先说明成本并请用户确认。
# 静态边界：node tests/audit.js </dev/null（只核模块自述、依赖和私通，不能代替实机验证）。
# 游戏端：核对档数、编号、职业后放到系统文档/My Games/Path of Exile 2/BuildPlanner/，不在 WeGameBuildPlanner 重复放。
# 网页端：一个同职业 BD 一份文件。反查按输入顺序，不按文件名排序；选择新输出名，不覆盖原设计稿。
# 边界：支持本工具的单变体数字点序，非任意 Maxroll 存档。增删历史须先还原。游戏版转换天赋，并原样透传各档 skills 推荐（含 support_skills 与 additional_text），写入前校验形状；装备槽仍为空。
# 反查不能恢复属性建议、原阶段条件及网页显式 null；即便职业为 Knight，若无升华节点也仍然是 0 点。
# 页面按阶段配色；相邻档有退点才显示洗点芯片，不作为额外档位。实机认档不代表实战强度已验证。
node bd_design.js route user/设计稿-决斗者-世界切割者.json   # 先选路再排先后；大图裁剪只保证候选范围，求解不了会明示退回贪心
# route.continueFrom：同职业单档设计稿的相对文件名。用其中唯一一条主树 history（逐点、相邻、无重复）作不动前缀；新增点从整片已点区域出发。增删事件须先还原。只用真实已点部分，不把未来计划当实树。
# route.keepFrom：另一个选项，只固定上一稿的目标（不递归），允许过路点改道，不保留点序。两种模式互斥。前者只计新增，后者仍计重选的过路点，不能直接比代价。
# 默认 weight＝类别价值÷到已点区的最低累计通行代价（1216 修，原先只数裸跳数），按选中点集逐轮重算，同分按目标原序；不是伤害模拟。--order design 只照目标先后，不用权重；--order near 同一代价口径、不看价值。未解锁的收益先从目标中排除，仍需核对过路点。
python route_solver.py <输入 JSON> --limit 60   # route 命令调的求解器（一般不直接用）；只依赖本机已装的 scipy
node tests/test_class_switch.js  # 按职业切换的节点：职业只跟加载的 BD 走（20 余条断言）
node tests/test_ascendancy.js  # 升华节点：装页、默认隐藏、随 BD 的升华切换（18 条断言）
node tests/test_asc_text.js  # 升华点的效果文字（获得技能／从中选一／效果文字待补）与按升华职业切换（33 条断言）
node tests/test_bd_design.js    # 桥接脚本测试（样例当场从数据真源取，换版本后照样能跑）
node tests/test_route_by_cost.js    # 按代价选路：固定样例＋穷举对照＋决斗者真实样本（初版选路稿重算须复原 12-12 手调稿）
node tests/test_route_order.js    # 点集定了之后的先后按权重就近：价值分、小图手算样例、决斗者真实样本（支叉紧跟 5 号点完）
node tests/test_display_text.js  # 页面文字：词条分行照常换行（两页）、中文未译的节点显示英文名（环境变量 PAGES_DIR 可指定从哪个目录读页面）
node tests/audit.js --table     # 按清单打印模块交互总表
node tests/test_algorithms.js  # 算法固定样例
node tests/test_tree_grow.js     # 已点通路（两页同一个算法）
node tests/test_transition.js out/BD天赋树.html   # 接续规划：小样例＋真实存档样本
node tests/smoke_real.js out/BD天赋树.html passive tests/fixtures/<BD>.json   # 真浏览器加载一遍（有报错则退出码非 0）
python compute/steiner_exact.py # 求解器自测
python compute/plan_atlas.py    # 异界分阶段规划，写 computed/atlas/plan.json（要装 scipy，约 20 分钟出全局最优；加 --quick 几秒）
python tests/test_plan_atlas.py # 逐点模拟分阶段规划是否合法，并断言「复用」的全局最优性
node tests/capture_step2.js <现行页面成品> tests/baseline/bd-搜索详情定位.json   # 基线来历；旧页面已退役，现在只对旧页面副本可用
```

依赖：Python、本机已有的 scipy（整数规划）、Node（检查用）。没有 scipy 时 `compute/` 跑不了，页面不受影响。

## 怎么加模块

1. 在 `modules/` 新建一个文件，照 `search.js` 的写法：文件头自述块 ＋ 清单（名字、提供、需要、监听、发）＋ 入口 `apply(ctx)`，把要提供给别人的东西挂到 `me` 上并 `return me`。
2. 用别人的服务，在清单 `inject` 里声明，代码里原样写 `ctx.谁.名字`；要等全部模块装完再做的事用 `ctx.onReady` 登记。
3. 在 `build.py` 的 `PAGES` 里把模块名加进那一页的 `modules`（必需的服务要排在前面）。
4. 运行 `python build.py`。自述、清单、代码对不上，用了没声明的服务，有人监听却没人发的事件，都会被拦下，不出页。

硬约束：`algorithms/` 与 `bd-source-*.js` 必须是纯计算，不碰网页元素、不读浏览器存储。

## 验收口径

新页面与现行页面在同一份数据上输出一致才算过；有意偏离先写进清单。观感由用户目测。

## 来源

重写项目 `120802-流放2天赋树工具重写`；方法论是技能 `modular-plugin-blueprint`；数据真源是 `poe2-translators/store/`。

## 跑测试

测试一律把导出件写到临时目录（`bd_design.js` 的 `--out`），不许动 `picked/`、`user/`；`run_all.py` 跑前跑后比对这两个目录，变了就判不过（1213 实证：没带 `--out` 的测试把用户的 BD 覆盖过）。
`python tests/run_all.py`：一条命令跑全部现行有效的测试（约 2 分钟，要起无头 Chrome）。改任何模块前后各跑一次。现在 20 套。
「测试不动用户数据」这道闸两个方向都验过（1213，项目 121306）：不动时通过；故意往用户设计稿末尾追加 1 个字节，它判「不过」并点名文件、全量退出码为 1（验完逐字节恢复）。

## 代价表从语料算出；敏感性；某一簇能不能省（2026-12-15）

- `python cost_table.py`：从上版真人 BD 语料生成 `user/代价表-上版语料.json`（约 8 秒），设计稿 route 里写 `"costTable": "代价表-上版语料.json"` 引用它，不再手填 costs。来历、区间、局限见资料库方法论卡第十二节。
- `node bd_design.js route <设计稿> --alts N`：一题多解，另列 N 个代价在最低值 1% 以内的点集。求解内核＝装了 OR-Tools 用 CP-SAT（证不到最优会如实写「找到的最好解」），没装退回 HiGHS；`POE2_TREES_ENGINE=highs` 可指定。
- `python cost_sens.py [设计稿]`：代价表的敏感性（每个变体只换一样，看路线变不变），默认贪心、约 40 秒。
- `python route_dropcheck.py <设计稿> <节点号或名字> …`：某一簇点能不能省——拿掉后哪些目标断开、接回来最少另点几个。
