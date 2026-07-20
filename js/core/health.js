/**
 * Polls a health-check endpoint until the backend responds, so the app can
 * hold a loading screen up while a Render free-tier instance wakes from
 * sleep (which can take 30-60+ seconds on a cold start).
 *
 * Health check URL resolution, in order:
 *   1. window.__ADMIN_HEALTH_CHECK_URL__ if explicitly set — use this to
 *      point at Spring Boot Actuator (e.g. 'https://your-api.onrender.com/actuator/health')
 *      once you've confirmed it's publicly exposed and CORS-enabled, or at
 *      a dedicated /api/ping if you add one.
 *   2. {API_BASE_URL}/hotels?size=1 — defaults to a real, already-public
 *      endpoint from your documented API surface. This deliberately avoids
 *      guessing at /actuator/health: Actuator often sits outside your app's
 *      normal CORS/security config, so it can silently fail (network/CORS
 *      error) even when the server is fully up, making the loader look
 *      stuck forever with no visible reason.
 */
const POLL_INTERVAL_MS = 3000;

function resolveHealthCheckUrl() {
  if (window.__ADMIN_HEALTH_CHECK_URL__) return window.__ADMIN_HEALTH_CHECK_URL__;
  const apiBase = window.__ADMIN_API_BASE_URL__ || 'http://localhost:8080/api';
  return `${apiBase.replace(/\/$/, '')}/hotels?size=1`;
}

/**
 * Resolves once the health-check endpoint returns a 2xx response.
 * @param {object} [opts]
 * @param {(info:{attempt:number, elapsed:number})=>void} [opts.onStatus] - fired before every attempt
 */
export async function waitForBackend({ onStatus } = {}) {
  const url = resolveHealthCheckUrl();
  const startedAt = Date.now();
  let attempt = 0;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    attempt += 1;
    const elapsed = Math.round((Date.now() - startedAt) / 1000);
    onStatus?.({ attempt, elapsed });

    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return;
      console.warn(`[health] ${url} responded with status ${res.status} (attempt ${attempt})`);
    } catch (err) {
      // Network/CORS error (server asleep, DNS not resolved yet, blocked by
      // CORS, etc.) — logged so this is debuggable instead of silently
      // retrying forever with no clue why.
      console.warn(`[health] fetch to ${url} failed (attempt ${attempt}):`, err.message || err);
    }

    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}