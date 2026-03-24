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

// ── Page Tabs ───────────────────────────────────────────────────────────
function setupPageTabs() {
  document.querySelectorAll('.page-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.page-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');
    });
  });
}

// ── Schedule Detail ─────────────────────────────────────────────────────
function renderScheduleDetail() {
  const revenue = bookings
    .filter(b => b.status === 'completed' || b.status === 'in_progress')
    .reduce((s, b) => s + Number(b.price), 0);
  const avgVal = bookings.length
    ? Math.round(bookings.reduce((s, b) => s + Number(b.price), 0) / bookings.length)
    : 0;
  const stylists = [...new Set(bookings.map(b => b.stylist))];

  const stylistRows = stylists.map(name => {
    const rows = bookings.filter(b => b.stylist === name);
    const rev = rows
      .filter(b => b.status === 'completed' || b.status === 'in_progress')
      .reduce((s, b) => s + Number(b.price), 0);
    return { name, count: rows.length, revenue: rev };
  }).sort((a, b) => b.count - a.count);

  const statusList = ['completed', 'in_progress', 'confirmed', 'pending'].map(s => ({
    status: s, count: bookings.filter(b => b.status === s).length
  }));

  document.getElementById('panel-schedule').innerHTML = `
    <div class="detail-stats">
      <div class="detail-stat">
        <div class="detail-stat-label">Est. Revenue</div>
        <div class="detail-stat-value">$${revenue.toLocaleString()}</div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Avg Booking Value</div>
        <div class="detail-stat-value">$${avgVal}</div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Stylists Working</div>
        <div class="detail-stat-value">${stylists.length}</div>
      </div>
    </div>

    <div class="detail-grid">
      <div class="panel">
        <div class="panel-header" style="padding-bottom:14px;">
          <div class="panel-title">By Stylist</div>
        </div>
        <table class="data-table">
          <thead>
            <tr><th>Stylist</th><th>Bookings</th><th>Revenue</th></tr>
          </thead>
          <tbody>
            ${stylistRows.map(s => `
              <tr>
                <td style="font-weight:600;">${s.name}</td>
                <td>${s.count}</td>
                <td style="font-weight:700;">$${s.revenue.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="panel">
        <div class="panel-header" style="padding-bottom:14px;">
          <div class="panel-title">By Status</div>
        </div>
        <div class="status-breakdown">
          ${statusList.map(s => `
            <div class="status-row">
              <div class="status-row-left">
                <div class="status-dot ${s.status}"></div>
                <span class="status-name">${s.status.replace('_', ' ')}</span>
              </div>
              <span class="status-count">${s.count}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" style="padding-bottom:14px;">
        <div class="panel-title">All Bookings</div>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>Time</th><th>Customer</th><th>Service</th>
            <th>Stylist</th><th>Phone</th><th>Price</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${bookings.map(b => `
            <tr>
              <td style="font-weight:700;color:var(--navy);">${b.time}</td>
              <td style="font-weight:600;">${b.customer_name}</td>
              <td>${b.service}</td>
              <td>${b.stylist}</td>
              <td style="color:var(--text-muted);">${b.phone}</td>
              <td style="font-weight:700;">$${b.price}</td>
              <td><span class="badge badge-${b.status}">${b.status.replace('_', ' ')}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ── Reminders Detail ────────────────────────────────────────────────────
function renderRemindersDetail() {
  const pending = reminders.filter(r => r.sent !== 'true').length;
  const sent = reminders.filter(r => r.sent === 'true').length;
  const types = [...new Set(reminders.map(r => r.type))];

  document.getElementById('panel-reminders').innerHTML = `
    <div class="detail-stats">
      <div class="detail-stat">
        <div class="detail-stat-label">Total</div>
        <div class="detail-stat-value">${reminders.length}</div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Pending</div>
        <div class="detail-stat-value">${pending}</div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Sent</div>
        <div class="detail-stat-value">${sent}</div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" style="padding-bottom:14px;">
        <div class="panel-title">All Reminders</div>
      </div>
      <div style="padding: 14px 22px 18px;">
        ${types.map(type => `
          <div class="type-group">
            <div class="type-group-label">${type}</div>
            ${reminders.filter(r => r.type === type).map(r => `
              <div class="reminder-detail-card ${r.sent === 'true' ? 'sent' : ''}">
                <div class="reminder-detail-header">
                  <span class="reminder-detail-name">${r.customer_name}</span>
                  <span class="badge ${badgeClass(r.type)}">${badgeLabel(r.type)}</span>
                </div>
                <div class="reminder-detail-meta">
                  <div class="reminder-detail-field">
                    <strong>Phone</strong>${r.phone}
                  </div>
                  <div class="reminder-detail-field">
                    <strong>Scheduled</strong>${fmtDate(r.scheduled_date)}
                  </div>
                  <div class="reminder-detail-field">
                    <strong>Last Visit</strong>${fmtDate(r.last_visit)}
                  </div>
                  <div class="reminder-detail-field">
                    <strong>Status</strong>${r.sent === 'true' ? '✓ Sent' : 'Pending'}
                  </div>
                </div>
                <div class="reminder-detail-notes">${r.notes}</div>
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// ── Reviews Detail ──────────────────────────────────────────────────────
function renderReviewsDetail() {
  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length).toFixed(1)
    : '—';
  const needsReply = reviews.filter(r => r.replied !== 'true').length;
  const dist = [5, 4, 3, 2, 1].map(n => ({
    rating: n,
    count: reviews.filter(r => Number(r.rating) === n).length
  }));

  document.getElementById('panel-reviews').innerHTML = `
    <div class="detail-stats">
      <div class="detail-stat">
        <div class="detail-stat-label">Avg Rating</div>
        <div class="detail-stat-value">${avg} <span style="font-size:14px;font-weight:500;color:var(--text-muted);">/ 5</span></div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Total Reviews</div>
        <div class="detail-stat-value">${reviews.length}</div>
      </div>
      <div class="detail-stat">
        <div class="detail-stat-label">Needs Reply</div>
        <div class="detail-stat-value">${needsReply}</div>
      </div>
    </div>

    <div class="detail-grid">
      <div class="panel">
        <div class="panel-header" style="padding-bottom:14px;">
          <div class="panel-title">Rating Distribution</div>
        </div>
        <div class="rating-dist">
          ${dist.map(d => `
            <div class="rating-row">
              <span class="rating-label">${d.rating}★</span>
              <div class="rating-bar-track">
                <div class="rating-bar-fill" style="width:${reviews.length ? Math.round(d.count / reviews.length * 100) : 0}%;"></div>
              </div>
              <span class="rating-count">${d.count}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header" style="padding-bottom:14px;">
          <div class="panel-title">Reply Status</div>
        </div>
        <div class="status-breakdown">
          <div class="status-row">
            <div class="status-row-left">
              <div class="status-dot completed"></div>
              <span class="status-name">Replied</span>
            </div>
            <span class="status-count">${reviews.filter(r => r.replied === 'true').length}</span>
          </div>
          <div class="status-row">
            <div class="status-row-left">
              <div class="status-dot pending"></div>
              <span class="status-name">Needs Reply</span>
            </div>
            <span class="status-count">${needsReply}</span>
          </div>
        </div>
        ${needsReply > 0 ? `
          <div style="padding: 0 22px 18px; border-top: 1px solid var(--border);">
            <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;padding:12px 0 8px;">Awaiting Reply</div>
            ${reviews.filter(r => r.replied !== 'true').map(r => `
              <div style="padding:10px 0;border-bottom:1px solid var(--border);">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                  <span style="font-size:13px;font-weight:600;">${r.customer_name}</span>
                  <span style="color:var(--gold);font-size:12px;letter-spacing:1px;">${stars(Number(r.rating))}</span>
                </div>
                <div style="font-size:12px;color:var(--text-muted);">"${r.comment}"</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>

    <div class="panel">
      <div class="panel-header" style="padding-bottom:14px;">
        <div class="panel-title">All Reviews</div>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>Customer</th><th>Date</th><th>Rating</th><th>Comment</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${reviews.map(r => `
            <tr>
              <td style="font-weight:600;">${r.customer_name}</td>
              <td style="color:var(--text-muted);">${fmtDate(r.date)}</td>
              <td style="color:var(--gold);letter-spacing:1px;">${stars(Number(r.rating))}</td>
              <td style="color:var(--text-muted);font-size:12px;max-width:300px;">"${r.comment}"</td>
              <td>${r.replied === 'true'
                ? '<span class="review-replied">✓ Replied</span>'
                : '<span class="review-needs-reply">⚠ Needs reply</span>'
              }</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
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
    setupPageTabs();
    renderScheduleDetail();
    renderRemindersDetail();
    renderReviewsDetail();
  } catch (err) {
    console.error('Failed to load data:', err);
    document.getElementById('booking-list').innerHTML =
      `<div class="empty-state">Could not load data. Run via a local server or GitHub Pages.</div>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
