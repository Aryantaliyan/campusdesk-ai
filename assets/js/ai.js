// ============================================
// CampusDesk AI - AI Integration Module
// ============================================

import { supabase } from './supabase.js';
import { auth } from './auth.js';
import { ticketManager } from './tickets.js';
import { capitalize, showToast } from './utils.js';

const AI_ENABLED = true;
const AI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
let AI_API_KEY = localStorage.getItem('campusdesk_ai_key') || '';

class AIManager {
  constructor() {
    this.chatHistory = this._loadChatHistory();
    this.faqCache = new Map();
  }

  setApiKey(key) {
    AI_API_KEY = key;
    localStorage.setItem('campusdesk_ai_key', key);
  }

  hasApiKey() {
    return AI_ENABLED && AI_API_KEY.length > 0;
  }

  async _callAI(messages, options = {}) {
    if (!this.hasApiKey()) {
      return this._fallbackResponse(messages);
    }

    try {
      const res = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${AI_API_KEY}`,
        },
        body: JSON.stringify({
          model: options.model || 'gpt-4o-mini',
          messages,
          max_tokens: options.maxTokens || 300,
          temperature: options.temperature || 0.7,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `API error: ${res.status}`);
      }
      const data = await res.json();
      return data.choices?.[0]?.message?.content || '';
    } catch (err) {
      console.warn('AI API call failed, using fallback:', err.message);
      return this._fallbackResponse(messages);
    }
  }

  _fallbackResponse(messages) {
    const lastMsg = messages[messages.length - 1]?.content?.toLowerCase() || '';

    const responses = {
      'library timings': 'The library is open from 8:00 AM to 8:00 PM on weekdays, and 9:00 AM to 5:00 PM on Saturdays. It remains closed on Sundays and public holidays.',
      'erp issues': 'For ERP issues, please contact the IT department or raise a ticket with category "IT Support". Common issues include login problems, password reset, and module access.',
      'exam process': 'The examination process includes: 1) Online registration, 2) Hall ticket generation, 3) Exam schedule announcement, 4) Result declaration. For specific queries, please visit the examination portal.',
      'hostel rules': 'Hostel rules include: 1) No visitors after 9 PM, 2) Silent hours from 10 PM to 6 AM, 3) No electrical appliances without permission, 4) Weekly room inspection on Fridays.',
      'attendance': 'Minimum 75% attendance is required to appear for semester examinations. You can check your attendance on the student portal under the Attendance section.',
      'scholarship': 'Scholarship applications are typically accepted in August-September. Eligibility criteria include: minimum 80% in previous semester, family income below threshold. Check the scholarship portal for updates.',
      'hostel fee': 'Hostel fee for the current academic year is ₹60,000 for twin sharing and ₹1,00,000 for single occupancy. Fees can be paid in two installments.',
      'transport': 'College transport operates 6 bus routes covering major areas. Monthly pass: ₹1,500. Semester pass: ₹5,000. Routes and timings are available on the transport portal.',
      'placement': 'The placement cell conducts training sessions from the 6th semester onwards. Average package: ₹8 LPA. Top recruiters include TCS, Infosys, Wipro, Accenture.',
    };

    for (const [key, response] of Object.entries(responses)) {
      if (lastMsg.includes(key)) {
        return response;
      }
    }

    if (lastMsg.includes('hello') || lastMsg.includes('hi')) {
      return 'Hello! I\'m CampusDesk AI Assistant. I can help you with queries about library timings, ERP issues, exam processes, hostel rules, attendance, scholarships, and more. If I can\'t answer your question, I can help you create a ticket.';
    }

    if (lastMsg.includes('thank')) {
      return 'You\'re welcome! Is there anything else I can help you with?';
    }

    if (lastMsg.includes('ticket') || lastMsg.includes('complaint') || lastMsg.includes('issue')) {
      return "I understand you're facing an issue. Since this requires action from the concerned department, I'd recommend creating a ticket. Would you like me to help you draft one?";
    }

    return "I'm not sure about that. You might want to check with your department office or create a ticket for official assistance. Would you like me to help you draft a ticket?";
  }

  async chat(message) {
    this.chatHistory.push({ role: 'user', content: message });

    const messages = [
      {
        role: 'system',
        content: 'You are a helpful campus assistant for CampusDesk AI, a college ticketing system. Answer questions about campus services, help students create tickets, and provide guidance. Be friendly, concise, and helpful. If you cannot answer, offer to help create a ticket.',
      },
      ...this.chatHistory.slice(-10),
    ];

    const response = await this._callAI(messages);
    this.chatHistory.push({ role: 'assistant', content: response });
    this._saveChatHistory();
    return response;
  }

  async improveTicketDescription(description) {
    const messages = [
      {
        role: 'system',
        content: 'You are a ticket writing assistant for a college ticketing system. Rewrite the following student complaint or issue description into a clear, professional, and detailed ticket description. Maintain the key information but make it well-structured and formal. Return ONLY the rewritten description, no extra text.',
      },
      { role: 'user', content: description },
    ];

    const improved = await this._callAI(messages, {
      maxTokens: 400,
      temperature: 0.5,
    });

    await ticketManager.logAIAction(
      null,
      'improve_description',
      description,
      improved
    );

    return improved || description;
  }

  async categorizeTicket(title, description) {
    const messages = [
      {
        role: 'system',
        content: `Analyze this support ticket and respond with a JSON object containing:
1. "category": one of [academic, examination, hostel, transport, library, it_support, scholarship, accounts, placement, classroom_maintenance, general_complaint]
2. "priority": one of [low, medium, high, critical]
3. "tags": array of 2-4 relevant tags
4. "suggested_department": the department best suited to handle this

Return ONLY valid JSON, no other text.`,
      },
      {
        role: 'user',
        content: `Title: ${title}\nDescription: ${description}`,
      },
    ];

    try {
      const result = await this._callAI(messages, {
        maxTokens: 300,
        temperature: 0.3,
      });

      const parsed = JSON.parse(result);
      await ticketManager.logAIAction(
        null,
        'categorize',
        { title, description },
        parsed
      );
      return parsed;
    } catch {
      return {
        category: 'general_complaint',
        priority: 'medium',
        tags: ['general'],
        suggested_department: 'Administration',
      };
    }
  }

  async detectSentiment(text) {
    const messages = [
      {
        role: 'system',
        content: 'Analyze the sentiment of this message. Respond with a JSON object containing: "sentiment" (one of: angry, urgent, happy, neutral, frustrated), "score" (0-1), "is_urgent" (boolean), and "summary" (short 1-line explanation). Return ONLY valid JSON.',
      },
      { role: 'user', content: text },
    ];

    try {
      const result = await this._callAI(messages, {
        maxTokens: 150,
        temperature: 0.3,
      });

      const parsed = JSON.parse(result);
      await ticketManager.logAIAction(null, 'sentiment', text, parsed);
      return parsed;
    } catch {
      return { sentiment: 'neutral', score: 0.5, is_urgent: false, summary: '' };
    }
  }

  async suggestReply(ticket, context) {
    const messages = [
      {
        role: 'system',
        content: 'You are a faculty member responding to a student support ticket. Based on the ticket details and conversation history, draft a professional, helpful reply. Keep it concise (2-3 sentences). Make it editable, so end it with a question or next step.',
      },
      {
        role: 'user',
        content: `Ticket: ${ticket.title}\nDescription: ${ticket.description}\nCategory: ${ticket.category}\nPriority: ${ticket.priority}\n\nRecent messages: ${context || 'No previous messages'}\n\nDraft a reply:`,
      },
    ];

    const reply = await this._callAI(messages, {
      maxTokens: 200,
      temperature: 0.6,
    });

    await ticketManager.logAIAction(ticket.id, 'suggest_reply', { ticket, context }, reply);
    return reply;
  }

  async generateSummary(ticket, messages) {
    const msgText = messages
      .map((m) => `${m.sender?.name || 'Unknown'}: ${m.message}`)
      .join('\n');

    const prompt = [
      {
        role: 'system',
        content: 'Summarize this support ticket conversation in 2-3 bullet points. Focus on: the issue, what has been done, and what needs to happen next. Be concise.',
      },
      {
        role: 'user',
        content: `Ticket: ${ticket.title}\nDescription: ${ticket.description}\nConversation:\n${msgText}`,
      },
    ];

    const summary = await this._callAI(prompt, {
      maxTokens: 200,
      temperature: 0.4,
    });

    await ticketManager.logAIAction(ticket.id, 'summary', { ticket, messages }, summary);
    return summary;
  }

  async analyzeTrends(tickets) {
    const data = tickets.slice(-100);
    const prompt = [
      {
        role: 'system',
        content: 'Analyze these support tickets and respond with JSON: { "most_common_issues": [{"category": string, "count": number}], "peak_time": string, "trend": "increasing|decreasing|stable", "avg_resolution_hours": number, "recommendation": string }. Return ONLY valid JSON.',
      },
      {
        role: 'user',
        content: JSON.stringify(data.map((t) => ({
          category: t.category,
          priority: t.priority,
          created: t.created_at,
          resolved: t.status === 'resolved' ? t.updated_at : null,
        }))),
      },
    ];

    try {
      const result = await this._callAI(prompt, { maxTokens: 400, temperature: 0.3 });
      return JSON.parse(result);
    } catch {
      return null;
    }
  }

  async speechToText(audioBlob) {
    return new Promise((resolve) => {
      const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();

      if (!recognition) {
        resolve({ text: '', error: 'Speech recognition not supported' });
        return;
      }

      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const text = event.results[0][0].transcript;
        resolve({ text, error: null });
      };

      recognition.onerror = (event) => {
        resolve({ text: '', error: event.error });
      };

      recognition.start();
    });
  }

  clearChatHistory() {
    this.chatHistory = [];
    this._saveChatHistory();
  }

  _loadChatHistory() {
    try {
      const saved = localStorage.getItem('campusdesk_ai_chat');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  _saveChatHistory() {
    try {
      localStorage.setItem('campusdesk_ai_chat', JSON.stringify(this.chatHistory.slice(-50)));
    } catch {
      /* ignore */
    }
  }
}

const aiManager = new AIManager();
export { aiManager, AI_ENABLED };
export default aiManager;
