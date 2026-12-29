import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';

import type { DirectorySource } from '../certificate/read/directory';
import { makeKeyFiles } from '../certificate/read/fixtures/make-keys';
import { readKeyFile } from '../certificate/read/read';
import { applyCertificateSignature } from '../certificate/sign/apply';
import { conditions, gather, type ConditionId, type Evidence } from './land-registry';
import { checkSignatures } from './verify';

/** A signature that meets every condition, with a qualified timestamp inside it. */
const good: Evidence = {
  isTimestamp: false,
  verdict: 'intact',
  title: 'Signature 1',
  covers: 1000,
  coversToEndOfFile: true,
  onlyCheckingDataAfter: false,
  hasCertificate: true,
  certificate: 'qualified',
  timeIsIndependent: true,
  isSeal: false,
  namesOrganisation: false,
  statesName: true,
  identifiers: ['mpsv'],
  listedTime: true,
  hasTime: true,
};
const stamp: Evidence = { ...good, isTimestamp: true, title: 'Timestamp 2', covers: 2000, identifiers: [], certificate: 'cannot-check' };

const standing = (id: ConditionId, ...evidence: Evidence[]) => conditions(evidence).find((one) => one.id === id)!.standing;
const details = (id: ConditionId, ...evidence: Evidence[]) => conditions(evidence).find((one) => one.id === id)!.details.join(' ');

describe('the land registry conditions, one by one', () => {
  it('meets them all with one complete signature, and with two under one timestamp', () => {
    expect(conditions([good]).map((one) => one.standing)).toEqual(Array(6).fill('met'));
    const first = { ...good, covers: 500, coversToEndOfFile: false, listedTime: false, hasTime: false };
    const second = { ...first, title: 'Signature 2', covers: 1000 };
    expect(conditions([first, second, stamp]).map((one) => one.standing)).toEqual(Array(6).fill('met'));
  });

  it('signatures: one that no longer matches is missing, and one unread cannot be checked', () => {
    expect(standing('signatures', good)).toBe('met');
    expect(standing('signatures', good, { ...good, verdict: 'altered' })).toBe('missing');
    expect(standing('signatures', { ...good, verdict: 'broken' })).toBe('missing');
    expect(standing('signatures', { ...good, verdict: 'unreadable' })).toBe('cannot');
    expect(standing('signatures')).toBe('missing');
    expect(standing('signatures', stamp)).toBe('missing');
  });

  it('qualified: only a list and an independent time together meet it', () => {
    expect(standing('qualified', good)).toBe('met');
    expect(standing('qualified', { ...good, certificate: 'not-qualified' })).toBe('missing');
    expect(standing('qualified', { ...good, certificate: 'not-on-a-list' })).toBe('cannot');
    expect(standing('qualified', { ...good, certificate: 'cannot-check' })).toBe('cannot');
    expect(standing('qualified', { ...good, timeIsIndependent: false })).toBe('cannot');
    expect(standing('qualified', { ...good, isSeal: true })).toBe('cannot');
  });

  it('identity: IK MPSV meets it, another number is a question, none is missing', () => {
    expect(standing('identity', good)).toBe('met');
    expect(standing('identity', { ...good, identifiers: ['identity-card'] })).toBe('cannot');
    expect(standing('identity', { ...good, identifiers: ['other'] })).toBe('cannot');
    expect(standing('identity', { ...good, identifiers: [] })).toBe('missing');
    expect(standing('identity', { ...good, statesName: false })).toBe('missing');
    expect(details('identity', { ...good, identifiers: [] })).toContain('at the land registry office');
  });

  it('identity: a certificate naming an organisation gets its own note, and is never plainly met', () => {
    expect(standing('identity', { ...good, namesOrganisation: true })).toBe('cannot');
    expect(details('identity', { ...good, namesOrganisation: true })).toContain('§ 64(2)');
  });

  it('timestamp: qualified, and covering the last signature', () => {
    const bare = { ...good, listedTime: false, hasTime: false };
    expect(standing('timestamp', bare, stamp)).toBe('met');
    expect(standing('timestamp', bare)).toBe('missing');
    expect(standing('timestamp', bare, { ...stamp, listedTime: false })).toBe('missing');
    expect(details('timestamp', bare, { ...stamp, listedTime: false })).toContain('not one from an authority');
    // Stamped, then signed again: the last signature is outside the timestamp.
    expect(standing('timestamp', { ...bare, covers: 3000 }, stamp)).toBe('missing');
    expect(details('timestamp', { ...bare, covers: 3000 }, stamp)).toContain('a signature was added after it');
  });

  it('nothing after: judged from whatever reaches furthest', () => {
    expect(standing('nothing-after', { ...good, coversToEndOfFile: false }, stamp)).toBe('met');
    expect(standing('nothing-after', { ...good, coversToEndOfFile: false })).toBe('missing');
    expect(standing('nothing-after', { ...good, coversToEndOfFile: false, onlyCheckingDataAfter: true })).toBe('met');
    expect(standing('nothing-after', { ...good, verdict: 'altered', coversToEndOfFile: false, onlyCheckingDataAfter: true })).toBe('cannot');
    expect(standing('nothing-after', { ...good, verdict: 'altered' })).toBe('cannot');
  });

  it('never says a contract will be accepted', () => {
    const everything = [good, { ...good, identifiers: [], verdict: 'altered' as const, certificate: 'not-qualified' as const }]
      .flatMap((one) => conditions([one]))
      .flatMap((one) => [one.title, ...one.details])
      .join(' ');
    expect(everything).not.toMatch(/accept|valid\b/i);
  });
});

describe('gather, on a file signed here', () => {
  it('does not take a self-made certificate for a qualified one', async () => {
    const keys = await makeKeyFiles({ commonName: 'Jan Novák' });
    const [identity] = await readKeyFile('a.p12', keys.modern, keys.password);
    const doc = await PDFDocument.create();
    doc.addPage();
    const signed = await applyCertificateSignature(await doc.save(), identity);
    const empty = (async () => null) as DirectorySource;

    const evidence = await gather(await checkSignatures(signed.bytes), ['Signature'], empty);
    const lines = Object.fromEntries(conditions(evidence).map((one) => [one.id, one.standing]));
    expect(lines).toEqual({ format: 'met', signatures: 'met', qualified: 'missing', identity: 'missing', timestamp: 'missing', 'nothing-after': 'met' });
  }, 30_000);
});
