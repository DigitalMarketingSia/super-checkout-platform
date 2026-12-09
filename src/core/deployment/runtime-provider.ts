import type { VercelRequest } from '@vercel/node';

// A request header is client-controlled on Vercel. Only the Netlify adapter
// may attach this in-process marker after constructing the legacy request.
export const NETLIFY_RUNTIME = Symbol.for('super-checkout.netlify-runtime');

export function runtimeProvider(req: VercelRequest): 'netlify' | 'vercel' {
  return (req as unknown as Record<symbol, unknown>)[NETLIFY_RUNTIME] === true ? 'netlify' : 'vercel';
}
