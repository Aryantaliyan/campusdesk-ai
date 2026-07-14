// ============================================
// CampusDesk AI - Supabase Client
// ============================================

const SUPABASE_URL = window.SUPABASE_URL || 'https://dkadohthcpghciakrkmn.supabase.co';
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRrYWRvaHRoY3BnaGNpYWtya21uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTQ1NDUsImV4cCI6MjA5OTQ5MDU0NX0.krkrNm6c1x8EScsOrrBd6UD0Ll1pehTwCos1v7UfJ14';

const supabase = window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.localStorage,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

if (!supabase) {
  console.error(
    'Supabase client not available. Ensure the Supabase JS library is loaded.'
  );
}

export { supabase, SUPABASE_URL, SUPABASE_ANON_KEY };
