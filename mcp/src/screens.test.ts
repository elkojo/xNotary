/** how_to quotes what the screens say. A label renamed there must be renamed here, or people look for a button that is gone. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

import { HOW_TO } from './how-to';

const sources = (folder: string): string => {
  const at = fileURLToPath(new URL(folder, import.meta.url));
  return readdirSync(at, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(svelte|ts)$/.test(f) && !f.includes('.test'))
    .map((f) => readFileSync(`${at}/${f}`, 'utf8'))
    .join('\n')
    .replace(/\s+/g, ' ');
};

const screens = {
  xsignature: sources('../../xsignature/app/src'),
  xnotary: sources('../../app/src/views') + sources('../../app/src/lib') + readFileSync(fileURLToPath(new URL('../../app/src/nav.ts', import.meta.url)), 'utf8'),
};

/** Quoted, but said by the person rather than by a screen. */
const SPOKEN = ['Please add your signature to this file. Do not print it or save it again from another program.'];

for (const [task, how] of Object.entries(HOW_TO)) {
  const service = how.open.split('/')[1] as keyof typeof screens;
  if (!(service in screens)) continue;
  it(`${task} names only what the screen shows`, () => {
    const text = [...how.before, ...how.steps.map((s) => s.do), ...how.afterwards].join('\n');
    const missing = [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((q) => !SPOKEN.includes(q) && !screens[service].includes(q));
    expect(missing).toEqual([]);
  });
}
