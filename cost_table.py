# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-14；12-18 增 --tree/--corpus-version/--extra-ninja 三参数与 1.0 树无顶层 edges 的兼容（GLM-5.3-Flash），默认行为不变
"""代价表生成器：从上版（0.5.5）真人 BD 语料算出「每个点走过去付多少」，写成设计稿能引用的表。

用法（在本目录下）：python cost_table.py [--out 文件] [--a 陡度] [--threshold 门槛]
    默认写到 user/代价表-上版语料.json；设计稿 route 里写 "costTable": "代价表-上版语料.json" 就用它，不再手填 costs。

怎么算（都来自项目 120802 已校准的做法，121406／121410 两份报告；这里不新造）：
  1. 观察单位＝「某份真人 BD 经过某个点」：起点与各目标之间跳数最短路上的点（必经之路）。在路上的记一次经过，点了记 1、没点记 0。
  2. 核心／基石／珠宝孔不当目标：每份 BD 把点了的那一半当目标重画路，另一半当观察（路上没点的那些就是「经过没点」的证据）。
  3. 小点、属性点各分「用得上／无关」。用得上＝全体训练 BD 里有 threshold 以上点过它（不分职业；上版语料没有决斗者）。
  4. 每类算经过时被点的比例（Wilson 区间＋按整份 BD 重抽的自助区间）。
  5. 代价＝基准比例÷该类比例，再取 a 次方；基准＝无关的小点＝1.0。基石、没词条的点语料里一次都没被经过，沿用原值并标明。
有效计算约 20 秒（全对最短跳数约 9 秒）。只用 numpy（scipy 自带，不另装）。
"""
import argparse, hashlib, json, os, sys, time
from collections import Counter
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TREE = os.path.join(HERE, '..', 'poe2-translators', 'inputs', 'tree_ggg_0.5.5.json')  # 可被 --tree 覆盖
CORPUS = os.path.join(HERE, 'corpus')
DEFAULT_OUT = os.path.join(HERE, 'user', '代价表-上版语料.json')
BIG = 9999
GOALC = ('notable', 'keystone', 'socket')
CATS = ['small_irr', 'small_use', 'attr_irr', 'attr_use', 'notable', 'keystone', 'socket', 'noaffix']
CAT_ZH = {'small_irr': '无关的小点', 'small_use': '用得上的小点', 'attr_irr': '无关的属性点', 'attr_use': '用得上的属性点',
          'notable': '核心（不是目标时）', 'keystone': '基石', 'socket': '珠宝孔', 'noaffix': '没词条的点'}
# 语料给不出的两类：沿用换表之前工具里的值（样本为 0，没有可算的）
KEPT = {'keystone': 1.6, 'noaffix': 1.6}
# 换表之前的手填表（留作对照，报告里比一张）
HAND = {'small_irr': 1.0, 'small_use': 0.7, 'attr_irr': 1.0, 'attr_use': 1.0, 'notable': 0.4, 'keystone': 1.6, 'socket': 1.6, 'noaffix': 1.6}
ASC_SLUGS = {'abyssal-lich': 'Witch3b', 'acolyte-of-chayula': 'Monk3', 'amazon': 'Huntress1', 'bloodmage': 'Witch2',
             'chronomancer': 'Sorceress2', 'deadeye': 'Ranger1', 'disciple-of-varashta': 'Sorceress3',
             'gemling-legionnaire': 'Mercenary3', 'infernalist': 'Witch1', 'invoker': 'Monk2', 'lich': 'Witch3',
             'martial-artist': 'Monk1', 'oracle': 'Druid1', 'pathfinder': 'Ranger3', 'shaman': 'Druid2',
             'smith-of-kitava': 'Warrior3', 'spirit-walker': 'Huntress2', 'stormweaver': 'Sorceress1',
             'tactician': 'Mercenary1', 'titan': 'Warrior1', 'warbringer': 'Warrior2', 'witchhunter': 'Mercenary2'}
T0 = time.time()


def tick(msg):
    print('[%5.1fs] %s' % (time.time() - T0, msg), flush=True)


