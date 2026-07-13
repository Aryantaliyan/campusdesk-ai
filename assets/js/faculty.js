import { auth } from './auth.js';
import { ticketManager } from './tickets.js';
import { notifManager } from './notifications.js';
import { aiManager } from './ai.js';
import {
  $, $$, formatRelativeTime, truncate, sanitizeHTML, capitalize,
  animateCounter, showToast
} from './utils.js';

export async function initFacultyDashboard() {
  const ok = await auth.requireRole('faculty');
  if (!ok) return;

  let profile = auth.profile || auth.getCachedProfile();
  if (!profile) {
    await auth.loadProfile();
    profile = auth.profile;
  }
  if (!profile && auth.currentUser?.user_metadata) {
    const m = auth.currentUser.user_metadata;
    profile = { id: auth.currentUser.id, email: auth.currentUser.email, name: m.name || auth.currentUser.email?.split('@')[0] || 'Faculty', role: 'faculty', department: m.department || null, designation: m.designation || null };
    auth.profile = profile;
  }

  setupUserInfo(profile);
  setupSidebar();
  setupMobileMenu();
  setupAIChatbot();
  setupKeyboardShortcuts();

  loadFacultyStats();
  loadAssignedTickets();
  loadPendingTransfers();
  loadDepartmentActivity();
  loadAnnouncements();
  setupCharts();
  setupAIAnalytics();
  setupRealtimeUpdates();
}

function setupUserInfo(profile) {
  const nameEl = $('#user-name');
  const roleEl = $('#user-role');
  const avatarEl = $('#user-avatar');
  const avatarImg = $('#user-avatar-img');
  if (nameEl) nameEl.textContent = profile?.name || 'Faculty';
  if (roleEl) roleEl.textContent = profile?.designation || 'Faculty';
  if (avatarEl) avatarEl.textContent = (profile?.name || 'F')[0];
  if (avatarImg && profile?.photo) {
    avatarImg.src = profile.photo;
    avatarImg.style.display = 'block';
    if (avatarEl) avatarEl.style.display = 'none';
  }
}

function setupSidebar() {
  const path = window.location.pathname;
  $$('.sidebar-link').forEach(l => { if (l.getAttribute('href') === path) l.classList.add('active'); });
}

function setupMobileMenu() {
  const btn = $('.mobile-menu-btn');
  const sidebar = $('.sidebar');
  const overlay = $('.sidebar-overlay');
  if (!btn || !sidebar) return;
  btn.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('active');
  });
  if (overlay) overlay.addEventListener('click', () => { sidebar.classList.remove('open'); overlay.classList.remove('active'); });
}

function setupAIChatbot() {
  const toggle = $('#ai-chat-toggle');
  const panel = $('#ai-chat-panel');
  const close = $('#ai-chat-close');
  const input = $('#ai-chat-input');
  const send = $('#ai-chat-send');
  const messages = $('#ai-chat-messages');
  if (!toggle || !panel) return;

  toggle.addEventListener('click', () => panel.classList.toggle('active'));
  if (close) close.addEventListener('click', () => panel.classList.remove('active'));

  if (send && input) {
    const sendMsg = async () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      addChatMsg(text, 'user', messages);
      const lid = addChatMsg('Thinking...', 'loading', messages);
      try {
        const r = await aiManager.chat(text);
        const lm = messages.querySelector(`[data-id="${lid}"]`);
        if (lm) lm.remove();
        addChatMsg(r, 'ai', messages);
      } catch {
        const lm = messages.querySelector(`[data-id="${lid}"]`);
        if (lm) lm.remove();
        addChatMsg('Sorry, I encountered an error.', 'ai', messages);
      }
    };
    send.addEventListener('click', sendMsg);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } });
  }
  if (messages && !messages.children.length) {
    addChatMsg('Hello! Ask me about ticket trends or campus data.', 'ai', messages);
  }
}

function addChatMsg(text, type, container) {
  const id = 'msg-' + Date.now();
  const div = document.createElement('div');
  div.className = `chat-msg ${type}`;
  div.setAttribute('data-id', id);
  if (type === 'loading') {
    div.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';
  } else if (type === 'user') {
    div.innerHTML = `<div class="chat-msg-content">${sanitizeHTML(text)}</div>`;
  } else {
    div.innerHTML = `<div class="ai-avatar"><i class="fas fa-robot"></i></div><div class="chat-msg-content">${sanitizeHTML(text)}</div>`;
  }
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return id;
}

