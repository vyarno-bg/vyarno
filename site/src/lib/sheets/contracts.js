/**
 * `/honorar/` on one sheet: what one amount leaves under each of the three
 * contracts, and what each insures for, at the reader's sum and at the example's.
 */
import { COPY, t } from "../content.js";
import { euro, euroSpan, moneyExact, provisionText, yearText } from "../format.js";
import {
  CONTRACT_TERMS,
  EXAMPLE_AMOUNT,
  contractAnswers,
  contractReceipt,
  contractRules,
} from "../view/contracts.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/honorar/";

/**
 * The three in one shape: a figure with the rows under it, or the line that
 * stands in for it, which has no contract to insure anybody by.
 *
 * @param {ReturnType<typeof contractAnswers>} answers
 * @param {"gross"|"cost"} basis  the side the amount was typed on
 * @param {"bg"|"en"} lang
 */
export function contractsThree(answers, basis, lang) {
  if (!answers) return [];
  const { cost, salary, civil, self, selfWithSickness } = answers;
  const isGross = basis === "gross";
  const says = (copy, args) => t(copy, lang, args);
  const whole = (x) => euro(x, lang);
  /** One field of a contract, from the one end to the other. */
  const ends = (one, field) => euroSpan(one.low[field], one.high[field], lang);
  return [
    {
      key: "salary",
      name: says(COPY.ctrSalaryK),
      ends: salary.from ? null : [salary.low.onHand, salary.high.onHand],
      keep: salary.from ? null : ends(salary, "onHand"),
      stands: salary.from
        ? says(isGross ? COPY.ctrSalaryFromGross : COPY.ctrSalaryFrom, {
            from: moneyExact(salary.from, lang),
          })
        : "",
      leave: says(COPY.ctrLeaveYes, { n: CONTRACT_TERMS.leaveDays.days }),
      sick: says(COPY.ctrInsured),
      states: [says(COPY.ctrStatesK), salary.from ? null : ends(salary, "gross")],
      pension: salary.from ? null : ends(salary, "insuredOn"),
      jobless: says(COPY.ctrInsured),
      covers: says(COPY.ctrInsured),
      receipt: salary.from ? null : contractReceipt(cost.low, salary.high),
    },
    {
      key: "civil",
      name: says(COPY.ctrCivilK),
      ends: civil.from ? null : [civil.low.onHand, civil.high.onHand],
      keep: civil.from ? null : ends(civil, "onHand"),
      stands: civil.from
        ? says(isGross ? COPY.ctrCivilFromGross : COPY.ctrCivilFrom, { from: whole(civil.from) })
        : "",
      leave: says(COPY.ctrLeaveNo),
      sick: says(COPY.ctrNotInsured),
      states: [says(COPY.ctrStatesK), civil.from ? null : ends(civil, "gross")],
      pension: civil.from ? null : ends(civil, "insuredOn"),
      jobless: says(COPY.ctrNotInsured),
      covers: says(COPY.ctrNotInsured),
      receipt: civil.from ? null : contractReceipt(cost.low, civil.low),
    },
    {
      key: "self",
      name: says(COPY.ctrSelfK),
      ends: self.owed ? null : [self.low.onHand, self.high.onHand],
      keep: self.owed ? null : ends(self, "onHand"),
      stands: self.owed ? says(COPY.ctrSelfOwed, { owed: whole(self.owed) }) : "",
      leave: says(COPY.ctrLeaveNo),
      sick:
        selfWithSickness.low.onHand > 0
          ? says(COPY.ctrSickChoice, { net: ends(selfWithSickness, "onHand") })
          : says(COPY.ctrNotInsured),
      states: [says(COPY.ctrFeeK), euroSpan(cost.low, cost.high, lang)],
      pension: self.owed ? null : ends(self, "insuredOn"),
      jobless: says(COPY.ctrNotInsured),
      covers: says(selfWithSickness.low.onHand > 0 ? COPY.ctrSheetChoice : COPY.ctrNotInsured),
      receipt: self.owed ? null : contractReceipt(cost.low, self.low),
    },
  ];
}

/**
 * @param {object} a
 * @param {ReturnType<typeof contractAnswers>} a.answers
 * @param {number} a.amount
 * @param {"gross"|"cost"} a.basis  which of the two `amount` is
 * @param {boolean} a.example
 * @param {ReturnType<typeof contractRules>} a.law
 * @param {object} a.rules  data.taxRules, for the acts it names
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null} null where no contract
 *   leaves anything of so small a sum
 */
export function contractsSheet({ answers, amount, basis, example, law, rules }, lang) {
  const three = contractsThree(answers, basis, lang);
  const ends = three.flatMap((one) => one.ends ?? []);
  if (!ends.length) return null;
  const isGross = basis === "gross";
  const typed = moneyExact(amount, lang);
  // The digits are the same on either side of the switch, and the sum is not.
  const sum = isGross ? t(COPY.ctrSheetGross, lang, { sum: typed }) : typed;
  const { cost } = answers;
  return sheetOf({
    path: PATH,
    lang,
    title: t(COPY.ctrSheetTitle, lang, { sum }),
    example,
    value: euroSpan(Math.min(...ends), Math.max(...ends), lang),
    says: t(COPY.ctrSheetSays, lang),
    asked: linesOf(isGross && [t(COPY.ctrSheetSalary, lang), typed], [
      t(COPY.ctrSheetCost, lang),
      isGross ? euroSpan(cost.low, cost.high, lang) : typed,
    ]),
    lines: three.flatMap((one) =>
      one.keep
        ? [
            [one.name, one.keep, true],
            [t(COPY.ctrPensionK, lang), t(COPY.ctrPensionOn, lang, { base: one.pension })],
            [t(COPY.ctrSheetCovers, lang), one.covers],
          ]
        : [[one.name, t(COPY.ctrSheetNone, lang), true]]
    ),
    note: t(COPY.ctrAssumeCosts, lang),
    sources: [
      t(COPY.sheetLaw, lang, {
        y: yearText(law.year),
        acts: [law.amountsSource, ...(rules.sources ?? [])]
          .filter(Boolean)
          .map((act) => provisionText(act.provision, lang))
          .join("; "),
      }),
    ],
    label: t(isGross ? COPY.ctrKeptGross : COPY.ctrKept, lang, { sum: typed }),
  });
}

/**
 * What `/honorar/` sends: the round gross the page opens on, whichever side the
 * reader has the switch on, since that is what the link opens.
 *
 * @param {object|null} rules    data.taxRules
 * @param {object|null} payroll  data.payroll
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function contractsSent(rules, payroll, today, lang) {
  const law = contractRules({ rules, payroll, today });
  const answers = contractAnswers(EXAMPLE_AMOUNT, law, "gross");
  const three = contractsThree(answers, "gross", lang);
  if (!three.length || three.some((one) => !one.keep)) return null;
  const [salary, civil, self] = three.map((one) => one.keep);
  const cost = euroSpan(answers.cost.low, answers.cost.high, lang);
  const example = { answers, amount: EXAMPLE_AMOUNT, basis: "gross", example: true, law, rules };
  return sendable({
    path: PATH,
    lang,
    says: t(COPY.ctrSent, lang, { gross: euro(EXAMPLE_AMOUNT, lang), cost, salary, civil, self }),
    sheet: contractsSheet(example, lang),
  });
}
