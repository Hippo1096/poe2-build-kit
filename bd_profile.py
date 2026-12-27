# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-13
"""给一份 BD 画像，再按画像筛某个职业的升华点——选升华点法的权重从这里来（用户 2026-12-13 定的方法：
先看自己的 BD 打什么伤害、靠什么承伤、吃什么加成，再选相关的升华点）。

做法：
  ①画像＝把已点的每个主树点的词条摊开成一条条，按「类别 → 关键词」归类计数。
    权重＝带这类词条的条数，全部来自自己点出来的点（不手填）。按职业切换的节点按这份 BD 的职业看。
  ②筛升华点＝升华里每条词条同样归类：
      相关＝词条落在画像有的类别上（分数＝画像权重之和）；
      混合＝一个点里既有对口的词条、又有要求画像里没有的东西；
      不相关＝要求画像里没有的东西（投掷武器、荣耀、旗帜、伙伴、别的技能…）；
      判不了＝没有词条的门槛点（选了之后还要再选一项），词条规则判不了，要靠攻略或人来定。
用法：python -X utf8 bd_profile.py <BD 文件> [升华英文名 …]     不写升华名就把这个职业的全部升华都筛一遍
输出到屏幕；排序只是参考，门槛点的先后要另外定（bd_design.js route 的 ascendancy.goals）。"""
import collections
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
store = json.loads((ROOT.parent / 'poe2-translators' / 'store' / 'tree' / 'passive.json').read_text(encoding='utf-8'))
N = store['nodes']


def clean(s):
    s = re.sub(r'\[[A-Za-z]+\|([^\]]*)\]', r'\1', s)      # [Tag|中文] → 中文
    s = re.sub(r'\[[A-Za-z]+\]', '', s)                     # 没中文的标记删掉
    return s.replace('\\n', ' ').replace('\n', ' ').strip()


def lines(k, cls):
    """这份 BD 的职业看到的词条：按职业切换的节点有它这一行的版本就用它，否则用默认一行"""
    v = N[k]
    o = (v.get('variants') or {}).get(cls)
    src = (o.get('statsZh') or o.get('stats')) if o else None
    return [clean(s) for s in (src or v.get('statsZh') or v.get('stats') or []) if clean(s)]


DAMAGE = {
    '攻击伤害': ['攻击伤害'], '近战': ['近战'], '双手武器': ['双手'], '剑': ['剑'], '攻击速度': ['攻击速度', '攻击的速度'],
    '暴击': ['暴击'], '物理伤害': ['物理伤害'], '打击': ['打击'], '流血': ['流血', '失血'], '持续伤害': ['持续伤害'],
    '元素': ['火焰伤害', '冰霜伤害', '闪电伤害', '点燃', '冻结', '感电'],
}
DEF = {
    '护甲': ['护甲'], '闪避': ['闪避'], '力量': ['力量'], '生命': ['生命上限', '最大生命', '生命恢复', '生命再生'],
    '格挡': ['格挡'], '减伤': ['伤害减免', '受到的伤害', '防卫'], '药剂': ['药剂'], '属性需求': ['属性需求'],
}
ABSENT = {
    '投掷武器': ['投掷武器'], '投射物': ['投射物'], '双持': ['双持'], '战吼': ['战吼'], '荣耀': ['荣耀'], '旗帜': ['旗帜'],
    '伙伴': ['伙伴', '侍从'], '法术': ['法术'], '精魂': ['精魂'], '中毒': ['中毒'], '穿刺': ['穿刺'], '元素异常': ['易燃', '触电', '恶性'],
    '特定技能': ['熔火喷发', '红刃锻造', '锻造幻影', '风暴', '布琳洛特', '风暴之海', '战团', '沙盘', '绝杀打击', '神龛'],
}


def tags(text):
    hit = [c for c, kws in list(DAMAGE.items()) + list(DEF.items()) if any(k in text for k in kws)]
    need = [c for c, kws in ABSENT.items() if any(k in text for k in kws)]
    return hit, need


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__.split('用法：')[1])
    bd = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
    p0 = bd['profiles'][0]
    hist = [str(x) for x in p0['passives']['variants'][0]['history']]
    cls = p0.get('class') or bd.get('class') or 'Duelist'
    main_ids = [k for k in hist if not N[k].get('ascendancyId')]
    cnt = collections.Counter(); pts = collections.defaultdict(set); cores = collections.defaultdict(list)
    for k in main_ids:
        for t in lines(k, cls):
            hit, _ = tags(t)
            for c in hit:
                cnt[c] += 1; pts[c].add(k)
                if N[k].get('isNotable'):
                    cores[c].append(N[k].get('nameZh') or N[k].get('name'))
    out = [f'画像（职业 {cls}）：主树 {len(main_ids)} 点、核心 {sum(1 for k in main_ids if N[k].get("isNotable"))} 个，摊开 {sum(len(lines(k, cls)) for k in main_ids)} 条词条', '']
    out.append('【打什么伤害、吃什么加成】（权重＝带这类词条的条数，全部来自自己点出来的点）')
    for c, n in cnt.most_common():
        if c in DAMAGE:
            out.append(f'  {n:>3} 条／{len(pts[c]):>3} 点  {c}   核心点：{"、".join(sorted(set(cores[c])))[:100]}')
    out.append('【靠什么承伤、靠什么属性】')
    for c, n in cnt.most_common():
        if c in DEF:
            out.append(f'  {n:>3} 条／{len(pts[c]):>3} 点  {c}   核心点：{"、".join(sorted(set(cores[c])))[:100]}')
    names = sys.argv[2:] or [c['name'] for c in store['classes'] if c['name'] == cls for c in c['ascendancies']]
    for want in names:
        ids = [k for k, v in N.items() if v.get('ascendancyName') == want]
        if not ids:
            out.append(f'\n找不到升华「{want}」'); continue
        out.append(f'\n===== {want}（{N[ids[0]]["ascendancyNameZh"]}）按画像筛 =====')
        rows = []
        for k in ids:
            v = N[k]
            if v.get('isAscendancyStart'):
                continue
            name = v.get('nameZh') or v.get('name'); kind = '核心' if v.get('isNotable') else '小点'
            ls = lines(k, cls)
            if not ls:
                rows.append((None, f'  判不了        {kind} {name}（没有词条，选了还要再选一项）')); continue
            score = 0; rel = []; bad = []
            for t in ls:
                hit, need = tags(t)
                if hit:
                    score += sum(cnt[c] for c in hit); rel.append(f'{t[:26]}（{"、".join(hit)}）')
                if need:
                    bad.append(f'{t[:22]}［要 {"、".join(need)}］')
            if rel and bad:
                rows.append((score, f'  混合 {score:>4}    {kind} {name}｜对口：{"；".join(rel)}｜不对口：{"；".join(bad)}'))
            elif bad:
                rows.append((-1, f'  不相关            {kind} {name}｜{"；".join(bad)[:90]}'))
            elif rel:
                rows.append((score, f'  相关 {score:>4}    {kind} {name}｜{"；".join(rel)}'))
            else:
                rows.append((0, f'  中性              {kind} {name}｜{"；".join(t[:36] for t in ls)}'))
        for _, line in sorted(rows, key=lambda r: -(r[0] if r[0] is not None else -2)):
            out.append(line)
    sys.stdout.reconfigure(encoding='utf-8')
    print('\n'.join(out))


if __name__ == '__main__':
    main()
