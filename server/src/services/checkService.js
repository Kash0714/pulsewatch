const axios = require('axios');
const { assertPublicUrl } = require('../utils/urlValidator');

const MAX_REDIRECTS = 3;

/**
 * Makes one HTTP request to a monitor's URL and returns a plain result object.
 * It never throws: failures become { status: 'down', error }.
 * Redirects are followed manually so every hop is checked for SSRF.
 */
async function performCheck(monitor) {
  const started = Date.now();
  let url = monitor.url;
  try {
    let res;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicUrl(url);
      res = await axios.get(url, {
        timeout: monitor.timeoutMs,
        maxRedirects: 0,
        validateStatus: () => true,
        responseType: 'stream', // we only need headers, not the body
        headers: { 'User-Agent': 'PulseWatch/1.0' },
      });
      res.data.destroy();
      const isRedirect = res.status >= 300 && res.status < 400 && res.headers.location;
      if (!isRedirect || hop === MAX_REDIRECTS) break;
      url = new URL(res.headers.location, url).toString();
    }

    const responseTimeMs = Date.now() - started;
    const ok = res.status === monitor.expectedStatus;
    return {
      status: ok ? 'up' : 'down',
      statusCode: res.status,
      responseTimeMs,
      error: ok ? null : `Expected status ${monitor.expectedStatus} but got ${res.status}`,
    };
  } catch (err) {
    const timedOut = err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT';
    return {
      status: 'down',
      statusCode: null,
      responseTimeMs: Date.now() - started,
      error: timedOut ? `Timed out after ${monitor.timeoutMs}ms` : err.message,
    };
  }
}

module.exports = { performCheck };
