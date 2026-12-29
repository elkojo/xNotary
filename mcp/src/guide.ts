/**
 * What the hosted guide answers, as plain functions of listed values.
 *
 * It reads the same rules as /situations/ (rules() of app/src/site/situations-export.ts) and adds
 * no judgement of its own: same answers in, same outcome, sources and dates out. A route is always
 * walked from its first question, so no answer that decides a legal route can be skipped.
 */
import { ASSISTANT_WARNING } from '../../app/src/site/assistant-warning';
import { GUIDE, guideChecked, rank, score, type Provider } from '../../app/src/site/providers';
import { rules } from '../../app/src/site/situations-export';
import { JOURNEYS, examplesChecked, type Example, type JourneyId } from '../../app/src/site/situations';
import { HOW_TO, type Task } from './how-to';

export type Lang = 'en' | 'cs';
export const SITUATIONS = JOURNEYS.map((j) => j.id) as [JourneyId, ...JourneyId[]];

export interface Site {
  /** Where links lead, without a slash at the end. */
  readonly origin: string;
  readonly version: string;
  readonly build: string;
}

interface QuestionNode {
  kind: 'question';
  title: string;
  lead: string;
  answers: { label: string; hint?: string; next: string; place?: string }[];
}
interface OutcomeNode {
  kind: 'outcome';
  light: 'online' | 'assisted' | 'in-person';
  title: string;
  lead: string;
  why: string;
  steps: string[];
  go: { label: string; href: string }[];
  sources: { label: string; url: string }[];
  checked: string | null;
  examples: Example[];
  guide: boolean;
}

/** An answer the assistant can correct. Its message goes back to it, and nowhere else. */
export class BadRequest extends Error {}

const NOT_ADVICE: Record<Lang, string> = {
  en: 'Information, not legal advice. Rules change; the recipient has the last word.',
  cs: 'Informace, ne právní rada. Pravidla se mění; poslední slovo má příjemce.',
};

const words = (site: Site, lang: Lang) => rules(site).languages[lang];

export function listSituations(site: Site, lang: Lang) {
  return {
    warning: ASSISTANT_WARNING[lang],
    situations: words(site, lang).journeys.map((j) => ({ situation: j.id, title: j.title, description: j.description })),
    next: 'Tell the person the warning. Then choose the situation that fits what they told you, ask when two fit, and call next_step with it and no answers.',
    rulesVersion: site.version,
  };
}

export function nextStep(site: Site, situation: JourneyId, answers: readonly number[], lang: Lang) {
  const { nodes, journeys, lights, examplesNote } = words(site, lang);
  const all = nodes as Record<string, QuestionNode | OutcomeNode>;
  let id = journeys.find((j) => j.id === situation)!.first;
  const chosen: { question: string; answer: string }[] = [];
  for (const [index, number] of answers.entries()) {
    const node = all[id];
    if (node.kind === 'outcome') throw new BadRequest(`The route ends after ${index} answers. Call again with only those.`);
    const answer = node.answers[number - 1];
    if (!answer) throw new BadRequest(`Answer ${index + 1} must be a number from 1 to ${node.answers.length}.`);
    chosen.push({ question: node.title, answer: answer.label });
    id = answer.next;
  }

  const node = all[id];
  const page = `${site.origin}/situations/#${id}`;
  if (node.kind === 'question')
    return {
      kind: 'question' as const,
      chosen,
      question: node.title,
      explanation: node.lead,
      answers: node.answers.map((a, index) => ({ number: index + 1, answer: a.label, ...(a.hint ? { hint: a.hint } : {}), ...(a.place ? { place: a.place } : {}) })),
      page,
      next: `Ask the person this question and wait. Do not answer it for them. Then call next_step with answers ${JSON.stringify([...answers, 0]).replace('0]', '<their number>]')}.`,
    };

  return {
    kind: 'outcome' as const,
    chosen,
    howItIsDone: lights[node.light],
    title: node.title,
    explanation: node.lead,
    why: node.why,
    steps: node.steps,
    tools: node.go.map((g) => ({ label: g.label, link: site.origin + g.href })),
    sources: node.sources,
    sourcesChecked: node.checked,
    examples: node.examples.length
      ? {
          note: examplesNote.replace('{checked}', examplesChecked(node.examples)),
          providers: node.examples.map(({ name, url, what }) => ({ name, url, what })),
        }
      : null,
    page,
    notAdvice: NOT_ADVICE[lang],
    warning: ASSISTANT_WARNING[lang],
    next:
      'Tell the person how it is done, the steps, the sources with the day they were checked, and that it is not legal advice. Show the examples only with their note. ' +
      (node.guide ? 'Then ask which country issued their ID card or passport and call rank_providers. ' : '') +
      'For a step on this site, call how_to. Signing, filing and paying are for the person alone.',
  };
}

export function rankProviders(site: Site, country: string, lang: Lang) {
  const guide = GUIDE[lang];
  const { ranked, ask } = rank(country);
  const facts = (p: Provider) => {
    const w = p.words?.[lang];
    const known = (value: string | null | undefined) => value ?? guide.unknown;
    return {
      identityCheck: known(w?.identity),
      firstSignature: known(w?.price),
      takes: known(w?.time),
      ownPdf: known(w?.pdf),
      languages: known(w?.language),
      ...(w?.note ? { note: w.note } : {}),
    };
  };
  const shown = [...ranked.map((r) => r.provider), ...ask];
  return {
    ranked: ranked.map(({ provider: p, documents }, index) => ({
      place: index + 1,
      name: p.name,
      url: p.url,
      accepts: guide.documents[documents],
      points: score(p),
      ...facts(p),
      checked: p.checked,
    })),
    askFirst: ask.map((p) => ({ name: p.name, url: p.url, why: p.ask![lang] })),
    ...(ranked.length ? {} : { none: guide.none }),
    note: guide.note(guideChecked(shown)),
    method: [guide.howIntro, ...Object.values(guide.rubric), guide.howUnknown],
    page: `${site.origin}/situations/#sign-nocert`,
    next: 'Show the first three in this order, always with the note, and say there are more. Those in askFirst have no place. The person chooses. Then call how_to with sign_with_provider.',
  };
}

export function howTo(site: Site, task: Task, lang: Lang) {
  const { title, before, open, steps, afterwards } = HOW_TO[task];
  return {
    title,
    before,
    open: site.origin + open,
    steps: steps.map((step, index) => ({ step: index + 1, by: step.by, do: step.do })),
    afterwards,
    warning: ASSISTANT_WARNING[lang],
    next: 'Speak the person’s language and give one step at a time. Names in quotation marks are what the screen says, in English. Do the steps marked "assistant"; never do or approve one marked "person" for them, and never ask for a password, PIN or code.',
  };
}

