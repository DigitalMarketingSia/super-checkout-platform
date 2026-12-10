import { createHmac, randomUUID } from 'node:crypto';
import { getDomain } from 'tldts';
import { netlifySiteDomain } from './netlify-manual.js';

const API = 'https://api.netlify.com/api/v1';
const LOCK_KEY = 'netlify_domain_mutation_lock';
export class NetlifyDomainError extends Error {
  constructor(public status: number, message: string, public dnsRecords?: Array<{ type: string; domain: string; value: string }>) { super(message); }
}

export function netlifyDomainApiConfigured() {
  return Boolean(String(process.env.NETLIFY_AUTH_TOKEN || '').trim());
}

function ownershipRecord(domain: string) {
  const secret = String(process.env.CENTRAL_INSTALLATION_CREDENTIAL_SECRET || '');
  if (secret.length < 32) throw new NetlifyDomainError(503, 'A identidade segura desta instalação não está configurada.');
  const apex = getDomain(domain, { allowPrivateDomains: true });
  if (!apex) throw new NetlifyDomainError(400, 'Não foi possível identificar o domínio para confirmação de propriedade.');
  return { type: 'TXT', domain: `netlify-challenge.${apex}`,
    value: createHmac('sha256', secret).update(`netlify-alias-ownership-v1\n${domain}`).digest('hex') };
}

async function api(path: string, method = 'GET', body?: unknown, challenge?: ReturnType<typeof ownershipRecord>) {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${String(process.env.NETLIFY_AUTH_TOKEN || '').trim()}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new NetlifyDomainError(502, 'Não foi possível consultar a Netlify. Tente novamente para conferir o cadastro.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = String(data?.message || data?.error || data?.msg || '');
    if (response.status === 401 || response.status === 403) throw new NetlifyDomainError(403, 'A credencial Netlify não tem permissão para administrar este projeto.');
    if (response.status === 429) throw new NetlifyDomainError(429, 'A Netlify limitou as solicitações. Aguarde e tente novamente.');
    if (challenge && /ownership|netlify-challenge|txt.record/i.test(message)) {
      throw new NetlifyDomainError(409, 'A Netlify exige confirmação de propriedade. Configure o TXT indicado no seu DNS e tente adicionar o domínio novamente.', [challenge]);
    }
    if (/provisioning.{0,80}certificate|certificate.{0,80}provision/i.test(message)) {
      throw new NetlifyDomainError(409, 'A Netlify está emitindo o certificado HTTPS. Aguarde a conclusão e tente novamente.');
    }
    throw new NetlifyDomainError(502, `A Netlify recusou a operação de domínio (HTTP ${response.status}). A alteração não foi confirmada.`);
  }
  if (!data || typeof data !== 'object') throw new NetlifyDomainError(502, 'A Netlify retornou uma resposta inválida.');
  return data;
}

async function site(target: string) {
  const id = String(process.env.SITE_ID || '').trim();
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw new NetlifyDomainError(503, 'O identificador do projeto Netlify não está configurado.');
  const current = await api(`/sites/${encodeURIComponent(id)}`);
  if (current.id !== id || netlifySiteDomain(`${current.name}.netlify.app`) !== netlifySiteDomain(target)) {
    throw new NetlifyDomainError(409, 'O projeto Netlify não corresponde a esta instalação.');
  }
  // Public site reads are not proof that a token belongs to the site's team.
  const accounts = await api('/accounts?per_page=100');
  if (!Array.isArray(accounts) || !accounts.some(account => account.slug === current.account_slug)) {
    throw new NetlifyDomainError(403, 'Autorize uma credencial da equipe Netlify que administra este projeto.');
  }
  if (current.domain_aliases != null && (!Array.isArray(current.domain_aliases) || current.domain_aliases.some((d: unknown) => typeof d !== 'string'))) {
    throw new NetlifyDomainError(502, 'Não foi possível conferir os domínios existentes na Netlify.');
  }
  return { id, primary: String(current.custom_domain || '').toLowerCase(), aliases: (current.domain_aliases || []) as string[] };
}

