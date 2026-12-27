# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-12
"""宪法：不得改动用户数据，不得吞掉测试失败或用其他脚本冒充本套测试。
结构：采集快照 → 逐套执行 → 比对用户文件与源码行尾 → 汇总退出码。
功能预设：串行、逐套限时、每套立即报告。修改边界：这里只编排，不重采基线。
一条命令跑全量现行有效的测试（实测约 24 分钟／1432 秒，1225 两轮复测一致；仅用户明确要求时使用，平时改跑受影响套件的定向子集）。用法：python tests/run_all.py
2026-12-13 起五处 0.5 旧基线已按 1.0 重采并收进来（一致性检查＝两页基线比对＋存档模块＋转换器对账＋审计自证；接续规划含真实样本段）。
重采口径：1.0 没有旧工具可对照，基线取现行页面自身的输出，作用是防以后改坏（用户 2026-12-13 定）；重采用 node tests/capture_baseline.js。
模块审计由 build.py 建页时顺带跑，不在这里重复。每套有超时；任何一套不过，最后退出码为 1。"""
import subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REAL = [   # 要起真浏览器的：名字、脚本、超时秒
    ("真浏览器：页面打开与芯片点击", "boot_real.js", 300),
    ("真浏览器：文件夹授权", "dir_auth_real.js", 300),
    ("真浏览器：手动标已点后刷新BD（1214）", "refresh_real.js", 300),
]
PLAIN = [  # 不用浏览器的：名字、脚本、参数
    ("网页与游戏天赋双向转换及拒写", "test_bd_exchange.js", []),
    ("单文件多阶段、独立升华及只读洗点", "test_profile_switch.js", []),
    ("算法样例", "test_algorithms.js", []), ("已点通路样例", "test_tree_grow.js", []), ("多选一", "test_choices.js", []),
    ("旧版 BD 不恢复", "test_stale_bd.js", []), ("BD 档位通路", "test_bd_path.js", []), ("BD 编号徽章", "test_bd_badge.js", []),
    ("手动已点的升华通路", "test_asc_picked_path.js", []),
    ("不连线的点", "test_iso_nodes.js", []), ("BD 设计稿导出", "test_bd_design.js", []),
    ("按代价选路（含决斗者真实样本）", "test_route_by_cost.js", []),
    ("选路默认整数规划、贪心可选、求不出退回（1214）", "test_route_ilp.js", []),
    ("分阶段续点 keepFrom：保留上一档目标、侧枝不丢、写错报错（1215）", "test_keep_from.js", []),
    ("实树续点、数字并列、共享支路、失败禁写", "test_stage_route.js", []),
    ("续点模块契约、缺失隔离与拒写", "test_stage_module.js", []),
    ("设计稿引用生成的代价表：表的来历、每类一行、写错报错（1214）", "test_cost_table.js", []),
    ("求解内核 CP-SAT：不比贪心差、没证明如实写、一题多解（1214）", "test_cpsat.js", []),
    ("点集定了之后的先后按权重就近·原评分对照（1214 晚）", "test_route_order.js", []),
    ("排序价值按类别查表：同类谁近谁先、贪心与升华段同规则（1214 晚）", "test_value_by_class.js", []),
    ("按职业切换的节点", "test_class_switch.js", []),
    ("属性小点建议（121303）", "test_attrs.js", []),
    ("编号固定：已点后不跳号（1213 用户令）", "test_stable_number.js", []),
    ("升华节点装进主树（121302，先红后绿）", "test_ascendancy.js", []),
    ("升华效果文字与按升华职业切换（121306，先红后绿）", "test_asc_text.js", []),
    ("刷新当前 BD 按钮（1213 用户令保留）", "test_refresh_bd.js", []),
    ("升华点预算 8 点、每节点 1 点（1213）", "test_asc_budget.js", []),
    ("接续规划（含真实样本段）", "test_transition.js", ["out/BD天赋树.html", "tests/baseline"]),
    ("存档回归（异界页）", "run_archive.js", ["out/异界天赋树.html", "atlas", "tests/fixtures/路线样本-前8点.json"]),
    ("一致性检查：两页基线比对＋存档模块＋转换器对账＋审计自证", "check.py", []),
    ("升华放在主树中间：不压主树点", "tests/asc_placement_check.py", [str(ROOT)]),
    ("导出 .build：125 点全换成表编号（1214）", "tests/test_build_export.py", []),
    ("异界页「连接文件夹」按钮按需显示（1214）", "test_atlas_connect.js", []),
    ("页面文字：词条分行照常换行、中文未译的节点显示英文名（1214）", "test_display_text.js", []),
]
bad, t0 = [], time.time()


