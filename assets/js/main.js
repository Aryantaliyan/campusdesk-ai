// ============================================
// CampusDesk AI - Main Entry Point
// ============================================

import { auth } from './auth.js';
import { notifManager } from './notifications.js';
import * as utils from './utils.js';

const { $, $$, showToast, sanitizeHTML } = utils;

// Dark mode - persisted across pages
export function initDarkMode() {
  const toggle = $('#dark-mode-toggle');
  const isDark = localStorage.getItem('campusdesk_dark') === 'true';

  if (isDark) {
    document.documentElement.classList.add('dark');
  }

  if (toggle) {
    toggle.innerHTML = isDark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';

    toggle.addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('campusdesk_dark', dark);
      toggle.innerHTML = dark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    });
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await auth.init();

  if (auth.currentUser && document.querySelector('#notif-btn')) {
    notifManager.init();
  }

  initDarkMode();
  setupLandingNav();
  setupScrollReveal();
  setupLogout();
  setupGlobalSearch();
  setupSidebar();
  setupHeader();
  setupNotifications();
});

function setupLandingNav() {
  const nav = document.querySelector('.landing-nav');
  if (!nav) return;

  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 20);
  });
}

function setupScrollReveal() {
  const elements = $$('.reveal, .slide-up, .slide-left, .slide-right');
  if (elements.length) {
    const { observeVisibility } = utils;
    observeVisibility(elements, { once: true });
  }
}

function setupLogout() {
  const logoutBtns = $$('.logout-btn, [data-action="logout"]');
  logoutBtns.forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      await auth.signOut();
      window.location.replace('/login.html');
    });
  });
}

function setupGlobalSearch() {
  const searchInputs = $$('.main-header-search input, .search-box input');
  searchInputs.forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        input.blur();
        input.value = '';
      }
    });
  });
}

function setupSidebar() {
  const profile = auth.profile || auth.getCachedProfile();
  const meta = auth.currentUser?.user_metadata || {};
  const role = profile?.role || meta.role || 'student';
  const isFaculty = role === 'faculty';
  const path = window.location.pathname;

  // Update sidebar footer user info consistently on every page
  const userName = document.getElementById('user-name');
  const userRole = document.getElementById('user-role');
  const userAvatar = document.getElementById('user-avatar');
  const userAvatarImg = document.getElementById('user-avatar-img');
  const name = profile?.name || meta.name || auth.currentUser?.email?.split('@')[0] || 'User';
  if (userName) userName.textContent = name;
  if (userRole) userRole.textContent = profile?.designation || (isFaculty ? 'Faculty' : 'Student');
  if (userAvatar) userAvatar.textContent = name[0];
  if (userAvatarImg && profile?.photo) {
    userAvatarImg.src = profile.photo;
    userAvatarImg.style.display = 'block';
    if (userAvatar) userAvatar.style.display = 'none';
  }

  const mainLinks = isFaculty
    ? [
        { href: '/faculty-dashboard.html', icon: 'fa-chart-pie', label: 'Dashboard' },
        { href: '/tickets.html', icon: 'fa-ticket-alt', label: 'Tickets' },
        { href: '/transfer-requests.html', icon: 'fa-exchange-alt', label: 'Transfer Requests' },
        { href: '/common-problems.html', icon: 'fa-lightbulb', label: 'Common Problems' },
        { href: '/announcements.html', icon: 'fa-bullhorn', label: 'Announcements' },
      ]
    : [
        { href: '/student-dashboard.html', icon: 'fa-chart-pie', label: 'Dashboard' },
        { href: '/raise-ticket.html', icon: 'fa-plus-circle', label: 'Raise Ticket' },
        { href: '/common-problems.html', icon: 'fa-lightbulb', label: 'Common Problems' },
        { href: '/announcements.html', icon: 'fa-bullhorn', label: 'Announcements' },
      ];

  const accountLinks = [
    { href: '/profile.html', icon: 'fa-user', label: 'Profile' },
    { href: '#', icon: 'fa-sign-out-alt', label: 'Sign Out', cls: 'logout-btn' },
  ];

  const nav = document.querySelector('.sidebar-nav');
  if (!nav) return;

  const isActive = (href) => {
    const p = href.split('#')[0];
    return path === p;
  };

  let activeSet = false;
  const linkHtml = (arr) => arr.map(l => {
    const active = !activeSet && isActive(l.href);
    if (active) activeSet = true;
    return `<a href="${l.href}" class="sidebar-link${active ? ' active' : ''}${l.cls ? ' ' + l.cls : ''}">
      <i class="fas ${l.icon}"></i> ${l.label}
    </a>`;
  }).join('');

  nav.innerHTML = `
    <div class="sidebar-section">
      <div class="sidebar-section-title">Main</div>
      ${linkHtml(mainLinks)}
    </div>
    <div class="sidebar-section">
      <div class="sidebar-section-title">Account</div>
      ${linkHtml(accountLinks)}
    </div>
  `;

  const logo = document.querySelector('.sidebar-logo');
  if (logo) {
    logo.href = isFaculty ? '/faculty-dashboard.html' : '/student-dashboard.html';
  }

  // Re-bind logout
  setupLogout();
}

