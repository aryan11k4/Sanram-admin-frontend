/**
 * App entry point.
 * Wires together: theme init -> session bootstrap -> route registration ->
 * router start. This file owns the sidebar/navbar shell; individual pages
 * only ever touch their own <main id="content"> subtree.
 */
import { initTheme, getTheme, toggleTheme } from './core/theme.js';
import { bootstrapSession, getCurrentUser, logout } from './core/auth.js';
import { registerRoute, registerNotFound, registerLogin, createRouter } from './core/router.js';
import { waitForBackend } from './core/health.js';
import { icon } from './modules/shared/icons.js';
import { initials } from './modules/shared/utils.js';
import { showToast } from './modules/shared/toast.js';

import { renderLogin } from './modules/auth/login.js';
import { renderDashboard } from './modules/dashboard/dashboard.js';
import { renderUsers } from './modules/users/users.js';
import { renderHotels } from './modules/hotels/hotels.js';
import { renderEsim } from './modules/esim/esim.js';
import { renderTours } from './modules/tours/tours.js';
import { renderOrders } from './modules/orders/orders.js';
import { renderInsurance } from './modules/insurance/insurance.js';
import { renderProfile } from './modules/profile/profile.js';
import { renderNotFound } from './modules/shared/notfound.js';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { path: '/users', label: 'Users', icon: 'users' },
  { path: '/hotels', label: 'Hotels', icon: 'hotels' },
  { path: '/esim', label: 'eSIM', icon: 'esim' },
  { path: '/tours', label: 'Tours', icon: 'tours' },
  { path: '/orders', label: 'Orders', icon: 'orders' },
  { path: '/insurance', label: 'Insurance', icon: 'insurance' },
  { path: '/profile', label: 'Profile', icon: 'profile' },
];

const root = document.getElementById('root');
let shellEl = null;
let contentEl = null;
let router;

/* ---- Shell (sidebar + navbar), mounted once per authenticated session ---- */
function mountShell() {
  if (shellEl) return contentEl;

  root.innerHTML = `
    <div id="app-shell">
      <aside class="sidebar">
        <div class="sidebar__brand">
          <div class="sidebar__logo-mark">TP</div>
          <div class="sidebar__brand-text">
            <div class="sidebar__brand-title">Travel Platform</div>
            <div class="sidebar__brand-sub">Admin</div>
          </div>
        </div>
        <nav class="sidebar__nav" id="sidebar-nav">
          ${NAV_ITEMS.map(item => `
            <a href="#${item.path}" class="sidebar__nav-item" data-path="${item.path}">
              ${icon(item.icon)}<span>${item.label}</span>
            </a>`).join('')}
        </nav>
        <div class="sidebar__footer">
          <button class="sidebar__nav-item" id="sidebar-logout" style="width:100%;border:none;background:none;text-align:left;">
            ${icon('logout')}<span>Logout</span>
          </button>
        </div>
      </aside>
      <div class="sidebar-scrim" id="sidebar-scrim"></div>
      <div class="main-col">
        <header class="navbar">
          <div class="navbar__left">
            <button class="navbar__menu-btn" id="btn-menu" aria-label="Toggle menu">${icon('menu')}</button>
            <div class="navbar__title" id="navbar-title">Dashboard</div>
          </div>
          <div class="navbar__right">
            <button class="navbar__icon-btn" id="btn-search" aria-label="Search">${icon('search')}</button>
            <button class="navbar__icon-btn" id="btn-notifications" aria-label="Notifications">${icon('bell')}<span class="dot"></span></button>
            <button class="theme-toggle" id="btn-theme" aria-label="Toggle theme"></button>
            <div class="navbar__avatar" id="navbar-avatar">A</div>
          </div>
        </header>
        <main class="content" id="content"></main>
      </div>
    </div>
  `;

  shellEl = root.querySelector('#app-shell');
  contentEl = root.querySelector('#content');
  wireShell();
  return contentEl;
}

