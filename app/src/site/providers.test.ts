import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { FORBIDDEN_CS } from './glossary';
import { COUNTRIES, GUIDE, OTHER_COUNTRY, PROVIDERS, WEIGHTS, accepted, guideChecked, rank, score, type Criterion } from './providers';

const byId = (id: string) => PROVIDERS.find((p) => p.id === id)!;
const criteria = Object.keys(WEIGHTS) as Criterion[];

describe('the ranked provider guide', () => {
  it("weighs what the owner decided, out of 100", () => {
    expect(WEIGHTS).toEqual({ ease: 35, price: 25, time: 20, pdf: 15, language: 5 });
    expect(criteria.reduce((n, c) => n + WEIGHTS[c], 0)).toBe(100);
  });

  it('names only providers a trusted list the site ships currently grants qualified certificates for signatures', () => {
    const dir = new URL('../../../xsignature/app/public/issuers/', import.meta.url);
    const granted = new Set<string>();
    for (const f of readdirSync(dir).filter((f) => /^[0-9a-f]{2}\.json$/.test(f))) {
      const shard = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as {
        entries: Record<string, { tl: string; s?: { n: string[]; h: { s: string; a?: string[] }[] }[] }[]>;
      };
      for (const entry of Object.values(shard.entries).flat())
        for (const service of entry.s ?? [])
          if (service.h[0]?.s === 'granted' && service.h[0].a?.includes('ForeSignatures')) for (const n of service.n) granted.add(`${entry.tl}/${n}`);
    }
    for (const p of PROVIDERS) expect(granted.has(`${p.trustList.country}/${p.trustList.name}`), p.name).toBe(true);
  });

  it('ranks only a provider that says it accepts a document from that country', () => {
    for (const country of [...COUNTRIES, OTHER_COUNTRY]) {
      const { ranked, ask } = rank(country);
      for (const r of ranked) expect(accepted(r.provider, country), `${r.provider.name} ${country}`).toBe(r.documents);
      for (const p of ask) expect(accepted(p, country), `${p.name} ${country}`).toBeNull();
      expect(ranked.map((r) => score(r.provider))).toEqual(ranked.map((r) => score(r.provider)).sort((a, b) => b - a));
    }
    // Namirial names no countries, so it never gets a place.
    for (const country of COUNTRIES) expect(rank(country).ranked.map((r) => r.provider.id)).not.toContain('namirial');
    expect(rank('CZ').ask.map((p) => p.id)).toEqual(['dtrust', 'namirial']);
    expect(rank('DE').ranked.slice(0, 2).map((r) => r.provider.id)).toEqual(['evrotrust', 'dtrust']);
    expect(rank('DE').ask.map((p) => p.id)).toEqual(['namirial']);
  });

  it('gives the order the method gives, for a Czech, a Slovak and an Australian document', () => {
    const ids = (c: string) => rank(c).ranked.map((r) => r.provider.id);
    expect(ids('CZ')).toEqual(['evrotrust', 'zealid', 'certum', 'infocert', 'postsignum', 'certsign', 'ica']);
    expect(ids('SK')).toEqual(['evrotrust', 'zealid', 'certum', 'infocert', 'certsign']);
    expect(ids('AU')).toEqual(['evrotrust', 'zealid', 'infocert']);
    expect(accepted(byId('zealid'), 'AU')).toBe('passport');
    expect(accepted(byId('evrotrust'), 'AU')).toBe('passport');
    expect(accepted(byId('evrotrust'), 'SK')).toBe('both');
    expect(ids(OTHER_COUNTRY)).toEqual(['infocert']);
  });

  it('gives no points for a fact it shows as not known, and shows every fact it gives points for', () => {
    for (const p of PROVIDERS) {
      expect(!!p.points, p.name).toBe(!!p.accepts);
      expect(!!p.words, p.name).toBe(!!p.accepts);
      expect(p.accepts || p.ask, p.name).toBeTruthy();
      if (!p.points || !p.words) continue;
      for (const lang of ['en', 'cs'] as const)
        for (const c of ['price', 'time', 'pdf', 'language'] as const) expect(p.words[lang][c] === null, `${p.name} ${lang} ${c}`).toBe(p.points[c] === null);
    }
    const ica = byId('ica');
    expect(score({ ...ica, points: { ...ica.points!, price: 0, time: 0 } })).toBe(score(ica));
  });

  it('says whose ranking it is, that no place is paid for, and when it was checked', () => {
    expect(GUIDE.en.note('2026-12-28')).toMatch(/^Our own ranking, not an endorsement or a partnership\. Nobody pays for a place\. Checked on 2026-12-28\./);
    expect(GUIDE.cs.note('2026-12-28')).toMatch(/^Naše vlastní pořadí, nejde o doporučení ani partnerství\. Za umístění nikdo neplatí\. Ověřeno 2026-12-28\./);
    expect(guideChecked(PROVIDERS)).toBe('2026-11-11');
  });

  it('never calls the self-made certificate qualified, and keeps the Czech legal terms', () => {
    expect(GUIDE.en.own.text).toContain('It is not qualified.');
    expect(GUIDE.cs.own.text).toContain('Není kvalifikovaný.');
    const strings = (v: unknown): string[] =>
      typeof v === 'string' ? [v] : typeof v === 'function' ? [v('')] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
    const cs = [...strings(GUIDE.cs), ...PROVIDERS.flatMap((p) => [...strings(p.words?.cs), ...strings(p.ask?.cs)])];
    for (const text of cs) for (const f of FORBIDDEN_CS) expect(text, f.why).not.toMatch(f.cs);
    for (const text of [...cs, ...strings(GUIDE.en), ...PROVIDERS.flatMap((p) => [...strings(p.words?.en), ...strings(p.ask?.en)])]) expect(text).not.toContain('\u2014');
  });
});
