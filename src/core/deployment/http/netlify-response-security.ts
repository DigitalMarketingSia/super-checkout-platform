const NETLIFY_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'X-DNS-Prefetch-Control': 'on',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://sdk.mercadopago.com https://js.stripe.com https://www.paypal.com https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://challenges.cloudflare.com; script-src-elem 'self' 'unsafe-inline' https://sdk.mercadopago.com https://js.stripe.com https://www.paypal.com https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://challenges.cloudflare.com; script-src-attr 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.mercadopago.com https://api.stripe.com https://*.paypal.com https://api.resend.com https://api.vercel.com https://api.github.com https://www.google-analytics.com https://stats.g.doubleclick.net https://challenges.cloudflare.com; frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://www.paypal.com https://*.paypal.com https://www.googletagmanager.com https://www.youtube.com https://www.youtube-nocookie.com https://challenges.cloudflare.com; media-src 'self' blob: data: https:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests; report-uri /api/security/csp-report; report-to csp-endpoint",
  'Reporting-Endpoints': 'csp-endpoint="/api/security/csp-report"',
  'Report-To': '{"group":"csp-endpoint","max_age":10886400,"endpoints":[{"url":"/api/security/csp-report"}],"include_subdomains":true}',
};

export function applyNetlifyResponseSecurity(response: Response): Response {
  const headers = new Headers(response.headers);

  for (const [key, value] of Object.entries(NETLIFY_SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export { NETLIFY_SECURITY_HEADERS };