/** The database lease serializes changes across Function instances, not just one process. */
export async function withNetlifyDomainLock<T>(db: any, operation: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const lease = { owner: randomUUID(), expires: String(now + 120000) };
  const { data: prior, error: lookupError } = await db.from('app_config').select('value').eq('key', LOCK_KEY).maybeSingle();
  if (lookupError) throw new NetlifyDomainError(503, 'Não foi possível coordenar a alteração de domínios.');
  if (prior && (!prior.value?.owner || !Number.isFinite(Number(prior.value.expires)) || Number(prior.value.expires) > now)) {
    throw new NetlifyDomainError(409, 'Outra alteração de domínio está em andamento. Aguarde e tente novamente.');
  }
  const query = prior
    ? db.from('app_config').update({ value: lease }).eq('key', LOCK_KEY).eq('value->>owner', prior.value.owner).eq('value->>expires', prior.value.expires)
    : db.from('app_config').insert({ key: LOCK_KEY, value: lease });
  const { data: acquired, error } = await query.select('key');
  if (error || acquired?.length !== 1) throw new NetlifyDomainError(409, 'Outra alteração de domínio está em andamento. Tente novamente.');
  try { return await operation(); }
  finally {
    const { error: releaseError } = await db.from('app_config').delete().eq('key', LOCK_KEY).eq('value->>owner', lease.owner);
    if (releaseError) console.warn('[netlify_domains] Lease cleanup pending; it expires automatically.');
  }
}

export async function changeNetlifyAlias(target: string, domain: string, action: 'add' | 'remove') {
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)
    || /\.(?:netlify|vercel)\.app$/.test(domain)) throw new NetlifyDomainError(400, 'Informe um domínio personalizado válido.');
  if (!netlifyDomainApiConfigured()) throw new NetlifyDomainError(503, 'Configure NETLIFY_AUTH_TOKEN no servidor desta instalação para cadastrar domínios automaticamente.');
  const current = await site(target);
  if (domain === current.primary && action === 'add') return;
  if (domain === current.primary && action === 'remove') {
    const remaining = current.aliases.filter(alias => alias.toLowerCase() !== domain);
    if (remaining.length) throw new NetlifyDomainError(409, 'Há outros domínios no projeto Netlify. Escolha o novo domínio principal na Netlify antes de remover este.');
    // Removing the last custom domain restores the existing Netlify address.
    // Netlify requires JSON null to clear the primary; an empty string returns 400.
    await api(`/sites/${encodeURIComponent(current.id)}`, 'PATCH', { custom_domain: null, domain_aliases: [] });
    const restored = await site(target);
    if (restored.primary || restored.aliases.length) throw new NetlifyDomainError(409, 'A Netlify ainda não confirmou a remoção do domínio principal. Tente novamente.');
    return { restoredDefault: true };
  }
  const present = current.aliases.some(alias => alias.toLowerCase() === domain);
  if ((action === 'add' && present) || (action === 'remove' && !present)) return;
  const primary = !current.primary && action === 'add' ? domain : current.primary;
  const aliases = (action === 'add' ? [...current.aliases, domain] : current.aliases.filter(alias => alias.toLowerCase() !== domain))
    .filter(alias => alias.toLowerCase() !== primary);
  const challenge = action === 'add' ? ownershipRecord(domain) : undefined;
  await api(`/sites/${encodeURIComponent(current.id)}`, 'PATCH', { domain_aliases: aliases,
    ...(primary !== current.primary ? { custom_domain: primary } : {}),
    ...(challenge ? { txt_record_value: challenge.value } : {}) }, challenge);
  const saved = await site(target);
  if (saved.primary !== primary || saved.aliases.some(alias => !aliases.includes(alias))
    || aliases.some(alias => !saved.aliases.includes(alias))) {
    throw new NetlifyDomainError(409, 'O cadastro de domínios mudou durante a operação. Confira a lista e tente novamente.');
  }
}

export async function assertNetlifyDomainUnused(db: any, domainId: string) {
  const results = await Promise.all(['checkouts', 'member_areas'].map(table => db.from(table).select('id').eq('domain_id', domainId).limit(1)));
  if (results.some(result => result.error || !Array.isArray(result.data))) throw new NetlifyDomainError(503, 'Não foi possível conferir os vínculos deste domínio.');
  if (results.some(result => result.data.length)) throw new NetlifyDomainError(409, 'Desvincule o domínio dos checkouts e das áreas de membros antes de removê-lo.');
}

export function netlifyDomainErrorResponse(error: unknown) {
  if (error instanceof NetlifyDomainError) return { status: error.status, body: { error: error.message, dnsRecords: error.dnsRecords } };
  return { status: 503, body: { error: 'Não foi possível administrar o domínio Netlify.' } };
}
