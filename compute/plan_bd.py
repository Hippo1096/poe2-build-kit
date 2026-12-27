# AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16
"""BD 轻量编排：模型校验与装备计算并行，导出与回读依次执行。

宪法：编排只调度既有模块，不复制选路或装备算法；任何一步失败即停止，不交付半套结果。
结构：check 与 equipment 并行 → export 网页 → build 游戏 → 写 orchestration.json。
功能预设：供命令行或后续任务调用；输出目录必须显式指定，默认不触碰现用文件。
修改边界：新增计算模块时只注册独立任务，不把导出逻辑塞回本脚本。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "compute"))
import plan_companion_gear as gear  # noqa: E402


def run(command: list[str], label: str) -> str:
    result = subprocess.run(command, cwd=ROOT, encoding="utf-8", capture_output=True, timeout=120)
    if result.returncode != 0:
        raise RuntimeError(f"{label} 失败：\n{result.stdout}\n{result.stderr}")
    return result.stdout


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("design", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    design = args.design.resolve()
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    gear_out = out / "companion-gear" / "plan.json"
    web_out = out / "web.json"
    game_dir = out / "game"

    def check_model():
        return run(["node", "bd_design.js", "check", str(design)], "模型与天赋校验")

    def calculate_gear():
        result = gear.calculate(gear.load_spec(design))
        gear_out.parent.mkdir(parents=True, exist_ok=True)
        gear_out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return result

    with ThreadPoolExecutor(max_workers=2) as pool:
        checked = pool.submit(check_model)
        equipped = pool.submit(calculate_gear)
        checked.result()
        equipped.result()

    run(["node", "bd_design.js", "export", str(design), "--out", str(web_out)], "网页导出")
    run(["node", "bd_design.js", "build", str(web_out), "--out", str(game_dir)], "游戏导出")
    manifest = {
        "design": str(design),
        "web": str(web_out),
        "game_dir": str(game_dir),
        "equipment_plan": str(gear_out),
        "parallel_tasks": ["bd-model + passive check", "companion gear"],
        "sequential_tasks": ["web export", "game export + readback"],
    }
    (out / "orchestration.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
