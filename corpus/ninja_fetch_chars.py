# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-11
"""poe.ninja 批量②：按 links.json 页内并发直读角色 JSON，瘦身后落盘。
输入：ninja_fetch/links.json（ninja_harvest.py 产物）
产物：<输出目录>/extracted/<账号>--<角色名>.json（只留点法相关字段）＋ manifest.json
用法：python -X utf8 ninja_fetch_chars.py <输出目录> [--limit 100] [--concurrency 4]
失败不重试，记在 manifest 的 failed 里；重跑只补缺的。
"""
import argparse
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

HASH = 'd2192fdfed86e882b7f878e93b5004c05abc83fb8ea42f5252e670b821a7a187'
OVERVIEW = 'forbidden-rites'
KEEP = ('account', 'name', 'league', 'level', 'class', 'baseClass', 'passiveSelection',
        'passiveSelectionSet1', 'passiveSelectionSet2', 'passiveCounts', 'passiveTreeName',
        'updatedUtc', 'keystones', 'pathOfBuildingExport', 'defensiveStats')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--links', default=str(Path(__file__).resolve().parent / 'ninja_fetch' / 'links.json'))
    ap.add_argument('--limit', type=int, default=100)
    ap.add_argument('--concurrency', type=int, default=4)
    ap.add_argument('--refresh', action='store_true', help='已有文件也重取')
    ap.add_argument('--delay', type=float, default=0, help='线程内两份之间的间隔秒数（防 429）')
    a = ap.parse_args()

    out = Path(a.out)
    (out / 'extracted').mkdir(parents=True, exist_ok=True)
    links = json.loads(Path(a.links).read_text(encoding='utf-8'))[:a.limit]

    todo, done = [], []
    for h in links:
        m = re.search(r'/character/([^/]+)/([^/?#]+)', h)
        if not m:
            continue
        account, name = m.group(1), m.group(2)
        fn = out / 'extracted' / (account + '--' + name + '.json')
        if fn.exists() and not a.refresh:
            done.append(fn.stem)
        else:
            todo.append({'account': account, 'name': name, 'file': str(fn)})
    print(f'链接 {len(links)}，已有 {len(done)}，待抓 {len(todo)}')

    tabs = json.loads(urllib.request.urlopen('http://127.0.0.1:9222/json').read())
    ws_url = next((t['webSocketDebuggerUrl'] for t in tabs
                   if t.get('type') == 'page' and 'poe.ninja' in t.get('url', '')), None)
    if not ws_url:
        sys.exit('无 poe.ninja 标签')
    from websocket import create_connection
    ws = create_connection(ws_url, timeout=120)

    # 页内一批并发抓取，返回 [{account,name,status,error,b64}]
    batch_js = """
    (async (jobs, concurrency, delayMs) => {
      const one = async (j) => {
        const u = 'https://poe.ninja/api/protected/characters/poe2/builds/%s/character?account='
          + encodeURIComponent(j.account) + '&name=' + encodeURIComponent(j.name) + '&overview=%s';
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000);
        try {
          const res = await fetch(u, {signal: c.signal});
          if (!res.ok) { clearTimeout(t); return {...j, status: res.status}; }
          const txt = await res.text(); clearTimeout(t);
          return {...j, status: 200, b64: btoa(unescape(encodeURIComponent(txt)))};
        } catch (e) { clearTimeout(t); return {...j, status: 0, error: String(e)}; }
      };
      const out = []; let i = 0; const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const worker = async () => { while (i < jobs.length) { const k = i++; out[k] = await one(jobs[k]); await sleep(delayMs); } };
      await Promise.all(Array.from({length: concurrency}, worker));
      return JSON.stringify(out);
    })
    """ % (HASH, OVERVIEW)

    import base64
    failed, t0 = [], time.time()
    B = a.concurrency * 5
    for s in range(0, len(todo), B):
        chunk = todo[s:s + B]
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {
            'expression': f'{batch_js}({json.dumps(chunk)}, {a.concurrency}, {int(a.delay * 1000)})',
            'returnByValue': True, 'awaitPromise': True}}))
        val = None
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                val = m['result']['result'].get('value')
                break
        for r in json.loads(val):
            if r.get('status') == 200 and r.get('b64'):
                d = json.loads(base64.b64decode(r['b64']).decode('utf-8'))
                slim = {k: d.get(k) for k in KEEP if k in d}
                Path(r['file']).write_text(json.dumps(slim, ensure_ascii=False), encoding='utf-8', newline='\n')
            else:
                failed.append({k: r.get(k) for k in ('account', 'name', 'status', 'error')})
        print(f'进度 {min(s + B, len(todo))}/{len(todo)}，失败 {len(failed)}，用时 {time.time() - t0:.0f}s')
    ws.close()
    (out / 'manifest.json').write_text(json.dumps({
        'overview': OVERVIEW, 'hash': HASH, 'links': len(links), 'limit': a.limit,
        'have': len(done) + len(todo) - len(failed), 'failed': failed}, ensure_ascii=False, indent=1),
        encoding='utf-8', newline='\n')
    print(f'完成：落盘 {len(done) + len(todo) - len(failed)} 份，失败 {len(failed)} → {out}')


if __name__ == '__main__':
    main()
