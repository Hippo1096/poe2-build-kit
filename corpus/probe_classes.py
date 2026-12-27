# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
"""探针：非近战升华在 poe.ninja 榜单上的名字与样本量。每个候选只发 1 次请求（单带），
遇 HTML 验证页立即停。用法：python -X utf8 probe_classes.py"""
import json
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import ninja_table as nt  # noqa: E402

CANDIDATES = ['Infernalist', 'Blood Mage', 'Lich', 'Stormweaver', 'Chronomancer', 'Deadeye',
              'Pathfinder', 'Ritualist', 'Amazon', 'Wildspeaker', 'Tactician', 'Witchblade',
              'Gemling Legionnaire', 'Shapeshifter', 'Antiquarian']


def open_tab():
    req = urllib.request.Request(
        'http://127.0.0.1:9222/json/new?https://poe.ninja/poe2/builds/forbidden-rites', method='PUT')
    return json.loads(urllib.request.urlopen(req, timeout=10).read())['id']


def main():
    tabs = json.loads(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5).read())
    own = None
    if not any(t.get('type') == 'page' and 'poe.ninja' in t.get('url', '') for t in tabs):
        own = open_tab()
        time.sleep(8)
    try:
        ws = nt._ws()
        for cls in CANDIDATES:
            try:
                s, b = nt.fetch(ws, {'class': cls, 'min-ehp': 100000, 'max-ehp': 150000})
                total, rows = nt.decode(b)
                print(f'{cls}: HTTP {s} 命中 {total} 本片 {len(rows)} 行', flush=True)
            except RuntimeError as e:
                print('停:', cls, e, flush=True)
                break
            time.sleep(1.5)
        ws.close()
    finally:
        if own:
            try:
                urllib.request.urlopen(f'http://127.0.0.1:9222/json/close/{own}', timeout=5).read()
            except Exception as e:
                print('关页签失败', e)


if __name__ == '__main__':
    main()
