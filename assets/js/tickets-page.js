import { auth } from './auth.js';
import { ticketManager } from './tickets.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => document.querySelectorAll(sel);

const statusLbl = { open: 'Open', assigned: 'Assigned', in_progress: 'In Progress', waiting_for_student: 'Waiting', resolved: 'Resolved', closed: 'Closed' };

function escHtml(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h';
  return Math.floor(h / 24) + 'd';
}

function setupMobileMenu() {
  const btn = document.querySelector('.mobile-menu-btn');
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.querySelector('.sidebar-overlay');
  if (!btn || !sidebar) return;
  btn.addEventListener('click', () => { sidebar.classList.toggle('open'); if (overlay) overlay.classList.toggle('active'); });
  if (overlay) overlay.addEventListener('click', () => { sidebar.classList.remove('open'); overlay.classList.remove('active'); });
}

async function loadTickets() {
  try {
    const container = $('#ticket-list');
    if (!container) return;
    container.innerHTML = '<div class="skeleton skeleton-card" style="height:80px;"></div>'.repeat(3);

    if (!auth.currentUser) {
      container.innerHTML = '<div class="empty-state" style="padding:32px"><div class="empty-state-icon"><i class="fas fa-user-slash"></i></div><div class="empty-state-text">Please log in to view tickets.</div></div>';
      return;
    }

    const statusFilter = $('#filter-status')?.value || '';
    const assignFilter = $('#filter-assignment')?.value || '';

    let { data: tickets, error } = await ticketManager.getTickets({ status: statusFilter || undefined, faculty_id: assignFilter === 'mine' ? auth.currentUser.id : undefined });
    if (assignFilter === 'unassigned' && tickets) {
      tickets = tickets.filter(t => !t.faculty_id);
    }
    if (error) { container.innerHTML = '<div class="empty-state" style="padding:32px"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle text-danger"></i></div><div class="empty-state-text">Error loading tickets: ' + escHtml(error) + '</div></div>'; return; }
    if (!tickets || !tickets.length) {
      container.innerHTML = '<div class="empty-state" style="padding:32px"><div class="empty-state-icon"><i class="fas fa-inbox"></i></div><div class="empty-state-title">No tickets found</div><div class="empty-state-text">Try changing your filters.</div></div>';
      return;
    }

    container.innerHTML = tickets.map(t => {
      const mine = t.faculty_id === auth.currentUser.id;
      const assigned = !!t.faculty_id && !mine;
      return `
      <div class="faculty-ticket-card ${assigned ? 'card-disabled' : ''}" ${assigned ? '' : 'onclick="window.location.href=\'/ticket.html?id=' + t.id + '\'"'}>
        <div class="ticket-main">
          <div class="ticket-student">
            <div class="avatar avatar-sm">${(t.student?.name || 'S')[0]}</div>
            <span>${escHtml(t.student?.name || 'Unknown')}</span>
            <span class="text-sm text-muted-color">${t.ticket_number || ''}</span>
            ${mine ? '<span class="badge badge-primary text-xs">Mine</span>' : ''}
            ${assigned ? '<span class="badge badge-ghost text-xs"><i class="fas fa-lock"></i> Assigned</span>' : ''}
          </div>
          <div class="ticket-title">${escHtml((t.title || '').substring(0, 50))}</div>
          <div class="ticket-meta">
            <span class="badge badge-${t.status}">${statusLbl[t.status] || t.status}</span>
            <span class="priority-${t.priority}"><span class="priority-dot"></span>${t.priority}</span>
            <span>${(t.category || '').replace(/_/g, ' ')}</span>
            <span>${timeAgo(t.created_at)}</span>
          </div>
        </div>
        <div class="ticket-actions">
          ${assigned
            ? '<span class="text-xs text-muted-color"><i class="fas fa-lock"></i> Assigned to another faculty</span>'
            : '<a href="/ticket.html?id=' + t.id + '" class="btn btn-sm btn-ghost" onclick="event.stopPropagation()"><i class="fas fa-reply"></i> ' + (mine ? 'Reply' : 'View') + '</a>' +
              (!mine && !t.faculty_id && ['open', 'assigned'].includes(t.status) ? '<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();assignToMe(' + t.id + ')"><i class="fas fa-hand-paper"></i> Assign to me</button>' : '') +
              (mine && !['resolved', 'closed'].includes(t.status) ? '<button class="btn btn-sm btn-accent" onclick="event.stopPropagation();resolveTicket(' + t.id + ')"><i class="fas fa-check"></i> Resolve</button><button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();closeTicket(' + t.id + ')"><i class="fas fa-times"></i> Close</button>' : '')}
        </div>
      </div>
    `}).join('');
  } catch (e) {
    console.error('loadTickets error:', e);
    const container = $('#ticket-list');
    if (container) container.innerHTML = '<div class="empty-state" style="padding:32px"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle text-danger"></i></div><div class="empty-state-text">An unexpected error occurred. Check console for details.</div></div>';
  }
}

async function assignToMe(id) {
  const r = await ticketManager.assignTicket(id, auth.currentUser.id);
  if (r.error) return alert(r.error);
  loadTickets();
}

async function resolveTicket(id) {
  if (!confirm('Resolve this ticket?')) return;
  const r = await ticketManager.resolveTicket(id);
  if (r.error) return alert(r.error);
  loadTickets();
}

async function closeTicket(id) {
  if (!confirm('Close this ticket?')) return;
  const r = await ticketManager.closeTicket(id);
  if (r.error) return alert(r.error);
  loadTickets();
}

window.loadTickets = loadTickets;
window.assignToMe = assignToMe;
window.resolveTicket = resolveTicket;
window.closeTicket = closeTicket;

document.addEventListener('DOMContentLoaded', async () => {
  setupMobileMenu();
  await auth.init();
  loadTickets();

  $('#filter-status')?.addEventListener('change', loadTickets);
  $('#filter-assignment')?.addEventListener('change', loadTickets);

  $('#ticket-search')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll('.faculty-ticket-card').forEach(c => {
      c.style.display = c.textContent.toLowerCase().includes(q) ? 'flex' : 'none';
    });
  });
});
