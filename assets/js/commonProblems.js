import { supabase } from './supabase.js';
import { auth } from './auth.js';

class CommonProblemManager {
  constructor() {
    this.realtimeChannel = null;
  }

  async getProblems(filters = {}, userId = null) {
    try {
      const uid = userId || auth.currentUser?.id;
      let query = supabase
        .from('common_problems')
        .select(`
          *,
          creator:created_by(id, name, photo, department),
          acknowledger:acknowledged_by(id, name),
          vote_count:problem_votes(count)
        `);

      if (filters.category) query = query.eq('category', filters.category);
      if (filters.sort === 'newest') query = query.order('created_at', { ascending: false });
      else query = query.order('created_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      let userVotes = [];
      if (uid) {
        const { data: vData } = await supabase
          .from('problem_votes')
          .select('problem_id')
          .eq('user_id', uid);
        userVotes = (vData || []).map(v => v.problem_id);
      }

      let problems = (data || []).map(p => ({
        ...p,
        vote_count: p.vote_count?.[0]?.count || 0,
        has_voted: userVotes.includes(p.id),
      }));

      if (filters.sort === 'votes') {
        problems.sort((a, b) => b.vote_count - a.vote_count);
      }

      return { data: problems, error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async getProblemById(id, userId = null) {
    try {
      const uid = userId || auth.currentUser?.id;
      const { data, error } = await supabase
        .from('common_problems')
        .select(`
          *,
          creator:created_by(id, name, photo, department),
          acknowledger:acknowledged_by(id, name),
          vote_count:problem_votes(count)
        `)
        .eq('id', id)
        .single();
      if (error) throw error;

      let hasVoted = false;
      if (uid) {
        const { data: vData } = await supabase
          .from('problem_votes')
          .select('id')
          .eq('problem_id', id)
          .eq('user_id', uid)
          .maybeSingle();
        hasVoted = !!vData;
      }

      return {
        data: {
          ...data,
          vote_count: data.vote_count?.[0]?.count || 0,
          has_voted: hasVoted,
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async createProblem(data) {
    try {
      const { data: problem, error } = await supabase
        .from('common_problems')
        .insert([{
          title: data.title,
          description: data.description,
          category: data.category,
          is_anonymous: data.is_anonymous || false,
          created_by: auth.currentUser.id,
        }])
        .select()
        .single();
      if (error) throw error;
      return { data: problem, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async updateProblem(id, updates) {
    try {
      const { data, error } = await supabase
        .from('common_problems')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  async deleteProblem(id) {
    try {
      const { error } = await supabase
        .from('common_problems')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async vote(problemId, userId = null) {
    try {
      const uid = userId || auth.currentUser?.id;
      if (!uid) return { error: 'Not authenticated' };
      const { error } = await supabase
        .from('problem_votes')
        .insert({ problem_id: problemId, user_id: uid });
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async unvote(problemId, userId = null) {
    try {
      const uid = userId || auth.currentUser?.id;
      if (!uid) return { error: 'Not authenticated' };
      const { error } = await supabase
        .from('problem_votes')
        .delete()
        .eq('problem_id', problemId)
        .eq('user_id', uid);
      if (error) throw error;
      return { error: null };
    } catch (err) {
      return { error: err.message };
    }
  }

  async getVoters(problemId) {
    try {
      const { data, error } = await supabase
        .from('problem_votes')
        .select('user_id, profile:user_id(id, name, department)')
        .eq('problem_id', problemId);
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  subscribeToProblems(callback) {
    if (this.realtimeChannel) this.realtimeChannel.unsubscribe();
    this.realtimeChannel = supabase
      .channel('common-problems')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'common_problems' }, (payload) => {
        callback(payload.new);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'common_problems' }, (payload) => {
        callback(payload.new);
      })
      .subscribe();
    return () => {
      if (this.realtimeChannel) { this.realtimeChannel.unsubscribe(); this.realtimeChannel = null; }
    };
  }

  // ---- COMMENTS ----

  async getComments(problemId) {
    try {
      const { data, error } = await supabase
        .from('problem_comments')
        .select('*, user:user_id(id, name, photo, department, role)')
        .eq('problem_id', problemId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return { data: data || [], error: null };
    } catch (err) {
      return { data: [], error: err.message };
    }
  }

  async addComment(problemId, message) {
    try {
      const { data, error } = await supabase
        .from('problem_comments')
        .insert({ problem_id: problemId, user_id: auth.currentUser.id, message })
        .select('*, user:user_id(id, name, photo, department, role)')
        .single();
      if (error) throw error;
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err.message };
    }
  }

  subscribeToComments(problemId, callback) {
    const channel = supabase
      .channel('problem-comments-' + problemId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'problem_comments', filter: `problem_id=eq.${problemId}` }, (payload) => {
        callback(payload.new);
      })
      .subscribe();
    return () => { channel.unsubscribe(); };
  }

  subscribeToCommentsAll(callback) {
    const channel = supabase
      .channel('problem-comments-all')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'problem_comments' }, (payload) => {
        callback(payload.new);
      })
      .subscribe();
    return () => { channel.unsubscribe(); };
  }
}

const problemManager = new CommonProblemManager();
window.problemManager = problemManager;
export { problemManager };
export default problemManager;