async function loadFacultyStats() {
  try {
    const { data: stats } = await ticketManager.getFacultyStats(auth.currentUser.id);
    if (!stats) return;
    const set = (id, val) => { const el = $(id); if (el) { el.textContent = val; animateCounter(el, parseInt(val) || 0); } };
    set('#stat-total', stats.total);
    set('#stat-pending', stats.pending);
    set('#stat-resolved', stats.resolved);
    set('#stat-avg-time', stats.avgResponseTime + 'h');
    const { data: sat } = await ticketManager.getAverageSatisfaction(auth.currentUser.id);
    const elSat = $('#stat-satisfaction');
    if (elSat && sat) {
      const full = Math.floor(sat.average);
      const half = sat.average - full >= 0.5;
      elSat.innerHTML = '★'.repeat(full) + (half ? '½' : '') + `<span class="text-xs text-muted-color" style="margin-left:4px;">${sat.average.toFixed(1)}</span>`;
    }
  } catch (e) { console.warn('loadFacultyStats error:', e); }
}

async function loadAssignedTickets() {
  try {
    const container = $('#assigned-tickets');
    if (!container) return;
    const { data: tickets } = await ticketManager.getTickets({});
    if (!tickets || !tickets.length) {
      container.innerHTML = '<div class="empty-state" style="padding:32px"><div class="empty-state-icon"><i class="fas fa-inbox"></i></div><div class="empty-state-title">No tickets yet</div><div class="empty-state-text">Tickets created by students will appear here.</div></div>';
      return;
    }
    const statusLbl = { open:'Open', assigned:'Assigned', in_progress:'In Progress', waiting_for_student:'Waiting', resolved:'Resolved', closed:'Closed' };
    const mine = (t) => t.faculty_id === auth.currentUser.id;
    container.innerHTML = tickets.map(t => {
      const assigned = !!t.faculty_id && !mine(t);
      return `
      <div class="faculty-ticket-card ${assigned?'card-disabled':''}" ${assigned?'':`onclick="window.location.href='/ticket.html?id=${t.id}'"`}>
        <div class="ticket-main">
          <div class="ticket-student">
            <div class="avatar avatar-sm">${(t.student?.name||'S')[0]}</div>
            <span>${sanitizeHTML(t.student?.name||'Unknown')}</span>
            <span class="text-sm text-muted-color">${t.ticket_number}</span>
            ${mine(t)?'<span class="badge badge-primary text-xs">Mine</span>':''}
            ${assigned?'<span class="badge badge-ghost text-xs"><i class="fas fa-lock"></i> Assigned</span>':''}
          </div>
          <div class="ticket-title">${sanitizeHTML(truncate(t.title,50))}</div>
          <div class="ticket-meta">
            <span class="badge badge-${t.status}">${statusLbl[t.status]||capitalize(t.status)}</span>
            <span class="priority-${t.priority}"><span class="priority-dot"></span>${capitalize(t.priority)}</span>
            <span>${capitalize((t.category||'').replace(/_/g,' '))}</span>
            <span>${formatRelativeTime(t.created_at)}</span>
          </div>
        </div>
        <div class="ticket-actions">
          ${assigned
            ? '<span class="text-xs text-muted-color"><i class="fas fa-lock"></i> Assigned to another faculty</span>'
            : `<a href="/ticket.html?id=${t.id}" class="btn btn-sm btn-ghost" onclick="event.stopPropagation()"><i class="fas fa-reply"></i> ${mine(t)?'Reply':'View'}</a>
               ${!mine(t)&&!t.faculty_id&&['open','assigned'].includes(t.status)?`<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();window.assignToMe(${t.id})"><i class="fas fa-hand-paper"></i> Assign to me</button>`:''}
               ${mine(t)&&!['resolved','closed'].includes(t.status)?`<button class="btn btn-sm btn-accent" onclick="event.stopPropagation();window.resolveTicket(${t.id})"><i class="fas fa-check"></i> Resolve</button><button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();window.closeTicket(${t.id})"><i class="fas fa-times"></i> Close</button>`:''}`}
        </div>
      </div>
    `}).join('');
  } catch (e) { console.warn('loadAssignedTickets error:', e); }
}

