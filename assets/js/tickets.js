// ============================================
// CampusDesk AI - Tickets Module
// ============================================

import { supabase } from './supabase.js';
import { auth } from './auth.js';
import { capitalize, truncate, formatRelativeTime } from './utils.js';

const CATEGORIES = [
  'academic', 'examination', 'hostel', 'transport', 'library',
  'it_support', 'scholarship', 'accounts', 'placement',
  'classroom_maintenance', 'general_complaint',
];

const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['open', 'assigned', 'in_progress', 'waiting_for_student', 'resolved', 'closed'];

class TicketManager {
  constructor() {
    this.cache = new Map();
    this.realtimeSubscriptions = new Map();
  }

  async getTickets(filters = {}) {
    try {
      let query = supabase
        .from('tickets')
        .select(`
          *,
          student:student_id (id, name, photo, department, roll_number),
          faculty:faculty_id (id, name, photo, designation)
        `)
        .order('created_at', { ascending: false });

      if (filters.student_id) {
        query = query.eq('student_id', filters.student_id);
      }
      if (filters.faculty_id) {
        query = query.eq('faculty_id', filters.faculty_id);
      }
      if (filters.status) {
        query = query.eq('status', filters.status);
      }
      if (filters.priority) {
        query = query.eq('priority', filters.priority);
      }
      if (filters.category) {
        query = query.eq('category', filters.category);
      }
      if (filters.search) {
        query = query.or(
          `title.ilike.%${filters.search}%,description.ilike.%${filters.search}%,ticket_number.ilike.%${filters.search}%`
        );
      }
      if (filters.limit) {
        query = query.limit(filters.limit);
      }

      const { data, error } = await query;
      if (error) throw error;

      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async getTicketById(id) {
    try {
      const { data, error } = await supabase
        .from('tickets')
        .select(`
          *,
          student:student_id (id, name, photo, department, roll_number, email, phone),
          faculty:faculty_id (id, name, photo, designation, department, email, office_hours)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getTicketByNumber(number) {
    try {
      const { data, error } = await supabase
        .from('tickets')
        .select(`
          *,
          student:student_id (id, name, photo, department, roll_number, email, phone),
          faculty:faculty_id (id, name, photo, designation, department, email, office_hours)
        `)
        .eq('ticket_number', number)
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async createTicket(ticketData) {
    try {
      const { data, error } = await supabase
        .from('tickets')
        .insert([ticketData])
        .select()
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async updateTicket(id, updates) {
    try {
      const { data, error } = await supabase
        .from('tickets')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async assignTicket(ticketId, facultyId) {
    return this.updateTicket(ticketId, {
      faculty_id: facultyId,
      status: 'assigned',
    });
  }

  async changeStatus(ticketId, status) {
    return this.updateTicket(ticketId, { status });
  }

  async getTicketStats(studentId = null) {
    try {
      let query = supabase.from('tickets').select('*');

      if (studentId) {
        query = query.eq('student_id', studentId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const stats = {
        total: data.length,
        open: data.filter((t) => t.status === 'open').length,
        assigned: data.filter((t) => t.status === 'assigned').length,
        inProgress: data.filter((t) => t.status === 'in_progress').length,
        waiting: data.filter((t) => t.status === 'waiting_for_student').length,
        resolved: data.filter((t) => t.status === 'resolved').length,
        closed: data.filter((t) => t.status === 'closed').length,
        critical: data.filter((t) => t.priority === 'critical').length,
        high: data.filter((t) => t.priority === 'high').length,
        medium: data.filter((t) => t.priority === 'medium').length,
        low: data.filter((t) => t.priority === 'low').length,
      };

      return { data: stats, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getFacultyStats(facultyId) {
    try {
      const { data: tickets, error } = await supabase
        .from('tickets')
        .select('*')
        .eq('faculty_id', facultyId);

      if (error) throw error;

      const resolved = tickets.filter((t) => t.status === 'resolved');
      const avgTime = resolved.length
        ? resolved.reduce((sum, t) => {
            const created = new Date(t.created_at);
            const resolvedDate = new Date(t.updated_at);
            return sum + (resolvedDate - created);
          }, 0) / resolved.length / (1000 * 60 * 60)
        : 0;

      const stats = {
        total: tickets.length,
        pending: tickets.filter(
          (t) => !['resolved', 'closed'].includes(t.status)
        ).length,
        resolved: resolved.length,
        avgResponseTime: Math.round(avgTime * 10) / 10,
      };

      return { data: stats, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getMonthlyTickets(year = new Date().getFullYear()) {
    try {
      const { data, error } = await supabase
        .from('tickets')
        .select('created_at, status')
        .gte(
          'created_at',
          `${year}-01-01T00:00:00Z`
        )
        .lte(
          'created_at',
          `${year}-12-31T23:59:59Z`
        );

      if (error) throw error;

      const months = Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        total: 0,
        resolved: 0,
      }));

      data.forEach((t) => {
        const m = new Date(t.created_at).getMonth();
        months[m].total++;
        if (t.status === 'resolved' || t.status === 'closed') {
          months[m].resolved++;
        }
      });

      return { data: months, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getPriorityDistribution() {
    try {
      const { data, error } = await supabase.from('tickets').select('priority');
      if (error) throw error;

      const dist = { low: 0, medium: 0, high: 0, critical: 0 };
      data.forEach((t) => {
        if (dist[t.priority] !== undefined) dist[t.priority]++;
      });

      return { data: dist, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getCategoryDistribution() {
    try {
      const { data, error } = await supabase.from('tickets').select('category');
      if (error) throw error;

      const dist = {};
      data.forEach((t) => {
        dist[t.category] = (dist[t.category] || 0) + 1;
      });

      return { data: dist, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async hasDuplicate(title, description) {
    try {
      const words = [...new Set((title + ' ' + description).toLowerCase().split(/\s+/))];
      const searchTerms = words.filter((w) => w.length > 3).slice(0, 10).join(' ');

      const { data, error } = await supabase
        .from('tickets')
        .select('id, ticket_number, title, student_id, student:student_id(name)')
        .textSearch('title', searchTerms, { config: 'english' })
        .limit(5);

      if (error) throw error;

      if (data && data.length >= 2) {
        return { isDuplicate: true, tickets: data.slice(0, 5), count: data.length };
      }

      return { isDuplicate: false, tickets: [], count: 0 };
    } catch {
      return { isDuplicate: false, tickets: [], count: 0 };
    }
  }

  async submitRating(ticketId, rating, feedback = '') {
    try {
      const { data, error } = await supabase.from('ratings').insert([
        {
          ticket_id: ticketId,
          student_id: auth.currentUser.id,
          rating,
          feedback,
        },
      ]).select().single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getRating(ticketId) {
    try {
      const { data, error } = await supabase
        .from('ratings')
        .select('*')
        .eq('ticket_id', ticketId)
        .maybeSingle();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async getAverageSatisfaction(facultyId = null) {
    try {
      if (!facultyId) {
        const { data, error } = await supabase
          .from('ratings')
          .select('rating')
          .limit(1000);
        if (error) throw error;
        const avg = data.length ? data.reduce((s, r) => s + r.rating, 0) / data.length : 0;
        return { data: { average: Math.round(avg * 10) / 10, count: data.length }, error: null };
      }
      // Get ticket IDs assigned to this faculty, then find their ratings
      const { data: tickets, error: tErr } = await supabase
        .from('tickets')
        .select('id')
        .eq('faculty_id', facultyId);
      if (tErr) throw tErr;
      if (!tickets || !tickets.length) {
        return { data: { average: 0, count: 0 }, error: null };
      }
      const ticketIds = tickets.map(t => t.id);
      const { data, error } = await supabase
        .from('ratings')
        .select('rating')
        .in('ticket_id', ticketIds);
      if (error) throw error;
      const avg = data.length ? data.reduce((s, r) => s + r.rating, 0) / data.length : 0;
      return { data: { average: Math.round(avg * 10) / 10, count: data.length }, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  subscribeToTickets(callback, filters = {}) {
    let channel = supabase
      .channel('tickets-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        (payload) => {
          callback(payload);
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }

  subscribeToTicketMessages(ticketId, callback) {
    const channel = supabase
      .channel(`ticket-${ticketId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `ticket_id=eq.${ticketId}`,
        },
        (payload) => {
          callback(payload.new);
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }

  async getMessages(ticketId) {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*, sender:sender_id(id, name, photo, role)')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async sendMessage(ticketId, message, attachment = null, attachmentType = null) {
    try {
      const msgData = {
        ticket_id: ticketId,
        sender_id: auth.currentUser.id,
        message,
        attachment,
        attachment_type: attachmentType,
      };

      const { data, error } = await supabase
        .from('messages')
        .insert([msgData])
        .select()
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async uploadFile(bucket, file, path = null) {
    try {
      const filePath = path || `${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from(bucket)
        .getPublicUrl(filePath);

      return { url: publicUrl, path: filePath, error: null };
    } catch (err) {
      return { url: null, path: null, error: err.message };
    }
  }

  async getAnnouncements(pinned = false) {
    try {
      let query = supabase
        .from('announcements')
        .select('*, faculty:faculty_id(id, name, photo, designation)')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });

      if (pinned) {
        query = query.eq('is_pinned', true);
      }

      const { data, error } = await query;
      if (error) throw error;

      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async createAnnouncement(title, description, isPinned = false) {
    try {
      const { data, error } = await supabase
        .from('announcements')
        .insert([
          {
            faculty_id: auth.currentUser.id,
            title,
            description,
            is_pinned: isPinned,
          },
        ])
        .select()
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async updateAnnouncement(id, updates) {
    try {
      const { data, error } = await supabase
        .from('announcements')
        .update(updates)
        .eq('id', id)
        .select('*, faculty:faculty_id(id, name, photo, designation)')
        .single();
      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async deleteAnnouncement(id) {
    try {
      const { error } = await supabase
        .from('announcements')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  subscribeToAnnouncements(callback) {
    return supabase
      .channel('announcements-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, callback)
      .subscribe();
  }

  async getNotifications(userId) {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .eq('is_read', false)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async markNotificationRead(notificationId) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notificationId);

      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async markAllNotificationsRead(userId) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);

      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async getUnreadCount(userId) {
    try {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false);

      if (error) throw error;
      return { count: count || 0, error: null };
    } catch (err) {
      return { count: 0, error: err.message };
    }
  }

  subscribeToNotifications(userId, callback) {
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          callback(payload.new);
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }

  async getFacultyList() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, photo, designation, department')
        .eq('role', 'faculty')
        .order('name');
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async requestTransfer(ticketId, toFacultyId) {
    try {
      const { data, error } = await supabase
        .from('transfer_requests')
        .insert({
          ticket_id: ticketId,
          from_faculty_id: auth.currentUser.id,
          to_faculty_id: toFacultyId,
          status: 'pending',
        })
        .select('*, from_faculty:from_faculty_id(id, name), to_faculty:to_faculty_id(id, name)')
        .single();
      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async acceptTransfer(requestId) {
    try {
      const { data: req, error: reqError } = await supabase
        .from('transfer_requests')
        .update({ status: 'accepted' })
        .eq('id', requestId)
        .eq('status', 'pending')
        .select('ticket_id, to_faculty_id')
        .single();
      if (reqError) throw reqError;
      await this.updateTicket(req.ticket_id, { faculty_id: req.to_faculty_id });
      return { data: req, error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async rejectTransfer(requestId) {
    try {
      const { error } = await supabase
        .from('transfer_requests')
        .update({ status: 'rejected' })
        .eq('id', requestId)
        .eq('status', 'pending');
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async getPendingTransfers(facultyId) {
    try {
      const { data, error } = await supabase
        .from('transfer_requests')
        .select('*, ticket:ticket_id(id, title, ticket_number, status), from_faculty:from_faculty_id(id, name)')
        .eq('to_faculty_id', facultyId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async getTransferForTicket(ticketId) {
    try {
      const { data, error } = await supabase
        .from('transfer_requests')
        .select('*, from_faculty:from_faculty_id(id, name), to_faculty:to_faculty_id(id, name)')
        .eq('ticket_id', ticketId)
        .eq('status', 'pending')
        .maybeSingle();
      if (error) throw error;
      return { data: data || null, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async logAIAction(ticketId, action, input, output) {
    try {
      await supabase.from('ai_logs').insert([
        {
          ticket_id: ticketId,
          user_id: auth.currentUser?.id,
          action,
          input,
          output,
        },
      ]);
    } catch {
      /* silent fail for AI logs */
    }
  }

  async exportTickets(filters = {}) {
    const { data, error } = await this.getTickets(filters);
    if (error) return null;

    const headers = [
      'Ticket #', 'Title', 'Category', 'Priority', 'Status',
      'Student', 'Faculty', 'Created', 'Updated'
    ];

    const rows = data.map((t) => [
      t.ticket_number,
      `"${t.title.replace(/"/g, '""')}"`,
      capitalize(t.category),
      capitalize(t.priority),
      capitalize(t.status),
      `"${t.student?.name || ''}"`,
      `"${t.faculty?.name || ''}"`,
      t.created_at,
      t.updated_at,
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tickets-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

const ticketManager = new TicketManager();
export { ticketManager, CATEGORIES, PRIORITIES, STATUSES };
export default ticketManager;
