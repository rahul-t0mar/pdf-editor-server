import mongoose from "mongoose";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_DIR = process.env.VERCEL
  ? os.tmpdir()
  : path.resolve(__dirname, "../..");

const DATA_DIR = path.join(BASE_DIR, ".data");
const UPLOADS_DIR = path.join(BASE_DIR, "uploads");

let mongoConnected = false;

export function getStorageDirs() {
  for (const dir of [DATA_DIR, UPLOADS_DIR]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (err) {
      console.warn(`[DB] Could not create ${dir}: ${err.message}`);
    }
  }
  return { DATA_DIR, UPLOADS_DIR };
}

export async function connectDatabase() {
  getStorageDirs();
  const uri =
    process.env.MONGODB_URI ||
    (process.env.VERCEL ? null : "mongodb://127.0.0.1:27017/pdf_studio");

  if (!uri) {
    console.warn(
      "[DB] MONGODB_URI is not set. Using local JSON store fallback.",
    );
    mongoConnected = false;
    return false;
  }
  if (mongoose.connection.readyState === 1) {
    mongoConnected = true;
    return true;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log("[DB] Connected to MongoDB");
  } catch (err) {
    mongoConnected = false;
    console.warn(
      `[DB] MongoDB unavailable (${err.message}). Using local JSON store fallback at ${DATA_DIR}/store.json`,
    );
  }

  return mongoConnected;
}

export function isMongoReady() {
  return mongoConnected && mongoose.connection.readyState === 1;
}
