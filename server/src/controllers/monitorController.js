const mongoose = require('mongoose');
const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { assertPublicUrl } = require('../utils/urlValidator');
const { performCheck } = require('../services/checkService');
const { recordResult } = require('../services/incidentService');
const { getStats, rangeToSince, RANGES } = require('../services/statsService');

const MAX_MONITORS_PER_USER = 10;

// Wraps async handlers so errors reach the error middleware
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

async function findOwned(req) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid monitor ID', 400);
  const monitor = await Monitor.findOne({ _id: id, userId: req.userId });
  if (!monitor) throw new AppError('Monitor not found', 404);
  return monitor;
}

async function assertUrlIsPublic(url) {
  try {
    await assertPublicUrl(url);
  } catch (err) {
    throw new AppError('Validation failed', 400, [{ field: 'url', message: err.message }]);
  }
}

function parseRange(req) {
  const range = req.query.range || '24h';
  if (!RANGES[range]) throw new AppError('range must be one of 24h, 7d, 30d', 400);
  return range;
}

const create = wrap(async (req, res) => {
  const count = await Monitor.countDocuments({ userId: req.userId });
  if (count >= MAX_MONITORS_PER_USER) {
    throw new AppError(`You can have at most ${MAX_MONITORS_PER_USER} monitors`, 403);
  }
  await assertUrlIsPublic(req.body.url);
  const monitor = await Monitor.create({ ...req.body, userId: req.userId });
  res.status(201).json(monitor);
});

const list = wrap(async (req, res) => {
  const monitors = await Monitor.find({ userId: req.userId }).sort({ createdAt: -1 }).lean();
  const withRecent = await Promise.all(
    monitors.map(async (m) => ({
      ...m,
      recentChecks: (await Check.find({ monitorId: m._id }).sort({ checkedAt: -1 }).limit(30).select('status checkedAt responseTimeMs').lean()).reverse(),
    }))
  );
  res.json(withRecent);
});

const getOne = wrap(async (req, res) => {
  res.json(await findOwned(req));
});

const update = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  await assertUrlIsPublic(req.body.url);
  const urlChanged = monitor.url !== req.body.url;
  Object.assign(monitor, req.body);
  if (urlChanged) {
    // Old history belongs to the old URL, so start fresh
    monitor.currentStatus = 'unknown';
    monitor.consecutiveFailures = 0;
    monitor.lastCheckedAt = null;
    monitor.lastResponseTimeMs = null;
  }
  await monitor.save();
  res.json(monitor);
});

const remove = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  await Promise.all([
    Check.deleteMany({ monitorId: monitor._id }),
    Incident.deleteMany({ monitorId: monitor._id }),
    monitor.deleteOne(),
  ]);
  res.status(204).end();
});

const toggle = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  monitor.isActive = !monitor.isActive;
  await monitor.save();
  res.json(monitor);
});

const checkNow = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  const result = await performCheck(monitor);
  await recordResult(monitor, result);
  res.json({ result, monitor });
});

const getChecks = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  const since = rangeToSince(parseRange(req));
  const limit = Math.min(parseInt(req.query.limit, 10) || 200, 500);
  const checks = await Check.find({ monitorId: monitor._id, checkedAt: { $gte: since } })
    .sort({ checkedAt: -1 })
    .limit(limit)
    .lean();
  res.json(checks);
});

const getMonitorStats = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  res.json(await getStats(monitor._id.toString(), parseRange(req)));
});

const getIncidents = wrap(async (req, res) => {
  const monitor = await findOwned(req);
  const incidents = await Incident.find({ monitorId: monitor._id }).sort({ startedAt: -1 }).limit(50).lean();
  res.json(incidents);
});

module.exports = { create, list, getOne, update, remove, toggle, checkNow, getChecks, getMonitorStats, getIncidents };
