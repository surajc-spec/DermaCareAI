# DermaCare AI — Viva Preparation Notes

> **Core Positioning:** DermaCare AI is a **doctor-oriented Clinical Decision Support System (CDSS)**. It assists dermatologists through the full consultation workflow and **never** replaces clinical judgment or histopathology.

---

## 1. Architecture Explanation

DermaCare AI uses a **3-tier Polyglot Microservice Architecture**:
1. **Frontend (`frontend/`, React + Vite + Tailwind + Recharts, port `5173`):** Clinician login, patient registry with `SIMULATED DATA` badges, side-by-side dermoscopic & Grad-CAM viewer, 7-class subtype differential card, malignancy trend chart, and PDF download.
2. **Backend (`backend/`, Node.js + Express + MongoDB Atlas, port `5000`):** JWT authentication (`bcrypt`), ImageKit cloud storage (with local `/uploads` fallback), longitudinal progression engine, rule-based treatment & drug-safety engine, Gemini narrative service (`gemini-3.5-flash` + offline fallback), and 1-page A4 `PDFKit` report generator.
3. **AI Microservice (`ai-service/`, Python 3.12 + FastAPI, port `8000`):**
   - **Frozen Binary Classifier (`.h5`):** `MobileNetV2` (default), `VGG19`, or `Custom CNN` (`224×224`, `/255.0`).
   - **7-Class Subtype Classifier (`.pt`):** Fine-tuned `ConvNeXt-Small` (`300×300`, ImageNet normalization) trained on HAM10000 (`akiec`, `bcc`, `bkl`, `df`, `mel`, `nv`, `vasc`).
   - **Explainability & Morphometry:** `tf.GradientTape` Grad-CAM heatmap overlay + OpenCV Otsu lesion segmentation (`0.058 mm/px` calibration).
   - **Multimodal Fusion (`/fusion/evaluate`):** Concatenates frozen MobileNetV2 features (`1280-d`) + frozen BioBERT (`768-d`) + 15-drug multi-hot vector (`15-d`) into a trained PyTorch `MultimodalFusionHead` (`fusion_head.pt`).

---

## 2. Actual ML Models vs. Rule-Based Modules

| Feature | Real ML or Rule-Based? | Honest Explanation |
| :--- | :--- | :--- |
| Binary Lesion Classification | **ML Model (Frozen)** | Pretrained `.h5` transfer-learning classifier (unmodified weights). |
| 7-Class Subtype Classification | **ML Model (Fine-Tuned)** | `ConvNeXt-Small` fine-tuned on `lesion_id`-grouped HAM10000 (`84.91%` acc, `0.9503` Macro ROC-AUC on ISIC 2018). |
| Grad-CAM & Morphometry | **Explainability + CV** | Gradient-based saliency + OpenCV Otsu thresholding. |
| Multimodal Fusion | **ML Fusion Head** | Real frozen CNN + frozen BioBERT + multi-hot drug vector, with dense head trained on **documented SYNTHETIC templates**. |
| Risk Tiers (`Low`/`Medium`/`High`/`Urgent`) | **Heuristic Config** | `ai-service/risk_config.json` (`0.40–0.60` Inconclusive, `>=0.85` Urgent) — *Triage heuristics, not clinically validated.* |
| Longitudinal Trend | **Rule-Based** | `progression.service.js` compares probability shift (`>=10%`), size shift (`>=15%`), and risk-tier escalation. |
| Treatment Pathways | **Rule-Based** | `switch (riskLevel)` in `treatment.service.js`. |
| Drug Interactions & Allergies | **Knowledge-Base Rules** | Pairwise/substring matching against `drugs.json` (15 drugs) and `drug_interactions.json` (8 rules). |
| ADR Profiling | **Knowledge-Base Rules** | **ADR risk profiling from a curated knowledge base** (drug category + age `>= 65`), *not* ML prediction. |

---

## 3. Honest Limitations

1. **No Real Paired EHR Dataset for Fusion:** Public dermoscopy datasets lack doctor clinical notes and medication lists, so `fusion_head.pt` was trained on clearly-labelled synthetic templates.
2. **External Melanoma Sensitivity:** On external ISIC 2018 (`1,511` images), overall accuracy is `84.91%` and malignant-group sensitivity is `80.78%`, but individual `mel` recall is `65.50%`.
3. **Small Curated Formulary:** `drugs.json` has 15 drugs and `drug_interactions.json` has 8 rules (proof-of-concept curated KB, not a full hospital formulary).
4. **Unvalidated Triage Thresholds & Seeded Data:** Risk thresholds are heuristics, and the 5 seeded patients are simulated demo records.

