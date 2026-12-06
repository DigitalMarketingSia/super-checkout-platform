import type { LegacyQueryValue } from './http/netlify-legacy-bridge';

export const NETLIFY_CONTROLLERS = [
  'admin',
  'auth',
  'central-proxy',
  'config',
  'domains',
  'installer',
  'licenses',
  'payments',
  'security',
  'stripe',
  'system',
  'upsell-eligibility',
] as const;

export type NetlifyController = (typeof NETLIFY_CONTROLLERS)[number];

export type NetlifyApiRoute = {
  controller: NetlifyController;
  expectsRawBody: boolean;
  query: Record<string, LegacyQueryValue>;
};

const DIRECT_CONTROLLER_PATHS: Record<string, NetlifyController> = {
  '/api/admin': 'admin',
  '/api/auth': 'auth',
  '/api/central-proxy': 'central-proxy',
  '/api/config': 'config',
  '/api/domains': 'domains',
  '/api/installer': 'installer',
  '/api/licenses': 'licenses',
  '/api/payments': 'payments',
  '/api/security': 'security',
  '/api/stripe': 'stripe',
  '/api/system': 'system',
  '/api/upsell-eligibility': 'upsell-eligibility',
};

const REWRITTEN_PATHS: Record<string, { controller: NetlifyController; query: Record<string, string> }> = {
  '/api/check-status': { controller: 'system', query: { action: 'check-status' } },
  '/api/health': { controller: 'system', query: { action: 'health' } },
  '/api/platform-email-dispatcher': { controller: 'system', query: { action: 'platform-email-dispatcher' } },
  '/api/auth/login': { controller: 'auth', query: { route: 'login' } },
  '/api/auth/register': { controller: 'auth', query: { route: 'register' } },
  '/api/auth/2fa': { controller: 'auth', query: { route: '2fa' } },
  '/api/auth/security-event': { controller: 'auth', query: { route: 'security-event' } },
  '/api/proxy': { controller: 'system', query: { action: 'proxy' } },
  '/api/send-email': { controller: 'system', query: { action: 'send-email' } },
  '/api/platform-email': { controller: 'system', query: { action: 'platform-email' } },
  '/api/platform-email-templates': { controller: 'system', query: { action: 'platform-email-templates' } },
  '/api/setup-admin': { controller: 'installer', query: { action: 'setup-admin' } },
  '/api/licenses/validate': { controller: 'licenses', query: { action: 'validate' } },
  '/api/stripe/create-payment-intent': { controller: 'payments', query: { action: 'create-payment-intent' } },
};

const toQueryRecord = (url: URL): Record<string, LegacyQueryValue> => {
  const query: Record<string, LegacyQueryValue> = {};

  for (const [key, value] of url.searchParams.entries()) {
    const current = query[key];
    if (current === undefined) {
      query[key] = value;
    } else if (Array.isArray(current)) {
      current.push(value);
    } else {
      query[key] = [current, value];
    }
  }

  return query;
};

const withRouteQuery = (
  url: URL,
  controller: NetlifyController,
  routeQuery: Record<string, string> = {},
): NetlifyApiRoute => ({
  controller,
  expectsRawBody: controller === 'stripe',
  query: { ...toQueryRecord(url), ...routeQuery },
});

export function resolveNetlifyApiRoute(url: URL): NetlifyApiRoute | null {
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  const directController = DIRECT_CONTROLLER_PATHS[path];
  if (directController) return withRouteQuery(url, directController);

  const rewritten = REWRITTEN_PATHS[path];
  if (rewritten) return withRouteQuery(url, rewritten.controller, rewritten.query);

  const routePatterns: Array<{ pattern: RegExp; controller: NetlifyController; queryKey: string }> = [
    { pattern: /^\/api\/admin\/([^/]+)$/, controller: 'admin', queryKey: 'action' },
    { pattern: /^\/api\/domains\/([^/]+)$/, controller: 'domains', queryKey: 'action' },
    { pattern: /^\/api\/installer\/([^/]+)$/, controller: 'installer', queryKey: 'action' },
    { pattern: /^\/api\/security\/([^/]+)$/, controller: 'security', queryKey: 'action' },
    { pattern: /^\/api\/central\/([^/]+)$/, controller: 'central-proxy', queryKey: 'endpoint' },
    { pattern: /^\/api\/webhooks\/([^/]+)$/, controller: 'stripe', queryKey: 'action' },
  ];

  for (const route of routePatterns) {
    const match = path.match(route.pattern);
    if (match) {
      return withRouteQuery(url, route.controller, {
        [route.queryKey]: decodeURIComponent(match[1]),
      });
    }
  }

  return null;
}
