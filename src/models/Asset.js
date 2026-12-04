import mongoose from 'mongoose';

const AssetSchema = new mongoose.Schema(
  {
    assetId: {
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
    name: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    kind: {
      type: String,
      enum: ['image', 'signature', 'pdf_page'],
      default: 'image',
    },
    filename: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

AssetSchema.index({ deviceId: 1, createdAt: -1 });

export const Asset =
  mongoose.models.Asset || mongoose.model('Asset', AssetSchema);