def user_data():
    """用户数据目录（picked/、user/）每个文件的名字、大小、修改时间。测试不许动它们：
    1213 实证——某套测试 route --write 没带 --out，把用户带升华的 BD 覆盖成了只有主树的版本，还多写了一个样例文件"""
    snap = {}
    for d in ('picked', 'user'):
        base = ROOT / d
        if base.is_dir():
            for f in sorted(base.rglob('*')):
                if f.is_file():
                    st = f.stat()
                    snap[str(f.relative_to(ROOT))] = (st.st_size, st.st_mtime_ns)
    return snap


before = user_data()
jobs = [(n, ["node", "tests/" + s], t) for n, s, t in REAL] + [(n, ["node", "tests/" + s] + a, 300) for n, s, a in PLAIN if s.endswith('.js')] \
    + [(n, [sys.executable, "-X", "utf8", s, *a], 600) for n, s, a in PLAIN if s.endswith('.py')]   # 逐套按声明运行脚本及其参数
for name, cmd, limit in jobs:
    try:
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=limit)
        ok = r.returncode == 0
        log = (r.stderr + '\n' + r.stdout).strip().splitlines()
        tail = next((s for s in log if s.startswith(('不过', '失败', 'Error', 'AssertionError'))), (log or [''])[ -1])[:240]
    except subprocess.TimeoutExpired:
        ok, tail = False, f"超过 {limit} 秒没跑完"
    print(("通过  " if ok else "不过  ") + name + ("" if ok else "｜" + tail), flush=True)
    if not ok: bad.append(name)
# 闸：测试跑完，用户数据必须原样
after = user_data()
touched = sorted(set(before) | set(after))
changed = [k for k in touched if before.get(k) != after.get(k)]
print(("通过  " if not changed else "不过  ") + "测试没有动用户数据（picked/、user/）" + ("" if not changed else "｜变了：" + "、".join(changed[:8])))
if changed: bad.append("测试动了用户数据")
# 闸：源码一律 LF 行尾（2026-12-13 用户同意统一；此前 5 个文件被编辑工具改成了 CRLF，与其余混用）
SRC = [ROOT / f for f in ('bd_design.js', 'bd_profile.py', 'build.py', 'check.py', 'README.md', 'open-picked.vbs', 'register_protocol.py')]
for d in ('modules', 'algorithms', 'kernels', 'page', 'tests'):
    SRC += [f for f in (ROOT / d).iterdir() if f.is_file() and f.suffix in ('.js', '.py', '.html')]
crlf = sorted(str(f.relative_to(ROOT)) for f in SRC if f.is_file() and bytes([13, 10]) in f.read_bytes())   # 13、10＝回车＋换行；写成字节免得被转义规则改掉
print(("通过  " if not crlf else "不过  ") + "源码行尾一律 LF" + ("" if not crlf else "｜CRLF：" + "、".join(crlf[:8])))
if crlf: bad.append("源码出现 CRLF 行尾")
print(f"合计 {len(jobs)} 套，不过 {len(bad)} 套，用时 {time.time() - t0:.0f} 秒")
sys.exit(1 if bad else 0)
