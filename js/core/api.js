/**
 * Core API client.
 *
 * Wraps fetch() so every module (hotels, users, profile, auth...) makes
 * requests the same way: JSON in/out, Authorization header attached
 * automatically, and a single-flight refresh-token retry on 401.
 *
 * Change API_BASE_URL to point at your Spring Boot backend.
 */

export const API_BASE_URL = window.__ADMIN_API_BASE_URL__ || 'https://sanram-backend.onrender.com/api';
// export const API_BASE_URL = window.__ADMIN_API_BASE_URL__ || 'http://localhost:8080/api';

const ACCESS_TOKEN_KEY = 'admin_access_token';
const REFRESH_TOKEN_KEY = 'admin_refresh_token';

let refreshPromise = null;

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

/** Custom error carrying HTTP status + parsed API envelope */
export class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, value);
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function exchangeRefreshToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new ApiError('No refresh token available', 401, null);

  const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) throw new ApiError('Session expired', res.status, null);

  const body = await res.json();
  setTokens({ accessToken: body.data.accessToken, refreshToken: body.data.refreshToken });
  return body.data.accessToken;
}

/**
 * Core request function.
 * @param {string} path - e.g. '/hotels' or '/admin/hotels/12'
 * @param {object} options - { method, body, params, auth, signal }
 */
async function request(path, { method = 'GET', body, params, auth = true, signal } = {}) {
  const url = `${API_BASE_URL}${path}${buildQuery(params)}`;

  const doFetch = async () => {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) {
      const token = getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  };

  let res = await doFetch();

  // Single-flight refresh: if unauthorized, try once to refresh the token
  // and replay the original request.
  if (res.status === 401 && auth && getRefreshToken()) {
    try {
      if (!refreshPromise) refreshPromise = exchangeRefreshToken().finally(() => { refreshPromise = null; });
      await refreshPromise;
      res = await doFetch();
    } catch (err) {
      clearTokens();
      window.dispatchEvent(new CustomEvent('auth:expired'));
      throw new ApiError('Session expired, please sign in again', 401, null);
    }
  }

  let payload = null;
  const text = await res.text();
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = null; }
  }

  if (!res.ok) {
    const message = payload?.message || `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status, payload);
  }

  return payload;
}

export const api = {
  get: (path, params) => request(path, { method: 'GET', params }),
  post: (path, body, opts = {}) => request(path, { method: 'POST', body, ...opts }),
  put: (path, body, opts = {}) => request(path, { method: 'PUT', body, ...opts }),
  delete: (path, opts = {}) => request(path, { method: 'DELETE', ...opts }),
};
