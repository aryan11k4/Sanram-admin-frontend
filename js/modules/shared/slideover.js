import { icon } from './icons.js';

let scrimEl = null;

function ensureScrim() {
  if (scrimEl) return scrimEl;
  scrimEl = document.createElement('div');
  scrimEl.className = 'slideover-scrim';
  document.body.appendChild(scrimEl);
  scrimEl.addEventListener('click', (e) => {
    if (e.target === scrimEl) closeSlideOver();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && scrimEl.classList.contains('is-open')) closeSlideOver();
  });
  return scrimEl;
}

export function closeSlideOver() {
  if (!scrimEl) return;
  scrimEl.classList.remove('is-open');
  setTimeout(() => { scrimEl.innerHTML = ''; }, 260);
}

/**
 * Open a slide-over panel (used for View / Edit flows instead of a popup).
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.subtitle]
 * @param {HTMLElement|string} opts.body
 * @param {Array<{label:string, variant?:string, onClick:Function}>} [opts.actions]
 */
export function openSlideOver({ title, subtitle, body, actions = [] }) {
  const scrim = ensureScrim();
  scrim.innerHTML = '';

  const panel = document.createElement('div');
  panel.className = 'slideover';

  const header = document.createElement('div');
  header.className = 'slideover__header';
  header.innerHTML = `<div><div class="slideover__title">${title}</div>${subtitle ? `<div class="slideover__subtitle">${subtitle}</div>` : ''}</div>`;
  const closeBtn = document.createElement('button');
  closeBtn.className = 'icon-close';
  closeBtn.innerHTML = icon('x');
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('click', closeSlideOver);
  header.appendChild(closeBtn);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'slideover__body';
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof HTMLElement) bodyEl.appendChild(body);

  panel.appendChild(header);
  panel.appendChild(bodyEl);

  if (actions.length) {
    const footer = document.createElement('div');
    footer.className = 'slideover__footer';
    actions.forEach(a => {
      const btn = document.createElement('button');
      btn.className = `btn${a.variant ? ` btn--${a.variant}` : ''}`;
      btn.textContent = a.label;
      btn.addEventListener('click', () => a.onClick?.());
      footer.appendChild(btn);
    });
    panel.appendChild(footer);
  }

  scrim.appendChild(panel);
  requestAnimationFrame(() => scrim.classList.add('is-open'));
  return { close: closeSlideOver, bodyEl };
}
