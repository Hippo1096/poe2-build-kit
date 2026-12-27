# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""榜单 protobuf 全量解剖（离线，读已存 .bin）：顶层各字段形态＋列块清单，找数值行的存放位置。
用法：python -X utf8 ninja_table_peek.py <榜单.bin>"""
import re
import sys
from collections import Counter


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
            out.append((fn, ('f32', buf[i:i + 4]))); i += 4
        elif wt == 1:
            out.append((fn, ('f64', buf[i:i + 8]))); i += 8
        else:
            raise ValueError(f'wiretype {wt} at {i}')
    return out


def is_msg(b):
    try:
        f = fields(b)
        return bool(f) and all(1 <= fn <= 20 for fn, _ in f)
    except Exception:
        return False


b = open(sys.argv[1], 'rb').read()
k, i = rv(b, 0)
ln, i = rv(b, i)
top = fields(b[i:i + ln])
byf = {}
for f, v in top:
    byf.setdefault(f, []).append(v)
print('顶层字段:', {f: len(v) for f, v in sorted(byf.items())})


def show(v, depth=0, maxd=3):
    pad = '  ' * depth
    if isinstance(v, bytes):
        if is_msg(v):
            for fn, x in fields(v)[:12]:
                if isinstance(x, bytes):
                    if is_msg(x):
                        print(f'{pad}.{fn} msg[{len(x)}B]')
                        if depth < maxd:
                            show(x, depth + 1, maxd)
                    else:
                        t = x[:40].decode('utf-8', 'replace')
                        print(f'{pad}.{fn} bytes {t!r}')
                else:
                    print(f'{pad}.{fn} = {x[0] if isinstance(x, tuple) else x}')
        else:
            print(f'{pad} raw[{len(v)}B] {v[:24].hex()}')
    else:
        print(f'{pad} = {v}')


for f in (10, 11):
    for v in byf.get(f, []):
        print(f'--- field {f}')
        show(v)
# field12 里没有行值的列块（level/life 等），完整打印其全部子字段
for v in byf.get(12, []):
    seg = fields(v)
    head = [x for fn, x in seg[:2] if isinstance(x, bytes)]
    if head and head[0] in (b'level', b'life', b'energyshield', b'ehp'):
        print(f'--- field12 列块 {head[0].decode()}（{len(seg)} 项）')
        for fn, x in seg:
            print('   ', fn, (x[:30] if isinstance(x, bytes) else x))
