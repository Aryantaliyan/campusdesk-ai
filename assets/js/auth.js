// ============================================
// CampusDesk AI - Authentication Module
// ============================================

import { supabase } from './supabase.js';

const AUTH_STATE_KEY = 'campusdesk_auth_state';
const AUTH_EVENTS = {
  USER_CHANGED: 'auth:userChanged',
  SESSION_EXPIRED: 'auth:sessionExpired',
  PROFILE_LOADED: 'auth:profileLoaded',
};

class AuthManager {
  constructor() {
    this.currentUser = null;
    this.profile = null;
    this.listeners = new Map();
    this.initialized = false;
    this.initPromise = null;
  }

  async init() {
    if (this.initPromise) return this.initPromise;

    this.initPromise = this._initialize();
    return this.initPromise;
  }

  async _initialize() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;

      if (session?.user) {
        this.currentUser = session.user;
        await this.loadProfile();
      }

      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          this.currentUser = session?.user || null;
          if (this.currentUser) {
            await this.loadProfile();
          }
          this._emit(AUTH_EVENTS.USER_CHANGED, this.currentUser);
        } else if (event === 'SIGNED_OUT') {
          this.currentUser = null;
          this.profile = null;
          this._clearState();
          this._emit(AUTH_EVENTS.USER_CHANGED, null);
        } else if (event === 'USER_DELETED') {
          this.currentUser = null;
          this.profile = null;
          this._clearState();
          this._emit(AUTH_EVENTS.SESSION_EXPIRED);
        }
      });

      this.initialized = true;
      return this.currentUser;
    } catch (err) {
      console.error('Auth initialization error:', err);
      this.initialized = true;
      return null;
    }
  }

  async loadProfile() {
    if (!this.currentUser) return null;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', this.currentUser.id)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        const meta = this.currentUser.user_metadata || {};
        const newProfile = {
          id: this.currentUser.id,
          email: this.currentUser.email,
          name: meta.name || this.currentUser.email?.split('@')[0] || 'User',
          role: meta.role || 'student',
          department: meta.department || null,
        };
        const { data: inserted, error: insertError } = await supabase
          .from('profiles')
          .upsert([newProfile], { onConflict: 'id' })
          .select()
          .single();

        if (insertError) throw insertError;
        this.profile = inserted;
      } else {
        this.profile = data;
      }

      this._saveState();
      this._emit(AUTH_EVENTS.PROFILE_LOADED, this.profile);
      return this.profile;
    } catch (err) {
      console.error('Error loading profile:', err);
      return null;
    }
  }

  async signUp(email, password, profileData) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: profileData.name,
            role: profileData.role,
            department: profileData.department || '',
          },
        },
      });

      if (error) throw error;

      return { user: data.user, error: null };
    } catch (err) {
      return { user: null, error: err.message };
    }
  }

  async signIn(email, password) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      this.currentUser = data.user;
      await this.loadProfile();

      return { user: data.user, error: null };
    } catch (err) {
      return { user: null, error: err.message };
    }
  }

  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      this.currentUser = null;
      this.profile = null;
      this._clearState();
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }

  async resetPassword(email) {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login.html`,
      });
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async updateProfile(updates) {
    if (!this.currentUser) return { error: 'Not authenticated' };

    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', this.currentUser.id)
        .select()
        .single();

      if (error) throw error;

      this.profile = data;
      this._saveState();
      this._emit(AUTH_EVENTS.PROFILE_LOADED, this.profile);
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async uploadAvatar(file) {
    if (!this.currentUser) return { error: 'Not authenticated' };

    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${this.currentUser.id}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      await this.updateProfile({ photo: publicUrl });

      return { url: publicUrl, error: null };
    } catch (err) {
      return { url: null, error: err.message };
    }
  }

  getRedirectPath() {
    if (this.profile) {
      return this.profile.role === 'faculty'
        ? '/faculty-dashboard.html'
        : '/student-dashboard.html';
    }
    if (this.currentUser?.user_metadata?.role) {
      return this.currentUser.user_metadata.role === 'faculty'
        ? '/faculty-dashboard.html'
        : '/student-dashboard.html';
    }
    return '/student-dashboard.html';
  }

  async requireAuth() {
    await this.init();
    if (!this.currentUser) {
      window.location.replace('/login.html');
      return false;
    }
    if (!this.profile) {
      await this.loadProfile();
    }
    return true;
  }

  async requireRole(role) {
    const authed = await this.requireAuth();
    if (!authed) return false;

    if (!this.profile) {
      await this.loadProfile();
    }

    if (!this.profile) {
      return true;
    }

    if (this.profile.role !== role) {
      window.location.replace(this.getRedirectPath());
      return false;
    }
    return true;
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  _emit(event, data) {
    this.listeners.get(event)?.forEach((cb) => cb(data));
  }

  _saveState() {
    try {
      const state = {
        user: this.currentUser
          ? { id: this.currentUser.id, email: this.currentUser.email }
          : null,
        profile: this.profile,
      };
      sessionStorage.setItem(AUTH_STATE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }

  _clearState() {
    try {
      sessionStorage.removeItem(AUTH_STATE_KEY);
    } catch {
      /* ignore */
    }
  }

  getCachedProfile() {
    try {
      const state = sessionStorage.getItem(AUTH_STATE_KEY);
      if (state) {
        const parsed = JSON.parse(state);
        return parsed.profile || null;
      }
    } catch {
      /* ignore */
    }
    return null;
  }
}

const auth = new AuthManager();
export { auth, AUTH_EVENTS, AuthManager };
export default auth;
