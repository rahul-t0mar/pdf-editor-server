import express from 'express';
import { isMongoReady } from '../config/db.js';
import { updateDeviceWorkspaceName } from '../services/storeService.js';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    deviceId: req.deviceId,
    workspaceName: req.deviceAccount.workspaceName,
    isNewDevice: req.deviceAccount.isNew,
    storageMode: isMongoReady() ? 'mongodb' : 'local-fallback',
    createdAt: req.deviceAccount.createdAt,
    lastActiveAt: req.deviceAccount.lastActiveAt,
  });
});

router.patch('/', async (req, res, next) => {
  try {
    const { workspaceName } = req.body || {};
    const updated = await updateDeviceWorkspaceName(req.deviceId, workspaceName);
    res.json({
      deviceId: req.deviceId,
      workspaceName: updated?.workspaceName || req.deviceAccount.workspaceName,
      storageMode: isMongoReady() ? 'mongodb' : 'local-fallback',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
