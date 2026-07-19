import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { createTable, rowActionsHtml, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { openModal, closeModal, confirmDialog } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { debounce, formatCurrency } from '../shared/utils.js';

/* ---- Notes -----------------------------------------------------------
   This page only manages packageType = "tour" (search uses /api/packages/tour).
   Honeymoon and senior ("Zindagi Dobara") packages share the same admin
   CRUD endpoints (/api/admin/packages/**) — if you want separate pages for
   those, this file is the template; just point the list fetch at
   /api/packages/honeymoon or /api/packages/senior and hardcode that
   packageType on create.
   vendorId is intentionally omitted everywhere — not implemented on the
   backend yet, same treatment as Hotels and eSIM.
   componentType values assumed: "hotel" | "esim" | "ticket" (inferred from
   the roomTypeId / esimPlanId / ticketVariantId fields on the schema).
------------------------------------------------------------------------ */
const PACKAGE_TYPE = 'tour';
const COMPONENT_TYPES = ['hotel', 'esim', 'ticket'];

let state = { keyword: '', cityId: '', page: 0, size: 10 };

async function fetchToursPage() {
  const res = await api.get('/packages/tour', {
    keyword: state.keyword || undefined,
    cityId: state.cityId || undefined,
    page: state.page,
    size: state.size,
  });
  return res.data; // { content, page, size, totalElements, totalPages, last }
}

function statusBadge(isActive) {
  return isActive ? `<span class="badge badge--success">Active</span>` : `<span class="badge badge--neutral">Inactive</span>`;
}

export function renderTours(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Tours</div>
        <div class="page-header__desc">Manage tour packages, itinerary components and images.</div>
      </div>
      <div class="page-header__actions">
        <button class="btn btn--primary" id="btn-add-tour">${icon('plus')}Add Tour</button>
      </div>
    </div>

    <div class="card">
      <div class="card__body" style="padding-bottom: 0;">
        <div class="toolbar">
          <div class="toolbar__left">
            <div class="search-input">
              ${icon('search')}
              <input class="input" id="tour-search" type="text" placeholder="Search tours\u2026" />
            </div>
            <input class="input" id="tour-city-filter" type="number" min="1" placeholder="City ID" style="width:110px;" />
          </div>
          <div class="toolbar__right">
            <button class="btn btn--icon" id="btn-refresh" aria-label="Refresh">${icon('refresh')}</button>
          </div>
        </div>
      </div>
      <div class="card__body" id="tours-table-region"></div>
    </div>
  `;

  const tableRegion = container.querySelector('#tours-table-region');
  const searchInput = container.querySelector('#tour-search');
  const cityFilter = container.querySelector('#tour-city-filter');
  const refreshBtn = container.querySelector('#btn-refresh');

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    let page;
    try {
      page = await fetchToursPage();
    } catch (err) {
      tableRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load tours', 'error');
      tableRegion.appendChild(createTable({ columns: [{ key: 'x', label: '' }], rows: [], emptyState: { icon: 'tours', title: 'Could not load tours', desc: 'Check your connection and try refreshing.' } }));
      return;
    }

    tableRegion.innerHTML = '';
    const table = createTable({
      rowId: (p) => p.packageId,
      columns: [
        {
          key: 'title', label: 'Title', render: (p) => `
            <div class="cell-user">
              <div class="cell-avatar">${icon('tours')}</div>
              <div>
                <div class="cell-primary">${p.title}</div>
                <div class="cell-secondary">${p.durationDays}D / ${p.durationNights}N</div>
              </div>
            </div>`,
        },
        { key: 'cityId', label: 'City', render: (p) => `City #${p.cityId}` },
        { key: 'basePrice', label: 'Price', render: (p) => formatCurrency(p.basePrice, p.currencyCode || 'USD') },
        { key: 'isActive', label: 'Status', render: (p) => statusBadge(p.isActive) },
        { key: 'actions', label: '', align: 'right', render: () => rowActionsHtml() },
      ],
      rows: page.content,
      emptyState: { icon: 'tours', title: 'No tours found', desc: 'Try a different search term or add a new tour.' },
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
      const pkg = page.content.find(p => p.packageId === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openTourDetail(pkg.packageId));
      tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openTourForm(pkg.packageId));
      tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => confirmDeleteTour(pkg));
    });
  }

  searchInput.addEventListener('input', debounce((e) => {
    state.keyword = e.target.value;
    state.page = 0;
    load();
  }, 350));

  cityFilter.addEventListener('input', debounce((e) => {
    state.cityId = e.target.value;
    state.page = 0;
    load();
  }, 350));

  refreshBtn.addEventListener('click', () => load());
  container.querySelector('#btn-add-tour').addEventListener('click', () => openTourForm(null));

  /* ---- View: tour detail with images + components ---- */
  async function openTourDetail(packageId) {
    const { bodyEl } = openSlideOver({
      title: 'Loading\u2026',
      body: createLoadingState(),
      actions: [{ label: 'Close', variant: 'ghost', onClick: closeSlideOver }],
    });

    let detail;
    try {
      const res = await api.get(`/packages/${packageId}`);
      detail = res.data;
    } catch {
      bodyEl.innerHTML = '';
      showToast('Failed to load tour details', 'error');
      closeSlideOver();
      return;
    }

    renderTourDetail(detail);
  }

  function renderTourDetail(detail) {
    const cover = detail.images?.find(i => i.isCover)?.imageUrl || detail.images?.[0]?.imageUrl;
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="hotel-cover" style="margin-bottom:16px;">
        ${cover ? `<img src="${cover}" alt="${detail.title}" />` : icon('tours')}
      </div>
      <div class="detail-row"><div class="detail-row__label">Duration</div><div class="detail-row__value">${detail.durationDays}D / ${detail.durationNights}N</div></div>
      <div class="detail-row"><div class="detail-row__label">City</div><div class="detail-row__value">City #${detail.cityId}</div></div>
      <div class="detail-row"><div class="detail-row__label">Category</div><div class="detail-row__value">${detail.categoryId != null ? `#${detail.categoryId}` : '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Price</div><div class="detail-row__value">${formatCurrency(detail.basePrice, detail.currencyCode || 'USD')}</div></div>
      <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${detail.isActive ? 'Active' : 'Inactive'}</div></div>
      ${detail.description ? `<p style="font-size:13px;color:var(--color-text-secondary);line-height:1.6;margin-top:12px;">${detail.description}</p>` : ''}

      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:24px;margin-bottom:10px;">
        <div style="font-size:13px;font-weight:600;">Images</div>
        <button class="btn btn--sm" id="btn-add-image">${icon('plus')}Add</button>
      </div>
      <div id="image-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:24px;margin-bottom:10px;">
        <div style="font-size:13px;font-weight:600;">Itinerary Components</div>
        <button class="btn btn--sm" id="btn-add-component">${icon('plus')}Add</button>
      </div>
      <div id="component-list" style="display:flex;flex-direction:column;gap:8px;"></div>
    `;

    const imageChips = body.querySelector('#image-chips');
    if (!detail.images || detail.images.length === 0) {
      imageChips.innerHTML = `<div style="font-size:13px;color:var(--color-text-tertiary);">No images yet.</div>`;
    } else {
      detail.images.forEach(img => {
        const chip = document.createElement('span');
        chip.className = 'badge badge--neutral';
        chip.style.cursor = 'default';
        chip.innerHTML = `${img.isCover ? '\u2605 ' : ''}Image #${img.imageId} <button type="button" aria-label="Remove image" style="border:none;background:none;color:inherit;cursor:pointer;padding:0;margin-left:2px;display:inline-flex;">${icon('x')}</button>`;
        chip.querySelector('button').addEventListener('click', () => removeImage(detail.packageId, img.imageId));
        imageChips.appendChild(chip);
      });
    }
    body.querySelector('#btn-add-image').addEventListener('click', () => openAddImage(detail.packageId));

    const componentList = body.querySelector('#component-list');
    if (!detail.components || detail.components.length === 0) {
      componentList.innerHTML = `<div style="font-size:13px;color:var(--color-text-tertiary);">No components yet.</div>`;
    } else {
      detail.components.forEach(c => componentList.appendChild(renderComponentCard(detail.packageId, c)));
    }
    body.querySelector('#btn-add-component').addEventListener('click', () => openAddComponent(detail.packageId));

    openSlideOver({
      title: detail.title,
      subtitle: `Tour #${detail.packageId}`,
      body,
      actions: [
        { label: 'Close', variant: 'ghost', onClick: closeSlideOver },
        { label: 'Edit tour', variant: 'primary', onClick: () => { closeSlideOver(); setTimeout(() => openTourForm(detail.packageId), 260); } },
      ],
    });
  }

  function componentRefLabel(c) {
    if (c.componentType === 'hotel') return `Room type #${c.roomTypeId}`;
    if (c.componentType === 'esim') return `eSIM plan #${c.esimPlanId}`;
    if (c.componentType === 'ticket') return `Ticket variant #${c.ticketVariantId}`;
    return '\u2014';
  }

  function renderComponentCard(packageId, c) {
    const card = document.createElement('div');
    card.className = 'room-type-card';
    card.innerHTML = `
      <div class="room-type-card__head">
        <div>
          <div class="room-type-card__name">${c.componentType[0].toUpperCase()}${c.componentType.slice(1)} \u2014 ${componentRefLabel(c)}</div>
          <div class="room-type-card__meta">Qty ${c.quantity ?? 1}${c.dayNumber != null ? ` \u00b7 Day ${c.dayNumber}` : ''}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;justify-content:flex-end;">
        <button class="btn btn--ghost btn--icon btn--sm" data-comp-action="delete" aria-label="Remove component">${icon('trash')}</button>
      </div>
    `;
    card.querySelector('[data-comp-action="delete"]').addEventListener('click', () => {
      confirmDialog({
        title: 'Remove component',
        message: `Remove this ${c.componentType} component from the itinerary?`,
        confirmLabel: 'Remove',
        onConfirm: async () => {
          try {
            await api.delete(`/admin/packages/${packageId}/components/${c.componentId}`);
            showToast('Component removed', 'success');
            openTourDetail(packageId);
          } catch (err) {
            showToast(err instanceof ApiError ? err.message : 'Failed to remove component', 'error');
          }
        },
      });
    });
    return card;
  }

  function removeImage(packageId, imageId) {
    confirmDialog({
      title: 'Remove image',
      message: 'Remove this image from the tour?',
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/packages/${packageId}/images/${imageId}`);
          showToast('Image removed', 'success');
          openTourDetail(packageId);
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to remove image', 'error');
        }
      },
    });
  }

  function openAddImage(packageId) {
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="field" style="margin-bottom:14px;">
        <label class="field__label">Image URL</label>
        <input class="input" type="url" name="imageUrl" required placeholder="https://\u2026" />
      </div>
      <div class="field">
        <label class="field__label">Cover image</label>
        <select class="select" name="isCover">
          <option value="false">No</option>
          <option value="true">Yes</option>
        </select>
      </div>
    `;
    openModal({
      title: 'Add Image',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: 'Add', variant: 'primary', onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            try {
              await api.post(`/admin/packages/${packageId}/images`, { imageUrl: fd.get('imageUrl'), isCover: fd.get('isCover') === 'true' });
              showToast('Image added', 'success');
              closeModal();
              openTourDetail(packageId);
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to add image', 'error');
            }
          },
        },
      ],
    });
  }

  function openAddComponent(packageId) {
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Component type</label>
          <select class="select" name="componentType" id="field-component-type">
            ${COMPONENT_TYPES.map(t => `<option value="${t}">${t[0].toUpperCase()}${t.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="field field--span-2" id="field-ref-wrap">
          <label class="field__label" id="field-ref-label">Room type ID</label>
          <input class="input" type="number" min="1" name="refId" required />
        </div>
        <div class="field">
          <label class="field__label">Quantity</label>
          <input class="input" type="number" min="1" name="quantity" value="1" />
        </div>
        <div class="field">
          <label class="field__label">Day number</label>
          <input class="input" type="number" min="1" name="dayNumber" placeholder="e.g. 1" />
        </div>
      </div>
    `;

    const typeSelect = form.querySelector('#field-component-type');
    const refLabel = form.querySelector('#field-ref-label');
    const REF_LABELS = { hotel: 'Room type ID', esim: 'eSIM plan ID', ticket: 'Ticket variant ID' };
    const syncRefLabel = () => { refLabel.textContent = REF_LABELS[typeSelect.value]; };
    syncRefLabel();
    typeSelect.addEventListener('change', syncRefLabel);

    openModal({
      title: 'Add Component',
      size: 'lg',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: 'Add', variant: 'primary', onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const componentType = fd.get('componentType');
            const refId = Number(fd.get('refId'));
            const payload = {
              componentType,
              quantity: Number(fd.get('quantity')) || 1,
              dayNumber: fd.get('dayNumber') ? Number(fd.get('dayNumber')) : undefined,
              roomTypeId: componentType === 'hotel' ? refId : undefined,
              esimPlanId: componentType === 'esim' ? refId : undefined,
              ticketVariantId: componentType === 'ticket' ? refId : undefined,
            };
            try {
              await api.post(`/admin/packages/${packageId}/components`, payload);
              showToast('Component added', 'success');
              closeModal();
              openTourDetail(packageId);
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to add component', 'error');
            }
          },
        },
      ],
    });
  }

  /* ---- Add / Edit tour form ---- */
  async function openTourForm(packageId) {
    const isEdit = Boolean(packageId);
    let pkg = null;
    if (isEdit) {
      try {
        const res = await api.get(`/packages/${packageId}`);
        pkg = res.data;
      } catch {
        showToast('Failed to load tour', 'error');
        return;
      }
    }

    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Title</label>
          <input class="input" name="title" required value="${isEdit ? pkg.title : ''}" />
        </div>
        <div class="field">
          <label class="field__label">City ID</label>
          <input class="input" type="number" name="cityId" required value="${isEdit ? pkg.cityId : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Category ID</label>
          <input class="input" type="number" name="categoryId" value="${isEdit ? (pkg.categoryId ?? '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Duration (days)</label>
          <input class="input" type="number" min="1" name="durationDays" required value="${isEdit ? pkg.durationDays : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Duration (nights)</label>
          <input class="input" type="number" min="0" name="durationNights" required value="${isEdit ? pkg.durationNights : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Currency</label>
          <input class="input" name="currencyCode" maxlength="3" value="${isEdit ? pkg.currencyCode : 'USD'}" />
        </div>
        <div class="field">
          <label class="field__label">Base price</label>
          <input class="input" type="number" min="0" step="0.01" name="basePrice" required value="${isEdit ? pkg.basePrice : ''}" />
        </div>
        <div class="field field--span-2">
          <label class="field__label">Active</label>
          <select class="select" name="isActive">
            <option value="true" ${!isEdit || pkg.isActive ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !pkg.isActive ? 'selected' : ''}>No</option>
          </select>
        </div>
        <div class="field field--span-2">
          <label class="field__label">Description</label>
          <textarea class="input" name="description" rows="3">${isEdit ? (pkg.description || '') : ''}</textarea>
        </div>
      </div>
    `;

    openSlideOver({
      title: isEdit ? 'Edit Tour' : 'Add Tour',
      subtitle: isEdit ? `#${packageId}` : 'Create a new tour package',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeSlideOver },
        {
          label: isEdit ? 'Save changes' : 'Create tour',
          variant: 'primary',
          onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const payload = {
              // vendorId intentionally omitted — not implemented on the backend yet.
              packageType: PACKAGE_TYPE,
              title: fd.get('title'),
              description: fd.get('description'),
              cityId: Number(fd.get('cityId')),
              categoryId: fd.get('categoryId') ? Number(fd.get('categoryId')) : undefined,
              durationDays: Number(fd.get('durationDays')),
              durationNights: Number(fd.get('durationNights')),
              currencyCode: fd.get('currencyCode'),
              basePrice: Number(fd.get('basePrice')),
              isActive: fd.get('isActive') === 'true',
            };
            try {
              if (isEdit) await api.put(`/admin/packages/${packageId}`, payload);
              else await api.post('/admin/packages', payload);
              showToast(isEdit ? 'Tour updated' : 'Tour created', 'success');
              closeSlideOver();
              load();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to save tour', 'error');
            }
          },
        },
      ],
    });
  }

  function confirmDeleteTour(pkg) {
    confirmDialog({
      title: 'Delete tour',
      message: `Are you sure you want to delete <strong>${pkg.title}</strong>?`,
      confirmLabel: 'Delete tour',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/packages/${pkg.packageId}`);
          showToast('Tour deleted', 'success');
          load();
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to delete tour', 'error');
        }
      },
    });
  }

  load();
}
