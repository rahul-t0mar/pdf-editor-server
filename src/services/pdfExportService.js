import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { getStorageDirs } from '../config/db.js';

const { UPLOADS_DIR } = getStorageDirs();

function hexToRgb(hex, fallback = { r: 0, g: 0, b: 0 }) {
  if (!hex || typeof hex !== 'string' || hex === 'transparent') return null;
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return rgb(r, g, b);
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      return rgb(fallback.r, fallback.g, fallback.b);
    }
    return rgb(r, g, b);
  }
  return rgb(fallback.r, fallback.g, fallback.b);
}

async function loadImageBytes(src, deviceId) {
  if (!src || typeof src !== 'string') return null;

  if (src.startsWith('data:image/')) {
    const match = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return null;
    return {
      mimeType: match[1],
      bytes: Buffer.from(match[2], 'base64'),
    };
  }

  // Local uploaded asset URL like /api/assets/file/:deviceId/:filename
  const fileMatch = src.match(/\/api\/assets\/file\/([^/]+)\/([^/?#]+)$/);
  if (fileMatch) {
    const [, urlDeviceId, filename] = fileMatch;
    if (urlDeviceId !== deviceId) return null;
    const safeFilename = path.basename(filename);
    const fullPath = path.join(UPLOADS_DIR, urlDeviceId, safeFilename);
    if (!fs.existsSync(fullPath)) return null;
    const ext = path.extname(safeFilename).toLowerCase();
    const mimeType =
      ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
    return {
      mimeType,
      bytes: fs.readFileSync(fullPath),
    };
  }

  return null;
}

async function embedImage(pdfDoc, src, deviceId, cache) {
  if (cache.has(src)) return cache.get(src);
  const loaded = await loadImageBytes(src, deviceId);
  if (!loaded) return null;
  try {
    const embedded =
      loaded.mimeType === 'image/jpeg'
        ? await pdfDoc.embedJpg(loaded.bytes)
        : await pdfDoc.embedPng(loaded.bytes);
    cache.set(src, embedded);
    return embedded;
  } catch {
    return null;
  }
}

function resolveStandardFont(fontFamily = 'Inter', bold = false, italic = false) {
  const family = fontFamily.toLowerCase();
  if (family.includes('times') || family.includes('georgia') || family.includes('playfair') || family.includes('literata') || family.includes('serif')) {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family.includes('courier') || family.includes('mono')) {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function wrapTextLines(text, font, fontSize, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  const safeMaxWidth = Math.max(20, maxWidth);

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      let w = 0;
      try {
        w = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        w = candidate.length * fontSize * 0.55;
      }
      if (w <= safeMaxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function sanitizeTextForStandardFont(str) {
  return String(str || '').replace(/[^\x20-\x7E\n\r\t\u00A0-\u00FF]/g, '?');
}

export async function exportDocumentToPdfBuffer(docData, deviceId) {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(docData.title || 'Untitled PDF Design');
  pdfDoc.setCreator('CanvaPDF Studio');

  const fontCache = new Map();
  const imageCache = new Map();

  const getFont = async (fontKey) => {
    if (!fontCache.has(fontKey)) {
      fontCache.set(fontKey, await pdfDoc.embedFont(fontKey));
    }
    return fontCache.get(fontKey);
  };

  const pages = Array.isArray(docData.pages) ? docData.pages : [];
  if (pages.length === 0) {
    pdfDoc.addPage([595.28, 841.89]);
    return Buffer.from(await pdfDoc.save());
  }

  for (const pageSpec of pages) {
    const pw = Number(pageSpec.width) || 595.28;
    const ph = Number(pageSpec.height) || 841.89;
    const page = pdfDoc.addPage([pw, ph]);

    // 1. Background color
    const bgRgb = hexToRgb(pageSpec.backgroundColor || '#ffffff');
    if (bgRgb) {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: pw,
        height: ph,
        color: bgRgb,
      });
    }

    // 2. Uploaded PDF page background image
    if (pageSpec.backgroundImageUrl) {
      const bgImg = await embedImage(
        pdfDoc,
        pageSpec.backgroundImageUrl,
        deviceId,
        imageCache
      );
      if (bgImg) {
        page.drawImage(bgImg, {
          x: 0,
          y: 0,
          width: pw,
          height: ph,
        });
      }
    }

    // 3. Elements in z-order
    const elements = Array.isArray(pageSpec.elements) ? pageSpec.elements : [];
    for (const el of elements) {
      const x = Number(el.x) || 0;
      const yTop = Number(el.y) || 0;
      const w = Math.max(1, Number(el.width) || 100);
      const h = Math.max(1, Number(el.height) || 40);
      const opacity = typeof el.opacity === 'number' ? el.opacity : 1;
      const rotationAngle = Number(el.rotation) || 0;
      // PDF y coordinate starts at bottom-left
      const yBottom = ph - yTop - h;

      if (el.type === 'rect' || el.type === 'whiteout' || el.type === 'highlight') {
        const fill = hexToRgb(
          el.type === 'whiteout'
            ? el.fill || '#ffffff'
            : el.type === 'highlight'
            ? el.fill || '#fef08a'
            : el.fill
        );
        const border = hexToRgb(el.stroke);
        const borderWidth = Number(el.strokeWidth) || 0;

        page.drawRectangle({
          x,
          y: yBottom,
          width: w,
          height: h,
          color: fill || undefined,
          borderColor: borderWidth > 0 && border ? border : undefined,
          borderWidth: borderWidth > 0 && border ? borderWidth : undefined,
          opacity: el.type === 'highlight' ? Math.min(opacity, 0.45) : opacity,
          borderOpacity: opacity,
          rotate: degrees(-rotationAngle),
        });
      } else if (el.type === 'circle') {
        const fill = hexToRgb(el.fill);
        const border = hexToRgb(el.stroke);
        const borderWidth = Number(el.strokeWidth) || 0;
        page.drawEllipse({
          x: x + w / 2,
          y: yBottom + h / 2,
          xScale: w / 2,
          yScale: h / 2,
          color: fill || undefined,
          borderColor: borderWidth > 0 && border ? border : undefined,
          borderWidth: borderWidth > 0 && border ? borderWidth : undefined,
          opacity,
          borderOpacity: opacity,
        });
      } else if (el.type === 'line' || el.type === 'arrow') {
        const strokeColor = hexToRgb(el.stroke || '#1e293b') || rgb(0.1, 0.1, 0.1);
        const thickness = Math.max(1, Number(el.strokeWidth) || 2);
        const cy = ph - (yTop + h / 2);
        page.drawLine({
          start: { x, y: cy },
          end: { x: x + w, y: cy },
          thickness,
          color: strokeColor,
          opacity,
        });
        if (el.type === 'arrow') {
          const headSize = Math.max(6, thickness * 3);
          page.drawLine({
            start: { x: x + w - headSize, y: cy + headSize * 0.6 },
            end: { x: x + w, y: cy },
            thickness,
            color: strokeColor,
            opacity,
          });
          page.drawLine({
            start: { x: x + w - headSize, y: cy - headSize * 0.6 },
            end: { x: x + w, y: cy },
            thickness,
            color: strokeColor,
            opacity,
          });
        }
      } else if (el.type === 'text') {
        if (el.backgroundColor && el.backgroundColor !== 'transparent') {
          const boxBg = hexToRgb(el.backgroundColor);
          if (boxBg) {
            page.drawRectangle({
              x,
              y: yBottom,
              width: w,
              height: h,
              color: boxBg,
              opacity,
            });
          }
        }
        const fontKey = resolveStandardFont(
          el.fontFamily,
          el.fontWeight === 'bold' || Number(el.fontWeight) >= 700,
          el.fontStyle === 'italic'
        );
        const font = await getFont(fontKey);
        const fontSize = Math.max(6, Number(el.fontSize) || 16);
        const lineHeight = fontSize * 1.28;
        const textColor = hexToRgb(el.color || '#0f172a') || rgb(0.06, 0.09, 0.16);
        const padding = 4;
        const safeText = sanitizeTextForStandardFont(el.text || '');
        const lines = wrapTextLines(safeText, font, fontSize, w - padding * 2);

        let cursorY = ph - yTop - padding - fontSize;
        for (const line of lines) {
          if (cursorY < yBottom - fontSize) break;
          let lineWidth = 0;
          try {
            lineWidth = font.widthOfTextAtSize(line, fontSize);
          } catch {
            lineWidth = line.length * fontSize * 0.5;
          }
          let drawX = x + padding;
          if (el.textAlign === 'center') {
            drawX = x + Math.max(padding, (w - lineWidth) / 2);
          } else if (el.textAlign === 'right') {
            drawX = x + Math.max(padding, w - padding - lineWidth);
          }

          page.drawText(line, {
            x: drawX,
            y: cursorY,
            size: fontSize,
            font,
            color: textColor,
            opacity,
          });

          if (el.underline && line.length > 0) {
            page.drawLine({
              start: { x: drawX, y: cursorY - 2 },
              end: { x: drawX + lineWidth, y: cursorY - 2 },
              thickness: Math.max(0.75, fontSize * 0.06),
              color: textColor,
              opacity,
            });
          }
          if (el.strikethrough && line.length > 0) {
            page.drawLine({
              start: { x: drawX, y: cursorY + fontSize * 0.32 },
              end: { x: drawX + lineWidth, y: cursorY + fontSize * 0.32 },
              thickness: Math.max(0.75, fontSize * 0.06),
              color: textColor,
              opacity,
            });
          }
          cursorY -= lineHeight;
        }
      } else if (el.type === 'image' || el.type === 'signature') {
        const img = await embedImage(pdfDoc, el.src, deviceId, imageCache);
        if (img) {
          page.drawImage(img, {
            x,
            y: yBottom,
            width: w,
            height: h,
            opacity,
            rotate: degrees(-rotationAngle),
          });
        }
      } else if (el.type === 'path' && Array.isArray(el.points) && el.points.length > 1) {
        const strokeColor = hexToRgb(el.stroke || '#0f172a') || rgb(0, 0, 0);
        const strokeWidth = Math.max(1, Number(el.strokeWidth) || 2);
        for (let i = 1; i < el.points.length; i++) {
          const p0 = el.points[i - 1];
          const p1 = el.points[i];
          const x0 = x + p0.x * w;
          const y0 = ph - (yTop + p0.y * h);
          const x1 = x + p1.x * w;
          const y1 = ph - (yTop + p1.y * h);
          page.drawLine({
            start: { x: x0, y: y0 },
            end: { x: x1, y: y1 },
            thickness: strokeWidth,
            color: strokeColor,
            opacity,
          });
        }
      }
    }

    if (pageSpec.rotation) {
      page.setRotation(degrees(Number(pageSpec.rotation) || 0));
    }
  }

  return Buffer.from(await pdfDoc.save());
}
