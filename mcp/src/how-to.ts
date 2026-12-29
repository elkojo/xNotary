/**
 * How to carry out a task on the site, step by step, for an assistant to lead a person through.
 *
 * Each step says who does it. The assistant explains, opens and checks; the person chooses the
 * file, approves the signature and types every password. That border is the point of this file:
 * a signature is only as good as the signer's sole control over the key (eIDAS, art. 26).
 *
 * In English: the screens it names are English, and the assistant speaks the person's language.
 */
export type By = 'person' | 'assistant';

export interface HowTo {
  readonly title: string;
  readonly before: readonly string[];
  /** A page of the site, from its root. */
  readonly open: string;
  readonly steps: readonly { readonly by: By; readonly do: string }[];
  readonly afterwards: readonly string[];
}

const person = (text: string) => ({ by: 'person' as const, do: text });
const assistant = (text: string) => ({ by: 'assistant' as const, do: text });

const CHECK_RESULT =
  'Ask what the first line of the result says. Good: every signature found still matches the file, and there are as many of them as people who have signed.';
const KEEP_FILE = 'The signed file is the original. A printout, a scan or a copy saved again from another program loses the signature.';

export const HOW_TO = {
  sign_with_certificate: {
    title: 'Sign a PDF with a certificate kept in a file',
    before: [
      'The person needs a key file (.p12 or .pfx) and its password. Without one, use rank_providers, or make_own_certificate when nobody has to have checked the name.',
      'This makes an advanced signature, never a qualified one, whatever the certificate says. If the recipient asks for a qualified signature, use sign_with_provider.',
    ],
    open: '/xsignature/#/document',
    steps: [
      person('Choose the PDF. It is opened in the browser and is not uploaded.'),
      person('Tick "Use a certificate", choose the key file and type its password on that page, never in this chat.'),
      person('Under "Appearance", choose "Visible" and place it on the page, or "Invisible".'),
      person('If the date matters, tick "Add a timestamp". Only a 32-byte fingerprint is sent to the timestamp authority.'),
      person('Read the document once more, then press the button that signs and saves.'),
      assistant('Lead them through check_signed_file with the saved file.'),
    ],
    afterwards: [KEEP_FILE],
  },
  sign_with_provider: {
    title: 'Sign with a qualified provider',
    before: [
      'Use rank_providers with the country that issued their ID or passport, and let them choose.',
      'The provider usually receives the document. Say so, because it is not true of the tools on xNotary.digital.',
      'Ask the recipient first whether they accept a qualified electronic signature from that provider.',
    ],
    open: '/situations/#sign-nocert',
    steps: [
      person('Register with the provider they chose. It checks who they are.'),
      person('Upload the PDF on the provider’s own site or in its app.'),
      person('Read the document there and approve the signature themselves, usually on their phone. Never ask for the code.'),
      person('Download the signed PDF exactly as the provider returns it.'),
      assistant('Lead them through check_signed_file with that file.'),
    ],
    afterwards: [KEEP_FILE, 'Prices and free signatures change. The provider’s page has the last word.'],
  },
  add_second_signature: {
    title: 'Have a second person sign the same PDF',
    before: [
      'Each person signs with whatever they have. The two signatures may come from different providers.',
      'Agree on the final text first. Any change after the first signature breaks it.',
    ],
    open: '/xsignature/#/document',
    steps: [
      person('The first person signs and saves the file.'),
      assistant('Write the message for the next person: "Please add your signature to this file. Do not print it or save it again from another program."'),
      person('Send that signed file, not the original.'),
      person('The second person signs the file they received. If a tool says an earlier signer allowed no more changes, stop: the first person has to sign again without that restriction.'),
      assistant('Lead them through check_signed_file with the final file.'),
    ],
    afterwards: ['Everybody keeps the final file with all the signatures.', KEEP_FILE],
  },
  check_signed_file: {
    title: 'Check a signed file somebody sent, or your own',
    before: ['It takes a signed PDF or a signature container (.asice, .asics).'],
    open: '/xsignature/#/check',
    steps: [
      person('Drop the file on the page. It is read in the browser and is not uploaded.'),
      assistant(CHECK_RESULT),
      person('For a contract meant for the Czech land registry, open "For the Czech land registry" and read what is met, missing or cannot be checked.'),
      person('Press "Save as PDF" or "Save as JSON" to keep the result. It contains the names in the certificates, so it does not belong in this chat.'),
    ],
    afterwards: [
      'The page never says a signature is valid, and you must not either. It says what the file claims and what still matches. Whether it is accepted is up to the recipient.',
      '"Only checking data was added after this" is normal: some providers add certificates after signing.',
    ],
  },
  make_own_certificate: {
    title: 'Make a certificate yourself',
    before: [
      'It shows that the file has not changed and which key signed it. Nobody has checked the name in it. It is not qualified, and offices will not take it for a verified signature.',
    ],
    open: '/xsignature/#/document',
    steps: [
      person('Choose a PDF, tick "Use a certificate" and open "Make your own certificate".'),
      person('Type a name and a new password of at least 10 characters on that page, never in this chat.'),
      person('Press "Make it and save the file" and keep the .p12 file and the password safe. Nobody can restore either.'),
    ],
    afterwards: ['Go on with sign_with_certificate.'],
  },
  timestamp: {
    title: 'Prove that a file existed by a certain time',
    before: [
      'A Bitcoin timestamp is evidence of when a file existed. It is not a qualified electronic timestamp, and it does not show who wrote the file or whether it is true.',
      'If you can run commands on the person’s own computer, you can do it there instead: make the SHA-256 of the file, show it to the person, and call the timestamp tool with it. If you cannot, use these steps. Never ask for the file in the chat.',
    ],
    open: '/xnotary/#/notarize',
    steps: [
      person('Choose the file. Its fingerprint is made in the browser; only those 32 bytes are sent.'),
      person('Review it and create Certificate 1, a PDF that carries the proof.'),
      person('Save Certificate 1 together with the exact original file.'),
      assistant('Say that the proof waits for a Bitcoin block, usually for a few hours, and that it can be completed later under "My certificates".'),
    ],
    afterwards: ['Both files are needed later. If the original is saved again or changed, the proof no longer matches it.'],
  },
  verify_timestamp: {
    title: 'Verify a timestamp proof',
    before: ['The person needs the original file, unchanged, and its Certificate 1 or .ots file.'],
    open: '/xnotary/#/verify',
    steps: [
      person('Add the document and its certificate on the page and press "Verify".'),
      assistant('Ask for the heading of the result and explain it. "Verified" means the file matches and existed by the time shown. "Pending" and "not checked" are not a yes.'),
    ],
    afterwards: ['It can be verified without this site too: ots verify file.pdf.ots'],
  },
} as const satisfies Record<string, HowTo>;

export type Task = keyof typeof HOW_TO;
export const TASKS = Object.keys(HOW_TO) as [Task, ...Task[]];
