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
import { agreeWith, euroOrder } from "./format.js";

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
 * These four are HAND-MADE illustrative starting points, not survey data — a
 * nudge in a direction, meant to be dragged from, and labelled as examples of
 * ours. Each sums to 100. The fifth chip, the average for Bulgaria, has no row
 * here: its weights are Eurostat's and are read from `hicp_categories.json`.
 */
export const PRESETS = {
  driver: [20, 4, 3, 10, 4, 5, 26, 5, 6, 1, 8, 3, 5],
  family: [30, 2, 6, 14, 5, 7, 11, 5, 5, 5, 4, 2, 4],
  // The brief's own example: someone with no car who eats a lot. Transport
  // drops to public-transport-only and the money lands on food and home.
  noCar: [30, 4, 4, 14, 6, 7, 5, 6, 8, 2, 9, 1, 4],
  // Pension-age: heavier on food, utilities and health; almost nothing on
  // education, transport or eating out.
  pensioner: [34, 4, 3, 20, 5, 16, 6, 5, 3, 0, 2, 1, 1],
};

// No published figure is typed here: a copy of one is wrong from the next
// release on, and a page whose file did not load says so instead.
export const HOME = {
  m2Default: 70,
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
    bg: "Калкулатор за лична инфлация: с колко ти поскъпна животът | Вярно",
    en: "Personal inflation calculator for Bulgaria | Vyarno",
  },
  // What the page answers, in the words somebody would ask it in. Not the search
  // title's words: `docs/seo.md` puts the query there and the promise here.
  h1: { bg: "С колко ти поскъпна животът?", en: "How much more is life costing you?" },
  // The one thing to do and the one thing it gives back, in one line of a phone:
  // a second one puts the answer under the tab bar.
  lede: {
    bg: "Напиши си заплатата или пенсията.",
    en: "Type your pay or your pension.",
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
    bg: "Каквото напишеш, остава само на това устройство. Няма регистрация.",
    en: "Your figures stay on this device. No sign-up.",
  },
  brandSmall: { bg: "икономиката, честно", en: "the economy, honestly" },
  // The switch that keeps the reader's figures on this device, and the line
  // under it. The label has to carry the device in it — «запомни числата ми»
  // on its own is the sentence a reader would read as an account, on a page
  // whose first promise is that there is no server to hold one.
  rememberToggle: {
    bg: "Запомни числата ми на това устройство",
    en: "Remember my figures on this device",
  },
  // What saying yes means, in one line, because a reader decides here and
  // nowhere else: what it is for, the promise that holds (nothing is sent), and the
  // risk that opens (whoever picks up the same device next). The privacy notice
  // says the same thing at length; this is the version that arrives in time to
  // change the answer.
  rememberHint: {
    bg: "Попълваме ги и на другите страници. Остават само в този браузър: който го ползва, ще ги вижда.",
    en: "We fill them in on the other pages too. They stay in this browser: whoever uses it will see them.",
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
  // Before the question of the card a reader left for this box.
  wayBackK: { bg: "Назад към:", en: "Back to:" },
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
  // the alt text of a picture sent does. The prerender therefore serves the Bulgarian
  // name, which is the default language a reader arrives in.
  howTblBasket: { bg: "13-те групи разходи", en: "the 13 spending groups" },
  howTblWedge: {
    bg: "данък и осигуровки по нива на брутната заплата",
    en: "tax and contributions by gross pay level",
  },
  howTblLadder: {
    bg: "заплатите в страната, от най-ниските до най-високите",
    en: "pay across the country, from lowest to highest",
  },
  howTblYears: { bg: "инфлацията по години", en: "inflation by year" },
  howTblUnemp: { bg: "безработицата по месеци", en: "unemployment by month" },
  howTblWedgeCurve: {
    bg: "колко се удържа при всяка брутна заплата от графиката",
    en: "how much is taken at each gross pay on the chart",
  },
  howTblLabourCost: {
    bg: "къде отиват парите, които фирмата плаща за един работник, при всяка брутна заплата от графиката",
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
  // The five words a reader chooses between and the short word of each entry
  // under them, the same on every surface. They are the words people come with
  // and not our names for the pages: five share a 320px tab bar and five a 360px
  // row, and `verify_render_nav.mjs` measures both in both languages. A `Short`
  // is what a phone's row has room for; every other surface has the whole label.
  navPrices: { bg: "Цени", en: "Prices" },
  navSalary: { bg: "Заплата", en: "Salary" },
  navFamily: { bg: "Болнични и деца", en: "Sick pay & kids" },
  navHomes: { bg: "Имоти", en: "Homes" },
  navLoans: { bg: "Кредит", en: "Loans" },
  navAll: { bg: "Всичко", en: "Everything" },
  // Under «Цени».
  navMine: { bg: "Моите разходи", en: "My costs" },
  navMineShort: { bg: "Моите\nразходи", en: "My costs" },
  navGoods: { bg: "Стоки", en: "Goods" },
  navInflation: { bg: "Инфлация", en: "Inflation" },
  navBefore: { bg: "Преди и сега", en: "Then and now" },
  navEurope: { bg: "Европа", en: "Europe" },
  navCalendar: { bg: "Нови данни", en: "New figures" },
  navCalendarShort: { bg: "Нови\nданни", en: "New\nfigures" },
  // Under «Заплата».
  navNet: { bg: "На ръка", en: "Take-home" },
  navMinWage: { bg: "Минимална", en: "Minimum wage" },
  navRaise: { bg: "Увеличение", en: "My raise" },
  navAverage: { bg: "Средна", en: "Average" },
  navContract: { bg: "Договор", en: "Contract" },
  navJobless: { bg: "Без работа", en: "Out of work" },
  // Under «Болнични и деца».
  navSick: { bg: "Болничен", en: "Sick pay" },
  navMaternity: { bg: "Майчинство", en: "Maternity" },
  navTaxback: { bg: "Облекчение за деца", en: "Child tax relief" },
  navTelk: { bg: "ТЕЛК", en: "Disability" },
  // Under «Имоти».
  navHomePrices: { bg: "Цени", en: "Prices" },
  navSpace: { bg: "Квадрати", en: "Size" },
  navBudget: { bg: "По джоба ми", en: "My budget" },
  navRent: { bg: "Наем", en: "Rent" },
  navDeal: { bg: "Нотариус и данъци", en: "Fees and taxes" },
  navDealShort: { bg: "Нотариус", en: "Fees" },
  navSelling: { bg: "Продажба", en: "Selling" },
  // Under «Кредит».
  navPayment: { bg: "Вноска", en: "Payment" },
  navBorrow: { bg: "Колко да взема", en: "How much to borrow" },
  navRentOrBuy: { bg: "Наем или кредит", en: "Rent or buy" },
  navRates: { bg: "Лихви", en: "Rates" },
  // The question each entry answers, in the asker's own voice: a visitor who has
  // never thought about a statistic still knows whether this is theirs. With no
  // figure in it, since the figure is the answer. Every surface that offers an
  // entry prints this one string.
  navMineAsks: {
    bg: "С колко ми поскъпна животът?",
    en: "How much has my cost of living gone up?",
  },
  navGoodsAsks: {
    bg: "Кое с колко поскъпна, от хляба до бензина?",
    en: "What went up, and by how much, from bread to petrol?",
  },
  navInflationAsks: {
    bg: "Колко е инфлацията сега и каква беше през годините?",
    en: "How high is inflation now, and what was it over the years?",
  },
  navBeforeAsks: {
    bg: "На колко се равняват днес парите отпреди години?",
    en: "What is money from years ago worth today?",
  },
  navEuropeAsks: {
    bg: "Къде сме спрямо Европа по цени и заплати?",
    en: "How do Bulgaria's prices and pay compare with Europe?",
  },
  navCalendarAsks: {
    bg: "Кои са най-новите числа и кога излизат следващите?",
    en: "What are the newest figures, and when are the next ones out?",
  },
  navNetAsks: {
    bg: "Колко остава на ръка от заплатата ми?",
    en: "How much of my salary do I take home?",
  },
  navMinWageAsks: {
    bg: "Колко е минималната заплата и колко остава на ръка?",
    en: "How much is the minimum wage, and how much of it is take-home?",
  },
  navRaiseAsks: {
    bg: "Догонва ли заплатата ми цените?",
    en: "Is my salary keeping up with prices?",
  },
  navAverageAsks: {
    bg: "Колко взимат другите в моя край и в моя бранш?",
    en: "What do others earn in my area and my line of work?",
  },
  navContractAsks: {
    bg: "Как ми остава повече: на трудов, на граждански или с фактура?",
    en: "How do I keep more: on a job contract, on a civil contract or with an invoice?",
  },
  navJoblessAsks: {
    bg: "Колко ще взимам, ако остана без работа, и докога?",
    en: "How much will I get if I lose my job, and for how long?",
  },
  navSickAsks: { bg: "Колко ще взема за болничния?", en: "How much will I get for my sick leave?" },
  navMaternityAsks: {
    bg: "Колко ще взимам по майчинство и докога?",
    en: "How much will I get on maternity leave, and for how long?",
  },
  navTaxbackAsks: {
    bg: "Колко данък ще ми върнат за децата?",
    en: "How much tax will I get back for my children?",
  },
  navTelkAsks: {
    bg: "Колко повече ми остава от заплатата, ако имам ТЕЛК?",
    en: "How much more of my salary do I keep if I have a disability certificate (TELK)?",
  },
  navHomePricesAsks: {
    bg: "Колко струва квадратът в моя град и поскъпват ли имотите?",
    en: "What does a square metre cost in my city, and are prices rising?",
  },
  navSpaceAsks: {
    bg: "За колко квадрата ми стигат парите?",
    en: "How many square metres can I afford?",
  },
  navBudgetAsks: {
    bg: "Какво жилище мога да си купя с моята заплата?",
    en: "What home can I buy on my salary?",
  },
  navRentAsks: {
    bg: "Много ли от заплатата ми отива за наем?",
    en: "Does too much of my salary go on rent?",
  },
  navDealAsks: {
    bg: "Колко пари отиват за нотариус и данъци, ако купя или продам?",
    en: "How much goes on the notary and taxes if I buy or sell?",
  },
  navSellingAsks: {
    bg: "Ако продам жилището, колко ми остава и плащам ли данък?",
    en: "If I sell my home, how much am I left with, and do I pay tax?",
  },
  navPaymentAsks: {
    bg: "Колко ще ми е вноската и колко ще стане, ако вдигнат лихвата?",
    en: "What will my payment be, and what will it be if the rate goes up?",
  },
  navBorrowAsks: { bg: "Колко голям кредит мога да взема?", en: "How large a loan can I take?" },
  navRentOrBuyAsks: {
    bg: "Да купя с кредит или да остана под наем?",
    en: "Should I buy with a loan or keep renting?",
  },
  navRatesAsks: {
    bg: "Какви са сега лихвите по кредитите и депозитите?",
    en: "What are the rates on loans and deposits now?",
  },
  // What `/vsichko/` links under a tab: answers inside a page that no entry
  // goes to, as the questions they answer.
  navAlsoSavings: {
    bg: "Колко изяде инфлацията от спестяванията ми?",
    en: "How much of my savings has inflation eaten?",
  },
  navAlsoUnemployment: {
    bg: "Колко хора са без работа в България?",
    en: "How many people are out of work in Bulgaria?",
  },
  navAlsoPlace: {
    bg: "Колко хора взимат повече от мен?",
    en: "How many people earn more than me?",
  },
  navAlsoEmployer: {
    bg: "Колко плаща работодателят за мен?",
    en: "How much do I cost my employer?",
  },
  navAlsoDeposits: { bg: "Каква лихва дават по депозитите?", en: "What do deposits pay?" },
  navAlsoCards: {
    bg: "Какви са лихвите по картите и потребителските кредити?",
    en: "What are the rates on cards and consumer loans?",
  },
  // The live figure a tile carries, each beside what it counts and over whose
  // it is. `view/nav.js` decides which figure and whether it is fresh enough to
  // show; these only say it. The period is a slot, never a word in the string.
  // A tile is read without its page, so each says over what span, where and
  // whose: a bare «6,0%» reads as this year's, a bare «2505 €» as a sale price.
  // Figure and line are read as one sentence, so the line finishes one.
  navFigInflation: {
    bg: "официална инфлация за 12 месеца",
    en: "official inflation over 12 months",
  },
  navFigPrices: {
    bg: "струва днес това, което преди година беше 100 €",
    en: "now buys what cost €100 a year ago",
  },
  navFigSalary: {
    bg: "на ръка при минимална заплата {gross} бруто",
    en: "take-home on a minimum wage of {gross} gross",
  },
  // While that minimum wage's first day has not come (`payrollNotice`).
  navFigSalaryFrom: {
    bg: "на ръка при минимална заплата {gross} бруто, от {from}",
    en: "take-home on a minimum wage of {gross} gross, from {from}",
  },
  navFigAverage: {
    bg: "средна брутна заплата на месец",
    en: "average gross pay a month",
  },
  navFigBenefits: {
    bg: "за {n} работни дни в болничен при заплата {pay} на ръка",
    en: "for {n} working days off sick on {pay} take-home pay",
  },
  // While the law it is worked under has not started (`caseDay`).
  navFigBenefitsFrom: {
    bg: "за {n} работни дни в болничен при заплата {pay} на ръка, от {from}",
    en: "for {n} working days off sick on {pay} take-home pay, from {from}",
  },
  navFigBenefitsSource: {
    bg: "КСО, чл. 40 и 41",
    en: "Social Insurance Code, art. 40 and 41",
  },
  navFigMaternity: {
    bg: "на месец в майчинство при заплата {pay} на ръка",
    en: "a month on maternity leave on {pay} take-home pay",
  },
  navFigMaternityFrom: {
    bg: "на месец в майчинство при заплата {pay} на ръка, от {from}",
    en: "a month on maternity leave on {pay} take-home pay, from {from}",
  },
  navFigMaternitySource: { bg: "КСО, чл. 49", en: "Social Insurance Code, art. 49" },
  navFigJobless: {
    bg: "на месец без работа след заплата {pay} на ръка",
    en: "a month out of work after {pay} take-home pay",
  },
  navFigJoblessFrom: {
    bg: "на месец без работа след заплата {pay} на ръка, от {from}",
    en: "a month out of work after {pay} take-home pay, from {from}",
  },
  navFigJoblessSource: { bg: "КСО, чл. 54б", en: "Social Insurance Code, art. 54b" },
  navFigTaxback: {
    bg: "по-малко данък за едно дете, за доходите от {year} г.",
    en: "less tax for one child, on {year} income",
  },
  navFigMarket: {
    bg: "промяна в цените на жилищата в страната за една година",
    en: "change in home prices across the country over a year",
  },
  navFigCities: {
    bg: "за квадратен метър в {city}, по обявите",
    en: "a square metre in {city}, asking price",
  },
  navFigSquares: {
    bg: "в {city} за {sum}, по цените в обявите",
    en: "in {city} for {sum}, at asking prices",
  },
  navFigSquaresM2: { bg: "{m}\u00a0кв.\u00a0м", en: "{m}\u00a0m²" },
  navFigCredit: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average rate on new home loans",
  },
  navFigOldMoney: {
    bg: "днес са колкото {sum} € в края на {y} г.",
    en: "today buys what €{sum} did at the end of {y}",
  },
  navFigEurope: {
    bg: "са цените у нас, ако средните в ЕС са 100%",
    en: "is the price level here, with the EU average at 100%",
  },
  navFigEuropeBoth: {
    bg: "са цените спрямо ЕС, а заплатите на ръка {pay}",
    en: "of the EU's prices, and {pay} of its take-home pay",
  },
  navFigEuropeOurs: {
    bg: "{who}, {when}, делът на заплатите е наша сметка",
    en: "{who}, {when}, the pay share is our own calculation",
  },
  // The deal's sample, in the words of the boxes a reader would leave as they
  // are on `/sdelka/` to get the same receipt, and the four acts its lines
  // cite, short enough for a tile half a phone wide.
  navFigDeal: {
    bg: "плаща отгоре купувачът при цена {price}",
    en: "on top for the buyer of a {price} home",
  },
  navFigDealAssumes: {
    bg: "данък {pct}% като в София, без кредит и брокер",
    en: "Sofia's {pct}% transfer tax, no loan, no broker",
  },
  navFigDealSource: {
    bg: "Нотариалната тарифа, тарифата за вписванията, ЗМДТ, ЗДДС",
    en: "Notary and Registry Agency fee tariffs, Local Taxes and Fees Act, VAT Act",
  },
  navFigSource: { bg: "{who}, {when}", en: "{who}, {when}" },
  navFigGazette: { bg: "ДВ бр. {issue} от {date}", en: "State Gazette no. {issue}, {date}" },
  navWhoEurostat: { bg: "Евростат", en: "Eurostat" },
  navWhoNsi: { bg: "НСИ", en: "NSI" },
  navWhoImot: { bg: "имот.bg", en: "imot.bg" },
  // Under a line that names the day a figure was fetched (`WhenNext.svelte`).
  whenNext: { bg: "Кога излизат следващите данни?", en: "When does the next data come out?" },
  // Over every list of questions, whose rows are `nav*Asks`.
  othersHead: { bg: "Още въпроси", en: "More questions" },
  othersAll: { bg: "Виж всичко", en: "See everything" },
  // `/vsichko/`. The lede says what the page is for a reader who arrived from
  // a search result, where the masthead's «Всичко» explained nothing.
  dirH1: { bg: "Всичко на сайта", en: "Everything on the site" },
  dirCitiesK: {
    bg: "Колко искат за квадратен метър в твоя град",
    en: "What sellers ask for a square metre in your city",
  },
  // `/kalendar/`. A single day is the one the publisher's calendar names, and a
  // stretch is where releases have landed so far, so one line under the two
  // lists says whose the single days are.
  calH1: { bg: "Нови данни", en: "New figures" },
  calLede: { bg: "Предстои: {when}, „{names}“.", en: "Next up: {when}, “{names}”." },
  calNextH: { bg: "Какво предстои", en: "Coming up" },
  calLatestH: { bg: "Още данни", en: "Other figures" },
  // The cards over the two lists, one figure each (`view/board.js`). A title
  // names the figure and stands alone; what follows the number says the rest.
  newMark: { bg: "ново", en: "new" },
  newPrices: { bg: "Цени на жилищата", en: "Home prices" },
  newSales: { bg: "Продажби на жилища", en: "Home sales" },
  newPermits: { bg: "Разрешения за строеж", en: "Building permits" },
  newPermitsWhat: { bg: "нови жилища с разрешение", en: "new homes permitted" },
  newGoods: { bg: "Какво поскъпна най-много", en: "What rose most" },
  newGoodsWhat: { bg: "{name}, за година", en: "{name}, over a year" },
  newGoodsFloor: {
    bg: "Само неща, за които отиват поне {w} от всеки 100 € разходи.",
    en: "Only things that take at least {w} of every €100 people spend.",
  },
  newEurope: { bg: "Инфлация в ЕС", en: "Inflation in the EU" },
  newCities: { bg: "Цени на жилищата по градове", en: "Home prices by city" },
  newMortgage: { bg: "Лихва по жилищни кредити", en: "Home loan rate" },
  newConsumer: { bg: "Лихва по потребителски кредити", en: "Consumer loan rate" },
  newLoanWhat: { bg: "средно по новите кредити", en: "average on new loans" },
  newJobless: { bg: "Безработица", en: "Unemployment" },
  newPay: { bg: "Средна заплата", en: "Average pay" },
  newPayWhat: { bg: "бруто на месец", en: "gross a month" },
  newRegions: { bg: "Заплати по области", en: "Pay by region" },
  // What each picture on /kalendar/ draws, for a reader who hears it, in words that
  // hold whichever way the figures go. A ranking whose figure is not its first
  // row's says it over the rows too.
  newPricesDraws: {
    bg: "Промяна в цените за една година, по тримесечия",
    en: "Change in prices over a year, by quarter",
  },
  newSalesDraws: {
    bg: "Промяна в броя продадени жилища за една година, по тримесечия",
    en: "Change in the number of homes sold over a year, by quarter",
  },
  newPermitsDraws: {
    bg: "Нови жилища с разрешение за строеж, по тримесечия",
    en: "New homes given a building permit, by quarter",
  },
  newInflationDraws: {
    bg: "Промяна в цените за 12 месеца, по месеци",
    en: "Change in prices over 12 months, by month",
  },
  newMortgageDraws: {
    bg: "Средна лихва по новите жилищни кредити, по месеци",
    en: "Average rate on new home loans, by month",
  },
  newConsumerDraws: {
    bg: "Средна лихва по новите потребителски кредити, по месеци",
    en: "Average rate on new consumer loans, by month",
  },
  newJoblessDraws: {
    bg: "Дял на хората без работа, по месеци",
    en: "Share of people out of work, by month",
  },
  newEuropeDraws: {
    bg: "Държавите с най-висока инфлация, България и средното за ЕС",
    en: "The countries with the highest inflation, Bulgaria and the EU average",
  },
  // Under a picture, chosen by the figure (`view/board.js#told`). It is the change
  // over a year that grew or shrank, which «поскъпват по-бавно» would not say: the
  // quarter after a jump can be cheaper than it and still dearer than a year ago.
  newPricesRise: { bg: "Поскъпването", en: "The rise" },
  newPricesFall: { bg: "Поевтиняването", en: "The fall" },
  newSalesRise: { bg: "Ръстът", en: "The rise" },
  newSalesFall: { bg: "Спадът", en: "The fall" },
  newMoveMore: {
    bg: "{move} се засилва: през {before} беше {v}.",
    en: "{move} is getting bigger: it was {v} in {before}.",
  },
  newMoveLess: {
    bg: "{move} отслабва: през {before} беше {v}.",
    en: "{move} is getting smaller: it was {v} in {before}.",
  },
  newMoveTurned: { bg: "През {before} промяната беше {v}.", en: "In {before} the change was {v}." },
  newSame: { bg: "Толкова беше и през {before}.", en: "It was the same in {before}." },
  newMonthAgo: { bg: "Месец по-рано {v}.", en: "{v} a month earlier." },
  newBeforeQuarter: { bg: "предишното тримесечие", en: "the quarter before" },
  // No stop after either end: a Bulgarian period closes on «г.» and a count of
  // thousands on «хил.».
  newAria: {
    bg: "{name}, от {from} до {to}: последно {value}",
    en: "{name}, {from} to {to}: latest {value}",
  },
  // НСИ's housing file without the permits, which have a line of their own.
  calNextHomes: { bg: "Цени и продажби на жилища", en: "Home prices and sales" },
  calFor: { bg: "за {p}", en: "for {p}" },
  calNear: { bg: "чакаме ги тези дни", en: "expected about now" },
  calLate: { bg: "закъсняват", en: "running late" },
  calEveryYears: { bg: "излиза веднъж на {n} години", en: "out once every {n} years" },
  calNoMonth: { bg: "Месецът още не е ясен", en: "Month not known yet" },
  calOr: { bg: "или", en: "or" },
  calAnd: { bg: "и", en: "and" },
  // After the period of a release that comes in two parts.
  calTwice: {
    bg: "първа оценка, после точните данни",
    en: "a first estimate, then the full figure",
  },
  calNote: {
    bg: "Точните дни са от календарите на самите институции:",
    en: "The exact days are from the institutions' own calendars:",
  },
  calOfficialEurostat: { bg: "Евростат", en: "Eurostat" },
  calWhyPayroll: {
    bg: "сменят се със закон, обикновено от този ден",
    en: "changed by law, usually from this day",
  },
  calWhyCityPrice: {
    bg: "обновяваме ги ръчно, веднъж месечно",
    en: "we update them by hand, once a month",
  },
  calHowH: { bg: "Откъде знаем дните", en: "How we know the days" },
  calHowBody: {
    bg: "Евростат, НСИ и БНБ обявяват предварително в кои дни излизат данните им и ние пишем обявения ден. Където няма такъв, пишем дните, в които данните са излизали досега. Пак може да излязат по-рано или по-късно. Ако се забавят повече от седмица, до тях пише „закъсняват“. Датата при всяко число е денят, в който се появи тук, а при разрешенията за строеж денят, в който НСИ ги обяви. „Ново“ пише до него една седмица.",
    en: "Eurostat, NSI and BNB announce in advance the days their figures come out, and those are the days we give. Where they have named none, we give the days the figure has come out on in the past. It may still come out earlier or later. If it is more than a week overdue, it is marked “running late”. The date by each figure is the day it first appeared here, and by the building permits the day NSI announced them. A figure is marked “new” for a week.",
  },
  // The newest figures as Atom (`scripts/gen-feed.mjs`). The title is also
  // every entry's `<link rel="alternate">` title, which a feed client shows.
  // The link names the app a reader would need: a feed alone means nothing to
  // somebody who has never followed one.
  calFeed: {
    bg: "Получавай новите данни в приложението си за новини (RSS)",
    en: "Get the new figures in your news app (RSS)",
  },
  calFeedTitle: { bg: "Вярно · новите данни", en: "Vyarno · new figures" },
  calFeedSubtitle: {
    bg: "Новите официални данни във Вярно, с деня, в който се появиха тук.",
    en: "Each new release of the official figures Vyarno shows, with the day it appeared here.",
  },
  // No full stop: a Bulgarian date already ends in «г.».
  calFeedRead: { bg: "Във Вярно от {date}", en: "On Vyarno since {date}" },
  // What each row's figure counts, where no tile already says it.
  calFigYear: { bg: "за година", en: "over a year" },
  // The part of a release its figure is about, before the figure in a feed's
  // title, which a news reader shows with no page around it. In the words of
  // the page the row opens (`verify_render_calendar.mjs`).
  calOfMinWage: { bg: "минималната заплата", en: "minimum wage" },
  calOfCountry: { bg: "средно за страната", en: "the whole country" },
  calOfOwners: { bg: "в собствено жилище", en: "in a home they own" },
  calOfConsumer: { bg: "потребителски кредит", en: "consumer loan" },
  calOfEuPrices: { bg: "цените спрямо средните в ЕС", en: "prices against the EU average" },
  calOfHomes: { bg: "цените на жилищата", en: "home prices" },
  calFigFastest: {
    bg: "„{name}“: групата, която поскъпна най-много за година",
    en: "“{name}”: the group that rose most over a year",
  },
  calFigRiser: {
    bg: "{name}: най-голямото поскъпване за 12 месеца, ако не броим най-дребните разходи",
    en: "{name}: the biggest rise over 12 months, leaving out the smallest expenses",
  },
  calFigWageIn: { bg: "средна брутна заплата, {region}", en: "average gross wage, {region}" },
  calFigWageAll: {
    bg: "средна брутна заплата в страната",
    en: "average gross wage, whole country",
  },
  calFigDeals: {
    bg: "жилища са купили домакинствата в цялата страна",
    en: "homes bought by households across the country",
  },
  calFigOwners: {
    bg: "от хората живеят в собствено жилище",
    en: "of people live in a home they own",
  },
  calFigConsumer: {
    bg: "средна лихва по новите потребителски кредити",
    en: "average rate on new consumer loans",
  },
  calFigChildCare: {
    bg: "на месец за гледане на дете до 2 години",
    en: "a month for looking after a child up to the age of 2",
  },
  calFigOneChild: { bg: "по-малко данък за едно дете", en: "less tax for one child" },
  calFigIncomeOf: { bg: "за доходите от {year} г.", en: "on {year} income" },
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
  // Every other page names its own subject, in a word or two: the line shares a
  // 360px bar with three controls. The row under the masthead marks the entry
  // the reader is on, and this is what a page outside the menu has instead.
  taglineFigures: { bg: "инфлация и заплати", en: "inflation and pay" },
  taglineMarket: { bg: "имоти", en: "homes" },
  taglineSquares: { bg: "квадрати", en: "size" },
  taglineLegal: { bg: "правна информация", en: "legal information" },
  taglineSupport: { bg: "подкрепа", en: "support" },
  taglineAll: { bg: "всичко на едно място", en: "everything in one place" },
  taglineCalendar: { bg: "най-новите числа", en: "the newest figures" },
  taglineVisits: { bg: "посетители", en: "visitors" },

  // `/posetiteli/` and the footer's line (`view/visits.js` picks which). The
  // privacy notice quotes the heading and the switch, so new words for either
  // are a new notice version.
  visitsH1: { bg: "Колко души ползват Вярно", en: "How many people use Vyarno" },
  visitsLede: {
    bg: "Броим всеки човек по веднъж на ден, без да знаем кой е.",
    en: "We count each person once a day, without knowing who they are.",
  },
  visitsWait: { bg: "Зареждаме числата…", en: "Loading the numbers…" },
  visitsOff: { bg: "Броенето още не е започнало.", en: "Counting has not started yet." },
  visitsNew: {
    bg: "Броенето започна днес. Числото за деня ще е тук утре.",
    en: "Counting started today. The day's number will be here tomorrow.",
  },
  visitsFailed: {
    bg: "Не успяхме да заредим числата. Опитай пак след малко.",
    en: "The numbers did not load. Try again in a moment.",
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
  visitsKeyShort: { bg: "ден, който не сме броили докрай", en: "a day not counted in full" },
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
  visitsPagesH: { bg: "Кои страници отварят", en: "Which pages they open" },
  visitsFromH: { bg: "Откъде идват", en: "Where they come from" },
  visitsPer100: { bg: "От всеки 100 души на ден", en: "Out of every 100 people a day" },
  visitsUnder1: { bg: "под 1", en: "under 1" },
  visitsPageCities: { bg: "Имоти: един град", en: "Homes: one city" },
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
    bg: "След полунощ изтриваме всичко освен сборовете, затова човек, който дойде пак на другия ден, се брои за нов. Ако съберем дните, ще преброим трийсет пъти човека, който влиза всеки ден.",
    en: "After midnight we delete everything but the totals, so the counter does not recognise someone from yesterday when they come back. If we added the days up, somebody who comes every day would be counted thirty times.",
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
  fieldTooBig: {
    bg: "Тази сума е твърде голяма. Провери дали няма цифра в повече.",
    en: "That sum is too large. Check it for a digit too many.",
  },
  fieldNotArea: {
    bg: "Тук трябва число. Напиши квадратите само с цифри, например 65 или 65,5.",
    en: "A number goes here. Type the square metres in digits alone, for example 65 or 65.5.",
  },
  fieldAreaTooBig: {
    bg: "Това са над {n} кв.\u00a0м. Провери числото: тук е площта, а не цената.",
    en: "That is over {n} m². Check the number: this is the size, not the price.",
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
  fieldNotRaise: {
    bg: "Тук трябва сума в евро. Напиши само числото, например 40. Ако заплатата е намаляла, сложи минус отпред.",
    en: "A sum in euros goes here. Type the number alone, for example 40. If the pay went down, put a minus in front.",
  },
  // `mirror.js#raisePctOf`: with nothing left of the pay before it, a raise is
  // no per cent of anything.
  fieldRaiseAll: {
    bg: "Увеличението излиза колкото цялата заплата или повече. Провери двете числа.",
    en: "The raise comes to the whole pay or more. Check both numbers.",
  },
  // `mirror.js#householdNetRaisePct` treats −100% and below as unanswered, so
  // the row asks for a raise again while one is sitting in the box.
  fieldRaiseFloor: {
    bg: "Намалението трябва да е под 100%. Напиши с колко процента е намаляла заплатата, например -10.",
    en: "The fall has to be under 100%. Type by how many per cent the pay went down, for example -10.",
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
  qRaise: { bg: "Догонва ли заплатата ти цените?", en: "Is your pay keeping up with prices?" },
  qPlace: { bg: "Колко хора взимат повече от теб?", en: "How many people earn more than you?" },
  qRent: {
    bg: "Много ли от заплатата ти отива за наем?",
    en: "Does too much of your pay go on rent?",
  },
  qCash: {
    bg: "Колко изяде инфлацията от спестяванията ти?",
    en: "How much of your savings has inflation eaten?",
  },
  qHome: { bg: "Какво жилище ти е по джоба?", en: "What home fits your budget?" },
  // The answer, finishing the sentence the window select opens. Three, because
  // `extraPerMonth` is signed: a rise word over a basket that got cheaper would
  // print „−12 € повече“, and „≈ 0 €“ states a direction no figure has.
  costUp: {
    bg: "повече плащаш всеки месец за същия живот",
    en: "more to pay every month for the same life",
  },
  costDown: {
    bg: "по-малко плащаш всеки месец за същия живот",
    en: "less to pay every month for the same life",
  },
  costFlat: {
    bg: "Същият живот ти струва почти колкото преди.",
    en: "The same life costs you almost what it did.",
  },
  // Whose pay the figure stands on (P7): theirs once they type it, and until
  // then the published average, named as the example it is.
  costOnPay: { bg: "при {s} € на ръка на месец", en: "on €{s} take-home a month" },
  costEg: {
    bg: "Пример със средната заплата, {s} € на ръка",
    en: "An example, on the average wage: €{s} take-home",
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
  // which basis the page is in.
  payBothNet: {
    bg: "{n} € на ръка · {g} € бруто",
    en: "€{n} take-home · €{g} gross",
  },
  payTotal: { bg: "Общо {n} € на ръка", en: "€{n} take-home in all" },
  payBothHousehold: {
    bg: "общо {n} € на ръка · {g} € бруто",
    en: "€{n} take-home · €{g} gross in all",
  },
  // Where the answer would be, with no `payroll.json` and a gross in the box:
  // the one pay that says nothing without the law.
  payNoLaw: {
    bg: "Ставките за данъка и осигуровките не се заредиха, затова не можем да сметнем колко остава на ръка.",
    en: "The tax and contribution rates did not load, so we cannot work out the take-home pay.",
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
  payslipHealth: {
    bg: "Здравно осигуряване (НЗОК)",
    en: "Health insurance (National Health Insurance Fund)",
  },
  // The payroll year, said beside the sums it applies to (lib/PayrollNote).
  // `payrollLag` names the year the sums use and not a reason: whether the new
  // act is unprinted or only unentered is not something the payload knows.
  payrollLag: {
    bg: "Сметнато е още по правилата за {year} г. Новите, за {now} г., ги няма тук, затова на фиша ти може да пише друго.",
    en: "Worked out with the {year} rates and thresholds. The {now} ones have not been entered here yet, so the figures may differ from a payslip.",
  },
  // Under each result row: the same fact at a length three rows can carry.
  payrollLagShort: {
    bg: "Сметнато е още по правилата за {year} г. Новите, за {now} г., ги няма тук.",
    en: "Worked out with the {year} rates. The {now} ones have not been entered here yet.",
  },
  payrollLagMinWage: {
    bg: "Само минималната заплата е новата, за {now} г.",
    en: "The minimum wage is already the {now} one.",
  },
  // Once a page, beside its answer, while the day of a printed law has not
  // come. No full stop: the Bulgarian date ends in one. True after the day as
  // well, so the served page may carry it.
  lawFrom: { bg: "Сумите важат от {from}", en: "These sums apply from {from}" },
  // After the name of a figure that starts on that day (`labelFrom`).
  payrollFrom: { bg: "от {from}", en: "from {from}" },
  raiseLabel: {
    bg: "С колко ти вдигнаха заплатата за 12 месеца?",
    en: "How much has your pay gone up in 12 months?",
  },
  raiseSince: {
    bg: "С колко ти вдигнаха заплатата от края на {y} г. насам?",
    en: "How much has your pay gone up since the end of {y}?",
  },
  // One raise per income, because a household's rise is not one number people
  // share. The combined figure is weighted by what each earner was paid BEFORE
  // — see mirror.js#householdNetRaisePct — and every income has to answer
  // before it can be stated at all: a blank read as 0% is an invented number
  // that drags the household's figure down (P7).
  raiseLabelEarner: {
    bg: "Заплата {n}: увеличение за 12 месеца",
    en: "Wage {n}: raise over 12 months",
  },
  raiseSinceEarner: {
    bg: "Заплата {n}: увеличение от края на {y} г. насам",
    en: "Wage {n}: raise since the end of {y}",
  },
  // «насам» is what makes these temporal: «увеличение от еврото» alone reads as
  // a raise the euro caused, which is the one claim this window may not make.
  raiseSinceEuro: {
    bg: "С колко ти вдигнаха заплатата от еврото насам?",
    en: "How much has your pay gone up since the euro?",
  },
  raiseSinceEuroEarner: {
    bg: "Заплата {n}: увеличение от еврото насам",
    en: "Wage {n}: raise since the euro",
  },
  // What a screen reader hears of the «€» and the «%» beside the raise box.
  raiseUnitGroup: { bg: "В какво пишеш увеличението", en: "What the raise is typed in" },
  raiseInEur: { bg: "увеличение в евро на месец", en: "raise in euros a month" },
  raiseInPct: { bg: "увеличение в проценти", en: "raise in per cent" },
  raiseNoSalary: {
    bg: "Напиши и заплатата си, за да сметнем колко процента е това.",
    en: "Type your pay too, so we can work out what per cent that is.",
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
  winYear: { bg: "От края на {y} г. насам", en: "Since the end of {y}" },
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
    bg: "Тези данни не показват каква част е заради самото евро.",
    en: "This data does not show how much of it is because of the euro itself.",
  },
  rent: { bg: "Наем на месец", en: "Monthly rent" },
  cash: {
    bg: "Пари, които държиш от края на {y} г. в брой или на сметка без лихва",
    en: "Money you have kept since the end of {y}, in cash or in an account that pays no interest",
  },

  homeToggle: {
    bg: "Сметни за конкретно жилище",
    en: "Work it out for a particular home",
  },
  // Over the pay box of the home card, which has no switch of its own.
  homePayK: { bg: "Заплата на месец, {b}", en: "Monthly pay, {b}" },
  homeCityK: { bg: "Град", en: "City" },
  homeNoSalary: {
    bg: "Напиши заплатата си, за да видиш колко години от нея струва жилището.",
    en: "Type your pay to see how many years of it the home costs.",
  },
  homeReach: {
    bg: "30% от {s} € на ръка са <b>{c} €</b> на месец. Такава вноска стига за жилище до <b>{p} €</b>.",
    en: "30% of €{s} take-home is <b>€{c}</b> a month. That pays for a home of up to <b>€{p}</b>.",
  },
  homeReachM2: {
    bg: "По обявите в имот.bg за {city} това са <b>{m} кв.\u00a0м</b>.",
    en: "At imot.bg asking prices in {city} that is <b>{m} m²</b>.",
  },
  // Once a pay is typed `homeUpTo` prints the price over this line.
  homeReachTyped: {
    bg: "Вноската е <b>{c} €</b> на месец: 30% от {s} € на ръка.",
    en: "The payment is <b>€{c}</b> a month: 30% of €{s} take-home.",
  },
  homeReachTerms: {
    bg: "При лихва {r}%, срок {t}\u00a0г. и {d}% свои пари ({own} €).",
    en: "At {r}% interest over {t}\u00a0yrs, with {d}% of the price paid from your own money (€{own}).",
  },
  homeUpTo: { bg: "жилище до", en: "a home up to" },
  // Under whichever of the two sentences states the share, until its day.
  homeOwnAhead: {
    bg: "От {date} ще трябва да имаш поне {d}% свои пари, тоест {own} € за това жилище.",
    en: "From {date} at least {d}% of the price has to be your own money: for this home, €{own}.",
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
    bg: "Средната лихва е {pct}%: <b>{src}</b> · {p}",
    en: "The average rate is {pct}%: <b>{src}</b> · {p}.",
  },

  // Sliders / basket
  basketHead: {
    bg: "Кое прилича най-много на твоите разходи?",
    en: "Which is most like your spending?",
  },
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
    bg: "Премести това, което при теб е различно. До името пише колко е поскъпнало.",
    en: "Move whatever is different for you. Next to each name is how much it has gone up.",
  },
  // With a rent typed, the € column is what is left after it.
  rentCarved: {
    bg: "Сумите долу са от парите, които остават след наема от <b>{rent} €</b>.",
    en: "The sums below are from the money left after <b>€{rent}</b> a month in rent.",
  },
  // **The chips name a basket, never a person.** In the first person - «карам
  // кола всеки ден», «пенсионер съм» - five mutually-cancelling buttons are a
  // persona picker, and a persona picker asks which one of these five people
  // you are. A reader who answers that question has answered the wrong one: he
  // concluded the calculator could not represent a man who drives to work AND
  // feeds a family, because the row he was reading only lets one be true. The
  // thirteen sliders are where a mixed life is described, so nothing here may
  // sound like a claim about the reader.
  presetOfficial: { bg: "средно за България", en: "average for Bulgaria" },
  presetDriver: { bg: "с кола всеки ден", en: "a car every day" },
  presetFamily: { bg: "със семейство", en: "with a family" },
  presetNoCar: { bg: "без кола", en: "no car" },
  presetPensioner: { bg: "на пенсия", en: "on a pension" },
  // Names the row for a screen reader, which otherwise meets five unexplained
  // buttons after the thirteen sliders.
  presetsAria: { bg: "примерни разходи", en: "example spending" },
  // Labels the row AND carries its provenance, because the four are invented
  // and the number they produce is read in the same voice as a Eurostat figure
  // (P3, P7). It states what the baskets are; what to do with the sliders is
  // the interface's job, not a sentence's - two sentences already tried and
  // lost to a chip row that looked like the answer.
  presetsHint: {
    bg: "„Средно за България“ е по данни на Евростат. Другите примери сме измислили ние.",
    en: "“Average for Bulgaria” comes from Eurostat. We made up the other examples.",
  },
  // Shown in the RESULTS card while a hand-made preset is active. The hint
  // above sits by the chips, but the number it produces ends up 400 px away in
  // the page's headline, in the same voice as the Eurostat figures. A derived
  // figure inherits the obligation to say where it came from (docs/principles.md P3), so
  // the caveat travels with it.
  presetActive: {
    bg: "Сметнато е по пример, който сме измислили ние: „{p}“.",
    en: "Worked out on an example we made up: “{p}”.",
  },
  // The same caveat for the basket EVERY reader starts on, and it was the one
  // basket without one. `presetActive` covers the four we invented; the
  // official weights are real published data, so nothing here may call them an
  // illustration (`verify_copy.mjs` holds that from the other side by refusing
  // "official" a place in PRESET_LABEL_KEY). What is wrong with them is not
  // their provenance but whose they are.
  //
  // Without it a reader who typed only a salary meets two bars at one length
  // and a verdict comparing the country with itself.
  //
  // It says whose the number is and what would make it theirs, and stops
  // there. The basket is not wrong: it is the country's answer to a question
  // the reader has not answered yet, which is the only defensible thing to
  // stand on before they do (docs/principles.md P7).
  officialBasketActive: {
    bg: "По средните разходи в България (Евростат), не по твоите.",
    en: "On average spending in Bulgaria (Eurostat), not yours.",
  },
  // The route to the sliders, and it is the whole reason the sentence above is
  // actionable. Measured at 360px: the headline sits at y=1,007 and the basket
  // heading at y=4,675 — 3,668px, 4.7 screens, past the entire receipt, the
  // област picker, rent, savings and the mortgage block. A caveat naming a
  // control that far away is a caveat with no second half.
  officialBasketCta: { bg: "Сметни с твоите разходи", en: "Use your own spending" },

  // Input mode: percentage shares vs actual euros per month
  modePct: { bg: "в проценти", en: "in per cent" },
  modeEur: { bg: "в евро", en: "in euros" },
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
  // and concrete in neither. So the sentence states the net pay and adds the
  // carve-out only where there is one to add, and `verify_copy.mjs` pins both
  // halves of that rule.
  spendShareLeadNoHousing: {
    bg: "Харча <b>{p}%</b> от парите, които взимам",
    en: "I spend <b>{p}%</b> of what I take home",
  },
  spendShareLeadWithHousing: {
    bg: "Харча <b>{p}%</b> от парите, които остават след <b>{h} €</b> наем",
    en: "I spend <b>{p}%</b> of what is left after <b>€{h}</b> of rent",
  },
  spendShareAria: {
    bg: "дял от парите, които наистина харчиш",
    en: "share of the money you actually spend",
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
    bg: "{p}% от парите на ръка след {h} € наем",
    en: "{p}% of take-home pay after €{h} of rent",
  },
  divisionValue: {
    bg: "{p}% от разходите, около €{e} на месец",
    en: "{p}% of spending, about €{e} a month",
  },
  divisionValueNoEuro: { bg: "{p}% от разходите", en: "{p}% of spending" },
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
  // The tally in one line where nothing is left and nothing is over.
  modeEurAll: {
    bg: "разпределени са всичките <b>{s} €</b> на месец",
    en: "you've placed all of <b>€{s}</b> a month",
  },
  modeEurLeft: { bg: "<b>{r} €</b> още без група", en: "<b>€{r}</b> not placed yet" },
  modeEurOver: {
    bg: "с <b>{r} €</b> повече, отколкото взимаш",
    en: "<b>€{r}</b> more than you take home",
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
    bg: "<b>{m} €</b> на месец не са разпределени по групите. Не е нужно да разпределяш всичко: смятаме само с това, което харчиш.",
    en: "<b>€{m}</b> a month is not placed in any group. You need not place all of it: we work only with what you spend.",
  },
  leftLeadWithHousing: {
    bg: "След <b>{h} €</b> наем <b>{m} €</b> на месец не са разпределени по групите. Не е нужно да разпределяш всичко: смятаме само с това, което харчиш.",
    en: "After <b>€{h}</b> of rent, <b>€{m}</b> a month is not placed in any group. You need not place all of it: we work only with what you spend.",
  },
  leftYear: {
    bg: "Ако всеки месец ти остава толкова, за година стават <b>€{y}</b>.",
    en: "If that much is left every month, it comes to <b>€{y}</b> over a year.",
  },
  leftCash: {
    bg: "Ако ги държиш в брой при инфлация {i}%, в края на годината ще купиш с <b>€{e}</b> по-малко. На депозит с лихва под {i}% пак губиш, но по-малко.",
    en: "Kept as cash at {i}% inflation, this money will buy <b>€{e}</b> less at the end of the year. In a deposit paying under {i}% you still lose, but less.",
  },
  // The same sentence for a year in which prices fell, and one in which they
  // stood still: «губят стойност» is a direction the rate can reverse, so
  // LeftoverRow picks among the three by `divisionRateState`. {i} and {e} are
  // magnitudes here; the words carry the sign.
  leftCashDown: {
    bg: "Ако ги държиш в брой, а цените паднат с {i}%, в края на годината ще купиш с <b>€{e}</b> повече.",
    en: "Kept as cash while prices fall {i}%, this money will buy <b>€{e}</b> more at the end of the year.",
  },
  leftCashFlat: {
    bg: "Ако ги държиш в брой, а цените почти не мръднат, в края на годината ще купиш с тях колкото и днес.",
    en: "Kept as cash while prices barely move, this money will buy as much at the end of the year as it does today.",
  },
  leftAssume: {
    bg: "Смятаме, че цените ще се променят както през последната година и че отделяш парите в края на всеки месец. Това е сметка, а не прогноза.",
    en: "We assume that prices move as they did over the last year and that you put the money aside at the end of each month. This is a sum, not a forecast.",
  },
  // Same two-variant pattern as `leftLead*`: the over-budget branch fires
  // regardless of whether the home block is on, and the wording must hold in
  // both cases.
  leftOverNoHousing: {
    bg: "По групите има с <b>{m} €</b> повече, отколкото остават от заплатата. Провери дали някой ред не е по-голям от това, което наистина даваш.",
    en: "The groups add up to <b>€{m}</b> more than your pay leaves. Check whether one of the rows is bigger than what you really spend.",
  },
  leftOverWithHousing: {
    bg: "По групите има с <b>{m} €</b> повече, отколкото остават след <b>{h} €</b> наем. Провери дали някой ред не е по-голям от това, което наистина даваш.",
    en: "The groups add up to <b>€{m}</b> more than is left after <b>€{h}</b> of rent. Check whether one of the rows is bigger than what you really spend.",
  },

  detailOpen: { bg: "разгъни", en: "expand" },
  detailClose: { bg: "сгъни", en: "collapse" },
  // The «+» is named by the group it opens. Open or shut is `aria-expanded`'s
  // to say, so the name stays put while the glyph flips.
  detailGroupsK: { bg: "Подгрупите на {d}", en: "Sub-groups of {d}" },
  // A group's link to the Eurostat extract its rate comes from draws no word,
  // so it is named by the group; the code it was named by is in the address.
  detailEstatK: { bg: "„{d}“ в данните на Евростат", en: "“{d}” in Eurostat's data" },
  detailEdited: { bg: "по твоите числа", en: "by your own numbers" },
  detailReset: { bg: "върни средното", en: "back to the average" },

  // Ranked contribution view. No «твоето» here: the column is drawn on the
  // country's basket too, under a note saying the figure is not the reader's,
  // and the headline earns the possessive only once a basket is described.
  rankHead: { bg: "Откъде идва разликата", en: "Where the difference comes from" },
  rankLead: {
    bg: "С толкова се е променила месечната ти сметка за всяка група. Събрани, правят сумата горе.",
    en: "This is how much your monthly bill for each group has changed. Added up, they make the sum above.",
  },
  rankUnit: { bg: "€ на месец", en: "€ a month" },
  // The row's working, on one line of a phone. {s} less {b} is the figure beside
  // the name, and {r} arrives with its sign and its per cent.
  rankRow: {
    bg: "сега ≈ <b>{s} €</b>, преди ≈ <b>{b} €</b>, цените <b>{r}</b>",
    en: "now ≈ <b>€{s}</b>, before ≈ <b>€{b}</b>, prices <b>{r}</b>",
  },
  // The accessible name for a ranked row's own name, which is a control: a
  // screen reader otherwise meets «Транспорт и гориво, бутон» beside a link to
  // Eurostat and has no way to tell the two destinations apart.
  rankToRow: { bg: "Към „{c}“ в разходите", en: "Go to “{c}” in the spending" },
  // What the folded rows come to, so the column always reaches the sum over it.
  rankRest: { bg: "останалите {n} групи", en: "the other {n} groups" },
  // A rent has no rate of its own here: the headline counts it as spending like
  // the rest, and this row is where a reader sees that and what it is worth.
  rankRent: {
    bg: "Наемът, ако се е променил колкото другите цени",
    en: "Rent, if it moved as much as your other prices",
  },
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
  yourBasket: { bg: "при теб", en: "for you" },
  // The strip that follows a phone reader through the basket. It names the
  // window because «43,1%» since 2020 beside a slider reads as a year's
  // inflation, and the nouns are the comparison bars' own.
  readoutY1: { bg: "за последните 12 месеца", en: "over the past 12 months" },
  readoutSince: { bg: "от края на {y} г. насам", en: "since the end of {y}" },
  readoutEuro: { bg: "от еврото насам", en: "since the euro" },
  readoutAverage: { bg: "средно за България", en: "average for Bulgaria" },
  // The strip on one line, at a text size the three rows above are over a
  // fifth of the window at. The window's name is the window select's own.
  readoutLineSince: { bg: "от края на {y} г.", en: "since the end of {y}" },
  readoutUp: { bg: "повече плащаш на месец", en: "more to pay a month" },
  readoutDown: { bg: "по-малко плащаш на месец", en: "less to pay a month" },
  readoutLineMine: { bg: "при теб", en: "you" },
  readoutLineAverage: { bg: "средно", en: "average" },
  // For the two weeks a month Eurostat's all-items rate is out and its groups
  // are not: the strip's figure is then a month ahead of the average basket's
  // here, and this leads to the sentence that says so. A question and no size,
  // because a third rate on the card is one too many.
  explainGapRoute: {
    bg: "защо официалното число горе е друго",
    en: "why the official figure up top is different",
  },
  rateCap: { bg: "Поскъпване в проценти", en: "The rise in per cent" },
  verdictDearer: {
    bg: "При теб поскъпването е над средното.",
    en: "For you prices rose by more than the average.",
  },
  verdictCheaper: {
    bg: "При теб поскъпването е под средното.",
    en: "For you prices rose by less than the average.",
  },
  verdictSame: {
    bg: "При теб поскъпването е почти колкото средното.",
    en: "For you prices rose about as much as the average.",
  },
  // Eurostat's all-items figure for the window (`view/results.js#averageRate`),
  // called what it is beside a reader's own.
  averageBasket: { bg: "средно за България", en: "average for Bulgaria" },

  // ---------------------------------------------------------------------
  // The labels on the "one tap further in" controls inside the receipt rows.
  // Each names what is behind it rather than the act of opening it: a reader
  // decides whether to tap on the strength of what they would get.
  discloseByEarner: { bg: "заплата по заплата", en: "wage by wage" },
  discloseRankWhy: { bg: "как е сметнато", en: "how it is worked out" },
  discloseRankWhyHide: { bg: "скрий сметката", en: "hide the sums" },
  discloseLeftYear: { bg: "колко стават за година", en: "what it comes to in a year" },
  disclosePctHow: { bg: "как е сметнато и за кои хора", en: "how it is worked out, and for whom" },

  // Rows
  pocket: { bg: "заплатата спрямо цените", en: "pay against prices" },
  pocketNeed: {
    bg: "За да купуваш колкото преди, увеличението трябва да е поне <b>{r}%</b>.",
    en: "To buy as much as before, your pay has to go up by at least <b>{r}%</b>.",
  },
  // Prices stood still or fell, where the need above is a raise of 0. Not whose:
  // it is said before a basket is typed as well.
  pocketNoNeed: {
    bg: "Цените не са се вдигнали, затова и без увеличение купуваш поне колкото преди.",
    en: "Prices have not risen, so even without a raise you can buy at least as much as before.",
  },
  pocketPrices: { bg: "цените при теб", en: "your prices" },
  // The verdict, one line per state the row can actually be in. The old set
  // had three and the middle one said «увеличението ТОЧНО покрива твоите
  // цени» for anything inside ±1 pp — so a screen reading «−0,3%» claimed to
  // be exact, next to a minus sign the reader can see. The ±1 dead zone is
  // right (without it the verdict flips on rounding noise); the word «точно»
  // inside it was not. It now belongs to the one case that earns it, and the
  // near-zero band says which side of the line it is on.
  pocketOk: {
    bg: "Заплатата ти расте по-бързо от цените.",
    en: "Your pay is rising faster than prices.",
  },
  pocketBad: {
    bg: "Цените растат по-бързо от заплатата ти.",
    en: "Prices are rising faster than your pay.",
  },
  pocketZero: {
    bg: "Точно на нула: увеличението покрива поскъпването.",
    en: "Exactly level: the raise covers the rise in prices.",
  },
  pocketNearUp: {
    bg: "Почти на нула: увеличението е съвсем малко над поскъпването.",
    en: "Practically level: the raise is a touch above the rise in prices.",
  },
  pocketNearDn: {
    bg: "Почти на нула: увеличението е съвсем малко под поскъпването.",
    en: "Practically level: the raise is a touch below the rise in prices.",
  },
  // NO raise is the most common state of all — and «увеличението е изядено»
  // was being told to people who never got one. The money clause after it
  // carries the consequence, so this sentence only has to state the fact.
  pocketNone: { bg: "Нямаш увеличение.", en: "You had no raise." },
  // A pay CUT is typeable (the field takes any number, and people do move to
  // a worse-paid job). «Увеличението е изядено» is the wrong sentence for it
  // too: there was no raise to eat.
  pocketCut: { bg: "Заплатата ти е намаляла.", en: "Your pay went down." },
  // The percentage in money, appended to the verdict — this was the only row
  // on the card that never landed in euro, and «−0,3%» is an abstraction
  // where «≈ €6 на месец» is a fact about the reader's month. Dropped when it
  // rounds to zero rather than printed as «≈ €0». Sign and amount come from
  // mirror.js#pocketPerMonth.
  pocketMoneyUp: {
    bg: "С новата заплата купуваш с около <b>€{m}</b> повече на месец.",
    en: "Your new pay buys about <b>€{m}</b> more a month.",
  },
  pocketMoneyDn: {
    bg: "Със сегашната заплата купуваш с около <b>€{m}</b> по-малко на месец.",
    en: "Your pay now buys about <b>€{m}</b> less a month.",
  },
  pctK: { bg: "работещи в страната взимат повече", en: "earners in the country take home more" },
  // The top of the ladder, where «1 от 100» takes a singular verb.
  pctKOne: { bg: "работещи в страната взима повече", en: "earners in the country takes home more" },
  // Names no direction: where the pay box is from here depends on the layout,
  // and the sentence is itself the way to it (`JumpTo.svelte`).
  pctNoSalary: {
    bg: "Напиши заплатата си",
    en: "Type your pay",
  },
  // The same row when `salary_dist.json` never arrived. It names the dataset
  // the way the data panel's row does, so the reader can match the two, and it
  // closes the way `dataGoneHint` does: a gap, said to be a gap.
  pctNoLadder: {
    bg: "Данните за заплатите не се заредиха и няма с какво да сравним твоята.",
    en: "The pay data did not load, so there is nothing to compare your pay with.",
  },
  // Counted UPWARD, as the card asks it: how many of 100 take home more. The
  // people counted are the country's earners by net pay, one at a time: a
  // household total read off this ladder is a person who does not exist.
  pctEarnerLine: {
    bg: "заплата {n}, {s} € на ръка: повече взимат <b>{r}</b> от 100",
    en: "wage {n}, €{s} take-home: <b>{r}</b> in 100 take home more",
  },
  pctCorner: { bg: "{r} от 100", en: "{r} in 100" },
  pctMedian: {
    bg: "Половината взимат под <b>{m} €</b> на ръка.",
    en: "Half take home less than <b>€{m}</b>.",
  },
  pctBarLow: { bg: "взимат по-малко от теб", en: "paid less than you" },
  pctBarHigh: { bg: "взимат повече", en: "paid more" },
  pctHouseholdNote: {
    bg: "Всяка заплата се сравнява отделно, защото данните са за хора, а не за домакинства.",
    en: "Each wage is compared on its own, because the figures are of people, not households.",
  },
  // **The rank is the country's, and this is the only sentence on screen that
  // says so.** The picker two cards up moves other figures by област; in
  // Благоевград, whose average is half София's, reading this one as local is
  // out by tens of percentile points. It may not be MADE local either, because
  // nobody publishes a pay distribution below the national level for Bulgaria
  // at any vintage — P11, named rather than hidden
  // (`docs/sources/eurostat.md` §"Salary distribution").
  //
  // **Never «нагласяваме» near a figure**: in everyday Bulgarian that is what a
  // rigged match is, handed to a suspicious reader on the card whose job is
  // admitting how the number is built. «преизчисляваме» is the same operation
  // and carries no such reading; it binds the explainer band, `legal.js` and
  // both READMEs.
  pctCaveat: {
    bg: "Сметката е приблизителна и за цялата страна, а не за твоята област.",
    en: "Approximate, and for the whole country, not your region.",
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
    bg: "Колко хора взимат повече и колко по-малко, знаем от изследване на Евростат за заплатите през {shapeYear} г. В него са само хора на пълен работен ден, във фирми с поне 10 души, без държавната администрация. Преизчислихме тези заплати по днешната средна на НСИ, която е за всички наети. Затова сметката е приблизителна.",
    en: "The ranking comes from Eurostat's {shapeYear} earnings survey. It covers only full-time employees in firms with at least 10 people, and leaves out public administration. We scaled its figures up to today's average wage from the National Statistical Institute (NSI), which covers every employee. So the count is approximate.",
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
    bg: 'Източник: <a href="{shapeUrl}" target="_blank" rel="noopener">Евростат, {shapeYear} г.</a>, преизчислено по средната заплата на <a href="{anchorUrl}" target="_blank" rel="noopener">НСИ за {anchorPeriod}</a>',
    en: 'Source: <a href="{shapeUrl}" target="_blank" rel="noopener">Eurostat, {shapeYear}</a>, scaled to the average wage <a href="{anchorUrl}" target="_blank" rel="noopener">NSI publish for {anchorPeriod}</a>.',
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
  wedgeAxisMar: {
    bg: "удържа се от всяко евро увеличение",
    en: "taken from every euro of a raise",
  },
  wedgeAxisCap: { bg: "дотук се плащат осигуровки", en: "contributions stop here" },
  // The figures the chart prints, for the reader who cannot see it: inside a
  // `role="img"` its own labels are not read out.
  wedgeChartFigures: {
    bg: "До тази заплата се удържат {peak}% от всяко евро. Над нея от увеличение се удържат {mar}%, а при {max} от цялата заплата се удържат {end}%.",
    en: "Up to that pay {peak}% of every euro is taken. Above it {mar}% of a raise is taken; at {max} it is {end}% of the whole salary.",
  },

  // THE LABOUR COST
  //
  // Every sentence here names its denominator: docs/math.md §"The labour tax
  // wedge, and the denominator that is the whole point".
  //
  // The three bands. **None of these names a position**, because the chart puts
  // the employer's contributions on the baseline — «плаща отгоре» read as a
  // key to the band drawn lowest is a contradiction a reader has to resolve
  // before they can read anything else. What each band IS survives the stack
  // being reordered; where it sits does not.
  lcKeyNet: { bg: "заплата на ръка", en: "take-home pay" },
  lcKeyEmployee: { bg: "удържа се от заплатата", en: "deducted from the pay" },
  lcKeyEmployer: { bg: "осигуровки от работодателя", en: "the employer's contributions" },
  // `wedgeChartFigures`'s reason.
  lcChartFigures: {
    bg: "До тази заплата {peak}% от разхода за труд не стигат до работника, а при {max} бруто са {end}%.",
    en: "Up to that pay {peak}% of the cost never reaches the worker, and at {max} gross it is {end}%.",
  },
  // Under the picture, not in it. A percentage on this chart is a share of the
  // labour cost; the same quantity as a share of the salary is the other
  // chart's number, ten points lower and equally true.
  lcDenominator: {
    bg: "Процентите са от <b>всичко, което фирмата плаща за един работник</b>: брутната заплата плюс осигуровките от работодателя. За трудова злополука сме сметнали {z}%.",
    en: "The percentages are of <b>everything the firm pays for one worker</b>: the gross pay plus the employer's contributions. For work accidents we counted {z}%.",
  },

  standStillK: { bg: "каква заплата ти трябва", en: "what pay you need" },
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
    en: "To buy what you bought before, you need another <b>€{n}</b> take-home a month. In your contract that is <b>€{g}</b> gross instead of <b>€{now}</b>, <b>€{d}</b> more, because contributions and tax come out of a raise too.",
  },
  // The household variant, and it says «договорите» because the gross is two
  // contracts inverted against their own ceilings and summed. Singular there
  // invites a reader to check one document against a figure no document
  // carries.
  standStillTxtHousehold: {
    bg: "За да си купувате същото като преди, ви трябват още <b>€{n}</b> на ръка на месец. По договорите това са <b>€{g}</b> бруто вместо <b>€{now}</b>, или с <b>€{d}</b> повече, защото и от увеличението се плащат осигуровки и данък.",
    en: "To buy what you bought before, the household needs another <b>€{n}</b> take-home a month. In the contracts that is <b>€{g}</b> gross instead of <b>€{now}</b>, <b>€{d}</b> more, because contributions and tax come out of a raise too.",
  },
  rentK: { bg: "от заплатата ти", en: "of your pay" },
  rentNoSalary: {
    bg: "Напиши заплатата си, за да видиш каква част от нея отива за наема.",
    en: "Type your pay to see how much of it the rent takes.",
  },
  // Before a pay is typed a line that names one is the average wage's.
  payIsExample: { bg: "Пример със средната заплата.", en: "An example using the average wage." },
  rentLineIs: {
    bg: "30% от {s} € на ръка са <b>{c} €</b>. С толкова сравняваме наема.",
    en: "30% of €{s} take-home is <b>€{c}</b>. That is what we compare the rent with.",
  },
  // The markup is owned by the copy, not the template: a tag spliced into a
  // template literal renders as literal text.
  rentBurdenTxt: {
    bg: "{drama} Това е {dir} нашата граница от <b>30%</b>.",
    en: "{drama} That is {dir} our line of <b>30%</b>.",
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
    bg: "Цялата заплата отива за наема и пак не стига.",
    en: "All of your pay goes on the rent, and it still is not enough.",
  },
  // Under the line the day is still the fact to state, and no more: whether
  // the rest of the month suffices is nothing any figure here knows (P6).
  rentDramaFine: {
    bg: "До <b>{day} число</b> работиш за наема, после за всичко останало.",
    en: "Until the <b>{day}</b> you work for the rent, then for everything else.",
  },
  cashK: { bg: "инфлацията изяде", en: "eaten by inflation" },
  // {y} is the method's start (`view/results.js#SAVINGS_BASE_YEAR`),
  // not a date the reader gave, so the sentence makes it the premise. Read as a
  // statement about the reader's own money, a sum saved last month is told it
  // has already lost three tenths of its value.
  cashTxt: {
    bg: "С <b>{c} €</b>, пазени от края на {y} г., днес купуваш толкова, колкото тогава с <b>{t} €</b>.",
    en: "<b>€{c}</b> kept since the end of {y} buys today what <b>€{t}</b> bought then.",
  },

  // "How does this work / what is Eurostat" explainer (plain-language,
  // page-level, distinct from the formula-heavy `drawer` in the results
  // card). Body copy is inlined in App.svelte as .l-bg/.l-en blocks —
  // same pattern the drawer uses for rich bilingual prose.
  explainK: {
    bg: "Защо по новините чуваш друго число?",
    en: "Why does the news quote a different number?",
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
    bg: "И двете са за последния месец, за който има данни.",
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
    bg: "формулите, ако искаш да провериш сметката",
    en: "the formulas, if you want to check the sums yourself",
  },

  // Drawer. Prose and worked examples in round numbers — no algebra. This is
  // the reader's first explanation of their own number and it has to be
  // readable at a glance; the formulas live at the end of the explainer band
  // above (`explainMath`), one block, closed by default.
  drawer: {
    bg: "Как е сметнато (с таблица и източници)",
    en: "How it is worked out, with the table and sources",
  },
  drawerPrecision: {
    bg: "Смятаме с точните числа и закръгляме само това, което показваме: процентите до един знак след запетаята, сумите до цяло евро. Затова сборът на показаните числа понякога се разминава с евро-две.",
    en: "We work with the exact numbers and round only what we display: percentages to one decimal, sums to whole euros. That is why the figures on screen can be a euro or two out when you add them up.",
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
  // ours to license (`NOTICE`), which is why the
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
    bg: "Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg\u00a0· Вярно\u00a0{year}\u00a0· кодът е отворен (Apache-2.0)",
    en: "Data from Eurostat / ECB / NSI / BNB / imot.bg\u00a0· Vyarno\u00a0{year}\u00a0· open source code (Apache-2.0)",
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
  stripHead: { bg: "България накратко", en: "Bulgaria in brief" },
  // The row above the page: Eurostat's all-items annual rate and its month, the
  // one figure here a reader can check word for word against the publisher.
  // «за година» because the month follows the figure: «6,0%, ноември» alone
  // reads as prices rising 6% in one month.
  headlineRateLead: {
    bg: "Годишна инфлация:",
    en: "Annual inflation:",
  },
  statInfK: { bg: "годишна инфлация", en: "annual inflation" },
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
    bg: "на ръка: половината хора взимат по-малко",
    en: "take-home: half of people get less",
  },
  // The mean-vs-median insight — most people don't know the average is
  // skewed upward. Shown as the card's source/foot line.
  statMedianVsMean: {
    bg: "Средната е {mean} €: вдигат я най-високите заплати.",
    en: "The average is €{mean}: the highest wages pull it up.",
  },
  // Carries BOTH dates: the shape's survey year and the level's quarter.
  // The card was the only figure on the page with no date on it, while the
  // percentile row beside it cited both (docs/principles.md P3).
  statMedianSrc: {
    bg: "Наша сметка по данни на Евростат, {shapeYear} г., и НСИ, {anchorPeriod}",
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
  sectorLabel: { bg: "В какъв бранш работиш?", en: "Which sector do you work in?" },
  sectorNone: { bg: "избери", en: "choose" },
  regionAverage: {
    bg: "{region}: средната заплата е ≈ <b>{net} €</b> на ръка.",
    en: "{region}: the average wage is ≈ <b>€{net}</b> take-home.",
  },
  sectorAverage: {
    bg: "„{sector}“ в цялата страна: средната е ≈ <b>{net} €</b> на ръка.",
    en: "“{sector}”, nationwide: the average is ≈ <b>€{net}</b> take-home.",
  },
  gapYours: { bg: "Твоята", en: "Yours" },
  gapAbove: { bg: "{who} е с <b>{n}%</b> по-висока.", en: "{who} is <b>{n}%</b> higher." },
  gapBelow: { bg: "{who} е с <b>{n}%</b> по-ниска.", en: "{who} is <b>{n}%</b> lower." },
  gapEqual: { bg: "{who} е горе-долу същата.", en: "{who} is about the same." },
  averageSrc: {
    bg: "НСИ, {period}{prelim}: {gross} € бруто. На ръка го сметнахме ние.",
    en: "NSI, {period}{prelim}: €{gross} gross. We worked out the take-home figure.",
  },
  averageCaveat: {
    bg: "Най-високите заплати вдигат средната, затова повечето хора в страната взимат по-малко от нея.",
    en: "The highest salaries pull the average up, so most people in the country take home less than it.",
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
  // The years of НСИ's pay that are still open, wherever more than one is drawn.
  nsiOpenYears: {
    bg: "НСИ още може да промени числата за {years} г.",
    en: "NSI may still revise the figures for {years}.",
  },
  // Shared by the banner and the strip card for the reason srcPrelim is shared
  // by the two НСИ credit lines: one string cannot drift from itself.
  srcFlash: { bg: " (първа оценка)", en: " (first estimate)" },
  // **The sentence the whole feature turns on.** НСИ publish an average by
  // activity and nobody publishes a distribution by one, so the card can say
  // how far the reader is from an average and cannot say where they rank.
  // Stating that is P11's shape — the figure is unpublished, not withheld —
  // and leaving it out would let a reader read a rank into a gap.
  sectorNoRank: {
    bg: "Никой не публикува как са разпределени заплатите в един бранш или една област. Затова там има сравнение със средната, а не класиране.",
    en: "Nobody publishes how pay is spread inside one sector or one region, so there you get a comparison with the average and not a rank.",
  },
  // The English has to name «служебно правоотношение» too. НСИ count both
  // employment relationships, and «Държавно управление» is one of the sections
  // in the picker — an English reader who picks it and is told the series
  // covers only labour contracts has been told their own section is excluded
  // from the figure they are being compared against.
  sectorCoverage: {
    bg: "НСИ смята средните заплати по хората на трудов договор и на държавна служба, без тези на свободна практика или със собствена фирма. Браншът се определя от дейността на фирмата, а не от професията.",
    en: "NSI’s averages cover people on an employment contract and in the civil service, not freelancers or people paid through their own company. The sector depends on what the firm does, not on the person's occupation.",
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
    bg: "НСИ, {period}{prelim}: {gross} € бруто за цялата област, по наши сметки {net} € на ръка.",
    en: "NSI, {period}{prelim}: €{gross} gross for the whole region, €{net} take-home by our calculation.",
  },
  // The card shows the highest of the thirteen rates, and the highest rate in a
  // broad price fall is still a negative one — `fastestRisingDivision` takes a
  // maximum and promises nothing about its sign. So the label follows the sign
  // (`view/basket.js#divisionRateState`) rather than asserting a rise over a
  // figure the card has already drawn with a minus in front of it.
  statFastK: {
    bg: "за година при „{d}“, най-много от 13-те групи",
    en: "over a year for “{d}”, the most of the 13 groups",
  },
  statFastKDown: {
    bg: "за година при „{d}“, най-малко поевтиняване от 13-те групи",
    en: "over a year for “{d}”, the smallest fall of the 13 groups",
  },
  statFastKFlat: {
    bg: "за година при „{d}“: нито една от 13-те групи не е поскъпнала",
    en: "over a year for “{d}”: none of the 13 groups rose",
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
  // name. Both name the city the figure is for, which is the reader's own град;
  // a wrong one in the second is what nobody reviewing the page would see.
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
    bg: "(за {city} по обявите: {pm2} € на кв.\u00a0м)",
    en: "({city} asking prices: €{pm2}/m²)",
  },
  // The home row with no €/m² behind it. Says what to do rather than which of
  // the three absences it is — the housing card in the strip says which, in
  // имот.bg's name or in ours as the case may be, and repeating it here would
  // be the same admission twice on one screen.
  homeNoPrice: {
    bg: "Още нямаме цена на квадратен метър, с която да сметнем жилището. Избери къде живееш или въведи цена.",
    en: "We have no €/m² to price a home with yet. Choose where you live, or enter a price yourself.",
  },
  homeNoArea: {
    bg: "Напиши квадратите и тук излиза колко струва жилището.",
    en: "Type the square metres and what the home costs appears here.",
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
    en: "imot.bg publishes prices by city, and no town in this region is among them",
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
  dataAsOfLead: { bg: "Данните са към", en: "Data as of" },
  // The strip's name as a landmark, for a reader moving through the page by
  // region rather than by eye.
  dataStripLabel: { bg: "Откога са данните", en: "When the data is from" },
  dataPanelToggle: { bg: "източници", en: "sources" },
  dataPanelTitle: { bg: "Данните на тази страница", en: "The data on this page" },
  // Why the panel has two date columns, said once, in the reader's words.
  dataPanelNote: {
    bg: "„Период“ е времето, за което се отнася числото. „Изтеглено“ е денят, в който сме го взели. Ако цитираш числото, напиши и периода.",
    en: "“Period” is the time the figure is for. “Fetched” is the day we took it. If you quote a figure, give the period.",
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
  // The staleness banner. «Част от данните», because one late payload out of
  // nine is not all of them, and a count would need a sentence of its own for
  // one. The date is the oldest fetch. The Bulgarian ends on its date, whose
  // «г.» is already the full stop.
  dataStale: {
    bg: "Част от данните закъсняват, най-старите са обновени на {date}",
    en: "Some of the data is late. The oldest was updated on {date}.",
  },
  // A late payload is as often our refresh failing as the publisher's delay, so
  // this never says that nothing newer is out. No promise of a next date either:
  // the calendar the line after it leads to has the days.
  dataStaleHint: {
    bg: "Може вече да има по-нови. Показваме последните, които имаме.",
    en: "There may be newer ones by now. We show the last we have.",
  },

  // The same warning for `/market/` and `/how/`, which have no data panel to
  // open — so it NAMES what is late.
  dataLate: {
    bg: "Част от данните на тази страница закъсняват: {names}.",
    en: "Some of this page's data is late: {names}.",
  },
  // A payload's own name and its own age. «(последно преди {n} дни)» rather than a
  // participle agreeing with the name, which every one of the twelve would
  // decline differently; and it is never asked for a singular, because the
  // shortest cadence on the site is a month and a row is overdue only past
  // 1.5× its own.
  dataLateAge: { bg: "{name} (последно преди {n} дни)", en: "{name} (last updated {n} days ago)" },
  dataLateLapsed: { bg: "{name} (важеше до {date})", en: "{name} (applied until {date})" },
  dataLateHint: {
    bg: "Може вече да има по-нови. Под всяко число пише за кой период е.",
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
  dataGone: {
    bg: "Част от данните на тази страница не се заредиха: {names}.",
    en: "Some of this page's data did not load: {names}.",
  },
  // The calculator's banner names none of them: the panel under it lists every
  // payload with its own state.
  dataGoneBanner: {
    bg: "Част от данните не се заредиха, виж кои по-долу.",
    en: "Some of the data did not load, see which below.",
  },
  // No last-published figure stands in for a missing one, and a reader who
  // sees a gap where a table was is entitled to know it is not a zero.
  dataGoneHint: {
    bg: "Тези числа липсват и не сме сложили други вместо тях.",
    en: "Those figures are missing, and we have put nothing in their place.",
  },

  // Loading and failure states. A person who has just typed their salary into
  // a page that then failed needs three things: what happened, that nothing of
  // theirs was lost or sent anywhere, and a way to try again. A bare "reload
  // the page" is the voice of a debug string and says none of them.
  loadingK: { bg: "Зареждаме данните…", en: "Loading the data…" },
  // Over the calculator's outlines, once they have stood for four seconds: a
  // slow line, or a script that never came. It says both and what to do.
  calcLate: {
    bg: "Калкулаторът още се зарежда. Ако не се появи, презареди страницата.",
    en: "The calculator is still loading. If it does not appear, reload the page.",
  },
  // In a calculator's place, when the figures it works with did not come.
  calcUnloaded: {
    bg: "Калкулаторът не се зареди докрай и засега не може да смята. Щом връзката ти се върне, ще опита пак. Можеш и да презаредиш страницата.",
    en: "The calculator did not load fully, so it cannot work anything out yet. It tries again once your connection is back, or you can reload the page.",
  },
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
  //   {basis} what the €/m² beside it IS — a median, or the reader's own
  //   {y}     years of monthly net pay
  homeYears: {
    bg: "{m} кв.\u00a0м {v} <b>{city}</b> струва ≈\u00a0{p}\u00a0€ ({pm2} € на кв.\u00a0м, {basis}). Толкова изкарваш за <b>{y}\u00a0години</b>.",
    en: "{m} m² in <b>{city}</b> costs ≈\u00a0€{p} ({pm2} €/m², {basis}). That is <b>{y}\u00a0years</b> of your entire pay.",
  },
  // The same sentence with no place in it. A reader who typed their own price
  // without choosing an област has told the page what a home costs and not
  // where it is, and the version above renders «70 кв. м в  ≈ €200 000», a
  // dangling preposition round an empty <b>. There is nothing to put in the
  // slot and nothing that needs to go there: the price is theirs.
  homeYearsNoCity: {
    bg: "{m} кв.\u00a0м струва ≈\u00a0{p}\u00a0€ ({pm2} € на кв.\u00a0м, {basis}). Толкова изкарваш за <b>{y}\u00a0години</b>.",
    en: "{m} m² costs ≈\u00a0€{p} ({pm2} €/m², {basis}). That is <b>{y}\u00a0years</b> of your entire pay.",
  },
  // A price the reader typed with no size beside it: nothing to divide by.
  homeYearsNoArea: {
    bg: "Жилището струва {p} €. Толкова изкарваш за <b>{y}\u00a0години</b>.",
    en: "The home costs €{p}. That is <b>{y}\u00a0years</b> of your entire pay.",
  },
  // After either of them: the least the bank asks for, which is БНБ's share.
  homeOwn: {
    bg: "Поне <b>{own}\u00a0€</b> ({d}% от цената) трябва да са твои пари.",
    en: "At least <b>€{own}</b> ({d}% of the price) has to be your own money.",
  },
  // Whose the €/m² in that sentence is: имот.bg's median, or the reader's own
  // price over their own square metres. A slot, so the sentence cannot say
  // that a price they typed came off имот.bg's districts.
  homeBasisMedian: { bg: "по обявите", en: "asking prices" },
  homeBasisOwn: { bg: "твоята цена", en: "your price" },
  homeYearsSrc: {
    bg: "Цената е от <b>имот.bg</b> · {n} квартала · {dated}",
    en: "The price is from <b>imot.bg</b> · {n} districts · {dated}.",
  },
  homeMort: {
    bg: "на месец, {s}% от парите на ръка",
    en: "a month, {s}% of take-home pay",
  },
  // Folded under it: what the payment runs on, and whose the line is. The share
  // seen is new loans in one quarter years back, and said without its period it
  // is taken for today's borrowers.
  homeHow: {
    bg: "Вноската е за {t}\u00a0г. при лихва {r}%. Границата от {cap}% е наша, не на закона: БНБ допуска до {dsti}%.",
    en: "The payment is over {t}\u00a0years at {r}%. The {cap}% line is ours, not the law's: BNB allows up to {dsti}%.",
  },
  homeSeen: {
    bg: "При новите кредити от {p} вноската е средно ~{x}% от дохода.",
    en: "On new loans in {p} the payment averaged ~{x}% of income.",
  },
  // The side of our line that share falls on, under it. The last two print as
  // the line and are a few euro off it.
  homeSideOver: {
    bg: "<b>{gap}\u00a0€ над</b> нашата граница от {cap}%",
    en: "<b>€{gap} over</b> our {cap}% line",
  },
  homeSideUnder: {
    bg: "<b>{gap}\u00a0€ под</b> нашата граница от {cap}%",
    en: "<b>€{gap} under</b> our {cap}% line",
  },
  homeSideOn: {
    bg: "<b>Точно на</b> нашата граница от {cap}%",
    en: "<b>Right on</b> our {cap}% line",
  },
  homeSideAtOver: {
    bg: "<b>Почти на</b> нашата граница от {cap}%, {gap}\u00a0€ над нея",
    en: "<b>At</b> our {cap}% line, €{gap} over it",
  },
  homeSideAtUnder: {
    bg: "<b>Почти на</b> нашата граница от {cap}%, {gap}\u00a0€ под нея",
    en: "<b>At</b> our {cap}% line, €{gap} under it",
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
    bg: "В банката ще ти кажат по-голяма вноска: отгоре са застраховките и таксата по сметката.",
    en: "The bank will quote you a bigger payment: insurance and the account fee come on top.",
  },
  // The total cost of the same credit (APRC / ГПР): interest plus the charges
  // the bank requires in order to lend. Said beside the rate, so the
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
    bg: "С таксите по кредита (ГПР) е {pct}%{p}.",
    en: "With the loan's charges (APRC) it is {pct}%{p}.",
  },
  // БНБ's three limits in a line, and under it what a decision ahead of its day
  // changes, in the same words and the same order.
  limitsNote: {
    bg: "<b>БНБ сега:</b> кредит до {ltv}% от банковата оценка, всички вноски до {dsti}% от дохода на ръка, срок до {ty}\u00a0г.",
    en: "<b>The central bank (BNB) now:</b> a loan up to {ltv}% of the bank's valuation, all payments up to {dsti}% of take-home income, a term up to {ty}\u00a0years.",
  },
  limitsBriefLead: { bg: "От {date}:", en: "From {date}:" },
  limitsBriefDown: { bg: "кредит до {v}%", en: "a loan up to {v}%" },
  limitsBriefDsti: { bg: "всички вноски до {v}%", en: "all payments up to {v}%" },
  limitsBriefTerm: { bg: "срок до {v}\u00a0г.", en: "a term up to {v}\u00a0years" },
  limitsBriefOwn: {
    bg: "За това жилище ще трябват поне {own} ({d}%) твои пари.",
    en: "This home will take at least {own} ({d}%) of your own money.",
  },

  // A БНБ decision that is announced and not yet in force (lib/LimitsNote):
  // the lead, then one sentence per limit that moves, each with today's figure,
  // and the own money it means for the home on the screen.
  limitsAheadLead: { bg: "Нови правила от {date}", en: "New rules from {date}." },
  limitsAheadDown: {
    bg: "Банката ще дава най-много {v}% от своята оценка на жилището (сега {now}%).",
    en: "A bank will lend at most {v}% of its own valuation of the home (now {now}%).",
  },
  limitsAheadDsti: {
    bg: "Вноските по всичките ти кредити ще са най-много {v}% от дохода ти на ръка (сега {now}%).",
    en: "The payments on all your loans together will take at most {v}% of take-home income (now {now}%).",
  },
  limitsAheadTerm: {
    bg: "Срокът може да е най-много {v} г. (сега {now} г.).",
    en: "The term may be at most {v} years (now {now}).",
  },
  limitsAheadOwn: {
    bg: "За жилище от {price} ще ти трябват поне {v} свои пари (сега {now}).",
    en: "For a home priced at {price} you will need at least {v} of your own money (now {now}).",
  },
  // The cap is on the bank's appraisal and every page here prices the home, so
  // each says once what a lower appraisal does to the reader's own money.
  limitsValuation: {
    bg: "Процентът се смята от оценката, която банката прави на жилището. Ако тя е по-ниска от цената, ще ти трябват повече свои пари.",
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
  srcDatedByPage: { bg: "обновено на {d}", en: "updated {d}" },
  srcDatedByFetch: { bg: "свалено от нас на {d}", en: "we fetched it {d}" },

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
  srcEuBasket: { bg: "Евростат, разходи", en: "Eurostat, spending" },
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
    bg: "Инфлация в България {year}, заплати, безработица и данъци | Вярно",
    en: "Bulgaria inflation rate {year}, wages, unemployment and tax | Vyarno",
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
  // The group labels a reader SEES in the footer beside the five `nav.js`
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
    bg: "сборът на 13-те групи, всяка според това колко се харчи за нея",
    en: "the 13 groups added up, each weighted by its share",
  },
  howKContrib: {
    bg: "осигуровки, които се удържат от теб",
    en: "contributions taken from your pay",
  },
  // Both say where the rate applies, because a reader adds 13.78% and 10% to
  // 23.78% and quotes that, when the tax is 10% of what the contributions leave.
  howKTax: {
    bg: "данък върху дохода, смята се върху остатъка след осигуровките",
    en: "income tax, on what is left after contributions",
  },
  howKCeiling: {
    bg: "максимален осигурителен доход: върху частта над него осигуровки не се плащат",
    en: "maximum insurable income: no contributions on the part above it",
  },
  // `labelFrom` closes it with the day it starts, while that day is ahead.
  howLeastPay: {
    bg: "Минималната заплата е {v} бруто на месец",
    en: "The minimum wage is {v} gross a month",
  },
  howKMinWage: { bg: "минимална брутна заплата", en: "minimum gross wage" },
  // «Средна», as /credit/ and the tiles say it: a bare rate beside a loan reads
  // as the one a bank would offer the reader.
  howKAar: {
    bg: "средна лихва по новите жилищни кредити",
    en: "average rate on new home loans",
  },
  howKEurM2: { bg: "цена на кв. м в обявите за София", en: "asking price per m² in Sofia" },
  // It names the denominator, which a reader otherwise takes to be everyone of
  // working age. `/kalendar/` says it too, under the row's name.
  howKUnempShare: {
    bg: "от хората, които работят или търсят работа, са безработни",
    en: "of the people working or looking for work are unemployed",
  },
  howSrcOurEstat: {
    bg: "наша сметка по данни на Евростат",
    en: "our calculation from Eurostat's figures",
  },
  // The yearly columns in §инфлацията, said in words with every figure the
  // picture is read for. Years only: «{peakAt} г.» is the copy's, so the
  // English string carries none.
  howChartYears: {
    bg: "Инфлация за всяка година от {from} до {to} г., декември спрямо декември: най-висока {peakPct} през {peakAt} г., най-ниска {troughPct} през {troughAt} г., а за {to} г. {toPct}.",
    en: "Inflation for every year from {from} to {to}, December on December: highest {peakPct} in {peakAt}, lowest {troughPct} in {troughAt}, and {toPct} in {to}.",
  },
  howOursYears: {
    bg: "Процентите по години сме ги сметнали ние по индекса на цените, който публикува Евростат.",
    en: "The yearly rates are our calculation from the index Eurostat publishes.",
  },
  // The columns of the tables under the two charts, and what a downloaded file
  // calls itself in the line it is cited by.
  howColDecDec: { bg: "Спрямо предишния декември", en: "December on December" },
  howColDecIndex: {
    bg: "Цените през декември, ако средно за {base} г. са 100",
    en: "Prices in December, if the {base} average is 100",
  },
  howColUnemp: { bg: "Безработица", en: "Unemployment" },
  howOpenMonths: {
    bg: "виж числата за всички {n} месеца",
    en: "read the numbers for all {n} months",
  },
  // The two pay charts' tables: a row for each gross pay the curve is drawn at.
  howOpenPays: {
    bg: "виж числата за {n} различни заплати",
    en: "see the numbers for {n} different salaries",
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
  howSentGroups: { bg: "Какво поскъпна най-много", en: "What rose most" },
  howSentGroupsWhat: { bg: "{name}, за 12 месеца", en: "{name}, over 12 months" },
  howWhatYear: { bg: "промяна на цените за 12 месеца", en: "change in prices over 12 months" },
  howToldHundred: {
    bg: "Каквото преди година струваше 100 €, сега струва {v}.",
    en: "What cost €100 a year ago now costs {v}.",
  },
  // What a column stands for, and the one the year still running is drawn as.
  howKeyYear: { bg: "от декември до декември", en: "December to December" },
  howKeyOpen: { bg: "12 месеца до {to}", en: "12 months to {to}" },
  howSentYears: {
    bg: "Промяна в цените за една година, по години",
    en: "Change in prices over a year, by year",
  },
  howSentColumns: {
    bg: "Всяка колона е от декември до декември.",
    en: "Each column is December to December.",
  },
  howSentColumnsOpen: {
    bg: "Колоните са от декември до декември, а последната е за 12 месеца до {to}",
    en: "Columns run December to December, and the last is the 12 months to {to}.",
  },
  howOursColumns: { bg: "целите години са наша сметка", en: "whole years are our calculation" },
  howWhatGroup: { bg: "за 12 месеца", en: "in 12 months" },
  howToldGroup: {
    bg: "Най-много харчим за „{name}“: {w} от всеки 100 €. Там е {p}.",
    en: "We spend most on “{name}”: {w} of every €100. There it is {p}.",
  },
  howWhatPay: { bg: "средна заплата на ръка на месец", en: "average take-home pay a month" },
  howWhatGross: { bg: "средна брутна заплата на месец", en: "average gross pay a month" },
  howToldGross: { bg: "Бруто е {v}.", en: "Gross it is {v}." },
  howToldGrossAgo: {
    bg: "Бруто е {v}, година по-рано беше {before}{open}.",
    en: "Gross it is {v}, a year earlier it was {before}{open}.",
  },
  howWhatKept: {
    bg: "ти остават на ръка от всеки 100 € бруто",
    en: "is what you take home of every €100 gross",
  },
  howToldKept: {
    bg: "Така е до {v} бруто на месец. Над тях се взима само данък.",
    en: "That holds up to {v} gross a month. Above it only income tax is taken.",
  },
  // While the newest month belongs to a year with no December yet.
  howYearOpen: {
    bg: "Последната колона е от {from} до {to}: {pct}.",
    en: "The last column runs from {from} to {to}: {pct}.",
  },
  howAxisTen: {
    bg: "Десет души, наредени по заплата на ръка",
    en: "Ten people, lined up by take-home pay",
  },
  // Whom Eurostat's survey asks (docs/sources/eurostat.md): the ten are not
  // everybody on a salary, and a reader takes them to be.
  howTenCovers: {
    bg: "Без държавната администрация, земеделието, фирмите с по-малко от 10 души и непълния работен ден.",
    en: "Without public administration, farming, firms with fewer than 10 people and part-time work.",
  },
  howTenUpTo: { bg: "до", en: "up to" },
  howTenOver: { bg: "над", en: "over" },
  // Written on the average's own line, over the people who stand under it.
  howTenAverage: { bg: "средната", en: "the average" },
  howTenUnder: { bg: "под средната са поне {n}", en: "at least {n} are below average" },
  howTenLower: { bg: "петима взимат под {v}", en: "five take home under {v}" },
  howTenUpper: { bg: "петима взимат над {v}", en: "five take home over {v}" },
  howPartNet: { bg: "остават за теб", en: "you keep" },
  howPartContrib: {
    bg: "осигуровки: пенсия, здраве, болнични, безработица",
    en: "contributions: pension, health, sick pay, unemployment",
  },
  howPartTax: { bg: "данък", en: "income tax" },
  howPartEmployer: {
    bg: "осигуровки, които работодателят плаща отделно, над тези 100 €",
    en: "contributions the employer pays separately, on top of the €100",
  },
  howPartAbout: { bg: "около {v}", en: "about {v}" },
  // The basket's two columns as a file names them, at Eurostat's own precision.
  howColShare: { bg: "дял в кошницата, %", en: "share of the basket, %" },
  howColRate: { bg: "промяна за 12 месеца, %", en: "change over 12 months, %" },
  // `oursNote` for the price of a home.
  howHomeNote: {
    bg: "Наша сметка: половината квартали са по-евтини, другата половина по-скъпи.",
    en: "Our calculation: half of the districts are cheaper, half more expensive.",
  },
  // The labels of the one disclosure each section closes on.
  howMoreBasket: {
    bg: "Как са разделени разходите по групи",
    en: "How the spending is split between the groups",
  },
  howMoreNumbers: { bg: "Как е сметнато", en: "How it is worked out" },
  howMoreWork: { bg: "Кой се брои за безработен", en: "Who counts as unemployed" },
  howWhyYours: {
    bg: "Защо твоята инфлация е различна",
    en: "Why your own inflation is different",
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
  howColWeight: { bg: "от 100 € разходи", en: "out of €100 spent" },
  howShares: { bg: "дяловете", en: "the shares" },
  howSharesOf: { bg: "{y} г., от всеки 1000 €", en: "{y}, out of every €1,000" },
  howColYoy: { bg: "цените за 12 месеца", en: "prices over 12 months" },
  howColGross: { bg: "бруто", en: "gross" },
  howColNet: { bg: "на ръка", en: "take-home" },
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
  howColMarginal: {
    bg: "удържа се от всяко евро увеличение",
    en: "taken from every euro of a raise",
  },
  // The row heads are percentages, so "10%" under this heading reads "10% earn
  // this or less"; a percentile written P10 asks for a statistician.
  howColRung: { bg: "взимат толкова или по-малко", en: "earn this or less" },
  howColBasis: { bg: "откъде идва", en: "where it comes from" },
  // The wage series is laid out a year to a row and a quarter to a column, so
  // the row header names the year and the four column headings are "Q1".."Q4",
  // which need no translation and are generated from `view/country.js#QUARTERS`.
  howColYear: { bg: "година", en: "year" },
  howColWage: { bg: "средна брутна заплата на месец", en: "average gross wage a month" },
  howColCheck: { bg: "проверка", en: "check" },

  // Row markers.
  // Not «измерено»: the survey measured how far apart wages are, and the euro
  // amount on the row is that distance set on today's average.
  howSurveyed: { bg: "по изследването", en: "from the survey" },
  howModelled: { bg: "наша оценка", en: "our estimate" },
  // **The third answer, and it exists because the other two would both be
  // false.** A scalar re-level moves the whole SES shape by however much the
  // MEAN moved, and Bulgaria's minimum wage has moved faster — so the bottom
  // deciles land under a wage it is not lawful to pay a full-time employee and
  // `mirror.js#composeLadder` floors them. The number those rungs then publish
  // is the minimum wage out of the ЗБДОО: not Eurostat's measurement, and not
  // interpolated between two of theirs either. «По изследването» beside it credits
  // Eurostat with a figure from a Bulgarian budget act, on the one column whose
  // whole job is telling a measurement from a model.
  howAtMinWage: { bg: "минималната заплата", en: "the minimum wage" },
  howAtCeiling: { bg: "таванът за осигуровките", en: "the ceiling for contributions" },

  // Captions. `{s}` is the publisher, `{p}` the period the figure describes —
  // never the day we fetched it, which is a different fact and is in the data
  // panel on the calculator.
  howSrc: { bg: "{s}\u00a0· {p}", en: "{s}\u00a0· {p}" },

  // Read after a chart's own name, to a keyboard that has just landed on it
  // (`readout.js`). The name says what the chart shows; this says how to read
  // one point of it.
  // Over a plot (`lib/Plot.svelte`), after the period and the figure.
  readYearAgo: { bg: "година по-рано {v}", en: "a year earlier {v}" },
  readYearMove: { bg: "{p} за година", en: "{p} in a year" },
  readoutHint: {
    bg: "Със стрелките наляво и надясно минаваш по точките на графиката.",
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
    bg: "Цени на имоти {year}: цена на кв. м по градове в България | Вярно",
    en: "Bulgaria property prices {year}: price per m² by city | Vyarno",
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
  citySentAsked: { bg: "искат за кв.\u00a0м", en: "asked per m²" },
  citySentSold: { bg: "Продадени жилища {w}", en: "Homes sold {w}" },
  citySentPaid: { bg: "Платени цени на жилищата {w}", en: "Prices paid for homes {w}" },
  cityHeading: {
    bg: "Цени на имоти {in}",
    en: "Property prices {in}",
  },
  // A snippet is read with no page around it, so the rank says which end is
  // first and the price says it is the one asked in a listing.
  cityDescription: {
    bg: "Обявена цена на кв. м {in}: {price} (имот.bg, {date}). На {nth} място от {count} града, подредени от най-скъпия надолу. Виж цените от {from} г. и вноската по кредит.",
    en: "Asking price per m² {in}: {price} (imot.bg, {date}). {nth} of {count} cities, most expensive first. Prices since {from} and the monthly payment on a loan.",
  },
  citySummary: {
    bg: "Колко искат за квадратен метър {in} и как се е променила цената през годините, къде е градът спрямо останалите, колко годишни заплати струва едно жилище и каква е вноската по кредит, с източник и дата.",
    en: "What a square metre costs {in} and how that has changed over the years, where the city stands among the others, how many years of pay a home costs and what the loan payment is, with a source and a date.",
  },
  // The four tiles at the top of `/market/`. Each label is a statement that
  // names what is counted, of whom and against what, because the figure above
  // it is a bare number and the period is in the source line under it.
  mktTileDeal: { bg: "са платени средно за едно жилище", en: "paid for a home, on average" },
  mktTileDealParts: { bg: "ново {new}, старо {old}", en: "new {new}, resale {old}" },
  mktTileYears: { bg: "години", en: "years" },
  mktTileYearsOf: {
    bg: "средна заплата на ръка струва жилище от {m2} кв. м в София",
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
    bg: "Карта: обявена цена на квадратен метър по областни градове",
    en: "Map: asking price per square metre by regional capital",
  },
  mapPriceHint: {
    bg: "Обявена цена на кв. м в областния град. Натисни своя.",
    en: "Asking price per m² in each regional capital. Press yours.",
  },
  mapPriceOf: { bg: "€ на кв. м в града", en: "€ per m² in the city" },
  mapPriceSaid: { bg: "{e} на кв. м", en: "{e} per m²" },
  // The year it is against and never «за година»: in January that is days ago.
  mapPriceMoved: { bg: "{e} на кв. м, {p} спрямо {y} г.", en: "{e} per m², {p} against {y}" },
  mapNoTown: {
    bg: "няма свой областен град",
    en: "has no main city of its own",
  },
  mapNoPrice: { bg: "в момента няма цена", en: "has no price at the moment" },
  // The sum on one sheet, and what the page sends of it (`sheets/squares.js`).
  sqrSize: { bg: "{m}\u00a0кв.\u00a0м", en: "{m}\u00a0m²" },
  sqrRange: { bg: "от {a} до {b}\u00a0кв.\u00a0м", en: "{a} to {b}\u00a0m²" },
  sqrSheetTitle: { bg: "За колко квадрата стигат {e}", en: "The square metres {e} buys" },
  sqrRangeK: {
    bg: "според града, по обявените цени",
    en: "depending on the city, at asking prices",
  },
  sqrMineK: { bg: "{in}, по обявените цени", en: "{in}, at asking prices" },
  sqrLeast: { bg: "Най-малко: {c}", en: "Least: {c}" },
  sqrMost: { bg: "Най-много: {c}", en: "Most: {c}" },
  sqrSent: {
    bg: "Виж за колко квадрата стигат {e} в различните градове на България.",
    en: "See how many square metres {e} buys, city by city in Bulgaria.",
  },
  sqrCardTitle: { bg: "За колко квадрата стигат", en: "The square metres you get for" },
  sqrCardSays: {
    bg: "кв. м в областния град, по обявените цени",
    en: "m² in each regional capital, at asking prices",
  },
  sqrCardSource: { bg: "имот.bg, {d}, наша сметка", en: "imot.bg, {d}, our arithmetic" },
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
  mktOursSums: {
    bg: "сборът по месеци е наша сметка",
    en: "the part-year sums are our arithmetic",
  },
  mktOursShare: { bg: "делът е наша сметка", en: "the share is our arithmetic" },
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
    bg: "Колко струва по тримесечия жилище, което в началото е струвало 100 €: България, съседната държава и ЕС",
    en: "What a home that cost €100 at the start costs, by quarter: Bulgaria, the neighbouring country and the EU",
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
  mktPtiWhat: {
    bg: "цените на жилищата спрямо доходите на хората, при 100 за средното от {from} до {to}\u00a0г.",
    en: "home prices against people's incomes, with 100 for the average of {from} to {to}",
  },
  mktPtiTold: {
    bg: "Най-високи бяха през {peak}\u00a0г., която също влиза в средното, а най-ниски през {low}\u00a0г.",
    en: "They were highest in {peak}, a year that is in the average too, and lowest in {low}.",
  },
  mktPtiRising: {
    bg: "Най-високи бяха през {peak}\u00a0г., която също влиза в средното, а най-ниски през {low}\u00a0г. Оттогава растат по-бързо от доходите.",
    en: "They were highest in {peak}, a year that is in the average too, and lowest in {low}. Since then they have risen faster than incomes.",
  },
  // Dwellings given a building permit, counted in thousands a year. The caption
  // and the column say «разрешени» because the heading over them is «Ново
  // строителство», and a bare count of dwellings under it reads as homes built.
  mktPermitsUnit: {
    bg: "нови жилища с разрешение за строеж",
    en: "new homes given a building permit",
  },
  mktColPermits: { bg: "Разрешени жилища, в хиляди", en: "Permitted, thousand homes" },
  mktTblPermitsNumbers: {
    bg: "Нови жилища с разрешение за строеж, в хиляди, по години",
    en: "New homes given a building permit, in thousands, by year",
  },
  // The part of a year the newest one has reached, by how many quarters of it
  // are out: a sentence, a key and a column head all say it in these words.
  mktSofar1: { bg: "първите три месеца", en: "first three months" },
  mktSofar2: { bg: "първите шест месеца", en: "first six months" },
  mktSofar3: { bg: "първите девет месеца", en: "first nine months" },
  mktSofarOf: {
    bg: "{part} на {year} г.",
    en: "{part} of {year}",
  },
  mktRestOfYear: { bg: "останалото до края на годината", en: "the rest of the year" },
  mktWholeYear: { bg: "цялата година", en: "the whole year" },
  mktChartPermitsRunning: {
    bg: "Нови жилища с разрешение за строеж, в хиляди, по години от {from} до {to}, като {part} от всяка година са отделени. Най-много за цяла година: {peak} хил. през {peakAt}; най-малко: {low} хил. през {lowAt}. За {part} на {to}: {last} хил., а година по-рано: {before} хил.",
    en: "New homes given a building permit, in thousands, by year from {from} to {to}, with the {part} of each year marked off. Most in a whole year: {peak} thousand in {peakAt}; fewest: {low} thousand in {lowAt}. For the {part} of {to}: {last} thousand; a year earlier: {before} thousand.",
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
  mktColCrowded: { bg: "В пренаселено жилище", en: "In overcrowded homes" },
  mktColWithParents: {
    bg: "При родителите, на 25–\u206034\u00a0г.",
    en: "With parents, aged 25 to 34",
  },
  // §people. The three age bands are Eurostat's, and they add up to the total.
  mktColPeople: { bg: "Хора", en: "People" },
  mktOnJanFirst: { bg: "1\u00a0януари {year} г.", en: "1\u00a0January {year}" },
  mktColSince: { bg: "Промяна от {from}\u00a0г.", en: "Change since {from}" },
  mktColWorkingAge: { bg: "На 15–\u206064\u00a0г.", en: "Aged 15 to 64" },
  mktTblPeople: {
    bg: "Хората във всяка област, промяната от {from} г. и делът на 15–64-годишните",
    en: "People in every region, the change since {from} and the share aged 15 to 64",
  },
  // The chart's label names the place, because a press on the table under it
  // changes which place that is.
  mktPeopleHead: {
    bg: "Хората {in} {place} на 1\u00a0януари, по години",
    en: "People in {place} on 1\u00a0January, by year",
  },
  mktPeopleHint: {
    bg: "Натисни област, за да видиш нейната графика.",
    en: "Press a region to see its chart.",
  },
  mktKeyPeopleAll: { bg: "всички", en: "everybody" },
  mktKeyPeopleWorking: { bg: "на 15–64 г.", en: "aged 15 to 64" },
  mktKeyPeopleOld: { bg: "на 65 г. и повече", en: "aged 65 and over" },
  mktChartPeople: {
    bg: "Хората {in} {place} на 1\u00a0януари, от {from} до {to}: всички от {allFrom} до {allTo}, на 15–64 години от {wFrom} до {wTo}, на 65 и повече години от {oFrom} до {oTo}.",
    en: "People in {place} on 1\u00a0January, from {from} to {to}: everybody from {allFrom} to {allTo}, aged 15 to 64 from {wFrom} to {wTo}, aged 65 and over from {oFrom} to {oTo}.",
  },
  mktMillions: { bg: "{n} млн.", en: "{n}m" },
  // The two controls at the end of a figure's source line, and the head row
  // of its file when a column is ours (`lib/reuse.js` says why only
  // Eurostat's figures are offered as files on this page).
  // The button names what comes down and not the format: a reader who needs a
  // table has not always met a CSV.
  takeTable: { bg: "Свали таблицата", en: "Download the table" },
  mktFileOnly: {
    bg: "Само данните на Евростат:",
    en: "Eurostat's data only:",
  },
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
  // value in it; an index over two decades is exactly the case where a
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
  // What the big figure of each section is, and the sentence under it
  // (`lib/Reading.svelte`). Numbers with their sign where a verb would have to
  // turn with them.
  mktLead: {
    bg: "платените цени на жилищата за една година",
    en: "the prices paid for homes, over a year",
  },
  mktYears: { bg: "{n}\u00a0години", en: "{n}\u00a0years" },
  mktAffordWhat: {
    bg: "средна заплата на ръка струва жилище от {m}\u00a0кв.\u00a0м в София",
    en: "of average take-home pay for a {m}\u00a0m² home in Sofia",
  },
  mktAffordTold: { bg: "През {year}\u00a0г. бяха {v}.", en: "In {year} it was {v}." },
  mktVolumeNew: { bg: "{n} са нови", en: "{n} of them new" },
  mktDealTold: {
    bg: "Средно за всички {v}, и в София, и на село.",
    en: "{v} across all of them, in Sofia and in villages alike.",
  },
  mktRateTold: { bg: "Без таксите на банките.", en: "Without the banks' fees." },
  mktRentTold: { bg: "Наемите: {move}, до {p}", en: "Rents: {move}, to {p}" },
  mktSrcYearMove: { bg: "промяната им за година", en: "their change over a year" },
  mktPermitsPart: {
    bg: "{p} спрямо същите месеци година по-рано",
    en: "{p} on the same months a year earlier",
  },
  mktPermitsQuarter: { bg: "Само за {q}: {n}, {p}", en: "{q} alone: {n}, {p}" },
  mktEuWhat: {
    bg: "цените на жилищата в България {span}{real}",
    en: "home prices in Bulgaria {span}{real}",
  },
  mktEuSpans: {
    year: { bg: "за една година", en: "over a year" },
    five: { bg: "за пет години", en: "over five years" },
    base: { bg: "от {year}\u00a0г. насам", en: "since {year}" },
  },
  mktEuTold: {
    bg: "{n} място от {of} държави по поскъпване, а не по цена.{eu}",
    en: "{n} of {of} countries by the change in price, not by price.{eu}",
  },
  // What the ranking says to somebody it is sent to, who has no page round it.
  mktEuSentWhat: {
    bg: "{span}{real}, {n} място от {of} държави в ЕС",
    en: "{span}{real}, {n} of {of} EU countries",
  },
  mktEuSentDraws: {
    bg: "Държавите с най-голяма промяна, България и средното за ЕС",
    en: "The biggest changes, with Bulgaria and the EU average",
  },
  mktEuSentDrawsLast: {
    bg: "Държавите с най-малка промяна и средното за ЕС",
    en: "The smallest changes, with the EU average",
  },
  mktEuToldAvg: { bg: " Средно за ЕС {v}.", en: " The EU average is {v}." },
  mktUpTo: { bg: "до {v}", en: "up to {v}" },
  mktBorrowedWhat: {
    bg: "жилищни кредити на всеки 100\u00a0€, платени за жилища в страната",
    en: "of home loans for every €100 paid for homes in the country",
  },
  mktBorrowedTold: {
    bg: "Част от кредитите са за ремонт, парцел или строеж.",
    en: "Some of the loans are for repairs, plots or self-building.",
  },
  mktOf100: { bg: "{n} от 100", en: "{n} in 100" },
  mktInEu: { bg: "В ЕС са {n}.", en: "In the EU it is {n}." },
  mktCrowdedWhat: {
    bg: "души в България живеят в пренаселено жилище",
    en: "people in Bulgaria live in an overcrowded home",
  },
  mktParentsWhat: {
    bg: "души на 25–34\u00a0години живеят при родителите си",
    en: "people aged 25 to 34 live with their parents",
  },
  mktStockWhat: {
    bg: "жилища нямаха постоянни обитатели при преброяването",
    en: "homes had no permanent residents at the census",
  },
  mktStockTold: {
    bg: "Сред тях са и вилите, и вторите жилища.",
    en: "Holiday and second homes are among them.",
  },
  mktOwnerWhat: { bg: "души живеят в собствено жилище", en: "people live in a home they own" },
  mktOwnerTold: {
    bg: "{n} от тях имат кредит за него.",
    en: "{n} of them have a loan on it.",
  },
  mktOverburdenWhat: {
    bg: "от хората живеят в домакинство, което дава над 40% от разполагаемия си доход за сметки, наем и лихви",
    en: "of people live in a household that spends over 40% of its disposable income on bills, rent and loan interest",
  },
  mktPeopleWhat: { bg: "души в страната", en: "people in the country" },
  mktPeopleTold: { bg: "{p} спрямо {year}\u00a0г.", en: "{p} on {year}" },
  mktTitleHome100: {
    bg: "струва жилище, което през {year}\u00a0г. беше 100\u00a0€",
    en: "for a home that cost €100 in {year}",
  },
  mktTitleRent100: {
    bg: "струва това, което през {year}\u00a0г. беше 100\u00a0€",
    en: "for what cost €100 in {year}",
  },
  mktTitleVolume: { bg: "продадени жилища за три месеца", en: "homes sold in three months" },
  mktTitleDeal: { bg: "средно платено за едно жилище", en: "paid for a home, on average" },
  mktTitleRate: {
    bg: "Средна лихва по новите жилищни кредити",
    en: "Average interest on new home loans",
  },
  mktTitleOverburden: {
    bg: "Дял на хората, които дават над 40%",
    en: "Share of people who spend over 40%",
  },
  mktTitlePeople: { bg: "Хора на 1\u00a0януари", en: "People on 1\u00a0January" },
  mktTblPeopleFirst: {
    bg: "По-новият брой за страната",
    en: "The newer count for the country",
  },
  // What a source line cites, where one publisher is in it twice, and what a
  // link to a whole table opens.
  mktTblRateNumbers: {
    bg: "Средната лихва по новите жилищни кредити, по месеци",
    en: "Average interest on new home loans, by month",
  },
  mktTblRentNumbers: {
    bg: "Колко струва наем, който през {year} г. беше 100 €, по месеци",
    en: "What €100 of rent in {year} costs, by month",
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
  mktSrcSales: { bg: "продажбите", en: "sales" },
  mktSrcQuarterChange: { bg: "промяната за тримесечието", en: "the quarter's change" },
  mktSrcPaid: { bg: "платеното общо", en: "the total paid" },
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
    bg: "виж по градове с колко се е променила цената за година, за всички {n} тримесечия",
    en: "see how much prices changed in a year in each city, for all {n} quarters",
  },
  mktOpenCityDeals: {
    bg: "виж по градове с колко са се променили продажбите за година, за всички {n} тримесечия",
    en: "see how much sales changed in a year in each city, for all {n} quarters",
  },
  mktCityBreak: {
    bg: "От {year} г. НСИ смята тези цени по данни от Имотния регистър, затова годините преди и след това не са напълно сравними.",
    en: "Since {year} NSI has worked these prices out from the Property Register, so the years before and after are not fully comparable.",
  },
  mktLateQuarter: {
    bg: "Данните за {period} са предварителни.",
    en: "The figures for {period} are preliminary.",
  },
  // A quarter НСИ have announced and Eurostat have yet to count. The figure is
  // ours, so the mark on the chart, the row in the table and the disclosure
  // each say whose, and the disclosure says from what.
  mktKeyCarried: {
    bg: "{p}: наша сметка от промяната, която НСИ обяви",
    en: "{p}: our arithmetic from the change NSI announced",
  },
  // For prices НСИ do print the figure, on another base year than Eurostat's.
  mktCarriedIndexNote: {
    bg: "Числото за {p} е наша сметка. НСИ вече обяви своето, но спрямо друга година, и то не може да застане до останалите тук. Затова взимаме числото на Евростат за {y}, променяме го с процента, който НСИ обяви за една година, и го закръгляме. Щом Евростат публикува своето, показваме него.",
    en: "The figure for {p} is our arithmetic. NSI has announced its own, but against a different base year, so it cannot stand beside the others here. So we take Eurostat's figure for {y}, change it by the percentage NSI gives over a year and round it. Once Eurostat publishes its own, we show that.",
  },
  mktCarriedNote: {
    bg: "Числото за {p} е наша сметка. НСИ вече обяви с колко процента се е променило за една година, но не и самото число. Затова взимаме числото на Евростат за {y}, променяме го с толкова и го закръгляме. Щом Евростат публикува своето, показваме него.",
    en: "The figure for {p} is our arithmetic. NSI has announced by what percentage it changed in a year, but not the figure itself. So we take Eurostat's figure for {y}, change it by that much and round it. Once Eurostat publishes its own, we show that.",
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
  mktChartRent: {
    bg: "Колко струва наем, който през {base} г. беше 100 €, по месеци от {from} до {to}: последно {last}.",
    en: "What €100 of rent in {base} costs, by month from {from} to {to}: {last} at the end.",
  },
  mktChartRentHomes: {
    bg: " Жилище, което струваше 100 €, за {to} струва {last}.",
    en: " A home that cost €100 costs {last} for {to}.",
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
  mktKeyRents: { bg: "наемите", en: "rents" },
  mktKeyHomesReal: {
    bg: "жилищата (без общото поскъпване)",
    en: "homes with the general price rise taken out",
  },
  // The EU table's switch between two measures of the price. Each says what it
  // counts in words that need no paragraph: the price as it was paid, and the
  // price with the rise in everything else taken
  // out. **Not «без инфлацията»**: on this site inflation is the HICP, and
  // Eurostat deflate this index by another count that has risen faster, so a key
  // naming the reader's own figure invites them to find a discrepancy.
  mktKeyNominal: { bg: "поскъпване", en: "price rise" },
  mktKeyReal: {
    bg: "без общото поскъпване",
    en: "without the general price rise",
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
  // Heads only a file has: on the page the caption over a chart says the unit.
  mktCsvOwnAverage: { bg: "{who}, % от собственото средно", en: "{who}, % of its own average" },
  mktCsvPeople: { bg: "Хора на {day}", en: "People on {day}" },
  mktCsvCost: {
    bg: "Цена на строежа, {year} г. = 100",
    en: "Price of building work, {year} = 100",
  },
  mktCsvNewPrice: {
    bg: "Цена на новите жилища, {year} г. = 100",
    en: "Price of new homes, {year} = 100",
  },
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
    en: "measured differently from here on",
  },
  mktFlagB: {
    bg: "b: оттук нататък се мери по друг начин",
    en: "b: measured differently from here on",
  },
  // For a table of one year, which has no «оттук» to point at.
  mktBreakAt: { bg: "от {year} г. се мери по друг начин", en: "measured differently from {year}" },
  mktFlagE: { bg: "e: приблизителна оценка", en: "e: an estimate" },
  mktFlagP: { bg: "p: още не е окончателно", en: "p: not final yet" },
  mktFlagD: { bg: "d: тук се брои по друго правило", en: "d: counted by a different rule here" },
  mktFlagsLead: { bg: "Бележките са на Евростат:", en: "The notes are Eurostat's:" },

  mktColBorrowed: { bg: "Дял по ръста на кредитите", en: "Share by growth in lending" },
  mktColBorrowedGross: { bg: "Дял по новите кредити", en: "Share by new lending" },
  mktTblBorrowedNumbers: {
    bg: "Каква част от платеното за жилища е от кредит, за 12 месеца",
    en: "How much of what is paid for homes is borrowed, over 12 months",
  },
  // A share over twelve months is dated by the month they end with.
  mktYearTo: { bg: "12 месеца до {m}", en: "12 months to {m}" },
  mktColYearTo: { bg: "12 месеца до", en: "12 months to" },
  mktOpenYearsTo: {
    bg: "виж данните за {n} периода от по 12 месеца",
    en: "read the data for {n} periods of 12 months",
  },
  mktBarLoan: { bg: "от кредит", en: "borrowed" },
  mktBarMaybe: { bg: "от кредит само по единия начин на броене", en: "borrowed on one count only" },
  mktBarOwn: { bg: "останалото", en: "the rest" },
  mktBarAria: {
    bg: "На всеки 100 €, платени за жилища от {from} до {to}, се падат между {low} и {high} жилищни кредити.",
    en: "For every €100 paid for homes from {from} to {to} there were between {low} and {high} of home loans.",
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
  mktSrcQuery: { bg: "виж числото в източника", en: "see the figure at the source" },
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
  mktM2ColChange: { bg: "Спрямо {year}\u00a0г.", en: "Against {year}" },
  mktM2ColChangeAny: { bg: "Спрямо предишната година", en: "Against the year before" },
  mktM2ColYears: {
    bg: "Години заплата, {m}\u00a0кв.\u00a0м",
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
  // The области with no row, one sentence a reason and each for one place or
  // for many. They name what is missing and not why имот.bg do not carry it:
  // «не публикуват цени за Смолян» is false, they publish this year's, and
  // «архивът им не стига дотам» is a claim about their archive.
  mktAffordShort: {
    bg: "В таблицата няма ред за {places}: за {from} г. там има цени за твърде малко квартали и сравнението с днес не е сигурно.",
    en: "There is no row for {places}: in {from} too few districts there had a price to compare with today's.",
  },
  mktAffordNoPrice: {
    bg: "В таблицата няма ред за {places}: за {now} г. нямаме цена от имот.bg.",
    en: "There is no row for {places}: we have no price from imot.bg for {now}.",
  },
  mktAffordNoTown: {
    bg: "В таблицата няма ред за {places}: тя няма свой областен град.",
    en: "There is no row for {places}: it has no main city of its own.",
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
  // (docs/sources/legislative.md): a tile's name for the two acts, and a
  // caption's.
  howSrcKso: { bg: "Кодекс за социално осигуряване", en: "Social Insurance Code" },
  howSrcZzo: { bg: "Закон за здравното осигуряване", en: "Health Insurance Act" },
  howSrcKsoShort: { bg: "КСО", en: "Social Insurance Code" },
  howSrcZzoShort: { bg: "ЗЗО", en: "Health Insurance Act" },
  // The Eurostat disclosure obligation, on the two surfaces that carry the
  // figures it applies to: the modelled ladder, the €/m² median across
  // имот.bg's districts for one city, and the change since that city's baseline
  // year built on it. The link goes to the sources document, which carries the
  // full text and the non-responsibility wording.
  oursNote: {
    bg: "Това число сме го сметнали ние по публикуваните данни, а не институцията, посочена под него.",
    en: "This figure is our own, not one from the institution named below it. We worked it out from the data they publish.",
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
    bg: "наша сметка по данни на Евростат",
    en: "our calculation from Eurostat's figures",
  },

  // --- One result on one sheet, and the two buttons under an answer --------
  //
  // `lib/Sheet.svelte` heads its parts with these: what the sum was worked out
  // with, its lines, and whose figures went into it.
  sheetExample: { bg: "пример", en: "example" },
  sheetAsked: { bg: "Сметнато с", en: "Worked out with" },
  sheetLines: { bg: "Сметката", en: "The sums" },
  sheetSources: { bg: "Откъде са числата", en: "Where the figures come from" },
  // The acts behind any pay worked out here, for a sheet that can carry no link.
  sheetLaw: { bg: "Сумите са за {y} г.: {acts}", en: "The amounts are for {y}: {acts}" },
  sheetPayLaw: {
    bg: "Осигуровки и данък за {y}\u00a0г.: КСО, ЗЗО, ЗДДФЛ",
    en: "Contributions and tax for {y}: Social Insurance Code, Health Insurance Act, Income Taxes on Natural Persons Act",
  },
  savePicture: { bg: "Свали картинката", en: "Download the picture" },
  // The one line that says what leaves, on every page under the button.
  send: { bg: "Сподели", en: "Share" },
  sentHere: { bg: "{name} в България", en: "{name} in Bulgaria" },
  sendNote: {
    bg: "Споделяш пример, без твоите числа.",
    en: "You share an example, without your figures.",
  },
  sendCopyPicture: { bg: "Копирай картинката", en: "Copy the picture" },
  sendCopyLink: { bg: "Копирай връзката", en: "Copy the link" },
  sendCopied: { bg: "Копирано", en: "Copied" },
  sendClose: { bg: "Затвори", en: "Close" },
  // A chat's address carries text and no file, and the picture stands right over
  // these buttons, so the line has to say it stays behind.
  sendChats: {
    bg: "Тук отиват само думите, без картинката. Facebook взима само връзката.",
    en: "These take the words without the picture. Facebook takes the link alone.",
  },
  // Where there is no picture, for a publisher who lets none be made.
  sendChatsBare: {
    bg: "Facebook взима само връзката.",
    en: "Facebook takes the link alone.",
  },
  sendViber: { bg: "във Viber", en: "Viber" },
  sendFacebook: { bg: "във Facebook", en: "Facebook" },
  sendWhatsApp: { bg: "в WhatsApp", en: "WhatsApp" },
  sendTelegram: { bg: "в Telegram", en: "Telegram" },
  keep: { bg: "Запази сметката", en: "Save the result" },
  keepK: { bg: "Твоята сметка", en: "Your result" },
  keepPrint: { bg: "Отпечатай", en: "Print" },
  keepHold: {
    bg: "Задръж пръст върху картинката, за да я запазиш при снимките си.",
    en: "Press and hold the picture to save it to your photos.",
  },
  keepHere: { bg: "Дръж я на това устройство", en: "Keep it on this device" },
  keepHereHint: {
    bg: "Остава само в този браузър. Ако устройството го ползва и друг, и той ще я вижда.",
    en: "It stays in this browser only. Anyone else who uses the device will see it too.",
  },
  keepHealth: {
    bg: "Листът казва нещо за здравето. Затова не го записваме на устройството.",
    en: "The sheet says something about health, so it is not kept on the device.",
  },
  keptDone: { bg: "Запазена е на това устройство.", en: "It is kept on this device." },
  keptRefused: {
    bg: "Този браузър не записва нищо. Свали картинката.",
    en: "This browser stores nothing. Download the picture instead.",
  },
  keptFull: {
    bg: "На това устройство вече има {n} запазени сметки. Изтрий една, за да влезе и тази.",
    en: "This device already keeps {n} results. Delete one to make room for this one.",
  },
  keptK: { bg: "Запазени сметки", en: "Kept results" },
  keptOpen: { bg: "Отвори", en: "Open" },
  keptDrop: { bg: "Изтрий", en: "Delete" },
  // One loan or one deal kept in the autumn and opened in the spring: the law and
  // the rates are the day's, and the figure is seen to have moved.
  keptMoved: { bg: "Тогава {then}, сега {now}", en: "Then {then}, now {now}" },

  // --- What `/` sends ------------------------------------------------------
  //
  // In the FIRST person, where the rest of the site says «ти»: the reader says
  // these to somebody who has never opened it. No line of it carries a euro sum,
  // which beside the rate it came from gives the sender's pay away
  // (docs/principles.md P2).
  //
  // The verb is in the question and never beside a figure: a basket whose groups
  // are FALLING would print «поскъпна с −1,2%».
  shareWindowY1: { bg: "за последните 12 месеца", en: "over the past 12 months" },
  shareWindowSince: { bg: "от края на {y} г. насам", en: "since the end of {y}" },
  shareLineMine: {
    bg: "С колко поскъпна животът {w}? При мен {p}, средно за България {o}.",
    en: "How much did the cost of living go up {w}? For me {p}, on average in Bulgaria {o}.",
  },
  shareLineNoBasket: {
    bg: "С колко поскъпна животът {w}? Средно за България: {o}.",
    en: "How much did the cost of living go up {w}? On average in Bulgaria: {o}.",
  },
  shareCta: { bg: "А при теб?", en: "What about you?" },
  shareTitleMine: {
    bg: "С колко ми поскъпна животът {w}",
    en: "How much my cost of living went up {w}",
  },
  shareTitleNoBasket: {
    bg: "С колко поскъпна животът в България {w}",
    en: "How much the cost of living in Bulgaria went up {w}",
  },
  shareMine: { bg: "при мен", en: "for me" },
  // The results card's three verdicts, in the first person.
  shareDearer: {
    bg: "При мен поскъпването е над средното.",
    en: "For me prices rose by more than the average.",
  },
  shareCheaper: {
    bg: "При мен поскъпването е под средното.",
    en: "For me prices rose by less than the average.",
  },
  shareClose: {
    bg: "При мен поскъпването е почти колкото средното.",
    en: "For me prices rose about as much as the average.",
  },
  // The largest group where every one has fallen is the least negative.
  shareTopUp: { bg: "Най-много го вдигна: {c}", en: "What pushed it up most: {c}" },
  shareTopDown: { bg: "Най-много го смъкна: {c}", en: "What pulled it down most: {c}" },
  shareNoteMine: {
    bg: "Споделяш само процента си, без заплатата, наема и спестяванията.",
    en: "You share only your percentage: no pay, rent or savings.",
  },
  shareNoteAverage: {
    bg: "Споделяш средното за България, без твоите числа.",
    en: "You share the average for Bulgaria, without your figures.",
  },

  // --- The reader's own answer from `/`, on one sheet
  homeSheetTitle: { bg: "С колко поскъпна животът", en: "How much the cost of living went up" },
  homeSheetNet: { bg: "На ръка на месец", en: "Take-home a month" },
  homeSheetBasket: { bg: "Разходи", en: "Spending" },
  homeSheetOwn: { bg: "твоите", en: "yours" },
  homeSheetPreset: { bg: "{p} (пример)", en: "{p} (an example)" },
  homeSheetSpan: { bg: "Период", en: "Period" },
  homeSheetRate: { bg: "Поскъпване при теб", en: "The rise for you" },
  homeSheetOf: { bg: "{d} от {s}", en: "{d} of {s}" },
  homeSheetNote: {
    bg: "За всяка група: колко повече плащаш на месец и колко харчиш за нея сега.",
    en: "For each group: how much more you pay a month, and what you spend on it now.",
  },
  homeSheetRateNote: {
    bg: "За всяка група: с колко са се променили цените.",
    en: "For each group: how much prices have changed.",
  },
  homeKept: { bg: "при {s} на ръка, {w}", en: "on {s} take-home, {w}" },
  homeKeptRate: { bg: "при твоите разходи, {w}", en: "on your spending, {w}" },

  // ---- /credit/ -----------------------------------------------------------
  // Labels, not sentences: the page writes its own prose and these are the
  // strings passed as values into snippets. Each names WHAT IS COUNTED — «нов
  // бизнес», never «пазарът» — because a label that interprets is the cheapest
  // place for a view to get onto a page that must not carry one. The page
  // TITLE is not here: it lives in the two `index.html` entries, which is where
  // a crawler and an unfurler read it from.
  creditTagline: { bg: "кредит", en: "loans" },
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
    bg: "от парите по новите жилищни кредити всъщност са по стари кредити, за които е договорена нова лихва",
    en: "of the money in new home loans is really in old loans on which a new rate was agreed",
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
  // Beside a sum, a share or a remainder that no publisher printed, worked out
  // from one publisher's own figures. The sources page says these words mark it.
  crdOursBnb: { bg: "наша сметка по данни на БНБ", en: "our calculation from BNB's figures" },
  crdOursEcb: { bg: "наша сметка по данни на ЕЦБ", en: "our calculation from the ECB's figures" },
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
    en: "an overdraft: your account goes below zero",
  },
  crdPDepositTerm: {
    bg: "срочен депозит: тук банката плаща на теб",
    en: "a term deposit: this is what the bank pays you",
  },
  crdPDepositOvernight: {
    bg: "пари по разплащателна сметка: и тук банката плаща на теб",
    en: "money in a current account: the bank pays this too",
  },
  crdWhoseEcb: { bg: "ЕЦБ", en: "ECB" },
  crdTheEcb: { bg: "ЕЦБ", en: "the ECB" },

  // ---- /credit/ · the rates at a glance -------------------------------------
  // The table under the lede. Its rows reuse the cards' own labels, so the one
  // new label is the consumer ГПР, which no card shows.
  crdGlanceHead: { bg: "Какви са лихвите сега", en: "What the rates are now" },
  crdGlanceCaption: {
    bg: "Лихви по кредити и депозити в България. Взехме данните на {d}",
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
    bg: "ГПР по същите кредити: лихвата заедно с таксите на банката",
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
    bg: "Виж каква част от дохода ти отива за вноската и колко свои пари ти трябват.",
    en: "See how much of your income the payment takes and how much of your own money you need.",
  },
  crdMoreBorrow: {
    bg: "Виж колко свои пари иска банката.",
    en: "See how much of your own money the bank wants.",
  },
  crdNetInstead: {
    bg: "Смятаме, че за вноската отиват {cap}% от него. Ако знаеш каква вноска можеш да плащаш, напиши направо нея.",
    en: "We use a payment of {cap}% of it. If you already know the payment, type that instead.",
  },
  crdRateSrc: {
    bg: "Попълнена е средната лихва по новите жилищни кредити за {p}",
    en: "The box holds the average rate on new home loans for {p}.",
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
    bg: "В офертата на банката има два процента: лихвата и ГПР. Тук напиши лихвата. ГПР е заедно с таксите по кредита и обикновено е по-голям.",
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
  crdEgPay: { bg: "кредит от {loan} €", en: "a loan of €{loan}" },
  // One line on a phone with the example before it, so the figure under it is
  // on the first screen.
  crdEgOwn: { bg: "Напиши своя", en: "Type yours" },
  crdEgBorrow: { bg: "вноска от {pay} на месец", en: "a payment of {pay} a month" },
  crdEgWhence: { bg: "Примерът е за", en: "The example is" },
  crdEgPrice: { bg: "жилище от {price}", en: "a home at {price}" },
  // «Рядко», because БНБ let up to 5% of new loans by amount go past the limit
  // (docs/sources/legislative.md). `/naem-ili-pokupka/` and the city pages say
  // it the same way.
  crdEgOurs: {
    bg: ", средната цена на продадените през {p} (наша сметка по данни на Евростат и НСИ), с {down}% твои пари. С по-малко банките рядко дават кредит.",
    en: ", the average price of those sold in {p} (our arithmetic from Eurostat and NSI data), with {down}% of your own money. Banks rarely lend with less.",
  },
  crdEgYours: { bg: "Напиши своята сума", en: "Type your own figure" },
  crdEgNeeds: {
    bg: "Горе е само пример. Напиши своята сума и тук ще видиш какво значи тя за теб.",
    en: "That is the example. Type your own figure and what it means for you appears here.",
  },
  // Why the bank's own monthly number is the bigger one, with no figure for
  // the extras: nobody publishes one (docs/math.md).
  crdBankMore: {
    bg: "В банката ще ти кажат по-голяма месечна сума: добавят се застраховката на жилището, често и застраховка „Живот“, и таксата за сметката.",
    en: "The bank will quote a bigger monthly sum: home insurance is added, often life insurance too, and the account fee.",
  },
  crdRiseNote: {
    bg: "Същият кредит, ако лихвата остане по-висока до края на срока. Сметка, а не прогноза.",
    en: "The same loan if the rate stays higher to the end of its term. Arithmetic, not a forecast.",
  },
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
  // The loan on one sheet (`view/loan.js#loanSheet`) and in one sentence.
  crdSheetPay: { bg: "Колко се плаща по кредита", en: "What the loan costs a month" },
  crdSheetBorrow: { bg: "Колко може да се вземе", en: "How much can be borrowed" },
  crdSheetNet: { bg: "Доход на ръка на месец", en: "Take-home income a month" },
  crdSheetShare: { bg: "Вноската от дохода", en: "The payment's share of it" },
  crdSheetDown: { bg: "Свои пари", en: "Own money" },
  crdSheetRate: {
    bg: "Лихва: средната по новите жилищни кредити, {bank}, {p}",
    en: "Rate: the average on new home loans, {bank}, {p}",
  },
  crdSheetRateOwn: {
    bg: "Лихвата е въведена на ръка, не е публикувана.",
    en: "The rate was typed in, it is not a published one.",
  },
  crdSheetLimits: {
    bg: "Граници за кредитите: БНБ, в сила от {d}",
    en: "Lending limits: BNB, in force from {d}",
  },
  crdKept: {
    bg: "{loan} за {t}\u00a0г. при {r}%",
    en: "{loan} over {t}\u00a0years at {r}%",
  },
  crdKeptBorrow: {
    bg: "вноска {pay} за {t}\u00a0г. при {r}%",
    en: "{pay} a month over {t}\u00a0years at {r}%",
  },
  crdSent: {
    bg: "Кредит от {loan} за {t}\u00a0г. се връща с {pay} на месец при средната лихва, {r}% за {p} ({bank}).",
    en: "A loan of {loan} over {t}\u00a0years costs {pay} a month at the average rate, {r}% for {p} ({bank}).",
  },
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
    en: "The loan is more than the home costs. On a home at €{price} a bank may lend at most €{most}, and at least €{min} has to be your own money.",
  },

  // ---- /credit/ · what the bank asks for ------------------------------------
  // Three rules and one measurement, each said of the reader's own money.
  // A БНБ rule with a day ahead, beside the figure it replaces.
  crdSoon: { bg: "става {v} от {date}", en: "becomes {v} from {date}" },
  crdSoonDown: { bg: "{pct}% ({on100k})", en: "{pct}% ({on100k})" },
  crdKDown: {
    bg: "поне толкова от цената трябва да са твои пари: {on100k} при жилище за 100 000 €",
    en: "of the price, at least, has to be your own money: {on100k} on a €100,000 home",
  },
  crdKDsti: {
    bg: "най-много толкова от дохода ти на ръка може да отива за вноските по всичките ти кредити",
    en: "of take-home income, at most, may go to the payments on all your loans",
  },
  crdYears: { bg: "{n} г.", en: "{n} years" },
  crdKTerm: { bg: "най-дългият срок", en: "the longest term" },
  // Beside every БНБ series older than the changeover, which БНБ restated.
  crdBeforeEuro: {
    bg: "Сумите отпреди 2026 г. БНБ е превърнала в евро.",
    en: "Sums from before 2026 were converted into euro by BNB.",
  },
  // The same figure off the page, for a reader who has not seen the chart.
  crdSentStock: {
    bg: "Лихва по вече взети жилищни кредити",
    en: "Rate on home loans already taken",
  },
  crdSentStockWhat: {
    bg: "средно по всички, които се изплащат",
    en: "average over all being repaid",
  },
  crdSentStockDraws: {
    bg: "Средната лихва по кредитите, които се изплащат, по месеци",
    en: "The average rate on loans being repaid, by month",
  },
  crdFileStock: {
    bg: "Средна лихва по жилищните кредити, които се изплащат",
    en: "Average rate on home loans being repaid",
  },
  crdFileNew: {
    bg: "Лихви по нови кредити, до края на 2025 г. в левове, след това в евро",
    en: "Rates on new loans, in leva until 2026 and in euro since",
  },
  crdFileRate: { bg: "лихва", en: "rate" },
  crdStockSaid: { bg: "През {from} беше {a}%.", en: "In {from} it was {a}%." },
  crdOwnLine: { bg: "твоята лихва {v}", en: "your rate {v}" },

  // ---- /credit/ · what is owed --------------------------------------------
  // The page had five prices and no quantity. These are the labels for the
  // amounts, and every one of them names WHOSE loans over WHAT period, because
  // the euro amounts are БНБ's while the rates beside them are the ЕЦБ's and a
  // shared caption would credit one publisher with the other's number.
  // БНБ's interest-rate statistics leave defaulted loans out (docs/math.md).
  crdKOwed: {
    bg: "дължат домакинствата в България, без кредитите, които не се връщат",
    en: "is what households in Bulgaria owe, leaving out loans that are not being repaid",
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
  crdColBlock: { bg: "Вид кредит", en: "Kind of loan" },
  crdColOwed: { bg: "Дължи се (млрд. €)", en: "Owed (€ billion)" },
  crdColOwedShare: { bg: "Дял от дълга", en: "Share of the debt" },
  crdTblOwed: {
    bg: "какво дължат домакинствата по вид кредит",
    en: "what households owe by kind of loan",
  },
  // The chart. The label a screen reader gets INSTEAD of the lines, so it says
  // the shape rather than repeating the heading: where it started, where it is,
  // and which of the two lines ended up on top.
  crdChartStock: {
    bg: "Дългът на домакинствата от {from} до {to}: жилищни кредити {hFrom} → {hTo} млрд. евро, потребителски {cFrom} → {cTo} млрд. евро.",
    en: "Household debt from {from} to {to}: home loans {hFrom} → {hTo} billion euro, consumer loans {cFrom} → {cTo} billion euro.",
  },
  crdKeyHousing: { bg: "жилищни", en: "home loans" },
  crdKeyConsumer: { bg: "потребителски", en: "consumer" },
  crdKeyTotal: { bg: "общо", en: "all of it" },
  // Over the two charts whose axis is in billions and says only «10, 20».
  crdTitleOwed: {
    bg: "Кредитите на домакинствата, в млрд. €",
    en: "Household loans, in billions of euros",
  },
  crdTitleHeld: {
    bg: "Парите на домакинствата в банките и кредитите им, в млрд. €",
    en: "Households' money in the bank and their loans, in billions of euros",
  },
  // What is owed at the rate beside it, a second publisher's figure. For a card
  // it is only what interest runs on; the overdraft is less the cards БНБ
  // report inside it, because the ЕЦБ's rate does not cover them.
  crdOwedCard: {
    bg: "По кредитни карти хората дължат {x} млн. €, за които плащат лихва. Похарченото, което е върнато навреме, не е включено: за него лихва няма.",
    en: "People owe €{x} million on cards that charge them interest. Money spent on a card and paid back in time is not counted, because it costs nothing.",
  },
  crdOwedOverdraft: {
    bg: "По овърдрафти се дължат {x} млн. €, без картите. Включени са и кредитите, от които се тегли и се връща многократно до определен лимит.",
    en: "People owe €{x} million on overdrafts, not counting cards. That includes loans you can draw on and repay again and again up to a set limit.",
  },
  crdYearOn1000: {
    bg: "{x} лихва на година за всеки 1000 €",
    en: "{x} of interest a year on every €1,000",
  },
  // Billions, in each language's own abbreviation: «млрд.» written in the
  // template would put a Bulgarian word beside English numerals.
  crdBn: { bg: "{x} млрд. €", en: "€{x} billion" },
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
    bg: "Пари в банката срещу дълг на домакинствата от {from} до {to}: парите в банката са от {dFrom} до {dTo} млрд. евро, а дългът от {lFrom} до {lTo} млрд. евро. На всеки 1 евро дълг се падат {rFrom} евро в банката в началото и {rTo} евро за {to}",
    en: "Money in the bank against household debt, from {from} to {to}. The money in the bank runs from {dFrom} to {dTo} billion euro and the debt from {lFrom} to {lTo} billion euro. For every euro owed there was €{rFrom} in the bank at the start and €{rTo} in {to}.",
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
  crdKArrearsFirms: { bg: "от дълга на фирмите не се връща редовно", en: "the same for companies" },
  crdKArrearsAll: {
    bg: "от всички кредити заедно, включително дадените на държавата и на други банки",
    en: "across all loans together, those to the state and to other banks included",
  },
  crdChartArrears: {
    bg: "Кредити, които не се връщат редовно, от {from} до {to}: при домакинствата от {hFrom}% до {hTo}%, при фирмите от {cFrom}% до {cTo}%.",
    en: "Loans that are not being repaid on time, from {from} to {to}: households from {hFrom}% to {hTo}%, companies from {cFrom}% to {cTo}%.",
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
  crdChartPrices: {
    bg: "Три лихви от {from} до {to}: по кредитна карта от {cardFrom}% до {cardTo}, по потребителски кредит от {consFrom}% до {consTo} с връх {consPeak}% през {consPeakAt}, по нов жилищен кредит от {mortFrom}% до {mortTo}.",
    en: "Three rates from {from} to {to}: on a credit card from {cardFrom}% to {cardTo}, on a consumer loan from {consFrom}% to {consTo} peaking at {consPeak}% in {consPeakAt}, on a new home loan from {mortFrom}% to {mortTo}.",
  },
  crdChartPricesNoPeak: {
    bg: "Три лихви от {from} до {to}: по кредитна карта от {cardFrom}% до {cardTo}, по потребителски кредит от {consFrom}% до {consTo}, с най-висока стойност {consPeak}% през {consPeakAt}, по нов жилищен кредит от {mortFrom}% до {mortTo}.",
    en: "Three rates from {from} to {to}: on a credit card from {cardFrom}% to {cardTo}, on a consumer loan from {consFrom}% to {consTo}, its highest reading {consPeak}% in {consPeakAt}, on a new home loan from {mortFrom}% to {mortTo}.",
  },
  crdKeyCard: { bg: "карта", en: "card" },
  crdKeyConsumerLoan: { bg: "потребителски", en: "consumer loan" },
  crdKeyMortgage: { bg: "нов жилищен", en: "new home loan" },
  // Every slot here is a figure, including the direction: which of the two
  // rates is the higher one is a fact about this month's payload, so the
  // label says «{from}% срещу {to}%» and leaves the reading to the numbers.
  // What a firm pays against a home buyer, at its most and its least. Written
  // over the signed gap, so they hold in a year when firms pay less.
  crdGapEnds: {
    bg: "От {from} насам най-много спрямо тях са плащали през {mostAt}: {most}, а най-малко през {leastAt}: {least}.",
    en: "Since {from} firms have paid the most compared with home buyers in {mostAt}: {most}, and the least in {leastAt}: {least}.",
  },
  crdGapMost: {
    bg: "Това е най-много от {from} насам, а най-малко са плащали през {leastAt}: {least}.",
    en: "That is the most since {from}. The least was in {leastAt}: {least}.",
  },
  crdGapLeast: {
    bg: "Това е най-малко от {from} насам, а най-много са плащали през {mostAt}: {most}.",
    en: "That is the least since {from}. The most was in {mostAt}: {most}.",
  },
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
  /** Beside the two rates in the line over their chart. */
  crdGapRead: {
    bg: "разлика {v} процентни пункта",
    en: "{v} percentage points apart",
  },

  // THE SALARY PAGE, `/salary/` (`src/Salary.svelte`)
  // The entries carry `__PAGE_YEAR__` where this carries {year}: the build
  // and the component fill it from the same payload field.
  salTitle: {
    bg: "Калкулатор за заплата {year}: бруто и нето в евро | Вярно",
    en: "Bulgaria net salary calculator {year}: gross to net and back | Vyarno",
  },
  salLede: {
    bg: "Бруто е заплатата преди удръжките, заедно с класа и бонусите.",
    en: "Gross is your pay before deductions, seniority supplement and bonuses included.",
  },
  // The switch beside it says which: gross or take-home.
  salField: { bg: "Заплата на месец", en: "Monthly pay" },
  // «на ръка» rather than «нето»: it is what people call it, and the page's
  // heading says «нетна» for whoever searched for that.
  salBasisNet: { bg: "на ръка", en: "take-home" },
  // Two published figures that fill the box on a tap
  // (`view/salary.js#salaryPresets`). Both are gross, and a tap turns the box
  // to gross, where the sentence under it says so.
  salPresetsK: { bg: "Избери готова сума", en: "Pick a published amount" },
  salPresetMinWage: { bg: "Минимална", en: "Minimum wage" },
  salPresetAverage: { bg: "Средна", en: "Average wage" },
  salPresetNet: { bg: "{net} на ръка", en: "{net} take-home" },
  salPresetNsi: { bg: "НСИ, {period}", en: "NSI, {period}" },
  // Whose pay the answer is worked out for while the box is empty.
  salExample: {
    bg: "Пример: средната заплата.",
    en: "Example: the average wage.",
  },
  salEgYours: { bg: "Напиши своята", en: "Type yours" },
  ctrEgYours: { bg: "Напиши своята сума", en: "Type your own amount" },
  salTelk: {
    bg: "Имам ТЕЛК с 50% или повече",
    en: "I have a medical board (TELK) decision for a disability of 50% or more",
  },
  salTelkTax: {
    bg: "С ТЕЛК данъкът ти е с {less} по-малко {per}.",
    en: "The TELK decision takes {less} off your tax {per}.",
  },
  salTelkTell: {
    bg: "Ако работодателят още не го смята така, занеси му копие от решението.",
    en: "If your employer does not work it out this way yet, give them a copy of the decision.",
  },
  // Under the answer itself: a net is that much more, and the gross behind a
  // net is that much less taxed.
  salTelkMore: {
    bg: "с {sum} повече, отколкото без ТЕЛК",
    en: "{sum} more than without the TELK decision",
  },
  salTelkLess: {
    bg: "с {sum} по-малко данък, отколкото без ТЕЛК",
    en: "{sum} less tax than without the TELK decision",
  },
  salPeriodK: { bg: "Покажи сумите", en: "Show the amounts" },
  salPerMonth: { bg: "на месец", en: "a month" },
  salPerYear: { bg: "на година", en: "a year" },
  // After «на месец», where the relief is in the figure.
  salWithTelk: { bg: "с ТЕЛК", en: "with a TELK decision" },
  // The answer, read into the figure under it: the net of a gross, or the
  // gross behind a net. No «ти» in it, because it also reads out the example.
  salSaysNet: {
    bg: "От {gross} бруто {per} остават на ръка",
    en: "Out of {gross} gross {per}, take-home pay is",
  },
  salSaysGross: {
    bg: "За {net} на ръка {per} брутото е",
    en: "For {net} take-home {per}, the gross is",
  },
  // Beside the answer while a floor could still be over the pay: no floor is over
  // the ceiling. The sums by occupation change every year, so none is named.
  salFloor: {
    bg: "В някои професии на ръка остава малко по-малко.",
    en: "In some occupations you take home a little less.",
  },
  // The bar's caption. «Около», because the firm's own work-accident rate
  // moves it by less than a euro (`view/salary.js#salarySplit`).
  salOf100: {
    bg: "От всеки {n}, които плаща работодателят, на ръка остават около {net}.",
    en: "Of every {n} the employer pays, about {net} is taken home.",
  },
  salPartNet: { bg: "на ръка", en: "taken home" },
  salPartEmployee: {
    bg: "осигуровки от заплатата: пенсия, болнични, лекар, безработица",
    en: "contributions out of the pay: pension, sick pay, healthcare, unemployment",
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
  salPartTotal: { bg: "плаща общо работодателят", en: "paid by the employer in all" },
  salCostAlt: {
    bg: "Работодателят плаща общо {cost} {per}: {net} ({netPct}) остават на ръка, {emp} ({empPct}) са осигуровки от заплатата, {tax} ({taxPct}) са данък и {er} ({erPct}) са осигуровки отгоре.",
    en: "The employer pays {cost} {per} in all: {net} ({netPct}) is taken home, {emp} ({empPct}) is contributions out of the pay, {tax} ({taxPct}) is tax and {er} ({erPct}) is contributions on top.",
  },
  // «първите {cap}» is the ceiling in words. The tax is on the money after the
  // contributions: «остатъка» here would read as the pay above the ceiling.
  salPayslipIntro: {
    bg: "Осигуровките се взимат само от първите {cap} на месец. Толкова е осигурителният праг (максималният осигурителен доход) за {year} г.",
    en: "Contributions are taken only on the first {cap} a month, the maximum insurable income for {year}.",
  },
  salEmployerIntro: {
    bg: "Плащат се над брутото и не се вадят от нетната ти заплата.",
    en: "They are paid on top of the gross and not taken out of your net salary.",
  },
  // The caveat before the tables rather than in the fold under them: a reader
  // told they are «22% под» an average hears «under most people», which an
  // average does not say. No share in it: this page loads no distribution to
  // back one (`averageCaveat` is the sentence that does, on `/`).
  salAveragesK: {
    bg: "Колко взимат другите в твоя край и в твоя бранш",
    en: "What others earn where you live and in your line of work",
  },
  salAveragesIntro: {
    bg: "Това са средни заплати. Най-високите заплати вдигат средната, затова повечето хора взимат по-малко.",
    en: "These are average wages. The highest salaries pull the average up, so most people earn less.",
  },
  salToPlaceK: {
    bg: "Колко хора взимат повече от теб?",
    en: "How many people earn more than you?",
  },
  salToEuropeK: { bg: "Къде сме спрямо Европа?", en: "Where do we stand in Europe?" },
  // «Минимална работна заплата» and «МРЗ» are the law's name and what people
  // type into a search; the button over the answer keeps the short one.
  salMinWageK: {
    bg: "Колко е минималната заплата през {year} г.",
    en: "The minimum wage in {year}",
  },
  salHistoryK: { bg: "Средната заплата през годините", en: "The average wage over the years" },
  salHistoryWhat: {
    bg: "средна брутна заплата на месец",
    en: "average gross pay a month",
  },
  salHistoryYearAgo: { bg: "Година по-рано {v}.", en: "{v} a year earlier." },
  salHistoryRaw: { bg: "Инфлацията не е извадена.", en: "Not adjusted for inflation." },
  salOwnLine: { bg: "твоето бруто {v}", en: "your gross {v}" },
  salHistoryTitle: {
    bg: "Средна брутна заплата на месец, по тримесечия",
    en: "Average gross pay a month, by quarter",
  },
  salMinWageWhat: {
    bg: "минимална работна заплата (МРЗ), бруто на месец за пълен работен ден",
    en: "minimum wage, gross a month for full-time work",
  },
  salMinWageNet: {
    bg: "На ръка {net}, а в някои професии малко по-малко.",
    en: "Take-home {net}, and a little less in some occupations.",
  },
  salMinWageNoTelk: {
    bg: "Облекчението за ТЕЛК не е сметнато тук.",
    en: "Without the relief for a TELK decision.",
  },
  salTagline: { bg: "заплатата", en: "pay" },
  // Under the reader's pay on `/`, and the way back from the page to it.
  salFromCalcK: { bg: "Какво се удържа от заплатата ти", en: "What is taken out of your pay" },
  minWageFromCalcK: { bg: "Колко е минималната заплата?", en: "How much is the minimum wage?" },
  rentBuyFromCalcK: {
    bg: "Да купя с кредит или да остана под наем?",
    en: "Buy with a loan or keep renting?",
  },
  // `/how/#pay` explains the wedge and `/salary/` computes it; one line each
  // way, each saying what the other page answers, so the two stop competing.
  salToHowK: {
    bg: "Защо ти удържат толкова и защо от високите заплати взимат по-малка част",
    en: "Why the deductions are what they are, and why a smaller share is taken from high salaries",
  },
  howToSalaryK: { bg: "Сметни своята заплата", en: "Work out your own pay" },
  // One line at 360px, so it stays over the tab bar where the title takes two.
  // {y} is the year `/inflacia/` opens on, `view/oldmoney.js#openingYear`.
  howToOldMoney: {
    bg: "Колко са днес 100 € от {y} г.?",
    en: "What is €100 from {y} worth today?",
  },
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
  salPayslipK: { bg: "Колко ти удържат и за какво", en: "What is taken out, and what for" },
  salEmployerK: { bg: "Колко плаща работодателят отгоре", en: "What the employer pays on top" },
  // What a screen reader hears of the box a table scrolls in, inside the section
  // that already has the name.
  salTableOf: { bg: "{what}, таблица", en: "{what}, table" },
  salColItem: { bg: "За какво", en: "What for" },
  salColRate: { bg: "Процент", en: "Percent" },
  salColAmount: { bg: "На месец", en: "Per month" },
  // Each line says what it buys the person; the statute's own name for it, the
  // `payslip*` keys the calculator prints, stands small under it, because that
  // is what a reader finds on the paper in their hand.
  salLinePension: { bg: "Пенсия от държавата", en: "State pension" },
  salLinePension2: { bg: "Втора пенсия, на твое име", en: "Second pension, in your name" },
  salLineSickness: { bg: "Болнични и майчинство", en: "Sick pay and maternity pay" },
  salLineUnemp: { bg: "Пари, ако останеш без работа", en: "Money if you lose your job" },
  salLineHealth: { bg: "Лекар и болница по Здравната каса", en: "Healthcare" },
  // One pay on one sheet, and the average one in a sentence (`view/salary.js`).
  salSheetTitleNet: { bg: "Колко остава на ръка от заплатата", en: "What is left of the pay" },
  salSheetTitleGross: { bg: "Какво е брутото на заплатата", en: "What the gross pay is" },
  salSheetNet: {
    bg: "на ръка {per} от {gross} бруто",
    en: "take-home {per}, out of {gross} gross",
  },
  salSheetGross: { bg: "бруто {per} за {net} на ръка", en: "gross {per}, for {net} take-home" },
  salSheetTelk: { bg: "Облекчение с ТЕЛК", en: "Relief for a TELK decision" },
  salSheetAverage: {
    bg: "Средна брутна заплата: НСИ, {p}",
    en: "Average gross wage: NSI, {p}",
  },
  salSent: {
    bg: "Средната заплата е {gross} бруто (НСИ, {p}). На ръка остават {net}.",
    en: "The average wage is {gross} gross (NSI, {p}). Take-home pay is {net}.",
  },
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
  salOfHealth: { bg: "лекар и болница", en: "healthcare" },
  salOfCeiling: { bg: "границата от {cap}", en: "the {cap} limit" },
  salOfTax: { bg: "данък", en: "tax" },
  salOfRelief: { bg: "облекчение", en: "relief" },
  salOfAccident: { bg: "злополуки на работа", en: "accidents at work" },
  salActKso6: { bg: "КСО, чл. 6", en: "Social Insurance Code, art. 6" },
  salActKso157: { bg: "КСО, чл. 157", en: "Social Insurance Code, art. 157" },
  salActZzo40: { bg: "ЗЗО, чл. 40", en: "Health Insurance Act, art. 40" },
  salActNzok2: {
    bg: "ЗБНЗОК {year}, чл. 2",
    en: "National Health Insurance Fund Budget Act {year}, art. 2",
  },
  salEmployerSocial: {
    bg: "Пенсия, болнични, лекар, безработица",
    en: "Pension, sick pay, healthcare, unemployment",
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
  salLabourCost: { bg: "Общо плаща работодателят", en: "Paid by the employer in all" },
  salNetShare: { bg: "От тези пари на ръка остават", en: "Of that, taken home" },
  salRegionK: { bg: "По области", en: "By region" },
  salRegionAll: { bg: "Всички {n} области в таблица", en: "All {n} regions in a table" },
  // НСИ sort people by what the employer does, not by their own job: a driver
  // for a hospital is under health.
  salSectorK: { bg: "По дейност на фирмата", en: "By what the employer does" },
  salColRegion: { bg: "Област", en: "Region" },
  salColSector: { bg: "Дейност", en: "Activity" },
  // НСИ publish the gross. The net is our conversion and the header says so,
  // because a column of nets under НСИ's name is a figure they never printed.
  salColGross: { bg: "Бруто, НСИ", en: "Gross, NSI" },
  salColNet: { bg: "На ръка, по наши сметки", en: "Take-home, our calculation" },
  salColYou: { bg: "Твоята заплата", en: "Your pay" },
  salGapAbove: { bg: "с {n}% по-висока", en: "{n}% above" },
  salGapBelow: { bg: "с {n}% по-ниска", en: "{n}% below" },
  salGapEqual: { bg: "почти същата", en: "about the same" },
  // НСИ's «Общо», which on its own reads as a sum of the rows under it.
  salRowCountry: { bg: "Средно за страната", en: "The whole country" },
  // A phone opens each table on its first rows, and this is the rest of them.
  salShowAll: { bg: "Покажи всички {n}", en: "Show all {n}" },
  // ---- /obezshteteniya/ ---------------------------------------------------
  // What JavaScript picks on the benefits page: the labels of its controls and
  // the sentences with a figure in them. Every rate, limit and term is a slot
  // filled from `payroll_benefits.json`, so a new act rewords nothing here.
  benTitle: {
    bg: "Обезщетение за безработица, болнични и майчинство {year} | Вярно",
    en: "Sick pay, maternity and unemployment in Bulgaria {year} | Vyarno",
  },
  benTagline: { bg: "болнични, майчинство", en: "sick pay, maternity" },
  benCaseK: { bg: "Какво се е случило", en: "What happened" },
  benCaseSick: { bg: "Болничен", en: "Sick leave" },
  benCaseMaternity: { bg: "Майчинство", en: "Maternity" },
  benCaseUnemployment: { bg: "Без работа", en: "Out of work" },
  benPayK: { bg: "Заплата на месец", en: "Monthly pay" },
  benPayNet: { bg: "на ръка", en: "take-home" },
  benPayGross: { bg: "бруто", en: "gross" },
  benExample: { bg: "Пример: {pay} на ръка.", en: "Example: {pay} take-home." },
  benExampleGo: { bg: "Напиши своята", en: "Type yours" },
  benDaysK: {
    bg: "Колко работни дни е болничният?",
    en: "How many working days is the sick note?",
  },
  benDaysHint: {
    bg: "10 календарни дни обикновено са 6–8 работни.",
    en: "10 calendar days are usually 6 to 8 working days.",
  },
  benDaysLess: { bg: "Един ден по-малко", en: "One day fewer" },
  benDaysMore: { bg: "Един ден повече", en: "One day more" },
  benDaysNote: {
    bg: "Напиши цяло число от 1 до {n}. Дотогава смятаме с {d} дни. По-дълъг болничен се плаща по същия начин.",
    en: "Type a whole number from 1 to {n}. Until then the sum is for {d} days. A longer sick note is paid the same way.",
  },
  benYearsPick: { bg: "избери", en: "pick" },
  benYearsTo: { bg: "до {to} години", en: "up to {to} years" },
  benYearsBetween: { bg: "над {from} до {to} години", en: "over {from} and up to {to} years" },
  benYearsOver: { bg: "над {from} години", en: "over {from} years" },
  benAbout: { bg: "около", en: "about" },
  // Beside each sum: who pays it and for which days. Every one is on hand
  // (`docs/sources/benefits.md` §"What reaches the reader's account"). НОИ is
  // the state the first time each case names it.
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
  benSickEmployerOne: {
    bg: "от работодателя за първия ден",
    en: "from the employer for the first day",
  },
  benSickEmployer: {
    bg: "от работодателя за първите {n} дни",
    en: "from the employer for the first {n} days",
  },
  benSickNoiOne: {
    bg: "от държавата (НОИ) за следващия ден",
    en: "from the state social insurance office (NOI) for the next day",
  },
  benSickNoi: {
    bg: "от държавата (НОИ) за следващите {n} дни",
    en: "from the state social insurance office (NOI) for the next {n} days",
  },
  benSickNoiNoneOne: {
    bg: "След първия работен ден плаща държавата (НОИ).",
    en: "After the first working day the state social insurance office (NOI) pays.",
  },
  benSickNoiNone: {
    bg: "След първите {n} работни дни плаща държавата (НОИ).",
    en: "After the first {n} working days the state social insurance office (NOI) pays.",
  },
  benSickStrip: {
    bg: "Работни дни: {e} плаща работодателят, {n} плаща НОИ.",
    en: "Working days: the employer pays {e}, the state (NOI) pays {n}.",
  },
  benSickFirstOne: {
    bg: "За първия ден взимаш по-малко, отколкото ако беше на работа.",
    en: "For the first day you get less than you would at work.",
  },
  benSickFirst: {
    bg: "За първите {n} дни взимаш по-малко, отколкото ако беше на работа.",
    en: "For the first {n} days you get less than you would at work.",
  },
  benSickMonth: {
    bg: "После НОИ плаща по {day} на работен ден, около {month} за цял месец.",
    en: "After that NOI pays {day} a working day, about {month} for a whole month.",
  },
  benSame: { bg: "Толкова взимаш на ръка и сега.", en: "That is the same as you take home now." },
  benLess: {
    bg: "Това е с {gap} по-малко от сегашните {net} на ръка.",
    en: "That is {gap} less than the {net} you take home now.",
  },
  benMore: {
    bg: "Това е с {gap} повече от сегашните {net} на ръка.",
    en: "That is {gap} more than the {net} you take home now.",
  },
  benMatFirst: {
    bg: "на ръка на месец от държавата (НОИ) през първите {days} дни",
    en: "a month from the state social insurance office (NOI) for the first {days} days, nothing deducted",
  },
  benMatSecond: {
    bg: "на месец след това, докато детето стане на 2 години",
    en: "a month after that, until the child is 2",
  },
  benMatStrip: {
    bg: "{before} дни преди раждането и {after} дни след него се плащат според заплатата, после до втория рожден ден сумата е една за всички.",
    en: "{before} days before the birth and {after} days after it are paid according to your wage, then until the second birthday the amount is the same for everybody.",
  },
  benMatBefore: { bg: "{n} дни преди", en: "{n} days before" },
  benMatAfter: { bg: "{n} дни след раждането", en: "{n} days after the birth" },
  benMatTwo: { bg: "до 2 години", en: "to age 2" },
  benMatFloor: {
    bg: "Не може да е по-малко от минималната заплата, {min}.",
    en: "It cannot be less than the minimum wage, {min}.",
  },
  benMatEverybody: {
    bg: "След първите {days} дни всички взимат еднакво. За {year} г. са {sum}, а всяка година законът ги определя наново. Ако детето тръгне на ясла, докато си в отпуск, тези пари спират.",
    en: "After the first {days} days the amount is the same for everybody. {sum} is for {year}, and the law sets it again every year. If the child starts nursery while you are on leave, this money stops.",
  },
  benMatReturn: {
    bg: "Ако се върнеш на работа по-рано, взимаш заплатата си и още {pct}% от парите, които щеше да получаваш вкъщи за същия месец.",
    en: "If you go back to work early, you get your pay and {pct}% of the money you would have got at home for that month.",
  },
  benMatFather: {
    bg: "При раждането бащата има до {n} дни отпуск. НОИ му ги плаща според неговата заплата.",
    en: "The father has up to {n} days of leave at the birth. NOI pays for them, based on his wage.",
  },
  benOutMonth: {
    bg: "на месец от държавата (НОИ), на ръка",
    en: "a month from the state social insurance office (NOI), nothing deducted",
  },
  benOutMonths: { bg: "{n} месеца", en: "{n} months" },
  benOutRange: { bg: "от {min} до {max} месеца", en: "{min} to {max} months" },
  benOutLong: { bg: "ще ги взимаш", en: "is how long it is paid" },
  benOutLongRange: {
    bg: "ще ги взимаш, според това колко години с осигуровки имаш",
    en: "is how long you get it, depending on your years of insurance",
  },
  benOutStrip: {
    bg: "Плаща се {months} от възможните {most}.",
    en: "Paid for {months} out of a possible {most}.",
  },
  benOutIfLeft: {
    bg: "Толкова взимаш, ако те съкратят или договорът ти изтече. Ако напуснеш с предизвестие или по взаимно съгласие, взимаш {sum} на месец за {n} месеца.",
    en: "This is for a layoff or a contract that ran out. If you give notice or agree to end it, it is {sum} a month for {n} months.",
  },
  benOutMax: {
    bg: "Това е най-високото обезщетение за {year} г.: {day} на работен ден.",
    en: "This is the highest benefit for {year}: {day} a working day.",
  },
  benOutMin: {
    bg: "Това е най-ниското обезщетение за {year} г.: {day} на работен ден.",
    en: "This is the lowest benefit for {year}: {day} a working day.",
  },
  benOutReduced: {
    bg: "В този случай взимаш най-ниското обезщетение за {year} г., {day} на работен ден, каквато и да е била заплатата ти.",
    en: "In this case the lowest benefit for {year} is paid, {day} a working day, whatever the pay was.",
  },
  benRepeat: {
    bg: "През последните {n} години вече взимах обезщетение за безработица",
    en: "I already got unemployment benefit in the last {n} years",
  },
  benNeed: {
    bg: "Трябва да имаш поне {n} месеца работа с осигуровки (осигурителен стаж).",
    en: "You need at least {n} months of social insurance contributions.",
  },
  benNeedYoung: { bg: "Ако нямаш 18 години, това не важи.", en: "Under 18, this does not apply." },
  benNeedOut: {
    bg: "Трябва да имаш поне {n} месеца работа с осигуровки през последните {within} месеца. Запиши се в бюрото по труда до {days} работни дни след края на договора и в срок до {months} месеца подай заявление до НОИ. Ако закъснееш, пак ти плащат, но за по-малко време.",
    en: "You need at least {n} months of social insurance contributions in the last {within} months. Register at the Labour Office (Byuro po truda) within {days} working days of the end of the contract and apply to NOI within {months} months. If you are late it is still paid, for a shorter time.",
  },
  benOutEmployer: {
    bg: "Отделно работодателят може да ти дължи пари за съкращението и за неизползвания отпуск. Те не са в тази сметка.",
    en: "Your employer may also owe you money for the redundancy and for unused leave. That is not in this sum.",
  },
  benToHowK: { bg: "Колко хора са без работа", en: "How many people are out of work" },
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
    bg: "{start}, за човек на пълен работен ден без смени, с една и съща заплата през последните {n} месеца.",
    en: "{start}, for somebody working full time and not on shifts, on the same pay for the last {n} months.",
  },
  benAssumeRisen: {
    bg: "Ако заплатата ти е растяла, парите може да са по-малко.",
    en: "If your pay has gone up, you may get less.",
  },
  // One case on one sheet, and what the page sends of it (`sheets/benefits.js`).
  benSheetSick: { bg: "Колко се взима в болничен", en: "What sick leave pays" },
  benSheetMaternity: { bg: "Колко се взима в майчинство", en: "What maternity leave pays" },
  benSheetOut: {
    bg: "Колко е обезщетението за безработица",
    en: "How much unemployment benefit is",
  },
  benSheetDay: { bg: "НОИ плаща на работен ден", en: "NOI pays for a working day" },
  benSheetEnd: { bg: "Как свърши договорът", en: "How the contract ended" },
  benSheetMine: {
    bg: "по желание, съгласие или вина",
    en: "by choice, agreement or fault",
  },
  benSheetNot: {
    bg: "съкращение, изтекъл срок или друго",
    en: "laid off, ran out or other",
  },
  benSheetRepeat: {
    bg: "Такова обезщетение и през последните {n} години",
    en: "Also paid in the last {n} years",
  },
  benSheetYes: { bg: "да", en: "yes" },
  benSheetYears: { bg: "Осигуровки от 2002 г. насам", en: "Insured since 2002" },
  benSheetLong: { bg: "Плаща се", en: "Paid for" },
  benKept: { bg: "заплата {pay} {side}", en: "pay of {pay} {side}" },
  benSentSick: {
    bg: "При {pay} на ръка за {n} работни дни в болничен се взимат {total}: {boss} от работодателя и {noi} от държавата (НОИ).",
    en: "On {pay} take-home pay, {n} working days off sick pay {total}: {boss} from the employer and {noi} from the state (NOI).",
  },
  benSentMaternity: {
    bg: "При {pay} на ръка НОИ плаща около {sum} на месец през първите {days} дни майчинство, после {then} на месец, докато детето стане на 2 години.",
    en: "On {pay} take-home pay, the state (NOI) pays about {sum} a month for the first {days} days of maternity leave, then {then} a month until the child is 2.",
  },
  benSentOut: {
    bg: "При {pay} на ръка обезщетението за безработица е около {sum} на месец и се плаща {months}, според стажа.",
    en: "On {pay} take-home pay, unemployment benefit is about {sum} a month, paid for {months} depending on the years insured.",
  },
  benLow: {
    bg: "Смятаме само за пълен работен ден, а за него заплатата е поне {gross} бруто, {net} на ръка.",
    en: "This is for full-time pay only. That is at least {gross} gross, {net} take-home.",
  },
  benLag: {
    bg: "Сумите по закон са още тези за {year} г. Новите, за {now} г., ги няма тук.",
    en: "The amounts set by law are the {year} ones. The {now} ones have not been entered here yet.",
  },
  // ---- /naem-ili-pokupka/ --------------------------------------------------
  // The words for up and down stand alone and the figure is set beside them,
  // so which of the two is said is decided by the sign and never typed into a
  // sentence. The page states two sums and never which path to take (P6).
  rbTagline: { bg: "наем или кредит", en: "rent or buy" },
  rbRentK: { bg: "Наем на месец", en: "Monthly rent" },
  rbPriceK: { bg: "Цена на жилището", en: "Price of the home" },
  rbOwnK: { bg: "Свои пари", en: "Own money" },
  rbOwnHint: { bg: "за цената", en: "towards the price" },
  rbOwnLeast: { bg: "Сложи {pct}%: {m}", en: "Use {pct}%: {m}" },
  rbOwnShort: {
    bg: "По правилата на БНБ банката дава най-много {ltv}% от своята оценка на жилището, значи трябва да имаш поне {m} свои.",
    en: "The central bank (BNB) caps the loan at {ltv}% of the bank's own valuation of the home, so at least {m} has to be your own money.",
  },
  rbOwnSoon: {
    bg: "От {date} банка може да даде най-много {ltv}% от своята оценка на жилището, а ти трябва да имаш поне {m} свои.",
    en: "From {date} a bank may lend at most {ltv}% of its own valuation of the home, so at least {m} has to be your own money.",
  },
  rbYearsK: { bg: "За колко години", en: "Years ahead" },
  rbRateK: { bg: "Годишна лихва", en: "Annual rate" },
  rbRateSrc: {
    bg: "Средната лихва за {p} по новите жилищни кредити. Ако имаш оферта от банка, напиши лихвата от нея, а не ГПР.",
    en: "The average rate in {p} on new home loans. If you have an offer, type its interest rate, not the APRC.",
  },
  rbTermK: { bg: "Срок на кредита", en: "Loan term" },
  rbLoanK: { bg: "Кредитът", en: "The loan" },
  rbMoreK: { bg: "Ако искаш по-точно", en: "To be more exact" },
  rbUpkeepK: {
    bg: "Колко харчи собственикът за една година",
    en: "What the owner spends in a year",
  },
  rbUpkeepHint: {
    bg: "за ремонти, данък и застраховка",
    en: "on repairs, tax and insurance",
  },
  rbSaveK: {
    bg: "Лихва по парите, които слагаш настрана",
    en: "Interest on the money you set aside",
  },
  rbSaveHint: { bg: "за една година", en: "a year" },
  rbSaveOffer: {
    bg: "Сложи {pct}%, средната лихва по срочните депозити за {p}",
    en: "Use {pct}%, the average on term deposits, {p}",
  },
  rbSaveSrcK: { bg: "източникът на лихвата по депозитите", en: "the source of the deposit rate" },
  rbBrokerK: { bg: "Комисиона на брокера", en: "Broker's commission" },
  rbBrokerHint: { bg: "процент от цената", en: "per cent of the price" },

  // The example, until the three boxes that decide the answer are filled.
  // Named above its answer with the rent, which decides the answer and which
  // nobody publishes: ours equals the loan's payment. The rest is under it, so
  // that on a phone the answer is still on the first screen.
  rbEgK: { bg: "Пример:", en: "Example:" },
  rbEg: {
    bg: "жилище за {price} и наем колкото вноската, {rent}.",
    en: "a home for {price} and a rent equal to the loan payment, {rent}.",
  },
  rbEgWhence: {
    bg: "Цената в примера е средната за {p}, а твоите пари в нея са {own}: с по-малко банките рядко дават кредит.",
    en: "In the example the price is the average for {p}, and your own money is {own}: banks rarely lend with less.",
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

  // The answer, in pieces: when the two are even, which is what a phone's first
  // screen has room for, then what the reader assumed.
  rbIfBoth: {
    bg: "ако цените на жилищата и наемите останат същите.",
    en: "if home prices and rents stay the same.",
  },
  rbIfPrices: { bg: "ако цените на жилищата", en: "if home prices" },
  rbAndRents: { bg: "а наемите", en: "and rents" },
  rbStay: { bg: "останат същите", en: "stay the same" },
  rbStaying: { bg: "остават същите", en: "stay the same" },
  rbUp: { bg: "растат", en: "rise" },
  rbDown: { bg: "падат", en: "fall" },
  rbAYear: { bg: "на година", en: "a year" },
  rbEven: {
    bg: "Наемът и покупката се изравняват след {n} години,",
    en: "Renting and buying come out even after {n} years",
  },
  rbEvenFirst: {
    bg: "Наемът и покупката се изравняват още през първата година,",
    en: "Renting and buying come out even within the first year",
  },
  rbEvenNever: {
    bg: "Наемът и покупката не се изравняват и за {max} години,",
    en: "Renting and buying do not come out even within {max} years",
  },
  rbThen: {
    bg: "Дотогава имаш повече с наем, а след това с покупка.",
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
    bg: "Кога се изравняват, ако всяка година цените на жилищата…",
    en: "When they come out even, if every year home prices…",
  },
  rbStepIn: { bg: "след {n} г.", en: "after {n} yrs" },
  rbStepFirst: { bg: "още първата година", en: "in year 1" },
  rbStepNever: { bg: "не и за {max} г.", en: "not in {max} yrs" },

  // The two paths at the end of the years asked for.
  rbAfter: { bg: "След {n} години", en: "After {n} years" },
  // The two paths on one sheet (`sheets/rentbuy.js`). `{after}` is `rbReadAt`.
  rbSheetTitle: {
    bg: "Кога наемът и покупката излизат наравно",
    en: "When renting and buying come out even",
  },
  rbSheetFirst: { bg: "Още през първата година", en: "Within the first year" },
  rbSheetNever: { bg: "Не и за {max} години", en: "Not within {max} years" },
  rbSheetRentHas: { bg: "Имаш с наем {after}", en: "Renting, you have {after}" },
  rbSheetRentPaid: { bg: "Платено общо с наем", en: "Paid in total, renting" },
  rbSheetBuyHas: { bg: "Имаш с покупка {after}", en: "Buying, you have {after}" },
  rbSheetBuyPaid: { bg: "Платено общо с покупка", en: "Paid in total, buying" },
  rbSheetUpkeep: {
    bg: "Ремонти, данък и застраховка за година",
    en: "Repairs, tax and insurance a year",
  },
  rbSheetSelling: { bg: "Разходи, ако после го продадеш", en: "Costs of selling it later" },
  rbSheetUncounted: { bg: "не са сметнати", en: "not counted" },
  rbSheetPrice: {
    bg: "Средна цена на продадено жилище, {p}: наша сметка по данни на Евростат и НСИ",
    en: "Average price of a home sold, {p}: our arithmetic from Eurostat and NSI data",
  },
  rbSheetDeal: {
    bg: "Данъци и такси при покупката: ЗМДТ, тарифите на нотариусите и на Агенцията по вписванията",
    en: "Taxes and fees on the purchase: Local Taxes and Fees Act, the notary and Registry Agency tariffs",
  },
  rbKept: { bg: "жилище за {price}, наем {rent}", en: "a home for {price}, rent {rent}" },
  rbSent: {
    bg: "{even} Сметнато е за жилище за {price} и наем {rent}.",
    en: "{even} That is for a home at {price} and a rent of {rent}.",
  },
  rbAfterOne: { bg: "След 1 година", en: "After 1 year" },
  rbRenting: { bg: "Плащаш наем", en: "You rent" },
  rbBuying: { bg: "Купуваш", en: "You buy" },
  rbHas: { bg: "Имаш", en: "You have" },
  // Beside the year being read, over the picture of both.
  rbHasK: { bg: "толкова имаш", en: "what you have" },
  rbPaid: { bg: "Платено общо", en: "Paid in total" },
  rbHome: { bg: "Жилището струва", en: "The home is worth" },
  rbOwed: { bg: "Още дължиш", en: "Still owed" },
  rbKeeps: { bg: "Пари настрана", en: "Money set aside" },
  rbPayment: {
    bg: "При лихва {rate}% и срок {term} г. вноската е {pay} на месец.",
    en: "At {rate}% over {term} yrs the payment is {pay} a month.",
  },
  rbNoLoan: { bg: "Без кредит.", en: "No loan." },
  rbLoanEdit: { bg: "Промени лихвата или срока", en: "Change the rate or the term" },
  rbDeal: {
    bg: "За сделката ти трябват {cash} свои пари, от тях {costs} за данъци и такси. Ако си под наем, тези пари остават при теб.",
    en: "For the deal you need {cash} of your own money, {costs} of it taxes and fees. If you rent, you keep that money.",
  },
  rbNoUpkeep: {
    bg: "Без ремонтите, данъка и застраховката, които плаща собственикът.",
    en: "Without the repairs, tax and insurance an owner pays.",
  },
  rbNoUpkeepAdd: { bg: "Добави ги", en: "Add them" },
  rbNoSelling: {
    bg: "Без разходите, ако после продадеш.",
    en: "Without the cost of selling later.",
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
    bg: "Как се променяха цените и наемите досега",
    en: "What prices and rents have done so far",
  },

  // What would leave the two level, one figure at a time. Each heading here is
  // also the name of the box its table scrolls in.
  rbFlipHead: {
    bg: "Какво трябва да се промени, за да се изравнят",
    en: "What would have to change to come out even",
  },
  rbFlipSay: {
    bg: "Достатъчно е едно от тези числа да стане колкото вдясно, за да си наравно след {n} години.",
    en: "One of these figures moving to the value on the right is enough to be even after {n} years.",
  },
  rbFlipSayOne: {
    bg: "Достатъчно е едно от тези числа да стане колкото вдясно, за да си наравно след 1 година.",
    en: "One of these figures moving to the value on the right is enough to be even after a year.",
  },
  rbColWhat: { bg: "Какво", en: "What" },
  rbColNow: { bg: "Сега", en: "Now" },
  rbColEven: { bg: "Наравно при", en: "Even at" },
  rbNotCounted: { bg: "без тях", en: "left out" },
  rbNone: { bg: "няма", en: "none" },

  // Where the gap comes from. The rows are `view/rentbuy.js`'s and add up.
  rbWhyHead: { bg: "Откъде идва разликата", en: "Where the difference comes from" },
  rbWhyRent: { bg: "Наемът, който няма да плащаш", en: "The rent you will not pay" },
  rbWhyHome: { bg: "Промяна в цената на жилището", en: "Change in the home's price" },
  rbWhyInterest: { bg: "Лихва по кредита", en: "Interest on the loan" },
  rbWhyCosts: { bg: "Данъци и такси при покупката", en: "Taxes and fees on the purchase" },
  rbWhyEarned: { bg: "Лихва по парите настрана", en: "Interest on the money set aside" },
  rbWhyBuy: { bg: "Толкова повече имаш с покупка", en: "Buying leaves you with more, by" },
  rbWhyRentWins: { bg: "Толкова повече имаш с наем", en: "Renting leaves you with more, by" },
  rbWhyLevel: { bg: "Разлика", en: "Difference" },

  // ---- /sdelka/ -----------------------------------------------------------
  // What JavaScript picks on the deal page: the receipt's line labels and
  // their citations by line key, the sentences with a figure in them, and the
  // notes under a box. Every legal number in them is a slot filled from
  // `deal-law.js`, so the sentence and the sum cannot cite two different laws.
  // «сделка» because the buyer and the seller both call the day at the notary
  // that; «покупка» would leave the seller out of the masthead.
  dealTagline: { bg: "нотариус и данъци", en: "fees and taxes" },
  // The receipt at a round price with the boxes as the page opens them, said
  // in their words, so the order of the sum is known before a price is typed.
  dealExampleLine: {
    bg: "При цена {price} разходите на купувача са {costs}, с местен данък {pct}% като в София, без кредит и без брокер.",
    en: "At a price of {price} the buyer's costs come to {costs}, with Sofia's {pct}% transfer tax, no loan and no broker.",
  },
  dealEgBuy: { bg: "цена {price}.", en: "a price of {price}." },
  dealEgSell: {
    bg: "имот, купен за {from} и продаден за {to}.",
    en: "a property bought for {from} and sold for {to}.",
  },
  dealEgSellAlone: { bg: "имот, продаден за {to}.", en: "a property sold for {to}." },
  dealEgYours: { bg: "Напиши своята", en: "Type yours" },
  dealEgSellRule: {
    bg: "Ако имотът е твой повече от {n} години, данък няма.",
    en: "If the property has been yours for more than {n} years, there is no tax.",
  },
  dealMoreK: {
    bg: "Колко са таксите и данъците при покупка",
    en: "What the fees and taxes on buying come to",
  },
  dealSideK: { bg: "Купуваш или продаваш", en: "Buying or selling" },
  dealPriceK: { bg: "Цена по договора", en: "Price in the contract" },
  dealValuationK: { bg: "Данъчна оценка", en: "Tax valuation" },
  dealTransferK: { bg: "Местен данък", en: "Municipal transfer tax" },
  dealCommissionK: { bg: "Комисиона на брокера", en: "Broker's commission" },
  dealCommissionHint: {
    bg: "пише в договора ти с него",
    en: "it is in your contract with them",
  },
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
  // One deal on one sheet, and the example in a sentence (`sheets/deal.js`).
  dealSheetBuy: { bg: "Колко струва да купиш имот", en: "What buying a property costs" },
  dealSheetSell: { bg: "Колко остава на продавача", en: "What the seller keeps" },
  dealSheetLoan: {
    bg: "Вноска по кредита за {t}\u00a0г. при {r}%",
    en: "Loan payment over {t}\u00a0years at {r}%",
  },
  dealSheetHome: { bg: "Вид на имота", en: "Kind of property" },
  dealSheetIsHome: { bg: "жилище", en: "a home" },
  dealSheetNotHome: { bg: "друг имот", en: "not a home" },
  dealSheetGot: { bg: "Как е придобит", en: "How it was acquired" },
  dealSheetInherited: { bg: "наследен", en: "inherited" },
  dealSheetUsed: {
    bg: "Вече продадени без данък през {y}\u00a0г.",
    en: "Already sold tax-free in {y}",
  },
  dealSheetRate: { bg: "Лихва: {bank}, {p}", en: "Interest rate: {bank}, {p}" },
  dealKeptBuy: { bg: "покупка за {price}", en: "buying for {price}" },
  dealKeptSell: { bg: "продажба за {price}", en: "selling for {price}" },
  dealSentBuy: {
    bg: "При цена {price} купувачът плаща още {costs} за такси и данъци, с местен данък {pct}% като в София.",
    en: "At a price of {price} the buyer pays another {costs} in fees and taxes, with a municipal tax of {pct}% as in Sofia.",
  },
  dealSentSell: {
    bg: "Имот, купен за {from} и продаден за {to} преди да минат {n}\u00a0години: данъкът е {tax}, на продавача остават {kept}.",
    en: "A property bought for {from} and sold for {to} within {n}\u00a0years: the tax is {tax} and the seller keeps {kept}.",
  },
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
    bg: "Плаща се на нотариуса, пред когото се подписва сделката.",
    en: "Paid to the notary before whom the deal is signed.",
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
    bg: "Плаща се веднъж, на общината: {pct}% от цената.",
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
    bg: "По таблицата в т. 8, върху по-високата от двете суми: цената или данъчната оценка. Тарифата е в левове и всяка сума от нея е превърната в евро по закона за еврото.",
    en: "From the table in item 8, on the larger of the price and the tax valuation. The tariff is in leva and each of its figures is converted to euro under the Euro Adoption Act.",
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
    bg: "{rate}% от сумата, върху която е сметната таксата за акта, но не по-малко от €{min}.",
    en: "{rate}% of the amount the deed fee is worked out on, but no less than €{min}.",
  },
  dealWhyTransferTax: {
    bg: "Общината определя процента между {min}% и {max}%; в София е {sofia}%. Плаща го купувачът, освен ако не сте се уговорили друго.",
    en: "The municipality sets the rate between {min}% and {max}%; in Sofia it is {sofia}%. The buyer pays it unless you agreed otherwise.",
  },
  dealWhyTransferRelief: {
    bg: "{pct}% по-малко данък, ако купувачите са съпрузи, и двамата са под {age} години и имат поне едно дете. Жилището трябва да е единственото им в деня на покупката, цената и данъчната оценка да са до €{cap} и никой от двамата да няма просрочени данъци, осигуровки или други задължения към държавата и общината. Нотариусът проверява условията.",
    en: "{pct}% less tax if the buyers are a married couple, both under {age}, with at least one child. The home must be the only one they own on the day of the purchase, the price and the tax valuation must be no more than €{cap}, and neither of them may have overdue taxes, social security contributions or other debts to the state or the municipality. The notary checks the conditions.",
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
  // Whether a broker is in it, said both ways: the box for one opens empty.
  dealBuyOnTopK: {
    bg: "плащаш над цената ({pct}% от нея), {broker}",
    en: "to pay on top of the price ({pct}% of it), {broker}",
  },
  dealNoBroker: { bg: "без комисиона за брокер", en: "with no broker's commission" },
  dealPlusBroker: { bg: "заедно с брокера", en: "broker included" },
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
  dealBuyWithOwn: {
    bg: "Кредитът е €{loan}, или {ltv}% от цената.",
    en: "The loan is €{loan}, or {ltv}% of the price.",
  },
  dealOwnCovers: {
    bg: "Тези пари стигат за цялата цена и кредит не ти трябва.",
    en: "That covers the whole price, so you need no loan.",
  },
  dealOwnK: { bg: "Свои пари за цената", en: "Own money towards the price" },
  dealOwnHint: {
    bg: "празно означава най-малкото, което БНБ допуска",
    en: "blank means the least the central bank (BNB) allows",
  },
  dealOwnShort: {
    bg: "По правилата на БНБ трябва да имаш поне {m} свои, затова смятаме с тях.",
    en: "Under the central bank's (BNB) rules at least {m} has to be your own, so the sums use that.",
  },
  dealBuyPayment: {
    bg: "Вноската е €{pm} на месец за {t} г. при лихва {r}%.",
    en: "The payment is €{pm} a month over {t} yrs at {r}%.",
  },
  dealRateNew: {
    bg: "Лихвата е средната по новите жилищни кредити в България за {p}, по данни на {bank}.",
    en: "The rate is the average on new home loans in Bulgaria for {p}, from {bank} data.",
  },
  dealRateStock: {
    bg: "Лихвата е средната по жилищните кредити, които вече се изплащат, за {p}, по данни на БНБ.",
    en: "The rate is the average on home loans already being repaid for {p}, from BNB data.",
  },
  // The link mark after the rate's source sentence, named in words for a screen reader.
  dealRateSrcK: { bg: "източникът на лихвата", en: "the rate's source" },
  dealRateOffline: {
    bg: "Средната лихва не се зареди, затова тук няма месечна вноска.",
    en: "The average rate did not load, so there is no monthly payment here.",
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
    bg: "остават ти след данъка{broker}",
    en: "you keep after the tax{broker}",
  },
  dealSellBroker: { bg: " и комисионата", en: " and the commission" },
  dealSellNoBroker: { bg: ", без комисиона за брокер", en: ", with no broker's commission" },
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
  // The figure for a price alone, over the sentence that says what changes it.
  // No receipt stands under this one, so what is off it is said beside it.
  dealSellFreeK: {
    bg: "ти остават{broker}, ако имотът е твой повече от {n} години",
    en: "is what you keep{broker}, if the property has been yours for more than {n} years",
  },
  dealSellFreeBroker: {
    bg: " след комисионата от {m}",
    en: " after the {m} commission",
  },
  dealSaleNeedsDates: {
    bg: "Ако е твой по-отскоро, данъкът е €{per} на всеки €1000 печалба. Избери датата на покупката и ще го сметнем.",
    en: "If it has been yours for less, the tax is €{per} on every €1,000 of gain. Pick the date you bought it and we will work it out.",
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
    bg: "Решение № 1036 на Столичния общински съвет от 18\u00a0декември 2025 г.",
    en: "Sofia Municipal Council Decision No. 1036 of 18\u00a0December 2025",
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
  prcH1: { bg: "Какво поскъпна в България", en: "What went up in Bulgaria" },
  // The answer, for the window the reader chose, in the words the rows under it
  // use. 100 € and never a shop's sum: nothing on the page is a shelf price.
  prcLedeEuro: {
    bg: "Това, което струваше 100 € през {from}, месеца преди еврото, през {to} струва средно {v}.",
    en: "What cost €100 in {from}, the month before the euro, costs {v} on average in {to}.",
  },
  prcLede: {
    bg: "За каквото през {from} даваше 100 €, през {to} даваш средно {v}.",
    en: "What cost €100 in {from} costs {v} on average in {to}.",
  },
  prcLedeNote: {
    bg: "Това е промяната, а не цената в магазина.",
    en: "This is the change, not the price in the shop.",
  },
  // Over the list, with the two rows as links after it. The line about small
  // ones is what makes «най-голямо» true (`headlineMovers`).
  prcExtremesY1: { bg: "Най-голямо поскъпване за 12 месеца:", en: "Went up most over 12 months:" },
  prcExtremesFall: { bg: "Най-голямо поевтиняване:", en: "Went down most:" },
  prcExtremesLine: {
    bg: "Над списъка посочваме само неща, за които отиват поне {w} от всеки 100 € разходи.",
    en: "Above the list we name only things that take at least {w} of every €100 people spend.",
  },
  // In their place where a window starts in one month of the year and ends in
  // another (`view/prices.js#crossesSeasons`).
  prcSeason: {
    bg: "Сравняваме различни месеци, затова в промяната влиза и сезонът, например при самолетните билети, плодовете и зеленчуците.",
    en: "This compares different months of the year, so the season is in the change too, for plane tickets, fruit and vegetables for example.",
  },
  prcSearchLabel: { bg: "Търси", en: "Search" },
  // Only in the served page, whose buttons wait for the bundle: the first for a
  // reader without scripts, the second where the list's file did not arrive.
  prcNoScript: {
    bg: "За да търсиш и да сменяш периода, трябва JavaScript.",
    en: "Searching and changing the period need JavaScript.",
  },
  prcUnloaded: {
    bg: "Списъкът е пълен, но търсенето и смяната на периода не се заредиха. Презареди страницата.",
    en: "The list is complete, but the search and the choice of period did not load. Reload the page.",
  },
  prcSearchHint: { bg: "хляб, ток, нафта", en: "bread, electricity, diesel" },
  // The rows on screen, a folded parent and child counted once. Rows, because
  // the groups that sum the others are counted with the goods and services.
  prcCountAll: { bg: "Всички {n} реда, с групите", en: "All {n} rows, groups included" },
  prcCountEveryday: { bg: "{n} стоки и сметки", en: "{n} goods and bills" },
  prcCount: { bg: "{k} от {n}", en: "{k} of {n} rows" },
  // Never echoes the query: what a reader typed goes to the input and to
  // `view/prices.js#queryTerms`, and nowhere else (`site/AGENTS.md`).
  prcNone: { bg: "Няма такава стока или услуга.", en: "There is no such good or service." },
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
  prcGroupEveryday: { bg: "За всеки ден", en: "Everyday" },
  prcGroupAll: { bg: "Всички", en: "All" },
  prcCountGroup: { bg: "{n} реда в „{g}“", en: "{n} rows in “{g}”" },
  prcCountIn: { bg: "{k} от {n} в „{g}“", en: "{k} of {n} rows in “{g}”" },
  prcNoneIn: {
    bg: "В „{g}“ няма такава стока или услуга.",
    en: "There is no such good or service in “{g}”.",
  },
  prcNoneAll: { bg: "Търси във всички групи", en: "Search every group" },
  prcWinLabel: { bg: "Период", en: "Period" },
  // «Насам», as the calculator names it: a bare «от еврото» reads as «because
  // of the euro», which is the one thing the index cannot tell.
  prcWinEuro: { bg: "от еврото насам", en: "since the euro" },
  prcWinY1: { bg: "12 месеца", en: "12 months" },
  prcWinLong: { bg: "от края на {y}\u00a0г.", en: "since the end of {y}" },
  prcSortLabel: { bg: "Подреди", en: "Order" },
  prcSortRise: { bg: "най-поскъпнали", en: "risen most" },
  prcSortFall: { bg: "най-поевтинели", en: "fallen most" },
  prcSortWeight: { bg: "най-големи разходи", en: "biggest spending" },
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
  prcShare: { bg: "{w} от всеки 100 € разходи", en: "{w} of every €100 spent" },
  prcCents: { bg: "{n} цента", en: "{n} cents" },
  prcOneCent: { bg: "1 цент", en: "1 cent" },
  prcUnderCent: { bg: "под 1 цент", en: "less than 1 cent" },
  // Only on a name the list holds twice (`view/prices.js#priceRows`).
  prcRowIn: { bg: "в групата „{g}“", en: "in the group “{g}”" },
  // Over the longest window only (`view/prices.js#yearOfChange`).
  prcRowYear: {
    bg: "почти цялата промяна е от {y}\u00a0г.",
    en: "almost all of the change came in {y}",
  },
  prcStartsLate: { bg: "от {m}", en: "from {m}" },
  prcNoRate: { bg: "още няма", en: "none yet" },
  // A row's change in money, under its name (`view/prices.js#priceStory`).
  // 100 € stands for any amount: the index is a ratio of two readings.
  // The sentence a reader quotes, so it carries the euro's caveat itself.
  prcMoneyEuro: {
    bg: "Това, което струваше 100 € през {from}, месеца преди еврото, през {to} струва {v}. Данните не показват каква част от разликата е заради еврото.",
    en: "What cost €100 in {from}, the month before the euro, costs {v} in {to}. The data does not show how much of the difference is because of the euro.",
  },
  prcMoneyLong: {
    bg: "Това, което струваше 100 € през {from}, през {to} струва {v}.",
    en: "What cost €100 in {from} costs {v} in {to}.",
  },
  // On the picture of one item: the euro window goes by its month, or a reader
  // with no page round it takes «от еврото» for a cause.
  prcSentYear: {
    bg: "промяна на цената в България за 12 месеца",
    en: "change in price in Bulgaria over 12 months",
  },
  prcSentSince: {
    bg: "промяна на цената в България от {from} насам",
    en: "change in price in Bulgaria since {from}",
  },
  prcHistHead: {
    bg: "Цената всеки декември, ако през {from} е била 100 €",
    en: "The price each December, if it was €100 in {from}",
  },
  prcHistLate: {
    bg: "Евростат публикува този ред от {m}, затова графика от {y} г. няма.",
    en: "Eurostat publishes this series from {m}, so there is no chart from {y}.",
  },
  prcStoryShare: {
    bg: "Хората дават за това {w} от всеки 100 €, които харчат.",
    en: "Households spend {w} of every €100 on this.",
  },
  // Only on a row the page calls by a shorter name (`price-names.js`).
  prcStoryOfficial: { bg: "Официално име: {name}", en: "Official name: {name}" },
  // The readings the sentences above are worked out from (P3).
  prcStoryInputs: {
    bg: "Сметката е наша. Евростат следи цената с число, което е 100 за {b}: {list}.",
    en: "The sum is ours. Eurostat tracks the price as a number, with {b} at 100: {list}.",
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
    bg: "За тях отиват под {w} от всеки 100 €. Почти не влияят на общата промяна, затова са отделно.",
    en: "Under {w} of every €100 goes on these. They barely move the overall change, so they stand apart.",
  },
  prcPartGroups: {
    bg: "Групи. Всяка обединява няколко от горните.",
    en: "Groups. Each one combines several of the items above.",
  },
  // The served list only: with the bundle the menu says it.
  prcPartEveryday: { bg: "За всеки ден", en: "Everyday" },
  prcPartRest: { bg: "Всичко останало, по групи", en: "Everything else, by group" },
  // Eurostat's reuse terms ask that a translation say it is one (docs/legal.md
  // §"The ECOICOP names"): under the list, in the opened row beside the name
  // Eurostat give it, under the table where every name is one, and by name in
  // the method note, which a reader without scripts has too. Only the Bulgarian
  // page prints them.
  prcOurs: {
    bg: "Съкратихме дългите имена, а няколко преведохме сами. Натисни някой ред, за да видиш официалното име.",
    en: "Long names are shortened, and a few of the Bulgarian ones are our own translation. Tap a row to see the official one.",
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
    bg: "Където в регламента няма име за някой ред, сме превели името от Евростат: {names}.",
    en: "Where the regulation has no Bulgarian name for a row, we have translated Eurostat's: {names}.",
  },
  // The same terms, for a name we shortened (`price-names.js`).
  prcShortened: {
    bg: "Дългите имена сме съкратили. Натисни ред, за да видиш официалното.",
    en: "Long names are shortened. Tap a row to see the official one.",
  },
  // Parts and never halves: «половина» reads as 50%, and what goes on each is
  // printed under its name.
  prcSplitHead: { bg: "Кои цени се промениха повече", en: "Which prices changed more" },
  prcSplitLede: {
    bg: "Три начина да разделим всички разходи на две части.",
    en: "Three ways to split all spending into two parts.",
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
    bg: "Промяната за всяка стока и услуга",
    en: "The change for every good and service",
  },
  // Under the calculator's ranked groups, for the one that weighs most; {c}
  // is the group's name.
  prcFromRank: { bg: "Цените в „{c}“ стока по стока", en: "Prices in “{c}”, item by item" },
  prcHowHead: { bg: "Как е сметнато", en: "How it is worked out" },
  prcHowEuro: {
    bg: "От еврото насам: сравняваме цената през {to} с тази през {from}, последния месец преди еврото. Данните не показват каква част от промяната е заради еврото.",
    en: "Since the euro: the price in {to} against {from}, the last month before the euro. The figures do not say how much of the change is due to the euro.",
  },
  prcHowEveryday: {
    bg: "„За всеки ден“ са {n} стоки и сметки, които се купуват или плащат редовно. Подборът е наш, един и същ всеки месец, и не зависи от това кое е поскъпнало.",
    en: "“Everyday” is {n} goods and bills that people buy or pay regularly. The choice is ours, the same every month, and does not depend on what has risen.",
  },
  prcHowY1: {
    bg: "12 месеца: промяната за една година до {to}, както я публикува Евростат.",
    en: "12 months: the annual change for {to}, as Eurostat publishes it.",
  },
  prcHowLong: {
    bg: "От края на {y} г.: сравняваме цената през {to} с тази през {from} Където данните на Евростат започват по-късно, на реда пише откога. Липсващите месеци не ги попълваме с наши сметки.",
    en: "Since the end of {y}: the price in {to} against {from}. Where Eurostat's figures start later, the row says from when. We do not estimate what is missing.",
  },
  prcHowWeight: {
    bg: "Колко от всеки 100 € разходи отиват за една стока или услуга, взимаме от Евростат. Със същия дял тя влиза и в общата инфлация за {wy} г. Тук числата са закръглени, а точните са в таблицата, която можеш да свалиш.",
    en: "How much of every €100 spent goes on an item comes from Eurostat. The item has the same share in overall inflation for {wy}. The figures here are rounded, and the exact ones are in the table you can download.",
  },
  prcHowAverage: {
    bg: "Всяка цена е средна за цялата страна и за всички стоки или услуги от този вид, а не цената в един магазин.",
    en: "Each price is a national average over a whole class of goods or services, not the price in one shop.",
  },
  // `prc_hicp_esms`, read 2026-12-20: «set or affected by decisions of
  // government bodies». The official name, for whoever looks it up there.
  prcHowAp: {
    bg: "Цените, които държавата определя или на които влияе, Евростат нарича административно определяни: зависят от решения на държавни органи.",
    en: "The prices the state sets or influences are what Eurostat calls administered prices: set, or affected, by decisions of government bodies.",
  },
  prcHowOne: {
    bg: "Когато в една група има само една стока или услуга и числата им са еднакви, ги показваме на един ред.",
    en: "Where a group has only one item in it and their figures are the same, we show them as one row.",
  },
  prcHowNames: {
    bg: "Официалните имена са от Делегиран регламент (ЕС) 2024/3159, който определя групите. Дългите сме ги съкратили, а пълното име излиза, като натиснеш реда.",
    en: "The official English names are Eurostat's, without the tag that says whether an item is a good that lasts, one that is used up, or a service. We have shortened the long ones, and the full one shows when you tap the row. The Bulgarian ones are from Commission Delegated Regulation (EU) 2024/3159, which defines the classification.",
  },
  prcHowLaw: { bg: "Регламентът в EUR-Lex", en: "The regulation on EUR-Lex" },
  // НСИ collect and compile, Eurostat publish (`verify_copy.mjs` holds who
  // builds the index).
  prcHowSource: {
    bg: "Цените ги събира всеки месец НСИ, а Евростат публикува с колко са се променили и каква част от разходите отива за всяка стока и услуга. От връзката на всеки ред стигаш до същите числа в Евростат.",
    en: "The National Statistical Institute (NSI) collects the prices every month, and Eurostat publishes the changes and the shares of spending. The link on each row opens its own figures there.",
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
  prcCsvWeight: { bg: "Дял от разходите {y}, ‰", en: "Share of spending {y}, ‰" },
  prcCsvBase: { bg: "Индексът е 100 през", en: "Index is 100 in" },
  prcCsvIndex: { bg: "Индекс, {m}", en: "Index, {m}" },
  prcCsvChange: { bg: "Промяна, {w}, %", en: "Change, {w}, %" },
  prcCsvOurs: {
    bg: "Ние сме сметнали от индекса на Евростат: {cols}. Всяка такава колона показва промяната между две от колоните с индекса на същия ред, закръглена като на страницата. Останалите числа са на Евростат, непроменени.",
    en: "Our arithmetic on Eurostat's index, by column: {cols}. Each is the change between two of the same row's index columns, rounded as the page prints it. Every other figure is Eurostat's, unaltered.",
  },
  // The same terms on a translation (`prcOurs`), in the file by code.
  prcCsvOursNames: {
    bg: "Имената на български на тези редове са наш превод: {codes}.",
    en: "The Bulgarian names of these rows are our own translation: {codes}.",
  },

  // `/evropa/`, Bulgaria among the 27 (`src/Europe.svelte`).
  euTagline: { bg: "България и Европа", en: "Bulgaria and Europe" },
  // Each figure's name over its three bars, in its file and in its chart's name.
  // Инфлация stands beside what it is; БВП is explained once, in its section.
  euFigPriceLevel: { bg: "Покупка, която в ЕС струва 100 €", en: "What costs €100 in the EU" },
  euFigNetEarnings: { bg: "Заплата на ръка за година", en: "Take-home pay for a year" },
  euFigMinimumWage: { bg: "Минимална заплата на месец", en: "Monthly minimum wage" },
  euFigInflation: {
    bg: "Промяна на цените за година (инфлация)",
    en: "Price change over a year (inflation)",
  },
  euFigUnemployment: {
    bg: "Хора без работа (безработица)",
    en: "People out of work (unemployment)",
  },
  euFigGdp: {
    bg: "БВП на човек с поправка за цените",
    en: "GDP per person, adjusted for prices",
  },
  // What a ranking's bars are, over the chart: its axis said in words.
  // The one unit a ranking's figure cannot say for its bars.
  euAxisMinimumPps: {
    bg: "на месец, преизчислено по цените във всяка държава",
    en: "a month, adjusted for prices in each country",
  },
  // What Bulgaria's figure over a ranking is, read straight after the number.
  // `/kalendar/` links here by this name (`calOfEuPrices`).
  euWhatPriceLevel: {
    bg: "цените спрямо средните в ЕС, които са 100%",
    en: "prices against the EU average, which is 100%",
  },
  euWhatNetEarnings: {
    bg: "на ръка за година при средна заплата, без деца",
    en: "take-home a year on the average wage, no children",
  },
  euWhatMinimumWage: { bg: "бруто на месец", en: "gross a month" },
  euWhatMinimumPps: {
    bg: "струва средно в ЕС това, което купува нашата минимална заплата",
    en: "is what it costs on average in the EU to buy what Bulgaria's minimum wage buys",
  },
  euWhatGdp: {
    bg: "от средното за ЕС, с поправка за цените",
    en: "of the EU average, adjusted for prices",
  },
  euToldEu: { bg: "Средно за ЕС: {v}.", en: "EU average: {v}." },
  // What the page's figures say to somebody they are sent to.
  euSentDraws: {
    bg: "Държавите с най-високо число, България и средното за ЕС",
    en: "The highest figures, with Bulgaria and the EU average",
  },
  euSentDrawsNoEu: {
    bg: "Държавите с най-високо число и България",
    en: "The highest figures, and Bulgaria",
  },
  euSentDrawsLast: {
    bg: "Държавите с най-ниско число и средното за ЕС",
    en: "The lowest figures, with the EU average",
  },
  euSentDrawsLastNoEu: { bg: "Държавите с най-ниско число", en: "The lowest figures" },
  euSentJobless: {
    bg: "от работещите и търсещите работа",
    en: "of everyone working or looking for work",
  },
  euSentMinimumPps: {
    bg: "бруто на месец, по средните за ЕС цени",
    en: "gross a month, at average EU prices",
  },
  euSentHundred: { bg: "България спрямо ЕС", en: "Bulgaria against the EU" },
  euSentHundredWhat: {
    bg: "цените и средната заплата на ръка, ако средното за ЕС е 100\u00a0€",
    en: "prices and average take-home pay, if the EU average is €100",
  },
  euSentPair: { bg: "{a} и {b}", en: "{a} and {b}" },
  euSentPrices: { bg: "Едни и същи покупки", en: "The same shopping" },
  euSentPay: { bg: "Средна заплата на ръка", en: "Average take-home pay" },
  euToldTop: { bg: "Най-скъпо е {in} {name}: {v}.", en: "Prices are highest in {name}: {v}." },
  // Whom the pay leaves out: beside НСИ's average it is another wage.
  euToldPay: {
    bg: "Без държавната администрация, училищата и болниците.",
    en: "Without public administration, schools and hospitals.",
  },
  euToldNewer: { bg: "От {d} е {v}.", en: "From {d} it is {v}." },
  euToldGdp: {
    bg: "Това е произведеното за година, разделено на всички хора, а не техните доходи.",
    en: "It is what the country makes in a year divided by everyone in it, not what people earn.",
  },
  euAsOf: { bg: "към {d}", en: "as of {d}" },
  // The unit a table's figures are in, as its column says it.
  euColShareEu: { bg: "% от средното за ЕС", en: "% of the EU average" },
  euColGdp: {
    bg: "% от средното за ЕС, с поправка за цените",
    en: "% of the EU average, adjusted for prices",
  },
  euColEurYear: { bg: "€ на ръка за година", en: "€ take-home a year" },
  euColEurMonth: { bg: "€ на месец, бруто", en: "€ a month, gross" },
  euColPpsMonth: { bg: "СПС на месец, бруто", en: "PPS a month, gross" },
  euColRateYear: { bg: "% за 12 месеца", en: "% over 12 months" },
  euColLabour: { bg: "% без работа", en: "% out of work" },
  // A place in words, said from its nearer end (`view/europe.js#euStandingText`):
  // «най-ниските цени в ЕС», never «27-мо място по най-високи цени».
  euNounPrices: { bg: "цени", en: "prices" },
  euNounPay: { bg: "заплата на ръка", en: "take-home pay" },
  euNounMinimum: { bg: "минимална заплата", en: "minimum wage" },
  euNounInflation: { bg: "инфлация", en: "inflation" },
  euNounWork: { bg: "безработица", en: "unemployment" },
  euNounGdp: { bg: "БВП на човек", en: "GDP per person" },
  euAmongAll: { bg: "в ЕС", en: "in the EU" },
  euAmongPaid: {
    bg: "сред {n}-те държави, които имат такава",
    en: "of the {n} countries that have one",
  },
  euAmongKnown: {
    bg: "сред {n}-те държави, за които има данни",
    en: "of the {n} countries with a figure",
  },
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
    bg: "Със стрелките нагоре и надолу минаваш през държавите една по една.",
    en: "The up and down arrow keys read the members one by one.",
  },
  // The comparison: Bulgaria, one country of the reader's choosing, and the EU.
  euWithK: { bg: "Сравни България с друга държава", en: "Compare Bulgaria with another country" },
  euWithPick: { bg: "друга държава", en: "another country" },
  euWithExample: { bg: "Пример: {name}", en: "Example: {name}" },
  euNoFigure: { bg: "няма данни", en: "no figure" },
  euNoMinimum: { bg: "няма такава", en: "has none" },
  euNoAverage: { bg: "няма обща", en: "has none" },
  euShortEu: { bg: "ЕС", en: "EU" },
  euUnitK: { bg: "Как да се сравнят заплатите", en: "How to compare the pay" },
  euUnitEur: { bg: "в евро", en: "in euros" },
  euUnitPps: { bg: "според цените там", en: "what it buys there" },
  euTbl: { bg: "{what}: всяка държава и ЕС", en: "{what}: every member and the EU" },
  euOpenAll: { bg: "Виж всички {n} държави", en: "See all {n} countries" },
  euFileWhat: { bg: "{what}, по държави от ЕС", en: "{what}, by EU member" },
  euWhatK: { bg: "Какво точно се мери", en: "What exactly this measures" },

  // --- /inflacia/: a sum from an earlier year ------------------------------
  omTagline: { bg: "преди и сега", en: "then and now" },
  // The currency in words: a sum remembered from before 2026 was in leva.
  omSumK: { bg: "Сума в евро", en: "Sum in euros" },
  omMine: { bg: "С колко ми поскъпна животът? →", en: "How much more is life costing me? →" },
  omYearK: { bg: "От коя година", en: "From which year" },
  omYear: { bg: "{y} г.", en: "{y}" },
  omEg: { bg: "Пример: {sum} €.", en: "Example: €{sum}." },
  omEgYours: { bg: "Напиши своята сума", en: "Type your own sum" },
  // «Това, което струваше», because money does not buy: a thing cost so much.
  omThen: {
    bg: "Това, което струваше {sum} € в края на {y} г., днес струва",
    en: "What cost €{sum} at the end of {y} now costs",
  },
  omBack: {
    bg: "А това, което днес струва {sum} €, тогава струваше {v}.",
    en: "And what costs €{sum} today cost {v} back then.",
  },
  omUp: {
    bg: "Оттогава цените са се вдигнали с общо {p}%.",
    en: "Prices have risen by {p}% in all since then.",
  },
  omDown: {
    bg: "Оттогава цените са паднали с общо {p}%.",
    en: "Prices have fallen by {p}% in all since then.",
  },
  omFlat: {
    bg: "Оттогава цените почти не са се променили.",
    en: "Prices have hardly changed since then.",
  },
  omWhen: {
    bg: "Сравняваме цените от декември {y} г. с тези от {m}, последния месец с данни.",
    en: "We compare prices in December {y} with those in {m}, the latest month with data.",
  },
  omPathK: {
    bg: "На колко се равняват днес {sum} € от всяка година",
    en: "What €{sum} from each year is worth today",
  },
  omPathHint: { bg: "Натисни година, за да я избереш.", en: "Tap a year to choose it." },
  omTableK: { bg: "Всички години в таблица", en: "Every year in a table" },
  omTableYear: { bg: "Година", en: "Year" },
  omTableNow: { bg: "{sum} € тогава са днес", en: "€{sum} then is today" },
  omTableThen: { bg: "{sum} € днес са били тогава", en: "€{sum} today was then" },
  omBesideK: { bg: "{y} г. и сега", en: "{y} and now" },
  omPayK: { bg: "Средна заплата на месец", en: "Average monthly pay" },
  omPaySub: { bg: "преди данъци и осигуровки", en: "before tax and contributions" },
  omHomeK: { bg: "Квадратен метър жилище", en: "A square metre of home" },
  omHomeCity: { bg: "Град", en: "City" },
  omHomeSub: { bg: "по цените в обявите", en: "at asking prices" },
  omBreadK: { bg: "Хляб и зърнени храни", en: "Bread and cereals" },
  omFuelK: { bg: "Гориво за колата", en: "Car fuel" },
  // The euro is a measure and never a price: we hold no price of a loaf.
  omPerEuro: { bg: "за каквото тогава даваше {v}", en: "if you paid {v} back then" },
  omThenK: { bg: "тогава", en: "then" },
  omNowK: { bg: "сега", en: "now" },
  omYearAverage: { bg: "средно за {y} г.", en: "the {y} average" },
  omSay: {
    bg: "Това, което струваше {sum} € в края на {y} г., през {m} струва {now}.",
    en: "What cost €{sum} at the end of {y} cost {now} in {m}.",
  },
  omSheetTitle: {
    bg: "На колко се равняват днес {sum} € от {y} г.",
    en: "What €{sum} from {y} is worth today",
  },
  omSheetSays: {
    bg: "струва днес това, което в края на {y} г. струваше {sum} €",
    en: "is the price today of what cost €{sum} at the end of {y}",
  },
  omSheetBack: {
    bg: "{sum} € днес са били в края на {y} г.",
    en: "€{sum} today was, at the end of {y}",
  },
  omKept: { bg: "{sum} € от {y} г.", en: "€{sum} from {y}" },
  omCardSource: {
    bg: "Евростат, цени до {m}, наша сметка",
    en: "Eurostat, prices to {m}, our arithmetic",
  },
  omHowK: { bg: "Как е сметнато", en: "How it is worked out" },

  // ---- /za-decata/: the child tax relief -----------------------------------
  // The words people search with.
  tbkTitle: {
    bg: "Данъчно облекчение за деца {year}: колко е и докога се иска | Вярно",
    en: "Child tax relief in Bulgaria {year}: how much and by when | Vyarno",
  },
  tbkTagline: { bg: "облекчение за деца", en: "child tax relief" },
  tbkH: {
    bg: "Колко данък ще ти върнат за децата?",
    en: "How much tax do you get back for your children?",
  },
  tbkLede: {
    bg: "Всеки месец със заплатата или наведнъж.",
    en: "Child tax relief, monthly or all at once.",
  },
  tbkKidsK: { bg: "Колко деца под 18 години имаш?", en: "How many children under 18 do you have?" },
  // The year a child turns 18 still counts whole (ЗДДФЛ чл. 22в, ал. 7).
  tbkKidsHint: {
    bg: "Брой и детето, което става на 18 през {year} г.",
    en: "Count a child who turns 18 in {year} too.",
  },
  tbkKid1: { bg: "дете", en: "child" },
  tbkKid2: { bg: "деца", en: "children" },
  tbkKid3: { bg: "или повече", en: "or more" },
  tbkDisK: {
    bg: "Има ли дете с ТЕЛК от 50% нагоре?",
    en: "Does one have a disability of 50% or more (a TELK decision)?",
  },
  tbkNo: { bg: "Не", en: "No" },
  tbkYes: { bg: "Да", en: "Yes" },
  tbkUpTo: { bg: "За {year} г. ще ти върнат до", en: "For {year} you get back up to" },
  tbkGets: { bg: "За {year} г. ще ти върнат", en: "For {year} you get back" },
  tbkAbout: { bg: "За {year} г. ще ти върнат около", en: "For {year} you get back about" },
  tbkMonthUpTo: {
    bg: "или до {month} към заплатата всеки месец",
    en: "or up to {month} more take-home pay every month",
  },
  tbkMonthGets: {
    bg: "или {month} към заплатата всеки месец",
    en: "or {month} more take-home pay every month",
  },
  // The year before, while its return can still be filed: named with no amount, so
  // that nobody files in April for the sums above it.
  tbkLastLess: {
    bg: "За доходите от {year} г. връщат по-малко.",
    en: "For {year} income the sums are lower.",
  },
  tbkLastSame: {
    bg: "Още можеш да поискаш и парите за {year} г.",
    en: "There is still time to claim for {year} income too.",
  },
  tbkLastBoth: {
    bg: "До {until} можеш да поискаш парите от работодателя си, а {span} с годишна данъчна декларация.",
    en: "Claim them through your employer by {until}, or with a yearly tax return {span}.",
  },
  tbkLastFiling: {
    bg: "Можеш да поискаш парите с годишна данъчна декларация {span}",
    en: "Claim them with a yearly tax return {span}.",
  },
  tbkPaying: {
    bg: "Ако декларацията ти вече е при работодателя, парите идват до {paidBy}",
    en: "If your employer already has your declaration, the money arrives by {paidBy}.",
  },
  tbkFullFrom: {
    bg: "За да ти върнат цялата сума, заплатата ти трябва да е поне {net} на ръка през цялата година. Ако е по-ниска, ти връщат толкова, колкото данък са ти удържали. Парите от държавата за майчинство и болнични не се броят, защото върху тях няма данък.",
    en: "For the full sum you need a salary of at least {net} take-home all year. If you earn less, you get back as much tax as was taken from you. State money for maternity and sick leave does not count: no tax is taken from it.",
  },
  tbkFullTold: {
    bg: "Данъкът ти за годината е около {tax} и стига за цялата сума.",
    en: "Your tax for the year is about {tax}, which covers the full sum.",
  },
  tbkLimited: {
    bg: "Толкова е данъкът ти за годината, а повече от него не връщат.",
    en: "That is all your tax for the year, and no more than your tax comes back.",
  },
  tbkLeft: {
    bg: "Останалите {left} може да поиска другият родител.",
    en: "The other parent can claim the remaining {left}.",
  },
  tbkNone: {
    bg: "Без заплата няма данък, който да ти върнат. Другият родител може да поиска {most}.",
    en: "With no pay there is no tax to give back. The other parent can claim {most}.",
  },
  tbkDisMore: {
    bg: "Сметнато е за едно дете с ТЕЛК. Законът не казва как се събират сумите за второ, затова питай НАП.",
    en: "This is for one child with a disability. The act does not say how the sums add up for a second, so ask the tax office (NRA).",
  },
  tbkExactK: { bg: "Сметни с твоята заплата", en: "Work it out on your own pay" },
  tbkPay: { bg: "Заплатата ти на месец", en: "Your monthly pay" },
  tbkMonths: {
    bg: "Колко месеца ще си на заплата през {year} г., без майчинството",
    en: "Months on a salary in {year}, maternity leave not counted",
  },
  tbkHowK: { bg: "Как да си вземеш парите", en: "How to claim the money" },
  tbkBy: { bg: "до {until}", en: "by {until}" },
  tbkSpan: { bg: "от {from} до {until}", en: "from {from} to {until}" },
  tbkOpen: { bg: "тече сега", en: "now" },
  tbkMonthlyK: { bg: "Всеки месец, със заплатата", en: "Every month, with your pay" },
  tbkMonthlyWhen: { bg: "през {year} г.", en: "during {year}" },
  tbkMonthly1: {
    bg: "Дай една декларация на работодателя си.",
    en: "Give your employer one declaration.",
  },
  tbkMonthly2: {
    bg: "После взимаш до {month} повече на ръка всеки месец.",
    en: "Then you take home up to {month} more every month.",
  },
  tbkEmployerK: { bg: "Наведнъж, през работодателя", en: "All at once, through your employer" },
  tbkEmployer1: {
    bg: "Дай му декларация за децата.",
    en: "Give them a declaration for your children.",
  },
  tbkEmployer1Dis: {
    bg: "Дай му декларация за децата и още една за детето с увреждане, с копие от решението на ТЕЛК.",
    en: "Give them a declaration for your children and another for the child with a disability, with a copy of the medical board's decision.",
  },
  tbkEmployer2: {
    bg: "Напиши в нея, че нямаш просрочени данъци, осигуровки или глоби.",
    en: "State in it that you have no overdue taxes, contributions or fines.",
  },
  // A Bulgarian date closes on «г.», which is the full stop of a sentence that
  // ends in one: here, in `tbkEmployerWho` and in `tbkClosed`.
  tbkEmployer3: { bg: "Парите идват до {paidBy}", en: "The money arrives by {paidBy}." },
  tbkEmployerWho: {
    bg: "Декларацията се дава на работодателя, при когото е основният ти договор на {until} Ако през годината е имало и друг, вземи от него служебна бележка и я занеси на основния.",
    en: "Give it to the employer you have your main contract with on {until}. If you had another employer that year, get a certificate from them of what they paid you and take it to this one.",
  },
  tbkFilingK: { bg: "Наведнъж, през НАП", en: "All at once, through the tax office (NRA)" },
  tbkFiling1: {
    bg: "Подай годишна данъчна декларация за {year} г. и добави децата в нея.",
    en: "File a yearly tax return for {year} and add your children to it.",
  },
  tbkFiling2: {
    bg: "Така става и когато срокът при работодателя е минал.",
    en: "This is also the way once the employer's deadline has passed.",
  },
  tbkClosed: {
    bg: "Срокът при работодателя мина на {until}",
    en: "The employer's deadline passed on {until}.",
  },
  tbkRulesK: { bg: "Кой може да поиска парите", en: "Who can claim it" },
  tbkRuleLimit: {
    bg: "Единият от двамата родители. Ако данъкът му не стига, другият може да поиска остатъка с годишна декларация.",
    en: "One of the two parents. If their tax is not enough, the other parent can claim the rest with a yearly return.",
  },
  tbkRuleApart: {
    bg: "Може и след развод, и без брак: родителят без родителски права може да поиска парите, ако другият не ги ползва.",
    en: "The same goes after a divorce or if you are not married: the parent without custody can claim it if the other one does not.",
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
    bg: "Ако взимаш парите всеки месец със заплатата, няма да ти ги върнат втори път в края на годината.",
    en: "If you get the money every month with your pay, it will not be paid to you a second time at the end of the year.",
  },
  tbkSpendK: {
    bg: "Връщат ти и {rate}% от парите за спорт, уроци и лекар, до {sum}",
    en: "You also get back {rate}% of what sport, lessons and doctors cost, up to {sum}",
  },
  tbkSpendWhat: {
    bg: "Броят се парите, които плащаш за детето през {year} г., най-много {off}. От {spent} за уроци ти връщат {back}.",
    en: "What you pay for your child in {year} counts, up to {off}. For {spent} of lessons you get back {back}.",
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
    bg: "Ако в цената влиза и друго, например нощувка, уроците или спортът трябва да са на отделен ред. Иначе нищо не се брои.",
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
    bg: "Заедно с облекчението за самите деца ти връщат до {both}. За цялата сума заплатата ти трябва да е поне {net} на ръка през цялата година.",
    en: "Together with the tax relief for the children themselves, that makes up to {both}. For the full sum you need a salary of at least {net} take-home all year.",
  },
  // The relief on one sheet, and what the page sends of it (`sheets/taxback.js`).
  tbkSheetTitle: { bg: "Данъчно облекчение за деца, {y} г.", en: "Child tax relief, {y}" },
  tbkSheetUpTo: { bg: "до {sum}", en: "up to {sum}" },
  tbkSheetSays: { bg: "връщат за годината за {kids}", en: "back for the year, for {kids}" },
  tbkSheetDis: {
    bg: "Дете с ТЕЛК от 50% нагоре",
    en: "A child with a disability of 50% or more",
  },
  tbkSheetMonths: { bg: "Месеци на заплата", en: "Months on a salary" },
  tbkSheetMonth: { bg: "Или всеки месец към заплатата", en: "Or every month with the pay" },
  tbkSheetLeft: { bg: "Може да поиска другият родител", en: "The other parent can claim" },
  tbkSheetMost: {
    bg: "Повече от данъка за годината не връщат.",
    en: "No more than the year's tax comes back.",
  },
  tbkSheetBoth: { bg: "{sum} ({month} на месец)", en: "{sum} ({month} a month)" },
  tbkSent: {
    bg: "За {y} г. връщат от данъка до {one} за 1 дете, до {two} за 2 деца и до {three} за 3 или повече деца.",
    en: "For {y} Bulgaria gives back up to {one} of income tax for 1 child, {two} for 2 children and {three} for 3 or more children.",
  },
  tbkSendNote: {
    bg: "Споделяш сумите по закона, без твоите числа.",
    en: "You share the amounts in the law, without your figures.",
  },
  tbkTableK: { bg: "Колко връщат за {year} г.", en: "What comes back for {year}" },
  tbkColMonth: { bg: "на месец", en: "a month" },
  tbkColYear: { bg: "за годината", en: "for the year" },
  tbkRow1: { bg: "1 дете", en: "1 child" },
  tbkRow2: { bg: "2 деца", en: "2 children" },
  tbkRow3: { bg: "3 или повече деца", en: "3 or more children" },
  tbkRowDis: {
    bg: "и още за дете с ТЕЛК от 50% нагоре",
    en: "and on top for a child with a disability of 50% or more",
  },
  tbkWorkK: {
    bg: "Как е сметнато и по кой закон",
    en: "How it is worked out, and under which law",
  },
  tbkWork1: {
    bg: "За {year} г. от дохода ти се вадят {off}, преди да се сметне данъкът. Данъкът е {rate}%, затова ти връщат най-много {back}.",
    en: "For {year} the law takes {off} off your income before the tax is worked out. The tax is {rate}%, so at most {back} comes back.",
  },
  tbkWork2: {
    bg: "Сумата по твоята заплата я смятаме ние. Приемаме, че всеки месец взимаш едно и също и че нямаш други доходи и облекчения.",
    en: "The amount based on your pay is our own calculation. It assumes the same pay every month and no other income or tax relief.",
  },
  tbkActs: { bg: "Закони", en: "The laws (each link opens in Bulgarian)" },

  // ---- /honorar/: one amount under three contracts ---------------------------
  ctrTitle: {
    bg: "Калкулатор за граждански договор {year}: хонорар или заплата | Вярно",
    en: "Civil contract or salary in Bulgaria {year}: calculator | Vyarno",
  },
  ctrTagline: { bg: "заплата или хонорар", en: "salary or fee" },
  ctrH: {
    bg: "Как ти остава повече: на трудов, на граждански или с фактура?",
    en: "Which leaves you with more: a salary, a civil contract or invoicing?",
  },
  ctrFieldGross: {
    bg: "Колко пише в договора на месец?",
    en: "What does your contract say a month?",
  },
  ctrField: {
    bg: "Колко плаща фирмата за теб на месец, с осигуровките?",
    en: "What does the company pay for you a month, contributions included?",
  },
  ctrBasisGross: { bg: "бруто по договор", en: "gross salary" },
  ctrBasisCost: { bg: "общо за фирмата", en: "company's total cost" },
  ctrExample: { bg: "Пример: {cost} на месец.", en: "Example: {cost} a month." },
  ctrExampleGross: {
    bg: "Пример: {gross} бруто, за които фирмата плаща общо {cost}.",
    en: "Example: {gross} gross, which costs the company {cost}.",
  },
  ctrYours: { bg: "От {cost} на месец ти остават:", en: "Of {cost} a month you keep:" },
  ctrYoursGross: {
    bg: "Фирмата плаща общо {cost} на месец. От тях ти остават:",
    en: "The company pays {cost} a month in all. Of that you keep:",
  },
  ctrSalaryK: { bg: "Трудов договор", en: "Employment contract" },
  ctrCivilK: { bg: "Граждански договор", en: "Civil contract" },
  ctrSelfK: { bg: "Свободна практика", en: "Self-employed" },
  ctrSalaryFrom: {
    bg: "Това е под минималната заплата: за нея работодателят плаща общо {from} на месец.",
    en: "This is below the minimum wage, which costs the employer {from} a month in all.",
  },
  ctrSalaryFromGross: {
    bg: "Това е под минималната заплата, която е {from} бруто на месец.",
    en: "This is below the minimum wage, which is {from} gross a month.",
  },
  ctrCivilFromGross: {
    bg: "Смятаме от {from} бруто нагоре. Под тях не ти внасят за пенсия, а здравната осигуровка си я плащаш ти.",
    en: "We work it out from {from} gross up. On less, nothing is paid in for your pension and you pay the health contribution.",
  },
  ctrCivilFrom: {
    bg: "Смятаме от {from} нагоре. Под тях не ти внасят за пенсия, а здравната осигуровка си я плащаш ти.",
    en: "We work it out from {from} up. On less, nothing is paid in for your pension and you pay the health contribution.",
  },
  ctrSelfOwed: {
    bg: "Не стигат и за най-ниските осигуровки, които са {owed} на месец.",
    en: "It does not cover the smallest contributions, {owed} a month.",
  },
  ctrLeaveK: { bg: "Платен отпуск", en: "Paid leave" },
  ctrStatesK: { bg: "В договора пише", en: "The contract says" },
  ctrFeeK: { bg: "Пишеш фактура за", en: "You invoice" },
  ctrLeaveYes: { bg: "поне {n} работни дни в годината", en: "at least {n} working days a year" },
  ctrLeaveNo: { bg: "няма", en: "none" },
  ctrSickK: { bg: "Болнични и майчинство", en: "Sick pay and maternity" },
  ctrPensionK: { bg: "За пенсия ти се броят", en: "Income that counts for a pension" },
  ctrPensionOn: { bg: "{base} на месец", en: "{base} a month" },
  ctrJoblessK: { bg: "Пари, ако останеш без работа", en: "Unemployment benefit" },
  ctrInsured: { bg: "имаш право", en: "covered" },
  ctrNotInsured: { bg: "нямаш право", en: "not covered" },
  ctrSickChoice: {
    bg: "имаш право, ако плащаш и за тях: тогава остават {net}",
    en: "optional; with it you keep {net}",
  },
  ctrAuthors: {
    bg: "На авторите, занаятчиите, адвокатите и нотариусите остава повече, защото законът им признава повече разходи.",
    en: "A civil contract (grazhdanski dogovor) pays for one piece of work, not for employment. Authors, craftspeople, lawyers and notaries keep more, because the law allows them higher expenses.",
  },
  // The three on one sheet, and what the page sends of them (`sheets/contracts.js`).
  ctrSheetTitle: {
    bg: "Колко остава на ръка от {sum} на месец",
    en: "What you take home out of {sum} a month",
  },
  ctrSheetGross: { bg: "{sum} бруто", en: "{sum} gross" },
  ctrSheetSays: { bg: "на месец, според договора", en: "a month, depending on the contract" },
  ctrSheetSalary: { bg: "Бруто по трудов договор", en: "Gross on an employment contract" },
  ctrSheetCost: {
    bg: "Фирмата плаща общо, с осигуровките",
    en: "The company pays in all, contributions included",
  },
  ctrSheetCovers: {
    bg: "Болнични, майчинство, безработица",
    en: "Sick pay, maternity, unemployment",
  },
  ctrSheetChoice: {
    bg: "болнични и майчинство по избор",
    en: "sick pay and maternity, optional",
  },
  ctrSheetNone: { bg: "сумата не стига", en: "the sum is too small" },
  ctrKept: { bg: "{sum} на месец от фирмата", en: "{sum} a month from the company" },
  ctrKeptGross: { bg: "{sum} бруто на месец", en: "{sum} gross a month" },
  ctrSent: {
    bg: "При {gross} бруто фирмата плаща общо {cost}. На ръка остават {salary} на трудов договор, {civil} на граждански и {self} на свободна практика.",
    en: "On {gross} gross the company pays {cost}. You take home {salary} on an employment contract, {civil} on a civil contract, {self} self-employed.",
  },
  ctrWorkK: { bg: "Къде отиват парите", en: "Where the money goes" },
  ctrRowPaid: { bg: "Плащат за теб", en: "Paid for you" },
  ctrRowPayer: { bg: "осигуровки от фирмата", en: "contributions from the company" },
  ctrRowGross: { bg: "Брутна заплата или хонорар", en: "Gross salary or fee" },
  ctrRowOwn: { bg: "твоите осигуровки", en: "your contributions" },
  ctrRowTax: { bg: "данък {rate}%", en: "tax at {rate}%" },
  ctrRowKeep: { bg: "Остава на ръка", en: "You take home" },
  ctrAssumeK: {
    bg: "Как е сметнато и по кой закон",
    en: "How it is worked out, and under which law",
  },
  ctrAssumeSpan: {
    bg: "Някои суми са от колко до колко, защото работодателят плаща и осигуровка за злополука, а тя е различна за всяка дейност. В таблицата е сметнато с най-ниската, {rate}%.",
    en: "Some sums are a range because the employer also pays accident insurance, which depends on what they do. The table takes the lowest, {rate}%.",
  },
  ctrAssumeOnly: {
    bg: "Сметката е за човек с един договор през месеца. С втори договор излиза друга.",
    en: "This is your only contract that month. With a second one the sums are different.",
  },
  ctrAssumeSteady: {
    bg: "Сметнато е с една и съща сума всеки месец. Ако работиш с фактура, веднъж в годината осигуровките се преизчисляват по истинския доход, но най-малко върху {min} на месец.",
    en: "The amount is the same every month. The self-employed settle their contributions once a year on the real income, but on no less than {min} a month.",
  },
  ctrAssumeExpenses: {
    bg: "Законът приема, че {rate}% от хонорара са разходи, и не иска документи за тях.",
    en: "The law counts {rate}% of a fee as expenses, with no papers needed.",
  },
  ctrAssumeChoice: {
    bg: "На свободна практика имаш {n} дни, след като започнеш, да решиш дали да плащаш и за болнични. После можеш да го решиш само през януари.",
    en: "If you are self-employed, you decide whether to pay for sick pay cover within {n} days of starting, and after that only in January.",
  },
  ctrAssumeCosts: {
    bg: "Сметнато е без ДДС и без това, което харчиш за работата: техника, наем, счетоводител.",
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
  CP01: { bg: "Храна и безалкохолни напитки", en: "Food & non-alcoholic drinks" },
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
 * The spaces a Bulgarian line may not end at: inside «100 000», between a figure
 * and its unit, and between «чл.» and its number. A year that is the whole label
 * may still break: it heads a column no wider than its digits. What stands before
 * the space is matched and put back, as `agreeWith` does and for its reason.
 */
const HELD = [
  /(\d) (?=\d{3}(?!\d))/g,
  /\b(?!^\d{4} )(\d+(?:<\/b>)?) (?=г\.)/g,
  /(\d(?:<\/b>)?) (?=(?:кв|хил|млн|млрд)\.|м²|€|%)/g,
  /((?:кв|млн|млрд)\.) (?=[м€])/g,
  /((?:^|\P{L})(?:чл|ал|т|бр)\.|№) (?=\d)/gu,
];
const held = (s) => HELD.reduce((line, space) => line.replace(space, "$1\u00a0"), s);

/**
 * Returns the BG or EN string from a {bg, en} pair, with optional
 * {placeholder} substitution.
 */
export function t(bgEnObj, lang = "bg", subs = {}) {
  let s = bgEnObj[lang] ?? bgEnObj.bg;
  for (const [k, v] of Object.entries(subs)) {
    s = s.replaceAll("{" + k + "}", String(v));
  }
  // Where the euro sign sits, and whether «с» is «със» before a figure, are the
  // formatter's to decide, in every sentence.
  s = euroOrder(s, lang);
  return lang === "bg" ? held(agreeWith(s)) : s;
}
