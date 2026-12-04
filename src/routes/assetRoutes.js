import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { getStorageDirs } from '../config/db.js';
import {
  createAsset,
  deleteAsset,
  listAssetsByDevice,
} from '../services/storeService.js';

const router = express.Router();
const { UPLOADS_DIR } = getStorageDirs();

function ensureDeviceDir(deviceId) {
  const dir = path.join(UPLOADS_DIR, deviceId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    cb(null, ensureDeviceDir(req.deviceId));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.get('/', async (req, res, next) => {
  try {
    const kind = req.query.kind || null;
    const assets = await listAssetsByDevice(req.deviceId, kind);
    res.json({ assets });
  } catch (err) {
    next(err);
  }
});

// Upload multipart file (images)
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (req.file) {
      const assetId = uuidv4();
      const url = `/api/assets/file/${req.deviceId}/${req.file.filename}`;
      const asset = await createAsset({
        assetId,
        deviceId: req.deviceId,
        name: req.file.originalname || 'Uploaded Image',
        mimeType: req.file.mimetype || 'image/png',
        kind: req.body?.kind || 'image',
        filename: req.file.filename,
        url,
      });
      return res.status(201).json({ asset });
    }

    // Or JSON base64 upload (signatures / rendered PDF page canvases)
    const { dataUrl, name, kind } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'No file or dataUrl provided' });
    }
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Invalid image dataUrl' });
    }
    const mimeType = match[1];
    const ext = mimeType.includes('jpeg') ? '.jpg' : '.png';
    const filename = `${uuidv4()}${ext}`;
    const dir = ensureDeviceDir(req.deviceId);
    fs.writeFileSync(path.join(dir, filename), Buffer.from(match[2], 'base64'));

    const assetId = uuidv4();
    const url = `/api/assets/file/${req.deviceId}/${filename}`;
    const asset = await createAsset({
      assetId,
      deviceId: req.deviceId,
      name: name || 'Asset',
      mimeType,
      kind: kind || 'image',
      filename,
      url,
    });
    res.status(201).json({ asset });
  } catch (err) {
    next(err);
  }
});

router.get('/file/:deviceId/:filename', (req, res) => {
  const { deviceId, filename } = req.params;
  if (deviceId !== req.deviceId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const safeFilename = path.basename(filename);
  const fullPath = path.join(UPLOADS_DIR, deviceId, safeFilename);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Asset file not found' });
  }
  res.sendFile(fullPath);
});

router.delete('/:id', async (req, res, next) => {
  try {
    const removed = await deleteAsset(req.deviceId, req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    const fullPath = path.join(UPLOADS_DIR, req.deviceId, removed.filename);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
