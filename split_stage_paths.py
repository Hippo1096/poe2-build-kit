# AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-18
# 通用纯几何通路切分：成型 BD 设计稿 → 游戏内分步稿（一条纯通路一档、累计前缀、主树点序不动）
# 用法：python split_stage_paths.py --design <成型稿.json> --out <分步稿.json> --name <BD前缀> --from 1 --to 6 [--skills <技能配置.json>] [--asc <升华英文名>] [--asc-start <首档带升华的档位号>]
import argparse, json, subprocess, sys, io
from pathlib import Path

if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'poe2-translators'))
import adapters.client_tables, kernel  # noqa: E402

DEFAULT_TABLES = ROOT.parent / 'poe2-translators' / 'inputs' / 'client_1.0'


def load_adj():
    d = json.loads(subprocess.check_output(['python', str(ROOT / 'build.py'), '--dump', 'passive'], encoding='utf-8', cwd=ROOT))
    adj = {}
    for e in d['edges']:
        a, b = str(e[0]), str(e[1])
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    def view(i):
        n = d['nodes'][str(i)]
        v = n.get('v', {}).get('Duelist') or [n['n']]
        return v[0]
    return adj, view, d['nodes']


def decompose(hist, adj):
    """纯几何通路：新点的接入点 != 上一击序点 → 开新通路"""
    lit = {hist[0]}; last = hist[0]; paths = []; cur = None
    for idx, nid in enumerate(hist):
        nb = [x for x in adj.get(nid, []) if x in lit]
        parent = last if last in nb else (nb[0] if nb else last)
        if parent != last or cur is None:
            if cur: paths.append(cur)
            cur = {'from': parent, 'pts': [], 'start': idx + 1}
        cur['pts'].append(nid); last = nid; lit.add(nid)
    if cur: paths.append(cur)
    return paths


def pick_skills(cfg, stage_no):
    """数字键为起始档位配置（自动沿用到下一数字键前），'<档位号>_append' 为该档额外追加"""
    if not cfg:
        return []
    if isinstance(cfg, list):
        return cfg
    keys = [int(k) for k in cfg if str(k).isdigit() and int(k) <= stage_no]
    base_key = str(max(keys)) if keys else 'default'
    return list(cfg.get(base_key, [])) + list(cfg.get(f'{stage_no}_append', []))


