import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { enforceApiRateLimit } from '../src/core/api/_rate-limit.js';
import { getLocalSupabaseServerConfig } from '../src/core/api/_supabase-server.js';
import { runtimeProvider } from '../src/core/deployment/runtime-provider.js';
import { readVerifiedUpdateSchema } from '../src/core/api/_netlify-update-schema.js';
import {
    buildCentralInstallationTrustHeaders,
    getCentralInstallationTrustConfig,
    type CentralInstallationTrustConfig,
    type CentralInstallationTrustScope,
} from '../src/core/api/_central-installation-trust.js';
import {
    buildCentralControlPlaneTrustHeaders,
    getCentralControlPlaneHmacKey,
} from '../src/core/api/_central-control-plane-trust.js';
import {
    consumeSensitiveActionApproval,
    recordSensitiveActionAudit,
    type SensitiveActionPurpose,
} from '../src/core/api/_sensitive-action-approval.js';

const CRM_READ_ACTIONS = new Set([
    'get_partners',
    'get_launch_settings',
    'get_registration_waitlist',
    'update_registration_waitlist_lead',
    'send_registration_waitlist_invite',
    'get_registration_approval_queue',
    'get_crm_data',
    'get_crm_user_details',
]);

const MANAGE_LICENSES_OWNER_ACTIONS = new Set([
    'create',
    'update',
    'suspend',
    'activate',
    'delete',
    'toggle_license_feature',
    'manage_partner_status',
    'update_launch_settings',
    'process_registration_approval',
    'update_partner_opportunity_visibility',
    'update_profile',
    'soft_delete_user',
    'promote_to_vitalicia',
    'create_invite_token',
]);

const MANAGE_LICENSES_SELF_SERVICE_SECRET_ACTIONS = new Set([
    'generate_token',
    'reinstall',
    'revoke_installation',
]);

const PORTAL_SERVICE_ORDER_ACTIONS = new Set([
    'list',
    'list_installation_ecosystem',
    'list_providers',
    'retry_failed_emails',
    'request_approval',
    'request_new_approval',
    'request_support',
    'acknowledge_support',
    'resolve_support',
    'assign',
    'start',
    'issue_installation_access',
    'complete',
    'cancel',
    'revoke_client_consent',
    'inspect_approval_session',
    'decide_approval_session',
]);

const TRUSTED_PROXY_ENDPOINTS = new Set([
    'account-flags',
    'activate-free-license',
    'create-passport-ticket',
    'generate-install-token',
    'manage-user-installations',
    'pagbank-oauth',
    'revoke-passport-ticket',
]);

// These control-plane routes no longer accept the legacy x-admin-secret
// transport proof. Other endpoints keep their existing compatibility path
// until their own HMAC migration is completed.
const CONTROL_PLANE_HMAC_ENDPOINTS = new Set([
    'manage-licenses',
    'create-commercial-license',
    'activate-free-license',
    'create-passport-ticket',
    'revoke-passport-ticket',
]);

function requiresControlPlaneHmac(endpoint: string, requestBody: Record<string, any>, portalRequest = false) {
    if (CONTROL_PLANE_HMAC_ENDPOINTS.has(endpoint)) return true;
    return endpoint === 'upgrade-intents'
        && (
            ['consume_upgrade_intent', 'list_recent_upgrade_intents'].includes(requestBody?.action)
            || (portalRequest && requestBody?.action === 'create_upgrade_intent')
        );
}

function isSystemOwnerEmail(email?: string | null): boolean {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return false;

    return (process.env.MASTER_ADMIN_EMAILS || '')
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean)
        .includes(normalized);
}

function maskEmail(email?: string | null): string {
    const [name, domain] = String(email || '').split('@');
    if (!name || !domain) return 'unknown';
    return `${name.slice(0, 2)}***@${domain}`;
}

function parseConfigValue(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    try {
        const parsed = JSON.parse(trimmed);
        return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : null;
    } catch {
        return trimmed.replace(/^"|"$/g, '') || null;
    }
}

type ServerInstallationContext = {
    installationId: string;
    licenseKey: string;
};

async function resolveServerInstallationContext(): Promise<ServerInstallationContext | null> {
    const configuredKey = String(process.env.LICENSE_KEY || process.env.MASTER_LICENSE_KEY || '').trim();
    const { supabaseUrl, serverKey } = getLocalSupabaseServerConfig();
    if (!supabaseUrl || !serverKey) return null;

    const supabase = createClient(supabaseUrl, serverKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: config } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'installation_id')
        .maybeSingle();
    const installationId = parseConfigValue(config?.value);
    if (!installationId) return null;

    const { data: installation } = await supabase
        .from('installations')
        .select('license_key, status')
        .eq('installation_id', installationId)
        .maybeSingle();
    if (!installation?.license_key || installation.status !== 'active') return null;

    if (configuredKey && configuredKey !== String(installation.license_key)) return null;

    const { data: license } = await supabase
        .from('licenses')
        .select('key, status')
        .eq('key', installation.license_key)
        .maybeSingle();

    if (license?.status !== 'active') return null;
    return {
        installationId,
        licenseKey: String(license.key),
    };
}

async function resolveServerLicenseKey(): Promise<string> {
    return (await resolveServerInstallationContext())?.licenseKey || '';
}

/**
 * Central Proxy — Backend-for-Frontend (BFF)
 * 
 * Encaminha chamadas do frontend para a Central de Licenciamento,
 * adicionando headers de confianca apenas no servidor (HMAC por instalacao
 * ou, exclusivamente no control plane, o segredo administrativo), sem nunca
 * expor qualquer credencial ao browser.
 * 
 * Segurança:
 * 1. Valida JWT do usuário (Supabase Auth)
 * 2. Verifica role admin
 * 3. Allowlist de endpoints (só encaminha rotas autorizadas)
 * 4. Adiciona secret no backend
 * 
 * Phase 11B — Security Hardening
 */

// Allowlist of Central Edge Function endpoints
const ALLOWED_ENDPOINTS = [
    'manage-licenses',
    'create-commercial-license',
    'get-license-status',
    'request-activation-link',
    'request-recovery-link',
    'generate-install-token',
    'manage-user-installations',
    'activate-free-license',
    'validate-license',
    'validate-activation-token',
    'check-entitlement',
    'account-flags',
    'upgrade-intents',
    'pagbank-oauth',
    'system-update-runner',
    'create-passport-ticket',
    'revoke-passport-ticket',
    'public-plans',
    'service-orders',
];

// CORS Whitelist (Fase 15.1 — Hardening)
const ALLOWED_ORIGINS = [
    process.env.APP_URL,
    process.env.SUPER_CHECKOUT_APP_URL,
    process.env.SUPER_CHECKOUT_PORTAL_URL,
    process.env.SUPER_CHECKOUT_INSTALL_URL,
    process.env.VITE_SUPER_CHECKOUT_APP_URL,
    process.env.VITE_SUPER_CHECKOUT_PORTAL_URL,
    process.env.VITE_SUPER_CHECKOUT_INSTALL_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    process.env.NEXT_PUBLIC_APP_URL,
    'https://app.supercheckout.app',
    'https://portal.supercheckout.app',
    'https://install.supercheckout.app',
    ...(process.env.NODE_ENV !== 'production' ? [
        'http://localhost:3000',
        'http://localhost:5173',
        'http://portal.localhost:3000',
        'http://portal.localhost:5173',
        'http://app.localhost:3000',
        'http://app.localhost:5173',
        'http://install.localhost:3000',
        'http://install.localhost:5173',
    ] : [])
].filter(Boolean);

