import mongoose from 'mongoose';

export const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri || uri.includes('<username>') || uri.includes('<cluster-url>')) {
      console.warn('⚠️  MONGODB_URI in .env contains placeholder credentials.');
      console.warn('👉 Attempting connection to local MongoDB fallback (mongodb://localhost:27017/dermacare_ai)...');
      
      const conn = await mongoose.connect('mongodb://localhost:27017/dermacare_ai', {
        serverSelectionTimeoutMS: 4000
      });
      console.log(`Connected to Local MongoDB: ${conn.connection.host}`);
      return;
    }

    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`Connected to MongoDB Atlas: ${conn.connection.host}`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    console.error('Note: Update MONGODB_URI in backend/.env with your valid connection string.');
  }
};
