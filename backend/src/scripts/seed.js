import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Doctor from '../models/Doctor.js';
import Patient from '../models/Patient.js';
import Visit from '../models/Visit.js';

dotenv.config();

const seedData = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    const uri = (!mongoUri || mongoUri.includes('<username>') || mongoUri.includes('<cluster-url>'))
      ? 'mongodb://localhost:27017/dermacare_ai'
      : mongoUri;

    console.log(`Connecting to database for seeding: ${uri.split('@').pop() || uri}`);
    await mongoose.connect(uri);

    // Clear existing records
    await Doctor.deleteMany({});
    await Patient.deleteMany({});
    await Visit.deleteMany({});
    console.log('🧹 Cleaned existing records.');

    // 1. Create Primary Doctor
    const doctor = await Doctor.create({
      name: 'Dr. Sarah Mitchell, MD',
      email: 'doctor@dermacare.com',
      password: 'Doctor@123',
      specialization: 'Cutaneous Oncology & Dermoscopy',
      clinic_name: 'Metro Dermatology & Skin Cancer Center',
      license_number: 'LIC-ONC-88421',
    });
    console.log(`👨‍⚕️ Seeded Doctor: ${doctor.name} (${doctor.email} / Doctor@123)`);

    // 2. Define 5 clinical dummy patients
    const patientData = [
      {
        name: 'Eleanor Vance',
        age: 62,
        sex: 'female',
        contact: '+1-555-0142',
        allergies: ['Penicillin', 'Sulfa drugs'],
        medical_history: 'Family history of melanoma (maternal grandfather). Dysplastic nevus syndrome.',
        fitzpatrick_skin_type: 'Type II',
        visits: [
          {
            monthsAgo: 6,
            body_location: 'Right Upper Shoulder',
            clinical_notes: 'Asymmetric pigmented macule, 4mm diameter, irregular border noticed by patient during shower.',
            medications: ['Lisinopril 10mg', 'Atorvastatin 20mg'],
            prediction: { label: 'Benign', confidence: 0.88, raw_malignant_prob: 0.12, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Dermoscopic surveillance at 3-month interval; strict sun protection (SPF 50+).',
            status: 'completed',
          },
          {
            monthsAgo: 3,
            body_location: 'Right Upper Shoulder',
            clinical_notes: 'Follow-up exam. Slight enlargement noted from 4mm to 5.2mm. Pigment darkening in superior quadrant.',
            medications: ['Lisinopril 10mg', 'Atorvastatin 20mg'],
            prediction: { label: 'Inconclusive', confidence: 0.54, raw_malignant_prob: 0.54, model_name: 'MobileNetV2' },
            risk_level: 'Medium',
            treatment_suggestion: 'High-resolution dermoscopy and baseline digital epiluminescence imaging. Short-term 8-week monitoring.',
            status: 'completed',
          },
          {
            monthsAgo: 0,
            body_location: 'Right Upper Shoulder',
            clinical_notes: 'Patient reports mild pruritus. Lesion border has become distinctly notched. Focal black pigmentation.',
            medications: ['Lisinopril 10mg', 'Atorvastatin 20mg'],
            prediction: { label: 'Malignant', confidence: 0.91, raw_malignant_prob: 0.91, model_name: 'MobileNetV2' },
            risk_level: 'Urgent',
            treatment_suggestion: 'Urgent diagnostic punch/excisional biopsy with 2mm margin. Surgical oncology consult.',
            status: 'completed',
          },
        ],
      },
      {
        name: 'Marcus Sterling',
        age: 48,
        sex: 'male',
        contact: '+1-555-0177',
        allergies: ['Aspirin', 'NSAIDs'],
        medical_history: 'Significant outdoor occupational UV exposure (construction superintendent for 25 years).',
        fitzpatrick_skin_type: 'Type I',
        visits: [
          {
            monthsAgo: 9,
            body_location: 'Left Malar Cheek',
            clinical_notes: 'Pearly erythematous papule with telangiectasia on left cheek. Easily bleeds upon minor trauma.',
            medications: ['Metoprolol 50mg'],
            prediction: { label: 'Malignant', confidence: 0.87, raw_malignant_prob: 0.87, model_name: 'MobileNetV2' },
            risk_level: 'High',
            treatment_suggestion: 'Shave biopsy indicated to rule out Basal Cell Carcinoma (BCC). Consider Mohs micrographic surgery.',
            status: 'completed',
          },
          {
            monthsAgo: 5,
            body_location: 'Left Malar Cheek',
            clinical_notes: 'Post-biopsy evaluation. Lesion persistent with ulceration central crusting.',
            medications: ['Metoprolol 50mg'],
            prediction: { label: 'Malignant', confidence: 0.94, raw_malignant_prob: 0.94, model_name: 'MobileNetV2' },
            risk_level: 'Urgent',
            treatment_suggestion: 'Scheduled for Mohs micrographic surgery. Pre-operative assessment completed.',
            status: 'completed',
          },
          {
            monthsAgo: 2,
            body_location: 'Left Malar Cheek (Post-Op Site)',
            clinical_notes: '6-week post-Mohs surgical review. Clean margins confirmed on histopathology. Surgical site healing well.',
            medications: ['Metoprolol 50mg'],
            prediction: { label: 'Benign', confidence: 0.92, raw_malignant_prob: 0.08, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Silicone gel scar therapy, quarterly skin cancer screening protocol.',
            status: 'completed',
          },
          {
            monthsAgo: 0,
            body_location: 'Left Malar Cheek (Post-Op Site)',
            clinical_notes: 'Routine full body check. Surgical scar stable, no recurrence, no regional lymphadenopathy.',
            medications: ['Metoprolol 50mg'],
            prediction: { label: 'Benign', confidence: 0.96, raw_malignant_prob: 0.04, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Continue annual full-body cutaneous examination.',
            status: 'completed',
          },
        ],
      },
      {
        name: 'Sophia Chen',
        age: 34,
        sex: 'female',
        contact: '+1-555-0219',
        allergies: [],
        medical_history: 'No previous skin malignancies. Multiple congenital nevi across trunk.',
        fitzpatrick_skin_type: 'Type III',
        visits: [
          {
            monthsAgo: 7,
            body_location: 'Mid-Back (Interscapular)',
            clinical_notes: 'Uniform brown nevus, 3mm diameter, smooth regular borders, regular network pattern on dermoscopy.',
            medications: ['Oral Contraceptive Pill'],
            prediction: { label: 'Benign', confidence: 0.95, raw_malignant_prob: 0.05, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Routine annual dermoscopic review.',
            status: 'completed',
          },
          {
            monthsAgo: 4,
            body_location: 'Mid-Back (Interscapular)',
            clinical_notes: 'Stable appearance. No color variation, no symmetry changes compared to baseline photograph.',
            medications: ['Oral Contraceptive Pill'],
            prediction: { label: 'Benign', confidence: 0.93, raw_malignant_prob: 0.07, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Continue routine surveillance; patient instructed on ABCDE self-examination.',
            status: 'completed',
          },
          {
            monthsAgo: 0,
            body_location: 'Mid-Back (Interscapular)',
            clinical_notes: 'Annual follow-up. Lesion completely stable. Homogeneous pigment network intact.',
            medications: ['Oral Contraceptive Pill'],
            prediction: { label: 'Benign', confidence: 0.95, raw_malignant_prob: 0.05, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Re-evaluate in 12 months.',
            status: 'completed',
          },
        ],
      },
      {
        name: 'Arthur Pendelton',
        age: 71,
        sex: 'male',
        contact: '+1-555-0391',
        allergies: ['Latex', 'Ciprofloxacin'],
        medical_history: 'Hypertension, Type 2 Diabetes, previous Squamous Cell Carcinoma (SCC) excised from scalp in 2022.',
        fitzpatrick_skin_type: 'Type II',
        visits: [
          {
            monthsAgo: 8,
            body_location: 'Dorsum of Right Hand',
            clinical_notes: 'Hyperkeratotic rough scaly plaque on sun-damaged hand skin. Erythematous base with slight induration.',
            medications: ['Metformin 500mg', 'Amlodipine 5mg', 'Glipizide 5mg'],
            prediction: { label: 'Inconclusive', confidence: 0.58, raw_malignant_prob: 0.58, model_name: 'MobileNetV2' },
            risk_level: 'Medium',
            treatment_suggestion: 'Cryotherapy with liquid nitrogen vs topical 5-Fluorouracil (5-FU). Monitor for resolution.',
            status: 'completed',
          },
          {
            monthsAgo: 4,
            body_location: 'Dorsum of Right Hand',
            clinical_notes: 'Post-cryotherapy. Keratotic lesion recurs with increased hyperkeratotic horn formation.',
            medications: ['Metformin 500mg', 'Amlodipine 5mg', 'Glipizide 5mg'],
            prediction: { label: 'Malignant', confidence: 0.79, raw_malignant_prob: 0.79, model_name: 'MobileNetV2' },
            risk_level: 'High',
            treatment_suggestion: 'Diagnostic punch biopsy to evaluate for invasive Squamous Cell Carcinoma (SCC).',
            status: 'completed',
          },
          {
            monthsAgo: 1,
            body_location: 'Dorsum of Right Hand',
            clinical_notes: 'Histopathology confirmed well-differentiated invasive SCC. Lesion marked for complete wide local excision.',
            medications: ['Metformin 500mg', 'Amlodipine 5mg', 'Glipizide 5mg'],
            prediction: { label: 'Malignant', confidence: 0.88, raw_malignant_prob: 0.88, model_name: 'MobileNetV2' },
            risk_level: 'Urgent',
            treatment_suggestion: 'Surgical excision with 4mm peripheral clear margins scheduled.',
            status: 'completed',
          },
        ],
      },
      {
        name: 'Rachel Rivera',
        age: 29,
        sex: 'female',
        contact: '+1-555-0834',
        allergies: ['Cephalosporins'],
        medical_history: 'Indoor tanning bed use during teenage years. Fair skin, light brown hair.',
        fitzpatrick_skin_type: 'Type II',
        visits: [
          {
            monthsAgo: 5,
            body_location: 'Lateral Left Calf',
            clinical_notes: 'Dark pigmented macule, 3mm, smooth contours, reticular pattern on dermoscopy.',
            medications: ['Multivitamins'],
            prediction: { label: 'Benign', confidence: 0.89, raw_malignant_prob: 0.11, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Baseline photography stored. Routine follow-up.',
            status: 'completed',
          },
          {
            monthsAgo: 2,
            body_location: 'Lateral Left Calf',
            clinical_notes: 'Lesion unchanged. Dermoscopic inspection shows regular reticular network with light brown central pigment.',
            medications: ['Multivitamins'],
            prediction: { label: 'Benign', confidence: 0.91, raw_malignant_prob: 0.09, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Reassurance given. Routine surveillance.',
            status: 'completed',
          },
          {
            monthsAgo: 0,
            body_location: 'Lateral Left Calf',
            clinical_notes: 'Routine visit. Lesion completely quiescent. Dimensions and pigmentation strictly preserved.',
            medications: ['Multivitamins'],
            prediction: { label: 'Benign', confidence: 0.94, raw_malignant_prob: 0.06, model_name: 'MobileNetV2' },
            risk_level: 'Low',
            treatment_suggestion: 'Annual clinical review protocol.',
            status: 'completed',
          },
        ],
      },
    ];

    // 3. Insert patients and their chronological visits
    for (const p of patientData) {
      const visits = p.visits;
      delete p.visits;

      const patient = await Patient.create({
        ...p,
        is_simulated: true,
        doctor_id: doctor._id,
      });

      for (const v of visits) {
        const visitDate = new Date();
        visitDate.setMonth(visitDate.getMonth() - v.monthsAgo);
        delete v.monthsAgo;

        await Visit.create({
          ...v,
          patient_id: patient._id,
          doctor_id: doctor._id,
          date: visitDate,
          doctor_notes: `Clinical note verified by ${doctor.name}.`,
          lesion_image_path: `/uploads/lesions/sample_${patient.name.toLowerCase().split(' ')[0]}_${v.body_location.replace(/\s+/g, '_').toLowerCase()}.jpg`,
        });
      }
      console.log(`👤 Patient created: ${patient.name} (${visits.length} visits recorded)`);
    }

    console.log('\n✨ Database seeding completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  }
};

seedData();
