# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-11
"""目标形态验证：同一职业真人 BD 的防御面板是否收成密集中心。
输入：ninja/<日>/extracted/*.json 的 defensiveStats
判据：每项属性报 样本数／中位数／四分位距／「落在中位数 ±15% 内」的占比（≥75% 记为密）
用法：python -X utf8 ninja_targets.py <语料目录> [职业名，默认取样本最多的]
"""
import json
import sys
from collections import Counter
from pathlib import Path


def quant(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(q * len(xs)))]


def main():
    src = Path(sys.argv[1]) / 'extracted'
    cls = sys.argv[2] if len(sys.argv) > 2 else None
    rows = [json.loads(f.read_text(encoding='utf-8')) for f in sorted(src.glob('*.json'))]
    cnt = Counter(r.get('class') for r in rows)
    print('职业分布:', dict(cnt.most_common()))
    cls = cls or cnt.most_common(1)[0][0]
    grp = [r for r in rows if r.get('class') == cls]
    print(f'\n== {cls}，{len(grp)} 份，等级分布 {dict(Counter(r.get("level") for r in grp))}')

    keys = Counter()
    for r in grp:
        keys.update(k for k, v in (r.get('defensiveStats') or {}).items() if isinstance(v, (int, float)))
    out = []
    for k, n in keys.items():
        xs = [r['defensiveStats'][k] for r in grp if isinstance((r.get('defensiveStats') or {}).get(k), (int, float))]
        med = quant(xs, 0.5)
        q1, q3 = quant(xs, 0.25), quant(xs, 0.75)
        near = sum(1 for x in xs if med * 0.85 <= x <= med * 1.15) / len(xs)
        same = sum(1 for x in xs if x == med) / len(xs)
        iqr_rel = (q3 - q1) / med if med else None
        out.append((k, n, med, q1, q3, near, same, iqr_rel))
    # 排序：先「全同」（封顶类），再按 ±15% 占比降序
    out.sort(key=lambda t: (-t[6], -t[5]))
    print(f'{"属性":34s} {"n":>3s} {"中位":>9s} {"四分位":>17s} {"±15%内":>7s} {"全同":>5s}')
    for k, n, med, q1, q3, near, same, rel in out:
        print(f'{k:34s} {n:3d} {med:9.1f} [{q1:8.1f},{q3:8.1f}] {near:7.0%} {same:5.0%}')
    tight = [t[0] for t in out if t[5] >= 0.75]
    print(f'\n±15% 内占比 ≥75% 的属性 {len(tight)} 项／共 {len(out)} 项：{tight}')


if __name__ == '__main__':
    main()
