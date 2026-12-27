# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-10
"""抓 Mobalytics 构筑语料（真实浏览器渲染；脚本直取被拦 403）。

用法：python -X utf8 fetch_mobalytics.py [--out 目录] [--limit 最多几个构筑] [--only-index]
两步：①入口页（社区构筑、作者构筑、开荒构筑、各升华页、规划器构筑）渲染后收集构筑链接；
      ②逐个构筑页渲染，整页 HTML 和页面请求到的接口返回一起存。
产物：<out>/<抓取日>/index/<入口名>/page.html      入口页（留作出处）
      <out>/<抓取日>/builds/<构筑名>/page.html、api.json、info.json
      <out>/<抓取日>/manifest.json                 清单：每个构筑来自哪些入口、标题、字符数
已有的构筑页跳过，可中断续跑。
"""
import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402

BASE = 'https://mobalytics.gg/poe-2'
INDEX = (['community-builds', 'creator-builds', 'starter-builds', 'planner/builds'] +
         [a + '-builds' for a in (
             'abyssal-lich', 'acolyte-of-chayula', 'amazon', 'assassin', 'bloodmage', 'chronomancer', 'deadeye',
             'disciple-of-varashta', 'gemling-legionnaire', 'infernalist', 'infiltrator', 'invoker', 'knight', 'lich',
             'martial-artist', 'master-at-arms', 'oracle', 'pathfinder', 'ritualist', 'smith-of-kitava', 'spirit-walker',
             'stormweaver', 'tactician', 'warbringer')])
BUILD_RE = re.compile(r'href="/poe-2/builds/([^"/?#]+)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(Path(__file__).resolve().parent))
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--only-index', action='store_true')
    a = ap.parse_args()
    render.ensure_browser()
    out = Path(a.out) / datetime.now().strftime('%Y%m%d')
    (out / 'index').mkdir(parents=True, exist_ok=True)
    (out / 'builds').mkdir(parents=True, exist_ok=True)
    manifest_path = out / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {'index': [], 'builds': []}

    # ① 入口页
    src = {}
    for name in INDEX:
        d = out / 'index' / name.replace('/', '_')
        if not (d / 'page.html').exists():
            try:
                html, bodies, title = render.render(BASE + '/' + name, 12, 10)
            except Exception as e:  # 单个入口页失败不算致命
                print('入口 %s：失败（%s）' % (name, e), flush=True)
                continue
            d.mkdir(parents=True, exist_ok=True)
            (d / 'page.html').write_text(html, encoding='utf-8', newline='\n')
            (d / 'api.json').write_text(json.dumps(bodies, ensure_ascii=False), encoding='utf-8')
            (d / 'info.json').write_text(json.dumps({'url': BASE + '/' + name, 'title': title}, ensure_ascii=False), encoding='utf-8')
        found = set(BUILD_RE.findall((d / 'page.html').read_text(encoding='utf-8')))
        for s in found:
            src.setdefault(s, []).append(name)
        print('入口 %-28s 构筑 %d' % (name, len(found)), flush=True)
    manifest['index'] = [{'name': n, 'builds': sorted(BUILD_RE.findall((out / 'index' / n.replace('/', '_') / 'page.html').read_text(encoding='utf-8')))}
                         for n in INDEX if (out / 'index' / n.replace('/', '_') / 'page.html').exists()]
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
    print('入口合计：构筑 %d 个' % len(src), flush=True)
    if a.only_index:
        return

    # ② 构筑页
    done = {b['slug'] for b in manifest['builds']}
    todo = sorted(src)
    if a.limit:
        todo = todo[:a.limit]
    for n, slug in enumerate(todo, 1):
        if slug in done:
            continue
        d = out / 'builds' / slug
        try:
            html, bodies, title = render.render(BASE + '/builds/' + slug, 12, 8)
        except Exception as e:
            manifest['builds'].append({'slug': slug, 'from': src[slug], 'error': str(e)[:200]})
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
            print('[%d/%d] %s：失败（%s）' % (n, len(todo), slug, str(e)[:120]), flush=True)
            continue
        d.mkdir(parents=True, exist_ok=True)
        (d / 'page.html').write_text(html, encoding='utf-8', newline='\n')
        (d / 'api.json').write_text(json.dumps(bodies, ensure_ascii=False), encoding='utf-8')
        info = {'url': BASE + '/builds/' + slug, 'title': title, 'html_chars': len(html),
                'api': [{'url': u[:300], 'chars': len(b)} for u, b in bodies.items() if len(b) > 200]}
        (d / 'info.json').write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding='utf-8')
        manifest['builds'] = [b for b in manifest['builds'] if b['slug'] != slug]
        manifest['builds'].append({'slug': slug, 'from': src[slug], 'title': title, 'html_chars': len(html)})
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
        print('[%d/%d] %s  整页 %d 字符  接口 %d 个  ← %s' % (n, len(todo), slug, len(html), len(info['api']), ','.join(src[slug])), flush=True)
    ok = sum(1 for b in manifest['builds'] if 'error' not in b)
    print('完成：构筑 %d 个成功，%d 个失败 → %s' % (ok, len(manifest['builds']) - ok, out), flush=True)


if __name__ == '__main__':
    sys.exit(main())
