import { PDFDocument } from '@cantoo/pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { append, appendCheckingData, stream } from '../../../../../../app/src/site/checking-data.test-helper';
import { makeKeyFiles } from '../certificate/read/fixtures/make-keys';
import type { Identity } from '../certificate/read/identity';
import { readKeyFile } from '../certificate/read/read';
import { applyCertificateSignature } from '../certificate/sign/apply';
import { checkSignatures } from './verify';

let identity: Identity;
let signed: Uint8Array;

beforeAll(async () => {
  const keys = await makeKeyFiles({ commonName: 'First Signer' });
  [identity] = await readKeyFile('signer.p12', keys.modern, keys.password);
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  signed = (await applyCertificateSignature(await doc.save({ useObjectStreams: false }), identity)).bytes;
}, 30_000);

const read = async (pdf: Uint8Array) =>
  (await checkSignatures(pdf)).map((one) => [one.verdict, one.coversToEndOfFile, one.onlyCheckingDataAfter]);

/** What Evrotrust does after signing, measured on a real file on 2026-12-29. */
describe('a signed file its provider added checking data to', () => {
  it('says so, and still says the signature does not cover it', async () => {
    expect(await read(signed)).toEqual([['intact', true, false]]);
    expect(await read(appendCheckingData(signed))).toEqual([['intact', false, true]]);
  });

  it('can be signed again, and both hold', async () => {
    const again = await applyCertificateSignature(appendCheckingData(signed), identity);
    expect(await read(again.bytes)).toEqual([
      ['intact', false, false],
      ['intact', true, false],
    ]);
  });

  it('does not say it of a real change', async () => {
    expect(await read(append(signed, { objects: { 800: stream('BT (other) Tj ET') } }))).toEqual([['intact', false, false]]);
  });
});
