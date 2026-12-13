const mongoose = require('mongoose');

const THIRTY_DAYS = 60 * 60 * 24 * 30;

const checkSchema = new mongoose.Schema({
  monitorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  status: { type: String, enum: ['up', 'down'], required: true },
  statusCode: { type: Number, default: null },
  responseTimeMs: { type: Number, default: null },
  error: { type: String, default: null },
  checkedAt: { type: Date, default: Date.now },
});

// Fast "latest checks for a monitor" queries
checkSchema.index({ monitorId: 1, checkedAt: -1 });
// Old checks are removed automatically after 30 days
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: THIRTY_DAYS });

module.exports = mongoose.model('Check', checkSchema);
