# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-11
"""取舍类属性可拟合性探针：剔除明显未毕业样本后，看防御属性间是连续关系还是离散路线。
输入：ninja/<日>/extracted/*.json；用法：python -X utf8 ninja_fit_probe.py <语料目录> <职业名> [有效生命池下限]
"""
import json
import sys
from pathlib import Path

KEYS = ['life', 'energyShield', 'armour', 'evasionRating', 'effectiveHealthPool', 'movementSpeed']


def rank(xs):
    order = sorted(range(len(xs)), key=lambda i: xs[i])
    r = [0.0] * len(xs)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and xs[order[j + 1]] == xs[order[i]]:
            j += 1
        for k in range(i, j + 1):
            r[order[k]] = (i + j) / 2
        i = j + 1
    return r


def spearman(a, b):
    ra, rb = rank(a), rank(b)
    n = len(a)
    ma, mb = sum(ra) / n, sum(rb) / n
    cov = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    va = sum((x - ma) ** 2 for x in ra) ** 0.5
    vb = sum((y - mb) ** 2 for y in rb) ** 0.5
    return cov / (va * vb) if va and vb else float('nan')


def main():
    src, cls = Path(sys.argv[1]) / 'extracted', sys.argv[2]
    floor = float(sys.argv[3]) if len(sys.argv) > 3 else 0
    rows = [json.loads(f.read_text(encoding='utf-8')) for f in sorted(src.glob('*.json'))]
    rows = [r['defensiveStats'] for r in rows if r.get('class') == cls]
    kept = [d for d in rows if d['effectiveHealthPool'] >= floor]
    print(f'{cls}：{len(rows)} 份，有效生命池 ≥{floor:.0f} 的 {len(kept)} 份（剔除 {len(rows) - len(kept)}）')

    # 主防御路线：护甲/闪避/能量护盾三项里谁最大（量纲不同，只作粗分型）
    kinds = []
    for d in kept:
        a = {'护甲': d['armour'] / 1000, '闪避': d['evasionRating'] / 1000, '护盾': d['energyShield'] / 1000}
        top = max(a, key=a.get)
        others = sorted(a.values(), reverse=True)
        kinds.append((top, '纯' if others[0] >= 3 * max(others[1], 0.01) else '混'))
    print('路线粗分:', [k + t for k, t in kinds])
    print('\n属性            中位数        最小        最大   最大/最小')
    for k in KEYS:
        xs = [d[k] for d in kept]
        lo, mid, hi = min(xs), sorted(xs)[len(xs) // 2], max(xs)
        print(f'{k:20s} {mid:9.0f} {lo:10.0f} {hi:10.0f}   {(hi / lo if lo else float("nan")):6.1f}')
    print('\n秩相关（Spearman，|值|<0.4 视为无关）:')
    print(' ' * 20 + ''.join(f'{k[:8]:>10s}' for k in KEYS))
    for a in KEYS:
        print(f'{a:20s}' + ''.join(f'{spearman([d[a] for d in kept], [d[b] for d in kept]):10.2f}' for b in KEYS))
    print(f'\nn={len(kept)}：秩相关绝对值要 ≥ 约 0.55 才勉强显著（n=13 水平，经验界），样本再小相关系数不可信。')


if __name__ == '__main__':
    main()
