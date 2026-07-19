import { icon } from '../shared/icons.js';
import { getCurrentUser, updateProfile, logout } from '../../core/auth.js';
import { ApiError } from '../../core/api.js';
import { openModal, closeModal } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { initials, formatDate } from '../shared/utils.js';

export function renderProfile(container) {
  const user = getCurrentUser();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Profile</div>
        <div class="page-header__desc">Your account details and security settings.</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px;">
      <div class="card__body">
        <div class="profile-header">
          <div class="profile-avatar">${initials(user?.fullName)}</div>
          <div>
            <div style="font-size:18px;font-weight:600;">${user?.fullName || 'Admin User'}</div>
            <div style="font-size:13px;color:var(--color-text-secondary);">${user?.email || '\u2014'}</div>
            <span class="badge badge--neutral" style="margin-top:6px;">${user?.role || 'Admin'}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="two-col-grid">
      <div class="card">
        <div class="card__header">
          <div class="card__title">Account Information</div>
          <button class="btn btn--sm" id="btn-edit-profile">${icon('edit')}Edit Profile</button>
        </div>
        <div class="card__body">
          <div class="detail-row"><div class="detail-row__label">Full name</div><div class="detail-row__value">${user?.fullName || '\u2014'}</div></div>
          <div class="detail-row"><div class="detail-row__label">Email</div><div class="detail-row__value">${user?.email || '\u2014'}</div></div>
          <div class="detail-row"><div class="detail-row__label">Phone</div><div class="detail-row__value">${user?.countryCode || ''} ${user?.phone || '\u2014'}</div></div>
          <div class="detail-row"><div class="detail-row__label">Role</div><div class="detail-row__value">${user?.role || '\u2014'}</div></div>
          <div class="detail-row"><div class="detail-row__label">Verified</div><div class="detail-row__value">${user?.isVerified ? 'Yes' : 'No'}</div></div>
          <div class="detail-row"><div class="detail-row__label">Member since</div><div class="detail-row__value">${formatDate(user?.createdAt)}</div></div>
        </div>
      </div>

      <div class="card">
        <div class="card__header">
          <div class="card__title">Security</div>
        </div>
        <div class="card__body" style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn" id="btn-change-password" style="justify-content:flex-start;">${icon('lock')}Change Password</button>
          <button class="btn btn--danger" id="btn-logout" style="justify-content:flex-start;">${icon('logout')}Logout</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#btn-edit-profile').addEventListener('click', () => openEditProfile(user));
  container.querySelector('#btn-change-password').addEventListener('click', () => openChangePassword());
  container.querySelector('#btn-logout').addEventListener('click', () => handleLogout());
}

function openEditProfile(user) {
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="field" style="margin-bottom:16px;">
      <label class="field__label">Full name</label>
      <input class="input" name="fullName" required value="${user?.fullName || ''}" />
    </div>
    <div class="field" style="margin-bottom:16px;">
      <label class="field__label">Phone</label>
      <input class="input" name="phone" value="${user?.phone || ''}" />
    </div>
    <div class="field">
      <label class="field__label">Country code</label>
      <input class="input" name="countryCode" maxlength="5" placeholder="+91" value="${user?.countryCode || ''}" />
    </div>
  `;

  openModal({
    title: 'Edit Profile',
    body: form,
    actions: [
      { label: 'Cancel', variant: 'ghost', onClick: closeModal },
      {
        label: 'Save changes',
        variant: 'primary',
        onClick: async () => {
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          try {
            await updateProfile({
              fullName: fd.get('fullName'),
              phone: fd.get('phone'),
              countryCode: fd.get('countryCode'),
            });
            showToast('Profile updated', 'success');
            closeModal();
            window.location.hash = '#/profile';
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } catch (err) {
            showToast(err instanceof ApiError ? err.message : 'Failed to update profile', 'error');
          }
        },
      },
    ],
  });
}

function openChangePassword() {
  // Note: no /api/auth/change-password endpoint is exposed in the current
  // API surface, so this collects the new credentials but surfaces a clear
  // "not yet wired" message rather than silently pretending to succeed.
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="field" style="margin-bottom:16px;">
      <label class="field__label">Current password</label>
      <input class="input" type="password" name="current" required />
    </div>
    <div class="field" style="margin-bottom:16px;">
      <label class="field__label">New password</label>
      <input class="input" type="password" name="next" required />
    </div>
    <div class="field">
      <label class="field__label">Confirm new password</label>
      <input class="input" type="password" name="confirm" required />
    </div>
  `;

  openModal({
    title: 'Change Password',
    body: form,
    actions: [
      { label: 'Cancel', variant: 'ghost', onClick: closeModal },
      {
        label: 'Update password',
        variant: 'primary',
        onClick: () => {
          if (!form.reportValidity()) return;
          if (form.next.value !== form.confirm.value) {
            showToast('New passwords do not match', 'error');
            return;
          }
          closeModal();
          showToast('Password change endpoint is not available in the API yet', 'info');
        },
      },
    ],
  });
}

async function handleLogout() {
  await logout();
  showToast('Signed out', 'success');
  window.location.hash = '#/login';
  window.location.reload();
}
