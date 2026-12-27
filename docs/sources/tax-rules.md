# Child relief, lost working capacity and fees: `tax_rules.py`

Three questions a household files under. What a parent gets back for their children,
by the year the income was earned in; what comes off the tax on a salary with a
ТЕЛК decision of 50% or more; and what is left of the same money paid as a
salary, under a civil contract, or to somebody self-employed. There is no feed.
The sums are typed in `tax_rules.py`, and the payroll arm publishes them as
`payroll_tax_rules.json`. The reader's own sum is worked in their browser by
`site/src/lib/taxback.js`, `site/src/lib/contracts.js` and, for the salary,
`mirror.js#bgNetSalary`.

**Every line below was read on 2026-12-22 in the act or in its administrator's own
edition of it.** Calculators and press articles were never the source of a figure.

## Where each act was read

| Act | Address |
|---|---|
| ЗДБРБ 2026, ДВ бр. 69 от 31.07.2026 | [material 245041](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=245041) |
| ЗИД на ЗДДФЛ, ДВ бр. 110 от 8.12.2026, in force from 1.01.2027 | [material 247995](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=247995) |
| ЗДБРБ 2025, ДВ бр. 26 от 2025 | [material 233694](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=233694) |
| ЗДДФЛ as passed, ДВ бр. 95 от 24.11.2006 | [material 2858](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=2858) |
| ЗБДОО 2026 and 2027 | [244982](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=244982), [248405](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248405) |
| КСО, with every amendment to ДВ бр. 68 от 28.07.2026 | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/KCO-7.pdf) |
| Наредба за обществено осигуряване на самоосигуряващите се лица | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/NOOSLBGIRCHML.pdf) |
| КТ | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/KT-2.pdf) |
| ЗЗО | [НЗОК's page of acts](https://www.nhif.bg/bg/regulatory/laws) |

**ЗДДФЛ in one text could not be read.** ДВ prints amendments, and `nra.bg`,
`minfin.bg` and `lex.bg` refuse automated requests. Each article below was put
together from the act of 2006 and every act that amended it since, 77 issues,
listed in the head of the amending act of December 2026. The link beside a rule is
the amendment that set its present wording.

## Child relief: the sums

The relief comes off the year's taxable base, and the tax is 10% of the base, so
the money is a tenth of it.

| Income of | One child | Two | Three or more | A child with a disability of 50% or more | Provision |
|---|---|---|---|---|---|
| 2026 | 3 067,75 € | 6 135,50 € | 9 203,25 € | 6 135,50 € | ЗДБРБ 2026, § 3, ал. 1 and 2 |
| 2027 | 5 000 € | 10 000 € | 15 000 € | 12 000 € | ЗДДФЛ чл. 22в, ал. 1 and чл. 22г, ал. 1 |

ЗДБРБ 2026: «При ползване на данъчното облекчение за деца по чл. 22в … за 2026 г.
сумата, която се приспада от годишните данъчни основи по чл. 17 от същия закон, е
при: 1. едно ненавършило пълнолетие дете – в размер на 3 067,75 евро …». The act
prints euro. The sums are the 6 000, 12 000 and 18 000 lev of ЗДБРБ 2025, § 3 at
the fixed rate, which is the second reading `vyarno-pipeline audit` takes.

ЗИД на ЗДДФЛ: «1. В т. 1 думите „двеста лв.“ се заменят с „5000 евро“ … § 4. В чл.
22г, ал. 1 думите „2000 лв.“ се заменят с „12 000 евро“» and «§ 25. Законът влиза в
сила от 1 януари 2027 г.» **The higher sums are for income of 2027.** A proposal to
back-date them to 1 January 2026 was made on the 2027 budget and refused as
inadmissible (the budget committee's second-reading report of 8.12.2026).

Each act prints the same relief twice more, and the gate holds the three together:

| | One | Two | Three or more | Disability |
|---|---|---|---|---|
| 2026, off the monthly base through an employer (§ 3, ал. 4) | 255,65 | 511,29 | 766,94 | 511,29 |
| 2026, off a quarter's advance tax (§ 3, ал. 10) | 76,69 | 153,39 | 230,08 | 153,39 |
| 2027, off the monthly base (чл. 22г¹, ал. 1, т. 1) | 416,66 | 833,33 | 1 250 | 1 000 |
| 2027, off a quarter's advance tax (чл. 22г¹, ал. 1, т. 2) | 125 | 250 | 375 | 300 |

Four times 76,69 € is 306,76 €, and a tenth of 3 067,75 € is 306,78 €. That is the
act working its own example, and the page's figures reproduce every row of it.

## Child relief: the rules

| Rule | Article | In this wording since | The act's words |
|---|---|---|---|
| Up to the year's taxable base, so never over the year's tax | ЗДДФЛ чл. 22в, ал. 4 | ДВ бр. 98 от 2018 | «Данъчното облекчение се ползва до размера на сумата от годишните данъчни основи по чл. 17» |
| One parent a year; the other claims what is left over, by a return | the same | the same | «…при условие че другият родител … няма да ползва намалението за съответната данъчна година. Когато размерът на данъчното облекчение е по-висок от сумата на годишните данъчни основи по чл. 17, разликата може да се ползва от другия родител … чрез подаване на годишна данъчна декларация» |
| The same for parents who are divorced or never married: the one without custody claims if the other does not, or what is left over | чл. 22в, ал. 6, т. 1 and 2 | ДВ бр. 26 от 2025 | «…в случаите, в които не е налице сключен брак между родителите, при условие че другият родител няма да ползва данъчното облекчение за съответната данъчна година; когато другият родител не е ползвал данъчното облекчение в пълен размер, разликата може да се ползва по реда на ал. 4» |
| Counts for the year a child is born in and the year they turn 18 | чл. 22в, ал. 7 | ДВ бр. 17 от 2022 | «…включително за годината, в която детето е родено, навършило e пълнолетие или е починало» |
| No public debts under enforcement on the day the return is filed | чл. 23, ал. 2 | ДВ бр. 97 от 2016 | «…при условие че данъчно задълженото лице няма подлежащи на принудително изпълнение публични задължения към датата на подаване на годишната данъчна декларация» |
| Through the employer: papers from 30 November to 31 December | чл. 49, ал. 4 | ДВ бр. 95 от 2006 | «…в срок от 30 ноември до 31 декември на данъчната година следните документи» |
| Two declarations: the relief and the debts, or that a return will be filed | чл. 49, ал. 4, т. 6 and 8 | ДВ бр. 105 от 2014, бр. 97 от 2016 | «декларация по чл. 22в, ал. 8»; «писмена декларация, че … няма подлежащи на принудително изпълнение публични задължения или че за данъчната година ще подава годишна данъчна декларация» |
| The employer pays it by 31 January | чл. 49, ал. 6 | ДВ бр. 95 от 2006 | «работодателят до 31 януари на следващата година възстановява разликата на лицето» |
| Or by the yearly return, 10 January to 30 April | чл. 53, ал. 1 | ДВ бр. 98 от 2018 | «в ал. 1 думите „до 30 април“ се заменят с „от 10 януари до 30 април“» |
| Used by both for one child: each owes the tax back | чл. 22в, ал. 9 | ДВ бр. 26 от 2025 | «…всяко от лицата по ал. 3 дължи частта от данъка, съответстваща на размера на ползваното облекчение» |
| Not taken for an old debt once refunded | чл. 22в, ал. 10 | ДВ бр. 102 от 2022 | «Възстановената сума въз основа на данъчното облекчение не подлежи на принудително изпълнение» |

30 April 2027 is Good Friday and 31 January 2027 a Sunday. The page prints the
act's own day; the rule that moves a deadline off a holiday is ДОПК's, and it only
ever gives more time.

## Money paid for the child: ЗДДФЛ чл. 22ж

A second relief, on top of the first, from the income of 2027: what was paid that
year for the child's health, education, culture and sport comes off the same base,
up to 2 000 € for one child, 4 000 € for two and 6 000 € for three or more. It is
worth 10% of what was paid, so up to 200, 400 or 600 €. All of it is ДВ бр. 110 от
8.12.2026, § 6 and § 12.

| Rule | Article | The act's words |
|---|---|---|
| The most that comes off | чл. 22ж, ал. 1 | «приспадат … размера на извършените разходи, но не повече от: 1. 2000 евро – при едно ненавършило пълнолетие дете; 2. 4000 евро – при две …; 3. 6000 евро – при три и повече …» |
| Bought and paid for in the year | ал. 2, т. 4 | «закупени и платени през годината, за която се ползва облекчението» |
| A document that names the child, with proof of payment, both described in a declaration | ал. 2, т. 6 | «…придружен от документ за плащането му …, които трябва да бъдат описани в декларацията по ал. 7. В документа се посочва името на детето» |
| Never over the year's base, and one parent's, as with чл. 22в | ал. 4 | «до размера на сумата от годишните данъчни основи по чл. 17» |
| Which activities | ал. 10 | doctors, dentists, speech therapists and psychologists, nurseries; kindergarten, school, further lessons, university; culture and art; sport |
| A mixed bill counts only where the activity has a line of its own | ал. 11 | «Когато стойността на дейността по ал. 1 не е обособена, разходът не се признава» |
| Nothing somebody else paid or gave back | ал. 12 | «…възстановени или заплатени от трето лице, включително, но не само от здравноосигурителни фондове, от работодател …» |
| Through the employer too | чл. 49, ал. 4, т. 8 | «8. декларация по чл. 22ж, ал. 7, включително приложенията към нея» |

**The act prints the three sums once**, so the gate cannot hold them to a second
print of its own. The run finds them in the act's words, the gate wants the same
amount for each child and less than the relief that needs no paper, and the audit
reads them off the reasons to the government's bill
([№ 52-602-01-63 от 5.11.2026](https://www.parliament.bg/bills/52/52-602-01-63.rtf)):
«до 2000 евро при едно дете, до 4000 евро при две деца и до 6000 евро при три и
повече деца». The bill had no culture in it; the act does.

The page names the year whose bills count in the sentence that explains the relief,
because until 30 April a parent may be filing for the year before, whose lessons
bring nothing back.

## Child relief: left out

- **Which goods count under чл. 22ж.** Ал. 10, т. 5 says those directly meant for
  the activity and lists none, so the page names activities alone.
- **A supplier who is a related person** (чл. 22ж, ал. 2, т. 7): who that is stands
  in ДОПК, which was not opened.
- **Two or more children with a disability.** Чл. 22г, ал. 1 gives the sum «за
  отглеждане на дете» and does not say how it adds up.
- **An adult's own relief for lost working capacity, donations and pension
  contributions.** They
  come off the same base first, so a reader who uses them may have less tax left
  than the page works out.
- **Income outside a salary.** The relief covers it, and the page asks for one pay.

## Lost working capacity: ЗДДФЛ чл. 18

| Income of | Off the year's base, ал. 1 | Off the month's, ал. 2 | Worth a month | Act |
|---|---|---|---|---|
| 2008 to 2026 | 7 920 лв. (4 049,43 €) | 660 лв. (337,45 €) | 33,75 € | ДВ бр. 113 от 2007, § 8 |
| 2027 | 5 280 € | 440 € | 44 € | ДВ бр. 110 от 2026, § 1 |
| 2028 | 6 660 € | 555 € | 55,50 € | the same |
| 2029 and after | 8 100 € | 675 € | 67,50 € | the same |

**Who**: «лица с 50 и с над 50 на сто намалена работоспособност, определена с влязло
в сила решение на компетентен орган», the month the capacity was lost and the month
the decision runs out included. **How**: the employer takes it off each month's base
(чл. 42, ал. 2, т. 2) and again when closing the year, on a copy of the decision
(чл. 49, ал. 4, т. 1). `/salary/` works out the month, and its year is twelve of them.

The lev sums are converted at the fixed rate and rounded to the cent. The act prints
euro only from 2027.

**Left out**: a decision in force for part of a year. Ал. 1 gives the whole year's sum
to somebody whose decision began or ended in it, so the return may bring back more
than the months took off.

## A fee: the rules

| Rule | Article | The act's words |
|---|---|---|
| A quarter of the fee is expenses, with nothing to show for it | ЗДДФЛ чл. 29, ал. 1, ДВ бр. 113 от 2007 | «с 25 на сто за доходи от упражняване на свободна професия или възнаграждения по извънтрудови правоотношения» |
| A civil contract is insured for pension once a month reaches the minimum wage after expenses, with no other insurance that month | КСО чл. 4, ал. 3, т. 5 | «лицата, които полагат труд без трудово правоотношение и получават месечно възнаграждение, равно или над една минимална работна заплата, след намаляването му с разходите за дейността, ако не са осигурени на друго основание през съответния месец» |
| The contributions are on what is left after expenses | КСО чл. 6, ал. 4 | «…се определя след намаляването му с разходите за дейността» |
| They are split between the client and the person | КСО чл. 6, ал. 3; ЗЗО чл. 40, ал. 1, т. 3 | «Осигурителните вноски … за лицата по чл. 4, … ал. 3, т. 5 и 6 се разпределят между осигурителите и осигурените» |
| A salary covers everything, unemployment included | КСО чл. 4, ал. 1 | «Задължително осигурени за общо заболяване и майчинство, инвалидност поради общо заболяване, старост и смърт, трудова злополука и професионална болест и безработица» |
| A fee covers disability, old age and death | КСО чл. 4, ал. 3 | «Задължително осигурени за инвалидност поради общо заболяване за старост и за смърт са» |
| The self-employed pay it all, between a minimum and the ceiling | КСО чл. 6, ал. 8 | «…са за сметка на осигурените лица и се дължат авансово: върху месечен осигурителен доход между минималния и максималния месечен размер на дохода» |
| And settle once a year, on the year's income after expenses | КСО чл. 6, ал. 9 | «Окончателният размер на месечния осигурителен доход … не може да бъде по-малък от минималния месечен осигурителен доход и по-голям от максималния» |
| Sickness and maternity are their own choice | КСО чл. 4, ал. 4 | «Лицата по ал. 3, т. 1, 2 и 4 по свой избор могат да се осигуряват и за общо заболяване и майчинство» |
| The minimum: 620,20 € from 1.08.2026, 660 € in 2027 | ЗБДОО 2026 чл. 9, т. 2, б. „б“; ЗБДОО 2027 чл. 9, т. 2 | «минимален месечен размер на осигурителния доход за самоосигуряващите се лица – 660 евро» |
| Paid leave of 20 working days, for an employee | КТ чл. 155, ал. 1 and 4 | «Всеки работник или служител има право на платен годишен отпуск»; «не по-малко от 20 работни дни» |

The shares are `payroll.py`'s own, added over the funds a fee pays into: pension,
second pension and health. A civil contract takes 11,98% from the person and 15,82%
from the client. The self-employed pay 27,8%, or 31,3% with sickness and maternity,
which is НОИ's printed 14,8 + 5 and 18,3 + 5 with ЗБНЗОК's 8 for health.
Somebody born before 1960 pays the same total in one fund instead of two: КСО чл. 6
prints 11,02 and 8,78 for them, which is 8,22 + 2,8 and 6,58 + 2,2.

## A fee: the arithmetic

One amount, what the client or the employer pays in a month all told, becomes three.
Typed as a gross salary, it is what that gross costs, from the lowest ТЗПБ rate to
the highest, and each fee is worked at both ends:

- **Salary.** The gross that costs it, contributions and ТЗПБ included, then
  `mirror.js#bgNetSalary`. ТЗПБ depends on the employer's activity, so the answer is
  the span between the act's lowest and highest rate.
- **Civil contract.** The fee `F` with `F + 15,82% × 75% × F` equal to the amount,
  then 11,98% of 75% of it and 10% tax on what is left of the 75%.
- **Self-employed.** The amount is the fee. The contributions are on 75% of it,
  inside the minimum and the ceiling, and the tax is 10% of what is left of the 75%.

Contributions stop at the ceiling on all three and tax does not.

## A fee: left out

- **A civil contract under the minimum wage after expenses.** The client owes no
  pension contribution and the person pays their own health contribution on a base
  of its own (ЗЗО чл. 40, ал. 5), so the page says from which amount it can count.
- **Somebody insured elsewhere the same month**, a salary beside the fee most often:
  the threshold falls away and the ceiling is shared.
- **40% expenses**: authors' fees, crafts, lawyers and notaries. The page counts a
  quarter, which is everybody else, and says under the three that these keep more.
- **The minimum insurable income by occupation**, on the salary: said in words, as
  on `/salary/` ([`legislative.md`](./legislative.md) §"What the table leaves out").
- **ДДС**, and an uneven year: the self-employed settle on the year's average month.

## The year turns

Each table takes one entry, with the act's `idMat`, issue and words. The payroll arm
opens every act cited and refuses a sum that is not printed in it. An income year
is published until its return can no longer be filed, on the 30th of April after it.

**In June the articles are read again**, with the ones behind the benefits
([`benefits.md`](./benefits.md) §"The year turns"): ЗДДФЛ чл. 18, 22в, 22г, 22ж
and 29, КСО чл. 4 and 6 for the self-employed, КТ чл. 155 and ЗЗО. An amending act leaves
the words of the act cited here as they were, so the arm that opens it sees
nothing.