# ---------- 语料：与 corpus/analyze_lift.py 同一划分办法（每组按编号排序留第一份当留出） ----------
def load_tree():
    t = json.load(open(TREE, encoding='utf-8'))
    asc2base = {a['id']: (i, c['name']) for i, c in enumerate(t['classes']) for a in c['ascendancies']}
    main, asc = {}, {}
    for k, n in t['nodes'].items():
        if str(k).isdigit():
            (asc if n.get('ascendancyId') else main)[int(k)] = n
    if 'edges' in t:  # 0.5.5 形态：顶层边表
        arcs = [(int(e['from']), int(e['to'])) for e in t['edges'] if str(e['from']).isdigit() and str(e['to']).isdigit()]
    else:  # 1.0 形态：边从节点 out 邻接派生
        arcs = [(int(k), int(m)) for k, n in t['nodes'].items() if str(k).isdigit() for m in n.get('out', []) if str(m).isdigit()]
    arcs = [(a, b) for a, b in arcs if a in main and b in main]
    starts = {str(i): k for k, n in main.items() if n.get('classStartIndex') for i in n['classStartIndex']}
    return t, main, asc, arcs, asc2base, starts


def final_set(path):
    out = []
    d = json.load(open(path, encoding='utf-8'))
    for p in d.get('profiles', []):
        for pas in p.get('passives', []):
            add, remove = set(), set()
            for st in pas.get('steps', []):
                add |= set(st.get('add', [])); remove |= set(st.get('remove', []))
            out.append({'id': '%s/%s' % (d['id'], p.get('name', '')), 'src': 'maxroll', 'ascendancy': p.get('ascendancy'), 'nodes': add - remove})
    return out


EXTRA_NINJA_DIRS = []  # 由 --extra-ninja 注入（如 ninja/20261214/knight）


def load_variants(main, asc):
    vs = []
    d = os.path.join(CORPUS, 'maxroll', '20261210', 'extracted')
    for f in sorted(os.listdir(d)):
        vs.extend(final_set(os.path.join(d, f)))
    slug2asc = {}
    man = json.load(open(os.path.join(CORPUS, 'mobalytics', '20261211', 'manifest.json'), encoding='utf-8'))
    for e in man['index']:
        a = ASC_SLUGS.get(e['name'].removesuffix('-builds'))
        if a:
            for b in set(e['builds']):
                slug2asc.setdefault(b, a)
    d = os.path.join(CORPUS, 'mobalytics', '20261211', 'extracted')
    for f in sorted(os.listdir(d)):
        x = json.load(open(os.path.join(d, f), encoding='utf-8'))
        for ti, tr in enumerate(x.get('trees', [])):
            raw = tr.get('mainTree', {}).get('picked', [])
            vs.append({'id': '%s#t%d/mobalytics' % (f[:-5], ti), 'src': 'mobalytics', 'ascendancy': slug2asc.get(f[:-5]),
                       'nodes': {n for n in raw if n in main or n in asc}})
    d = os.path.join(CORPUS, 'ninja', '20261211', 'extracted')
    for f in sorted(os.listdir(d)):
        x = json.load(open(os.path.join(d, f), encoding='utf-8'))
        raw = x.get('passiveSelection') or []
        found = {asc[n].get('ascendancyId') for n in raw if n in asc}
        if len(found) != 1:
            continue
        vs.append({'id': f[:-5] + '/ninja', 'src': 'ninja', 'ascendancy': found.pop(), 'nodes': {n for n in raw if n not in asc}})
    for extra in EXTRA_NINJA_DIRS:  # 附加批次：每文件一份构建，升华从点过的节点反推（同上）
        dd = extra if os.path.isabs(extra) else os.path.join(CORPUS, extra)
        for f in sorted(os.listdir(dd)):
            x = json.load(open(os.path.join(dd, f), encoding='utf-8'))
            raw = x.get('passiveSelection') or []
            found = {asc[n].get('ascendancyId') for n in raw if n in asc}
            if len(found) != 1:
                continue
            vs.append({'id': f[:-5] + '/ninja-x', 'src': 'ninja-extra', 'ascendancy': found.pop(), 'nodes': {n for n in raw if n not in asc}})
    return vs


