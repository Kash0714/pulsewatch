const axios = require('axios');
const Check = require('../models/Check');
const Incident = require('../models/Incident');

const FAILURES_BEFORE_DOWN = 2; // avoids false alarms from a single network blip

/**
 * Pure state machine (easy to unit test, no database).
 * up -> down opens an incident after N consecutive failures.
 * down -> up resolves it.
 */
function nextState({ currentStatus, consecutiveFailures }, resultStatus, threshold = FAILURES_BEFORE_DOWN) {
  if (resultStatus === 'up') {
    return {
      currentStatus: 'up',
      consecutiveFailures: 0,
      event: currentStatus === 'down' ? 'resolved' : null,
    };
  }
  const failures = consecutiveFailures + 1;
  if (failures >= threshold && currentStatus !== 'down') {
    return { currentStatus: 'down', consecutiveFailures: failures, event: 'opened' };
  }
  return { currentStatus, consecutiveFailures: failures, event: null };
}

async function sendAlert(payload) {
  if (!process.env.ALERT_WEBHOOK_URL) return;
  try {
    await axios.post(process.env.ALERT_WEBHOOK_URL, payload, { timeout: 5000 });
  } catch (err) {
    console.error('Alert webhook failed:', err.message);
  }
}

/** Saves a check result, updates the monitor, and opens/closes incidents. */
async function recordResult(monitor, result) {
  const now = new Date();
  await Check.create({ monitorId: monitor._id, ...result, checkedAt: now });

  const state = nextState(monitor, result.status);
  monitor.currentStatus = state.currentStatus;
  monitor.consecutiveFailures = state.consecutiveFailures;
  monitor.lastCheckedAt = now;
  monitor.lastResponseTimeMs = result.responseTimeMs;
  await monitor.save();

  if (state.event === 'opened') {
    const open = await Incident.findOne({ monitorId: monitor._id, resolvedAt: null });
    if (!open) {
      await Incident.create({ monitorId: monitor._id, startedAt: now, reason: result.error });
    }
    sendAlert({ event: 'down', monitor: monitor.name, url: monitor.url, reason: result.error, at: now });
  } else if (state.event === 'resolved') {
    const open = await Incident.findOne({ monitorId: monitor._id, resolvedAt: null });
    if (open) {
      open.resolvedAt = now;
      open.durationMs = now - open.startedAt;
      await open.save();
    }
    sendAlert({ event: 'recovered', monitor: monitor.name, url: monitor.url, at: now });
  }
  return state;
}

module.exports = { nextState, recordResult, FAILURES_BEFORE_DOWN };
