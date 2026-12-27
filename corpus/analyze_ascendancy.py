# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-11
"""升华点法共识分析（T-22 升华权重第一步；口径＝1211 用户拍板：升华与主树分账）。

输入：maxroll/<日>/extracted/*.json（extract_maxroll.py 产物，steps 含 add/remove 节点号）
方法：每变体重放最终点集，取其中带 ascendancyId 的节点（官方树同一 nodes 字典里的
      升华子图），按 profile 声明的升华分组；输出每升华的节点频率/覆盖率。
产物：analysis/<日>/ascendancy.json（每升华：节点频率表＋满点构筑数＋共识点法）
用法：python -X utf8 analyze_ascendancy.py [--min-picked 90]
"""
import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent
TREE = Path('D:/agent-workspace/002-tools/poe2-translators/inputs/tree_ggg_0.5.5.json')


def replay(steps):
    picked = set()
    for st in steps:
        picked |= set(st.get('add', []))
        picked -= set(st.get('remove', []))
    return picked


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--corpus', default=str(BASE / 'maxroll' / '20261210'))
    ap.add_argument('--min-picked', type=int, default=90)
    a = ap.parse_args()

    tree = json.loads(TREE.read_text(encoding='utf-8'))
    asc_of = {int(k): v.get('ascendancyId') for k, v in tree['nodes'].items() if str(k).isdigit()}
    name_of = {int(k): v.get('name') for k, v in tree['nodes'].items() if str(k).isdigit()}

    # 每升华：统计最终点集里升华节点的出现次数
    freq = defaultdict(Counter)          # asc -> {node: n}
    n_builds = Counter()                 # asc -> 满点(=8)构筑数
    n_total = Counter()                  # asc -> endgame 构筑数
    src = Path(a.corpus) / 'extracted'
    for f in sorted(src.glob('*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        for p in d.get('profiles', []):
            asc = p.get('ascendancy')
            if not asc:
                continue
            for v in p.get('passives', []):
                picked = replay(v.get('steps', []))
                if len(picked) < a.min_picked:
                    continue
                an = [i for i in picked if asc_of.get(i)]
                n_total[asc] += 1
                for i in an:
                    freq[asc][i] += 1
                if len(an) >= 8:
                    n_builds[asc] += 1

    out = {'note': '升华点满点=8（0.5 口径）；freq_n 是含该点的 endgame 构筑数',
           'min_picked': a.min_picked, 'ascendancies': {}}
    for asc in sorted(freq):
        tot = n_total[asc]
        rows = sorted(freq[asc].items(), key=lambda kv: -kv[1])
        out['ascendancies'][asc] = {
            'n_endgame': tot, 'n_full8': n_builds[asc],
            'nodes': [{'node': n, 'name': name_of.get(n), 'freq': c,
                       'rate': round(c / tot, 3) if tot else None} for n, c in rows]}
    dst = Path(a.corpus).parent / 'analysis' / Path(a.corpus).name
    dst.mkdir(parents=True, exist_ok=True)
    (dst / 'ascendancy.json').write_text(
        json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
    for asc, v in out['ascendancies'].items():
        top = v['nodes'][:3]
        print(f"{asc}: endgame 构筑 {tot}，满 8 点 {v['n_full8']}，共识率最高 "
              + ', '.join(f"{r['name']}(#{r['node']}) {r['rate']:.0%}" for r in top))


if __name__ == '__main__':
    main()
