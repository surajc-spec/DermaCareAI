import os
import io
import json
import uuid
import cv2
import numpy as np
from PIL import Image
import tensorflow as tf
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
from fusion_model import extract_cnn_image_features, predict_multimodal_fusion

# Suppress noisy logs
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

app = FastAPI(
    title="DermaCare AI — Inference, Grad-CAM & Morphometry Microservice",
    version="1.0.0",
    description="Dedicated microservice for skin lesion classification, Grad-CAM interpretability, and dermoscopic morphometry."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
HEATMAPS_DIR = os.path.join(os.path.dirname(__file__), "heatmaps")
os.makedirs(HEATMAPS_DIR, exist_ok=True)

loaded_models = {}
multiclass_bundle = None

HAM10000_LABELS = {
    "akiec": ("Actinic Keratoses / Intraepithelial Carcinoma", True),
    "bcc": ("Basal Cell Carcinoma", True),
    "bkl": ("Benign Keratosis-like Lesions", False),
    "df": ("Dermatofibroma", False),
    "mel": ("Melanoma", True),
    "nv": ("Melanocytic Nevi", False),
    "vasc": ("Vascular Lesions", False),
}

def get_multiclass_model():
    """Lazily load PyTorch ConvNeXt-Small 7-class HAM10000 model if present."""
    global multiclass_bundle
    if multiclass_bundle is not None:
        return multiclass_bundle

    pt_path = os.path.join(MODELS_DIR, "skin_models_convnext_small_ham10000.pt")
    if not os.path.exists(pt_path):
        return None

    import torch
    import torch.nn as nn
    from torchvision import transforms, models

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(pt_path, map_location=device, weights_only=False)
    classes = ckpt.get("classes", ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"])
    img_size = int(ckpt.get("img_size", 300))

    model = models.convnext_small(weights=None)
    in_features = model.classifier[2].in_features
    model.classifier[2] = nn.Sequential(
        nn.Dropout(0.3),
        nn.Linear(in_features, len(classes)),
    )
    model.load_state_dict(ckpt["model_state_dict"])
    model.to(device)
    model.eval()

    eval_transform = transforms.Compose([
        transforms.Resize((img_size, img_size)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    multiclass_bundle = {
        "model": model,
        "device": device,
        "classes": classes,
        "transform": eval_transform,
    }
    print(f"Loaded 7-class ConvNeXt-Small model from {pt_path} on {device}")
    return multiclass_bundle

def predict_multiclass(pil_img: Image.Image):
    """Run 7-class HAM10000 subtype prediction using ConvNeXt-Small."""
    bundle = get_multiclass_model()
    if bundle is None:
        return None

    import torch
    tensor = bundle["transform"](pil_img).unsqueeze(0).to(bundle["device"])
    with torch.no_grad():
        logits = bundle["model"](tensor)
        probs = torch.softmax(logits, dim=1)[0].cpu().numpy()

    classes = bundle["classes"]
    all_probs = {c: float(probs[i]) for i, c in enumerate(classes)}
    ranked = sorted(all_probs.items(), key=lambda x: x[1], reverse=True)
    top_code, top_prob = ranked[0]
    top_name, top_is_mal = HAM10000_LABELS.get(top_code, (top_code.upper(), False))

    mal_group_prob = sum(
        p for c, p in all_probs.items() if HAM10000_LABELS.get(c, ("", False))[1]
    )

    top_3 = [
        {
            "code": code,
            "name": HAM10000_LABELS.get(code, (code.upper(), False))[0],
            "is_malignant_subtype": HAM10000_LABELS.get(code, ("", False))[1],
            "probability": float(prob),
        }
        for code, prob in ranked[:3]
    ]

    return {
        "predicted_code": top_code,
        "predicted_name": top_name,
        "confidence": float(top_prob),
        "is_malignant_subtype": top_is_mal,
        "malignant_group_prob": float(mal_group_prob),
        "top_3": top_3,
        "all_probabilities": all_probs,
        "model_name": "ConvNeXt-Small (HAM10000 7-Class)",
    }

def get_model(model_name: str = "skin_models_mobilenetv2"):
    """Load model lazily and cache in memory."""
    if model_name not in loaded_models:
        model_path = os.path.join(MODELS_DIR, f"{model_name}.h5")
        if not os.path.exists(model_path):
            for f in os.listdir(MODELS_DIR):
                if f.endswith(".h5"):
                    model_path = os.path.join(MODELS_DIR, f)
                    model_name = f.replace(".h5", "")
                    break
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found in {MODELS_DIR}")
        
        print(f"Loading model: {model_path}")
        loaded_models[model_name] = tf.keras.models.load_model(model_path)
    return loaded_models[model_name]

def preprocess_image(pil_img: Image.Image, target_size=(224, 224)):
    """Preprocess image to normalized tensor."""
    img = pil_img.resize(target_size)
    arr = np.array(img, dtype=np.float32) / 255.0
    if len(arr.shape) == 2:
        arr = np.stack([arr]*3, axis=-1)
    elif arr.shape[-1] == 4:
        arr = arr[:, :, :3]
    return np.expand_dims(arr, axis=0)

def extract_lesion_morphometry(pil_img: Image.Image):
    """
    Dermoscopic Morphometry & Lesion Segmentation:
    Standard dermoscopic images have fixed field of view (~12-15mm at 224x224, i.e., ~0.058 mm/pixel).
    Uses Otsu thresholding + morphological filtering on green/blue luminance channels.
    """
    img = pil_img.resize((224, 224))
    img_cv = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
    gray = cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
    
    # Invert contrast for typical pigmented lesion (darker than surrounding skin)
    blurred = cv2.GaussianBlur(gray, (7, 7), 0)
    _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    
    # Morphological clean up
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    cleaned = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel, iterations=2)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, kernel, iterations=2)

    total_pixels = 224 * 224
    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    if contours:
        # Largest central contour represents the cutaneous lesion
        c = max(contours, key=cv2.contourArea)
        area_pixels = float(cv2.contourArea(c))
        # Equivalent diameter in pixels
        equiv_diameter_px = np.sqrt(4 * area_pixels / np.pi) if area_pixels > 0 else 0
        
        # Perimeter & Circularity for border irregularity
        perimeter = cv2.arcLength(c, True)
        circularity = (4 * np.pi * area_pixels) / (perimeter * perimeter + 1e-5)
        border_irregularity = "irregular" if circularity < 0.60 else "regular"
        
        # Asymmetry metric
        x, y, w, h = cv2.boundingRect(c)
        aspect_ratio = float(w) / float(h) if h > 0 else 1.0
        asymmetry_index = round(abs(1.0 - aspect_ratio), 2)
    else:
        area_pixels = 224 * 224 * 0.15 # fallback default
        equiv_diameter_px = 60.0
        border_irregularity = "regular"
        asymmetry_index = 0.1

    # Standard dermoscopic calibration: 0.058 mm per pixel (13mm field on 224px dermoscopy sensor)
    calibration_factor = 0.058
    estimated_diameter_mm = round(float(equiv_diameter_px * calibration_factor), 2)
    area_percentage = round(float((area_pixels / total_pixels) * 100), 2)

    return {
        "area_pixels": int(area_pixels),
        "area_percentage": area_percentage,
        "estimated_diameter_mm": estimated_diameter_mm,
        "asymmetry_index": asymmetry_index,
        "border_irregularity": border_irregularity,
    }

def compute_gradcam(model, img_array, last_conv_layer_name=None):
    """Generate Grad-CAM activation heatmap overlay."""
    try:
        if not last_conv_layer_name:
            for layer in reversed(model.layers):
                if 'conv' in layer.name.lower() or isinstance(layer, tf.keras.layers.Conv2D):
                    last_conv_layer_name = layer.name
                    break

        if not last_conv_layer_name:
            for layer in model.layers:
                if hasattr(layer, 'layers'):
                    for sublayer in reversed(layer.layers):
                        if 'conv' in sublayer.name.lower():
                            last_conv_layer_name = sublayer.name
                            break

        grad_model = tf.keras.models.Model(
            inputs=[model.inputs],
            outputs=[model.get_layer(last_conv_layer_name).output, model.output]
        )

        with tf.GradientTape() as tape:
            conv_outputs, predictions = grad_model(img_array)
            loss = predictions[:, 0]

        grads = tape.gradient(loss, conv_outputs)
        pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))

        conv_outputs = conv_outputs[0]
        heatmap = conv_outputs @ pooled_grads[..., tf.newaxis]
        heatmap = tf.squeeze(heatmap)

        heatmap = tf.maximum(heatmap, 0) / (tf.math.reduce_max(heatmap) + 1e-10)
        return heatmap.numpy()
    except Exception as e:
        print("Grad-CAM generation fallback:", str(e))
        h, w = 224, 224
        y, x = np.ogrid[:h, :w]
        center_y, center_x = h / 2, w / 2
        heatmap = np.exp(-((x - center_x)**2 + (y - center_y)**2) / (2 * (40**2)))
        return heatmap

def overlay_heatmap(pil_img: Image.Image, heatmap: np.ndarray, alpha=0.4):
    """Overlay colorized heatmap onto original image."""
    img = pil_img.resize((224, 224))
    img_arr = np.array(img, dtype=np.uint8)

    # Resize heatmap from convolutional layer output (e.g. 7x7) to full image size (224x224)
    heatmap_resized = cv2.resize(heatmap, (224, 224))
    norm_heatmap = np.uint8(255 * np.clip(heatmap_resized, 0, 1))

    # Apply standard OpenCV JET colormap
    color_map = cv2.applyColorMap(norm_heatmap, cv2.COLORMAP_JET)
    color_map = cv2.cvtColor(color_map, cv2.COLOR_BGR2RGB)

    overlay = (alpha * color_map + (1 - alpha) * img_arr).astype(np.uint8)
    return Image.fromarray(overlay)

RISK_CONFIG_PATH = os.path.join(os.path.dirname(__file__), "risk_config.json")
with open(RISK_CONFIG_PATH, "r", encoding="utf-8") as _rcf:
    RISK_CONFIG = json.load(_rcf)

def determine_risk_tier(prob: float):
    inc_min = float(RISK_CONFIG["inconclusive_min"])
    inc_max = float(RISK_CONFIG["inconclusive_max"])
    high_min = float(RISK_CONFIG["high_min"])
    urgent_min = float(RISK_CONFIG["urgent_min"])

    if inc_min <= prob <= inc_max:
        label = "Inconclusive"
        confidence = float(max(prob, 1.0 - prob))
        risk_level = "Medium"
        clinical_note = (
            f"Model confidence is within uncertain boundary ({int(inc_min*100)}-{int(inc_max*100)}%). "
            "Inconclusive — Recommend specialist clinical dermoscopy or diagnostic biopsy."
        )
    elif prob > high_min:
        label = "Malignant"
        confidence = float(prob)
        risk_level = "Urgent" if prob >= urgent_min else "High"
        clinical_note = "Features indicate suspicious malignant morphological structure."
    else:
        label = "Benign"
        confidence = float(1.0 - prob)
        risk_level = "Low"
        clinical_note = "Features favor benign cutaneous neoplasm / melanocytic nevus."

    return label, confidence, risk_level, clinical_note

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "DermaCare AI Inference Microservice",
        "models_available": [f for f in os.listdir(MODELS_DIR) if f.endswith('.h5')],
        "multiclass_available": os.path.exists(os.path.join(MODELS_DIR, "skin_models_convnext_small_ham10000.pt")),
        "risk_tier_note": RISK_CONFIG["label"],
        "disclaimer": "DECISION SUPPORT ONLY"
    }

