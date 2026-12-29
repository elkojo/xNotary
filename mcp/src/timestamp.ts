/**
 * A timestamp from a fingerprint: the same stamp() the site uses, so the proof is the same.
 *
 * stamp() adds 16 random bytes and hashes again before anything is sent, so the calendars cannot
 * recognise the file even if they know its fingerprint. A fresh proof is pending, and is said to
 * be nothing more (invariant 3). Nothing of it is kept here: the answer is the only copy.
 */
import { ASSISTANT_WARNING } from '../../app/src/site/assistant-warning';
import { fromHex, toHex } from '../../app/src/lib/hash';
import { CALENDAR_URLS, OtsError, stamp } from '../../app/src/lib/ots';
import { BadRequest, type Lang, type Site } from './guide';

/** The fingerprint of no bytes at all: what a failed read gives, and never what anybody means. */
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const PATIENCE = 20_000;

export async function timestamp(site: Site, sha256: string, lang: Lang, mayStamp: () => Promise<boolean>, patience = PATIENCE) {
  const page = `${site.origin}/xnotary/#/notarize`;
  if (sha256 === EMPTY) throw new BadRequest('That is the fingerprint of an empty file. Read the file again and make the SHA-256 of its contents.');
  if (!(await mayStamp())) throw new BadRequest(`Too many timestamps at the moment. Nothing was made. Try again in a minute, or use ${page}.`);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OtsError('late')), patience);
  });
  let made;
  try {
    made = await Promise.race([stamp(fromHex(sha256)), late]);
  } catch (error) {
    if (!(error instanceof OtsError)) throw error;
    throw new BadRequest(`The timestamp calendars did not answer. No proof was made. Try again later, or use ${page}.`);
  } finally {
    clearTimeout(timer);
  }

  const { ots, errors } = made;
  return {
    status: 'pending',
    sha256,
    calendars: `${CALENDAR_URLS.length - errors.length} of ${CALENDAR_URLS.length} accepted it`,
    proof: {
      saveAs: 'the full name of the file, with .ots added',
      encoding: 'base64',
      data: btoa(String.fromCharCode(...ots)),
      sha256: toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(ots)))),
    },
    warning: ASSISTANT_WARNING[lang],
    next: [
      'Decode proof.data into a file next to the original, without overwriting one, and check that the SHA-256 of what you saved is proof.sha256. This answer is the only copy.',
      'Tell the person: the proof is pending. It becomes evidence once a Bitcoin block confirms it, usually within a few hours. Do not call it confirmed before that.',
      'They must keep the original unchanged, together with the .ots file.',
      `Later they add both at ${site.origin}/xnotary/#/verify, which completes the proof, or run: ots upgrade, then ots verify.`,
      'It shows when the file existed, not who wrote it. It is not a qualified electronic timestamp.',
    ],
  };
}
