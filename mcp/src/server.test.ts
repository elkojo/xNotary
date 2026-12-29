import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ASSISTANT_WARNING } from '../../app/src/site/assistant-warning';
import { INPUTS, MAX_BODY } from './server';
import * as entry from './worker';

const worker = entry.default;
const URL_ = 'https://mcp.xnotary.digital/mcp';
const env = { SITE: 'https://example.test/' };

async function connect(options: ConstructorParameters<typeof Client>[1] = {}) {
  const client = new Client({ name: 'test', version: '1' }, options);
  const seen: Response[] = [];
  await client.connect(
    new StreamableHTTPClientTransport(new URL(URL_), {
      fetch: async (url, init) => {
        const response = await worker.fetch(new Request(url, init), env);
        seen.push(response.clone());
        return response;
      },
    }),
  );
  return { client, seen };
}

const text = (result: any): string => result.content[0].text;

describe('what may come in', () => {
  /** Walks a JSON Schema and returns every place where free text could be sent. */
  function freeText(schema: any, path: string): string[] {
    if (schema.type === 'object')
      return [
        ...(schema.additionalProperties === false ? [] : [`${path}: unknown fields`]),
        ...Object.entries(schema.properties ?? {}).flatMap(([k, v]) => freeText(v, `${path}.${k}`)),
      ];
    if (schema.type === 'array') return [...(schema.maxItems <= 12 ? [] : [`${path}: no limit`]), ...freeText(schema.items, `${path}[]`)];
    if (schema.enum || schema.const !== undefined) return [];
    if (schema.type === 'integer') return schema.maximum <= 20 ? [] : [`${path}: any number`];
    if (schema.type === 'string') return ['^[A-Z]{2}$', '^[0-9a-f]{64}$'].includes(schema.pattern) ? [] : [`${path}: text`];
    return [`${path}: ${JSON.stringify(schema)}`];
  }

  it('is a listed value, a small number, a country code or a fingerprint, in every tool a client sees', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(INPUTS).sort());
    for (const tool of tools) {
      expect(freeText(tool.inputSchema, tool.name)).toEqual([]);
      expect(tool.annotations).toMatchObject({ readOnlyHint: tool.name !== 'timestamp', destructiveHint: false });
    }
  });

  it('would be caught if somebody added a text field', () => {
    expect(freeText(z.toJSONSchema(z.strictObject({ question: z.string() })), 'x')).toEqual(['x.question: text']);
    expect(freeText(z.toJSONSchema(z.object({}), { io: 'input' }), 'x')).toEqual(['x: unknown fields']);
  });

  it('is refused when it is anything else, without being repeated back', async () => {
    const { client } = await connect();
    for (const args of [{ task: 'timestamp', document: 'SECRET-TEXT' }, { task: 'SECRET-TEXT' }]) {
      const result = await client.callTool({ name: 'how_to', arguments: args }).catch((e) => ({ isError: true, content: [{ text: String(e) }] }));
      expect(result.isError).toBe(true);
      expect(text(result)).not.toContain('SECRET-TEXT');
    }
  });

  it('is too small for a document', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { x: 'a'.repeat(MAX_BODY) } });
    const response = await worker.fetch(
      new Request(URL_, { method: 'POST', body, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' } }),
      env,
    );
    expect(response.status).toBe(413);
  });
});

describe('over the wire', () => {
  it.each([
    ['the current protocol', { versionNegotiation: { mode: { pin: '2026-07-28' } } }],
    ['the older one that starts with initialize', { versionNegotiation: { mode: 'legacy' } }],
    ['whichever the client picks', {}],
  ])('answers %s', async (_, options) => {
    const { client, seen } = await connect(options as any);
    expect(client.getInstructions()).toMatch(/no document, no name and no text/);
    const first = JSON.parse(text(await client.callTool({ name: 'list_situations', arguments: { lang: 'cs' } })));
    expect(first.warning).toBe(ASSISTANT_WARNING.cs);
    const step = JSON.parse(text(await client.callTool({ name: 'next_step', arguments: { situation: first.situations[0].situation } })));
    expect(step.kind).toBe('question');
    expect(step.page).toMatch(/^https:\/\/example\.test\/situations\/#/);
    for (const response of seen) {
      expect(response.headers.get('mcp-session-id')).toBeNull();
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('tells the assistant what was wrong with an answer', async () => {
    const { client } = await connect();
    const result = await client.callTool({ name: 'next_step', arguments: { situation: 'sign', answers: [20] } });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/must be a number from 1 to/);
  });

  it('calls nobody except for a timestamp, and logs nothing', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch');
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    const { client } = await connect();
    await client.callTool({ name: 'rank_providers', arguments: { country: 'CZ' } });
    await client.callTool({ name: 'how_to', arguments: { task: 'nonsense' } }).catch(() => {});
    await worker.fetch(new Request(URL_, { method: 'POST', body: '{not json', headers: { 'content-type': 'application/json' } }), env);
    expect(fetched).not.toHaveBeenCalled();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('exports only its handler, or Cloudflare refuses to start it', () => {
    expect(Object.keys(entry)).toEqual(['default']);
  });

  it('serves nothing but /mcp and a note about itself', async () => {
    const get = (path: string, method = 'GET') => worker.fetch(new Request(`https://mcp.xnotary.digital${path}`, { method }), env);
    expect(await (await get('/')).text()).toContain('github.com/elkojo/xNotary');
    expect((await get('/anything')).status).toBe(404);
    expect((await get('/mcp')).status).toBe(405);
    expect((await get('/mcp', 'DELETE')).status).toBe(405);
    expect((await get('/mcp', 'OPTIONS')).status).toBe(204);
  });
});
