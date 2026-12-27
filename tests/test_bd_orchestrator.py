# AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16
"""编排专项：v2 设计稿经并行校验/装备计算后，双端导出与现用结果一致。"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DESIGN = ROOT / "user/设计稿-决斗者-充能挥砍-骑士.json"
GAME = Path("C:/Users/Administrator/Documents/My Games/Path of Exile 2/BuildPlanner")


class BdOrchestratorTest(unittest.TestCase):
    def test_v2_design_roundtrip(self):
        with tempfile.TemporaryDirectory(prefix="bd-orchestrator-") as tmp:
            out = Path(tmp)
            run = subprocess.run(
                [sys.executable, "-X", "utf8", str(ROOT / "compute/plan_bd.py"), str(DESIGN), "--out", str(out)],
                cwd=ROOT, encoding="utf-8", capture_output=True, timeout=180,
            )
            self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
            manifest = json.loads((out / "orchestration.json").read_text(encoding="utf-8"))
            self.assertTrue(Path(manifest["equipment_plan"]).is_file())
            for name in ("开荒", "侍从解锁", "进图过渡"):
                filename = f"决斗者-充能挥砍-骑士-{name}.build"
                actual = json.loads((out / "game" / filename).read_text(encoding="utf-8"))
                current = json.loads((GAME / filename).read_text(encoding="utf-8"))
                self.assertEqual(actual["passives"], current["passives"])
                self.assertEqual(actual["ascendancy"], current["ascendancy"])
                self.assertEqual(actual["skills"], current["skills"])
            gear = json.loads((out / "companion-gear/plan.json").read_text(encoding="utf-8"))
            current_gear = json.loads((ROOT / "computed/companion-gear/plan.json").read_text(encoding="utf-8"))
            self.assertEqual(gear, current_gear)

    def test_model_rejects_unknown_equipment_reference(self):
        design = json.loads(DESIGN.read_text(encoding="utf-8"))
        design["equipment"]["bundles"]["broken"] = {"items": ["not-an-item"]}
        with tempfile.TemporaryDirectory(prefix="bd-model-") as tmp:
            bad = Path(tmp) / "bad.json"
            bad.write_text(json.dumps(design, ensure_ascii=False), encoding="utf-8")
            run = subprocess.run(["node", "bd_design.js", "check", str(bad)], cwd=ROOT, encoding="utf-8", capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn("not-an-item", run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
