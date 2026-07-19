import { icon } from './icons.js';

/**
 * Returns an empty-state block: icon, title, short description, optional action.
 * @param {object} opts
 * @param {string} opts.icon - icon name from icons.js
 * @param {string} opts.title
 * @param {string} opts.desc
 * @param {{label:string, onClick:Function}} [opts.action]
 */
export function createEmptyState({ icon: iconName = 'inbox', title, desc, action }) {
  const wrap = document.createElement('div');
  wrap.className = 'state-block';
  wrap.innerHTML = `
    <div class="state-block__icon">${icon(iconName)}</div>
    <div class="state-block__title">${title}</div>
    ${desc ? `<div class="state-block__desc">${desc}</div>` : ''}
  `;
  if (action) {
    const btn = document.createElement('button');
    btn.className = 'btn btn--primary btn--sm';
    btn.style.marginTop = '4px';
    btn.textContent = action.label;
    btn.addEventListener('click', action.onClick);
    wrap.appendChild(btn);
  }
  return wrap;
}
