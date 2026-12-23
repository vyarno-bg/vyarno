/**
 * Static UI content: presets, BG/EN labels, slider hint copy.
 * Hand-curated copy, NOT data. Source of truth for what every label
 * says in both languages. Mirrors the prototype's voice rules:
 *   - nominal is "на ръка", the raise that reaches the pocket
 *   - means labelled "средно, не медиана"
 *   - hints idiomatic ("и на око става")
 *   - one anchor per sentence, consistent "ти"
 *   - decimal commas in BG (handled by Intl)
 *   - the savings row states plainly that the money buys less
 */
import { euroOrder } from "./format.js";

/**
 * Starting baskets — one number per ECOICOP ver.2 division, in the published
 * order CP01…CP13:
 *
 *   CP01 food · CP02 alcohol & tobacco · CP03 clothing · CP04 utilities &
 *   rent · CP05 furnishings · CP06 health · CP07 transport · CP08 phone,
 *   internet & devices · CP09 leisure, sport & culture · CP10 education ·
 *   CP11 eating out & hotels · CP12 insurance & banking · CP13 personal care
 *   & other services
 *
 * `official` is Eurostat's actual BG basket (prc_hicp_iw, 2026). It is
 * replaced at runtime by the live weights from `hicp_categories.json`; the
 * copy here is only what first paint shows before the fetch resolves, and
 * the parity check in `verify_data_contracts.mjs` keeps it honest.
 *
 * The other four are HAND-MADE illustrative starting points, not survey
 * data — a nudge in a direction, meant to be dragged from. They are labelled
 * as "a starting point" in the UI for exactly that reason. Each sums to 100.
 */
export const PRESETS = {
  official: [
    22.323, 5.919, 4.128, 9.936, 6.543, 7.483, 14.277, 6.332, 7.274, 1.484, 8.462, 1.415, 4.423,
  ],
  driver: [20, 4, 3, 10, 4, 5, 26, 5, 6, 1, 8, 3, 5],
  family: [30, 2, 6, 14, 5, 7, 11, 5, 5, 5, 4, 2, 4],
  // The brief's own example: someone with no car who eats a lot. Transport
  // drops to public-transport-only and the money lands on food and home.
  noCar: [30, 4, 4, 14, 6, 7, 5, 6, 8, 2, 9, 1, 4],
  // Pension-age: heavier on food, utilities and health; almost nothing on
  // education, transport or eating out.
  pensioner: [34, 4, 3, 20, 5, 16, 6, 5, 3, 0, 2, 1, 1],
};

export const HOME = {
  // Offline sentinel for the home block when city_price.json hasn't
  // loaded yet (first paint, offline build). The live value comes from
  // data.cityPrice?.eur_per_m2_median at runtime (the imot.bg scrape).
  eurPerM2_offlineFallback: 2500,
  // Country-average €/m²: no official BG €/m² level series exists
  // (Eurostat hpi_ndh_q is a rate-of-change index only), so this is
  // reserved null. The "country average" line in the national strip
  // reads HPI cumulative instead.
  eurPerM2_country: null,
  eurPerM2_source:
    "Per-city median across imot.bg/sredni-ceni district averages (data/published/city_price.json)",
  m2Default: 70,
  // Offline sentinel for the wage comparator, in the shape `region_salary.json`
  // publishes and read through the same `view/region.js#regionQuarter` the live payload
  // is — one implementation, so the offline figure cannot drift from the online
  // one.
  //
  // **It is НСИ's own published quarter**, because a sentinel is a shipped
  // figure like any other and the rule holds for it too: every НСИ figure this
  // project ships is one НСИ published (docs/legal.md §НСИ).
  //
  // **It carries Sofia-city alone, and that is not an oversight.** A sentinel is
  // what renders before a fetch lands; twenty-eight области of frozen wages
  // would be twenty-eight numbers going quietly stale in a source file, each
  // looking exactly like the live one. One is enough to keep the card from
  // reflowing, and any other област falls back to the empty state rather than
  // to a figure nobody refreshed.
  //
  // Refresh via `vyarno-pipeline refresh --source region-salary`, then copy
  // `value_eur` and `ref_period` across from the payload.
  regionSalaryFallback: {
    ref_period: "2026-Q1",
    // НСИ star the year until they finalise it, and the quarter this sentinel
    // mirrors is starred. A sentinel that dropped the marker would show the
    // pre-load card as settled and the loaded one as provisional, on the same
    // figure — so it carries whatever `region_salary.json` carries.
    is_preliminary: true,
    regions: [
      {
        code: "sofiya",
        en_name: "Sofia cap.",
        bg_name: "София(столица)",
        value_eur: 1915,
        series_by_period: { "2026-Q1": 1915 },
      },
    ],
  },
  regionMeanGrossSource:
    'NSI quarterly labour survey - by oblast, average monthly gross wage, latest published quarter (Labour_1.1.2.2_EUR_EN.xlsx + Labour_1.1.2.2_EUR.xlsx, "{year}trimes" sheets, district rows)',
  regionMeanGrossSourceUrl: "https://www.nsi.bg/en/statistical-data/179/569",
  // Offline sentinel for the LEVEL the percentile ladder is re-levelled onto —
  // НСИ's all-activities «Общо» row, in the shape `sector_salary.json`
  // publishes and read through the same `view/country.js#nationalQuarter` the live
  // payload is. One implementation, so the pre-load rungs cannot be composed
  // differently from the loaded ones.
  //
  // A DIFFERENT figure from `regionSalaryFallback` above, and the difference is
  // the point: that one is one област's mean and this one is the country's, and
  // the ladder may only ever take the second (view/country.js#payLadder).
  //
  // Refresh via `vyarno-pipeline refresh --source sector-salary`, then copy
  // `value_eur` and `ref_period` across from the payload's «Total» row.
  nationalWageFallback: {
    ref_period: "2026-Q1",
    // НСИ star the year until they finalise it, and the quarter this mirrors is
    // starred — same reasoning as the region sentinel above.
    is_preliminary: true,
    sectors: [
      {
        en_name: "Total",
        bg_name: "Общо",
        value_eur: 1407,
        series_by_period: { "2026-Q1": 1407 },
      },
    ],
  },
  // Offline sentinel for the mortgage rate, used only before mortgage.json
  // loads. Mirrors the published ECB MIR new-business AAR (2.43% at 2026-05)
  // — the average interest rate on BG home loans signed that month.
  rateDefaultPct: 2.43,
  rateDefaultSource: "ECB MIR · new BG home loans",
  termDefaultYears: 25,
  // The БНБ limits by the day each set starts, for a page whose mortgage.json
  // never arrived: the down payment is 100 minus the LTV-O cap, and the term
  // input is clamped to the maturity. A second copy of
  // mortgage.py#BNB_LENDING_LIMITS, which `test_mortgage.py` holds this to
  // row for row; `view/home.js#offlineLendingLimits` picks one by date.
  lendingLimits: [
    { from: "2024-10-01", minDownPaymentPct: 15, dstiMaxPct: 50, maturityMaxYears: 30 },
    { from: "2027-02-01", minDownPaymentPct: 20, dstiMaxPct: 45, maturityMaxYears: 30 },
  ],
};

export const COPY = {
  // Page-level
  // Subject first and the brand last, in the words people search with; the
  // entry's static <title> is the same string, since a crawler that runs the
  // bundle reads this one.
  title: {
    bg: "Калкулатор за лична инфлация: колко поскъпна животът ти | Вярно",
    en: "Personal inflation calculator for Bulgaria | Vyarno",
  },
  // What the page answers, in the words somebody would ask it in. Not the search
  // title's words: `docs/seo.md` puts the query there and the promise here.
  h1: { bg: "Колко поскъпна животът ти?", en: "How much more does your life cost?" },
  // The one thing to do and the one thing it gives back.
  lede: {
    bg: "Калкулатор за лична инфлация: напиши заплатата си и виж с колко евро повече на месец ти излиза същият живот.",
    en: "A personal inflation calculator: type your pay and see how many more euros a month the same life costs you.",
  },
  // P1 IN THE APP'S OWN VOICE, AND UNCONDITIONALLY: a reader's figures never
  // leave their device, which `mirror.js` makes so. This is the one place a
  // stranger meets it in the first screen; `rememberHint`, the notice and the
  // <noscript> are reached only by somebody looking. The second sentence says
  // what we ASK for: the host's log and the counter's daily fingerprint start
  // from an IP address (both in the notice), so "we collect none" would be false.
  //
  // «Това устройство», not «твоя браузър»: the figures survive a reload in
  // `localStorage` when the switch above is on, which is still the device and
  // is what `rememberHint` qualifies two elements below. The privacy notice
  // quotes this key, so new words here are a new notice version.
  privacy: {
    bg: "Числата ти не напускат това устройство. Няма регистрация.",
    en: "Your figures never leave this device. No sign-up.",
  },
  brandSmall: { bg: "икономиката, честно", en: "the economy, honestly" },
  // The switch that keeps the reader's figures on this device, and the line
  // under it. The label has to carry the device in it — «запомни числата ми»
  // on its own is the sentence a reader would read as an account, on a page
  // whose first promise is that there is no server to hold one.
  rememberToggle: {
    bg: "Помни числата ми на това устройство",
    en: "Remember my figures on this device",
  },
  // Both halves of what saying yes means, in one line, because a reader decides
  // here and nowhere else: the promise that holds (nothing is sent), and the
  // risk that opens (whoever picks up the same device next). The privacy notice
  // says the same thing at length; this is the version that arrives in time to
  // change the answer.
  rememberHint: {
    bg: "Остават само в този браузър. На общо устройство ги вижда и следващият.",
    en: "They stay in this browser only. On a shared device the next person sees them too.",
  },
  // Under a box `/credit/` or `/sdelka/` filled with what the device keeps.
  keptOne: {
    bg: "Заплатата е запазена на това устройство.",
    en: "The pay is kept on this device.",
  },
  keptSum: {
    bg: "Сборът е от заплатите, запазени на това устройство.",
    en: "The total is of the pay kept on this device.",
  },
  rememberForget: {
    bg: "Изтрий запазеното от това устройство",
    en: "Forget everything on this device",
  },
  // The first tab stop on every page that has a sticky header, and the same
  // string on each: a reader who has learnt where it goes on the calculator
  // meets the identical control on `/how/`. One key rather than a literal per
  // header, because a label that drifts between two pages is a label the second
  // page's reader has to read again.
  skipK: { bg: "Към съдържанието", en: "Skip to content" },
  // The accessible names of `/how/`'s four scroll boxes. Five columns do not
  // fit a 360px phone, so each table sits in an `overflow-x: auto` box — and a
  // box like that is not focusable on its own, which leaves a keyboard-only
  // reader unable to scroll it at all. Two of the four contain no link either,
  // so there is nothing inside to tab to that would scroll it for them.
  // `tabindex="0"` fixes the reaching; `role="region"` needs a NAME to be worth
  // announcing, and «превъртаща се област» four times over is not one.
  //
  // A single string rather than a `{bg, en}` pair in the DOM: `aria-label` is
  // one attribute and ARIA has no bilingual form, so it follows `$lang` the way
  // the share card's alt text does. The prerender therefore serves the Bulgarian
  // name, which is the default language a reader arrives in.
  howTblBasket: { bg: "13-те групи на кошницата", en: "the 13 basket groups" },
  howTblWedge: {
    bg: "данък и осигуровки по нива на брутната заплата",
    en: "tax and contributions by gross pay level",
  },
  howTblLadder: { bg: "стъпалата на заплатите в страната", en: "the pay rungs, nationwide" },
  howTblYears: { bg: "инфлацията по години", en: "inflation by year" },
  howTblUnemp: { bg: "безработицата по месеци", en: "unemployment by month" },
  howTblWedgeCurve: {
    bg: "колко се удържа при всяка брутна заплата от графиката",
    en: "how much is taken at each gross pay on the chart",
  },
  howTblLabourCost: {
    bg: "къде отива разходът за труд при всяка брутна заплата от графиката",
    en: "where the cost of a worker goes at each gross pay on the chart",
  },
  // The header's two buttons carry a glyph and nothing else, so the accessible
  // name is the only thing that says what they do — and it has to arrive in the
  // language the reader is being served. BG is the primary language here; an
  // English-only label leaves a Bulgarian screen-reader user with the one
  // control they cannot guess at from its content.
  themeToggle: { bg: "смени темата", en: "toggle theme" },
  // The language control shows «EN» or «BG», so its name starts with exactly
  // that (WCAG 2.5.3): a reader who says "click EN" to voice control is
  // matched against the name, and «смени езика» does not contain it.
  langToggle: { bg: "EN, английска версия", en: "BG, Bulgarian version" },
  // The route row's accessible name. It is the second `<nav>` a page carries,
  // after the footer's legal landmark, and two unlabelled ones read alike.
  routesNavK: { bg: "страниците на сайта", en: "site pages" },
  // The row of the pages under one tab, which sits under the masthead and is a
  // third `<nav>` there.
  rowNavK: { bg: "страниците в „{entry}“", en: "pages under “{entry}”" },
  // The other landmarks a page names, and the build stamp's tooltip: each is
  // read out in the page's language, or a Bulgarian screen reader spells an
  // English word letter by letter where a landmark name should be.
  legalNavK: { bg: "правна информация", en: "legal" },
  tocNavK: { bg: "съдържание", en: "contents" },
  buildK: { bg: "версия на сайта", en: "build" },

  // ---- The site's tools, as `nav.js` lists them -----------------------------
  // ONE NAME PER THING, and it is the same word in the masthead, the phone's
  // tab bar, the housing row, the tiles, `/vsichko/` and the footer. A page
  // called «нето» in one place and «Заплатата: нето и бруто» in another is two
  // things to a reader until they open both.
  //
  // Every name is ONE SHORT NOUN in both languages, because five of them share
  // a 320px tab bar at 12px and nothing on this site goes under 11px to make a
  // word fit. "Loan" rather than "Credit" for the reason «кредит» is the
  // Bulgarian: it is what the contract calls it, and "credit" is what a card has.
  navCalc: { bg: "Калкулатор", en: "Calculator" },
  navPrices: { bg: "Цени", en: "Prices" },
  navOldMoney: { bg: "Тогава и сега", en: "Then and now" },
  navSalary: { bg: "Заплата", en: "Salary" },
  navContracts: { bg: "Хонорар", en: "Salary or fee" },
  navTaxback: { bg: "За децата", en: "For children" },
  navBenefits: { bg: "Обезщетения", en: "Benefits" },
  // Both the masthead's entry and the group's heading: the pages under it
  // are what a reader buying or renting a home moves between.
  navHousing: { bg: "Жилище", en: "Housing" },
  navMarket: { bg: "Пазар", en: "Market" },
  navCities: { bg: "Градове", en: "Cities" },
  navSquares: { bg: "Квадрати", en: "Space" },
  navRent: { bg: "Наем", en: "Rent" },
  navDeal: { bg: "Сделка", en: "Deal" },
  navCredit: { bg: "Кредит", en: "Loan" },
  // Both the masthead's entry and the group's heading, as «Жилище» is: the
  // pages under it are the official figures, which is what the calculator
  // computes with. «Как смятаме» would promise the method, and the method is
  // in the calculator's own drawer.
  navNumbers: { bg: "Числата", en: "Numbers" },
  // `/how/` by what it holds, since «Числата» is the group: a reader opening
  // the menu for the inflation rate reads the word they came for.
  navHow: { bg: "Инфлация, заплати и данъци", en: "Inflation, pay and tax" },
  navEurope: { bg: "България в ЕС", en: "Bulgaria in the EU" },
  navAll: { bg: "Всичко", en: "Everything" },
  navCalendar: { bg: "Календар", en: "Calendar" },
  navGroupMoney: { bg: "Твоите пари", en: "Your money" },
  // The question each page answers, in the asker's own voice: a visitor who has
  // never thought about a statistic still knows whether this is theirs. One a
  // page's first screen answers, one line of a phone or little over it, and with
  // no figure in it, since the figure is the answer. Every surface that offers
  // a page prints this one string.
  navCalcAsks: { bg: "Колко поскъпна животът ми?", en: "How much more does my life cost?" },
  navPricesAsks: { bg: "Кое с колко поскъпна?", en: "What went up, and by how much?" },
  navOldMoneyAsks: {
    bg: "Колко са днес парите от едно време?",
    en: "What is money from years ago worth today?",
  },
  navSalaryAsks: {
    bg: "Колко остава на ръка от заплатата ми?",
    en: "How much of my salary do I take home?",
  },
  navBenefitsAsks: {
    bg: "Колко ще взема в болничен или майчинство?",
    en: "How much will I get on sick or maternity leave?",
  },
  navContractsAsks: {
    bg: "Колко ми остава от хонорар?",
    en: "How much of a fee do I keep?",
  },
  navTaxbackAsks: {
    bg: "Колко данък ми се връща за децата?",
    en: "How much tax do I get back for my children?",
  },
  navMarketAsks: { bg: "Поскъпват ли жилищата?", en: "Are home prices going up?" },
  navCitiesAsks: {
    bg: "Колко струва метърът в моя град?",
    en: "What does a square metre cost in my city?",
  },
  navSquaresAsks: {
    bg: "Колко квадрата купуват парите ми?",
    en: "How many square metres does my money buy?",
  },
  navRentAsks: { bg: "Да купя или да съм под наем?", en: "Should I buy or rent?" },
  // Both, because the figure beside it is every cost and most of that is tax.
  navDealAsks: {
    bg: "Колко са нотариалните такси и данъкът?",
    en: "How much are the notary fees and tax?",
  },
  navCreditAsks: { bg: "Колко ще е вноската ми по кредита?", en: "What will my loan payment be?" },
  navNumbersAsks: { bg: "Колко е инфлацията сега?", en: "How high is inflation now?" },
  navEuropeAsks: { bg: "Как сме спрямо Европа?", en: "How do we compare with Europe?" },
  navCalendarAsks: {
    bg: "Кога излизат следващите числа?",
    en: "When do the next figures come out?",
  },
  // The live figure a tile carries, each beside what it counts and over whose
  // it is. `view/nav.js` decides which figure and whether it is fresh enough to
  // show; these only say it. The period is a slot, never a word in the string.
  // A tile is read without its page, so each says over what span, where and
  // whose: a bare «6,0%» reads as this year's, a bare «2505 €» as a sale price.
  navFigCalc: { bg: "официална инфлация за 12 месеца", en: "official inflation over 12 months" },
  navFigPrices: {
    bg: "средно за всичко, от еврото насам",
    en: "on average for everything, since the euro",
  },
  navFigSalary: {
    bg: "на ръка от минималната заплата {gross} бруто",
    en: "take-home from the {gross} gross minimum wage",
  },
  // While that minimum wage's first day has not come (`payrollNotice`).
  navFigSalaryFrom: {
    bg: "на ръка при минималната заплата от {from}, {gross} бруто",
    en: "take-home at the minimum wage from {from}, {gross} gross",
  },
  navFigBenefits: {
    bg: "за {n} работни дни в болничен при заплата {pay} на ръка",
    en: "for {n} working days off sick on {pay} take-home pay",
  },
  // While the law it is worked under has not started (`caseDay`).
  navFigBenefitsFrom: {
    bg: "за {n} работни дни в болничен от {from}, при заплата {pay} на ръка",
    en: "for {n} working days off sick from {from}, on {pay} take-home pay",
  },
  navFigBenefitsSource: {
    bg: "КСО, чл. 40 и 41",
    en: "Social Insurance Code, art. 40 and 41",
  },
  navFigTaxback: {
    bg: "данък обратно за едно дете, за доходите от {year} г.",
    en: "tax back for one child, for income of {year}",
  },
  navFigMarket: {
    bg: "цените на жилищата в страната за година",
    en: "home prices across the country, over a year",
  },
  navFigCities: { bg: "на м² в обявите, {city}", en: "asking price per m², {city}" },
  navFigSquares: {
    bg: "за {sum} в обявите, {city}",
    en: "for {sum} at asking prices, {city}",
  },
  navFigSquaresM2: { bg: "{m}\u00a0кв.\u00a0м", en: "{m}\u00a0m²" },
  navFigCredit: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average rate on new home loans",
  },
  // How to read the unit goes with the figure, or 63,2% is a share of
  // something the reader has to guess.
  navFigOldMoney: {
    bg: "са днес {sum} € от края на {y} г.",
    en: "is what €{sum} from the end of {y} is today",
  },
  navFigEurope: {
    bg: "цените у нас, ако в ЕС средно са 100%",
    en: "prices here, if the EU average is 100%",
  },
  // The deal's sample, in the words of the boxes a reader would leave as they
  // are on `/sdelka/` to get the same receipt, and the four acts its lines
  // cite, short enough for a tile half a phone wide.
  navFigDeal: { bg: "разходи на купувача при цена {price}", en: "buyer's costs on a {price} home" },
  navFigDealAssumes: {
    bg: "данък {pct}% като в София, без кредит и брокер",
    en: "Sofia's {pct}% transfer tax, no loan, no broker",
  },
  navFigDealSource: {
    bg: "Нотариалната тарифа, тарифата за вписванията, ЗМДТ, ЗДДС",
    en: "Notary and Registry Agency fee tariffs, Local Taxes Act, VAT Act",
  },
  navFigSource: { bg: "{who}, {when}", en: "{who}, {when}" },
  navFigGazette: { bg: "ДВ бр. {issue} от {date}", en: "State Gazette no. {issue}, {date}" },
  navWhoEurostat: { bg: "Евростат", en: "Eurostat" },
  navWhoNsi: { bg: "НСИ", en: "NSI" },
  navWhoEcb: { bg: "ЕЦБ", en: "ECB" },
  navWhoImot: { bg: "имот.bg", en: "imot.bg" },
  // The list beside the calculator's answer, whose rows are `nav*Asks`.
  othersHead: { bg: "Отговаряме и на това", en: "Also answered here" },
  othersAll: { bg: "Всичко във Вярно", en: "Everything on Vyarno" },
  // `/vsichko/`. The lede says what the page is for a reader who arrived from
  // a search result, where the masthead's «Всичко» explained nothing.
  dirH1: { bg: "Всичко във Вярно", en: "Everything on Vyarno" },
  dirLede: {
    bg: "Всяка сметка, всеки град и всяко число, на едно място.",
    en: "Every sum, every city and every figure, in one place.",
  },
  dirCitiesK: {
    bg: "Колко искат продавачите за квадратен метър в твоя град",
    en: "What sellers ask for a square metre in your city",
  },
  // `/kalendar/`. Its days are where a publisher's releases have landed so
  // far, so one line under the two lists says so for all of them.
  calH1: { bg: "Кога излизат новите числа", en: "When the new figures come out" },
  calLede: { bg: "Най-скоро: {when}, „{names}“.", en: "Next up: {when}, “{names}”." },
  calNextH: { bg: "Следващите", en: "Coming up" },
  calLatestH: { bg: "Последно обновени", en: "Updated last" },
  calFor: { bg: "за {p}", en: "for {p}" },
  calNear: { bg: "чакаме ги тези дни", en: "expected about now" },
  calLate: { bg: "закъсняват", en: "running late" },
  calEveryYears: { bg: "излиза веднъж на {n} години", en: "out once every {n} years" },
  calNoMonth: { bg: "Още без месец", en: "No month yet" },
  calOr: { bg: "или", en: "or" },
  calFlash: { bg: "първа сметка, ще се уточнява", en: "a first count, to be revised" },
  calNote: {
    bg: "Това са дните, в които числата обикновено излизат. Точния ден обявяват самите институции:",
    en: "These are the days the figures usually come out. The exact day is set by the institutions:",
  },
  calOfficialEurostat: { bg: "Евростат", en: "Eurostat" },
  calOfficialEcb: { bg: "Европейска централна банка", en: "European Central Bank" },
  calWhyPayroll: {
    bg: "сменят се със закон, обикновено от този ден",
    en: "changed by law, usually from this day",
  },
  calWhyCityPrice: {
    bg: "обновяваме ги на ръка, веднъж на около три месеца",
    en: "we update them by hand, about every three months",
  },
  calHowH: { bg: "Откъде знаем дните", en: "How we know the days" },
  calHowBody: {
    bg: "Гледаме в кои дни е излизало всяко число досега. То може да дойде и по-рано, и по-късно. Ако се забави повече от седмица, до него пише „закъсняват“. Датата над обновените е денят, в който сме взели числата, а те може да са излезли и по-рано.",
    en: "We look at the days each figure has come out on so far. It can arrive earlier or later. If it is more than a week overdue, it is marked “running late”. The date above the updated ones is the day we collected the figures, which may have come out before that.",
  },
  // «Последно обновени» as Atom (`scripts/gen-feed.mjs`). The title is also
  // every entry's `<link rel="alternate">` title, which a feed client shows.
  // The link names the app a reader would need: a feed alone means nothing to
  // somebody who has never followed one.
  calFeed: {
    bg: "Новите числа в приложението ти за новини (RSS)",
    en: "The new figures in your news app (RSS)",
  },
  calFeedTitle: { bg: "Вярно · новите числа", en: "Vyarno · new figures" },
  calFeedSubtitle: {
    bg: "Всяко ново издание на официалните числа, които показва Вярно, с деня, в който го изтеглихме.",
    en: "Each new release of the official figures Vyarno shows, with the day we fetched it.",
  },
  // No full stop: a Bulgarian date already ends in «г.».
  calFeedRead: { bg: "Изтеглено на {date}", en: "Fetched on {date}" },
  // What each row's figure counts, where no tile already says it.
  calFigYear: { bg: "за година", en: "over a year" },
  calFigFastest: {
    bg: "„{name}“: най-голямото поскъпване за година",
    en: "“{name}”: the biggest rise over a year",
  },
  calFigRiser: {
    bg: "{name}: най-голямото поскъпване от еврото насам, без най-дребните разходи",
    en: "{name}: the biggest rise since the euro, leaving out the smallest expenses",
  },
  calFigWageIn: { bg: "средна бруто заплата, {region}", en: "average gross wage, {region}" },
  calFigWageAll: { bg: "средна бруто заплата в страната", en: "average gross wage, whole country" },
  calFigDeals: {
    bg: "жилища са купили домакинствата в цялата страна",
    en: "homes bought by households across the country",
  },
  calFigOwners: { bg: "от хората живеят в свое жилище", en: "of people live in a home they own" },
  calFigConsumer: {
    bg: "средна лихва по новите потребителски кредити",
    en: "average rate on new consumer loans",
  },
  calFigChildCare: {
    bg: "на месец за гледане на дете до 2 години",
    en: "a month for raising a child to 2",
  },
  calFigOneChild: { bg: "данък обратно за едно дете", en: "tax back for one child" },
  calFigIncomeOf: { bg: "за доходите от {year} г.", en: "for income of {year}" },
  // What the masthead's wordmark is subtitled with, page by page. A tagline is
  // a prop rather than markup inside the header because the header is shared
  // and this is the one word in it that is about WHICH page you are on — and a
  // string JavaScript passes as a prop belongs here rather than inlined in a
  // template (`site/AGENTS.md` §Copy).
  //
  // `brandSmall` above covers the calculator and `/404.html`: the first is the
  // page the promise is about, and the second is served for a path that matched
  // nothing, so naming a subject it does not have would be a subtitle that
  // lies.
  //
  // EVERY OTHER ENTRY NAMES ITS OWN SUBJECT, and on a phone the tagline is the
  // only thing at the top of the screen that does: the tab bar names the
  // section, so a reader who lands on `/credit/` from a search result sees
  // «Жилище» marked and needs this word to know which page of it. A key
  // shared with `/how/` left two pages of different figures — the country's
  // statistics and what housing costs — subtitled the same, which is a header
  // that does not answer the question it is there for.
  taglineFigures: { bg: "числата", en: "the numbers" },
  // Two words where the route chip is one: the chip shares a 360px bar with
  // three other routes and two toggles, and this line has the wordmark's own
  // column to itself. «имоти» is the topic a reader would name out loud;
  // «имотен пазар» is what the page actually measures, which is prices, rents
  // and years of pay rather than homes.
  taglineMarket: { bg: "имотен пазар", en: "the property market" },
  taglineLegal: { bg: "правна информация", en: "legal information" },
  taglineSupport: { bg: "подкрепа", en: "support" },
  taglineAll: { bg: "всичко на едно място", en: "everything in one place" },
  taglineCalendar: { bg: "кога излизат числата", en: "release calendar" },
  taglineVisits: { bg: "посетители", en: "visitors" },

  // `/posetiteli/` and the footer's line (`view/visits.js` picks which). The
  // privacy notice quotes the heading and the switch, so new words for either
  // are a new notice version.
  visitsH1: { bg: "Колко души ползват Вярно", en: "How many people use Vyarno" },
  visitsLede: {
    bg: "Броим всеки по веднъж на ден, без да знаем кой е. Това са същите числа, които виждаме и ние.",
    en: "We count each person once a day, without knowing who they are. These are the same numbers we see.",
  },
  visitsWait: { bg: "Зареждаме числата…", en: "Loading the numbers…" },
  visitsOff: { bg: "Броенето още не е започнало.", en: "Counting has not started yet." },
  visitsNew: {
    bg: "Броенето започна днес. Числото за деня ще е тук утре.",
    en: "Counting started today. The day's number will be here tomorrow.",
  },
  visitsFailed: {
    bg: "Числата не се отвориха. Опитай пак след малко.",
    en: "The numbers did not open. Try again in a moment.",
  },
  visitsPerson: { bg: "човек", en: "person" },
  visitsPeople: { bg: "души", en: "people" },
  visitsAtLeast: { bg: "поне", en: "at least" },
  visitsYesterday: { bg: "вчера, {d}", en: "yesterday, {d}" },
  visitsOn: { bg: "на {d}", en: "on {d}" },
  visitsOpened: { bg: "Отворени страници: {n}", en: "Pages opened: {n}" },
  visitsToday: {
    bg: "Днес до {time}: {p}. Денят още не е свършил.",
    en: "Today until {time}: {p}. The day is not over yet.",
  },
  visitsChartH: { bg: "Хора на ден", en: "People a day" },
  visitsChartSays: {
    bg: "Колко души са ползвали Вярно всеки ден от {a} до {b}. Най-много: {p} на {d}.",
    en: "How many people used Vyarno each day from {a} to {b}. The most: {p} on {d}.",
  },
  visitsKeyToday: { bg: "днес, още не е свършил", en: "today, not over yet" },
  visitsKeyShort: { bg: "непреброен докрай ден", en: "a day not counted in full" },
  visitsGap: { bg: "не е броено", en: "not counted" },
  visitsTodayShort: { bg: "днес", en: "today" },
  visitsAvg: { bg: "Средно на ден", en: "On an average day" },
  visitsBest: { bg: "Най-много за един ден", en: "Busiest day" },
  visitsTotal: {
    bg: "Отворени страници от {a} до {b}",
    en: "Pages opened from {a} to {b}",
  },
  visitsTable: { bg: "Числата по дни", en: "The numbers by day" },
  visitsColDay: { bg: "Ден", en: "Day" },
  visitsColPeople: { bg: "Хора", en: "People" },
  visitsColOpened: { bg: "Отворени страници", en: "Pages opened" },
  visitsPagesH: { bg: "Какво отварят", en: "What they open" },
  visitsFromH: { bg: "Откъде идват", en: "Where they come from" },
  visitsPer100: { bg: "От всеки 100 души на ден", en: "Out of every 100 people a day" },
  visitsUnder1: { bg: "под 1", en: "under 1" },
  visitsPageLegal: { bg: "Правна информация", en: "Legal information" },
  visitsPageSupport: { bg: "Подкрепа", en: "Support" },
  visitsFromFacebook: { bg: "От Facebook", en: "From Facebook" },
  visitsFromGoogle: { bg: "От Google", en: "From Google" },
  visitsFromOther: { bg: "От друг сайт", en: "From another site" },
  visitsFromDirect: { bg: "Направо", en: "Directly" },
  visitsFromDirectSays: {
    bg: "отметка, приложение или изписан адрес",
    en: "a bookmark, an app or a typed address",
  },
  visitsHowH: { bg: "Защо няма число за месеца", en: "Why there is no number for the month" },
  visitsHow: {
    bg: "След полунощ изтриваме всичко освен сборовете, затова броячът не познава вчерашния човек, когато дойде пак. Ако съберем дните, който влиза всеки ден, ще излезе трийсет души.",
    en: "After midnight we delete everything but the totals, so the counter does not recognise yesterday's person when they come back. If we added the days up, somebody who comes every day would turn into thirty people.",
  },
  visitsRough: {
    bg: "Числото е приблизително. Телефонът и компютърът на един човек се броят за двама, а хора с еднакви телефони в една мрежа може да се броят за един.",
    en: "The number is approximate. One person's phone and computer count as two, and people with the same model of phone on one network may count as one.",
  },
  visitsNotice: { bg: "Какво точно прави броячът", en: "Exactly what the counter does" },
  visitsNoCount: {
    bg: "Не ме брой на това устройство",
    en: "Don't count me on this device",
  },
  visitsNoCountSays: {
    bg: "Докато е отметнато, посещенията от този браузър не се броят.",
    en: "While this is ticked, visits from this browser are not counted.",
  },
  visitsLine: { bg: "Вчера във Вярно: {p}", en: "On Vyarno yesterday: {p}" },

  // «На ръка» is the pressed half of the switch under it: said in both, the
  // question took a second line on a phone and pushed the answer off it.
  netPay: { bg: "Колко взимаш на месец?", en: "What is your monthly pay?" },
  // The same field in the other basis. The question has to follow the toggle:
  // a box holding €2,983 gross under a question about the net is a wrong
  // number with a right one inside it.
  grossPay: {
    bg: "Колко пише в договора ти, бруто на месец?",
    en: "What does your contract say, gross a month?",
  },
  // WHAT A BOX SAYS WHEN IT CANNOT USE WHAT IS IN IT
  //
  // Each one names what to type rather than what went wrong, because the page
  // carries on either way and the reader's question is why a row went quiet.
  // The examples are written the way the language's own decimal is typed.
  fieldNotNumber: {
    // In euros: «1850 лв.» is refused, and told only «digits» a reader took the
    // word away and was answered for twice their pay.
    bg: "Тук трябва число. Напиши сумата в евро, само с цифри, например 1200 или 1200,50.",
    en: "A number goes here. Type the sum in euros, in digits alone, for example 1200 or 1200.50.",
  },
  fieldNotArea: {
    bg: "Тук трябва число. Напиши квадратите само с цифри, например 65 или 65,5.",
    en: "A number goes here. Type the square metres in digits alone, for example 65 or 65.5.",
  },
  fieldZero: {
    bg: "От нула няма какво да се сметне. Напиши по-голяма сума.",
    en: "There is nothing to work out from zero. Type a bigger sum.",
  },
  fieldPayZero: {
    bg: "От нула няма какво да се сметне. Напиши колко получаваш на месец.",
    en: "There is nothing to work out from zero. Type what you are paid a month.",
  },
  fieldNotPercent: {
    bg: "Тук трябва процент. Напиши само числото, например 5 или 5,5. Ако заплатата е намаляла, сложи минус отпред.",
    en: "A percentage goes here. Type the number alone, for example 5 or 5.5. If the pay went down, put a minus in front.",
  },
  // `mirror.js#householdNetRaisePct` treats −100% and below as unanswered, so
  // the row asks for a raise again while one is sitting in the box.
  fieldRaiseFloor: {
    bg: "Тук се смята само намаление под 100%. Напиши с колко процента е намаляла заплатата, например -10.",
    en: "Only a fall of less than 100% can be worked out here. Type by how many per cent the pay went down, for example -10.",
  },
  // `onRateInput` keeps the last rate it could read, so the note says which
  // one the mortgage row is still drawn from.
  fieldRateKept: {
    bg: "Тук трябва лихва в проценти, например 3,5. Дотогава вноската е сметната с {rate}%.",
    en: "A rate in per cent goes here, for example 3.5. Until then the payment is worked out at {rate}%.",
  },

  // MORE THAN ONE INCOME
  //
  // Each income is entered on its own, and that is arithmetic rather than
  // presentation. Social contributions stop at the ceiling PER CONTRACT, so two
  // people on €2000 gross each pay the full 13.78% on all of it while one
  // person on €4000 pays it on €2300 and nothing above. Add the nets together
  // first and invert once, and the household's gross comes out €234 a month
  // short of the contracts they actually signed. Every string below has to keep
  // saying «всеки» / "each", because the numbers depend on it being true.
  earnerAdd: {
    bg: "+ добави още една заплата",
    en: "+ add another wage",
  },
  earnerLabel: { bg: "Заплата {n}", en: "Wage {n}" },
  earnerRemove: { bg: "Премахни заплата {n}", en: "Remove wage {n}" },
  // The cards under the calculator (`MoreAnswers.svelte`), each a question a
  // person asks and the one box its answer needs.
  moreAnswersHead: { bg: "Още за твоите пари", en: "More about your money" },
  moreAnswersLead: {
    bg: "Попълни само каквото те интересува.",
    en: "Fill in only what interests you.",
  },
  qRaise: { bg: "Стига ли ти увеличението?", en: "Has your raise kept up?" },
  qPlace: { bg: "Къде си по заплата?", en: "Where does your pay stand?" },
  qWedge: {
    bg: "Колко от заплатата не стига до теб?",
    en: "How much of your pay never reaches you?",
  },
  qRent: { bg: "Колко ти взима наемът?", en: "How much does the rent take?" },
  qCash: { bg: "Колко струват спестяванията ти днес?", en: "What are your savings worth today?" },
  qHome: { bg: "Можеш ли да си купиш жилище?", en: "Can you afford to buy a home?" },
  // The answer, finishing the sentence the window select opens. Three, because
  // `extraPerMonth` is signed: a rise word over a basket that got cheaper would
  // print „−12 € повече“, and „≈ 0 €“ states a direction no figure has.
  costUp: { bg: "повече на месец за същия живот", en: "more a month for the same life" },
  costDown: { bg: "по-малко на месец за същия живот", en: "less a month for the same life" },
  costFlat: {
    bg: "Същият живот ти струва почти колкото преди.",
    en: "The same life costs you almost what it did.",
  },
  // Whose pay the figure stands on (P7): theirs once they type it, and until
  // then the published average, named as the example it is.
  costOnPay: { bg: "при {s} € на ръка на месец", en: "on €{s} take-home a month" },
  costEg: { bg: "Пример при {s} € на ръка", en: "An example, on €{s} take-home" },
  costExample: {
    bg: "{s} € на ръка е средната заплата в България (НСИ, {p}).",
    en: "€{s} take-home is the average wage in Bulgaria (NSI, {p}).",
  },
  earnerPayslipHead: {
    bg: "Заплата {n} · {s} € на ръка",
    en: "Wage {n} · {s} € take-home",
  },

  // NET OR GROSS
  //
  // The payslip states a net and the contract states a gross, and which of the
  // two a reader knows is not something to guess at. The toggle changes only
  // which one they type: the amounts convert in place, so the number in the box
  // moves and nothing below it does. Everything downstream runs on the net
  // either way (view/payroll.js#netsOf).
  basisNet: { bg: "на ръка", en: "take-home" },
  basisGross: { bg: "бруто", en: "gross" },
  basisGroup: { bg: "Каква заплата въвеждаш", en: "Which figure you are entering" },
  // Both readings, always, so the toggle never leaves the reader wondering
  // which basis the page is in. `payGross` below states the same conversion in
  // a sentence; this is the pair at a glance, next to the field.
  payBothNet: {
    bg: "{n} € на ръка · {g} € бруто",
    en: "{n} € take-home · {g} € gross",
  },
  payBothHousehold: {
    bg: "общо {n} € на ръка · {g} € бруто",
    en: "{n} € take-home · {g} € gross in all",
  },
  // The itemised payslip behind the back-computed gross. The one-line summary
  // under the salary input states a gross, a contributions figure and a tax
  // figure; this is the same arithmetic opened out, so a reader can check it
  // against their own payslip line by line instead of taking one number on
  // trust. Rendered from mirror.js#bgPayslipFromNet via view/payroll.js#payslipPanel —
  // every euro below is computed, never written here.
  //
  // Every row is cent-exact and the column balances: the five fund lines sum
  // to the contributions total, and gross − total deductions is the net the
  // reader typed. That is not decoration. The common net→gross failure is to
  // invert without the insurance ceiling and then itemise with it, which
  // prints a gross whose own deduction column pays a different net — €2706.26
  // for €2100 net, off by tens of euros a month, and inside the band where a
  // figure still looks right. The breakdown being auditable is what makes the
  // claim checkable rather than merely stated.
  payslipOpen: { bg: "целият фиш", en: "the whole payslip" },
  payslipGross: { bg: "Брутно възнаграждение", en: "Gross pay" },
  payslipBase: { bg: "Осигурителен доход", en: "Insurable income" },
  // Shown only when the gross is over the ceiling, which is the single thing
  // most net→gross calculators get wrong. Naming the figure is what lets a
  // reader see WHY the contributions stopped growing with the salary.
  payslipCap: {
    bg: "таван: осигуровките спират на {cap} €",
    en: "ceiling: contributions stop at {cap} €",
  },
  // The fund's own name, spelled the way the statute that names it spells it:
  // КСО чл. 18 sets out фонд „Пенсии“, and a payslip row is where a reader is
  // most likely to be holding the two side by side.
  payslipPension: { bg: "Фонд „Пенсии“ (ДОО)", en: "State pension fund (1st pillar)" },
  payslipPension2: {
    bg: "Допълнително задължително пенсионно осигуряване (ДЗПО)",
    en: "Supplementary mandatory pension (2nd pillar)",
  },
  payslipSickness: { bg: "Общо заболяване и майчинство", en: "Sickness and maternity" },
  payslipUnemp: { bg: "Безработица", en: "Unemployment" },
  payslipHealth: { bg: "Здравно осигуряване (НЗОК)", en: "Health insurance (NHIF)" },
  payslipInsurance: { bg: "Общо осигурителни вноски", en: "Total social contributions" },
  payslipTaxable: { bg: "Облагаем доход", en: "Taxable income" },
  payslipTax: { bg: "Данък общ доход", en: "Income tax" },
  payslipDeduct: { bg: "Общо удръжки", en: "Total deductions" },
  payslipNet: { bg: "Нетно възнаграждение", en: "Net pay" },
  // The provenance line. The rates are not ours and the reader should not have
  // to take our word for which year they are — docs/principles.md §"Identity", no bluff.
  payslipSource: {
    bg: "Ставки за {year} г., трета категория труд, родени след 1959 г. Осигуровките се смятат до осигурителния таван, а данъкът върху целия облагаем доход.",
    en: "{year} rates, third labour category, born after 1959. Contributions are charged up to the insurance ceiling; the tax is charged on the whole taxable income.",
  },
  // The payroll year, said beside the sums it applies to (lib/PayrollNote).
  // `payrollLag` names the year the sums use and not a reason: whether the new
  // act is unprinted or only unentered is not something the payload knows.
  payrollLag: {
    bg: "Сметнато е по ставките и границите за {year} г. Тези за {now} г. още не са въведени тук, затова числата може да се различават от фиша за заплата.",
    en: "Worked out with the {year} rates and thresholds. The {now} ones have not been entered here yet, so the figures may differ from a payslip.",
  },
  // Under each result row: the same fact at a length three rows can carry.
  payrollLagShort: {
    bg: "Сметнато е по ставките за {year} г. Тези за {now} г. още не са въведени тук.",
    en: "Worked out with the {year} rates. The {now} ones have not been entered here yet.",
  },
  payrollLagMinWage: {
    bg: "Минималната заплата вече е тази за {now} г.",
    en: "The minimum wage is already the {now} one.",
  },
  // The sums are under rules that are printed and have not started. After the
  // day it is a true sentence still, so the served page may carry it.
  payrollAhead: {
    bg: "По правилата от {from} Дотогава фишът ти е по старите.",
    en: "Under the rules from {from}. Your payslip follows the old ones until then.",
  },
  // Under a row, and no full stop: the Bulgarian date ends in one.
  payrollAheadShort: { bg: "По правилата от {from}", en: "Under the rules from {from}" },
  // After the name of a figure that starts on that day (`labelFrom`).
  payrollFrom: { bg: "от {from}", en: "from {from}" },
  raiseLabel: {
    bg: "С колко % ти вдигнаха заплатата за 12 месеца?",
    en: "By what % did your pay go up in 12 months?",
  },
  raiseSince: {
    bg: "С колко % ти вдигнаха заплатата от {y} г. насам?",
    en: "By what % has your pay gone up since {y}?",
  },
  // One raise per income, because a household's rise is not one number people
  // share. The combined figure is weighted by what each earner was paid BEFORE
  // — see mirror.js#householdNetRaisePct — and every income has to answer
  // before it can be stated at all: a blank read as 0% is an invented number
  // that drags the household's figure down (P7).
  raiseLabelEarner: {
    bg: "Заплата {n}: увеличение за 12 месеца, в %",
    en: "Wage {n}: raise over 12 months, in %",
  },
  raiseSinceEarner: {
    bg: "Заплата {n}: увеличение от {y} г. насам, в %",
    en: "Wage {n}: raise since {y}, in %",
  },
  // «насам» is what makes these temporal: «увеличение от еврото» alone reads as
  // a raise the euro caused, which is the one claim this window may not make.
  raiseSinceEuro: {
    bg: "С колко % ти вдигнаха заплатата от еврото насам?",
    en: "By what % has your pay gone up since the euro?",
  },
  raiseSinceEuroEarner: {
    bg: "Заплата {n}: увеличение от еврото насам, в %",
    en: "Wage {n}: raise since the euro, in %",
  },
  pocketMissingOne: {
    bg: "Напиши увеличението и за заплата {n}. Без него не можем да сметнем какво стана с парите ви.",
    en: "Enter the raise for wage {n} too. Without it we cannot work out what happened to your money.",
  },
  pocketMissingMany: {
    bg: "Напиши увеличението и за останалите заплати ({n}). Без тях не можем да сметнем какво стана с парите ви.",
    en: "Enter the raise for the other wages ({n}) too. Without them we cannot work out what happened to your money.",
  },
  // The combined figure is not one of the numbers the reader typed, so the row
  // shows the parts it was built from. Without them «на ръка: +9,1%» is a figure
  // nobody entered and nobody can check.
  pocketRaiseParts: {
    bg: "заплата {n}: {r}",
    en: "wage {n}: {r}",
  },
  pocketCombined: { bg: "общо за домакинството", en: "the household together" },
  // The pocket row's nominal raise is what reaches the pocket, net in either
  // mode: in gross mode above the insurable ceiling a contract's +5% is +5,5%
  // in hand, a figure no payslip prints, so the label names the pocket.
  pocketTakeHome: { bg: "заплатата ти", en: "your pay" },
  pocketContract: { bg: "бруто", en: "gross" },
  anchor: { bg: "За какъв период?", en: "Over what period?" },
  // The window select's options, worded so the chosen one opens the sentence the
  // answer under it finishes: „За последните 12 месеца / ≈ 63 € / повече на
  // месец за същия живот“.
  winY1: { bg: "За последните 12 месеца", en: "Over the past 12 months" },
  winYear: { bg: "От {y} г. насам", en: "Since {y}" },
  winEuro: { bg: "От еврото насам", en: "Since the euro" },
  // Abbreviated because the option renders as `{label} · {yoyWindow}`, and the
  // window — «2025.06 → 2026.06» — is the half that says which months the
  // number covers. Spelled out, the two together overflow the select and the
  // window is what gets clipped.
  anchorY1: { bg: "12 месеца", en: "12 months" },
  // The window that starts at the last index before the changeover. SINCE,
  // never because of: the index is one figure and carries no cause in it, so
  // both strings name a time and the hint says what the figure cannot tell.
  // Neither fixes a direction either, because prices are free to fall.
  sinceEuro: { bg: "от еврото насам", en: "since the euro" },
  sinceEuroWindow: {
    bg: "от еврото насам ({from} – {to})",
    en: "since the euro ({from} to {to})",
  },
  anchorEuroHint: {
    bg: "Каква част се дължи на самото евро, тези данни не казват.",
    en: "How much of it is due to the euro itself, these figures do not say.",
  },
  // A heading inside the year list, one per decade. «2010-те» is how somebody
  // says it out loud; "2010s" is the same thing in English. The decade is
  // interpolated because nothing here may name a year the payload decides.
  anchorDecade: { bg: "{decade}-те", en: "{decade}s" },
  rent: { bg: "Наем на месец", en: "Monthly rent" },
  cash: {
    bg: "Пари, които държиш от края на {y} г. в брой или без лихва",
    en: "Money you have kept since the end of {y}, in cash or at no interest",
  },

  homeToggle: {
    bg: "Сметни за конкретно жилище",
    en: "Work it out for a particular home",
  },
  homeNoSalary: {
    bg: "Напиши заплатата си, за да видиш колко години от нея струва жилището.",
    en: "Type your pay to see how many years of it the home costs.",
  },
  homeReach: {
    bg: "30 на сто от {s} € на ръка са <b>{c} €</b> на месец. С такава вноска стигаш до жилище за <b>{p} €</b>.",
    en: "30 in every 100 of {s} € take-home is <b>{c} €</b> a month. A payment of that size reaches a home of <b>{p} €</b>.",
  },
  homeReachTerms: {
    bg: "При {r}% лихва, {t} години и {d}% свои пари, {own} €.",
    en: "At {r}% interest over {t} years, with {d}% of your own money, {own} €.",
  },
  // Under whichever of the two sentences states the share, until its day.
  homeOwnAhead: {
    bg: "От {date} своите пари трябва да са поне {d}%, {own} € за същото жилище.",
    en: "From {date} your own money has to be at least {d}%, {own} € for the same home.",
  },
  // Price source radio, for someone who has already found a home. The
  // default is "from market" — homePrice is the имот.bg median × m². Manual
  // means the user typed the asking price for a specific home; the m² field
  // is still shown because the years-to-buy calc needs it, but it is then
  // decoupled from the price.
  priceModeAuto: { bg: "цена от обявите", en: "price from the listings" },
  priceModeManual: { bg: "моя цена", en: "my own price" },
  m2Label: { bg: "Квадратура", en: "Size" },
  manualPriceLabel: { bg: "Цена на жилището (общо)", en: "Home price (total)" },
  rateLabel: { bg: "Лихва по ипотека", en: "Mortgage rate" },
  termLabel: { bg: "Срок", en: "Term" },
  // The live rate, dated by the reference month it comes from rather than
  // called "current". The README's provenance section makes concrete dates a
  // property of every figure and disclaims the word "current" by name; this
  // line was the one number on the page that said "current" and carried no
  // date of its own — the reference month sat only on the APRC sub-caption
  // below it and in the data panel. {p} is periodLong(mortgageRateData.refPeriod):
  // the month as a reader says it, because nobody reads «2026-10» as October.
  rateDefaultLive: {
    bg: "източник: <b>{src}</b> · {pct}% · {p}",
    en: "source: <b>{src}</b> · {pct}% · {p}",
  },
  // The fallback rate, shown only when mortgage.json did not load. The old
  // wording was "офлайн сенза" / "offline sentinel" — internal vocabulary
  // ("sentinel" is what the code calls the constant) rendered straight at a
  // user, and "сенза" is not a Bulgarian word at all. What a reader needs to
  // know is that this number is a stand-in and why, so the copy says that.
  rateDefaultOffline: {
    bg: "резервна стойност · данните не се заредиха · източник: <b>{src}</b> · {pct}%",
    en: "fallback value · live data didn't load · source: <b>{src}</b> · {pct}%",
  },

  // Sliders / basket
  basketHead: { bg: "Кое е най-близо до теб?", en: "Which is closest to you?" },
  // Over the thirteen rows, and on a phone the button that opens them. «Или»,
  // because a chip above has already answered for whoever stops there.
  basketFit: { bg: "Или сметни с твоите разходи", en: "Or work it out with your own spending" },
  basketFitClose: { bg: "Скрий разходите", en: "Hide the spending" },
  // The line has to say whose the rows are before it says how to read them.
  // Thirteen rows carrying a name, a rate, a share and a €/month have the same
  // anatomy as the ranked contributions in the results card — name, code, rate,
  // value, bar — and a reader who has met that row as an OUTPUT reads these as
  // one too. A legend that opens by explaining the columns confirms it: it is
  // the app teaching them to read a table one line before they decide it is one.
  //
  // The rate is the one column it still names, and only because the row does
  // not: the share is the slider the reader is holding and the € carries its
  // sign, while «+41%» beside a division reads as the annual rate whatever the
  // anchor is set to, and the anchor select is up in the results card heading.
  basketLegend: {
    bg: "Премести каквото при теб е различно. До името пише колко е поскъпнало.",
    en: "Move whatever is different for you. By each name is how much it rose.",
  },
  // Shown when home is on. Tells the user why the € column drops after
  // they pick a home: the € per group is carved out of (salary - mortgage)
  // **Both sides carry the currency**, «{mort} €/мес» and "€{mort}/mo". On a
  // page where every other figure carries its unit, a bare number is the one
  // thing a reader has to guess at, and the two languages may not disagree
  // about whether it is there.
  //
  // The `<b>` is in the string rather than spliced round the value at the call
  // site, so the three carve-out lines can share one set of already-formatted
  // arguments and each still bolds the figure ITS sentence is about.
  //
  // **The payment belongs to the home being looked at, not to the reader.** The
  // toggle above reads «гледам жилище за покупка» and asks a reader who already
  // owns to leave it off, so «Плащаш вноска» states a debt they do not have.
  basketCarved: {
    bg: "Сумите долу са от парите след вноската от <b>{mort} €</b> на месец.",
    en: "The sums below are from the money left after the <b>{mort} €</b> monthly payment.",
  },
  // The rent case mirrors basketCarved, so the €/group tracks the leftover
  // after rent exactly as it does after a mortgage payment.
  rentCarved: {
    bg: "Сумите долу са от парите след наема от <b>{rent} €</b> на месец.",
    en: "The sums below are from the money left after <b>{rent} €</b> a month in rent.",
  },
  // **Both at once, and the pair above may not simply stack.** Somebody renting
  // now while pricing a home is who the home block is for, so this is a state
  // the app invites rather than an edge case. Rendered as two sentences, each
  // says the € column is what is left after ITS OWN payment and neither
  // mentions the other, so a reader cannot tell which of three bases the
  // figures are drawn from — after the rent, after the mortgage, or after both.
  // Only the third is true.
  //
  // So the combined figure is named, once, and it is the one bolded: the rent
  // and the payment are on the two controls the reader just used, and the total
  // is the number nothing else on the page has told them yet. It has to be
  // `view/spend.js#housingCarveOut`'s `housingCost` — the same sum the € column is
  // actually carved out of, and the same one the leftover row states one
  // control further down. A sentence adding two figures the reader can also see
  // is a sentence that can disagree with the arithmetic beside it.
  housingCarved: {
    bg: "Наемът ({rent} €) и вноската ({mort} €) правят <b>{total} €</b> на месец. Сумите долу са от парите, които остават след тях.",
    en: "Rent ({rent} €) and the payment ({mort} €) come to <b>{total} €</b> a month. The sums below are from what is left after them.",
  },
  // **The chips name a basket, never a person.** In the first person - «карам
  // кола всеки ден», «пенсионер съм» - five mutually-cancelling buttons are a
  // persona picker, and a persona picker asks which one of these five people
  // you are. A reader who answers that question has answered the wrong one: he
  // concluded the calculator could not represent a man who drives to work AND
  // feeds a family, because the row he was reading only lets one be true. The
  // thirteen sliders are where a mixed life is described, so nothing here may
  // sound like a claim about the reader.
  presetOfficial: { bg: "средната кошница за България", en: "the average Bulgarian basket" },
  presetDriver: { bg: "с кола всеки ден", en: "a car every day" },
  presetFamily: { bg: "със семейство", en: "with a family" },
  presetNoCar: { bg: "без кола", en: "no car" },
  presetPensioner: { bg: "на пенсия", en: "on a pension" },
  // Names the row for a screen reader, which otherwise meets five unexplained
  // buttons after the thirteen sliders.
  presetsAria: { bg: "готови кошници", en: "ready-made baskets" },
  // Labels the row AND carries its provenance, because the four are invented
  // and the number they produce is read in the same voice as a Eurostat figure
  // (P3, P7). It states what the baskets are; what to do with the sliders is
  // the interface's job, not a sentence's - two sentences already tried and
  // lost to a chip row that looked like the answer.
  presetsHint: {
    bg: "Първите четири сме измислили за пример, последната е на Евростат.",
    en: "We made up the first four as examples; the last is Eurostat's.",
  },
  // Shown in the RESULTS card while a hand-made preset is active. The hint
  // above sits by the chips, but the number it produces ends up 400 px away in
  // the page's headline, in the same voice as the Eurostat figures. A derived
  // figure inherits the obligation to say where it came from (docs/principles.md P3), so
  // the caveat travels with it.
  presetActive: {
    bg: "Сметнато е с готовата кошница „{p}“, която измислихме за пример.",
    en: "Worked out with the ready-made basket “{p}”, which we made up as an example.",
  },
  // The same caveat for the basket EVERY reader starts on, and it was the one
  // basket without one. `presetActive` covers the four we invented; the
  // official weights are real published data, so nothing here may call them an
  // illustration (`verify_copy.mjs` holds that from the other side by refusing
  // "official" a place in PRESET_LABEL_KEY). What is wrong with them is not
  // their provenance but whose they are.
  //
  // Measured, before this existed: a reader who typed a salary and nothing
  // else met «5,4% твоята инфлация», a bar labelled «твоята кошница» at 5,4%
  // and a second labelled «средностатистическата кошница» at 5,4%, both fills
  // 191px wide, under «Кошницата ти е близо до средностатистическата.» Every
  // figure was Eurostat's own and the sentence over them reported a
  // coincidence as a finding — the card comparing the official basket with
  // itself and calling the result a verdict.
  //
  // It says whose the number is and what would make it theirs, and stops
  // there. The basket is not wrong: it is the country's answer to a question
  // the reader has not answered yet, which is the only defensible thing to
  // stand on before they do (docs/principles.md P7).
  officialBasketActive: {
    bg: "Сметнато е с това, за което хората в България харчат средно (Евростат), не с твоите разходи.",
    en: "On average spending in Bulgaria (Eurostat), not yours.",
  },
  // The route to the sliders, and it is the whole reason the sentence above is
  // actionable. Measured at 360px: the headline sits at y=1,007 and the basket
  // heading at y=4,675 — 3,668px, 4.7 screens, past the entire receipt, the
  // област picker, rent, savings and the mortgage block. A caveat naming a
  // control that far away is a caveat with no second half.
  officialBasketCta: { bg: "Нагласи я по себе си", en: "Make it yours" },

  // Input mode: percentage shares vs actual euros per month
  modePct: { bg: "дял в %", en: "share in %" },
  modeEur: { bg: "€ на месец", en: "€ per month" },
  // ---- How much of the pay is spent at all --------------------------------
  // Share mode carries no size, only a division, so the app has to assume how
  // big the pot is - and it assumed the whole pay packet, silently, of every
  // reader who never found the € mode. This control is that assumption written
  // out as a claim the reader can disagree with, which is why the sentence is
  // in the first person and states a figure rather than asking for one.
  //
  // Two variants, on `housingCost > 0`, for the reason `leftLead*` below has
  // them: the base is `spendable`, which is the household's net pay MINUS any
  // rent or mortgage the reader entered. Naming the net pay alone is exact for
  // the reader who entered no housing and overstates the base by the whole
  // housing payment for the one who did — «100% от чистия си доход» over a
  // €1,500 net with €450 of rent claims €1,500 where the arithmetic uses
  // €1,050. Naming neither leaves «това, което ми остава»: true in both cases
  // and concrete in neither, which is the wording this replaced. So the
  // sentence states the net pay and adds the carve-out only where there is one
  // to add, and `verify_copy.mjs` pins both halves of that rule.
  spendShareLeadNoHousing: {
    bg: "Харча <b>{p}%</b> от парите, които взимам",
    en: "I spend <b>{p}%</b> of what I take home",
  },
  spendShareLeadWithHousing: {
    bg: "Харча <b>{p}%</b> от парите, които остават след <b>{h} €</b> за жилище",
    en: "I spend <b>{p}%</b> of what is left after <b>{h} €</b> for housing",
  },
  spendShareAria: {
    bg: "дял от парите, които наистина харчиш",
    en: "share of your money you actually spend",
  },

  // ---- What a slider says out loud ----------------------------------------
  // A range input hands a screen reader its raw `value` and nothing else, and
  // every rail in the basket carries a number whose unit is written somewhere
  // else on the row: a division at 22 per cent and a group at 22 euros are
  // announced identically, so the unit the %/€ toggle exists to switch is the
  // one thing that is never spoken. These are the `aria-valuetext` of each, and
  // each says the same figure the row prints beside the rail.
  //
  // **Every number in them arrives through `format.js#integer`**, the formatter
  // the visible row uses. A slider announcing "22.0" over a row printing «22»
  // is one figure with two spellings, and the one a reader can check is the one
  // they cannot see.
  //
  // «около», never «≈»: a screen reader reads the symbol out as "almost equal
  // to" or skips it altogether, and neither is a word the sentence needs.
  //
  // The two spend-share variants split on housing for the reason
  // `spendShareLead*` above does — `spendable` is the net pay MINUS any rent or
  // mortgage, so naming the pay alone claims a base €450 larger than the one
  // the arithmetic used, and an announcement is the whole of what that reader
  // gets.
  spendShareValueNoHousing: { bg: "{p}% от парите на ръка", en: "{p}% of take-home pay" },
  spendShareValueWithHousing: {
    bg: "{p}% от парите на ръка след {h} € за жилище",
    en: "{p}% of take-home pay after {h} € for housing",
  },
  divisionValue: {
    bg: "{p}% от кошницата, около €{e} на месец",
    en: "{p}% of the basket, about €{e} a month",
  },
  divisionValueNoEuro: {
    bg: "{p}% от кошницата",
    en: "{p}% of the basket",
  },
  // The group rail is the one whose bare number misleads most: its maximum is
  // its own division's weight, so 22 there is 22 of something the reader has to
  // have seen to know the size of. Naming the division is what turns it back
  // into a share.
  groupValue: {
    bg: "{p}% от {d}, около €{e} на месец",
    en: "{p}% of {d}, about €{e} a month",
  },
  groupValueNoEuro: {
    bg: "{p}% от {d}",
    en: "{p}% of {d}",
  },
  // Shown in € mode: how much of their take-home they have placed so far.
  // **A statement of what they have done, in both languages, never an
  // imperative.** «разпредели …» reads as an instruction to keep going until
  // the basket has swallowed the whole salary, which is the one thing the €
  // mode exists not to require.
  modeEurTally: {
    bg: "разпределени са <b>€{a}</b> от <b>€{s}</b> на месец",
    en: "you've placed <b>€{a}</b> of <b>€{s}</b> a month",
  },
  modeEurLeft: {
    bg: "<b>€{r}</b> остават извън кошницата",
    en: "<b>€{r}</b> stays outside the basket",
  },
  modeEurOver: {
    bg: "с <b>{r} €</b> повече, отколкото взимаш",
    en: "<b>{r} €</b> more than you take home",
  },

  // ---- What is NOT in the basket -----------------------------------------
  // The row that keeps the calculator from insisting the whole pay packet be
  // spent. It states the size of what is left unplaced, the year it adds up
  // to, and what prices do to money held as cash — three measurements. It does
  // not tell anyone to save or to invest: "you should put this in an index
  // fund" is advice, which docs/principles.md P6 closes. The strongest honest
  // form is a comparison plus a number, which is what `leftCash`'s second
  // sentence is.
  leftK: { bg: "Пари, които не харчиш", en: "Money you do not spend" },
  // The LeftoverRow picks one of two variants of the lead sentence depending
  // on whether housing is in the base: when `housingCost > 0`, the
  // denominator (`spendable`) is take-home minus what the reader said goes
  // to housing, and naming the amount makes the math legible. When it's
  // zero, "what's left of your take-home" is the honest description — the
  // older "after housing" phrasing read as a lie to anyone who never
  // entered any housing (verify_copy pins both rules).
  leftLeadNoHousing: {
    bg: "<b>{m} €</b> на месец остават извън групите. Няма нужда да разпределиш всичко: числото ти се смята само върху това, което харчиш.",
    en: "<b>{m} €</b> a month stays outside the groups. You need not place all of it: your figure is worked out only on what you spend.",
  },
  leftLeadWithHousing: {
    bg: "След <b>{h} €</b> за жилище <b>{m} €</b> на месец остават извън групите. Няма нужда да разпределиш всичко: числото ти се смята само върху това, което харчиш.",
    en: "After <b>{h} €</b> for housing, <b>{m} €</b> a month stays outside the groups. You need not place all of it: your figure is worked out only on what you spend.",
  },
  leftYear: {
    bg: "Ако това се повтаря всеки месец, за година са <b>€{y}</b>.",
    en: "If that repeats every month, it comes to <b>€{y}</b> over a year.",
  },
  leftCash: {
    bg: "Оставени в брой, при инфлация {i}% парите от всеки месец губят стойност от деня, в който ги отделиш, затова в края на годината с тях ще купиш с <b>€{e}</b> по-малко, отколкото когато ги спести. Ако ги вложиш някъде и ти носят по-малко от {i}% на година, пак изостават от цените, само по-бавно.",
    en: "Kept as cash at {i}% inflation, each month's money loses value from the day it is put aside, so at the end of the year it buys <b>€{e}</b> less than it did when it was saved. Put somewhere that pays less than {i}% a year, it still trails prices, just more slowly.",
  },
  // The same sentence for a year in which prices fell, and one in which they
  // stood still: «губят стойност» is a direction the rate can reverse, so
  // LeftoverRow picks among the three by `divisionRateState`. {i} and {e} are
  // magnitudes here; the words carry the sign.
  leftCashDown: {
    bg: "Оставени в брой, при спад на цените с {i}% парите от всеки месец купуват повече от деня, в който ги отделиш, затова в края на годината с тях ще купиш с <b>€{e}</b> повече, отколкото когато ги спести.",
    en: "Kept as cash while prices fall {i}%, each month's money buys more from the day it is put aside, so at the end of the year it buys <b>€{e}</b> more than it did when it was saved.",
  },
  leftCashFlat: {
    bg: "Оставени в брой, при цени, които почти не се движат, парите запазват стойността си: в края на годината с тях ще купиш колкото и когато ги спести.",
    en: "Kept as cash while prices barely move, the money holds its value: at the end of the year it buys what it did when it was saved.",
  },
  leftAssume: {
    bg: "допускане: цените се движат следващата година както през последната, а парите се отделят в края на всеки месец. Това е сметка, не прогноза. Евростат не прогнозира.",
    en: "assumption: prices move over the next year as they did over the last, and the money is put aside at the end of each month. This is arithmetic, not a forecast. Eurostat does not publish one.",
  },
  // Same two-variant pattern as `leftLead*`: the over-budget branch fires
  // regardless of whether the home block is on, and the wording must hold in
  // both cases.
  leftOverNoHousing: {
    bg: "По групите има с <b>{m} €</b> повече, отколкото остават от заплатата. Провери дали някой ред не е по-голям от това, което наистина даваш.",
    en: "The groups add up to <b>{m} €</b> more than your pay leaves. Check whether one of the rows is bigger than what you really spend.",
  },
  leftOverWithHousing: {
    bg: "По групите има с <b>{m} €</b> повече, отколкото остават след <b>{h} €</b> за жилище. Провери дали някой ред не е по-голям от това, което наистина даваш.",
    en: "The groups add up to <b>{m} €</b> more than is left after <b>{h} €</b> for housing. Check whether one of the rows is bigger than what you really spend.",
  },

  detailOpen: { bg: "разгъни", en: "expand" },
  detailClose: { bg: "сгъни", en: "collapse" },
  // The «+» is named by the group it opens. Open or shut is `aria-expanded`'s
  // to say, so the name stays put while the glyph flips.
  detailGroupsK: { bg: "Подгрупите на {d}", en: "Sub-groups of {d}" },
  // A group's link to the Eurostat extract its rate comes from draws no word,
  // so it is named by the group; the code it was named by is in the address.
  detailEstatK: { bg: "„{d}“ в данните на Евростат", en: "“{d}” in Eurostat's data" },
  detailEdited: { bg: "по твоето разпределение", en: "your own split" },
  detailReset: { bg: "върни официалното", en: "reset to official" },

  // Ranked contribution view. No «твоето» here: the column is drawn on the
  // country's basket too, under a note saying the figure is not the reader's,
  // and the headline earns the possessive only once a basket is described.
  rankHead: { bg: "Откъде идва", en: "Where it comes from" },
  rankLead: {
    bg: "Всяка група носи парче от всичките {pi}%. Събери парчетата и излизат точно {pi}%.",
    en: "Each group brings a piece of the whole {pi}%. Add the pieces up and they make exactly {pi}%.",
  },
  rankPp: { bg: "от {pi}%", en: "of {pi}%" },
  rankUnit: { bg: "€ на месец", en: "€ a month" },
  // Once a rent or a payment is typed the rows are carved out of what is left,
  // and without the words they no longer add up to the headline over them.
  rankUnitHousing: {
    bg: "€ на месец, без наема или вноската",
    en: "€ a month, without the rent or loan payment",
  },
  rankUnder: { bg: "под 1 €", en: "under €1" },
  // The row's working, on one line of a phone: thirteen of them wrapping one
  // word each is a page. {s} is a month's money, which the column's heading
  // says, and {r} arrives without its sign, so the string picked by
  // `view/basket.js#divisionRateState` is what carries the direction.
  rankRow: {
    bg: "даваш ≈ <b>{s} €</b>, цените <b>+{r}%</b>",
    en: "you spend ≈ <b>€{s}</b>, prices <b>+{r}%</b>",
  },
  rankRowDown: {
    bg: "даваш ≈ <b>{s} €</b>, цените <b>−{r}%</b>",
    en: "you spend ≈ <b>€{s}</b>, prices <b>−{r}%</b>",
  },
  rankRowFlat: {
    bg: "даваш ≈ <b>{s} €</b>, цените не са мръднали",
    en: "you spend ≈ <b>€{s}</b>, prices have not moved",
  },
  rankRowNoPay: {
    bg: "цените там са с <b>{r}%</b> нагоре, а в кошницата ти е <b>{w}%</b>",
    en: "prices there are up <b>{r}%</b>, and it is <b>{w}%</b> of your basket",
  },
  rankRowNoPayDown: {
    bg: "цените там са с <b>{r}%</b> надолу, а в кошницата ти е <b>{w}%</b>",
    en: "prices there are down <b>{r}%</b>, and it is <b>{w}%</b> of your basket",
  },
  rankRowNoPayFlat: {
    bg: "цените там не са мръднали, а в кошницата ти е <b>{w}%</b>",
    en: "prices there have not moved, and it is <b>{w}%</b> of your basket",
  },
  // The tail of the list. Only the eight biggest rows are drawn, but
  // `rankLead` promises the rows add up to exactly the user's number — so the
  // remainder has to be on screen or the promise is false for anyone who
  // checks it with a calculator. {n} groups, {pp} their combined points.
  // The accessible name for a ranked row's own name, which is a control: a
  // screen reader otherwise meets «Транспорт и гориво, бутон» beside a link to
  // Eurostat and has no way to tell the two destinations apart.
  rankToRow: { bg: "Към „{c}“ в кошницата", en: "Go to “{c}” in the basket" },
  rankRest: {
    bg: "останалите {n} групи заедно: {pp} от {pi}%",
    en: "the other {n} groups together: {pp} of {pi}%",
  },
  // One group left over is its own string: «останалите 1 групи заедно» has
  // the article, the noun and the adverb all in the wrong number.
  rankRestOne: { bg: "последната група: {pp} от {pi}%", en: "the last group: {pp} of {pi}%" },
  // The control that unfolds the rest of the table where it was capped for
  // width. It names the full count rather than saying «повече», so the reader
  // knows the size of what they are opening before they open it — thirteen
  // rows is a different decision from three.
  rankShowAll: { bg: "всички {n} групи", en: "all {n} groups" },
  rankShowFewer: { bg: "само най-големите", en: "only the largest" },
  // The button beside it. It focuses `#inSalary` rather than merely scrolling,
  // which on a phone raises the keyboard — so the one tap leaves the reader
  // able to type instead of hunting for a field a screen and a half back up.
  startingSalaryCta: { bg: "Напиши своята", en: "Type your own" },
  costNoPay: {
    bg: "Сумата излиза тук, щом напишеш заплатата си с цифри.",
    en: "The sum shows here once your pay is typed in digits.",
  },
  yourBasket: { bg: "твоята кошница", en: "your basket" },
  // The strip that follows a phone reader through the basket. It names the
  // window because «62,4%» since 2015 beside a slider reads as a year's
  // inflation, and the nouns are the comparison bars' own.
  readoutY1: { bg: "за последните 12 месеца", en: "over the past 12 months" },
  readoutSince: { bg: "от края на {y} г. насам", en: "since the end of {y}" },
  readoutEuro: { bg: "от еврото насам", en: "since the euro" },
  readoutAverage: { bg: "средната кошница", en: "the average basket" },
  // The strip on one line, at a text size the three rows above are over a
  // fifth of the window at. The window's name is the window select's own.
  readoutLineSince: { bg: "от {y} г.", en: "since {y}" },
  readoutUp: { bg: "повече на месец", en: "more a month" },
  readoutDown: { bg: "по-малко на месец", en: "less a month" },
  readoutLineMine: { bg: "твоята", en: "yours" },
  readoutLineAverage: { bg: "средната", en: "average" },
  // `averageBasketToday`, short enough for a cell of the strip and its line.
  readoutAverageToday: { bg: "днешната средна", en: "today's average" },
  // **The route from the two rates to where they are reconciled, and it states
  // no figure of its own.** The banner's official rate and the average-basket
  // bar are visible together on a 1100×1000 screen, they differ for two
  // compounding reasons — July against June, and Σ(w·r) against the
  // chain-linked all-items — and the explainer answers it well about 3,000px
  // down, inside a closed disclosure. A reader who has already concluded one
  // of the two is wrong does not open that.
  //
  // A question rather than a claim, because the alternative is restating the
  // reconciliation beside the bars, and that puts a third rate on the card —
  // `docs/principles.md` closes a second headline number, and the verdict
  // under the bars is deliberately figure-free for the same reason.
  //
  // **No size in it.** «малко различно» is true of a tenth or two and false
  // during Eurostat's flash, when the two are a month apart and the gap is
  // several times that — which is exactly when a reader stops to ask.
  explainGapRoute: {
    bg: "защо официалното число горе е друго",
    en: "why the official figure up top is different",
  },
  rateCap: { bg: "Поскъпване в проценти", en: "The rise in per cent" },
  verdictDearer: {
    bg: "Твоята кошница поскъпна повече от средната.",
    en: "Your basket rose more than the average one.",
  },
  verdictCheaper: {
    bg: "Твоята кошница поскъпна по-малко от средната.",
    en: "Your basket rose less than the average one.",
  },
  verdictSame: {
    bg: "Твоята кошница поскъпна почти колкото средната.",
    en: "Your basket rose about as much as the average one.",
  },
  // The basket-weighted number at official weights. Called «официалната
  // кошница», readers take it for the all-items headline, so it is «средната
  // кошница за България» on every surface (the share block says why the noun
  // stays). The verdict compares the reader's basket to it.
  averageBasket: { bg: "средната кошница за България", en: "the average Bulgarian basket" },
  // The same sum over a window that crosses a January re-weighting: it carries
  // this year's weights back over every year since, and Eurostat's index does
  // not, so the noun says whose weights they are (view/results.js#averageBasketSince).
  averageBasketToday: {
    bg: "днешната средна кошница за България",
    en: "today's average Bulgarian basket",
  },
  // Eurostat's own figure for the bars' window, where the strip's 12-month rate
  // is another window and nothing else on screen is theirs. Two reasons, because
  // from the December today's weights are linked to the two are one calculation.
  allItemsSinceApart: {
    bg: "Евростат дава <b>{p}%</b> за същия период. Разликата е, защото те обновяват средната кошница всяка година, а ние мерим с днешната.",
    en: "Eurostat gives <b>{p}%</b> for the same period. The difference is that they refresh the average basket every year and we measure with today's.",
  },
  allItemsSinceSame: {
    bg: "Евростат дава същото за този период: <b>{p}%</b>.",
    en: "Eurostat gives the same for this period: <b>{p}%</b>.",
  },
  allItemsCheck: { bg: "провери", en: "check" },

  // ---------------------------------------------------------------------
  // The labels on the "one tap further in" controls inside the receipt rows.
  // Each names what is behind it rather than the act of opening it: a reader
  // decides whether to tap on the strength of what they would get.
  discloseByEarner: { bg: "заплата по заплата", en: "wage by wage" },
  discloseWedgeWhy: {
    bg: "защо от високите заплати се взима по-малка част",
    en: "why a smaller part is taken from high pay",
  },
  discloseRankWhy: { bg: "как е сметнато", en: "how it is worked out" },
  discloseRankWhyHide: { bg: "скрий сметката", en: "hide the sums" },
  discloseLeftYear: { bg: "за година, и в брой", en: "over a year, and as cash" },
  discloseAfford: {
    bg: "какво жилище се побира под границата",
    en: "what home fits under the line",
  },
  disclosePctHow: {
    bg: "как е сметнато и кой е броен",
    en: "how it is worked out, and who is counted",
  },

  // Rows
  pocket: { bg: "заплатата спрямо цените", en: "pay against prices" },
  pocketNeed: {
    bg: "За да купуваш колкото преди, увеличението трябва да е поне <b>{r}%</b>.",
    en: "To buy as much as before, the raise has to be at least <b>{r}%</b>.",
  },
  pocketPrices: { bg: "цените ти", en: "your prices" },
  // The verdict, one line per state the row can actually be in. The old set
  // had three and the middle one said «увеличението ТОЧНО покрива твоите
  // цени» for anything inside ±1 pp — so a screen reading «−0,3%» claimed to
  // be exact, next to a minus sign the reader can see. The ±1 dead zone is
  // right (without it the verdict flips on rounding noise); the word «точно»
  // inside it was not. It now belongs to the one case that earns it, and the
  // near-zero band says which side of the line it is on.
  pocketOk: { bg: "Изпреварваш собствените си цени.", en: "You are outrunning your own prices." },
  pocketBad: {
    bg: "Цените ти растат по-бързо от заплатата.",
    en: "Your prices are rising faster than your pay.",
  },
  pocketZero: {
    bg: "Точно на нула: увеличението ти покрива цените в кошницата ти.",
    en: "Exactly level: your raise covers your prices.",
  },
  pocketNearUp: {
    bg: "Почти на нула. Увеличението ти съвсем малко изпреварва цените в кошницата ти.",
    en: "Practically level. Your raise is a touch ahead of your prices.",
  },
  pocketNearDn: {
    bg: "Почти на нула. Увеличението ти съвсем малко изостава от цените в кошницата ти.",
    en: "Practically level. Your raise falls a touch short of your prices.",
  },
  // NO raise is the most common state of all — and «увеличението е изядено»
  // was being told to people who never got one. The money clause after it
  // carries the consequence, so this sentence only has to state the fact.
  pocketNone: { bg: "Нямаш увеличение.", en: "You had no raise." },
  // A pay CUT is typeable (the field takes any number, and people do move to
  // a worse-paid job). «Увеличението е изядено» is the wrong sentence for it
  // too: there was no raise to eat.
  pocketCut: {
    bg: "Заплатата ти е намаляла, не се е вдигнала.",
    en: "Your pay went down, not up.",
  },
  // The percentage in money, appended to the verdict — this was the only row
  // on the card that never landed in euro, and «−0,3%» is an abstraction
  // where «≈ €6 на месец» is a fact about the reader's month. Dropped when it
  // rounds to zero rather than printed as «≈ €0». Sign and amount come from
  // mirror.js#pocketPerMonth.
  pocketMoneyUp: {
    bg: "Заплатата ти купува с ≈ <b>€{m}</b> повече всеки месец.",
    en: "Your pay buys about <b>€{m}</b> more every month.",
  },
  pocketMoneyDn: {
    bg: "Заплатата ти купува с ≈ <b>€{m}</b> по-малко всеки месец.",
    en: "Your pay buys about <b>€{m}</b> less every month.",
  },
  pctK: { bg: "работещи в страната", en: "earners in the country" },
  // Names no direction: where the pay box is from here depends on the layout,
  // and the sentence is itself the way to it (`JumpTo.svelte`).
  pctNoSalary: {
    bg: "Напиши своята заплата, за да видиш къде си.",
    en: "Type your own pay to see where you stand.",
  },
  // The same row when `salary_dist.json` never arrived. It names the dataset
  // the way the data panel's row does, so the reader can match the two, and it
  // closes the way `dataGoneHint` does: a gap, said to be a gap.
  pctNoLadder: {
    bg: "Разпределението на заплатите не се зареди, затова тук няма с какво да се сравни заплатата ти. Нищо не е заместено с приблизителна стойност.",
    en: "The pay distribution did not load, so there is nothing here to compare your pay with. Nothing has been replaced with an estimate.",
  },
  // Said from the BOTTOM, «пред 34 от 100» and never «топ 66%», which for a pay
  // under the middle reads as an achievement. The people compared with are the
  // country's earners by net pay (`mirror.js#percentile`), and `pctMedian` is
  // the middle by its definition: half take home less.
  // With several incomes the sentence stops being second person, because the
  // ladder ranks PEOPLE. «Изпреварвате 61%» addressed to a household is a claim
  // about a person who does not exist: the rungs are individual full-time
  // earnings, and a household total read off them is the unit mismatch that
  // once put every Sofia salary in the 99th percentile. So each income gets its
  // own line and the median is stated once underneath.
  pctEarnerLine: {
    bg: "заплата {n}, {s} € на ръка: пред <b>{r}</b> от 100",
    en: "wage {n}, {s} € in hand: ahead of <b>{r}</b> in 100",
  },
  // A pay on the ladder's lowest rung has no position, only a bound: the
  // minimum-wage floor makes several cuts one rung, and a pay on it ties with
  // everyone there (`mirror.js#ladderPosition`). «изпреварваш 10%» claims a lead
  // over people paid the same, so these say «сред най-ниско платените».
  pctEarnerLineBottom: {
    bg: "заплата {n}, {s} € на ръка: сред най-ниско платените <b>{r}</b> от 100",
    en: "wage {n}, {s} € in hand: among the lowest paid <b>{r}</b> in 100",
  },
  pctCornerBottom: {
    bg: "сред най-ниско платените {r} от 100",
    en: "among the lowest paid {r} in 100",
  },
  pctCorner: { bg: "пред {r} от 100", en: "ahead of {r} in 100" },
  pctCornerFromBottom: {
    bg: "от най-ниско платените {low} до пред {high} от 100",
    en: "from the lowest paid {low} to ahead of {high} in 100",
  },
  pctMedian: {
    bg: "Половината взимат под <b>{m} €</b> на ръка.",
    en: "Half take home less than <b>{m} €</b>.",
  },
  pctBarLow: { bg: "взимат по-малко от теб", en: "paid less than you" },
  pctBarHigh: { bg: "взимат повече", en: "paid more" },
  pctHouseholdNote: {
    bg: "Всяка заплата се сравнява поотделно, защото мярката е за хора, а не за домакинства.",
    en: "Each wage is compared on its own, because the measure is of people, not households.",
  },
  // **The rank is the country's, and this is the only sentence on screen that
  // says so.** The picker two cards up moves other figures by област; in
  // Благоевград, whose average is half София's, reading this one as local is
  // out by tens of percentile points. It may not be MADE local either, because
  // nobody publishes a pay distribution below the national level for Bulgaria
  // at any vintage — P11, named rather than hidden
  // (`docs/data-sources.md` §"Salary distribution").
  //
  // **Never «нагласяваме» near a figure**: in everyday Bulgarian that is what a
  // rigged match is, handed to a suspicious reader on the card whose job is
  // admitting how the number is built. «преизчисляваме» is the same operation
  // and carries no such reading; it binds the explainer band, `legal.js` and
  // both READMEs.
  pctCaveat: {
    bg: "Приблизително, и за цялата страна, не само за твоята област.",
    en: "Approximate, and for the whole country rather than your oblast alone.",
  },
  // The method, folded, and the split is `docs/writing-style.md`'s: a CAVEAT
  // changes how the figure should be read and stays beside it, METHOD is how it
  // was made. **Nothing that changes the reading may move in here** — that the
  // rank is approximate, and that it is the country's rather than the reader's
  // област. **The year is a slot** (SES runs every four years and
  // `salary_dist.json` carries the round), and **whose the level is, and from
  // which quarter, is `pctSrc`'s to say** one line down, on the link that
  // evidences it.
  pctMethod: {
    bg: "Подредбата идва от изследване на Евростат за заплатите от {shapeYear} г. (само хора на пълен работен ден, само във фирми с поне 10 души, без държавната администрация). Нивото ѝ е днешната средна заплата за страната, а тя е за всички наети, включително в малките фирми, в администрацията и в земеделието. Значи подредбата и нивото са мерени върху различни хора, а как са разпределени заплатите в по-широката група никой не мери, така че колко мести това числото не може да се пресметне. Разпределение вътре в една област също не се публикува.",
    en: "The ranking comes from a {shapeYear} Eurostat earnings survey (full-time employees only, in firms of ten or more, public administration excluded). Its level is today's average wage for the country, which covers every employee, small firms, public administration and agriculture included. So the ranking and the level are measured over different people, and nobody measures how pay is spread across the wider group, which is why how far that moves the figure cannot be worked out. No distribution is published inside a single oblast either.",
  },
  // Per-card source citation — same "every figure carries a link" contract
  // as the Eurostat basket / imot.bg / NSI cards. Two sources: the SHAPE
  // (Eurostat SES) and the LEVEL (NSI Sofia wage). {shapeUrl}/{shapeYear} come
  // from salary_dist.json's own `shape` block; {anchorUrl}/{anchorPeriod} come
  // from the НСИ payload, because each publisher's provenance has to travel
  // in that publisher's own payload — copying НСИ's into salary_dist.json is
  // what would make one file a composite of two publishers.
  // Rendered with {@html} because it carries links.
  //
  // The level is НСИ's own published quarterly average, selected by
  // view/region.js#regionQuarter — so this line attributes it to them without
  // qualification, which is only true while nothing here averages anything.
  pctSrc: {
    bg: 'Източник: <a href="{shapeUrl}" target="_blank" rel="noopener">Евростат, {shapeYear} г.</a>, по нивото на заплатите на <a href="{anchorUrl}" target="_blank" rel="noopener">НСИ за {anchorPeriod}</a>',
    en: 'Source: <a href="{shapeUrl}" target="_blank" rel="noopener">Eurostat, {shapeYear}</a>, at the pay level <a href="{anchorUrl}" target="_blank" rel="noopener">NSI publish for {anchorPeriod}</a>.',
  },
  wedgeEarnerLine: {
    bg: "заплата {n}: ≈ <b>{gross} €</b> бруто, удържат се <b>{eff}%</b>{cap}",
    en: "wage {n}: ≈ <b>{gross} €</b> gross, <b>{eff}%</b> deducted{cap}",
  },
  wedgeEarnerOverCap: { bg: " (над границата)", en: " (over the line)" },
  wedgeOf: { bg: "от {g} € бруто не стигат до теб", en: "of {g} € gross never reach you" },
  wedgeOfHousehold: {
    bg: "от {g} € бруто общо не стигат до вас",
    en: "of {g} € gross in all never reach you",
  },
  wedgeExample: {
    bg: "Пример със средната заплата в България (НСИ, {p}).",
    en: "An example on Bulgaria’s average wage (NSI, {p}).",
  },
  wedgePartNet: { bg: "на ръка", en: "in hand" },
  wedgePartInsurance: { bg: "осигуровки", en: "social insurance" },
  wedgePartTax: { bg: "данък", en: "tax" },
  wedgeNext: {
    bg: "Ако ти вдигнат заплатата със 100 € бруто, на ръка идват <b>{k} €</b>.",
    en: "Out of a raise of 100 € gross, <b>{k} €</b> would reach your hand.",
  },
  // The one line that says why this is worth looking at. Asserts only the
  // directional finding (rate FALLS above the ceiling); earlier drafts
  // closed with claims the product could not source, all of which were
  // removed.
  // The last sentence is about the LINE, and it earns its length. The line
  // keeps falling to the right of the ceiling, which a reader has no reason to
  // expect from something described as a share of the whole salary — nothing
  // above the ceiling changes. It falls because the contributions are frozen
  // while the salary they are divided by is not, so the average dilutes. And
  // it never reaches the flat rate: it approaches 10% and stays above it at
  // every salary, which is why the chart must not be allowed to read as though
  // the line lands there.
  wedgeWhy: {
    bg: "Данъкът е плосък: <b>10%</b> за всички. Удръжките не са. Осигуровки се плащат само до определена заплата, а данък върху всичко. Затова при по-висока заплата делът, който се удържа от увеличението, <b>пада</b> от <b>{peak}%</b> на <b>10%</b>. Средното за цялата заплата също пада, но по-бавно, и никога до <b>10%</b>, защото осигуровките до <b>€{cap}</b> вече са платени.",
    en: "The tax is flat: <b>10%</b> for everyone. The deductions are not. Contributions are paid only up to a certain salary, while tax applies to all of it. So on a higher salary the share taken out of a raise <b>falls</b> from <b>{peak}%</b> to <b>10%</b>. The average over the whole salary falls too, but more slowly, and never to <b>10%</b>, because the contributions up to <b>€{cap}</b> have still been paid.",
  },
  // The chart key. The two curves are the effective and the marginal rate;
  // named here by what each one is a share OF, which is the only difference a
  // reader has to hold on to.
  //
  // «средно» / "on average" is load-bearing rather than a qualifier. A share
  // of the whole salary reads as a fixed property of the salary, and a fixed
  // property has no reason to fall across the chart; an average has every
  // reason to, once the thing being averaged stops growing.
  wedgeAxisEff: {
    bg: "удържа се средно от цялата заплата",
    en: "taken from the whole salary, on average",
  },
  wedgeAxisMar: { bg: "удържа се от увеличението", en: "taken from a raise" },
  wedgeAxisCap: { bg: "дотук се плащат осигуровки", en: "contributions stop here" },
  // The figures the chart prints, for the reader who cannot see it: inside a
  // `role="img"` its own labels are not read out.
  wedgeChartFigures: {
    bg: "До тази заплата се удържат {peak}% от всяко евро. Над нея от увеличение се удържат {mar}%, а при {max} от цялата заплата се удържат {end}%.",
    en: "Up to that pay {peak}% of every euro is taken. Above it {mar}% of a raise is taken; at {max} it is {end}% of the whole salary.",
  },

  // ---------------------------------------------------------------------
  // THE LABOUR COST — the same gap, over what the job costs
  //
  // **EVERY SENTENCE HERE NAMES ITS DENOMINATOR, AND THAT IS NOT STYLE.** The
  // row above states «{eff}% от заплатата» and this block states «{wedge}% от
  // общия разход за труд» — docs/math.md §"The labour tax wedge, and the
  // denominator that is the whole point" is what that rule protects.
  //
  // The framing rule from the wedge block above applies unchanged: this is
  // computable from published parameters and nobody has computed it, NEVER
  // "they hide it". The employer's contributions are on every НАП table and
  // the ТЗПБ rate is in the budget act, appendix and all.
  //
  // {cost} total labour cost · {net} what reaches the account · {wedge} the
  // share of the labour cost that does not · {zLow}/{zHigh} the ТЗПБ range for
  // the reader's sector · {sector} НСИ's own section name.
  // ---------------------------------------------------------------------
  discloseEmployerCost: {
    bg: "колко струваш на работодателя",
    en: "what you cost your employer",
  },
  // The figure the disclosure opens on. An employer wants the cost as a number
  // before a sentence, so it is rendered in the row's own value type rather
  // than left in the middle of a paragraph.
  employerCostHeadK: {
    bg: "плаща работодателят общо на месец",
    en: "the employer pays in all a month",
  },
  // The three bands. **None of these names a position**, because the chart puts
  // the employer's contributions on the baseline — «плаща отгоре» read as a
  // key to the band drawn lowest is a contradiction a reader has to resolve
  // before they can read anything else. What each band IS survives the stack
  // being reordered; where it sits does not.
  lcKeyNet: { bg: "нетна заплата", en: "net pay" },
  lcKeyEmployee: { bg: "удържа се от заплатата", en: "deducted from the pay" },
  lcKeyEmployer: { bg: "вноски на работодателя", en: "the employer's contributions" },
  // `wedgeChartFigures`'s reason.
  lcChartFigures: {
    bg: "До тази заплата {peak}% от разхода за труд не стигат до работника, а при {max} бруто са {end}%.",
    en: "Up to that pay {peak}% of the cost never reaches the worker, and at {max} gross it is {end}%.",
  },
  // Under the picture, not in it. A percentage on this chart is a share of the
  // labour cost; the same quantity as a share of the salary is the other
  // chart's number, ten points lower and equally true.
  lcDenominator: {
    bg: "Дяловете са от <b>общия разход за труд</b>: бруто плюс осигуровките на работодателя. Начертано при трудова злополука {z}%.",
    en: "Shares are of the <b>total cost of employment</b>: gross plus the employer's contributions. Drawn at a work-accident rate of {z}%.",
  },
  // **The cost leads, in every one of the three.** An employer opening this row
  // came for one number; the earlier wording opened on an eleven-euro ТЗПБ
  // spread in four-digit precision and reached their own figure in the third
  // clause. The range still ships — most sectors are one — but as the sentence
  // that explains the first, never as the first.
  employerCostOne: {
    bg: "До сметката ти стигат <b>€{net}</b>: <b>{wedge}%</b> от разхода за труд не стигат до нея.",
    en: "<b>€{net}</b> reaches your account: <b>{wedge}%</b> of the cost of employing you does not.",
  },
  // One earner whose sector spans several ТЗПБ rates. Ten of the nineteen НСИ
  // sections do, so this is the ordinary case rather than the edge one — the
  // range is stated in full and no midpoint is offered, because a midpoint is
  // a rate no statute sets.
  employerCostRange: {
    bg: "До сметката ти стигат <b>€{net}</b>: <b>{wedgeLow}–{wedgeHigh}%</b> от разхода за труд не стигат до нея. Точният дял зависи от вноската за трудова злополука: в „{sector}“ тя е между {zLow}% и {zHigh}%, което прави разхода до €{costHigh}.",
    en: "<b>€{net}</b> reaches your account: <b>{wedgeLow}–{wedgeHigh}%</b> of the cost of employing you does not. The exact share turns on the work-accident contribution: in “{sector}” it runs {zLow}% to {zHigh}%, putting the cost as high as €{costHigh}.",
  },
  // No sector chosen. The fallback is the whole statutory span rather than its
  // floor: 0,4% is a specific claim about this reader that happens to be the
  // cheapest one, and what is actually known is the span.
  employerCostNoSector: {
    bg: "До сметката ти стигат <b>€{net}</b>: <b>{wedgeLow}–{wedgeHigh}%</b> от разхода за труд не стигат до нея. Вноската за трудова злополука се определя по дейност и е между {zLow}% и {zHigh}%. Избери сектора си, за да се стесни сметката.",
    en: "<b>€{net}</b> reaches your account: <b>{wedgeLow}–{wedgeHigh}%</b> of the cost of employing you does not. The work-accident contribution is set per activity and runs {zLow}% to {zHigh}%. Choose your sector to narrow it.",
  },
  // Several incomes. The household's own rate is total cost over total cost,
  // and each contract is then stated on its own — the ceiling is per contract
  // on the employer's side exactly as on the employee's.
  employerCostHousehold: {
    bg: "До сметките ви стигат <b>€{net}</b>: <b>{wedge}%</b> от разхода за труд не стигат до тях. Осигуровките спират на <b>€{cap}</b> бруто поотделно за всяка заплата, не за сбора:",
    en: "<b>€{net}</b> reaches your accounts: <b>{wedge}%</b> of the cost of employing you does not. Contributions stop at <b>€{cap}</b> gross for each wage on its own, not for the sum:",
  },
  employerCostEarnerLine: {
    bg: "доход {n}: струва <b>€{cost}</b>, стигат <b>€{net}</b>, не стигат <b>{wedge}%</b> от разхода{cap}",
    en: "income {n}: costs <b>€{cost}</b>, <b>€{net}</b> arrives, <b>{wedge}%</b> of the cost does not{cap}",
  },
  // The assumptions, stated where the figures are — the two the payslip drawer
  // already states, because they bind the employer's block identically, plus
  // the one only this block has. **The per-sector range is the one figure here
  // the link does not reach**: ЗБДОО sets ТЗПБ by КИД-2025 activity and the
  // picker offers the section НСИ publish wages by, so «в „Преработваща
  // промишленост“ 0,5–1,1%» is our reading of the appendix rather than a row
  // in it. A reader who opens the appendix to check finds twenty-four activity
  // rows and no section, and P3 says whose grouping that is has to be said.
  employerCostAssumes: {
    bg: "Тези вноски са на работодателя и не се удържат от заплатата ти. Трета категория труд, за родени след 1959 г., както във фиша по-горе. Диапазонът по сектор е наш: законът определя вноската по дейности, а секторът е разделът, по който НСИ публикува заплатите.",
    en: "These contributions are the employer's and are not deducted from your pay. Third labour category, born after 1959, as in the payslip above. The per-sector range is ours: the law sets the contribution by activity, and the sector is the section NSI publishes wages by.",
  },

  standStillK: { bg: "за да не изоставаш", en: "to stand still" },
  // **The answer here is in euro on the CONTRACT, and no percentage in it may
  // be one the row above already printed.** A target reading «трябва да е
  // +5,6%, точно колкото се вдигнаха цените ти» is π written out a second
  // time, one line under «цените ти: +5,6%»: nothing a reader learns, and
  // nothing they can act on. A raise is asked for in bruto, and the gross that
  // delivers €56 in hand is not €56 — view/payroll.js#standStillPay inverts it
  // through each contract's own insurance ceiling, which is the one number on
  // this row nobody else computes for a Bulgarian.
  //
  // The last sentence carries WHY the two differ, because a reader shown €56
  // and €72 in one breath will otherwise take one of them for a mistake.
  //
  // It says nothing about prices rising, which is what lets one sentence cover
  // a falling basket too — several published groups have negative annual rates,
  // so π ≤ 0 with a smaller raise beside it is a state a reader reaches.
  standStillTxt: {
    bg: "За да си купуваш същото като преди, ти трябват още <b>€{n}</b> на ръка на месец. По договор това са <b>€{g}</b> бруто вместо <b>€{now}</b>, или с <b>€{d}</b> повече, защото и от увеличението се плащат осигуровки и данък.",
    en: "To buy what you bought before, you need another <b>€{n}</b> in hand each month. On the contract that is <b>€{g}</b> gross instead of <b>€{now}</b>, <b>€{d}</b> more, because contributions and tax come out of a raise too.",
  },
  // The household variant, and it says «договорите» because the gross is two
  // contracts inverted against their own ceilings and summed. Singular there
  // invites a reader to check one document against a figure no document
  // carries.
  standStillTxtHousehold: {
    bg: "За да си купувате същото като преди, ви трябват още <b>€{n}</b> на ръка на месец. По договорите това са <b>€{g}</b> бруто вместо <b>€{now}</b>, или с <b>€{d}</b> повече, защото и от увеличението се плащат осигуровки и данък.",
    en: "To buy what you bought before, the household needs another <b>€{n}</b> in hand each month. On the contracts that is <b>€{g}</b> gross instead of <b>€{now}</b>, <b>€{d}</b> more, because contributions and tax come out of a raise too.",
  },
  rentK: { bg: "от заплатата ти", en: "of your pay" },
  rentNoSalary: {
    bg: "Напиши заплатата си, за да видиш каква част от нея отива за наема.",
    en: "Type your pay to see how much of it the rent takes.",
  },
  rentLineIs: {
    bg: "Границата, с която сравняваме, е 30 на сто от заплатата. При {s} € на ръка това са <b>{c} €</b>.",
    en: "The line we compare against is 30 in every 100 of your pay. On {s} € take-home that is <b>{c} €</b>.",
  },
  // The markup is owned by the copy, not the template: a tag spliced into a
  // template literal renders as literal text.
  rentBurdenTxt: {
    bg: "{drama} Това е {dir} нашата граница от <b>30 на сто</b>.",
    en: "{drama} That is {dir} our line of <b>30 in every 100</b>.",
  },
  rentDirOver: { bg: "над", en: "above" },
  rentDirUnder: { bg: "под", en: "below" },
  // A share that prints as the line itself: `view/results.js#lineVerdict`.
  rentDirAt: { bg: "точно на", en: "right on" },
  // `{day}` arrives already carrying its ordinal ending from
  // `format.js#ordinalDay` — the suffix is not the same for every day in either
  // language, and a single one written into the string was wrong for eight days
  // of the thirty in Bulgarian.
  rentDramaOver: {
    bg: "До <b>{day} число</b> работиш само за наема.",
    en: "Until the <b>{day}</b> you work just for the rent.",
  },
  rentDramaAll: {
    bg: "Целият месец отива за наема, и пак не стига.",
    en: "The whole month goes to the rent, and it still is not enough.",
  },
  // Under the line the day is still the fact to state, and no more: whether
  // the rest of the month suffices is nothing any figure here knows (P6).
  rentDramaFine: {
    bg: "До <b>{day} число</b> работиш за наема, после за всичко останало.",
    en: "Until the <b>{day}</b> you work for the rent, then for everything else.",
  },
  homeK: { bg: "жилището", en: "a home" },
  cashK: { bg: "изядено от цените", en: "eaten by prices" },
  // {y} is the method's start (`view/results.js#SAVINGS_BASE_YEAR`),
  // not a date the reader gave, so the sentence makes it the premise. Read as a
  // statement about the reader's own money, a sum saved last month is told it
  // has already lost three tenths of its value.
  cashTxt: {
    bg: "<b>{c} €</b>, оставени настрана в края на {y} г., днес купуват колкото <b>{t} €</b> тогава.",
    en: "<b>{c} €</b> put aside at the end of {y} buys today what <b>{t} €</b> bought then.",
  },

  // "How does this work / what is Eurostat" explainer (plain-language,
  // page-level, distinct from the formula-heavy `drawer` in the results
  // card). Body copy is inlined in App.svelte as .l-bg/.l-en blocks —
  // same pattern the drawer uses for rich bilingual prose.
  explainK: {
    bg: "Как работи това и какво е Евростат?",
    en: "How does this work, and what is Eurostat?",
  },
  explainLead: {
    bg: "Не измисляме нито едно число. Взимаме публикуваните данни на Евростат, НСИ, ЕЦБ и БНБ и обявените цени от имот.bg, показваме ги и до всяко число слагаме връзка, за да го провериш и ти.",
    en: "We invent no number. We take the published data of Eurostat, NSI, the ECB and BNB, and the asking prices on imot.bg, show them, and put a link beside every figure so you can check it yourself.",
  },
  // The closing line of "why does your number differ from the official one".
  // The reassuring half of that answer is that the two are comparable, and what
  // makes them comparable is being the same month — so the sentence has to
  // follow the months rather than assert them.
  //
  // Eurostat publishes the all-items rate about two weeks before the figures
  // per group, and for that fortnight the two on this page are a month apart.
  // Saying "both are for the same latest month" then is false, and false in the
  // one paragraph a doubting reader opened to check. The split version names
  // both months and says why they differ, because a reader who spots the gap
  // unexplained has no way to tell it from a stale page.
  explainSameMonth: {
    bg: "И двете са за един и същ най-нов месец.",
    en: "Both are for the same latest month.",
  },
  // The months land at the END of each sentence on purpose: `periodLong` writes
  // the Bulgarian month as «юни 2026 г.» — the abbreviation carries its own full
  // stop — so a sentence built to continue after it either doubles the stop or
  // has to strip one, and stripping it would be reaching into a formatter to fix
  // a sentence. English gets its own full stop because "June 2026" has none.
  explainSplitMonth: {
    bg: "Този път двете са за различни месеци. Евростат публикува общата инфлация около две седмици преди разбивката по групи, а ние показваме всяко число с неговия месец, вместо да задържим по-новото. Общото е за {headline}, а числата по групи за {basket}",
    en: "This time the two are for different months. Eurostat publishes the overall rate about two weeks before the group breakdown, and we show each figure with its own month rather than hold the newer one back. The overall figure is for {headline}, the per-group figures for {basket}.",
  },
  // The algebra behind all four figures, in ONE closed block at the very end
  // of the page-level explainer — the last thing on the page, for the one
  // reader in a hundred who wants to re-derive a number by hand. **Not inside
  // the results drawer**, where a «виж формулата» toggle under every item puts
  // four maths panels between the reader and the explanation of their own
  // number. Being right is our job, not theirs.
  // docs/principles.md §"Publish the method" is satisfied by the method being
  // PUBLISHED, not by it being in the way.
  //
  // The label has to say what OPENING it is for, and that opening it is
  // nobody's homework. A summary that names the formulas and vouches for their
  // exactness is addressed to a reader who already wanted algebra; everyone
  // else reads it as the part of the page they are failing to understand, on a
  // page whose whole claim is that the numbers are checkable by ordinary
  // people. Naming the reason — you can work a figure out yourself — invites
  // the one reader in a hundred without conscripting the other ninety-nine.
  explainMath: {
    bg: "формулите, ако искаш да пресметнеш някое число на ръка",
    en: "the formulas, if you want to work a figure out by hand",
  },

  // Drawer. Prose and worked examples in round numbers — no algebra. This is
  // the reader's first explanation of their own number and it has to be
  // readable at a glance; the formulas live at the end of the explainer band
  // above (`explainMath`), one block, closed by default.
  drawer: {
    bg: "Как е сметнато, с таблицата и източниците",
    en: "How it is worked out, with the table and sources",
  },
  drawerPrecision: {
    bg: "Сметките се правят с пълна точност. Закръгляме само това, което показваме: процентите до един знак след запетаята, евровите суми до цяло число. Затова понякога сборът на показаните числа се разминава в последната цифра.",
    en: "The maths runs at full precision. Only what we display is rounded: percentages to one decimal, euro amounts to whole euros. That is why the figures on screen can disagree in the last digit when you add them up.",
  },

  // Footer
  // The source list is UPSTREAM ATTRIBUTION, not boilerplate, and it is
  // load-bearing twice over: it is a condition of several upstream licences
  // (docs/legal.md) and it is the product's credibility claim (docs/principles.md P3/P9
  // — every number is sourced, dated and clickable). All five must be named —
  // the mortgage headline on this page is ЕЦБ MIR and the €/m² is имот.bg,
  // and the ЕЦБ's terms require it to "be cited as the source". Removing a
  // name to shorten the line is never a cleanup;
  // `site/scripts/verify_legal.mjs` ("the footer credits every upstream")
  // fails if any of the five disappears, in either language.
  //
  // The licence claim on this line is deliberate and it is checked. Вярно is
  // a public good: the code is Apache-2.0 and the line says so, because a
  // civic tool that asks people to trust it should be checkable all the way
  // down — the method, the sources AND the source code.
  //
  // What the line must NEVER say is that the DATA is Apache-2.0. It is not
  // ours to license (NOTICE, §"What it does not cover"), which is why the
  // wording scopes the licence to «кодът» / "the code" and leaves the five
  // publishers named separately as the attribution they require.
  // `verify_legal.mjs` §"the app states its licence, scoped to the code, and
  // claims nothing about the data" holds both halves.
  // `{year}` is the year the reader is in, from their own clock — never a
  // literal. A footer that says 2026 through the whole of 2027 is the oldest
  // stale-date bug there is, and on this page it lands next to five publisher
  // names and a licence, where "last touched years ago" is the one impression
  // the line exists to prevent.
  footerNote: {
    bg: "Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg · Вярно {year} · кодът е отворен (Apache-2.0)",
    en: "Data from Eurostat / ECB / NSI / BNB / imot.bg · Vyarno {year} · open source code (Apache-2.0)",
  },
  // Footer link label for the contact address. The four legal-document
  // labels live in `lib/legal.js` next to the documents themselves, so a
  // renamed document cannot leave a stale link label behind.
  contactK: { bg: "Контакт", en: "Contact" },
  // The repository link's accessible name. The footer note beside it says the
  // code is open; this is where a reader goes to read it, and «отворен код»
  // with no address is a claim with no source — which is the one thing this
  // product is not allowed to print. The mark alone carries no name for a
  // screen reader, so the label is not decoration: it is the link's text.
  repoK: { bg: "Кодът в GitHub", en: "The code on GitHub" },
  // The Facebook link's text, and it names the PROJECT rather than the
  // platform. «Facebook» alone would be a link whose label is the destination's
  // brand — true, and no use to the reader this line is for, who is checking
  // whether a page posting under this name is ours. «Вярно във Facebook» is
  // the claim itself, which is the whole reason the link is in the footer.
  facebookK: { bg: "Вярно във Facebook", en: "Vyarno on Facebook" },

  // National strip
  stripHead: { bg: "Страната накратко", en: "The country at a glance" },
  // The row above the page: Eurostat's all-items annual rate and its month, the
  // one figure here a reader can check word for word against the publisher.
  // «за година» because the month follows the figure: «6,0%, ноември» alone
  // reads as prices rising 6% in one month.
  headlineRateLead: {
    bg: "Инфлация за година:",
    en: "Inflation over a year:",
  },
  statInfK: { bg: "инфлация за година", en: "inflation over a year" },
  // Always-on "typical pay" card. The MEDIAN (half earn less, half more) is
  // the honest "what people actually earn" number — unlike the average, it
  // isn't pulled up by a few very high earners. {lo}/{hi} are the middle-60%
  // net range (P20–P80 of the ladder), a genuinely new number not shown
  // anywhere else. Both are NET monthly EUR (buildLadder output).
  // «нетна заплата», never «нето-заплата». The compound reads as a
  // transliteration of an English label, and the same quantity is called
  // «нетна заплата» in the input label, the payslip and the percentile row —
  // one thing under two names makes a reader stop and check whether they are
  // the same number.
  // Said by its definition, because «медианна» is a word most readers do not
  // have and the card's figure is exactly «half take home less than this».
  statMedianK: {
    bg: "на ръка взима човекът по средата: половината взимат по-малко",
    en: "a month is the middle take-home pay: half take home less",
  },
  // The mean-vs-median insight — most people don't know the average is
  // skewed upward. Shown as the card's source/foot line.
  statMedianVsMean: {
    bg: "Средната е {mean} €: вдигат я най-високите заплати.",
    en: "The average is {mean} €: the highest wages pull it up.",
  },
  // Carries BOTH dates: the shape's survey year and the level's quarter.
  // The card was the only figure on the page with no date on it, while the
  // percentile row beside it cited both (docs/principles.md P3).
  statMedianSrc: {
    bg: "Наша сметка по Евростат, {shapeYear} г., и НСИ, {anchorPeriod}",
    en: "Our figure from Eurostat, {shapeYear}, and NSI, {anchorPeriod}",
  },
  // **Every one of these names the област, and none of them hardcodes which.**
  // НСИ publish the wage by област and the reader picks theirs, so a label
  // reading «в София» beside a Варна figure is the exact failure this whole
  // setting exists to end — and it is invisible, because both are plausible
  // Bulgarian wages. `{region}` is НСИ's own name for it in the reader's
  // language, out of the payload, never a transliteration.
  statRegionK: { bg: "средна заплата на ръка · {region}", en: "average take-home pay · {region}" },
  // The sector comparison. Same clause shape as the Sofia pair above and for
  // the same reason: {delta} carries the whole "+28% над" phrase so the
  // Bulgarian stays grammatical, and {sector} is НСИ's own section name in the
  // reader's language — never our translation of the other edition's.
  // The place picker. Its own block rather than beside the sector one, because
  // the two answer different questions and only this one moves which published
  // figures the page reads.
  //
  // **IT ASKS A QUESTION AND THE QUESTION IS NOT «КОЯ Е ТВОЯТА ОБЛАСТ».**
  // «Област» is what НСИ call the row the wage comes from; a person knows the
  // town they live in, and for twenty-six of the twenty-eight the two are the
  // same word anyway — Варна, Пловдив, Бургас, Русе. What the vocabulary bought
  // was nothing: every имот.bg city is an областен център, so an «област»
  // picker and a place picker are the same 28 entries and not one number
  // changes. What it cost was a reader looking for a control they had no name
  // for. The word survives only where it says what a figure COVERS —
  // `statRegionSrc` and `sectorNoRank` — never as the thing being asked.
  regionLabel: { bg: "Къде живееш?", en: "Where do you live?" },
  regionNone: { bg: "избери", en: "choose" },
  // The suffix on the one option имот.bg publishes no price for. In the list
  // rather than out of it: НСИ publish a wage for Софийска област and a reader
  // who lives there should get it, with the missing half named rather than
  // silently absent.
  regionNoPriceSuffix: { bg: "(без цени на жилища)", en: "(no home prices)" },
  sectorLabel: { bg: "В какъв сектор работиш?", en: "Which sector do you work in?" },
  sectorNone: { bg: "избери", en: "choose" },
  regionAverage: {
    bg: "{region}: средната заплата е ≈ <b>{net} €</b> на ръка.",
    en: "{region}: the average wage is ≈ <b>{net} €</b> in hand.",
  },
  sectorAverage: {
    bg: "„{sector}“ в цялата страна: средната е ≈ <b>{net} €</b> на ръка.",
    en: "“{sector}”, nationwide: the average is ≈ <b>{net} €</b> in hand.",
  },
  gapYours: { bg: "Твоята", en: "Yours" },
  gapAbove: { bg: "{who} е с <b>{n}%</b> по-висока.", en: "{who} is <b>{n}%</b> higher." },
  gapBelow: { bg: "{who} е с <b>{n}%</b> по-ниска.", en: "{who} is <b>{n}%</b> lower." },
  gapEqual: { bg: "{who} е горе-долу същата.", en: "{who} is about the same." },
  averageSrc: {
    bg: "НСИ, {period}{prelim}: {gross} € бруто. На ръка го сметнахме ние.",
    en: "NSI, {period}{prelim}: {gross} € gross. The in-hand figure is our conversion.",
  },
  averageCaveat: {
    bg: "Средната не е средата. В цялата страна няколко много високи заплати я дърпат нагоре и повечето хора взимат по-малко от нея.",
    en: "An average is not the middle. Across the country a few very high salaries pull it up, and most people take home less than it.",
  },
  // НСИ mark a whole year preliminary until they finalise it, and 2026 is. A
  // figure they will revise, shown as though it were settled, is the reader
  // being told more certainty than exists (P4). Empty for a final quarter.
  //
  // One marker for both НСИ credit lines rather than one each. The two carry
  // the same publisher's sibling tables at the same quarter under the same
  // star, and two keys holding the same string is how one of them ends up
  // saying something the other does not.
  srcPrelim: { bg: " (предварителни данни)", en: " (preliminary)" },
  // Eurostat's flash, and it gets its OWN words rather than reusing the marker
  // above. «Предварителни данни» is what НСИ print over a quarter they will
  // finalise at the end of the year: the figure stands, the sheet is not
  // closed. Eurostat's flash is a different state — the all-items rate for a
  // month, published about two weeks ahead of that month's index and its
  // divisions, and replaced by the full reading rather than confirmed by it.
  // Said as «първа оценка» because the publisher's own «експресна оценка» is a
  // statistician's term. The site prints both markers on the same screen, so
  // the one thing they may not do is read as the same claim.
  //
  // Shared by the banner and the strip card for the reason srcPrelim is shared
  // by the two НСИ credit lines: one string cannot drift from itself.
  srcFlash: { bg: " (първа оценка)", en: " (first estimate)" },
  // **The sentence the whole feature turns on.** НСИ publish an average by
  // activity and nobody publishes a distribution by one, so the card can say
  // how far the reader is from an average and cannot say where they rank.
  // Stating that is P11's shape — the figure is unpublished, not withheld —
  // and leaving it out would let a reader read a rank into a gap.
  sectorNoRank: {
    bg: "Никой не публикува как са разпределени заплатите в един сектор или една област. Затова там има сравнение със средната, а не класиране.",
    en: "Nobody publishes how pay is spread inside one sector or one oblast. So there you get a comparison with the average, not a rank.",
  },
  // The English has to name «служебно правоотношение» too. НСИ count both
  // employment relationships, and «Държавно управление» is one of the sections
  // in the picker — an English reader who picks it and is told the series
  // covers only labour contracts has been told their own section is excluded
  // from the figure they are being compared against.
  sectorCoverage: {
    bg: "В средните на НСИ са хората на трудов договор и на държавна служба, без тези на свободна практика или със собствена фирма. Секторът е според дейността на фирмата, а не според професията.",
    en: "NSI’s averages cover people on a labour contract and in the civil service, not freelancers or people paid through their own company. The sector goes by what the firm does, not by the occupation.",
  },
  // The sector card's rule, on the card it is the twin of. НСИ publish a gross
  // per област; the value this card leads with is our payroll conversion of one
  // of those cells, so the line carries НСИ's own figure as well and says which
  // step is ours. Their name over a figure only we computed leaves a reader who
  // opens the linked workbook nothing to match against — the whole point of the
  // link.
  // **This is where the wage's SCOPE belongs, and it is load-bearing.** The
  // label above it is a bare place name — «средна нетна заплата · Варна» — and
  // the housing card two positions along says «жилище във Варна» about a figure
  // that really is the town's. Read together with nothing else, the two invite
  // one reading of «Варна», and only one of them is drawn at that scale: НСИ's
  // wage covers the whole област, Девня and Провадия and Белослав included. A
  // reader in Девня is getting a correct wage and somebody else's town's price,
  // and the difference has to be stated somewhere they will actually be looking.
  //
  // The name is on the label and not here: «за цялата област София» reads as a
  // nesting that does not exist.
  statRegionSrc: {
    bg: "НСИ, {period}{prelim}: {gross} € бруто за цялата област, по наша сметка {net} € на ръка.",
    en: "NSI, {period}{prelim}: {gross} € gross for the whole oblast, {net} € in hand by our conversion.",
  },
  // The card shows the highest of the thirteen rates, and the highest rate in a
  // broad price fall is still a negative one — `fastestRisingDivision` takes a
  // maximum and promises nothing about its sign. So the label follows the sign
  // (`view/basket.js#divisionRateState`) rather than asserting a rise over a
  // figure the card has already drawn with a minus in front of it.
  statFastK: {
    bg: "най-голямото поскъпване за година: {d}",
    en: "the biggest rise over a year: {d}",
  },
  statFastKDown: {
    bg: "най-малкото поевтиняване за година: {d}",
    en: "the smallest fall over a year: {d}",
  },
  statFastKFlat: {
    bg: "най-голямата промяна за година: {d}",
    en: "the biggest change over a year: {d}",
  },
  // The housing card's label, and it needs one: every card in the strip has
  // the same anatomy — value, label, chart, source. Folding the place name
  // into the value slot as "София · €175 070" and pushing the rest into the
  // source caption gives this one card a shape none of its neighbours have.
  // «{v}» is «в» or «във», from `format.js#bgIn`. Bulgarian writes «във»
  // before a в- or ф- word, and four of имот.bg's cities begin with В, so a
  // bare «в» here is ungrammatical for a reader in Варна, Видин, Враца or
  // Велико Търново. A rule rather than four names written down: the cities are
  // data, and a list goes stale on a refresh nobody connects to it.
  statHomeK: { bg: "жилище {v} {city}", en: "a home in {city}" },
  // The €/m² caption under the housing card, and the sparkline's accessible
  // name. Both once said «за София» beside a figure that follows the reader's
  // own град — true for one city in twenty-seven, and the screen-reader one is
  // the version nobody reviewing the page would ever see.
  // The caption says these are asking prices, the middle district's at that,
  // in words: «медиана» is a word most readers do not have.
  statHomeMedianOf: {
    bg: "средата на обявите за {city}",
    en: "middle of the {city} asking prices",
  },
  statHomeChartLabel: {
    bg: "Цена на кв. м по обявите {v} {city}, {from}–{to}",
    en: "Asking price per m² in {city}, {from}–{to}",
  },
  // The two prices the chart prints at its ends, `wedgeChartFigures`'s reason.
  statHomeChartFigures: {
    bg: "През {from} г. е {a}, а през {to} г. е {b}.",
    en: "It was {a} in {from} and {b} in {to}.",
  },
  // The bracket beside a hand-typed asking price. It names the city the
  // figure belongs to, because the €/m² beside it is whichever град the reader
  // picked, and a city written into the string puts a real имот.bg figure under
  // a place the reader may not live in.
  manualVsMedian: {
    bg: "(за {city} по обявите: {pm2} €/м²)",
    en: "({city} asking prices: €{pm2}/m²)",
  },
  // Where the square metres a reader could afford would be. The €/m² behind
  // them is whichever град they picked, so a sentence naming София put a real
  // figure under the wrong place. A reader in manual price mode has typed a
  // price for somewhere they did not name, and the template ends the sentence
  // after the area rather than reaching for a place — this key is added to a
  // sentence, never substituted for the end of one.
  affordWhere: { bg: "{v} {city}.", en: "in {city}." },
  // The home row with no €/m² behind it. Says what to do rather than which of
  // the three absences it is — the housing card in the strip says which, in
  // имот.bg's name or in ours as the case may be, and repeating it here would
  // be the same admission twice on one screen.
  homeNoPrice: {
    bg: "Още нямаме цена на квадратен метър, с която да сметнем жилището. Избери къде живееш или въведи цена.",
    en: "We have no €/m² to price a home with yet. Choose where you live, or enter a price yourself.",
  },
  // Where the payment, the 30% bar and the "what could I afford" reading would
  // be, while the term box is empty or holds less than a year
  // (`view/home.js#termIsUsable`).
  homeNoTerm: {
    bg: "Въведи срок на кредита в години, за да сметнем месечната вноска.",
    en: "Enter the loan term in years and we will work out the monthly payment.",
  },
  // **The sentence names имот.bg, so it has to be true of имот.bg.** It reads
  // for the one област whose towns are not among the 27 cities they publish,
  // and it names no place: «за София» was flatly false — имот.bg publish
  // София's prices, and the област beside the capital shares its name — while
  // «за {област}» fired for every city a refresh had not reached yet.
  statHomeNoCity: {
    bg: "имот.bg публикува цени по градове, а нито един град от тази област не е сред тях",
    en: "imot.bg publishes prices by city, and no town in this oblast is among them",
  },
  // The other absence, and a different claim: имот.bg do publish this city and
  // this refresh has not read it. Ours to fix, so the copy says so rather than
  // putting it on them.
  statHomeAwaited: {
    bg: "жилище · {city} · очакваме данни от имот.bg",
    en: "a home · {city} · waiting on imot.bg data",
  },
  // The "{pct} от {y}" sub-caption on the stat card. Carries имот.bg's own
  // median-against-baseline-median delta (their historical pages, NOT HICP).
  //
  // **The year is a placeholder because it is per city.** How far back имот.bg's
  // coverage of a city supports a comparison differs by two decades between
  // София and Смолян, so a year written into this string would be right for one
  // city and wrong for the rest — and it is the kind of wrong nobody spots,
  // because every year in the range is a plausible one to have measured from.
  //
  // **The sign is the formatter's and never the string's.** «+{pct}%» fed an
  // unsigned number renders «+-5%» for a city whose median fell, and имот.bg
  // publish 27 of them with two decades of history each — the case is
  // reachable in a way it was not while the card was София's alone.
  // `percentSigned` carries the sign, the minus glyph the rest of the page
  // uses, and no sign at all where the figure rounds to zero.
  // Which statistic it is lives in the caption under it, «по обявите».
  statHomeDelta: { bg: "{pct} от {y} г. насам", en: "{pct} since {y}" },
  // «15–74 г.» alone reads as a span of years the rate covers.
  statUnempK: {
    bg: "безработица сред хората на 15–74 г.",
    en: "unemployment among people aged 15–74",
  },

  // As-of banner. The period it names is the REFERENCE PERIOD of the headline
  // inflation figure — the month the prices are from, not the day we downloaded
  // it. The two are a month apart, and a date reads as "prices current to this
  // day" when it is not. Download dates are per payload, in the panel the next
  // key opens.
  //
  // **The lead is a phrase and not a sentence with a slot**, because the period
  // is a payload's figure and the words around it are copy, and the two are
  // checked by different things. `DataBanner.svelte` renders the month as its
  // own element, so a release moving the month moves the figure and not the
  // sentence around it. A single interpolated string cannot be split that way:
  // the figure would have to be inside the sentence or outside it.
  dataAsOfLead: { bg: "Числата са към", en: "Figures for" },
  // The strip's name as a landmark, for a reader moving through the page by
  // region rather than by eye.
  dataStripLabel: { bg: "Към кога са числата", en: "How current the figures are" },
  dataPanelToggle: { bg: "източници", en: "sources" },
  dataPanelTitle: { bg: "Данните на тази страница", en: "The data on this page" },
  // Why the panel has two date columns, said once, in the reader's words.
  dataPanelNote: {
    bg: "„Период“ е това, което числото описва. „Изтеглено“ е денят, в който сме го взели от източника. Различни са, и когато цитираш число, важният е периодът.",
    en: "“Period” is what the figure describes. “Fetched” is the day we took it from the source. They are not the same, and when you quote a figure the period is the one that matters.",
  },
  dataPanelHeadWhat: { bg: "за какво се ползва", en: "what it is used for" },
  dataPanelHeadPeriod: { bg: "период", en: "period" },
  dataPanelHeadFetched: { bg: "изтеглено", en: "fetched" },
  dataPanelHeadSource: { bg: "източник", en: "source" },
  // Per-row status, judged against that payload's own cadence: the HICP release
  // is monthly, the НСИ wage series quarterly, the payroll table annual.
  dataRowFresh: { bg: "обновено", en: "up to date" },
  dataRowDue: { bg: "предстои обновяване", en: "refresh due" },
  dataRowOverdue: {
    bg: "закъсняло · обновено преди {n} дни",
    en: "overdue · updated {n} days ago",
  },
  dataRowAbsent: { bg: "не се зареди", en: "did not load" },
  // A statute past the last day its own text applies on (payloads.js
  // `lapsesAfter`). The day and not an age: it can have been fetched yesterday.
  dataRowLapsed: { bg: "важеше до {date}", en: "applied until {date}" },
  // The staleness banner. `n` is the COUNT OF OVERDUE PAYLOADS, not a day count:
  // one late payload out of nine is a different situation from all nine, and a
  // sentence about "the data" not being refreshed claims the latter. The date is
  // the oldest fetch, so a reader can see how far back the laggard goes.
  // The Bulgarian ends on its date, whose «г.» is already the full stop.
  dataStale: {
    bg: "{n} от числата са закъснели. Най-старото е обновено на {date}",
    en: "{n} of the figures are overdue. The oldest was updated on {date}.",
  },
  // One overdue payload out of nine is the commonest way this banner fires, and
  // the plural sentence does not survive it: «1 от числата са закъснели» is not
  // a sentence a Bulgarian would write, and "1 of the figures are overdue" is
  // not one an English speaker would either. Bulgarian also needs the neuter
  // singular agreement on the participle, so this is a separate string rather
  // than a suffix stitched on.
  dataStaleOne: {
    bg: "Едно от числата е закъсняло. Обновено е на {date}",
    en: "One of the figures is overdue. It was updated on {date}.",
  },
  // A late payload is as often our refresh failing as the publisher's delay, so
  // this never says that nothing newer is out. No promise of a next date either:
  // the calendar the line after it leads to has the days.
  dataStaleHint: {
    bg: "Може вече да има по-нови. Показваме последните, които имаме.",
    en: "There may be newer ones by now. We show the last we have.",
  },

  // The same warning for `/market/` and `/how/`, which have no data panel to
  // open — so it NAMES what is late instead of counting it. See DataLate.svelte
  // for why that is a second sentence rather than a parameter on the first.
  dataLateOne: {
    bg: "Едно от числата на тази страница е закъсняло: {names}.",
    en: "One of the figures on this page is overdue: {names}.",
  },
  dataLateSome: {
    bg: "{n} от числата на тази страница са закъснели: {names}.",
    en: "{n} of the figures on this page are overdue: {names}.",
  },
  // A payload's own name and its own age. «(последно преди {n} дни)» rather than a
  // participle agreeing with the name, which every one of the twelve would
  // decline differently; and it is never asked for a singular, because the
  // shortest cadence on the site is a month and a row is overdue only past
  // 1.5× its own.
  dataLateAge: { bg: "{name} (последно преди {n} дни)", en: "{name} (last updated {n} days ago)" },
  dataLateLapsed: { bg: "{name} (важеше до {date})", en: "{name} (applied until {date})" },
  dataLateHint: {
    bg: "Може вече да има по-ново. Под всяко число пише за кой период е.",
    en: "There may be something newer by now. Under each figure is the period it is for.",
  },

  // The other half of the same warning: a payload that did not arrive at all.
  // «Закъсняло» and «не се зареди» are different states and a reader can do
  // different things about them — the first is a figure that is real and old,
  // the second is a figure that is not on the page. A 404 on one payload takes
  // nine of `/market/`'s tables off it under headings that still promise them,
  // so the page has to say which, not merely that something is wrong.
  //
  // NO AGE ON THESE NAMES. An absent payload has no `as_of` to count from —
  // `dataLateAge` would print «(преди null дни)» — and its age is not the
  // finding anyway.
  dataGoneOne: {
    bg: "Един от наборите данни за тази страница не се зареди: {names}.",
    en: "One of this page's datasets did not load: {names}.",
  },
  dataGoneSome: {
    bg: "{n} от наборите данни за тази страница не се заредиха: {names}.",
    en: "{n} of this page's datasets did not load: {names}.",
  },
  // The calculator's banner COUNTS where these NAME, for the reason
  // `DataLate` carries: `/` has a panel listing every payload with its own
  // state, and the two pages with no panel have to name them inline.
  dataGoneBannerOne: {
    bg: "Един от наборите данни не се зареди · виж кой по-долу",
    en: "One dataset did not load · see which below",
  },
  dataGoneBanner: {
    bg: "{n} от наборите данни не се заредиха · виж кои по-долу",
    en: "{n} datasets did not load · see which below",
  },
  // What is still true while it is up, and it is the opposite of the late
  // hint's: there is no last-published figure standing in, because nothing is
  // standing in at all. Said plainly, because a reader who sees a gap where a
  // table was is entitled to know it is a gap rather than a zero.
  //
  // **A pair, because the hint carries a pronoun back to the count above it.**
  // Both languages break on it — «Един … не се зареди. Числата от ТЯХ липсват»
  // refers a plural pronoun to a singular subject, and "One dataset did not
  // load. THEIR figures" does the same. One late payload is the commonest shape
  // this takes, so the singular is the sentence most readers would get.
  dataGoneHint: {
    bg: "Числата от тях липсват от страницата. Нищо не е заместено с приблизителна стойност.",
    en: "Their figures are missing from the page. Nothing has been replaced with an estimate.",
  },
  dataGoneHintOne: {
    bg: "Числата от него липсват от страницата. Нищо не е заместено с приблизителна стойност.",
    en: "Its figures are missing from the page. Nothing has been replaced with an estimate.",
  },

  // Loading and failure states. A person who has just typed their salary into
  // a page that then failed needs three things: what happened, that nothing of
  // theirs was lost or sent anywhere, and a way to try again. A bare "reload
  // the page" is the voice of a debug string and says none of them.
  loadingK: { bg: "Зареждане на официалните данни…", en: "Loading the official data…" },
  // Drawn where the calculator is missing from, for a reader without scripts.
  // It says what still works, because the country's figures under it are
  // served as text and that reader can read every one of them.
  noScript: {
    bg: "Калкулаторът смята в браузъра ти и затова има нужда от JavaScript. Включи го и презареди страницата. Числата за страната по-долу се четат и без него.",
    en: "The calculator does its sums in your browser, so it needs JavaScript. Turn it on and reload the page. The country's figures below read without it.",
  },
  errHead: { bg: "Данните не се заредиха.", en: "The data didn't load." },
  errBody: {
    bg: "Няма връзка или файловете с данни не отговарят в момента. Нищо от твоите числа не е изгубено и нищо не е изпращано никъде: сметката се прави в браузъра ти. Опитай пак след малко.",
    en: "There's no connection, or the data files aren't responding right now. None of your figures were lost and nothing was sent anywhere: the calculation happens in your browser. Try again in a moment.",
  },
  errRetry: { bg: "Опитай пак", en: "Try again" },
  errContact: {
    bg: "Ако се повтаря, пиши на {email}. Проблемът е при нас.",
    en: "If it keeps happening, write to {email}. That's a problem on our side.",
  },

  // The home row, for whichever град the reader picked. Slots:
  //   {v}     «в» or «във», from format.js#bgIn
  //   {city}  имот.bg's own name for that град
  //   {m}     apartment size (m²)
  //   {p}     total asking price
  //   {pm2}   per-m² asking price (that city's median from city_price.json)
  //   {basis} what the €/m² beside it IS — a median, the reader's own, or a
  //           placeholder
  //   {y}     years of monthly net pay
  //   {src}   short source caption: имот.bg, that city's district count, the
  //           date
  homeYears: {
    bg: "{m} м² {v} <b>{city}</b> струва ≈ {p} € ({pm2} €/м², {basis}). Толкова изкарваш за <b>{y} години</b>.",
    en: "{m} m² in <b>{city}</b> costs ≈ {p} € ({pm2} €/m², {basis}). That is <b>{y} years</b> of your entire pay.",
  },
  // The same sentence with no place in it. A reader who typed their own price
  // without choosing an област has told the page what a home costs and not
  // where it is, and the version above renders «70 м² в  ≈ €200 000» — a
  // dangling preposition round an empty <b>. There is nothing to put in the
  // slot and nothing that needs to go there: the price is theirs.
  homeYearsNoCity: {
    bg: "{m} м² струва ≈ {p} € ({pm2} €/м², {basis}). Толкова изкарваш за <b>{y} години</b>.",
    en: "{m} m² costs ≈ {p} € ({pm2} €/m², {basis}). That is <b>{y} years</b> of your entire pay.",
  },
  // What the €/m² in that sentence actually IS. When city_price.json is on
  // the page it is имот.bg's measured median; when the payload did not load it
  // is HOME.eurPerM2_offlineFallback, a round constant with no measurement
  // behind it. Calling the second one «по обявите» is the exact failure this
  // project exists to avoid — a plausible number wearing someone else's
  // provenance. The word is a slot so the sentence cannot claim the wrong one.
  homeBasisMedian: { bg: "по обявите", en: "asking prices" },
  // The third basis: the reader typed the price, so the €/m² beside it is
  // theirs divided by their own square metres, and neither figure is имот.bg's
  // to caption. «по обявите» there would say that a price the reader invented
  // came off имот.bg's districts.
  homeBasisOwn: { bg: "твоята цена", en: "your price" },
  homeBasisPlaceholder: { bg: "ориентировъчна стойност, без данни", en: "placeholder, no data" },
  homeYearsSrc: {
    bg: "Цената е от <b>{src}</b>",
    en: "The price is from <b>{src}</b>",
  },
  homeMort: {
    bg: "Вноската е <b>{pm} €</b> на месец, или <b>{s}%</b> от парите на ръка ({t} години, {r}% лихва, {d}% свои пари, {own} €).",
    en: "The payment is <b>{pm} €</b> a month, or <b>{s}%</b> of take-home pay ({t} years, {r}% interest, {d}% of your own money, {own} €).",
  },
  // **What that share is a share OF, said where the share is.** The figure
  // above is the annuity, principal and interest, because that is what an
  // annuity formula computes and what a bank's amortisation schedule collects.
  // It is not everything a mortgage costs per month: property insurance is
  // mandatory on a mortgaged home, life cover is often required or required for
  // the advertised rate, and the account the instalment is collected from
  // usually carries a fee.
  //
  // **The comparison the reader is actually making is with the number a bank
  // quoted them across a desk**, and that number is the whole monthly outlay.
  // A line explaining which of these charges the APRC takes in answers a
  // question nobody at that desk asked — «влизат в ГПР, когато банката ги
  // иска» — and the ГПР is `rateAprc`'s subject, under the rate field. What
  // belongs here is that the bank's figure will be the bigger one.
  //
  // **No number for the extras, and that is not squeamishness.** Nobody
  // publishes what they add for a Bulgarian mortgage, so any figure here would
  // be one this project invented, on the row where a reader is deciding whether
  // they can carry a house. The direction is sayable and is what matters: the
  // share on screen is a floor.
  //
  // It sits on the mortgage row rather than only on `/how/` because the 30%
  // line is drawn against this figure, and the whole argument for that line is
  // that it is deliberately unflattering (docs/principles.md P7). A caveat that
  // lives one page away from the verdict it qualifies protects nobody.
  homeMortExcludes: {
    bg: "Това е само вноската по кредита. В банката ще ти кажат по-голяма месечна сума: отгоре са застраховките и таксата по сметката. Никой не публикува колко са, затова тук ги няма.",
    en: "That is the loan payment alone. The bank will quote you a bigger monthly figure: insurance and the account fee come on top. Nobody publishes what they add, so they are not in it.",
  },
  // The total cost of the same credit (APRC / ГПР): interest plus the charges
  // the bank requires in order to lend. Shown under the rate input so the
  // cheaper headline number is never the only one the user sees.
  //
  // **«Всички такси» is a promise the indicator does not keep.** The APRC is
  // defined by Directives 2008/48/EC and 2014/17/EU, which take in «interest,
  // commissions, taxes and any other kind of fees which the consumer is
  // required to pay in connection with the credit agreement … except for
  // notarial costs» and the valuation «but excluding registration fees for the
  // transfer of ownership». A Bulgarian buyer pays both of those, so a caption
  // saying every fee is in the figure sends them to a notary they were told
  // they had already counted.
  rateAprc: {
    bg: "с таксите по кредита (ГПР) излиза <b>{pct}%</b> · ЕЦБ, нови кредити, {p}",
    en: "with the loan's charges (APRC) it comes to <b>{pct}%</b> · ECB, new loans, {p}",
  },
  // Why 15% down and a 30-year ceiling are not our choices but the law's.
  limitsNote: {
    bg: "БНБ ограничава ипотеките: кредитът е най-много {ltv}% от оценката, която банката прави на жилището, значи поне {d}% са твои пари, а срокът е най-много {ty} г.",
    en: "The central bank (BNB) limits mortgages to {ltv}% of the bank's valuation of the home, so at least {d}% has to be your own money, and to {ty} years.",
  },

  // A БНБ decision that is announced and not yet in force (lib/LimitsNote):
  // the lead, then one sentence per limit that moves, each with today's figure,
  // the own money it means for the home on the screen, and what a cap is not.
  limitsAheadLead: { bg: "Нови правила от {date}", en: "New rules from {date}." },
  limitsAheadDown: {
    bg: "Банка може да даде най-много {v}% от своята оценка на жилището (сега {now}%).",
    en: "A bank may lend at most {v}% of its own valuation of the home (now {now}%).",
  },
  limitsAheadDsti: {
    bg: "Вноските по всичките ти кредити заедно може да са най-много {v}% от дохода на ръка (сега {now}%).",
    en: "The payments on all your loans together may take at most {v}% of take-home income (now {now}%).",
  },
  limitsAheadTerm: {
    bg: "Срокът може да е най-много {v} г. (сега {now} г.).",
    en: "The term may be at most {v} years (now {now}).",
  },
  limitsAheadOwn: {
    bg: "За жилище от {price} ще ти трябват поне {v} свои пари (сега {now}).",
    en: "A home of {price} will take at least {v} of your own (now {now}).",
  },
  limitsAheadCap: {
    bg: "Това са горни граници, а не съвет.",
    en: "These are upper limits, not advice.",
  },
  // The cap is on the bank's appraisal and every page here prices the home, so
  // each says once what a lower appraisal does to the reader's own money.
  limitsValuation: {
    bg: "Процентът е от оценката, която банката прави на жилището. Ако тя е по-ниска от цената, ще ти трябват повече свои пари.",
    en: "The percentage is of the bank's own valuation of the home. If that is below the price, you need more of your own money.",
  },

  // The two different dates a scraped figure can carry, and the reason they
  // are two keys rather than one date slot: имот.bg stamps its own page with
  // «обновена на DD.MM.YYYY», which is when the SOURCE published the number.
  // When that stamp is missing from the page we only know when WE fetched it.
  // Printing either one unqualified dates the figure by whichever we happened
  // to have — and on a page whose whole promise is freshness, "this is the
  // day the source published it" and "this is the day we downloaded it" are
  // not the same claim.
  srcDatedByPage: { bg: "обновена на {d}", en: "updated {d}" },
  srcDatedByFetch: { bg: "свалена от нас на {d}", en: "we fetched it {d}" },

  // Agency name used as the source label on Eurostat-sourced strip
  // cards (inflation, fastest-rising, unemployment). Other agencies
  // (NSI, BNB, ECB) are written inline in the per-card source-caption
  // row instead.
  srcEurostat: { bg: "Евростат", en: "Eurostat" },
  // The other three agency names, for the table's source line. They exist as
  // COPY keys rather than template literals for the same reason `srcEurostat`
  // does: a Latin "NSI"/"BNB" sitting inside otherwise-Bulgarian caption text
  // is the defect this file is meant to prevent.
  // No interior "·": the source list already separates its entries with one,
  // so "NSI · wages" reads as two sources rather than one.
  // Each by its publisher and what we take from them. The dataset's code is in
  // the address, for the one reader in a thousand who wants it.
  srcEuPrices: { bg: "Евростат, цени", en: "Eurostat, prices" },
  srcEuBasket: { bg: "Евростат, средна кошница", en: "Eurostat, average basket" },
  srcEuPay: { bg: "Евростат, заплати", en: "Eurostat, pay" },
  srcEuJobless: { bg: "Евростат, безработица", en: "Eurostat, unemployment" },
  srcNsiWages: { bg: "НСИ, заплати", en: "NSI, wages" },
  srcEcbMir: { bg: "ЕЦБ, лихви", en: "ECB, loan rates" },
  srcBnb: { bg: "БНБ", en: "BNB" },
  // The payroll payload's publisher in the data panel's source column: a cell
  // in a list of publishers, so no article (`howSrcDv` reads "the State Gazette").
  srcGazette: { bg: "Държавен вестник", en: "State Gazette" },

  // --- /how/ — the country's figures, on a page of their own ---------------
  //
  // What is HERE and what is inline in `How.svelte`, and the line between them
  // is the one `ExplainerBand.svelte` already draws: long bilingual prose is
  // inlined as `.l-bg` / `.l-en` blocks in the component, because a paragraph
  // split across a copy file and a template is edited in two places and reads
  // as neither. Everything below is a LABEL, a column heading or a caption
  // with a placeholder in it — the things that repeat, that sit next to a
  // number, and that a reader compares against each other.
  //
  // Not one of them states a figure. The page is mostly prose around published
  // numbers, which makes it the likeliest place in the repository to
  // accidentally freeze today's headline into a sentence; every figure below
  // arrives as a substitution or is rendered beside the string, never inside
  // it (`verify_copy.mjs` §"no page writes a live figure into its prose").
  howTitle: {
    bg: "Инфлация, заплати, безработица и данъци в България | Вярно",
    en: "Inflation, wages, unemployment and tax in Bulgaria | Vyarno",
  },
  // The route to the page, from the one paragraph on the calculator that is
  // already about where the numbers come from.
  howMoreK: {
    bg: "Всички числа за България, с източниците им",
    en: "All of Bulgaria's figures, with their sources",
  },
  // The route out of the home row, and the wording is the difference that
  // earns a second link: `howMoreK` offers the figures behind the calculator,
  // this one offers what the market is doing. A reader who has just been told
  // their home is N years of pay is asking the second question, not the first.
  marketMoreK: {
    bg: "Какво става с цените на жилищата",
    en: "What is happening to home prices",
  },
  // Names the group for a reader arriving by keyboard or screen reader. The
  // legal nav beside it is labelled "legal"; this one holds the site's own
  // pages, which is a different landmark and needs a different name.
  footerRoutesK: { bg: "страниците на Вярно", en: "Vyarno's pages" },
  // The group labels a reader SEES in the footer beside the three `nav.js`
  // groups, drawn in the register `Legal.svelte`'s identity rows draw a `dt` in.
  // A page of this site, a legal document and an address somewhere else are
  // different kinds of destination, and saying which is which costs a word.
  footerGroupLegalK: { bg: "Документи", en: "Documents" },
  // Names the two links under it — the repository and the Facebook page — by
  // what they are rather than by where they are. A group headed «Другаде» tells
  // a reader the destination is not here, which they can see from the address,
  // and does not tell them it is the source code.
  footerGroupProjectK: { bg: "Проектът", en: "The project" },

  // Stat labels. Each one says what the number IS, so the figure above it can
  // be a bare number and the caption under it can be a source and a date.
  howKHeadline: {
    bg: "инфлация: с колко се промениха цените за 12 месеца",
    en: "inflation: how much prices changed in 12 months",
  },
  howKBasket: {
    bg: "сборът на 13-те групи, всяка според дела си",
    en: "the 13 groups added up, each by its share",
  },
  howKContrib: {
    bg: "осигуровки за сметка на работника",
    en: "employee social contributions",
  },
  // Both say where the rate applies, because a reader adds 13.78% and 10% to
  // 23.78% and quotes that, when the tax is 10% of what the contributions leave.
  howKTax: {
    bg: "данък общ доход, върху остатъка след осигуровките",
    en: "income tax, on what is left after contributions",
  },
  howKCeiling: {
    bg: "максимален осигурителен доход: над него няма осигуровки",
    en: "maximum insurable income: no contributions above it",
  },
  howKMinWage: { bg: "минимална брутна заплата", en: "minimum gross wage" },
  howKNationalWage: {
    bg: "средна заплата на месец, преди данъка и осигуровките",
    en: "average monthly pay, before tax and contributions",
  },
  // «Средна», as /credit/ and the tiles say it: a bare rate beside a loan reads
  // as the one a bank would offer the reader.
  howKAar: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average rate on new home loans",
  },
  howKEurM2: { bg: "искана цена на кв. м в София", en: "asking price per m² in Sofia" },
  // It names the denominator, which a reader otherwise takes to be everyone of
  // working age. `/kalendar/` says it too, under the row's name.
  howKUnempShare: {
    bg: "безработни от всички, които работят или търсят работа",
    en: "out of work, of everyone working or looking for work",
  },
  // The first screen's two figures of ours. The middle of the pay ladder is
  // modelled from a survey four years apart, so its label says «приблизително»
  // in words rather than leaving the precision of a euro amount to speak, and
  // says what the middle is: beside the average it is otherwise read as a
  // second average.
  howKSinceEuro: { bg: "цените от еврото насам", en: "prices since the euro" },
  howKMiddleNet: {
    bg: "взима на ръка човекът по средата, приблизително: половината взимат по-малко",
    en: "taken home by the person in the middle, roughly: half earn less",
  },
  howSrcOurEstat: {
    bg: "наша сметка от числата на Евростат",
    en: "our arithmetic on Eurostat's figures",
  },
  howSrcOurLadder: {
    bg: "наша сметка от Евростат и НСИ",
    en: "our arithmetic on Eurostat and NSI figures",
  },
  // «От еврото насам» is a time, never a cause (docs/math.md §"since the euro").
  howSinceEuroCause: {
    bg: "Промяната от еврото насам не казва колко от нея е заради еврото.",
    en: "The change since the euro does not say how much of it is because of the euro.",
  },
  // The yearly columns in §инфлацията, said in words with every figure the
  // picture is read for. Years only: «{peakAt} г.» is the copy's, so the
  // English string carries none.
  howChartYears: {
    bg: "Инфлация за всяка година от {from} до {to} г., декември спрямо декември: най-висока {peakPct} през {peakAt} г., най-ниска {troughPct} през {troughAt} г., а за {to} г. {toPct}.",
    en: "Inflation for every year from {from} to {to}, December on December: highest {peakPct} in {peakAt}, lowest {troughPct} in {troughAt}, and {toPct} in {to}.",
  },
  howOursYears: {
    bg: "Процентите по години са наша сметка от индекса, който Евростат публикува.",
    en: "The yearly rates are our arithmetic on the index Eurostat publishes.",
  },
  // The columns of the tables under the two charts, and what a downloaded file
  // calls itself in the line it is cited by.
  howColDecDec: { bg: "Декември спрямо декември", en: "December on December" },
  howColDecIndex: {
    bg: "Ниво на цените през декември ({base} = 100)",
    en: "Price level in December ({base} = 100)",
  },
  howColUnemp: { bg: "Безработица", en: "Unemployment" },
  howOpenMonths: {
    bg: "виж числата за всички {n} месеца",
    en: "read the numbers for all {n} months",
  },
  // The two pay charts' tables: a row for each gross pay the curve is drawn at.
  howOpenPays: {
    bg: "виж числата за всички {n} заплати",
    en: "read the numbers for all {n} pay levels",
  },
  howFileYears: {
    bg: "Инфлация в България по години, декември спрямо декември",
    en: "Inflation in Bulgaria by year, December on December",
  },
  howFileBasket: {
    bg: "Кошницата на инфлацията в България: дял и промяна за 12 месеца на 13-те групи",
    en: "Bulgaria's inflation basket: the share and 12-month change of its 13 groups",
  },
  howFileUnemp: {
    bg: "Безработица в България, сезонно изгладена, % от работната сила",
    en: "Unemployment in Bulgaria, seasonally adjusted, % of the labour force",
  },
  // The country page's own pictures: ten people in a row for the pay, 100 €
  // for the tax. Each line over a picture says what one mark in it stands for.
  howAxisYears: {
    bg: "С колко са се променили цените всяка година, от декември до декември.",
    en: "How much prices changed each year, from December to December.",
  },
  // While the newest month belongs to a year with no December yet.
  howYearOpen: { bg: "{y} г. още тече.", en: "{y} is not over yet." },
  howAxisTen: {
    bg: "Всички на заплата в България като десет души, от най-ниско до най-високо платения: до колко евро взима всеки на ръка на месец.",
    en: "Everyone on a salary in Bulgaria as ten people, from the lowest paid to the highest, and how many euro each takes home a month at most.",
  },
  howAxisWork: {
    bg: "Безработицата месец по месец от {y} г. насам.",
    en: "Unemployment month by month since {y}.",
  },
  howTenUpTo: { bg: "до", en: "up to" },
  howTenOver: { bg: "над", en: "over" },
  howTenAverage: { bg: "средната: {v} на ръка", en: "the average: {v} take-home" },
  howTenLower: { bg: "петима взимат под {v}", en: "five take home under {v}" },
  howTenUpper: { bg: "петима взимат над {v}", en: "five take home over {v}" },
  howAxisHundred: {
    bg: "100 € от заплатата, както е по договор",
    en: "€100 of pay, as the contract states it",
  },
  howPartNet: { bg: "стигат до теб", en: "reach you" },
  howPartContrib: {
    bg: "осигуровки: пенсия, здраве, болнични, безработица",
    en: "contributions: pension, health, sick pay, unemployment",
  },
  howPartTax: { bg: "данък", en: "income tax" },
  howPartEmployer: {
    bg: "плаща работодателят отделно, върху тези 100 €",
    en: "paid by the employer separately, on top of the €100",
  },
  howPartAbout: { bg: "около {v}", en: "about {v}" },
  // The basket's two columns as a file names them, at Eurostat's own precision.
  howColShare: { bg: "дял в кошницата, %", en: "share of the basket, %" },
  howColRate: { bg: "промяна за 12 месеца, %", en: "change over 12 months, %" },
  // `oursNote` for the price of a home, with the one thing the price is not.
  howHomeNote: {
    bg: "Това е цената в обявите, а не цената при продажба. Наша сметка: половината квартали в София са по-евтини, половината по-скъпи.",
    en: "This is the price in the listings, not the price at sale. Our arithmetic: half of Sofia's districts are cheaper, half more expensive.",
  },
  // The labels of the one disclosure each section closes on: the question it
  // answers, and the table it holds.
  howMoreTiles: { bg: "Откъде са числата", en: "Where the figures come from" },
  howMoreBasket: { bg: "Как е разделена кошницата", en: "How the basket is divided" },
  howMoreNumbers: {
    bg: "Как е сметнато и числата в таблица",
    en: "How it is worked out, and the numbers as a table",
  },
  howMoreWork: {
    bg: "Кой се брои за безработен и числата по месеци",
    en: "Who counts as unemployed, and the figures by month",
  },
  howWhyYours: {
    bg: "Защо твоята инфлация е различна и числата по години",
    en: "Why your own inflation is different, and the figures by year",
  },
  // The two sections that are stops rather than subjects: each says what the
  // page it sends to answers, as `howToSalaryK` does.
  howToCreditK: { bg: "Сметни вноската си по кредит", en: "Work out your own loan payment" },
  howToMarketM2K: { bg: "Цената на кв. м във всеки град", en: "The price per m² in every city" },
  howChartUnemp: {
    bg: "Безработица от {from} до {to}: тръгва от {fromPct}%, най-високо {peakPct}% през {peakAt}, най-ниско {troughPct}% през {troughAt}, а последното измерване е {toPct}%.",
    en: "Unemployment from {from} to {to}: starts at {fromPct}%, highest {peakPct}% in {peakAt}, lowest {troughPct}% in {troughAt}, and the latest reading is {toPct}%.",
  },

  // Table column headings.
  howColGroup: { bg: "група", en: "group" },
  howColWeight: { bg: "от 100 €", en: "out of €100" },
  howColYoy: { bg: "цените за 12 месеца", en: "prices over 12 months" },
  howColGross: { bg: "бруто", en: "gross" },
  howColNet: { bg: "нето", en: "net" },
  howColTaken: { bg: "удържано", en: "withheld" },
  // The two columns that say what is taken, and each is named after what it is
  // a share OF rather than after the term for it. «Ефективна ставка» and
  // «маргинална ставка» are the textbook pair, and between them they are the
  // whole finding of this table — a reader who has to look up both names has
  // been handed the table and not the finding.
  //
  // «Върху следващото евро» was the second one's plain-language attempt and it
  // is not plainer, it is just shorter: nobody is paid one euro at a time. The
  // rule the calculator's own wedge copy states — every marginal sentence says
  // «от увеличението», never «върху следващото евро», because a raise is the
  // thing that actually happens to a person — applies to a column heading too.
  howColEffective: { bg: "удържа се от заплатата", en: "taken from the pay" },
  howColMarginal: { bg: "удържа се от увеличението", en: "taken from a raise" },
  // The row heads are percentages, so "10%" under this heading reads "10% earn
  // less than the pay on this row"; a percentile written P10 asks for a statistician.
  howColRung: { bg: "взимат по-малко", en: "earn less" },
  howColBasis: { bg: "измерено или пресметнато", en: "surveyed or modelled" },
  // The wage series is laid out a year to a row and a quarter to a column, so
  // the row header names the year and the four column headings are "Q1".."Q4",
  // which need no translation and are generated from `view/country.js#QUARTERS`.
  howColYear: { bg: "година", en: "year" },
  howColWage: { bg: "средна брутна заплата на месец", en: "average gross wage a month" },
  howColCheck: { bg: "проверка", en: "check" },

  // Row markers.
  howSurveyed: { bg: "измерено", en: "surveyed" },
  howModelled: { bg: "пресметнато", en: "modelled" },
  // **The third answer, and it exists because the other two would both be
  // false.** A scalar re-level moves the whole SES shape by however much the
  // MEAN moved, and Bulgaria's minimum wage has moved faster — so the bottom
  // deciles land under a wage it is not lawful to pay a full-time employee and
  // `mirror.js#composeLadder` floors them. The number those rungs then publish
  // is the minimum wage out of the ЗБДОО: not Eurostat's measurement, and not
  // interpolated between two of theirs either. «Измерено» beside it credits
  // Eurostat with a figure from a Bulgarian budget act, on the one column whose
  // whole job is telling a measurement from a model.
  howAtMinWage: { bg: "минималната заплата", en: "the minimum wage" },
  howAtCeiling: { bg: "таванът", en: "the ceiling" },

  // Captions. `{s}` is the publisher, `{p}` the period the figure describes —
  // never the day we fetched it, which is a different fact and is in the data
  // panel on the calculator.
  howSrc: { bg: "{s} · {p}", en: "{s} · {p}" },

  // Read after a chart's own name, to a keyboard that has just landed on it
  // (`readout.js`). The name says what the chart shows; this says how to read
  // one point of it.
  readoutHint: {
    bg: "Стрелките наляво и надясно четат картинката точка по точка.",
    en: "The left and right arrow keys read the chart point by point.",
  },
  // A section and the scroll box in it are two landmarks, and under one name a
  // screen reader says the heading twice.
  tableOf: { bg: "{h}, таблица", en: "{h}, table" },

  // `/market/`'s labels — the figure cards' and the tables'. Inline prose on
  // that page is written as `.l-bg` / `.l-en` pairs in the component, the way
  // `How.svelte` writes its paragraphs; these are here because a label is
  // passed as a value to a snippet rather than written into the template.
  //
  // Every one of them names WHAT IS COUNTED rather than what it means. "Dwellings
  // sold", not "the market"; "owners with a loan", not "leverage". A label that
  // interprets is the cheapest place for a view of the market to get onto a page
  // that must not carry one.
  marketTitle: {
    bg: "Цени на имоти и цена на кв. м по градове в България | Вярно",
    en: "Property prices and price per m² by city in Bulgaria | Vyarno",
  },
  // A city's page, `/market/<code>/`. The head and the component both read these
  // through `view/city.js#cityHead`, so the entry and the bundle cannot carry two
  // titles. `{in}` is «във Варна» / "in Varna"; the year and the figures are the
  // payload's, filled at build, so the description is dated by the same snapshot.
  // `{year}` brings its own leading space and is empty for a page with no date.
  cityM2Name: {
    bg: "Жилище от колко квадратни метра",
    en: "A home of how many square metres",
  },
  cityTitle: {
    bg: "Цени на имоти {in}{year}: цена на кв. м | Вярно",
    en: "Property prices {in}{year}: price per m² | Vyarno",
  },
  cityHeading: {
    bg: "Цени на имоти {in}",
    en: "Property prices {in}",
  },
  // A snippet is read with no page around it, so the rank says which end is
  // first and the price says it is the one asked in a listing.
  cityDescription: {
    bg: "Обявена цена на кв. м {in}: {price} (имот.bg, {date}). Място {rank} от {count} града, от най-скъпия надолу. Цените от {from} г. насам и вноската по кредит.",
    en: "Asking price per m² {in}: {price} (imot.bg, {date}). Rank {rank} of {count} cities, most expensive first. Prices since {from} and the monthly payment on a loan.",
  },
  citySummary: {
    bg: "Колко искат за квадратен метър {in} и как се е променила цената през годините, къде е градът спрямо останалите, колко години заплата струва едно жилище и каква е вноската по кредит, с източник и дата.",
    en: "What a square metre costs {in} and how that has changed over the years, where the city stands among the others, how many years of pay a home costs and what the loan payment is, with a source and a date.",
  },
  // The four tiles at the top of `/market/`. Each label is a statement that
  // names what is counted, of whom and against what, because the figure above
  // it is a bare number and the period is in the source line under it.
  mktTileDeal: { bg: "платено средно за едно жилище", en: "paid for a home, on average" },
  mktTileDealParts: { bg: "ново {new}, старо {old}", en: "new {new}, resale {old}" },
  mktTileYears: { bg: "години", en: "years" },
  mktTileYearsOf: {
    bg: "средна заплата на ръка за жилище от {m2} кв. м в София",
    en: "of average take-home pay for a {m2} m² home in Sofia",
  },
  mktTileYearsMost: { bg: "най-много {in} {city}: {n}", en: "most of all in {city}: {n}" },
  mktTileRate: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average interest on new home loans",
  },
  mktTileYearAgo: { bg: "година по-рано: {v}", en: "a year earlier: {v}" },
  mktTilePlace: { bg: "място", en: "place" },
  mktTileRank: {
    bg: "в ЕС по поскъпване на жилищата, от {n} държави",
    en: "in the EU for growth in home prices, of {n} countries",
  },
  // The way between the city pages and this page's sections (`CityMove`).
  mktMoveK: { bg: "Градовете и разделите", en: "The cities and the sections" },
  /* The price map, on /market/ and /kvadrati/. The fill covers an област and the
     price is its town's, so whose it is comes before anything else. */
  mapPriceK: {
    bg: "Карта: обявена цена на квадратен метър във всеки областен град",
    en: "Map: asking price per square metre in each regional capital",
  },
  mapPriceHint: {
    bg: "Обявена цена на кв. м в областния град. Натисни своя, за да видиш всичко за него.",
    en: "Asking price per m² in each regional capital. Press yours to see everything about it.",
  },
  mapPriceOf: { bg: "€ на кв. м в града", en: "€ per m² in the city" },
  mapPriceSaid: { bg: "{e} на кв. м", en: "{e} per m²" },
  mapPriceMoved: { bg: "{e} на кв. м, {p} за година", en: "{e} per m², {p} in a year" },
  mapNoTown: {
    bg: "няма свой областен град",
    en: "has no main city of its own",
  },
  mapNoPrice: { bg: "в момента няма цена", en: "has no price at the moment" },
  /* The picture of /kvadrati/ (`squares-card.js`): the same for everybody, so
     the sum on it is the page's example and never a reader's. */
  sqrCardTitle: { bg: "За колко квадрата стигат", en: "The square metres you get for" },
  sqrCardSays: {
    bg: "кв. м в областния град, по обявените цени",
    en: "m² in each regional capital, at asking prices",
  },
  sqrCardEnds: {
    bg: "{a} кв. м {least}, {b} кв. м {most}",
    en: "{a} m² {least}, {b} m² {most}",
  },
  sqrCardSource: { bg: "имот.bg, {d}, наша сметка", en: "imot.bg, {d}, our arithmetic" },
  sqrShareText: {
    bg: "За колко квадрата стигат {e} във всеки областен град: {u}",
    en: "The square metres {e} buys in each of Bulgaria's main cities: {u}",
  },
  // The button under a long table on a phone, which shows a few rows until it
  // is pressed.
  mktAllCities: { bg: "Всички {n} града", en: "All {n} cities" },
  mktAllCountries: { bg: "Всички {n} държави", en: "All {n} countries" },
  mktAllRegions: { bg: "Всички {n} области", en: "All {n} regions" },
  mktLess: { bg: "Покажи по-малко", en: "Show fewer" },
  // The last words of a source line, where the figure over it is ours or part
  // of it is: Eurostat's terms permit a derivation that is stated to the reader
  // (`docs/legal.md`), and the working is in the section's disclosure.
  mktOurs: { bg: "наша сметка", en: "our arithmetic" },
  mktOursChange: { bg: "промяната е наша сметка", en: "the change is our arithmetic" },
  mktOursShare: { bg: "делът е наша сметка", en: "the share is our arithmetic" },
  mktOursSales: {
    bg: "промяната в продажбите за страната е наша сметка",
    en: "the national sales are our arithmetic",
  },
  mktOursNewPrice: {
    bg: "числото за новите жилища е наша сметка",
    en: "the new-home line is our arithmetic",
  },
  mktOursPeople: {
    bg: "промяната и делът са наша сметка",
    en: "the change and the share are our arithmetic",
  },
  // Bulgaria against the EU. The switches choose which published side and
  // span the table shows; they take nothing from the reader.
  mktEuGroupSide: { bg: "Как е мерено", en: "How it is measured" },
  mktEuGroupSpan: { bg: "За какъв период", en: "Over what span" },
  mktEuYear: { bg: "за година", en: "over a year" },
  mktEuFive: { bg: "за пет години", en: "over five years" },
  mktEuBase: { bg: "от {year} г.", en: "since {year}" },
  mktColRank: { bg: "Място", en: "Place" },
  mktColCountry: { bg: "Държава", en: "Country" },
  mktTblEu: {
    bg: "Промяната в цените на жилищата във всяка държава от ЕС",
    en: "The change in home prices in every EU country",
  },
  mktTblEuNumbers: {
    bg: "Колко струва жилище за 100 € в България, съседната държава и ЕС, по тримесечия",
    en: "What a €100 home costs in Bulgaria, the neighbour and the EU, by quarter",
  },
  mktChartEu: {
    bg: "Колко струва жилище, което през {year} г. е струвало 100 €, {side}, в България, {nbName} и средно за ЕС, от {from} до {to}, по тримесечия. За {to}: България {bg}, {nbName} {nb}, ЕС {eu}.",
    en: "What a home that cost €100 in {year} costs, {side}, in Bulgaria, {nbName} and the EU average, from {from} to {to}, by quarter. For {to}: Bulgaria {bg}, {nbName} {nb}, the EU {eu}.",
  },
  // The two sides inside that sentence, where the switch's own words do not parse.
  mktChartEuPaid: { bg: "по платени цени", en: "as paid" },
  mktChartEuReal: {
    bg: "без поскъпването на всичко останало",
    en: "without the rise in everything else",
  },
  // House prices against income per head. Every country's 100 is its own
  // average, so the labels that name the 100 say «собственото».
  mktTblPti: {
    bg: "Цените на жилищата спрямо доходите в отделните държави, като 100 е средното за самата държава",
    en: "Home prices against incomes in each country, with that country's own average as 100",
  },
  mktTblPtiNumbers: {
    bg: "Цените на жилищата спрямо доходите в България и средно за ЕС, по години",
    en: "Home prices against incomes in Bulgaria and the EU average, by year",
  },
  mktChartPti: {
    bg: "Цените на жилищата спрямо доходите на хората, като 100 е средното за самата държава, в България от {from} до {to} и средно за ЕС от {euFrom}. Най-високо за България: {peak} през {peakAt}. За {to}: България {bg}, ЕС {eu}.",
    en: "Home prices against people's incomes, with each country's own average as 100, in Bulgaria from {from} to {to} and the EU average from {euFrom}. Bulgaria's highest: {peak} in {peakAt}. For {to}: Bulgaria {bg}, the EU {eu}.",
  },
  mktPtiRef: {
    bg: "100 = средното за държавата през всички тези години",
    en: "100 = the country's own average over all these years",
  },
  // Dwellings given a building permit, counted in thousands a year. The caption
  // and the column say «разрешени» because the heading over them is «Ново
  // строителство», and a bare count of dwellings under it reads as homes built.
  mktPermitsK: { bg: "{n} хил. жилища", en: "{n} thousand homes" },
  mktPermitsUnit: {
    bg: "Нови жилища с разрешение за строеж, в хиляди на година",
    en: "New homes given a building permit, in thousands a year",
  },
  mktColPermits: { bg: "Разрешени, хил. жилища", en: "Permitted, thousand homes" },
  mktTblPermitsNumbers: {
    bg: "Нови жилища с разрешение за строеж, в хиляди, по години",
    en: "New homes given a building permit, in thousands, by year",
  },
  mktChartPermits: {
    bg: "Нови жилища с разрешение за строеж, в хиляди, по години от {from} до {to}. Най-много: {peak} хил. през {peakAt}; най-малко: {low} хил. през {lowAt}; за {to}: {last} хил.",
    en: "New homes given a building permit, in thousands, by year from {from} to {to}. Most: {peak} thousand in {peakAt}; fewest: {low} thousand in {lowAt}; for {to}: {last} thousand.",
  },
  // What building costs against what a new home sells for, both at 100 for
  // the cost index's base year. The price line is ours, rebased.
  mktKeyCost: { bg: "строежът", en: "building work" },
  // Not `mktKeyNew`: «ново строителство» beside «цена на строежа» reads as how
  // much is being built, and this line is what a new home sells for.
  mktKeyNewPrice: { bg: "новите жилища", en: "new homes" },
  mktTblCostNumbers: {
    bg: "Цената на строежа и на новите жилища, по тримесечия",
    en: "The price of building work and of new homes, by quarter",
  },
  mktChartCost: {
    bg: "Колко струва строеж и колко ново жилище, за които през {year} г. са се плащали по 100 €, от {from} до {to}, по тримесечия. За {to}: строежът {cost}, новото жилище {price}.",
    en: "What building work and a new home cost, for each €100 paid in {year}, from {from} to {to}, by quarter. For {to}: building work {cost}, a new home {price}.",
  },
  mktCostFlagsLead: {
    bg: "Бележките са на Евростат и са за цената на строежа:",
    en: "The notes are Eurostat's, on the building cost:",
  },
  mktPtiFlagsLead: {
    bg: "Бележките са на Евростат и са за данните на България:",
    en: "The notes are Eurostat's, on Bulgaria's figures:",
  },
  // Eurostat's geo codes, as the tables name them. The two averages are
  // Eurostat's aggregates, never ranked among the members.
  geoAT: { bg: "Австрия", en: "Austria" },
  geoBE: { bg: "Белгия", en: "Belgium" },
  geoBG: { bg: "България", en: "Bulgaria" },
  geoCY: { bg: "Кипър", en: "Cyprus" },
  geoCZ: { bg: "Чехия", en: "Czechia" },
  geoDE: { bg: "Германия", en: "Germany" },
  geoDK: { bg: "Дания", en: "Denmark" },
  geoEE: { bg: "Естония", en: "Estonia" },
  geoEL: { bg: "Гърция", en: "Greece" },
  geoES: { bg: "Испания", en: "Spain" },
  geoFI: { bg: "Финландия", en: "Finland" },
  geoFR: { bg: "Франция", en: "France" },
  geoHR: { bg: "Хърватия", en: "Croatia" },
  geoHU: { bg: "Унгария", en: "Hungary" },
  geoIE: { bg: "Ирландия", en: "Ireland" },
  geoIT: { bg: "Италия", en: "Italy" },
  geoLT: { bg: "Литва", en: "Lithuania" },
  geoLU: { bg: "Люксембург", en: "Luxembourg" },
  geoLV: { bg: "Латвия", en: "Latvia" },
  geoMT: { bg: "Малта", en: "Malta" },
  geoNL: { bg: "Нидерландия", en: "Netherlands" },
  geoPL: { bg: "Полша", en: "Poland" },
  geoPT: { bg: "Португалия", en: "Portugal" },
  geoRO: { bg: "Румъния", en: "Romania" },
  geoSE: { bg: "Швеция", en: "Sweden" },
  geoSI: { bg: "Словения", en: "Slovenia" },
  geoSK: { bg: "Словакия", en: "Slovakia" },
  geoEU: { bg: "Средно за ЕС", en: "EU average" },
  geoEA: { bg: "Средно за еврозоната", en: "Euro area average" },
  // "dwellings households across the country bought in the quarter" is four
  // nouns before the verb that governs them, which English readers parse by
  // backtracking: «жилища са купили домакинствата» is ordinary Bulgarian and
  // the same order in English is a pile. The agent goes after the thing.
  // The figure tables. A row of loose cards is what most of this page was, and
  // it reads as a wall: four boxes of the same size, the same weight and the
  // same colour, with the thing that separates them in the smallest type on the
  // card. Where the figures share a subject — three purchase types, one tenure
  // split, one census — a table says what the cards were trying to.
  //
  // Every one of these is a HEADING rather than a sentence. The prose above
  // each table carries the meaning; a column head that explains is a column
  // head that wraps to three lines at 360px.
  mktColKind: { bg: "Жилище", en: "Home" },
  mktRowTotal: { bg: "Всички", en: "All" },
  mktRowNew: { bg: "Нови", en: "New" },
  mktRowExisting: { bg: "Стари", en: "Resale" },
  mktColCount: { bg: "Продадени", en: "Sold" },
  mktColAvgPaid: { bg: "Средно платено", en: "Average paid" },
  mktColTotalPaid: { bg: "Платено общо", en: "Total paid" },
  mktColWhat: { bg: "Жилища", en: "Homes" },
  mktColPrices: { bg: "Платени цени", en: "Prices paid" },
  mktColSales: { bg: "Продажби", en: "Sales" },
  mktTblYear: {
    bg: "Промяната за година в цените и продажбите, в страната и в шестте града",
    en: "A year's change in prices and sales, nationwide and in the six cities",
  },
  mktTblDeal: {
    bg: "Платеното общо, броят на жилищата и средното за едно",
    en: "The total paid, the number of homes and the average for one",
  },
  mktTblTenure: {
    bg: "Хората според това дали жилището им е тяхно или под наем",
    en: "People by whether the home they live in is their own or rented",
  },
  // §living's table. The age band is the cube's (`docs/sources/eurostat.md`
  // says why 25-34), and it is in the head because «при родителите» alone
  // reads as everybody's share.
  mktTblLiving: {
    bg: "Пренаселените жилища и 25–34-годишните при родителите си, във всяка държава от ЕС",
    en: "Overcrowded homes and people aged 25 to 34 living with their parents, in every EU member",
  },
  mktColCrowded: { bg: "Пренаселени", en: "Overcrowded" },
  mktColWithParents: {
    bg: "При родителите, на 25–\u206034\u00a0г.",
    en: "With parents, aged 25 to 34",
  },
  // §people. The three age bands are Eurostat's, and they add up to the total.
  mktColPeople: { bg: "Хора", en: "People" },
  mktOnJanFirst: { bg: "1 януари {year} г.", en: "1 January {year}" },
  mktColSince: { bg: "Промяна от {from}\u00a0г.", en: "Change since {from}" },
  mktColWorkingAge: { bg: "На 15–\u206064\u00a0г.", en: "Aged 15 to 64" },
  mktTblPeople: {
    bg: "Хората във всяка област, промяната от {from} г. и делът на 15–64-годишните",
    en: "People in every region, the change since {from} and the share aged 15 to 64",
  },
  // The chart's label names the place, because a press on the table under it
  // changes which place that is.
  mktPeopleHead: {
    bg: "Хората {in} {place} на 1 януари, по години",
    en: "People in {place} on 1 January, by year",
  },
  mktPeopleHint: {
    bg: "Натисни област, за да видиш нейната графика.",
    en: "Press a region to see its chart.",
  },
  mktKeyPeopleAll: { bg: "всички", en: "everybody" },
  mktKeyPeopleWorking: { bg: "на 15–64 г.", en: "aged 15 to 64" },
  mktKeyPeopleOld: { bg: "на 65 и повече г.", en: "aged 65 and over" },
  mktChartPeople: {
    bg: "Хората {in} {place} на 1 януари, от {from} до {to}: всички от {allFrom} до {allTo}, на 15–64 години от {wFrom} до {wTo}, на 65 и повече години от {oFrom} до {oTo}.",
    en: "People in {place} on 1 January, from {from} to {to}: everybody from {allFrom} to {allTo}, aged 15 to 64 from {wFrom} to {wTo}, aged 65 and over from {oFrom} to {oTo}.",
  },
  mktMillions: { bg: "{n} млн.", en: "{n}m" },
  // The two controls at the end of a figure's source line, and the head row
  // of its file when a column is ours (`lib/reuse.js` says why only
  // Eurostat's figures are offered as files on this page).
  // The button names what comes down and not the format: a reader who needs a
  // table has not always met a CSV.
  takeTable: { bg: "Свали таблицата", en: "Download the table" },
  mktCite: { bg: "Цитирай", en: "Cite" },
  mktCited: { bg: "Копирано", en: "Copied" },
  mktCsvOurs: {
    bg: "Наша сметка по данни на Евростат, в колоните: {cols}. Как е сметнато пише под числото на страницата.",
    en: "Our arithmetic on Eurostat's figures, by column: {cols}. How it is worked out is under the figure on the page.",
  },
  mktThousands: { bg: "{n} хил.", en: "{n}k" },
  mktColHowLive: { bg: "Как живеят", en: "How people live" },
  mktColShareOfPeople: { bg: "Дял от хората", en: "Share of people" },
  mktRowOwn: { bg: "В собствено жилище", en: "In a home they own" },
  mktRowOwnLoan: { bg: "собствено, с кредит", en: "owned, with a loan" },
  mktRowOwnNoLoan: { bg: "собствено, без кредит", en: "owned, no loan" },
  mktRowRent: { bg: "Под наем", en: "Renting" },
  mktRowRentMarket: { bg: "на пазарен наем", en: "at the market rent" },
  // «на намален наем или без наем» rather than Eurostat's «reduced price or
  // free»: what it covers is a flat from a relative, a service flat, or living
  // where nobody charges you, and a reader has to be able to place themselves
  // in the row. It is by far the larger half of renting in Bulgaria, so a table
  // that showed only the market-price half described the smaller case.
  mktRowRentReduced: {
    bg: "на намален наем или без наем",
    en: "at a reduced rent or none",
  },
  // The numbers tables under the charts. A plot shows a shape and hides every
  // value in it; twenty-one years of an index is exactly the case where a
  // reader wants ONE quarter and the chart cannot give it to them. The table is
  // also the WCAG text alternative and the thing that makes the page quotable,
  // so it carries every point rather than a sample.
  mktColPeriod: { bg: "Период", en: "Period" },

  mktOpenQuarters: {
    bg: "виж данните за всички {n} тримесечия",
    en: "read the data for all {n} quarters",
  },
  mktOpenYears: {
    bg: "виж данните за всички {n} години",
    en: "read the data for all {n} years",
  },
  // The two disclosure labels that hold METHOD rather than numbers, and both
  // are plain statements of what is inside. A summary phrased as a question
  // («Как е сметнато?») asks the reader to decide whether they have the
  // question before it tells them what the answer is about; a reader skimming
  // for the derivation is looking for the noun.
  mktHowMade: { bg: "Как е сметнато", en: "How it is worked out" },
  mktColIndex: { bg: "Платена цена, {year} г. = 100", en: "Price paid, {year} = 100" },
  // What a chart measures and in what, over the plot: an axis of bare numbers
  // says neither.
  mktTitlePer100: {
    bg: "Цената, ако през {year} г. е била 100 €",
    en: "The price, had it been €100 in {year}",
  },
  mktTitleHome100: {
    bg: "Колко струва жилище, което през {year} г. струваше 100 €",
    en: "What a home that was €100 in {year} costs",
  },
  mktTitleVolume: { bg: "Продадени жилища за три месеца", en: "Homes sold in three months" },
  mktTitleDeal: { bg: "Средно платено за едно жилище", en: "Average paid for a home" },
  mktTitleRate: {
    bg: "Средна лихва по новите жилищни кредити",
    en: "Average interest on new home loans",
  },
  mktTitleOverburden: {
    bg: "Дял на хората, които дават над 40%",
    en: "Share of people who spend over 40%",
  },
  mktTitlePeople: { bg: "Хора на 1 януари", en: "People on 1 January" },
  // What a source line cites, where one publisher is in it twice, and what a
  // link to a whole table opens.
  mktTblRateNumbers: {
    bg: "Средната лихва по новите жилищни кредити, по месеци",
    en: "Average interest on new home loans, by month",
  },
  mktOpenMonths: {
    bg: "виж данните за всички {n} месеца",
    en: "read the data for all {n} months",
  },
  mktChartRate: {
    bg: "Средната лихва по новите жилищни кредити от {from} до {to}, по месеци. Най-висока: {peak} през {peakAt}; най-ниска: {low} през {lowAt}; за {to}: {last}.",
    en: "Average interest on new home loans from {from} to {to}, by month. Highest: {peak} in {peakAt}; lowest: {low} in {lowAt}; for {to}: {last}.",
  },
  mktSrcImotNsi: { bg: "имот.bg и НСИ", en: "imot.bg and NSI" },
  // «ЕЦБ» alone, here and on `/how/`: `srcEcbMir` names the dataset, which a
  // reader of either has no use for.
  mktSrcEcb: { bg: "ЕЦБ", en: "ECB" },
  mktSrcWages: { bg: "заплатите", en: "wages" },
  mktSrcInflation: { bg: "инфлацията", en: "inflation" },
  mktSrcPrices: { bg: "цените", en: "prices" },
  mktSrcCityPrices: { bg: "цените по градове", en: "prices by city" },
  mktSrcCitySales: { bg: "продажбите по градове", en: "sales by city" },
  mktSrcCrowded: { bg: "пренаселените жилища", en: "overcrowded homes" },
  mktSrcParents: { bg: "живеещите при родителите", en: "living with parents" },
  mktStockTable: { bg: "жилищата по преброяването", en: "homes at the census" },
  mktTblByYear: { bg: "разрешените жилища по години", en: "homes permitted by year" },
  mktTblByQuarter: { bg: "разрешените жилища по тримесечия", en: "homes permitted by quarter" },
  mktColChange: { bg: "Промяна", en: "Change" },
  mktColShare: { bg: "Дял", en: "Share" },
  mktColSold: { bg: "Продадени жилища", en: "Homes sold" },
  mktColAvgNew: { bg: "Ново, средно", en: "New, average" },
  mktColAvgExisting: { bg: "Старо, средно", en: "Resale, average" },
  mktTblIndexNumbers: { bg: "Цените на жилищата по тримесечия", en: "Home prices by quarter" },
  mktTblVolumeNumbers: { bg: "Продадени жилища по тримесечия", en: "Homes sold by quarter" },
  mktTblDealNumbers: {
    bg: "Средно платено за жилище по тримесечия",
    en: "Average paid for a home by quarter",
  },
  mktTblOverburdenNumbers: {
    bg: "Дял на хората с разходи за жилище над 40% от разполагаемия доход, по години",
    en: "Share of people spending over 40% of disposable income on housing, by year",
  },
  mktTblCityNumbers: {
    bg: "Годишна промяна на цените по градове и тримесечия",
    en: "Annual price change by city and quarter",
  },
  mktTblCityDealNumbers: {
    bg: "Годишна промяна на броя сделки по градове и тримесечия",
    en: "Annual change in the number of sales by city and quarter",
  },
  // Two disclosures under one table, so each has to say which series it opens.
  // «виж числата за всички 45 тримесечия» twice over is two identical labels on
  // two different sets of figures.
  mktOpenCityPrices: {
    bg: "виж цените по градове за всички {n} тримесечия",
    en: "read the prices by city for all {n} quarters",
  },
  mktOpenCityDeals: {
    bg: "виж продажбите по градове за всички {n} тримесечия",
    en: "read the sales by city for all {n} quarters",
  },
  mktOpenDealSums: {
    bg: "виж платеното общо и броя на жилищата",
    en: "read the total paid and the number of homes",
  },
  // The charts' accessible names. Built from the payload at render, because a
  // description naming a peak or a period is a figure written into prose.
  // In euro for a home that cost €100 in the base year, the way the chart's own
  // axis is: «двеста седемдесет и две цяло шейсет и три» on its own is a number
  // read out loud and nothing told.
  mktChartIndex: {
    bg: "Колко струва жилище, което през {base} г. е струвало 100 €, по тримесечия от {from} до {to}: най-малко {low} през {lowAt}, а за {to} {last}.",
    en: "What a home that cost €100 in {base} costs, by quarter from {from} to {to}: the least was {low} in {lowAt}, and {last} for {to}.",
  },
  mktChartDeal: {
    bg: "Средно платено за жилище по тримесечия, от {from} до {to}, отделно за нови и за стари. За {to} са {new} евро за ново и {existing} евро за старо.",
    en: "Average paid for a home by quarter, {from} to {to}, new and resale apart. For {to} it is €{new} for a new home and €{existing} for a resale.",
  },
  mktChartOverburden: {
    bg: "Дял на хората, чието домакинство дава над 40% от разполагаемия си доход за жилище, по години от {from} до {to}. Най-високо {peak}% през {peakAt}, най-ниско {low}% през {lowAt}; за {to} е {last}%.",
    en: "Share of people whose household spends over 40% of its disposable income on housing, by year {from} to {to}. The highest is {peak}% in {peakAt} and the lowest {low}% in {lowAt}; for {to} it is {last}%.",
  },
  // The tint on the count chart. It marks the quarters that share the newest
  // reading's place in the year, so the sawtooth names itself: what a reader
  // sees repeating is the calendar, and the marked columns are the ones the
  // year-on-year figure actually compares.
  mktKeySeason: { bg: "същото тримесечие всяка година", en: "the same quarter each year" },
  // The census bar. Two counts and the share between them, said once for a
  // reader who cannot see the drawing.
  mktChartStock: {
    bg: "Жилищата при преброяването: {occupied} обитавани и {unoccupied} необитавани, или {share}% от всички.",
    en: "Homes at the census: {occupied} occupied and {unoccupied} unoccupied, which is {share}% of them all.",
  },
  mktStockOccupied: { bg: "обитавани", en: "occupied" },
  mktStockUnoccupied: { bg: "необитавани", en: "unoccupied" },
  // The two columns of the price index's numbers table.
  mktKeyHomes: { bg: "жилищата", en: "homes" },
  mktKeyHomesReal: {
    bg: "жилищата без общото поскъпване",
    en: "homes without the general rise",
  },
  // The EU table's switch between two measures of the price. Each says what it
  // counts in words that need no paragraph: the price as it was paid, and the
  // price with the rise in everything else taken
  // out. **Not «без инфлацията»**: on this site inflation is the HICP, and
  // Eurostat deflate this index by another count that has risen faster, so a key
  // naming the reader's own figure invites them to find a discrepancy.
  mktKeyNominal: { bg: "поскъпване", en: "price rise" },
  mktKeyReal: {
    bg: "спрямо всичко останало",
    en: "against everything else",
  },
  mktRealBy: {
    bg: "Тук Евростат мери всичко останало по друг начин и числото не е инфлацията от другите ни страници.",
    en: "Here Eurostat measures everything else another way, so it is not the inflation on our other pages.",
  },
  mktColIndexReal: {
    bg: "Без общото поскъпване, {year} г. = 100",
    en: "Without general price growth, {year} = 100",
  },
  mktColFlag: { bg: "Бележка", en: "Note" },
  // Eurostat mark their own numbers and the letters mean nothing to a reader
  // alone. Printed only for the letters a series actually carries — a key
  // naming a marker that is nowhere on the chart is a question nobody can
  // answer.
  //
  // Each says what the letter MEANS for the number under it, rather than
  // naming it. «b — прекъсване в реда» is what a statistical release calls a
  // break and it tells a reader nothing about what to do with the figure;
  // «оттук нататък се мери по друг начин» tells them the two halves of the line
  // are not one measurement, which is the only reason the mark is drawn.
  // The key for the ring on the fixation share's lowest reading.
  crdKeyTrough: {
    bg: "най-ниското ниво досега",
    en: "the lowest level so far",
  },
  // The key for the dotted rules a chart draws where Eurostat flagged a break
  // in their own series. `mktFlagB` next to it is the same fact for a TABLE
  // cell, where the letter is what a reader is looking at; on the picture there
  // is no letter, only a rule, so the key names the rule instead.
  //
  // These two carry the `mkt` prefix and are read by /market/ AND /how/, whose
  // unemployment series Eurostat flag at a month of their own. One wording for
  // one publisher's mark, because a reader who learns it on one page has
  // learnt it — and the prefix keeps them inside `verify_copy.mjs`'s check that
  // no flag copy names a period.
  mktKeyBreak: {
    bg: "оттук се мери по друг начин",
    en: "measured a different way from here",
  },
  mktFlagB: {
    bg: "b: оттук нататък се мери по друг начин",
    en: "b: measured a different way from here on",
  },
  mktFlagE: { bg: "e: приблизителна оценка", en: "e: an estimate" },
  mktFlagP: { bg: "p: още не е окончателно", en: "p: not final yet" },
  mktFlagD: { bg: "d: тук броят по друго правило", en: "d: counted by a different rule here" },
  mktFlagsLead: { bg: "Бележките са на Евростат:", en: "The notes are Eurostat's:" },

  mktColBorrowed: { bg: "Дял по ръста на кредитите", en: "Share by growth in lending" },
  mktColBorrowedGross: { bg: "Дял по новите кредити", en: "Share by new lending" },
  mktTblBorrowedNumbers: {
    bg: "Каква част от платеното за жилища е от кредит, по години",
    en: "How much of what is paid for homes is borrowed, by year",
  },
  mktBarLoan: { bg: "от кредит", en: "borrowed" },
  mktBarMaybe: { bg: "зависи как се брои", en: "depends on the count" },
  mktBarOwn: { bg: "останалото", en: "the rest" },
  mktBarAria: {
    bg: "На всеки 100 €, платени за жилища през {period} г., се падат между {low} и {high} жилищни кредити.",
    en: "For every €100 paid for homes in {period} there were between {low} and {high} of home loans.",
  },
  mktKeyNew: { bg: "ново", en: "new" },
  mktKeyExisting: { bg: "старо", en: "resale" },

  // The link to one figure, beside the link to its table, because the table
  // does not land where a reader expects. Eurostat's table view opens with all
  // of a dataset's units at once — `prc_hpi_hsnq` carries a count, two indices
  // and three rates — so a reader following «16 227 · Евростат» arrives at a
  // table showing −19.8 for the same country and quarter, which is the
  // quarter-on-quarter rate. That is one click from the page's whole argument
  // to a figure that contradicts it. The query link returns this number and
  // nothing else.
  mktSrcQuery: { bg: "точно това число", en: "this exact figure" },
  // The charts' accessible names. Built from the payload at render, because a
  // description naming a peak or a period is a figure written into prose.
  mktChartVolume: {
    bg: "Продадени жилища от {from} до {to}, по тримесечия. Най-много са {peak} през {peakAt}, а през {to} са {last}.",
    en: "Homes sold from {from} to {to}, by quarter. The highest is {peak} in {peakAt}; in {to} it is {last}.",
  },

  // The cross-city table's first column, and a city page's comparison table's.
  mktColCity: { bg: "Град", en: "City" },
  // The name a screen reader gives a price in that table: the price is a link
  // to where it was asked, and a bare figure says neither.
  mktPriceAt: { bg: "{price} в имот.bg, {city}", en: "{price} on imot.bg, {city}" },

  // The cross-city affordability table. Every figure in it is a slot: the
  // window's two ends, the counts, the movers and the spread all come out of
  // `view/market.js#marketCityAffordability` at render, because each of them is
  // a claim the next имот.bg archive read or the next НСИ quarter can falsify
  // and nothing recomputes prose.
  mktAffordCol: { bg: "Град", en: "City" },
  // A year as a column head, in the numbers tables and under the cross-city
  // table's change column. One key rather than one per year: two keys carrying
  // the same string are two places for a year format to drift.
  mktAffordKeyYear: { bg: "{year} г.", en: "{year}" },
  // The cross-city table. The fetch date is in the caption because each row's
  // own date is the page's, not the day we read it. No full stop after {d}:
  // «3.12.2026 г.» already ends on one.
  mktM2Tbl: { bg: "Цена на кв. м по градове", en: "Price per m² by city" },
  mktM2Caption: {
    bg: "Обявени цени в имот.bg към {d}",
    en: "Asking prices on imot.bg on {d}",
  },
  mktM2ColPrice: { bg: "Обявена цена на кв.\u00a0м", en: "Asking price per\u00a0m²" },
  mktM2ColChange: { bg: "Спрямо {year}\u00a0г.", en: "Since {year}" },
  mktM2ColYears: {
    bg: "Години заплата за {m}\u00a0кв.\u00a0м",
    en: "Years of pay for {m}\u00a0m²",
  },
  mktAffordOpenYears: {
    bg: "виж всичките {n} години за всеки град",
    en: "read all {n} years for every city",
  },
  mktAffordTblYears: {
    bg: "Години заплата за едно жилище, по градове и години",
    en: "Years of pay for one home, by city and year",
  },
  mktAffordCaption: {
    bg: "Години средна заплата на ръка за едно жилище",
    en: "Years of average take-home pay for one home",
  },
  // The области with no row, in one sentence for all of them. It names what is
  // missing — enough districts at the year this table starts — and not why
  // имот.bg do not carry one: «не публикуват цени за Смолян» is false, they
  // publish this year's, and «архивът им не стига дотам» is a claim about their
  // archive rather than about what we read out of it.
  mktAffordNoRow: {
    bg: "{places} ги няма в таблицата: за {year} г. там няма достатъчно квартали с цена, за да се сравни с днешната.",
    en: "{places} are not in the table: for {year} too few districts there have a price to compare today's with.",
  },
  // НСИ's name, for a caption that is otherwise Bulgarian. A Latin "NSI" inside
  // Bulgarian caption text is the defect `srcEurostat` exists to prevent.
  srcNsi: { bg: "НСИ", en: "NSI" },
  // The two publishers the strip never names, because no card on it cites
  // them: имот.bg is Latin in both languages, and ДВ has an English name worth
  // spelling out for a reader who has never met it.
  howSrcImot: { bg: "имот.bg", en: "imot.bg" },
  // What goes in `howSrc`'s `{p}` slot for the four payroll figures. ДВ cannot
  // be linked per issue — their permalinks are built from a session-side id the
  // issue number does not yield — so P9 says the caption carries the instrument
  // itself, and an issue plus its date is what ДВ's own archive is searched by.
  // A year identifies no act: every one of the four figures is set by a
  // different statute promulgated in a different issue of the same year.
  howSrcDvIssue: { bg: "бр. {issue} от {date}", en: "issue {issue} of {date}" },
  howSrcDv: { bg: "Държавен вестник", en: "the State Gazette" },
  // The contribution rates, which no one issue of the gazette prints
  // (docs/sources/legislative.md): the tile's name for them, and a caption's.
  howSrcContrib: {
    bg: "Кодекс за социално осигуряване, Закон за здравното осигуряване",
    en: "Social Insurance Code, Health Insurance Act",
  },
  howSrcContribK: { bg: "КСО, ЗЗО", en: "Social Insurance Code, Health Insurance Act" },
  // The Eurostat disclosure obligation, on the two surfaces that carry the
  // figures it applies to: the modelled ladder, the €/m² median across
  // имот.bg's districts for one city, and the change since that city's baseline
  // year built on it. The link goes to the sources document, which carries the
  // full text and the non-responsibility wording.
  oursNote: {
    bg: "Това число е наше, а не на институцията под него. Сметнато е от публикуваните ѝ данни.",
    en: "This figure is ours rather than the publisher's below it. It is worked out from their published data.",
  },
  oursMoreK: { bg: "Как и защо", en: "How, and why" },
  // Under a figure of ours, in `howSrc`'s `{s}` slot, where every other card
  // puts a publisher's name. Eurostat's terms permit derivation on condition it
  // is disclosed, and Σ over the thirteen divisions is a figure Eurostat never
  // printed — «Евростат» in that slot on a card beside their own all-items rate
  // hands them a number 1.3 pp from the one they published, in their own voice,
  // on the page whose whole claim is that a reader can tell whose figure is
  // whose. The inputs are still theirs and the caption still says so.
  howSrcOurSum: {
    bg: "наша сметка от числата на Евростат",
    en: "our sum over Eurostat's figures",
  },
  // What each route out gives a reader who has read the figures. The link text
  // alone answers "where does this go" and not "why would I", and the two
  // destinations answer different questions — one puts the reader's own numbers
  // against these, the other carries the same country at a different subject.
  howToCalculatorK: { bg: "Сметни своята инфлация", en: "Work out your own inflation" },
  // «разходите и заплатата си», not «своите разходи и своята заплата»: a
  // possessive standing before the noun is the English shape carried across,
  // and one clitic covers both nouns, as it would be said out loud.
  howToCalculatorSub: {
    bg: "с разходите и заплатата си, тук в браузъра",
    en: "with your own spending and pay, here in the browser",
  },
  howToMarketK: { bg: "Пазарът на жилища", en: "The property market" },
  howToMarketSub: {
    bg: "колко жилища се продават и на какви цени",
    en: "how many homes are sold and for how much",
  },

  // --- Sharing -------------------------------------------------------------
  //
  // EVERY CLAIM BELOW IS IN THE FIRST PERSON, AND THAT IS THE ONE RULE THIS
  // BLOCK HAS.
  //
  // The rest of the app says «ти» because it is talking to the reader. These
  // sentences are spoken BY the reader TO somebody who has never opened the
  // site, so «твоята кошница поскъпна» arrives in a stranger's chat addressing
  // the wrong person. The reader is the author here, not the audience.
  //
  // The invitation is the deliberate exception and is checked for being one:
  // «Сметни своята» is aimed at whoever is reading, and it is what turns a
  // statement into a reason to open the site.
  //
  // Nothing here carries a € amount, and that is a privacy boundary rather
  // than a stylistic one: `mirror.js#extraPerMonth` is salary × r/(100+r), so
  // a euro figure printed beside the rate it came from publishes the sender's
  // pay to everyone the message reaches (docs/principles.md P2, and
  // `view/share.js#sharePayload` is where the rule is made unexpressible rather than
  // merely asserted).
  //
  // A noun phrase, never «поскъпна с {p}%»: a basket weighted onto the groups
  // that are FALLING makes the figure negative, and the verb then contradicts
  // its own number. The comparative closing clause survives either sign — if
  // both fell and mine fell further, «при мен е по-евтино» is still what
  // happened.
  shareWindowY1: { bg: "за последните 12 месеца", en: "over the past 12 months" },
  shareWindowSince: { bg: "от {y} г. насам", en: "since {y}" },
  // THE SECOND FIGURE IS A BASKET, AND EVERY SURFACE HAS TO CALL IT ONE.
  //
  // It is `officialInflation`, the thirteen published divisions under
  // Eurostat's own weights, and NOT the all-items rate Eurostat publishes: the
  // two part by whole points around the December chain link and during a flash.
  // «средната за България» alone reads as the headline rate, and in a chat
  // there is no link beside it to check against.
  //
  // A question and two figures, because it is a message to a friend. The verb
  // is in the question and never beside a figure, so a basket whose groups are
  // FALLING does not print «поскъпна с −1,2%».
  shareLineMine: {
    bg: "Колко поскъпна животът {w}? При мен {p}%, при средната кошница за България {o}%.",
    en: "How much did the cost of living go up {w}? For me {p}%, for the average Bulgarian basket {o}%.",
  },
  // ONE rate, because before a basket is described the two are the same number
  // and the sentence above would print it twice. The four chips still say «при
  // мен»: clicking one is a claim somebody makes, arriving is not.
  shareLineNoBasket: {
    bg: "Колко поскъпна животът {w}? При средната кошница за България: {o}%.",
    en: "How much did the cost of living go up {w}? For the average Bulgarian basket: {o}%.",
  },
  // The full address, not the bare domain: this is the one surface that CAN
  // carry a link, and P9 asks a format to scale verifiability down only where
  // it physically cannot. The image, which cannot, falls back to `shareCardCta`
  // below and the domain in plain text.
  shareCta: { bg: "А при теб? {u}", en: "What about you? {u}" },

  // --- The generated image -------------------------------------------------
  //
  // Read by a stranger, at a glance, with no link to click — so the source
  // name, the period and the domain are on the picture itself (P9).
  shareCardKicker: { bg: "моята кошница · {w}", en: "my basket · {w}" },
  // What the picture is of when the sender has not described a basket. The
  // kicker names the figure below it, so it has to change with the figure's
  // owner — a card headed «моята кошница» over the country's number says the
  // one thing the sentence beside it is being rewritten to stop saying.
  shareCardKickerOfficial: {
    bg: "средната кошница за България · {w}",
    en: "the average Bulgarian basket · {w}",
  },
  shareCardMine: { bg: "моята кошница", en: "my basket" },
  // The bar label, under the same rule as the sentences above: it names a
  // basket because that is what the figure beside it is.
  shareCardAverage: { bg: "средната кошница за България", en: "the average Bulgarian basket" },
  // The same three verdicts the results card states in the second person. They
  // are written out again rather than shared with `m-verdict` because the
  // person changes; keeping the wording otherwise identical is what stops the
  // image and the screen it came from reading as two different judgements.
  shareCardVerdictDearer: {
    bg: "При мен поскъпването е над средното.",
    en: "For me prices rose by more than the average.",
  },
  shareCardVerdictCheaper: {
    bg: "При мен поскъпването е под средното.",
    en: "For me prices rose by less than the average.",
  },
  shareCardVerdictClose: {
    bg: "При мен поскъпването е почти колкото средното.",
    en: "For me prices rose about as much as the average.",
  },
  // The fourth state, and not a verdict: with no basket described there are not
  // two things to compare, so the line is the invitation instead. No em dash
  // on the card, for the reason `shareCardTop` gives below.
  shareCardVerdictNoBasket: { bg: "А при теб колко е?", en: "What is yours?" },
  // One group's name, and no figure: a share of the total is a second number to
  // work out, on a picture read at a glance.
  //
  // **No string drawn onto the card may contain an em dash.** «—» is what
  // `format.js` returns for a value it cannot render, and the card leaves the
  // device, so the dash the card cannot use is the dash the check looks for
  // (`verify_copy.mjs` §"every line on the share card is filled in"). The colon
  // spares {c}, a group's name, from agreeing with the verb.
  shareCardTop: { bg: "Най-много го вдигна: {c}", en: "What pushed it up most: {c}" },
  // The same row where its contribution is negative: `ranked[0]` is the largest,
  // and where every division has fallen that is the least negative one.
  shareCardTopDown: { bg: "Най-много го смъкна: {c}", en: "What pulled it down most: {c}" },
  // THE PICTURE HAS TO NAME WHAT ITS BIGGEST OBJECT COUNTS. The card is read by
  // a stranger in a chat window with nothing else on screen, and the largest
  // thing on it is a numeral: «6,5» over a kicker naming a basket, two bars and
  // a verdict about what is dearer. Between them those imply a price rise and
  // none of them says one, so the word arrives here, on the line that already
  // carries the publisher and the period P9 asks for.
  //
  // A noun, never «поскъпна с». A basket weighted onto the divisions that are
  // FALLING makes the figure negative, and a verb then contradicts its own
  // number — the same rule the sentences above this block are written under.
  // «Инфлация» survives either sign, which is why it and not «поскъпване».
  shareCardSource: {
    bg: "Инфлация по данни на Евростат, {d}",
    en: "Inflation from Eurostat data, {d}",
  },
  shareCardCta: { bg: "сметни своята на {u}", en: "work out yours at {u}" },

  // --- The share block in the results card ---------------------------------
  //
  // These three ARE the app talking to the reader, and are in the second
  // person on purpose.
  shareHead: { bg: "Сподели числото си", en: "Share your number" },
  // The block renders the picture rather than describing it, and this line is
  // why: a product whose claim is that a reader's figures stay on their device
  // should show the whole of what leaves it, not put it behind a button.
  shareNote: {
    bg: "Тръгват само тези думи и картинката. Заплата, наем и спестявания не са в тях.",
    en: "Only these words and the picture go. Salary, rent and savings are not in them.",
  },
  shareWait: {
    bg: "Картинката ще е готова, щом числата се заредят.",
    en: "The picture is ready once the figures load.",
  },
  // The button hands the picture to the OS share sheet, whose destinations are
  // social apps and group chats, so the label names the act rather than the
  // transport: a word like «изпрати» / "send" promises one named recipient that
  // the sheet never asks for. The two buttons beside it name their own outcome
  // the same way — copy the text, download the picture.
  shareSend: { bg: "Сподели", en: "Share" },
  shareCopy: { bg: "Копирай текста", en: "Copy the text" },
  shareCopied: { bg: "Копирано", en: "Copied" },
  shareDownload: { bg: "Свали картинката", en: "Download the image" },
  // The chat links, shown where the browser has no share sheet — which is most
  // desktops, and where a reader was previously left with copy and download.
  //
  // **The note says what does NOT travel, and that is the whole reason it is
  // here.** A `viber://`, `t.me` or `wa.me` address carries text and cannot
  // attach a file, so the picture the block is showing stays behind. The block
  // claims to render the whole of what leaves (`shareNote` below); three links
  // that looked like the button beside them while sending half of it would make
  // that claim false on the surface it is written on. Naming the absence is the
  // same move `shareNote` makes about the salary.
  //
  // «Изпрати» here where `shareSend` above deliberately avoids it: the share
  // sheet asks for no recipient, so «изпрати» would promise one it never
  // requests. Each of these three opens its app on a chat picker, so one named
  // recipient is exactly what the reader is about to choose.
  shareChatNote: {
    bg: "Прати само изречението, без картинката:",
    en: "Send the sentence alone, without the picture:",
  },
  shareChatViber: { bg: "във Viber", en: "Viber" },
  shareChatTelegram: { bg: "в Telegram", en: "Telegram" },
  shareChatWhatsApp: { bg: "в WhatsApp", en: "WhatsApp" },
  // The alt text describes the picture, so it names the second figure the way
  // the picture does. A screen-reader user is the one reader who gets this
  // sentence INSTEAD of the bars, not alongside them.
  shareCardAlt: {
    bg: "Картинка за споделяне: моята кошница {p}% срещу средната кошница за България {o}%.",
    en: "Share image: my basket {p}% against the average Bulgarian basket {o}%.",
  },

  // ---- /credit/ -----------------------------------------------------------
  // Labels, not sentences: the page writes its own prose and these are the
  // strings passed as values into snippets. Each names WHAT IS COUNTED — «нов
  // бизнес», never «пазарът» — because a label that interprets is the cheapest
  // place for a view to get onto a page that must not carry one. The page
  // TITLE is not here: it lives in the two `index.html` entries, which is where
  // a crawler and an unfurler read it from.
  creditTagline: { bg: "кредитите", en: "borrowing" },
  // The headline. «плаваща» is the word a Bulgarian uses out loud; the bucket
  // it names also holds one-year fixations, and the sentence under the figure
  // says so rather than the label carrying the caveat into eight lines at
  // 360px.
  crdKFloating: {
    bg: "от парите по новите жилищни кредити са с лихва, която може да се промени още през първата година",
    en: "of the money in new home loans is at a rate that can change within the first year",
  },
  // Of new HOME lending, and against a loan for a purchase made now: «купено
  // ново жилище» reads as a newly built one.
  crdKReneg: {
    bg: "от парите по новите жилищни кредити всъщност са по стари, за които е договорена нова лихва",
    en: "of the money in new home loans is old loans that agreed a new rate",
  },
  // The fixation table. The label names the box for a reader who lands on it
  // by keyboard, so it says what the rows ARE rather than repeating the heading.
  crdTblFixation: {
    bg: "новите жилищни кредити според това за колко време е фиксирана лихвата",
    en: "new home loans by how long the rate is fixed for",
  },
  crdColFixation: { bg: "Лихвата е фиксирана за", en: "Rate fixed for" },
  crdColShare: { bg: "Дял от новите кредити", en: "Share of new loans" },
  crdColRate: { bg: "Средна лихва", en: "Average rate" },
  crdFixUpTo1y: {
    bg: "до 1 година или изобщо не е фиксирана",
    en: "up to 1 year, or not fixed at all",
  },
  crdFix1to5: { bg: "над 1 до 5 години", en: "over 1 and up to 5 years" },
  crdFix5to10: { bg: "над 5 до 10 години", en: "over 5 and up to 10 years" },
  crdFixOver10: { bg: "над 10 години", en: "over 10 years" },
  crdNoLending: { bg: "никой не е взел такъв", en: "nobody took one" },
  // A rate resting on a loan or two. Printed, it reads as the price of fixing.
  crdFixThin: { bg: "почти никой не е взел такъв", en: "almost nobody took one" },
  // The limits table. Three are БНБ's and the fourth is ours, and the two
  // captions have to differ — a reader who takes our line for the regulator's
  // has been told the law says something it does not.
  crdWhoseBnb: { bg: "БНБ", en: "BNB" },
  // The five products, dearest first. Each names the MOMENT the rate starts
  // applying rather than the product — «кредитна карта» is not what costs 21%,
  // the balance carried past the interest-free period is.
  crdPCard: {
    bg: "кредитна карта, ако не върнеш парите до края на гратисния период",
    en: "a credit card, on what is not paid back by the end of the interest-free period",
  },
  // «нов» because the table of what is owed prints the rate on the consumer
  // loans already running, which is a different rate.
  crdPConsumer: { bg: "нов потребителски кредит", en: "a new consumer loan" },
  crdPOverdraft: {
    bg: "овърдрафт: излизаш на минус по сметката си",
    en: "an overdraft: spending below zero in your account",
  },
  crdPDepositTerm: {
    bg: "срочен депозит: това банката плаща на теб",
    en: "a term deposit: this is what the bank pays you",
  },
  crdPDepositOvernight: {
    bg: "пари по разплащателна сметка: и това банката го плаща на теб",
    en: "money in a current account: the bank pays this too",
  },
  crdWhoseEcb: { bg: "ЕЦБ", en: "ECB" },

  // ---- /credit/ · the rates at a glance -------------------------------------
  // The table under the lede. Its rows reuse the cards' own labels, so the one
  // new label is the consumer ГПР, which no card shows.
  crdGlanceHead: { bg: "Какви са лихвите сега", en: "What the rates are now" },
  crdGlanceCaption: {
    bg: "Лихви по кредити и депозити в България. Свалени от нас на {d}",
    en: "Interest rates on loans and deposits in Bulgaria. We fetched them on {d}",
  },
  crdGlanceConsumerAprc: {
    bg: "ГПР по новите потребителски кредити",
    en: "APRC on new consumer loans",
  },
  // The rate the calculator starts from, said to be an average: read bare it
  // is the rate a reader expects to be offered.
  crdKAar: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average rate on new home loans",
  },
  crdKAprc: {
    bg: "ГПР: същите кредити заедно с таксите на банката",
    en: "APRC: the same loans with the bank's fees",
  },
  crdKStock: {
    bg: "средна лихва по жилищните кредити, които хората вече изплащат",
    en: "average rate on the home loans people are already repaying",
  },
  crdGlanceColWhat: { bg: "Какво", en: "What" },
  crdGlanceColRate: { bg: "На година", en: "A year" },
  crdGlanceColSource: { bg: "Период и източник", en: "Period and source" },

  // ---- /credit/ · the loan calculator --------------------------------------
  // The reader's own loan, at the top of the page. Each sentence describes
  // their arithmetic and none says what to do about it (P6); which side of a
  // line a figure is on is the view's state, so no sentence here carries one.
  crdAskK: { bg: "Какво да сметнем", en: "What to work out" },
  crdAmountK: { bg: "Сума на кредита", en: "Loan amount" },
  crdPaymentK: { bg: "Вноска, която можеш да плащаш", en: "Monthly payment you can afford" },
  // Two or three words each, and the reason a box is worth filling in one line
  // over them: a label that carries its own reason is read as one long name.
  crdNetK: { bg: "Доход на ръка", en: "Take-home income" },
  crdPriceK: { bg: "Цена на жилището", en: "Price of the home" },
  crdMorePay: {
    bg: "Ако искаш, напиши и дохода си: ще видиш каква част от него отива за вноската. С цената на жилището ще видиш колко свои пари иска банката.",
    en: "Optional. Your income shows how much of it the payment takes, and the price shows how much of your own money the bank wants.",
  },
  crdMoreBorrow: {
    bg: "Ако искаш, напиши и цената на жилището: ще видиш колко свои пари иска банката.",
    en: "Optional. The price shows how much of your own money the bank wants.",
  },
  crdNetInstead: {
    bg: "Смятаме, че за вноската отиват {cap}% от него. Ако знаеш каква вноска можеш да плащаш, напиши направо нея.",
    en: "We use a payment of {cap}% of it. If you already know the payment, type that instead.",
  },
  crdRateSrc: {
    bg: "Средната лихва за жилищен кредит през {p}",
    en: "The average on a home loan in {p}.",
  },
  // The box is filled with a home loan's average, and somebody borrowing for a
  // car would take the payment under it for theirs.
  crdRateConsumer: { bg: "За потребителски кредит", en: "On a consumer loan the" },
  crdRateConsumerIs: { bg: "средната е {pct}%", en: "average is {pct}%" },
  crdRateWhich: { bg: "Коя лихва да напиша?", en: "Which rate do I type?" },
  // Which of an offer's two numbers belongs in the box. The published average
  // as a contract writes it is on the receipt (`crdRowRatePub`), since the two
  // kinds are worked differently (`mirror.js#monthlyRate`). The ГПР is called
  // the bigger one «обикновено» and not always: it averages every rate the
  // contract states, so an offer that opens dearer than it goes on can have a
  // ГПР under its first rate.
  crdRateOffer: {
    bg: "В офертата на банката има два процента. Тук напиши лихвата. Другият, ГПР, е с таксите по кредита и обикновено е по-голям.",
    en: "A bank's offer carries two percentages. Type the interest rate here. The other one, the APRC, counts the loan's fees too and is usually bigger.",
  },
  crdRateNominal: {
    bg: "Смятаме като банката: всеки месец се плаща една дванадесета от годишната лихва. Ако твоята банка брои дните в месеца, сумите ѝ ще са малко по-различни.",
    en: "We work it as the bank does: each month you pay a twelfth of the yearly rate. If your bank counts the days in the month, its sums will differ slightly.",
  },
  crdRateBack: { bg: "Върни средната лихва, {pct}%", en: "Back to the average rate, {pct}%" },
  crdRateNone: {
    bg: "Средната лихва не се зареди. Напиши лихвата, която ти предлагат.",
    en: "The average rate did not load. Type the rate you were offered.",
  },
  crdRateUnread: {
    bg: "Тук трябва лихва в проценти, например 3,5.",
    en: "A rate in per cent goes here, for example 3.5.",
  },
  crdWaitAmount: {
    bg: "Напиши сумата на кредита и тук ще видиш колко ще плащаш на месец и общо.",
    en: "Type the loan amount and what you pay a month, and in all, appears here.",
  },
  crdWaitPayment: {
    bg: "Напиши дохода си на ръка и тук ще видиш колко голям кредит можеш да вземеш.",
    en: "Type your take-home income and how much you can borrow appears here.",
  },
  crdWaitRate: {
    bg: "Напиши лихвата и тук ще видиш сметката.",
    en: "Type the rate and the sums appear here.",
  },
  crdPayK: { bg: "на месец за {t} г.", en: "a month over {t} years" },
  crdBorrowK: {
    bg: "кредит, ако плащаш {pay} на месец за {t} г.",
    en: "the loan that {pay} a month repays over {t} years",
  },
  // Worked back from pay at this site's own line, and the label says so.
  crdBorrowNetK: {
    bg: "кредит, ако плащаш {cap}% от дохода си, {pay} на месец, за {t} г.",
    en: "the loan that {cap}% of your pay, {pay} a month, repays over {t} years",
  },
  // The worked example, on the page until a figure is typed. It names the home,
  // the price and whose arithmetic the price is before it gives a payment.
  crdEgK: { bg: "Пример:", en: "Example:" },
  crdEgPay: {
    bg: "кредит от {loan} € за жилище на средна цена",
    en: "a loan of €{loan} on the average home",
  },
  crdEgBorrow: { bg: "вноска от {pay} на месец", en: "a payment of {pay} a month" },
  crdEgWhence: { bg: "Жилищата, продадени през {p},", en: "Homes sold in {p}" },
  crdEgPrice: { bg: "са стрували средно {price}", en: "cost {price} on average" },
  crdEgOurs: {
    bg: "(наша сметка от данни на Евростат). {down}% от цената трябва да са твои пари, БНБ не допуска по-малко.",
    en: "(our arithmetic from Eurostat data). {down}% of the price has to be your own money, the least the central bank (BNB) allows.",
  },
  crdEgYours: { bg: "Напиши своята сума", en: "Type your own figure" },
  crdEgNeeds: {
    bg: "Горе е само пример. Напиши своята сума и тук ще видиш какво значи тя за теб.",
    en: "That is the example. Type your own figure and what it means for you appears here.",
  },
  // Why the bank's own monthly number is the bigger one, with no figure for
  // the extras: nobody publishes one (docs/math.md).
  crdBankMore: {
    bg: "В банката ще ти кажат по-голяма месечна сума: към вноската се добавят застраховката на жилището, често и застраховка „Живот“, и таксата за сметката. Никой не публикува колко са.",
    en: "The bank will quote a bigger monthly sum: home insurance comes on top, often life insurance too, and the account fee. Nobody publishes how much they are.",
  },
  crdRiseNote: {
    bg: "Същият кредит с по-висока лихва до края. Това е сметка, а не прогноза.",
    en: "The same loan at a higher rate to the end. Arithmetic, not a forecast.",
  },
  crdRiseShare: {
    bg: "са с лихва, която може да се промени още през първата година.",
    en: "is at a rate that can change within the first year.",
  },
  crdRiseOf: { bg: "от парите по новите жилищни кредити", en: "of the money in new home loans" },
  crdRiseNow: { bg: "сега", en: "now" },
  crdRiseMore: {
    bg: "+{more} на месец, +{all} за целия срок",
    en: "+{more} a month, +{all} over the whole term",
  },
  crdTermCut: {
    bg: "Максималният срок по правилата на БНБ е {max} години, затова сметката е за {max}.",
    en: "BNB's rules set the longest term at {max} years, so the sums are for {max}.",
  },
  // A variable rate moves, so the payment and the total are what the loan
  // costs if the rate holds, and the caption says so above the figures.
  crdReceipt: {
    bg: "Ред по ред, ако лихвата не се промени",
    en: "Line by line, if the rate does not change",
  },
  crdColLine: { bg: "Ред", en: "Line" },
  crdRowLoan: { bg: "Кредит", en: "Loan" },
  crdRowTerm: { bg: "Срок", en: "Term" },
  crdRowTermV: { bg: "{t} г., {n} вноски", en: "{t} years, {n} payments" },
  crdRowRatePub: {
    bg: "Средна лихва за {p}",
    en: "Average rate for {p}",
  },
  crdRowRateOwn: { bg: "Лихвата по твоя договор", en: "Your contract's rate" },
  crdRowPayment: { bg: "Месечна вноска", en: "Monthly payment" },
  crdRowInterest: { bg: "Лихва за целия срок", en: "Interest over the whole term" },
  crdRowTotal: { bg: "Връщаш общо", en: "You repay in all" },
  crdChartSplit: {
    bg: "Вноските за всяка година, разделени на лихва и връщане на самия кредит.",
    en: "Each year's payments, split into interest and the loan itself.",
  },
  crdSplitYear: {
    bg: "Година {y}: {i} € лихва, {p} € от самия кредит.",
    en: "Year {y}: €{i} interest, €{p} off the loan itself.",
  },
  crdYearN: { bg: "година {y}", en: "year {y}" },
  crdSplitEnd: { bg: "{i} € лихва", en: "€{i} interest" },
  crdKeyInterest: { bg: "лихва", en: "interest" },
  crdKeyPrincipal: { bg: "връщане на самия кредит", en: "paying off the loan itself" },
  crdOverCeiling: {
    bg: "Това е и над {dsti}%, които БНБ допуска.",
    en: "That is over the {dsti}% BNB allows too.",
  },
  crdMeter: {
    bg: "Вноската е {s}% от дохода на ръка. Нашата граница е {cap}%, а БНБ допуска до {dsti}%.",
    en: "The payment is {s}% of take-home income. Our line is {cap}%, and BNB allows up to {dsti}%.",
  },
  crdMeterLine: { bg: "граница {cap}%", en: "line {cap}%" },
  crdMeterBnb: { bg: "БНБ {dsti}%", en: "BNB {dsti}%" },
  // БНБ's ceiling is on everything the borrower repays, so the payment on this
  // loan alone is not what they hold against it.
  crdOtherLoans: {
    bg: "Ако имаш и друг кредит, БНБ брои и неговата вноска.",
    en: "If you have another loan, BNB counts its payment too.",
  },
  crdLtv: {
    bg: "Кредитът е {ltv}% от цената, а твоите пари (самоучастието) са {down} €. БНБ допуска кредит до {max}% от оценката, която банката прави на жилището. Ако тя е колкото цената, трябва да имаш поне {min} € свои.",
    en: "The loan is {ltv}% of the price and your own money (the down payment) is €{down}. The central bank (BNB) allows up to {max}% of the bank's own valuation of the home. If that matches the price, at least €{min} has to be your own.",
  },
  crdLtvOver: { bg: "Не ти достигат {gap} €.", en: "You are €{gap} short." },
  crdLtvAt: { bg: "Твоите са точно толкова.", en: "Yours is exactly that." },
  // Past the price there is no down payment to be short of: the reader can
  // borrow more than this home costs, and a gap in red says the opposite.
  crdLoanOverPrice: {
    bg: "Кредитът е по-голям от цената на жилището. За жилище от {price} € банката може да даде най-много {most} €, а поне {min} € трябва да са твои.",
    en: "The loan is more than the home costs. On a home at €{price} a bank may lend at most €{most}, and at least €{min} is your own money.",
  },

  // ---- /credit/ · what the bank asks for ------------------------------------
  // Three rules and one measurement, each said of the reader's own money.
  // A БНБ rule with a day ahead, beside the figure it replaces.
  crdSoon: { bg: "става {v} от {date}", en: "becomes {v} from {date}" },
  crdSoonDown: { bg: "{pct}% ({on100k})", en: "{pct}% ({on100k})" },
  crdKDown: {
    bg: "поне толкова от цената трябва да са твои пари: {on100k} при жилище за 100 000 €",
    en: "of the price, at least, is your own money: {on100k} on a €100,000 home",
  },
  crdKDsti: {
    bg: "най-много толкова от дохода ти на ръка може да отива за вноските по всичките ти кредити",
    en: "of take-home income, at most, may go to the payments on all your loans",
  },
  crdYears: { bg: "{n} г.", en: "{n} years" },
  crdKTerm: { bg: "най-дългият срок", en: "the longest term" },
  // Beside every БНБ series older than the changeover, which БНБ restated.
  crdBeforeEuro: {
    bg: "Сумите отпреди 2026 г. са превърнати в евро от БНБ.",
    en: "Sums from before 2026 were converted into euro by BNB.",
  },
  crdStockSaid: {
    bg: "През {from} хората са плащали по жилищните си кредити средно {a}% лихва, а сега {b}%",
    en: "In {from} people paid {a}% on average on their home loans, now {b}%",
  },

  // ---- /credit/ · what is owed --------------------------------------------
  // The page had five prices and no quantity. These are the labels for the
  // amounts, and every one of them names WHOSE loans over WHAT period, because
  // the euro amounts are БНБ's while the rates beside them are the ЕЦБ's and a
  // shared caption would credit one publisher with the other's number.
  crdKOwed: {
    bg: "дължат домакинствата в България по всички кредити",
    en: "is what households in Bulgaria owe on all their loans",
  },
  crdKOwedRate: {
    bg: "Средната лихва по целия този дълг е {pct}%. Сметката е наша, от таблицата.",
    en: "The average rate across all of that debt is {pct}%. The calculation is ours, from the table.",
  },
  crdBlockConsumer: { bg: "потребителски кредити", en: "consumer loans" },
  crdBlockHousing: { bg: "жилищни кредити", en: "home loans" },
  crdBlockOther: { bg: "други кредити", en: "other loans" },
  crdBlockOverdraft: {
    bg: "овърдрафт, включително кредитните карти",
    en: "overdrafts, credit cards included",
  },
  crdColBlock: { bg: "За какво е взет", en: "What it was taken for" },
  crdColOwed: { bg: "Дължи се (млн. €)", en: "Owed (€ million)" },
  crdColOwedShare: { bg: "Дял от дълга", en: "Share of the debt" },
  crdTblOwed: {
    bg: "какво дължат домакинствата по вид кредит",
    en: "what households owe by kind of loan",
  },
  // The chart. The label a screen reader gets INSTEAD of the lines, so it says
  // the shape rather than repeating the heading: where it started, where it is,
  // and which of the two lines ended up on top.
  crdChartStock: {
    bg: "Дългът на домакинствата от {from} до {to}: жилищни кредити {hFrom} → {hTo} млн. евро, потребителски {cFrom} → {cTo} млн. евро.",
    en: "Household debt from {from} to {to}: home loans {hFrom} → {hTo} million euro, consumer loans {cFrom} → {cTo} million euro.",
  },
  crdKeyHousing: { bg: "жилищни", en: "home loans" },
  crdKeyConsumer: { bg: "потребителски", en: "consumer" },
  crdKeyTotal: { bg: "общо", en: "all of it" },
  crdStockUnit: { bg: "млн. евро", en: "million euro" },
  // The unit of a chart whose axis is in billions and says only «10, 20».
  crdAxisBn: { bg: "в млрд. €", en: "in billions of euros" },
  // What is owed at the rate beside it, a second publisher's figure. For a card
  // it is only what interest runs on; the overdraft is less the cards БНБ
  // report inside it, because the ЕЦБ's rate does not cover them.
  crdOwedCard: {
    bg: "По кредитни карти хората дължат {x} млн. €, за които плащат лихва. Похарченото, което е върнато навреме, не е включено: за него лихва няма.",
    en: "People owe €{x} million on cards that charge them interest. Money spent on a card and paid back in time is not counted, because it costs nothing.",
  },
  crdOwedOverdraft: {
    bg: "По овърдрафти се дължат {x} млн. €, без картите. Включени са и кредитите, от които се тегли и се връща многократно до определен лимит.",
    en: "Overdrafts carry €{x} million, cards left out. Loans drawn and repaid again and again up to one limit are in it too.",
  },
  crdYearOn1000: {
    bg: "{x} лихва на година за всеки 1000 €",
    en: "{x} of interest a year on every €1,000",
  },
  // Billions, in each language's own abbreviation. It had been «млрд.» in the
  // template, so the English page printed a Bulgarian word beside its own
  // numerals — the failure a missing string is supposed to make visible, arriving
  // as a rendered abbreviation instead of a blank.
  crdBn: { bg: "млрд. €", en: "billion euros" },
  // ---- /credit/ · what households have, against what they owe -------------
  // Every rate on this page is a price, and a price says nothing about whether
  // the country can carry it. These are the two levels underneath, from one ECB
  // flow so the ratio between them divides one population by itself.
  //
  // The vocabulary is deliberately not the publishers'. «Депозитни пасиви на
  // паричните финансови институции» is what the ЕЦБ call the first line and
  // «пари в банката» is what it is; a reader who has to learn a term before
  // reading a figure has been handed a worse figure.
  crdKHeld: { bg: "имат домакинствата в банките", en: "is what households have in the banks" },
  crdKHeldOwed: { bg: "дължат на същите банки", en: "is what they owe those same banks" },
  crdKeyHeld: { bg: "пари в банката", en: "in the bank" },
  crdKeyOwedBsi: { bg: "дълг", en: "owed" },
  // What a screen reader gets instead of the two lines. Said as the sentence a
  // person would say out loud, because the shape is the only thing the picture
  // carries that the figures above it do not. In Bulgarian no sentence stops
  // on a month, which brings its own «г.» (`explainSplitMonth`).
  crdChartSavings: {
    bg: "Пари в банката срещу дълг на домакинствата от {from} до {to}: парите в банката са от {dFrom} до {dTo} млн. евро, а дългът от {lFrom} до {lTo} млн. евро. На всеки 1 евро дълг се падат {rFrom} евро в банката в началото и {rTo} евро за {to}",
    en: "Money in the bank against household debt, from {from} to {to}. The money in the bank runs from {dFrom} to {dTo} million euro and the debt from {lFrom} to {lTo} million euro. Every euro owed is matched by {rFrom} euro in the bank at the start and {rTo} euro in {to}.",
  },
  // The deposit contrast, and it may be the most useful pair on the page for an
  // ordinary saver: what a deposit opened this month is quoted, against what the
  // money already in one is actually earning. Most of it was locked in when
  // deposits paid nothing, which is why the second is a third of the first.
  crdDepositStock: { bg: "по парите, които вече са на депозит", en: "on money deposited earlier" },
  crdDepositNew: { bg: "на година по нов срочен депозит", en: "a year on a new term deposit" },
  crdDepositCurrent: {
    bg: "по парите в разплащателна сметка",
    en: "on money in a current account",
  },
  // ---- /credit/ · what is not repaid --------------------------------------
  // P11 and the denominator, in the label itself. «необслужвани кредити» is the
  // term БНБ and the banks use; the label says whose loans, because the figure
  // in the news is over a whole credit portfolio and is read as this one.
  crdKArrears: {
    bg: "от дълга на домакинствата не се връща редовно",
    en: "of what households have borrowed is not being paid back on time",
  },
  crdKArrearsFirms: { bg: "същото при фирмите", en: "the same for companies" },
  crdKArrearsAll: {
    bg: "по всички кредити заедно, включително към държавата и към други банки",
    en: "across all loans together, those to the state and to other banks included",
  },
  crdChartArrears: {
    bg: "Необслужвани кредити от {from} до {to}: при домакинствата от {hFrom}% до {hTo}%, при фирмите от {cFrom}% до {cTo}%.",
    en: "Non-performing loans from {from} to {to}: households from {hFrom}% to {hTo}%, companies from {cFrom}% to {cTo}%.",
  },
  // Two forms, chosen by `view/credit.js#peakWorthNaming`. «с връх» says the
  // rate climbed and came back down, which is a claim about the SHAPE and is
  // false the month the maximum is also the latest reading. Where it sits at
  // either end, the second form states the same figure without the shape.
  crdChartStockRate: {
    bg: "Средна лихва по изплащаните жилищни кредити от {from} до {to}: от {fromPct}% до {toPct}%, с връх {peakPct}% през {peakAt}",
    en: "Average rate on housing loans being repaid from {from} to {to}: from {fromPct}% to {toPct}%, peaking at {peakPct}% in {peakAt}.",
  },
  crdChartStockRateNoPeak: {
    bg: "Средна лихва по изплащаните жилищни кредити от {from} до {to}: от {fromPct}% до {toPct}%, а най-високата стойност за периода е {peakPct}% през {peakAt}",
    en: "Average rate on housing loans being repaid from {from} to {to}: from {fromPct}% to {toPct}%, and the highest reading in the period is {peakPct}% in {peakAt}.",
  },
  crdKeyFirms: { bg: "фирми", en: "companies" },
  crdKeyHouseholds: { bg: "домакинства", en: "households" },
  // The dip is what the chart is for, so the label names the trough before the
  // latest level. It states the trough and no more: «държи се над X през целия
  // период» reads as reassurance that the share is high, which is a reading of
  // today's data rather than a description of the picture, and it survives a
  // collapse in the series with every printed digit still correct.
  crdChartFixation: {
    bg: "Дял на новото жилищно кредитиране с лихва, която може да се промени още през първата година, от {from} до {to}: най-ниска стойност {troughPct}% през {troughAt}, а последното измерване е {toPct}%.",
    en: "Share of new home lending at a rate that can change within the first year, from {from} to {to}: its lowest reading is {troughPct}% in {troughAt}, and the latest is {toPct}%.",
  },
  crdChartPrices: {
    bg: "Три лихви от {from} до {to}: по кредитна карта от {cardFrom}% до {cardTo}%, по потребителски кредит от {consFrom}% до {consTo}% с връх {consPeak}% през {consPeakAt}, по нов жилищен кредит от {mortFrom}% до {mortTo}%.",
    en: "Three rates from {from} to {to}: on a credit card from {cardFrom}% to {cardTo}%, on a consumer loan from {consFrom}% to {consTo}% peaking at {consPeak}% in {consPeakAt}, on a new home loan from {mortFrom}% to {mortTo}%.",
  },
  crdChartPricesNoPeak: {
    bg: "Три лихви от {from} до {to}: по кредитна карта от {cardFrom}% до {cardTo}%, по потребителски кредит от {consFrom}% до {consTo}%, с най-висока стойност {consPeak}% през {consPeakAt}, по нов жилищен кредит от {mortFrom}% до {mortTo}%.",
    en: "Three rates from {from} to {to}: on a credit card from {cardFrom}% to {cardTo}%, on a consumer loan from {consFrom}% to {consTo}%, its highest reading {consPeak}% in {consPeakAt}, on a new home loan from {mortFrom}% to {mortTo}%.",
  },
  crdKeyCard: { bg: "карта", en: "card" },
  crdKeyConsumerLoan: { bg: "потребителски", en: "consumer loan" },
  crdKeyMortgage: { bg: "нов жилищен", en: "new home loan" },
  // Every slot here is a figure, including the direction: which of the two
  // rates is the higher one is a fact about this month's payload, so the
  // label says «{from}% срещу {to}%» and leaves the reading to the numbers.
  crdChartSpread: {
    bg: "Две лихви по нови кредити от {from} до {to}: за фирма от {bFrom}% до {bTo}%, за жилище от {hFrom}% до {hTo}%. Разликата между тях се движи от {min} пункта през {minAt} до {max} пункта през {maxAt}",
    en: "Two rates on new lending from {from} to {to}: to a company from {bFrom}% to {bTo}%, for a home from {hFrom}% to {hTo}%. The difference between them runs from {min} points in {minAt} to {max} points in {maxAt}.",
  },
  crdKBusiness: {
    bg: "средна лихва по нов кредит за фирма",
    en: "average rate on a new loan to a company",
  },
  crdKHomeBuyer: {
    bg: "средна лихва по нов кредит за жилище",
    en: "average rate on a new loan for a home",
  },
  crdKeyBusiness: { bg: "фирма", en: "company" },
  crdKeyHomeBuyer: { bg: "жилище", en: "home" },

  // THE SALARY PAGE, `/salary/` (`src/Salary.svelte`)
  // The entries carry `__PAYROLL_YEAR__` where this carries {year}: the build
  // and the component fill it from the same payload field.
  salTitle: {
    bg: "Калкулатор за заплата {year}: от бруто към нето и обратно | Вярно",
    en: "Bulgaria net salary calculator {year}: gross to net and back | Vyarno",
  },
  salLede: {
    bg: "Колко остава на ръка и колко се удържа.",
    en: "What you take home, and what is taken out.",
  },
  // The switch beside it says which: gross or take-home.
  salField: { bg: "Заплата на месец", en: "Monthly pay" },
  // «на ръка» rather than «нето»: it is what people call it, and the page's
  // heading says «нетна» for whoever searched for that.
  salBasisNet: { bg: "на ръка", en: "take-home" },
  // Two published figures that fill the box on a tap, each with what it
  // leaves after deductions (`view/salary.js#salaryPresets`).
  salPresetsK: { bg: "Попълни с публикувана сума", en: "Fill in a published figure" },
  salPresetMinWage: { bg: "Минимална заплата", en: "Minimum wage" },
  // «брутна» because the box beside it may be asking for a net: an average
  // read as take-home pay is the commonest wrong reading of it.
  salPresetAverage: { bg: "Средна брутна заплата", en: "Average gross wage" },
  salPresetNet: { bg: "на ръка {net}", en: "take-home {net}" },
  salPresetNsi: { bg: "НСИ, {period}", en: "NSI, {period}" },
  // Whose pay the answer is worked out for while the box is empty.
  salExample: {
    bg: "Пример: средната заплата за страната ({source}).",
    en: "Example: the average wage in Bulgaria ({source}).",
  },
  salEgYours: { bg: "Напиши своята", en: "Type your own" },
  // Which of two printed sets the page works with, in the weeks there are two
  // (`view/salary.js#payRules`). The switch holds the years.
  salRulesK: { bg: "Правила за", en: "Rules for" },
  // The switch's two buttons draw a bare year: read out alone it names nothing.
  salRulesYear: { bg: "Правилата за {year} г.", en: "The rules for {year}" },
  salRulesNow: {
    bg: "По правилата, които важат до {until}",
    en: "Under the rules that apply until {until}",
  },
  // What the next set does to the pay in the answer (`rulesChange`), one
  // sentence whichever it is.
  salChangeSame: {
    bg: "При {gross} бруто на месец правилата от {from} не променят парите на ръка.",
    en: "On {gross} gross a month, the rules from {from} do not change the take-home pay.",
  },
  salChangeMore: {
    bg: "При {gross} бруто на месец от {from} на ръка остават {diff} повече.",
    en: "On {gross} gross a month, take-home pay is {diff} more from {from}.",
  },
  salChangeLess: {
    bg: "При {gross} бруто на месец от {from} на ръка остават {diff} по-малко.",
    en: "On {gross} gross a month, take-home pay is {diff} less from {from}.",
  },
  salChangeCap: {
    bg: "При {gross} бруто на месец от {from} на ръка остават {diff} по-малко, защото осигуровки ще се плащат върху първите {next}, а не върху {now}.",
    en: "On {gross} gross a month, take-home pay is {diff} less from {from}, because contributions will be paid on the first {next} instead of {now}.",
  },
  salChangeMinWage: {
    bg: "От {from} минималната заплата става {gross} бруто и на ръка е с {diff} повече.",
    en: "From {from} the minimum wage is {gross} gross, which is {diff} more in hand.",
  },
  salTelk: {
    bg: "Имам решение от ТЕЛК с 50% или повече",
    en: "I have a TELK disability decision of 50% or more",
  },
  salTelkTax: {
    bg: "Решението от ТЕЛК сваля данъка с {less} {per}. Ако работодателят още не го смята така, дай му копие.",
    en: "The TELK decision takes {less} off the tax {per}. If your employer does not work it out this way yet, give them a copy.",
  },
  salPeriodK: { bg: "Сумите са за", en: "Amounts for" },
  salPerMonth: { bg: "на месец", en: "a month" },
  salPerYear: { bg: "на година", en: "a year" },
  // The answer, read into the figure under it: the net of a gross, or the
  // gross behind a net. No «ти» in it, because it also reads out the example.
  salSaysNet: {
    bg: "От {gross} бруто {per} на ръка остават",
    en: "Out of {gross} gross {per}, take-home pay is",
  },
  salSaysGross: {
    bg: "За {net} на ръка {per} брутото е",
    en: "For {net} take-home {per}, the gross is",
  },
  // The bar's caption. «Около», because the firm's own work-accident rate
  // moves it by less than a euro (`view/salary.js#salarySplit`).
  salOf100: {
    bg: "От всеки {n}, които работодателят плаща, на ръка стигат около {net}.",
    en: "Of every {n} the employer pays, about {net} is taken home.",
  },
  salPartNet: { bg: "на ръка", en: "taken home" },
  salPartEmployee: {
    bg: "осигуровки от заплатата: пенсия, болнични, лекар, безработица",
    en: "contributions out of the pay: pension, sick pay, doctor, unemployment",
  },
  salPartTax: { bg: "данък върху дохода", en: "income tax" },
  salPartEmployer: {
    bg: "осигуровки, които работодателят плаща отгоре",
    en: "contributions the employer pays on top",
  },
  salPartUpTo: {
    bg: "до {high} според дейността на фирмата",
    en: "up to {high}, depending on what the firm does",
  },
  salPartTotal: { bg: "плаща работодателят общо", en: "paid by the employer in all" },
  salCostAlt: {
    bg: "Работодателят плаща общо {cost} {per}: {net} ({netPct}) остават на ръка, {emp} ({empPct}) са осигуровки от заплатата, {tax} ({taxPct}) са данък и {er} ({erPct}) са осигуровки отгоре.",
    en: "The employer pays {cost} {per} in all: {net} ({netPct}) is taken home, {emp} ({empPct}) is contributions out of the pay, {tax} ({taxPct}) is tax and {er} ({erPct}) is contributions on top.",
  },
  // «първите {cap}» is the ceiling in words. The tax is on the money after the
  // contributions: «остатъка» here would read as the pay above the ceiling.
  salPayslipIntro: {
    bg: "Първо излизат осигуровките: {rate} от брутото, но само върху първите {cap} на месец. После върху парите след осигуровките се плаща {tax}% данък.",
    en: "Contributions come out first: {rate} of the gross, but only on the first {cap} a month. Then {tax}% tax is paid on the money left after them.",
  },
  salEmployerIntro: {
    bg: "Тези пари са над брутото и не минават през заплатата.",
    en: "This money is on top of the gross and never passes through the pay.",
  },
  // The caveat before the tables rather than in the fold under them: a reader
  // told they are «22% под» an average hears «under most people», which an
  // average does not say. No share in it: this page loads no distribution to
  // back one (`averageCaveat` is the sentence that does, on `/`).
  salAveragesK: {
    bg: "Средните заплати по области и по дейност",
    en: "Average pay by oblast and by what the employer does",
  },
  salAveragesIntro: {
    bg: "Средната не е обичайната заплата: малко на брой високи заплати я вдигат. Брутото е на НСИ, а сумата на ръка е наша сметка.",
    en: "An average is not the usual pay: a small number of high wages pull it up. The gross is NSI's, and the take-home figure is our own sum.",
  },
  // «Минимална работна заплата» and «МРЗ» are the law's name and what people
  // type into a search; the button over the answer keeps the short one.
  salMinWageK: {
    bg: "Минимална работна заплата (МРЗ) {year}",
    en: "Minimum wage in Bulgaria, {year}",
  },
  salMinWageSays: {
    bg: "Минималната работна заплата е {gross} бруто на месец при пълно работно време. На ръка от нея остават {net}.",
    en: "The minimum wage is {gross} gross a month for full-time work. Take-home pay on it is {net}.",
  },
  salTagline: { bg: "заплатата", en: "pay" },
  // Under the calculator's pay field, and the way back from the page to it.
  salFromCalcK: {
    bg: "Осигуровки, данък и средни заплати, подробно",
    en: "Social insurance, tax and average wages, in detail",
  },
  // `/how/#pay` explains the wedge and `/salary/` computes it; one line each
  // way, each saying what the other page answers, so the two stop competing.
  salToHowK: {
    bg: "Защо удръжките са толкова и защо от високите заплати се взима по-малка част",
    en: "Why the deductions are what they are, and why a smaller part is taken from high pay",
  },
  howToSalaryK: { bg: "Сметни своята заплата", en: "Work out your own pay" },
  // `/how/`'s three sections with a counterpart on `/evropa/`, each to its
  // own ranking.
  howToEuInflation: {
    bg: "Инфлацията в другите държави от ЕС",
    en: "Inflation in the other EU countries",
  },
  howToEuPay: { bg: "Заплатите в другите държави от ЕС", en: "Pay in the other EU countries" },
  howToEuWork: {
    bg: "Безработицата в другите държави от ЕС",
    en: "Unemployment in the other EU countries",
  },
  salPayslipK: { bg: "Какво ти удържат и за какво", en: "What is taken out, and what for" },
  salEmployerK: { bg: "Какво плаща работодателят отгоре", en: "What the employer pays on top" },
  salColItem: { bg: "За какво", en: "What for" },
  salColRate: { bg: "Процент", en: "Percent" },
  salColAmount: { bg: "На месец", en: "A month" },
  // Each line says what it buys the person; the statute's own name for it, the
  // `payslip*` keys the calculator prints, stands small under it, because that
  // is what a reader finds on the paper in their hand.
  salLinePension: { bg: "Пенсия от държавата", en: "State pension" },
  salLinePension2: { bg: "Втора пенсия, на твое име", en: "Second pension, in your name" },
  salLineSickness: { bg: "Болнични и майчинство", en: "Sick pay and maternity pay" },
  salLineUnemp: { bg: "Пари, ако останеш без работа", en: "Money if you lose your job" },
  salLineHealth: { bg: "Лекар и болница по Здравната каса", en: "Doctor and hospital" },
  salRowGross: { bg: "Бруто", en: "Gross" },
  salRowInsurance: { bg: "Осигуровки общо", en: "Contributions in all" },
  salRowTax: { bg: "Данък", en: "Tax" },
  salRowDeduct: { bg: "Удържано общо", en: "Taken out in all" },
  salRowNet: { bg: "На ръка", en: "Take-home" },
  salTaxOn: { bg: "върху {taxable} след осигуровките", en: "on the {taxable} after contributions" },
  salTaxOnRelief: {
    bg: "върху {taxed}: {taxable} след осигуровките минус {relief} облекчение",
    en: "on {taxed}: the {taxable} after contributions less {relief} of relief",
  },
  salCapped: {
    bg: "осигуровките са само върху първите {cap}",
    en: "contributions are only on the first {cap}",
  },
  // The issue and its year; the full day is in the link's title.
  salCiteDv: {
    bg: "Държавен вестник, бр. {issue} от {year} г.",
    en: "State Gazette No. {issue}/{year}",
  },
  salSource: { bg: "Източник:", en: "Source:" },
  // What each act in a table's source line is cited for, then the acts whose
  // figure the payload carries no citation of (`view/salary.js#CONTRIB_ACTS`).
  salOfSocial: { bg: "осигуровки", en: "contributions" },
  salOfHealth: { bg: "лекар и болница", en: "doctor and hospital" },
  salOfCeiling: { bg: "границата от {cap}", en: "the {cap} limit" },
  salOfTax: { bg: "данък", en: "tax" },
  salOfRelief: { bg: "облекчение", en: "relief" },
  salOfAccident: { bg: "злополуки на работа", en: "accidents at work" },
  salActKso6: { bg: "КСО, чл. 6", en: "Social Insurance Code, art. 6" },
  salActKso157: { bg: "КСО, чл. 157", en: "Social Insurance Code, art. 157" },
  salActZzo40: { bg: "ЗЗО, чл. 40", en: "Health Insurance Act, art. 40" },
  salActNzok2: { bg: "ЗБНЗОК {year}, чл. 2", en: "NHIF Budget Act {year}, art. 2" },
  salEmployerSocial: {
    bg: "Пенсия, болнични, лекар, безработица",
    en: "Pension, sick pay, doctor, unemployment",
  },
  salEmployerSocialLaw: {
    bg: "осигуровки за сметка на работодателя",
    en: "employer's social contributions",
  },
  salWorkAccident: { bg: "Злополуки на работа", en: "Accidents at work" },
  salWorkAccidentLaw: {
    bg: "трудова злополука и професионална болест (ТЗПБ)",
    en: "work accident and occupational disease (TZPB)",
  },
  salLabourCost: { bg: "Плаща работодателят общо", en: "Paid by the employer in all" },
  salNetShare: { bg: "От тях остават на ръка", en: "Of that, taken home" },
  salRegionK: { bg: "По области", en: "By oblast" },
  // НСИ sort people by what the employer does, not by their own job: a driver
  // for a hospital is under health.
  salSectorK: { bg: "По дейност на фирмата", en: "By what the employer does" },
  salColRegion: { bg: "Област", en: "Oblast" },
  salColSector: { bg: "Дейност", en: "Activity" },
  // НСИ publish the gross. The net is our conversion and the header says so,
  // because a column of nets under НСИ's name is a figure they never printed.
  salColGross: { bg: "Бруто, НСИ", en: "Gross, NSI" },
  salColNet: { bg: "На ръка, наша сметка", en: "Take-home, our sum" },
  salColYou: { bg: "Твоята е", en: "Yours is" },
  salGapAbove: { bg: "{n}% над", en: "{n}% above" },
  salGapBelow: { bg: "{n}% под", en: "{n}% below" },
  salGapEqual: { bg: "колкото", en: "about the same" },
  // НСИ's «Общо», which on its own reads as a sum of the rows under it.
  salRowCountry: { bg: "Средно за страната", en: "The whole country" },
  // A phone opens each table on its first rows, and this is the rest of them.
  salShowAll: { bg: "Покажи всички {n}", en: "Show all {n}" },
  salPrelim: {
    bg: "Това са първи данни и НСИ още може да ги поправи.",
    en: "These are first figures, and NSI may still revise them.",
  },
  // ---- /obezshteteniya/ ---------------------------------------------------
  // What JavaScript picks on the benefits page: the labels of its controls and
  // the sentences with a figure in them. Every rate, limit and term is a slot
  // filled from `payroll_benefits.json`, so a new act rewords nothing here.
  benTitle: {
    bg: "Болнични, майчинство и безработица: калкулатор | Вярно",
    en: "Bulgaria sick pay, maternity and unemployment calculator | Vyarno",
  },
  benTagline: { bg: "обезщетенията", en: "benefits" },
  benCaseK: { bg: "Какво се е случило", en: "What happened" },
  benCaseSick: { bg: "Болничен", en: "Sick leave" },
  benCaseMaternity: { bg: "Майчинство", en: "Maternity" },
  benCaseUnemployment: { bg: "Без работа", en: "Out of work" },
  benPayK: { bg: "Заплата на месец", en: "Pay a month" },
  benPayNet: { bg: "на ръка", en: "take-home" },
  benPayGross: { bg: "бруто", en: "gross" },
  benExample: { bg: "Пример: {pay} на ръка.", en: "Example: {pay} take-home." },
  // While a printed law waits for its first day (`view/benefits.js#caseDay`).
  benAhead: { bg: "Важи от {from}", en: "In force from {from}" },
  benExampleGo: { bg: "Напиши своята", en: "Type your own" },
  benDaysK: { bg: "Работни дни в болничния", en: "Working days off sick" },
  benDaysGo: { bg: "Смени дните", en: "Change the days" },
  benYearsGo: { bg: "Избери своя стаж", en: "Pick your years insured" },
  benDaysLess: { bg: "Един ден по-малко", en: "One day fewer" },
  benDaysMore: { bg: "Един ден повече", en: "One day more" },
  benDaysNote: {
    bg: "Напиши цяло число от 1 до {n}. По-дълъг болничен се плаща по същия начин.",
    en: "Type a whole number from 1 to {n}. A longer sick note is paid the same way.",
  },
  benWhenSick: { bg: "Кога започва болничният", en: "When the sick note starts" },
  benWhenMaternity: { bg: "Кога започва отпускът", en: "When the leave starts" },
  benWhenOut: { bg: "Кога свършва договорът", en: "When the contract ends" },
  benYearsPick: { bg: "избери", en: "pick" },
  benYearsTo: { bg: "до {to} години", en: "up to {to} years" },
  benYearsBetween: { bg: "над {from} до {to} години", en: "over {from} and up to {to} years" },
  benYearsOver: { bg: "над {from} години", en: "over {from} years" },
  benAbout: { bg: "около", en: "about" },
  // Beside each sum: who pays it, for which days, and whether tax and
  // contributions still come off it. «Преди удръжките» because the employer's
  // days are pay and НОИ's are not (docs/sources/benefits.md).
  benSickTotal: {
    bg: "на ръка за {n} работни дни в болничен",
    en: "take-home for {n} working days off sick",
  },
  benSickAloneOne: {
    bg: "на ръка от работодателя за първия ден",
    en: "take-home from the employer for the first day",
  },
  benSickAlone: {
    bg: "на ръка от работодателя за първите {n} дни",
    en: "take-home from the employer for the first {n} days",
  },
  benSickEmployer: {
    bg: "от работодателя за първите {n} дни",
    en: "from the employer for the first {n} days",
  },
  benSickNoiOne: {
    bg: "от НОИ за следващия ден",
    en: "from the state (NOI) for the next day",
  },
  benSickNoi: {
    bg: "от НОИ за следващите {n} дни",
    en: "from the state (NOI) for the next {n} days",
  },
  benSickNoiNone: {
    bg: "НОИ плаща след първите {n} работни дни.",
    en: "The state (NOI) pays after the first {n} working days.",
  },
  benSickStrip: {
    bg: "Работни дни: {e} плаща работодателят, {n} плаща НОИ.",
    en: "Working days: the employer pays {e}, the state (NOI) pays {n}.",
  },
  benSickMonth: {
    bg: "НОИ плаща по {day} на работен ден. За цял месец са около {month} на ръка.",
    en: "NOI pay {day} a working day. For a whole month that is about {month}, nothing deducted.",
  },
  benSame: {
    bg: "Колкото е и заплатата ти на ръка.",
    en: "That is the same as your take-home pay.",
  },
  benLess: {
    bg: "Това е с {gap} по-малко от сегашните {net} на ръка.",
    en: "That is {gap} less than the {net} you take home now.",
  },
  benMore: {
    bg: "Това е с {gap} повече от сегашните {net} на ръка.",
    en: "That is {gap} more than the {net} you take home now.",
  },
  benMatFirst: {
    bg: "на месец от НОИ през първите {days} дни, на ръка",
    en: "a month from the state (NOI) for the first {days} days, nothing deducted",
  },
  benMatSecond: {
    bg: "на месец след това, докато детето стане на 2 години",
    en: "a month after that, until the child is 2",
  },
  benMatStrip: {
    bg: "{before} дни преди раждането и {after} дни след него се плащат според заплатата, после до втория рожден ден сумата е една за всички.",
    en: "{before} days before the birth and {after} after it are paid from your wage, then until the second birthday the amount is one for everybody.",
  },
  benMatBefore: { bg: "{n} дни преди", en: "{n} days before" },
  benMatAfter: { bg: "{n} дни след раждането", en: "{n} days after the birth" },
  benMatTwo: { bg: "до 2 години", en: "to age 2" },
  benMatFloor: {
    bg: "По-малко от минималната заплата, {min}, не може да бъде.",
    en: "It cannot be less than the minimum wage, {min}.",
  },
  benMatSecondFrom: {
    bg: "на месец след това, от {from}, докато детето стане на 2 години",
    en: "a month after that, from {from}, until the child is 2",
  },
  benMatOld: {
    bg: "До {from} тя е {old}.",
    en: "Until {from} it is {old}.",
  },
  benMatReturnOld: { bg: "До {from} са {old}%.", en: "Until {from} it is {old}%." },
  benMatEverybody: {
    bg: "След първите {days} дни сумата е една за всички, тук е тази за {year} г.",
    en: "After the first {days} days the amount is one for everybody, here the {year} one.",
  },
  benMatReturn: {
    bg: "Ако се върнеш на работа по-рано, взимаш заплатата си и {pct}% от обезщетението.",
    en: "If you go back to work early, you get your pay and {pct}% of the benefit.",
  },
  benMatFather: {
    bg: "Бащата има до {n} дни отпуск при раждането, платени по същия начин от неговата заплата.",
    en: "The father has up to {n} days of leave at the birth, paid the same way from his wage.",
  },
  benOutMonth: {
    bg: "на месец от НОИ, на ръка",
    en: "a month from the state (NOI), nothing deducted",
  },
  benOutMonths: { bg: "{n} месеца", en: "{n} months" },
  benOutRange: { bg: "{min} до {max} месеца", en: "{min} to {max} months" },
  benOutLong: { bg: "толкова време се плаща", en: "is how long it is paid" },
  benOutLongRange: {
    bg: "се плаща, според осигурителния стаж",
    en: "is how long it is paid, by the years insured",
  },
  benOutStrip: {
    bg: "Плаща се {months} от възможните {most}.",
    en: "Paid for {months} out of a possible {most}.",
  },
  benOutIfLeft: {
    bg: "Толкова е, ако те съкратят или договорът ти изтече. Ако сам напуснеш или се разделите по взаимно съгласие, са {sum} на месец за {n} месеца.",
    en: "This is for a layoff or a contract that ran out. If you resign or agree to end it, it is {sum} a month for {n} months.",
  },
  benOutWhy: { bg: "Избери своята причина", en: "Pick your reason" },
  benOutShare: {
    bg: "Това са {pct}% от сегашните {net} на ръка: с {gap} по-малко на месец.",
    en: "That is {pct}% of the {net} you take home now: {gap} less a month.",
  },
  benOutMax: {
    bg: "Повече няма как да бъде: законът спира на {day} на работен ден за {year} г.",
    en: "It cannot be more: the law stops at {day} a working day for {year}.",
  },
  benOutMin: {
    bg: "По-малко няма как да бъде: законът дава поне {day} на работен ден за {year} г.",
    en: "It cannot be less: the law gives at least {day} a working day for {year}.",
  },
  benOutReduced: {
    bg: "Тук законът дава най-малкия размер за {year} г., {day} на работен ден, каквато и да е заплатата.",
    en: "Here the law gives the smallest amount for {year}, {day} a working day, whatever the pay was.",
  },
  benNeedSick: {
    bg: "Трябва да имаш поне {n} месеца осигурителен стаж. Ако нямаш 18 години, това не важи.",
    en: "You need at least {n} months of insurance. Under 18, this does not apply.",
  },
  benNeedMaternity: {
    bg: "Трябва да имаш поне {n} месеца осигурителен стаж.",
    en: "You need at least {n} months of insurance.",
  },
  benNeedOut: {
    bg: "Трябва да имаш поне {n} месеца осигурителен стаж през последните {within}. Плаща се от края на договора, ако се регистрираш в бюрото по труда до {days} работни дни и подадеш заявление в НОИ до {months} месеца.",
    en: "You need at least {n} months of insurance in the last {within}. It is paid from the day the contract ended if you register at the job centre within {days} working days and apply to NOI within {months} months.",
  },
  // The one assumption, with the month every sum is worked out for.
  benStartSick: {
    bg: "Сметнато е за болничен, който започва през {month}",
    en: "Worked out for a sick note that starts in {month}",
  },
  benStartMaternity: {
    bg: "Сметнато е за майчинство, което започва през {month}",
    en: "Worked out for a maternity leave that starts in {month}",
  },
  benStartOut: {
    bg: "Сметнато е за договор, който свършва през {month}",
    en: "Worked out for a contract that ends in {month}",
  },
  benAssume: {
    bg: "{start}, при една и съща заплата през последните {n} месеца. Ако е растяла, парите са по-малко.",
    en: "{start}, with the same pay over the last {n} months. If it has gone up, the money is less.",
  },
  benLow: {
    bg: "Сметката е за пълен работен ден, а там заплатата е поне {gross} бруто, {net} на ръка.",
    en: "This is for full-time work, where pay is at least {gross} gross, {net} take-home.",
  },
  benLag: {
    bg: "Сумите по закон са за {year} г. Тези за {now} г. още не са въведени тук.",
    en: "The amounts set by law are the {year} ones. The {now} ones have not been entered here yet.",
  },
  // ---- /naem-ili-pokupka/ --------------------------------------------------
  // The words for up and down stand alone and the figure is set beside them,
  // so which of the two is said is decided by the sign and never typed into a
  // sentence. The page states two sums and never which path to take (P6).
  rbTagline: { bg: "наем или покупка", en: "rent or buy" },
  rbRentK: { bg: "Наем на месец", en: "Monthly rent" },
  rbPriceK: { bg: "Цена на жилището", en: "Price of the home" },
  rbOwnK: { bg: "Свои пари", en: "Own money" },
  rbOwnHint: { bg: "за цената", en: "to put in" },
  rbOwnLeast: { bg: "Сложи {pct}%: {m}", en: "Use {pct}%: {m}" },
  rbOwnShort: {
    bg: "По правилата на БНБ банката дава най-много {ltv}% от своята оценка на жилището, значи трябва да имаш поне {m} свои.",
    en: "The central bank (BNB) caps the loan at {ltv}% of the bank's own valuation of the home, so at least {m} has to be your own money.",
  },
  rbOwnSoon: {
    bg: "От {date} банка може да даде най-много {ltv}% от своята оценка на жилището, а ти трябва да имаш поне {m} свои.",
    en: "From {date} a bank may lend at most {ltv}% of its own valuation of the home, so at least {m} has to be your own money.",
  },
  rbYearsK: { bg: "Години напред", en: "Years ahead" },
  rbRateK: { bg: "Годишна лихва", en: "Annual rate" },
  rbRateSrc: {
    bg: "Средната лихва за {p} по новите жилищни кредити. Имаш ли оферта, напиши лихвата от нея. Другият процент там, ГПР, е с таксите по кредита.",
    en: "The average rate in {p} on new home loans. If you have an offer, type its interest rate. The other percentage in it, the APRC, counts the loan's fees too.",
  },
  rbTermK: { bg: "Срок на кредита", en: "Loan term" },
  rbLoanK: { bg: "Кредитът", en: "The loan" },
  rbMoreK: { bg: "Ако искаш по-точно", en: "To be more exact" },
  rbUpkeepK: { bg: "Разходи на собственика", en: "The owner's costs" },
  rbUpkeepHint: {
    bg: "на година: ремонти, данък, застраховка",
    en: "a year: repairs, tax, insurance",
  },
  rbSaveK: { bg: "Лихва по спестяванията", en: "Interest on savings" },
  rbSaveHint: { bg: "на година, за парите настрана", en: "a year, on the money set aside" },
  rbSaveOffer: {
    bg: "Сложи {pct}%, средната по срочни влогове, {p}",
    en: "Use {pct}%, the average on term deposits, {p}",
  },
  rbSaveSrcK: { bg: "източникът на лихвата по влоговете", en: "the source of the deposit rate" },
  rbBrokerK: { bg: "Комисиона на брокер", en: "Broker's commission" },
  rbBrokerHint: { bg: "от цената", en: "of the price" },

  // The example, until the three boxes that decide the answer are filled.
  // Named above its answer with the rent, which decides the answer and which
  // nobody publishes: ours equals the loan's payment. The rest is under it, so
  // that on a phone the answer is still on the first screen.
  rbEgK: { bg: "Пример:", en: "Example:" },
  rbEg: {
    bg: "жилище на средна цена, {price}, и наем колкото вноската по кредита, {rent} на месец.",
    en: "the average home sold, {price}, and a rent equal to the loan payment, {rent} a month.",
  },
  rbEgWhence: {
    bg: "Цената в примера е от {p}, а своите пари са {own}: с по-малко банката не дава кредит.",
    en: "In the example the price is for {p}, and your own money is {own}, the least a bank asks for.",
  },
  rbEgSoon: {
    bg: "От {date} ще трябват поне {own}.",
    en: "From {date} the least is {own}.",
  },
  rbEgYours: { bg: "Напиши своите числа", en: "Type your own figures" },
  rbNeed: { bg: "За твоята сметка напиши и:", en: "For your own answer, also type:" },
  rbNeedRent: { bg: "наема", en: "the rent" },
  rbNeedPrice: { bg: "цената на жилището", en: "the price of the home" },
  rbNeedOwn: { bg: "своите пари", en: "your own money" },
  rbNeedTerm: { bg: "срока на кредита", en: "the loan term" },
  rbNeedRate: { bg: "лихвата", en: "the rate" },
  rbNeedYears: { bg: "колко години напред", en: "how many years ahead" },
  rbNoExample: {
    bg: "Напиши наема, цената и своите пари и тук ще видиш сметката.",
    en: "Type the rent, the price and your own money and the sums appear here.",
  },

  // The answer, in pieces: what the reader assumed, then when the two are even.
  rbIfBoth: {
    bg: "Ако цените на жилищата и наемите останат същите,",
    en: "If home prices and rents stay the same,",
  },
  rbIfPrices: { bg: "Ако цените на жилищата", en: "If home prices" },
  rbAndRents: { bg: "а наемите", en: "and rents" },
  rbStay: { bg: "останат същите", en: "stay the same" },
  rbStaying: { bg: "остават същите", en: "stay the same" },
  rbUp: { bg: "растат", en: "rise" },
  rbDown: { bg: "падат", en: "fall" },
  rbBy: { bg: "с", en: "by" },
  rbByLong: { bg: "със", en: "by" },
  rbAYear: { bg: "на година", en: "a year" },
  rbEven: {
    bg: "наемът и покупката излизат наравно след {n} години.",
    en: "renting and buying come out even after {n} years.",
  },
  rbEvenFirst: {
    bg: "наемът и покупката излизат наравно още през първата година.",
    en: "renting and buying come out even within the first year.",
  },
  rbEvenNever: {
    bg: "наемът и покупката не излизат наравно и за {max} години.",
    en: "renting and buying do not come out even within {max} years.",
  },
  rbThen: {
    bg: "Преди това имаш повече с наем, след това с покупка.",
    en: "Before that you have more by renting, after that by buying.",
  },
  rbThenRent: {
    bg: "През цялото време имаш повече с наем.",
    en: "You have more by renting all along.",
  },
  rbBackRent: {
    bg: "След {n} години пак имаш повече с наем.",
    en: "After {n} years you have more by renting again.",
  },
  // The same answer at four prices, each a button that sets the first slider.
  rbStepsK: {
    bg: "Наравно излизат, ако всяка година цените на жилищата…",
    en: "They come out even, if every year home prices…",
  },
  rbStepIn: { bg: "след {n} г.", en: "after {n} yrs" },
  rbStepFirst: { bg: "още първата г.", en: "in year 1" },
  rbStepNever: { bg: "не и за {max} г.", en: "not in {max} yrs" },

  // The two paths at the end of the years asked for.
  rbAfter: { bg: "След {n} години", en: "After {n} years" },
  rbAfterOne: { bg: "След 1 година", en: "After 1 year" },
  rbRenting: { bg: "Плащаш наем", en: "You rent" },
  rbBuying: { bg: "Купуваш", en: "You buy" },
  rbHas: { bg: "Имаш", en: "You have" },
  rbPaid: { bg: "Платено общо", en: "Paid in total" },
  rbHome: { bg: "Жилището струва", en: "The home is worth" },
  rbOwed: { bg: "Още дължиш", en: "Still owed" },
  rbKeeps: { bg: "Пари настрана", en: "Money set aside" },
  rbPayment: {
    bg: "При лихва {rate}% и срок {term} г. вноската е {pay} на месец.",
    en: "At {rate}% over {term} yrs the payment is {pay} a month.",
  },
  rbNoLoan: { bg: "Без кредит.", en: "No loan." },
  rbLoanEdit: { bg: "Смени кредита", en: "Change the loan" },
  rbDeal: {
    bg: "За сделката ти трябват {cash} свои пари, от тях {costs} за данъци и такси. Под наем тези пари остават при теб.",
    en: "For the deal you need {cash} of your own money, {costs} of it taxes and fees. Renting, you keep that money.",
  },
  rbNoUpkeep: {
    bg: "Без ремонтите, данъка и застраховката на собственика.",
    en: "Without the owner's repairs, tax and insurance.",
  },
  rbNoUpkeepAdd: { bg: "Добави ги", en: "Add them" },
  rbNoSelling: {
    bg: "Не е сметнато какво ще платиш, ако после продадеш жилището.",
    en: "The cost of selling the home later is not counted.",
  },

  rbChartK: { bg: "Колко имаш след всяка година", en: "What you have after each year" },
  rbLineRent: { bg: "наем", en: "renting" },
  rbLineBuy: { bg: "покупка", en: "buying" },
  rbLineEven: { bg: "наравно", en: "even" },
  rbReadAt: { bg: "след {n} г.", en: "after {n} yrs" },
  rbReadNow: { bg: "в деня на сделката", en: "on the day of the deal" },
  rbChartX: { bg: "години напред", en: "years ahead" },
  rbTableK: { bg: "Година по година", en: "Year by year" },
  rbColYear: { bg: "Година", en: "Year" },

  // The assumption, which is the reader's, beside what happened, which is not.
  rbPickK: {
    bg: "Никой не знае какво ще стане с цените. Избери ти.",
    en: "Nobody knows what prices will do. You choose.",
  },
  rbPricesK: { bg: "Цените на жилищата", en: "Home prices" },
  rbRentsK: { bg: "Наемите", en: "Rents" },
  rbWas: { bg: "Досега, средно на година:", en: "So far, on average a year:" },
  rbEurostat: { bg: "Евростат", en: "Eurostat" },
  rbSame: { bg: "същите", en: "the same" },
  rbPastHead: {
    bg: "Как се движеха цените и наемите досега",
    en: "What prices and rents have done so far",
  },

  // What would leave the two level, one figure at a time. Each heading here is
  // also the name of the box its table scrolls in.
  rbFlipHead: {
    bg: "Какво трябва да се промени, за да са наравно",
    en: "What would have to change to come out even",
  },
  rbFlipSay: {
    bg: "Стига само едно от тези числа да стане колкото е в колоната „Наравно при“, и след {n} години имаш еднакво и с наем, и с покупка.",
    en: "Change just one figure to its value under “Even at”, and after {n} years renting and buying leave you with the same.",
  },
  rbFlipSayOne: {
    bg: "Стига само едно от тези числа да стане колкото е в колоната „Наравно при“, и след 1 година имаш еднакво и с наем, и с покупка.",
    en: "Change just one figure to its value under “Even at”, and after a year renting and buying leave you with the same.",
  },
  rbColWhat: { bg: "Какво", en: "What" },
  rbColNow: { bg: "Сега", en: "Now" },
  rbColEven: { bg: "Наравно при", en: "Even at" },
  rbNotCounted: { bg: "без тях", en: "left out" },
  rbNone: { bg: "няма", en: "none" },

  // Where the gap comes from. The rows are `view/rentbuy.js`'s and add up.
  rbWhyHead: { bg: "Откъде идва разликата", en: "Where the difference comes from" },
  rbWhyRent: { bg: "Наемът, който собственикът не плаща", en: "The rent an owner does not pay" },
  rbWhyHome: { bg: "Промяна в цената на жилището", en: "Change in the home's price" },
  rbWhyInterest: { bg: "Лихва по кредита", en: "Interest on the loan" },
  rbWhyCosts: { bg: "Данъци и такси при покупката", en: "Taxes and fees on the purchase" },
  rbWhyEarned: { bg: "Лихва по парите настрана", en: "Interest on the money set aside" },
  rbWhyBuy: { bg: "С покупка имаш повече с", en: "Buying leaves you with more, by" },
  rbWhyRentWins: { bg: "С наем имаш повече с", en: "Renting leaves you with more, by" },
  rbWhyLevel: { bg: "Разлика", en: "Difference" },

  // ---- /sdelka/ -----------------------------------------------------------
  // What JavaScript picks on the deal page: the receipt's line labels and
  // their citations by line key, the sentences with a figure in them, and the
  // notes under a box. Every legal number in them is a slot filled from
  // `deal-law.js`, so the sentence and the sum cannot cite two different laws.
  // «сделка» because the buyer and the seller both call the day at the notary
  // that; «покупка» would leave the seller out of the masthead.
  dealTagline: { bg: "сделката с имот", en: "a property deal" },
  // The receipt at a round price with the boxes as the page opens them, said
  // in their words, so the order of the sum is known before a price is typed.
  dealExampleLine: {
    bg: "При цена {price} разходите на купувача са {costs}, с местен данък {pct}% като в София, без кредит и без брокер.",
    en: "At a price of {price} the buyer's costs come to {costs}, with Sofia's {pct}% transfer tax, no loan and no broker.",
  },
  dealEgBuy: { bg: "цена {price}", en: "a price of {price}" },
  dealEgSell: {
    bg: "имот, купен за {from} и продаден за {to}",
    en: "a property bought for {from} and sold for {to}",
  },
  dealEgSellAlone: { bg: "имот, продаден за {to}", en: "a property sold for {to}" },
  dealEgYours: { bg: "Напиши своята цена", en: "Type your own price" },
  dealEgSellRule: {
    bg: "Ако имотът е твой повече от {n} години, данък няма.",
    en: "If the property has been yours for more than {n} years, there is no tax.",
  },
  dealMoreK: {
    bg: "Колко струва самото купуване, ред по ред",
    en: "What the buying itself costs, line by line",
  },
  dealSideK: { bg: "Купуваш или продаваш", en: "Buying or selling" },
  dealPriceK: { bg: "Цена по договора", en: "Price in the contract" },
  dealValuationK: { bg: "Данъчна оценка", en: "Tax valuation" },
  dealTransferK: { bg: "Местен данък", en: "Municipal transfer tax" },
  dealCommissionK: { bg: "Комисиона на брокера", en: "Broker's commission" },
  dealNetK: { bg: "Заплата на ръка, на месец", en: "Monthly take-home pay" },
  dealTermK: { bg: "Срок на кредита", en: "Loan term" },
  // «при покупката» and never «на която го купи»: the aorist «купи» is spelled
  // as the imperative, and `legal.js#commercialSignals` reads it as a checkout.
  dealAcqPriceK: { bg: "Цена при покупката", en: "Price you paid for it" },
  dealDateK: { bg: "Дата на сделката", en: "Date of the deal" },
  dealAcqDateK: { bg: "Дата на покупката", en: "Date you bought it" },
  dealDayK: { bg: "ден", en: "day" },
  dealMonthK: { bg: "месец", en: "month" },
  dealYearK: { bg: "година", en: "year" },
  dealYearShort: { bg: "год.", en: "year" },
  dealHomesUsedK: {
    bg: "Колко жилища вече продаде през {y} г. без данък, защото бяха твои над {n} години",
    en: "How many homes you already sold tax-free in {y}, having owned them over {n} years",
  },
  dealAnyUsedK: {
    bg: "Колко имота вече продаде през {y} г. без данък, защото бяха твои над {n} години",
    en: "How many properties you already sold tax-free in {y}, having owned them over {n} years",
  },
  dealReceiptBuy: {
    bg: "Разходите на купувача, ред по ред",
    en: "The buyer's costs, line by line",
  },
  dealReceiptSell: {
    bg: "Какво остава на продавача, ред по ред",
    en: "What the seller keeps, line by line",
  },
  dealColLine: { bg: "За какво", en: "What for" },
  dealColSum: { bg: "Сума", en: "Amount" },
  dealRowPrice: { bg: "Цена", en: "Price" },
  dealRowCosts: { bg: "Разходи общо", en: "Costs in total" },
  dealRowTotal: { bg: "Цена и разходи", en: "Price and costs" },
  dealRowLoan: { bg: "Кредит от банката", en: "Loan from the bank" },
  dealRowCash: { bg: "Твоите пари", en: "Your own money" },
  dealRowKept: { bg: "Остават ти", en: "You keep" },

  // One label per receipt line, keyed as `mirror.js#buyerCosts` and
  // `sellerKeeps` name them.
  dealLnNotary: { bg: "Нотариална такса за акта", en: "Notary fee for the deed" },
  dealLnNotaryDraft: { bg: "Нотариална такса за проекта", en: "Notary fee for the draft" },
  dealLnNotaryVat: { bg: "ДДС върху нотариалната такса", en: "VAT on the notary fee" },
  dealLnRegistry: { bg: "Вписване в Имотния регистър", en: "Property Register entry" },
  dealLnTransferTax: { bg: "Местен данък", en: "Municipal transfer tax" },
  dealLnTransferRelief: { bg: "Намаление за млади семейства", en: "Young-family reduction" },
  dealLnCommission: { bg: "Комисиона на брокера", en: "Broker's commission" },
  dealLnMortgageNotary: { bg: "Нотариална такса за ипотеката", en: "Notary fee for the mortgage" },
  dealLnMortgageNotaryVat: {
    bg: "ДДС върху таксата за ипотеката",
    en: "VAT on the mortgage notary fee",
  },
  dealLnMortgageRegistry: { bg: "Вписване на ипотеката", en: "Registering the mortgage" },
  dealLnIncomeTax: { bg: "Данък върху дохода от продажбата", en: "Income tax on the sale" },
  // What each line is for, under its name, in words that need no law. The
  // article it comes from is one tap away (`dealCite…`, `dealWhy…`).
  dealForNotary: {
    bg: "На нотариуса, пред когото се подписва сделката.",
    en: "To the notary the deal is signed in front of.",
  },
  dealForNotaryDraft: {
    bg: "На нотариуса, че е написал и проекта на акта.",
    en: "To the notary for writing the draft of the deed as well.",
  },
  dealForVat: {
    bg: "{pct}% върху таксата, ако нотариусът е регистриран по ДДС.",
    en: "{pct}% on the fee, if the notary is registered for VAT.",
  },
  dealForRegistry: {
    bg: "Държавата записва, че имотът вече е твой.",
    en: "The state records that the property is now yours.",
  },
  dealForTransferTax: {
    bg: "Веднъж, на общината: {pct}% от цената.",
    en: "Once, to the municipality: {pct}% of the price.",
  },
  dealForTransferTaxValuation: {
    bg: "Веднъж, на общината: {pct}% от данъчната оценка, защото е над цената.",
    en: "Once, to the municipality: {pct}% of the tax valuation, because it is above the price.",
  },
  dealForTransferRelief: {
    bg: "По-малко местен данък за млади семейства с дете.",
    en: "Less municipal tax for young families with a child.",
  },
  dealForCommission: {
    bg: "По договора ти с брокера. В него пише и кога се плаща.",
    en: "Under your contract with the broker, which also says when it is due.",
  },
  dealForMortgageNotary: {
    bg: "За втория акт, с който имотът става залог за кредита.",
    en: "For the second deed, which makes the property security for the loan.",
  },
  dealForMortgageRegistry: {
    bg: "Държавата записва, че имотът е залог.",
    en: "The state records that the property is security for a loan.",
  },
  dealForIncomeTax: {
    bg: "Върху печалбата, а не върху цялата цена.",
    en: "On the gain, not on the whole price.",
  },
  dealForInherited: {
    bg: "За наследен имот не се плаща.",
    en: "There is none on an inherited property.",
  },
  dealByLaw: { bg: "по какъв закон", en: "under which law" },
  dealByWhom: { bg: "кой я определя", en: "who sets it" },

  // The citation each line is drawn with, which is also what a printed sheet
  // keeps of it: the act and the article, short enough to sit under the label.
  dealCiteNotary: {
    bg: "Тарифа за нотариалните такси, т. 8 · ЗННД, чл. 96 и 97",
    en: "Notary Fees Tariff, item 8 · Notaries Act, art. 96 and 97",
  },
  dealCiteNotaryDraft: {
    bg: "Тарифа за нотариалните такси, т. 20, буква „а“",
    en: "Notary Fees Tariff, item 20(a)",
  },
  dealCiteVat: { bg: "ЗДДС, чл. 66, ал. 1, т. 1", en: "VAT Act, art. 66(1)(1)" },
  dealCiteRegistry: {
    bg: "Тарифа за таксите на Агенцията по вписванията, чл. 2, ал. 1",
    en: "Registry Agency Fees Tariff, art. 2(1)",
  },
  dealCiteTransferTax: {
    bg: "ЗМДТ, чл. 45, 46 и 47 · наредбата на общината",
    en: "Local Taxes and Fees Act, art. 45, 46 and 47 · the municipal ordinance",
  },
  dealCiteTransferRelief: { bg: "ЗМДТ, чл. 47а", en: "Local Taxes and Fees Act, art. 47a" },
  dealCiteCommission: { bg: "договорът с брокера", en: "the contract with the broker" },
  dealCiteMortgageNotary: {
    bg: "Тарифа за нотариалните такси, т. 8 · ЗННД, чл. 97, ал. 1, т. 7",
    en: "Notary Fees Tariff, item 8 · Notaries Act, art. 97(1)(7)",
  },
  dealCiteIncomeTax: {
    bg: "ЗДДФЛ, чл. 13, 33 и 48",
    en: "Personal Income Tax Act, art. 13, 33 and 48",
  },
  dealCiteInherited: {
    bg: "ЗДДФЛ, чл. 13, ал. 1, т. 26",
    en: "Personal Income Tax Act, art. 13(1)(26)",
  },

  // What opens under a citation: one sentence on how the line is worked out.
  dealWhyNotary: {
    bg: "По таблицата в т. 8, върху по-голямото от цената и данъчната оценка. Тарифата е в левове и всяка сума от нея е превърната в евро по закона за еврото.",
    en: "From the table in item 8, on the larger of the price and the tax valuation. The tariff is in leva and each of its figures is converted to euro under the euro act.",
  },
  dealWhyNotaryDraft: {
    bg: "Когато нотариусът пише и проекта на акта, за проекта се плаща още веднъж таксата по т. 8.",
    en: "When the notary also writes the draft of the deed, the draft costs the item 8 fee once more.",
  },
  dealWhyVat: {
    bg: "Нотариус, регистриран по ДДС, начислява {pct}% върху таксите си. Ако твоят не е регистриран, тази сума не се плаща.",
    en: "A notary registered for VAT adds {pct}% to their fees. If yours is not registered, this amount is not charged.",
  },
  dealWhyRegistry: {
    bg: "{rate}% от сумата, върху която е таксуван актът, но не по-малко от €{min}.",
    en: "{rate}% of the amount the deed was charged on, and no less than €{min}.",
  },
  dealWhyTransferTax: {
    bg: "Общината определя процента между {min}% и {max}%; в София е {sofia}%. Плаща го купувачът, освен ако не сте се уговорили друго.",
    en: "The municipality sets the rate between {min}% and {max}%; in Sofia it is {sofia}%. The buyer pays it unless you agreed otherwise.",
  },
  dealWhyTransferRelief: {
    bg: "{pct}% по-малко данък, ако купувачите са съпрузи, и двамата под 30 години, с поне едно дете, жилището е единственото им в деня на покупката, цената и данъчната оценка са до €{cap} и никой от двамата няма просрочени данъци, осигуровки или други задължения към държавата и общината. Нотариусът проверява условията.",
    en: "{pct}% less tax if the buyers are a married couple, both under 30, with at least one child, the home is their only one on the day of the purchase, the price and the tax valuation are up to €{cap}, and neither owes unpaid taxes or other public obligations open to enforcement. The notary checks the conditions.",
  },
  // Before the condition, and only until its day: after it, a date in front
  // reads as news.
  dealReliefFrom: { bg: "От {from}:", en: "From {from}:" },
  dealWhyCommission: {
    bg: "Процентът е този от договора ти с брокера. Никой закон не го определя.",
    en: "The rate is whatever your contract with the broker says. No law sets it.",
  },
  dealWhyMortgageNotary: {
    bg: "Актът за ипотека е по същата таблица, тук върху сумата на кредита. Ако банката впише по-голяма сума, с лихви и разноски, таксите растат с нея.",
    en: "The mortgage deed follows the same table, here on the amount of the loan. If the bank registers a larger sum, interest and costs included, the fees grow with it.",
  },
  dealWhyMortgageRegistry: {
    bg: "Същото правило като за вписването на имота: {rate}% от сумата, но не по-малко от €{min}.",
    en: "The same rule as for registering the property: {rate}% of the amount, and no less than €{min}.",
  },
  dealWhyIncomeTax: {
    bg: "{rate}% върху печалбата, след като законът приспадне {exp}% от нея като разходи.",
    en: "{rate}% of the gain, after the law deducts {exp}% of it as expenses.",
  },

  // The answer, over the receipt.
  dealBuyOnTopK: {
    bg: "над цената, в деня на сделката ({pct}% от нея)",
    en: "on top of the price, due on the day ({pct}% of it)",
  },
  dealBuyInAll: { bg: "ти трябват общо, с цената", en: "is what you need in all, with the price" },
  dealBuyOwn: {
    bg: "трябва да имаш свои: за частта от цената, която кредитът не покрива, и за разходите",
    en: "is what you need of your own: for the part of the price the loan does not cover, and for the costs",
  },
  // The loan is an assumption of the sums, the most БНБ's limit permits, and
  // is said as one: «банката може да даде» reads as what a bank will lend.
  dealBuyWithLoan: {
    bg: "Сметката е с най-големия кредит, който БНБ позволява: €{loan}, или {ltv}% от цената. Самоучастието е €{down}.",
    en: "The sums take the largest loan the central bank (BNB) allows: €{loan}, or {ltv}% of the price. The down payment is €{down}.",
  },
  dealBuyPayment: {
    bg: "Вноската е €{pm} на месец за {t} години при лихва {r}%.",
    en: "The payment is €{pm} a month over {t} years at {r}%.",
  },
  dealRateNew: {
    bg: "Лихвата е средната по новите жилищни кредити в България за {p}, по данни на ЕЦБ.",
    en: "The rate is the average on new home loans in Bulgaria for {p}, from ECB data.",
  },
  dealRateStock: {
    bg: "Лихвата е средната по жилищните кредити, които вече се изплащат, за {p}, по данни на БНБ.",
    en: "The rate is the average on home loans already being repaid for {p}, from BNB data.",
  },
  // The link mark after the rate's source sentence, named in words for a screen reader.
  dealRateSrcK: { bg: "източникът на лихвата", en: "the rate's source" },
  dealRateOffline: {
    bg: "Данните за лихвата не се заредиха, затова засега смятаме с временно число.",
    en: "The rate data did not load, so for now the sum uses a temporary figure.",
  },
  dealBuyShare: {
    bg: "Това е {s}% от дохода ти на ръка. Нашата граница е {cap}%, по-строга от {dsti}%, които БНБ допуска.",
    en: "That is {s}% of your take-home income. Our line is {cap}%, stricter than the {dsti}% BNB allows.",
  },
  dealBuyOver: {
    bg: "Вноската е с €{gap} над границата.",
    en: "The payment is €{gap} over the line.",
  },
  dealBuyUnder: {
    bg: "Вноската е с €{gap} под границата.",
    en: "The payment is €{gap} under the line.",
  },
  dealBuyAt: { bg: "Вноската е на границата.", en: "The payment is at the line." },
  dealBuyNoNet: {
    bg: "Напиши заплатата си на ръка и ще видиш каква част от нея отива за вноската.",
    en: "Type your take-home pay and you will see what share of it the payment takes.",
  },
  // What was taken off, named: a seller still repaying a loan on the home
  // reads «след сделката» as the money in hand, and the loan is not in it.
  dealSellKeptK: {
    bg: "остават ти след данъка и комисионата",
    en: "you keep after the tax and the commission",
  },
  dealSaleExemptA: {
    bg: "Данък няма: жилището е твое повече от {n} години и е първото, което продаваш без данък през годината.",
    en: "No tax: the home has been yours for more than {n} years and is the first you sell tax-free this year.",
  },
  dealSaleExemptB: {
    bg: "Данък няма: имотът е твой повече от {n} години, а до {k} такива на година се продават без данък.",
    en: "No tax: the property has been yours for more than {n} years, and up to {k} such properties a year sell tax-free.",
  },
  dealSaleInherited: {
    bg: "Данък няма: продажбата на наследен имот не се облага.",
    en: "There is no tax: selling an inherited property is not taxed.",
  },
  dealSaleTaxed: {
    bg: "Печалбата е €{gain}. Законът признава {exp}% от нея за разходи и облага останалите €{taxable} с {rate}%.",
    en: "The gain is €{gain}. The law counts {exp}% of it as expenses and taxes the remaining €{taxable} at {rate}%.",
  },
  dealSaleNoGain: {
    bg: "Цената не е по-висока от цената при покупката, затова печалба и данък няма.",
    en: "The price is no higher than what you paid, so there is no gain and no tax.",
  },
  dealSaleFreeFrom: {
    bg: "Ако продадеш на {date} или по-късно, данък няма.",
    en: "Sell on {date} or later and there is no tax.",
  },
  dealSaleNeedsDates: {
    bg: "Избери датата на покупката. Ако имотът е твой повече от {n} години, данък няма. Иначе е €{per} на всеки €1000 печалба.",
    en: "Pick the date you bought it. If the property has been yours for more than {n} years, there is no tax. Otherwise it is €{per} on every €1,000 of gain.",
  },
  dealSaleReversed: {
    bg: "Датата на покупката е след датата на сделката.",
    en: "The purchase date is after the date of the deal.",
  },
  dealSaleNeedsPrice: {
    bg: "Тази продажба се облага. Напиши цената при покупката, за да се сметне данъкът.",
    en: "This sale is taxed. Type what you paid for it and the tax will be worked out.",
  },

  // Under a box the page could not use as typed.
  dealPctUnread: {
    bg: "Тук трябва процент, например 3. Дотогава смятаме с {pct}%.",
    en: "This needs a percentage, for example 3. Until then the sum uses {pct}%.",
  },
  dealPctClamped: {
    bg: "Законът позволява между {min}% и {max}%, затова смятаме с {pct}%.",
    en: "The law allows between {min}% and {max}%, so the sum uses {pct}%.",
  },
  // Somebody quoted 3000 € types 3000, and as a percentage it is thirty homes.
  commissionUnread: {
    bg: "Тук трябва процент, например 3. Дотогава смятаме без комисиона.",
    en: "This needs a percentage, for example 3. Until then there is no commission in the sum.",
  },
  dealNoSuchDay: {
    bg: "Такава дата няма, затова смятаме по закона, който важи днес.",
    en: "There is no such date, so the sum follows the law in force today.",
  },

  // The texts behind the links, by the ids `view/deal.js#DEAL_ACTS` gives
  // them. Each names the issue of the gazette, or the copy, it was read in.
  dealActNotaryTariff: {
    bg: "Тарифа за нотариалните такси, ДВ бр. 39 от 2009 г.",
    en: "Notary Fees Tariff, State Gazette No. 39 of 2009",
  },
  dealActNotaryAct: {
    bg: "Закон за нотариусите и нотариалната дейност",
    en: "Notaries and Notarial Activity Act",
  },
  dealActRegistryTariff: {
    bg: "Тарифа за таксите на Агенцията по вписванията, ДВ бр. 13 от 2014 г.",
    en: "Registry Agency Fees Tariff, State Gazette No. 13 of 2014",
  },
  dealActEuroAct: {
    bg: "Закон за въвеждане на еврото в Република България, чл. 11 до 13",
    en: "Euro Adoption Act, art. 11 to 13",
  },
  dealActVat: { bg: "ЗДДС, ДВ бр. 63 от 2006 г.", en: "VAT Act, State Gazette No. 63 of 2006" },
  dealActLocalTax: {
    bg: "ЗМДТ, чл. 47, ДВ бр. 95 от 2009 г.",
    en: "Local Taxes and Fees Act, art. 47, State Gazette No. 95 of 2009",
  },
  dealActSofia: {
    bg: "Решение № 1036 на Столичния общински съвет от 18 декември 2025 г.",
    en: "Sofia Municipal Council Decision No. 1036 of 18 December 2025",
  },
  dealActRelief: {
    bg: "ЗМДТ, чл. 47а, ДВ бр. 110 от 2026 г.",
    en: "Local Taxes and Fees Act, art. 47a, State Gazette No. 110 of 2026",
  },
  dealActIncomeTax: {
    bg: "ЗДДФЛ, ДВ бр. 95 от 2006 г.",
    en: "Personal Income Tax Act, State Gazette No. 95 of 2006",
  },
  dealActIncomeTax2009: {
    bg: "ЗДДФЛ, чл. 13, изм. ДВ бр. 95 от 2009 г.",
    en: "Personal Income Tax Act, art. 13 as amended, State Gazette No. 95 of 2009",
  },
  dealActIncomeTaxRate: {
    bg: "ЗДДФЛ, чл. 48, изм. ДВ бр. 113 от 2007 г.",
    en: "Personal Income Tax Act, art. 48 as amended, State Gazette No. 113 of 2007",
  },

  // `/ceni/`, the price list.
  prcTagline: { bg: "цените", en: "prices" },
  // One line on a phone in both languages: a second is a list row off screen.
  prcH1: { bg: "Какво поскъпна в България", en: "What costs more in Bulgaria" },
  // The answer, for the window the reader chose, in the words the rows under it
  // use. 100 € and never a shop's sum: nothing on the page is a shelf price.
  prcLedeEuro: {
    bg: "Каквото струваше 100 € през {from}, месеца преди еврото, през {to} струва средно {v}.",
    en: "What cost €100 in {from}, the month before the euro, costs {v} on average in {to}.",
  },
  prcLede: {
    bg: "Каквото струваше 100 € през {from}, през {to} струва средно {v}.",
    en: "What cost €100 in {from} costs {v} on average in {to}.",
  },
  prcLedeNote: {
    bg: "Това са промени на цените, не цени от магазина.",
    en: "These are changes in prices, not prices in a shop.",
  },
  // Under the everyday rows, with the two rows as links after it. The line
  // about small ones is what makes «най-голямата» true (`headlineMovers`).
  prcExtremesEuro: {
    bg: "Най-големите промени от еврото насам, без дребните разходи (под {w} от всеки 100 €):",
    en: "The biggest changes since the euro, leaving out small spending (under {w} of every €100):",
  },
  prcExtremesY1: {
    bg: "Най-големите промени за 12 месеца, без дребните разходи (под {w} от всеки 100 €):",
    en: "The biggest changes over 12 months, leaving out small spending (under {w} of every €100):",
  },
  prcExtremesLong: {
    bg: "Най-големите промени от {from} насам, без дребните разходи (под {w} от всеки 100 €):",
    en: "The biggest changes since {from}, leaving out small spending (under {w} of every €100):",
  },
  prcSearchLabel: { bg: "Търси", en: "Search" },
  prcSearchHint: { bg: "хляб, ток, нафта, сирене", en: "bread, electricity, diesel" },
  // The rows on screen, a folded parent and child counted once. Rows, because
  // the groups that sum the others are counted with the goods and services.
  prcCountAll: { bg: "Всички {n} реда, с групите", en: "All {n} rows, groups included" },
  prcCountEveryday: { bg: "{n} стоки и сметки", en: "{n} goods and bills" },
  prcCount: { bg: "{k} от {n}", en: "{k} of {n} rows" },
  // Never echoes the query: what a reader typed goes to the input and to
  // `view/prices.js#queryTerms`, and nowhere else (`site/AGENTS.md`).
  prcNone: { bg: "Нищо не отговаря.", en: "Nothing matches." },
  // Under the first rows of the whole list (`view/prices.js#listCut`).
  prcShowAll: { bg: "Покажи всичките {n} реда", en: "Show all {n} rows" },
  // Under the everyday rows: the way to the rest, by what the reader gets.
  prcSeeAll: {
    bg: "Виж всички {n} стоки, услуги и групи",
    en: "See all {n} goods, services and groups",
  },
  // The ask is the way back to the box (`JumpTo`).
  prcNoneTry: {
    bg: "Опитай с една дума или с началото ѝ.",
    en: "Try a single word, or the start of one.",
  },
  prcClear: { bg: "Изчисти търсенето", en: "Clear the search" },
  // The menu the list is browsed by; each division is named the way the
  // calculator names it (`PRICE_GROUP_NAMES`).
  prcGroupsLabel: { bg: "Групи", en: "Groups" },
  prcGroupEveryday: { bg: "Всеки ден", en: "Everyday" },
  prcGroupAll: { bg: "Всички", en: "All" },
  prcCountGroup: { bg: "{n} реда в „{g}“", en: "{n} rows in “{g}”" },
  prcCountIn: { bg: "{k} от {n} в „{g}“", en: "{k} of {n} rows in “{g}”" },
  prcNoneIn: { bg: "В „{g}“ нищо не отговаря.", en: "Nothing in “{g}” matches." },
  prcNoneAll: { bg: "Търси във всички групи", en: "Search every group" },
  prcWinLabel: { bg: "Период", en: "Period" },
  // «Насам», as the calculator names it: a bare «от еврото» reads as «because
  // of the euro», which is the one thing the index cannot tell.
  prcWinEuro: { bg: "от еврото насам", en: "since the euro" },
  prcWinY1: { bg: "12 месеца", en: "12 months" },
  prcWinLong: { bg: "от {y}", en: "since {y}" },
  prcSortLabel: { bg: "Подреди", en: "Order" },
  prcSortRise: { bg: "най-поскъпнали", en: "risen most" },
  prcSortFall: { bg: "най-поевтинели", en: "fallen most" },
  prcSortWeight: { bg: "големи разходи", en: "biggest spending" },
  prcSortTree: { bg: "по групи", en: "by group" },
  prcCaption: {
    bg: "Промяна на цените до {to} (Евростат)",
    en: "Price changes to {to} (Eurostat)",
  },
  // One line on a phone, where the list's first rows need the second. With a
  // division chosen it is also what paper says the list was narrowed to.
  prcCaptionIn: {
    bg: "Промяна на цените в „{g}“ до {to} (Евростат)",
    en: "Price changes in “{g}” to {to} (Eurostat)",
  },
  prcColItem: { bg: "Стока или услуга", en: "Item" },
  prcColCheck: { bg: "Източник", en: "Source" },
  prcCheck: { bg: "провери в Евростат", en: "check at Eurostat" },
  // The change in money, under every name. Written «от … на …» rather than with
  // an arrow, because an arrow between two prices is how a shop draws a sale.
  prcRowMoney: { bg: "от {base} на {v}", en: "from {base} to {v}" },
  // In place of the money when the list is ordered by it, and in the opened
  // row: a bare «2,16%» under a name reads as a price change. {w} is
  // `view/prices.js#ofHundred`, which writes the three under it.
  prcShare: { bg: "{w} от всеки 100 €", en: "{w} of every €100" },
  prcCents: { bg: "{n} цента", en: "{n} cents" },
  prcOneCent: { bg: "1 цент", en: "1 cent" },
  prcUnderCent: { bg: "под 1 цент", en: "less than 1 cent" },
  // Only on a name the list holds twice (`view/prices.js#priceRows`).
  prcRowIn: { bg: "в групата „{g}“", en: "in the group “{g}”" },
  prcStartsLate: { bg: "от {m}", en: "from {m}" },
  prcNoRate: { bg: "още няма", en: "none yet" },
  // A row's change in money, under its name (`view/prices.js#priceStory`).
  // 100 € stands for any amount: the index is a ratio of two readings.
  // The sentence a reader quotes, so it carries the euro's caveat itself.
  prcMoneyEuro: {
    bg: "Каквото струваше 100 € през {from}, месеца преди еврото, през {to} струва {v}. Колко от разликата е заради еврото, числата не казват.",
    en: "What cost €100 in {from}, the month before the euro, costs {v} in {to}. The figures do not say how much of the difference is down to the euro.",
  },
  prcMoneyLong: {
    bg: "Каквото струваше 100 € през {from}, през {to} струва {v}.",
    en: "What cost €100 in {from} costs {v} in {to}.",
  },
  prcHistHead: {
    bg: "Колко струва всеки декември това, което през {from} струваше 100 €",
    en: "What cost €100 in {from}, December by December",
  },
  prcHistLate: {
    bg: "Евростат публикува този ред от {m}, затова графика от {y} няма.",
    en: "Eurostat publish this series from {m}, so there is no chart from {y}.",
  },
  prcStoryShare: {
    bg: "Хората дават за това {w} от всеки 100 €, които харчат.",
    en: "Households spend {w} of every €100 on this.",
  },
  // Only on a row the page calls by a shorter name (`price-names.js`).
  prcStoryOfficial: { bg: "Официално име: {name}", en: "Official name: {name}" },
  // The readings the sentences above are worked out from (P3).
  prcStoryInputs: {
    bg: "Сметката е наша. Евростат води цената като число, при 100 за {b}: {list}.",
    en: "The sum is ours. Eurostat track the price as a number, with {b} at 100: {list}.",
  },
  prcStoryReading: { bg: "{v} за {m}", en: "{v} for {m}" },
  prcStoryCheck: { bg: "Числата в Евростат", en: "The figures at Eurostat" },
  prcPartMovers: {
    bg: "За тях отиват над {w} от всеки 100 €",
    en: "Over {w} of every €100 goes on these",
  },
  // The reason given is arithmetic: a share under a tenth of a percent moves
  // the all-items index by under a thousandth of its own change, whatever it is.
  prcPartSmall: {
    bg: "За тях отиват под {w} от всеки 100 €. Почти не променят общото поскъпване, затова са отделно.",
    en: "Under {w} of every €100 goes on these. They barely move the overall change, so they stand apart.",
  },
  prcPartGroups: {
    bg: "Групи. Всяка обединява няколко от горните.",
    en: "Groups. Each one combines several of the items above.",
  },
  // The served list only: with the bundle the menu says it.
  prcPartEveryday: { bg: "Всеки ден", en: "Everyday" },
  prcPartRest: { bg: "Всичко останало, по групи", en: "Everything else, by group" },
  // Eurostat's reuse terms ask that a translation say it is one (docs/legal.md
  // §"The ECOICOP names"): under the list, in the opened row beside the name
  // Eurostat give it, under the table where every name is one, and by name in
  // the method note, which a reader without scripts has too. Only the Bulgarian
  // page prints them.
  prcOurs: {
    bg: "Дългите имена са съкратени, няколко са наш превод. Официалното е в отворения ред.",
    en: "Long names are shortened, and a few of the Bulgarian ones are our own translation. The official one is in the opened row.",
  },
  prcStoryOurs: {
    bg: "Името на български е наш превод. В Евростат е „{name}“.",
    en: "The Bulgarian name is our own translation. Eurostat's is “{name}”.",
  },
  prcSplitOurs: {
    bg: "Имената тук са наш превод.",
    en: "The Bulgarian names here are our own translation.",
  },
  prcHowOurs: {
    bg: "Където регламентът няма име за реда, сме превели това на Евростат: {names}.",
    en: "Where the regulation has no Bulgarian name for a row, we have translated Eurostat's: {names}.",
  },
  // The same terms, for a name we shortened (`price-names.js`).
  prcShortened: {
    bg: "Дългите имена са съкратени. Официалното е в отворения ред.",
    en: "Long names are shortened. The official one is in the opened row.",
  },
  // Parts and never halves: «половина» reads as 50%, and what goes on each is
  // printed under its name.
  prcSplitHead: { bg: "Кое поскъпна повече", en: "Which rose more" },
  prcSplitLede: {
    bg: "Делим всичко, за което хората харчат, на две части и гледаме коя поскъпна повече. Правим го по три начина.",
    en: "We split everything people spend on into two parts and see which rose more. We do it three ways.",
  },
  prcSplitCaption: {
    bg: "Промяна на цените до {to} (Евростат)",
    en: "Price changes to {to} (Eurostat)",
  },
  prcSplitColPart: { bg: "Част от разходите", en: "Part of the spending" },
  // The way in from the calculator's open group and from /how/'s table.
  prcFromBasket: {
    bg: "Всяка стока и услуга в групата и как се е променила цената ѝ",
    en: "Every item in this group and how its price has changed",
  },
  prcFromHow: {
    bg: "Всяка стока и услуга в кошницата и как се е променила цената ѝ",
    en: "Every item in the basket and how its price has changed",
  },
  // Under the calculator's ranked groups, for the one that weighs most; {c}
  // is the group's name.
  prcFromRank: { bg: "Цените в „{c}“ стока по стока", en: "Prices in “{c}”, item by item" },
  prcHowHead: { bg: "Как е сметнато", en: "How it is worked out" },
  prcHowEuro: {
    bg: "От еврото насам: цената през {to} срещу {from}, последния месец преди еврото. Колко от промяната се дължи на еврото, числата не казват.",
    en: "Since the euro: the price in {to} against {from}, the last month before the euro. The figures do not say how much of the change is due to the euro.",
  },
  prcHowEveryday: {
    bg: "„Всеки ден“ са {n} стоки и сметки, които се купуват или плащат редовно. Подборът е наш, един и същ всеки месец, и не зависи от това кое е поскъпнало.",
    en: "“Everyday” is {n} goods and bills that people buy or pay regularly. The choice is ours, the same every month, and does not depend on what has risen.",
  },
  prcHowY1: {
    bg: "12 месеца: годишната промяна за {to}, както я публикува Евростат.",
    en: "12 months: the annual change for {to}, as Eurostat publish it.",
  },
  prcHowLong: {
    bg: "От {y}: цената през {to} срещу {from}. Където Евростат започва по-късно, клетката казва откога и нищо не се досмята.",
    en: "Since {y}: the price in {to} against {from}. Where Eurostat start later, the cell says when, and nothing is filled in.",
  },
  prcHowWeight: {
    bg: "Колко от всеки 100 € отиват за една стока или услуга, е от Евростат. С толкова я брои и в общата инфлация за {wy} г. Тук е закръглено, а точното число е в таблицата за сваляне.",
    en: "How much of every €100 goes on an item is from Eurostat, who count it at that share in overall inflation for {wy}. It is rounded here, and the exact figure is in the table you can download.",
  },
  prcHowAverage: {
    bg: "Всяка цена е средна за цялата страна и за цял клас стоки или услуги, а не цената в един магазин.",
    en: "Each price is a national average over a whole class of goods or services, not the price in one shop.",
  },
  // `prc_hicp_esms`, read 2026-12-20: «set or affected by decisions of
  // government bodies». The official name, for whoever looks it up there.
  prcHowAp: {
    bg: "Цените, които държавата определя или на които влияе, Евростат нарича административно определяни: зависят от решения на държавни органи.",
    en: "The prices the state sets or influences are what Eurostat call administered prices: set, or affected, by decisions of government bodies.",
  },
  prcHowOne: {
    bg: "Когато група съдържа една-единствена стока или услуга със същите числа, двете са един ред.",
    en: "Where a group holds a single item with the same figures, the two are one row.",
  },
  prcHowNames: {
    bg: "Официалните имена са от Делегиран регламент (ЕС) 2024/3159, който определя групите. Дългите сме съкратили и пълното е в отворения ред.",
    en: "The official English names are Eurostat's, without the tag that says whether an item is a good that lasts, one that is used up, or a service. We have shortened the long ones, and the full one is in the opened row. The Bulgarian ones are from Commission Delegated Regulation (EU) 2024/3159, which defines the classification.",
  },
  prcHowLaw: { bg: "Регламентът в EUR-Lex", en: "The regulation on EUR-Lex" },
  // НСИ collect and compile, Eurostat publish (`verify_copy.mjs` holds who
  // builds the index).
  prcHowSource: {
    bg: "Цените ги събира всеки месец НСИ, а Евростат публикува промените и процента от разходите. Връзката на всеки ред отваря числата му там.",
    en: "NSI collect the prices every month, and Eurostat publish the changes and the shares of spending. The link on each row opens its own figures there.",
  },
  // The list as a file (`Prices.svelte#download`); its button is `takeTable`.
  prcCsvWhat: {
    bg: "Промяна на цените в България по стоки и услуги",
    en: "Price changes in Bulgaria, item by item",
  },
  prcCsvWhatIn: {
    bg: "Промяна на цените в България, „{g}“",
    en: "Price changes in Bulgaria, “{g}”",
  },
  prcCsvCode: { bg: "Код", en: "Code" },
  prcCsvWeight: { bg: "Тегло в кошницата {y}, ‰", en: "Basket weight {y}, ‰" },
  prcCsvBase: { bg: "Индексът е 100 през", en: "Index is 100 in" },
  prcCsvIndex: { bg: "Индекс, {m}", en: "Index, {m}" },
  prcCsvChange: { bg: "Промяна, {w}, %", en: "Change, {w}, %" },
  prcCsvOurs: {
    bg: "Тези колони сме ги сметнали ние от индекса на Евростат: {cols}. Всяка показва промяната между две от колоните с индекса на същия ред, закръглена като на страницата. Останалите числа са на Евростат, непроменени.",
    en: "Our arithmetic on Eurostat's index, by column: {cols}. Each is the change between two of the same row's index columns, rounded as the page prints it. Every other figure is Eurostat's, unaltered.",
  },
  // The same terms on a translation (`prcOurs`), in the file by code.
  prcCsvOursNames: {
    bg: "Имената на български на тези редове са наш превод: {codes}.",
    en: "The Bulgarian names of these rows are our own translation: {codes}.",
  },

  // `/evropa/`, Bulgaria among the 27 (`src/Europe.svelte`).
  euTagline: { bg: "България в ЕС", en: "Bulgaria in the EU" },
  // Each figure's name over its three bars, in its file and in its chart's name.
  // БВП and инфлация are said after what they are, never instead of it.
  euFigPriceLevel: { bg: "Каквото в ЕС струва 100 €", en: "What costs €100 in the EU" },
  euFigNetEarnings: { bg: "Заплата на ръка за година", en: "Take-home pay for a year" },
  euFigMinimumWage: { bg: "Минимална заплата на месец", en: "Minimum wage a month" },
  euFigInflation: {
    bg: "Поскъпване за година (инфлация)",
    en: "Price rises in a year (inflation)",
  },
  euFigUnemployment: {
    bg: "Хора без работа (безработица)",
    en: "People out of work (unemployment)",
  },
  euFigGdp: { bg: "Производство на човек (БВП)", en: "Output per person (GDP)" },
  // What a ranking's bars are, over the chart: its axis said in words.
  euAxisPriceLevel: {
    bg: "цените, ако средните в ЕС са 100%",
    en: "prices, with the EU average as 100%",
  },
  euAxisNetEarnings: { bg: "евро на ръка за година", en: "euro take-home a year" },
  euAxisMinimumWage: { bg: "евро на месец, преди данъка", en: "euro a month, before tax" },
  euAxisMinimumPps: {
    bg: "на месец, преизчислено по цените във всяка държава",
    en: "a month, adjusted for prices in each country",
  },
  euAxisInflation: {
    bg: "с колко поскъпна животът за 12 месеца",
    en: "how much prices rose in 12 months",
  },
  euAxisUnemployment: {
    bg: "без работа, от всички, които работят или търсят работа",
    en: "out of work, of everyone working or looking for work",
  },
  euAxisGdp: {
    bg: "произведеното на човек, ако средното в ЕС е 100%",
    en: "output per person, with the EU average as 100%",
  },
  // The unit a table's figures are in, as its column says it.
  euColShareEu: { bg: "% от средното за ЕС", en: "% of the EU average" },
  euColEurYear: { bg: "€ на ръка за година", en: "€ take-home a year" },
  euColEurMonth: { bg: "€ на месец, бруто", en: "€ a month, gross" },
  euColPpsMonth: { bg: "СПС на месец, бруто", en: "PPS a month, gross" },
  euColRateYear: { bg: "% за 12 месеца", en: "% over 12 months" },
  euColLabour: { bg: "% от работната сила", en: "% of the labour force" },
  // A place in words, said from its nearer end (`view/europe.js#euStandingText`):
  // «най-ниските цени в ЕС», never «27-мо място по най-високи цени».
  euNounPrices: { bg: "цени", en: "prices" },
  euNounPay: { bg: "заплата на ръка", en: "take-home pay" },
  euNounMinimum: { bg: "минимална заплата", en: "minimum wage" },
  euNounInflation: { bg: "инфлация", en: "inflation" },
  euNounWork: { bg: "безработица", en: "unemployment" },
  euNounGdp: { bg: "производство на човек", en: "output per person" },
  euAmongAll: { bg: "в ЕС", en: "in the EU" },
  euAmongPaid: {
    bg: "от {n}-те държави, които имат такава",
    en: "of the {n} countries that have one",
  },
  euAmongKnown: { bg: "от {n}-те държави с данни", en: "of the {n} countries with a figure" },
  euLevel: { bg: ", наравно с {names}", en: ", level with {names}" },
  euLevelMany: { bg: ", наравно с още {n} държави", en: ", level with {n} other countries" },
  euMiddle: {
    bg: "{noun}: точно по средата, с по {n} държави над и под България",
    en: "{noun}: right in the middle, with {n} countries above Bulgaria and {n} below",
  },
  euChart: {
    bg: "{what}, {when}: {of} държави от най-високото към най-ниското, от {top} с {topV} до {bottom} с {bottomV}. България: {bgV}. {place}.",
    en: "{what}, {when}: {of} countries from highest to lowest, from {top} at {topV} to {bottom} at {bottomV}. Bulgaria: {bgV}. {place}.",
  },
  euReadoutHint: {
    bg: "Стрелките нагоре и надолу четат държавите една по една.",
    en: "The up and down arrow keys read the members one by one.",
  },
  // The comparison: Bulgaria, one country of the reader's choosing, and the EU.
  euWithK: { bg: "Сравни България с друга държава", en: "Compare Bulgaria with another country" },
  euWithPick: { bg: "друга държава", en: "another country" },
  euWithExample: { bg: "Пример: {name}", en: "Example: {name}" },
  euNoFigure: { bg: "няма данни", en: "no figure" },
  euNoMinimum: { bg: "няма такава", en: "has none" },
  euNoAverage: { bg: "не се смята", en: "not worked out" },
  euShortEu: { bg: "ЕС", en: "EU" },
  euUnitK: { bg: "Как да се сравнят заплатите", en: "How to compare the pay" },
  euUnitEur: { bg: "в евро", en: "in euro" },
  euUnitPps: { bg: "според цените там", en: "by prices there" },
  euTbl: { bg: "{what}: всяка държава и ЕС", en: "{what}: every member and the EU" },
  euOpenAll: { bg: "Виж всички {n} държави", en: "See all {n} countries" },
  euFileWhat: { bg: "{what}, по държави от ЕС", en: "{what}, by EU member" },
  euWhatK: {
    bg: "Какво точно мери това и числата в таблица",
    en: "What exactly this measures, and the numbers as a table",
  },
  euOnwardK: { bg: "Още за числата", en: "More on the numbers" },

  // --- /inflacia/: a sum from an earlier year ------------------------------
  omTagline: { bg: "старите пари днес", en: "what past money is worth" },
  omSumK: { bg: "Сума", en: "Amount" },
  omYearK: { bg: "От коя година", en: "From which year" },
  omYear: { bg: "{y} г.", en: "{y}" },
  // A reader remembers the figure in leva and types it in euro.
  omLeva: { bg: "{v} лв. тогава", en: "{v} leva back then" },
  omEg: { bg: "Пример със {sum} €.", en: "An example with €{sum}." },
  omEgYours: { bg: "Впиши своята сума", en: "Enter your own amount" },
  // «Каквото струваше» rather than «купуваха колкото»: the verb agrees with
  // «каквото» whatever sum is typed, and no preposition stands before the sum.
  omThen: {
    bg: "Каквото струваше {sum} € в края на {y} г., днес струва",
    en: "What cost €{sum} at the end of {y} now costs",
  },
  omBack: {
    bg: "А каквото днес струва {sum} €, тогава струваше {v}",
    en: "And what costs €{sum} today cost {v} then",
  },
  omLevaIn: { bg: "{v} лв.", en: "{v} leva" },
  omUp: {
    bg: "Оттогава цените са се вдигнали с общо {p}%.",
    en: "Prices have risen by {p}% in all since then.",
  },
  omDown: {
    bg: "Оттогава цените са паднали с общо {p}%.",
    en: "Prices have fallen by {p}% in all since then.",
  },
  omWhen: {
    bg: "Сравняваме цените от декември {y} г. с тези от {m}, последния месец с данни.",
    en: "We compare prices in December {y} with those in {m}, the latest month with data.",
  },
  omPathK: {
    bg: "Колко днешни пари са {sum} € от всяка година",
    en: "What €{sum} from each year is in today's money",
  },
  omPathHint: { bg: "Натисни година, за да я избереш.", en: "Tap a year to choose it." },
  omTableK: { bg: "Всички години в таблица", en: "Every year in a table" },
  omTableYear: { bg: "Година", en: "Year" },
  omTableNow: { bg: "{sum} € тогава са днес", en: "€{sum} then is today" },
  omTableThen: { bg: "{sum} € днес са тогава", en: "€{sum} today was then" },
  omBesideK: { bg: "{y} г. и сега", en: "{y} and now" },
  omPayK: { bg: "Средна заплата на месец", en: "Average pay a month" },
  omPaySub: { bg: "преди данъци и осигуровки", en: "before tax and contributions" },
  omHomeK: { bg: "Квадратен метър жилище", en: "A square metre of home" },
  omHomeCity: { bg: "Град", en: "City" },
  omHomeSub: { bg: "по обяви", en: "at asking prices" },
  omBreadK: { bg: "Хляб и зърнени храни", en: "Bread and cereals" },
  omFuelK: { bg: "Гориво за колата", en: "Car fuel" },
  // The euro is a measure and never a price: we hold no price of a loaf.
  omPerEuro: { bg: "каквото струваше {v}", en: "what used to cost {v}" },
  omThenK: { bg: "тогава", en: "then" },
  omNowK: { bg: "сега", en: "now" },
  omYearAverage: { bg: "средно за {y} г.", en: "the {y} average" },
  omSay: {
    bg: "Каквото струваше {sum} € в края на {y} г., през {m} струва {now} €.",
    en: "What cost €{sum} at the end of {y} cost €{now} in {m}.",
  },
  // Gross and asking are said inside the sentence: it is read without the page.
  omMetres: {
    bg: "През {y} г. една средна брутна заплата стигаше за {then} кв.\u00a0м жилище {where} по цените в обявите, сега за {now} кв.\u00a0м.",
    en: "In {y} one month's average gross pay bought {then} sq\u00a0m of home {where} at asking prices; now it buys {now} sq\u00a0m.",
  },
  omShareK: { bg: "Прати го на някого", en: "Send it to someone" },
  omShareNote: {
    bg: "Сумата, която пишеш, не влиза нито в картинката, нито в текста.",
    en: "The amount you type goes into neither the picture nor the text.",
  },
  omCardKicker: {
    bg: "Каквото струваше {sum} € в края на {y} г.",
    en: "What cost €{sum} at the end of {y}",
  },
  omCardNow: { bg: "струва днес", en: "is what it costs today" },
  omCardAlt: {
    bg: "Картинка: каквото струваше {sum} € в края на {y} г., днес струва {now} €. По данни на Евростат.",
    en: "Picture: what cost €{sum} at the end of {y} costs €{now} today. From Eurostat data.",
  },
  omCardSource: { bg: "Евростат, цени до {m}", en: "Eurostat, prices to {m}" },
  omHowK: { bg: "Как е сметнато", en: "How it is worked out" },

  // ---- /za-decata/: the child tax relief -----------------------------------
  // The words people search with. No year: the page answers for two of them.
  tbkTitle: {
    bg: "Данъчно облекчение за деца: колко ти се връща и докога | Вярно",
    en: "Child tax relief in Bulgaria: how much you get back and by when | Vyarno",
  },
  tbkTagline: { bg: "парите за децата", en: "money for children" },
  tbkH: {
    bg: "Данъчно облекчение за деца: колко ти се връща",
    en: "Child tax relief: how much you get back",
  },
  tbkLede: {
    bg: "Работещ родител може да си върне част от данъка. Иска се веднъж за всяка година.",
    en: "A working parent can get part of their tax back. It is claimed once for each year.",
  },
  tbkKidsK: { bg: "Колко деца под 18 години имаш?", en: "How many children under 18 do you have?" },
  tbkKid1: { bg: "дете", en: "child" },
  tbkKid2: { bg: "деца", en: "children" },
  tbkKid3: { bg: "или повече", en: "or more" },
  tbkDisK: {
    bg: "Има ли сред тях дете с увреждане 50% или повече?",
    en: "Does one of them have a disability of 50% or more?",
  },
  tbkNo: { bg: "Не", en: "No" },
  tbkYes: { bg: "Да", en: "Yes" },
  tbkUpTo: { bg: "За {year} г. ще си върнеш до", en: "For {year} you get back up to" },
  tbkGets: { bg: "За {year} г. ще си върнеш", en: "For {year} you get back" },
  tbkAbout: { bg: "За {year} г. ще си върнеш около", en: "For {year} you get back about" },
  tbkFullFrom: {
    bg: "Толкова се връща при поне {net} на месец на ръка през цялата година. Под тази заплата се връща колкото е данъкът ти.",
    en: "That is for take-home pay of at least {net} a month, all year. Under that pay you get back as much as your tax was.",
  },
  tbkFullTold: {
    bg: "Данъкът ти за годината е около {tax} и стига за цялата сума.",
    en: "Your tax for the year is about {tax}, which covers the full sum.",
  },
  tbkLimited: {
    bg: "Толкова е данъкът ти за годината, а повече от него не се връща. Останалите {left} може да поиска другият родител.",
    en: "That is all your tax for the year, and no more than your tax comes back. The other parent can claim the remaining {left}.",
  },
  tbkNone: {
    bg: "Без заплата няма данък, който да ти се върне. Другият родител може да поиска {most}.",
    en: "With no pay there is no tax to give back. The other parent can claim {most}.",
  },
  tbkExactK: {
    bg: "Взимаш по-малко или не работиш цялата година?",
    en: "You earn less, or did not work all year?",
  },
  tbkPay: { bg: "Заплатата ти на месец", en: "Your pay a month" },
  tbkMonths: { bg: "Колко месеца от {year} г. работиш", en: "Months you work in {year}" },
  tbkHowK: { bg: "Как да си вземеш парите", en: "How to claim the money" },
  tbkBy: { bg: "до {until}", en: "by {until}" },
  tbkSpan: { bg: "от {from} до {until}", en: "from {from} to {until}" },
  tbkOpen: { bg: "сега", en: "now" },
  tbkEmployerK: { bg: "През работодателя", en: "Through your employer" },
  tbkEmployer1: {
    bg: "Дай му декларация за децата.",
    en: "Give them a declaration for your children.",
  },
  tbkEmployer1Dis: {
    bg: "Дай му декларация за децата и още една за детето с увреждане, с копие от решението на ТЕЛК.",
    en: "Give them a declaration for your children and another for the child with a disability, with a copy of the medical board's decision.",
  },
  tbkEmployer2: {
    bg: "Напиши и че нямаш просрочени данъци, осигуровки или глоби.",
    en: "Add in writing that you have no overdue taxes, contributions or fines.",
  },
  // A Bulgarian date closes on «г.», which is the full stop of a sentence that
  // ends in one: here, in `tbkEmployerWho` and in `tbkClosed`.
  tbkEmployer3: { bg: "Парите идват до {paidBy}", en: "The money arrives by {paidBy}." },
  tbkEmployerWho: {
    bg: "Това е работодателят, при когото е основният ти договор на {until} Ако през годината има и друг, носиш служебна бележка от него.",
    en: "This is the employer on your main contract on {until}. If there was another one that year, bring their certificate of what they paid you.",
  },
  tbkFilingK: { bg: "През НАП", en: "Through the tax office" },
  tbkFiling1: {
    bg: "Подай годишна данъчна декларация за {year} г. и добави децата в нея.",
    en: "File a yearly tax return for {year} and add your children to it.",
  },
  tbkFiling2: {
    bg: "Това е пътят и когато срокът при работодателя е минал.",
    en: "This is also the way once the employer's deadline has passed.",
  },
  tbkClosed: {
    bg: "Срокът при работодателя мина на {until}",
    en: "The employer's deadline passed on {until}.",
  },
  tbkRulesK: { bg: "Кой може да ги поиска", en: "Who can claim it" },
  tbkRuleLimit: {
    bg: "Единият от двамата родители. Ако данъкът му не стига, другият иска остатъка с годишна декларация.",
    en: "One of the two parents. If their tax is not enough, the other claims the rest with a yearly return.",
  },
  tbkRuleApart: {
    bg: "Важи и след развод или без брак: родителят без родителски права може да ги поиска, ако другият не ги ползва.",
    en: "It holds after a divorce or without a marriage too: the parent without custody can claim it if the other one does not.",
  },
  tbkRuleAges: {
    bg: "Детето се брои и за годината, в която се ражда, и за годината, в която става на 18.",
    en: "A child counts for the year they are born in and for the year they turn 18.",
  },
  tbkRuleDebts: {
    bg: "Когато подаваш годишна декларация, не трябва да имаш просрочени данъци, осигуровки или глоби, които могат да се съберат принудително.",
    en: "When you file a yearly return you must have no overdue taxes, contributions or fines that can be collected by force.",
  },
  tbkRuleMonthly: {
    bg: "Ако вече ползваш облекчението всеки месец през работодателя, то е част от тази сума и не идва втори път.",
    en: "If you already use the relief every month through your employer, it is part of this sum and does not come twice.",
  },
  tbkNextK: { bg: "За {year} г.: до {sum}", en: "For {year}: up to {sum}" },
  tbkNextFrom: { bg: "по закона от {from}", en: "under the law from {from}" },
  tbkNextMonth: {
    bg: "Не е нужно да чакаш края на годината: с една декларация при работодателя получаваш до {month} повече на ръка всеки месец.",
    en: "You need not wait for the end of the year: with one declaration to your employer you take home up to {month} more every month.",
  },
  tbkSpendK: {
    bg: "И до {sum} за спорт, уроци и лекар",
    en: "And up to {sum} for sport, lessons and doctors",
  },
  tbkSpendFrom: { bg: "за платеното от {from}", en: "for what you pay from {from}" },
  tbkSpendWhat: {
    bg: "Връщат ти се само {rate}% от това, което плащаш за детето. От {spent} за уроци получаваш {back}. Броят се най-много {off} на година.",
    en: "Only {rate}% of what you pay for your child comes back. Lessons for {spent} bring you {back}. At most {off} a year counts.",
  },
  tbkSpendKinds: {
    bg: "Важи за лекар, зъболекар, логопед, психолог, ясла, детска градина, училище, курсове, спорт, музика и рисуване.",
    en: "It covers doctors, dentists, speech therapists, psychologists, nursery, kindergarten, school, courses, sport, music and art.",
  },
  tbkSpendPaper: {
    bg: "Искай фактура с името на детето и пази бележката, че е платена.",
    en: "Ask for an invoice with your child's name on it, and keep the proof that you paid.",
  },
  tbkSpendMixed: {
    bg: "Ако в цената има и друго, например нощувка, уроците или спортът трябва да са на отделен ред. Иначе нищо от нея не се брои.",
    en: "If the price includes something else, an overnight stay for example, the lessons or the sport must be on a line of their own. Otherwise none of it counts.",
  },
  tbkSpendClaim: {
    bg: "Веднъж в годината описваш платеното в декларация: през работодателя или заедно с годишната данъчна декларация.",
    en: "Once a year you list what you paid in a declaration: through your employer or together with your yearly tax return.",
  },
  tbkSpendNot: {
    bg: "Не се брои това, което е платил или върнал друг: здравна каса, работодател, държава или община.",
    en: "What somebody else paid or gave back does not count: a health fund, an employer, the state or a municipality.",
  },
  tbkSpendLimit: {
    bg: "Двете суми заедно са до {both}. Толкова се връща при поне {net} на месец на ръка през цялата година. Под тази заплата се връща колкото е данъкът ти.",
    en: "The two sums together are up to {both}. That is for take-home pay of at least {net} a month, all year. Under that pay you get back as much as your tax was.",
  },
  tbkTableK: { bg: "Колко се връща за година", en: "What comes back for a year" },
  tbkRow1: { bg: "1 дете", en: "1 child" },
  tbkRow2: { bg: "2 деца", en: "2 children" },
  tbkRow3: { bg: "3 или повече деца", en: "3 or more children" },
  tbkRowDis: {
    bg: "и още за дете с увреждане 50% или повече",
    en: "and on top for a child with a disability of 50% or more",
  },
  tbkWorkK: {
    bg: "Как е сметнато и по кой закон",
    en: "How it is worked out, and under which law",
  },
  tbkWork1: {
    bg: "За {year} г. законът вади {off} от дохода ти, преди да се сметне данъкът. Данъкът е {rate}%, затова се връщат най-много {back}.",
    en: "For {year} the law takes {off} off your income before the tax is worked out. The tax is {rate}%, so at most {back} comes back.",
  },
  tbkWork2: {
    bg: "Сметката със заплата е наша: една и съща всеки месец, без други доходи и облекчения.",
    en: "The sum from a pay is ours: the same every month, with no other income or relief.",
  },
  tbkWork3: {
    bg: "Не сме включили второ дете с увреждане: законът не казва как се събират двете суми.",
    en: "Left out: a second child with a disability. The act does not say how the two sums add up.",
  },
  tbkActs: { bg: "Закони", en: "The acts, in Bulgarian" },

  // ---- /honorar/: one amount under three contracts ---------------------------
  ctrTitle: {
    bg: "Калкулатор за граждански договор, заплата и свободна практика | Вярно",
    en: "Bulgaria calculator: civil contract, salary or self-employed | Vyarno",
  },
  ctrTagline: { bg: "заплата или хонорар", en: "salary or fee" },
  ctrH: {
    bg: "Граждански договор, заплата или свободна практика",
    en: "Civil contract, salary or self-employed in Bulgaria",
  },
  ctrLede: {
    bg: "Колко остава на ръка от едни и същи пари за един месец работа.",
    en: "What is left in hand from the same money for a month of work.",
  },
  ctrField: {
    bg: "Колко плащат общо за теб на месец, с всички осигуровки",
    en: "What they pay for you in all a month, contributions included",
  },
  ctrHint: {
    bg: "При трудов и граждански договор това е повече от сумата в него: фирмата плаща осигуровки и отгоре.",
    en: "On a salary or a civil contract that is more than the sum it states: the company pays contributions on top.",
  },
  ctrExample: {
    bg: "Пример: от {cost} на месец остават",
    en: "Example: of {cost} a month you keep",
  },
  ctrYours: { bg: "От {cost} на месец ти остават", en: "Of {cost} a month you keep" },
  ctrRulesFrom: { bg: "По правилата от {from}", en: "Under the rules from {from}" },
  ctrSalaryK: { bg: "Трудов договор", en: "Employment contract" },
  ctrCivilK: { bg: "Граждански договор", en: "Civil contract" },
  ctrSelfK: { bg: "Свободна практика", en: "Self-employed" },
  ctrSalaryFrom: {
    bg: "Минималната заплата на пълен работен ден струва {from} на месец.",
    en: "The minimum wage for a full working day costs {from} a month.",
  },
  ctrCivilFrom: {
    bg: "Можем да го сметнем от {from} нагоре. При по-малко зависи дали се осигуряваш и другаде.",
    en: "We can work it out from {from} up. On less, it depends on whether you are insured elsewhere.",
  },
  ctrSelfOwed: {
    bg: "Не стига за най-малките осигуровки, {owed} на месец.",
    en: "It does not cover the smallest contributions, {owed} a month.",
  },
  ctrLeaveK: { bg: "Платен отпуск", en: "Paid leave" },
  ctrLeaveYes: { bg: "поне 20 работни дни в годината", en: "at least 20 working days a year" },
  ctrLeaveNo: { bg: "няма", en: "none" },
  ctrSickK: { bg: "Болнични и майчинство", en: "Sick pay and maternity" },
  ctrPensionK: { bg: "Доход, който се брои за пенсия", en: "Income that counts for a pension" },
  ctrPensionOn: { bg: "{base} на месец", en: "{base} a month" },
  ctrJoblessK: { bg: "Ако останеш без работа", en: "If you lose the work" },
  ctrInsured: { bg: "има осигуровка", en: "covered" },
  ctrNotInsured: { bg: "няма осигуровка", en: "not covered" },
  ctrSickChoice: { bg: "по избор, тогава остават {net}", en: "your choice, then you keep {net}" },
  ctrWorkK: { bg: "Къде отиват парите", en: "Where the money goes" },
  ctrRowPaid: { bg: "Плащат за теб", en: "They pay for you" },
  ctrRowPayer: { bg: "осигуровки от тях", en: "contributions from them" },
  ctrRowGross: { bg: "Брутна заплата или хонорар", en: "Gross salary or fee" },
  ctrRowOwn: { bg: "твоите осигуровки", en: "your contributions" },
  ctrRowTax: { bg: "данък {rate}%", en: "tax at {rate}%" },
  ctrRowKeep: { bg: "Остава на ръка", en: "Left in hand" },
  ctrAssumeK: { bg: "Какво приемаме и по кой закон", en: "What we assume, and under which law" },
  ctrAssumeSpan: {
    bg: "Заплатата е от–до, защото работодателят плаща и осигуровка за трудова злополука, а тя зависи от дейността му.",
    en: "The salary is a range because the employer also pays accident insurance, which depends on what they do.",
  },
  ctrAssumeOnly: {
    bg: "Нямаш друга осигуровка през месеца. С втори договор сметката е различна.",
    en: "You have no other insurance that month. With a second contract the sum is different.",
  },
  ctrAssumeSteady: {
    bg: "Сумата е една и съща всеки месец. На свободна практика осигуровките се изравняват веднъж в годината според истинския доход, но не под {min} на месец.",
    en: "The amount is the same every month. The self-employed settle their contributions once a year on the real income, but on no less than {min} a month.",
  },
  ctrAssumeExpenses: {
    bg: "Законът приема {rate}% от хонорара за разходи, без документи. За авторски хонорари, занаяти, адвокати и нотариуси процентът е друг и сметката тук не важи.",
    en: "The law takes {rate}% of a fee as expenses, with nothing to show for it. For authors' fees, crafts, lawyers and notaries the share is different and this sum does not hold.",
  },
  ctrAssumeChoice: {
    bg: "Осигуровката за болнични на свободна практика се избира до 7 дни след началото или през януари.",
    en: "The self-employed choose sick pay cover within 7 days of starting, or in January.",
  },
  ctrAssumeCosts: {
    bg: "Без ДДС и без това, което харчиш за работата: техника, наем, счетоводител.",
    en: "Without VAT and without what you spend on the work: equipment, rent, an accountant.",
  },
};

/**
 * The thirteen divisions by the names the calculator gives them, for the menu
 * `/ceni/` is browsed by. Two pages naming one group two ways read as two
 * groups, so these are `hicp_categories.json`'s own `bg_name` and `en_name`,
 * which the pipeline writes (`transform.py#COICOP_META`), copied rather than
 * fetched: the price list would otherwise load a second payload for thirteen
 * names. `verify_view_prices.mjs` holds the copy level with both payloads, so a
 * rename or a new division turns up red rather than as two names for one group.
 */
export const PRICE_GROUP_NAMES = Object.freeze({
  CP01: { bg: "Храна и безалк. напитки", en: "Food & soft drinks" },
  CP02: { bg: "Алкохол и цигари", en: "Alcohol & tobacco" },
  CP03: { bg: "Облекло и обувки", en: "Clothing & footwear" },
  CP04: { bg: "Ток, вода, парно, наеми", en: "Utilities & rents" },
  CP05: { bg: "Дом и обзавеждане", en: "Furnishings & upkeep" },
  CP06: { bg: "Здраве и лекарства", en: "Health & medicines" },
  CP07: { bg: "Транспорт и гориво", en: "Transport & fuel" },
  CP08: { bg: "Телефон, интернет и техника", en: "Phone, internet & devices" },
  CP09: { bg: "Свободно време и култура", en: "Leisure, sport & culture" },
  CP10: { bg: "Образование", en: "Education" },
  CP11: { bg: "Заведения и хотели", en: "Eating out & hotels" },
  CP12: { bg: "Застраховки и банки", en: "Insurance & banking" },
  CP13: { bg: "Лична грижа и други услуги", en: "Personal care & other services" },
});

/**
 * What kind of work is inside each НСИ section, in the words people use.
 *
 * **НСИ's section names are written for the classification, not for the person
 * being classified.** Section J is «Създаване и разпространение на информация и
 * творчески продукти; далекосъобщения», and a software developer scanning
 * nineteen lines of that register does not stop on it — the word for their job
 * is two levels down, in division 62, «Дейности в областта на информационните
 * технологии», which the picker never shows. A list somebody cannot find
 * themselves in is a feature that quietly serves the readers who already know
 * their КИД code.
 *
 * So each option leads with the everyday words and carries НСИ's full name
 * after them, the two separated by the middot the rest of the app uses to hold
 * two facts in one line. **The name is never replaced**, here or anywhere: the moment a
 * section is picked, every sentence stating a figure uses `bg_name` / `en_name`
 * straight from the payload, and the source line credits НСИ over their own
 * label. This is navigation; the claims stay theirs. `verify_view_payroll.mjs`
 * holds both halves — the option ends with НСИ's name in full, and no hint
 * reaches a figure.
 *
 * **Every item is a division inside the section it describes**, off НСИ's own
 * КИД-2008 structure — «кол центрове» is 82, «зъболекари» is 86, «кино и ТВ»
 * is 59 and 60. That is what keeps these from drifting into a claim: writing
 * «ИТ» alone for J would be one, because J is also publishing, film, radio and
 * telecoms, and its average is diluted across all of it. Naming the breadth
 * costs a few words and tells the reader what the figure is an average OF —
 * the same thing `sectorCoverage` says about who is counted.
 *
 * An empty string is a decision, not a gap: `Строителство`, `Образование` and
 * `Хотелиерство и ресторантьорство` say what they are, and a hint under them
 * would be words a reader has to skip. Keyed by `en_name`, the payload's own
 * key, so a section НСИ rename or add turns up as a red test rather than as a
 * line with nothing in front of it.
 */
export const SECTOR_HINTS = Object.freeze({
  "Agriculture,forestry and fishing": {
    bg: "земеделие, гори, риболов",
    en: "farming, forestry, fishing",
  },
  "Mining and quarrying": {
    bg: "мини и кариери, нефт и газ",
    en: "mines and quarries, oil and gas",
  },
  Manufacturing: {
    bg: "заводи и фабрики, храни, облекло, машини, електроника",
    en: "factories, food, clothing, machinery, electronics",
  },
  "Electricity,gas,steam and air conditioning supply": {
    bg: "ток, топлофикация, газ",
    en: "power, district heating, gas",
  },
  "Water supply,sewerage,waste management and remediation activities": {
    bg: "ВиК, отпадъци, рециклиране",
    en: "water, waste, recycling",
  },
  Construction: { bg: "", en: "" },
  "Wholesale and retail trade;repair of motor vehicles and motorcycles": {
    bg: "магазини, търговия на едро, автосервизи",
    en: "shops, wholesale, car repair",
  },
  "Transportation and storage": {
    bg: "шофьори, куриери, складове, поща",
    en: "drivers, couriers, warehouses, post",
  },
  "Accommodation and food service activities": { bg: "", en: "" },
  "Information and communication": {
    bg: "ИТ и софтуер, телекоми, издателства, кино и ТВ",
    en: "IT and software, telecoms, publishing, film and TV",
  },
  "Financial and insurance activities": {
    bg: "банки, застрахователи, пенсионни фондове",
    en: "banks, insurers, pension funds",
  },
  "Real estate activities": {
    bg: "агенции за имоти, наеми",
    en: "estate agencies, letting",
  },
  "Professional,scientific and technical activities": {
    bg: "адвокати, счетоводители, инженери, реклама, наука",
    en: "lawyers, accountants, engineers, advertising, research",
  },
  "Administrative and support service activities": {
    bg: "охрана, почистване, подбор на кадри, кол центрове",
    en: "security, cleaning, recruitment, call centres",
  },
  "Public administration and defence;compulsory social security": {
    bg: "държавна и общинска администрация, армия, полиция",
    en: "state and municipal administration, army, police",
  },
  Education: { bg: "", en: "" },
  "Human health and social work activities": {
    bg: "болници, лекари, зъболекари, социални грижи",
    en: "hospitals, doctors, dentists, social care",
  },
  "Arts,entertainment and recreation": {
    bg: "театри, музеи, спорт, хазарт",
    en: "theatres, museums, sport, gambling",
  },
  "Other service activities": {
    bg: "сдружения, ремонт на техника, фризьори и козметика",
    en: "associations, repairs, hairdressing and beauty",
  },
});

/**
 * Returns the BG or EN string from a {bg, en} pair, with optional
 * {placeholder} substitution.
 */
export function t(bgEnObj, lang = "bg", subs = {}) {
  let s = bgEnObj[lang] ?? bgEnObj.bg;
  for (const [k, v] of Object.entries(subs)) {
    s = s.replaceAll("{" + k + "}", String(v));
  }
  // Where the euro sign sits is the formatter's to decide, in every sentence.
  return euroOrder(s, lang);
}
