/**
 * What the check found, as something to keep or send: JSON for programs, and text that is laid
 * out as a PDF for people. One structure, made once, so the two cannot say different things.
 *
 * It repeats the screen and adds nothing. No "valid", because the screen never says it; every
 * result carries what was not checked; and an identifying number is named by kind and left out,
 * because a report gets passed on more freely than the file it is about.
 */
import type { ContainerFile } from './asic/types';
import type { Condition } from './land-registry';
import type { IdentifierKind } from './identifiers';
import { printable } from './printable';

/** Bumped when a field changes meaning or goes away; adding one does not. */
export const REPORT_VERSION = 1;

/** What SignerChecks established about one signature, handed up as it stands on the screen. */
export interface SignerFindings {
  /** Every lookup has answered or failed. Until then nothing here may be saved. */
  readonly settled: boolean;
  /** This site's copy of the trusted lists could not be read. */
  readonly listsUnreachable: boolean;
  /** What dates it, and whether an authority on a verified list says so. */
  readonly time: { readonly at: string; readonly confirmedBy: { readonly authority: string | null; readonly list: string } | null } | null;
  /** The certificate names itself as its issuer: nobody but the signer stands behind the name. */
  readonly selfMade: boolean;
  readonly trustedList: {
    readonly list: string;
    readonly result: 'qualified' | 'not-qualified' | 'cannot-check';
    readonly detail: string;
    /** The list's own issue date, and the day this site read it. */
    readonly issued: string | null;
    readonly readOn: string | null;
    readonly outOfDate: boolean;
  } | null;
  readonly level: { readonly title: string; readonly confirmed: boolean } | null;
  readonly revocation: { readonly status: 'not-revoked-when-signed' | 'reported-revoked' | 'not-checked'; readonly detail: string };
}

export interface ReportedResult {
  readonly title: string;
  readonly kind: 'signature' | 'timestamp';
  readonly verdict: 'intact' | 'altered' | 'broken' | 'covers-nothing' | 'cannot-check' | 'unreadable';
  readonly detail: string;
  readonly signedBy: string | null;
  readonly issuedBy: string | null;
  readonly statedTime: string | null;
  /** For a PDF: whether it covers everything to the end. Null for a container, and where the file was rewritten, since nobody can say. */
  readonly coversToEndOfFile: boolean | null;
  /** What follows it is only certificates and revocation answers for checking it later. */
  readonly onlyCheckingDataAfter: boolean | null;
  /** For a container: the files it covers and still match. */
  readonly coversFiles: readonly string[] | null;
  readonly certificate: { readonly serial: string; readonly notBefore: string; readonly notAfter: string; readonly sha256: string } | null;
  readonly identifiers: readonly IdentifierKind[];
  readonly findings: SignerFindings;
}

export interface CheckReport {
  readonly format: 'xsignature-check-report';
  readonly version: typeof REPORT_VERSION;
  readonly made: string;
  readonly tool: { readonly name: 'xSignature'; readonly version: string; readonly build: string };
  readonly file: { readonly name: string; readonly bytes: number | null; readonly sha256: string | null; readonly kind: 'pdf' | 'container' };
  readonly summary: string;
  readonly limits: readonly string[];
  readonly results: readonly ReportedResult[];
  readonly filesInside: readonly { readonly name: string; readonly bytes: number; readonly covered: boolean }[] | null;
  readonly landRegistry: readonly Condition[] | null;
}

export const LIMITS: readonly string[] = [
  'This report says what was found in the file. It does not say that a signature is valid, and it confirms nobody’s identity.',
  'Names are read out of certificates. Whoever issued the certificate put them there; this check did not verify the person.',
  'A trusted list was read from a copy on this site, on the day shown. Revocation is reported only where it says so.',
  'This report is not signed. Anybody can change it, so check the file itself again if it matters.',
];

export function buildReport(input: Omit<CheckReport, 'format' | 'version' | 'limits'>): CheckReport {
  return { format: 'xsignature-check-report', version: REPORT_VERSION, limits: LIMITS, ...input };
}

export const reportJson = (report: CheckReport): string => `${JSON.stringify(report, null, 2)}\n`;

export const insideOf = (files: readonly ContainerFile[]): CheckReport['filesInside'] =>
  files.map((file) => ({ name: file.name, bytes: file.bytes.length, covered: file.coveredBy.length > 0 }));

// --- For people ------------------------------------------------------------------------------

