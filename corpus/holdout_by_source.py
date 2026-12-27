# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-11
"""留出集复现报告按来源拆分：每个 holdout.md 的每行，按 id 形态归到 maxroll / mobalytics / ninja，
分别算平均 Jaccard 与公共集覆盖率。用法：python -X utf8 holdout_by_source.py <holdout.md>..."""
import re
import sys

for p in sys.argv[1:]:
    rows = []
    for line in open(p, encoding='utf-8').read().splitlines():
        m = re.match(r'- (.+?)（(\w+)?,? ?(\d+)点）：最近邻 Jaccard ([\d.]+)，组公共集 \d+ 点覆盖率 (\d+)%', line)
        if not m:
            continue
        rid = m.group(1)
        src = 'mobalytics' if rid.endswith('/mobalytics') else ('ninja' if '--' in rid else 'maxroll')
        rows.append((src, float(m.group(4)), int(m.group(5))))
    print('==', p.replace('\\', '/').split('/')[-2])
    for src in ('maxroll', 'mobalytics', 'ninja'):
        rs = [r for r in rows if r[0] == src]
        if rs:
            print(f'  {src:10s} n={len(rs):2d}  平均Jaccard {sum(r[1] for r in rs) / len(rs):.2f}  平均覆盖率 {sum(r[2] for r in rs) / len(rs):.0f}%')
