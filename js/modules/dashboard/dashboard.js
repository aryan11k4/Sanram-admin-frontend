import { api, ApiError } from '../../core/api.js';
import { icon } from '../shared/icons.js';
import { timeAgo, escapeHtml } from '../shared/utils.js';
import { createLoadingState } from '../shared/spinner.js';
import { createEmptyState } from '../shared/emptystate.js';
import { showToast } from '../shared/toast.js';
import { getCurrentUser } from '../../core/auth.js';

const STAT_META = [
  { key: 'users', label: 'Total Users', icon: 'users' },
  { key: 'hotels', label: 'Total Hotels', icon: 'hotels' },
  { key: 'tours', label: 'Total Tours', icon: 'tours' },
  { key: 'insurancePlans', label: 'Total Insurance Plans', icon: 'insurance' },
];

function formatGrowth(pct) {
  if (pct === undefined || pct === null) return { text: '\u2014', dir: '' };
  const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
  const sign = pct > 0 ? '+' : '';
  return { text: `${sign}${pct}% vs last month`, dir };
}

function activityLabel(entry) {
  if (entry.message) return escapeHtml(entry.message);
  const parts = [entry.actorType, entry.action, entry.entityType, entry.entityId != null ? `#${entry.entityId}` : ''].filter(Boolean);
  return escapeHtml(parts.join(' \u00b7 '));
}

export function renderDashboard(container) {
  const user = getCurrentUser();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-header__title">Welcome back${user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}</div>
        <div class="page-header__desc">Here's what's happening across the platform today.</div>
      </div>
    </div>

    <div class="stat-grid" id="stat-grid"></div>

    <div class="two-col-grid">
      <div class="card">
        <div class="card__header">
          <div class="card__title">Recent Activity</div>
        </div>
        <div class="card__body">
          <div id="activity-region"></div>
        </div>
      </div>

      <div class="card">
        <div class="card__header">
          <div class="card__title">Recent Registrations</div>
        </div>
        <div class="card__body">
          <div id="registrations-region"></div>
        </div>
      </div>
    </div>
  `;

  const statGrid = container.querySelector('#stat-grid');
  const activityRegion = container.querySelector('#activity-region');
  const registrationsRegion = container.querySelector('#registrations-region');

  statGrid.appendChild(createLoadingState());
  activityRegion.appendChild(createLoadingState());
  registrationsRegion.appendChild(createLoadingState());

  loadStats();
  loadActivity();
  loadRegistrations();

  async function loadStats() {
    try {
      const res = await api.get('/admin/dashboard/stats');
      const stats = res.data;
      statGrid.innerHTML = '';
      STAT_META.forEach(meta => {
        const stat = stats[meta.key] || {};
        const growth = formatGrowth(stat.growthPercent);
        const card = document.createElement('div');
        card.className = 'card stat-card';
        card.innerHTML = `
          <div class="stat-card__label"><span>${meta.label}</span>${icon(meta.icon)}</div>
          <div class="stat-card__value">${stat.total ?? '\u2014'}</div>
          <div class="stat-card__delta ${growth.dir}">${growth.text}</div>
        `;
        statGrid.appendChild(card);
      });
    } catch (err) {
      statGrid.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load dashboard stats', 'error');
      statGrid.appendChild(createEmptyState({ icon: 'dashboard', title: 'Stats unavailable', desc: 'Could not load stat cards right now.' }));
    }
  }

  async function loadActivity() {
    try {
      const res = await api.get('/admin/dashboard/activity', { limit: 20 });
      const items = res.data || [];
      activityRegion.innerHTML = '';
      if (!items.length) {
        activityRegion.appendChild(createEmptyState({ icon: 'inbox', title: 'No recent activity', desc: 'Admin-relevant actions will show up here.' }));
        return;
      }
      const list = document.createElement('div');
      list.className = 'activity-list';
      items.forEach(a => {
        const row = document.createElement('div');
        row.className = 'activity-item';
        row.innerHTML = `
          <div class="activity-item__dot">${icon('info')}</div>
          <div>
            <div class="activity-item__text">${activityLabel(a)}</div>
            <div class="activity-item__time">${timeAgo(a.createdAt)}</div>
          </div>
        `;
        list.appendChild(row);
      });
      activityRegion.appendChild(list);
    } catch (err) {
      activityRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load activity feed', 'error');
      activityRegion.appendChild(createEmptyState({ icon: 'inbox', title: 'Activity unavailable', desc: 'Could not load the activity feed right now.' }));
    }
  }

  async function loadRegistrations() {
    try {
      const res = await api.get('/admin/dashboard/registrations', { limit: 10 });
      const items = res.data || [];
      registrationsRegion.innerHTML = '';
      if (!items.length) {
        registrationsRegion.appendChild(createEmptyState({ icon: 'users', title: 'No recent sign-ups', desc: 'New registrations will show up here.' }));
        return;
      }
      const list = document.createElement('div');
      list.className = 'activity-list';
      items.forEach(r => {
        const row = document.createElement('div');
        row.className = 'activity-item';
        row.innerHTML = `
          <div class="activity-item__dot">${icon('profile')}</div>
          <div>
            <div class="activity-item__text"><strong>${escapeHtml(r.fullName)}</strong> registered &mdash; ${escapeHtml(r.email)}</div>
            <div class="activity-item__time">${timeAgo(r.createdAt)}</div>
          </div>
        `;
        list.appendChild(row);
      });
      registrationsRegion.appendChild(list);
    } catch (err) {
      registrationsRegion.innerHTML = '';
      showToast(err instanceof ApiError ? err.message : 'Failed to load registrations', 'error');
      registrationsRegion.appendChild(createEmptyState({ icon: 'users', title: 'Registrations unavailable', desc: 'Could not load recent sign-ups right now.' }));
    }
  }
}
