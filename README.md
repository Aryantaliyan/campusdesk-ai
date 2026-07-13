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

## Setup Instructions

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Copy your project URL and anon key from **Settings > API**

### 2. Run the Database Schema

1. Go to **SQL Editor** in your Supabase dashboard
2. Open `database/schema.sql` from this project
3. Paste and run the entire schema
4. This creates all tables, indexes, triggers, RLS policies, and storage buckets

### 3. Configure the Frontend

In `assets/js/supabase.js`, update the configuration:

```js
const SUPABASE_URL = 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key';
```

Alternatively, you can set these globally before the script loads:

```html
<script>
  window.SUPABASE_URL = 'https://your-project.supabase.co';
  window.SUPABASE_ANON_KEY = 'your-anon-key';
</script>
```

### 4. Configure AI (Optional)

Set your OpenAI API key in the browser console:

```js
localStorage.setItem('campusdesk_ai_key', 'sk-your-openai-key');
```

Without a key, the AI features use built-in fallback responses.

### 5. Serve the Application

Since ES modules require a server, use any local server:

```bash
# Using Python
python -m http.server 8000

# Using Node.js (npx)
npx serve .

# Using VS Code Live Server extension
```

Then open `http://localhost:8000` in your browser.

### 6. Create Users

1. Go to your app and click **Get Started** or navigate to `/register.html`
2. Create a student account and a faculty account
3. For faculty, you can also manually set a user's role in the Supabase dashboard under **Table Editor > profiles**

## Authentication Flow

- **Sign Up**: Users register with name, email, password, role (student/faculty)
- **Sign In**: Email/password authentication with session persistence
- **Session**: Automatically persists across page reloads
- **Redirect**: Students → `/student-dashboard.html`, Faculty → `/faculty-dashboard.html`
- **Logout**: Clears session and redirects to login

## Row Level Security

- **Students**: Can only view/create their own tickets, messages, and notifications
- **Faculty**: Can view all tickets, reply, change status, post announcements
- **Profiles**: Users can view/edit their own profile; faculty can view all
- **Storage**: Authenticated users can upload; public read access for files

## Real-time Features

- New messages appear instantly via Supabase Realtime
- Ticket status updates are reflected live
- Notifications arrive in real-time
- Typing indicators (via broadcast)

## Design

- **Style**: Glassmorphism, soft shadows, rounded corners (18-24px)
- **Colors**: Primary #4F46E5, Secondary #06B6D4, Accent #22C55E
- **Fonts**: Inter (body), Poppins (headings)
- **Dark Mode**: Toggle in bottom-right corner, persisted to localStorage
- **Responsive**: Works on desktop, tablet, and mobile

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+K` | Focus search bar |
| `Ctrl+N` | New ticket (student) |
| `Escape` | Close panels |

## License

MIT
