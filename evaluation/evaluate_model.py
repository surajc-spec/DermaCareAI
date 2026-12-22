"""
Reproducible Model Evaluation Script for DermaCare AI.

Supports:
  1. Frozen Binary Classifier (.h5, MobileNetV2/VGG19/CustomCNN, 224x224, /255.0)
  2. 7-Class Subtype Classifier (.pt, ConvNeXt-Small, 300x300, ImageNet norm + optional 4x TTA)

Evaluates on an external held-out test split (e.g., ISIC2018 Task 3 Test Set)
to avoid data leakage, and saves all metrics and plots into /evaluation.
"""
import os
import json
import argparse
import numpy as np
import pandas as pd
from PIL import Image
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    roc_curve,
    auc,
    confusion_matrix,
    ConfusionMatrixDisplay,
    classification_report,
)
from sklearn.calibration import calibration_curve
from sklearn.preprocessing import label_binarize

CLASSES_7 = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]
MALIGNANT_CODES = {"akiec", "bcc", "mel"}
EVAL_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_BINARY_MODEL = os.path.abspath(os.path.join(EVAL_DIR, "..", "ai-service", "models", "skin_models_mobilenetv2.h5"))
DEFAULT_MULTICLASS_MODEL = os.path.abspath(os.path.join(EVAL_DIR, "..", "ai-service", "models", "skin_models_convnext_small_ham10000.pt"))


def build_image_lookup(img_dir: str) -> dict:
    lookup = {}
    for root, _, files in os.walk(img_dir):
        for fname in files:
            if fname.lower().endswith((".jpg", ".jpeg", ".png")):
                lookup[os.path.splitext(fname)[0]] = os.path.join(root, fname)
    return lookup


def load_test_dataframe(test_csv: str, test_img_dir: str) -> pd.DataFrame:
    df = pd.read_csv(test_csv)
    lookup = build_image_lookup(test_img_dir)
    df["path"] = df["image_id"].map(lookup)
    df = df.dropna(subset=["path"]).copy()
    df["dx_clean"] = df["dx"].astype(str).str.lower().str.strip()
    df = df[df["dx_clean"].isin(CLASSES_7)].reset_index(drop=True)
    df["binary_label"] = df["dx_clean"].isin(MALIGNANT_CODES).astype(int)
    df["multiclass_label"] = df["dx_clean"].map({c: i for i, c in enumerate(CLASSES_7)})
    return df


def compute_binary_metrics(y_true: np.ndarray, y_prob: np.ndarray, threshold: float = 0.5) -> dict:
    y_pred = (y_prob >= threshold).astype(int)
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()
    specificity = float(tn / (tn + fp)) if (tn + fp) > 0 else 0.0
    sensitivity = float(tp / (tp + fn)) if (tp + fn) > 0 else 0.0
    try:
        roc_auc = float(roc_auc_score(y_true, y_prob))
    except ValueError:
        roc_auc = None

    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision_malignant": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall_sensitivity_malignant": round(sensitivity, 4),
        "specificity_benign": round(specificity, 4),
        "f1_malignant": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "support": {"benign": int((y_true == 0).sum()), "malignant": int((y_true == 1).sum()), "total": int(len(y_true))},
        "threshold": threshold,
    }


