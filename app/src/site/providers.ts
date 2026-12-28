/**
 * The ranked guide to qualified providers on the "Get a certificate first" step (owner's decision
 * D4, 2026-12-28). One question, the country that issued the reader's document, then the
 * providers that say they accept it, best first.
 *
 * What keeps a ranking honest, each held by providers.test.ts:
 * - Being qualified, and accepting the document, are pass or fail. Neither ever earns points.
 * - A provider whose own site does not say which countries it accepts, or whose list we could not
 *   read, is not ranked: it is listed apart, with that said.
 * - A fact we did not find is `null`: shown as "not known", and worth nothing.
 * - Nobody pays for a place. The method is on the page, with the day each site was read.
 * - An entry expires with the examples, after EXAMPLE_MAX_AGE_DAYS (situations-dates.ts).
 */
import type { Lang } from './lang.svelte';

export type Criterion = 'ease' | 'price' | 'time' | 'pdf' | 'language';

/** Out of 100. */
export const WEIGHTS: Readonly<Record<Criterion, number>> = { ease: 35, price: 25, time: 20, pdf: 15, language: 5 };

/** 0 to 3 as RUBRIC describes, or null when the provider's site did not tell us. */
export type Points = 0 | 1 | 2 | 3 | null;

interface Words {
  /** How it checks who you are, what the first signature costs, how long that takes, your own PDF. */
  readonly identity: string;
  readonly price: string | null;
  readonly time: string | null;
  readonly pdf: string | null;
  readonly language: string | null;
  /** One thing to know before choosing it. */
  readonly note?: string;
}

/** ISO 3166-1 codes of the countries whose documents the provider says it accepts. */
export interface Accepts {
  readonly id?: readonly string[];
  readonly passport?: readonly string[] | 'any';
  /** It names the country, but not which document. */
  readonly unsaid?: readonly string[];
}

export interface Provider {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  /** The day its site was read. */
  readonly checked: string;
  /** Its name on an EU trusted list, exactly as written there; the test finds it granted. */
  readonly trustList: { readonly country: string; readonly name: string };
  readonly accepts?: Accepts;
  readonly points?: Readonly<Record<Criterion, Points>>;
  readonly words?: Readonly<Record<Lang, Words>>;
  /** For every country `accepts` leaves out: why it is not ranked there, and what to look up. */
  readonly ask?: Readonly<Record<Lang, string>>;
}

const list = (codes: string) => codes.split(' ');
const EU = list('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK');
const READ = '2026-12-28';

