import mongoose from 'mongoose';
import dotenv from 'dotenv';
import axios from 'axios';
import FormData from 'form-data';

dotenv.config();

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const visitCol = mongoose.connection.collection('visits');
  const visits = await visitCol.find({ patient_id: new mongoose.Types.ObjectId('6ace74fc7ae10020d6615297') }).toArray();

  for (const v of visits) {
    if (v.lesion_image_path) {
      console.log('Evaluating visit:', v._id, v.lesion_image_path);
      const img = await axios.get(v.lesion_image_path, { responseType: 'arraybuffer' });
      const form = new FormData();
      form.append('file', Buffer.from(img.data), { filename: 'lesion.jpg' });
      const pred = await axios.post('http://localhost:8000/predict', form, { headers: form.getHeaders() });
      
      await visitCol.updateOne(
        { _id: v._id },
        {
          $set: {
            prediction: {
              label: pred.data.label,
              confidence: pred.data.confidence,
              raw_malignant_prob: pred.data.raw_malignant_prob,
              model_name: 'MobileNetV2',
            },
            lesion_metrics: pred.data.lesion_metrics,
            risk_level: pred.data.risk_level,
            gradcam_path: pred.data.gradcam_relative_path,
          },
        }
      );
      console.log('Result for visit', v._id, ':', pred.data.label, pred.data.lesion_metrics);
    }
  }
  console.log('Done updating Pratik visits.');
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
