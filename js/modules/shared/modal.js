import { icon } from './icons.js';

let overlayEl = null;

function ensureOverlay() {
  if (overlayEl) return overlayEl;
  overlayEl = document.createElement('div');
  overlayEl.className = 'overlay';
  document.body.appendChild(overlayEl);
  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayEl.classList.contains('is-open')) closeModal();
  });
  return overlayEl;
}

export function closeModal() {
  if (!overlayEl) return;
  overlayEl.classList.remove('is-open');
  setTimeout(() => { overlayEl.innerHTML = ''; }, 180);
}

/**
 * Open a modal dialog.
 * @param {object} opts
 * @param {string} opts.title
 * @param {HTMLElement|string} opts.body - node or HTML string
 * @param {Array<{label:string, variant?:string, onClick:Function}>} opts.actions
 * @param {'md'|'lg'} opts.size
 */
export function openModal({ title, body, actions = [], size = 'md' }) {
  const overlay = ensureOverlay();
  overlay.innerHTML = '';

  const modal = document.createElement('div');
  modal.className = `modal${size === 'lg' ? ' modal--lg' : ''}`;

  const header = document.createElement('div');
  header.className = 'modal__header';
  header.innerHTML = `<div class="modal__title">${title}</div>`;
  const closeBtn = document.createElement('button');
  closeBtn.className = 'icon-close';
  closeBtn.innerHTML = icon('x');
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('click', closeModal);
  header.appendChild(closeBtn);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal__body';
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof HTMLElement) bodyEl.appendChild(body);

  modal.appendChild(header);
  modal.appendChild(bodyEl);

  if (actions.length) {
    const footer = document.createElement('div');
    footer.className = 'modal__footer';
    actions.forEach(a => {
      const btn = document.createElement('button');
      btn.className = `btn${a.variant ? ` btn--${a.variant}` : ''}`;
      btn.textContent = a.label;
      btn.addEventListener('click', () => a.onClick?.());
      footer.appendChild(btn);
    });
    modal.appendChild(footer);
  }

  overlay.appendChild(modal);
  requestAnimationFrame(() => overlay.classList.add('is-open'));
  return { close: closeModal, bodyEl };
}

/** Convenience helper for a destructive confirmation dialog. */
export function confirmDialog({ title, message, confirmLabel = 'Delete', onConfirm }) {
  openModal({
    title,
    body: `<p style="font-size:14px;color:var(--color-text-secondary);line-height:1.5;">${message}</p>`,
    actions: [
      { label: 'Cancel', variant: 'ghost', onClick: closeModal },
      { label: confirmLabel, variant: 'danger', onClick: () => { onConfirm?.(); closeModal(); } },
    ],
  });
}
