# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""poe.ninja 榜单取行（目标形态拟合的数据入口，替代逐个角色取 JSON）。
一个响应＝按 DPS 排序的前 100 行；翻页参数无效，用 min-/max- 区间分带取不同的人群。
列块结构（实测 1212）：field12 每块＝列键、列键、[field6＝逐行压缩整数]、[字符串值]、(13,行数)。
二进制必须 arrayBuffer 取（.text() 会碎）。遇到 Cloudflare 验证页会返回 HTML——状态码 403/429 不可当「角色不存在」。
用法：
  python -X utf8 ninja_table.py fetch <职业显示名> <输出.json> [下限,上限 列表，如 ehp:0:30000,...]
  python -X utf8 ninja_table.py decode <榜单.bin>
"""
import base64
import json
import sys
import time
import urllib.request
from pathlib import Path

HASH = 'd2192fdfed86e882b7f878e93b5004c05abc83fb8ea42f5252e670b821a7a187'
OVERVIEW = 'forbidden-rites'
# 有效生命池分带（上限开区间）；每带取 DPS 最高的 100 行
DEFAULT_BANDS = [(0, 30000), (30000, 60000), (60000, 100000), (100000, 150000),
                 (150000, 250000), (250000, 500000), (500000, 2000000), (2000000, 10 ** 9)]


def rv(x, i):
    v = s = 0
    while True:
        y = x[i]
        i += 1
        v |= (y & 0x7F) << s
        if not y & 0x80:
            return v, i
        s += 7


def fields(buf):
    out, i = [], 0
    while i < len(buf):
        k, i = rv(buf, i)
        fn, wt = k >> 3, k & 7
        if wt == 0:
            v, i = rv(buf, i)
            out.append((fn, v))
        elif wt == 2:
            l, i = rv(buf, i)
            out.append((fn, buf[i:i + l]))
            i += l
        elif wt == 5:
            out.append((fn, buf[i:i + 4])); i += 4
        elif wt == 1:
            out.append((fn, buf[i:i + 8])); i += 8
        else:
            raise ValueError(f'wiretype {wt}')
    return out


def varints(buf):
    out, i = [], 0
    while i < len(buf):
        v, i = rv(buf, i)
        out.append(v)
    return out


def decode(b):
    """榜单 protobuf → (总行数, [行 dict])。只解直接可读的列：整数列与字符串列。"""
    k, i = rv(b, 0)
    ln, i = rv(b, i)
    top = fields(b[i:i + ln])
    total = next((v for f, v in top if f == 1), None)
    cols, counts = {}, {}
    for f, v in top:
        if f != 12 or not isinstance(v, bytes):
            continue
        seg = fields(v)
        n = next((x for fn, x in seg if fn == 13 and isinstance(x, int)), None)
        key = next((x for fn, x in seg if fn == 1 and isinstance(x, bytes)), None)
        if n is None or key is None:
            continue  # 字典编码列（class/skills 等）没有行数标记，本模块不解
        raw = next((x for fn, x in seg if fn == 6 and isinstance(x, bytes)), None)
        vals = varints(raw) if raw is not None else [x.decode('utf-8', 'replace') for fn, x in seg
                                                     if fn == 7 and isinstance(x, bytes)]
        counts[n] = counts.get(n, 0) + 1
        cols.setdefault(key.decode(), vals)
    # 行数＝多数列块自报的行数；与它不一致的列丢弃（防把内嵌子消息误当列）
    n_rows = max(counts, key=counts.get) if counts else 0
    cols = {k: v for k, v in cols.items() if len(v) == n_rows}
    rows = [{k: v[r] for k, v in cols.items()} for r in range(n_rows)]
    return n_rows and total, rows


def _ws():
    tabs = json.loads(urllib.request.urlopen('http://127.0.0.1:9222/json').read())
    ws_url = next(t['webSocketDebuggerUrl'] for t in tabs if t.get('type') == 'page' and 'poe.ninja' in t.get('url', ''))
    from websocket import create_connection
    return create_connection(ws_url, timeout=60)


JS = """async u=>{const r=await fetch(u);const buf=await r.arrayBuffer();
let bin='';const arr=new Uint8Array(buf);
for(let i=0;i<arr.length;i+=8192) bin+=String.fromCharCode.apply(null,arr.subarray(i,i+8192));
return JSON.stringify({s:r.status,ct:r.headers.get('content-type'),b:btoa(bin)})}"""


def fetch(ws, query):
    q = '&'.join(f'{k}={urllib.request.quote(str(v))}' for k, v in query.items())
    u = f'https://poe.ninja/api/protected/poe2/builds/{HASH}/search?overview={OVERVIEW}&{q}'
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': f'({JS})({json.dumps(u)})', 'returnByValue': True, 'awaitPromise': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == 1:
            r = json.loads(m['result']['result']['value'])
            break
    if 'html' in (r.get('ct') or ''):
        raise RuntimeError(f'Cloudflare 验证页（HTTP {r["s"]}）——不是数据，停手等验证')
    return r['s'], base64.b64decode(r['b'])


def main():
    if sys.argv[1] == 'decode':
        total, rows = decode(Path(sys.argv[2]).read_bytes())
        print('总行数', total, '解出行', len(rows), '列', sorted(rows[0]) if rows else [])
        for r in rows[:3]:
            print({k: r[k] for k in ('name', 'level', 'life', 'energyshield', 'ehp') if k in r})
        return
    cls, out = sys.argv[2], Path(sys.argv[3])
    col, bands = 'ehp', DEFAULT_BANDS
    if len(sys.argv) > 4:
        col, *bs = sys.argv[4].split(':')
        pairs = [bs[i:i + 2] for i in range(0, len(bs), 2)]
        bands = [(int(a), int(b)) for a, b in pairs]
    ws = _ws()
    seen, report = {}, []
    for lo, hi in bands:
        q = {'class': cls, f'min-{col}': lo}
        if hi < 10 ** 9:
            q[f'max-{col}'] = hi
        try:
            s, b = fetch(ws, q)
        except RuntimeError as e:
            print('停:', e)
            break
        total, rows = decode(b)
        got = 0
        for r in rows:
            if 'name' in r and 'account' in r:
                key = r['account'] + '/' + r['name']
                if key not in seen:
                    seen[key] = r
                    got += 1
        report.append({'band': [lo, hi], 'matched': total, 'rows': len(rows), 'new': got})
        print(f'{col} [{lo},{hi}): 命中 {total}，本片 {len(rows)} 行，新增 {got}，累计 {len(seen)}')
        time.sleep(0.8)
    ws.close()
    data = {'class': cls, 'column': col, 'bands': report, 'rows': list(seen.values())}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8', newline='\n')
    print('存', len(seen), '行 →', out)


if __name__ == '__main__':
    main()
