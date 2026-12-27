# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-11
"""通用 protobuf wire-format 剥壳器：不解 schema，按字段号列出各层结构，用于盲解 x-protob。
用法：python -X utf8 pbpeek.py <file.bin> [最大层深]
"""
import sys


def read_varint(b, i):
    v = s = 0
    while True:
        x = b[i]
        i += 1
        v |= (x & 0x7F) << s
        if not x & 0x80:
            return v, i
        s += 7


def fields(b, depth, path='root', out=None, maxdepth=6):
    i = 0
    rows = []
    while i < len(b):
        try:
            key, i = read_varint(b, i)
            fn, wt = key >> 3, key & 7
            if wt == 0:
                v, i = read_varint(b, i)
                rows.append((path, fn, 'varint', v))
            elif wt == 2:
                ln, i = read_varint(b, i)
                chunk = b[i:i + ln]
                i += ln
                sub = try_fields(chunk, depth + 1, path + f'.{fn}', maxdepth)
                if sub is not None:
                    rows.append((path, fn, 'msg', f'{ln}B→{len(sub)}行'))
                    if depth < maxdepth:
                        rows.extend(sub)
                else:
                    rows.append((path, fn, 'bytes', chunk[:60]))
            elif wt == 5:
                rows.append((path, fn, 'fixed32', b[i:i + 4].hex()))
                i += 4
            elif wt == 1:
                rows.append((path, fn, 'fixed64', b[i:i + 8].hex()))
                i += 8
            else:
                return None
        except (IndexError, ValueError):
            return None
    return rows


def try_fields(chunk, depth, path, maxdepth):
    if not chunk:
        return None
    rows = fields(chunk, depth, path, maxdepth=maxdepth)
    # 启发式：能整段解成字段才算嵌套消息；文本类直接当字符串
    if rows is None:
        return None
    if all(c == 0 for c in chunk) or len(chunk) < 2:
        return None
    printable = sum(1 for c in chunk if 32 <= c < 127 or c in (9, 10, 13))
    if printable / len(chunk) > 0.85:
        return None
    return rows


def main():
    f = sys.argv[1]
    maxdepth = int(sys.argv[2]) if len(sys.argv) > 2 else 6
    b = open(f, 'rb').read()
    print('总字节', len(b))
    rows = fields(b, 0, maxdepth=maxdepth)
    if rows is None:
        print('不是 protobuf 或解不开')
        return
    for p, fn, t, v in rows[:400]:
        print(f'{p}.{fn} {t} {v if not isinstance(v, bytes) else v!r}')


if __name__ == '__main__':
    main()
