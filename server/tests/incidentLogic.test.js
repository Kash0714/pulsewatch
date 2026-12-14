const { nextState } = require('../src/services/incidentService');
const { isDue } = require('../src/jobs/scheduler');

describe('nextState (incident state machine)', () => {
  test('one failure does not mark the monitor down', () => {
    const s = nextState({ currentStatus: 'up', consecutiveFailures: 0 }, 'down');
    expect(s).toEqual({ currentStatus: 'up', consecutiveFailures: 1, event: null });
  });

  test('second consecutive failure opens an incident', () => {
    const s = nextState({ currentStatus: 'up', consecutiveFailures: 1 }, 'down');
    expect(s.currentStatus).toBe('down');
    expect(s.event).toBe('opened');
  });

  test('further failures while down do not open another incident', () => {
    const s = nextState({ currentStatus: 'down', consecutiveFailures: 2 }, 'down');
    expect(s.currentStatus).toBe('down');
    expect(s.event).toBeNull();
  });

  test('recovery resolves the incident and resets the counter', () => {
    const s = nextState({ currentStatus: 'down', consecutiveFailures: 5 }, 'up');
    expect(s).toEqual({ currentStatus: 'up', consecutiveFailures: 0, event: 'resolved' });
  });

  test('a success between failures resets the counter', () => {
    const s = nextState({ currentStatus: 'up', consecutiveFailures: 1 }, 'up');
    expect(s.consecutiveFailures).toBe(0);
    expect(s.event).toBeNull();
  });

  test('first ever check being up gives no event', () => {
    const s = nextState({ currentStatus: 'unknown', consecutiveFailures: 0 }, 'up');
    expect(s.currentStatus).toBe('up');
    expect(s.event).toBeNull();
  });

  test('unknown status with a down result keeps unknown and counts the failure', () => {
    const s = nextState({ currentStatus: 'unknown', consecutiveFailures: 0 }, 'down');
    expect(s).toEqual({ currentStatus: 'unknown', consecutiveFailures: 1, event: null });
  });

  test('threshold 3 with 1 prior failure does not open an incident', () => {
    const s = nextState({ currentStatus: 'up', consecutiveFailures: 1 }, 'down', 3);
    expect(s).toEqual({ currentStatus: 'up', consecutiveFailures: 2, event: null });
  });

  test('already down keeps counting failures without a new event', () => {
    const s = nextState({ currentStatus: 'down', consecutiveFailures: 5 }, 'down');
    expect(s).toEqual({ currentStatus: 'down', consecutiveFailures: 6, event: null });
  });
});

describe('isDue (scheduler)', () => {
  const now = Date.now();
  const mk = (over) => ({ isActive: true, intervalMinutes: 5, lastCheckedAt: null, ...over });

  test('never-checked monitors are due', () => {
    expect(isDue(mk(), now)).toBe(true);
  });
  test('paused monitors are never due', () => {
    expect(isDue(mk({ isActive: false }), now)).toBe(false);
  });
  test('checked 1 minute ago with a 5 minute interval is not due', () => {
    expect(isDue(mk({ lastCheckedAt: new Date(now - 60000) }), now)).toBe(false);
  });
  test('checked 5 minutes ago is due', () => {
    expect(isDue(mk({ lastCheckedAt: new Date(now - 5 * 60000) }), now)).toBe(true);
  });
  test('tolerance: 1 minute interval checked 55s ago is due on the next tick', () => {
    expect(isDue(mk({ intervalMinutes: 1, lastCheckedAt: new Date(now - 55000) }), now)).toBe(true);
  });
});
