// ============================================
// CampusDesk AI - Student Dashboard Module
// ============================================

import { auth } from './auth.js';
import { ticketManager } from './tickets.js';
import { notifManager } from './notifications.js';
import { aiManager } from './ai.js';
import {
  $, $$, formatRelativeTime, truncate, sanitizeHTML, capitalize,
  animateCounter, showToast, observeVisibility
} from './utils.js';

export async function initStudentDashboard() {
  try {
    const authed = await auth.requireRole('student');
    if (!authed) return;

    let profile = auth.profile || auth.getCachedProfile();

    if (!profile) {
      await auth.loadProfile();
      profile = auth.profile;
    }

    if (!profile && auth.currentUser?.user_metadata) {
      const meta = auth.currentUser.user_metadata;
      profile = {
        id: auth.currentUser.id,
        email: auth.currentUser.email,
        name: meta.name || auth.currentUser.email?.split('@')[0] || 'Student',
        role: meta.role || 'student',
        department: meta.department || null,
      };
      auth.profile = profile;
    }

    setupUserInfo(profile);
    setupSidebar();
    setupMobileMenu();
    setupAIChatbot();
    setupKeyboardShortcuts();

    await loadStudentStats();
    await loadRecentTickets();
    await loadAnnouncements();
    setupCharts();
    setupRealtimeUpdates();
    setupVoiceInput();
  } catch (err) {
    console.error('Student dashboard init error:', err);
  }
}

function setupUserInfo(profile) {
  const nameEl = $('#user-name');
  const roleEl = $('#user-role');
  const avatarEl = $('#user-avatar');
  const avatarImg = $('#user-avatar-img');

  if (nameEl) nameEl.textContent = profile?.name || 'Student';
  if (roleEl) roleEl.textContent = 'Student';
  if (avatarEl) avatarEl.textContent = (profile?.name || 'S')[0];
  if (avatarImg) {
    if (profile?.photo) {
      avatarImg.src = profile.photo;
      avatarImg.style.display = 'block';
      if (avatarEl) avatarEl.style.display = 'none';
    }
  }
}

function setupSidebar() {
  const currentPath = window.location.pathname;
  $$('.sidebar-link').forEach((link) => {
    if (link.getAttribute('href') === currentPath) {
      link.classList.add('active');
    }
  });
}

function setupMobileMenu() {
  const btn = $('.mobile-menu-btn');
  const sidebar = $('.sidebar');
  const overlay = $('.sidebar-overlay');

  if (btn && sidebar) {
    btn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      if (overlay) overlay.classList.toggle('active');
    });

    if (overlay) {
      overlay.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
      });
    }
  }
}

function setupAIChatbot() {
  const toggle = $('#ai-chat-toggle');
  const panel = $('#ai-chat-panel');
  const close = $('#ai-chat-close');
  const input = $('#ai-chat-input');
  const send = $('#ai-chat-send');
  const messages = $('#ai-chat-messages');
  const createTicketBtn = $('#ai-create-ticket');

  if (!toggle || !panel) return;

  toggle.addEventListener('click', () => {
    panel.classList.toggle('active');
    if (panel.classList.contains('active') && messages) {
      scrollToBottom(messages);
    }
  });

  if (close) {
    close.addEventListener('click', () => panel.classList.remove('active'));
  }

  if (send && input) {
    const sendMessage = async () => {
      const text = input.value.trim();
      if (!text) return;

      input.value = '';
      addChatMessage(text, 'user', messages);

      const loadingId = addChatMessage('Thinking...', 'ai loading', messages);

      try {
        const response = await aiManager.chat(text);
        const loadingMsg = messages.querySelector(`[data-id="${loadingId}"]`);
        if (loadingMsg) loadingMsg.remove();
        addChatMessage(response, 'ai', messages);
      } catch {
        const loadingMsg = messages.querySelector(`[data-id="${loadingId}"]`);
        if (loadingMsg) loadingMsg.remove();
        addChatMessage('Sorry, I encountered an error. Please try again.', 'ai', messages);
      }

      scrollToBottom(messages);
    };

    send.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
  }

  if (createTicketBtn) {
    createTicketBtn.addEventListener('click', () => {
      window.location.href = '/raise-ticket.html';
    });
  }

  if (messages && messages.children.length === 0) {
    addChatMessage(
      'Hello! I\'m your CampusDesk AI assistant. How can I help you today?',
      'ai',
      messages
    );
  }
}

function addChatMessage(text, type, container) {
  const id = 'msg-' + Date.now();
  const div = document.createElement('div');
  div.className = `chat-msg ${type}`;
  div.setAttribute('data-id', id);

  if (type === 'loading') {
    div.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
  } else if (type === 'user') {
    div.innerHTML = `
      <div class="chat-msg-content">${sanitizeHTML(text)}</div>
    `;
  } else {
    div.innerHTML = `
      <div class="ai-avatar"><i class="fas fa-robot"></i></div>
      <div class="chat-msg-content">${sanitizeHTML(text)}</div>
    `;
  }

  container.appendChild(div);
  scrollToBottom(container);
  return id;
}

function scrollToBottom(el) {
  requestAnimationFrame(() => {
    el.scrollTop = el.scrollHeight;
  });
}

async function loadStudentStats() {
  const elTotal = $('#stat-total');
  const elOpen = $('#stat-open');
  const elResolved = $('#stat-resolved');
  const elPending = $('#stat-pending');

  if (!elTotal && !elOpen && !elResolved && !elPending) return;

  const { data: stats } = await ticketManager.getTicketStats(auth.currentUser.id);
  if (!stats) return;

  if (elTotal) { elTotal.textContent = stats.total; animateCounter(elTotal, stats.total); }
  if (elOpen) { elOpen.textContent = stats.open; animateCounter(elOpen, stats.open); }
  if (elResolved) { elResolved.textContent = stats.resolved; animateCounter(elResolved, stats.resolved); }
  if (elPending) { elPending.textContent = stats.inProgress + stats.assigned; animateCounter(elPending, stats.inProgress + stats.assigned); }
}