const DEV_CENTRAL_API_URL = 'https://bcmnryxjweiovrwmztpn.supabase.co/functions/v1';
const DEV_CENTRAL_SUPABASE_URL = 'https://bcmnryxjweiovrwmztpn.supabase.co';
const DEV_LOCAL_SUPABASE_URL = 'https://vixlzrmhqsbzjhpgfwdn.supabase.co';
const OFFICIAL_CENTRAL_API_URL = 'https://bcmnryxjweiovrwmztpn.supabase.co/functions/v1';
const OFFICIAL_CENTRAL_SUPABASE_URL = 'https://bcmnryxjweiovrwmztpn.supabase.co';
const OFFICIAL_CENTRAL_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_TWNJjc7T2N9vCNkiBHaP9A_2XIgMgCF';

function getDevFallback(value: string) {
    return process.env.NODE_ENV !== 'production' ? value : '';
}

function normalizeCentralApiUrl(value: string) {
    return String(value || '').trim().replace(/\/+$/, '');
}

function uniqueNonEmpty(values: Array<string | undefined | null>) {
    return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
}

function getCentralApiUrlCandidates() {
    return uniqueNonEmpty([
        process.env.CENTRAL_API_URL,
        process.env.VITE_CENTRAL_API_URL,
        process.env.NEXT_PUBLIC_CENTRAL_API_URL,
        OFFICIAL_CENTRAL_API_URL,
        getDevFallback(DEV_CENTRAL_API_URL),
    ]).map(normalizeCentralApiUrl);
}

function getCentralApiUrl() {
    return getCentralApiUrlCandidates()[0] || '';
}

function getCentralSupabaseInvokeKeyCandidates() {
    const configuredCandidates = uniqueNonEmpty([
        process.env.CENTRAL_SUPABASE_SECRET_KEY,
        process.env.CENTRAL_SUPABASE_SECRET_KEY_NEW,
        process.env.CENTRAL_SUPABASE_SERVICE_ROLE_KEY,
        process.env.CENTRAL_SUPABASE_SERVICE_ROLE_KEY_NEW,
        process.env.CENTRAL_SUPABASE_PUBLISHABLE_KEY,
        process.env.VITE_CENTRAL_SUPABASE_PUBLISHABLE_KEY,
        process.env.NEXT_PUBLIC_CENTRAL_SUPABASE_PUBLISHABLE_KEY,
        process.env.CENTRAL_SUPABASE_ANON_KEY,
        process.env.VITE_CENTRAL_SUPABASE_ANON_KEY,
        process.env.NEXT_PUBLIC_CENTRAL_SUPABASE_ANON_KEY,
    ]);

    const secretCandidates = configuredCandidates.filter((value) => value.startsWith('sb_secret_'));
    const publishableCandidates = configuredCandidates.filter((value) => value.startsWith('sb_publishable_'));
    const legacyCandidates = configuredCandidates.filter((value) => !value.startsWith('sb_secret_') && !value.startsWith('sb_publishable_'));

    return uniqueNonEmpty([
        ...secretCandidates,
        ...publishableCandidates,
        ...legacyCandidates,
        OFFICIAL_CENTRAL_SUPABASE_PUBLISHABLE_KEY,
    ]);
}

function getCentralSupabaseInvokeKey() {
    return getCentralSupabaseInvokeKeyCandidates()[0] || '';
}

function isCentralApiKeyFailure(responseBody: string) {
    return /invalid api key|legacy api key/i.test(String(responseBody || ''));
}

function centralApiKeyFailureResponse(endpoint: string, res: VercelResponse) {
    console.error(`[Central Proxy] Central Supabase rejected every configured invoke key while calling ${endpoint}. Check CENTRAL_SUPABASE_SECRET_KEY / CENTRAL_SUPABASE_PUBLISHABLE_KEY in the runtime environment.`);
    return res.status(502).json({
        error: 'Falha de configuracao da Central: chave de invocacao do Supabase invalida ou desatualizada.'
    });
}

function withCentralInvokeAuthHeaders(fetchOptions: RequestInit, invokeKey: string): RequestInit {
    const existingHeaders = (fetchOptions.headers as Record<string, string>) || {};

    return {
        ...fetchOptions,
        headers: {
            ...existingHeaders,
            apikey: invokeKey,
            // Browser calls to get-license-status carry the Central user's JWT.
            // Preserve it so the Central function can bind the lookup to that
            // user instead of treating the caller as the app installation.
            Authorization: existingHeaders.Authorization || `Bearer ${invokeKey}`,
        },
    };
}