export const PROVIDERS: readonly Provider[] = [
  {
    id: 'zealid',
    name: 'ZealiD',
    url: 'https://www.zealid.com/en/consumers',
    checked: READ,
    trustList: { country: 'SE', name: 'ZealiD AB' },
    // knowledge.zealid.com/en/supported-identity-documents, its own update of 2026-10-08.
    accepts: {
      id: list('AT BE BG BY CH CY CZ DE EE ES FI FR GR HR HU IT LT LU LV MT NL NO PL PT RO RS SE SI SK'),
      passport: list(
        'AL AT AU AZ BA BD BE BG BY CH CN CO CY CZ DE DK EE ES FI FR GB GR HK HR HU IE IN IT JP KE LT LU LV MA ME MK MO MT MY NG NL NO NZ PL PT RO RS RU SE SG SI SK TH TR TZ UA US XK ZA',
      ),
    },
    points: { ease: 3, price: 1, time: 3, pdf: 3, language: null },
    words: {
      en: {
        identity: 'in its app, no video call',
        price: '€40 a year plus VAT, 10 signatures included',
        time: 'about 3 minutes, longer if a person has to review it',
        pdf: 'you upload it and sign',
        language: null,
        note: 'Older versions of some documents are not accepted.',
      },
      cs: {
        identity: 'v aplikaci, bez videohovoru',
        price: '40 € ročně bez DPH, v ceně 10 podpisů',
        time: 'asi 3 minuty, déle, pokud žádost posuzuje člověk',
        pdf: 'nahrajete ho a podepíšete',
        language: null,
        note: 'Starší verze některých dokladů nepřijímá.',
      },
    },
  },
  {
    id: 'certum',
    name: 'Certum (CertumSign)',
    url: 'https://shop.certum.eu/certumsign-one-time-qualified-signature-package.html',
    checked: READ,
    trustList: { country: 'PL', name: 'Asseco Data Systems S.A.' },
    accepts: { unsaid: [...EU, 'IS', 'LI', 'NO'] },
    points: { ease: 2, price: 2, time: 3, pdf: 3, language: null },
    words: {
      en: {
        identity: 'through your bank, then by video',
        price: 'from €9 for one signature',
        time: 'a few minutes, at any hour',
        pdf: 'you sign it on its website',
        language: null,
        note: 'For users from the EU, Norway, Liechtenstein and Iceland. An interrupted attempt still uses up a signature.',
      },
      cs: {
        identity: 'přes vaši banku a potom videem',
        price: 'od 9 € za jeden podpis',
        time: 'několik minut, v kteroukoli hodinu',
        pdf: 'podepíšete ho na jeho webu',
        language: null,
        note: 'Pro uživatele z EU, Norska, Lichtenštejnska a Islandu. I přerušený pokus spotřebuje jeden podpis.',
      },
    },
  },
  {
    id: 'infocert',
    name: 'InfoCert (Tinexta Infocert)',
    url: 'https://infocert.digital/consumer/qes/',
    checked: READ,
    trustList: { country: 'IT', name: 'InfoCert S.p.A.' },
    accepts: { id: list('AT BE BG CH CY CZ DE EE ES FI FR GR HR HU IS IT LI LT LU LV ME MT NL NO PL PT RO SE SI SK'), passport: 'any' },
    points: { ease: 3, price: 0, time: 3, pdf: 2, language: null },
    words: {
      en: {
        identity: 'with your phone, or by video call on working days',
        price: '€72 plus VAT for 3 years',
        time: 'a few minutes',
        pdf: 'you sign it in its own program',
        language: null,
        note: 'The document needs a chip.',
      },
      cs: {
        identity: 'telefonem, nebo videohovorem v pracovní dny',
        price: '72 € bez DPH na 3 roky',
        time: 'několik minut',
        pdf: 'podepíšete ho v jeho programu',
        language: null,
        note: 'Doklad musí mít čip.',
      },
    },
  },
  {
    id: 'certsign',
    name: 'certSIGN (webSIGN)',
    url: 'https://www.certsign.ro/en/products/eidas-trust-services/remote-electronic-signature/',
    checked: READ,
    trustList: { country: 'RO', name: 'CERTSIGN SA' },
    // Its list of accepted identity documents, v3.4, November 2025.
    accepts: {
      id: ['FR', 'RO'],
      passport: list('AL AT BE BG CH CY CZ DE DK ES FI FR GB GR HR HU IE IT LU MD NL NO PH PL PT RO RS SE SK UA US'),
    },
    points: { ease: 2, price: 1, time: 2, pdf: 3, language: null },
    words: {
      en: {
        identity: 'by video',
        price: '€39 plus VAT a year, 200 signatures and timestamps included',
        time: 'it answers the video request within 24 hours',
        pdf: 'you upload it, sign and download it',
        language: null,
      },
      cs: {
        identity: 'videem',
        price: '39 € ročně bez DPH, v ceně 200 podpisů a časových razítek',
        time: 'na žádost o video odpoví do 24 hodin',
        pdf: 'nahrajete ho, podepíšete a stáhnete',
        language: null,
      },
    },
  },
  {
    id: 'dtrust',
    name: 'D-Trust (sign-me)',
    url: 'https://www.d-trust.net/en/solutions/sign-me-portal',
    checked: READ,
    trustList: { country: 'DE', name: 'D-Trust GmbH' },
    accepts: { id: ['DE'] },
    points: { ease: 2, price: 3, time: 3, pdf: 2, language: 2 },
    words: {
      en: {
        identity: 'with the online function of a German ID card and its PIN',
        price: 'free for the first two, then 5 coins each (100 coins cost €34.90)',
        time: 'a few minutes',
        pdf: 'you upload it, but only as PDF/A',
        language: 'English, German',
      },
      cs: {
        identity: 'online funkcí německého občanského průkazu a jeho PINem',
        price: 'první dva zdarma, potom 5 mincí za podpis (100 mincí stojí 34,90 €)',
        time: 'několik minut',
        pdf: 'nahrajete ho, ale jen jako PDF/A',
        language: 'angličtina, němčina',
      },
    },
    ask: {
      en: 'Its video check takes “a valid ID document” and does not say from which countries.',
      cs: 'Při ověření videem přijímá „platný doklad totožnosti“ a neuvádí, ze kterých zemí.',
    },
  },
  {
    id: 'postsignum',
    name: 'PostSignum (Česká pošta)',
    url: 'https://www.postsignum.cz/jak_ziskam_certifikat.html',
    checked: READ,
    trustList: { country: 'CZ', name: 'Česká pošta, s.p.' },
    accepts: { id: ['CZ'] },
    points: { ease: 1, price: 2, time: 3, pdf: 2, language: 2 },
    words: {
      en: {
        identity: 'online with a chip ID card and a reader or a MojeID at the high level, or at a post office',
        price: '440 Kč a year with VAT; a card or token costs extra',
        time: 'a few minutes online, once your identity is checked',
        pdf: 'you sign it in a program of your own',
        language: 'Czech',
      },
      cs: {
        identity: 'online s čipovým občanským průkazem a čtečkou nebo s MojeID na vysoké úrovni, případně na poště',
        price: '440 Kč ročně s DPH; karta nebo token se platí zvlášť',
        time: 'online několik minut po ověření totožnosti',
        pdf: 'podepíšete ho ve vlastním programu',
        language: 'čeština',
      },
    },
  },
  {
    id: 'ica',
    name: 'I.CA (První certifikační autorita)',
    url: 'https://www.ica.cz/zaciname',
    // Its site did not answer on 2026-12-28, so this is what was read before, and no price.
    checked: '2026-11-11',
    trustList: { country: 'CZ', name: 'První certifikační autorita, a.s.' },
    accepts: { unsaid: ['CZ'] },
    points: { ease: 3, price: null, time: null, pdf: 2, language: 2 },
    words: {
      en: {
        identity: 'online through the ZealiD app, or at a registration authority',
        price: null,
        time: null,
        pdf: 'you sign it in a program of your own',
        language: 'Czech',
      },
      cs: {
        identity: 'online přes aplikaci ZealiD, nebo na registrační autoritě',
        price: null,
        time: null,
        pdf: 'podepíšete ho ve vlastním programu',
        language: 'čeština',
      },
    },
  },
  {
    id: 'evrotrust',
    name: 'Evrotrust',
    url: 'https://evrotrust.com/personal/sign-documents-for-personal-use/',
    checked: READ,
    trustList: { country: 'BG', name: 'Evrotrust Technologies JSC' },
    // evrotrust.com/supported-countries/, read in a browser: the site turns automated readers away.
    accepts: {
      id: list('AL AT BE BG CH CL CY CZ DE EE ES FI FR GR HR HU IT KE LI LT LU LV MD ME MK MT NL NO PL PT RO SE SI SK SM TR UA XK'),
      passport: list(
        'AD AL AM AT AU AZ BA BE BG BY CA CH CL CN CU CY CZ DE DK EE EG ES FI FR GB GE GR HR HU IE IL IR IS IT KE KG KZ LI LT LU LV MA MC MD ME MK MT NL NO NZ PH PL PT RO RS RU SE SI SK SM SR TN TR UA US UZ VA VN XK',
      ),
    },
    points: { ease: 3, price: 3, time: 3, pdf: 3, language: 3 },
    words: {
      en: {
        identity: 'in its app, no video call',
        price: 'free for the first 3, then a monthly plan priced by country',
        time: '2 to 3 minutes',
        pdf: 'you upload it and sign in the app',
        language: 'Czech, English and others',
        note: 'Anyone else who signs the same document there must register too.',
      },
      cs: {
        identity: 'v aplikaci, bez videohovoru',
        price: 'první 3 zdarma, potom měsíční tarif podle země',
        time: '2 až 3 minuty',
        pdf: 'nahrajete ho a podepíšete v aplikaci',
        language: 'čeština, angličtina a další',
        note: 'Kdo tam má podepsat stejný dokument s vámi, musí se také zaregistrovat.',
      },
    },
  },
  {
    id: 'namirial',
    name: 'Namirial',
    url: 'https://www.namirial.global/digital-signature/',
    checked: READ,
    trustList: { country: 'IT', name: 'Namirial S.p.A.' },
    ask: {
      en: 'It checks you by video at any hour, for €59 plus VAT a year. It takes foreign passports and national identity documents, but does not list the countries.',
      cs: 'Ověřuje videem v kteroukoli hodinu, za 59 € ročně bez DPH. Přijímá zahraniční pasy a národní doklady totožnosti, ale země nevyjmenovává.',
    },
  },
];

