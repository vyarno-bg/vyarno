# Benefits law: `benefits.py`

What НОИ pay for sick leave, maternity and unemployment, and what the employer
pays before that. There is no feed. The percentages, day counts and waiting
periods are КСО's, four amounts are the year's ЗБДОО's, and
`benefits.py#BG_BENEFITS_TABLE` is the one place they are typed. The payroll arm
publishes them as `payroll_benefits.json`; the reader's own sum is worked in
their browser by `site/src/lib/benefits.js`.

**Every line below was read on 2026-12-22 in the act or in НОИ's consolidated
edition of it.** Calculators and press articles led to an article to open and
were never the source of a figure.

## Where each act was read

| Act | Address |
|---|---|
| КСО, with every amendment to ДВ бр. 68 от 28.07.2026 | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/KCO-7.pdf), linked from НОИ's «Кодекси» page |
| НПОПДОО, how sick leave and maternity are worked out | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/NPOPDOO.pdf) |
| НОИПОБ, how unemployment benefit is worked out | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/NOIPOB.pdf) |
| КТ чл. 154, the holidays | [НОИ's edition](https://www.nssi.bg/wp-content/uploads/KT-2.pdf) |
| ЗБДОО 2027, ДВ бр. 115 от 22.12.2026 | [material 248405](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248405) |
| ЗБДОО 2026, ДВ бр. 68 от 28.07.2026 | [material 244982](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=244982) |
| ЗБДОО 2025, ДВ бр. 25 от 25.03.2025 | [material 233617](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=233617) |
| ЗБДОО 2024, ДВ бр. 106 от 22.12.2023 | [material 202043](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=202043) |
| ЗДДФЛ, ДВ бр. 95 от 24.11.2006 | [material 2858](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=2858) |
| Решение на МС от 19.11.2025, two days off | [gov.bg](https://www.gov.bg/bg/prestsentar/zasedaniya-na-ms/dneven-red-na-zasedanie-na-ministerskiya-savet-na-19-11-2025-g) |

The page links НОИ's own page on each benefit and names the article, because ДВ
prints amendments and never the code as it stands.

## Sick leave, an ordinary illness

| Rule | Article | In this wording since | The act's words |
|---|---|---|---|
| 6 months insured, not asked of anyone under 18 | КСО чл. 40, ал. 1 | 1.01.2011 | «…ако имат най-малко 6 месеца осигурителен стаж като осигурени за този риск» |
| The first 2 working days, 70%, the employer | КСО чл. 40, ал. 5 | 1.01.2024 | «Осигурителят изплаща на осигуреното лице за първите два работни дни от временната неработоспособност 70 на сто от среднодневното брутно възнаграждение за месеца, в който е настъпила временната неработоспособност, но не по-малко от 70 на сто от среднодневното уговорено възнаграждение» |
| 80% of the average over 18 months | КСО чл. 41, ал. 1 | 1.01.2012 | «…в размер 80 на сто … от среднодневното брутно трудово възнаграждение или среднодневния осигурителен доход … за периода от 18 календарни месеца, предхождащи месеца на настъпване на неработоспособността» |
| Never over the average net pay of the same months | КСО чл. 41, ал. 1 | 1.01.2012 | «…не може да надвишава среднодневното нетно възнаграждение за периода, от който е изчислено обезщетението» |
| Each month counts up to its own insurance ceiling | КСО чл. 41, ал. 4; НПОПДОО чл. 31, ал. 2 | 1.07.2018 | «…не може да бъде по-голям от максималния месечен размер на осигурителния доход … за всеки месец от периода» |
| Divided by the calendar's working days | НПОПДОО чл. 31, ал. 3 | 1.07.2018 | «…се раздели на общия брой на работните дни по календар за същия период» |
| A month's net is pay less contributions and tax, up to the ceiling | НПОПДОО чл. 32, ал. 1 | 1.07.2018 | «…се намали с определените със закон задължителни осигурителни вноски за сметка на лицата и с данъците … и не може да бъде повече от максималния месечен осигурителен доход» |
| Paid for the working days in the leave | НПОПДОО чл. 33 | 1.07.2018 | «…се изплаща за определените за лицето работни дни, включени в периода на временната неработоспособност» |
| Until recovery or an established disability | КСО чл. 42, ал. 1 | | «…до възстановяване на работоспособността или до установяване на инвалидност» |

## Maternity

| Rule | Article | In this wording since | The act's words |
|---|---|---|---|
| 12 months insured | КСО чл. 48а | 1.01.2009 | «…ако имат 12 месеца осигурителен стаж като осигурени за този риск» |
| 90% of the average over 24 months, between the minimum daily wage and the average net pay | КСО чл. 49, ал. 1 | 1.01.2015 | «…в размер на 90 на сто … за периода от 24 календарни месеца … не може да бъде по-голямо от среднодневното нетно възнаграждение за периода, от който е изчислено обезщетението, и по-малко от минималната дневна работна заплата, установена за страната» |
| 410 calendar days, 45 of them before the birth | КСО чл. 50, ал. 1 | 1.01.2009 | «…за срок 410 дни, от които 45 дни преди раждането» |
| The father, up to 15 days, after 6 months insured | КСО чл. 50, ал. 6 | 1.08.2022 | «…в размера, определен по реда на чл. 49, за срок до 15 дни … когато има 6 месеца осигурителен стаж» |
| Either parent, from the child's sixth month to the end of the 410 days, after 12 months insured | КСО чл. 50, ал. 7 and чл. 48а | 1.07.2018 | «…след навършване на 6-месечна възраст на детето за остатъка до 410 дни … ако отговаря на условията по чл. 48а» |
| Half, when the mother goes back to work early | КСО чл. 50а, ал. 1 and чл. 54, ал. 1 | 1.07.2018 | «…в размер 50 на сто от обезщетението по чл. 49» |
| Three quarters of it from 2027 | ЗБДОО 2027 § 5, т. 5 and 7 | 1.01.2027 | «В чл. 50а, ал. 1 … думите „50 на сто“ се заменят със „75 на сто“» |
| Then a fixed monthly amount until the child is two | КСО чл. 53, ал. 1; ЗБДОО 2026 чл. 12 | 1.01.2026 | «…за 2026 г. – 398,81 евро» |
| The amount for 2027 | ЗБДОО 2027 чл. 12 | 1.01.2027 | «…за 2027 г. – 450 евро» |
| It stops when the child goes to a nursery while the parent is on leave | КСО чл. 53, ал. 4 | 1.07.2025 | «…не се изплаща … при настаняване на детето … в детско заведение, включително и детски ясли» |
| What is kept on an early return is of the benefit that was running | КСО чл. 50а, ал. 1 and чл. 54, ал. 1 | 1.07.2018 | «…от обезщетението по чл. 49», and after the 410 days «…от обезщетението по чл. 53» |

**The floor beats the cap.** For pay near the minimum wage the net cap falls
under the minimum daily wage and ал. 1 names both. A floor that lost there would
never bind, and both official readings keep it: the Commission's guide of July
2026 («cannot be less than the minimum monthly wage, which is € 620.20 for
2026») and MISSOC's table for Bulgaria at 1.1.2026 («cannot be lower than the
statutory minimum wage»). The same sources are why a month is held to the
monthly minimum wage and not to a day of it.

## Unemployment

| Rule | Article | In this wording since | The act's words |
|---|---|---|---|
| 12 months insured of the last 18 | КСО чл. 54а, ал. 1 | 1.01.2018 | «…най-малко 12 месеца през последните 18 месеца преди прекратяване на осигуряването» |
| From the day the insurance ended, if registered in 7 working days and claimed in 3 months | КСО чл. 54а, ал. 4 | 1.01.2011 | «…в тримесечен срок от тази дата; … в срок 7 работни дни от тази дата» |
| Later than that it is paid from the later of the two, for the period less the delay | КСО чл. 54а, ал. 5 and 6 | 1.01.2013 | «…се изплаща от датата на заявлението … период, намален със закъснението» |
| 60% of the average over 24 months, between the year's two limits | КСО чл. 54б, ал. 1 | 1.01.2018 | «…в размер 60 на сто от среднодневното възнаграждение … за последните 24 календарни месеца, предхождащи месеца на прекратяване на осигуряването, и не може да бъде по-малко от минималния и по-голямо от максималния дневен размер» |
| 9,21 € and 54,78 € a day | ЗБДОО 2026 чл. 11 | 1.01.2026 | «дневен минимален размер … – 9,21 евро; … дневен максимален размер … – 54,78 евро» |
| 13,00 € and 60,76 € a day | ЗБДОО 2027 чл. 11 | 1.01.2027 | «дневен минимален размер … – 13,00 евро; … дневен максимален размер … – 60,76 евро» |
| A month is the daily amount times its working days | КСО чл. 54б, ал. 5 | 1.01.2009 | «…се умножи по броя на работните дни в месеца, за който се отнася» |
| 4, 6, 8, 10 or 12 months, for up to 3, 7, 11, 15 and over 15 years insured since 2002 | КСО чл. 54в, ал. 1 | 1.01.2018 | the table in the article |
| Resignation, mutual consent, an agreed payment to leave, or dismissal for fault: the minimum, for 4 months | КСО чл. 54б, ал. 3 | 5.01.2024 | «…прекратени по тяхно желание или с тяхно съгласие, или поради виновното им поведение, на основание чл. 325, т. 1 и 2, чл. 326, 330 и 331 от Кодекса на труда … получават минималния размер … за срок 4 месеца» |
| **Not** leaving without notice because the pay was late: чл. 327 is not in that list | КТ чл. 327, ал. 1, т. 2 | 30.07.2010 | «…може да прекрати трудовия договор писмено, без предизвестие, когато … работодателят забави изплащането на трудовото възнаграждение» |
| The same after a benefit in the last three years | КСО чл. 54б, ал. 4 | 1.01.2002 | «…преди изтичането на три години от предходно упражняване на правото … получават минималния размер на обезщетението за срок 4 месеца» |

## What reaches the reader's account

НОИ's money comes without deductions: ЗДДФЛ чл. 13, ал. 1, т. 6 and 15 leave it
out of the taxable income, and MISSOC's table for 1.1.2026 has no tax and no
contributions on any of the three.

**The employer's two days owe contributions and no tax**, so the page can print
both payers' sums on hand and add them.

| Rule | Article | The act's words |
|---|---|---|
| No income tax | ЗДДФЛ чл. 24, ал. 2, т. 14 | «обезщетенията и помощите по част първа от Кодекса за социално осигуряване» ([ДВ бр. 95 от 2006](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=2858)), «включително изплатените на основание чл. 40, ал. 4 от същия кодекс» ([бр. 113 от 2007](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=4611), § 14); that ал. 4 has been ал. 5 since [бр. 100 от 2010](https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=41853), § 54 |
| Contributions, up to the month's ceiling | НЕВДПОВ чл. 3, ал. 1, [НОИ's edition](https://www.nssi.bg/wp-content/uploads/NEVDPOV.pdf); ЗЗО чл. 40, ал. 1, т. 5 for health | «Осигурителният доход включва всички доходи и възнаграждения, включително възнагражденията по чл. 40, ал. 5 от Кодекса за социално осигуряване» |

No later act in ДВ touches т. 14. For pay under the ceiling the sum is exact. Over
it, what is insured of the two days is what the days worked leave under the
ceiling, and the note is taken to end in the month it began. **Not counted**: those
contributions also lower the tax on the rest of the month's pay, by a tenth of
them, about a euro on 1 000 €.

## The arithmetic

For each month of the average, `pay_steps` gives the ceiling, the personal share
and the tax, and `working_days_by_month` the days, from the year of the first
step or three years back, whichever is later. With `D` their sum:

- sick: `min(80% × Σ min(pay, ceiling) ÷ D, Σ min(net, ceiling) ÷ D)`, four
  decimals, times the working days after the second, to the cent, beside the
  employer's two at 70% less the personal contributions on them;
- maternity: the same with 90% and 24 months, then not under the minimum wage;
- unemployment: `Σ min(pay, ceiling) ÷ D` to the cent, 60% of it to the cent,
  held between the year's limits, times the month's working days.

A month's benefit is stated for the average month of the same window, `D ÷ 24`
working days, because НОИ pay 18 working days in one month and 23 in another.

**Below the ceiling, net pay is 77,598% of gross, so the net cap binds** before
80% and before 90%. That is why sick leave past the second day and the first
410 days of maternity come to the reader's usual take-home pay.

## What НОИ worked out themselves

| Whose calculation | What it shows | Ours |
|---|---|---|
| АС София-град, [решение № 37462 от 13.11.2025](https://search-sofia-adms-g.justice.bg/Acts/GetActContent?BlobID=be325608-01d5-41b1-ae0f-e5c59cba210b), quoting НОИ | Unemployment: 29 787,46 лв. over 499 working days, 59,69 a day, 60% is 35,81 | the same, the 499 days included |
| АС Пловдив, [дело 855 от 2021](https://legalacts.justice.bg/GetActContent/ECLI:BG:AD718:2021:20210700855.001), НОИ's transfers | Fourteen sick-leave payments: 39,852, 40,3696, 40,8735 and 41,7884 a day by the days in each period | the same to the cent, and the same days |
| НОИ's handbook for a first job, 16.11.2026 | 1 000 € gross: contributions 137,80, tax 86,22, net 775,98 | the same |
| The Commission's [guide to social security in Bulgaria](https://ec.europa.eu/social/BlobServlet?docId=13741&langId=en), July 2026 | 1 000 €, 21 working days, five of sick leave: 47,60 a day, the employer 33,30 a day | 47,62 and 33,33: the guide rounds to ten cents |

**One official figure is not reproduced, and the act is why.** The Commission's
example goes on to pay НОИ's three days at 80%, 114,24 €. The cap in чл. 41, ал.
1, which the guide states in its next sentence, holds them to the net of the same
pay: 775,98 ÷ 21 a day, 110,85 €. The page follows the act.

## The ceilings behind an average

3 750 лв. from 1.01.2024 (ЗБДОО 2024 чл. 9, т. 3) and again to 31.03.2025 (ЗБДОО
2025 чл. 9, т. 1), 4 130 лв. from 1.04.2025 (т. 2), then `BG_PAYROLL_TABLE`. The
personal share is 13,78% throughout: КСО чл. 6 reads the same in НОИ's editions
of April 2024 and of July 2026. The two past acts are not opened by a refresh, so
their citations are published with no link.

## The working days

КТ чл. 154, ал. 1 lists the holidays; ал. 2 moves one that falls on a weekend to
the next working day, the Easter days excepted; ал. 3 lets the Council of
Ministers declare a day off once. It did for 31.12.2025 and 2.01.2026, and
`ONE_OFF_DAYS_OFF` carries both. КТ calls the moved holidays and the declared
days by one word, «неприсъствени», so both are left out of the count. **A new
decision under ал. 3 is a new row there**, and nothing fetches one:
`release_calendar.py#HAND_READ` asks a person to look before each new year.

## The year turns

`build_benefits_payload` publishes a printed year as `next`, and the page takes it
up by the reader's own date (`view/benefits.js#caseDay`). From two weeks before 1
January it works out a case that begins in January, by the new amounts, and says
from which day they apply; from 1 January that line goes. The two weeks are
`view/payroll.js#SHOWN_AHEAD_DAYS`, the same as for pay.

A case is worked out under the law of the month it begins in, and the page names
that month, and the year beside each limit on unemployment. **No act read here
says whether a benefit already being paid moves to the new year's limits, so the
page claims nothing about it.** The month until the child is two goes by the
calendar instead: чл. 12 sets it for a year, and a leave that begins now reaches
it only in a later one, so the page says the law sets it again.

`effective_to` is the last day an entry's amounts are the year's. After it, and
until there is a new entry, the page says which year its amounts are for.
`test_benefits.py` fails as soon as `BG_PAYROLL_TABLE` has a year this table does
not, so the two are entered together, in the January entry
([`legislative.md`](./legislative.md) §"The January entry"). One new entry in
`BG_BENEFITS_TABLE`, as 2027's was read out of the act on the day it was printed:

1. Read the act's closing provisions for amendments to КСО чл. 40–54в. A rate or
   a day count that moved is a new rules block, with its words in the test beside
   `test_going_back_to_work_early_pays_three_quarters_from_2027`.
2. `effective_from`, `effective_to`, `effective_year`.
3. `amounts`: `unemployment_day_min_eur` and `unemployment_day_max_eur` (чл. 11),
   `child_care_month_eur` (чл. 12).
4. `act`: `dv_material_id`, `provision`, `gazette_issue`, `gazette_date`, and
   `quote`, the passage that prints the amounts.

The ceiling on insurable income is `BG_PAYROLL_TABLE`'s and is not typed twice.

**In June the articles in the tables above are read again.** The payroll arm
opens the act each figure cites, and an act once printed never changes, so one
that amends it says nothing here. `freshness-check.yml` asks from the day in
`release_calendar.py#HAND_READ`. НОИ's editions list every amendment they carry
at their head, which says whether there is anything to read.

## Left out, and why

- **What the employer owes at the end of a contract**, for redundancy (КТ чл.
  222) and for unused leave (чл. 224). Bulgarian calls those обезщетения too, so
  the unemployment case says they are apart.
- **Anyone but an employee on an employment contract, full time, five days a
  week.** The self-insured choose their own base, civil servants pay another
  personal share, and shifts are paid by the hour (НПОПДОО чл. 34).
- **Pay under the minimum wage.** It is part-time pay, and how чл. 49's floor
  applies to a shorter day is in no act read here.
- **Pay that changed.** НОИ average what was earned, month by month; the page
  assumes one pay throughout and says so.
- **Months on sick leave, on unpaid leave or uninsured inside the average.**
  КСО чл. 41, ал. 2 and 3 give them another base.
- **Accidents at work.** 90% with no waiting period (чл. 40, ал. 2; чл. 41, ал.
  1), with a procedure of their own.
- **A second child during the first one's leave**, where the earlier benefit
  stands if it was better (чл. 49, ал. 2).
