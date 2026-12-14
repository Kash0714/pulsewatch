const net = require('net');
const dns = require('dns').promises;

/**
 * SSRF protection. Users give us URLs and our server requests them, so we must
 * refuse anything that points at our own machine or private network.
 */

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal'];

function isPrivateIPv4(ip) {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local + cloud metadata (169.254.169.254)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // multicast / reserved
  );
}

function isPrivateIPv6(ip) {
  const v = ip.toLowerCase();
  if (v === '::1' || v === '::') return true;
  if (v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')) return true;
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  const hexMapped = v.match(/^::ffff:([0-9a-f]+):([0-9a-f]+)$/);
  if (hexMapped) {
    const high = parseInt(hexMapped[1], 16);
    const low = parseInt(hexMapped[2], 16);
    const ipv4 = ((high << 16) | low) >>> 0;
    const dotted = [
      (ipv4 >>> 24) & 0xff,
      (ipv4 >>> 16) & 0xff,
      (ipv4 >>> 8) & 0xff,
      ipv4 & 0xff,
    ].join('.');
    return isPrivateIPv4(dotted);
  }
  return false;
}

function isPrivateIp(ip) {
  const type = net.isIP(ip);
  if (type === 4) return isPrivateIPv4(ip);
  if (type === 6) return isPrivateIPv6(ip);
  return false;
}

/** Cheap, synchronous checks on the URL text itself. */
function validateUrlSyntax(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { valid: false, reason: 'URL is not valid' };
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    return { valid: false, reason: 'Only http and https URLs are allowed' };
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return { valid: false, reason: 'Local addresses are not allowed' };
  }
  if (isPrivateIp(host)) {
    return { valid: false, reason: 'Private or reserved IP addresses are not allowed' };
  }
  return { valid: true, host };
}

/** Syntax check plus DNS resolution: every resolved address must be public. */
async function assertPublicUrl(raw) {
  const result = validateUrlSyntax(raw);
  if (!result.valid) throw new Error(result.reason);
  if (net.isIP(result.host)) return;

  let addresses;
  try {
    addresses = await dns.lookup(result.host, { all: true });
  } catch {
    throw new Error('Host could not be resolved');
  }
  if (addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error('Host resolves to a private address');
  }
}

module.exports = { validateUrlSyntax, assertPublicUrl, isPrivateIp };
