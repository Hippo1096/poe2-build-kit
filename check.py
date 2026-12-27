# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-09
"""一致性检查：建出的两个页面各自与基线逐项比，并且先证明检查本身真能报错。
用法：python check.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import build  # noqa: E402

BASE = ROOT / 'tests' / 'baseline'          # 基线目录：现行两个页面的真实输出

# 每个页面：比对脚本、自证（故意改坏一处 → 应该被报出来的名字）
PAGES = {
    'BD天赋树.html': ('run_page.js', [
        ('const minN = 1.6 / view.s;', 'const minN = 0 / view.s;', '节点最小半径改错'),
        ("ctx.on('picked:change', me.refresh);", "ctx.on('picked:change', function () {});", '切换已点后档位模块没跟着更新'),
        ("kind === 'wheel-art' ? 12 : 20", "kind === 'wheel-art' ? 13 : 20", '轮盘图案大小改错'),
        ('const TH = 26 * 26', 'const TH = 27 * 27', '悬停感应距离改错'),
        ('const dur = 650;', 'const dur = 660;', '定位动画时长改错'),
        ('me.SEQPOS[k] = {}; me.RAW[k].forEach((id, i) => { me.SEQPOS[k][id] = i + 1; });',
         'me.SEQPOS[k] = {}; me.RAW[k].forEach((id, i) => { me.SEQPOS[k][id] = i + 2; });', '编号起点改错'),
        ('(-90 + slot * (360 / n))', '(-80 + slot * (360 / n))', '光晕均分角度改错'),
        ('if (idx[x] < bi) { bi = idx[x]; best = x; }', 'if (idx[x] > bi) { bi = idx[x]; best = x; }', '点击序并列规则改错'),
    ]),
    '异界天赋树.html': ('run_atlas.js', [
        ('R[n.t] + 6 / v.s', 'R[n.t] + 7 / v.s', '虚线环间隙改错'),
        ("(n.t === 0 ? 8 : 16) / v.s", "(n.t === 0 ? 9 : 16) / v.s", '编号位置改错'),
        ("const lit = e => me.pickedEdgeSet.has(e.dataset.a + '|' + e.dataset.b) || me.pickedEdgeSet.has(e.dataset.b + '|' + e.dataset.a);",
         "const lit = e => false;", '已点连线标记改错'),
        ("adjOf(last), { fallbackAdj: adjOf(D.edges) }", "adjOf(last), {", '路线外的点不连线'),
        ('order.push({ id, num: count[p.root], sub: p.root !== mainRoot });', 'order.push({ id, num: count[p.root] + 1, sub: p.root !== mainRoot });', '路线编号起点改错'),
        ("t.dataset.id = o.id; t.dataset.tree = treeOf[o.id];", "t.dataset.id = o.id; t.dataset.tree = '主树';", '小树编号不标是哪棵树'),
    ]),
}


FIXTURES = ROOT / 'tests' / 'fixtures'                 # 测试样例：Maxroll 原始导出件、旧页面留下的已点存档、三档递进的 BD
# 1.0 起规范构筑目录（store/builds）已退役，页面不自带 BD；规范样本改用一份 1.0 的 BD 设计稿
CANON = FIXTURES / '测试样例-三档递进32-51-66点.json'
MAXROLL = FIXTURES / 'BD-瓦拉煞门徒召唤（Maxroll）.json'                      # Maxroll 原始导出件（0.5 时期的：1.0 页面必须拦住）


def run(script, html_path):
    return subprocess.run(['node', str(ROOT / 'tests' / script), str(html_path), str(BASE)],
                          capture_output=True, text=True, encoding='utf-8')


def must_fail(name, r):
    if r.returncode == 0:
        raise SystemExit(f'自证失败：{name} 被改坏了却没报出来\n{r.stdout}')
    print(f'自证通过：{name} —— {r.stderr.strip().splitlines()[-1].strip()[:150]}')


def main():
    total = 0
    for name, (script, cases) in PAGES.items():
        html, payload = build.build_page(name, build.PAGES[name])
        with tempfile.TemporaryDirectory() as tmp:
            page = Path(tmp) / name
            page.write_text(html, encoding='utf-8', newline=chr(10))   # 不让 Windows 把换行写成回车换行
            r = run(script, page)
            if r.returncode:
                raise SystemExit(f'{name} 与基线不一致：\n' + r.stderr)
            print(f'{name} 基线比对通过：' + r.stdout.strip())
            for old, new, label in cases:
                bad = html.replace(old, new)
                if bad == html:
                    raise SystemExit(f'{name} 的自证「{label}」没改到东西')
                page.write_text(bad, encoding='utf-8', newline=chr(10))
                must_fail(label, run(script, page))
                total += 1
    # 存档模块：顶栏按钮、导出的数据与文件名、导入、加载 BD（两页各一遍）
    for name, tree, old in [('BD天赋树.html', 'passive', FIXTURES / '112609-已点开荒全部.json'),
                            ('异界天赋树.html', 'atlas', FIXTURES / '路线样本-前8点.json')]:
        extra = [str(CANON)] if tree == 'passive' else []
        r = subprocess.run(['node', str(ROOT / 'tests' / 'run_archive.js'), str(ROOT / 'out' / name), tree, str(old)] + extra,
                           capture_output=True, text=True, encoding='utf-8')
        if r.returncode:
            raise SystemExit(f'{name} 存档模块不对：\n' + r.stderr + r.stdout)
        print(f'{name} ' + r.stdout.strip())
    # 页面里的 BD 文件转换器：对 1.0 设计稿的输出，必须与基线里存下的档位逐字段相同。
    # （0.5 时这里是「页面转换器与 Python 转换器对账」；1.0 起规范构筑目录退役，Python 侧没有输入了，
    #   页面转换器是唯一通道，所以改成与基线比——2026-12-13 重采）
    page = ROOT / 'out' / 'BD天赋树.html'
    def page_profiles_of(f, *flag):
        return json.loads(subprocess.run(['node', str(ROOT / 'tests' / 'sources_node.js'), str(page), str(f), *flag],
                                         capture_output=True, text=True, encoding='utf-8').stdout)
    want = json.loads((BASE / 'bd-带已点-加毕业前6点.json').read_text(encoding='utf-8'))['profiles']
    if page_profiles_of(CANON) != want:
        raise SystemExit(f'{CANON.name}：页面转换器的输出与基线档位不同')
    print(f'转换器对账通过：{CANON.name}（{len(want)} 个档位逐字段与基线相同）')
    total += 1
    # 自证：少装 Maxroll 转换器时，Maxroll 导出件必须转不出来（转换器层不查版本；拦旧版本在加载入口，归 run_archive.js）
    r = subprocess.run(['node', str(ROOT / 'tests' / 'sources_node.js'), str(page), str(MAXROLL), '--no-maxroll'],
                       capture_output=True, text=True, encoding='utf-8')
    if r.returncode == 0 or '认不得' not in r.stdout:
        raise SystemExit('自证失败：少了转换器却没报「认不得的文件」')
    total += 1
    print('自证通过：少了 Maxroll 转换器会报「认不得的文件」')
    # 模块自述块与清单不一致、或用了没声明的服务，审计必须拦下（建页每次都跑审计）
    # 注入锚点取 bd-layers.js 现行 inject 原文；那个模块的声明改了要同步这里（1226 换过一次，原锚点落空＝没注入却报自证失败）
    mod = ROOT / 'modules' / 'bd-layers.js'
    # 按字节读、按字节写：文本模式在 Windows 上一读一写会把 LF 变成 CRLF（行尾混用的真凶，2026-12-13 查实）
    saved_mod = mod.read_bytes()
    for old, new, label in [('RAW、SEQS、', 'SEQS、', '自述块少写一个提供'),
                            ("viewer:['byId', 'adj',", "viewer:['byId',", '用了没声明的服务成员')]:
        try:
            mod.write_bytes(saved_mod.replace(old.encode('utf-8'), new.encode('utf-8'), 1))
            build.audit({})
        except SystemExit as e:
            total += 1
            print(f'自证通过：{label} 被审计拦下 —— ' + str(e).strip().splitlines()[-1][:120])
        else:
            raise SystemExit(f'自证失败：{label} 却没被审计拦下')
        finally:
            mod.write_bytes(saved_mod)
    # 有人监听却没人发的事件，审计必须拦下（拿一份故意缺了「已点」模块的清单去审：有人监听已点变化，却没人发）
    try:
        build.audit({'假想页': {'cfg': {'tree': 'atlas', 'modules': ['atlas-page', 'viewer', 'marks']}, 'payload': {}}})
    except SystemExit as e:
        if '有人监听但这一页没人发' not in str(e):
            raise SystemExit(f'自证失败：拦是拦下了，但不是因为「没人发」：{e}')
        total += 1
        print(f'自证通过：没人发的事件被拦下 —— picked:change')
    else:
        raise SystemExit('自证失败：没人发的事件没被拦下')
    # 分阶段方案的存档过期时，建页必须拦下
    saved = (build.ROOT / 'computed' / 'atlas' / 'plan.json').read_bytes()
    try:
        (build.ROOT / 'computed' / 'atlas' / 'plan.json').write_bytes(saved.replace(b'"source_hash": "', b'"source_hash": "0'))
        build.atlas_payload()
    except SystemExit as e:
        total += 1
        print(f'自证通过：过期的存档被拦下 —— {e}')
    else:
        raise SystemExit('自证失败：过期的存档没被拦下')
    finally:
        (build.ROOT / 'computed' / 'atlas' / 'plan.json').write_bytes(saved)
    print(f'全部通过（共 {total} 项自证）')


if __name__ == '__main__':
    main()
