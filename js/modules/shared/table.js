import { icon } from './icons.js';
import { createEmptyState } from './emptystate.js';

/**
 * Render a data table.
 * @param {object} opts
 * @param {Array<{key:string, label:string, render?:(row)=>string}>} opts.columns
 * @param {Array<object>} opts.rows
 * @param {(row)=>string} [opts.rowId] - unique id per row, defaults to row.id
 * @param {{empty:{icon,title,desc}}} [opts.emptyState]
 * @returns {HTMLElement}
 */
export function createTable({ columns, rows, rowId = (r) => r.id, emptyState }) {
  const wrap = document.createElement('div');
  wrap.className = 'table-wrap';

  if (!rows || rows.length === 0) {
    wrap.appendChild(createEmptyState(emptyState || {
      icon: 'inbox',
      title: 'No records found',
      desc: 'Try adjusting your search or filters.',
    }));
    return wrap;
  }

  const table = document.createElement('table');
  table.className = 'data-table';

  const thead = document.createElement('thead');
  thead.innerHTML = `<tr>${columns.map(c => `<th style="${c.align === 'right' ? 'text-align:right' : ''}">${c.label}</th>`).join('')}</tr>`;
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    tr.dataset.id = rowId(row);
    tr.innerHTML = columns.map(c => {
      const content = c.render ? c.render(row) : (row[c.key] ?? '');
      return `<td style="${c.align === 'right' ? 'text-align:right' : ''}">${content}</td>`;
    }).join('');
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  wrap.appendChild(table);
  return wrap;
}

/**
 * Render Row action buttons (view/edit/delete) as an HTML string for use
 * inside a table cell `render` callback.
 */
export function rowActionsHtml({ view = true, edit = true, del = true } = {}) {
  return `<div class="row-actions">
    ${view ? `<button class="btn btn--ghost btn--icon btn--sm" data-action="view" aria-label="View">${icon('eye')}</button>` : ''}
    ${edit ? `<button class="btn btn--ghost btn--icon btn--sm" data-action="edit" aria-label="Edit">${icon('edit')}</button>` : ''}
    ${del ? `<button class="btn btn--ghost btn--icon btn--sm" data-action="delete" aria-label="Delete">${icon('trash')}</button>` : ''}
  </div>`;
}

/**
 * Render pagination controls.
 * @param {object} opts
 * @param {number} opts.page - zero-indexed current page
 * @param {number} opts.totalPages
 * @param {number} opts.totalElements
 * @param {number} opts.pageSize
 * @param {(nextPage:number)=>void} opts.onChange
 */
export function createPagination({ page, totalPages, totalElements, pageSize, onChange }) {
  const wrap = document.createElement('div');
  wrap.className = 'pagination';

  const start = totalElements === 0 ? 0 : page * pageSize + 1;
  const end = Math.min((page + 1) * pageSize, totalElements);

  const info = document.createElement('div');
  info.className = 'pagination__info';
  info.textContent = `Showing ${start}\u2013${end} of ${totalElements}`;
  wrap.appendChild(info);

  const controls = document.createElement('div');
  controls.className = 'pagination__controls';

  const prev = document.createElement('button');
  prev.className = 'pagination__page-btn';
  prev.innerHTML = icon('chevronLeft');
  prev.disabled = page <= 0;
  prev.addEventListener('click', () => onChange(page - 1));
  controls.appendChild(prev);

  const maxButtons = 5;
  let startPage = Math.max(0, page - Math.floor(maxButtons / 2));
  let endPage = Math.min(totalPages - 1, startPage + maxButtons - 1);
  startPage = Math.max(0, endPage - maxButtons + 1);

  for (let p = startPage; p <= endPage; p++) {
    const btn = document.createElement('button');
    btn.className = `pagination__page-btn${p === page ? ' active' : ''}`;
    btn.textContent = p + 1;
    btn.addEventListener('click', () => onChange(p));
    controls.appendChild(btn);
  }

  const next = document.createElement('button');
  next.className = 'pagination__page-btn';
  next.innerHTML = icon('chevronRight');
  next.disabled = page >= totalPages - 1;
  next.addEventListener('click', () => onChange(page + 1));
  controls.appendChild(next);

  wrap.appendChild(controls);
  return wrap;
}