function wireShell() {
  const menuBtn = root.querySelector('#btn-menu');
  const scrim = root.querySelector('#sidebar-scrim');
  const themeBtn = root.querySelector('#btn-theme');
  const searchBtn = root.querySelector('#btn-search');
  const notifBtn = root.querySelector('#btn-notifications');
  const logoutBtn = root.querySelector('#sidebar-logout');
  const avatarEl = root.querySelector('#navbar-avatar');

  menuBtn.addEventListener('click', () => shellEl.classList.toggle('sidebar-open'));
  scrim.addEventListener('click', () => shellEl.classList.remove('sidebar-open'));

  const syncThemeIcon = () => {
    themeBtn.innerHTML = getTheme() === 'dark' ? icon('sun') : icon('moon');
  };
  syncThemeIcon();
  themeBtn.addEventListener('click', () => { toggleTheme(); syncThemeIcon(); });

  searchBtn.addEventListener('click', () => showToast('Global search is coming soon', 'info'));
  notifBtn.addEventListener('click', () => showToast('No new notifications', 'info'));

  logoutBtn.addEventListener('click', async () => {
    await logout();
    shellEl = null;
    contentEl = null;
    window.location.hash = '#/login';
    router.refresh();
  });

  const user = getCurrentUser();
  avatarEl.textContent = initials(user?.fullName || 'Admin');
}

function setActiveNav(path) {
  root.querySelectorAll('.sidebar__nav-item[data-path]').forEach(a => {
    a.classList.toggle('active', a.dataset.path === path);
  });
  shellEl?.classList.remove('sidebar-open');
}

/* ---- Login (no shell) ---- */
function mountLogin() {
  shellEl = null;
  contentEl = null;
  root.innerHTML = '';
  return root;
}

/* ---- Boot ---- */
initTheme(); // instant, no network — run first so the loading screen matches the user's theme

const loaderEl = document.getElementById('loader');
const loaderSubtitleEl = document.getElementById('loader-subtitle');

function updateLoaderStatus({ elapsed }) {
  if (!loaderSubtitleEl) return;
  if (elapsed < 15) {
    loaderSubtitleEl.textContent = 'Waking the backend server\u2026 this can take a moment on the first request.';
  } else if (elapsed < 45) {
    loaderSubtitleEl.textContent = 'Still starting up \u2014 free-tier servers can take up to a minute to wake from sleep.';
  } else {
    loaderSubtitleEl.textContent = `Still waiting (${elapsed}s)\u2026 hang tight, this can occasionally take a couple of minutes.`;
  }
}

waitForBackend({ onStatus: updateLoaderStatus }).then(startApp);

function startApp() {
  loaderEl?.classList.add('is-hidden');
  root.classList.remove('is-hidden');

  /* ---- Route registration ---- */
  registerLogin(renderLogin);
  registerRoute({ path: '/dashboard', title: 'Dashboard', render: renderDashboard });
  registerRoute({ path: '/users', title: 'Users', render: renderUsers });
  registerRoute({ path: '/hotels', title: 'Hotels', render: renderHotels });
  registerRoute({ path: '/esim', title: 'eSIM Plans', render: renderEsim });
  registerRoute({ path: '/tours', title: 'Tours', render: renderTours });
  registerRoute({ path: '/orders', title: 'Orders', render: renderOrders });
  registerRoute({ path: '/insurance', title: 'Insurance', render: renderInsurance });
  registerRoute({ path: '/profile', title: 'Profile', render: renderProfile });
  registerNotFound(renderNotFound);

  router = createRouter({
    mountLogin,
    mountShell,
    onRouteChange: ({ path, title }) => {
      const titleEl = root.querySelector('#navbar-title');
      if (titleEl) titleEl.textContent = title;
      setActiveNav(path);
    },
  });

  bootstrapSession().finally(() => router.refresh());
}