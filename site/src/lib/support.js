/**
 * Where someone can support Вярно, and the rules about how we ask.
 *
 * Вярно takes donations, and today nothing on the site is sold. Whether that
 * second half stays true is a business decision, recorded in
 * `docs/principles.md` §"Charging for something". What this module fixes is
 * narrower and does not move with it: **a donation buys nothing, whatever else
 * the project may charge for.** Rule 4 carries the mechanism.
 *
 * **The asking rules, because the failure mode here is obvious.** A civic
 * tool that nags is a worse civic tool. So:
 *
 *   1. **Two static surfaces and a page of its own. Nothing that
 *      interrupts.** The ask is one quiet line in the footer, and one answer
 *      to «Кой плаща за това?» inside the explainer's closed disclosure. Both
 *      are prose with a link, both point at `/support/`, and that page is the
 *      only place any of this is explained at length. No modal, no
 *      interstitial, no toast, no banner, no sticky bar, no floating button,
 *      no "you've used this 3 times" prompt, and nothing that moves, pulses or
 *      counts down.
 *
 *      **The second surface is there because a reader asked.** A free tool
 *      that measures a stranger's salary against official statistics owes an
 *      answer to "what is the catch", and the answer — nobody pays us, and no
 *      figure on the page depends on who gave — is the same claim the rest of
 *      the site is built on. It belongs beside «А моите данни?», which is the
 *      other question of that kind, in a disclosure the reader chose to open.
 *
 *      **Two is a ceiling, not a starting point.** What this rule stops is not
 *      any single surface — it is the third, then the fourth, each one
 *      individually reasonable at the moment somebody adds it. So the count is
 *      enforced rather than trusted: `verify_support.mjs` holds the list of
 *      files allowed to import this module, and a fourth one fails the suite.
 *      Adding a component to make the ask harder to miss is still the thing
 *      this comment exists to stop.
 *   2. **Never conditioned on use.** The ask does not appear after a
 *      calculation, does not scale with session count and is not personalised.
 *      It looks identical to a first-time visitor and to a daily one — which
 *      is why both surfaces above are static markup that reads no state.
 *   3. **No amounts in shipped copy.** Partly taste — a suggested figure is a
 *      price by another name — and partly mechanical: `commercialSignals()`
 *      in `legal.js` scans rendered copy for "€N/month" patterns and fails a
 *      release build on a hit, which is exactly the right outcome. Amounts
 *      live on the donation platform, where the person has already decided.
 *   4. **Nothing is given in return for a donation.** No supporter tier, no
 *      badge, no early access, no ad-free mode, no name in lights. The moment
 *      a donation buys something, the service is provided срещу
 *      възнаграждение and `LEGAL_FORM.takesPayment` in `legal.js` has to flip,
 *      pulling in the rest of ЗЕТ чл. 4 (postal address, register entry).
 *
 *      **This binds the donation channel and not the project's revenue.**
 *      Selling a product outright is its own decision with its own
 *      disclosures. What the rule stops is a paid tier arriving THROUGH this
 *      channel, flipping the flag for the whole site as a side effect of a
 *      copy change nobody read as a legal one.
 *
 * Rule 4 is the load-bearing one legally. A донация under ЗЗД is gratuitous:
 * the donor gets nothing back, so a gift on its own leaves the identity in
 * `legal.js` true. Attaching ANY benefit to a donation changes that analysis
 * and is not a copy tweak.
 */

/**
 * The platforms, in the order they are shown.
 *
 * `live: false` means the account is not open yet and the entry is not
 * rendered — a donate button leading to a 404 is worse than no button.
 * Flip the flag in the same commit that opens the account, and update
 * `.github/FUNDING.yml` to match; `verify_support.mjs` fails if the two
 * disagree.
 */
