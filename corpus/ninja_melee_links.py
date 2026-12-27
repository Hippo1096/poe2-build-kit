# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-12
"""近战取材①：search 接口 class=<升华>（＋min-life 切片）取前 100 行的 name/account 列，
合成角色链接，去重后存 <输出>/links_<升华slug>.json。
用法：python -X utf8 ninja_melee_links.py <输出目录> <升华显示名> [切片下限列表，默认 0,2500,3500,4500]
二进制管线＝arrayBuffer→字节→base64（.text() 会碎 protobuf，勿改回）。"""
import base64
import json
import sys
import urllib.request
from pathlib import Path

from websocket import create_connection

HASH = 'd2192fdfed86e882b7f878e93b5004c05abc83fb8ea42f5252e670b821a7a187'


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


def decode_column(b, want):
    """从榜单 protobuf 里取 want 列（'name'/'account'）的值列表。"""
    k, i = rv(b, 0)
    assert k == 0x0A, f'顶层非 field1 包裹: {k}'
    ln, i = rv(b, i)
    inner = b[i:i + ln]
    vals = []
    for f, v in fields(inner):
        if f != 12 or not isinstance(v, bytes):
            continue
        seg = fields(v)
        strs = [x for fn, x in seg if isinstance(x, bytes)]
        # 列块头两个字符串是列键（如 'name','name'）；余下为值
        if strs[:2] == [want.encode(), want.encode()]:
            vals = [s.decode('utf-8', 'replace') for s in strs[2:]]
    return vals


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    asc = sys.argv[2]
    slices = [int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else [0, 2500, 3500, 4500]
    tabs = json.loads(urllib.request.urlopen('http://127.0.0.1:9222/json').read())
    ws_url = next(t['webSocketDebuggerUrl'] for t in tabs if t.get('type') == 'page' and 'poe.ninja' in t.get('url', ''))
    ws = create_connection(ws_url, timeout=60)
    JS = """async u=>{const r=await fetch(u);const buf=await r.arrayBuffer();
let bin='';const arr=new Uint8Array(buf);
for(let i=0;i<arr.length;i+=8192) bin+=String.fromCharCode.apply(null,arr.subarray(i,i+8192));
return JSON.stringify({s:r.status,b:btoa(bin)})}"""
    seen = {}
    for lo in slices:
        q = f'class={urllib.request.quote(asc)}' + (f'&min-life={lo}' if lo else '')
        u = f'https://poe.ninja/api/protected/poe2/builds/{HASH}/search?overview=forbidden-rites&{q}'
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                            'params': {'expression': f'({JS})({json.dumps(u)})',
                                       'returnByValue': True, 'awaitPromise': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                r = json.loads(m['result']['result']['value'])
                break
        if r['s'] != 200:
            print(f'{asc} min-life={lo}: HTTP {r["s"]}')
            continue
        b = base64.b64decode(r['b'])
        names = decode_column(b, 'name')
        accounts = decode_column(b, 'account')
        n = min(len(names), len(accounts))
        for nm, ac in zip(names[:n], accounts[:n]):
            seen[f'{ac}/{nm}'] = True
        print(f'{asc} min-life={lo}: 本片 {n} 行，累计去重 {len(seen)}')
    ws.close()
    links = [f'/poe2/builds/forbiddenrites/character/{k}' for k in sorted(seen)]
    slug = asc.lower().replace(' ', '-')
    fp = out / f'links_{slug}.json'
    fp.write_text(json.dumps(links, ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
    print('存', len(links), '→', fp)


if __name__ == '__main__':
    main()
