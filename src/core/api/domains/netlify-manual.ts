import { resolve4 } from 'node:dns/promises';
import { request } from 'node:https';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getLocalSupabasePublicConfig } from '../_supabase-server.js';

export function netlifySiteDomain(value: unknown): string {
  const host = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.netlify\.app$/.test(host)) {
    throw new Error('O domínio original desta instalação Netlify não foi encontrado.');
  }
  return host;
}

export async function loadNetlifySiteDomain(supabase: any): Promise<string> {
  const { data: config, error } = await supabase.from('app_config').select('value').eq('key', 'installation_id').maybeSingle();
  if (error || !config?.value) throw new Error('Installation identity unavailable');
  let installationId = config.value;
  try { installationId = JSON.parse(config.value); } catch { /* plain legacy value */ }
  const { data: installation, error: installationError } = await supabase.from('installations')
    .select('domain,status').eq('installation_id', installationId).maybeSingle();
  if (installationError || installation?.status !== 'active') throw new Error('Active installation unavailable');
  return netlifySiteDomain(installation.domain);
}

export function netlifyDnsInstructions(domain: string, target: string, automatic = false) {
  return {
    provider: 'netlify', manual: !automatic,
    dnsRecords: [{ type: 'CNAME', domain, value: netlifySiteDomain(target) }],
    instructions: `${automatic ? 'O cadastro do domínio é gerenciado automaticamente pelo Super Checkout.' : 'Adicione este domínio ao mesmo projeto na Netlify.'} No seu DNS, configure o CNAME indicado. Na Cloudflare, use Somente DNS (nuvem cinza). Aguarde o HTTPS ficar ativo e clique em Verificar.`,
  };
}

// Pin the probe to an IPv4 address also returned for the trusted Netlify site.
// No redirects, private networks, arbitrary ports or DNS rebinding are allowed.
export function isPublicIpv4(value: string) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  return a > 0 && a < 224 && a !== 10 && a !== 127
    && !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254)
    && !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || b === 0))
    && !(a === 198 && (b === 18 || b === 19));
}

export async function verifyNetlifyAlias(domain: string, target: string): Promise<boolean> {
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return false;
  const [candidate, expected] = await Promise.all([resolve4(domain), resolve4(netlifySiteDomain(target))]);
  const address = candidate.find(ip => isPublicIpv4(ip) && expected.includes(ip));
  if (!address) return false;
  const { supabaseUrl, publicKey } = getLocalSupabasePublicConfig();
  const siteId = String(process.env.SITE_ID || '').trim();
  const secret = String(process.env.CENTRAL_INSTALLATION_CREDENTIAL_SECRET || '').trim();
  if (!siteId || secret.length < 32) return false;
  const challenge = randomBytes(32).toString('hex');
  const expectedProof = createHmac('sha256', secret).update(`netlify-domain-proof-v1\n${domain}\n${challenge}`).digest();
  return new Promise<boolean>((resolve) => {
    const req = request({ hostname: domain, port: 443, path: `/api/config?domain_challenge=${challenge}`, method: 'GET',
      servername: domain,
      family: 4,
      lookup: (_hostname, _options, callback) => callback(null, address, 4),
      headers: { Accept: 'application/json' },
    }, res => {
      if (res.statusCode !== 200) { res.resume(); resolve(false); return; }
      let body = '';
      res.on('data', chunk => { body += String(chunk); if (body.length > 16384) req.destroy(); });
      res.on('end', () => {
        try {
          const config = JSON.parse(body);
          const suppliedProof = typeof config.netlify_domain_proof === 'string' && /^[0-9a-f]{64}$/.test(config.netlify_domain_proof)
            ? Buffer.from(config.netlify_domain_proof, 'hex') : Buffer.alloc(0);
          resolve(Boolean(supabaseUrl && publicKey && config.url === supabaseUrl && config.anon === publicKey
            && config.netlify_site_id === siteId && suppliedProof.length === expectedProof.length
            && timingSafeEqual(suppliedProof, expectedProof)));
        }
        catch { resolve(false); }
      });
      res.on('error', () => resolve(false));
    });
    const deadline = setTimeout(() => req.destroy(), 8000);
    req.on('close', () => clearTimeout(deadline));
    req.on('error', () => resolve(false));
    req.end();
  });
}
