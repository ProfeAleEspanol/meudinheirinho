import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase, invalidAuthConfiguration } from '@/lib/supabase';
import { publicPushKey, stopDevice } from '@/lib/push';

export type Membership = { family_id: string; role: 'parent' | 'child' };
export type Child = { id: string; display_name: string; avatar: string; color: string; active: boolean };
type AuthState = {
  mode: 'demo' | 'config-error' | 'loading' | 'signed-out' | 'ready' | 'unassigned' | 'error';
  membership?: Membership;
  children?: Child[];
  familyName?: string;
};
type AuthContextValue = AuthState & {
  signIn: (identifier: string, password: string) => Promise<string | null>;
  signOut: () => Promise<string | null>;
  refresh: () => void;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(!supabase);
  const [verified, setVerified] = useState<{ token: string; state: AuthState } | null>(null);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    const { data: subscription } = client.auth.onAuthStateChange((_event, next) => {
      if (alive) {
        setSession(next);
        if (!next) setVerified(null);
        setInitialized(true);
      }
    });
    // INITIAL_SESSION is emitted by Supabase after initialization.
    let listener: ReturnType<typeof AppState.addEventListener> | undefined;
    if (Platform.OS !== 'web') {
      if (AppState.currentState === 'active') void client.auth.startAutoRefresh();
      listener = AppState.addEventListener('change', state => {
        if (state === 'active') void client.auth.startAutoRefresh();
        else void client.auth.stopAutoRefresh();
      });
    }
    return () => {
      alive = false;
      subscription.subscription.unsubscribe();
      listener?.remove();
      if (Platform.OS !== 'web') void client.auth.stopAutoRefresh();
    };
  }, []);
  useEffect(() => {
    if (!supabase || !session) return;
    const client = supabase;
    const token = session.access_token;
    let alive = true;
    async function load() {
      try {
        // Validate the current user with Auth; do not authorize from editable metadata.
        const { data: auth, error: authError } = await client.auth.getUser(token);
        if (authError || !auth.user || auth.user.is_anonymous) throw new Error('Acesso inválido');
        const { data, error } = await client.from('memberships')
          .select('family_id,role').eq('user_id', auth.user.id).eq('active', true).maybeSingle();
        if (!alive) return;
        if (error) throw error;
        if (!data || !['parent', 'child'].includes(data.role)) {
          setVerified({ token, state: { mode: 'unassigned' } });
          return;
        }
        const membership: Membership = { family_id: data.family_id, role: data.role as Membership['role'] };
        const [fam, profiles, memberships] = await Promise.all([
          client.from('families').select('display_name').eq('id', membership.family_id).single(),
          client.from('children').select('id,user_id,display_name,avatar,color').eq('family_id', membership.family_id),
          client.from('memberships').select('user_id,active').eq('family_id',membership.family_id),
        ]);
        if (!alive) return;
        if (fam.error || profiles.error || memberships.error || !fam.data) throw new Error('Não foi possível carregar o perfil');
        setVerified({ token, state: { mode: 'ready', membership, familyName: fam.data.display_name, children: (profiles.data ?? []).map(({user_id, ...child}) => ({...child, active: memberships.data?.some(m => m.user_id === user_id && m.active) ?? false})) } });
      } catch {
        if (alive) setVerified({ token, state: { mode: 'error' } });
      }
    }
    void load();
    return () => { alive = false; };
  }, [session, revision]);
  const state: AuthState = !supabase
    ? { mode: invalidAuthConfiguration ? 'config-error' : 'demo' }
    : !initialized ? { mode: 'loading' } : !session ? { mode: 'signed-out' }
      : verified?.token === session.access_token ? verified.state : { mode: 'loading' };

  const signIn = async (identifier: string, password: string) => {
    if (!supabase) return 'O acesso real ainda não foi configurado.';
    if (!identifier.trim() || !password) return 'Preencha o identificador e a senha.';
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: identifier.trim().toLowerCase(), password });
      return error ? 'Não foi possível entrar. Confira seus dados ou fale com o responsável.' : null;
    } catch { return 'Não foi possível entrar. Confira a conexão e tente novamente.'; }
  };
  const signOut = async () => {
    if (!supabase) return null;
    try {
      if (publicPushKey() && !await stopDevice()) return 'Não foi possível desligar os avisos deste aparelho. Confira a conexão antes de sair.';
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) return 'Não foi possível sair agora. Feche o aplicativo antes de compartilhar o aparelho.';
      setVerified(null);
      setSession(null);
      return null;
    } catch {
      return 'Não foi possível sair agora. Feche o aplicativo antes de compartilhar o aparelho.';
    }
  };
  return <AuthContext.Provider value={{ ...state, signIn, signOut, refresh: () => setRevision(n => n + 1) }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider ausente');
  return context;
}
