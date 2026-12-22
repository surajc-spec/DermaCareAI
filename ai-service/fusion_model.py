import os
import json
import numpy as np
import torch
import torch.nn as nn

DRUGS_JSON_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "backend", "src", "data", "drugs.json")
)
FUSION_WEIGHTS_PATH = os.path.join(os.path.dirname(__file__), "models", "fusion_head.pt")
BIOBERT_MODEL_NAME = "dmis-lab/biobert-v1.1"

IMAGE_FEAT_DIM = 1280  # MobileNetV2 penultimate GlobalAveragePooling2D dimension
BIOBERT_DIM = 768      # BioBERT hidden size

_biobert_bundle = None
_fusion_bundle = None
_drug_vocab = None


def load_drug_vocabulary():
    """Load curated drug names from backend/src/data/drugs.json for multi-hot encoding."""
    global _drug_vocab
    if _drug_vocab is not None:
        return _drug_vocab

    if os.path.exists(DRUGS_JSON_PATH):
        with open(DRUGS_JSON_PATH, "r", encoding="utf-8") as f:
            drugs = json.load(f)
        _drug_vocab = [d["name"] for d in drugs]
    else:
        _drug_vocab = []
    return _drug_vocab


def encode_medications_multihot(medications):
    """Encode a list of patient medication strings into a multi-hot binary vector."""
    vocab = load_drug_vocabulary()
    vec = np.zeros(len(vocab), dtype=np.float32)
    if not medications:
        return vec

    meds_lower = [str(m).lower() for m in medications]
    for idx, drug_name in enumerate(vocab):
        d_lower = drug_name.lower()
        # Match full name or parenthetical short alias (e.g., "5-fu")
        tokens = [d_lower]
        if "(" in d_lower and ")" in d_lower:
            alias = d_lower.split("(")[1].split(")")[0].strip()
            base = d_lower.split("(")[0].strip()
            tokens.extend([alias, base])
        if any(tok in m for m in meds_lower for tok in tokens if tok):
            vec[idx] = 1.0
    return vec


def get_biobert():
    """Lazily load frozen BioBERT (dmis-lab/biobert-v1.1) tokenizer and encoder."""
    global _biobert_bundle
    if _biobert_bundle is not None:
        return _biobert_bundle

    from transformers import AutoTokenizer, AutoModel

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    tokenizer = AutoTokenizer.from_pretrained(BIOBERT_MODEL_NAME)
    encoder = AutoModel.from_pretrained(BIOBERT_MODEL_NAME)
    encoder.eval()
    for param in encoder.parameters():
        param.requires_grad = False
    encoder.to(device)

    _biobert_bundle = {"tokenizer": tokenizer, "model": encoder, "device": device}
    print(f"Loaded frozen BioBERT ({BIOBERT_MODEL_NAME}) on {device}")
    return _biobert_bundle


def encode_clinical_notes_biobert(notes_text: str) -> np.ndarray:
    """Return a 768-dim mean-pooled embedding from frozen BioBERT."""
    clean_text = (notes_text or "").strip()
    if not clean_text:
        return np.zeros(BIOBERT_DIM, dtype=np.float32)

    bundle = get_biobert()
    inputs = bundle["tokenizer"](
        clean_text,
        return_tensors="pt",
        truncation=True,
        max_length=128,
        padding=True,
    )
    inputs = {k: v.to(bundle["device"]) for k, v in inputs.items()}

    with torch.no_grad():
        outputs = bundle["model"](**inputs)
        mask = inputs["attention_mask"].unsqueeze(-1).expand(outputs.last_hidden_state.size()).float()
        summed = torch.sum(outputs.last_hidden_state * mask, dim=1)
        counts = torch.clamp(mask.sum(dim=1), min=1e-9)
        mean_pooled = (summed / counts)[0].cpu().numpy().astype(np.float32)
    return mean_pooled