def main():
    ap = argparse.ArgumentParser(description='按纯几何通路把成型 BD 切成游戏分步稿')
    ap.add_argument('--design', required=True, help='成型设计稿 JSON')
    ap.add_argument('--out', required=True, help='输出分步稿 JSON')
    ap.add_argument('--name', required=True, help='分步 BD 名前缀（如 决斗者-世界切割者-分步）')
    ap.add_argument('--from', dest='start', type=int, default=1, help='起始通路号（含）')
    ap.add_argument('--to', dest='end', type=int, required=True, help='结束通路号（含）')
    ap.add_argument('--skills', help='技能配置 JSON：列表（全档共用）或 {"档位号": [...], "default": [...], "档位号_append": [...]}')
    ap.add_argument('--asc', help='目标升华英文名（默认从主树末尾的升华点自动识别）')
    ap.add_argument('--asc-start', type=int, help='从该档起把成型稿的升华点追加到 history（不传则全不切升华）')
    ap.add_argument('--cut-at', type=int, nargs='*', default=[], help='在主树累计点数=该值处强制加档界（把所在纯通路一拆为二；用于把档界对齐玩家当前已点数）')
    ap.add_argument('--client-tables', default=str(DEFAULT_TABLES), help='客户端表导出目录（默认 poe2-translators/inputs/client_1.0）')
    args = ap.parse_args()

    src = json.loads(Path(args.design).read_text(encoding='utf-8'))
    hist = [str(x) for x in src['profiles'][0]['passives']['variants'][0]['history']]
    adj, view, nodes = load_adj()
    asc_pts = [x for x in hist if nodes.get(x, {}).get('asc')]
    asc_set = set(asc_pts)
    main_pts = [x for x in hist if x not in asc_set]
    asc_name = args.asc or (nodes[asc_pts[0]]['asc'] if asc_pts else None)
    if not asc_name:
        sys.exit('未能自动识别升华名，请用 --asc 指定（如 Master at Arms）')
    if not asc_pts and args.asc_start:
        sys.exit('成型稿主树 history 中没有升华点，无法切升华段')

    paths = decompose(main_pts, adj)
    # 强制切点（1226 用户定：把档界对齐玩家当前已点数）：把含该累计点数的通路一拆为二
    for c in sorted(args.cut_at, reverse=True):
        for i, p in enumerate(paths):
            lo, hi = p['start'], p['start'] + len(p['pts']) - 1
            if lo < c <= hi:
                a = {'from': p['from'], 'pts': p['pts'][:c - lo + 1], 'start': lo}
                b = {'from': main_pts[c - 1], 'pts': p['pts'][c - lo + 1:], 'start': c + 1}
                paths[i:i + 1] = [a, b]
                break
        else:
            sys.exit(f'切点 {c} 不在任何通路内（该处本来就没有档界可加）')
    if not (1 <= args.start <= args.end <= len(paths)):
        sys.exit(f'通路区间越界：共 {len(paths)} 条，收到 {args.start}~{args.end}')
    skills_cfg = json.loads(Path(args.skills).read_text(encoding='utf-8')) if args.skills else None

    profiles = []
    # 交付约定（1219 用户令）：本档若含 route.attrs.pick 中预留为敏捷的属性点，档名自动加 _敏 标识
    merged_picks = {**((src.get('route') or {}).get('attrs') or {}).get('pick', {}), **(src.get('attrs') or {}).get('pick', {})}
    dex_picks = {str(k) for k, v in merged_picks.items() if v == '敏捷'}
    for stage_no in range(args.start, args.end + 1):
        p = paths[stage_no - 1]
        cut = p['start'] + len(p['pts']) - 1
        stage_ids = set(main_pts[:cut])
        dex_tag = '_敏' if stage_ids & dex_picks else ''
        pr = {'name': f'{stage_no:02d}_{view(p["pts"][-1])}{dex_tag}',
              'passives': {'variants': [{'name': 'v1', 'history': [int(x) for x in main_pts[:cut]]}]},
              'skills': pick_skills(skills_cfg, stage_no), 'attrs': {'default': '力量'},
              'ascendancy': asc_name}
        if args.asc_start and stage_no >= args.asc_start:
            pr['passives']['variants'][0]['history'] += [int(x) for x in asc_pts]
        profiles.append(pr)

    # 程序化 ID 审计闸：差集非空禁写文件
    bi = kernel.read('client-tables', args.client_tables, table='baseitemtypes', columns=['Id'])
    valid = {r['Id'] for r in bi['rows'] if isinstance(r.get('Id'), str)}
    bad = [(pr['name'], sg['id']) for pr in profiles for sg in pr['skills'] if sg['id'] not in valid]
    bad += [(pr['name'], s['id']) for pr in profiles for sg in pr['skills'] for s in sg.get('support_skills', []) if s['id'] not in valid]
    if bad:
        sys.exit(f'ID 审计不过，禁止写出：{bad}')

    bd = {'name': args.name, 'class': src['class'], 'profiles': profiles}
    Path(args.out).write_text(json.dumps(bd, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(f'主树 {len(main_pts)} 点共 {len(paths)} 条纯通路；已切 {args.start}~{args.end} 档，ID 审计全过 ✓')
    for pr in profiles:
        print(f"  {pr['name']}：累计 {len(pr['passives']['variants'][0]['history'])} 点｜技能 {len(pr['skills'])} 组")


if __name__ == '__main__':
    main()