/** A country that is on nobody's list. */
export const OTHER_COUNTRY = 'other';

/** Every country some provider names, for the one question the guide asks. */
export const COUNTRIES: readonly string[] = [
  ...new Set(PROVIDERS.flatMap(({ accepts: a }) => [...(a?.id ?? []), ...(a?.unsaid ?? []), ...(Array.isArray(a?.passport) ? a.passport : [])])),
].sort();

export type Documents = 'both' | 'id' | 'passport' | 'unsaid';

/** Which documents of `country` the provider says it accepts; null when it does not say it does. */
export function accepted(p: Provider, country: string): Documents | null {
  const a = p.accepts;
  if (!a) return null;
  const id = !!a.id?.includes(country);
  const passport = a.passport === 'any' || !!a.passport?.includes(country);
  if (id && passport) return 'both';
  if (id) return 'id';
  if (passport) return 'passport';
  return a.unsaid?.includes(country) ? 'unsaid' : null;
}

/** 0 to 100. An unknown fact counts for nothing. */
export function score(p: Provider): number {
  if (!p.points) return 0;
  return Math.round((Object.keys(WEIGHTS) as Criterion[]).reduce((sum, c) => sum + WEIGHTS[c] * (p.points![c] ?? 0), 0) / 3);
}

export interface Ranking {
  /** Accept the document, best first. */
  readonly ranked: readonly { readonly provider: Provider; readonly documents: Documents }[];
  /** May accept it: their site did not tell us. Alphabetical, never ranked. */
  readonly ask: readonly Provider[];
}

