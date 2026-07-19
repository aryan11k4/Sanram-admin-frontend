import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { createTable, rowActionsHtml, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { confirmDialog, openModal, closeModal } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { debounce, initials, formatDate, capitalize } from '../shared/utils.js';

/* ---- Enum values (confirmed against backend) ------------------------------
   Role: Role entity constants — lowercase, includes "support".
   Status: derived in UserAdminService — lowercase; "locked" is a read-only,
   auto-derived state (from lockedUntil) and is NOT settable via the admin
   PUT, so it's excluded from the edit-form dropdown but still shown as a
   filter option and a badge state.
---------------------------------------------------------------------- */
const ROLES = ['customer', 'admin', 'vendor', 'support'];
const STATUS_FILTERS = ['active', 'inactive', 'locked'];
const STATUS_EDITABLE = ['active', 'inactive'];

let state = { search: '', role: '', status: '', page: 0, size: 10 };

async function fetchUsersPage() {
  const res = await api.get('/admin/users', {
    search: state.search || undefined,
    role: state.role || undefined,
    status: state.status || undefined,
    page: state.page,
    size: state.size,
  });
  return res.data; // { content, page, size, totalElements, totalPages, last }
}

function statusBadge(status) {
  const map = { active: 'success', inactive: 'neutral', locked: 'danger' };
  return `<span class="badge badge--${map[status] || 'neutral'}">${status ? capitalize(status) : '\u2014'}</span>`;
}

function verifiedBadge(v) {
  return v ? `<span class="badge badge--success">Verified</span>` : `<span class="badge badge--warning">Pending</span>`;
}

export function renderUsers(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Users</div>
        <div class="page-header__desc">Manage customer, vendor and admin accounts.</div>
      </div>
      <div class="page-header__actions">
        <button class="btn btn--primary" id="btn-add-user">${icon('plus')}Add User</button>
      </div>
    </div>

    <div class="card">
      <div class="card__body" style="padding-bottom: 0;">
        <div class="toolbar">
          <div class="toolbar__left">
            <div class="search-input">
              ${icon('search')}
              <input class="input" id="user-search" type="text" placeholder="Search by name or email\u2026" />
            </div>
            <div class="dropdown" id="role-filter-dropdown">
              <button class="btn" id="role-filter-btn">${icon('filter')}<span id="role-filter-label">All roles</span>${icon('chevronDown')}</button>
              <div class="dropdown__menu" id="role-filter-menu">
                <div class="dropdown__item active" data-role="">All roles</div>
                ${ROLES.map(r => `<div class="dropdown__item" data-role="${r}">${capitalize(r)}</div>`).join('')}
              </div>
            </div>
            <div class="dropdown" id="status-filter-dropdown">
              <button class="btn" id="status-filter-btn">${icon('filter')}<span id="status-filter-label">All statuses</span>${icon('chevronDown')}</button>
              <div class="dropdown__menu" id="status-filter-menu">
                <div class="dropdown__item active" data-status="">All statuses</div>
                ${STATUS_FILTERS.map(s => `<div class="dropdown__item" data-status="${s}">${capitalize(s)}</div>`).join('')}
              </div>
            </div>
          </div>
          <div class="toolbar__right">
            <button class="btn btn--icon" id="btn-refresh" aria-label="Refresh">${icon('refresh')}</button>
          </div>
        </div>
      </div>
      <div class="card__body" id="users-table-region"></div>
    </div>
  `;

  const tableRegion = container.querySelector('#users-table-region');
  const searchInput = container.querySelector('#user-search');
  const refreshBtn = container.querySelector('#btn-refresh');
  const roleBtn = container.querySelector('#role-filter-btn');
  const roleMenu = container.querySelector('#role-filter-menu');
  const roleLabel = container.querySelector('#role-filter-label');
  const statusBtn = container.querySelector('#status-filter-btn');
  const statusMenu = container.querySelector('#status-filter-menu');
  const statusLabel = container.querySelector('#status-filter-label');

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    let page;
    try {
      page = await fetchUsersPage();
    } catch (err) {
      tableRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load users', 'error');
      tableRegion.appendChild(createTable({ columns: [{ key: 'x', label: '' }], rows: [], emptyState: { icon: 'users', title: 'Could not load users', desc: 'Check your connection and try refreshing.' } }));
      return;
    }

    tableRegion.innerHTML = '';
    const table = createTable({
      rowId: (u) => u.userId,
      columns: [
        {
          key: 'fullName', label: 'Name', render: (u) => `
            <div class="cell-user">
              <div class="cell-avatar">${initials(u.fullName)}</div>
              <div>
                <div class="cell-primary">${u.fullName}</div>
                <div class="cell-secondary">Joined ${formatDate(u.createdAt)}</div>
              </div>
            </div>`,
        },
        { key: 'email', label: 'Email' },
        { key: 'phone', label: 'Phone', render: (u) => `${u.countryCode || ''} ${u.phone || '\u2014'}` },
        { key: 'role', label: 'Role', render: (u) => `<span class="badge badge--neutral">${capitalize(u.role)}</span>` },
        { key: 'isVerified', label: 'Verified', render: (u) => verifiedBadge(u.isVerified) },
        { key: 'status', label: 'Status', render: (u) => statusBadge(u.status) },
        { key: 'actions', label: '', align: 'right', render: () => rowActionsHtml() },
      ],
      rows: page.content,
      emptyState: { icon: 'users', title: 'No users found', desc: 'Try a different search term or clear filters.' },
    });
    tableRegion.appendChild(table);

    if (page.content.length) {
      tableRegion.appendChild(createPagination({
        page: page.page,
        totalPages: page.totalPages,
        totalElements: page.totalElements,
        pageSize: page.size,
        onChange: (p) => { state.page = p; load(); },
      }));
    }

    table.querySelectorAll('tbody tr').forEach(tr => {
      const id = Number(tr.dataset.id);
      const user = page.content.find(u => u.userId === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openUserView(user));
      tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openUserForm(user));
      tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => confirmDeleteUser(user));
    });
  }

  searchInput.addEventListener('input', debounce((e) => {
    state.search = e.target.value;
    state.page = 0;
    load();
  }, 350));

  refreshBtn.addEventListener('click', () => load());

  roleBtn.addEventListener('click', (e) => { e.stopPropagation(); roleMenu.classList.toggle('is-open'); });
  statusBtn.addEventListener('click', (e) => { e.stopPropagation(); statusMenu.classList.toggle('is-open'); });
  const closeMenus = () => { roleMenu.classList.remove('is-open'); statusMenu.classList.remove('is-open'); };
  document.addEventListener('click', closeMenus);

  roleMenu.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      state.role = item.dataset.role;
      state.page = 0;
      roleLabel.textContent = item.dataset.role ? capitalize(item.dataset.role) : 'All roles';
      roleMenu.querySelectorAll('.dropdown__item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      load();
    });
  });

  statusMenu.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      state.status = item.dataset.status;
      state.page = 0;
      statusLabel.textContent = item.dataset.status ? capitalize(item.dataset.status) : 'All statuses';
      statusMenu.querySelectorAll('.dropdown__item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      load();
    });
  });

  container.querySelector('#btn-add-user').addEventListener('click', () => openUserForm(null));

  function openUserView(user) {
    openSlideOver({
      title: user.fullName,
      subtitle: user.email,
      body: `
        <div class="detail-row"><div class="detail-row__label">User ID</div><div class="detail-row__value">#${user.userId}</div></div>
        <div class="detail-row"><div class="detail-row__label">Phone</div><div class="detail-row__value">${user.countryCode || ''} ${user.phone || '\u2014'}</div></div>
        <div class="detail-row"><div class="detail-row__label">Role</div><div class="detail-row__value">${capitalize(user.role)}</div></div>
        <div class="detail-row"><div class="detail-row__label">Verified</div><div class="detail-row__value">${user.isVerified ? 'Yes' : 'No'}</div></div>
        <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${user.status ? capitalize(user.status) : '\u2014'}</div></div>
        <div class="detail-row"><div class="detail-row__label">Joined</div><div class="detail-row__value">${formatDate(user.createdAt)}</div></div>
      `,
      actions: [
        { label: 'Close', variant: 'ghost', onClick: closeSlideOver },
        { label: 'Edit', variant: 'primary', onClick: () => { closeSlideOver(); setTimeout(() => openUserForm(user), 260); } },
      ],
    });
  }

  function openUserForm(user) {
    const isEdit = Boolean(user);
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Full name</label>
          <input class="input" name="fullName" required value="${isEdit ? user.fullName : ''}" />
        </div>
        ${isEdit
          ? `<div class="field field--span-2">
               <label class="field__label">Email</label>
               <input class="input" value="${user.email}" disabled />
             </div>`
          : `<div class="field field--span-2">
               <label class="field__label">Email</label>
               <input class="input" type="email" name="email" required />
             </div>`}
        <div class="field">
          <label class="field__label">Country code</label>
          <input class="input" name="countryCode" maxlength="5" placeholder="+91" value="${isEdit ? (user.countryCode || '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Phone</label>
          <input class="input" name="phone" value="${isEdit ? (user.phone || '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Role</label>
          <select class="select" name="role">
            ${ROLES.map(r => `<option value="${r}" ${isEdit && user.role === r ? 'selected' : ''}>${capitalize(r)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Status</label>
          ${isEdit && user.status === 'locked'
            ? `<input class="input" value="Locked (auto)" disabled title="Locked is auto-derived from lockedUntil and isn't directly settable." />`
            : `<select class="select" name="status">
                 ${STATUS_EDITABLE.map(s => `<option value="${s}" ${isEdit && user.status === s ? 'selected' : ''}>${capitalize(s)}</option>`).join('')}
               </select>`}
        </div>
        <div class="field">${isEdit && user.status === 'locked' ? '<label class="field__label">&nbsp;</label><div style="font-size:12px;color:var(--color-text-tertiary);padding-top:8px;">Auto-expires; not editable here.</div>' : ''}</div>
        <div class="field">
          <label class="field__label">Verified</label>
          <select class="select" name="isVerified">
            <option value="true" ${isEdit && user.isVerified ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !user.isVerified ? 'selected' : ''}>No</option>
          </select>
        </div>
        ${!isEdit ? `
        <div class="field">
          <label class="field__label">Password <span style="font-weight:400;color:var(--color-text-tertiary);">(optional)</span></label>
          <input class="input" type="password" name="password" placeholder="Leave blank to auto-generate" />
        </div>` : ''}
      </div>
    `;

    const { close } = openSlideOver({
      title: isEdit ? 'Edit User' : 'Add User',
      subtitle: isEdit ? `#${user.userId}` : 'Create a new account',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeSlideOver },
        {
          label: isEdit ? 'Save changes' : 'Create user',
          variant: 'primary',
          onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);

            try {
              if (isEdit) {
                const payload = {
                  fullName: fd.get('fullName'),
                  phone: fd.get('phone'),
                  countryCode: fd.get('countryCode'),
                  role: fd.get('role'),
                  isVerified: fd.get('isVerified') === 'true',
                };
                // No "status" form field is rendered when the user is locked
                // (auto-derived, not directly settable) — only send it when present.
                if (fd.has('status')) payload.status = fd.get('status');
                await api.put(`/admin/users/${user.userId}`, payload);
                showToast('User updated', 'success');
                close();
                load();
              } else {
                const res = await api.post('/admin/users', {
                  fullName: fd.get('fullName'),
                  email: fd.get('email'),
                  phone: fd.get('phone'),
                  countryCode: fd.get('countryCode'),
                  role: fd.get('role'),
                  status: fd.get('status'),
                  isVerified: fd.get('isVerified') === 'true',
                  password: fd.get('password') || undefined,
                });
                close();
                state.page = 0;
                load();
                if (res.data?.temporaryPassword) {
                  showTemporaryPassword(res.data.fullName, res.data.temporaryPassword);
                } else {
                  showToast('User created', 'success');
                }
              }
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to save user', 'error');
            }
          },
        },
      ],
    });
  }

  function showTemporaryPassword(fullName, password) {
    openModal({
      title: 'User created',
      body: `
        <p style="font-size:13px;color:var(--color-text-secondary);line-height:1.5;margin-bottom:12px;">
          A temporary password was generated for <strong>${fullName}</strong>. Share it securely &mdash; it won't be shown again.
        </p>
        <div class="input" style="display:flex;align-items:center;justify-content:space-between;font-family:var(--font-mono);user-select:all;">${password}</div>
      `,
      actions: [{ label: 'Done', variant: 'primary', onClick: closeModal }],
    });
  }

  function confirmDeleteUser(user) {
    confirmDialog({
      title: 'Delete user',
      message: `Are you sure you want to delete <strong>${user.fullName}</strong>? This action cannot be undone.`,
      confirmLabel: 'Delete user',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/users/${user.userId}`);
          showToast('User deleted', 'success');
          load();
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to delete user', 'error');
        }
      },
    });
  }

  load();

  return () => {
    document.removeEventListener('click', closeMenus);
  };
}