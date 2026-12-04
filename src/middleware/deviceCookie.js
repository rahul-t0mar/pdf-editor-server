import { v4 as uuidv4, validate as validateUuid } from 'uuid';
import { getOrCreateDeviceAccount } from '../services/storeService.js';

const COOKIE_NAME = process.env.COOKIE_NAME || 'pdf_studio_device_id';
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export async function deviceCookieMiddleware(req, res, next) {
  try {
    let deviceId = req.cookies?.[COOKIE_NAME];
    let isNew = false;

    if (!deviceId || !validateUuid(deviceId)) {
      deviceId = uuidv4();
      isNew = true;
      res.cookie(COOKIE_NAME, deviceId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: ONE_YEAR_MS,
        path: '/',
      });
    }

    const account = await getOrCreateDeviceAccount(
      deviceId,
      req.headers['user-agent'] || ''
    );

    req.deviceId = deviceId;
    req.deviceAccount = { ...account, isNew };
    next();
  } catch (err) {
    next(err);
  }
}
