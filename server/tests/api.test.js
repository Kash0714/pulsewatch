process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

jest.mock('../src/services/checkService');
const { performCheck } = require('../src/services/checkService');

const app = require('../src/app');
const Check = require('../src/models/Check');
const Incident = require('../src/models/Incident');

let mongod;
beforeAll(async () => {
  // Set TEST_MONGO_URI to use an existing MongoDB; otherwise an in-memory one is started
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(process.env.TEST_MONGO_URI);
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});
afterEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  jest.clearAllMocks();
});

const validMonitor = { name: 'Google DNS', url: 'https://8.8.8.8', intervalMinutes: 5 };

async function signup(email = 'a@example.com') {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  return res.body.token;
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('auth', () => {
  test('register returns a token', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'A@Example.com', password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('a@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('rejects duplicate email, weak password and bad email', async () => {
    await signup();
    expect((await request(app).post('/api/auth/register').send({ email: 'a@example.com', password: 'password123' })).status).toBe(409);
    expect((await request(app).post('/api/auth/register').send({ email: 'b@example.com', password: 'short' })).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send({ email: 'nope', password: 'password123' })).status).toBe(400);
  });

  test('login works and wrong password is 401', async () => {
    await signup();
    expect((await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'password123' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'wrongpass' })).status).toBe(401);
  });

  test('protected routes need a valid token', async () => {
    expect((await request(app).get('/api/monitors')).status).toBe(401);
    expect((await request(app).get('/api/monitors').set(auth('garbage'))).status).toBe(401);
  });
});

describe('monitor CRUD', () => {
  test('create, list, get, update, delete', async () => {
    const token = await signup();
    const created = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    expect(created.status).toBe(201);
    expect(created.body.expectedStatus).toBe(200); // default applied
    const id = created.body._id;

    const list = await request(app).get('/api/monitors').set(auth(token));
    expect(list.body).toHaveLength(1);
    expect(list.body[0].recentChecks).toEqual([]);

    expect((await request(app).get(`/api/monitors/${id}`).set(auth(token))).body.name).toBe('Google DNS');

    const updated = await request(app).put(`/api/monitors/${id}`).set(auth(token)).send({ ...validMonitor, name: 'Renamed', intervalMinutes: 10 });
    expect(updated.body.name).toBe('Renamed');
    expect(updated.body.intervalMinutes).toBe(10);

    expect((await request(app).delete(`/api/monitors/${id}`).set(auth(token))).status).toBe(204);
    expect((await request(app).get(`/api/monitors/${id}`).set(auth(token))).status).toBe(404);
  });

  test('validation errors come back per field', async () => {
    const token = await signup();
    const res = await request(app).post('/api/monitors').set(auth(token)).send({ name: '', url: 'ftp://x.com', intervalMinutes: 7 });
    expect(res.status).toBe(400);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'url', 'intervalMinutes']));
  });

  test.each(['http://localhost:5000', 'http://127.0.0.1', 'http://169.254.169.254', 'http://192.168.0.1'])(
    'blocks internal URL %s (SSRF)', async (url) => {
      const token = await signup();
      const res = await request(app).post('/api/monitors').set(auth(token)).send({ ...validMonitor, url });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('url');
    }
  );

  test('limits each user to 10 monitors', async () => {
    const token = await signup();
    for (let i = 0; i < 10; i++) {
      await request(app).post('/api/monitors').set(auth(token)).send({ ...validMonitor, name: `m${i}` });
    }
    const res = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    expect(res.status).toBe(403);
  });

  test('users cannot see or change each other\'s monitors', async () => {
    const t1 = await signup('one@example.com');
    const t2 = await signup('two@example.com');
    const { body } = await request(app).post('/api/monitors').set(auth(t1)).send(validMonitor);
    expect((await request(app).get(`/api/monitors/${body._id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).delete(`/api/monitors/${body._id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).get('/api/monitors').set(auth(t2))).body).toHaveLength(0);
  });

  test('invalid ids give 400, toggle flips isActive', async () => {
    const token = await signup();
    expect((await request(app).get('/api/monitors/not-an-id').set(auth(token))).status).toBe(400);
    const { body } = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    const t = await request(app).patch(`/api/monitors/${body._id}/toggle`).set(auth(token));
    expect(t.body.isActive).toBe(false);
  });
});

describe('checks, stats and incidents', () => {
  test('two failures open an incident, a success resolves it, stats add up', async () => {
    const token = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    const id = body._id;

    const up = { status: 'up', statusCode: 200, responseTimeMs: 100, error: null };
    const down = { status: 'down', statusCode: 500, responseTimeMs: 50, error: 'Expected status 200 but got 500' };
    const run = async (r) => {
      performCheck.mockResolvedValueOnce(r);
      return request(app).post(`/api/monitors/${id}/check-now`).set(auth(token));
    };

    await run(up);
    await run(down);
    expect((await Incident.countDocuments())).toBe(0); // one failure is not an incident
    await run(down);
    expect((await Incident.find()).length).toBe(1);
    const mid = await request(app).get(`/api/monitors/${id}`).set(auth(token));
    expect(mid.body.currentStatus).toBe('down');

    await run(down); // still down: no duplicate incident
    expect(await Incident.countDocuments()).toBe(1);

    await run(up);
    const incidents = await request(app).get(`/api/monitors/${id}/incidents`).set(auth(token));
    expect(incidents.body).toHaveLength(1);
    expect(incidents.body[0].resolvedAt).toBeTruthy();
    expect(incidents.body[0].durationMs).toBeGreaterThanOrEqual(0);

    const stats = await request(app).get(`/api/monitors/${id}/stats?range=24h`).set(auth(token));
    expect(stats.body.totalChecks).toBe(5);
    expect(stats.body.uptimePercent).toBe(40); // 2 up of 5
    expect(stats.body.incidents).toBe(1);

    const checks = await request(app).get(`/api/monitors/${id}/checks?range=24h`).set(auth(token));
    expect(checks.body).toHaveLength(5);
    expect(await Check.countDocuments()).toBe(5);
  });

  test('stats for a monitor with no checks, and a bad range', async () => {
    const token = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    const stats = await request(app).get(`/api/monitors/${body._id}/stats`).set(auth(token));
    expect(stats.body.uptimePercent).toBeNull();
    expect((await request(app).get(`/api/monitors/${body._id}/stats?range=1y`).set(auth(token))).status).toBe(400);
  });

  test('deleting a monitor removes its checks and incidents', async () => {
    const token = await signup();
    const { body } = await request(app).post('/api/monitors').set(auth(token)).send(validMonitor);
    performCheck.mockResolvedValue({ status: 'up', statusCode: 200, responseTimeMs: 10, error: null });
    await request(app).post(`/api/monitors/${body._id}/check-now`).set(auth(token));
    await request(app).delete(`/api/monitors/${body._id}`).set(auth(token));
    expect(await Check.countDocuments()).toBe(0);
  });
});
