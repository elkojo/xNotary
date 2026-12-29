/**
 * The technical conditions the Czech land registry publishes for an electronic contract, held
 * against one PDF (Decree 357/2013 Coll., §§ 64 and 65; the registry's own guidance).
 *
 * It answers condition by condition and never adds them up to "will be accepted": the registry
 * also reads what the contract says, who signed for whom, and whether everybody who had to sign
 * did, and none of that is in the bytes. Anything not established is `cannot`, never `met`.
 *
 * Two steps. `gather` asks the trusted lists what they say about each signature, and
 * `conditions` turns that into lines, with nothing but its input to go on.
 */
import { SELF_MADE } from '../certificate/make/self-made';
import { findIssuers, type DirectorySource } from '../certificate/read/directory';
import { identifiersOf, statesPersonsName, type IdentifierKind } from './identifiers';
import { checkAgainstList, confirmedTimeAuthority, factsOf } from './trust';
import type { CheckedSignature, Verdict } from './verify';

export type Standing = 'met' | 'missing' | 'cannot';

export type ConditionId = 'format' | 'signatures' | 'qualified' | 'identity' | 'timestamp' | 'nothing-after';

export interface Condition {
  readonly id: ConditionId;
  readonly title: string;
  readonly standing: Standing;
  /** Why, where the title does not say it all. One entry per thing worth saying. */
  readonly details: readonly string[];
}

/** One signature or document timestamp, with what a verified list says about it. */
export interface Evidence {
  readonly isTimestamp: boolean;
  readonly verdict: Verdict;
  /** "Signature 2", as the screen heads it. */
  readonly title: string;
  readonly covers: number;
  readonly coversToEndOfFile: boolean;
  readonly onlyCheckingDataAfter: boolean;
  readonly hasCertificate: boolean;
  /** For a signature: the certificate as the trusted list has it at the time below. */
  readonly certificate: 'qualified' | 'not-qualified' | 'not-on-a-list' | 'cannot-check';
  /** That time is a listed authority's, not the signer's clock. */
  readonly timeIsIndependent: boolean;
  readonly isSeal: boolean;
  /** The certificate names an organisation as well as, or instead of, a person. A self-made one's remark about itself is not one. */
  readonly namesOrganisation: boolean;
  readonly statesName: boolean;
  readonly identifiers: readonly IdentifierKind[];
  /** For a timestamp, its own authority; for a signature, that of a timestamp inside it. */
  readonly listedTime: boolean;
  /** It carries a timestamp of some kind, listed or not. */
  readonly hasTime: boolean;
}

const ORGANISATION = '2.5.4.10';

export async function gather(results: readonly CheckedSignature[], titles: readonly string[], source: DirectorySource): Promise<Evidence[]> {
  /** The time a listed authority gave, for a document timestamp itself or for one inside a signature. */
  const listedTimes = await Promise.all(
    results.map(async (result): Promise<Date | null> => {
      if (result.verdict !== 'intact') return null;
      const stamps = result.isTimestamp
        ? [{ certificate: result.certificate, time: result.time }]
        : result.timestamps.filter((stamp) => stamp.standing === 'holds');
      for (const { certificate, time } of stamps)
        if (certificate && time && (await confirmedTimeAuthority(certificate, time, source))) return time;
      return null;
    }),
  );

  return Promise.all(
    results.map(async (result, index): Promise<Evidence> => {
      const covering = results
        .map((other, at) => ({ other, time: listedTimes[at] }))
        .filter(({ other, time }) => other.isTimestamp && time && other.covers > result.covers)
        .sort((a, b) => a.other.covers - b.other.covers)[0];
      const independent = listedTimes[index] ?? covering?.time ?? null;
      const leaf = result.isTimestamp ? null : result.certificate;

      return {
        isTimestamp: result.isTimestamp,
        verdict: result.verdict,
        title: titles[index],
        covers: result.covers,
        coversToEndOfFile: result.coversToEndOfFile,
        onlyCheckingDataAfter: result.onlyCheckingDataAfter,
        hasCertificate: result.certificate !== null,
        certificate: await standingOf(result, independent ?? result.time, source),
        timeIsIndependent: independent !== null,
        isSeal: result.claims?.purpose === 'seal',
        namesOrganisation: !!leaf?.subject.typesAndValues.some((part) => part.type === ORGANISATION && part.value.valueBlock.value !== SELF_MADE),
        statesName: !!leaf && statesPersonsName(leaf),
        identifiers: leaf ? identifiersOf(leaf).map((one) => one.kind) : [],
        listedTime: listedTimes[index] !== null,
        hasTime: result.isTimestamp || result.timestamps.length > 0,
      };
    }),
  );
}

async function standingOf(result: CheckedSignature, moment: Date | null, source: DirectorySource): Promise<Evidence['certificate']> {
  const { certificate, claims } = result;
  if (result.isTimestamp || !certificate || !claims) return 'cannot-check';
  const listed = (await findIssuers(certificate, source))?.listed;
  if (!listed) return claims.qualified ? 'not-on-a-list' : 'not-qualified';
  if (!moment) return 'cannot-check';
  return checkAgainstList(listed.services, listed.list, factsOf(certificate, claims, claims.types), moment).result;
}

/** The worst of several: one thing missing is what the reader has to act on. */
const worst = (standings: readonly Standing[]): Standing =>
  standings.includes('missing') ? 'missing' : standings.includes('cannot') ? 'cannot' : 'met';

