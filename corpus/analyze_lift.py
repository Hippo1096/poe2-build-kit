# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.3-Flash | 2026-12-11
"""Maxroll 语料的分组提升度分析（T-22 节点分析第一步）。

输入：maxroll/<日>/extracted/*.json（extract_maxroll.py 的产物，passives[].steps 按 add/remove 记录）
方法：最终点集＝union(add)−union(remove)；按升华分组；提升度＝P(节点|组)/P(节点全体)，
      只统计 endgame 变体（picked≥阈值），并用留出集做复现校验。
产物：analysis/<日>/lift.json（每组节点提升度表）＋ analysis/<日>/holdout.md（留出集复现报告）
用法：python -X utf8 analyze_lift.py [--min-picked 90] [--holdout 6]
"""
import argparse
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent


def final_set(variant_json):
    """一个变体文件 → [(profile名, 升华, 最终点集, 等级)]。"""
    out = []
    data = json.loads(variant_json.read_text(encoding='utf-8'))
    for p in data.get('profiles', []):
        for pas in p.get('passives', []):
            add, remove = set(), set()
            for st in pas.get('steps', []):
                add |= set(st.get('add', []))
                remove |= set(st.get('remove', []))
            out.append({
                'id': data['id'],
                'profile': p.get('name', ''),
                'ascendancy': p.get('ascendancy'),
                'level': p.get('level', 0),
                'nodes': add - remove,
            })
    return out


def jaccard(a, b):
    return len(a & b) / len(a | b) if a | b else 0.0


# Mobalytics 类目 slug → Maxroll 升华键（真源＝官方树 classes[].ascendancies[].id/name 对照，0.5.5）
ASC_SLUGS = {'abyssal-lich': 'Witch3b', 'acolyte-of-chayula': 'Monk3',
             'amazon': 'Huntress1', 'bloodmage': 'Witch2', 'chronomancer': 'Sorceress2',
             'deadeye': 'Ranger1', 'disciple-of-varashta': 'Sorceress3',
             'gemling-legionnaire': 'Mercenary3', 'infernalist': 'Witch1',
             'invoker': 'Monk2', 'lich': 'Witch3', 'martial-artist': 'Monk1',
             'oracle': 'Druid1', 'pathfinder': 'Ranger3', 'shaman': 'Druid2',
             'smith-of-kitava': 'Warrior3', 'spirit-walker': 'Huntress2',
             'stormweaver': 'Sorceress1', 'tactician': 'Mercenary1',
             'titan': 'Warrior1', 'warbringer': 'Warrior2', 'witchhunter': 'Mercenary2'}


