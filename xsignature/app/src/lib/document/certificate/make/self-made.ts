/**
 * A certificate the reader makes for themselves, with its key, as a password-protected file.
 *
 * What it is worth is small and worth stating exactly. A signature made with it shows that the
 * file has not changed and which key signed it. Nobody checked the name in it, so it says that
 * about itself: in its organisation field, where every PDF reader shows it, and not only on this
 * site. It never states a qualified-certificate extension, and nothing here calls it advanced or
 * qualified.
 *
 * The key is made by the browser, written into the file once, and dropped. It is extractable for
 * that moment only: what signs afterwards is the copy read back out of the file, the same way as
 * any other key file (`read/`), which also proves the file opens before anybody relies on it.
 */
import * as asn1js from 'asn1js';
import {
  Attribute,
  AttributeTypeAndValue,
  AuthenticatedSafe,
  BasicConstraints,
  CertBag,
  Certificate,
  Extension,
  PFX,
  PKCS8ShroudedKeyBag,
  PrivateKeyInfo,
  SafeBag,
  SafeContents,
} from 'pkijs';

/** The organisation every such certificate names, so that no reader mistakes it for an issued one. */
export const SELF_MADE = 'Self-made certificate, identity not checked';

export const MIN_PASSWORD = 10;
const YEARS = 3;
const ITERATIONS = 600_000;

const KEY = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };

export interface SelfMade {
  /** The `.p12`, ready to save. */
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly certificate: Certificate;
}

export async function makeSelfMade(name: string, password: string, now = new Date()): Promise<SelfMade> {
  if (!name.trim()) throw new Error('A certificate needs a name.');
  if (password.length < MIN_PASSWORD) throw new Error('The password is too short.');

  const keys = await crypto.subtle.generateKey(KEY, true, ['sign', 'verify']);
  const certificate = await certificateFor(name.trim(), keys, now);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', keys.privateKey);
  return { bytes: await keyFile(certificate, pkcs8, password), certificate };
}

const extension = (extnID: string, critical: boolean, value: asn1js.AsnType) => new Extension({ extnID, critical, extnValue: value.toBER(false) });

async function certificateFor(name: string, keys: CryptoKeyPair, now: Date): Promise<Certificate> {
  const certificate = new Certificate();
  certificate.version = 2;
  // Positive, and never starting with a zero byte: 0x40 to 0x7f.
  const serial = crypto.getRandomValues(new Uint8Array(16));
  serial[0] = (serial[0] & 0x3f) | 0x40;
  certificate.serialNumber = new asn1js.Integer({ valueHex: serial.buffer });

  for (const holder of [certificate.subject, certificate.issuer])
    holder.typesAndValues.push(
      new AttributeTypeAndValue({ type: '2.5.4.10', value: new asn1js.Utf8String({ value: SELF_MADE }) }),
      new AttributeTypeAndValue({ type: '2.5.4.3', value: new asn1js.Utf8String({ value: name }) }),
    );

  certificate.notBefore.value = new Date(Math.floor(now.getTime() / 1000) * 1000);
  const end = new Date(certificate.notBefore.value);
  end.setUTCFullYear(end.getUTCFullYear() + YEARS);
  certificate.notAfter.value = end;

  await certificate.subjectPublicKeyInfo.importKey(keys.publicKey);
  const key = certificate.subjectPublicKeyInfo.subjectPublicKey.valueBlock.valueHexView;
  const keyId = await crypto.subtle.digest('SHA-1', key.slice().buffer as ArrayBuffer);
  certificate.extensions = [
    extension('2.5.29.19', true, new BasicConstraints({ cA: false }).toSchema()),
    // digitalSignature and nonRepudiation: for signing documents, and nothing else.
    extension('2.5.29.15', true, new asn1js.BitString({ valueHex: new Uint8Array([0b1100_0000]).buffer, unusedBits: 6 })),
    extension('2.5.29.14', false, new asn1js.OctetString({ valueHex: keyId })),
  ];
  await certificate.sign(keys.privateKey, 'SHA-256');
  // Through its own bytes, so that what is written and what is shown are one certificate.
  return Certificate.fromBER(certificate.toSchema(true).toBER(false));
}

/** PKCS#12 with AES-256 throughout: the form `read/pkcs12.ts` opens without its old-cipher fallback. */
async function keyFile(certificate: Certificate, pkcs8: ArrayBuffer, password: string): Promise<Uint8Array<ArrayBuffer>> {
  const secret = new TextEncoder().encode(password).slice().buffer as ArrayBuffer;
  const encryption = {
    password: secret,
    contentEncryptionAlgorithm: { name: 'AES-CBC', length: 256 },
    hmacHashAlgorithm: 'SHA-256',
    iterationCount: ITERATIONS,
  };
  const pairing = () => [new Attribute({ type: '1.2.840.113549.1.9.21', values: [new asn1js.OctetString({ valueHex: new Uint8Array([1]).buffer })] })];

  const shrouded = new PKCS8ShroudedKeyBag({ parsedValue: PrivateKeyInfo.fromBER(pkcs8) });
  await (shrouded as unknown as { makeInternalValues(parameters: object): Promise<void> }).makeInternalValues(encryption);

  const safe = new AuthenticatedSafe({
    parsedValue: {
      safeContents: [
        {
          privacyMode: 0,
          value: new SafeContents({ safeBags: [new SafeBag({ bagId: '1.2.840.113549.1.12.10.1.2', bagValue: shrouded, bagAttributes: pairing() })] }),
        },
        {
          privacyMode: 1,
          value: new SafeContents({
            safeBags: [new SafeBag({ bagId: '1.2.840.113549.1.12.10.1.3', bagValue: new CertBag({ parsedValue: certificate }), bagAttributes: pairing() })],
          }),
        },
      ],
    },
  });
  await safe.makeInternalValues({ safeContents: [{}, encryption] });

  const pfx = new PFX({ parsedValue: { integrityMode: 0, authenticatedSafe: safe } });
  await pfx.makeInternalValues({ password: secret, iterations: ITERATIONS, pbkdf2HashAlgorithm: 'SHA-256', hmacHashAlgorithm: 'SHA-256' });
  return new Uint8Array(pfx.toSchema().toBER(false));
}
