import express from 'express';
import { registerDoctor, loginDoctor, getDoctorProfile } from '../controllers/auth.controller.js';
import { protectDoctor } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', registerDoctor);
router.post('/login', loginDoctor);
router.get('/me', protectDoctor, getDoctorProfile);

export default router;
