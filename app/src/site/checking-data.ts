/**
 * Is what follows a signature in a PDF only the data needed to check it later?
 *
 * Providers such as Evrotrust sign and then append a "document security store" (`/DSS`): the
 * certificates and revocation answers that let the signature be checked years from now (PAdES
 * B-LT). No signature covers those bytes, so a check that only compares lengths warns about them
 * exactly as it warns about a page slipped in after signing.
 *
 * This answers yes only when the whole addition is understood and none of it can reach the
 * document: one revision, on top of the signed one, in which every new object is part of the
 * store, nothing the signed document defines or refers to is given a new meaning, and the
 * catalog is the same but for `/DSS` and `/Extensions`. Everything else, including anything this
 * cannot read, is no: the warning stays. In particular a file with compressed cross-reference
 * tables is not read here, and keeps it.
 *
 * It works on the bytes through the cross-reference tables, as a reader does, and not through a
 * library that scans for objects: a signer who prepared the file could leave a second version of
 * an object lying in the signed part, and only the tables say which of the two is shown.
 */

type Value =
  | { readonly kind: 'dict'; readonly entries: ReadonlyMap<string, Value> }
  | { readonly kind: 'array'; readonly items: readonly Value[] }
  | { readonly kind: 'ref'; readonly number: number; readonly generation: number }
  /** A number, name, string, boolean or null, as written. */
  | { readonly kind: 'atom'; readonly text: string };

type Dict = Extract<Value, { kind: 'dict' }>;

interface IndirectObject {
  readonly number: number;
  readonly generation: number;
  readonly offset: number;
  readonly value: Value;
  readonly isStream: boolean;
}

interface Table {
  /** Object number → where it is; free entries are kept apart. */
  readonly used: ReadonlyMap<number, { readonly offset: number; readonly generation: number }>;
  readonly free: readonly number[];
  readonly trailer: Dict;
}

/** Thrown for anything not understood. Never leaves this file. */
class NotUnderstood extends Error {}

const refuse = (why: string): never => {
  throw new NotUnderstood(why);
};

const WHITE = /[\0\t\n\f\r ]/;
const DELIMITER = /[()<>[\]{}/%]/;

class Reader {
  constructor(
    readonly text: string,
    public at: number,
  ) {}

  skip(): void {
    for (;;) {
      while (this.at < this.text.length && WHITE.test(this.text[this.at]!)) this.at += 1;
      if (this.text[this.at] !== '%') return;
      while (this.at < this.text.length && !/[\r\n]/.test(this.text[this.at]!)) this.at += 1;
    }
  }

  /** A run of ordinary characters: a number or a keyword. */
  word(): string {
    this.skip();
    const from = this.at;
    while (this.at < this.text.length && !WHITE.test(this.text[this.at]!) && !DELIMITER.test(this.text[this.at]!)) this.at += 1;
    return this.text.slice(from, this.at);
  }

  peek(): string {
    const from = this.at;
    const word = this.word();
    this.at = from;
    return word;
  }

  expect(keyword: string): void {
    if (this.word() !== keyword) refuse(`expected ${keyword}`);
  }

  integer(): number {
    const word = this.word();
    return /^\d{1,15}$/.test(word) ? Number(word) : refuse('expected a number');
  }