def load_builds(main, asc, asc2base):
    """成型 BD（有升华、含升华点共 90 点以上），主树与升华分账；留出＝每个升华里编号最小的一份（至少 4 份的组）"""
    vs = load_variants(main, asc)
    vs = [v for v in vs if v['ascendancy'] and len(v['nodes']) >= 90]
    for v in vs:
        v['nodes'] = {n for n in v['nodes'] if n in main}
    vs = [v for v in vs if v['ascendancy'] and len(v['nodes']) >= 90]      # 门槛按主树点数（与语料旧表同口径）
    by = {}
    for v in vs:
        by.setdefault(v['ascendancy'], []).append(v)
    ho = []
    for k in sorted(by, key=lambda k: -len(by[k])):
        xs = sorted(by[k], key=lambda x: x['id'])
        if len(xs) >= 4:
            ho.append(xs[0])
    hoids = {v['id'] for v in ho}
    row = lambda v: {'id': v['id'], 'src': v['src'], 'asc': v['ascendancy'], 'base': asc2base.get(v['ascendancy'], (None, None))[0], 'nodes': sorted(v['nodes'])}
    return [row(v) for v in vs if v['id'] not in hoids], [row(v) for v in ho]


# ---------- 必经之路 ----------
def hull(root, goals, Dm):
    """起点到各目标的最短路并集（每个目标取一条跳数最短的路，路上所有点都在两端的跳数距离之和等于路长）"""
    T = [root] + sorted(goals)
    sub = Dm[np.ix_(T, T)]
    inn = np.zeros(len(T), dtype=bool); inn[0] = True
    best = sub[0].copy(); frm = np.zeros(len(T), dtype=int)
    H = np.zeros(Dm.shape[0], dtype=bool); H[T[0]] = True
    for _ in range(len(T) - 1):
        cand = np.where(~inn)[0]
        j = cand[np.argmin(best[cand])]
        inn[j] = True; H[T[j]] = True
        L = int(sub[frm[j], j]); a, b = T[frm[j]], T[j]
        if a != b:
            H |= (Dm[a] + Dm[b] == L)
        upd = sub[j] < best
        best[upd] = sub[j][upd]; frm[upd] = j
    return H


def trials(S, root, goals, kc, Dm, split='even'):
    """返回 {类别: 路上的点下标数组}；核心／基石／珠宝孔把点了的对半拆开，一半当目标、一半当观察"""
    goals = {i for i in goals if Dm[root, i] < BIG}
    H = hull(root, goals, Dm)
    out = {c: np.where(H & (kc == c))[0] for c in ('small', 'attr')}
    for c in GOALC:
        p = sorted(goals & set(np.where(S & (kc == c))[0].tolist()))
        A = set(p[0::2] if split == 'even' else p[1::2])
        Hc = hull(root, (goals - set(p)) | A, Dm)
        out[c] = np.array([i for i in np.where(Hc & (kc == c))[0] if i not in A], dtype=int)
    return H, out


def wilson(x, n, z=1.96):
    if n == 0:
        return None
    p = x / n; den = 1 + z * z / n
    c = (p + z * z / (2 * n)) / den
    h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return [round(c - h, 4), round(c + h, 4)]


