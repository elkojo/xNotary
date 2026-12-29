/**
 * Czech text for /situations/, node by node. The English in situations.ts is the source; this
 * mirrors its shape exactly (situations.test.ts checks it) and uses the legal terms in
 * glossary.ts, never a near miss — "zaručený", not "pokročilý"; "uznávaný", not "uznaný".
 *
 * Approved by the owner on 2026-11-06; changed text gets the same review: see LANGUAGES in
 * lang.svelte.ts and docs/i18n.md.
 */
import type { JourneyId, Light, NodeId } from './situations';

export interface QuestionCs {
  readonly title: string;
  readonly lead: string;
  readonly answers: readonly { readonly label: string; readonly hint?: string }[];
}

export interface OutcomeCs {
  readonly title: string;
  readonly lead: string;
  readonly why: string;
  readonly steps: readonly string[];
  readonly go: readonly string[];
}

export const LIGHTS_CS: Readonly<Record<Light, { readonly label: string; readonly line: string }>> = {
  online: { label: 'Online', line: 'Lze vyřídit online, pokud jsou splněny podmínky níže.' },
  assisted: { label: 'S pomocí', line: 'Je potřeba krok někoho dalšího: příjemce, poskytovatele nebo odborníka.' },
  'in-person': { label: 'Osobně', line: 'Je potřeba zajít na úřad nebo k notáři.' },
};

export const JOURNEYS_CS: Readonly<
  Record<JourneyId, { readonly title: string; readonly description: string; readonly stages: readonly string[] }>
> = {
  official: {
    title: 'Nechat si úředně ověřit podpis',
    description: 'Někdo po vás chce ověřený nebo úředně ověřený podpis.',
    stages: ['Kam dokument jde', 'Co se po vás chce', 'Váš certifikát', 'Další krok'],
  },
  sign: {
    title: 'Podepsat dokument',
    description: 'Certifikátem, nebo obrázkem vašeho podpisu.',
    stages: ['Druh podpisu', 'Váš certifikát', 'Další krok'],
  },
  together: {
    title: 'Podepsat dokument s dalšími lidmi',
    description: 'Dva nebo více lidí, jeden soubor, nikdo nemusí cestovat.',
    stages: ['Co podepisujete', 'Další krok'],
  },
  poa: {
    title: 'Udělit plnou moc',
    description: 'Aby za vás někdo jednal — soukromě, před úřadem nebo u notáře.',
    stages: ['K čemu slouží', 'Další krok'],
  },
  proof: {
    title: 'Doložit, že soubor existoval',
    description: 'Záznam tohoto přesného souboru v tomto čase, aniž byste ho kamkoli posílali.',
    stages: ['Co potřebujete', 'Další krok'],
  },
  check: {
    title: 'Zkontrolovat přijatý dokument',
    description: 'Co tvrdí podepsané PDF, nebo zda soubor odpovídá svému důkazu.',
    stages: ['Co jste dostali', 'Další krok'],
  },
  copy: {
    title: 'Získat ověřenou kopii',
    description: 'Kopii, kterou úřad uzná jako shodnou s originálem.',
    stages: ['Co máte', 'Další krok'],
  },
  company: {
    title: 'Založit nebo změnit firmu',
    description: 'Zakladatelské dokumenty a listiny pro obchodní rejstřík.',
    stages: ['Co potřebujete', 'Další krok'],
  },
  property: {
    title: 'Koupit nebo prodat nemovitost',
    description: 'Smlouva pro katastr nemovitostí, nebo podklady pro advokáta.',
    stages: ['Co podepisujete', 'Další krok'],
  },
  abroad: {
    title: 'Použít dokument v zahraničí',
    description: 'Podpis, prohlášení nebo kopie pro jinou zemi.',
    stages: ['Kam dokument jde', 'Co se po vás chce', 'Další krok'],
  },
  kyc: {
    title: 'Identifikovat klienta na dálku',
    description: 'Pro firmy, které musí znát svého klienta podle zákona proti praní peněz.',
    stages: ['Další krok'],
  },
};

