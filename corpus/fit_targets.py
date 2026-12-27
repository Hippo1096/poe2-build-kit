# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""毕业 BD 目标形态拟合（输入＝ninja_table.py 的榜单行；特征＝生命/能量护盾/有效生命池，取 log10）。
规范（1212 定稿）：
  ① 先用全体样本拟合选型。候选＝协方差形态 {full,tied,diag} × 分量数 1..6；
     选型两步制＝BIC 取前三 → 其中五折交叉验证平均覆盖率最高者。
  ② 毕业样本＝对「偏离度」做最大拐点（口径真源＝技能 shannon-entropy-culling Step 5，镜像使用）：
     偏离度＝样本到最近形态的马氏距离（对数空间，正态下服从 χ²_p）；按偏离度升序排，
     累加占比曲线与理想直线 (i+1)/N 偏差最大处为拐点；拐点之前（含）保留为毕业样本。不设固定阈值。
  ③ 剔除只对全体做一次、不层层剔（重拟合后再拐点每轮还会剔掉四成多，无收敛点）；在毕业样本上
     重新选型并拟合，输出形态分量；并报毕业样本内的五折覆盖率（验收量，目标≈90%）。
  ④ 可选五维（1212 泰坦 232 份实测可行，覆盖率略低于三维）：加 --armor <armor_xxx.json> 时，
     改用角色详情样本，特征再加护甲、闪避值；默认输出名 fit5_<slug>.json，不覆盖三维结果。
     护盾/护甲/闪避为 0 是合法取值，只要求生命与有效池大于 0。
用法：python -X utf8 fit_targets.py <table_<slug>.json> [输出.json] [--armor <armor_xxx.json>]
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from scipy.stats import chi2
from sklearn.mixture import GaussianMixture

FEATURES = ['life', 'energyshield', 'ehp']
PRETTY = {'life': '生命', 'energyshield': '能量护盾', 'ehp': '有效生命池'}
FEATURES5 = ['life', 'energyShield', 'effectiveHealthPool', 'armour', 'evasionRating']
PRETTY5 = {'life': '生命', 'energyShield': '能量护盾', 'effectiveHealthPool': '有效生命池',
           'armour': '护甲', 'evasionRating': '闪避值'}
K_FOLDS = 5


def parse_ehp(s):
    m = re.match(r'([\d.]+)([kM]?)', s or '')
    return float(m.group(1)) * {'': 1, 'k': 1000, 'M': 1e6}[m.group(2)] if m else None


def load(path):
    t = json.loads(Path(path).read_text(encoding='utf-8'))
    rows = []
    for r in t['rows']:
        e = parse_ehp(r.get('ehp__str'))
        if e is None or e <= 0:
            continue  # 榜单没给有效生命池的行不进拟合
        try:
            rows.append([float(r['life']), float(r['energyshield']), e])
        except (KeyError, TypeError):
            continue
    return t['class'], np.array(rows)


def load_armor(path):
    """读角色详情样本（armor_sample.py 的产物），返回 (职业名, 五维矩阵)。"""
    d = json.loads(Path(path).read_text(encoding='utf-8'))
    rows = [r['def'] for r in d['rows']
            if r['def'] and all(r['def'].get(k) is not None for k in FEATURES5)
            and r['def']['life'] > 0 and r['def']['effectiveHealthPool'] > 0]
    return d['class'], np.array([[f[k] for k in FEATURES5] for f in rows], float)


def make(cov, n, X):
    return GaussianMixture(n_components=n, covariance_type=cov, random_state=42,
                           n_init=3, reg_covar=1e-4).fit(X)


def cov_matrices(gm):
    n, p, covs = gm.n_components, gm.means_.shape[1], gm.covariances_
    if gm.covariance_type == 'full':
        return covs
    if gm.covariance_type == 'tied':
        return np.repeat(covs[None], n, 0)
    return np.array([np.diag(c) for c in covs])


def dev_sq(gm, X):
    """每个样本到最近形态的马氏距离平方（＝偏离度）。"""
    covs = cov_matrices(gm)
    d = np.stack([np.einsum('ij,jk,ik->i', X - gm.means_[k], np.linalg.pinv(covs[k]), X - gm.means_[k])
                  for k in range(gm.n_components)], axis=1)
    return d.min(axis=1)


def cv_coverage(cov, n, X, folds, p):
    cut = chi2.ppf(0.90, p)
    return [float(np.mean(dev_sq(make(cov, n, X[np.concatenate([folds[j] for j in range(len(folds)) if j != i])]),
                                X[folds[i]]) <= cut)) for i in range(len(folds))]


def knee_keep(dev):
    """偏离度升序的最大拐点：累加占比曲线对理想直线绝对偏差最大处为拐点，前 k 个保留。
    返回 (k, 拐点处偏离度, 保留占比)。"""
    v = np.sort(dev)
    n = len(v)
    cum = np.cumsum(v) / v.sum()
    k = int(np.argmax(np.abs(cum - (np.arange(n) + 1) / n))) + 1
    return k, float(v[k - 1]), k / n


