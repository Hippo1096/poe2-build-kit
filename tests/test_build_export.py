# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14
"""导出 .build（游戏内 BD 规划器能读的文件）：bd_design.js build。
规范出处＝资料库《POE2-BD配装文件规范模板》（090601 实测）：LF、UTF-8、没有 </>、花括号配平、
passives[].id 是天赋技能表的字符串编号（不是数字节点号）、ascendancy 首字母大写（如 Sorceress3）。
表编号的来源＝官方树 JSON（poe2-translators/inputs/tree_ggg_1.0.json）每个节点的 id，没有 id 的看 skillOverrides。
断言：真实设计稿（决斗者·世界切割者）的全部已点（主树＋升华，随用户推进增长）都换出去；没有表编号的点要被点名、退出码 1；文件严格解析、回读一致。
导出件写到临时目录，不碰 picked/、user/。用法：python -X utf8 tests/test_build_export.py"""
import json, os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DRAFT = ROOT / 'user' / '设计稿-决斗者-世界切割者.json'
TREE = ROOT.parent / 'poe2-translators' / 'inputs' / 'tree_ggg_1.0.json'
sys.stdout.reconfigure(encoding='utf-8')
fails = 0


def check(name, ok, extra=''):
    global fails
    if not ok:
        fails += 1
    print(('通过：' if ok else '不过：') + name + ('' if ok else '（' + str(extra) + '）'))


def run(draft, out):
    r = subprocess.run(['node', 'bd_design.js', 'build', str(draft), '--out', str(out)], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace')
    return r.returncode, r.stdout + r.stderr


def table_ids():
    """官方树里的全部表编号，测试自己独立查一遍（不借脚本的换算）"""
    t = json.loads(TREE.read_text(encoding='utf-8'))
    ids = set()
    for n in t['nodes'].values():
        if n.get('id'):
            ids.add(n['id'])
    return t, ids


def read_build(file):
    raw = file.read_bytes()
    return raw, json.loads(raw.decode('utf-8'))   # 严格解析：不用任何宽松参数


tmp = Path(tempfile.mkdtemp(prefix='trees-build-'))
draft = json.loads(DRAFT.read_text(encoding='utf-8'))

# ---- 真实设计稿：全部已点换出去（点数不写死，1220 用户持续推进）----
rc, log = run(DRAFT, tmp)
check('退出码 0', rc == 0, log[-600:])
files = sorted(tmp.glob('*.build'))
check('导出件落在 --out 目录下、后缀 .build', len(files) == 1 and files[0].name == '决斗者-世界切割者-成型.build', [f.name for f in files])
raw, b = read_build(files[0])
check('UTF-8、不带 BOM、行尾 LF（没有 CR）', not raw.startswith(b'\xef\xbb\xbf') and b'\r' not in raw)
text = raw.decode('utf-8')
check('没有 </> 残留', text.count('</>') == 0, text.count('</>'))
check('花括号配平', text.count('{') == text.count('}'), (text.count('{'), text.count('}')))
check('顶层只有规范里的六个键，skills／inventory_slots 是空数组', list(b) == ['name', 'author', 'ascendancy', 'passives', 'skills', 'inventory_slots']
      and b['skills'] == [] and b['inventory_slots'] == [], list(b))
# 升华的游戏写法＝官方树 classes[].ascendancies 里的 id（首字母大写＋序号）
t, ids = table_ids()
want = [a['id'] for c in t['classes'] for a in c.get('ascendancies', []) if a['name'] == draft['ascendancy']['name']]
check('ascendancy 是官方树里这个升华的 id', want == ['Duelist1'] and b['ascendancy'] == 'Duelist1', (want, b['ascendancy']))
check('ascendancy 首字母大写＋序号', re.fullmatch(r'[A-Z][a-z]+\d+b?', b['ascendancy']) is not None, b['ascendancy'])

hist = draft['profiles'][0]['passives']['variants'][0]['history'] + draft['ascendancy']['history']
got = [p['id'] for p in b['passives']]
# 1220：点数不再写死（设计稿随用户推进一直加点，1214 的 125 已涨到 129），改断言自洽——
# passives 条数＝主树点＋升华点、无重复、与 history 一一对应
main_hist = draft['profiles'][0]['passives']['variants'][0]['history']
asc_hist = draft['ascendancy']['history']
check(f'设计稿主树点 {len(main_hist)}＋升华点 {len(asc_hist)}＝{len(hist)}，与导出 passives 条数一致',
      len(hist) == len(main_hist) + len(asc_hist) == len(got), (len(main_hist), len(asc_hist), len(got)))
check('passives 每条只有 id、都是字符串、没有重复', all(list(p) == ['id'] for p in b['passives'])
      and all(isinstance(g, str) for g in got) and len(set(got)) == len(got), (len(got), len(set(got))))
check('每个 id 都是官方树里的表编号（不是数字节点号）', all(g in ids for g in got), [g for g in got if g not in ids][:5])
# 顺序与设计稿一致：逐点反查数字节点号
num = {}
for k, n in t['nodes'].items():
    if n.get('id'):
        num.setdefault(n['id'], k)
check('顺序照设计稿：第 i 条就是设计稿第 i 个节点', [num.get(g) for g in got] == [str(h) for h in hist],
      [(i, g, num.get(g), h) for i, (g, h) in enumerate(zip(got, hist)) if num.get(g) != str(h)][:3])
check('回读断言：重新读文件，passives 数与 id 不变', read_build(files[0])[1]['passives'] == b['passives'] and len(read_build(files[0])[1]['passives']) == len(hist))

# ---- 没有表编号的点：点名列出来、退出码 1，不静默丢 ----
# 1.0 官方树里主树节点全有表编号（没有的是未启用升华的点），真实数据触发不了，所以拿一份删掉一个节点 id 的官方树副本，
# 通过环境变量 POE2_TREES_GGG_TREE 喂给脚本
drop = str(draft['profiles'][0]['passives']['variants'][0]['history'][-1])
t2 = json.loads(TREE.read_text(encoding='utf-8'))
del t2['nodes'][drop]['id']
tmp2 = Path(tempfile.mkdtemp(prefix='trees-build-gap-'))
(tree2 := tmp2 / 'tree.json').write_bytes(json.dumps(t2, ensure_ascii=False).encode('utf-8'))
env = dict(os.environ, POE2_TREES_GGG_TREE=str(tree2))
r2 = subprocess.run(['node', 'bd_design.js', 'build', str(DRAFT), '--out', str(tmp2 / 'out')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', env=env)
rc2, log2 = r2.returncode, r2.stdout + r2.stderr
f2 = sorted((tmp2 / 'out').glob('*.build'))
check('没有表编号：点名是哪个节点', rc2 == 1 and ('导不出去' in log2) and (drop in log2), (rc2, log2[-500:]))
check('没有表编号：其余的点照常写出，条数＝总点数−被点名的 1 个', len(f2) == 1 and len(read_build(f2[0])[1]['passives']) == len(hist) - 1, len(f2))

print('合计 %d 项不过' % fails if fails else '导出 .build：全部通过')
sys.exit(1 if fails else 0)
