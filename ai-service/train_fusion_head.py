"""
Train the lightweight MultimodalFusionHead on a documented SYNTHETIC paired dataset.

HONESTY & DATA LIMITATION NOTICE:
Public dermoscopy datasets (HAM10000 / ISIC2018) do not contain paired clinical notes
or patient medication histories. Therefore, this script generates a clearly-labelled
SYNTHETIC paired dataset from documented clinical-note templates and curated drugs
in backend/src/data/drugs.json, embeds clinical notes with frozen BioBERT
(dmis-lab/biobert-v1.1), and trains the dense fusion head.
"""
import os
import json
import random
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, roc_auc_score

from fusion_model import (
    IMAGE_FEAT_DIM,
    BIOBERT_DIM,
    FUSION_WEIGHTS_PATH,
    load_drug_vocabulary,
    encode_medications_multihot,
    encode_clinical_notes_biobert,
    MultimodalFusionHead,
)

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)

# Documented SYNTHETIC clinical note templates
MALIGNANT_NOTES_TEMPLATES = [
    "Asymmetric pigmented lesion with irregular notched borders and recent rapid enlargement over 3 months.",
    "Patient reports spontaneous bleeding, ulceration, and darkening of a previously flat mole.",
    "Atypical dermoscopic pigment network with blue-white veil and focal peripheral streaks.",
    "New nodular dark-brown lesion on sun-exposed skin showing progressive growth and crusting.",
    "Multicolored lesion with diameter expansion and focal itching; high clinical suspicion for melanoma.",
    "Non-healing pearly papule with telangiectasia and rolled borders on upper trunk.",
]

BENIGN_NOTES_TEMPLATES = [
    "Symmetric, well-circumscribed brown macule, unchanged in size or color for over 2 years.",
    "Homogeneous central melanocytic nevus with regular borders and no bleeding or ulceration.",
    "Stable pigmented lesion with uniform reticular pattern; patient reports no symptoms.",
    "Small benign-appearing keratosis with well-defined margins and stationary dimensions.",
    "Uniform light-brown nevus without asymmetry, diameter change, or peripheral atypia.",
    "Routine follow-up shows completely stable benign lesion with regular circular contour.",
]

NEUTRAL_NOTES_TEMPLATES = [
    "Routine dermatology consultation for pigmented skin lesion evaluation.",
    "Follow-up skin check; patient requests baseline dermoscopic documentation.",
    "",
]


def build_synthetic_dataset(n_samples=360):
    """Generate clearly-labelled SYNTHETIC (image_feat, notes, meds, label) tuples."""
    vocab = load_drug_vocabulary()
    drug_dim = len(vocab)

    # Pre-encode unique note templates once with frozen BioBERT for speed
    all_templates = MALIGNANT_NOTES_TEMPLATES + BENIGN_NOTES_TEMPLATES + NEUTRAL_NOTES_TEMPLATES
    template_embeddings = {t: encode_clinical_notes_biobert(t) for t in all_templates}

    # Base synthetic visual feature prototypes (simulating frozen MobileNetV2 1280-d space)
    rng = np.random.default_rng(SEED)
    mal_proto = rng.normal(loc=0.35, scale=0.25, size=(IMAGE_FEAT_DIM,)).astype(np.float32)
    ben_proto = rng.normal(loc=-0.35, scale=0.25, size=(IMAGE_FEAT_DIM,)).astype(np.float32)

    X_list, y_list = [], []

    for i in range(n_samples):
        is_mal = 1 if i < n_samples // 2 else 0
        if is_mal:
            img_feat = mal_proto + rng.normal(0.0, 0.35, size=(IMAGE_FEAT_DIM,)).astype(np.float32)
            note = random.choice(MALIGNANT_NOTES_TEMPLATES if random.random() < 0.85 else NEUTRAL_NOTES_TEMPLATES)
            meds = random.sample(vocab, k=random.randint(0, min(2, drug_dim)))
        else:
            img_feat = ben_proto + rng.normal(0.0, 0.35, size=(IMAGE_FEAT_DIM,)).astype(np.float32)
            note = random.choice(BENIGN_NOTES_TEMPLATES if random.random() < 0.85 else NEUTRAL_NOTES_TEMPLATES)
            meds = random.sample(vocab, k=random.randint(0, min(2, drug_dim)))

        text_emb = template_embeddings[note]
        drug_vec = encode_medications_multihot(meds)
        concat = np.concatenate([img_feat, text_emb, drug_vec], axis=0)
        X_list.append(concat)
        y_list.append(float(is_mal))

    X = np.vstack(X_list).astype(np.float32)
    y = np.array(y_list, dtype=np.float32).reshape(-1, 1)
    return X, y, drug_dim


def main():
    print("=== Training MultimodalFusionHead (SYNTHETIC Paired Dataset) ===")
    X, y, drug_dim = build_synthetic_dataset(n_samples=360)
    X_train, X_val, y_train, y_val = train_test_split(X, y, test_size=0.2, random_state=SEED, stratify=y)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = MultimodalFusionHead(image_dim=IMAGE_FEAT_DIM, text_dim=BIOBERT_DIM, drug_dim=drug_dim).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-2)
    criterion = nn.BCEWithLogitsLoss()

    train_loader = DataLoader(
        TensorDataset(torch.tensor(X_train), torch.tensor(y_train)),
        batch_size=32,
        shuffle=True,
    )

    for epoch in range(25):
        model.train()
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            loss = criterion(model(xb), yb)
            loss.backward()
            optimizer.step()

    model.eval()
    with torch.no_grad():
        val_logits = model(torch.tensor(X_val, device=device))
        val_probs = torch.sigmoid(val_logits).cpu().numpy().ravel()
    val_preds = (val_probs >= 0.5).astype(int)
    val_acc = accuracy_score(y_val.ravel().astype(int), val_preds)
    val_auc = roc_auc_score(y_val.ravel().astype(int), val_probs)

    os.makedirs(os.path.dirname(FUSION_WEIGHTS_PATH), exist_ok=True)
    torch.save({
        "model_state_dict": model.state_dict(),
        "image_dim": IMAGE_FEAT_DIM,
        "text_dim": BIOBERT_DIM,
        "drug_dim": drug_dim,
        "synthetic_val_acc": float(val_acc),
        "synthetic_val_auc": float(val_auc),
        "data_source": "SYNTHETIC_TEMPLATE_GENERATED",
    }, FUSION_WEIGHTS_PATH)

    print(f"Saved fusion head to {FUSION_WEIGHTS_PATH}")
    print(f"SYNTHETIC Validation Accuracy: {val_acc:.4f} | ROC-AUC: {val_auc:.4f}")


if __name__ == "__main__":
    main()
