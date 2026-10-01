import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile, SchoolMembership, School } from '@/types';

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  memberships: SchoolMembership[];
  currentSchool: School | null;
  currentRole: string | null;
  loading: boolean;
  initialized: boolean;
}

interface AuthContextType extends AuthState {
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, firstName: string, lastName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  setCurrentSchool: (school: School, role: string) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    memberships: [],
    currentSchool: null,
    currentRole: null,
    loading: true,
    initialized: false,
  });

  const loadProfile = useCallback(async (userId: string) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (!profile) return { profile: null, memberships: [] };

    const { data: memberships } = await supabase
      .from('school_memberships')
      .select('*, school:schools(*)')
      .eq('user_id', userId)
      .eq('status', 'active');

    return { profile, memberships: memberships || [] };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!state.user) return;
    const { profile, memberships } = await loadProfile(state.user.id);
    setState(prev => {
      let currentSchool = prev.currentSchool;
      let currentRole = prev.currentRole;
      if (profile?.is_super_admin) {
        currentRole = 'super_admin';
      } else if (!currentSchool && memberships.length > 0) {
        const m = memberships[0];
        currentSchool = m.school as School;
        currentRole = m.role;
      }
      return { ...prev, profile, memberships, currentSchool, currentRole };
    });
  }, [state.user, loadProfile]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadProfile(session.user.id).then(({ profile, memberships }) => {
          let currentSchool: School | null = null;
          let currentRole: string | null = null;
          if (profile?.is_super_admin) {
            currentRole = 'super_admin';
          } else if (memberships.length > 0) {
            const m = memberships[0];
            currentSchool = m.school as School;
            currentRole = m.role;
          }
          setState({
            user: session.user,
            session,
            profile,
            memberships,
            currentSchool,
            currentRole,
            loading: false,
            initialized: true,
          });
        });
      } else {
        setState(prev => ({ ...prev, loading: false, initialized: true }));
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setState({
          user: null, session: null, profile: null, memberships: [],
          currentSchool: null, currentRole: null, loading: false, initialized: true,
        });
      } else if (session?.user) {
        (async () => {
          const { profile, memberships } = await loadProfile(session.user.id);
          setState(prev => {
            let currentSchool = prev.currentSchool;
            let currentRole = prev.currentRole;
            if (profile?.is_super_admin) {
              currentRole = 'super_admin';
            } else if (!currentSchool && memberships.length > 0) {
              const m = memberships[0];
              currentSchool = m.school as School;
              currentRole = m.role;
            }
            return {
              user: session.user, session, profile, memberships,
              currentSchool, currentRole, loading: false, initialized: true,
            };
          });
        })();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const signUp = async (email: string, password: string, firstName: string, lastName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { first_name: firstName, last_name: lastName } },
    });
    return { error: error ? error.message : null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    return { error: error ? error.message : null };
  };

  const setCurrentSchool = (school: School, role: string) => {
    setState(prev => ({ ...prev, currentSchool: school, currentRole: role }));
  };

  return (
    <AuthContext.Provider value={{ ...state, signIn, signUp, signOut, resetPassword, setCurrentSchool, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
