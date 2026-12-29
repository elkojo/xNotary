import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { onlyCheckingDataAfter } from './checking-data';
import { append, appendCheckingData, bytesOf, catalogOf, stream, textOf, withEntries, type Addition } from './checking-data.test-helper';

const CATALOG = '<< /Type /Catalog /Pages 2 0 R /Lang (en) >>';

/** A one-page document with plain tables. `extra` goes into the page; `loose` lies between objects, in no table. */
function document(extra = '', loose = ''): Uint8Array {
  let text = '%PDF-1.7\n';
  const offsets: number[] = [];
  const objects = [
    CATALOG,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R ${extra}>>`,
    stream('BT ET'),
  ];
  objects.forEach((body, index) => {
    offsets.push(text.length);
    text += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  text += loose;
  const at = text.length;
  text += `xref\n0 5\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  return bytesOf(`${text}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`);
}

const signed = document();
const judged = (after: Uint8Array, before = signed) => onlyCheckingDataAfter(after, before.length);

const STORE = { 10: '<< /Certs [11 0 R] >>', 11: stream('a certificate'), 1: withEntries(CATALOG, '/DSS 10 0 R') };
const added = (objects: Record<number, string>, rest: Partial<Addition> = {}, before = signed) =>
  judged(append(before, { objects: { ...STORE, ...objects }, ...rest }), before);

describe('recognises data for checking a signature later', () => {
  it('a store on its own, as Evrotrust writes it', () => {
    expect(judged(appendCheckingData(signed))).toBe(true);
    expect(added({})).toBe(true);
  });

  it('with an entry for each signature, and written inside the catalog', () => {
    expect(
      added({
        10: '<< /Type /DSS /CRLs [12 0 R] /VRI << /ABCD << /Cert [11 0 R] /CRL [12 0 R] /TU (D:20261229) /TS 13 0 R >> >> >>',
        12: stream('a list', '/Filter /FlateDecode '),
        13: stream('a time'),
      }),
    ).toBe(true);
    expect(judged(append(signed, { objects: { 1: withEntries(CATALOG, '/DSS << /Certs [11 0 R] >>'), 11: stream('a certificate') } }))).toBe(true);
  });

  it('whatever the order and spacing of the catalog', () => {
    expect(added({ 1: '<</DSS 10 0 R/Lang(en)/Pages  2 0 R\n/Type/Catalog>>' })).toBe(true);
  });
});

describe('keeps the warning for anything else', () => {
  const refused: Record<string, () => boolean> = {
    'the text of the page replaced': () => added({ 4: stream('BT (other) Tj ET') }),
    'the page replaced': () => added({ 3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 11 0 R >>' }),
    'other pages in the catalog': () => added({ 1: '<< /Type /Catalog /Pages 11 0 R /Lang (en) /DSS 10 0 R >>' }),
    'something run on opening': () => added({ 1: withEntries(CATALOG, '/DSS 10 0 R /OpenAction 11 0 R') }),
    'something missing from the catalog': () => added({ 1: '<< /Type /Catalog /Pages 2 0 R /DSS 10 0 R >>' }),
    'a key given twice in the catalog': () => added({ 1: withEntries(CATALOG, '/DSS 10 0 R /Pages 11 0 R') }),
    'a key given twice, once in disguise': () => added({ 1: withEntries(CATALOG, '/DSS 10 0 R /P#61ges 11 0 R') }),
    'an object that is no part of the store': () => added({ 12: '<< /Type /Annot >>' }),
    'something else inside the store': () => added({ 10: '<< /Certs [11 0 R] /Pages 12 0 R >>', 12: '<< >>' }),
    'a certificate that points somewhere': () => added({ 11: stream('x', '/Resources 3 0 R ') }),
    'a store that points at nothing': () => added({ 10: '<< /Certs [11 0 R 99 0 R] >>' }),
    'extensions that point somewhere': () => added({ 1: withEntries(CATALOG, '/DSS 10 0 R /Extensions 11 0 R') }),
    'no store at all': () => judged(append(signed, { objects: { 1: CATALOG } })),
    'a table that sends a reader elsewhere in the signed part': () => added({}, { pointers: { 4: textOf(signed).indexOf('2 0 obj') } }),
    'a table that skips over what was signed': () => added({}, { previous: 9 }),
    'another trailer key': () => added({}, { trailer: '/Encrypt 11 0 R ' }),
    'loose bytes': () => judged(bytesOf(`${textOf(signed)}% a remark\n`)),
    'bytes after its end': () => judged(bytesOf(`${textOf(appendCheckingData(signed))}5 0 obj\n<< >>\nendobj\n`)),
    'a second revision after it': () => judged(append(appendCheckingData(signed), { objects: { 4: stream('BT (other) Tj ET') } })),
    'nothing at all': () => judged(signed),
  };
  for (const [name, attempt] of Object.entries(refused)) it(name, () => expect(attempt()).toBe(false));

  it('a number the signed page already mentions, left empty for later', () => {
    const prepared = document('/Annots 11 0 R ');
    expect(added({}, {}, prepared)).toBe(false);
    const disguised = document('/Annots 11 % 7\n0 R ');
    expect(added({}, {}, disguised)).toBe(false);
  });

  it('a second catalog the signer left lying in the signed part', () => {
    const other = '<< /Type /Catalog /Pages 4 0 R /Lang (en) >>';
    const prepared = document('', `1 0 obj\n${other}\nendobj\n`);
    expect(catalogOf(prepared).body).toBe(other);
    expect(added({ 1: withEntries(other, '/DSS 10 0 R') }, {}, prepared)).toBe(false);
    expect(added({}, {}, prepared)).toBe(true);
  });

  it('a file whose tables are compressed, which this does not read', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const compressed = await doc.save({ useObjectStreams: true });
    expect(onlyCheckingDataAfter(bytesOf(`${textOf(compressed)}\n${textOf(signed)}`), compressed.length)).toBe(false);
  });

  it('nonsense, without throwing', () => {
    for (const tail of ['1 0 obj <<', '1 0 obj [', '1 0 obj (', '1 0 obj <', 'xref 0 999999999999', '['.repeat(5000), '1 0 obj << /Length 99999 >> stream\n'])
      expect(judged(bytesOf(textOf(signed) + tail))).toBe(false);
  });
});