def build(a, threshold, seed=20261214, boot=400, split='even', tree_path=None, corpus_version='0.5.5', extra_ninja=None, base_filter=None, ai_overlay=None):
    global TREE
    if tree_path:
        TREE = tree_path if os.path.isabs(tree_path) else os.path.join(HERE, '..', 'poe2-translators', 'inputs', tree_path)
    if extra_ninja:
        EXTRA_NINJA_DIRS.extend(extra_ninja)
    t, main, asc, arcs, asc2base, starts = load_tree()
    ids = sorted(main); idx = {n: i for i, n in enumerate(ids)}; N = len(ids)
    kc = np.array(['keystone' if n.get('isKeystone') else 'socket' if n.get('isJewelSocket') else 'notable' if n.get('isNotable')
                  else 'attr' if n.get('isGenericAttribute') else 'mastery' if (not (n.get('stats') or []) and not t.get('skillOverrides', {}).get(str(k)) and (n.get('name') or '').endswith('Mastery')) else 'small'
                  for k, n in ((k, main[k]) for k in ids)])
    blank = np.array([not ' '.join((main[k].get('stats') or []) + (t.get('skillOverrides', {}).get(str(k), {}).get('stats') or [])).strip() for k in ids])
    adj = [[] for _ in range(N)]
    for a_, b_ in arcs:
        if a_ in idx and b_ in idx:
            adj[idx[a_]].append(idx[b_]); adj[idx[b_]].append(idx[a_])
    Dm = np.full((N, N), BIG, dtype=np.int32)
    for s in range(N):
        row = Dm[s]; row[s] = 0; q = [s]
        for u in q:
            du = row[u] + 1
            for w in adj[u]:
                if row[w] == BIG:
                    row[w] = du; q.append(w)
    tick('全对最短跳数 N=%d' % N)
    train, hold = load_builds(main, asc, asc2base)
    if base_filter is not None:   # 新口径（1226）：只取某职业层的 BD，层内判「用得上」；留出同步过滤
        train = [v for v in train if v['base'] == base_filter]
        hold = [v for v in hold if v['base'] == base_filter]
        if len(train) < 10:
            raise SystemExit('职业 %r 层内训练 BD 只有 %d 份（<10），撑不起分层表' % (base_filter, len(train)))
    for v in train + hold:
        v['S'] = np.zeros(N, dtype=bool); v['S'][[idx[n] for n in v['nodes'] if n in idx]] = True
        v['root'] = idx[int(starts[str(v['base'])])] if v['base'] is not None else None
    P = np.array([v['S'] for v in train])
    # 用得上：训练 BD 里有点过它的比例 ≥ 门槛（新口径＝职业层内；不加 --base 时与旧口径一致＝全体）
    pick_rate = P.sum(0) / len(train)
    useful = pick_rate >= threshold
    tick('语料 训练 %d 留出 %d；用得上的点 %d／%d' % (len(train), len(hold), int((useful & np.isin(kc, ['small', 'attr'])).sum()), int(np.isin(kc, ['small', 'attr']).sum())))

    def rows(vs):
        R = []   # [份, 点, 点没点, 类别, 离起点跳数]
        for i, v in enumerate(vs):
            seen = set()
            goals = {k for k in np.where(v['S'] & np.isin(kc, GOALC))[0]}
            _, T = trials(v['S'], v['root'], goals, kc, Dm, split)
            for c, arr in T.items():
                for k in arr.tolist():
                    if k in seen:
                        continue
                    seen.add(k)
                    cat = kc[k]
                    if cat not in GOALC and blank[k]:
                        cat = 'noaffix'
                    elif cat not in GOALC:
                        cat = kc[k] + ('_use' if useful[k] else '_irr')
                    R.append((i, k, int(v['S'][k]), CATS.index(cat), int(Dm[v['root'], k])))
        return np.array(R, dtype=np.int64)

    R_tr = rows(train); R_ho = rows(hold)
    tick('观察行 训练 %d 留出 %d' % (len(R_tr), len(R_ho)))

    # 各类被点比例＋区间（自助按整份 BD 重抽，单进程）
    nb = len(train); ci = R_tr[:, 3]; y = R_tr[:, 2]; bi = R_tr[:, 0]
    x = np.bincount(ci, weights=y, minlength=len(CATS)); n = np.bincount(ci, minlength=len(CATS))
    rng = np.random.default_rng(seed)
    bs = []
    for _ in range(boot):
        w = np.bincount(rng.integers(0, nb, nb), minlength=nb).astype(float)
        bs.append(np.bincount(ci, weights=y * w[bi], minlength=len(CATS)) / np.maximum(np.bincount(ci, weights=w[bi], minlength=len(CATS)), 1))
    bs = np.array(bs)
    classes = {}
    for c_i, c in enumerate(CATS):
        if not n[c_i] or c in KEPT:
            continue
        r = x[c_i] / n[c_i]
        b = bs[:, c_i][np.bincount(ci, weights=np.ones(len(ci)), minlength=len(CATS))[c_i] > 0]
        classes[c] = {'rate': round(float(r), 4), 'picked': int(x[c_i]), 'of': int(n[c_i]), 'wilson95': wilson(int(x[c_i]), int(n[c_i])),
                      'boot95': [round(float(np.percentile(b, 2.5)), 4), round(float(np.percentile(b, 97.5)), 4)],
                      'builds': int(len(set(bi[ci == c_i].tolist())))}
    pref = classes['small_irr']['rate']
    for c, d in classes.items():
        d['cost'] = round((pref / d['rate']) ** a, 4)
        lo, hi = d['boot95']
        d['cost_boot95'] = [round((pref / hi) ** a, 4), round((pref / lo) ** a, 4)] if lo > 0 else [None, None]  # 重采样全空＝区间不可估
        d['cost_wilson95'] = [round((pref / d['wilson95'][1]) ** a, 4), round((pref / d['wilson95'][0]) ** a, 4)]
        d['hand_before'] = HAND[c]
    table = {c: d['cost'] for c, d in classes.items()}; table.update(KEPT)

    # 留出拟合：新表对手填表（隐含比例＝基准比例÷代价，截到 0.002～0.998）
    def gof(tab):
        q = {c: float(np.clip(pref / tab[c], 0.002, 0.998)) for c in CATS}; ll = 0.0; act = Counter(); pred = Counter()
        for _, k, yy, c_i, _ in R_ho:
            c = CATS[c_i]; ll += np.log(q[c]) if yy else np.log(1 - q[c]); act[c] += yy; pred[c] += q[c]
        keys = [c for c in CATS if act[c] or pred[c] > 0.5]
        return {'logloss': round(float(-ll / len(R_ho)), 4), 'abs_err_total': round(float(sum(abs(pred[c] - act[c]) for c in keys)), 1), 'act_total': int(sum(act.values())),
                'by_class': {c: [int(act[c]), round(float(pred[c]), 1)] for c in keys}}
    hold_gof = {'new': gof(table), 'hand_before': gof(HAND)}
    tree_hash = hashlib.sha1(open(TREE, 'rb').read()).hexdigest()[:12]
    out = {
        'format': 'poe2-trees 代价表 1',
        'what': '每个点走过去付多少：从上版真人 BD 算各类「经过时被点的比例」，代价＝基准比例÷该类比例（取 a 次方），基准＝无关的小点＝1.0',
        'generated': time.strftime('%Y-%m-%d %H:%M:%S'),
        'params': {'a': a, 'threshold': threshold, 'seed': seed, 'boot': boot, 'core_split': split},
        'corpus': {'game_version': corpus_version, 'tree': os.path.relpath(TREE, os.path.join(HERE, '..')), 'tree_sha1_12': tree_hash,
                   'sources': ['corpus/maxroll/20261210', 'corpus/mobalytics/20261211', 'corpus/ninja/20261211'] + list(extra_ninja or []),
                   'rule': '成型的 BD（有升华、含升华点共 90 点以上）；每个升华里编号最小的一份当留出，不参与算' + ('；本表只取职业层 base=%s' % base_filter if base_filter is not None else ''),
                   'train_builds': len(train), 'holdout_builds': len(hold),
                   'train_by_base': dict(sorted(Counter(str(v['base']) for v in train).items(), key=lambda kv: -kv[1])),
                   'train_by_source': dict(Counter(v['src'] for v in train)), 'observations_train': int(len(R_tr)), 'observations_holdout': int(len(R_ho))},
        'rules': {'useful': '小点、属性点：全体训练 BD 里有 %g 以上点过它算「用得上」，否则算「无关」（不分职业）' % threshold,
                  'trial': '某份 BD 的起点与各目标之间跳数最短路上的点算「经过」；核心／基石／珠宝孔把点了的对半拆开，一半当目标重画路、一半当观察（%s）' % ('点了的取第 0、2、4…个当目标' if split == 'even' else '点了的取第 1、3、5…个当目标'),
                  'cost': '代价＝基准比例÷该类比例，再取 a=%g 次方；基准＝无关的小点' % a,
                  'kept': '基石、没词条的点：语料里一次都没被经过，算不出，沿用换表之前的值'},
        'classes': {c: dict(d, zh=CAT_ZH[c]) for c, d in classes.items()},
        'kept': {c: {'cost': v, 'zh': CAT_ZH[c], 'note': '样本为 0，沿用换表之前的值'} for c, v in KEPT.items()},
        # AI 判定覆盖层（1226 用户定）：人/AI 判定的本 BD 方向有用点，代价锚定层内 small_use 的倍数；
        # bd_design.js costTableOf 先查这里（点号直配或关键词规则，规则只作用于小点/属性点），查不到再走统计类别
        **({'ai_pick': ai_overlay} if ai_overlay else {}),
        'nodes_in_tree_055': {c: int((kc == c).sum()) for c in ('small', 'attr', 'notable', 'keystone', 'socket')},
        'holdout_fit': hold_gof,
        # 逐点的「被点比例」：设计稿给现版本的点分类时查这里；查不到的点（新版本的点）按「无关」算
        'pick_rate': {str(ids[k]): round(float(pick_rate[k]), 4) for k in np.where(pick_rate > 0)[0]},
    }
    return out


