# DermaCare AI — Multi-Modal Clinical Decision Support System (CDSS)

> **Clinical Decision Support Disclaimer:** Clinical decision support only. Not a replacement for clinical judgment. Must be correlated histopathologically.

**DermaCare AI** is a doctor-oriented Clinical Decision Support System for skin lesion assessment, longitudinal visit tracking, treatment pathway support, drug–drug interaction / allergy screening, knowledge-base ADR risk profiling, and automated clinical PDF reporting.

---

## 1. System Architecture (Polyglot Microservices)

```text
React + Vite Doctor Dashboard (:5173)
        │  REST + JWT
        ▼
Node.js + Express Backend (:5000) ◄──► MongoDB Atlas & ImageKit (Local /uploads fallback)
        │  HTTP (FormData / JSON)
        ▼
Python 3.12 + FastAPI AI Service (:8000)
  ├── Frozen Binary Classifier (.h5: MobileNetV2 / VGG19 / Custom CNN) + Grad-CAM + OpenCV Morphometry
  ├── 7-Class Subtype Classifier (.pt: ConvNeXt-Small @ 300x300)
  └── Multimodal Fusion Head (Frozen MobileNetV2 1280-d + Frozen BioBERT 768-d + 15-Drug Multi-Hot)
```

- **Why Polyglot?** Python handles TensorFlow/Keras, PyTorch, Hugging Face `transformers` (BioBERT), Grad-CAM, and OpenCV image processing; Node.js handles non-blocking REST APIs, JWT auth, MongoDB persistence, rule-based clinical safety engines, Gemini narrative synthesis, and `PDFKit` report generation.

---

## 2. Technology Stack

- **Frontend (`frontend/`):** React 19, Vite, Tailwind CSS, Recharts, Axios, Lucide React
- **Backend (`backend/`):** Node.js, Express.js, Mongoose (MongoDB Atlas), JWT, bcryptjs, Multer, ImageKit SDK, PDFKit, Gemini API (`gemini-3.5-flash` with offline template fallback)
- **AI Microservice (`ai-service/`):** Python 3.12, FastAPI, Uvicorn, TensorFlow/Keras, PyTorch, Torchvision, Hugging Face `transformers` (`dmis-lab/biobert-v1.1`), OpenCV, Pillow, NumPy, scikit-learn

---

## 3. Implemented Features (ML vs. Rule-Based)

| Module | Implementation Type | Details |
| :--- | :--- | :--- |
| **Binary Lesion Triage** | **ML Model (Frozen)** | Pretrained `.h5` (`skin_models_mobilenetv2.h5` default, `vgg19`, `custom_cnn`). Weights are frozen and unmodified. |
| **7-Class Subtype Classifier** | **ML Model (Fine-Tuned)** | `ConvNeXt-Small` (`skin_models_convnext_small_ham10000.pt`) trained on HAM10000 (`akiec`, `bcc`, `bkl`, `df`, `mel`, `nv`, `vasc`). |
| **Grad-CAM & Morphometry** | **Explainability + CV** | `tf.GradientTape` JET heatmap overlay + OpenCV Otsu segmentation (diameter in mm, area %, border contour). |
| **Multimodal Fusion** | **ML Fusion Head (Synthetic-Trained)** | Concatenates frozen MobileNetV2 (`1280-d`) + frozen BioBERT (`768-d`) + 15-drug multi-hot vector (`drugs.json`) into `fusion_head.pt` trained on documented **SYNTHETIC** templates. |
| **Risk Tiers & Inconclusive Band** | **Centralized Heuristics** | Configured in `ai-service/risk_config.json` (`0.40–0.60` Inconclusive, `>0.60` High, `>=0.85` Urgent). **Triage heuristics, not clinically validated.** |
| **Longitudinal Progression** | **Rule-Based Engine** | Compares consecutive visits (`backend/src/services/progression.service.js`) to assign `IMPROVING`, `STABLE`, or `DETERIORATING`. |
| **Treatment Pathways** | **Rule-Based Engine** | Maps risk tier (`Low`/`Medium`/`High`/`Urgent`) to curated clinical actions (`treatment.service.js`). |
| **Drug Interactions & Allergies** | **Knowledge-Base Rules** | Substring/pairwise matching against `drugs.json` (**15** curated drugs) and `drug_interactions.json` (**8** interaction rules). |
| **ADR Risk Profiling** | **Knowledge-Base Rules** | **ADR risk profiling from a curated knowledge base.** Uses drug category + patient age (`>= 65`), not an ML predictor. |
| **Clinical Narrative & PDF** | **LLM + Fallback / PDFKit** | `gemini-3.5-flash` (with offline template fallback) + 1-page A4 `PDFKit` report (`pdf.service.js`). |

