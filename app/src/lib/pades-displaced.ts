/**
 * Signatures left behind in a PDF that was written out again after signing.
 *
 * The dictionary often survives such a save while everything around it moves, so the byte range
 * it names no longer fits and the scan in `pades.ts` passes over it. Without this the reader is
 * told the file carries no signature, when it carries one that no longer matches. The same check
 * is made in xSignature (`verify/displaced.ts`), which shares no code with this app by rule.
 */
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber } from 'pdf-lib';

/** How many signature dictionaries name a byte range that is not in `placed`. */
export async function countDisplaced(pdf: Uint8Array, placed: ReadonlySet<string>): Promise<number> {
  let objects;
  try {
    const doc = await PDFDocument.load(pdf, { updateMetadata: false, ignoreEncryption: true });
    objects = doc.context.enumerateIndirectObjects().map(([, object]) => object);
  } catch {
    return 0;
  }

  const seen = new Set<PDFDict>();
  let count = 0;
  const consider = (dictionary: PDFDict) => {
    if (seen.has(dictionary)) return;
    seen.add(dictionary);

    const range = dictionary.lookup(PDFName.of('ByteRange'));
    const contents = dictionary.lookup(PDFName.of('Contents'));
    if (!(range instanceof PDFArray) || !(contents instanceof PDFHexString)) return;
    const numbers = range.asArray().map((_, index) => {
      const value = range.lookup(index);
      return value instanceof PDFNumber ? value.asNumber() : Number.NaN;
    });
    if (numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n) || n < 0)) return;
    if (placed.has(numbers.join(' '))) return;
    // A place kept for a signature that was never made.
    if (/^[0\s]*$/.test(contents.asString())) return;
    count++;
  };

  for (const object of objects) {
    if (!(object instanceof PDFDict)) continue;
    consider(object);
    const value = object.get(PDFName.of('V'));
    if (value instanceof PDFDict) consider(value);
  }
  return count;
}
