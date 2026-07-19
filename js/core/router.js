/**
 * Minimal hash-based router.
 *
 * The app has two "layouts": the bare login page, and the sidebar+navbar
 * shell that wraps every authenticated page. Rather than hard-code that
 * knowledge here, the router asks its host (app.js) for the right
 * container via `mountLogin()` / `mountShell()` and just handles path
 * matching, the auth guard, and page lifecycle (destroy the previous
 * page's listeners/intervals before mounting the next one).
 */
import { isAuthenticated } from './auth.js';

const routes = [];
let notFoundRoute = { title: 'Not found', render: (el) => { el.textContent = 'Not found'; } };
let loginRoute = null;
let activeDestroy = null;

/** Register a page that renders inside the authenticated shell. */
export function registerRoute({ path, title, render }) {
  routes.push({ path, title, render });
}

/** Register the 404 fallback. */
export function registerNotFound(render) {
  notFoundRoute = { title: 'Not found', render };
}

/** Register the login page, rendered outside the shell. */
export function registerLogin(render) {
  loginRoute = { title: 'Sign in', render };
}

function currentPath() {
  return (window.location.hash || '#/dashboard').replace('#', '') || '/dashboard';
}

async function renderInto(container, meta) {
  if (typeof activeDestroy === 'function') {
    try { activeDestroy(); } catch { /* no-op */ }
  }
  activeDestroy = null;
  container.innerHTML = '';
  const result = await meta.render(container);
  if (typeof result === 'function') activeDestroy = result;
}

/**
 * @param {object} handlers
 * @param {()=>HTMLElement} handlers.mountLogin - tears down the shell (if any) and returns a bare container for the login page
 * @param {()=>HTMLElement} handlers.mountShell - ensures the sidebar/navbar shell exists and returns its #content element
 * @param {(meta:{path:string,title:string})=>void} [handlers.onRouteChange] - fired after each successful render, for navbar title / active sidebar link sync
 */
export function createRouter({ mountLogin, mountShell, onRouteChange }) {
  async function run() {
    const path = currentPath();

    if (path === '/login') {
      if (isAuthenticated()) { window.location.hash = '#/dashboard'; return; }
      const container = mountLogin();
      await renderInto(container, loginRoute);
      onRouteChange?.({ path, title: loginRoute.title });
      return;
    }

    if (!isAuthenticated()) {
      window.location.hash = '#/login';
      return;
    }

    const route = routes.find(r => r.path === path) || notFoundRoute;
    const container = mountShell();
    await renderInto(container, route);
    onRouteChange?.({ path, title: route.title });
  }

  window.addEventListener('hashchange', run);
  run();

  return { refresh: run };
}
