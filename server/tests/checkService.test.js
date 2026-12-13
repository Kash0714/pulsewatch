jest.mock('axios');
const axios = require('axios');
const { performCheck } = require('../src/services/checkService');

const monitor = { url: 'https://8.8.8.8', expectedStatus: 200, timeoutMs: 5000 };
const stream = () => ({ destroy: jest.fn() });

beforeEach(() => axios.get.mockReset());

test('marks up when status matches', async () => {
  axios.get.mockResolvedValue({ status: 200, headers: {}, data: stream() });
  const r = await performCheck(monitor);
  expect(r.status).toBe('up');
  expect(r.statusCode).toBe(200);
});

test('marks down when status differs', async () => {
  axios.get.mockResolvedValue({ status: 503, headers: {}, data: stream() });
  const r = await performCheck(monitor);
  expect(r.status).toBe('down');
  expect(r.error).toMatch(/503/);
});

test('reports timeouts clearly', async () => {
  axios.get.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }));
  const r = await performCheck(monitor);
  expect(r.status).toBe('down');
  expect(r.error).toBe('Timed out after 5000ms');
});

test('follows a redirect to a public URL', async () => {
  axios.get
    .mockResolvedValueOnce({ status: 301, headers: { location: 'https://1.1.1.1/home' }, data: stream() })
    .mockResolvedValueOnce({ status: 200, headers: {}, data: stream() });
  const r = await performCheck(monitor);
  expect(r.status).toBe('up');
  expect(axios.get).toHaveBeenLastCalledWith('https://1.1.1.1/home', expect.any(Object));
});

test('refuses a redirect into the private network (SSRF)', async () => {
  axios.get.mockResolvedValueOnce({ status: 302, headers: { location: 'http://169.254.169.254/latest' }, data: stream() });
  const r = await performCheck(monitor);
  expect(r.status).toBe('down');
  expect(r.error).toMatch(/private/i);
  expect(axios.get).toHaveBeenCalledTimes(1);
});
