import * as asn1js from 'asn1js';
import { AttributeTypeAndValue, Certificate, Extension } from 'pkijs';
import { describe, expect, it } from 'vitest';

import { makeKeyFiles } from '../certificate/read/fixtures/make-keys';
import { readCertificates } from '../certificate/read/chain';
import { readKeyFile } from '../certificate/read/read';
import { identifiersOf, masked, publicPem, statesPersonsName } from './identifiers';

function certificateFor(subject: Record<string, string>, extensions: Extension[] = []): Certificate {
  const certificate = new Certificate({ extensions });
  for (const [type, value] of Object.entries(subject))
    certificate.subject.typesAndValues.push(new AttributeTypeAndValue({ type, value: new asn1js.Utf8String({ value }) }));
  return certificate;
}

/** SubjectAltName with one otherName, its value in the string type given. */
function altName(oid: string, value: asn1js.AsnType): Extension {
  const names = new asn1js.Sequence({
    value: [
      new asn1js.Constructed({
        idBlock: { tagClass: 3, tagNumber: 0 },
        value: [new asn1js.ObjectIdentifier({ value: oid }), new asn1js.Constructed({ idBlock: { tagClass: 3, tagNumber: 0 }, value: [value] })],
      }),
    ],
  });
  return new Extension({ extnID: '2.5.29.17', critical: false, extnValue: names.toBER(false) });
}

describe('identifiersOf', () => {
  it('reads the forms EN 319 412-1 sets, each as what it is', () => {
    const kinds = (stated: string) => identifiersOf(certificateFor({ '2.5.4.5': stated })).map((one) => [one.kind, one.country]);
    expect(kinds('IDCCZ-123456789')).toEqual([['identity-card', 'CZ']]);
    expect(kinds('PASAU-X1234567')).toEqual([['passport', 'AU']]);
    expect(kinds('PNOSK-1234567890')).toEqual([['personal', 'SK']]);
    expect(kinds('TINIT-ABC')).toEqual([['tax', 'IT']]);
  });

  it('does not take a provider’s own number for an identity document', () => {
    expect(identifiersOf(certificateFor({ '2.5.4.5': 'P123456' }))[0].kind).toBe('other');
    expect(identifiersOf(certificateFor({ '2.5.4.5': 'ICA - 10123456' }))[0].kind).toBe('other');
    expect(identifiersOf(certificateFor({ '2.5.4.5': 'XYZCZ-123' }))[0].kind).toBe('other');
  });

  it('reads IK MPSV in either string type writers use', () => {
    const oid = '1.3.6.1.4.1.11801.2.1';
    for (const value of [new asn1js.PrintableString({ value: '1505604518' }), new asn1js.Utf8String({ value: '1505604518' })])
      expect(identifiersOf(certificateFor({}, [altName(oid, value)]))).toEqual([{ kind: 'mpsv', country: 'CZ', stated: '1505604518' }]);
  });

  it('ignores another otherName, and a malformed one', () => {
    expect(identifiersOf(certificateFor({}, [altName('1.2.3.4', new asn1js.Utf8String({ value: '1505604518' }))]))).toEqual([]);
    const broken = new Extension({ extnID: '2.5.29.17', critical: false, extnValue: new Uint8Array([1, 2, 3]).buffer });
    expect(identifiersOf(certificateFor({}, [broken]))).toEqual([]);
  });

  it('reports nothing for a certificate that states nothing', () => {
    expect(identifiersOf(certificateFor({ '2.5.4.3': 'Jan Novák' }))).toEqual([]);
  });
});

describe('masked', () => {
  it('hides the number and keeps the kind', () => {
    expect(masked({ kind: 'identity-card', country: 'CZ', stated: 'IDCCZ-123456789' })).toBe('IDCCZ-•••••••89');
    expect(masked({ kind: 'mpsv', country: 'CZ', stated: '1505604518' })).toBe('••••••••18');
  });

  it('shows nothing of a short one', () => {
    expect(masked({ kind: 'other', country: null, stated: 'P123' })).toBe('••••');
  });
});

describe('statesPersonsName', () => {
  it('wants a name and a surname', () => {
    expect(statesPersonsName(certificateFor({ '2.5.4.3': 'Jan Novák' }))).toBe(true);
    expect(statesPersonsName(certificateFor({ '2.5.4.42': 'Jan', '2.5.4.4': 'Novák' }))).toBe(true);
    expect(statesPersonsName(certificateFor({ '2.5.4.3': 'acme' }))).toBe(false);
  });
});

describe('publicPem', () => {
  it('holds the same certificate and no key', async () => {
    const keys = await makeKeyFiles({ commonName: 'Jan Novák' });
    const [identity] = await readKeyFile('a.p12', keys.modern, keys.password);
    const pem = publicPem(identity.certificate);

    expect(pem).not.toMatch(/PRIVATE KEY/);
    expect(pem.match(/BEGIN CERTIFICATE/g)).toHaveLength(1);
    const [again] = readCertificates(new TextEncoder().encode(pem));
    expect(new Uint8Array(again.toSchema().toBER(false))).toEqual(new Uint8Array(identity.certificate.toSchema().toBER(false)));
  }, 30_000);
});