class MultimodalFusionHead(nn.Module):
    """
    Lightweight dense fusion head concatenating:
      [frozen CNN image features (1280), frozen BioBERT text (768), multi-hot drug vector (N)]
    """
    def __init__(self, image_dim=IMAGE_FEAT_DIM, text_dim=BIOBERT_DIM, drug_dim=15):
        super().__init__()
        in_dim = image_dim + text_dim + drug_dim
        self.net = nn.Sequential(
            nn.Linear(in_dim, 128),
            nn.LayerNorm(128),
            nn.ReLU(),
            nn.Dropout(0.25),
            nn.Linear(128, 32),
            nn.ReLU(),
            nn.Linear(32, 1),
        )

    def forward(self, x):
        return self.net(x)


def extract_cnn_image_features(keras_model, tensor) -> np.ndarray:
    """
    Extract 1280-dim penultimate GlobalAveragePooling2D features from the frozen
    MobileNetV2 Keras model without modifying its weights.
    """
    import tensorflow as tf

    gap_layer = None
    for layer in keras_model.layers:
        if isinstance(layer, tf.keras.layers.GlobalAveragePooling2D) or "global_average" in layer.name.lower():
            gap_layer = layer
            break

    if gap_layer is None:
        return np.zeros(IMAGE_FEAT_DIM, dtype=np.float32)

    feat_extractor = tf.keras.Model(inputs=keras_model.inputs, outputs=gap_layer.output)
    feats = feat_extractor(tensor, training=False).numpy()[0].astype(np.float32)
    if feats.shape[0] != IMAGE_FEAT_DIM:
        out = np.zeros(IMAGE_FEAT_DIM, dtype=np.float32)
        n = min(IMAGE_FEAT_DIM, feats.shape[0])
        out[:n] = feats[:n]
        return out
    return feats


def get_fusion_head():
    """Lazily load trained MultimodalFusionHead weights if present."""
    global _fusion_bundle
    if _fusion_bundle is not None:
        return _fusion_bundle

    if not os.path.exists(FUSION_WEIGHTS_PATH):
        return None

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(FUSION_WEIGHTS_PATH, map_location=device, weights_only=False)
    model = MultimodalFusionHead(
        image_dim=ckpt.get("image_dim", IMAGE_FEAT_DIM),
        text_dim=ckpt.get("text_dim", BIOBERT_DIM),
        drug_dim=ckpt.get("drug_dim", len(load_drug_vocabulary())),
    )
    model.load_state_dict(ckpt["model_state_dict"])
    model.to(device)
    model.eval()
    _fusion_bundle = {"model": model, "device": device, "meta": ckpt}
    return _fusion_bundle


def predict_multimodal_fusion(image_features, notes_text: str, medications: list, fallback_image_prob: float = 0.5):
    """
    Run genuine feature-level fusion:
      concat(frozen_cnn_features, frozen_biobert_embedding, multihot_drug_vector) -> FusionHead
    """
    drug_vec = encode_medications_multihot(medications)
    vocab = load_drug_vocabulary()
    matched_drugs = [vocab[i] for i, v in enumerate(drug_vec) if v > 0.5]

    fusion_bundle = get_fusion_head()
    if fusion_bundle is None or not image_features:
        return None

    img_vec = np.array(image_features, dtype=np.float32)
    if img_vec.shape[0] != IMAGE_FEAT_DIM:
        padded = np.zeros(IMAGE_FEAT_DIM, dtype=np.float32)
        n = min(IMAGE_FEAT_DIM, img_vec.shape[0])
        padded[:n] = img_vec[:n]
        img_vec = padded

    text_vec = encode_clinical_notes_biobert(notes_text)
    fused_vec = np.concatenate([img_vec, text_vec, drug_vec], axis=0)
    x_tensor = torch.tensor(fused_vec, dtype=torch.float32, device=fusion_bundle["device"]).unsqueeze(0)

    with torch.no_grad():
        logit = fusion_bundle["model"](x_tensor)
        prob = float(torch.sigmoid(logit)[0, 0].item())

    return {
        "fused_probability": prob,
        "matched_drugs": matched_drugs,
        "fusion_mode": "frozen_cnn_biobert_multihot_head",
        "training_data_note": "Fusion head trained on documented SYNTHETIC clinical-note templates.",
    }
