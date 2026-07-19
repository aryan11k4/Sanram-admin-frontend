import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { createTable, rowActionsHtml, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { openModal, closeModal, confirmDialog } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { debounce, formatCurrency } from '../shared/utils.js';

/* ---- Notes on data shape --------------------------------------------------
   GET /api/hotels returns a lightweight HotelSummary (name, cityId,
   starRating, address, coverImageUrl, fromPrice, isActive) — no vendor or
   room-type data. To populate the "Vendor" and "Rooms" table columns the
   spec asks for, we enrich each row on the current page with a call to
   GET /api/hotels/{hotelId} (which does return vendorId + roomTypes).
   This is bounded by page size, so it stays cheap.
   There's no /cities endpoint in the current API surface, so city and
   vendor show as "#<id>" until that lookup exists.
---------------------------------------------------------------------- */

let state = { keyword: '', minStarRating: '', page: 0, size: 10 };

async function fetchHotelsPage() {
  const res = await api.get('/hotels', {
    keyword: state.keyword || undefined,
    minStarRating: state.minStarRating || undefined,
    page: state.page,
    size: state.size,
  });
  return res.data; // { content, page, size, totalElements, totalPages, last }
}

async function enrichWithDetail(hotel) {
  try {
    const res = await api.get(`/hotels/${hotel.hotelId}`);
    return { ...hotel, vendorId: res.data.vendorId, roomTypes: res.data.roomTypes || [] };
  } catch {
    return { ...hotel, vendorId: null, roomTypes: [] };
  }
}

function statusBadge(isActive) {
  return isActive ? `<span class="badge badge--success">Active</span>` : `<span class="badge badge--neutral">Inactive</span>`;
}

export function renderHotels(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Hotels</div>
        <div class="page-header__desc">Manage hotel listings, room types and availability.</div>
      </div>
      <div class="page-header__actions">
        <button class="btn btn--primary" id="btn-add-hotel">${icon('plus')}Add Hotel</button>
      </div>
    </div>

    <div class="card">
      <div class="card__body" style="padding-bottom: 0;">
        <div class="toolbar">
          <div class="toolbar__left">
            <div class="search-input">
              ${icon('search')}
              <input class="input" id="hotel-search" type="text" placeholder="Search hotels\u2026" />
            </div>
            <div class="dropdown" id="star-filter-dropdown">
              <button class="btn" id="star-filter-btn">${icon('filter')}<span id="star-filter-label">Any rating</span>${icon('chevronDown')}</button>
              <div class="dropdown__menu" id="star-filter-menu">
                <div class="dropdown__item active" data-star="">Any rating</div>
                ${[5, 4, 3, 2, 1].map(s => `<div class="dropdown__item" data-star="${s}">${s}+ stars</div>`).join('')}
              </div>
            </div>
          </div>
          <div class="toolbar__right">
            <button class="btn btn--icon" id="btn-refresh" aria-label="Refresh">${icon('refresh')}</button>
          </div>
        </div>
      </div>
      <div class="card__body" id="hotels-table-region"></div>
    </div>
  `;

  const tableRegion = container.querySelector('#hotels-table-region');
  const searchInput = container.querySelector('#hotel-search');
  const refreshBtn = container.querySelector('#btn-refresh');
  const starBtn = container.querySelector('#star-filter-btn');
  const starMenu = container.querySelector('#star-filter-menu');
  const starLabel = container.querySelector('#star-filter-label');

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    let page;
    try {
      page = await fetchHotelsPage();
    } catch (err) {
      tableRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load hotels', 'error');
      tableRegion.appendChild(createTable({ columns: [{ key: 'x', label: '' }], rows: [], emptyState: { icon: 'hotels', title: 'Could not load hotels', desc: 'Check your connection and try refreshing.' } }));
      return;
    }

    const enriched = await Promise.all(page.content.map(enrichWithDetail));

    tableRegion.innerHTML = '';
    const table = createTable({
      rowId: (h) => h.hotelId,
      columns: [
        {
          key: 'name', label: 'Hotel Name', render: (h) => `
            <div class="cell-user">
              <div class="cell-avatar">${icon('hotels')}</div>
              <div>
                <div class="cell-primary">${h.name}</div>
                <div class="cell-secondary">${'\u2605'.repeat(h.starRating || 0)}${h.starRating ? '' : '\u2014'}</div>
              </div>
            </div>`,
        },
        { key: 'cityId', label: 'City', render: (h) => `City #${h.cityId}` },
        { key: 'vendorId', label: 'Vendor', render: (h) => h.vendorId != null ? `Vendor #${h.vendorId}` : '\u2014' },
        { key: 'rooms', label: 'Rooms', render: (h) => `${h.roomTypes?.length ?? 0} room type${h.roomTypes?.length === 1 ? '' : 's'}` },
        { key: 'isActive', label: 'Status', render: (h) => statusBadge(h.isActive) },
        { key: 'actions', label: '', align: 'right', render: () => rowActionsHtml() },
      ],
      rows: enriched,
      emptyState: { icon: 'hotels', title: 'No hotels found', desc: 'Try a different search term or filter.' },
    });
    tableRegion.appendChild(table);

    if (enriched.length) {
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
      const hotel = enriched.find(h => h.hotelId === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openHotelDetail(hotel.hotelId));
      tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openHotelForm(hotel.hotelId));
      tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => confirmDeleteHotel(hotel));
    });
  }

  searchInput.addEventListener('input', debounce((e) => {
    state.keyword = e.target.value;
    state.page = 0;
    load();
  }, 350));

  refreshBtn.addEventListener('click', () => load());

  starBtn.addEventListener('click', (e) => { e.stopPropagation(); starMenu.classList.toggle('is-open'); });
  const closeStarMenu = () => starMenu.classList.remove('is-open');
  document.addEventListener('click', closeStarMenu);
  starMenu.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      state.minStarRating = item.dataset.star;
      state.page = 0;
      starLabel.textContent = item.textContent;
      starMenu.querySelectorAll('.dropdown__item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      load();
    });
  });

  container.querySelector('#btn-add-hotel').addEventListener('click', () => openHotelForm(null));

  /* ---- View: hotel detail with room types section ---- */
  async function openHotelDetail(hotelId) {
    const { bodyEl } = openSlideOver({
      title: 'Loading\u2026',
      body: createLoadingState(),
      actions: [{ label: 'Close', variant: 'ghost', onClick: closeSlideOver }],
    });

    let detail;
    try {
      const res = await api.get(`/hotels/${hotelId}`);
      detail = res.data;
    } catch (err) {
      bodyEl.innerHTML = '';
      showToast('Failed to load hotel details', 'error');
      closeSlideOver();
      return;
    }

    renderHotelDetail(hotelId, detail);
  }

  function renderHotelDetail(hotelId, detail) {
    const cover = detail.images?.find(i => i.isCover)?.imageUrl;
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="hotel-cover" style="margin-bottom:16px;">
        ${cover ? `<img src="${cover}" alt="${detail.name}" />` : icon('hotels')}
      </div>
      <div class="detail-row"><div class="detail-row__label">Star rating</div><div class="detail-row__value">${'\u2605'.repeat(detail.starRating || 0) || '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Address</div><div class="detail-row__value">${detail.address || '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Check-in / Check-out</div><div class="detail-row__value">${detail.checkInTime || '\u2014'} \u2013 ${detail.checkOutTime || '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Amenities</div><div class="detail-row__value">${detail.amenities || '\u2014'}</div></div>
      <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${detail.isActive ? 'Active' : 'Inactive'}</div></div>
      ${detail.description ? `<p style="font-size:13px;color:var(--color-text-secondary);line-height:1.6;margin-top:12px;">${detail.description}</p>` : ''}

      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:24px;margin-bottom:10px;">
        <div style="font-size:13px;font-weight:600;">Room Types</div>
        <button class="btn btn--sm" id="btn-add-room-type">${icon('plus')}Add</button>
      </div>
      <div id="room-types-list" style="display:flex;flex-direction:column;gap:10px;"></div>
    `;

    const roomTypesList = body.querySelector('#room-types-list');
    if (!detail.roomTypes || detail.roomTypes.length === 0) {
      roomTypesList.innerHTML = `<div style="font-size:13px;color:var(--color-text-tertiary);">No room types yet.</div>`;
    } else {
      detail.roomTypes.forEach(rt => roomTypesList.appendChild(renderRoomTypeCard(hotelId, rt)));
    }

    body.querySelector('#btn-add-room-type').addEventListener('click', () => openRoomTypeForm(hotelId, null, () => openHotelDetail(hotelId)));

    openSlideOver({
      title: detail.name,
      subtitle: `Hotel #${detail.hotelId}`,
      body,
      actions: [
        { label: 'Close', variant: 'ghost', onClick: closeSlideOver },
        { label: 'Edit hotel', variant: 'primary', onClick: () => { closeSlideOver(); setTimeout(() => openHotelForm(hotelId), 260); } },
      ],
    });
  }

  function renderRoomTypeCard(hotelId, rt) {
    const card = document.createElement('div');
    card.className = 'room-type-card';
    card.innerHTML = `
      <div class="room-type-card__head">
        <div>
          <div class="room-type-card__name">${rt.name}</div>
          <div class="room-type-card__meta">${rt.bedType || '\u2014'} \u00b7 Sleeps ${rt.maxOccupancy ?? '\u2014'} \u00b7 ${rt.isRefundable ? 'Refundable' : 'Non-refundable'}</div>
        </div>
        <div class="room-type-card__price">${formatCurrency(rt.basePrice, rt.currencyCode || 'USD')}</div>
      </div>
      <div style="display:flex;gap:6px;justify-content:flex-end;">
        <button class="btn btn--ghost btn--icon btn--sm" data-rt-action="edit" aria-label="Edit room type">${icon('edit')}</button>
        <button class="btn btn--ghost btn--icon btn--sm" data-rt-action="delete" aria-label="Deactivate room type">${icon('trash')}</button>
      </div>
    `;
    card.querySelector('[data-rt-action="edit"]').addEventListener('click', () => openRoomTypeForm(hotelId, rt, () => openHotelDetail(hotelId)));
    card.querySelector('[data-rt-action="delete"]').addEventListener('click', () => {
      confirmDialog({
        title: 'Deactivate room type',
        message: `Deactivate <strong>${rt.name}</strong>? It will no longer be bookable.`,
        confirmLabel: 'Deactivate',
        onConfirm: async () => {
          try {
            await api.delete(`/admin/hotels/${hotelId}/room-types/${rt.roomTypeId}`);
            showToast('Room type deactivated', 'success');
            openHotelDetail(hotelId);
          } catch (err) {
            showToast(err instanceof ApiError ? err.message : 'Failed to deactivate room type', 'error');
          }
        },
      });
    });
    return card;
  }

  function openRoomTypeForm(hotelId, rt, onSaved) {
    const isEdit = Boolean(rt);
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Room type name</label>
          <input class="input" name="name" required value="${isEdit ? rt.name : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Max occupancy</label>
          <input class="input" type="number" min="1" name="maxOccupancy" value="${isEdit ? rt.maxOccupancy : 2}" />
        </div>
        <div class="field">
          <label class="field__label">Bed type</label>
          <input class="input" name="bedType" value="${isEdit ? (rt.bedType || '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Currency</label>
          <input class="input" name="currencyCode" maxlength="3" value="${isEdit ? rt.currencyCode : 'USD'}" />
        </div>
        <div class="field">
          <label class="field__label">Base price</label>
          <input class="input" type="number" min="0" step="0.01" name="basePrice" value="${isEdit ? rt.basePrice : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Refundable</label>
          <select class="select" name="isRefundable">
            <option value="true" ${isEdit && rt.isRefundable ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !rt.isRefundable ? 'selected' : ''}>No</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">Active</label>
          <select class="select" name="isActive">
            <option value="true" ${!isEdit || rt.isActive ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !rt.isActive ? 'selected' : ''}>No</option>
          </select>
        </div>
      </div>
    `;
    const { close, bodyEl } = openModal({
      title: isEdit ? 'Edit Room Type' : 'Add Room Type',
      body: form,
      size: 'lg',
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: isEdit ? 'Save changes' : 'Create room type',
          variant: 'primary',
          onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const payload = {
              name: fd.get('name'),
              maxOccupancy: Number(fd.get('maxOccupancy')),
              bedType: fd.get('bedType'),
              currencyCode: fd.get('currencyCode'),
              basePrice: Number(fd.get('basePrice')),
              isRefundable: fd.get('isRefundable') === 'true',
              isActive: fd.get('isActive') === 'true',
            };
            try {
              if (isEdit) await api.put(`/admin/hotels/${hotelId}/room-types/${rt.roomTypeId}`, payload);
              else await api.post(`/admin/hotels/${hotelId}/room-types`, payload);
              showToast(isEdit ? 'Room type updated' : 'Room type created', 'success');
              close();
              onSaved?.();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to save room type', 'error');
            }
          },
        },
      ],
    });
  }

  /* ---- Add / Edit hotel form ---- */
  async function openHotelForm(hotelId) {
    const isEdit = Boolean(hotelId);
    let hotel = null;
    if (isEdit) {
      try {
        const res = await api.get(`/hotels/${hotelId}`);
        hotel = res.data;
      } catch {
        showToast('Failed to load hotel', 'error');
        return;
      }
    }

    const form = document.createElement('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="field field--span-2">
          <label class="field__label">Hotel name</label>
          <input class="input" name="name" required value="${isEdit ? hotel.name : ''}" />
        </div>
        <div class="field field--span-2">
          <label class="field__label">City ID</label>
          <input class="input" type="number" name="cityId" required value="${isEdit ? hotel.cityId : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Star rating</label>
          <select class="select" name="starRating">
            ${[1, 2, 3, 4, 5].map(s => `<option value="${s}" ${isEdit && hotel.starRating === s ? 'selected' : ''}>${s} star${s > 1 ? 's' : ''}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Active</label>
          <select class="select" name="isActive">
            <option value="true" ${!isEdit || hotel.isActive ? 'selected' : ''}>Yes</option>
            <option value="false" ${isEdit && !hotel.isActive ? 'selected' : ''}>No</option>
          </select>
        </div>
        <div class="field field--span-2">
          <label class="field__label">Address</label>
          <input class="input" name="address" value="${isEdit ? (hotel.address || '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Check-in time</label>
          <input class="input" name="checkInTime" placeholder="14:00" value="${isEdit ? (hotel.checkInTime || '') : ''}" />
        </div>
        <div class="field">
          <label class="field__label">Check-out time</label>
          <input class="input" name="checkOutTime" placeholder="11:00" value="${isEdit ? (hotel.checkOutTime || '') : ''}" />
        </div>
        <div class="field field--span-2">
          <label class="field__label">Amenities</label>
          <input class="input" name="amenities" placeholder="Pool, Wi-Fi, Spa\u2026" value="${isEdit ? (hotel.amenities || '') : ''}" />
        </div>
        <div class="field field--span-2">
          <label class="field__label">Description</label>
          <textarea class="input" name="description" rows="3">${isEdit ? (hotel.description || '') : ''}</textarea>
        </div>
      </div>
    `;

    openSlideOver({
      title: isEdit ? 'Edit Hotel' : 'Add Hotel',
      subtitle: isEdit ? `#${hotelId}` : 'Create a new listing',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeSlideOver },
        {
          label: isEdit ? 'Save changes' : 'Create hotel',
          variant: 'primary',
          onClick: async () => {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const payload = {
              // vendorId intentionally omitted — not implemented on the backend yet.
              cityId: Number(fd.get('cityId')),
              name: fd.get('name'),
              starRating: Number(fd.get('starRating')),
              address: fd.get('address'),
              description: fd.get('description'),
              amenities: fd.get('amenities'),
              checkInTime: fd.get('checkInTime'),
              checkOutTime: fd.get('checkOutTime'),
              isActive: fd.get('isActive') === 'true',
            };
            try {
              if (isEdit) await api.put(`/admin/hotels/${hotelId}`, payload);
              else await api.post('/admin/hotels', payload);
              showToast(isEdit ? 'Hotel updated' : 'Hotel created', 'success');
              closeSlideOver();
              load();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to save hotel', 'error');
            }
          },
        },
      ],
    });
  }

  function confirmDeleteHotel(hotel) {
    confirmDialog({
      title: 'Delete hotel',
      message: `Are you sure you want to delete <strong>${hotel.name}</strong>? This performs a soft delete and can be reversed by support.`,
      confirmLabel: 'Delete hotel',
      onConfirm: async () => {
        try {
          await api.delete(`/admin/hotels/${hotel.hotelId}`);
          showToast('Hotel deleted', 'success');
          load();
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to delete hotel', 'error');
        }
      },
    });
  }

  load();

  return () => {
    document.removeEventListener('click', closeStarMenu);
  };
}
