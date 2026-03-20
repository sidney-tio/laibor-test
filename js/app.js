// ── State ─────────────────────────────────────────────────────────────
let bookings = [];
let reminders = [];
let reviews = [];
let activeFilter = 'all';

// ── CSV Fetch + Parse ──────────────────────────────────────────────────
function fetchCSV(path) {
  return fetch(path)
    .then(r => { if (!r.ok) throw new Error(`Failed to load ${path}`); return r.text(); })
    .then(text => new Promise((resolve, reject) => {
      Papa.parse(text, {
        header: true,
        skipEmptyLines: true,
        complete: r => resolve(r.data),
        error: e => reject(e),
      });
    }));
}

// ── Helpers ────────────────────────────────────────────────────────────
function stars(n) {
  const full = Math.floor(n);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}

function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function badgeClass(type) {
  const map = {
    'Follow-Up': 'badge-followup',
    'Appointment Reminder': 'badge-reminder',
    'Re-engagement': 'badge-reengagement',
  };
  return map[type] || 'badge-reminder';
}

function badgeLabel(type) {
  const map = {
    'Follow-Up': 'Follow-Up',
    'Appointment Reminder': 'Reminder',
    'Re-engagement': 'Re-engage',
  };
  return map[type] || type;
}

// ── KPIs ───────────────────────────────────────────────────────────────
function renderKPIs() {
  const total = bookings.length;
  const completed = bookings.filter(b => b.status === 'completed').length;
  const revenue = bookings
    .filter(b => b.status === 'completed' || b.status === 'in_progress')
    .reduce((sum, b) => sum + Number(b.price), 0);
  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length).toFixed(1)
    : '—';

  document.getElementById('kpi-bookings').textContent = total;
  document.getElementById('kpi-completed').textContent = completed;
  document.getElementById('kpi-revenue').textContent = `$${revenue.toLocaleString()}`;
  document.getElementById('kpi-rating').innerHTML =
    `${avgRating} <span class="kpi-unit">/ 5</span>`;
}

// ── Bookings ───────────────────────────────────────────────────────────
function renderBookings() {
  const list = document.getElementById('booking-list');

  const filtered = activeFilter === 'all'
    ? bookings
    : bookings.filter(b => b.status === activeFilter);

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">No bookings match this filter.</div>`;
    return;
  }

  list.innerHTML = filtered.map(b => `
    <div class="booking-card">
      <div class="booking-time">${b.time}</div>
      <div class="booking-divider ${b.status}"></div>
      <div class="booking-info">
        <div class="booking-name">${b.customer_name}</div>
        <div class="booking-meta">${b.service} &middot; ${b.stylist}</div>
      </div>
      <div class="booking-right">
        <div class="booking-price">$${b.price}</div>
        <span class="badge badge-${b.status}">${b.status.replace('_', ' ')}</span>
      </div>
    </div>
  `).join('');

  // Update count in panel title
  const countEl = document.getElementById('booking-count');
  if (countEl) countEl.textContent = filtered.length;
}

function setupFilterTabs() {
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      activeFilter = tab.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderBookings();
    });
  });
}

// ── Reminders ─────────────────────────────────────────────────────────
function renderReminders() {
  const list = document.getElementById('reminder-list');
  list.innerHTML = reminders.map(r => `
    <div class="reminder-card ${r.sent === 'true' ? 'sent' : ''}" id="reminder-${r.id}">
      <div class="reminder-top">
        <span class="reminder-name">${r.customer_name}</span>
        <span class="badge ${badgeClass(r.type)}">${badgeLabel(r.type)}</span>
      </div>
      <div class="reminder-note">${r.notes}</div>
      <div class="reminder-footer">
        <span class="reminder-phone">${r.phone}</span>
        <button
          class="btn-send ${r.sent === 'true' ? 'done' : ''}"
          onclick="markSent('${r.id}')"
          ${r.sent === 'true' ? 'disabled' : ''}
        >${r.sent === 'true' ? '✓ Sent' : 'Mark Sent'}</button>
      </div>
    </div>
  `).join('');
}

function markSent(id) {
  const reminder = reminders.find(r => r.id === id);
  if (!reminder) return;
  reminder.sent = 'true';

  const card = document.getElementById(`reminder-${id}`);
  if (card) {
    card.classList.add('sent');
    const btn = card.querySelector('.btn-send');
    btn.textContent = '✓ Sent';
    btn.classList.add('done');
    btn.disabled = true;
  }

  // Update pending count badge
  updateReminderCount();
}

function updateReminderCount() {
  const pending = reminders.filter(r => r.sent !== 'true').length;
  const el = document.getElementById('reminder-count');
  if (el) el.textContent = pending;
}

// ── Reviews ────────────────────────────────────────────────────────────
function renderReviews() {
  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length).toFixed(1)
    : '—';

  document.getElementById('avg-rating-number').textContent = avgRating;
  document.getElementById('avg-rating-stars').textContent = stars(Math.round(avgRating));
  document.getElementById('avg-rating-label').textContent =
    `Based on ${reviews.length} review${reviews.length !== 1 ? 's' : ''}`;

  const list = document.getElementById('review-list');
  list.innerHTML = reviews.map(r => `
    <div class="review-card">
      <div class="review-header">
        <div class="review-meta">
          <span class="review-name">${r.customer_name}</span>
          <span class="review-date">${fmtDate(r.date)}</span>
        </div>
        <div class="review-stars">${stars(Number(r.rating))}</div>
      </div>
      <div class="review-comment">"${r.comment}"</div>
      <div class="review-footer">
        ${r.replied === 'true'
          ? `<span class="review-replied">✓ Replied</span>`
          : `<span class="review-needs-reply">⚠ Needs reply</span>`
        }
        <span style="font-size:11px;color:var(--text-muted);">${r.rating}/5</span>
      </div>
    </div>
  `).join('');
}

// ── Init ───────────────────────────────────────────────────────────────
async function init() {
  // Set today's date in nav
  const dateEl = document.getElementById('nav-date');
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric'
    });
  }

  try {
    [bookings, reminders, reviews] = await Promise.all([
      fetchCSV('data/bookings.csv'),
      fetchCSV('data/reminders.csv'),
      fetchCSV('data/reviews.csv'),
    ]);

    renderKPIs();
    renderBookings();
    setupFilterTabs();
    renderReminders();
    updateReminderCount();
    renderReviews();
  } catch (err) {
    console.error('Failed to load data:', err);
    document.getElementById('booking-list').innerHTML =
      `<div class="empty-state">Could not load data. Run via a local server or GitHub Pages.</div>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
