import express from 'express';
import {
  getPatientVisits,
  getVisitById,
  createVisit,
  uploadVisitImage,
  analyzeVisitLesion,
  generateAiReport,
  generatePdf,
  updateVisit,
  deleteVisit,
} from '../controllers/visit.controller.js';
import { protectDoctor } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(protectDoctor); // All clinical routes require verified doctor JWT

router.route('/')
  .post(createVisit);

router.get('/patient/:patientId', getPatientVisits);

router.route('/:id')
  .get(getVisitById)
  .put(updateVisit)
  .delete(deleteVisit);

router.post('/:id/upload-image', upload.single('image'), uploadVisitImage);
router.post('/:id/analyze', upload.single('image'), analyzeVisitLesion);
router.post('/:id/generate-ai-summary', generateAiReport);
router.post('/:id/generate-pdf', generatePdf);

export default router;
