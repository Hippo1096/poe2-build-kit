# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-15
"""多阶段点法对账：把各档设计稿里已写回的点集（route --write 的产物）逐档比较，算出「档与档之间要洗掉多少点」。
这是「分阶段洗点」的记账工具：开荒期为了强度点的过渡点，到下一档要洗掉；这里把它们列出来并按洗点单价折成金币。

用法：python -X utf8 stage_plan.py <设计稿1.json> <设计稿2.json> [...] [--respec 洗一点的金币]
  设计稿按阶段先后给；每个文件用 profiles[0].passives.variants[0].history 里的点集
  --respec 洗一点天赋的金币（默认 1＝只报点数不折钱；真实价格以游戏内为准）
只读设计稿，不改任何文件。
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import bd_profile as bp  # noqa: E402

N = bp.N


def picked(path):
    d = json.loads(Path(path).read_text(encoding='utf-8'))
    prof = d['profiles'][0]
    return d['name'], [str(x) for x in prof['passives']['variants'][0]['history']]


def name(k, cls):
    v = N.get(k) or {}
    return v.get('nameZh') or v.get('name') or '?'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('files', nargs='+')
    ap.add_argument('--respec', type=int, default=1)
    a = ap.parse_args()
    cls = json.loads(Path(a.files[0]).read_text(encoding='utf-8')).get('class', 'Duelist')

    stages = [picked(f) for f in a.files]
    final = set(stages[-1][1])
    total_wash = 0
    total_wasted = 0
    print('各档点数：' + ' → '.join('%s %d 点' % (n, len(s)) for n, s in stages))
    for (n0, s0), (n1, s1) in zip(stages, stages[1:]):
        a0, a1 = set(s0), set(s1)
        wash = sorted(a0 - a1)      # 上一档点了、这一档不要了＝要洗掉
        add = a1 - a0
        wasted = [k for k in wash if k not in final]   # 且毕业也不要＝白点过
        total_wash += len(wash)
        total_wasted += len(wasted)
        print('\n== %s → %s：新增 %d 点，要洗掉 %d 点（折 %d 金币）' % (n0, n1, len(add), len(wash), len(wash) * a.respec))
        for k in wash:
            tag = '白点过' if k in final is False else '毕业再点回'
            print('   %s %s [%s] %s' % (k, name(k, cls), tag, ' / '.join(bp.lines(k, cls))[:90]))
    print('\n合计：要洗 %d 点（折 %d 金币）；其中毕业也不要的 %d 点' % (total_wash, total_wash * a.respec, total_wasted))
    if a.respec == 1:
        print('（洗点单价按占位 1 记；把游戏里洗一点的金币用 --respec 传进来才是真钱）')


if __name__ == '__main__':
    main()
