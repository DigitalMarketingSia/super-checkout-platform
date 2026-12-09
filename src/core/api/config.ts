import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyCors } from './_cors.js';
import { getLocalSupabasePublicConfig } from './_supabase-server.js';
import { runtimeProvider } from '../deployment/runtime-provider.js';
import { createHmac } from 'node:crypto';

/**
 * CONFIGURATION ENDPOINT
 * 
 * Returns public configuration (Supabase URL & Anon Key) from server-side environment variables.
 * This acts as a fallback/hydration source for clients that lost their localStorage config
 * (e.g. fresh load on a custom domain).
 */
export default function handler(req: VercelRequest, res: VercelResponse) {
    try {
        applyCors(req, res, 'GET,OPTIONS');

        if (req.method === 'OPTIONS') {
            res.status(200).end();
            return;
        }

        const { supabaseUrl, publicKey: supabaseAnonKey } = getLocalSupabasePublicConfig();

        const challenge = typeof req.query.domain_challenge === 'string' ? req.query.domain_challenge : '';
        const host = String(req.headers.host || '').toLowerCase().split(':')[0];
        const key = String(process.env.CENTRAL_INSTALLATION_CREDENTIAL_SECRET || '').trim();
        const domainProof = runtimeProvider(req) === 'netlify' && /^[0-9a-f]{64}$/.test(challenge)
            && /^[a-z0-9.-]{1,253}$/.test(host) && key.length >= 32
            ? createHmac('sha256', key).update(`netlify-domain-proof-v1\n${host}\n${challenge}`).digest('hex')
            : undefined;

        if (!supabaseUrl || !supabaseAnonKey) {
            const missing = [
                !supabaseUrl ? 'VITE_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL' : null,
                !supabaseAnonKey ? 'SUPABASE_PUBLISHABLE_KEY/VITE_SUPABASE_ANON_KEY' : null,
            ].filter(Boolean);

            return res.status(500).json({
                error: 'Environment Configuration Missing',
                message: `Missing runtime environment variables: ${missing.join(', ')}`
            });
        }

        res.status(200).json({
            url: supabaseUrl,
            anon: supabaseAnonKey,
            ...(runtimeProvider(req) === 'netlify' && process.env.SITE_ID ? { netlify_site_id: process.env.SITE_ID } : {}),
            ...(domainProof ? { netlify_domain_proof: domainProof } : {}),
        });
    } catch (error: any) {
        console.error('[config] Failed to return runtime config:', error?.message || error);
        return res.status(500).json({
            error: 'Runtime Config Failed',
            message: 'Unable to load runtime configuration.'
        });
    }
}