/** Source labels, by URL. */
export const SOURCES_CS: Readonly<Record<string, string>> = {
  'https://www.dia.gov.cz/cs/legislativa/eidas-sluzby-vytvarejici-duveru-a-elektronicka-identifikace/informace-pro-uzivatele/pravo-na-nahrazeni-uredne-overeneho-podpisu-dle-ss-6-odst-2-zakona-c-12-2020-sb':
    'DIA: nahrazení úředně ověřeného podpisu (§ 6 odst. 2 zákona č. 12/2020 Sb.)',
  'https://www.zakonyprolidi.cz/cs/2020-12': 'Zákon č. 12/2020 Sb., § 6',
  'https://www.zakonyprolidi.cz/cs/2016-297': 'Zákon č. 297/2016 Sb., § 6 — uznávaný elektronický podpis',
  'https://portal.gov.cz/rozcestniky/zapis-kvalifikovaneho-certifikatu-do-registru-obyvatel-RZC-113':
    'Portál veřejné správy: zápis kvalifikovaného certifikátu do registru obyvatel',
  'https://eidas.ec.europa.eu/efda/trust-services/browse/eidas/tls':
    'Důvěryhodný seznam EU: kvalifikovaní poskytovatelé služeb vytvářejících důvěru',
  'https://www.zakonyprolidi.cz/cs/1992-358': 'Notářský řád, zákon č. 358/1992 Sb., § 64a a § 74a',
  'https://www.zakonyprolidi.cz/cs/2012-89': 'Občanský zákoník, zákon č. 89/2012 Sb., § 441 odst. 2',
  'https://www.zakonyprolidi.cz/cs/2006-21': 'Zákon č. 21/2006 Sb., o ověřování shody opisu nebo kopie s listinou a pravosti podpisu',
  'https://www.zakonyprolidi.cz/cs/2008-300': 'Zákon č. 300/2008 Sb., autorizovaná konverze dokumentů',
  'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02014R0910-20240520': 'Nařízení eIDAS (EU) č. 910/2014, čl. 25',
  'https://www.hcch.net/en/instruments/conventions/status-table/?cid=41': 'Haagská úmluva o apostile: smluvní státy',
  'https://www.zakonyprolidi.cz/cs/2013-304': 'Zákon č. 304/2013 Sb., o veřejných rejstřících, § 3 a § 5',
  'https://www.justice.gov.sk/faq/ako-mozem-ziskat-pravne-pouzitelny-vypis-z-obchodneho-registra/':
    'Ministerstvo spravedlnosti SR: právně použitelný výpis z obchodního rejstříku',
  'https://www.zakonyprolidi.cz/cs/1996-85': 'Zákon č. 85/1996 Sb., o advokacii, § 25a a § 25d',
  'https://www.czechpoint.gov.cz/public/elegalizaci-nyni-mohou-provadet-advokati/': 'Czech POINT: eLegalizaci nyní mohou provádět advokáti',
  'https://www.zakonyprolidi.cz/cs/2013-357': 'Vyhláška č. 357/2013 Sb. (katastrální vyhláška), § 64 a § 65',
  'https://cuzk.gov.cz/Katastr-nemovitosti/Zapisy-do-KN/Podani-navrhu-na-vklad-v-elektronicke-podobe.aspx':
    'ČÚZK: podání návrhu na vklad v elektronické podobě',
  'https://www.zakonyprolidi.cz/cs/2008-253': 'Zákon č. 253/2008 Sb. (AML zákon), § 8, § 8a, § 10 a § 11',
};

/** What each example provider does, by URL (situations.ts, E). Names stay as the provider writes them. */
export const EXAMPLES_CS: Readonly<Record<string, string>> = {
  'https://www.postsignum.cz/kvalifikovane_certifikaty.html':
    'Kvalifikované certifikáty pro elektronický podpis. První získáte online, pokud máte občanský průkaz s aktivovaným čipem a čtečku nebo MojeID ověřené na vysoké úrovni, případně na poště se službami Czech POINT.',
  'https://www.ica.cz/zaciname':
    'Kvalifikované certifikáty pro elektronický podpis. Fyzické osoby mohou žádat online, s ověřením totožnosti přes aplikaci ZealiD, nebo na registrační autoritě. Vzdálené podepisování, kdy klíč drží poskytovatel, je samostatná služba, ne součást certifikátu.',
  'https://bankid.cz/lide/podepisujte/':
    'Podepisuje přes vaše přihlášení do české banky. Jeho podpis je zaručený, ne kvalifikovaný: podle jeho vlastních podmínek pro soukromé záležitosti, kdežto dokument pro úřad potřebuje uznávaný elektronický podpis.',
};

export const EXAMPLES_NOTE_CS = (checked: string) =>
  `Pouze příklady, nejde o doporučení ani partnerství. Ověřeno ${checked}. Ověřte u příjemce, že výsledek přijme.`;

const CZ_ROUTE_STEPS = [
  'Nejdřív zkontrolujte výjimku. Postup neplatí pro plnou moc k právnímu jednání, které vyžaduje formu veřejné listiny, například notářského zápisu (§ 6 odst. 3), a jiný zákon může vyžadovat zvláštní formu.',
  'Zapište svůj kvalifikovaný certifikát do registru obyvatel přes Portál občana (Profil → Certifikáty). Zapisuje se jen jeho veřejná část, nikdy klíč. Pokud certifikát obsahuje číslo vašeho českého dokladu totožnosti, zápis nemusí být nutný, dokud doklad nevyměníte: jestli ho obsahuje, ukáže „Zkontrolovat podepsaný soubor“. Když portál nefunguje, zkuste to později: o vašem certifikátu to nic nevypovídá.',
  'Podepište dokument tímto certifikátem: se souborem s klíčem zde v „Podepsat PDF“, s kartou či tokenem v jejich vlastním programu. Zaručený elektronický podpis založený na kvalifikovaném certifikátu je podle českého práva uznávaný elektronický podpis.',
  'Odešlete dokument tak, jak úřad požaduje: datovou schránkou, přes jeho elektronickou podatelnu nebo e-mailem s uznávaným elektronickým podpisem. Úřad ověří v registru, že certifikát je váš; tato stránka to neověřuje a ani nemůže.',
  'Pokud se s tím úřad dosud nesetkal, odkažte ho na metodiku DIA uvedenou ve Zdrojích a požádejte ho, ať podpis ověří ve svém vlastním systému.',
] as const;

