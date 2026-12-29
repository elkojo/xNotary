/**
 * The hosted guide: https://mcp.xnotary.digital/mcp, on Cloudflare Workers.
 *
 * The one exception to "no backend" (owner's decision, 2026-12-29), and it stays one only while
 * this holds: it takes no document and no personal data, keeps nothing, holds no secret,
 * and the site works without it. Every request is answered from the rules in this file's bundle,
 * except a timestamp: that sends a fingerprint, salted, to the site's three public calendars. Nothing is logged here, and wrangler.toml keeps Cloudflare's own logs of it off.
 *
 * Export nothing here but the handler: the runtime refuses to start a Worker that exports a number.
 */
import { createMcpHandler } from '@modelcontextprotocol/server';

import type { Site } from './guide';
import { MAX_BODY, createServer } from './server';

declare const __VERSION__: string;
declare const __BUILD__: string;

const VERSION = typeof __VERSION__ === 'undefined' ? '0.0.0' : __VERSION__;
const BUILD = typeof __BUILD__ === 'undefined' ? 'dev' : __BUILD__;

const SECURITY = {
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
};

/**
 * Any web page may call this. There is no session, cookie or secret to borrow, and it answers
 * everybody alike, so an origin has nothing to gain and the check the specification asks of
 * servers on a private network would only shut out assistants that run in a browser.
 */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'accept, content-type, mcp-method, mcp-name, mcp-protocol-version, mcp-session-id',
  'access-control-max-age': '86400',
};

const about = (site: Site): string =>
  `xNotary.digital guide for AI assistants, version ${site.build}

Add https://mcp.xnotary.digital/mcp to your assistant as a connector, without sign-in.
How: ${site.origin}/ai/

It answers from the public rules of ${site.origin}/situations/. It takes no document, no name and
no text, only choices from a list and, for a timestamp, a file's fingerprint. It stores nothing and keeps no log.

Source code, AGPL-3.0-or-later: https://github.com/elkojo/xNotary (folder mcp/)
`;

const silent = { debug() {}, info() {}, warn() {}, error() {}, log() {} };

export default {
  async fetch(request: Request, env: { SITE?: string; STAMPS?: { limit(options: { key: string }): Promise<{ success: boolean }> } } = {}): Promise<Response> {
    const site: Site = { origin: (env.SITE ?? 'https://xnotary.digital').replace(/\/$/, ''), version: VERSION, build: BUILD };
    const { pathname } = new URL(request.url);

    if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD'))
      return finish(new Response(request.method === 'HEAD' ? null : about(site), { headers: { 'content-type': 'text/plain; charset=utf-8' } }));
    if (pathname !== '/mcp') return finish(new Response('Not found\n', { status: 404 }));
    if (request.method === 'OPTIONS') return finish(new Response(null, { status: 204 }));

    const mayStamp = async () => (env.STAMPS ? (await env.STAMPS.limit({ key: 'all' })).success : true);
    // Nothing is reported: an error may quote what was sent.
    const handler = createMcpHandler(() => createServer(site, mayStamp), {
      responseMode: 'json',
      maxRequestBodySize: MAX_BODY,
      maxSubscriptions: 1,
      logger: silent,
      onerror: () => {},
    });
    return finish(await handler.fetch(request));
  },
};

function finish(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries({ ...SECURITY, ...CORS })) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