  value(depth = 0): Value {
    if (depth > 100) refuse('nested too deeply');
    this.skip();
    const { text } = this;
    const first = text[this.at];
    if (first === '/') return { kind: 'atom', text: `/${this.name()}` };
    if (first === '(') return this.literal();
    if (first === '[') {
      this.at += 1;
      const items: Value[] = [];
      for (;;) {
        this.skip();
        if (text[this.at] === ']') break;
        items.push(this.value(depth + 1));
      }
      this.at += 1;
      return { kind: 'array', items };
    }
    if (first === '<' && text[this.at + 1] === '<') {
      this.at += 2;
      const entries = new Map<string, Value>();
      for (;;) {
        this.skip();
        if (text.startsWith('>>', this.at)) break;
        if (text[this.at] !== '/') refuse('expected a key');
        const key = this.name();
        // Readers disagree about which of two wins, so neither can be relied on.
        if (entries.has(key)) refuse('a key given twice');
        entries.set(key, this.value(depth + 1));
      }
      this.at += 2;
      return { kind: 'dict', entries };
    }
    if (first === '<') {
      const end = text.indexOf('>', this.at);
      if (end < 0) refuse('unfinished string');
      const hex = text.slice(this.at, end + 1);
      this.at = end + 1;
      return { kind: 'atom', text: hex };
    }

    const word = this.word();
    if (/^\d+$/.test(word)) {
      const after = this.at;
      const generation = this.word();
      if (/^\d+$/.test(generation) && this.word() === 'R') return { kind: 'ref', number: Number(word), generation: Number(generation) };
      this.at = after;
    }
    if (!/^([+-]?[\d.]+|true|false|null)$/.test(word)) refuse('not a value');
    return { kind: 'atom', text: word };
  }

  /** `/D#53S` is another way to write `/DSS`. */
  private name(): string {
    this.at += 1;
    const from = this.at;
    while (this.at < this.text.length && !WHITE.test(this.text[this.at]!) && !DELIMITER.test(this.text[this.at]!)) this.at += 1;
    return this.text.slice(from, this.at).replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  }

  private literal(): Value {
    const from = this.at;
    let depth = 0;
    for (; this.at < this.text.length; this.at += 1) {
      const character = this.text[this.at];
      if (character === '\\') this.at += 1;
      else if (character === '(') depth += 1;
      else if (character === ')' && --depth === 0) {
        this.at += 1;
        return { kind: 'atom', text: this.text.slice(from, this.at) };
      }
    }
    return refuse('unfinished string');
  }

  object(): IndirectObject {
    this.skip();
    const offset = this.at;
    const number = this.integer();
    const generation = this.integer();
    this.expect('obj');
    const value = this.value();
    return { number, generation, offset, value, isStream: this.peek() === 'stream' };
  }

  /** Step over the rest of an object just read, checking that it ends where it says. */
  finish(object: IndirectObject): void {
    if (object.isStream) {
      const length = object.value.kind === 'dict' ? object.value.entries.get('Length') : undefined;
      if (length?.kind !== 'atom' || !/^\d+$/.test(length.text)) return refuse('a stream of unstated length');
      this.expect('stream');
      if (this.text[this.at] === '\r') this.at += 1;
      if (this.text[this.at] !== '\n') refuse('a stream that does not start');
      this.at += 1 + Number(length.text);
      if (!/^\r?\n?endstream/.test(this.text.slice(this.at, this.at + 11))) refuse('a stream that does not end');
      this.expect('endstream');
    }
    this.expect('endobj');
  }

  table(): Table {
    this.expect('xref');
    const used = new Map<number, { offset: number; generation: number }>();
    const free: number[] = [];
    while (this.peek() !== 'trailer') {
      const first = this.integer();
      const count = this.integer();
      for (let number = first; number < first + count; number += 1) {
        const offset = this.integer();
        const generation = this.integer();
        const state = this.word();
        if (used.has(number) || free.includes(number)) refuse('an object listed twice');
        if (state === 'n') used.set(number, { offset, generation });
        else if (state === 'f') free.push(number);
        else refuse('not a table entry');
      }
    }
    this.expect('trailer');
    const trailer = this.value();
    if (trailer.kind !== 'dict') return refuse('no trailer');
    if (trailer.entries.has('XRefStm') || trailer.entries.has('Encrypt')) refuse('compressed or encrypted');
    return { used, free, trailer };
  }
}

