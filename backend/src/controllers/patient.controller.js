import Patient from '../models/Patient.js';
import Visit from '../models/Visit.js';
import { calculateProgressionTrend } from '../services/progression.service.js';

// @desc    Get all patients under logged-in doctor
// @route   GET /api/patients
// @access  Private
export const getPatients = async (req, res) => {
  try {
    const { search } = req.query;
    let query = { doctor_id: req.doctor._id };

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const patients = await Patient.find(query).sort({ updatedAt: -1 });

    const patientsWithStats = await Promise.all(
      patients.map(async (patient) => {
        const visitCount = await Visit.countDocuments({ patient_id: patient._id });
        const latestVisit = await Visit.findOne({ patient_id: patient._id })
          .sort({ date: -1 })
          .select('risk_level prediction date lesion_image_path');

        return {
          ...patient.toObject(),
          visitCount,
          latestVisit: latestVisit || null,
        };
      })
    );

    res.json(patientsWithStats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single patient by ID with full visits history
// @route   GET /api/patients/:id
// @access  Private
export const getPatientById = async (req, res) => {
  try {
    const patient = await Patient.findOne({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    });

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    const visits = await Visit.find({ patient_id: patient._id }).sort({ date: 1 });
    const progression = calculateProgressionTrend(visits);

    res.json({
      patient,
      visits,
      progression,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create a new patient
// @route   POST /api/patients
// @access  Private
export const createPatient = async (req, res) => {
  try {
    const { name, age, sex, contact, allergies, medical_history, fitzpatrick_skin_type } = req.body;

    const patient = await Patient.create({
      doctor_id: req.doctor._id,
      name,
      age,
      sex,
      contact,
      allergies: allergies || [],
      medical_history: medical_history || '',
      fitzpatrick_skin_type: fitzpatrick_skin_type || 'Unknown',
    });

    res.status(201).json(patient);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update patient details
// @route   PUT /api/patients/:id
// @access  Private
export const updatePatient = async (req, res) => {
  try {
    const patient = await Patient.findOneAndUpdate(
      { _id: req.params.id, doctor_id: req.doctor._id },
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    res.json(patient);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete patient & cascade delete visits
// @route   DELETE /api/patients/:id
// @access  Private
export const deletePatient = async (req, res) => {
  try {
    const patient = await Patient.findOneAndDelete({
      _id: req.params.id,
      doctor_id: req.doctor._id,
    });

    if (!patient) {
      return res.status(404).json({ message: 'Patient not found' });
    }

    await Visit.deleteMany({ patient_id: req.params.id });

    res.json({ message: 'Patient and associated visit records deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