export const SUPPORT_PLATFORMS = [
  {
    id: "github",
    label: "GitHub Sponsors",
    url: "https://github.com/sponsors/vyarno-bg",
    live: true,
    note: {
      bg: "еднократно или месечно, през GitHub",
      en: "one-off or monthly, through GitHub",
    },
    // This channel is the one that brushes rule 4, and it does not break it.
    // GitHub shows sponsors on the recipient's own GitHub profile unless the
    // sponsor marks themselves private — that is GitHub's page, GitHub's
    // default and the sponsor's own setting, and nothing there is offered by
    // this project. **What would break rule 4 is mirroring it**: a supporter
    // list on vyarno.bg, an ordering of it, or a tier that unlocks the
    // appearance. Any of those is a name in lights given in return for money,
    // and it flips `LEGAL_FORM.takesPayment`. The privacy notice states the
    // boundary from the donor's side so it is checkable rather than assumed.
  },
  {
    id: "kofi",
    label: "Ko-fi",
    url: "https://ko-fi.com/vyarno",
    live: true,
    note: {
      bg: "еднократно, без регистрация",
      en: "one-off, no account needed",
    },
  },
];

/** The platforms with an actually-open account. This is what the UI renders. */
export function livePlatforms(platforms = SUPPORT_PLATFORMS) {
  return platforms.filter((p) => p.live);
}

/**
 * The platform the footer links to directly, or `null` for `/support/`.
 *
 * With exactly one channel open, the footer's «Подкрепа» link and the support
 * page behind it lead to a single outbound link the reader was always going
 * to end at. Sending them through a page to reach it is a click charged for
 * nothing.
 *
 * With two or more, the footer stops choosing. Which platform someone gives
 * through is theirs to pick, the difference between them is what the `note`
 * strings are for, and a footer is the wrong width to explain it in. It goes
 * back to `/support/`, where the cards carry the notes.
 *
 * Rule 1 above still binds either way: this is the SAME one quiet line with
 * the same one link, pointed one hop further along. It is not a second ask,
 * and it may not grow into a button.
 */
export function footerDonateLink(platforms = SUPPORT_PLATFORMS) {
  const live = livePlatforms(platforms);
  return live.length === 1 ? live[0] : null;
}

/**
 * The footer's support line.
 *
 * Deliberately a statement of fact with a link, not an appeal. It says what
 * the project is and what keeps it running; it does not say "please", does
 * not say "help us reach", and asks for nothing specific.
 */