def main():
    ap = argparse.ArgumentParser(description='从上版语料生成代价表')
    ap.add_argument('--out', default=DEFAULT_OUT)
    ap.add_argument('--a', type=float, default=1.0, help='换算的陡度（1＝不另调）')
    ap.add_argument('--threshold', type=float, default=0.05, help='多少比例的 BD 点过它算「用得上」')
    ap.add_argument('--core-split', choices=['even', 'odd'], default='even', help='点了的核心怎么对半拆：even＝第 0、2、4…个当目标（现行）；odd＝第 1、3、5…个')
    ap.add_argument('--tree', default=None, help='树数据文件名（inputs/ 下的文件名，如 tree_ggg_1.0.json）')
    ap.add_argument('--corpus-version', default='0.5.5', help='语料版本标记（写进表的 corpus.game_version）')
    ap.add_argument('--extra-ninja', nargs='*', default=None, help='附加 ninja 批次目录（CORPUS 下相对路径，如 ninja/20261214/knight）')
    ap.add_argument('--base', type=int, default=None, help='职业层过滤（classStartIndex 序号，如 3＝决斗者层）：层内判「用得上」、层内算比例')
    ap.add_argument('--ai-overlay', default=None, help='AI 判定覆盖层 JSON 文件（写 cost/zh 的 nodes＋any/cost_x 的 rules，cost_x＝层内 small_use 代价的倍数），原样嵌进表的 ai_pick 键')
    o = ap.parse_args()
    overlay = None
    if o.ai_overlay:
        overlay = json.load(open(o.ai_overlay if os.path.isabs(o.ai_overlay) else os.path.join(HERE, 'user', o.ai_overlay), encoding='utf-8'))
    out = build(o.a, o.threshold, split=o.core_split, tree_path=o.tree, corpus_version=o.corpus_version, extra_ninja=o.extra_ninja, base_filter=o.base, ai_overlay=overlay)
    os.makedirs(os.path.dirname(os.path.abspath(o.out)), exist_ok=True)
    json.dump(out, open(o.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for c, d in out['classes'].items():
        iv = ('%.2f～%.2f' % tuple(d['cost_boot95'])) if d['cost_boot95'][0] is not None else '不可估'
        print('%-10s %-12s 被点 %-6d/%-6d 比例 %.3f  代价 %.3f（自助区间 %s）  换表前手填 %.1f' % (c, d['zh'], d['picked'], d['of'], d['rate'], d['cost'], iv, d['hand_before']))
    for c, d in out['kept'].items():
        print('%-10s %-12s 没数据，沿用 %.1f' % (c, d['zh'], d['cost']))
    print('留出 %d 份拟合（越小越准）：新表 对数损失 %.3f／点数误差 %.1f；手填表 %.3f／%.1f' % (out['corpus']['holdout_builds'], out['holdout_fit']['new']['logloss'], out['holdout_fit']['new']['abs_err_total'], out['holdout_fit']['hand_before']['logloss'], out['holdout_fit']['hand_before']['abs_err_total']))
    print('已写出：%s' % os.path.abspath(o.out))
    tick('完成')


if __name__ == '__main__':
    main()
