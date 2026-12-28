/**
 * What a certificate carries that tells its holder from everyone else of the same name.
 *
 * Czech law and the Czech land registry both turn on this, and neither says "any number will
 * do", so each identifier is reported as the kind it is. Read out of the certificate and vouched
 * for by nobody here: whether an office accepts it is the office's decision.
 *
 * Two places hold one. The subject's `serialNumber`, in the form EN 319 412-1 clause 5.1.3 sets
 * (`IDCCZ-…` for a Czech identity card), or in a provider's own form. And an `otherName` in the
 * subject's alternative names, where Czech providers put the identifier the Ministry of Labour
 * assigns (IK MPSV).
 */
import * as asn1js from 'asn1js';
import type { Certificate } from 'pkijs';

import { printable } from './printable';

export type IdentifierKind =
  /** IK MPSV, which the land registry's decree refers to. */
  | 'mpsv'
  /** The number of an identity card. It changes when the card does. */
  | 'identity-card'
  | 'passport'
  /** A number that stays with the person, as a country assigns it. */
  | 'personal'
  | 'tax'
  /** Something else in the same field: a provider's own number for its customer, as a rule. */
  | 'other';

export interface Identifier {
  readonly kind: IdentifierKind;
  /** ISO country code of whoever assigned it, when it states one. */
  readonly country: string | null;
  /** As the certificate states it, prefix and all. Personal data: masked until asked for. */
  readonly stated: string;
}

const SERIAL_NUMBER = '2.5.4.5';
const SUBJECT_ALT_NAME = '2.5.29.17';
const IK_MPSV = '1.3.6.1.4.1.11801.2.1';

const TYPES: Record<string, IdentifierKind> = { IDC: 'identity-card', PAS: 'passport', PNO: 'personal', TAX: 'tax', TIN: 'tax' };

export function identifiersOf(certificate: Certificate): Identifier[] {
  const found: Identifier[] = [];
  const mpsv = mpsvOf(certificate);
  if (mpsv) found.push({ kind: 'mpsv', country: 'CZ', stated: mpsv });

  for (const part of certificate.subject.typesAndValues) {
    if (part.type !== SERIAL_NUMBER) continue;
    const stated = printable(String(part.value.valueBlock.value ?? '')).trim();
    if (!stated) continue;
    const semantic = /^([A-Z]{3})([A-Z]{2})-(.+)$/.exec(stated);
    const kind = semantic ? TYPES[semantic[1]] : undefined;
    found.push(kind ? { kind, country: semantic![2], stated } : { kind: 'other', country: null, stated });
  }
  return found;
}

/** The value of the `otherName` with the ministry's identifier. Writers differ on its string type. */
function mpsvOf(certificate: Certificate): string | null {
  const extension = certificate.extensions?.find((candidate) => candidate.extnID === SUBJECT_ALT_NAME);
  if (!extension) return null;
  try {
    const parsed = asn1js.fromBER(extension.extnValue.valueBlock.valueHexView.slice().buffer as ArrayBuffer);
    for (const general of (parsed.result as asn1js.Sequence).valueBlock.value) {
      // GeneralName ::= CHOICE { otherName [0] SEQUENCE { type-id OID, value [0] EXPLICIT ANY } … }
      if (general.idBlock.tagClass !== 3 || general.idBlock.tagNumber !== 0) continue;
      const [id, wrapped] = (general as asn1js.Constructed).valueBlock.value;
      if (!(id instanceof asn1js.ObjectIdentifier) || id.valueBlock.toString() !== IK_MPSV) continue;
      const value = (wrapped as asn1js.Constructed | undefined)?.valueBlock?.value?.[0] as asn1js.Utf8String | undefined;
      const stated = value?.valueBlock?.value;
      if (typeof stated === 'string' && /^\d+$/.test(stated.trim())) return stated.trim();
    }
  } catch {
    // A malformed extension states nothing.
  }
  return null;
}

/** All but the last two characters hidden, and the prefix kept: it says what kind of number this is. */
export function masked(identifier: Identifier): string {
  const prefix = /^[A-Z]{5}-/.exec(identifier.stated)?.[0] ?? '';
  const value = identifier.stated.slice(prefix.length);
  const shown = value.length > 4 ? value.slice(-2) : '';
  return `${prefix}${'•'.repeat(value.length - shown.length)}${shown}`;
}

/** A natural person's name, stated as one: given name and surname, or a common name with both. */
export function statesPersonsName(certificate: Certificate): boolean {
  const value = (type: string) =>
    String(certificate.subject.typesAndValues.find((part) => part.type === type)?.value.valueBlock.value ?? '').trim();
  return (value('2.5.4.42') !== '' && value('2.5.4.4') !== '') || /\S+\s+\S+/.test(value('2.5.4.3'));
}

/** The certificate alone, as PEM. It holds no key: that is the whole of what may be handed out. */
export function publicPem(certificate: Certificate): string {
  const der = new Uint8Array(certificate.toSchema().toBER(false));
  let binary = '';
  for (const byte of der) binary += String.fromCharCode(byte);
  const lines = btoa(binary).match(/.{1,64}/g) ?? [];
  return `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----\n`;
}
