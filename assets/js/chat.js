// ============================================
// CampusDesk AI - Chat Module
// ============================================

import { supabase } from './supabase.js';
import { auth } from './auth.js';
import { ticketManager } from './tickets.js';
import { formatRelativeTime, sanitizeHTML, showToast } from './utils.js';

class ChatManager {
  constructor() {
    this.unsubscribe = null;
    this.currentTicketId = null;
    this.typingTimeout = null;
    this.isTyping = false;
  }

  async loadChat(ticketId, container, options = {}) {
    this.currentTicketId = ticketId;
    const { data: messages, error } = await ticketManager.getMessages(ticketId);

    if (error) {
      container.innerHTML = `<div class="empty-state"><p>Failed to load messages</p></div>`;
      return;
    }

    this.renderMessages(messages, container, options);
    this.subscribeToNewMessages(ticketId, container, options);
    this.scrollToBottom(container);
  }

  renderMessages(messages, container, options = {}) {
    if (!messages.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">
            <i class="fas fa-comment-dots"></i>
          </div>
          <div class="empty-state-title">No messages yet</div>
          <div class="empty-state-text">Start the conversation by sending a message below.</div>
        </div>
      `;
      return;
    }

    let html = '';
    messages.forEach((msg, index) => {
      const isOwn = msg.sender_id === auth.currentUser?.id;
      const showAvatar =
        index === 0 || messages[index - 1]?.sender_id !== msg.sender_id;

      html += `
        <div class="chat-message ${isOwn ? 'chat-message-own' : 'chat-message-other'}" data-message-id="${msg.id}">
          ${!isOwn && showAvatar ? `
            <div class="chat-avatar">
              ${msg.sender?.photo
                ? `<img src="${msg.sender.photo}" alt="${sanitizeHTML(msg.sender?.name || '')}" class="avatar avatar-sm">`
                : `<div class="avatar avatar-sm">${(msg.sender?.name || '?')[0]}</div>`
              }
            </div>
          ` : ''}
          <div class="chat-bubble ${showAvatar ? '' : 'chat-bubble-continuous'}">
            ${showAvatar && !isOwn ? `<div class="chat-sender-name">${sanitizeHTML(msg.sender?.name || 'Unknown')}</div>` : ''}
            ${msg.message ? `<div class="chat-text">${this._renderMessageContent(msg.message)}</div>` : ''}
            ${msg.attachment ? `
              <div class="chat-attachment">
                ${msg.attachment_type?.startsWith('image/')
                  ? `<img src="${msg.attachment}" alt="Attachment" class="chat-image" onclick="window.open('${msg.attachment}', '_blank')">`
                  : `<a href="${msg.attachment}" target="_blank" class="chat-file-link"><i class="fas fa-paperclip"></i> View Attachment</a>`
                }
              </div>
            ` : ''}
            <div class="chat-time">${formatRelativeTime(msg.created_at)}</div>
          </div>
        </div>
      `;
    });

    container.innerHTML = html;

    if (options.onRender) {
      options.onRender();
    }
  }

  subscribeToNewMessages(ticketId, container, options = {}) {
    if (this.unsubscribe) {
      this.unsubscribe();
    }

    this.unsubscribe = ticketManager.subscribeToTicketMessages(ticketId, (newMsg) => {
      this._appendNewMessage(newMsg, container, options);
    });
  }

  async _appendNewMessage(msg, container, options = {}) {
    const { data: fullMsg } = await supabase
      .from('messages')
      .select('*, sender:sender_id(id, name, photo, role)')
      .eq('id', msg.id)
      .single();

    if (!fullMsg) return;

    const isOwn = fullMsg.sender_id === auth.currentUser?.id;

    const emptyState = container.querySelector('.empty-state');
    if (emptyState) {
      container.innerHTML = '';
    }

    const msgHtml = `
      <div class="chat-message ${isOwn ? 'chat-message-own' : 'chat-message-other'}">
        ${!isOwn ? `
          <div class="chat-avatar">
            ${fullMsg.sender?.photo
              ? `<img src="${fullMsg.sender.photo}" alt="${sanitizeHTML(fullMsg.sender?.name || '')}" class="avatar avatar-sm">`
              : `<div class="avatar avatar-sm">${(fullMsg.sender?.name || '?')[0]}</div>`
            }
          </div>
        ` : ''}
        <div class="chat-bubble">
          ${!isOwn ? `<div class="chat-sender-name">${sanitizeHTML(fullMsg.sender?.name || 'Unknown')}</div>` : ''}
          ${fullMsg.message ? `<div class="chat-text">${this._renderMessageContent(fullMsg.message)}</div>` : ''}
          <div class="chat-time">${formatRelativeTime(fullMsg.created_at)}</div>
        </div>
      </div>
    `;

    container.insertAdjacentHTML('beforeend', msgHtml);
    this.scrollToBottom(container);
  }

  async sendMessage(ticketId, message, file = null) {
    let attachment = null;
    let attachmentType = null;

    if (file) {
      const bucket = file.type.startsWith('image/') ? 'ticket-images' : 'ticket-files';
      const { url, error } = await ticketManager.uploadFile(bucket, file);

      if (error) {
        showToast('Failed to upload file: ' + error, 'error');
        return { error };
      }

      attachment = url;
      attachmentType = file.type;
    }

    return ticketManager.sendMessage(ticketId, message, attachment, attachmentType);
  }

  setTyping(ticketId, userId, isTyping) {
    const channel = supabase.channel(`typing-${ticketId}`);
    channel.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId, isTyping, ticketId },
    });
  }

  subscribeToTyping(ticketId, callback) {
    return supabase
      .channel(`typing-${ticketId}`)
      .on('broadcast', { event: 'typing' }, (payload) => {
        if (payload.payload.userId !== auth.currentUser?.id) {
          callback(payload.payload);
        }
      })
      .subscribe();
  }

  scrollToBottom(container) {
    requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
    });
  }

  destroy() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.currentTicketId = null;
  }

  _renderMessageContent(text) {
    if (!text) return '';
    let html = sanitizeHTML(text);
    html = html.replace(/\n/g, '<br>');
    html = html.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    return html;
  }
}

const chatManager = new ChatManager();
export { chatManager };
export default chatManager;