export const SUPPORT_COPY = Object.freeze({
  /** Footer link label. */
  navK: { bg: "Подкрепа", en: "Support" },

  /**
   * The one line shown next to the link. No amounts — see rule 3 above.
   *
   * The second sentence names what the money is for rather than that money
   * exists. «Поддържа се от дарения» is true of a foundation with staff and of
   * one person paying a bill, and the reader cannot tell which they are looking
   * at; the domain is the whole list, so printing the list is both shorter and
   * the more informative sentence. It is «адресът vyarno.bg» because «домейн»
   * and «хостинг» are the trade's words. Rule 3 still binds — a cost is named,
   * never a figure.
   *
   * **The list is what is actually paid for, and it shrinks when a cost goes
   * away.** Naming a cost that no longer exists asks for money against a bill
   * nobody receives, which is a worse failure than vagueness: hosting and the
   * refresh runs are on free plans, so the domain is the list. If that changes,
   * this line changes in the same release — in both languages, and in all three
   * places below that state it.
   */
  line: {
    bg: "Вярно е безплатно за всички и няма платена версия. С дарения се плаща само адресът vyarno.bg.",
    en: "Vyarno is free for everyone and has no paid version. Donations pay for one thing, the address vyarno.bg.",
  },

  /**
   * Label on the footer's direct link, which the platform's own name follows:
   * «Дарение през Ko-fi», "Donate via Ko-fi".
   *
   * The platform name is NOT in this string. It comes from the live entry in
   * `SUPPORT_PLATFORMS`, so a channel that closes takes its name out of the
   * footer with it rather than leaving a label naming somewhere nobody can
   * give any more. Naming the destination is also the point of the label: an
   * outbound link that does not say where it goes is the one a person does
   * not click.
   */
  donateK: { bg: "Дарение през", en: "Donate via" },

  /**
   * The explainer's own item, and the second of the two surfaces rule 1
   * allows.
   *
   * It answers a trust question rather than making an ask, and the ordering of
   * the sentences is the whole point: what nobody is paying us for comes
   * first, the donations come last. A reader who has just been told their
   * groceries rose 11% is entitled to know who benefits from that sentence,
   * and the honest answer is stronger for this project than any appeal would
   * be. `verify_copy.mjs`'s no-paid-placement claim in the terms of use says
   * the same thing in the document nobody reads.
   */
  explainK: { bg: "Кой плаща за това?", en: "Who pays for this?" },
  explainBody: {
    bg: "Няма платена версия и нищо не е запазено за тези, които плащат. Нито едно число тук не зависи от това кой плаща: кои данни показваме, как ги смятаме и колко достъпно излиза едно жилище се решава от източника и от метода, и от нищо друго. С дарения се плаща само адресът vyarno.bg.",
    en: "There is no paid version, and nothing is held back for whoever pays. No figure here depends on who is paying: which data we show, how we compute it and how affordable a home comes out are decided by the source and the method, and by nothing else. Donations pay for one thing, the address vyarno.bg.",
  },

  /** The link that closes the explainer item, and the only route it offers. */
  moreK: {
    bg: "Какво покриват даренията и какво не купуват",
    en: "What donations cover, and what they do not buy",
  },

  /**
   * Heading for `/support/`.
   *
   * The same question the explainer item asks, deliberately word for word:
   * «Подкрепа на проекта» is a nominalisation — correct Bulgarian and nothing
   * anybody says — and it also frames the page as an appeal, which the copy
   * inside it is careful not to be. A reader who followed «Кой плаща за това?»
   * should land on a heading that answers it rather than one that renames it.
   */
  head: { bg: "Кой плаща за Вярно", en: "Who pays for Vyarno" },

  /** What the money is for: the answer to the heading, and the whole list. */
  body: {
    bg: "С дарения се плаща само адресът vyarno.bg. Сървърът е безплатен, а заплати, фирма и инвеститори няма.",
    en: "Donations pay for one thing, the address vyarno.bg. The server is free, and there are no salaries, no company and no investors.",
  },

  /** What a donation does not buy. Rule 4, said to the reader. */
  buysK: { bg: "Дарението не купува нищо", en: "A donation buys nothing" },
  buys: {
    bg: "Няма платена версия и никое число не зависи от това кой е дарил. Ако не дариш, за теб нищо не се променя.",
    en: "There is no paid version, and no figure depends on who gave. If you don't give, nothing changes for you.",
  },

  /** Heading of the platform list. */
  giveK: { bg: "Ако искаш да дариш", en: "If you want to give" },

  /**
   * Shown in place of the platform list while no account is open yet.
   *
   * It states the fact and stops. What to do instead is the section below,
   * which is on the page whether a channel is open or not — a reader who
   * arrives with no way to give should meet the same answer as one who
   * arrives with every channel open.
   */
  pending: {
    bg: "Каналите за дарение още не са отворени.",
    en: "The donation channels are not open yet.",
  },

  /**
   * Where the money is actually handled, which is not here.
   *
   * It repeats what the privacy notice says about a donor's data, in one
   * sentence, on the page where the decision is being made — the notice is
   * four documents away and this is the moment the answer matters. It links
   * there rather than restating the retention period, so the two cannot drift.
   */
  offsite: {
    bg: "Плаща се там, а не на този сайт. Номерът на картата ти не стига до нас. Платформата ни изпраща име или псевдоним, имейл, съобщение, сума и дата.",
    en: "You pay there and not on this site. Your card number never reaches us. The platform sends us a name or alias, an e-mail address, a message, the amount and the date.",
  },
  privacyK: { bg: "Какво правим с тези данни", en: "What we do with those details" },

  /**
   * The section that says money is not the top of the list, and means it.
   *
   * It stays on the page even while a channel is open, because it is true
   * either way and because a support page that offers exactly one thing to do
   * reads as a donation page. **The code is what is open here, never the
   * figures** — `docs/legal.md` §"Our own licence", and the same rule the
   * terms of use keep.
   */
  otherK: { bg: "По-полезно от пари", en: "More useful than money" },
  other: {
    bg: "Пиши ни, ако видиш сгрешено число. Кажи на някого, че сайтът съществува. Ако се занимаваш с програмиране, кодът е отворен и можеш да го поправиш.",
    en: "Write to us when you see a wrong figure. Tell someone the site exists. If you write software, the code is open and you can fix it.",
  },
  issuesK: { bg: "Съобщи за грешка в GitHub", en: "Report an error on GitHub" },
});
