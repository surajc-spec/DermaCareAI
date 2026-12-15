import ImageKit from 'imagekit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_ROOT = path.join(__dirname, '../../uploads');

let imagekitInstance = null;

const isImageKitConfigured = () => {
  const pub = process.env.IMAGEKIT_PUBLIC_KEY;
  const priv = process.env.IMAGEKIT_PRIVATE_KEY;
  const endpoint = process.env.IMAGEKIT_URL_ENDPOINT;
  return pub && priv && endpoint && 
         !pub.includes('your_') && 
         !priv.includes('your_') && 
         !endpoint.includes('your_');
};

const getImageKit = () => {
  if (!imagekitInstance && isImageKitConfigured()) {
    imagekitInstance = new ImageKit({
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
    });
  }
  return imagekitInstance;
};

/**
 * Storage service: Uploads to ImageKit if keys are present;
 * otherwise safely stores locally in /uploads directory.
 */
export const uploadFile = async (fileBuffer, originalName, folder = 'lesions') => {
  const ext = path.extname(originalName) || '.jpg';
  const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}${ext}`;

  if (isImageKitConfigured()) {
    try {
      const ik = getImageKit();
      const response = await ik.upload({
        file: fileBuffer,
        fileName: fileName,
        folder: `/dermacare/${folder}`,
      });
      return {
        url: response.url,
        fileId: response.fileId,
        storage: 'imagekit'
      };
    } catch (err) {
      console.warn('⚠️ ImageKit upload failed, falling back to local disk:', err.message);
    }
  }

  // Local fallback
  const targetDir = path.join(UPLOAD_ROOT, folder);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const filePath = path.join(targetDir, fileName);
  await fs.promises.writeFile(filePath, fileBuffer);

  return {
    url: `/uploads/${folder}/${fileName}`,
    fileId: fileName,
    storage: 'local'
  };
};

/**
 * Delete a file by fileId or relative path
 */
export const deleteFile = async (fileId, folder = 'lesions') => {
  if (isImageKitConfigured() && !fileId.startsWith('/')) {
    try {
      const ik = getImageKit();
      await ik.deleteFile(fileId);
      return true;
    } catch (err) {
      console.warn('⚠️ ImageKit delete error:', err.message);
    }
  }

  // Local fallback
  try {
    const filePath = path.join(UPLOAD_ROOT, folder, path.basename(fileId));
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
    return true;
  } catch (err) {
    console.error('Local file delete error:', err.message);
    return false;
  }
};
