import mongoose from 'mongoose';

const DeviceAccountSchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    workspaceName: {
      type: String,
      required: true,
      default: 'My PDF Studio',
    },
    userAgent: {
      type: String,
      default: '',
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const DeviceAccount =
  mongoose.models.DeviceAccount ||
  mongoose.model('DeviceAccount', DeviceAccountSchema);
