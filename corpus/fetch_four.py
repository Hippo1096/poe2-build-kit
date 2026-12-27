# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-13
"""取四个 1.0 新增升华的榜单——只在新赛季榜（conquerors-of-wraeclast）里存在。
version/overview 取法见 ninja_table.py 顶部与 _work/bundles 的逆向注记；
任一响应非 200 或验证页立即停（已取到的照常落盘）。
用法：python -X utf8 fetch_four.py [输出目录]"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import ninja_table as nt  # noqa: E402

# 1.0 赛季参数（1213 逆向自页面 HTML 的 snapshotVersions：version 字段 + snapshotName）
nt.HASH = '5d1057656c9892a2d6f3f78736807129e5841455a4cf1ac5b7444bbc93646280'
nt.OVERVIEW = 'conquerors-of-wraeclast'

CLASSES = ['Assassin', 'Infiltrator', 'Knight', 'Master at Arms']
SLUG = {' ': '-', "'": ''}


def main():
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / 'ninja' / '20261213'
    ws = nt._ws()
    try:
        for cls in CLASSES:
            out = out_dir / ('table_' + cls.lower().translate(str.maketrans(SLUG)) + '.json')
            if out.exists():
                print('已有，跳过', cls, flush=True)
                continue
            seen, report = {}, []
            # 1.0 开服期人群挤在低 ehp，用 5k 细带（赛季成熟后可换回 nt.DEFAULT_BANDS）
            for lo, hi in [(0, 5000), (5000, 10000), (10000, 15000), (15000, 20000),
                           (20000, 25000), (25000, 30000), (30000, 60000), (60000, 10 ** 9)]:
                q = {'class': cls, 'min-ehp': lo}
                if hi < 10 ** 9:
                    q['max-ehp'] = hi
                try:
                    s, b = nt.fetch(ws, q)
                except RuntimeError as e:
                    print('停:', cls, e, flush=True)
                    raise SystemExit(2)
                if s != 200:
                    print('停:', cls, 'HTTP', s, flush=True)
                    raise SystemExit(2)
                total, rows = nt.decode(b)
                new = 0
                for r in rows:
                    if 'name' in r and 'account' in r:
                        key = r['account'] + '/' + r['name']
                        if key not in seen:
                            seen[key] = r
                            new += 1
                report.append({'band': [lo, hi], 'matched': total, 'rows': len(rows), 'new': new})
                print(f'{cls} ehp [{lo},{hi}): 命中 {total}，本片 {len(rows)}，新增 {new}，累计 {len(seen)}', flush=True)
                time.sleep(0.8)
            data = {'class': cls, 'column': 'ehp', 'bands': report, 'rows': list(seen.values())}
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8', newline='\n')
            print('存', len(seen), '行 →', out, flush=True)
    finally:
        ws.close()


if __name__ == '__main__':
    main()
