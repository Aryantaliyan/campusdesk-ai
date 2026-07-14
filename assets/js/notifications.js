// ============================================
// CampusDesk AI - Notifications Module
// ============================================

import { ticketManager } from './tickets.js';
import { auth } from './auth.js';
import { formatRelativeTime, sanitizeHTML, showToast } from './utils.js';

class NotificationManager {
  constructor() {
    this.unsubscribe = null;
    this.unreadCount = 0;
    this.listeners = new Map();
    this.notifications = [];
  }

  async init() {
    await auth.init();
    if (!auth.currentUser) return;

    await this.loadNotifications();
    this.subscribe();
  }

  async loadNotifications() {
    const { data } = await ticketManager.getNotifications(auth.currentUser.id);
    this.notifications = data || [];
    this.unreadCount = this.notifications.filter((n) => !n.is_read).length;
    this._emit('loaded', this.notifications);
  }

  subscribe() {
    if (this.unsubscribe) this.unsubscribe();

    this.unsubscribe = ticketManager.subscribeToNotifications(
      auth.currentUser.id,
      (notification) => {
        this.notifications.unshift(notification);
        if (!notification.is_read) {
          this.unreadCount++;
          this._emit('new', notification);

          showToast(notification.title, 'info');

          this._emit('countChanged', this.unreadCount);
        }
        this._emit('loaded', this.notifications);
      }
    );
  }

  async markAsRead(notificationId) {
    await ticketManager.markNotificationRead(notificationId);
    const notif = this.notifications.find((n) => n.id === notificationId);
    if (notif && !notif.is_read) {
      notif.is_read = true;
      this.unreadCount = Math.max(0, this.unreadCount - 1);
      this._emit('countChanged', this.unreadCount);
      this._emit('loaded', this.notifications);
    }
  }

  async markAllAsRead() {
    await ticketManager.markAllNotificationsRead(auth.currentUser.id);
    this.notifications.forEach((n) => (n.is_read = true));
    this.unreadCount = 0;
    this._emit('countChanged', 0);
    this._emit('loaded', this.notifications);
  }

  getUnreadCount() {
    return this.unreadCount;
  }

  getNotifications() {
    return this.notifications;
  }

  renderNotifications(container, options = {}) {
    if (!this.notifications.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 32px 16px;">
          <div class="empty-state-icon"><i class="fas fa-bell"></i></div>
          <div class="empty-state-title">No notifications</div>
          <div class="empty-state-text">You're all caught up!</div>
        </div>
      `;
      return;
    }

    let html = '';
    this.notifications.slice(0, options.limit || 20).forEach((n) => {
      const icons = {
        message: 'fa-comment',
        ticket: 'fa-ticket-alt',
        announcement: 'fa-bullhorn',
        status: 'fa-exchange-alt',
        transfer: 'fa-exchange-alt',
        problem: 'fa-lightbulb',
        general: 'fa-bell',
      };

      html += `
        <div class="notification-item ${n.is_read ? '' : 'notification-unread'}" 
             data-id="${n.id}"
             role="button"
             tabindex="0"
             onclick="notifManager.handleClick(${n.id}, ${n.related_id || 'null'}, '${n.type}')">
          <div class="notification-icon">
            <i class="fas ${icons[n.type] || icons.general}"></i>
          </div>
          <div class="notification-content">
            <div class="notification-title">${sanitizeHTML(n.title)}</div>
            <div class="notification-body">${sanitizeHTML(n.body)}</div>
            <div class="notification-time">${formatRelativeTime(n.created_at)}</div>
          </div>
          ${!n.is_read ? '<div class="notification-dot"></div>' : ''}
        </div>
      `;
    });

    container.innerHTML = html;
  }

  handleClick(notificationId, relatedId, type) {
    this.markAsRead(notificationId);
    if (type === 'problem') {
      window.location.href = `/common-problems.html`;
    } else if (relatedId) {
      window.location.href = `/ticket.html?id=${relatedId}`;
    }
  }

  updateBadge(element) {
    if (!element) return;
    if (this.unreadCount > 0) {
      element.textContent = this.unreadCount > 99 ? '99+' : this.unreadCount;
      element.style.display = 'flex';
    } else {
      element.style.display = 'none';
    }
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.listeners.get(event)?.delete(callback);
  }

  _emit(event, data) {
    this.listeners.get(event)?.forEach((cb) => cb(data));
  }

  destroy() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }
}

const notifManager = new NotificationManager();
export { notifManager };
export default notifManager;
