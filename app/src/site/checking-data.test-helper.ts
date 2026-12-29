/** Appends to a PDF the way a signing provider does, or the way somebody pretending to be one would. */

export const bytesOf = (text: string): Uint8Array => Uint8Array.from(text, (character) => character.charCodeAt(0) & 0xff);
export const textOf = (bytes: Uint8Array): string => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');

export interface Addition {
  /** Object number → what stands between `obj` and `endobj`. */
  readonly objects: Readonly<Record<number, string>>;
  /** Table entries that name no added object: number → offset. */
  readonly pointers?: Readonly<Record<number, number>>;
  readonly trailer?: string;
  readonly previous?: number;
}

export const stream = (data: string, keys = ''): string => `<< /Length ${data.length} ${keys}>>\nstream\n${data}\nendstream`;

const lastTable = (text: string): number => Number([...text.matchAll(/startxref\s+(\d+)/g)].at(-1)![1]);

export function append(pdf: Uint8Array, addition: Addition): Uint8Array {
  const before = textOf(pdf);
  const root = [...before.matchAll(/\/Root (\d+) 0 R/g)].at(-1)![1];
  const info = [...before.matchAll(/\/Info (\d+) 0 R/g)].at(-1)?.[1];
  let text = before.endsWith('\n') ? before : `${before}\n`;
  const offsets: Record<number, number> = { ...addition.pointers };
  for (const [number, body] of Object.entries(addition.objects)) {
    offsets[Number(number)] = text.length;
    text += `${number} 0 obj\n${body}\nendobj\n`;
  }
  const at = text.length;
  text += 'xref\n0 1\n0000000000 65535 f \n';
  for (const [number, offset] of Object.entries(offsets)) text += `${number} 1\n${String(offset).padStart(10, '0')} 00000 n \n`;
  text += `trailer\n<< /Size 900 /Root ${root} 0 R ${info ? `/Info ${info} 0 R ` : ''}/Prev ${addition.previous ?? lastTable(before)} ${addition.trailer ?? ''}>>\n`;
  return bytesOf(`${text}startxref\n${at}\n%%EOF\n`);
}

/** What stands between `obj` and `endobj` for the catalog in force, for a file with plain tables. */
export function catalogOf(pdf: Uint8Array): { readonly number: number; readonly body: string } {
  const text = textOf(pdf);
  const number = Number([...text.matchAll(/\/Root (\d+) 0 R/g)].at(-1)![1]);
  const body = [...text.matchAll(new RegExp(`(?:^|[\\r\\n])${number} 0 obj\\s*([\\s\\S]*?)\\s*endobj`, 'g'))].at(-1)![1];
  return { number, body };
}

/** Add `entries` to a catalog. */
export const withEntries = (body: string, entries: string): string => body.replace(/>>$/, `${entries} >>`);

/** A certificate and a revocation answer, as Evrotrust appends them after signing. */
export function appendCheckingData(pdf: Uint8Array): Uint8Array {
  const { number, body } = catalogOf(pdf);
  return append(pdf, {
    objects: {
      800: '<< /Certs [801 0 R] /OCSPs [802 0 R] >>',
      801: stream('a certificate'),
      802: stream('an answer'),
      [number]: withEntries(body, '/Extensions << /ADBE << /BaseVersion /1.7 /ExtensionLevel 8 >> >> /DSS 800 0 R'),
    },
  });
}
