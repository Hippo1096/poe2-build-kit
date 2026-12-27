# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
"""批量取非近战升华的榜单（每个升华一个响应＝按 DPS 排序前 100 行；用 ehp 区间分带取不同人群）。
名单＝1213 探针确认榜单认的名字里，除去已做的近战七升华。
任一响应非 200 或是 HTML 验证页立即停（已取到的升华照常落盘）。
用法：python -X utf8 fetch_nonmelee.py [输出目录]"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import ninja_table as nt  # noqa: E402

NONMELEE = [
    # 女巫
    'Infernalist', 'Blood Mage', 'Lich', 'Abyssal Lich',
    # 魔巫
    'Stormweaver', 'Chronomancer', 'Disciple of Varashta',
    # 游侠
    'Deadeye', 'Pathfinder',
    # 女猎手
    'Ritualist', 'Spirit Walker', 'Amazon',
    # 佣兵
    'Tactician', 'Witchhunter',
    # 德鲁伊
    'Oracle', 'Shaman',
]
SLUG = {' ': '-', "'": ''}


def slug(name):
    return name.lower().translate(str.maketrans(SLUG))


def main():
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / 'ninja' / '20261213'
    ws = nt._ws()
    try:
        for cls in NONMELEE:
            out = out_dir / f'table_{slug(cls)}.json'
            if out.exists():
                print('已有，跳过', cls, flush=True)
                continue
            seen, report = {}, []
            for lo, hi in nt.DEFAULT_BANDS:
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
                time.sleep(1.3)
            out_dir.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps({'class': cls, 'column': 'ehp', 'bands': report, 'rows': list(seen.values())},
                                      ensure_ascii=False), encoding='utf-8', newline='\n')
            trunc = sum(1 for x in report if x['matched'] > x['rows'])
            print(f'{cls}: 取 {len(seen)} 行；满带(被截断) {trunc}/8；'
                  + ' '.join(f"[{a // 1000}k,{b // 1000}k){m}" for x, (a, b), m in
                             zip(report, nt.DEFAULT_BANDS, [x['matched'] for x in report])), flush=True)
    finally:
        ws.close()


if __name__ == '__main__':
    main()