---

## 4. 15 Likely Viva Questions & Short Answers

1. **Why did you use a polyglot architecture (Node.js + Python) instead of a single language?**
   - Python is required for TensorFlow, PyTorch, Hugging Face BioBERT, Grad-CAM, and OpenCV; Node.js excels at non-blocking REST APIs, JWT auth, MongoDB I/O, and `PDFKit` generation without blocking on heavy ML inference.

2. **Did you retrain your existing binary classifier?**
   - No. The binary `.h5` classifier is kept 100% frozen for consistent triage and longitudinal tracking; we added a separate fine-tuned 7-class `ConvNeXt-Small` `.pt` model alongside it.

3. **How did you prevent data leakage when training on HAM10000?**
   - HAM10000 has multiple images per lesion (`lesion_id`). We used `GroupShuffleSplit` grouped by `lesion_id` for train/val, and evaluated on the completely separate external **ISIC 2018 Task 3** test set (1,511 images).

4. **Why did your initial 7-class run get ~61.8% accuracy and how did you fix it to 84.91%?**
   - Full balanced class weights (`55×` ratio) crushed `nv` recall, Stage-2 BatchNorm unfreezing spiked loss, and MobileNetV2 @ 224×224 underfit. Switching to `ConvNeXt-Small` (`LayerNorm`) @ `300×300` with smoothed weights (`w^0.35`), `AdamW` cosine warmup, dermoscopy augmentations, and 4× TTA raised test accuracy to **`84.91%`** (`0.9503` Macro ROC-AUC).

5. **How does Grad-CAM work?**
   - Using `tf.GradientTape`, we compute gradients of the predicted class score with respect to the last convolutional layer's feature maps, global-average-pool them into channel weights, and overlay the ReLU-normalized JET heatmap onto the image.

6. **Why do you flag 40–60% confidence as `Inconclusive`?**
   - Forcing a binary Benign/Malignant decision near 50% is unsafe in clinical triage. Flagging `40–60%` as `Inconclusive` prompts the clinician to perform dermoscopy or biopsy.

7. **How is lesion size measured in millimeters?**
   - `extract_lesion_morphometry()` applies Gaussian blur, Otsu thresholding, and morphological filtering in OpenCV to segment the largest contour and converts equivalent pixel diameter using a fixed dermoscopic sensor calibration (`0.058 mm/px` at 224×224).

8. **How does your Multimodal Fusion work?**
   - It extracts `1280-d` features from frozen `MobileNetV2`, `768-d` mean-pooled clinical-note embeddings from frozen **BioBERT** (`dmis-lab/biobert-v1.1`), and a `15-d` multi-hot drug vector from `drugs.json`, concatenates them (`2063-d`), and passes them through a trained PyTorch `MultimodalFusionHead`.

9. **Where did you get the clinical notes and medications to train the fusion head?**
   - Public dermoscopy datasets lack paired EHR notes and medications, so we trained `fusion_head.pt` on a documented **synthetic** template dataset (explicitly labelled `SYNTHETIC`) and state that limitation honestly.

10. **Is your ADR module machine learning or rule-based?**
    - It is **rule-based ADR risk profiling from a curated knowledge base** (`drugs.json`), adjusting risk score by drug category (e.g., antineoplastic) and patient age (`>= 65`), not an ML predictor.

11. **How does Drug Interaction & Allergy screening work?**
    - `checkDrugSafety()` checks active medications and proposed interventions against patient allergies and 8 pairwise interaction rules in `drug_interactions.json` (e.g., flagging major interaction between `Warfarin` and `Fluorouracil (5-FU)`).

12. **How do you determine `IMPROVING` / `STABLE` / `DETERIORATING`?**
    - `calculateProgressionTrend()` compares consecutive visits and flags `DETERIORATING` if malignancy probability rises `>= 10%`, lesion diameter grows `>= 15%`, or risk tier escalates (and `IMPROVING` for corresponding reductions).

13. **What happens if the Gemini API key is missing or offline?**
    - `gemini.service.js` targets `gemini-3.5-flash` via `.env`, and automatically falls back to a deterministic, measurement-grounded clinical template so PDF generation and summaries never fail offline.

14. **Are your risk-tier thresholds clinically validated?**
    - No. They are centralized in `ai-service/risk_config.json` and explicitly labelled `"Triage heuristics, not clinically validated."`

15. **Can DermaCare AI replace a dermatologist?**
    - Never. Every screen and PDF report states: *"Clinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically."*