def components(gm, features=FEATURES, pretty=PRETTY):
    comps = []
    covs = cov_matrices(gm)
    for k in range(gm.n_components):
        c = {'weight': round(float(gm.weights_[k]), 3)}
        for j, key in enumerate(features):
            c[key] = int(round(10 ** gm.means_[k][j] - 1))
            c[key + '_rel_sd'] = round(float(np.exp(np.sqrt(covs[k][j][j])) - 1), 2)
        comps.append(c)
    comps.sort(key=lambda c: -c['weight'])
    return comps


def select(L, p):
    """两步选型（规范①）。返回 (选中, BIC 前三, 全部候选)。"""
    folds = np.array_split(np.random.default_rng(42).permutation(len(L)), K_FOLDS)
    cands = []
    for cov in ('full', 'tied', 'diag'):
        for n in range(1, 7):
            cv = cv_coverage(cov, n, L, folds, p)
            cands.append({'cov': cov, 'n': n, 'bic': float(make(cov, n, L).bic(L)),
                          'cv': float(np.mean(cv)), 'folds': [round(c, 2) for c in cv]})
    cands.sort(key=lambda c: c['bic'])
    top = cands[:3]
    return max(top, key=lambda c: c['cv']), top, cands


def main():
    src = Path(sys.argv[1])
    args = [a for a in sys.argv[1:]]
    armor = Path(args[args.index('--armor') + 1]) if '--armor' in args else None
    args = [a for i, a in enumerate(args) if a != '--armor' and not (i and args[i - 1] == '--armor')]
    if armor:  # 五维：样本来自角色详情
        cls, X = load_armor(armor)
        features, pretty = FEATURES5, PRETTY5
    else:
        cls, X = load(src)
        features, pretty = FEATURES, PRETTY
    L = np.log10(X + 1.0)
    p = L.shape[1]

    # ① 全体拟合选型
    best, top, cands = select(L, p)

    # ② 偏离度 → 最大拐点 → 毕业样本
    gm_all = make(best['cov'], best['n'], L)
    dev = dev_sq(gm_all, L)
    k, dev_cut, share = knee_keep(dev)
    keep = dev <= dev_cut

    # ③ 毕业样本上重新选型并拟合（1212 定为正式口径；剔除只做一次，不层层剔）
    Lg = L[keep]
    best_g, top_g, cands_g = select(Lg, p)
    gm = make(best_g['cov'], best_g['n'], Lg)
    folds_g = np.array_split(np.random.default_rng(42).permutation(len(Lg)), K_FOLDS)
    cv_g = cv_coverage(best_g['cov'], best_g['n'], Lg, folds_g, p)
    comps = components(gm, features, pretty)

    print(f'{cls}：全体 {len(L)} 行；全体选型 {best["cov"]}×{best["n"]}（五折覆盖率 {best["cv"]:.0%}）')
    print(f'{"协方差":8s} {"分量":>4s} {"BIC":>8s} {"五折平均覆盖率":>10s}  各折')
    for c in cands:
        mark = ' ←选中' if c is best else (' （BIC前三）' if c in top else '')
        print(f'{c["cov"]:8s} {c["n"]:4d} {c["bic"]:8.0f} {c["cv"]:10.0%}  {c["folds"]}{mark}')
    print(f'偏离度拐点：第 {k}/{len(L)} 行，拐点处马氏距离² {dev_cut:.2f}'
          f'（χ²_{{{p},0.90}}={chi2.ppf(0.90, p):.2f}，χ²_{{{p},0.975}}={chi2.ppf(0.975, p):.2f}）'
          f'→ 毕业样本 {int(keep.sum())} 行（{share:.0%}）')
    print(f'毕业样本重选型 {best_g["cov"]}×{best_g["n"]}；毕业内五折覆盖率 {np.mean(cv_g):.0%}（目标≈90%）')
    for c in comps:
        print('  形态 权重 %4.0f%%  ' % (c['weight'] * 100) + '  '.join(
            f'{pretty[k]} {c[k]}(±{int(c[k + "_rel_sd"] * 100)}%)' for k in features)
)

    out = {'class': cls, 'source': src.name, 'features': features, 'n_raw': int(len(L)),
           'armor_source': armor.name if armor else None,
           'selected': {c: best[c] for c in ('cov', 'n', 'bic', 'cv')},
           'graduation': {'method': '偏离度（到最近形态的马氏距离²）升序的最大拐点，拐点前保留',
                          'knee_rank': k, 'dev_cut': round(dev_cut, 3), 'kept': int(keep.sum()),
                          'kept_share': round(share, 3), 'chi2_090': round(float(chi2.ppf(0.90, p)), 3),
                          'chi2_0975': round(float(chi2.ppf(0.975, p)), 3)},
           'n_kept': int(keep.sum()), 'cv_coverage_kept': round(float(np.mean(cv_g)), 3),
           'cv_folds_kept': [round(c, 3) for c in cv_g],
           'selected_kept': {c: best_g[c] for c in ('cov', 'n', 'bic', 'cv')},
           'bic_top3': [{c: x[c] for c in ('cov', 'n', 'bic', 'cv')} for x in top],
           'all_candidates': [{c: x[c] for c in ('cov', 'n', 'bic', 'cv')} for x in cands],
           'components': comps}
    dst = (Path(args[1]) if len(args) > 1 else
           src.with_name(src.name.replace('table_', 'fit5_' if armor else 'fit_')))
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
    print('→', dst)


if __name__ == '__main__':
    main()
