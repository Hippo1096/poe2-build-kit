# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""初步实测（样本 65 份，泰坦）：护甲/闪避与生命/护盾/有效生命池的关系。
用法：python -X utf8 armor_peek.py <armor_xxx.json>"""
import json
import sys

import numpy as np
from scipy.stats import spearmanr

d = json.loads(open(sys.argv[1], encoding='utf-8').read())
rows = [r for r in d['rows']
        if (e := r['def'].get('effectiveHealthPool')) and r['def'].get('armour') is not None]
A = np.array([[r['def']['life'], r['def']['energyShield'], r['def']['effectiveHealthPool'],
               r['def']['armour'], r['def']['evasionRating']] for r in rows], float)
names = ['生命', '护盾', '有效生命池', '护甲', '闪避值']
L = np.log10(A + 1)
print(d['class'], '样本', len(rows))
print('中位数：' + '  '.join(f'{n} {np.median(A[:, i]):,.0f}' for i, n in enumerate(names)))
print('对数相关（斯皮尔曼）：')
for i in (3, 4):
    print(f'  {names[i]}：' + '  '.join(f'{names[j]} {spearmanr(L[:, i], L[:, j])[0]:+.2f}' for j in range(3))
          + f'  互相 {spearmanr(L[:, 3], L[:, 4])[0]:+.2f}')
# 粗分：以中位数四象限看是否成「路线」
ma, me = np.median(L[:, 3]), np.median(L[:, 4])
q = {(a, b): int(np.sum(((L[:, 3] > ma) == bool(a)) & ((L[:, 4] > me) == bool(b)))) for a in (0, 1) for b in (0, 1)}
print('护甲/闪避 四象限人数（高护甲高闪避/高护甲低闪避/低高/低低）:', q)
print('零值：护甲为 0 的人', int((A[:, 3] == 0).sum()), '，闪避值为 0 的人', int((A[:, 4] == 0).sum()))
