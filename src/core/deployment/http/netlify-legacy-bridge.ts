import { Buffer } from 'node:buffer';
import { Readable } from 'node:stream';
import { NETLIFY_RUNTIME } from '../runtime-provider.js';
import { applyNetlifyResponseSecurity } from './netlify-response-security';

export type LegacyQueryValue = string | string[];

export type VercelCompatibleRequest = Readable & {
  body?: unknown;
  cookies: Record<string, string>;
  headers: Record<string, string | string[] | undefined>;
  method?: string;
  query: Record<string, LegacyQueryValue>;
  socket: { remoteAddress?: string };
  url?: string;
};

export type VercelCompatibleHandler = (
  request: VercelCompatibleRequest,
  response: LegacyResponseCapture,
) => unknown | Promise<unknown>;

export type NetlifyRequestContext = {
  ip?: string;
};

export type BridgeRequestOptions = {
  query?: Record<string, LegacyQueryValue>;
  rawBody?: boolean;
};

type HeaderValue = string | number | readonly string[];

const parseCookies = (header: string | undefined): Record<string, string> => {
  if (!header) return {};

  return header.split(';').reduce<Record<string, string>>((cookies, part) => {
    const separator = part.indexOf('=');
    if (separator < 1) return cookies;

    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!key) return cookies;

    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
    return cookies;
  }, {});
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

const toNodeHeaders = (request: Request, url: URL, context: NetlifyRequestContext) => {
  const headers: Record<string, string | string[] | undefined> = {};

  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  headers.host = url.host;
  headers['x-forwarded-host'] = url.host;
  headers['x-forwarded-proto'] = url.protocol.replace(/:$/, '');
  if (!headers['x-forwarded-for'] && context.ip) headers['x-forwarded-for'] = context.ip;

  // This value is set by the trusted adapter, after client headers are copied.
  headers['x-super-checkout-runtime'] = 'netlify';
  return headers;
};

const parseStandardBody = (rawBody: Buffer, contentType: string | undefined): unknown => {
  if (rawBody.length === 0) return {};

  const text = rawBody.toString('utf8');
  if (String(contentType || '').toLowerCase().includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return rawBody;
    }
  }

  return text;
};

export async function createVercelCompatibleRequest(
  request: Request,
  context: NetlifyRequestContext = {},
  options: BridgeRequestOptions = {},
): Promise<VercelCompatibleRequest> {
  const url = new URL(request.url);
  const headers = toNodeHeaders(request, url, context);
  const rawBody = Buffer.from(await request.arrayBuffer());
  const stream = Readable.from(rawBody.length > 0 ? [rawBody] : []);
  const legacyRequest = stream as VercelCompatibleRequest;
  Object.defineProperty(legacyRequest, NETLIFY_RUNTIME, { value: true });

  legacyRequest.method = request.method;
  legacyRequest.url = url.pathname + url.search;
  legacyRequest.headers = headers;
  legacyRequest.query = { ...toQueryRecord(url), ...(options.query || {}) };
  legacyRequest.cookies = parseCookies(typeof headers.cookie === 'string' ? headers.cookie : undefined);
  legacyRequest.socket = {
    remoteAddress: context.ip
      || (typeof headers['x-forwarded-for'] === 'string' ? headers['x-forwarded-for'].split(',')[0].trim() : undefined),
  };
  legacyRequest.body = options.rawBody
    ? undefined
    : parseStandardBody(rawBody, typeof headers['content-type'] === 'string' ? headers['content-type'] : undefined);

  return legacyRequest;
}

export class LegacyResponseCapture {
  private readonly headerValues = new Map<string, { name: string; value: HeaderValue }>();
  private readonly chunks: Buffer[] = [];
  private ended = false;
  statusCode = 200;

  status(code: number) {
    this.statusCode = code;
    return this;
  }

  setHeader(name: string, value: HeaderValue) {
    this.headerValues.set(name.toLowerCase(), { name, value });
    return this;
  }

  getHeader(name: string) {
    return this.headerValues.get(name.toLowerCase())?.value;
  }

  removeHeader(name: string) {
    this.headerValues.delete(name.toLowerCase());
  }

  write(chunk: unknown) {
    if (chunk !== undefined && chunk !== null) {
      this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return true;
  }

  end(chunk?: unknown) {
    if (chunk !== undefined && chunk !== null) this.write(chunk);
    this.ended = true;
    return this;
  }

  send(payload?: unknown) {
    if (payload !== null && typeof payload === 'object' && !Buffer.isBuffer(payload)) {
      if (!this.getHeader('Content-Type')) this.setHeader('Content-Type', 'application/json; charset=utf-8');
      return this.end(JSON.stringify(payload));
    }

    return this.end(payload);
  }

  json(payload: unknown) {
    if (!this.getHeader('Content-Type')) this.setHeader('Content-Type', 'application/json; charset=utf-8');
    return this.end(JSON.stringify(payload));
  }

  redirect(statusOrUrl: number | string, url?: string) {
    const status = typeof statusOrUrl === 'number' ? statusOrUrl : 307;
    const location = typeof statusOrUrl === 'string' ? statusOrUrl : String(url || '');
    this.status(status);
    this.setHeader('Location', location);
    return this.end();
  }

  toResponse(): Response {
    if (!this.ended) this.end();

    const headers = new Headers();
    for (const { name, value } of this.headerValues.values()) {
      if (Array.isArray(value)) {
        for (const item of value) headers.append(name, String(item));
      } else {
        headers.set(name, String(value));
      }
    }

    const status = this.statusCode >= 100 && this.statusCode <= 599 ? this.statusCode : 500;
    const body = this.chunks.length > 0 ? Buffer.concat(this.chunks) : null;
    return new Response(body, { status, headers });
  }
}

export async function executeVercelCompatibleHandler(
  request: Request,
  context: NetlifyRequestContext,
  handler: VercelCompatibleHandler,
  options: BridgeRequestOptions = {},
): Promise<Response> {
  const legacyRequest = await createVercelCompatibleRequest(request, context, options);
  const legacyResponse = new LegacyResponseCapture();

  try {
    await handler(legacyRequest, legacyResponse);
    return applyNetlifyResponseSecurity(legacyResponse.toResponse());
  } catch (error) {
    console.error('[netlify-adapter] Vercel-compatible handler failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
    });
    return applyNetlifyResponseSecurity(new Response(
      JSON.stringify({ error: 'Internal Server Error' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      },
    ));
  }
}
