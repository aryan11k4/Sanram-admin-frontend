import { login } from '../../core/auth.js';
import { ApiError } from '../../core/api.js';
import { showToast } from '../shared/toast.js';
import { createSpinner } from '../shared/spinner.js';

/** Renders the login page. Not part of the sidebar/navbar shell. */
export function renderLogin(container) {
  container.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-card__logo">TP</div>
        <div class="auth-card__title">Sign in to Admin</div>
        <div class="auth-card__desc">Travel Platform &mdash; internal dashboard</div>
        <div class="auth-card__error" id="login-error"></div>
        <form id="login-form" novalidate>
          <div class="field">
            <label class="field__label" for="email">Email</label>
            <input class="input" type="email" id="email" name="email" placeholder="you@company.com" autocomplete="username" required />
          </div>
          <div class="field">
            <label class="field__label" for="password">Password</label>
            <input class="input" type="password" id="password" name="password" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" autocomplete="current-password" required />
          </div>
          <button type="submit" class="btn btn--primary" id="login-submit" style="height:38px;">Sign in</button>
        </form>
        <div class="auth-card__hint">Uses your Travel Platform admin credentials.</div>
      </div>
    </div>
  `;

  const form = container.querySelector('#login-form');
  const errorEl = container.querySelector('#login-error');
  const submitBtn = container.querySelector('#login-submit');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.classList.remove('is-visible');

    const email = form.email.value.trim();
    const password = form.password.value;

    submitBtn.disabled = true;
    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = '';
    submitBtn.appendChild(createSpinner());

    try {
      await login(email, password);
      showToast('Signed in successfully', 'success');
      window.location.hash = '#/dashboard';
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.';
      errorEl.textContent = message;
      errorEl.classList.add('is-visible');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}