async function loadPendingTransfers() {
  try {
    const container = $('#pending-transfers');
    if (!container) return;
    const { data: transfers } = await ticketManager.getPendingTransfers(auth.currentUser.id);
    if (!transfers || !transfers.length) {
      container.innerHTML = '<div class="text-sm text-muted-color">No pending transfer requests</div>';
      return;
    }
    container.innerHTML = transfers.map(t => `
      <div class="faculty-ticket-card" onclick="window.location.href='/ticket.html?id=${t.ticket_id}'">
        <div class="ticket-main">
          <div class="ticket-student">
            <i class="fas fa-exchange-alt text-warning"></i>
            <span>From: ${sanitizeHTML(t.from_faculty?.name || 'Unknown')}</span>
          </div>
          <div class="ticket-title">${sanitizeHTML(truncate(t.ticket?.title || 'Ticket', 50))}</div>
          <div class="ticket-meta">
            <span class="badge badge-warning">Pending</span>
            <span>${t.ticket?.ticket_number || ''}</span>
            <span>${formatRelativeTime(t.created_at)}</span>
          </div>
        </div>
        <div class="ticket-actions">
          <a href="/ticket.html?id=${t.ticket_id}" class="btn btn-sm btn-primary" onclick="event.stopPropagation()"><i class="fas fa-eye"></i> View</a>
        </div>
      </div>
    `).join('');
  } catch (e) { console.warn('loadPendingTransfers error:', e); }
}

async function loadDepartmentActivity() {
  try {
    const container = $('#dept-activity');
    if (!container) return;
    const { data: dist } = await ticketManager.getCategoryDistribution();
    if (!dist || !Object.keys(dist).length) {
      container.innerHTML = '<div class="text-sm text-muted-color">No data yet</div>';
      return;
    }
    const total = Object.values(dist).reduce((a,b)=>a+b,0);
    const sorted = Object.entries(dist).sort((a,b)=>b[1]-a[1]).slice(0,6);
    container.innerHTML = sorted.map(([cat,count]) => `
      <div class="dept-activity-item">
        <span class="dept-activity-name">${capitalize(cat.replace(/_/g,' '))}</span>
        <div class="dept-activity-bar"><div class="dept-activity-fill" style="width:${(count/total*100).toFixed(1)}%"></div></div>
        <span class="dept-activity-count">${count}</span>
      </div>
    `).join('');
  } catch (e) { console.warn('loadDepartmentActivity error:', e); }
}

async function loadAnnouncements() {
  try {
    const container = $('#announcements-list');
    if (!container) return;
    const { data: announcements } = await ticketManager.getAnnouncements();
    if (!announcements||!announcements.length) {
      container.innerHTML = '<div class="text-sm text-muted-color">No announcements yet</div>';
      return;
    }
    container.innerHTML = announcements.slice(0,3).map(a => `
      <div class="announcement-item ${a.is_pinned?'pinned':''}">
        ${a.is_pinned?'<span class="badge badge-warning mb-2"><i class="fas fa-thumbtack"></i> Pinned</span>':''}
        <h4>${sanitizeHTML(a.title)}</h4>
        <p>${sanitizeHTML(truncate(a.description,100))}</p>
        <div class="announcement-meta">${sanitizeHTML(a.faculty?.name||'Faculty')} · ${formatRelativeTime(a.created_at)}</div>
      </div>
    `).join('');
    container.innerHTML += '<a href="/announcements.html" class="btn btn-sm btn-ghost mt-3" style="width:100%;"><i class="fas fa-arrow-right"></i> View All</a>';
  } catch (e) { console.warn('loadAnnouncements error:', e); }
}

