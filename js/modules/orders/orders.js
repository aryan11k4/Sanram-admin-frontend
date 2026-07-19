import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { createTable, createPagination } from '../shared/table.js';
import { openSlideOver, closeSlideOver } from '../shared/slideover.js';
import { openModal, closeModal, confirmDialog } from '../shared/modal.js';
import { showToast } from '../shared/toast.js';
import { createLoadingState } from '../shared/spinner.js';
import { formatCurrency, formatDateTime, formatDate, capitalize } from '../shared/utils.js';

/* ---- Enum values (confirmed against backend) ------------------------------
   orderStatus is lowercase: "pending" | "confirmed" | "rejected" only.
   There's no "approved" (the approve action results in "confirmed") and no
   "cancelled"/"completed" — not implemented on the backend yet.
---------------------------------------------------------------------- */
const STATUSES = ['pending', 'confirmed', 'rejected'];

let state = { status: '', page: 0, size: 10 };

async function fetchOrdersPage() {
  const res = await api.get('/admin/orders', {
    status: state.status || undefined,
    page: state.page,
    size: state.size,
  });
  return res.data; // { content, page, size, totalElements, totalPages, last }
}

function statusBadge(status) {
  const map = { pending: 'warning', confirmed: 'success', rejected: 'danger' };
  return `<span class="badge badge--${map[status] || 'neutral'}">${status ? capitalize(status) : '\u2014'}</span>`;
}

function itemRefLabel(item) {
  if (item.itemType === 'hotel' || item.roomTypeId != null) return `Room type #${item.roomTypeId}`;
  if (item.itemType === 'esim' || item.esimPlanId != null) return `eSIM plan #${item.esimPlanId}`;
  if (item.itemType === 'package' || item.packageId != null) return `Package #${item.packageId}`;
  return item.itemType || '\u2014';
}

function itemDatesLabel(item) {
  if (item.checkInDate || item.checkOutDate) return `${formatDate(item.checkInDate)} \u2013 ${formatDate(item.checkOutDate)}`;
  if (item.travelDate) return formatDate(item.travelDate);
  return '\u2014';
}