/** Where the last table is, read from the very end of a revision. */
function lastTableAt(revision: string): number {
  const match = /startxref\s+(\d{1,15})\s+%%EOF\s*$/.exec(revision.slice(-200));
  return match ? Number(match[1]) : refuse('no end of file');
}

function refsIn(value: Value, into: Set<number>): void {
  if (value.kind === 'ref') into.add(value.number);
  if (value.kind === 'array') for (const item of value.items) refsIn(item, into);
  if (value.kind === 'dict') for (const entry of value.entries.values()) refsIn(entry, into);
}

const hasRefs = (value: Value): boolean => {
  const found = new Set<number>();
  refsIn(value, found);
  return found.size > 0;
};

/** The same text for the same value, whatever the order of its keys and the spacing. */
function canonical(value: Value | undefined): string {
  if (!value) return 'absent';
  if (value.kind === 'atom') return value.text;
  if (value.kind === 'ref') return `${value.number} ${value.generation} R`;
  if (value.kind === 'array') return `[${value.items.map(canonical).join(' ')}]`;
  const entries = [...value.entries].map(([key, entry]) => `${JSON.stringify(key)} ${canonical(entry)}`);
  return `<<${entries.sort().join(' ')}>>`;
}

/** The document as it was signed: what it defines, and every object it mentions. */
function signedRevision(text: string) {
  const start = lastTableAt(text);
  const objects = new Map<number, { offset: number; generation: number }>();
  const released = new Set<number>();
  let trailer: Dict | null = null;
  const seen = new Set<number>();
  for (let at: number | null = start; at !== null; ) {
    if (seen.has(at)) refuse('tables in a circle');
    seen.add(at);
    const table: Table = new Reader(text, at).table();
    trailer ??= table.trailer;
    // Newest first, so what is already known wins.
    for (const [number, entry] of table.used) if (!objects.has(number) && !released.has(number)) objects.set(number, entry);
    for (const number of table.free) if (!objects.has(number)) released.add(number);
    const previous = table.trailer.entries.get('Prev');
    if (previous && (previous.kind !== 'atom' || !/^\d+$/.test(previous.text))) refuse('no previous table');
    at = previous?.kind === 'atom' ? Number(previous.text) : null;
  }

  const mentioned = new Set<number>();
  refsIn(trailer!, mentioned);
  const values = new Map<number, Value>();
  for (const [number, entry] of objects) {
    const object = new Reader(text, entry.offset).object();
    if (object.number !== number || object.generation !== entry.generation) refuse('a table that points elsewhere');
    refsIn(object.value, mentioned);
    values.set(number, object.value);
  }
  return { start, trailer: trailer!, values, mentioned };
}

const STORE_LISTS = ['Certs', 'OCSPs', 'CRLs'];
const PER_SIGNATURE_LISTS = ['Cert', 'OCSP', 'CRL'];
const STREAM_KEYS = ['Type', 'Length', 'Filter', 'DecodeParms'];

/** Walk the store and return the new objects it is made of. Refuses anything that is not part of one. */
function objectsOfStore(store: Value, added: ReadonlyMap<number, IndirectObject>, signed: ReadonlyMap<number, Value>): Set<number> {
  const visited = new Set<number>();
  const follow = (value: Value): Value => {
    if (value.kind !== 'ref') return value;
    const object = added.get(value.number);
    if (!object) return signed.get(value.number) ?? refuse('points at nothing');
    visited.add(value.number);
    return object.isStream ? refuse('a stream where a structure belongs') : object.value;
  };
  const stream = (value: Value) => {
    if (value.kind !== 'ref') return refuse('not a stream');
    const object = added.get(value.number);
    // One already in the signed document is covered, and adds nothing.
    if (!object) return signed.has(value.number) ? undefined : refuse('points at nothing');
    visited.add(value.number);
    if (!object.isStream || object.value.kind !== 'dict') return refuse('not a stream');
    if ([...object.value.entries.keys()].some((key) => !STREAM_KEYS.includes(key)) || hasRefs(object.value)) refuse('not plain data');
  };
  const dict = (value: Value): Dict => {
    const followed = follow(value);
    return followed.kind === 'dict' ? followed : refuse('not a dictionary');
  };
  const list = (value: Value) => {
    const followed = follow(value);
    if (followed.kind !== 'array') return refuse('not a list');
    followed.items.forEach(stream);
  };

  for (const [key, value] of dict(store).entries) {
    if (STORE_LISTS.includes(key)) list(value);
    else if (key === 'VRI')
      for (const perSignature of dict(value).entries.values())
        for (const [inner, one] of dict(perSignature).entries) {
          if (PER_SIGNATURE_LISTS.includes(inner)) list(one);
          else if (inner === 'TS') stream(one);
          else if (!(inner === 'TU' || inner === 'Type') || one.kind !== 'atom') refuse('not part of a store');
        }
    else if (key !== 'Type' || value.kind !== 'atom') refuse('not part of a store');
  }
  return visited;
}

