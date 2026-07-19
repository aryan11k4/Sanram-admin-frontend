/**
 * Theme (dark/light) management.
 * Applies data-theme="dark"|"light" to <html> and remembers the choice
 * in localStorage. Falls back to the OS preference on first visit.
 */
const STORAGE_KEY = 'admin_theme';

function systemPrefersDark() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function getTheme() {
  return localStorage.getItem(STORAGE_KEY) || (systemPrefersDark() ? 'dark' : 'light');
}

export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEY, theme);
  document.dispatchEvent(new CustomEvent('theme:changed', { detail: { theme } }));
}

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

/** Call once, as early as possible, to avoid a flash of the wrong theme. */
export function initTheme() {
  applyTheme(getTheme());
}
