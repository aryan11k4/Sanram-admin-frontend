import { icon } from './icons.js';

let stack = null;

function ensureStack() {
  if (stack) return stack;
  stack = document.createElement('div');
  stack.className = 'toast-stack';
  document.body.appendChild(stack);
  return stack;
}

const ICONS = { success: 'check', error: 'alertTriangle', info: 'info' };

/**
 * Show a transient toast notification.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 * @param {number} duration - ms before auto-dismiss
 */
export function showToast(message, type = 'info', duration = 3200) {
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.innerHTML = `${icon(ICONS[type] || 'info')}<span>${message}</span>`;
  ensureStack().appendChild(el);

  const remove = () => {
    el.style.transition = 'opacity 160ms ease, transform 160ms ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(4px)';
    setTimeout(() => el.remove(), 160);
  };

  setTimeout(remove, duration);
  el.addEventListener('click', remove);
}
