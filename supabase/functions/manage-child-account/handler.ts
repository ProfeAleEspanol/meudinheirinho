export type AccountAdmin = {
  authenticate: (token: string) => Promise<string | null>;
  activeParent: (userId: string) => Promise<boolean>;
  canCreate: (actor: string) => Promise<boolean>;
  createAuthUser: (email: string, password: string) => Promise<string | null>;
  attachChild: (actor: string, user: string, name: string) => Promise<string | null>;
  disableChild: (actor: string, child: string) => Promise<boolean>;
};

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const response = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Request role and family identifiers are never trusted. No logs of credentials.
export async function handleAccountRequest(req: Request, admin: AccountAdmin): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return response(405, { error: 'Método inválido.' });
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || token.length > 8192) return response(401, { error: 'Entre novamente.' });
  try {
    const actor = await admin.authenticate(token);
    if (!actor) return response(401, { error: 'Entre novamente.' });
    if (!await admin.activeParent(actor)) return response(403, { error: 'Apenas o responsável ativo pode gerenciar acessos.' });
    const text = await req.text();
    if (text.length > 4096) return response(400, { error: 'Dados inválidos.' });
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      body = parsed;
    } catch { return response(400, { error: 'Dados inválidos.' }); }
    if (body.action === 'disable') {
      if (typeof body.childId !== 'string' || !uuid.test(body.childId)) return response(400, { error: 'Perfil inválido.' });
      if (!await admin.disableChild(actor, body.childId)) return response(404, { error: 'Perfil não disponível.' });
      return response(200, { ok: true });
    }
    if (body.action !== 'create') return response(400, { error: 'Ação inválida.' });
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!name || name.length > 60 || email.length > 254 || !emailPattern.test(email) ||
        password.length < 12 || password.length > 72 || new TextEncoder().encode(password).length > 72 ||
        !/[A-Za-z]/.test(password) || !/[0-9]/.test(password) || body.adultControlsEmail !== true) {
      return response(400, { error: 'Confira o nome, e-mail sob controle do responsável e senha (12 a 72 bytes, letras e números).' });
    }
    if (!await admin.canCreate(actor)) return response(409, { error: 'Limite de perfis atingido ou acesso indisponível.' });
    const user = await admin.createAuthUser(email, password);
    if (!user) return response(409, { error: 'Não foi possível criar o acesso. Confira os dados ou procure a administração.' });
    // Auth and Postgres are separate services. A failed/ambiguous DB link leaves
    // an unassigned account with zero access. Never delete a potentially linked
    // real user automatically; admin must reconcile by Auth ID.
    const childId = await admin.attachChild(actor, user, name);
    if (!childId) return response(503, { error: 'Não foi possível vincular o acesso. Não tente criar a mesma conta novamente; procure a administração.' });
    return response(201, { ok: true, childId });
  } catch {
    return response(503, { error: 'Não foi possível concluir. Procure a administração antes de repetir o cadastro.' });
  }
}
