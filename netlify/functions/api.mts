import { handleNetlifyApiRequest } from '../../src/core/deployment/netlify-api';

type NetlifyContext = {
  ip?: string;
};

export default async function handler(request: Request, context: NetlifyContext) {
  return handleNetlifyApiRequest(request, { ip: context.ip });
}

export const config = {
  path: ['/api', '/api/*'],
};
