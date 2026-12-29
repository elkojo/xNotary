import { afterEach, describe, expect, it, vi } from 'vitest';

import { digestOf, parseOts } from '../../app/src/lib/ots';
import { toHex } from '../../app/src/lib/hash';
import { timestamp } from './timestamp';
import worker from './worker';

const site = { origin: 'https://example.test', version: '1', build: 'test' };
const SHA = 'ab'.repeat(32);
const yes = async () => true;

/** What a calendar answers: a pending attestation naming itself. */
function promise(host: string): Uint8Array<ArrayBuffer> {
  const url = new TextEncoder().encode(`https://${host}`);
  return new Uint8Array([0x00, 0x83, 0xdf, 0xe3, 0x0d, 0x2e, 0xf9, 0x0c, 0x8e, url.length + 1, url.length, ...url]);
}

function calendars(answer: (host: string) => Response | Promise<Response>) {
  const sent: { host: string; body: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const { host } = new URL(String(url));
    sent.push({ host, body: toHex(init!.body as Uint8Array) });
    return answer(host);
  });
  return sent;
}

afterEach(() => vi.restoreAllMocks());

describe('timestamp', () => {
  it('returns a proof of that very fingerprint, called pending', async () => {
    const sent = calendars((host) => new Response(promise(host)));
    const got = await timestamp(site, SHA, 'en', yes);
    const ots = Uint8Array.from(atob(got.proof.data), (c) => c.charCodeAt(0));
    expect(toHex(digestOf(parseOts(ots)))).toBe(SHA);
    expect(toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', ots)))).toBe(got.proof.sha256);
    expect(got).toMatchObject({ status: 'pending', calendars: '3 of 3 accepted it' });
    expect(sent.map((s) => s.host).sort()).toEqual(['alice.btc.calendar.opentimestamps.org', 'bob.btc.calendar.opentimestamps.org', 'finney.calendar.eternitywall.com']);
  });

  it('never shows the calendars the fingerprint itself, and never sends the same twice', async () => {
    const sent = calendars((host) => new Response(promise(host)));
    await timestamp(site, SHA, 'en', yes);
    await timestamp(site, SHA, 'en', yes);
    for (const { body } of sent) expect(body).toMatch(/^[0-9a-f]{64}$/);
    expect(sent.some((s) => s.body === SHA)).toBe(false);
    expect(new Set(sent.map((s) => s.body)).size).toBe(2);
  });

  it('says how many accepted it when one did not', async () => {
    calendars((host) => (host.startsWith('bob') ? new Response('', { status: 500 }) : new Response(promise(host))));
    expect((await timestamp(site, SHA, 'en', yes)).calendars).toBe('2 of 3 accepted it');
  });

  it('gives no proof when no calendar answers, or none in time', async () => {
    calendars(() => new Response('', { status: 503 }));
    await expect(timestamp(site, SHA, 'en', yes)).rejects.toThrow(/No proof was made/);
    vi.restoreAllMocks();
    calendars(() => new Promise(() => {}));
    await expect(timestamp(site, SHA, 'en', yes, 20)).rejects.toThrow(/No proof was made/);
  });

  it('asks no calendar for an empty file or over the limit', async () => {
    const sent = calendars((host) => new Response(promise(host)));
    await expect(timestamp(site, toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array()))), 'en', yes)).rejects.toThrow(/empty file/);
    await expect(timestamp(site, SHA, 'en', async () => false)).rejects.toThrow(/Too many/);
    expect(sent).toEqual([]);
  });

  it('is counted under one key, never under somebody’s address', async () => {
    calendars((host) => new Response(promise(host)));
    const limit = vi.fn(async () => ({ success: false }));
    const response = await worker.fetch(
      new Request('https://mcp.xnotary.digital/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'cf-connecting-ip': '192.0.2.1' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'timestamp', arguments: { sha256: SHA } } }),
      }),
      { STAMPS: { limit } },
    );
    expect(await response.text()).toMatch(/Too many timestamps/);
    expect(limit.mock.calls).toEqual([[{ key: 'all' }]]);
  });
});
