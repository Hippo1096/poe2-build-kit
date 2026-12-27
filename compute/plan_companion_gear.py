# AI-Provenance: ZCode Hippo1096 [07B1F500] | kimi-for-coding | 2026-12-16
"""侍从配装的确定性计算。

宪法：只计算有出处的机制与价格，不补装备数值，不宣称实测覆盖率或全图最优。
结构：读取候选与快照 → 校验触发链/单件上限 → 计算独立收益与组合成本 → 写规划 JSON。
功能预设：供不同 BD 复用；收益公式与物品清单分离，修改数据不改算法。
修改边界：不写设计稿、网页 BD 或游戏 .build；缺数据时保留 null，不估算补全。
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def effective_life_gain(reserved: float) -> float:
    if not 0 <= reserved < 1:
        raise ValueError("生命保留比例必须在 [0, 1) 内")
    return 1 / (1 - reserved) - 1


def resistance_gain(resistance: float) -> float:
    if not 0 <= resistance < 1:
        raise ValueError("本公式只接受 0 <= 抗性 < 1；负抗与穿透须另算")
    return 1 / (1 - resistance) - 1


def increased_gain(aura: float, current_increased: float) -> float:
    if aura < 0 or current_increased < 0:
        raise ValueError("增伤数值不能为负")
    return aura / (1 + current_increased)


def bundle_cost(bundle: dict, items: dict, prices: dict) -> dict:
    totals = {"C": 0, "E": 0}
    unpriced = []
    for item_id in bundle["items"]:
        price_id = items[item_id].get("price_id")
        if not price_id:
            unpriced.append(item_id)
            continue
        quote = prices[price_id]
        totals[quote["currency"]] += quote["median"]
    return {
        "median": {k: v for k, v in totals.items() if v},
        "unpriced": unpriced,
        "complete_loop": bool(bundle["complete_loop"]),
        "note": bundle["note"],
    }


def calculate(spec: dict) -> dict:
    items = {x["id"]: x for x in spec["items"]}
    if len(items) != len(spec["items"]):
        raise ValueError("物品 id 重复")
    for item_id, item in items.items():
        if item.get("max") is not None and item["max"] < 1:
            raise ValueError(f"{item_id} 的单件上限无效")
    prices = spec["price_snapshot"]["median"]
    for bundle_id, bundle in spec["bundles"].items():
        unknown = set(bundle["items"]) - set(items)
        if unknown:
            raise ValueError(f"{bundle_id} 引用未知物品：{sorted(unknown)}")
        for item_id in bundle["items"]:
            limit = items[item_id].get("max")
            if limit is not None and bundle["items"].count(item_id) > limit:
                raise ValueError(f"{bundle_id} 中 {item_id} 超过单件上限 {limit}")

    sc = spec["scenarios"]
    reserved = sc["blood_price_life_reserved"]
    from_more, to_more = sc["galvanising_blades"]["from"], sc["galvanising_blades"]["to"]
    bundles = {k: bundle_cost(v, items, prices) for k, v in spec["bundles"].items()}
    return {
        "name": spec["name"],
        "updated": spec["updated"],
        "price_snapshot": spec["price_snapshot"],
        "metrics": {
            "coming_calamity": {
                "assumption": "将侍从附近敌人的元素抗性视为 0，且不考虑其他穿透/减抗",
                "by_resistance": [
                    {"resistance": r, "damage_gain": resistance_gain(r)}
                    for r in sc["enemy_elemental_resistance"]
                ],
            },
            "blood_price": {
                "life_reserved": reserved,
                "effective_life_after": 1 - reserved,
                "effective_damage_gain": effective_life_gain(reserved),
            },
            "leer_cast": {
                "aura_increased": sc["leer_cast_increased"],
                "marginal_by_current_increased": [
                    {"current_increased": x, "marginal_gain": increased_gain(sc["leer_cast_increased"], x)}
                    for x in sc["player_increased_damage"]
                ],
            },
            "galvanising_blades_upgrade": {
                "from_more": from_more,
                "to_more": to_more,
                "relative_gain": (1 + to_more) / (1 + from_more) - 1,
            },
        },
        "bundles": bundles,
        "decision": {
            "opening": ["earthrend_transition"],
            "mapping_first_independent": "elemental_first",
            "mapping_synergy": "frenzy_share",
            "defer": ["elysium", "blood_price", "leer_cast"],
            "excluded": ["斯瓦林：仅持盾格挡流考虑，不纳入双手剑方案"],
            "reason": "纯充能挥砍先拿独立元素收益；狂怒球必须成组计算。极乐世界破甲与血债通用减命不优先于核心两件。",
        },
        "limits": [
            "传奇精确数值、侍从AI与覆盖率未进入本地1.0规范数据库，不计算面板DPS",
            "价格为2026-12-15快照；血债地板与中位差距大，只建议低价好词缀时考虑",
            "翠绿獠牙只带一把；其单件不视为完整狂怒球共享方案",
        ],
    }


def load_spec(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    return data["equipment"] if "equipment" in data else data


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="v2 BD设计稿或独立装备输入")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    result = calculate(load_spec(args.input))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result["metrics"], ensure_ascii=False, indent=2))
    print("组合中位成本：", json.dumps({k: v["median"] for k, v in result["bundles"].items()}, ensure_ascii=False))


if __name__ == "__main__":
    main()
