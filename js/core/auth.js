/**
 * Session / auth state.
 * Talks to the real Authentication endpoints (/api/auth/*) documented
 * in the backend. Persists tokens via api.js's localStorage helpers.
 */
import { api, setTokens, clearTokens, getAccessToken, getRefreshToken } from './api.js';

let currentUser = null;

export function isAuthenticated() {
  return Boolean(getAccessToken());
}

export function getCurrentUser() {
  return currentUser;
}

export async function login(email, password) {
  const res = await api.post('/auth/login', { email, password }, { auth: false });
  setTokens({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken });
  currentUser = res.data.user;
  return currentUser;
}

export async function register({ fullName, email, phone, countryCode, password }) {
  const res = await api.post('/auth/register', { fullName, email, phone, countryCode, password }, { auth: false });
  setTokens({ accessToken: res.data.accessToken, refreshToken: res.data.refreshToken });
  currentUser = res.data.user;
  return currentUser;
}

export async function logout() {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) await api.post('/auth/logout', { refreshToken });
  } catch {
    // Even if the network call fails, always clear local session.
  } finally {
    clearTokens();
    currentUser = null;
  }
}

export async function fetchProfile() {
  const res = await api.get('/auth/profile');
  currentUser = res.data;
  return currentUser;
}

export async function updateProfile({ fullName, phone, countryCode }) {
  const res = await api.put('/auth/profile', { fullName, phone, countryCode });
  currentUser = res.data;
  return currentUser;
}

/** Restore session on app boot: if a token exists, hydrate the current user. */
export async function bootstrapSession() {
  if (!isAuthenticated()) return null;
  try {
    return await fetchProfile();
  } catch {
    clearTokens();
    return null;
  }
}

// If api.js detects a refresh failure mid-session, bounce to login.
window.addEventListener('auth:expired', () => {
  clearTokens();
  currentUser = null;
  window.location.hash = '#/login';
});
