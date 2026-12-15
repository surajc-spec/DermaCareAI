import mongoose from 'mongoose';

const drugAlertSchema = new mongoose.Schema(
  {
    drug: { type: String, required: true },
    severity: { type: String, enum: ['minor', 'moderate', 'major'], required: true },
    reason: { type: String, required: true },
  },
  { _id: false }
);

const predictionSchema = new mongoose.Schema(
  {
    label: { type: String, enum: ['Benign', 'Malignant', 'Inconclusive'], required: true },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    raw_malignant_prob: { type: Number, min: 0, max: 1 },
    model_name: { type: String, default: 'MobileNetV2 / CNN' },
  },
  { _id: false }
);

const lesionMetricsSchema = new mongoose.Schema(
  {
    area_pixels: { type: Number, default: 0 },
    area_percentage: { type: Number, default: 0 },
    estimated_diameter_mm: { type: Number, default: 0 }, // calibrated at 10x dermoscopy (~0.05 mm/px on 224x224 field of ~12mm)
    asymmetry_index: { type: Number, default: 0 },
    border_irregularity: { type: String, default: 'regular' },
  },
  { _id: false }
);

const visitSchema = new mongoose.Schema(
  {
    patient_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    body_location: {
      type: String,
      required: [true, 'Body location is required (e.g., Upper Back, Left Forearm)'],
      trim: true,
    },
    lesion_image_path: {
      type: String,
      default: null,
    },
    gradcam_path: {
      type: String,
      default: null,
    },
    lesion_metrics: {
      type: lesionMetricsSchema,
      default: () => ({
        area_pixels: 0,
        area_percentage: 0,
        estimated_diameter_mm: 0,
        asymmetry_index: 0,
        border_irregularity: 'regular',
      }),
    },
    clinical_notes: {
      type: String,
      default: '',
    },
    medications: {
      type: [String],
      default: [],
    },
    prediction: {
      type: predictionSchema,
      default: null,
    },
    multiclass_prediction: {
      type: {
        predicted_code: { type: String },
        predicted_name: { type: String },
        confidence: { type: Number },
        is_malignant_subtype: { type: Boolean },
        malignant_group_prob: { type: Number },
        top_3: [
          {
            code: String,
            name: String,
            is_malignant_subtype: Boolean,
            probability: Number,
          },
        ],
        all_probabilities: { type: mongoose.Schema.Types.Mixed },
        model_name: { type: String },
      },
      default: null,
    },
    risk_level: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent', null],
      default: null,
    },
    treatment_suggestion: {
      type: String,
      default: null,
    },
    drug_alerts: {
      type: [drugAlertSchema],
      default: [],
    },
    ai_summary: {
      type: String,
      default: null,
    },
    doctor_notes: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['scheduled', 'in_progress', 'completed'],
      default: 'completed',
    },
    report_pdf_path: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Visit', visitSchema);
