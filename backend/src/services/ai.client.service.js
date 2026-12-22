import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * Client to communicate with Python AI microservice (port 8000)
 */
export const callAiInference = async (imageBuffer, fileName, modelName = 'skin_models_mobilenetv2') => {
  const form = new FormData();
  form.append('file', imageBuffer, { filename: fileName || 'lesion.jpg' });
  form.append('model_name', modelName);

  const response = await axios.post(`${AI_SERVICE_URL}/predict`, form, {
    headers: {
      ...form.getHeaders(),
    },
    timeout: 30000,
  });

  return response.data;
};

export const callAiFusion = async (imageProb, notesText, medications, imageFeatures = null) => {
  try {
    const response = await axios.post(`${AI_SERVICE_URL}/fusion/evaluate`, {
      image_prob: imageProb,
      notes_text: notesText || '',
      medications: medications || [],
      image_features: imageFeatures || null,
    }, { timeout: 15000 });
    return response.data;
  } catch (err) {
    console.warn('AI Fusion service unavailable, using direct visual probability:', err.message);
    return null;
  }
};
