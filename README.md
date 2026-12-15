# DermaCare AI — Multi-Modal Clinical Decision Support System

DermaCare AI is an enterprise-grade clinical decision support platform designed exclusively for dermatologists and cutaneous oncologists. It combines trained deep-learning skin lesion classifiers, Grad-CAM visual interpretability, longitudinal progression tracking, BioBERT multi-modal fusion, rule-based pharmacovigilance, Gemini clinical explanation narratives, and automated PDF clinical reporting.

> **CRITICAL LEGAL NOTICE:** DermaCare AI is a Clinical Decision Support System (CDSS) intended solely to assist licensed physicians. It is not a definitive diagnostic device or substitute for clinical judgment, dermatoscopic examination, and histopathological correlation.

---

## Architecture Overview

```
                      +---------------------------------------+
                      |       Dermatologist Web Portal        |
                      |   React 19 + Vite + Tailwind CSS      |
                      +-------------------+-------------------+
                                          |
                                    HTTPS / REST
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                           MERN API Backend (Port 5000)                            |
|-----------------------------------------------------------------------------------|
| - Node.js & Express.js (Modular architecture)                                     |
| - JWT Clinician Authentication (Doctor logins, Bcrypt)                             |
| - MongoDB Atlas Cloud Cluster (Patients, Visits, Consultations)                   |
| - ImageKit Cloud Storage abstraction (Local disk fallback)                        |
| - Longitudinal Progression Engine (Rule-based velocity & risk shifts)             |
| - Pharmacovigilance & Drug Interaction Engine (Curated DrugBank rules & ADRs)     |
| - Google Gemini 1.5 Flash Narrative Engine (Plain-language clinical summaries)    |
| - Professional PDF Report Generator (ReportLab / PDFKit with clinic branding)     |
+--------------------------+--------------------------------------------------------+
                           | Internal HTTP
                           v
+-----------------------------------------------------------------------------------+
|                      Python AI Microservice (Port 8000)                           |
|-----------------------------------------------------------------------------------|
| - FastAPI Server                                                                  |
| - Pre-trained TensorFlow/Keras .h5 Classifier (Frozen MobileNetV2 / CNN)          |
| - Grad-CAM Activation Heatmap Overlay Generator                                   |
| - Uncertainty Boundary Handler (40-60% Equivocal / Specialist review)             |
| - Multi-Modal Fusion Layer (Visual tensors + BioBERT semantic text + Drug flags)   |
+-----------------------------------------------------------------------------------+
```

---

## Project Structure

```
skin cancer/
├── ai-service/                         # Python AI Microservice (Port 8000)
│   ├── models/                         # Trained .h5 model files
│   │   ├── skin_models_mobilenetv2.h5
│   │   ├── skin_models_custom_cnn.h5
│   │   └── skin_models_vgg19.h5
│   ├── app.py                          # FastAPI inference & Grad-CAM endpoints
│   ├── heatmaps/                       # Generated Grad-CAM saliency maps
│   └── requirements.txt
│
├── backend/                            # Node.js/Express Backend (Port 5000)
│   ├── src/
│   │   ├── config/db.js                # MongoDB Atlas connection
│   │   ├── models/                     # Doctor.js, Patient.js, Visit.js
│   │   ├── controllers/                # auth, patient, visit controllers
│   │   ├── routes/                     # auth, patient, visit routes
│   │   ├── middleware/                 # auth.js (JWT), upload.js (Multer)
│   │   ├── services/
│   │   │   ├── storage.service.js      # ImageKit cloud upload with local fallback
│   │   │   ├── progression.service.js  # Rule-based longitudinal progression
│   │   │   ├── treatment.service.js    # Clinical pathways & Drug safety checker
│   │   │   ├── gemini.service.js       # Google Gemini clinical narrative
│   │   │   ├── pdf.service.js          # Clinical PDF report generator
│   │   │   └── ai.client.service.js    # Internal HTTP bridge to ai-service
│   │   ├── data/                       # drugs.json & drug_interactions.json
│   │   ├── scripts/seed.js             # 5 Dummy patients & longitudinal visits
│   │   └── tests/                      # Unit tests for clinical logic
│   ├── uploads/                        # Local uploads fallback directory
│   ├── .env                            # Environment configuration
│   └── package.json
│
└── frontend/                           # React + Vite + Tailwind (Port 5173)
    ├── src/
    │   ├── Pages/
    │   │   ├── LoginPage.jsx           # Clinician JWT authentication
    │   │   ├── DashboardPage.jsx       # Patient registry, filters, risk tiers
    │   │   └── PatientDetailPage.jsx   # Longitudinal trends, Grad-CAM, PDF report
    │   ├── Components/
    │   │   ├── ClinicalBadges.jsx      # Color-coded risk & trend indicators
    │   │   ├── MalignancyTrendChart.jsx # Recharts trajectory curve
    │   │   └── LesionComparisonViewer.jsx # Side-by-side prior vs current dermoscopy
    │   ├── services/api.js             # Axios client with JWT interceptor
    │   ├── App.jsx                     # Protected routing configuration
    │   └── main.jsx
    ├── tailwind.config.js              # Centralized clinical color palette
    └── package.json
```

---

## Local Setup & Execution Guide

### 1. Database & Cloud Services
The system is configured with live cloud integrations:
- **MongoDB Atlas:** Connected to your dedicated cloud database cluster.
- **ImageKit:** Connected to your cloud endpoint (`https://ik.imagekit.io/iamsurajsc`).

### 2. Run the Node.js Express Backend
Open a terminal:
```powershell
cd "c:\Projects\skin cancer\backend"
npm run seed     # (Optional) Re-seed 5 multi-visit clinical patients
npm run dev      # Starts on http://localhost:5000
```

### 3. Run the Python AI Microservice
Open a second terminal:
```powershell
cd "c:\Projects\skin cancer\ai-service"
.\venv\Scripts\Activate.ps1
python app.py    # Starts on http://localhost:8000
```

### 4. Run the React Frontend
Open a third terminal:
```powershell
cd "c:\Projects\skin cancer\frontend"
npm run dev      # Starts on http://localhost:5173
```

---

## Clinician Credentials
- **Email:** `doctor@dermacare.com`
- **Password:** `Doctor@123`
- **Role:** Cutaneous Oncology & Dermoscopy Specialist

---

## Testing & Verification
Execute the automated unit test suite verifying longitudinal progression trends and drug interaction safety logic:
```powershell
cd "c:\Projects\skin cancer\backend"
npm test
```
All unit tests pass with 100% assertions covering:
- Malignancy probability escalation detection (`DETERIORATING` trend).
- Malignancy probability decline detection (`IMPROVING` trend).
- Quiescent boundary threshold (`STABLE` trend).
- Drug-drug interaction flagging (`5-FU + Warfarin` major severity).
- Allergy contraindication screening (`Aspirin` allergy conflict).
- Standard clinical pathway recommendations.