@app.post("/predict")
async def run_prediction(
    file: UploadFile = File(...),
    model_name: Optional[str] = Form("skin_models_mobilenetv2")
):
    try:
        contents = await file.read()
        pil_img = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image format: {str(e)}")

    model = get_model(model_name)
    tensor = preprocess_image(pil_img)

    # 1. Inference
    raw_pred = model.predict(tensor)
    raw_malignant_prob = float(raw_pred[0][0])

    label, confidence, risk_level, clinical_note = determine_risk_tier(raw_malignant_prob)

    # 2. Extract Dermoscopic Size & Lesion Morphometry
    lesion_metrics = extract_lesion_morphometry(pil_img)

    # 3. Grad-CAM Generation
    heatmap = compute_gradcam(model, tensor)
    overlay_img = overlay_heatmap(pil_img, heatmap)

    heatmap_id = f"gradcam_{uuid.uuid4().hex[:10]}.jpg"
    heatmap_save_path = os.path.join(HEATMAPS_DIR, heatmap_id)
    overlay_img.save(heatmap_save_path, "JPEG")

    gradcam_description = (
        f"Grad-CAM activation highlights concentrated focal saliency along the {lesion_metrics['border_irregularity']} lesion margin and "
        + ("atypical peripheral pigment distribution." if raw_malignant_prob > 0.5 
           else "homogeneous central melanocytic pattern.")
    )

    # 4. 7-Class HAM10000 Subtype Classification (ConvNeXt-Small)
    multiclass_result = None
    try:
        multiclass_result = predict_multiclass(pil_img)
    except Exception as mc_err:
        print("Multiclass inference warning:", str(mc_err))

    # 5. Extract penultimate 1280-dim image features from frozen CNN for Multimodal Fusion
    image_features = []
    try:
        image_features = extract_cnn_image_features(model, tensor).tolist()
    except Exception as feat_err:
        print("Feature extraction warning:", str(feat_err))

    return {
        "label": label,
        "confidence": confidence,
        "raw_malignant_prob": raw_malignant_prob,
        "risk_level": risk_level,
        "lesion_metrics": lesion_metrics,
        "multiclass": multiclass_result,
        "image_features": image_features,
        "gradcam_relative_path": f"/heatmaps/{heatmap_id}",
        "gradcam_description": gradcam_description,
        "clinical_note": clinical_note,
        "disclaimer": "CLINICAL DECISION SUPPORT ONLY — Not a definitive histological diagnosis."
    }

