# AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16
"""侍从配装专项：公式、依赖链、单件上限和成本快照边界。"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "compute"))
import plan_companion_gear as plan  # noqa: E402


class CompanionGearPlanTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = plan.load_spec(ROOT / "user/设计稿-决斗者-充能挥砍-骑士.json")
        cls.result = plan.calculate(cls.spec)

    def test_formulas(self):
        self.assertAlmostEqual(plan.effective_life_gain(0.1), 1 / 9)
        self.assertAlmostEqual(plan.resistance_gain(0.5), 1.0)
        self.assertAlmostEqual(plan.increased_gain(0.5, 2), 1 / 6)
        support = self.result["metrics"]["galvanising_blades_upgrade"]
        self.assertAlmostEqual(support["relative_gain"], 1.2 / 1.15 - 1)

    def test_frenzy_chain_and_single_greentusk(self):
        bundles = self.result["bundles"]
        self.assertTrue(bundles["frenzy_share"]["complete_loop"])
        self.assertFalse(bundles["greentusk_only"]["complete_loop"])
        self.assertEqual(bundles["frenzy_share"]["median"], {"C": 5, "E": 2})

    def test_cost_and_recommendation(self):
        bundles = self.result["bundles"]
        self.assertEqual(bundles["guide_five"]["median"], {"C": 95, "E": 3})
        self.assertEqual(self.result["decision"]["mapping_first_independent"], "elemental_first")
        self.assertEqual(bundles["elemental_first"]["median"], {"C": 4})

    def test_rejects_dual_greentusk(self):
        bad = json.loads(json.dumps(self.spec))
        bad["bundles"]["dual"] = {"items": ["greentusk", "greentusk"], "complete_loop": False, "note": "bad"}
        with self.assertRaises(ValueError):
            plan.calculate(bad)


if __name__ == "__main__":
    unittest.main()
