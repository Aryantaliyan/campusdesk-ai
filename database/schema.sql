-- ============================================
-- CampusDesk AI - Database Schema
-- ============================================

-- ENUMS
CREATE TYPE user_role AS ENUM ('student', 'faculty');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE ticket_status AS ENUM ('open', 'assigned', 'in_progress', 'waiting_for_student', 'resolved', 'closed');
CREATE TYPE ticket_category AS ENUM ('academic', 'examination', 'hostel', 'transport', 'library', 'it_support', 'scholarship', 'accounts', 'placement', 'classroom_maintenance', 'general_complaint');

-- DEPARTMENTS
CREATE TABLE departments (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  code TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- PROFILES
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'student',
  name TEXT NOT NULL,
  email TEXT,
  department TEXT,
  semester INTEGER,
  designation TEXT,
  photo TEXT,
  phone TEXT,
  office_hours TEXT,
  roll_number TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- TICKETS
CREATE TABLE tickets (
  id BIGSERIAL PRIMARY KEY,
  ticket_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category ticket_category NOT NULL,
  priority ticket_priority NOT NULL DEFAULT 'medium',
  status ticket_status NOT NULL DEFAULT 'open',
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  faculty_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  summary TEXT,
  ai_category TEXT,
  ai_priority TEXT,
  ai_tags TEXT[],
  is_duplicate BOOLEAN DEFAULT FALSE,
  duplicate_of BIGINT REFERENCES tickets(id) ON DELETE SET NULL,
  sentiment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- MESSAGES
CREATE TABLE messages (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message TEXT,
  attachment TEXT,
  attachment_type TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ANNOUNCEMENTS
CREATE TABLE announcements (
  id BIGSERIAL PRIMARY KEY,
  faculty_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  is_pinned BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- NOTIFICATIONS
CREATE TABLE notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT DEFAULT 'general',
  related_id BIGINT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RATINGS
CREATE TABLE ratings (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(ticket_id, student_id)
);

-- AI LOGS
CREATE TABLE ai_logs (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT REFERENCES tickets(id) ON DELETE SET NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  input TEXT,
  output TEXT,
  model TEXT,
  tokens_used INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- INDEXES
CREATE INDEX idx_tickets_student ON tickets(student_id);
CREATE INDEX idx_tickets_faculty ON tickets(faculty_id);
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_messages_ticket ON messages(ticket_id);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read);
CREATE INDEX idx_announcements_pinned ON announcements(is_pinned DESC);
CREATE INDEX idx_tickets_created ON tickets(created_at DESC);

-- FUNCTIONS
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS TRIGGER AS $$
BEGIN
  BEGIN
    NEW.ticket_number := 'TKT-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(NEXTVAL('tickets_id_seq')::TEXT, 4, '0');
  EXCEPTION WHEN OTHERS THEN
    NEW.ticket_number := 'TKT-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(CAST(FLOOR(RANDOM() * 9999) AS TEXT), 4, '0');
  END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_ticket_number
  BEFORE INSERT ON tickets
  FOR EACH ROW
  EXECUTE FUNCTION generate_ticket_number();

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_tickets_updated_at
  BEFORE UPDATE ON tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- CREATE NOTIFICATION ON NEW MESSAGE
CREATE OR REPLACE FUNCTION notify_new_message()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ticket_student UUID;
  ticket_faculty UUID;
  ticket_title TEXT;
BEGIN
  SELECT student_id, faculty_id, title INTO ticket_student, ticket_faculty, ticket_title
  FROM tickets WHERE id = NEW.ticket_id;

  IF NEW.sender_id = ticket_student THEN
    INSERT INTO notifications (user_id, title, body, type, related_id)
    VALUES (ticket_faculty, 'New Reply', 'Student replied to: ' || ticket_title, 'message', NEW.ticket_id);
  ELSE
    INSERT INTO notifications (user_id, title, body, type, related_id)
    VALUES (ticket_student, 'New Reply', 'Faculty replied to: ' || ticket_title, 'message', NEW.ticket_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_new_message
  AFTER INSERT ON messages
  FOR EACH ROW
  EXECUTE FUNCTION notify_new_message();

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- PROFILES
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Drop old restrictive policies if upgrading
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Faculty can view all profiles" ON profiles;

CREATE POLICY "Authenticated users can view profiles"
  ON profiles FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Allow insert on registration"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- TICKETS
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own tickets"
  ON tickets FOR SELECT
  USING (
    student_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

CREATE POLICY "Students can create tickets"
  ON tickets FOR INSERT
  WITH CHECK (
    student_id = auth.uid() AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'student')
  );

CREATE POLICY "Faculty can update assigned tickets"
  ON tickets FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

-- MESSAGES
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view ticket messages"
  ON messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tickets t
      WHERE t.id = messages.ticket_id
      AND (t.student_id = auth.uid() OR t.faculty_id = auth.uid())
    ) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

CREATE POLICY "Users can insert messages"
  ON messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM tickets t
      WHERE t.id = messages.ticket_id
      AND (t.student_id = auth.uid() OR t.faculty_id = auth.uid())
    )
  );

-- ANNOUNCEMENTS
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can view announcements"
  ON announcements FOR SELECT
  USING (TRUE);

CREATE POLICY "Faculty can create announcements"
  ON announcements FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

CREATE POLICY "Faculty can update own announcements"
  ON announcements FOR UPDATE
  USING (faculty_id = auth.uid());

CREATE POLICY "Faculty can delete own announcements"
  ON announcements FOR DELETE
  USING (faculty_id = auth.uid());

-- NOTIFICATION ON NEW ANNOUNCEMENT
CREATE OR REPLACE FUNCTION notify_new_announcement()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fac_name TEXT;
BEGIN
  SELECT name INTO fac_name FROM profiles WHERE id = NEW.faculty_id;
  INSERT INTO notifications (user_id, title, body, type, related_id)
  SELECT id, 'New Announcement', fac_name || ' posted: ' || NEW.title, 'announcement', NEW.id
  FROM profiles WHERE role = 'student' AND id != NEW.faculty_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_new_announcement
  AFTER INSERT ON announcements
  FOR EACH ROW
  EXECUTE FUNCTION notify_new_announcement();

-- NOTIFICATIONS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications"
  ON notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can update own notifications"
  ON notifications FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "System can insert notifications"
  ON notifications FOR INSERT
  WITH CHECK (true);

-- RATINGS
ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own ratings"
  ON ratings FOR SELECT
  USING (student_id = auth.uid() OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty'));

CREATE POLICY "Students can create ratings"
  ON ratings FOR INSERT
  WITH CHECK (student_id = auth.uid());

-- TRANSFER REQUESTS
CREATE TABLE transfer_requests (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  from_faculty_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_faculty_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TRIGGER update_transfer_requests_updated_at
  BEFORE UPDATE ON transfer_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

ALTER TABLE transfer_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Faculty can view transfer requests"
  ON transfer_requests FOR SELECT
  USING (
    auth.uid() = from_faculty_id OR
    auth.uid() = to_faculty_id OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

CREATE POLICY "Faculty can create transfer requests"
  ON transfer_requests FOR INSERT
  WITH CHECK (
    from_faculty_id = auth.uid() AND
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'faculty')
  );

CREATE POLICY "Faculty can update transfer requests"
  ON transfer_requests FOR UPDATE
  USING (
    auth.uid() = to_faculty_id OR
    auth.uid() = from_faculty_id
  );

-- NOTIFICATION ON TRANSFER REQUEST
CREATE OR REPLACE FUNCTION notify_transfer_request()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  from_name TEXT;
  to_name TEXT;
  ticket_title TEXT;
BEGIN
  SELECT title INTO ticket_title FROM tickets WHERE id = NEW.ticket_id;

  IF TG_OP = 'INSERT' THEN
    SELECT name INTO from_name FROM profiles WHERE id = NEW.from_faculty_id;
    INSERT INTO notifications (user_id, title, body, type, related_id)
    VALUES (NEW.to_faculty_id, 'Ticket Transfer Request', from_name || ' wants to transfer "' || ticket_title || '" to you', 'transfer', NEW.ticket_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'accepted' THEN
    SELECT name INTO to_name FROM profiles WHERE id = NEW.to_faculty_id;
    INSERT INTO notifications (user_id, title, body, type, related_id)
    VALUES (NEW.from_faculty_id, 'Transfer Accepted', to_name || ' accepted the transfer for "' || ticket_title || '"', 'transfer', NEW.ticket_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'rejected' THEN
    INSERT INTO notifications (user_id, title, body, type, related_id)
    VALUES (NEW.from_faculty_id, 'Transfer Declined', 'Your transfer request for "' || ticket_title || '" was declined', 'transfer', NEW.ticket_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_transfer_request
  AFTER INSERT OR UPDATE ON transfer_requests
  FOR EACH ROW
  EXECUTE FUNCTION notify_transfer_request();

-- STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public) VALUES
  ('avatars', 'avatars', true),
  ('ticket-images', 'ticket-images', true),
  ('ticket-files', 'ticket-files', true),
  ('announcements', 'announcements', true)
ON CONFLICT (id) DO NOTHING;

-- STORAGE POLICIES
CREATE POLICY "Anyone can view avatars"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload avatars"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars' AND auth.role() = 'authenticated');

CREATE POLICY "Anyone can view ticket images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'ticket-images');

CREATE POLICY "Authenticated users can upload ticket images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'ticket-images' AND auth.role() = 'authenticated');

CREATE POLICY "Anyone can view ticket files"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'ticket-files');

CREATE POLICY "Authenticated users can upload ticket files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'ticket-files' AND auth.role() = 'authenticated');

-- SEED DEPARTMENTS
INSERT INTO departments (name, code) VALUES

-- ENABLE REALTIME FOR ANNOUNCEMENTS & TRANSFER REQUESTS (run if using Supabase Realtime)
-- ALTER PUBLICATION supabase_realtime ADD TABLE announcements;
-- ALTER PUBLICATION supabase_realtime ADD TABLE transfer_requests;
  ('Computer Science', 'CS'),
  ('Information Technology', 'IT'),
  ('Electronics', 'ECE'),
  ('Mechanical', 'ME'),
  ('Civil', 'CE'),
  ('Electrical', 'EE'),
  ('Business Administration', 'MBA'),
  ('Science & Humanities', 'SH')
ON CONFLICT (name) DO NOTHING;