function withCentralDatabaseHeaders(dbKey: string, extraHeaders: Record<string, string> = {}) {
    return {
        apikey: dbKey,
        Authorization: `Bearer ${dbKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'super-checkout-server',
        ...extraHeaders,
    };
}

async function fetchCentralWithInvokeKeyFallback(params: {
    endpoint: string;
    primaryApiUrl: string;
    primaryInvokeKey: string;
    fetchOptions: RequestInit;
    queryString?: string;
}) {
    const buildTargetUrl = (apiUrl: string) => {
        const normalizedApiUrl = normalizeCentralApiUrl(apiUrl);
        return `${normalizedApiUrl}/${params.endpoint}${params.queryString ? '?' + params.queryString : ''}`;
    };

    const apiUrlCandidates = uniqueNonEmpty([
        params.primaryApiUrl,
        OFFICIAL_CENTRAL_API_URL,
    ]).map(normalizeCentralApiUrl);
    const invokeKeyCandidates = uniqueNonEmpty([
        params.primaryInvokeKey,
        ...getCentralSupabaseInvokeKeyCandidates(),
    ]);

    let lastResponse: Response | null = null;
    let lastResponseData = '';

    for (const apiUrl of apiUrlCandidates) {
        for (const invokeKey of invokeKeyCandidates) {
            const response = await fetch(
                buildTargetUrl(apiUrl),
                withCentralInvokeAuthHeaders(params.fetchOptions, invokeKey)
            );
            const responseData = await response.text();

            if (!isCentralApiKeyFailure(responseData)) {
                return { response, responseData };
            }

            lastResponse = response;
            lastResponseData = responseData;
        }
    }

    console.error(`[Central Proxy] Central rejected all configured invoke keys for ${params.endpoint}.`);
    return { response: lastResponse as Response, responseData: lastResponseData };
}

async function fetchCentralLicenseByFilter(centralSupUrl: string, dbKey: string, filter: string) {
    const query = new URLSearchParams({
        select: 'key,plan,status,client_name,client_email,max_instances,created_at,owner_id',
        order: 'created_at.desc',
        limit: '1',
    });
    const response = await fetch(`${centralSupUrl}/rest/v1/licenses?${query.toString()}&${filter}`, {
        method: 'GET',
        headers: withCentralDatabaseHeaders(dbKey),
    });
    const responseData = await response.text();

    if (!response.ok) {
        throw new Error(`Central license lookup failed: ${response.status} ${responseData.slice(0, 120)}`);
    }

    const rows = JSON.parse(responseData || '[]');
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function activateFreeLicenseDirect(params: {
    centralSupUrl: string;
    dbKey: string;
    user: any;
    requestBody: Record<string, any>;
}) {
    const userEmail = String(params.user?.email || params.requestBody?._user_email || '').trim().toLowerCase();
    const userId = String(params.user?.id || '').trim();
    const userName = String(params.user?.user_metadata?.full_name || params.requestBody?._user_name || userEmail).trim() || userEmail;

    if (!userId || !userEmail) {
        return { status: 401, payload: { error: 'Unauthorized' } };
    }

    if (params.requestBody?.termsAccepted !== true) {
        return { status: 400, payload: { error: 'You must accept the terms to activate the free license.' } };
    }

    const encodedUserId = encodeURIComponent(userId);
    const encodedEmail = encodeURIComponent(userEmail);
    const existingByOwner = await fetchCentralLicenseByFilter(params.centralSupUrl, params.dbKey, `owner_id=eq.${encodedUserId}`);
    const existingLicense = existingByOwner
        || await fetchCentralLicenseByFilter(params.centralSupUrl, params.dbKey, `client_email=eq.${encodedEmail}`);

    if (existingLicense) {
        const isActive = existingLicense.status === 'active';
        return {
            status: 200,
            payload: {
                success: isActive,
                message: isActive
                    ? 'Licenca gratuita ja estava ativa.'
                    : 'Voce ja possui uma licenca, mas ela nao esta ativa.',
                license: existingLicense,
            },
        };
    }

    const createResponse = await fetch(`${params.centralSupUrl}/rest/v1/licenses?select=*`, {
        method: 'POST',
        headers: withCentralDatabaseHeaders(params.dbKey, { Prefer: 'return=representation' }),
        body: JSON.stringify({
            owner_id: userId,
            client_email: userEmail,
            client_name: userName,
            plan: 'free',
            max_instances: 1,
            status: 'active',
            key: crypto.randomUUID(),
            created_at: new Date().toISOString(),
        }),
    });
    const createData = await createResponse.text();

    if (!createResponse.ok) {
        throw new Error(`Central license creation failed: ${createResponse.status} ${createData.slice(0, 120)}`);
    }

    const createdRows = JSON.parse(createData || '[]');
    const newLicense = Array.isArray(createdRows) ? createdRows[0] : createdRows;

    return {
        status: 200,
        payload: {
            success: true,
            message: 'Licenca gratuita ativada com sucesso!',
            license: newLicense,
        },
    };
}


const getHostnameFromUrl = (url?: string | null) => {
    if (!url) return null;

    try {
        return new URL(url).hostname.toLowerCase();
    } catch {
        return null;
    }
};

const normalizeHost = (host?: string | null) => {
    if (!host) return null;
    return host.split(':')[0].toLowerCase();
};

const CONTROL_PLANE_HOSTS = new Set(
    [
        'app.supercheckout.app',
        'super-checkout.vercel.app',
        getHostnameFromUrl(process.env.APP_URL),
        getHostnameFromUrl(process.env.SUPER_CHECKOUT_APP_URL),
        getHostnameFromUrl(process.env.VITE_SUPER_CHECKOUT_APP_URL),
        getHostnameFromUrl(process.env.NEXT_PUBLIC_APP_URL),
    ].filter(Boolean) as string[]
);

const PORTAL_HOSTS = new Set(
    [
        'portal.supercheckout.app',
        getHostnameFromUrl(process.env.SUPER_CHECKOUT_PORTAL_URL),
        getHostnameFromUrl(process.env.VITE_SUPER_CHECKOUT_PORTAL_URL),
    ].filter(Boolean) as string[]
);

const isLocalHost = (host?: string | null) => {
    const hostname = normalizeHost(host);
    return Boolean(
        hostname === 'localhost'
        || hostname?.endsWith('.localhost')
        || hostname === '127.0.0.1'
        || hostname?.startsWith('127.')
    );
};

const isControlPlaneRequest = (req: VercelRequest) => {
    const requestHosts = [
        normalizeHost(req.headers.host as string | undefined),
        getHostnameFromUrl(req.headers.origin as string | undefined),
        getHostnameFromUrl(req.headers.referer as string | undefined),
    ].filter(Boolean) as string[];

    return requestHosts.some((host) => isLocalHost(host) || CONTROL_PLANE_HOSTS.has(host));
};

const getRequestBody = (body: unknown): Record<string, any> => {
    if (!body) return {};

    if (typeof body === 'string') {
        try {
            return JSON.parse(body);
        } catch {
            return {};
        }
    }

    if (typeof body === 'object') {
        return body as Record<string, any>;
    }

    return {};
};

const getRequestDomain = (req: VercelRequest, fallback?: string | null) => {
    const forwardedHost = req.headers['x-forwarded-host'];
    const host = Array.isArray(forwardedHost)
        ? forwardedHost[0]
        : forwardedHost || req.headers.host || fallback || '';

    return normalizeHost(String(host));
};

const getRequestOrigin = (req: VercelRequest, fallback?: string | null) => {
    const rawOrigin = req.headers.origin || req.headers.referer;
    if (rawOrigin) {
        try {
            return new URL(String(rawOrigin)).origin;
        } catch {
            // ignore malformed header and fall through
        }
    }

    const host = getRequestDomain(req, fallback);
    if (!host) return String(fallback || '');

    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(forwardedProto)
        ? forwardedProto[0] || 'https'
        : forwardedProto || 'https';

    return `${proto}://${host}`;
};

const isPortalRequest = (req: VercelRequest) => {
    const requestHosts = [
        getRequestDomain(req),
        getHostnameFromUrl(req.headers.origin as string | undefined),
        getHostnameFromUrl(req.headers.referer as string | undefined),
    ].filter(Boolean) as string[];

    return requestHosts.some((host) =>
        PORTAL_HOSTS.has(host)
        || (process.env.NODE_ENV !== 'production' && isLocalHost(host))
    );
};

async function validateJwtWithSupabase(url: string, key: string, jwt: string, label: string) {
    try {
        const response = await fetch(`${url}/auth/v1/user`, {
            method: 'GET',
            headers: {
                apikey: key,
                Authorization: `Bearer ${jwt}`
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.warn(`[Central Proxy] JWT validation failed via ${label}: ${response.status} ${errorText}`);
            return null;
        }

        const user = await response.json();
        if (user?.id) {
            console.log(`[Central Proxy] JWT validated via ${label} for ${maskEmail(user.email)}`);
            return user;
        }

        console.warn(`[Central Proxy] JWT validation returned no user via ${label}`);
        return null;
    } catch (error: any) {
        console.warn(`[Central Proxy] JWT validation exception via ${label}: ${error?.message || error}`);
        return null;
    }
}

async function fetchLocalProfileAccess(
    localSupabaseUrl: string,
    localKey: string,
    filters: string[],
    label: string,
    bearerToken?: string
) {
    const baseUrl = `${localSupabaseUrl}/rest/v1/profiles?or=(${filters.join(',')})&limit=1`;
    const headers = {
        apikey: localKey,
        Authorization: `Bearer ${bearerToken || localKey}`,
    };

    let response = await fetch(`${baseUrl}&select=role,status,is_blocked,totp_enabled`, {
        method: 'GET',
        headers,
    });
    let assumesNotBlocked = false;

    if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        if (response.status === 400 && /is_blocked|totp_enabled|PGRST204|schema cache/i.test(errorText)) {
            assumesNotBlocked = true;
            response = await fetch(`${baseUrl}&select=role,status`, {
                method: 'GET',
                headers,
            });
        } else {
            console.warn(`[Central Proxy] ${label} lookup failed: ${response.status}`);
            return { allowed: false, role: null as string | null, totpEnabled: false };
        }
    }

    if (!response.ok) {
        console.warn(`[Central Proxy] ${label} lookup fallback failed: ${response.status}`);
        return { allowed: false, role: null as string | null };
    }

    const rows = await response.json();
    const profile = Array.isArray(rows) ? rows[0] : null;
    const role = String(profile?.role || '').toLowerCase();
    const status = String(profile?.status || 'active').toLowerCase();

    return {
        allowed: ['owner', 'master_admin', 'admin'].includes(role)
            && status !== 'suspended'
            && (assumesNotBlocked || profile?.is_blocked !== true),
        role: role || null,
        totpEnabled: assumesNotBlocked ? false : profile?.totp_enabled === true,
    };
}

async function resolveControlPlaneAdminAccess(
    req: VercelRequest,
    localSupabaseUrl: string,
    localKey: string | undefined,
    userId: string,
    userEmail?: string | null,
    bearerToken?: string
) {
    if (!isControlPlaneRequest(req) || !localSupabaseUrl || !localKey || (!userId && !userEmail)) {
        return { allowed: false, role: null as string | null };
    }

    try {
        const filters = [
            userId ? `id.eq.${encodeURIComponent(userId)}` : '',
            userEmail ? `email.eq.${encodeURIComponent(String(userEmail).toLowerCase())}` : '',
        ].filter(Boolean);

        return await fetchLocalProfileAccess(localSupabaseUrl, localKey, filters, 'Local admin role', bearerToken);
    } catch (error: any) {
        console.warn(`[Central Proxy] Local admin role lookup exception: ${error?.message || error}`);
        return { allowed: false, role: null as string | null };
    }
}

async function resolveLocalAdminAccess(
    localSupabaseUrl: string,
    localKey: string | undefined,
    userId: string,
    userEmail?: string | null,
    bearerToken?: string
) {
    if (!localSupabaseUrl || !localKey || (!userId && !userEmail)) {
        return { allowed: false, role: null as string | null };
    }

    try {
        const filters = [
            userId ? `id.eq.${encodeURIComponent(userId)}` : '',
            userEmail ? `email.eq.${encodeURIComponent(String(userEmail).toLowerCase())}` : '',
        ].filter(Boolean);

        return await fetchLocalProfileAccess(localSupabaseUrl, localKey, filters, 'Local profile role', bearerToken);
    } catch (error: any) {
        console.warn(`[Central Proxy] Local profile role lookup exception: ${error?.message || error}`);
        return { allowed: false, role: null as string | null };
    }
}

async function resolveCentralPlatformOwnerAccess(
    centralSupabaseUrl: string,
    centralKey: string | undefined,
    userId: string,
    userEmail?: string | null,
    bearerToken?: string,
) {
    if (!centralSupabaseUrl || !centralKey || (!userId && !userEmail)) {
        return { allowed: false, role: null as string | null, totpEnabled: false };
    }

    try {
        const filters = [
            userId ? `id.eq.${encodeURIComponent(userId)}` : '',
            userEmail ? `email.eq.${encodeURIComponent(String(userEmail).toLowerCase())}` : '',
        ].filter(Boolean);
        const profileAccess = await fetchLocalProfileAccess(
            centralSupabaseUrl,
            centralKey,
            filters,
            'Central platform owner role',
            bearerToken,
        );
        const isPlatformRole = ['owner', 'master_admin'].includes(String(profileAccess.role || '').toLowerCase());

        return {
            allowed: profileAccess.allowed && isPlatformRole && profileAccess.totpEnabled === true,
            role: profileAccess.role,
        };
    } catch (error: any) {
        console.warn(`[Central Proxy] Central platform owner lookup exception: ${error?.message || error}`);
        return { allowed: false, role: null as string | null };
    }
}

function shouldForwardAdminSecret(
    endpoint: string,
    method: string | undefined,
    requestBody: Record<string, any>,
    hasOwnerGradeControlPlaneAccess: boolean,
    portalRequest = false,
) {
    const action = requestBody?.action;

    if (endpoint === 'get-license-status') {
        // The Portal must reach Central as its authenticated account holder.
        // Sending the global control-plane proof here makes Central classify
        // the request as an internal lookup and suppress the account's own
        // activation key. Non-Portal installation reads keep their private
        // installation credential through getInstallationTrustScope().
        return !portalRequest;
    }

    if (endpoint === 'create-commercial-license') {
        return true;
    }

    if (TRUSTED_PROXY_ENDPOINTS.has(endpoint)) {
        return true;
    }

    if (endpoint === 'upgrade-intents') {
        return action === 'consume_upgrade_intent'
            || (action === 'list_recent_upgrade_intents' && hasOwnerGradeControlPlaneAccess)
            || (portalRequest && action === 'create_upgrade_intent');
    }

    if (endpoint === 'manage-licenses') {
        if (method === 'GET') return hasOwnerGradeControlPlaneAccess;
        if (CRM_READ_ACTIONS.has(action)) return hasOwnerGradeControlPlaneAccess;
        return MANAGE_LICENSES_OWNER_ACTIONS.has(action)
            || MANAGE_LICENSES_SELF_SERVICE_SECRET_ACTIONS.has(action);
    }

    if (endpoint === 'system-update-runner') {
        return hasOwnerGradeControlPlaneAccess;
    }

    return false;
}

function getInstallationTrustScope(
    req: VercelRequest,
    endpoint: string,
    method: string | undefined,
    requestBody: Record<string, any>,
): CentralInstallationTrustScope | null {
    // Portal requests operate on the authenticated Central user. Attaching the
    // official deployment credential would instead resolve this deployment's
    // license for every Portal account. Customer installations keep their
    // per-installation credential for their own self-service surface.
    const portalRequest = isPortalRequest(req);
    if (endpoint === 'get-license-status' && method === 'GET' && !portalRequest) return 'installation:read';
    if (endpoint === 'manage-user-installations' && method === 'GET' && !portalRequest) return 'installation:self_service';
    if (method !== 'POST') return null;
    if (endpoint === 'generate-install-token' && !portalRequest) return 'installation:self_service';
    if (
        endpoint === 'manage-user-installations'
        && !portalRequest
        && requestBody?.action !== 'issue_installation_trust_credential'
    ) return 'installation:self_service';
    if ((endpoint === 'check-entitlement' || endpoint === 'account-flags') && !portalRequest) return 'installation:read';
    if (
        endpoint === 'upgrade-intents'
        && !portalRequest
        && ['consume_upgrade_intent'].includes(requestBody?.action)
    ) return 'upgrade:intents';
    if (endpoint === 'system-update-runner') return 'system:update';
    return null;
}

export function getSensitiveActionRequirement(
    endpoint: string,
    requestBody: Record<string, any>,
): SensitiveActionPurpose | null {
    if (
        endpoint === 'generate-install-token'
        && (requestBody?.reset_existing === true || requestBody?.emergency_reset === true)
    ) {
        return 'installation_reset';
    }

    if (endpoint === 'manage-user-installations') {
        if (requestBody?.action === 'reset') return 'installation_reset';
        if (requestBody?.action === 'revoke') return 'installation_revoke';
    }

    if (endpoint === 'manage-licenses') {
        if (requestBody?.action === 'reinstall') return 'installation_reset';
        if (requestBody?.action === 'revoke_installation') return 'installation_revoke';
    }

    return null;
}

export function getSensitiveActionAlertMailConfig(
    environment: Record<string, string | undefined> = process.env,
) {
    const apiKey = String(
        environment.CENTRAL_SECURITY_ALERT_RESEND_API_KEY
        || environment.RESEND_API_KEY
        || '',
    ).trim();
    const from = String(
        environment.CENTRAL_SECURITY_ALERT_FROM_EMAIL
        || environment.RESEND_FROM_EMAIL
        || '',
    ).trim();

    // Alert delivery is fail-closed: a partially configured sender is never used.
    return apiKey && from ? { apiKey, from } : { apiKey: '', from: '' };
}

async function queueSensitiveActionAlert(params: {
    recipient: string;
    purpose: SensitiveActionPurpose;
    ipAddress: string | string[] | undefined;
}) {
    if (!params.recipient) return false;

    try {
        // This alert is sent by the Vercel BFF. Its credentials must therefore
        // come from private Vercel variables, never from a Central database row
        // that may not exist even when Central Edge Functions can send e-mail.
        const { apiKey, from } = getSensitiveActionAlertMailConfig();
        if (!apiKey || !from) return false;

        const operation = params.purpose === 'installation_reset' ? 'reset da instalacao' : 'revogacao da instalacao';
        const rawIp = Array.isArray(params.ipAddress) ? params.ipAddress[0] : params.ipAddress;
        const ip = String(rawIp || 'nao disponivel').split(',')[0].trim();
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                from,
                to: [params.recipient],
                subject: 'Alerta de seguranca: operacao destrutiva aprovada',
                text: [
                    `Uma confirmacao 2FA aprovou uma solicitacao de ${operation} no Portal Super Checkout.`,
                    `Origem: ${ip}.`,
                    'A operacao so prossegue apos esta notificacao ser aceita pelo servico de e-mail.',
                    'Se nao foi voce, altere a senha do Portal, preserve o autenticador e revise os eventos de seguranca imediatamente.',
                ].join('\n'),
            }),
        });

        return response.ok;
    } catch (error: any) {
        console.warn('[Central Proxy] Sensitive action alert could not be queued:', error?.message || error);
        return false;
    }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    // CORS Whitelist (Fase 15.1 — substitui wildcard '*')
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    } else {
        res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS[0] || 'https://app.supercheckout.app');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Signature, X-Admin-Timestamp');

    if (req.method === 'OPTIONS') return res.status(200).end();

    // --- 1. Validate endpoint parameter ---
    const endpoint = req.query.endpoint as string;
    if (endpoint === 'pagbank-oauth') {
        return res.status(410).json({ error: 'Gateway retired', code: 'GATEWAY_RETIRED' });
    }
    if (!endpoint || !ALLOWED_ENDPOINTS.includes(endpoint)) {
        return res.status(403).json({ error: 'Endpoint not allowed' });
    }

    const requestBody = getRequestBody(req.body);
    const action = String(requestBody?.action || req.query.action || req.method || '').trim().toLowerCase();

    // --------------------------------------------------------------------------------
    // INTERNAL POSTGREST QUERIES (Bypassing Edge Functions)
    // --------------------------------------------------------------------------------
    if (endpoint === 'public-plans') {
        try {
            const centralSupUrl = getCentralApiUrl().replace('/functions/v1', '');
            const dbKey = process.env.VITE_CENTRAL_SUPABASE_ANON_KEY || process.env.CENTRAL_SUPABASE_ANON_KEY || getCentralSupabaseInvokeKey();
            
            const query = new URLSearchParams({
                select: '*',
                'active': 'eq.true',
            });
            const response = await fetch(`${centralSupUrl}/rest/v1/plans?${query.toString()}`, {
                method: 'GET',
                headers: withCentralDatabaseHeaders(dbKey)
            });
            const responseData = await response.text();
            
            if (!response.ok) {
                return res.status(response.status).json({ error: 'Failed to fetch public plans', details: responseData });
            }
            
            return res.status(200).json(JSON.parse(responseData));
        } catch (error: any) {
            console.error('[Central Proxy] Error fetching public-plans:', error);
            return res.status(500).json({ error: error.message });
        }
    }

    // --------------------------------------------------------------------------------
    // SPECIAL HARDENED FLOWS
    // --------------------------------------------------------------------------------
    const proxyRateLimit = enforceApiRateLimit(req, res, {
        scope: `central_proxy:${endpoint}`,
        identifiers: [
            action,
            typeof requestBody?.email === 'string' ? requestBody.email : null,
            typeof req.query.email === 'string' ? req.query.email : null,
            typeof requestBody?.license_key === 'string' ? requestBody.license_key : null,
        ],
        limit: ['system-update-runner', 'create-commercial-license', 'manage-licenses'].includes(endpoint) ? 30 : 80,
        windowMs: 15 * 60 * 1000,
    });
    if (!proxyRateLimit.allowed) {
        return res.status(429).json({ error: 'Too many requests' });
    }

    if (
        endpoint === 'upgrade-intents'
        && requestBody?.action === 'list_recent_upgrade_intents'
        && !isControlPlaneRequest(req)
    ) {
        return res.status(403).json({ error: 'Operation restricted to the Super Checkout control plane' });
    }

    // --- 2. Validate required env vars ---
    const centralApiUrl = getCentralApiUrl();
    let controlPlaneHmacKey: string | null = null;
    try {
        controlPlaneHmacKey = getCentralControlPlaneHmacKey();
    } catch (error: any) {
        console.error(`[Central Proxy] Invalid CENTRAL_CONTROL_PLANE_HMAC_KEY: ${error?.message || error}`);
        return res.status(500).json({ error: 'Server configuration error: invalid control-plane HMAC key.' });
    }
    const centralInvokeKeyEnv = getCentralSupabaseInvokeKey();
    if (!centralApiUrl || !centralInvokeKeyEnv) {
        console.error('[Central Proxy] Missing CENTRAL_API_URL or CENTRAL_SUPABASE_SECRET_KEY/CENTRAL_SUPABASE_PUBLISHABLE_KEY');
        return res.status(500).json({ error: 'Server configuration error' });
    }

    if (endpoint === 'request-activation-link' || endpoint === 'request-recovery-link') {
        if (req.method !== 'POST') {
            return res.status(405).json({ error: 'Method not allowed' });
        }

        const { response, responseData } = await fetchCentralWithInvokeKeyFallback({
            endpoint,
            primaryApiUrl: centralApiUrl,
            primaryInvokeKey: centralInvokeKeyEnv,
            fetchOptions: {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            },
        });
        if (isCentralApiKeyFailure(responseData)) {
            return centralApiKeyFailureResponse(endpoint, res);
        }
        const contentType = response.headers.get('content-type');
        if (contentType) {
            res.setHeader('Content-Type', contentType);
        }
        return res.status(response.status).send(responseData);
    }

    // --- 3. Validate JWT ---
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const jwt = authHeader.replace('Bearer ', '');

    try {
        let user: any = null;
        const localSupabaseUrl = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || getDevFallback(DEV_LOCAL_SUPABASE_URL);
        const localAnonKey =
            process.env.SUPABASE_PUBLISHABLE_KEY
            || process.env.VITE_SUPABASE_PUBLISHABLE_KEY
            || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
            || process.env.VITE_SUPABASE_ANON_KEY
            || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        const localServiceKey =
            process.env.SUPABASE_SECRET_KEY
            || process.env.SUPABASE_SECRET_KEY_NEW
            || process.env.SUPABASE_SERVICE_ROLE_KEY
            || process.env.SUPABASE_SERVICE_ROLE_KEY_NEW;
        const centralSupUrl =
            process.env.CENTRAL_SUPABASE_URL
            || process.env.VITE_CENTRAL_SUPABASE_URL
            || process.env.NEXT_PUBLIC_CENTRAL_SUPABASE_URL
            || centralApiUrl.replace('/functions/v1', '')
            || OFFICIAL_CENTRAL_SUPABASE_URL
            || getDevFallback(DEV_CENTRAL_SUPABASE_URL);
        const centralInvokeKey = centralInvokeKeyEnv;
        const centralServiceKey =
            process.env.CENTRAL_SUPABASE_SECRET_KEY
            || process.env.CENTRAL_SUPABASE_SECRET_KEY_NEW
            || process.env.CENTRAL_SUPABASE_SERVICE_ROLE_KEY
            || process.env.CENTRAL_SUPABASE_SERVICE_ROLE_KEY_NEW;

        const validationTargets = [
            { label: 'local-service-role', url: localSupabaseUrl, key: localServiceKey },
            { label: 'local-anon', url: localSupabaseUrl, key: localAnonKey },
            { label: 'central-service-role', url: centralSupUrl, key: centralServiceKey },
            { label: 'central-invoke-key', url: centralSupUrl, key: centralInvokeKey },
            { label: 'central-official-anon', url: OFFICIAL_CENTRAL_SUPABASE_URL, key: OFFICIAL_CENTRAL_SUPABASE_PUBLISHABLE_KEY },
        ].filter((target) => target.url && target.key);

        for (const target of validationTargets) {
            const validatedUser = await validateJwtWithSupabase(
                target.url as string,
                target.key as string,
                jwt,
                target.label
            );

            if (validatedUser) {
                user = validatedUser;
                break;
            }
        }

        if (!user) {
            console.warn('[Central Proxy] JWT validation failed across all environments');
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        // --- 4. Verify Roles & Granular Permissions ---
        const userEmail = user.email ? user.email.toLowerCase() : '';
        const maskedUserEmail = maskEmail(user.email);
        const localAdminAccess = await resolveLocalAdminAccess(
            localSupabaseUrl as string,
            localAnonKey || localServiceKey,
            user.id,
            userEmail,
            jwt
        );
        const controlPlaneAdminAccess = await resolveControlPlaneAdminAccess(
            req,
            localSupabaseUrl as string,
            localAnonKey || localServiceKey,
            user.id,
            userEmail,
            jwt
        );
        const centralPlatformOwnerAccess = await resolveCentralPlatformOwnerAccess(
            centralSupUrl as string,
            centralServiceKey || centralInvokeKey,
            user.id,
            userEmail,
            jwt,
        );
        const isVerifiedPlatformOwner = isSystemOwnerEmail(userEmail) && centralPlatformOwnerAccess.allowed;
        const hasLocalAdminAccess = localAdminAccess.allowed;
        const hasSystemOwnerControlPlaneAccess = isControlPlaneRequest(req) && isVerifiedPlatformOwner;
        const hasControlPlaneAdminAccess = controlPlaneAdminAccess.allowed || hasSystemOwnerControlPlaneAccess;
        const controlPlaneAdminRole = hasSystemOwnerControlPlaneAccess ? 'master_admin' : (controlPlaneAdminAccess.role || '');
        const canCreateCommercialLicense = hasSystemOwnerControlPlaneAccess;
        const hasOwnerGradeControlPlaneAccess = hasSystemOwnerControlPlaneAccess;

        if (endpoint === 'manage-user-installations' && action === 'issue_installation_trust_credential') {
            if (req.method !== 'POST' || !hasLocalAdminAccess) {
                console.warn(`[Central Proxy] Blocked installation trust migration attempt by ${maskedUserEmail}`);
                return res.status(403).json({ error: 'Insufficient permissions' });
            }

            try {
                if (getCentralInstallationTrustConfig()) {
                    return res.status(409).json({
                        error: 'This installation already uses a private Central credential. Use the documented rotation process instead.',
                    });
                }
            } catch (error: any) {
                console.error(`[Central Proxy] Invalid Central installation trust configuration: ${error?.message || error}`);
                return res.status(500).json({ error: 'Server configuration error: invalid Central installation trust credentials.' });
            }
        }

        if (endpoint === 'create-commercial-license') {
            if (req.method !== 'POST') {
                return res.status(405).json({ error: 'Method not allowed' });
            }

            if (!isControlPlaneRequest(req) || requestBody?.source !== 'manual_admin' || !canCreateCommercialLicense) {
                console.warn(`[Central Proxy] Blocked commercial license creation attempt by ${maskedUserEmail}`);
                return res.status(403).json({ error: 'Insufficient permissions' });
            }
        }

        if (endpoint === 'manage-licenses') {
            const action = requestBody?.action;
            const isGlobalRead = req.method === 'GET' && !requestBody?.action;
            const isOwnerOnlyAction = action ? MANAGE_LICENSES_OWNER_ACTIONS.has(action) : false;

            if ((isGlobalRead || isOwnerOnlyAction) && !hasOwnerGradeControlPlaneAccess) {
                console.warn(`[Central Proxy] Blocked non-owner global license operation by ${maskedUserEmail}: ${action || 'GET'}`);
                return res.status(403).json({ error: 'Insufficient permissions' });
            }
        }

        if (endpoint === 'system-update-runner') {
            const action = requestBody?.action;
            if (req.method !== 'POST' || !['test', 'sync', 'rollback'].includes(action)) {
                return res.status(400).json({ error: 'Invalid update runner request' });
            }

            if (!hasLocalAdminAccess && !hasControlPlaneAdminAccess) {
                console.warn(`[Central Proxy] Blocked update runner attempt by ${maskedUserEmail}`);
                return res.status(403).json({ error: 'Insufficient permissions' });
            }
        }

        if (endpoint === 'upgrade-intents') {
            const action = requestBody?.action;
            if (['consume_upgrade_intent', 'list_recent_upgrade_intents'].includes(action) && !hasOwnerGradeControlPlaneAccess) {
                console.warn(`[Central Proxy] Blocked privileged upgrade-intents action by ${maskedUserEmail}: ${action}`);
                return res.status(403).json({ error: 'Insufficient permissions' });
            }
        }

        // Resolve the platform owner only after validating the caller JWT. The
        // server allowlist remains authoritative, with the user's own verified
        // Central profile as a resilient fallback for local and recovery flows.
        // No client-supplied role is accepted here.
        if (endpoint === 'account-flags' && action === 'get_platform_identity') {
            const officialSurface = isControlPlaneRequest(req) || isPortalRequest(req);
            if (!officialSurface) {
                return res.status(403).json({ error: 'Platform identity is only available on the official control plane.' });
            }

            return res.status(200).json({
                success: true,
                is_platform_owner: isVerifiedPlatformOwner,
                display_role: isVerifiedPlatformOwner ? 'platform_owner' : 'account_holder',
            });
        }

        if (endpoint === 'get-license-status') {
            const targetEmailRaw = req.method === 'GET' ? req.query?.email : requestBody?.email;
            const targetEmail = typeof targetEmailRaw === 'string' ? targetEmailRaw.toLowerCase() : '';
            if (targetEmail && targetEmail !== userEmail && !hasSystemOwnerControlPlaneAccess) {
                console.warn(`[Central Proxy] Blocked cross-account license status lookup by ${maskedUserEmail}`);
                return res.status(403).json({ error: 'Insufficient permissions or email mismatch' });
            }
        }

        if (!hasLocalAdminAccess && !hasControlPlaneAdminAccess) {
            let isAllowed = false;

            if (endpoint === 'get-license-status') {
                const targetEmail = req.method === 'GET' ? req.query?.email : requestBody?.email;
                if (!targetEmail || (typeof targetEmail === 'string' && targetEmail.toLowerCase() === userEmail)) {
                    isAllowed = true;
                }
            } else if (endpoint === 'manage-licenses') {
                const action = requestBody?.action;
                const allowedActions = [
                    'generate_token',
                    'reinstall',
                    'revoke_installation',
                    'get_license_features',
                    ...CRM_READ_ACTIONS
                ];

                if (allowedActions.includes(action)) {
                    // Se a ação exige email, deve ser o dele
                    if (!requestBody?.email || requestBody.email.toLowerCase() === userEmail) {
                        isAllowed = true;
                    }
                }
            } else if (endpoint === 'manage-user-installations') {
                const targetEmail = req.method === 'GET' ? req.query?.email : requestBody?.email;
                if (!targetEmail || (typeof targetEmail === 'string' && targetEmail.toLowerCase() === userEmail)) {
                    isAllowed = true;
                }
            } else if (endpoint === 'activate-free-license') {
                isAllowed = true;
            } else if (endpoint === 'generate-install-token') {
                isAllowed = true; // JWT is validated. Edge function will also verify if the user actually owns the license being requested.
            } else if (endpoint === 'account-flags') {
                isAllowed = true;
            } else if (endpoint === 'check-entitlement') {
                const action = requestBody?.action;
                if (!action || ['resolve_all', 'check'].includes(action) || requestBody?.resource || requestBody?.feature) {
                    isAllowed = true;
                }
            } else if (endpoint === 'upgrade-intents') {
                const action = requestBody?.action;
                if (action === 'create_upgrade_intent') {
                    isAllowed = true;
                }
            } else if (endpoint === 'create-passport-ticket') {
                const targetEmail = requestBody?.email;
                if (!targetEmail || String(targetEmail).toLowerCase() === userEmail) {
                    isAllowed = true;
                }
            } else if (endpoint === 'service-orders') {
                isAllowed = req.method === 'POST' && PORTAL_SERVICE_ORDER_ACTIONS.has(String(requestBody?.action || ''));
            }

            if (!isAllowed) {
                console.warn(`[Central Proxy] Forbidden access attempt by ${maskedUserEmail} on ${endpoint} action ${requestBody?.action}`);
                return res.status(403).json({ error: 'Insufficient permissions or email mismatch' });
            }
        }

        const sensitiveActionPurpose = getSensitiveActionRequirement(endpoint, requestBody);
        if (sensitiveActionPurpose) {
            const approval = String(requestBody?.sensitive_action_token || '').trim();
            if (!approval) {
                await recordSensitiveActionAudit({
                    req,
                    eventType: 'sensitive_action_approval_missing',
                    severity: 'WARNING',
                    actorUserId: user.id,
                    purpose: sensitiveActionPurpose,
                });
                return res.status(403).json({
                    error: 'Confirmação de 2FA recente obrigatória para resetar ou revogar uma instalação.',
                });
            }

            const approvalOutcome = await consumeSensitiveActionApproval({
                req,
                approval,
                actorUserId: user.id,
                purpose: sensitiveActionPurpose,
                endpoint,
            });
            if (approvalOutcome !== 'consumed') {
                return res.status(403).json({
                    error: 'A confirmação de 2FA expirou, já foi usada ou não corresponde a esta ação.',
                });
            }

            const alertQueued = await queueSensitiveActionAlert({
                recipient: userEmail,
                purpose: sensitiveActionPurpose,
                ipAddress: req.headers['x-forwarded-for'],
            });
            await recordSensitiveActionAudit({
                req,
                eventType: alertQueued ? 'sensitive_action_alert_queued' : 'sensitive_action_alert_failed',
                severity: alertQueued ? 'INFO' : 'CRITICAL',
                actorUserId: user.id,
                purpose: sensitiveActionPurpose,
            });
            if (!alertQueued) {
                return res.status(503).json({
                    error: 'A notificacao de seguranca nao pode ser enviada. A instalacao nao foi alterada.',
                });
            }

            // The opaque approval is consumed locally and must never be forwarded to Central.
            delete requestBody.sensitive_action_token;
        }

        const shouldSendAdminSecret = shouldForwardAdminSecret(
            endpoint,
            req.method,
            requestBody,
            hasOwnerGradeControlPlaneAccess,
            isPortalRequest(req),
        );
        const requiresHmac = requiresControlPlaneHmac(endpoint, requestBody, isPortalRequest(req));

        const installationTrustScope = getInstallationTrustScope(req, endpoint, req.method, requestBody);
        let installationTrustConfig: CentralInstallationTrustConfig | null = null;
        let serverInstallationContext: ServerInstallationContext | null = null;

        if (installationTrustScope) {
            try {
                installationTrustConfig = getCentralInstallationTrustConfig();
                if (installationTrustConfig) {
                    serverInstallationContext = await resolveServerInstallationContext();
                    if (!serverInstallationContext || serverInstallationContext.installationId !== installationTrustConfig.installationId) {
                        throw new Error('The Central installation identity does not match this deployment.');
                    }
                }
            } catch (error: any) {
                console.error(`[Central Proxy] Invalid per-installation trust configuration: ${error?.message || error}`);
                return res.status(500).json({ error: 'Server configuration error: invalid Central installation trust credentials.' });
            }
        }

        // Every endpoint covered by an installation-trust scope must use the
        // private credential. Falling back to a global secret here would let a
        // client installation keep the legacy trust boundary indefinitely.
        if (installationTrustScope && !installationTrustConfig) {
            console.error(`[Central Proxy] Missing private installation credential for ${endpoint}`);
            return res.status(503).json({
                error: 'Server configuration error: missing private Central installation credential.',
            });
        }

        if (requiresHmac && !controlPlaneHmacKey) {
            console.error(`[Central Proxy] Missing CENTRAL_CONTROL_PLANE_HMAC_KEY for migrated endpoint ${endpoint}`);
            return res.status(503).json({
                error: 'Server configuration error: missing control-plane HMAC key.',
            });
        }

        if (shouldSendAdminSecret && !installationTrustScope && !controlPlaneHmacKey) {
            console.error(`[Central Proxy] Missing control-plane trust configuration for endpoint ${endpoint}`);
            return res.status(500).json({
                error: 'Server configuration error: missing control-plane HMAC configuration.',
            });
        }

        if (endpoint === 'activate-free-license') {
            const centralDbKey = centralServiceKey || centralInvokeKey;
            if (!centralDbKey) {
                console.error('[Central Proxy] Missing Central database secret key for activate-free-license');
                return res.status(500).json({ error: 'Server configuration error' });
            }

            try {
                const result = await activateFreeLicenseDirect({
                    centralSupUrl: centralSupUrl as string,
                    dbKey: centralDbKey,
                    user,
                    requestBody,
                });

                return res.status(result.status).json(result.payload);
            } catch (error: any) {
                const message = String(error?.message || error || '');
                console.error(`[Central Proxy] Direct free license activation failed: ${message}`);
                if (isCentralApiKeyFailure(message)) {
                    return centralApiKeyFailureResponse(endpoint, res);
                }

                return res.status(400).json({ error: 'Unable to activate free license' });
            }
        }

        // --- 5. Build target URL ---
        // Remove the endpoint from query params, keep the rest as-is
        const queryParams = new URLSearchParams();
        for (const [key, value] of Object.entries(req.query)) {
            if (
                key !== 'endpoint'
                && key !== 'user_id'
                && key !== '_user_id'
                && key !== '_user_email'
                && typeof value === 'string'
            ) {
                queryParams.set(key, value);
            }
        }

        if (req.method === 'GET' && ['get-license-status', 'manage-user-installations'].includes(endpoint)) {
            queryParams.set('user_id', user.id);
            if (user.email) {
                queryParams.set('email', user.email);
            }
        }

        const queryString = queryParams.toString();

        // --- 6. Forward request to Central with secret ---
        const forwardHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
        };

        if (
            endpoint === 'get-license-status'
            || endpoint === 'manage-user-installations'
            || endpoint === 'generate-install-token'
            || endpoint === 'check-entitlement'
            || endpoint === 'service-orders'
        ) {
            // The Central function validates this token and ignores any
            // user_id/email supplied by the browser unless a trusted
            // installation or control-plane proof is present.
            // The pre-installation Portal flow has no installation HMAC yet,
            // so generate-install-token and check-entitlement must receive
            // the authenticated Central JWT as well. Without that token,
            // check-entitlement cannot resolve the Portal account and the
            // Central Function correctly returns 401.
            forwardHeaders.Authorization = `Bearer ${jwt}`;
        }

        const fetchOptions: RequestInit = {
            method: req.method || 'GET',
            headers: forwardHeaders,
        };

        // Forward body for POST/PUT/PATCH
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            try {
                const bodyObj = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
                // A step-up approval is valid only at this BFF and must never leave the installation.
                delete bodyObj.sensitive_action_token;
                // Inject verified user identity (trusted by proxy)
                bodyObj._user_id = user.id;
                bodyObj._user_email = user.email;
                bodyObj._user_name = user.user_metadata?.full_name || user.email;

                if (endpoint === 'manage-user-installations' || endpoint === 'get-license-status') {
                    bodyObj.user_id = user.id;
                    bodyObj.email = user.email;
                }

                if (
                    endpoint === 'manage-user-installations'
                    && bodyObj.action === 'issue_installation_trust_credential'
                ) {
                    const issuanceContext = await resolveServerInstallationContext();
                    if (!issuanceContext) {
                        return res.status(500).json({ error: 'Server configuration error: active installation context is unavailable.' });
                    }

                    bodyObj.installation_id = issuanceContext.installationId;
                    bodyObj.current_domain = getRequestDomain(req);
                }

                if (endpoint === 'create-commercial-license') {
                    bodyObj._proxy_authenticated = true;
                    bodyObj._actor_role = controlPlaneAdminRole;
                }

                if (
                    endpoint === 'system-update-runner'
                    || endpoint === 'check-entitlement'
                    || endpoint === 'pagbank-oauth'
                    || (endpoint === 'manage-licenses' && CRM_READ_ACTIONS.has(bodyObj.action))
                    || (endpoint === 'upgrade-intents' && bodyObj.action === 'create_upgrade_intent' && !isPortalRequest(req))
                ) {
                    const serverLicenseKey = serverInstallationContext?.licenseKey || await resolveServerLicenseKey();
                    if (!serverLicenseKey) {
                        return res.status(500).json({ error: 'Server configuration error: missing LICENSE_KEY' });
                    }

                    bodyObj.license_key = serverLicenseKey;
                    bodyObj.current_domain = getRequestDomain(req, bodyObj.current_domain);
                    // This value is obtained server-side and covered by installation HMAC.
                    // A browser-provided value must never survive this assignment.
                    if (endpoint === 'system-update-runner') {
                        delete bodyObj.verified_db_schema;
                        if (runtimeProvider(req) === 'netlify' && bodyObj.action === 'sync') {
                            bodyObj.verified_db_schema = await readVerifiedUpdateSchema();
                        }
                    }
                    if (endpoint === 'pagbank-oauth') {
                        bodyObj.target_origin = getRequestOrigin(req, bodyObj.target_origin);
                    }
                    bodyObj.proxy_authenticated = true;
                }

                fetchOptions.body = JSON.stringify(bodyObj);
            } catch (e) {
                if (endpoint === 'system-update-runner') return res.status(503).json({ error: 'Não foi possível verificar o banco desta instalação.' });
                fetchOptions.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
            }
        }

        if (installationTrustConfig && installationTrustScope) {
            const rawBody = typeof fetchOptions.body === 'string' ? fetchOptions.body : '';
            Object.assign(forwardHeaders, buildCentralInstallationTrustHeaders({
                config: installationTrustConfig,
                method: req.method || 'POST',
                endpoint,
                rawBody,
            }));
        } else if (shouldSendAdminSecret && controlPlaneHmacKey) {
            const rawBody = typeof fetchOptions.body === 'string' ? fetchOptions.body : '';
            Object.assign(forwardHeaders, buildCentralControlPlaneTrustHeaders({
                key: controlPlaneHmacKey,
                method: req.method || 'POST',
                endpoint,
                rawBody,
                queryString,
            }));
        }

        const { response, responseData } = await fetchCentralWithInvokeKeyFallback({
            endpoint,
            primaryApiUrl: centralApiUrl,
            primaryInvokeKey: centralInvokeKey,
            fetchOptions,
            queryString,
        });

        if (isCentralApiKeyFailure(responseData)) {
            return centralApiKeyFailureResponse(endpoint, res);
        }

        if (endpoint === 'system-update-runner' && response.status === 401) {
            const centralPayload = (() => {
                try {
                    return JSON.parse(responseData);
                } catch {
                    return {};
                }
            })();
            const centralError = String(centralPayload?.error || centralPayload?.message || responseData || '');

            if (/unauthorized/i.test(centralError)) {
                console.error('[Central Proxy] system-update-runner rejected the installation HMAC credential. Check CENTRAL_INSTALLATION_* in the installation Vercel project and the Central trust records.');
                return res.status(502).json({
                    success: false,
                    code: 'CENTRAL_AUTH_FAILED',
                    error: 'Central authentication failed.'
                });
            }
        }

        if (endpoint === 'upgrade-intents') {
            console.error('[Central Proxy] DEBUG TICKET: -> Request to Central upgrade-intents Edge Function:', {
                endpoint: endpoint,
                method: fetchOptions.method,
                headers: fetchOptions.headers,
                body: typeof fetchOptions.body === 'string' ? JSON.parse(fetchOptions.body) : fetchOptions.body,
            });
            console.error('[Central Proxy] DEBUG TICKET: <- Response from Central upgrade-intents Edge Function:', {
                status: response.status,
                headers: Object.fromEntries(response.headers.entries()),
                body: responseData,
            });
        }

        // --- 7. Return Central's response ---
        res.status(response.status);
        
        // Forward content-type
        const contentType = response.headers.get('content-type');
        if (contentType) {
            res.setHeader('Content-Type', contentType);
        }
        
        return res.send(responseData);

    } catch (error: any) {
        console.error('[Central Proxy] Fatal Error:', error.message);
        return res.status(500).json({ error: 'Internal proxy error' });
    }
}