export function conditions(evidence: readonly Evidence[]): Condition[] {
  const signatures = evidence.filter((one) => !one.isTimestamp);
  const byReach = [...evidence].sort((a, b) => a.covers - b.covers);
  const lastSignature = [...signatures].sort((a, b) => a.covers - b.covers).at(-1);

  /** One line per signature that has something to say, and the worst of them all. */
  const each = (judge: (one: Evidence) => { standing: Standing; detail?: string }) => {
    const judged = signatures.map((one) => ({ one, ...judge(one) }));
    return {
      standing: judged.length === 0 ? ('missing' as const) : worst(judged.map((entry) => entry.standing)),
      details: judged.flatMap(({ one, detail }) => (detail ? [`${one.title}: ${detail}`] : [])),
    };
  };

  return [
    { id: 'format', title: 'The contract is a PDF or PDF/A', standing: 'met', details: [] },
    {
      id: 'signatures',
      title: 'Every signature is inside the file, with its certificate, and still matches it',
      ...(signatures.length === 0
        ? { standing: 'missing' as const, details: ['No digital signature was found in this file.'] }
        : each((one) => {
            if (one.verdict === 'intact' && one.hasCertificate) return { standing: 'met' };
            if (one.verdict === 'altered') return { standing: 'missing', detail: 'it no longer matches this file.' };
            if (one.verdict === 'broken' || one.verdict === 'intact') return { standing: 'missing', detail: 'it does not hold up.' };
            return { standing: 'cannot', detail: 'it could not be read.' };
          })),
    },
    {
      id: 'qualified',
      title: 'Each certificate was qualified when it was used',
      ...each((one) => {
        if (one.isSeal) return { standing: 'cannot', detail: 'it is an organisation’s seal, not a person’s signature. Ask the land registry.' };
        if (one.certificate === 'not-qualified') return { standing: 'missing', detail: 'its certificate is not a qualified one.' };
        if (one.certificate === 'not-on-a-list')
          return { standing: 'cannot', detail: 'it says its certificate is qualified, but its issuer is not on a list this site could verify.' };
        if (one.certificate === 'cannot-check') return { standing: 'cannot', detail: 'the trusted list did not settle it.' };
        return one.timeIsIndependent
          ? { standing: 'met' }
          : { standing: 'cannot', detail: 'qualified at the time the signer states, which no qualified timestamp confirms.' };
      }),
    },
    {
      id: 'identity',
      title: 'Each certificate has the person’s name and something that identifies them uniquely',
      ...each((one) => {
        const company = one.namesOrganisation ? ' It also names an organisation: other conditions apply when signing for a company (§ 64(2)).' : '';
        if (!one.hasCertificate) return { standing: 'cannot', detail: 'its certificate could not be read.' };
        if (!one.statesName) return { standing: 'missing', detail: `its certificate does not state a name and a surname.${company}` };
        if (one.identifiers.includes('mpsv')) return company ? { standing: 'cannot', detail: company.trim() } : { standing: 'met' };
        if (one.identifiers.length === 0)
          return { standing: 'missing', detail: `no identifying number. The signer can confirm the signature at the land registry office instead.${company}` };
        return {
          standing: 'cannot',
          detail: `it has a number, but not the one the decree refers to (IK MPSV). Ask the land registry whether it is enough.${company}`,
        };
      }),
    },
    {
      id: 'timestamp',
      title: 'A qualified timestamp was added with the last signature or after it',
      ...timestampCondition(evidence, lastSignature),
    },
    {
      id: 'nothing-after',
      title: 'The document was not changed after that',
      ...nothingAfter(byReach.at(-1)),
    },
  ];
}

function timestampCondition(evidence: readonly Evidence[], last: Evidence | undefined): { standing: Standing; details: string[] } {
  if (!last) return { standing: 'missing', details: [] };
  // A timestamp inside the last signature was made with it; one over the document must cover it.
  const candidates = evidence.filter((one) => one === last || (one.isTimestamp && one.covers > last.covers));
  if (candidates.some((one) => one.listedTime)) return { standing: 'met', details: [] };
  if (candidates.some((one) => one.hasTime))
    return { standing: 'missing', details: ['There is a timestamp, but not one from an authority on a list this site could verify as qualified.'] };
  if (evidence.some((one) => one.isTimestamp && one.listedTime))
    return { standing: 'missing', details: ['There is a qualified timestamp, but a signature was added after it.'] };
  return { standing: 'missing', details: ['There is none. Sign a PDF can add one from a qualified authority.'] };
}

function nothingAfter(last: Evidence | undefined): { standing: Standing; details: string[] } {
  if (!last) return { standing: 'cannot', details: [] };
  // One that no longer matches cannot say where the file ended when it was made.
  if (last.verdict !== 'intact') return { standing: 'cannot', details: [`${last.title} does not hold, so it cannot show what came after it.`] };
  if (last.coversToEndOfFile) return { standing: 'met', details: [] };
  if (last.onlyCheckingDataAfter)
    return { standing: 'met', details: ['Only checking data was added after the last one: certificates and revocation answers.'] };
  return {
    standing: 'missing',
    details: ['Something was added after the last one, and this check could not tell that it is only checking data.'],
  };
}

/** What no file can show. Said every time, beside the conditions and not behind an ⓘ. */
export const ONLY_YOU_CAN_CONFIRM: readonly string[] = [
  'that everybody who has to sign has signed',
  'that the contract says what it should, and that this is its final version',
  'that a person signing for a company may do so',
];
