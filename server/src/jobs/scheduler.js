const cron = require('node-cron');
const Monitor = require('../models/Monitor');
const { performCheck } = require('../services/checkService');
const { recordResult } = require('../services/incidentService');

const TOLERANCE_MS = 10000; // the cron tick fires slightly before lastCheckedAt + interval
const BATCH_SIZE = 20;

function isDue(monitor, now = Date.now()) {
  if (!monitor.isActive) return false;
  if (!monitor.lastCheckedAt) return true;
  return monitor.lastCheckedAt.getTime() + monitor.intervalMinutes * 60000 <= now + TOLERANCE_MS;
}

let running = false;

async function runDueChecks() {
  if (running) return; // never let two ticks overlap
  running = true;
  try {
    const monitors = await Monitor.find({ isActive: true });
    const due = monitors.filter((m) => isDue(m));
    for (let i = 0; i < due.length; i += BATCH_SIZE) {
      const batch = due.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(async (m) => recordResult(m, await performCheck(m)))
      );
    }
  } catch (err) {
    console.error('Scheduler error:', err.message);
  } finally {
    running = false;
  }
}

function startScheduler() {
  const task = cron.schedule('* * * * *', runDueChecks);
  console.log('Scheduler started (runs every minute)');
  return task;
}

module.exports = { startScheduler, runDueChecks, isDue };
