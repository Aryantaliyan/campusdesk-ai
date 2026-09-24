# CampusDesk AI

An intelligent, AI-powered college ticketing system built with HTML, CSS, JavaScript, and Supabase. Students can raise tickets, track issues, and get AI-powered assistance while faculty manages, resolves, and analyzes campus complaints.

## Features

### For Students
- Raise tickets with AI-assisted description writing
- Real-time chat with faculty (images, files supported)
- Voice-to-text ticket creation
- AI chatbot for campus queries
- Duplicate ticket detection
- Track ticket status in real-time
- View campus announcements
- Rate resolution quality
- Dark mode support

### For Faculty
- Dashboard with analytics and charts
- AI-powered reply suggestions
- Ticket status management (assign, resolve, close)
- Department activity tracking
- Post announcements
- AI sentiment detection on tickets
- Export ticket data
- Real-time notifications

### AI Features
- AI Chatbot (campus Q&A)
- AI Ticket Writer (improves descriptions)
- Auto-categorization & priority detection
- Duplicate ticket detection
- Reply suggestions for faculty
- Conversation summaries
- Sentiment analysis
- Voice ticket creation
- Analytics & trend insights

## Tech Stack

| Frontend | Backend |
|----------|---------|
| HTML5 | Supabase (Auth) |
| CSS3 | PostgreSQL |
| Vanilla JS (ES6 Modules) | Row Level Security |
| Chart.js | Realtime Subscriptions |
| Font Awesome | Storage Buckets |
| Google Fonts (Inter, Poppins) | Edge Functions |

## Project Structure

```
campusdesk-ai/
├── index.html              # Landing page
├── login.html              # Sign in
├── register.html           # Sign up
├── forgot-password.html    # Password reset
├── student-dashboard.html  # Student dashboard
├── faculty-dashboard.html  # Faculty dashboard
├── raise-ticket.html       # Create ticket
├── ticket.html             # Ticket details + chat
├── profile.html            # User profile
├── announcements.html      # Campus announcements
├── assets/
│   ├── css/
│   │   ├── variables.css   # Theme variables
│   │   ├── components.css  # UI components
│   │   ├── style.css       # Main styles
│   │   ├── dashboard.css   # Dashboard styles
│   │   └── animations.css  # Animations
│   ├── js/
│   │   ├── supabase.js     # Supabase client
│   │   ├── auth.js         # Auth manager
│   │   ├── main.js         # Entry point
│   │   ├── utils.js        # Utilities
│   │   ├── tickets.js      # Ticket CRUD
│   │   ├── chat.js         # Realtime chat
│   │   ├── ai.js           # AI integration
│   │   ├── notifications.js# Notifications
│   │   ├── student.js      # Student dashboard
│   │   └── faculty.js      # Faculty dashboard
│   ├── images/
│   ├── icons/
│   └── animations/lottie/
└── database/
    └── schema.sql          # Full schema + RLS
```