def load_mobalytics(corpus_dir):
    """Mobalytics 语料 → 变体列表（与 final_set 同构）。升华名用 Maxroll 同款英文键，便于并组。"""
    manifest = json.loads((corpus_dir / 'manifest.json').read_text(encoding='utf-8'))
    slug2asc = {}
    for e in manifest['index']:
        asc = ASC_SLUGS.get(e['name'].removesuffix('-builds'))
        if asc:
            for b in set(e['builds']):
                slug2asc.setdefault(b, asc)  # 先到先得：升华类目优先于泛类目（泛类目不在 ASC_SLUGS）
    tree = json.loads(Path('D:/agent-workspace/002-tools/poe2-translators/inputs/tree_ggg_0.5.5.json')
                      .read_text(encoding='utf-8'))
    known = {int(k) for k in tree['nodes'] if str(k).isdigit()}
    out, dropped = [], Counter()
    for f in sorted((corpus_dir / 'extracted').glob('*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        for ti, t in enumerate(d.get('trees', [])):
            raw = t.get('mainTree', {}).get('picked', [])
            nodes = {n for n in raw if n in known}
            for n in raw:
                if n not in known:
                    dropped[n] += 1
            asc = slug2asc.get(f.stem)
            out.append({'id': f'{f.stem}#t{ti}', 'profile': 'mobalytics',
                        'ascendancy': asc, 'level': 0, 'nodes': nodes})
    if dropped:
        print(f'Mobalytics：非 0.5.5 树节点剔除 {dict(dropped)}')
    n_noasc = sum(1 for v in out if not v['ascendancy'])
    print(f'Mobalytics 变体 {len(out)}，其中无升华标签 {n_noasc}（会因缺升华被 endgame 过滤掉）')
    return out


def load_ninja(corpus_dir):
    """poe.ninja 语料 → 变体列表。升华键＝点集里升华节点的 ascendancyId（官方树 0.5.5）；
    主树点集剔除升华节点（1211 用户拍板口径：主树与升华分账）。"""
    tree = json.loads(Path('D:/agent-workspace/002-tools/poe2-translators/inputs/tree_ggg_0.5.5.json')
                      .read_text(encoding='utf-8'))
    asc_of = {int(k): v.get('ascendancyId') for k, v in tree['nodes'].items() if str(k).isdigit()}
    out, no_asc = [], 0
    for f in sorted((corpus_dir / 'extracted').glob('*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        raw = d.get('passiveSelection') or []
        found = {asc_of[n] for n in raw if asc_of.get(n)}
        if len(found) != 1:
            no_asc += 1
            continue
        out.append({'id': f.stem, 'profile': 'ninja', 'ascendancy': found.pop(),
                    'level': d.get('level', 0),
                    'nodes': {n for n in raw if not asc_of.get(n)}})
    print(f'poe.ninja 变体 {len(out)}，升华无法确定跳过 {no_asc}')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--corpus', default=str(BASE / 'maxroll' / '20261210'))
    ap.add_argument('--mobalytics', default=None,
                    help='Mobalytics 语料目录（如 mobalytics/20261211）；升华标签取 manifest 类目，点集取 mainTree.picked')
    ap.add_argument('--ninja', default=None,
                    help='poe.ninja 语料目录（如 ninja/20261211）；升华由点集里的升华节点反查官方树，主树点集不含升华节点')
    ap.add_argument('--min-picked', type=int, default=90, help='endgame 阈值：最终点数≥此值才算')
    ap.add_argument('--holdout', type=int, default=6, help='留出集变体数（不参与权重计算）')
    ap.add_argument('--seed', type=int, default=42)
    ap.add_argument('--out', default=None, help='产物目录名（默认取 corpus 目录名；双语料跑分建议显式指定，防覆盖单语料结果）')
    a = ap.parse_args()

    src = Path(a.corpus) / 'extracted'
    variants = []
    for f in sorted(src.glob('*.json')):
        variants.extend(final_set(f))
    if a.mobalytics:
        variants.extend(load_mobalytics(Path(a.mobalytics)))
    if a.ninja:
        variants.extend(load_ninja(Path(a.ninja)))
    total_all = len(variants)
    endgame = [v for v in variants if v['ascendancy'] and len(v['nodes']) >= a.min_picked]
    print(f'变体总数 {total_all}，endgame（picked≥{a.min_picked} 且有升华）{len(endgame)}')

    # 节点中文名（真源＝poe2-translators store/tree/passive.json，生成物禁手改）
    name_file = Path('D:/agent-workspace/002-tools/poe2-translators/store/tree/passive.json')
    zh = {}
    if name_file.exists():
        t = json.loads(name_file.read_text(encoding='utf-8'))
        zh = {int(k): v.get('nameZh') for k, v in t['nodes'].items() if k.isdigit()}

    # 留出集：按升华分层抽样，保证每组至少留一个能测
    rnd = random.Random(a.seed)
    by_asc = defaultdict(list)
    for v in endgame:
        by_asc[v['ascendancy']].append(v)
    holdout = []
    train = []
    big = sorted(by_asc, key=lambda k: -len(by_asc[k]))
    per_group = max(1, a.holdout // max(1, len(big)))
    for k in big:
        vs = sorted(by_asc[k], key=lambda x: x['id'])
        take = vs[:per_group] if len(vs) >= 4 * per_group else []
        holdout.extend(take)
    ho_ids = {id(v) for v in holdout}
    train = [v for v in endgame if id(v) not in ho_ids]
    print(f'训练 {len(train)}，留出 {len(holdout)}（{Counter(v["ascendancy"] for v in holdout)}）')

    def lift_table(rows):
        n = len(rows)
        overall = Counter()
        for v in rows:
            overall.update(v['nodes'])
        groups = {}
        for k, vs in defaultdict(list, ((k, [v for v in rows if v['ascendancy'] == k]) for k in {v['ascendancy'] for v in rows})).items():
            gn = len(vs)
            if gn < 3:
                continue
            gcnt = Counter()
            for v in vs:
                gcnt.update(v['nodes'])
            table = []
            for node, gfreq in gcnt.items():
                p_g = gfreq / gn
                p_all = overall[node] / n
                lift = p_g / p_all if p_all else 0.0
                if gfreq >= max(3, gn * 0.3):  # 组内至少3次且30%采用才算标志点
                    table.append({'node': node, 'g_freq': gfreq, 'g_rate': round(p_g, 3),
                                  'all_freq': overall[node], 'lift': round(lift, 2)})
            table.sort(key=lambda x: (-x['lift'], -x['g_freq']))
            groups[k] = {'n': gn, 'nodes': table[:40]}
        return groups

    groups, common, weights = {}, {}, {}
    for k in {v['ascendancy'] for v in train}:
        vs = [v for v in train if v['ascendancy'] == k]
        gn = len(vs)
        if gn < 3:
            continue
        overall = Counter()
        for v in train:
            overall.update(v['nodes'])
        gcnt = Counter()
        for v in vs:
            gcnt.update(v['nodes'])
        common[k] = {n for n, c in gcnt.items() if c >= gn * 0.5}
        table = []
        for node, gfreq in gcnt.items():
            p_g = gfreq / gn
            p_all = overall[node] / len(train)
            row = {'node': node, 'name': zh.get(node), 'g_freq': gfreq, 'g_rate': round(p_g, 3),
                   'all_freq': overall[node], 'lift': round(p_g / p_all, 2) if p_all else 0.0,
                   'in_common': node in common[k]}
            table.append(row)
            weights.setdefault(k, []).append(row)
        table.sort(key=lambda x: (-x['lift'], -x['g_freq']))
        groups[k] = {'n': gn, 'nodes': table[:40]}
    out_dir = Path(a.corpus).parent / 'analysis' / (a.out or Path(a.corpus).name)
    out_dir.mkdir(parents=True, exist_ok=True)
    # 全量权重表：每升华组全部节点（含 filler），消费方按需组合 g_rate（共识）×lift（个性）
    filler_n = len(train)
    overall = Counter()
    for v in train:
        overall.update(v['nodes'])
    filler = {n for n, c in overall.items() if c >= filler_n * 0.8}
    (out_dir / 'weights.json').write_text(json.dumps({
        'version_note': '节点ID属 0.5.5 树，1.0（12-12）换树后需重抓重算',
        'min_picked': a.min_picked, 'train_n': len(train),
        'filler_nodes': sorted(filler),
        'groups': weights}, ensure_ascii=False, indent=1), encoding='utf-8')
    (out_dir / 'lift.json').write_text(
        json.dumps({'min_picked': a.min_picked, 'train_n': len(train), 'holdout_n': len(holdout),
                    'groups': groups}, ensure_ascii=False, indent=1), encoding='utf-8')
    top = {k: [t['node'] for t in v['nodes'][:25]] for k, v in groups.items()}

    # 留出集复现：①留出变体与「同组训练集 Jaccard 最近邻」的相似度；②点集被「组内公共集（过半采用）」覆盖的比例
    lines = ['# 留出集复现报告', '', f'阈值 picked≥{a.min_picked}，训练 {len(train)}，留出 {len(holdout)}', '']
    js_all, cov_all = [], []
    for v in holdout:
        peers = [t for t in train if t['ascendancy'] == v['ascendancy']]
        if not peers:
            continue
        best = max(peers, key=lambda t: jaccard(v['nodes'], t['nodes']))
        j = jaccard(v['nodes'], best['nodes'])
        cm = common.get(v['ascendancy'], set())
        covered = sum(1 for n in v['nodes'] if n in cm) / len(v['nodes']) if v['nodes'] else 0
        js_all.append(j)
        cov_all.append(covered)
        lines.append(f"- {v['id']}/{v['profile']}（{v['ascendancy']}, {len(v['nodes'])}点）："
                     f"最近邻 Jaccard {j:.2f}，组公共集 {len(cm)} 点覆盖率 {covered:.0%}")
    if js_all:
        lines += ['', f"**平均最近邻 Jaccard {sum(js_all)/len(js_all):.2f}**（同组相似度，越高说明分组越有效）",
                  f"**平均公共集覆盖率 {sum(cov_all)/len(cov_all):.0%}**（一个新 BD 的点数有多大比例能被该组过半共识解释——"
                  f'权重表还原点法的核心指标）']
    (out_dir / 'holdout.md').write_text('\n'.join(lines), encoding='utf-8')
    print('\n'.join(lines[-6:]))
    print(f'产物 → {out_dir}')


if __name__ == '__main__':
    main()
