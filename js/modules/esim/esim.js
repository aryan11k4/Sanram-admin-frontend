import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { createTable, rowActionsHtml, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { openModal, closeModal, confirmDialog } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { debounce, formatCurrency } from '../shared/utils.js';

/* ---- Notes on data shape --------------------------------------------------
   vendorId exists on the plan schema but isn't implemented on the backend
   yet, so it's intentionally left out of every form here (create/edit) and
   never sent in request payloads — same treatment as the Hotels module.
   Coverage type is a free-ish enum; "local" / "regional" / "global" are the
   values seen in the API examples.
---------------------------------------------------------------------- */
const COVERAGE_TYPES = ['local', 'regional', 'global'];

let state = { keyword: '', coverageType: '', page: 0, size: 10 };

async function fetchPlansPage() {
  const res = await api.get('/esim/plans', {
    keyword: state.keyword || undefined,
    coverageType: state.coverageType || undefined,
    page: state.page,
    size: state.size,
  });
  return res.data; // { content, page, size, totalElements, totalPages, last }
}

function statusBadge(isActive) {
  return isActive ? `<span class="badge badge--success">Active</span>` : `<span class="badge badge--neutral">Inactive</span>`;
}

function stockBadge(stock) {
  if (stock === 0) return `<span class="badge badge--danger">Out of stock</span>`;
  if (stock <= 5) return `<span class="badge badge--warning">${stock} left</span>`;
  return `<span class="badge badge--neutral">${stock} in stock</span>`;
}

function dataLabel(plan) {
  return plan.isUnlimited ? 'Unlimited' : `${plan.dataAmountGb} GB`;
}

export function renderEsim(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">eSIM Plans</div>
        <div class="page-header__desc">Manage eSIM data plans and their country coverage.</div>
      </div>
      <div class="page-header__actions">
        <button class="btn btn--primary" id="btn-add-plan">${icon('plus')}Add Plan</button>
      </div>
    </div>

    <div class="card">
      <div class="card__body" style="padding-bottom: 0;">
        <div class="toolbar">
          <div class="toolbar__left">
            <div class="search-input">
              ${icon('search')}
              <input class="input" id="esim-search" type="text" placeholder="Search plans\u2026" />
            </div>
            <div class="dropdown" id="coverage-filter-dropdown">
              <button class="btn" id="coverage-filter-btn">${icon('filter')}<span id="coverage-filter-label">Any coverage</span>${icon('chevronDown')}</button>
              <div class="dropdown__menu" id="coverage-filter-menu">
                <div class="dropdown__item active" data-coverage="">Any coverage</div>
                ${COVERAGE_TYPES.map(c => `<div class="dropdown__item" data-coverage="${c}">${c[0].toUpperCase()}${c.slice(1)}</div>`).join('')}
              </div>
            </div>
          </div>
          <div class="toolbar__right">
            <button class="btn btn--icon" id="btn-refresh" aria-label="Refresh">${icon('refresh')}</button>
          </div>
        </div>
      </div>
      <div class="card__body" id="esim-table-region"></div>
    </div>
  `;

  const tableRegion = container.querySelector('#esim-table-region');
  const searchInput = container.querySelector('#esim-search');
  const refreshBtn = container.querySelector('#btn-refresh');
  const coverageBtn = container.querySelector('#coverage-filter-btn');
  const coverageMenu = container.querySelector('#coverage-filter-menu');
  const coverageLabel = container.querySelector('#coverage-filter-label');

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    let page;
    try {
      page = await fetchPlansPage();
    } catch (err) {
      tableRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load e-SIM plans', 'error');
      tableRegion.appendChild(createTable({ columns: [{ key: 'x', label: '' }], rows: [], emptyState: { icon: 'esim', title: 'Could not load plans', desc: 'Check your connection and try refreshing.' } }));
      return;
    }

    tableRegion.innerHTML = '';
    const table = createTable({
      rowId: (p) => p.esimPlanId,
      columns: [
        {
          key: 'planName', label: 'Plan Name', render: (p) => `
            <div class="cell-user">
              <div class="cell-avatar">${icon('esim')}</div>
              <div>
                <div class="cell-primary">${p.planName}</div>
                <div class="cell-secondary">${p.validityDays} day${p.validityDays === 1 ? '' : 's'} validity</div>
              </div>
            </div>`,
        },
        { key: 'coverageType', label: 'Coverage', render: (p) => `<span class="badge badge--neutral">${p.coverageType}</span>` },
        { key: 'data', label: 'Data', render: (p) => dataLabel(p) },
        { key: 'price', label: 'Price', render: (p) => formatCurrency(p.price, p.currencyCode || 'USD') },
        { key: 'stockAvailable', label: 'Stock', render: (p) => stockBadge(p.stockAvailable) },
        { key: 'isActive', label: 'Status', render: (p) => statusBadge(p.isActive) },
        { key: 'actions', label: '', align: 'right', render: () => rowActionsHtml() },
      ],
      rows: page.content,
      emptyState: { icon: 'esim', title: 'No e-SIM plans found', desc: 'Try a different search term or filter.' },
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
      const plan = page.content.find(p => p.esimPlanId === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openPlanDetail(plan.esimPlanId));
      tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openPlanForm(plan.esimPlanId));
      tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => confirmDeactivatePlan(plan));
    });
  }

  searchInput.addEventListener('input', debounce((e) => {
    state.keyword = e.target.value;
    state.page = 0;
    load();
  }, 350));

  refreshBtn.addEventListener('click', () => load());

  coverageBtn.addEventListener('click', (e) => { e.stopPropagation(); coverageMenu.classList.toggle('is-open'); });
  const closeCoverageMenu = () => coverageMenu.classList.remove('is-open');
  document.addEventListener('click', closeCoverageMenu);
  coverageMenu.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      state.coverageType = item.dataset.coverage;
      state.page = 0;
      coverageLabel.textContent = item.textContent;
      coverageMenu.querySelectorAll('.dropdown__item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      load();
    });
  });

  container.querySelector('#btn-add-plan').addEventListener('click', () => openPlanForm(null));

  /* ---- View: plan detail with country coverage section ---- */
  async function openPlanDetail(planId) {
    const { bodyEl } = openSlideOver({
      title: 'Loading\u2026',
      body: createLoadingState(),
      actions: [{ label: 'Close', variant: 'ghost', onClick: closeSlideOver }],
    });

    let detail;
    try {
      const res = await api.get(`/esim/plans/${planId}`);
      detail = res.data;
    } catch {
      bodyEl.innerHTML = '';
      showToast('Failed to load plan details', 'error');
      closeSlideOver();
      return;
    }

    renderPlanDetail(detail);
  }

  function renderPlanDetail(detail) {
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="detail-row"><div class="detail-row__label">Coverage type</div><div class="detail-row__value">${detail.coverageType}</div></div>
      <div class="detail-row"><div class="detail-row__label">Data</div><div class="detail-row__value">${dataLabel(detail)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Validity</div><div class="detail-row__value">${detail.validityDays} days</div></div>
      <div class="detail-row"><div class="detail-row__label">Voice minutes</div><div class="detail-row__value">${detail.voiceMinutes ?? '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">SMS count</div><div class="detail-row__value">${detail.smsCount ?? '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Price</div><div class="detail-row__value">${formatCurrency(detail.price, detail.currencyCode || 'USD')}</div></div>
      <div class="detail-row"><div class="detail-row__label">Stock available</div><div class="detail-row__value">${detail.stockAvailable}</div></div>
      <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${detail.isActive ? 'Active' : 'Inactive'}</div></div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:24px;margin-bottom:10px;">
        <div style="font-size:13px;font-weight:600;">Coverage Countries</div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn--sm" id="btn-bulk-countries">${icon('edit')}Edit list</button>
          <button class="btn btn--sm" id="btn-add-country">${icon('plus')}Add</button>
        </div>
      </div>
      <div id="country-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
    `;

    const chipsWrap = body.querySelector('#country-chips');
    if (!detail.countryIds || detail.countryIds.length === 0) {
      chipsWrap.innerHTML = `<div style="font-size:13px;color:var(--color-text-tertiary);">No countries added yet.</div>`;
    } else {
      detail.countryIds.forEach(cid => {
        const chip = document.createElement('span');
        chip.className = 'badge badge--neutral';
        chip.style.cursor = 'default';
        chip.innerHTML = `Country #${cid} <button type="button" aria-label="Remove country ${cid}" style="border:none;background:none;color:inherit;cursor:pointer;padding:0;margin-left:2px;display:inline-flex;">${icon('x')}</button>`;
        chip.querySelector('button').addEventListener('click', () => removeCountry(detail.esimPlanId, cid));
        chipsWrap.appendChild(chip);
      });
    }

    body.querySelector('#btn-add-country').addEventListener('click', () => openAddCountry(detail.esimPlanId));
    body.querySelector('#btn-bulk-countries').addEventListener('click', () => openBulkCountries(detail.esimPlanId, detail.countryIds || []));

    openSlideOver({
      title: detail.planName,
      subtitle: `Plan #${detail.esimPlanId}`,
      body,
      actions: [
        { label: 'Close', variant: 'ghost', onClick: closeSlideOver },
        { label: 'Edit plan', variant: 'primary', onClick: () => { closeSlideOver(); setTimeout(() => openPlanForm(detail.esimPlanId), 260); } },
      ],
    });
  }

  function removeCountry(planId, countryId) {
    confirmDialog({
      title: 'Remove country',
      message: `Remove country #${countryId} from this plan's coverage?`,
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/esim/plans/${planId}/countries/${countryId}`);
          showToast('Country removed', 'success');
          openPlanDetail(planId);
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to remove country', 'error');
        }
      },
    });
  }

  function openAddCountry(planId) {
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="field">
        <label class="field__label">Country ID</label>
        <input class="input" type="number" name="countryId" min="1" required placeholder="e.g. 12" />
      </div>
    `;
    openModal({
      title: 'Add Country',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: 'Add', variant: 'primary', onClick: async () => {
            if (!form.reportValidity()) return;
            const countryId = Number(new FormData(form).get('countryId'));
            try {
              await api.post(`/admin/esim/plans/${planId}/countries/${countryId}`);
              showToast('Country added', 'success');
              closeModal();
              openPlanDetail(planId);
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to add country', 'error');
            }
          },
        },
      ],
    });
  }

  function openBulkCountries(planId, currentIds) {
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="field">
        <label class="field__label">Country IDs (comma-separated)</label>
        <textarea class="input" name="countryIds" rows="3" placeholder="e.g. 1, 4, 12, 27">${currentIds.join(', ')}</textarea>
      </div>
      <p style="font-size:12px;color:var(--color-text-tertiary);margin-top:8px;">This replaces the plan's entire coverage list.</p>
    `;
    openModal({
      title: 'Edit Coverage List',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: 'Save list', variant: 'primary', onClick: async () => {
            const raw = new FormData(form).get('countryIds');
            const countryIds = raw.split(',').map(s => s.trim()).filter(Boolean).map(Number).filter(n => !Number.isNaN(n));
            try {
              await api.put(`/admin/esim/plans/${planId}/countries`, { countryIds });
              showToast('Coverage list updated', 'success');
              closeModal();
              openPlanDetail(planId);
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to update coverage list', 'error');
            }
          },
        },
      ],
    });
  }

  /* ---- Add / Edit plan form ---- */
  async function openPlanForm(planId) {
    const isEdit = Boolean(planId);
    let plan = null;
    if (isEdit) {
      try {
        const res = await api.get(`/esim/plans/${planId}`);
        plan = res.data;
      } catch {
        showToast('Failed to load plan', 'error');
        return;
      }
    }

    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Plan name</label>
          <input class="input" name="planName" required value="${isEdit ? plan.planName : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Coverage type</label>
          <select class="select" name="coverageType">
            ${COVERAGE_TYPES.map(c => `<option value="${c}" ${isEdit && plan.coverageType === c ? 'selected' : ''}>${c[0].toUpperCase()}${c.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Unlimited data</label>
          <select class="select" name="isUnlimited" id="field-unlimited">
            <option value="false" ${isEdit && !plan.isUnlimited ? 'selected' : ''}>No</option>
            <option value="true" ${isEdit && plan.isUnlimited ? 'selected' : ''}>Yes</option>
          </select>
        </div>
        <div class="field" id="field-data-wrap">
          <label class="field__label">Data amount (GB)</label>
          <input class="input" type="number" min="0" step="0.1" name="dataAmountGb" value="${isEdit ? (plan.dataAmountGb ?? '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Validity (days)</label>
          <input class="input" type="number" min="1" name="validityDays" required value="${isEdit ? plan.validityDays : 7}" />
        </div>
        <div class="field">
          <label class="field__label">Voice minutes</label>
          <input class="input" type="number" min="0" name="voiceMinutes" value="${isEdit ? (plan.voiceMinutes ?? 0) : 0}" />
        </div>
        <div class="field">
          <label class="field__label">SMS count</label>
          <input class="input" type="number" min="0" name="smsCount" value="${isEdit ? (plan.smsCount ?? 0) : 0}" />
        </div>
        <div class="field">
          <label class="field__label">Currency</label>
          <input class="input" name="currencyCode" maxlength="3" value="${isEdit ? plan.currencyCode : 'USD'}" />
        </div>
        <div class="field">
          <label class="field__label">Price</label>
          <input class="input" type="number" min="0" step="0.01" name="price" required value="${isEdit ? plan.price : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Stock available</label>
          <input class="input" type="number" min="0" name="stockAvailable" required value="${isEdit ? plan.stockAvailable : 0}" />
        </div>
        <div class="field">
          <label class="field__label">Active</label>
          <select class="select" name="isActive">
            <option value="true" ${!isEdit || plan.isActive ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !plan.isActive ? 'selected' : ''}>No</option>
          </select>
        </div>
      </div>
    `;

    // Data amount is meaningless once "Unlimited" is set — disable it for clarity.
    const unlimitedSelect = form.querySelector('#field-unlimited');
    const dataInput = form.querySelector('[name="dataAmountGb"]');
    const syncDataField = () => { dataInput.disabled = unlimitedSelect.value === 'true'; };
    syncDataField();
    unlimitedSelect.addEventListener('change', syncDataField);

    openSlideOver({
      title: isEdit ? 'Edit e-SIM Plan' : 'Add e-SIM Plan',
      subtitle: isEdit ? `#${planId}` : 'Create a new plan',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeSlideOver },
        {
          label: isEdit ? 'Save changes' : 'Create plan',
          variant: 'primary',
          onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const isUnlimited = fd.get('isUnlimited') === 'true';
            const payload = {
              planName: fd.get('planName'),
              coverageType: fd.get('coverageType'),
              dataAmountGb: isUnlimited ? null : Number(fd.get('dataAmountGb')),
              isUnlimited,
              validityDays: Number(fd.get('validityDays')),
              voiceMinutes: Number(fd.get('voiceMinutes')),
              smsCount: Number(fd.get('smsCount')),
              currencyCode: fd.get('currencyCode'),
              price: Number(fd.get('price')),
              stockAvailable: Number(fd.get('stockAvailable')),
              isActive: fd.get('isActive') === 'true',
              // vendorId intentionally omitted — not implemented on the backend yet.
            };
            try {
              if (isEdit) await api.put(`/admin/esim/plans/${planId}`, payload);
              else await api.post('/admin/esim/plans', payload);
              showToast(isEdit ? 'Plan updated' : 'Plan created', 'success');
              closeSlideOver();
              load();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to save plan', 'error');
            }
          },
        },
      ],
    });
  }

  function confirmDeactivatePlan(plan) {
    confirmDialog({
      title: 'Deactivate plan',
      message: `Deactivate <strong>${plan.planName}</strong>? It will no longer be purchasable. (This is a soft deactivation, not a permanent delete.)`,
      confirmLabel: 'Deactivate',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/esim/plans/${plan.esimPlanId}`);
          showToast('Plan deactivated', 'success');
          load();
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to deactivate plan', 'error');
        }
      },
    });
  }

  load();

  return () => {
    document.removeEventListener('click', closeCoverageMenu);
  };
}
