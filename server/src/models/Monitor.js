const mongoose = require('mongoose');

const ALLOWED_INTERVALS = [1, 5, 10, 30];

const monitorSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true, trim: true },
    intervalMinutes: { type: Number, enum: ALLOWED_INTERVALS, default: 5 },
    expectedStatus: { type: Number, min: 100, max: 599, default: 200 },
    timeoutMs: { type: Number, min: 1000, max: 30000, default: 10000 },
    isActive: { type: Boolean, default: true },
    currentStatus: { type: String, enum: ['up', 'down', 'unknown'], default: 'unknown' },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: { type: Date, default: null },
    lastResponseTimeMs: { type: Number, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Monitor', monitorSchema);
module.exports.ALLOWED_INTERVALS = ALLOWED_INTERVALS;
