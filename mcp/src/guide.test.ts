import { describe, expect, it } from 'vitest';

import { ASSISTANT_WARNING } from '../../app/src/site/assistant-warning';
import { COUNTRIES, rank } from '../../app/src/site/providers';
import { rules } from '../../app/src/site/situations-export';
import { BadRequest, SITUATIONS, howTo, listSituations, nextStep, rankProviders, type Lang } from './guide';
import { HOW_TO, TASKS } from './how-to';

const site = { origin: 'https://example.test', version: '1.2.3', build: 'test' };
const LANGS: Lang[] = ['en', 'cs'];

type Step = ReturnType<typeof nextStep>;

/**
 * Every question and outcome of a situation, reached as an assistant would: from the first
 * question, by number. Each is visited once, by its shortest route, because "I don't know" may
 * lead back to an earlier question.
 */
function* walk(situation: (typeof SITUATIONS)[number], lang: Lang): Generator<{ answers: number[]; step: Step }> {
  const seen = new Set<string>();
  const queue: number[][] = [[]];
  while (queue.length) {
    const answers = queue.shift()!;
    const step = nextStep(site, situation, answers, lang);
    if (seen.has(step.page)) continue;
    seen.add(step.page);
    yield { answers, step };
    if (step.kind === 'question') queue.push(...step.answers.map((a) => [...answers, a.number]));
  }
}

describe('next_step', () => {
  it.each(LANGS)('reaches the site’s own outcomes by every route, word for word (%s)', (lang) => {
    const { nodes, lights } = rules(site).languages[lang];
    const reached = new Set<string>();
    for (const situation of SITUATIONS)
      for (const { step } of walk(situation, lang)) {
        const id = step.page.split('#')[1];
        const node = nodes[id as keyof typeof nodes] as any;
        reached.add(id);
        expect(step.kind).toBe(node.kind);
        if (step.kind === 'question') {
          expect(step.question).toBe(node.title);
          expect(step.answers.map((a) => a.answer)).toEqual(node.answers.map((a: any) => a.label));
          continue;
        }
        expect(step).toMatchObject({
          title: node.title,
          why: node.why,
          steps: node.steps,
          sources: node.sources,
          sourcesChecked: node.checked,
          howItIsDone: lights[node.light as keyof typeof lights],
          warning: ASSISTANT_WARNING[lang],
        });
        expect(step.notAdvice).toMatch(/not legal advice|ne právní rada/);
        expect(step.examples === null).toBe(node.examples.length === 0);
        if (step.examples) expect(step.examples.note).not.toContain('{');
        for (const { link } of step.tools) expect(link).toMatch(/^https:\/\/example\.test\//);
        expect(step.next.includes('rank_providers')).toBe(node.guide);
      }
    expect([...reached].sort()).toEqual(Object.keys(nodes).sort());
  });

  it('needs well under the 12 answers the server accepts', () => {
    for (const situation of SITUATIONS) for (const { answers } of walk(situation, 'en')) expect(answers.length).toBeLessThanOrEqual(8);
  });

  it('refuses an answer that is not there, or one too many, and says what to do', () => {
    const [situation] = SITUATIONS;
    expect(() => nextStep(site, situation, [20], 'en')).toThrow(BadRequest);
    const end = [...walk(situation, 'en')].find(({ step }) => step.kind === 'outcome')!;
    expect(() => nextStep(site, situation, [...end.answers, 1], 'en')).toThrow(/The route ends after/);
  });
});

describe('rank_providers', () => {
  it.each([...COUNTRIES, 'BR'])('gives the site’s order for %s, and says what is not known', (country) => {
    const got = rankProviders(site, country, 'en');
    const { ranked, ask } = rank(country);
    expect(got.ranked.map((p) => p.name)).toEqual(ranked.map((r) => r.provider.name));
    expect(got.askFirst.map((p) => p.name)).toEqual(ask.map((p) => p.name));
    expect('none' in got).toBe(ranked.length === 0);
    for (const p of got.ranked) for (const value of Object.values(p)) expect(value ?? '').not.toBe('');
    expect(got.note).toBeTruthy();
  });
});

describe('the warning and the person’s part', () => {
  it('comes with the first answer and with every task', () => {
    for (const lang of LANGS) {
      expect(listSituations(site, lang).warning).toBe(ASSISTANT_WARNING[lang]);
      for (const task of TASKS) expect(howTo(site, task, lang).warning).toBe(ASSISTANT_WARNING[lang]);
    }
  });

  it('never gives the assistant a signature, a password or a file to handle', () => {
    for (const { steps } of Object.values(HOW_TO))
      for (const step of steps)
        if (step.by === 'assistant') expect(step.do).not.toMatch(/\b(password|PIN|code|sign the|approve|upload|choose the)\b/i);
  });
});
