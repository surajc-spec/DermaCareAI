import os
import tempfile
import unittest
import numpy as np
import pandas as pd
from PIL import Image

from evaluate_model import load_test_dataframe, compute_binary_metrics, save_binary_plots


class TestEvaluationPipeline(unittest.TestCase):
    def test_metrics_and_plot_generation(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            img_dir = os.path.join(tmpdir, "imgs")
            os.makedirs(img_dir, exist_ok=True)
            rows = []
            for idx, dx in enumerate(["nv", "bkl", "mel", "bcc", "akiec", "df", "vasc", "mel"]):
                img_id = f"ISIC_TEST_{idx}"
                Image.new("RGB", (64, 64), (120, 70, 70)).save(os.path.join(img_dir, f"{img_id}.jpg"))
                rows.append({"image_id": img_id, "dx": dx})

            csv_path = os.path.join(tmpdir, "gt.csv")
            pd.DataFrame(rows).to_csv(csv_path, index=False)

            df = load_test_dataframe(csv_path, img_dir)
            self.assertEqual(len(df), 8)
            self.assertEqual(int((df["binary_label"] == 1).sum()), 4)  # mel, bcc, akiec, mel

            y_true = df["binary_label"].values
            y_prob = np.array([0.1, 0.2, 0.9, 0.85, 0.7, 0.15, 0.3, 0.8], dtype=np.float32)
            metrics = compute_binary_metrics(y_true, y_prob)
            self.assertEqual(metrics["accuracy"], 1.0)
            self.assertEqual(metrics["recall_sensitivity_malignant"], 1.0)
            self.assertEqual(metrics["specificity_benign"], 1.0)

            save_binary_plots(y_true, y_prob, tmpdir, prefix="test_run")
            self.assertTrue(os.path.exists(os.path.join(tmpdir, "test_run_confusion_matrix.png")))
            self.assertTrue(os.path.exists(os.path.join(tmpdir, "test_run_roc_curve.png")))
            self.assertTrue(os.path.exists(os.path.join(tmpdir, "test_run_calibration_curve.png")))


if __name__ == "__main__":
    unittest.main()
