import unittest
from app import RISK_CONFIG, determine_risk_tier
from fusion_model import encode_medications_multihot


class TestAiServiceConfigAndFusion(unittest.TestCase):
    def test_risk_config_label(self):
        self.assertEqual(RISK_CONFIG["label"], "Triage heuristics, not clinically validated.")

    def test_risk_tiers_from_central_config(self):
        label, _, risk, _ = determine_risk_tier(0.20)
        self.assertEqual((label, risk), ("Benign", "Low"))

        label, _, risk, _ = determine_risk_tier(0.50)
        self.assertEqual((label, risk), ("Inconclusive", "Medium"))

        label, _, risk, _ = determine_risk_tier(0.75)
        self.assertEqual((label, risk), ("Malignant", "High"))

        label, _, risk, _ = determine_risk_tier(0.90)
        self.assertEqual((label, risk), ("Malignant", "Urgent"))

    def test_multihot_drug_encoding(self):
        vec = encode_medications_multihot(["Warfarin 5mg", "Aspirin"])
        self.assertEqual(int(vec.sum()), 2)


if __name__ == "__main__":
    unittest.main()