export const NODES_CS: Readonly<Record<NodeId, QuestionCs | OutcomeCs>> = {
  // --- Úředně ověřený podpis ------------------------------------------------------------
  'official-where': {
    title: 'Kde bude dokument použit?',
    lead: 'Platí pravidla země, kam dokument míří — ne té, kde jste právě teď.',
    answers: [{ label: 'Česko' }, { label: 'Jiná země EU' }, { label: 'Mimo EU' }],
  },
  'official-ask': {
    title: 'Co po vás příjemce chce?',
    lead: 'Podepsané PDF, úředně ověřený podpis a notářský zápis jsou tři různé věci. Pokud si nejste jistí, zvolte poslední odpověď.',
    answers: [
      { label: 'Úředně ověřený podpis', hint: 'Vyžaduje ho zákon.' },
      { label: 'Plnou moc s úředně ověřeným podpisem' },
      { label: 'Elektronický podpis na PDF', hint: 'Podepsaný dokument, bez úředního ověření.' },
      { label: 'Notářský zápis', hint: 'Listinu, kterou musí sepsat notář.' },
      { label: 'Nevím jistě' },
    ],
  },
  'official-cert': {
    title: 'Máte kvalifikovaný certifikát pro elektronický podpis?',
    lead: 'Vydává ho kvalifikovaný poskytovatel služeb vytvářejících důvěru poté, co ověří vaši totožnost. Certifikát od zaměstnavatele nebo z interního systému se nepočítá.',
    answers: [
      { label: 'Ano', hint: 'Jako soubor s klíčem (.p12, .pfx), nebo na kartě či tokenu.' },
      { label: 'Ne, nebo nevím' },
    ],
  },
  'official-cz': {
    title: 'Možná notáře vůbec nepotřebujete',
    lead: 'Kde zákon vyžaduje úředně ověřený podpis, uznává české právo místo něj uznávaný elektronický podpis — pokud úřad může z registru obyvatel ověřit, že kvalifikovaný certifikát patří vám (§ 6 odst. 2 zákona č. 12/2020 Sb.).',
    why: 'Dokument jde do Česka, zákon vyžaduje úředně ověřený podpis a máte kvalifikovaný certifikát: právě tehdy § 6 odst. 2 zákona č. 12/2020 Sb. dovoluje nahradit ho uznávaným elektronickým podpisem.',
    steps: CZ_ROUTE_STEPS,
    go: ['Podepsat PDF'],
  },
  'official-nocert': {
    title: 'Nejdřív si pořiďte kvalifikovaný certifikát',
    lead: 'Online postup na něm stojí a vydává ho kvalifikovaný poskytovatel služeb vytvářejících důvěru, ne tato stránka. Jediný způsob, jak se bez něj obejít, je poslední krok níže.',
    why: 'Online postup stojí na kvalifikovaném certifikátu přiřazeném k vám, a ten zatím nemáte.',
    steps: [
      'Vyberte si poskytovatele, který je pro Česko uveden v důvěryhodném seznamu EU.',
      'Ověří vaši totožnost — na pobočce, nebo u některých poskytovatelů online — a vydá certifikát jako soubor s klíčem nebo na kartě.',
      'Pak pokračujte postupem: zapište certifikát přes Portál občana, podepište jím dokument a odešlete ho tak, jak úřad požaduje.',
      'Nebo se bez kvalifikovaného certifikátu obraťte na advokáta, který nabízí eLegalizaci. Váš elektronický podpis může úředně ověřit přes videokonferenci, pokud současně prokážete totožnost prostředkem pro elektronickou identifikaci s vysokou úrovní záruky nebo bankovní identitou (§ 25d zákona č. 85/1996 Sb.). Ne každý advokát to nabízí.',
    ],
    go: [],
  },
  'official-eu': {
    title: 'Zeptejte se příjemce, co přijme',
    lead: 'Každá země si sama určuje, jak se podpis úředně ověřuje. Kvalifikovaný elektronický podpis má v celé EU účinky vlastnoručního podpisu, sám o sobě ale nikde není úředně ověřeným podpisem.',
    why: 'Dokument jde do jiné země EU a jen její pravidla určují, jak se tam podpis úředně ověřuje.',
    steps: [
      'Zeptejte se, zda přijmou kvalifikovaný elektronický podpis, nebo elektronickou náhradu ověřeného podpisu podle práva své země.',
      'Pokud ne: notář, doma nebo v jejich zemi. Někteří jednají na dálku, přes videokonferenci.',
      'Podpis vytvořený zde ze souboru s klíčem je zaručený, ne kvalifikovaný: ověřte si, že příjemce tuto úroveň přijme.',
    ],
    go: [],
  },
  'official-deed': {
    title: 'Tady je potřeba notář',
    lead: 'Notářský zápis sepisuje notář. Žádný nástroj pro podpis, tady ani jinde, ho nevytvoří.',
    why: 'Notářský zápis je úkon notáře, ne druh podpisu.',
    steps: [
      'Zeptejte se příjemce, ze které země musí zápis pocházet.',
      'Zeptejte se tamního notáře, zda se můžete zúčastnit přes videokonferenci. V Česku to notářský řád umožňuje s prostředkem pro elektronickou identifikaci s vysokou úrovní záruky (§ 64a), pokud to notář nabízí.',
    ],
    go: [],
  },
  'official-unsure': {
    title: 'Nejdřív zjistěte, co se vyžaduje',
    lead: 'Podpis PDF, úřední ověření podpisu a sepsání notářského zápisu jsou různé postupy. Udělat ten nesprávný stojí víc než se zeptat.',
    why: 'Postup závisí na tom, co příjemce chce, a to zatím nevíte.',
    steps: [
      'Zeptejte se příjemce: přijmete elektronický podpis, nebo potřebujete úředně ověřený podpis či notářský zápis?',
      'Pokud úředně ověřený podpis: zeptejte se, který zákon ho vyžaduje. Online postup platí jen tam, kde ho vyžaduje zákon.',
      'Vraťte se s odpovědí a začněte znovu.',
    ],
    go: [],
  },

  // --- Podpis ---------------------------------------------------------------------------
  'sign-kind': {
    title: 'Jaký podpis příjemce očekává?',
    lead: 'Obrázek podpisu a podpis certifikátem vypadají na stránce stejně. Nejsou to ale totéž.',
    answers: [
      { label: 'Podpis certifikátem', hint: 'Digitální podpis: ukazuje, kdo drží klíč, a že se soubor od podpisu nezměnil.' },
      { label: 'Jen obrázek mého podpisu', hint: 'Kde stačí viditelná značka: formuláře, dopisy.' },
      { label: 'Úředně ověřený podpis', hint: 'Ověřený nebo legalizovaný.' },
    ],
  },
  'sign-setup': {
    title: 'Máte certifikát, kterým můžete podepisovat?',
    lead: 'Vydává ho certifikační autorita poté, co ověří vaši totožnost. Právě ten spojuje podpis s vámi.',
    answers: [
      { label: 'Ano, jako soubor s klíčem', hint: 'Soubor .p12, .pfx nebo .pem a jeho heslo.' },
      { label: 'Ano, na kartě nebo tokenu', hint: 'Čipová karta, USB token nebo občanský průkaz s čipem.' },
      { label: 'Ne, nebo nevím' },
    ],
  },
  'sign-keyfile': {
    title: 'Podepište ho souborem s klíčem',
    lead: '„Podepsat PDF“ umístí váš podpis na stránku a podepíše soubor vaším certifikátem, přímo v tomto prohlížeči.',
    why: 'Příjemce čeká podpis certifikátem a váš klíč je v souboru, který tento prohlížeč umí přečíst.',
    steps: [
      'Soubor s klíčem se čte ve vašem zařízení a nikam se neodesílá.',
      'Podpis ze souboru s klíčem je zaručený elektronický podpis, nikdy kvalifikovaný: soubor lze zkopírovat. Ověřte si, že příjemce tuto úroveň přijme.',
    ],
    go: ['Podepsat PDF'],
  },
  'sign-card': {
    title: 'Použijte program ke své kartě',
    lead: 'Ke klíči na kartě nebo tokenu se webová stránka nedostane, takže tato stránka jím podepisovat neumí. Právě to, že klíč nikdy neopustí certifikovaný hardware, dělá takový podpis kvalifikovaným.',
    why: 'Váš klíč je na kartě nebo tokenu, ke kterým se webová stránka nedostane.',
    steps: [
      'Podepište programem, který jste dostali ke kartě, nebo který poskytuje vaše certifikační autorita.',
      'Co podepsaný soubor tvrdí, pak můžete zkontrolovat zde.',
    ],
    go: ['Zkontrolovat podepsaný soubor'],
  },
  'sign-nocert': {
    title: 'Nejdřív si pořiďte certifikát',
    lead: 'Certifikační autorita ho vydá poté, co ověří vaši totožnost — někde online, jinde osobně.',
    why: 'Podpis certifikátem potřebuje certifikát, a ten zatím nemáte.',
    steps: [
      'Zeptejte se příjemce, jakou úroveň podpisu přijme.',
      'Pro kvalifikovaný certifikát vyberte poskytovatele z důvěryhodného seznamu toho právního rámce, ve kterém příjemce působí — v EU kvalifikovaného poskytovatele služeb vytvářejících důvěru.',
      'Pak se vraťte a podepište souborem s klíčem, který vám vydá, nebo jeho vlastním programem, pokud klíč zůstává na kartě.',
    ],
    go: [],
  },
  'sign-picture': {
    title: 'Dejte na něj obrázek svého podpisu',
    lead: 'Obrázek si vytvořte jednou a pak ho umístěte na PDF.',
    why: 'Příjemce čeká jen viditelnou značku, ne podpis, který ukazuje, kdo podepsal.',
    steps: ['Obrázek nic nedokazuje o tom, kdo ho tam dal: kdokoli s tímto obrázkem může udělat totéž.'],
    go: ['Vytvořit obrázek podpisu', 'Umístit ho na PDF'],
  },

  // --- Podpis s dalšími lidmi -------------------------------------------------------------
  'together-what': {
    title: 'Co společně podepisujete?',
    lead: 'Každý z vás může připojit elektronický podpis k témuž souboru, ať je kdekoli. Zda to stačí, záleží na tom, k čemu dokument slouží.',
    answers: [
      { label: 'Smlouvu nebo dohodu mezi námi', hint: 'Žádný úřad nepožaduje zvláštní formu.' },
      { label: 'Kupní smlouvu pro katastr nemovitostí', hint: 'V Česku.' },
      { label: 'Dokument, který vyžaduje úředně ověřené podpisy', hint: 'Ověřené nebo legalizované.' },
      { label: 'Nevím jistě' },
    ],
  },
  'together-pass': {
    title: 'Předávejte si jeden soubor',
    lead: 'Jeden podepíše a podepsaný soubor pošle dál; další připojí podpis k témuž souboru. Posíláte si ho sami: tato stránka si žádnou kopii nenechává.',
    why: 'Dokument je jen mezi vámi a k podepsanému souboru lze připojit další podpis, aniž by se porušily ty předchozí.',
    steps: [
      'Dohodněte se na konečném znění a vytvořte z něj jedno PDF. Každá pozdější změna poruší podpisy, které v něm už jsou. Ověřte si také, zda tento druh smlouvy nevyžaduje víc než elektronický podpis.',
      'Dohodněte se, jakou úroveň podpisu všichni přijmete. Každý podepíše tím, co má: souborem s klíčem v „Podepsat PDF“, programem ke své kartě, nebo aplikací poskytovatele, který dokument obvykle dostane. Nemusí to být u všech stejné. Kdo nemá certifikát, projde nejdřív „Podepsat dokument“.',
      'Jako první ať podepíše ten, kdo s tím má nejméně zkušeností: když se to nepovede, nikdo další nemusí podepisovat znovu. Pokud program nabídne uzamčení dokumentu po podpisu, smí ho přijmout jen poslední.',
      'Pošlete samotný podepsaný soubor jako přílohu. Požádejte dalšího, aby k němu připojil svůj podpis, netiskl ho a neukládal ho znovu z jiného programu.',
      'Než podepíšete, otevřete přijatý soubor v „Zkontrolovat podepsaný soubor“. Má ukázat jeden podpis za každého, kdo už podepsal, a všechny mají stále odpovídat. Pokud některý neodpovídá, vraťte se k poslednímu souboru, kde odpovídaly všechny, a pokračujte od něj.',
      'Po posledním podpisu soubor ještě jednou zkontrolujte, výsledek uložte a konečný soubor pošlete všem. Originálem je tento soubor, výtisk ne.',
    ],
    go: ['Podepsat PDF', 'Zkontrolovat podepsaný soubor'],
  },

  // --- Plná moc -------------------------------------------------------------------------
  'poa-what': {
    title: 'K čemu bude plná moc sloužit?',
    lead: 'Jakou formu potřebuje, záleží na tom, co s ní zmocněnec udělá.',
    answers: [
      { label: 'Soukromá záležitost', hint: 'Vyzvednutí zásilky, jednání s pronajímatelem nebo firmou.' },
      { label: 'Jednání s úřadem v Česku', hint: 'Když úřad chce úředně ověřený podpis.' },
      { label: 'Úkon, který vyžaduje notářský zápis', hint: 'Založení firmy, některé věci kolem nemovitostí a rodiny.' },
      { label: 'Použití v zahraničí' },
    ],
  },
  'poa-private': {
    title: 'Podepište ji a předejte zmocněnci',
    lead: 'Plná moc pro soukromou záležitost nepotřebuje zvláštní formu, pokud ji druhá strana nevyžaduje.',
    why: 'Plná moc pro soukromou záležitost nemá předepsanou formu.',
    steps: [
      'Napište, kdo smí jednat, v čem a do kdy.',
      'Podepište ji — certifikátem pro silnější důkaz, kdo podepsal, nebo vlastnoručně.',
      'Zeptejte se toho, kdo se na ni bude spoléhat, zda chce podpis úředně ověřený.',
    ],
    go: ['Podepsat PDF'],
  },
  'poa-deed': {
    title: 'Podpis na ní musí ověřit oprávněná osoba',
    lead: 'Pro úkon, který vyžaduje formu veřejné listiny, potřebuje plná moc úředně ověřený podpis, a elektronická náhrada podle § 6 odst. 2 zákona č. 12/2020 Sb. se na ni nevztahuje (§ 6 odst. 3).',
    why: '§ 6 odst. 3 zákona č. 12/2020 Sb. vylučuje z elektronického postupu právě takovou plnou moc.',
    steps: [
      'Nechte podpis ověřit osobně, u notáře nebo na pracovišti Czech POINT.',
      'Nebo se zeptejte notáře, zda umí ověřit elektronický podpis na dálku (§ 74a notářského řádu), nebo zda se notářského úkonu můžete místo udělení plné moci zúčastnit sami přes videokonferenci (§ 64a).',
      'Nebo požádejte advokáta, který nabízí eLegalizaci, aby váš elektronický podpis ověřil přes videokonferenci. Potřebujete k tomu i prostředek pro elektronickou identifikaci s vysokou úrovní záruky nebo bankovní identitu (§ 25d zákona č. 85/1996 Sb.).',
      'Postup si předem domluvte s notářem, který bude zápis sepisovat: ne každý notář vzdálené možnosti nabízí nebo přijme takto ověřenou plnou moc.',
    ],
    go: [],
  },

  // --- Důkaz existence ------------------------------------------------------------------
  'proof-kind': {
    title: 'Vytvořit nový důkaz, nebo ověřit ten, který máte?',
    lead: 'Ani k jednomu nepotřebujete certifikát.',
    answers: [
      { label: 'Vytvořit důkaz pro soubor teď', hint: 'Později doložíte, že tato přesná verze už tehdy existovala.' },
      { label: 'Ověřit důkaz, který už mám', hint: 'Porovnat původní soubor s jeho certifikátem.' },
    ],
  },
  'proof-make': {
    title: 'Opatřete soubor časovým razítkem',
    lead: 'Vaše zařízení opustí jen otisk souboru. Soubor a jeho certifikát uchovávejte spolu.',
    why: 'Chcete doklad o tom, kdy soubor existoval, a k tomu nepotřebujete certifikát ani nikoho dalšího.',
    steps: ['Časové razítko ukazuje, že soubor do té doby existoval. Neříká nic o tom, kdo ho napsal ani zda je pravdivý.'],
    go: ['Doložit, že soubor existoval'],
  },
  'proof-check': {
    title: 'Porovnejte soubor s jeho certifikátem',
    lead: 'Potřebujete původní, nezměněný soubor a certifikát, který pro něj vznikl.',
    why: 'Máte soubor a certifikát, který pro něj vznikl, takže jde o to, zda si odpovídají.',
    steps: ['Shoda ukazuje, že soubor existoval nejpozději k času uvedenému v certifikátu. Neukazuje, kdo ho napsal.'],
    go: ['Ověřit důkaz xNotary'],
  },

  // --- Kontrola -------------------------------------------------------------------------
  'check-kind': {
    title: 'Co jste dostali?',
    lead: 'Dvě různé kontroly pro dvě různé věci.',
    answers: [
      { label: 'Podepsané PDF', hint: 'Kdo ho podle něj podepsal a zda se od té doby změnilo.' },
      { label: 'Soubor a jeho certifikát xNotary', hint: 'Porovnat soubor s důkazem.' },
    ],
  },
  'check-pdf': {
    title: 'Podívejte se, co tvrdí podpisy v něm',
    lead: '„Zkontrolovat podepsaný soubor“ přečte každý podpis a zjistí, zda se soubor od podpisu změnil.',
    why: 'Dostali jste podepsané PDF, takže první otázka je, co tvrdí jeho podpisy.',
    steps: ['Zda si certifikát podepisujícího zaslouží důvěru, posoudí váš prohlížeč PDF podle důvěryhodného seznamu právního rámce, ve kterém byl vydán.'],
    go: ['Zkontrolovat podepsaný soubor'],
  },

  // --- Ověřená kopie --------------------------------------------------------------------
  'copy-what': {
    title: 'Co potřebujete?',
    lead: 'Sken, otisk ani časové razítko nejsou ověřená kopie: ukazují, kdy soubor existoval, ne že odpovídá papírovému originálu.',
    answers: [
      { label: 'Ověřenou kopii papírové listiny', hint: 'Vidimaci.' },
      {
        label: 'Papírovou listinu v elektronické podobě se stejnými právními účinky',
        hint: 'Nebo naopak. Autorizovanou konverzi.',
      },
    ],
  },
  'copy-paper': {
    title: 'Nechte si kopii ověřit osobně',
    lead: 'Oprávněné pracoviště porovná kopii s originálem a ověří, že se shodují.',
    why: 'Ověřená kopie porovnává papír s papírem, a to umí jen oprávněné pracoviště.',
    steps: [
      'Zaneste originál na pracoviště Czech POINT (mnoho poboček pošty a obecních úřadů) nebo k notáři.',
      'Pokud potřebujete jen doložit, že soubor v daném čase existoval, časové razítko to udělá online — ověřená kopie to ale není.',
    ],
    go: ['Raději doložit, že soubor existoval'],
  },
  'copy-convert': {
    title: 'Požádejte o autorizovanou konverzi',
    lead: 'Autorizovaná konverze převede papírový dokument na elektronický, nebo naopak, se stejnými právními účinky, jako má originál.',
    why: 'Jen autorizovaná konverze dává nové podobě stejné právní účinky, jako má originál.',
    steps: [
      'Provádí ji pracoviště Czech POINT, notář nebo jiné oprávněné pracoviště. Může ji provést i advokát s přístupem do Czech POINT.',
      'Papírový originál je potřeba předat: tuto část nelze vyřídit přes videokonferenci.',
    ],
    go: [],
  },

  // --- Firma ----------------------------------------------------------------------------
  'company-what': {
    title: 'Co potřebujete udělat?',
    lead: 'Některé firemní dokumenty vyžadují notáře, jiným stačí ověřený podpis.',
    answers: [
      { label: 'Založit firmu nebo změnit zakladatelský dokument', hint: 'Například společnost s ručením omezeným (s.r.o.).' },
      { label: 'Podepsat listinu pro obchodní rejstřík', hint: 'Například souhlas vlastníka s umístěním sídla.' },
      { label: 'Doložit, že smím jednat za firmu', hint: 'Úřední výpis z obchodního rejstříku.' },
    ],
  },
  'company-deed': {
    title: 'Tady je potřeba notářský zápis',
    lead: 'Založení společnosti s ručením omezeným a změna jejího zakladatelského dokumentu se dělají před notářem, formou notářského zápisu.',
    why: 'Společnost s ručením omezeným se ze zákona zakládá notářským zápisem.',
    steps: [
      'Zeptejte se notáře, zda se můžete zúčastnit přes videokonferenci s prostředkem pro elektronickou identifikaci (§ 64a notářského řádu). Ne každý notář to nabízí.',
      'Notář obvykle podá změnu do obchodního rejstříku sám.',
    ],
    go: [],
  },
  'company-filing': {
    title: 'Podepište ji uznávaným elektronickým podpisem',
    lead: 'Kde rejstřík na takové listině vyžaduje úředně ověřený podpis, platí český online postup: uznávaný elektronický podpis na kvalifikovaném certifikátu, který lze přes registr obyvatel přiřadit k vám (§ 6 odst. 2 zákona č. 12/2020 Sb.).',
    why: 'Rejstřík vyžaduje úředně ověřený podpis a v Česku ho § 6 odst. 2 zákona č. 12/2020 Sb. dovoluje nahradit uznávaným elektronickým podpisem.',
    steps: CZ_ROUTE_STEPS,
    go: ['Podepsat PDF'],
  },

  'company-authority': {
    title: 'Opatřete si úřední výpis z rejstříku',
    lead: 'Kdo smí za firmu jednat, je zapsáno v obchodním rejstříku, a doklad o tom vydává rejstřík. Výtisk z jeho veřejných webových stránek je jen informativní: úřední výpis to není.',
    why: 'Kdo smí za firmu jednat, může doložit jen rejstřík, takže doklad musí pocházet od něj.',
    steps: [
      'V Česku: ověřený výstup z pracoviště Czech POINT, nebo úředně ověřený elektronický opis z rejstříku (§ 3 a § 5 zákona č. 304/2013 Sb.).',
      'Na Slovensku: požádejte o elektronický výpis přes e-službu na slovensko.sk. Rejstříkový soud ho vydá bezplatně, opatřený kvalifikovanou elektronickou pečetí, jako soubor .asice.',
      'Než elektronický výpis pošlete dál, zkontrolujte jeho pečeť v „Zkontrolovat podepsaný soubor“ a odešlete soubor přesně tak, jak jste ho dostali: úředním ho dělá právě pečeť.',
    ],
    go: ['Zkontrolovat podepsaný soubor'],
  },

  // --- Nemovitost -----------------------------------------------------------------------
  'property-what': {
    title: 'Co potřebujete podepsat?',
    lead: 'Smlouva, podle které bude katastr zapisovat, a podklad pro advokáta mají různé požadavky.',
    answers: [{ label: 'Kupní smlouvu pro katastr nemovitostí' }, { label: 'Návrh nebo podklad pro advokáta' }],
  },
  'property-contract': {
    title: 'Splňte podmínky katastru, nebo podepište na papíře',
    lead: 'Katastr nemovitostí zveřejňuje, co musí elektronická smlouva obsahovat, a splnit to musí každá strana. Papírová smlouva s úředně ověřenými podpisy zůstává možná.',
    why: 'Katastr nemovitostí si sám určuje formu smlouvy, podle které zapisuje.',
    steps: [
      'Použijte PDF nebo PDF/A. Každá strana připojí k témuž souboru uznávaný elektronický podpis i s jeho certifikátem (§ 64 a § 65 vyhlášky č. 357/2013 Sb.).',
      'Certifikát každé osoby musí obsahovat její jméno a údaj, který ji jednoznačně identifikuje. Bez něj uzná podpis za vlastní na katastrálním úřadě. Pro firmu platí zvláštní podmínky.',
      'Strany se kvůli podpisu nemusí sejít. Jedna podepíše a podepsaný soubor pošle dál, druhá připojí podpis k témuž souboru: ne k výtisku ani ke kopii uložené znovu z jiného programu. Zeptejte se nejdřív realitní kanceláře, banky a toho, u koho jsou uložené peníze: mohou mít vlastní podmínky.',
      'S posledním podpisem nebo po něm připojte kvalifikované elektronické časové razítko a potom už nic dalšího. Časové razítko z této stránky je ukotvené v Bitcoinu: dokládá, kdy soubor existoval, ale kvalifikované není.',
      'Potom soubor otevřete v „Zkontrolovat podepsaný soubor“ a zvolte „For the Czech land registry“: uvidíte, které podmínky jsou splněné a které zkontrolovat nelze.',
      'Než kdokoli podepíše, dejte smlouvu přečíst advokátovi. Samotný návrh na vklad je jiný dokument.',
    ],
    go: ['Zkontrolovat podepsaný soubor'],
  },

  // --- Zahraničí ------------------------------------------------------------------------
  'abroad-where': {
    title: 'Kde bude dokument použit?',
    lead: 'Platí pravidla země, kam dokument míří.',
    answers: [{ label: 'Jiná země EU' }, { label: 'Mimo EU' }, { label: 'Česko' }],
  },
  'abroad-ask-eu': {
    title: 'Co po vás příjemce chce?',
    lead: 'Pokud si nejste jistí, zeptejte se ho dřív, než cokoli podepíšete.',
    answers: [
      { label: 'Elektronický podpis' },
      { label: 'Prohlášení nebo čestné prohlášení podepsané před notářem' },
      { label: 'Ověřenou kopii' },
    ],
  },
  'abroad-ask-world': {
    title: 'Co po vás příjemce chce?',
    lead: 'Pokud si nejste jistí, zeptejte se ho dřív, než cokoli podepíšete.',
    answers: [
      { label: 'Elektronický podpis' },
      { label: 'Úředně ověřený podpis, nebo prohlášení před notářem', hint: 'Včetně místopřísežného prohlášení (affidavit).' },
      { label: 'Ověřenou kopii' },
    ],
  },
  'abroad-esig-eu': {
    title: 'Kvalifikovaný podpis platí v celé EU',
    lead: 'V EU má kvalifikovaný elektronický podpis účinky vlastnoručního podpisu a podpis vytvořený v jednom členském státě uznávají všechny ostatní.',
    why: 'V EU uznávají kvalifikovaný elektronický podpis vytvořený v jednom členském státě všechny ostatní.',
    steps: [
      'Podpis vytvořený zde ze souboru s klíčem je zaručený, ne kvalifikovaný. Ověřte si, že ho příjemce přijme, nebo podepište kvalifikovaným podpisem od svého poskytovatele.',
      'Zeptejte se, zda podpis nepotřebují navíc úředně ověřený: kvalifikovaný podpis to není.',
    ],
    go: ['Podepsat PDF'],
  },
  'abroad-esig-world': {
    title: 'Zeptejte se příjemce, jaké podpisy přijme',
    lead: 'Mimo EU nic nenutí příjemce přijmout elektronický podpis vytvořený podle pravidel EU.',
    why: 'Mimo EU rozhodují o tom, které elektronické podpisy platí, pravidla příjemce.',
    steps: [
      'Zeptejte se, jaký druh elektronického podpisu a jaký formát přijme.',
      'Pokud přijme podpis certifikátem, podepište PDF a pošlete ho tak, jak požaduje.',
    ],
    go: ['Podepsat PDF'],
  },
  'abroad-sworn-eu': {
    title: 'Tady je potřeba notář',
    lead: 'Prohlášení „před notářem“ znamená, že notář vidí, jak podepisujete, a ověří to. Žádný nástroj pro podpis to nedokáže.',
    why: 'Podpis před notářem vyžaduje, aby u toho notář byl, a to žádný nástroj nedokáže.',
    steps: [
      'Notář v Česku ověří váš podpis na prohlášení, i na anglickém formuláři.',
      'Zeptejte se příjemce, zda navíc nepotřebuje překlad nebo apostilu na notářském ověření.',
    ],
    go: [],
  },
  'abroad-sworn-world': {
    title: 'Notář a obvykle apostila',
    lead: 'Notář ověří váš podpis. Mimo EU chce země příjemce obvykle ještě apostilu na tomto ověření — nebo, pokud není stranou Haagské úmluvy, superlegalizaci.',
    why: 'Mimo EU potřebuje notářské ověření obvykle apostilu, než se na ně jiná země spolehne.',
    steps: [
      'Nechte si podpis ověřit u notáře.',
      'Zeptejte se příjemce, zda potřebuje apostilu, superlegalizaci nebo překlad, a ověřte si zemi v seznamu smluvních států úmluvy.',
    ],
    go: [],
  },

  // --- Identifikace klienta -------------------------------------------------------------
  'kyc-remote': {
    title: 'Zvolte postup, který AML zákon dovoluje',
    lead: 'Povinná osoba podle AML zákona — realitní zprostředkovatel, leasingová společnost, poskytovatel úvěru — musí klienta identifikovat dřív, než s ním uzavře obchod. První identifikace probíhá za fyzické přítomnosti, pokud zákon nedovoluje postup na dálku. Tato stránka nikoho neidentifikuje.',
    why: 'Jak lze klienta identifikovat, určuje AML zákon, a na dálku jen za jeho podmínek.',
    steps: [
      'Na dálku zákon přijímá prostředek pro elektronickou identifikaci s vysokou úrovní záruky, včetně bankovní identity za podmínek, které zákon stanoví (§ 8a).',
      'V případech s nižším rizikem dovoluje i některé další způsoby na dálku, například identifikační údaje podepsané kvalifikovaným elektronickým podpisem (§ 11).',
      'Nebo za vás klienta identifikuje notář či pracoviště Czech POINT (§ 10).',
      'Který postup se hodí, záleží na klientovi, produktu a riziku: rozhoduje vaše AML politika, ne tato stránka.',
    ],
    go: [],
  },
};
