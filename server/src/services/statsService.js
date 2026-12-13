const mongoose = require('mongoose');
const Check = require('../models/Check');
const Incident = require('../models/Incident');

const RANGES = { '24h': 24 * 3600e3, '7d': 7 * 24 * 3600e3, '30d': 30 * 24 * 3600e3 };

function rangeToSince(range = '24h') {
  const ms = RANGES[range];
  return ms ? new Date(Date.now() - ms) : null;
}

async function getStats(monitorId, range) {
  const since = rangeToSince(range);
  const id = new mongoose.Types.ObjectId(monitorId);

  // One group per status ("up" / "down"), combined in JS below
  const groups = await Check.aggregate([
    { $match: { monitorId: id, checkedAt: { $gte: since } } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        sumMs: { $sum: '$responseTimeMs' },
      },
    },
  ]);

  const total = groups.reduce((n, g) => n + g.count, 0);
  const up = groups.find((g) => g._id === 'up')?.count || 0;
  const sumMs = groups.reduce((n, g) => n + g.sumMs, 0);

  const incidents = await Incident.countDocuments({ monitorId: id, startedAt: { $gte: since } });

  return {
    range,
    totalChecks: total,
    uptimePercent: total ? Math.round((up / total) * 10000) / 100 : null,
    avgResponseMs: total ? Math.round(sumMs / total) : null,
    incidents,
  };
}

module.exports = { getStats, rangeToSince, RANGES };
