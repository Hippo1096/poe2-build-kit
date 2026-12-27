# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-11
"""从抓下来的 Mobalytics 构筑页里提取点法，存成干净结构（原始页不动）。

用法：python -X utf8 extract_mobalytics.py [语料目录，默认 mobalytics 下最新的一天]
产物：<语料目录>/extracted/<slug>.json   每份构筑一份
      <语料目录>/extracted/index.json    汇总：每份构筑一行（各树最终已点数、标题）
背景：1210 曾误判「无点法数据」——实际 page.html 里每份构筑内嵌多份 passiveTree
对象，selectedSlugs 是 node-<官方节点号>（1211 抽样对官方树 97/97 全命中）。
"""
import json
import re
import sys
from pathlib import Path

DEC = json.JSONDecoder()


def _ids(slugs):
    """['node-10364', ...] → [10364, ...]；非 node-数字 的原样保留并计数。"""
    out, other = [], []
    for s in slugs or []:
        m = re.fullmatch(r'node-(\d+)', s or '')
        if m:
            out.append(int(m.group(1)))
        elif s:
            other.append(s)
    return out, other


def extract(html):
    """页面里每份 passiveTree 对象各出一行；返回 (out, n_trees)。"""
    trees = []
    for m in re.finditer(r'"passiveTree":\{', html):
        try:
            obj, _ = DEC.raw_decode(html, m.start() + len('"passiveTree":'))
        except json.JSONDecodeError:
            continue
        if not isinstance(obj, dict):
            continue
        row = {}
        for key in ('mainTree', 'set1Tree', 'set2Tree', 'ascendancyTree'):
            sub = obj.get(key) or {}
            picked, other = _ids(sub.get('selectedSlugs'))
            prio, _o2 = _ids([p.get('slug') for p in (sub.get('priorityList') or [])
                              if isinstance(p, dict)])
            row[key] = {'picked': sorted(picked), 'priority': prio, 'other_slugs': other}
        attrs, _a = _ids([a.get('nodeSlug') for a in (obj.get('attributeNodes') or [])])
        row['attribute_nodes'] = sorted(attrs)
        if any(row[k]['picked'] for k in ('mainTree', 'set1Tree', 'set2Tree')):
            trees.append(row)
    if not trees:
        return None
    return {'trees': trees}


def main():
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else \
        sorted((Path(__file__).resolve().parent / 'mobalytics').glob('2*'))[-1]
    pages = base / 'builds'
    out = base / 'extracted'
    out.mkdir(exist_ok=True)
    index, failed = [], []
    for d in sorted(pages.iterdir()):
        f = d / 'page.html'
        if not f.is_file():
            continue
        try:
            e = extract(f.read_text(encoding='utf-8'))
        except Exception as ex:
            failed.append({'id': d.name, 'error': str(ex)[:200]})
            continue
        if not e:
            failed.append({'id': d.name, 'error': '页面里没有点法数据'})
            continue
        (out / (d.name + '.json')).write_text(
            json.dumps(e, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')
        trees = e['trees']
        index.append({'id': d.name,
                      'n_trees': len(trees),
                      'main_max': max(len(t['mainTree']['picked']) for t in trees),
                      'set1_max': max((len(t['set1Tree']['picked']) for t in trees), default=0),
                      'set2_max': max((len(t['set2Tree']['picked']) for t in trees), default=0)})
    (out / 'index.json').write_text(
        json.dumps({'n': len(index), 'builds': index, 'failed': failed},
                   ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
    print(f'提取 {len(index)} 份，失败 {len(failed)} 份；明细见 {out / "index.json"}')


if __name__ == '__main__':
    main()
