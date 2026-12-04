import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../.data');
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

let mongoConnected = false;

export function getStorageDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  return { DATA_DIR, UPLOADS_DIR };
}

export async function connectDatabase() {
  getStorageDirs();
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pdf_studio';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    mongoConnected = true;
    console.log(`[DB] Connected to MongoDB at ${uri}`);
  } catch (err) {
    mongoConnected = false;
    console.warn(
      `[DB] MongoDB unavailable (${err.message}). Using local JSON store fallback at ${DATA_DIR}/store.json`
    );
  }

  return mongoConnected;
}

export function isMongoReady() {
  return mongoConnected && mongoose.connection.readyState === 1;
}
