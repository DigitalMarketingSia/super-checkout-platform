import adminHandler from '../../../api/admin.js';
import authHandler from '../../../api/auth.js';
import centralProxyHandler from '../../../api/central-proxy.js';
import configHandler from '../../../api/config.js';
import domainsHandler from '../../../api/domains.js';
import installerHandler from '../../../api/installer.js';
import licensesHandler from '../../../api/licenses.js';
import paymentsHandler from '../../../api/payments.js';
import securityHandler from '../../../api/security.js';
import stripeHandler from '../../../api/stripe.js';
import systemHandler from '../../../api/system.js';
import upsellEligibilityHandler from '../../../api/upsell-eligibility.js';
import {
  executeVercelCompatibleHandler,
  type NetlifyRequestContext,
  type VercelCompatibleHandler,
} from './http/netlify-legacy-bridge';
import { applyNetlifyResponseSecurity } from './http/netlify-response-security';
import {
  resolveNetlifyApiRoute,
  type NetlifyController,
} from './netlify-route-contract';

const CONTROLLER_HANDLERS: Record<NetlifyController, VercelCompatibleHandler> = {
  admin: adminHandler as unknown as VercelCompatibleHandler,
  auth: authHandler as unknown as VercelCompatibleHandler,
  'central-proxy': centralProxyHandler as unknown as VercelCompatibleHandler,
  config: configHandler as unknown as VercelCompatibleHandler,
  domains: domainsHandler as unknown as VercelCompatibleHandler,
  installer: installerHandler as unknown as VercelCompatibleHandler,
  licenses: licensesHandler as unknown as VercelCompatibleHandler,
  payments: paymentsHandler as unknown as VercelCompatibleHandler,
  security: securityHandler as unknown as VercelCompatibleHandler,
  stripe: stripeHandler as unknown as VercelCompatibleHandler,
  system: systemHandler as unknown as VercelCompatibleHandler,
  'upsell-eligibility': upsellEligibilityHandler as unknown as VercelCompatibleHandler,
};

export async function handleNetlifyApiRequest(
  request: Request,
  context: NetlifyRequestContext = {},
): Promise<Response> {
  const route = resolveNetlifyApiRoute(new URL(request.url));
  if (!route) {
    return applyNetlifyResponseSecurity(new Response(
      JSON.stringify({ error: 'API route not found' }),
      {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      },
    ));
  }

  return executeVercelCompatibleHandler(
    request,
    context,
    CONTROLLER_HANDLERS[route.controller],
    { rawBody: route.expectsRawBody, query: route.query },
  );
}
