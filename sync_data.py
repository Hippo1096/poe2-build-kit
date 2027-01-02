# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2027-01-02
"""把数据真源快照同步进仓内 data/（开源自包含形态，GitHub Pages 建页用）。

用法：python sync_data.py   —— 客户端数据更新后跑一次，随代码一起提交。
真源：../poe2-translators/store（本仓 data/ 只是快照，改数据先改真源再跑本脚本）。
"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = (ROOT.parent / 'poe2-translators' / 'store').resolve()
DST = ROOT / 'data'

FILES = [
    'MANIFEST.json',
    'tree/passive.json',
    'tree/atlas.json',
    'derived/atlas-view.json',
]

def main():
    ok = True
    for rel in FILES:
        src, dst = SRC / rel, DST / rel
        if not src.is_file():
            print(f'缺 {src}，真源没建或不完整')
            ok = False
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        print(f'OK {rel} ({dst.stat().st_size // 1024} KB)')
    if not ok:
        raise SystemExit(1)

if __name__ == '__main__':
    main()
