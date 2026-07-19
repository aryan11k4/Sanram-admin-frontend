import { icon } from './icons.js';

/** Renders the 404 / route-not-found page into the given container. */
export function renderNotFound(container) {
  container.innerHTML = `
    <div class="state-block state-block--lg">
      <div class="state-block__icon" style="width:64px;height:64px;">${icon('ghost404')}</div>
      <div class="state-block__title" style="font-size:20px;">Page not found</div>
      <div class="state-block__desc">The page you're looking for doesn't exist or may have been moved.</div>
      <button class="btn btn--primary btn--sm" id="notfound-home" style="margin-top:4px;">Back to dashboard</button>
    </div>
  `;
  container.querySelector('#notfound-home').addEventListener('click', () => {
    window.location.hash = '#/dashboard';
  });
}
