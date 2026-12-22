import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Patient name is required'],
      trim: true,
    },
    age: {
      type: Number,
      required: [true, 'Age is required'],
      min: 0,
      max: 130,
    },
    sex: {
      type: String,
      enum: ['male', 'female', 'other'],
      required: true,
    },
    contact: {
      type: String,
      required: [true, 'Contact number is required'],
      trim: true,
    },
    allergies: {
      type: [String],
      default: [],
    },
    medical_history: {
      type: String,
      default: '',
    },
    fitzpatrick_skin_type: {
      type: String,
      enum: ['Type I', 'Type II', 'Type III', 'Type IV', 'Type V', 'Type VI', 'Unknown'],
      default: 'Unknown',
    },
    is_simulated: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Patient', patientSchema);
