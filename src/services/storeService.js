import fs from 'fs';
import path from 'path';
import { getStorageDirs, isMongoReady } from '../config/db.js';
import { DeviceAccount } from '../models/DeviceAccount.js';
import { PdfDocument } from '../models/PdfDocument.js';
import { Asset } from '../models/Asset.js';

const { DATA_DIR } = getStorageDirs();
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function readLocalStore() {
  if (!fs.existsSync(STORE_PATH)) {
    const initial = { devices: {}, documents: {}, assets: {} };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    return { devices: {}, documents: {}, assets: {} };
  }
}

function writeLocalStore(data) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2));
}

export async function getOrCreateDeviceAccount(deviceId, userAgent = '') {
  const shortTag = deviceId.slice(0, 4).toUpperCase();
  const defaultName = `Device Studio #${shortTag}`;
  const now = new Date();

  if (isMongoReady()) {
    let account = await DeviceAccount.findOne({ deviceId }).lean();
    if (!account) {
      account = await DeviceAccount.create({
        deviceId,
        workspaceName: defaultName,
        userAgent,
        lastActiveAt: now,
      });
      return account.toObject();
    }
    await DeviceAccount.updateOne(
      { deviceId },
      { $set: { lastActiveAt: now, userAgent } }
    );
    return { ...account, lastActiveAt: now };
  }

  const store = readLocalStore();
  if (!store.devices[deviceId]) {
    store.devices[deviceId] = {
      deviceId,
      workspaceName: defaultName,
      userAgent,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      lastActiveAt: now.toISOString(),
    };
  } else {
    store.devices[deviceId].lastActiveAt = now.toISOString();
    store.devices[deviceId].updatedAt = now.toISOString();
    if (userAgent) store.devices[deviceId].userAgent = userAgent;
  }
  writeLocalStore(store);
  return store.devices[deviceId];
}

export async function updateDeviceWorkspaceName(deviceId, workspaceName) {
  const cleanName = String(workspaceName || '').trim().slice(0, 60) || 'My PDF Studio';
  if (isMongoReady()) {
    return DeviceAccount.findOneAndUpdate(
      { deviceId },
      { $set: { workspaceName: cleanName, lastActiveAt: new Date() } },
      { new: true }
    ).lean();
  }
  const store = readLocalStore();
  if (store.devices[deviceId]) {
    store.devices[deviceId].workspaceName = cleanName;
    store.devices[deviceId].updatedAt = new Date().toISOString();
    writeLocalStore(store);
    return store.devices[deviceId];
  }
  return null;
}

export async function listDocumentsByDevice(deviceId) {
  if (isMongoReady()) {
    return PdfDocument.find({ deviceId })
      .sort({ updatedAt: -1 })
      .select('docId deviceId title sourceType thumbnailDataUrl createdAt updatedAt pages')
      .lean();
  }
  const store = readLocalStore();
  return Object.values(store.documents)
    .filter((d) => d.deviceId === deviceId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getDocumentById(deviceId, docId) {
  if (isMongoReady()) {
    return PdfDocument.findOne({ docId, deviceId }).lean();
  }
  const store = readLocalStore();
  const doc = store.documents[docId];
  if (!doc || doc.deviceId !== deviceId) return null;
  return doc;
}

export async function createDocument(docData) {
  const now = new Date();
  if (isMongoReady()) {
    const created = await PdfDocument.create(docData);
    return created.toObject();
  }
  const store = readLocalStore();
  const record = {
    ...docData,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  store.documents[docData.docId] = record;
  writeLocalStore(store);
  return record;
}

export async function updateDocument(deviceId, docId, patch) {
  const now = new Date();
  const safePatch = {};
  if (typeof patch.title === 'string') {
    safePatch.title = patch.title.trim().slice(0, 140) || 'Untitled PDF Design';
  }
  if (Array.isArray(patch.pages)) {
    safePatch.pages = patch.pages;
  }
  if (typeof patch.thumbnailDataUrl === 'string') {
    safePatch.thumbnailDataUrl = patch.thumbnailDataUrl;
  }

  if (isMongoReady()) {
    return PdfDocument.findOneAndUpdate(
      { docId, deviceId },
      { $set: safePatch },
      { new: true }
    ).lean();
  }
  const store = readLocalStore();
  const existing = store.documents[docId];
  if (!existing || existing.deviceId !== deviceId) return null;
  const updated = {
    ...existing,
    ...safePatch,
    updatedAt: now.toISOString(),
  };
  store.documents[docId] = updated;
  writeLocalStore(store);
  return updated;
}

export async function deleteDocument(deviceId, docId) {
  if (isMongoReady()) {
    const res = await PdfDocument.deleteOne({ docId, deviceId });
    return res.deletedCount > 0;
  }
  const store = readLocalStore();
  const existing = store.documents[docId];
  if (!existing || existing.deviceId !== deviceId) return false;
  delete store.documents[docId];
  writeLocalStore(store);
  return true;
}

export async function listAssetsByDevice(deviceId, kind = null) {
  if (isMongoReady()) {
    const query = kind ? { deviceId, kind } : { deviceId };
    return Asset.find(query).sort({ createdAt: -1 }).lean();
  }
  const store = readLocalStore();
  return Object.values(store.assets)
    .filter((a) => a.deviceId === deviceId && (!kind || a.kind === kind))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createAsset(assetData) {
  const now = new Date();
  if (isMongoReady()) {
    const created = await Asset.create(assetData);
    return created.toObject();
  }
  const store = readLocalStore();
  const record = {
    ...assetData,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  store.assets[assetData.assetId] = record;
  writeLocalStore(store);
  return record;
}

export async function deleteAsset(deviceId, assetId) {
  if (isMongoReady()) {
    return Asset.findOneAndDelete({ assetId, deviceId }).lean();
  }
  const store = readLocalStore();
  const existing = store.assets[assetId];
  if (!existing || existing.deviceId !== deviceId) return null;
  delete store.assets[assetId];
  writeLocalStore(store);
  return existing;
}