function setupHeader() {
  const actions = document.querySelector('.main-header-actions');
  if (!actions) return;

  if (!document.getElementById('ai-chat-toggle')) {
    const btn = document.createElement('button');
    btn.className = 'main-header-btn';
    btn.id = 'ai-chat-toggle';
    btn.setAttribute('aria-label', 'AI Assistant');
    btn.innerHTML = '<i class="fas fa-robot"></i>';
    actions.appendChild(btn);
  }
}

function setupNotifications() {
  const btn = document.querySelector('#notif-btn');
  if (!btn) return;

  // Ensure badge has id
  let badge = document.querySelector('#notif-badge');
  if (!badge) {
    badge = btn.querySelector('.notification-dot');
    if (badge) badge.id = 'notif-badge';
  }

  // Create panel if missing
  let panel = document.querySelector('#notif-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'notif-panel';
    panel.className = 'dropdown-menu';
    panel.style.cssText = 'top:56px;right:80px;width:360px;max-height:480px;overflow-y:auto;';
    panel.innerHTML = `
      <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
        <strong>Notifications</strong>
        <button id="notif-mark-read" class="btn btn-xs btn-ghost" title="Mark all as read">
          <i class="fas fa-check-double"></i> Clear all
        </button>
      </div>
      <div id="notif-list"></div>
    `;
    const header = document.querySelector('.main-header');
    if (header && header.parentNode) {
      header.parentNode.insertBefore(panel, header.nextSibling);
    }
  }

  const list = document.querySelector('#notif-list');
  if (!list) return;

  // Mark-all-read button
  const markBtn = document.querySelector('#notif-mark-read');
  if (markBtn) {
    markBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      notifManager.notifications = [];
      notifManager.markAllAsRead();
    });
  }

  notifManager.on('countChanged', (count) => {
    if (badge) {
      badge.textContent = count || '';
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  });

  notifManager.on('loaded', () => {
    if (list) notifManager.renderNotifications(list);
    if (badge) {
      const c = notifManager.getUnreadCount();
      badge.textContent = c || '';
      badge.style.display = c > 0 ? 'flex' : 'none';
    }
  });

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.classList.toggle('active');
  });

  document.addEventListener('click', (e) => {
    if (!panel.contains(e.target) && !btn.contains(e.target)) {
      panel.classList.remove('active');
    }
  });

  // Escape to close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') panel.classList.remove('active');
  });
}

window.addEventListener('unhandledrejection', (event) => {
  console.warn('Unhandled rejection:', event.reason);
});

// Prevent back-button access to protected pages after sign-out (bfcache)
window.addEventListener('pageshow', async (event) => {
  if (event.persisted) {
    await auth.init();
    if (!auth.currentUser) {
      const path = window.location.pathname;
      const publicPages = ['/index.html', '/', '/login.html', '/register.html', '/forgot-password.html'];
      if (!publicPages.includes(path)) {
        window.location.replace('/login.html');
      }
    }
  }
});

console.log('%c CampusDesk AI %c v1.0 ',
  'background:#4F46E5;color:white;padding:4px 8px;border-radius:4px 0 0 4px;font-weight:bold;font-size:14px;',
  'background:#1E293B;color:white;padding:4px 8px;border-radius:0 4px 4px 0;font-size:14px;'
);
console.log('%c Built with ❤️ using HTML, CSS, JavaScript & Supabase', 'color:#64748B;font-size:12px;');

// Expose for inline onclick in notification items
window.notifManager = notifManager;