let chartInstances = [];
async function setupCharts() {
  try {
    chartInstances.forEach(c => c.destroy());
    chartInstances = [];
    if (typeof Chart === 'undefined') return;

    const ticketCtx = document.getElementById('ticketChart')?.getContext('2d');
    const priorityCtx = document.getElementById('priorityChart')?.getContext('2d');

    if (ticketCtx) {
      const { data: months } = await ticketManager.getMonthlyTickets();
      if (months) {
        chartInstances.push(new Chart(ticketCtx, {
          type: 'line',
          data: {
            labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
            datasets: [
              { label:'Total', data:months.map(m=>m.total), borderColor:'#4F46E5', backgroundColor:'rgba(79,70,229,0.1)', fill:true, tension:0.4, pointRadius:3 },
              { label:'Resolved', data:months.map(m=>m.resolved), borderColor:'#22C55E', backgroundColor:'rgba(34,197,94,0.1)', fill:true, tension:0.4, pointRadius:3 },
            ],
          },
          options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true,grid:{color:'rgba(0,0,0,0.05)'}},x:{grid:{display:false}}} },
        }));
      }
    }

    if (priorityCtx) {
      const { data: priorities } = await ticketManager.getPriorityDistribution();
      if (priorities) {
        chartInstances.push(new Chart(priorityCtx, {
          type: 'doughnut',
          data: {
            labels: ['Low','Medium','High','Critical'],
            datasets: [{ data:[priorities.low,priorities.medium,priorities.high,priorities.critical], backgroundColor:['#22C55E','#F59E0B','#EF4444','#7C3AED'], borderWidth:0 }],
          },
          options: { responsive:true, maintainAspectRatio:false, cutout:'70%', plugins:{legend:{position:'bottom',labels:{padding:12,usePointStyle:true,font:{size:12}}}} },
        }));
      }
    }
  } catch (e) { console.warn('setupCharts error:', e); }
}

async function setupAIAnalytics() {
  try {
    const container = $('#ai-insights');
    if (!container) return;
    const { data: tickets } = await ticketManager.getTickets({});
    if (!tickets||!tickets.length) {
      container.innerHTML = '<div class="text-sm text-muted-color">Collecting data for insights...</div>';
      return;
    }
    const trends = await aiManager.analyzeTrends(tickets);
    const items = [];
    if (trends?.most_common_issues?.length) items.push({ icon:'fa-chart-bar', title:'Most Common Issue', description:`${capitalize(trends.most_common_issues[0].category.replace(/_/g,' '))} - ${trends.most_common_issues[0].count} tickets` });
    if (trends?.trend) items.push({ icon:'fa-chart-line', title:'Ticket Trend', description:`Volume is ${trends.trend} compared to last month` });
    if (trends?.peak_time) items.push({ icon:'fa-clock', title:'Peak Complaint Time', description:trends.peak_time });
    if (trends?.avg_resolution_hours) items.push({ icon:'fa-hourglass-half', title:'Avg Resolution Time', description:`${Math.round(trends.avg_resolution_hours)} hours` });
    if (!items.length) items.push({ icon:'fa-robot', title:'AI Analytics Active', description:'More insights will appear as ticket data grows.' });
    container.innerHTML = items.map(i => `<div class="ai-insight-item"><div class="ai-insight-icon"><i class="fas ${i.icon}"></i></div><div class="ai-insight-content"><h4>${i.title}</h4><p>${i.description}</p></div></div>`).join('');
  } catch (e) { console.warn('setupAIAnalytics error:', e); }
}

function setupRealtimeUpdates() {
  ticketManager.subscribeToTickets((payload) => {
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      loadFacultyStats();
      loadAssignedTickets();
      loadDepartmentActivity();
    }
  });
}

function setupKeyboardShortcuts() {
  import('./utils.js').then(({ setupKeyboardShortcuts: setup }) => setup({
    'Ctrl+K': () => { const el = document.querySelector('.main-header-search input'); if (el) el.focus(); },
    'Escape': () => { const p = $('#ai-chat-panel'); if (p?.classList.contains('active')) p.classList.remove('active'); const n = $('#notif-panel'); if (n?.classList.contains('active')) n.classList.remove('active'); },
  }));
}

async function assignToMe(ticketId) {
  await ticketManager.assignTicket(ticketId, auth.currentUser.id);
  showToast('Ticket assigned to you', 'success');
  loadAssignedTickets();
  loadFacultyStats();
}

async function resolveTicket(ticketId) {
  await ticketManager.changeStatus(ticketId, 'resolved');
  showToast('Ticket resolved', 'success');
  loadAssignedTickets();
  loadFacultyStats();
}

async function closeTicket(ticketId) {
  await ticketManager.changeStatus(ticketId, 'closed');
  showToast('Ticket closed', 'success');
  loadAssignedTickets();
  loadFacultyStats();
}

window.notifManager = notifManager;
window.assignToMe = assignToMe;
window.resolveTicket = resolveTicket;
window.closeTicket = closeTicket;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initFacultyDashboard);
} else {
  initFacultyDashboard();
}
