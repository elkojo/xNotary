/**
 * Signatures left behind in a file that was written out again after signing.
 *
 * A signature names the exact stretches of the file it covers. When another program saves the
 * whole file again, the signature dictionary often survives while everything around it moves,
 * and the stretches it names no longer fit. `findSignatures` reads bytes at the places a
 * signature names, so it passes over such a leftover, and the reader would be told the file was
 * never signed, which is wrong in the way that matters most.
 *
 * So this looks at the file's objects instead. It is the one place that does, and only for
 * signatures the byte search did not place: nothing found here can hold, whatever its value says.
 */
import type { PDFArray as PdfArray, PDFDict as PdfDict } from '@cantoo/pdf-lib';

import { parsePdfDate, type FoundSignature } from './find';

/** Every signature in the file's objects that `found` does not already account for. */
export async function findDisplaced(pdf: Uint8Array, found: readonly FoundSignature[]): Promise<FoundSignature[]> {
  const { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString } = await import('@cantoo/pdf-lib');

  let objects;
  try {
    const doc = await PDFDocument.load(pdf, { updateMetadata: false, ignoreEncryption: true });
    objects = doc.context.enumerateIndirectObjects().map(([, object]) => object);
  } catch {
    // A file too damaged to read as objects has nothing to add to what the byte search said.
    return [];
  }

  const text = (dictionary: PdfDict, key: string): string | null => {
    const value = dictionary.lookup(PDFName.of(key));
    return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : null;
  };
  const name = (dictionary: PdfDict, key: string): string | null => {
    const value = dictionary.lookup(PDFName.of(key));
    return value instanceof PDFName ? value.decodeText() : null;
  };
  const numbersOf = (array: PdfArray): number[] =>
    array.asArray().map((_, index) => {
      const value = array.lookup(index);
      return value instanceof PDFNumber ? value.asNumber() : Number.NaN;
    });

  const placed = new Set(found.map((signature) => signature.byteRange.join(' ')));
  const seen = new Set<PdfDict>();
  const displaced: FoundSignature[] = [];

  const consider = (dictionary: PdfDict) => {
    if (seen.has(dictionary)) return;
    seen.add(dictionary);

    const range = dictionary.lookup(PDFName.of('ByteRange'));
    const contents = dictionary.lookup(PDFName.of('Contents'));
    if (!(range instanceof PDFArray)) return;
    if (!(contents instanceof PDFHexString || contents instanceof PDFString)) return;

    const numbers = numbersOf(range);
    if (numbers.length !== 4 || numbers.some((number) => !Number.isFinite(number) || number < 0)) return;
    if (placed.has(numbers.join(' ')) || fits(pdf, numbers)) return;

    const token = contents.asBytes();
    // A place kept for a signature that was never made.
    if (token.every((byte) => byte === 0)) return;

    const stated = text(dictionary, 'M');
    displaced.push({
      byteRange: [0, 0, 0, 0],
      token,
      subFilter: name(dictionary, 'SubFilter'),
      type: name(dictionary, 'Type'),
      permits: null,
      reason: text(dictionary, 'Reason'),
      location: text(dictionary, 'Location'),
      name: text(dictionary, 'Name'),
      signingTime: stated === null ? null : parsePdfDate(stated),
      coversToEndOfFile: false,
      displaced: true,
    });
  };

  for (const object of objects) {
    if (!(object instanceof PDFDict)) continue;
    consider(object);
    // A field may hold its signature directly rather than by reference.
    const value = object.get(PDFName.of('V'));
    if (value instanceof PDFDict) consider(value);
  }
  return displaced;
}

/** Whether the range still lines up with a hex string, so that nothing can be said to have moved. */
function fits(pdf: Uint8Array, [first, firstLength, second, secondLength]: number[]): boolean {
  if (second < first + firstLength || second + secondLength > pdf.length) return false;
  return pdf[first + firstLength] === 0x3c && pdf[second - 1] === 0x3e;
}
