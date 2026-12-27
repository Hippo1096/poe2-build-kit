# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""小阶段取样：从某升华榜单行里抽角色，取角色详情中的护甲/闪避等防御量（供进模型实测）。
用法：python -X utf8 armor_sample.py <table_xxx.json> <输出.json> [本次最多取几份=150] [并发=1]
- 续取：文件里 done 名单（取过的、被挡过的都算）与 rows 里的角色都跳过，只取新角色；
- 边取边存：中途撞限流不丢已取到的；
- 停机：批量出现 403/429（≥4 且本片末尾是 403/429）即停；本次封顶 10 分钟。
接口额度（1212 实测）：约 65 次一桶，回满十几分钟。
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

HASH = 'd2192fdfed86e882b7f878e93b5004c05abc83fb8ea42f5252e670b821a7a187'
OVERVIEW = 'forbidden-rites'
ROW_KEYS = ('life', 'energyshield', 'ehp__str', 'dps.total', 'level', 'account', 'name')

JS = """async (jobs, concurrency, delayMs) => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const one = async (j) => {
    const u = 'https://poe.ninja/api/protected/characters/poe2/builds/%s/character?account='
      + encodeURIComponent(j.account) + '&name=' + encodeURIComponent(j.name) + '&overview=%s';
    const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(u, {signal: c.signal});
      if (!r.ok) { clearTimeout(t); return {...j, status: r.status}; }
      const d = await r.json(); clearTimeout(t);
      return {...j, status: 200, def: d.defensiveStats ?? null};
    } catch (e) { clearTimeout(t); return {...j, status: 0, error: String(e)}; }
  };
  const out = []; let i = 0;
  const worker = async () => { while (i < jobs.length) { const k = i++; out[k] = await one(jobs[k]); await sleep(delayMs); } };
  await Promise.all(Array.from({length: concurrency}, worker));
  return JSON.stringify(out);
}""" % (HASH, OVERVIEW)


def key(r):
    return (r.get('account'), r.get('name'))


def main():
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 150
    conc = int(sys.argv[4]) if len(sys.argv) > 4 else 1
    t = json.loads(src.read_text(encoding='utf-8'))
    rows = [r for r in t['rows'] if r.get('name') and r.get('account') and r.get('ehp__str')]
    import random
    random.Random(7).shuffle(rows)

    # 续取：已有样本 ＋ 取过/被挡过的名单，都跳过
    if dst.exists():
        old = json.loads(dst.read_text(encoding='utf-8'))
        seen = {key(x) for x in old['done'] if key(x)[0]} | {key(x['row']) for x in old['rows']}
        uniq, gk = [], set()
        for x in old['rows']:
            if key(x['row']) not in gk:
                gk.add(key(x['row'])); uniq.append(x)
        got, done = uniq, [x for x in old.get('done', []) if key(x)[0]]
    else:
        seen, got, done = set(), [], []
    todo = [r for r in rows if key(r) not in seen][:n]
    print(f'已有样本 {len(got)}，取过 {len(seen)}，本次待取 {len(todo)}')

    tabs = json.loads(urllib.request.urlopen('http://127.0.0.1:9222/json').read())
    ws_url = next(x['webSocketDebuggerUrl'] for x in tabs if x.get('type') == 'page' and 'poe.ninja' in x.get('url', ''))
    from websocket import create_connection
    ws = create_connection(ws_url, timeout=120)
    stat, t0 = {}, time.time()

    def flush():
        dst.write_text(json.dumps({'class': t['class'], 'n': len(got), 'rows': got, 'done': done}, ensure_ascii=False),
                       encoding='utf-8', newline='\n')

    B = conc * 5
    for s in range(0, len(todo), B):
        if time.time() - t0 > 600:
            print('到 10 分钟上限，停')
            break
        jobs = [{'account': r['account'], 'name': r['name'], 'row': {k: r.get(k) for k in ROW_KEYS}} for r in todo[s:s + B]]
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {
            'expression': f'({JS})({json.dumps(jobs)}, {conc}, 2000)', 'returnByValue': True, 'awaitPromise': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                res = json.loads(m['result']['result']['value'])
                break
        for r in res:
            stat[r['status']] = stat.get(r['status'], 0) + 1
            done.append({'account': r['account'], 'name': r['name']})
            if r['status'] == 200 and r.get('def') is not None:
                got.append({'row': r['row'], 'def': r['def']})
        flush()
        print(f'进度 {min(s + B, len(todo))}/{len(todo)}  样本 {len(got)}  状态 {stat}  {time.time() - t0:.0f}s', flush=True)
        if r['status'] in (403, 429) and stat.get(403, 0) + stat.get(429, 0) >= 4:
            print('批量出现 403/429（额度用完或人机验证页），停')
            break
    ws.close()
    flush()
    print(f'样本 {len(got)} 份 → {dst}')


if __name__ == '__main__':
    main()
