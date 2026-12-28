import { PDFDocument } from '@cantoo/pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';

import { makeKeyFiles } from '../certificate/read/fixtures/make-keys';
import type { Identity } from '../certificate/read/identity';
import { readKeyFile } from '../certificate/read/read';
import { applyCertificateSignature } from '../certificate/sign/apply';
import { findSignatures } from './find';
import { checkSignatures } from './verify';

let identity: Identity;
let signed: Uint8Array;

beforeAll(async () => {
  const keys = await makeKeyFiles({ commonName: 'First Signer' });
  [identity] = await readKeyFile('signer.p12', keys.modern, keys.password);
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  signed = (await applyCertificateSignature(await doc.save(), identity, { reason: 'I agree' })).bytes;
}, 30_000);

/** What a program does that opens a file and writes the whole of it out again. */
async function saveAgain(bytes: Uint8Array, useObjectStreams: boolean): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.save({ useObjectStreams });
}

describe('a signed file another program saved again', () => {
  for (const compressed of [true, false]) {
    it(`is reported as signed and no longer matching, ${compressed ? 'with' : 'without'} compressed objects`, async () => {
      const again = await saveAgain(signed, compressed);
      // The byte search alone sees nothing, which is why this exists.
      expect(findSignatures(again)).toHaveLength(0);

      const checked = await checkSignatures(again);
      expect(checked).toHaveLength(1);
      expect(checked[0].verdict).toBe('altered');
      expect(checked[0].displaced).toBe(true);
      expect(checked[0].signedBy).toBe('First Signer');
      expect(checked[0].reason).toBe('I agree');
      expect(checked[0].detail).toContain('another program saved it again');
    });
  }

  it('is still reported when somebody signs it afterwards', async () => {
    const second = await applyCertificateSignature(await saveAgain(signed, false), identity);
    const checked = await checkSignatures(second.bytes);
    expect(checked.map((one) => one.verdict).sort()).toEqual(['altered', 'intact']);
  });

  it('adds nothing to a file whose signatures are where they say', async () => {
    const twice = await applyCertificateSignature(signed, identity);
    const checked = await checkSignatures(twice.bytes);
    expect(checked.map((one) => [one.verdict, one.displaced])).toEqual([
      ['intact', false],
      ['intact', false],
    ]);
  });

  it('names nobody when the value of the leftover does not hold either', async () => {
    const again = await saveAgain(signed, false);
    const text = new TextDecoder('latin1').decode(again);
    // Last byte of the token's own value, just before the zero padding.
    const start = text.indexOf('/Contents <') + '/Contents <'.length;
    const padding = text.slice(start).search(/(?:00){200}/);
    const at = start + padding - 8;
    again[at] = again[at] === 0x30 ? 0x31 : 0x30;

    const [checked] = await checkSignatures(again);
    expect(checked.verdict).not.toBe('intact');
    expect(checked.verdict).not.toBe('altered');
    expect(checked.signedBy).toBeNull();
  });
});