/** Equal scores go by name, so no place is ever a choice of ours. */
export function rank(country: string): Ranking {
  const byName = (a: Provider, b: Provider) => a.name.localeCompare(b.name, 'en');
  const ranked = PROVIDERS.flatMap((provider) => {
    const documents = accepted(provider, country);
    return documents ? [{ provider, documents }] : [];
  }).sort((a, b) => score(b.provider) - score(a.provider) || byName(a.provider, b.provider));
  return { ranked, ask: PROVIDERS.filter((p) => p.ask && !accepted(p, country)).sort(byName) };
}

/** How many are shown before "More providers". */
export const SHOWN = 3;

export const GUIDE = {
  en: {
    title: 'Qualified providers, ranked',
    question: 'Which country issued your ID or passport?',
    choose: 'Choose a country',
    other: 'Another country',
    documents: { both: 'ID card or passport', id: 'ID card', passport: 'passport only', unsaid: 'does not say which' } satisfies Record<Documents, string>,
    facts: { documents: 'Document', identity: 'Checks who you are', price: 'First signature', time: 'Takes', pdf: 'Your own PDF', language: 'Languages' },
    unknown: 'not known',
    more: 'More providers',
    ask: 'Ask these first',
    askWhy: 'We could not confirm that they accept a document from your country, so they have no rank.',
    none: 'None of the providers we read says it accepts a document from this country.',
    note: (checked: string) =>
      `Our own ranking, not an endorsement or a partnership. Nobody pays for a place. Checked on ${checked}. Prices and accepted documents change: look at the provider's site, and ask the recipient whether they accept the result.`,
    how: 'How we rank',
    howIntro:
      'A provider must be qualified on an EU trust list and must say that it accepts a document from your country. Those two are conditions and earn no points. The rest is worth up to 100:',
    rubric: {
      ease: 'Ease of joining: most for a check in an app, less for a video call or several checks, least for a visit or a card reader.',
      price: 'Price of the first signature: most when it is free, then up to €20, then up to €50.',
      time: 'Time to the first signature: most for minutes, less for a day.',
      pdf: 'Your own PDF: most when you can sign it on the provider’s site, less when it must be PDF/A or needs a separate program.',
      language: 'Language: most for Czech and English, less for one of them.',
    } satisfies Record<Criterion, string>,
    howUnknown: 'A fact we could not find is shown as not known and earns nothing. Equal scores go by name.',
    own: {
      text: 'If the recipient does not need anyone to have checked your name, you can also make a certificate yourself. It is not qualified.',
      link: 'Make your own certificate',
    },
  },
  cs: {
    title: 'Kvalifikovaní poskytovatelé podle pořadí',
    question: 'Která země vydala váš občanský průkaz nebo pas?',
    choose: 'Vyberte zemi',
    other: 'Jiná země',
    documents: { both: 'občanský průkaz nebo pas', id: 'občanský průkaz', passport: 'jen pas', unsaid: 'neuvádí který' } satisfies Record<Documents, string>,
    facts: { documents: 'Doklad', identity: 'Ověření totožnosti', price: 'První podpis', time: 'Jak dlouho', pdf: 'Vaše vlastní PDF', language: 'Jazyky' },
    unknown: 'není známo',
    more: 'Další poskytovatelé',
    ask: 'Tady se nejdřív zeptejte',
    askWhy: 'Nepodařilo se nám potvrdit, že přijímají doklad z vaší země, proto nemají pořadí.',
    none: 'Žádný z poskytovatelů, které jsme prošli, neuvádí, že přijímá doklad z této země.',
    note: (checked: string) =>
      `Naše vlastní pořadí, nejde o doporučení ani partnerství. Za umístění nikdo neplatí. Ověřeno ${checked}. Ceny a přijímané doklady se mění: podívejte se na web poskytovatele a zeptejte se příjemce, zda výsledek přijme.`,
    how: 'Jak pořadí vzniká',
    howIntro:
      'Poskytovatel musí být kvalifikovaný podle důvěryhodného seznamu EU a musí uvádět, že přijímá doklad z vaší země. To jsou podmínky, body za ně nejsou. Zbytek dává nejvýš 100 bodů:',
    rubric: {
      ease: 'Snadný začátek: nejvíc za ověření v aplikaci, méně za videohovor nebo několik ověření, nejméně za návštěvu nebo čtečku karet.',
      price: 'Cena prvního podpisu: nejvíc, když je zdarma, potom do 20 €, potom do 50 €.',
      time: 'Čas do prvního podpisu: nejvíc za minuty, méně za den.',
      pdf: 'Vaše vlastní PDF: nejvíc, když ho podepíšete na webu poskytovatele, méně, když musí být PDF/A nebo je potřeba zvláštní program.',
      language: 'Jazyk: nejvíc za češtinu i angličtinu, méně za jednu z nich.',
    } satisfies Record<Criterion, string>,
    howUnknown: 'Co se nám nepodařilo zjistit, je označeno „není známo“ a body nedává. Při shodě rozhoduje název.',
    own: {
      text: 'Pokud příjemce nepotřebuje, aby vaše jméno někdo ověřil, můžete si certifikát vytvořit i sami. Není kvalifikovaný.',
      link: 'Vytvořit vlastní certifikát',
    },
  },
};

/** The day the guide was checked: the oldest entry shown, so the note never flatters it. */
export const guideChecked = (providers: readonly Provider[]) => providers.map((p) => p.checked).sort()[0];