async function loadRecentTickets() {
  const container = $('#recent-tickets');
  if (!container) return;

  const { data: tickets } = await ticketManager.getTickets({
    student_id: auth.currentUser.id,
    limit: 5,
  });

  if (!tickets.length) {
    container.innerHTML = `
      <div class="empty-state" style="padding: 32px 16px;">
        <div class="empty-state-icon"><i class="fas fa-ticket-alt"></i></div>
        <div class="empty-state-title">No tickets yet</div>
        <div class="empty-state-text">Create your first ticket to get started.</div>
      </div>
    `;
    return;
  }

  const statusLabels = {
    open: 'Open', assigned: 'Assigned', in_progress: 'In Progress',
    waiting_for_student: 'Waiting', resolved: 'Resolved', closed: 'Closed'
  };

  container.innerHTML = tickets.map((t) => `
    <a href="/ticket.html?id=${t.id}" class="ticket-item">
      <div class="badge badge-${t.priority} priority-${t.priority}">
        <span class="priority-dot"></span>
        ${capitalize(t.priority)}
      </div>
      <div class="ticket-item-info">
        <div class="ticket-item-title">${sanitizeHTML(truncate(t.title, 60))}</div>
        <div class="ticket-item-meta">
          <span class="badge badge-${t.status}">${statusLabels[t.status] || capitalize(t.status)}</span>
          <span>${capitalize(t.category.replace('_', ' '))}</span>
        </div>
      </div>
      <div class="ticket-item-time">${formatRelativeTime(t.created_at)}</div>
    </a>
  `).join('');
}

async function loadAnnouncements() {
  const container = $('#announcements-list');
  if (!container) return;

  const { data: announcements } = await ticketManager.getAnnouncements();

  if (!announcements.length) {
    container.innerHTML = `
      <div class="empty-state" style="padding: 24px;">
        <div class="empty-state-text">No announcements yet</div>
      </div>
    `;
    return;
  }

  container.innerHTML = announcements.slice(0, 3).map((a) => `
    <div class="announcement-item ${a.is_pinned ? 'pinned' : ''}">
      ${a.is_pinned ? '<span class="badge badge-warning mb-2"><i class="fas fa-thumbtack"></i> Pinned</span>' : ''}
      <h4>${sanitizeHTML(a.title)}</h4>
      <p>${sanitizeHTML(truncate(a.description, 100))}</p>
      <div class="announcement-meta">${sanitizeHTML(a.faculty?.name || 'Faculty')} · ${formatRelativeTime(a.created_at)}</div>
    </div>
  `).join('');
  container.innerHTML += '<a href="/announcements.html" class="btn btn-sm btn-ghost mt-3" style="width:100%;"><i class="fas fa-arrow-right"></i> View All</a>';
}

async function loadNotifications() {
  const { data: notifications } = await ticketManager.getNotifications(auth.currentUser.id);
  const list = $('#notif-list');
  if (list) {
    notifManager.notifications = notifications || [];
    notifManager.renderNotifications(list);
  }
}

function setupCharts() {
  const ctx = document.getElementById('ticketChart')?.getContext('2d');
  if (!ctx || typeof Chart === 'undefined') return;

  ticketManager.getMonthlyTickets().then(({ data: months }) => {
    if (!months) return;

    new Chart(ctx, {
      type: 'line',
      data: {
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        datasets: [
          {
            label: 'Tickets',
            data: months.map((m) => m.total),
            borderColor: '#4F46E5',
            backgroundColor: 'rgba(79, 70, 229, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#4F46E5',
          },
          {
            label: 'Resolved',
            data: months.map((m) => m.resolved),
            borderColor: '#22C55E',
            backgroundColor: 'rgba(34, 197, 94, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#22C55E',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
          x: { grid: { display: false } },
        },
      },
    });
  });
}

function setupRealtimeUpdates() {
  ticketManager.subscribeToTickets((payload) => {
    if (payload.eventType === 'UPDATE') {
      const newStatus = payload.new.status;
      const oldStatus = payload.old?.status;
      if (newStatus !== oldStatus) {
        loadStudentStats();
        loadRecentTickets();
      }
    }
  });
}

function setupVoiceInput() {
  const btn = $('#voice-input-btn');
  const input = $('#ticket-description');
  if (!btn || !input) return;

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    const { text, error } = await aiManager.speechToText();

    if (error) {
      showToast('Voice input: ' + error, 'error');
    } else if (text) {
      input.value += (input.value ? ' ' : '') + text;
      input.dispatchEvent(new Event('input'));
    }

    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-microphone"></i>';
  });
}

function setupKeyboardShortcuts() {
  const shortcuts = {
    'Ctrl+K': () => {
      const searchInput = document.querySelector('.main-header-search input');
      if (searchInput) searchInput.focus();
    },
    'Ctrl+N': () => {
      window.location.href = '/raise-ticket.html';
    },
    'Escape': () => {
      const panel = $('#ai-chat-panel');
      if (panel?.classList.contains('active')) panel.classList.remove('active');
      const notifPanel = $('#notif-panel');
      if (notifPanel?.classList.contains('active')) notifPanel.classList.remove('active');
    },
  };

  import('./utils.js').then(({ setupKeyboardShortcuts: setup }) => setup(shortcuts));
}

window.notifManager = notifManager;

if (window.location.pathname.includes('student-dashboard')) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStudentDashboard);
  } else {
    initStudentDashboard();
  }
}