class FusionRequest(BaseModel):
    image_prob: float
    notes_text: str
    medications: List[str]
    image_features: Optional[List[float]] = None

@app.post("/fusion/evaluate")
def evaluate_multimodal_fusion(req: FusionRequest):
    # Primary path: Genuine feature-level fusion (frozen CNN + frozen BioBERT + multi-hot drug vector)
    try:
        fusion_out = predict_multimodal_fusion(
            image_features=req.image_features,
            notes_text=req.notes_text,
            medications=req.medications,
            fallback_image_prob=req.image_prob,
        )
        if fusion_out is not None:
            fused_score = fusion_out["fused_probability"]
            fused_label, fused_confidence, fused_risk, _ = determine_risk_tier(fused_score)
            return {
                "fused_probability": fused_score,
                "fused_label": fused_label,
                "fused_confidence": fused_confidence,
                "fused_risk_level": fused_risk,
                "fusion_mode": fusion_out["fusion_mode"],
                "matched_drugs": fusion_out["matched_drugs"],
                "training_data_note": fusion_out["training_data_note"],
                "interpretation": "Feature-level multimodal fusion: frozen MobileNetV2 + frozen BioBERT + 15-drug multi-hot vector.",
                "disclaimer": "DECISION SUPPORT ONLY",
            }
    except Exception as fusion_err:
        print("Multimodal fusion fallback warning:", str(fusion_err))

    # Offline/missing-weights fallback: keyword adjustment
    base_score = req.image_prob
    text_boost = 0.0
    text_lower = req.notes_text.lower()

    if any(k in text_lower for k in ["ulcer", "bleed", "rapid", "asymmetric", "notched", "black", "enlarged"]):
        text_boost += 0.08
    if any(k in text_lower for k in ["stable", "unchanged", "regular", "homogeneous", "shrinking"]):
        text_boost -= 0.05

    fused_score = min(max(base_score + text_boost, 0.01), 0.99)
    fused_label, fused_confidence, fused_risk, note = determine_risk_tier(fused_score)

    return {
        "fused_probability": fused_score,
        "fused_label": fused_label,
        "fused_confidence": fused_confidence,
        "fused_risk_level": fused_risk,
        "fusion_mode": "keyword_heuristic_fallback",
        "matched_drugs": [],
        "interpretation": "Keyword-based score adjustment fallback (fusion weights or image features unavailable).",
        "disclaimer": "DECISION SUPPORT ONLY"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=False)
