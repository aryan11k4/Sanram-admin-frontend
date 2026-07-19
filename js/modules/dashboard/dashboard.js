import { icon } from '../shared/icons.js';
import { timeAgo } from '../shared/utils.js';
import { getCurrentUser } from '../../core/auth.js';

/* ---- Mock data ----------------------------------------------------------
   The dashboard aggregates counts from several backend modules (users,
   hotels, tours, insurance). No aggregate endpoint exists yet, so these
   are placeholders — swap for real calls once a /admin/stats endpoint
   (or per-module list totals) is available.
---------------------------------------------------------------------- */
const STATS = [
  { label: 'Total Users', value: '8,412', delta: '+4.2%', dir: 'up', icon: 'users' },
  { label: 'Total Hotels', value: '316', delta: '+1.8%', dir: 'up', icon: 'hotels' },
  { label: 'Total Tours', value: '92', delta: '\u20130.6%', dir: 'down', icon: 'tours' },
  { label: 'Total Insurance Plans', value: '27', delta: '+3', dir: 'up', icon: 'insurance' },
];

const ACTIVITY = [
  { icon: 'hotels', text: 'Vendor "Coral Bay Resorts" added a new room type', time: mins(8) },
  { icon: 'users', text: 'Admin updated role for user #4821 to Vendor', time: mins(41) },
  { icon: 'insurance', text: 'Insurance plan "Global Travel Basic" was published', time: hrs(2) },
  { icon: 'hotels', text: 'Hotel "Marina Heights" was deactivated', time: hrs(5) },
  { icon: 'tours', text: 'Tour package "Kerala Backwaters" pricing updated', time: hrs(9) },
];

const REGISTRATIONS = [
  { name: 'Ananya Sharma', email: 'ananya.sharma@example.com', time: mins(22) },
  { name: 'Rahul Verma', email: 'rahul.verma@example.com', time: mins(53) },
  { name: 'Priya Nair', email: 'priya.nair@example.com', time: hrs(3) },
  { name: 'Karan Mehta', email: 'karan.mehta@example.com', time: hrs(6) },
  { name: 'Fatima Sheikh', email: 'fatima.sheikh@example.com', time: hrs(11) },
];

function mins(n) { return new Date(Date.now() - n * 60000).toISOString(); }
function hrs(n) { return new Date(Date.now() - n * 3600000).toISOString(); }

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
          <div class="activity-list" id="activity-list"></div>
        </div>
      </div>

      <div class="card">
        <div class="card__header">
          <div class="card__title">Recent Registrations</div>
        </div>
        <div class="card__body">
          <div class="activity-list" id="registrations-list"></div>
        </div>
      </div>
    </div>
  `;

  const statGrid = container.querySelector('#stat-grid');
  STATS.forEach(s => {
    const card = document.createElement('div');
    card.className = 'card stat-card';
    card.innerHTML = `
      <div class="stat-card__label"><span>${s.label}</span>${icon(s.icon)}</div>
      <div class="stat-card__value">${s.value}</div>
      <div class="stat-card__delta ${s.dir}">${s.delta} vs last month</div>
    `;
    statGrid.appendChild(card);
  });

  const activityList = container.querySelector('#activity-list');
  ACTIVITY.forEach(a => {
    const item = document.createElement('div');
    item.className = 'activity-item';
    item.innerHTML = `
      <div class="activity-item__dot">${icon(a.icon)}</div>
      <div>
        <div class="activity-item__text">${a.text}</div>
        <div class="activity-item__time">${timeAgo(a.time)}</div>
      </div>
    `;
    activityList.appendChild(item);
  });

  const regList = container.querySelector('#registrations-list');
  REGISTRATIONS.forEach(r => {
    const item = document.createElement('div');
    item.className = 'activity-item';
    item.innerHTML = `
      <div class="activity-item__dot">${icon('profile')}</div>
      <div>
        <div class="activity-item__text"><strong>${r.name}</strong> registered &mdash; ${r.email}</div>
        <div class="activity-item__time">${timeAgo(r.time)}</div>
      </div>
    `;
    regList.appendChild(item);
  });
}
