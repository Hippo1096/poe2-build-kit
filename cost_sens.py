# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-15
"""代价表的敏感性检验：每个变体只换一样东西，看设计稿的路线（点集）变不变。

用法（在本目录下）：python cost_sens.py [设计稿.json] [--limit 秒]
    设计稿的 route 要写 costTable（引用生成的代价表）；不写就用 user/设计稿-决斗者-世界切割者.json。
    默认用贪心（秒级、结果确定），只回答「路线对这几个人为项敏不敏感」；--limit 秒 改用默认的整数规划求解（每个变体都要等那么久）。

变的四样（都是代价表里人定的部分，数由 cost_table.py 的参数控制）：
  换算陡度 a（0.5／1.5）、「用得上」的门槛（2%／10%）、基石与没词条的沿用值（1.0／3.0）、核心怎么对半拆（换另一半）；
  外加「表里没有的点（新版本加的）按用得上算」这一上界。
每个变体现在用的是哪张表、各类代价是多少，结果写在临时目录的 sens.json 里。变体表临时写进 user/（桥接脚本只认那里），跑完即删。
"""
import json, os, subprocess, sys, time

T = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(os.environ.get('TEMP') or '.', 'poe2-trees-cost-sens')
os.makedirs(W, exist_ok=True)
U = os.path.join(T, 'user')
a = sys.argv[1:]
DESIGN = next((x for x in a if x.endswith('.json') and os.path.exists(x)), os.path.join(U, '设计稿-决斗者-世界切割者.json'))
USE_ILP = '--limit' in a
LIMIT = a[a.index('--limit') + 1] if USE_ILP else None
TABLE = os.path.join(U, json.load(open(DESIGN, encoding='utf-8'))['route']['costTable'])
BASE = json.load(open(TABLE, encoding='utf-8'))
D = json.load(open(DESIGN, encoding='utf-8'))
PY = [sys.executable, '-X', 'utf8']


def gen(name, args):
    f = os.path.join(W, name + '.json')
    r = subprocess.run(PY + [os.path.join(T, 'cost_table.py'), '--out', f] + args, cwd=T, capture_output=True, text=True, encoding='utf-8', errors='replace')
    assert r.returncode == 0, r.stdout[-500:] + r.stderr[-800:]
    return json.load(open(f, encoding='utf-8'))


def costs(t):
    x = {c: v['cost'] for c, v in t['classes'].items()}
    x.update({c: v['cost'] for c, v in t['kept'].items()})
    return x


def run(name, table):
    f = os.path.join(U, '_试验-%s.json' % name)
    json.dump(table, open(f, 'w', encoding='utf-8'), ensure_ascii=False)
    try:
        d = json.loads(json.dumps(D)); d['route']['costTable'] = os.path.basename(f)
        p = os.path.join(W, name + '-稿.json'); json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
        bd = os.path.join(W, name + '-BD.json')
        r = subprocess.run(['node', os.path.join(T, 'bd_design.js'), 'route', p, '--write', '--out', bd] + ([] if USE_ILP else ['--method', 'greedy']) + (['--limit', LIMIT] if USE_ILP else []),
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
        assert r.returncode == 0, r.stdout[-600:] + r.stderr[-600:]
        seq = [str(x) for x in json.load(open(bd, encoding='utf-8'))['profiles'][0]['passives']['variants'][0]['history']]
    finally:
        os.remove(f)
    line = [l for l in r.stdout.splitlines() if '共 ' in l and '点' in l][:1]
    return seq, (line[0].strip() if line else '')


V = [
    ('基准', '现行的表', BASE),
    ('陡度0.5', '只改 a=0.5', gen('a05', ['--a', '0.5'])),
    ('陡度1.5', '只改 a=1.5', gen('a15', ['--a', '1.5'])),
    ('门槛2%', '只改「用得上」门槛=2%', gen('th02', ['--threshold', '0.02'])),
    ('门槛10%', '只改「用得上」门槛=10%', gen('th10', ['--threshold', '0.10'])),
    ('核心换半边', '只改核心「对半拆」换成另一半当目标', gen('odd', ['--core-split', 'odd'])),
]
for tag, v in (('1.0', 1.0), ('3.0', 3.0)):
    k = json.loads(json.dumps(BASE))
    for c in ('keystone', 'noaffix'):
        k['kept'][c]['cost'] = v
    V.append(('基石没词条' + tag, '只改基石、没词条的沿用值=%g' % v, k))
k = json.loads(json.dumps(BASE))
dump = json.loads(subprocess.run(PY + [os.path.join(T, 'build.py'), '--dump', 'passive'], cwd=T, capture_output=True, text=True, encoding='utf-8').stdout or '{}')
for nid in dump.get('nodes', {}):
    k['pick_rate'].setdefault(nid, 1.0)
V.append(('没数据的点算用得上', '只改：表里没有的点一律按「用得上」（上界）', k))

t0 = time.time(); out = {}
for name, desc, t in V:
    seq, head = run(name, t)
    out[name] = {'desc': desc, 'costs': costs(t), 'n': len(seq), 'set': sorted(seq), 'seq': seq, 'head': head}
    print('%-14s %s' % (name, head), flush=True)
b = out['基准']
print('---')
for name, o in out.items():
    if name == '基准':
        continue
    add = sorted(set(o['set']) - set(b['set'])); drop = sorted(set(b['set']) - set(o['set']))
    same = not add and not drop
    moved = sum(x != y for x, y in zip(o['seq'], b['seq']))
    verdict = '路线不变' if (same and moved == 0) else ('点集不变、先后不同 %d 个位置' % moved if same else '点数 %+d，新增 %d 点，去掉 %d 点' % (o['n'] - b['n'], len(add), len(drop)))
    print('%-14s %s' % (name, verdict))
json.dump(out, open(os.path.join(W, 'sens.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('用时 %.1f 秒；结果 %s；user/ 下试验表残留：%s' % (time.time() - t0, os.path.join(W, 'sens.json'), [x for x in os.listdir(U) if x.startswith('_')] or '无'))