def save_binary_plots(y_true: np.ndarray, y_prob: np.ndarray, out_dir: str, prefix: str = "binary", threshold: float = 0.5):
    y_pred = (y_prob >= threshold).astype(int)

    # 1. Confusion Matrix
    fig, ax = plt.subplots(figsize=(6, 5))
    ConfusionMatrixDisplay.from_predictions(
        y_true, y_pred, display_labels=["Benign (0)", "Malignant (1)"], cmap="Blues", ax=ax
    )
    plt.title(f"Confusion Matrix ({prefix})")
    plt.tight_layout()
    plt.savefig(os.path.join(out_dir, f"{prefix}_confusion_matrix.png"), dpi=200)
    plt.close()

    # 2. ROC Curve
    if len(np.unique(y_true)) == 2:
        fpr, tpr, _ = roc_curve(y_true, y_prob)
        roc_auc = auc(fpr, tpr)
        plt.figure(figsize=(6, 5))
        plt.plot(fpr, tpr, label=f"ROC-AUC = {roc_auc:.4f}")
        plt.plot([0, 1], [0, 1], "k--")
        plt.xlabel("False Positive Rate (1 - Specificity)")
        plt.ylabel("True Positive Rate (Sensitivity)")
        plt.title(f"ROC Curve ({prefix})")
        plt.legend(loc="lower right")
        plt.tight_layout()
        plt.savefig(os.path.join(out_dir, f"{prefix}_roc_curve.png"), dpi=200)
        plt.close()

    # 3. Calibration / Reliability Curve
    prob_true, prob_pred = calibration_curve(y_true, y_prob, n_bins=min(10, max(2, len(y_true) // 5)))
    plt.figure(figsize=(6, 5))
    plt.plot(prob_pred, prob_true, marker="o", label=prefix)
    plt.plot([0, 1], [0, 1], "k--", label="Perfectly Calibrated")
    plt.xlabel("Mean Predicted Probability")
    plt.ylabel("Fraction of Positives")
    plt.title(f"Calibration Curve ({prefix})")
    plt.legend()
    plt.tight_layout()
    plt.savefig(os.path.join(out_dir, f"{prefix}_calibration_curve.png"), dpi=200)
    plt.close()


def evaluate_binary(model_path: str, df: pd.DataFrame, out_dir: str, batch_size: int = 32):
    import tensorflow as tf

    print(f"Loading frozen binary classifier: {model_path}")
    model = tf.keras.models.load_model(model_path, compile=False)

    probs = []
    paths = df["path"].tolist()
    for start in range(0, len(paths), batch_size):
        batch_paths = paths[start : start + batch_size]
        batch_arr = []
        for p in batch_paths:
            img = Image.open(p).convert("RGB").resize((224, 224))
            batch_arr.append(np.array(img, dtype=np.float32) / 255.0)
        batch_tensor = np.stack(batch_arr, axis=0)
        preds = model.predict(batch_tensor, verbose=0).ravel()
        probs.extend(preds.tolist())

    y_true = df["binary_label"].values
    y_prob = np.array(probs, dtype=np.float32)
    metrics = compute_binary_metrics(y_true, y_prob)
    metrics["model_path"] = os.path.basename(model_path)
    metrics["preprocessing"] = "RGB 224x224, rescaled by 1/255.0"

    save_binary_plots(y_true, y_prob, out_dir, prefix="binary")
    out_json = os.path.join(out_dir, "binary_metrics.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("Binary Evaluation Results:", json.dumps(metrics, indent=2))
    return metrics


def evaluate_multiclass(model_path: str, df: pd.DataFrame, out_dir: str, batch_size: int = 32, use_tta: bool = True):
    import torch
    import torch.nn as nn
    from torchvision import transforms, models

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(model_path, map_location=device, weights_only=False)
    classes = ckpt.get("classes", CLASSES_7)
    img_size = int(ckpt.get("img_size", 300))

    model = models.convnext_small(weights=None)
    in_features = model.classifier[2].in_features
    model.classifier[2] = nn.Sequential(nn.Dropout(0.3), nn.Linear(in_features, len(classes)))
    model.load_state_dict(ckpt["model_state_dict"])
    model.to(device)
    model.eval()

    tfm = transforms.Compose([
        transforms.Resize((img_size, img_size)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    all_probs = []
    paths = df["path"].tolist()
    with torch.no_grad():
        for start in range(0, len(paths), batch_size):
            batch_tensors = [tfm(Image.open(p).convert("RGB")) for p in paths[start : start + batch_size]]
            imgs = torch.stack(batch_tensors, dim=0).to(device)
            if use_tta:
                views = [imgs, torch.flip(imgs, [3]), torch.flip(imgs, [2]), torch.rot90(imgs, 1, [2, 3])]
                probs_sum = sum(torch.softmax(model(v), dim=1) for v in views) / len(views)
            else:
                probs_sum = torch.softmax(model(imgs), dim=1)
            all_probs.append(probs_sum.cpu().numpy())

    y_probs = np.vstack(all_probs)
    y_pred = np.argmax(y_probs, axis=1)
    y_true = df["multiclass_label"].values

    mal_indices = [classes.index(c) for c in MALIGNANT_CODES if c in classes]
    y_true_mal = np.isin(y_true, mal_indices).astype(int)
    y_prob_mal = y_probs[:, mal_indices].sum(axis=1)
    mal_triage = compute_binary_metrics(y_true_mal, y_prob_mal)

    report = classification_report(y_true, y_pred, target_names=classes, output_dict=True, zero_division=0)
    try:
        macro_auc = float(roc_auc_score(y_true, y_probs, multi_class="ovr", average="macro"))
    except ValueError:
        macro_auc = None

    metrics = {
        "model_path": os.path.basename(model_path),
        "preprocessing": f"RGB {img_size}x{img_size}, ImageNet mean/std normalization, 4x_tta={use_tta}",
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_precision": round(float(report["macro avg"]["precision"]), 4),
        "macro_recall": round(float(report["macro avg"]["recall"]), 4),
        "macro_f1": round(float(report["macro avg"]["f1-score"]), 4),
        "weighted_f1": round(float(report["weighted avg"]["f1-score"]), 4),
        "macro_roc_auc": round(macro_auc, 4) if macro_auc is not None else None,
        "malignant_group_triage": mal_triage,
        "per_class": {c: report[c] for c in classes if c in report},
    }

    # Save plots
    fig, ax = plt.subplots(figsize=(8, 7))
    ConfusionMatrixDisplay.from_predictions(y_true, y_pred, display_labels=classes, cmap="Blues", ax=ax)
    plt.title("7-Class Confusion Matrix")
    plt.tight_layout()
    plt.savefig(os.path.join(out_dir, "confusion_matrix.png"), dpi=200)
    plt.close()

    save_binary_plots(y_true_mal, y_prob_mal, out_dir, prefix="multiclass_malignant_triage")

    out_json = os.path.join(out_dir, "multiclass_metrics.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("Multiclass Evaluation Results:", json.dumps({k: v for k, v in metrics.items() if k != "per_class"}, indent=2))
    return metrics


def main():
    parser = argparse.ArgumentParser(description="Evaluate DermaCare AI models on held-out test set.")
    parser.add_argument("--model-type", choices=["binary", "multiclass", "both"], default="binary")
    parser.add_argument("--test-csv", required=True, help="Path to ISIC2018_Task3_Test_GroundTruth.csv")
    parser.add_argument("--test-img-dir", required=True, help="Path to ISIC2018_Task3_Test_Images folder")
    parser.add_argument("--binary-model", default=DEFAULT_BINARY_MODEL)
    parser.add_argument("--multiclass-model", default=DEFAULT_MULTICLASS_MODEL)
    parser.add_argument("--output-dir", default=EVAL_DIR)
    parser.add_argument("--no-tta", action="store_true")
    args = parser.parse_args()

    os.makedirs(args.output_dir, exist_ok=True)
    df = load_test_dataframe(args.test_csv, args.test_img_dir)
    if df.empty:
        raise RuntimeError("No matching test images found. Check --test-csv and --test-img-dir.")

    print(f"Loaded {len(df)} held-out test images (Benign={(df['binary_label']==0).sum()}, Malignant={(df['binary_label']==1).sum()})")

    if args.model_type in ("binary", "both"):
        evaluate_binary(args.binary_model, df, args.output_dir)
    if args.model_type in ("multiclass", "both"):
        evaluate_multiclass(args.multiclass_model, df, args.output_dir, use_tta=not args.no_tta)


if __name__ == "__main__":
    main()
