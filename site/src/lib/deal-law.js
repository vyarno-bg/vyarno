/**
 * The law a property deal is priced by, as numbers with their act, their
 * article and the day each one starts to bind.
 *
 * A table rather than a payload because nothing upstream publishes it as
 * data: the tariffs are decrees printed in Държавен вестник, they change by
 * amendment rather than by release, and a connector would be a scraper of a
 * gazette for a dozen figures that move once in years. So the figures live
 * here, each beside the act it was read in and the day it was read, and
 * `view/deal.js#dealLawInForce` picks the rows that bind on the deal's date.
 * The words for each citation are `content.js#COPY` keys; this file holds
 * nothing a reader reads as prose.
 *
 * **Both tariffs were promulgated in leva and are kept in leva here.** ЗВЕРБ
 * чл. 11, ал. 2 deems every lev figure in an existing act a euro figure at the
 * official rate (чл. 12) rounded to the cent on the third decimal (чл. 13), and
 * neither decree has been restated in euro, so `mirror.js#bgnToEurCents` is
 * the statute's own conversion and the lev text stays the thing a reader can
 * check against the gazette.
 */

/** The day every figure below was read in the text it cites. */
export const DEAL_LAW_READ = "2026-12-20";

/**
 * ЗВЕРБ чл. 12, ал. 1: the rate «с всичките пет знака след десетичната
 * запетая», never rounded. Kept as the integer pair so the conversion is exact.
 */
export const BGN_PER_EUR = Object.freeze({ bgn: 195583, eur: 100000 });

/**
 * Тарифа за нотариалните такси към ЗННД, т. 8 (изм. ДВ, бр. 39 от 2009 г., в
 * сила от 1.07.2009 г.), in stotinki as printed. Each bracket is «… + X на сто
 * за горницата над Y лв.», so `overSt` is Y and the rate applies to the excess
 * only. `rateMilli` is the percentage in thousandths, so the arithmetic stays
 * in integers.
 */
export const NOTARY_TARIFF = Object.freeze({
  from: "2009-07-01",
  url: "https://www.notary-chamber.bg/sites/default/files/tarifa_za_notarialnite_taksi_km_zakona_za_notariusite_i_notarialnata_deynost.pdf",
  brackets: Object.freeze([
    Object.freeze({ overSt: 0, fixedSt: 3000, rateMilli: 0 }),
    Object.freeze({ overSt: 10000, fixedSt: 3000, rateMilli: 15 }),
    Object.freeze({ overSt: 100000, fixedSt: 4350, rateMilli: 13 }),
    Object.freeze({ overSt: 1000000, fixedSt: 16050, rateMilli: 8 }),
    Object.freeze({ overSt: 5000000, fixedSt: 48050, rateMilli: 5 }),
    Object.freeze({ overSt: 10000000, fixedSt: 73050, rateMilli: 2 }),
    Object.freeze({ overSt: 50000000, fixedSt: 153050, rateMilli: 1 }),
  ]),
  capSt: 600000,
});

/**
 * ЗННД, which says what the tariff is charged ON: чл. 96, ал. 3 and чл. 97,
 * ал. 3 take the higher of the price and the tax valuation, and чл. 97, ал. 1,
 * т. 7 takes a money claim at its nominal value, which is what a mortgage
 * secures. Read in the Notary Chamber's published text of the act.
 */
export const NOTARY_ACT = Object.freeze({
  url: "https://www.notary-chamber.bg/sites/default/files/znnd.pdf",
});

/**
 * Тарифа за държавните такси, събирани от Агенцията по вписванията, чл. 2,
 * ал. 1 (изм. ДВ, бр. 39 от 2009 г.; доп. ДВ, бр. 13 от 2014 г., в сила от
 * 14.02.2014 г.): 0,1 на сто «но не по-малко от 10 лв.».
 */
export const REGISTRY_TARIFF = Object.freeze({
  from: "2014-02-14",
  url: "https://www.registryagency.bg/media/filer_public/2026/08/01/tarifa_za_drzhavnite_taksi_sbirani_ot_agentsiia_po_vpisvaniiata.pdf",
  rateMilli: 1,
  minSt: 1000,
});