---

## 4. Model Details & Evaluation (`/evaluation`)

- **Training Split:** `HAM10000` (10,015 images), split 85%/15% **grouped by `lesion_id`** to prevent data leakage.
- **External Held-Out Test Split:** Official **ISIC 2018 Task 3 Test Set** (`1,511` matched images, zero overlap with training).
- **Measured Results (`ConvNeXt-Small`, 300×300, 4× TTA on ISIC 2018 Test Set):**
  - **Test Accuracy:** `84.91%` (`0.8491`)
  - **Macro F1:** `0.7578` | **Weighted F1:** `0.8472`
  - **Macro ROC-AUC:** `0.9503`
  - **Malignant-Group Recall (Sensitivity):** `80.78%` (`0.8078`)
  - **Benign-Group Specificity:** `92.77%` (`0.9277`)
- Plots (`training_curves.png`, `confusion_matrix.png`, `roc_curves.png`, `calibration_curve.png`) are stored in [`evaluation/`](evaluation/).
- Reproduce evaluation using [`evaluation/evaluate_model.py`](evaluation/evaluate_model.py):
  ```powershell
  py -3.12 evaluation/evaluate_model.py --model-type both --test-csv "path/to/ISIC2018_Task3_Test_GroundTruth.csv" --test-img-dir "path/to/ISIC2018_Task3_Test_Images"
  ```

---

## 5. Known Limitations

1. **Synthetic Fusion Training Data:** Public dermoscopy datasets lack paired EHR clinical notes and medication histories; therefore, `fusion_head.pt` was trained on documented **SYNTHETIC** templates rather than real clinical EHR pairs.
2. **External Melanoma Recall:** On the external ISIC 2018 test set, Melanoma (`mel`) recall is `65.50%`, underscoring that AI predictions must never replace dermoscopy or histopathology.
3. **Curated Knowledge Base Size:** `drugs.json` currently covers 15 dermatology/systemic drugs and `drug_interactions.json` covers 8 interaction rules; it is not a full clinical formulary.
4. **Heuristic Risk Thresholds:** `risk_config.json` thresholds (`0.40`, `0.60`, `0.85`) are triage heuristics, not clinically validated.
5. **Simulated Seed Data:** Seeded patients in `backend/src/scripts/seed.js` are demonstration records and are tagged **`SIMULATED DATA`** in the UI and PDF reports.

---

## 6. Setup & Execution

### Prerequisites
- Node.js 18+ (tested on Node 22)
- Python 3.12 (with `tensorflow`, `torch`, `torchvision`, `transformers`, `fastapi`, `uvicorn`, `opencv-python-headless`, `pillow`, `numpy`, `scikit-learn`)
- MongoDB Atlas URI (or local MongoDB)

### 1. Backend (`:5000`)
```powershell
cd backend
npm install
# Configure backend/.env (see backend/.env.example)
npm run seed   # Optional: seeds 1 doctor + 5 SIMULATED DATA patients
npm start
```

### 2. AI Microservice (`:8000`)
```powershell
cd ai-service
py -3.12 -m pip install -r requirements.txt
py -3.12 train_fusion_head.py   # Generates models/fusion_head.pt (SYNTHETIC templates)
py -3.12 app.py
```

### 3. Frontend (`:5173`)
```powershell
cd frontend
npm install
npm run dev
```

### Running Tests
- **Backend:** `cd backend && npm test` (8 unit tests)
- **AI Service:** `cd ai-service && py -3.12 -m unittest test_ai_service.py -v` (3 unit tests)
- **Evaluation Pipeline:** `cd evaluation && py -3.12 -m unittest test_evaluate_model.py -v` (1 unit test)
