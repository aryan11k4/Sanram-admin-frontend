import { icon } from '../shared/icons.js';
import { createTable, rowActionsHtml, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { confirmDialog } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { debounce, initials, formatDate } from '../shared/utils.js';

/* ---- Mock data -----------------------------------------------------------
   The Users admin CRUD has no backend endpoint in the current API surface
   (only /api/auth/* is exposed), so per the brief this page runs entirely
   on mock JSON. Swap `fetchUsers/saveUser/deleteUserById` for real calls
   against /api/admin/users once that module ships — the rest of the page
   (table, filters, slide-over) will not need to change.
---------------------------------------------------------------------- */
const ROLES = ['Admin', 'Vendor', 'Customer'];
const FIRST_NAMES = ['Ananya', 'Rahul', 'Priya', 'Karan', 'Fatima', 'Vikram', 'Sneha', 'Arjun', 'Meera', 'Rohan', 'Divya', 'Aditya', 'Kavya', 'Sameer', 'Isha'];
const LAST_NAMES = ['Sharma', 'Verma', 'Nair', 'Mehta', 'Sheikh', 'Rao', 'Kapoor', 'Iyer', 'Singh', 'Gupta', 'Chawla', 'Bose', 'Patel', 'Reddy', 'Malhotra'];

function seedUsers(count = 47) {
  const users = [];
  for (let i = 1; i <= count; i++) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const role = ROLES[i % ROLES.length];
    users.push({
      id: i,
      fullName: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`,
      phone: `+91 9${String(100000000 + i * 137).slice(0, 9)}`,
      role,
      isVerified: i % 3 !== 0,
      status: i % 11 === 0 ? 'Suspended' : (i % 5 === 0 ? 'Inactive' : 'Active'),
      createdAt: new Date(Date.now() - i * 86400000).toISOString(),
    });
  }
  return users;
}

let allUsers = seedUsers();
let state = { search: '', role: '', page: 0, pageSize: 8 };

function fetchUsers() {
  // Simulated async "API" over the mock array — filter, then paginate.
  const filtered = allUsers.filter(u => {
    const matchesSearch = !state.search ||
      u.fullName.toLowerCase().includes(state.search.toLowerCase()) ||
      u.email.toLowerCase().includes(state.search.toLowerCase());
    const matchesRole = !state.role || u.role === state.role;
    return matchesSearch && matchesRole;
  });
  const totalElements = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / state.pageSize));
  state.page = Math.min(state.page, totalPages - 1);
  const start = state.page * state.pageSize;
  const rows = filtered.slice(start, start + state.pageSize);
  return new Promise(resolve => setTimeout(() => resolve({ rows, totalElements, totalPages }), 220));
}

function statusBadge(status) {
  const map = { Active: 'success', Inactive: 'neutral', Suspended: 'danger' };
  return `<span class="badge badge--${map[status] || 'neutral'}">${status}</span>`;
}

function verifiedBadge(v) {
  return v
    ? `<span class="badge badge--success">Verified</span>`
    : `<span class="badge badge--warning">Pending</span>`;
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
                ${ROLES.map(r => `<div class="dropdown__item" data-role="${r}">${r}</div>`).join('')}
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

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    const { rows, totalElements, totalPages } = await fetchUsers();

    tableRegion.innerHTML = '';
    const table = createTable({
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
        { key: 'phone', label: 'Phone' },
        { key: 'role', label: 'Role', render: (u) => `<span class="badge badge--neutral">${u.role}</span>` },
        { key: 'isVerified', label: 'Verified', render: (u) => verifiedBadge(u.isVerified) },
        { key: 'status', label: 'Status', render: (u) => statusBadge(u.status) },
        { key: 'actions', label: '', align: 'right', render: () => rowActionsHtml() },
      ],
      rows,
      emptyState: { icon: 'users', title: 'No users found', desc: 'Try a different search term or clear filters.' },
    });
    tableRegion.appendChild(table);

    if (rows.length) {
      tableRegion.appendChild(createPagination({
        page: state.page,
        totalPages,
        totalElements,
        pageSize: state.pageSize,
        onChange: (p) => { state.page = p; load(); },
      }));
    }

    table.querySelectorAll('tbody tr').forEach(tr => {
      const id = Number(tr.dataset.id);
      const user = allUsers.find(u => u.id === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openUserView(user));
      tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openUserForm(user));
      tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => confirmDeleteUser(user));
    });
  }

  searchInput.addEventListener('input', debounce((e) => {
    state.search = e.target.value;
    state.page = 0;
    load();
  }, 300));

  refreshBtn.addEventListener('click', () => {
    refreshBtn.classList.add('is-spinning');
    load().finally(() => refreshBtn.classList.remove('is-spinning'));
  });

  roleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    roleMenu.classList.toggle('is-open');
  });
  const closeRoleMenu = () => roleMenu.classList.remove('is-open');
  document.addEventListener('click', closeRoleMenu);
  roleMenu.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      state.role = item.dataset.role;
      state.page = 0;
      roleLabel.textContent = item.dataset.role || 'All roles';
      roleMenu.querySelectorAll('.dropdown__item').forEach(i => i.classList.remove('active'));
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
        <div class="detail-row"><div class="detail-row__label">User ID</div><div class="detail-row__value">#${user.id}</div></div>
        <div class="detail-row"><div class="detail-row__label">Phone</div><div class="detail-row__value">${user.phone}</div></div>
        <div class="detail-row"><div class="detail-row__label">Role</div><div class="detail-row__value">${user.role}</div></div>
        <div class="detail-row"><div class="detail-row__label">Verified</div><div class="detail-row__value">${user.isVerified ? 'Yes' : 'No'}</div></div>
        <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${user.status}</div></div>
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
    form.id = 'user-form';
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Full name</label>
          <input class="input" name="fullName" required value="${isEdit ? user.fullName : ''}" />
        </div>
        <div class="field field--span-2">
          <label class="field__label">Email</label>
          <input class="input" type="email" name="email" required value="${isEdit ? user.email : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Phone</label>
          <input class="input" name="phone" value="${isEdit ? user.phone : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Role</label>
          <select class="select" name="role">
            ${ROLES.map(r => `<option value="${r}" ${isEdit && user.role === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Status</label>
          <select class="select" name="status">
            ${['Active', 'Inactive', 'Suspended'].map(s => `<option value="${s}" ${isEdit && user.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Verified</label>
          <select class="select" name="isVerified">
            <option value="true" ${isEdit && user.isVerified ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !user.isVerified ? 'selected' : ''}>No</option>
          </select>
        </div>
      </div>
    `;

    const { close } = openSlideOver({
      title: isEdit ? 'Edit User' : 'Add User',
      subtitle: isEdit ? `#${user.id}` : 'Create a new account',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeSlideOver },
        {
          label: isEdit ? 'Save changes' : 'Create user',
          variant: 'primary',
          onClick: () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const payload = {
              fullName: fd.get('fullName'),
              email: fd.get('email'),
              phone: fd.get('phone'),
              role: fd.get('role'),
              status: fd.get('status'),
              isVerified: fd.get('isVerified') === 'true',
            };
            if (isEdit) {
              Object.assign(user, payload);
              showToast('User updated', 'success');
            } else {
              allUsers.unshift({ id: Math.max(...allUsers.map(u => u.id)) + 1, createdAt: new Date().toISOString(), ...payload });
              showToast('User created', 'success');
            }
            close();
            state.page = 0;
            load();
          },
        },
      ],
    });
  }

  function confirmDeleteUser(user) {
    confirmDialog({
      title: 'Delete user',
      message: `Are you sure you want to delete <strong>${user.fullName}</strong>? This action cannot be undone.`,
      confirmLabel: 'Delete user',
      onConfirm: () => {
        allUsers = allUsers.filter(u => u.id !== user.id);
        showToast('User deleted', 'success');
        load();
      },
    });
  }

  load();

  return () => {
    document.removeEventListener('click', closeRoleMenu);
  };
}
