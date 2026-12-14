const { validateUrlSyntax, isPrivateIp } = require('../src/utils/urlValidator');

describe('validateUrlSyntax (SSRF protection)', () => {
  test.each([
    'https://example.com',
    'http://example.com/health?x=1',
    'https://8.8.8.8',
  ])('allows %s', (url) => {
    expect(validateUrlSyntax(url).valid).toBe(true);
  });

  test.each([
    'http://localhost:3000',
    'http://app.localhost',
    'http://127.0.0.1',
    'http://127.1.2.3',
    'http://10.0.0.5',
    'http://172.16.0.1',
    'http://192.168.1.1',
    'http://169.254.169.254/latest/meta-data',
    'http://0.0.0.0',
    'http://[::1]/',
    'http://2130706433', // 127.0.0.1 written as one integer
    'http://printer.local',
    'ftp://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'not a url',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:169.254.169.254]/',
  ])('rejects %s', (url) => {
    expect(validateUrlSyntax(url).valid).toBe(false);
  });
});

describe('isPrivateIp', () => {
  test('detects private and public addresses', () => {
    expect(isPrivateIp('10.1.1.1')).toBe(true);
    expect(isPrivateIp('172.31.255.255')).toBe(true);
    expect(isPrivateIp('172.32.0.1')).toBe(false);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
    expect(isPrivateIp('fd00::1')).toBe(true);
    expect(isPrivateIp('::ffff:127.0.0.1')).toBe(true);
  });
});
