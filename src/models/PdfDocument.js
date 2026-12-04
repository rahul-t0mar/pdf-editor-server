import mongoose from 'mongoose';

const PdfDocumentSchema = new mongoose.Schema(
  {
    docId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    deviceId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      default: 'Untitled PDF Design',
    },
    sourceType: {
      type: String,
      enum: ['blank', 'template', 'uploaded_pdf'],
      default: 'blank',
    },
    pages: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    thumbnailDataUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

PdfDocumentSchema.index({ deviceId: 1, updatedAt: -1 });

export const PdfDocument =
  mongoose.models.PdfDocument ||
  mongoose.model('PdfDocument', PdfDocumentSchema);