/** ЗДДС чл. 66, ал. 1, т. 1 (ДВ, бр. 63 от 2006 г.): the standard rate. */
export const VAT = Object.freeze({
  from: "2007-01-01",
  url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=2310",
  pct: 20,
});

/**
 * ЗМДТ чл. 47, ал. 2 (изм. ДВ, бр. 95 от 2009 г., в сила от 1.01.2010 г.): the
 * council sets the rate «от 0,1 до 3 на сто». The range is the law's; the
 * rate is each municipality's, and София's is the one read in a primary text
 * (Решение № 1036 на СОС от 18.12.2025, which restates чл. 35, ал. 2 of the
 * council's ordinance as 3 на сто from 1.01.2020).
 */
export const TRANSFER_TAX = Object.freeze({
  from: "2010-01-01",
  url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=27404",
  minPct: 0.1,
  maxPct: 3,
  sofia: Object.freeze({
    pct: 3,
    from: "2020-01-01",
    url: "https://council.sofia.bg/documents/d/guest/r-1036-2025",
  }),
});

/**
 * ЗМДТ чл. 47а (нов, ДВ, бр. 110 от 8.12.2026 г., в сила от 1.01.2027 г.): 23
 * на сто off the tax for a married couple under 30 with a child buying their
 * only home, on a base of at most 300 000 евро. Six conditions, all at once,
 * checked by the notary (ал. 2); `reliefCents` is in euro cents already,
 * because the act was written in euro.
 */
export const YOUNG_FAMILY_RELIEF = Object.freeze({
  from: "2027-01-01",
  url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248034",
  pct: 23,
  underAge: 30,
  maxBaseCents: 30000000,
});

/**
 * ЗДДФЛ on the seller. чл. 13, ал. 1, т. 1 exempts, within one tax year, one
 * home held «повече от три години» (б. „а“, изм. ДВ, бр. 95 от 2009 г., в сила
 * от 1.01.2010 г.) and up to two properties of any kind held «повече от 5
 * години» (б. „б“, ДВ, бр. 95 от 2006 г.). чл. 33, ал. 1 takes 10 на сто off the
 * gain as expenses (ДВ, бр. 95 от 2006 г.); чл. 48, ал. 1 taxes the rest at 10
 * на сто (изм. ДВ, бр. 113 от 2007 г., в сила от 1.01.2008 г.). чл. 13, ал. 1,
 * т. 26 exempts «имущество, придобито по наследство и завет» with no term and
 * no count: as promulgated in ДВ, бр. 95 от 2006 г., and unchanged in the text
 * consolidated to ДВ, бр. 110 от 2026 г.
 */
export const SALE_INCOME_TAX = Object.freeze({
  from: "2010-01-01",
  url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=27405",
  originalUrl: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=2858",
  rateUrl: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=4611",
  ratePct: 10,
  expensesPct: 10,
  homeYears: 3,
  homesPerYear: 1,
  anyYears: 5,
  anyPerYear: 2,
});

/**
 * ЗВЕРБ, обн. ДВ, бр. 70 от 20.08.2024 г.: чл. 11, ал. 2 and чл. 12–13, the
 * rule both lev tariffs are read through. Read in the consolidated text a
 * court publishes (amendments to ДВ, бр. 115 от 30.12.2025 г.), because the
 * gazette's own copy of the 2024 act was not found by its address.
 */
export const EURO_ACT = Object.freeze({
  from: "2026-01-01",
  url: "https://elhovo-rs.justice.bg/upload/136279/%D0%97%D0%B0%D0%BA%D0%BE%D0%BD%20%D0%B7%D0%B0%20%D0%B2%D1%8A%D0%B2%D0%B5%D0%B6%D0%B4%D0%B0%D0%BD%D0%B5%20%D0%BD%D0%B0%20%D0%B5%D0%B2%D1%80%D0%BE%D1%82%D0%BE%20%D0%B2%20%D0%A0%D0%91.pdf",
});
