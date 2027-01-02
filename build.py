# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-08
"""建页：读数据真源 ＋ 拼内核与模块 ＋ 拼用户数据 → 单文件页面。

页面靠桌面快捷方式以 file:// 打开，所以必须单文件：模块在建页时拼进去。
加一个模块文件＝多一个模块，本脚本按目录全量装入，不用改别处。
用法：python build.py            出全部页面到 out/
      python build.py --check    只做检查，不出页
      python build.py --dump passive|atlas   只把这一页的页面数据打成 JSON（自定义 BD 桥接脚本 bd_design.js 用）
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LIB = ROOT.parent / 'poe2-translators'          # 翻译器库
STORE = LIB / 'store'                           # 数据真源目录
OUT = ROOT / 'out'

# 开源自包含形态（GitHub Pages 建页）：仓内 data/ 是数据真源快照，外部真源优先。
# 两处数据内容一致（sync_data.py 维护），真源在 poe2-translators/store。
def _store_ok(p):
    return (p / 'MANIFEST.json').is_file() and (p / 'tree' / 'passive.json').is_file() \
        and (p / 'derived' / 'atlas-view.json').is_file()

if not _store_ok(STORE):
    STORE = ROOT / 'data'

import re

_TAG = re.compile(r"\[([^\]|]*)\|([^\]]*)\]")  # [内部标识|显示文字] -> 显示文字
_BRACKET = re.compile(r"\[([^\]]*)\]")  # 余下的 [文字] -> 文字


def strip_tags(text):
    """去掉 poe2db 文本里的方括号标记（自 adapters/_official.py 收编，逻辑同源）。"""
    text = _TAG.sub(r"\2", text)
    return _BRACKET.sub(r"\1", text)

# 每页一份小配置：树是哪棵、装哪些模块、标题
PAGES = {
    'BD天赋树.html': {
        'title': '天赋树',
        'tree': 'passive',
        'algorithms': ['order-valid', 'tree-grow', 'tree-grow-weighted', 'order-transition', 'archive-format'],
        'sources': ['bd-source-canonical', 'bd-source-maxroll'],
        # presets（示例BD 下拉）0103 用户令摘除：规划模式已覆盖其场景，机制与 presets/ 数据保留给将来「预设库」
        'modules': ['passive-page', 'viewer', 'marks', 'picked', 'bd-refund', 'bd-layers', 'attrs', 'seqpanel', 'search', 'class-switch', 'ascendancy', 'detail', 'flyto', 'transition', 'archive', 'onboarding', 'picked-panel'],
        'protocol': 'bdmap-open',
        'hint': '滚轮缩放 · 拖动平移 · 单击切换已点标记（详情看鼠标悬停提示） · 回车搜索',
    },
    '异界天赋树.html': {
        'title': '异界天赋树',
        'tree': 'atlas',
        'algorithms': ['tree-grow', 'tree-grow-weighted', 'archive-format'],
        'modules': ['atlas-page', 'viewer', 'marks', 'picked', 'search', 'detail', 'flyto', 'atlas-stages', 'archive'],
        'protocol': 'atlasmap-open',
        'hint': '滚轮缩放 · 拖动平移 · 单击切换已点标记（详情看鼠标悬停提示） · 回车搜索',
    },
}


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


LITERAL_NL = '\\n'        # 客户端词条原文里的分行记号：一个反斜杠加字母 n（不是真换行）
PLACEHOLDER = '[DNT'     # 客户端里没翻的名字都带这个标记（DNT＝Do Not Translate），后面是内部代号不是名字


def clean(text):
    """去掉方括号标记，并把分行记号换成真换行（1214：以前原样显示成「武器组\\n每个武器组」）。"""
    return strip_tags(text or '').replace(LITERAL_NL, '\n')


def stats_of(o):
    return [clean(s) for s in (o.get('statsZh') or o.get('stats') or [])]


def display_name(node):
    """节点的显示名字与「中文未译」标记。中文名是占位符而英文名不是的，显示英文名并标出来；
    英文名也是占位符的（没有名字可换）照旧显示。规则只看名字本身，不看节点号，也不看职业。
    占位符要在去掉方括号之前认（去完方括号它就只剩 DNT-UNUSED … 了）。"""
    zh, en = node.get('nameZh') or '', node.get('name') or ''
    if PLACEHOLDER in zh and en and PLACEHOLDER not in en:
        return clean(en), True
    return clean(zh or en), False


# ---------------- 主树：真源 → 页面数据（与旧工具逐字段相同） ----------------
def choice_payload(choices):
    """页面里的选项列表：选项号、名字、词条。两页共用（真源里主树用 nameZh，派生视图已并成 name）"""
    return [{'id': str(o['id']), 'n': clean(o.get('nameZh') or o.get('name') or ''), 's': stats_of(o)[:2]} for o in choices]


def node_type(node):
    if node.get('isKeystone'):
        return 2
    if node.get('isNotable'):
        return 1
    if node.get('isMultipleChoice') or node.get('isJewelSocket'):
        return 3
    return 0


def edge_path(edge, left, right):
    import math
    ax, ay = left['x'], left['y']
    bx, by = right['x'], right['y']
    start = f'M {ax} {ay}'
    if 'orbitX' not in edge:
        return f'{start} L {bx} {by}'
    cx, cy = edge['orbitX'], edge['orbitY']
    va = ax - cx, ay - cy
    vb = bx - cx, by - cy
    # 两端到官方圆心的距离只有导出精度差，取均值；与 PoB2 一样用较短圆弧
    radius = (math.hypot(*va) + math.hypot(*vb)) / 2
    sweep = int(va[0] * vb[1] - va[1] * vb[0] >= 0)
    return f'{start} A {radius:.6f} {radius:.6f} 0 0 {sweep} {bx} {by}'


def load_store_tree(name):
    if not _store_ok(STORE):
        raise SystemExit('数据真源没建全：外部 ' + str(STORE) + ' 或仓内 data/ 缺 MANIFEST/tree/derived')
    tree = read_json(STORE / 'tree' / f'{name}.json')
    if tree.get('tree') != name:
        raise SystemExit(f'真源里的 tree/{name}.json 不是{name}树')
    return tree


def passive_payload(tree, builds):
    """主树页面数据。排除枯萎节点；轮盘中心图案单列。
    升华节点也装进来（1213，项目 121302）：带 asc＝升华英文名，页面上默认全部隐藏，加载 BD 后只显示该升华的那一组。
    客户端里标了未使用的升华（名字带 [DNT-UNUSED]）不装；主树与升华之间的跨区连线不装，免得主树寻路串进升华。"""
    live = {key: node for key, node in tree['nodes'].items() if node.get('id') and not node.get('isBlighted')}
    main = {key: node for key, node in live.items() if not node.get('ascendancyId')}
    asc = {key: node for key, node in live.items()
           if node.get('ascendancyId') and not str(node.get('ascendancyName') or '').startswith('[DNT-UNUSED]')}
    nodes, decorations, starts, start_ids = {}, {}, {}, set()
    for key, node in main.items():
        pos = {'x': node['x'], 'y': node['y']}
        if node.get('isMastery'):               # 轮盘中心图案，不参与天赋图与编号
            decorations[key] = pos
            continue
        for index in node.get('classStartIndex', []):
            starts[tree['classes'][index]['name']] = key
            start_ids.add(key)
        name, untranslated = display_name(node)
        nodes[key] = {**pos, 't': node_type(node), 'n': name, 's': stats_of(node)}
        if untranslated:                     # 中文名没翻（占位符）：显示的是英文名
            nodes[key]['untranslated'] = True
        if node.get('choices'):               # 多选一：母节点带选项（异界页同用这一个函数）
            nodes[key]['choices'] = choice_payload(node['choices'])
    # 按职业切换：几个职业共用的位置，各职业在游戏里看到的一行不同（职业名 → [名字, 词条]）。
    # 只留这棵树上有起点的职业（建页数据里不带没有起点的那几个）
    classes = [c for c in tree['classes'] if c['name'] in starts]
    for key, node in main.items():
        if key in nodes and node.get('variants'):
            nodes[key]['v'] = {c['name']: [clean(o.get('nameZh') or o.get('name') or ''), stats_of(o)]
                               for c in classes for o in [node['variants'].get(c['name'])] if o}
    # 升华放进主树正中间的空洞里（1213 用户定：升华应该在天赋树中间）。官方坐标里各组在树的外围，
    # 不是给「和主树画在一起」用的：整组等比缩放、再平移到主树中心。一次只显示一组，所以各组共用这一个位置。
    # 升华区放置（1220 用户三次定口径，最终版见下面 view_cls 处的注记）：以「职业起点→升华起点」真源连线为锚。
    import math
    mm = [n for n in main.values() if not n.get('isMastery')]
    mm_keys = {key for key, n in main.items() if not n.get('isMastery')}
    cx = (min(n['x'] for n in mm) + max(n['x'] for n in mm)) / 2
    cy = (min(n['y'] for n in mm) + max(n['y'] for n in mm)) / 2
    main_adj = {}                                   # 主树邻接（算第一圈距离用）
    for edge in tree['edges']:
        a, b = str(edge['from']), str(edge['to'])
        if a in mm_keys and b in mm_keys:
            main_adj.setdefault(a, []).append(b); main_adj.setdefault(b, []).append(a)
    main_lines = [((main[a]['x'], main[a]['y']), (main[b]['x'], main[b]['y'])) for a, ns in main_adj.items() for b in ns]   # 判穿越用
    start_gap = {key: sum(math.hypot(main[o]['x'] - n['x'], main[o]['y'] - n['y']) for o in main_adj[key]) / len(main_adj[key])
                 for key, n in main.items() if n.get('classStartIndex') and main_adj.get(key)}
    asc_root = {}                                   # 升华名 → (职业起点, 升华起点)，取自真源的跨区连线
    for edge in tree['edges']:
        a, b = str(edge['from']), str(edge['to'])
        for s, o in ((a, b), (b, a)):
            if s in start_gap and asc.get(o, {}).get('isAscendancyStart'):
                asc_root.setdefault(asc[o]['ascendancyName'], (s, o))
    ASC_MAX_SCALE, ASC_MARGIN = 1.35, 100

    def turn(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def crosses(p, q, r, s):                        # 两线段（按弦线）是否相交
        return (turn(r, s, p) > 0) != (turn(r, s, q) > 0) and (turn(p, q, r) > 0) != (turn(p, q, s) > 0)

    # 每个职业一颗「全部升华点满」的虚拟轮盘（该职业各组升华以各自根对齐后的并集）——区域大小由它定，
    # 同职业各组共用同一个缩放与落点（游戏里它们本来就是同一颗轮盘，一次只亮一组）。
    # 下缘贴头像：点集沿「头像→树心」方向最低的那个点正好落在头像上（1220 用户口径「根据各个职业的
    # 角色头像点算中间圆形区域直径，靠这个来确定升华区域」；此前按单组外接框/单组根锚定，顶部冒洞、底部够不着）。
    # 缩放从上限往下找同时满足三条约束的最大值：①节点离主树点 ≥100；②整组不出空洞圆；
    # ③升华连线不穿主树连线（只看①会从两条主干之间钻出洞外，1220 实测骑士组穿 4 根）。
    class_starts = sorted({sk for sk, _ in asc_root.values()})
    view_cls = {}
    for sk in class_starts:
        start = main[sk]
        names = sorted({n['ascendancyName'] for n in asc.values()
                        if asc_root.get(n['ascendancyName'], (0, 0))[0] == sk})
        ux, uy = cx - start['x'], cy - start['y']
        length = math.hypot(ux, uy) or 1
        ux, uy = ux / length, uy / length
        offset, lines = {}, []
        for name in names:
            rk = asc_root[name][1]; r0 = asc[rk]
            for key, n in asc.items():
                if n['ascendancyName'] == name:
                    offset[key] = (n['x'] - r0['x'], n['y'] - r0['y'])
        for edge in tree['edges']:
            a, b = str(edge['from']), str(edge['to'])
            if a in offset and b in offset:
                lines.append((a, b))
        low = min(vx * ux + vy * uy for vx, vy in offset.values())       # 最低点在根下方的投影（≈0，根就是最低点）
        # 贴头像是有意设计：约束检查豁免本职业自己的头像节点和它的第一圈连线（否则「离主树点≥100」与「贴头像」自相矛盾），
        # 其余主树节点与连线照旧
        local_xy = [(n['x'], n['y']) for key, n in main.items() if not n.get('isMastery') and key != sk]
        local_lines = [pair for pair in main_lines if (pair[0] != (start['x'], start['y']) and pair[1] != (start['x'], start['y']))]
        for step in range(int(ASC_MAX_SCALE * 100), 0, -1):
            s = step / 100
            px = start['x'] - ux * low * s                                # 最低点贴到头像上
            py = start['y'] - uy * low * s
            placed = {key: (px + vx * s, py + vy * s) for key, (vx, vy) in offset.items()}
            # 连接区豁免：头像附近的点（含贴头像的最低点）不受「离主树≥100」约束——贴头像是有意设计
            near = {key for key, (x, y) in placed.items() if math.hypot(x - start['x'], y - start['y']) < 300}
            far = [(x, y) for key, (x, y) in placed.items() if key not in near]
            if far and min(math.hypot(x - mx, y - my) for x, y in far for mx, my in local_xy) < ASC_MARGIN:
                continue
            if any(crosses(placed[a], placed[b], r, t) for a, b in lines for r, t in local_lines):
                continue
            break
        view_cls[sk] = (px, py, s)
    view = {}
    for name in sorted({n['ascendancyName'] for n in asc.values()}):
        group = [n for n in asc.values() if n['ascendancyName'] == name]
        if name not in asc_root:                    # 真源里没有起点连线的组：退回外接框居中、不缩放
            gx = (min(n['x'] for n in group) + max(n['x'] for n in group)) / 2
            gy = (min(n['y'] for n in group) + max(n['y'] for n in group)) / 2
            view[name] = (cx, cy, gx, gy, 1)
            continue
        sk, rk = asc_root[name]
        px, py, s = view_cls[sk]
        view[name] = (px, py, asc[rk]['x'], asc[rk]['y'], s)      # 根的落点、根的官方坐标、缩放

    def place(x, y, name):                           # 官方坐标 → 树中间的位置（以这一组的根为基准）
        tx, ty, gx, gy, s = view[name]
        return tx + (x - gx) * s, ty + (y - gy) * s
    def placed_edge(edge, a):                                        # 升华连线的圆心跟着节点一起挪（主树的连线原样）
        if a not in asc:
            return edge
        e = dict(edge)
        if 'orbitX' in e:
            e['orbitX'], e['orbitY'] = place(e['orbitX'], e['orbitY'], asc[a]['ascendancyName'])
        return e
    # 按升华切换（与「按职业切换」同一张做法，数据在客户端「升华天赋替换表」）：升华名 → [名字, 词条]，挂在节点的 va 上。
    # 只留这棵树的职业表里登记过的升华名；深潜巫妖这类「自己没有节点、借用另一组图」的升华记进 ascAlias（升华名 → 借的是哪一组的图）
    asc_all = {a['name']: a.get('nameZh') or a['name'] for c in tree['classes'] for a in c.get('ascendancies', [])}
    def variant_payload(o):
        return [clean(o.get('nameZh') or o.get('name') or ''), stats_of(o)]
    asc_alias = {}
    for key, node in asc.items():
        x, y = place(node['x'], node['y'], node['ascendancyName'])
        name, untranslated = display_name(node)
        nodes[key] = {'x': x, 'y': y, 't': node_type(node), 'asc': node['ascendancyName'], 'n': name, 's': stats_of(node)}
        if node.get('isAscendancyStart'):
            nodes[key]['root'] = True    # 升华根＝通路锚点（头像经它连进升华树），不是可点的天赋点（1220 用户指正）
        if untranslated:
            nodes[key]['untranslated'] = True
        if node.get('choices'):               # 多选一：升华里的 战旗领主／酿造灵药 这类，与主树节点同一种带法
            nodes[key]['choices'] = choice_payload(node['choices'])
        if node.get('variants'):
            va = {name: variant_payload(o) for name, o in node['variants'].items() if name in asc_all and o}
            if va:
                nodes[key]['va'] = va
                for name in va:
                    asc_alias[name] = node['ascendancyName']
    edges, seen = [], set()
    for edge in tree['edges']:
        a, b = str(edge['from']), str(edge['to'])
        pair = frozenset((a, b))
        if a == b or a not in nodes or b not in nodes or pair in seen or (a in asc) != (b in asc):
            continue
        seen.add(pair)
        # 职业入口连线（职业起点→第一个点，12 条）也画成普通底图线：它们是通路的一部分，画了通路线才从职业起点连贯地亮
        # （1214 用户拍板「画」；此前只用于路径搜索）。路径搜索用的是 edges 的邻接，与 path 无关
        path = edge_path(placed_edge(edge, a), nodes[a], nodes[b])
        edges.append([a, b, path])
    # 头像→升华根的跨区连线（真源里 26 根：6 个职业起点各连到本职业各个升华的起点）：只装进 ascLinks 作视觉连接线——
    # viewer 画它但不进 adj 邻接，寻路不会串进升华区。游戏里头像与升华树之间就是这根可见短连线
    # （1220 用户令「升华树要与角色头像起点接上」：此前一刀切砍掉跨区线，升华树看起来悬空）
    asc_links, seen_links = [], set()
    for edge in tree['edges']:
        a, b = str(edge['from']), str(edge['to'])
        pair = frozenset((a, b))
        if (a in asc) == (b in asc) or a == b or a not in nodes or b not in nodes or pair in seen or pair in seen_links:
            continue
        seen_links.add(pair)
        asc_links.append([a, b, edge_path(placed_edge(edge, a), nodes[a], nodes[b])])
    # 职业入口头像（1220 用户令「放个职业图标」→ 试图集徽记仍嫌难看，改从客户端解包的官方职业插画）：
    # assets/class-illustrations/ 下 12 张 1500x1500 官方插画（.dds，解包自国服客户端 Bundles2），缩到 256 转 data URI 内嵌。
    # 'classIcons'（类名 → dataURI）给 viewer 盖在职业入口菱形上；入口 6 个位置 12 个职业两两共用，显示哪个由 class-switch 的当前职业决定。
    import base64
    import io
    class_icons = {}
    try:
        from PIL import Image
        for illo in sorted((ROOT / 'assets' / 'class-illustrations').glob('*.dds')):
            img = Image.open(illo).convert('RGBA').resize((256, 256), Image.LANCZOS)
            buf = io.BytesIO()
            img.save(buf, 'PNG', optimize=True)
            class_icons[illo.stem] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    except ImportError:
        pass    # 构建环境没有 Pillow（如 EdgeOne）：页面退回无插画形态，其余功能不受影响
    # 初始视图按主树的范围算（升华在主树中间的洞里，不出这个范围）
    xs = [n['x'] for n in nodes.values()]
    ys = [n['y'] for n in nodes.values()]
    # 权重＝1÷代价表类别代价（代价表-1.0：用得上的小点 0.406 最顺路 → 权重最高；
    # 核心 0.5175、属性 0.5035、珠宝孔 0.4164、基石 1.6 最贵）。权重贪心选路用（0103 用户令「按权重贪心」）。
    for node in nodes.values():
        if node.get('t') == 2: w = 1 / 1.6
        elif node.get('t') == 1: w = 1 / 0.5175
        elif '珠宝' in (node.get('n') or ''): w = 1 / 0.4164
        elif node.get('n') in ('力量', '敏捷', '智慧'): w = 1 / 0.5035
        else: w = 1.0
        node['w'] = round(w, 3)
    return {'nodes': nodes, 'edges': edges, 'ascLinks': asc_links, 'classIcons': class_icons,
            'decorations': decorations, 'starts': starts,
            # 职业→可选升华（过滤 [DNT-UNUSED] 与无名项；onboarding 模块用）
            'classAsc': [{'name': c['name'], 'zh': c.get('nameZh') or c['name'],
                          'asc': [{'id': a['id'], 'zh': (a.get('nameZh') or a['name']).replace('[DNT-UNUSED] ', '')}
                                  for a in c.get('ascendancies', [])
                                  if not (a.get('nameZh') or a['name']).startswith('[DNT-UNUSED]')]}
                         for c in classes],
            'builds': builds, 'bounds': [min(xs), min(ys), max(xs), max(ys)],
            # 升华编号 → 升华英文名（Maxroll 导出件里档位写的是编号，如 Sorceress3）；升华中文名（提示用）
            'ascNames': {a['id']: a['name'] for c in tree['classes'] for a in c.get('ascendancies', [])},
            'ascZh': {**asc_all, **{n['ascendancyName']: n.get('ascendancyNameZh') or n['ascendancyName'] for n in asc.values()}},
            # 升华英文名 → 这一组的起点（升华通路从这里长；起点自己不占点、不编号）
            'ascStarts': {n['ascendancyName']: key for key, n in asc.items() if n.get('isAscendancyStart')},
            # 没有自己的节点、借用另一组图的升华（深渊巫妖 → 巫妖）：显示那一组，节点文字按 va 换
            'ascAlias': asc_alias}


def page_profiles(builds):
    """规范构筑 → 页面档位。同一档位只取第一个变体。"""
    out, seen = [], set()
    for b in builds:
        key = b['name'] if b.get('profile') is None else b['profile']
        if b.get('tree') != 'passive' or key in seen:
            continue
        seen.add(key)
        out.append({'profile': b.get('profile'), 'name': b.get('profile'), 'order': list(b['nodes']), 'alt': []})
    return out


def load_presets():
    """内置示例 BD：presets/*.json（规范构筑格式），随页面发布，访客免文件夹授权直接加载。"""
    out = []
    pd = ROOT / 'presets'
    if pd.is_dir():
        for path in sorted(pd.glob('*.json')):
            out.append({'name': path.stem, 'data': read_json(path)})
    return out


def bd_payload():
    tree = load_store_tree('passive')
    profiles = []
    for path in sorted((STORE / 'builds').glob('*.json')):
        profiles.extend(page_profiles(read_json(path)['passive']))
    names = read_json(ROOT / 'user' / 'display-names.json')['names']     # 用户数据：档位中文名
    return dict(passive_payload(tree, profiles), names=names, presets=load_presets())


# ---------------- 异界树：真源派生数据 ＋ 分阶段方案存档 ＋ 用户数据 → 页面数据 ----------------
ATLAS_TYPE = {'small': 0, 'notable': 1, 'keystone': 2, 'mastery': 3}      # 与主树的类型码一致


def atlas_payload():
    sys.path.insert(0, str(ROOT / 'compute'))
    import plan_atlas
    nodes, edges, roots, stages = plan_atlas.load_inputs()
    view = read_json(STORE / 'derived' / 'atlas-view.json')
    plan_file = ROOT / 'computed' / 'atlas' / 'plan.json'
    if not plan_file.is_file():
        raise SystemExit('异界的分阶段方案还没算：先运行 python compute/plan_atlas.py')
    plan = read_json(plan_file)
    if plan.get('source_hash') != plan_atlas.signature(edges, stages):
        raise SystemExit('异界的分阶段方案过期了（连线或阶段清单变过）：重新运行 python compute/plan_atlas.py')
    root_names = read_json(ROOT / 'user' / 'atlas-roots.json')['names']
    route_stages = read_json(ROOT / 'user' / 'atlas-route.json')['stages']
    # 每个节点属于哪个区：以本区起点为根，沿连线各走一遍
    gadj = {}
    for a, b in edges:
        gadj.setdefault(a, []).append(b); gadj.setdefault(b, []).append(a)
    home = {}
    for r in roots:
        home[r] = r; q = [r]
        while q:
            x = q.pop()
            for y in gadj.get(x, []):
                if y not in home:
                    home[y] = r; q.append(y)
    out = {}
    for nid, n in view['nodes'].items():
        out[nid] = {'x': n['x'], 'y': n['y'], 't': ATLAS_TYPE.get(n.get('type'), 0), 'n': clean(n.get('name')),
                    's': [clean(s) for s in n.get('stats') or []], 'deg': n.get('deg', 0)}
        if n.get('choices'):                  # 多选一：母节点带选项
            out[nid]['choices'] = choice_payload(n['choices'])
    lines = [[a, b, f'M {out[a]["x"]} {out[a]["y"]} L {out[b]["x"]} {out[b]["y"]}'] for a, b in edges]
    xs = [n['x'] for n in out.values()]; ys = [n['y'] for n in out.values()]
    return {'nodes': out, 'edges': lines, 'decorations': {}, 'starts': {}, 'bounds': [min(xs), min(ys), max(xs), max(ys)],
            'radii': [11, 20, 26, 17], 'roots': roots, 'rootNames': root_names,
            'stages': [{'name': s['name'], 'color': s['color'], 'ids': [str(t) for t in s['ids']]} for s in route_stages],
            'missing': [s.get('missing', []) for s in route_stages],
            'order': list(out),                 # 节点先后。节点号是数字串，进浏览器对象后会按号码重排，所以单列
            'signature': plan_atlas.signature(edges, stages),   # 与存档里的指纹对得上才说明存档没过期
            'plan': plan, 'mode': '复用', 'home': home}


PAYLOAD = {'passive': bd_payload, 'atlas': atlas_payload}


# ---------------- 拼页 ----------------
def js(text):
    """内嵌脚本里不能出现 </script>"""
    return text.replace('</script>', '<\\/script>')


def build_page(name, cfg, do_check=True):
    # 装入次序：内核 → 纯计算 → 页面模块（模块之间有依赖，列表的顺序就是装入的顺序）
    # 页面设定模块（*-page）必须排最前面：共用模块装入时就读它的设定
    if cfg['modules'][0][-5:] != '-page' or any(m.endswith('-page') for m in cfg['modules'][1:]):
        raise SystemExit('模块清单第一位必须是页面设定模块（*-page），且只能有一个')
    modules = [(ROOT / 'kernels' / 'core.js')] + [ROOT / 'algorithms' / f'{a}.js' for a in cfg.get('algorithms', [])] \
        + [ROOT / 'modules' / f'{s}.js' for s in cfg.get('sources', [])] \
        + [ROOT / 'modules' / f'{m}.js' for m in cfg['modules']]
    # 文件格式转换器是纯计算，装在页面模块之前
    missing = [str(p) for p in modules if not p.is_file()]
    if missing:
        raise SystemExit('模块文件不存在：' + '、'.join(missing))
    scripts = '\n'.join(f'<script>\n{js(p.read_text(encoding="utf-8"))}\n</script>' for p in modules)
    payload = PAYLOAD[cfg['tree']]()
    data = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    config = json.dumps({'tree': cfg['tree'], 'modules': cfg['modules'], 'protocol': cfg.get('protocol')},
                        ensure_ascii=False)
    shell = (ROOT / 'page' / 'shell.html').read_text(encoding='utf-8')
    for ph in ('__TITLE__', '__DATA__', '__CONFIG__', '__SCRIPTS__', '__HINT__'):
        if shell.count(ph) != 1:
            raise SystemExit(f'页面模板占位符 {ph} 必须有且只有一个')
    html = (shell.replace('__TITLE__', cfg['title']).replace('__DATA__', data).replace('__HINT__', cfg.get('hint', ''))
            .replace('__CONFIG__', config).replace('__SCRIPTS__', scripts))
    if do_check:
        audit({name: {'cfg': cfg, 'payload': payload}})     # 自述、清单、代码一致，没有私通，而且真的装得起来
    return html, payload


def audit(pages):
    """静态审计＋每页装载一遍（核对什么见 tests/audit.js 文件头）。清单与数据经标准输入送进去。"""
    r = subprocess.run(['node', str(ROOT / 'tests' / 'audit.js')], input=json.dumps(pages, ensure_ascii=False),
                       capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        raise SystemExit(r.stderr.strip() or r.stdout.strip())
    return r.stdout.strip()


def main():
    ap = argparse.ArgumentParser(description='建页')
    ap.add_argument('--check', action='store_true', help='只检查不出页')
    ap.add_argument('--dump', choices=sorted({c['tree'] for c in PAGES.values()}), help='只输出这一页的页面数据（JSON），不出页')
    args = ap.parse_args()
    if args.dump:
        name = next(n for n, c in PAGES.items() if c['tree'] == args.dump)
        print(json.dumps(PAYLOAD[args.dump](), ensure_ascii=False))
        return
    for name, cfg in PAGES.items():
        html, payload = build_page(name, cfg)
        if not args.check:
            OUT.mkdir(parents=True, exist_ok=True)
            (OUT / name).write_text(html, encoding='utf-8', newline='\n')
        print(f"OK {name} nodes={len(payload['nodes'])} edges={len(payload['edges'])} "
              f"modules={cfg['modules']}")


if __name__ == '__main__':
    main()
