// ============================================
// CampusDesk AI - Utilities Module
// ============================================

export function $(selector, context = document) {
  return context.querySelector(selector);
}

export function $$(selector, context = document) {
  return [...context.querySelectorAll(selector)];
}

export function debounce(fn, delay = 300) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

export function throttle(fn, limit = 300) {
  let inThrottle;
  return function (...args) {
    if (!inThrottle) {
      fn.apply(this, args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

export function formatDate(dateStr, options = {}) {
  const date = new Date(dateStr);
  const defaults = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...options,
  };
  return date.toLocaleDateString('en-US', defaults);
}

export function formatTime(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = now - date;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return formatDate(dateStr);
}

export function formatDateTime(dateStr) {
  return `${formatDate(dateStr)} ${formatTime(dateStr)}`;
}

export function truncate(str, len = 100) {
  if (!str || str.length <= len) return str || '';
  return str.substring(0, len) + '...';
}

export function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

export function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function randomId() {
  return Math.random().toString(36).substring(2, 10);
}

export function sanitizeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

export function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function classNames(...args) {
  return args
    .flat()
    .filter(Boolean)
    .join(' ');
}

export function isEmpty(obj) {
  if (obj === null || obj === undefined) return true;
  if (Array.isArray(obj)) return obj.length === 0;
  if (typeof obj === 'object') return Object.keys(obj).length === 0;
  return false;
}

export function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const groupKey = typeof key === 'function' ? key(item) : item[key];
    if (!acc[groupKey]) acc[groupKey] = [];
    acc[groupKey].push(item);
    return acc;
  }, {});
}

export function countBy(arr, key) {
  return arr.reduce((acc, item) => {
    const val = typeof key === 'function' ? key(item) : item[key];
    acc[val] = (acc[val] || 0) + 1;
    return acc;
  }, {});
}

export function average(arr, key) {
  if (!arr.length) return 0;
  const total = key
    ? arr.reduce((sum, item) => sum + (Number(item[key]) || 0), 0)
    : arr.reduce((sum, val) => sum + (Number(val) || 0), 0);
  return total / arr.length;
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return true;
  }
}

export function getPriorityColor(priority) {
  const colors = {
    low: 'badge-accent',
    medium: 'badge-warning',
    high: 'badge-danger',
    critical: 'badge-danger',
  };
  return colors[priority] || 'badge-secondary';
}

export function getStatusColor(status) {
  const colors = {
    open: 'badge-open',
    assigned: 'badge-assigned',
    in_progress: 'badge-in-progress',
    waiting_for_student: 'badge-waiting',
    resolved: 'badge-resolved',
    closed: 'badge-closed',
  };
  return colors[status] || 'badge-secondary';
}

export function getStatusLabel(status) {
  const labels = {
    open: 'Open',
    assigned: 'Assigned',
    in_progress: 'In Progress',
    waiting_for_student: 'Waiting for You',
    resolved: 'Resolved',
    closed: 'Closed',
  };
  return labels[status] || capitalize(status);
}

export function getPriorityLabel(priority) {
  return capitalize(priority);
}

export function getCategoryIcon(category) {
  const icons = {
    academic: 'fa-graduation-cap',
    examination: 'fa-file-alt',
    hostel: 'fa-building',
    transport: 'fa-bus',
    library: 'fa-book',
    it_support: 'fa-laptop',
    scholarship: 'fa-dollar-sign',
    accounts: 'fa-calculator',
    placement: 'fa-briefcase',
    classroom_maintenance: 'fa-tools',
    general_complaint: 'fa-comment',
  };
  return icons[category] || 'fa-ticket-alt';
}

export function showToast(message, type = 'info') {
  const container =
    document.getElementById('toast-container') || createToastContainer();

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">
      <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i>
    </span>
    <span class="toast-message">${sanitizeHTML(message)}</span>
    <button class="toast-close" onclick="this.parentElement.classList.add('removing')">&times;</button>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, 4000);

  toast.querySelector('.toast-close').addEventListener('click', () => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  });
}

function createToastContainer() {
  const container = document.createElement('div');
  container.id = 'toast-container';
  container.className = 'toast-container';
  document.body.appendChild(container);
  return container;
}

export function showLoading(container) {
  const existing = container.querySelector('.loading-overlay');
  if (existing) return existing;

  const overlay = document.createElement('div');
  overlay.className = 'loading-overlay';
  overlay.innerHTML = `
    <div class="spinner spinner-lg"></div>
  `;
  overlay.style.cssText = `
    position: absolute; inset: 0; display: flex; align-items: center;
    justify-content: center; background: rgba(255,255,255,0.6);
    border-radius: inherit; z-index: 10;
  `;
  container.style.position = 'relative';
  container.appendChild(overlay);
  return overlay;
}

export function hideLoading(container) {
  const overlay = container.querySelector('.loading-overlay');
  if (overlay) overlay.remove();
}

export function createSkeleton(lines = 3) {
  let html = '';
  for (let i = 0; i < lines; i++) {
    html += `<div class="skeleton skeleton-text" style="width: ${60 + Math.random() * 40}%"></div>`;
  }
  return html;
}

export function observeVisibility(elements, options = {}) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible', 'revealed');
        if (options.once !== false) observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, ...options });

  elements.forEach((el) => observer.observe(el));
  return observer;
}

export function animateCounter(el, target, duration = 1000) {
  const start = 0;
  const startTime = performance.now();

  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const current = Math.floor(start + (target - start) * easeOut);
    el.textContent = current.toLocaleString();

    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      el.textContent = target.toLocaleString();
    }
  }

  requestAnimationFrame(update);
}

export function setupKeyboardShortcuts(shortcuts) {
  document.addEventListener('keydown', (e) => {
    const key = [
      e.ctrlKey ? 'Ctrl' : '',
      e.shiftKey ? 'Shift' : '',
      e.altKey ? 'Alt' : '',
      e.key.toUpperCase(),
    ]
      .filter(Boolean)
      .join('+');

    const shortcut = shortcuts[key];
    if (shortcut) {
      e.preventDefault();
      shortcut(e);
    }
  });
}

export function parseMarkdown(text) {
  if (!text) return '';

  let html = sanitizeHTML(text);
  html = html.replace(/### (.+)/g, '<h3>$1</h3>');
  html = html.replace(/## (.+)/g, '<h2>$1</h2>');
  html = html.replace(/# (.+)/g, '<h1>$1</h1>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');
  html = html.replace(/^- (.+)/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
  html = html.replace(/\n\n/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');
  html = '<p>' + html + '</p>';

  return html;
}

window.utils = {
  $,
  $$,
  debounce,
  throttle,
  formatDate,
  formatTime,
  formatRelativeTime,
  formatDateTime,
  truncate,
  capitalize,
  sanitizeHTML,
  showToast,
  showLoading,
  hideLoading,
  createSkeleton,
  observeVisibility,
  animateCounter,
  parseMarkdown,
};