export function renderOrders(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Orders</div>
        <div class="page-header__desc">Review and approve or reject pending orders.</div>
      </div>
    </div>

    <div class="card">
      <div class="card__body" style="padding-bottom: 0;">
        <div class="toolbar">
          <div class="toolbar__left">
            <div class="dropdown" id="status-filter-dropdown">
              <button class="btn" id="status-filter-btn">${icon('filter')}<span id="status-filter-label">All statuses</span>${icon('chevronDown')}</button>
              <div class="dropdown__menu" id="status-filter-menu">
                <div class="dropdown__item active" data-status="">All statuses</div>
                ${STATUSES.map(s => `<div class="dropdown__item" data-status="${s}">${capitalize(s)}</div>`).join('')}
              </div>
            </div>
          </div>
          <div class="toolbar__right">
            <button class="btn btn--icon" id="btn-refresh" aria-label="Refresh">${icon('refresh')}</button>
          </div>
        </div>
      </div>
      <div class="card__body" id="orders-table-region"></div>
    </div>
  `;

  const tableRegion = container.querySelector('#orders-table-region');
  const refreshBtn = container.querySelector('#btn-refresh');
  const statusBtn = container.querySelector('#status-filter-btn');
  const statusMenu = container.querySelector('#status-filter-menu');
  const statusLabel = container.querySelector('#status-filter-label');

  async function load() {
    tableRegion.innerHTML = '';
    tableRegion.appendChild(createLoadingState());

    let page;
    try {
      page = await fetchOrdersPage();
    } catch (err) {
      tableRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load orders', 'error');
      tableRegion.appendChild(createTable({ columns: [{ key: 'x', label: '' }], rows: [], emptyState: { icon: 'orders', title: 'Could not load orders', desc: 'Check your connection and try refreshing.' } }));
      return;
    }

    tableRegion.innerHTML = '';
    const table = createTable({
      rowId: (o) => o.orderId,
      columns: [
        {
          key: 'orderNumber', label: 'Order', render: (o) => `
            <div class="cell-user">
              <div class="cell-avatar">${icon('orders')}</div>
              <div>
                <div class="cell-primary">${o.orderNumber}</div>
                <div class="cell-secondary">${formatDateTime(o.createdAt)}</div>
              </div>
            </div>`,
        },
        { key: 'userId', label: 'Customer', render: (o) => `User #${o.userId}` },
        { key: 'itemCount', label: 'Items', render: (o) => `${o.itemCount} item${o.itemCount === 1 ? '' : 's'}` },
        { key: 'finalAmount', label: 'Total', render: (o) => formatCurrency(o.finalAmount, o.currencyCode || 'USD') },
        { key: 'orderStatus', label: 'Status', render: (o) => statusBadge(o.orderStatus) },
        {
          key: 'actions', label: '', align: 'right', render: () => `
            <div class="row-actions">
              <button class="btn btn--ghost btn--icon btn--sm" data-action="view" aria-label="View">${icon('eye')}</button>
              <button class="btn btn--ghost btn--icon btn--sm" data-action="approve" aria-label="Approve" style="color:var(--color-success);">${icon('check')}</button>
              <button class="btn btn--ghost btn--icon btn--sm" data-action="reject" aria-label="Reject" style="color:var(--color-danger);">${icon('x')}</button>
            </div>`,
        },
      ],
      rows: page.content,
      emptyState: { icon: 'orders', title: 'No orders found', desc: 'Orders will show up here once customers start booking.' },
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
      const order = page.content.find(o => o.orderId === id);
      tr.querySelector('[data-action="view"]')?.addEventListener('click', () => openOrderDetail(order.orderId));
      tr.querySelector('[data-action="approve"]')?.addEventListener('click', () => confirmApprove(order));
      tr.querySelector('[data-action="reject"]')?.addEventListener('click', () => openRejectModal(order, () => load()));
    });
  }

  refreshBtn.addEventListener('click', () => load());

  statusBtn.addEventListener('click', (e) => { e.stopPropagation(); statusMenu.classList.toggle('is-open'); });
  const closeStatusMenu = () => statusMenu.classList.remove('is-open');
  document.addEventListener('click', closeStatusMenu);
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

  /* ---- View: order detail with items ---- */
  async function openOrderDetail(orderId) {
    const { bodyEl } = openSlideOver({
      title: 'Loading\u2026',
      body: createLoadingState(),
      actions: [{ label: 'Close', variant: 'ghost', onClick: closeSlideOver }],
    });

    let order;
    try {
      const res = await api.get(`/admin/orders/${orderId}`);
      order = res.data;
    } catch {
      bodyEl.innerHTML = '';
      showToast('Failed to load order details', 'error');
      closeSlideOver();
      return;
    }

    renderOrderDetail(order);
  }

  function renderOrderDetail(order) {
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="detail-row"><div class="detail-row__label">Customer</div><div class="detail-row__value">User #${order.userId}</div></div>
      <div class="detail-row"><div class="detail-row__label">Status</div><div class="detail-row__value">${statusBadge(order.orderStatus)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Placed</div><div class="detail-row__value">${formatDateTime(order.createdAt)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Updated</div><div class="detail-row__value">${formatDateTime(order.updatedAt)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Subtotal</div><div class="detail-row__value">${formatCurrency(order.totalAmount, order.currencyCode)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Discount</div><div class="detail-row__value">-${formatCurrency(order.discountAmount || 0, order.currencyCode)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Tax</div><div class="detail-row__value">${formatCurrency(order.taxAmount || 0, order.currencyCode)}</div></div>
      <div class="detail-row"><div class="detail-row__label">Total</div><div class="detail-row__value" style="font-weight:700;">${formatCurrency(order.finalAmount, order.currencyCode)}</div></div>

      <div style="font-size:13px;font-weight:600;margin-top:24px;margin-bottom:10px;">Items</div>
      <div id="order-items" style="display:flex;flex-direction:column;gap:8px;"></div>
    `;

    const itemsWrap = body.querySelector('#order-items');
    if (!order.items || order.items.length === 0) {
      itemsWrap.innerHTML = `<div style="font-size:13px;color:var(--color-text-tertiary);">No line items.</div>`;
    } else {
      order.items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'room-type-card';
        card.innerHTML = `
          <div class="room-type-card__head">
            <div>
              <div class="room-type-card__name">${itemRefLabel(item)}</div>
              <div class="room-type-card__meta">${itemDatesLabel(item)} \u00b7 Qty ${item.quantity}</div>
              ${item.itemStatus ? `<div style="margin-top:4px;">${statusBadge(item.itemStatus)}</div>` : ''}
              ${item.cancelledAt ? `<div class="room-type-card__meta" style="margin-top:4px;color:var(--color-danger);">Cancelled ${formatDateTime(item.cancelledAt)}${item.cancellationReason ? `: ${item.cancellationReason}` : ''}</div>` : ''}
            </div>
            <div class="room-type-card__price">${formatCurrency(item.subtotal, order.currencyCode)}</div>
          </div>
        `;
        itemsWrap.appendChild(card);
      });
    }

    openSlideOver({
      title: order.orderNumber,
      subtitle: `Order #${order.orderId}`,
      body,
      actions: [
        { label: 'Close', variant: 'ghost', onClick: closeSlideOver },
        { label: 'Reject', variant: 'danger', onClick: () => openRejectModal(order, () => openOrderDetail(order.orderId)) },
        { label: 'Approve', variant: 'primary', onClick: () => confirmApprove(order, () => openOrderDetail(order.orderId)) },
      ],
    });
  }

  function confirmApprove(order, onDone) {
    confirmDialog({
      title: 'Approve order',
      message: `Approve order <strong>${order.orderNumber}</strong>?`,
      confirmLabel: 'Approve',
      onConfirm: async () => {
        try {
          await api.post(`/admin/orders/${order.orderId}/approve`);
          showToast('Order approved', 'success');
          (onDone || load)();
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Failed to approve order', 'error');
        }
      },
    });
  }

  function openRejectModal(order, onDone) {
    const form = document.createElement('form');
    form.innerHTML = `
      <div class="field">
        <label class="field__label">Reason</label>
        <textarea class="input" name="reason" rows="3" placeholder="Why is this order being rejected?" required></textarea>
      </div>
    `;
    openModal({
      title: 'Reject order',
      body: form,
      actions: [
        { label: 'Cancel', variant: 'ghost', onClick: closeModal },
        {
          label: 'Reject order', variant: 'danger', onClick: async () => {
            if (!form.reportValidity()) return;
            const reason = new FormData(form).get('reason');
            try {
              await api.post(`/admin/orders/${order.orderId}/reject`, { reason });
              showToast('Order rejected', 'success');
              closeModal();
              (onDone || load)();
            } catch (err) {
              showToast(err instanceof ApiError ? err.message : 'Failed to reject order', 'error');
            }
          },
        },
      ],
    });
  }

  load();

  return () => {
    document.removeEventListener('click', closeStatusMenu);
  };
}