/** Text out of a file must arrive as text: a name cannot be allowed to add a heading or a link. */
const plain = (text: string): string => printable(text).replace(/[!-/:-@[-`{-~]/g, '\\$&');

const UTC = (iso: string): string => `${iso.replace('T', ' ').replace(/\.\d{3}Z$/, '')} UTC`;

const VERDICTS: Record<ReportedResult['verdict'], (noun: string) => string> = {
  intact: (noun) => `What it covers has not changed since it was ${noun}.`,
  altered: (noun) => `This is not what was ${noun}: it no longer matches.`,
  broken: () => 'It does not hold up.',
  'covers-nothing': () => 'It covers none of the files here.',
  'cannot-check': () => 'It could not be checked, which says nothing either way.',
  unreadable: () => 'It could not be read.',
};

const LISTED: Record<'qualified' | 'not-qualified' | 'cannot-check', string> = {
  qualified: 'treats the certificate as qualified',
  'not-qualified': 'does not treat the certificate as qualified',
  'cannot-check': 'did not settle whether the certificate is qualified',
};

const REVOCATION: Record<SignerFindings['revocation']['status'], string> = {
  'not-revoked-when-signed': 'not revoked when the signature was made',
  'reported-revoked': 'reported as revoked',
  'not-checked': 'not established',
};

const STANDINGS: Record<Condition['standing'], string> = { met: 'Met', missing: 'Missing', cannot: 'Cannot be checked here' };

const IDENTIFIERS: Record<IdentifierKind, string> = {
  mpsv: 'IK MPSV',
  'identity-card': 'identity card number',
  passport: 'passport number',
  personal: 'personal number',
  tax: 'tax number',
  other: 'the issuer’s own number',
};

/** The report as Markdown, for `markdownToPdf`. */
export function reportMarkdown(report: CheckReport, options: { readonly lettersMissing?: boolean } = {}): string {
  const out: string[] = [
    '# Check of a signed file',
    '',
    `**${plain(report.file.name)}**`,
    '',
    report.summary ? plain(report.summary) : 'No timestamp and no digital signature was found.',
    '',
    `- Checked: ${UTC(report.made)}, in xSignature ${plain(report.tool.version)}, on the user's own device`,
  ];
  if (report.file.bytes !== null) out.push(`- Size: ${report.file.bytes.toLocaleString('en')} bytes`);
  if (report.file.sha256) out.push(`- SHA-256: \`${report.file.sha256}\``);
  if (options.lettersMissing)
    out.push('', '**Some letters could not be drawn here** and show as empty boxes. The JSON version of this report has them.');

  out.push('', '## What this report does not say', '', ...report.limits.map((limit) => `- ${limit}`));

  for (const result of report.results) out.push('', `## ${plain(result.title)}`, '', ...describe(result));

  if (report.filesInside) {
    out.push('', '## Files in the container', '');
    for (const file of report.filesInside)
      out.push(`- ${plain(file.name)}: ${file.covered ? 'covered by a signature that holds' : '**not covered by any signature that holds**'}`);
  }

  if (report.landRegistry) {
    out.push('', '## Conditions of the Czech land registry', '', 'Decree 357/2013 Coll., §§ 64 and 65. This does not mean the land registry will accept the file.', '');
    for (const line of report.landRegistry) out.push(`- **${STANDINGS[line.standing]}:** ${plain([line.title, ...line.details].join('. ').replace(/\.\. /g, '. '))}`);
  }
  return `${out.join('\n')}\n`;
}

function describe(result: ReportedResult): string[] {
  const noun = result.kind === 'timestamp' ? 'stamped' : 'signed';
  const { findings } = result;
  const out = [`**${VERDICTS[result.verdict](noun)}** ${plain(result.detail)}`.trim(), ''];
  if (result.signedBy) out.push(`- Signed by, as the certificate names them: **${plain(result.signedBy)}**`);
  if (result.issuedBy) out.push(`- Certificate issued by: ${plain(result.issuedBy)}`);
  if (result.certificate) {
    out.push(`- Certificate dates: ${result.certificate.notBefore.slice(0, 10)} to ${result.certificate.notAfter.slice(0, 10)}`);
    out.push(`- Certificate serial number: \`${result.certificate.serial}\``);
  }
  if (result.kind === 'signature' && result.certificate)
    out.push(`- Identifying number in it: ${result.identifiers.length ? `${result.identifiers.map((kind) => IDENTIFIERS[kind]).join(', ')}, left out of this report` : 'none'}`);
  if (findings.time) {
    const by = findings.time.confirmedBy;
    out.push(
      by
        ? `- Time: ${UTC(findings.time.at)}, from ${plain(by.authority ?? 'an authority')}, on the trusted list of ${plain(by.list)}`
        : `- Stated time: ${UTC(findings.time.at)}, confirmed by nobody on a list this site could verify`,
    );
  } else if (result.statedTime) out.push(`- Stated time: ${UTC(result.statedTime)}, not confirmed`);
  if (result.onlyCheckingDataAfter) out.push('- Only checking data follows it: certificates and revocation answers');
  else if (result.coversToEndOfFile === false) out.push('- Something follows it in the file that it does not cover');
  if (result.coversFiles) out.push(`- Covers: ${result.coversFiles.map(plain).join(', ') || 'nothing here'}`);

  if (result.kind === 'signature' && result.certificate) {
    const list = findings.trustedList;
    if (findings.selfMade) out.push('- **The signer made this certificate themselves. Nobody checked the name.**');
    else if (findings.listsUnreachable) out.push('- Trusted list: could not be read, so this was not checked');
    else if (list) {
      out.push(
        `- Trusted list of ${plain(list.list)}: ${LISTED[list.result]}. ${plain(list.detail)}`.trim(),
        `- That list: ${list.issued ? `issued ${list.issued.slice(0, 10)}, ` : ''}read by this site on ${plain(list.readOn ?? 'an unknown day')}${list.outOfDate ? ', and since out of date' : ''}`,
      );
    } else out.push('- Trusted list: its issuer is not on a list this site could verify');
    if (findings.level) out.push(`- Level: ${plain(findings.level.title)}${findings.level.confirmed ? '' : ', by its own statement or without everything confirmed'}`);
    out.push(`- Revocation: ${REVOCATION[findings.revocation.status]}. ${plain(findings.revocation.detail)}`.trim());
  }
  return out;
}
