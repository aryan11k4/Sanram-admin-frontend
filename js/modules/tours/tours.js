import { icon } from '../shared/icons.js';

export function renderTours(container) {
  container.innerHTML = `
    <div class="coming-soon">
      <div class="coming-soon__inner">
        <div class="coming-soon__illustration">${icon('compass')}</div>
        <div class="coming-soon__eyebrow">Tours module</div>
        <div class="coming-soon__title">Coming Soon</div>
        <div class="coming-soon__desc">Tour package management is on the roadmap and will appear here once the backend module ships.</div>
      </div>
    </div>
  `;
}
