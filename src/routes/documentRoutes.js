import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  createDocument,
  deleteDocument,
  getDocumentById,
  listDocumentsByDevice,
  updateDocument,
} from '../services/storeService.js';
import { exportDocumentToPdfBuffer } from '../services/pdfExportService.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const docs = await listDocumentsByDevice(req.deviceId);
    const summaries = docs.map((d) => ({
      docId: d.docId,
      title: d.title,
      sourceType: d.sourceType,
      pageCount: Array.isArray(d.pages) ? d.pages.length : 0,
      thumbnailDataUrl: d.thumbnailDataUrl || '',
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
    res.json({ documents: summaries });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { title, sourceType, pages, thumbnailDataUrl } = req.body || {};
    const docId = uuidv4();
    const defaultPages =
      Array.isArray(pages) && pages.length > 0
        ? pages
        : [
            {
              id: uuidv4(),
              width: 595.28,
              height: 841.89,
              backgroundColor: '#ffffff',
              rotation: 0,
              elements: [],
            },
          ];

    const created = await createDocument({
      docId,
      deviceId: req.deviceId,
      title: title || 'Untitled PDF Design',
      sourceType: sourceType || 'blank',
      pages: defaultPages,
      thumbnailDataUrl: thumbnailDataUrl || '',
    });

    res.status(201).json({ document: created });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await getDocumentById(req.deviceId, req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found for this device' });
    }
    res.json({ document: doc });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const updated = await updateDocument(req.deviceId, req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Document not found for this device' });
    }
    res.json({ document: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/duplicate', async (req, res, next) => {
  try {
    const source = await getDocumentById(req.deviceId, req.params.id);
    if (!source) {
      return res.status(404).json({ error: 'Document not found for this device' });
    }
    const copy = await createDocument({
      docId: uuidv4(),
      deviceId: req.deviceId,
      title: `${source.title} (Copy)`,
      sourceType: source.sourceType,
      pages: source.pages,
      thumbnailDataUrl: source.thumbnailDataUrl || '',
    });
    res.status(201).json({ document: copy });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await deleteDocument(req.deviceId, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Document not found for this device' });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/export', async (req, res, next) => {
  try {
    let doc = await getDocumentById(req.deviceId, req.params.id);
    if (!doc && req.body?.document) {
      doc = req.body.document;
    } else if (doc && req.body?.document) {
      doc = { ...doc, ...req.body.document };
    }
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const pdfBuffer = await exportDocumentToPdfBuffer(doc, req.deviceId);
    const safeTitle = (doc.title || 'design')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 80);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeTitle}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
