import Doctor from '../models/Doctor.js';
import { generateToken } from '../middleware/auth.js';

// @desc    Register a new doctor
// @route   POST /api/auth/register
// @access  Public
export const registerDoctor = async (req, res) => {
  try {
    const { name, email, password, specialization, clinic_name, license_number } = req.body;

    const doctorExists = await Doctor.findOne({ email });
    if (doctorExists) {
      return res.status(400).json({ message: 'A doctor with this email is already registered' });
    }

    const doctor = await Doctor.create({
      name,
      email,
      password,
      specialization,
      clinic_name,
      license_number,
    });

    res.status(201).json({
      doctor_id: doctor._id,
      name: doctor.name,
      email: doctor.email,
      specialization: doctor.specialization,
      clinic_name: doctor.clinic_name,
      token: generateToken(doctor._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Authenticate doctor & get token
// @route   POST /api/auth/login
// @access  Public
export const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password' });
    }

    const doctor = await Doctor.findOne({ email });
    if (!doctor || !(await doctor.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    res.json({
      doctor_id: doctor._id,
      name: doctor.name,
      email: doctor.email,
      specialization: doctor.specialization,
      clinic_name: doctor.clinic_name,
      license_number: doctor.license_number,
      token: generateToken(doctor._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get current doctor profile
// @route   GET /api/auth/me
// @access  Private
export const getDoctorProfile = async (req, res) => {
  res.json({
    doctor_id: req.doctor._id,
    name: req.doctor.name,
    email: req.doctor.email,
    specialization: req.doctor.specialization,
    clinic_name: req.doctor.clinic_name,
    license_number: req.doctor.license_number,
  });
};
