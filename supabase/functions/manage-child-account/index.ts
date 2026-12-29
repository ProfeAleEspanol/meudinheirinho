import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { handleAccountRequest, type AccountAdmin } from './handler.ts';

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL');
  const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
  if (!url || typeof key !== 'string' || !key.startsWith('sb_secret_')) {
    return new Response('Server configuration unavailable', { status: 503 });
  }
  // Never forward a user JWT as the privileged client's global Authorization.
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const admin: AccountAdmin = {
    async authenticate(token) {
      const { data, error } = await client.auth.getUser(token);
      return !error && data.user && !data.user.is_anonymous ? data.user.id : null;
    },
    async activeParent(userId) {
      const { data, error } = await client.from('memberships').select('user_id')
        .eq('user_id', userId).eq('role', 'parent').eq('active', true).maybeSingle();
      return !error && !!data;
    },
    async canCreate(actor) {
      const membership = await client.from('memberships').select('family_id')
        .eq('user_id',actor).eq('role','parent').eq('active',true).maybeSingle();
      if (membership.error || !membership.data) return false;
      const result = await client.from('children').select('id', { count: 'exact', head: true }).eq('family_id', membership.data.family_id);
      return !result.error && typeof result.count === 'number' && result.count < 10;
    },
    async createAuthUser(email, password) {
      // The adult confirms control of the login address. No invitation is sent.
      const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true });
      return !error && data.user ? data.user.id : null;
    },
    async attachChild(actor, user, name) {
      const { data, error } = await client.rpc('admin_attach_child', { p_actor: actor, p_user: user, p_name: name });
      return !error && typeof data === 'string' ? data : null;
    },
    async disableChild(actor, child) {
      const { data, error } = await client.rpc('admin_disable_child', { p_actor: actor, p_child: child });
      return !error && data === true;
    },
  };
  // The gateway's legacy verify_jwt is disabled for modern keys. Every request
  // with a side effect MUST validate the real Auth user above and active parent.
  return handleAccountRequest(req, admin);
});