/**
 * @param end Where the signature's coverage stops, which is where the signed revision ends.
 */
export function onlyCheckingDataAfter(pdf: Uint8Array, end: number): boolean {
  try {
    if (end <= 0 || end >= pdf.length) return false;
    // One character per byte, so positions survive.
    const text = new TextDecoder('latin1').decode(pdf);
    const signed = signedRevision(text.slice(0, end));

    const reader = new Reader(text, end);
    const added = new Map<number, IndirectObject>();
    while (reader.peek() !== 'xref') {
      const object = reader.object();
      reader.finish(object);
      if (added.has(object.number)) return false;
      added.set(object.number, object);
    }
    reader.skip();
    const tableAt = reader.at;
    const table = reader.table();
    reader.expect('startxref');
    if (reader.integer() !== tableAt || lastTableAt(text) !== tableAt) return false;
    if (!/^\s+%%EOF\s*$/.test(text.slice(reader.at))) return false;

    // The table lists the objects just read, where they were read, and nothing else.
    if (table.used.size !== added.size || table.free.some((number) => number !== 0)) return false;
    for (const [number, entry] of table.used) {
      const object = added.get(number);
      if (!object || object.offset !== entry.offset || object.generation !== entry.generation) return false;
    }

    // It continues the signed revision, with the same catalog and the same document information.
    const { entries } = table.trailer;
    if ([...entries.keys()].some((key) => !['Size', 'Root', 'Info', 'ID', 'Prev'].includes(key))) return false;
    if (canonical(entries.get('Prev')) !== String(signed.start)) return false;
    for (const key of ['Root', 'Info']) if (canonical(entries.get(key)) !== canonical(signed.trailer.entries.get(key))) return false;

    const root = entries.get('Root');
    if (root?.kind !== 'ref') return false;
    const before = signed.values.get(root.number);
    const catalog = added.get(root.number);
    if (before?.kind !== 'dict' || catalog?.value.kind !== 'dict' || catalog.isStream) return false;
    const after = catalog.value;

    // Nothing the signed document defines, or mentions without defining, gets a new meaning.
    for (const number of added.keys()) if (number !== root.number && (signed.values.has(number) || signed.mentioned.has(number))) return false;

    for (const key of new Set([...before.entries.keys(), ...after.entries.keys()])) {
      if (key === 'DSS' || key === 'Extensions') continue;
      if (canonical(before.entries.get(key)) !== canonical(after.entries.get(key))) return false;
    }
    const extensions = after.entries.get('Extensions');
    if (extensions && canonical(extensions) !== canonical(before.entries.get('Extensions')) && hasRefs(extensions)) return false;

    const store = after.entries.get('DSS');
    if (!store) return false;
    const visited = objectsOfStore(store, added, signed.values);
    return [...added.keys()].every((number) => number === root.number || visited.has(number));
  } catch (error) {
    if (error instanceof NotUnderstood) return false;
    throw error;
  }
}
