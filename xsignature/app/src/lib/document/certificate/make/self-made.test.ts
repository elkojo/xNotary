import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PDFDocument } from '@cantoo/pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { claimsOf } from '../../verify/claims';
import { gather } from '../../verify/land-registry';
import { checkSignatures } from '../../verify/verify';
import { isSelfSigned } from '../read/chain';
import { readKeyFile } from '../read/read';
import { applyCertificateSignature } from '../sign/apply';
import { SELF_MADE, makeSelfMade, type SelfMade } from './self-made';

const PASSWORD = 'correct horse 1';
let made: SelfMade;

beforeAll(async () => {
  made = await makeSelfMade('Řehoř Čížek', PASSWORD);
}, 60_000);

const openssl = (() => {
  try {
    return /^OpenSSL [3-9]/.test(execFileSync('openssl', ['version'], { encoding: 'utf8' }));
  } catch {
    return false;
  }
})();

describe('a self-made certificate', () => {
  it('says about itself that nobody checked it, and claims nothing more', () => {
    const organisation = made.certificate.subject.typesAndValues.find((part) => part.type === '2.5.4.10');
    expect(organisation?.value.valueBlock.value).toBe(SELF_MADE);
    expect(isSelfSigned(made.certificate)).toBe(true);

    const claims = claimsOf(made.certificate);
    expect(claims.qualified).toBe(false);
    expect(claims.onQualifiedDevice).toBe(false);
    expect(claims.keyUsage).toEqual({ stated: true, digitalSignature: true, nonRepudiation: true });
  });

  it('opens with its password and with no other', async () => {
    const [identity] = await readKeyFile('mine.p12', made.bytes, PASSWORD);
    expect(identity.subject).toBe('Řehoř Čížek');
    expect(identity.key.extractable).toBe(false);
    await expect(readKeyFile('mine.p12', made.bytes, 'wrong password')).rejects.toMatchObject({ problem: 'password' });
  }, 60_000);

  it('is not taken for a company signing, by what it says about itself', async () => {
    const [identity] = await readKeyFile('a.p12', made.bytes, PASSWORD);
    const doc = await PDFDocument.create();
    doc.addPage();
    const signed = await applyCertificateSignature(await doc.save(), identity);
    const [evidence] = await gather(await checkSignatures(signed.bytes), ['Signature'], async () => null);
    expect(evidence).toMatchObject({ namesOrganisation: false, certificate: 'not-qualified', statesName: true });
  }, 30_000);

  it('signs a PDF this app reads back', async () => {
    const [identity] = await readKeyFile('mine.p12', made.bytes, PASSWORD);
    const doc = await PDFDocument.create();
    doc.addPage();
    const [checked] = await checkSignatures((await applyCertificateSignature(await doc.save(), identity)).bytes);
    expect(checked.verdict).toBe('intact');
    expect(checked.signedBy).toBe('Řehoř Čížek');
  }, 60_000);

  it.skipIf(!openssl)('opens in OpenSSL too, so the file is not tied to this site', () => {
    const folder = mkdtempSync(join(tmpdir(), 'self-made-'));
    try {
      writeFileSync(join(folder, 'mine.p12'), made.bytes);
      const out = execFileSync('openssl', ['pkcs12', '-in', join(folder, 'mine.p12'), '-passin', `pass:${PASSWORD}`, '-nokeys'], { encoding: 'utf8' });
      expect(out).toContain('BEGIN CERTIFICATE');
    } finally {
      rmSync(folder, { recursive: true });
    }
  }, 60_000);

  it('is never made without a name, or with a short password', async () => {
    await expect(makeSelfMade('  ', PASSWORD)).rejects.toThrow();
    await expect(makeSelfMade('A', 'short')).rejects.toThrow();
  });

  it('gets a serial number and a key of its own each time', async () => {
    const other = await makeSelfMade('Řehoř Čížek', PASSWORD);
    expect(other.certificate.serialNumber.isEqual(made.certificate.serialNumber)).toBe(false);
    expect(other.certificate.subjectPublicKeyInfo.subjectPublicKey.isEqual(made.certificate.subjectPublicKeyInfo.subjectPublicKey)).toBe(false);
  }, 60_000);
});
