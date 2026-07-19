import { icon } from '../shared/icons.js';

export function renderInsurance(container) {
  container.innerHTML = `
    <div class="coming-soon">
      <div class="coming-soon__inner">
        <div class="coming-soon__illustration">${icon('insurance')}</div>
        <div class="coming-soon__eyebrow">Insurance module</div>
        <div class="coming-soon__title">Coming Soon</div>
        <div class="coming-soon__desc">Insurance plan management is on the roadmap and will appear here once the backend module ships.</div>
      </div>
    </div>
  `;
}
