/**
 * What a page may send, and the sheet a result is put on — `src/lib/view/sheet.js`.
 *
 * The guarantee is in a signature: a `…Sent` takes payloads, a day, a tab and a
 * language, so there is nothing for a caller to pass a reader's figure as.
 * Whether a page passes one all the same is a question about pixels and bytes,
 * and `verify_render_sheet.mjs` presses the button to find out.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { COPY } from "../src/lib/content.js";
import { MESSAGE_MAX, linesOf, sendable, sheetOf } from "../src/lib/view/sheet.js";
import { contractsSheet } from "../src/lib/sheets/contracts.js";
import { dealSheet } from "../src/lib/sheets/deal.js";
import { figureSent } from "../src/lib/sheets/figure.js";
import { cityRoster } from "../src/lib/view/city.js";
import { contractAnswers, contractRules } from "../src/lib/view/contracts.js";
import { buyerPanel, sellerPanel } from "../src/lib/view/deal.js";
import { blankComments } from "./live-copy.mjs";
import { readPayloads } from "./prerender.mjs";
import { SENDING, sentFrom } from "./sent-examples.mjs";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const read = (...parts) => blankComments(readFileSync(join(SRC, ...parts), "utf8"));
const files = (dir, ending) => readdirSync(join(SRC, dir)).filter((name) => name.endsWith(ending));

/** What a `…Sent` may be handed, and all of it is published or the page's own. */
const PUBLISHED = {
  basis: "the published rate and БНБ's limits (`view/credit.js#creditLoanBasis`)",
  benefits: "the payload",
  card: "a published figure, out of the payloads (`view/card.js`)",
  headline: "the payload",
  home: "the average home, as `scripts/loan-example.mjs` reads it",
  housing: "the average sale, off two payloads (`view/market.js#newestHousing`)",
  lang: "the language",
  payloads: "the page's payloads",
  payroll: "the payload, before a reader's own relief is put in it",
  rules: "the payload",
  sectorSalary: "the payload",
  share: "`/` alone: the closed list of `view/share.js`, which `verify_view_share.mjs` holds",
  side: "buying or selling, which are two addresses of `/sdelka/`",
  tab: "which of the three cases of `/obezshteteniya/` is open, each an address too",
  today: "the day",
  year: "a year of the published index, which `/inflacia/` is linked to by",
};

test("what a page sends takes nothing a reader typed", () => {
  // Read off the directory, so a page's function is held on the day it lands.
  const sent = files("lib/sheets", ".js").flatMap((file) =>
    [
      ...read("lib", "sheets", file).matchAll(
        /export (?:function|const) (\w+Sent)\b[^(]*\(([^)]*)\)/g
      ),
    ].map(([, name, args]) => [`${file}#${name}`, args.split(",").map((arg) => arg.trim())])
  );
  assert.ok(sent.length, "no `…Sent` found, so nothing here was checked");
  for (const [name, args] of sent) {
    const unknown = args.filter((arg) => arg && !(arg in PUBLISHED));
    assert.deepEqual(
      unknown,
      [],
      `${name} takes ${unknown.join(", ")}. If that is published, name it in PUBLISHED; if a ` +
        "reader typed it, it may not be sent (docs/principles.md P2)."
    );
  }
});

test("one component sends, and no other file knows how", () => {
  // The share sheet and the chats, by what their addresses open on. A second
  // caller is a second place to check what goes, and this page's tests press one.
  const ways =
    /navigator\s*\.\s*share\b|viber:|facebook\.com\/sharer|wa\.me|api\.whatsapp|t\.me\/share|["'`]mailto:\?/;
  const all = ["", "lib", "lib/view", "lib/sheets", "components"].flatMap((dir) =>
    [...files(dir, ".js"), ...files(dir, ".svelte")].map((name) => join(dir, name))
  );
  const senders = all.filter((file) => ways.test(read(file)));
  assert.deepEqual(senders, [join("lib", "Send.svelte")]);
});

test("every page that has a result sends one, and its message is read whole", async () => {
  const payloads = await readPayloads();
  const day = payloads.cityPrice.as_of;
  // Off the directory, so that a page's file added there is called here.
  const calls = readFileSync(new URL("./sent-examples.mjs", import.meta.url), "utf8");
  const uncalled = files("lib/sheets", ".js").filter((f) => !calls.includes(`/sheets/${f}"`));
  assert.deepEqual(uncalled, [], "nothing here reads what they send");
  for (const lang of ["bg", "en"]) {
    for (const name of SENDING) {
      const out = sentFrom(name, payloads, day, lang);
      assert.ok(out.length, `${name} has nothing to send`);
      for (const { message, url, sheet } of out) {
        const { pathname } = new URL(url);
        assert.ok(message.length <= MESSAGE_MAX, `${message.length} characters: ${message}`);
        assert.ok(message.endsWith(` ${url}`), message);
        assert.equal(pathname.startsWith("/en/"), lang === "en", `${name}, ${lang}: ${url}`);
        // On the picture there is no link to press, so it says whose figures
        // these are and where to check them. имот.bg's go as words alone.
        if (!sheet) {
          assert.match(message, /имот\.bg|imot\.bg/, message);
          continue;
        }
        assert.ok(sheet.sources.length && sheet.value, `${name}: ${JSON.stringify(sheet)}`);
        assert.equal(new URL(`https://${sheet.address}`).host, "vyarno.bg", sheet.address);
      }
    }
  }
});

test("a figure sent off its page says whose it is", async () => {
  // Its page is about Bulgaria and says so once, over all of them. In a chat
  // «Инфлация +6,0%» is anybody's.
  const payloads = await readPayloads();
  const cities = cityRoster(payloads.cityPrice).rows;
  const places = {
    bg: ["Българи", "в ЕС", "спрямо ЕС", ...cities.map((c) => c.bgName)],
    en: ["Bulgaria", "the EU", ...cities.map((c) => c.enName)],
  };
  for (const [lang, names] of Object.entries(places)) {
    for (const page of ["calendar", "market", "how", "europe", "prices", "city"]) {
      for (const { says, sheet } of sentFrom(page, payloads, payloads.cityPrice.as_of, lang)) {
        for (const text of [says, sheet && `${sheet.title} ${sheet.says}`].filter(Boolean))
          assert.ok(
            names.some((name) => text.includes(name)),
            `${page}, ${lang}: whose is «${text}»?`
          );
      }
    }
  }
});

test("a figure whose name a release made longer still goes with its address whole", () => {
  const pair = (text) => ({ bg: text, en: text });
  const card = {
    name: pair("Име".repeat(30)),
    value: pair("6,0%"),
    what: pair("дума ".repeat(12).trim()),
    when: pair("ноември 2026 г."),
    href: "/evropa/#inflation",
    from: { who: COPY.srcEurostat },
  };
  const { message, sheet } = figureSent(card, "bg");
  assert.ok(message.length <= MESSAGE_MAX, message);
  assert.ok(message.endsWith("https://vyarno.bg/evropa/#inflation"));
  assert.ok(message.includes("6,0%") && !message.includes("дума"), message);
  assert.ok(sheet.says.includes("дума"), "the picture has the room to say what it counts");
});

test("what saves the reader's own result cannot reach what sends", () => {
  // The reader's own sheet is drawn by `Keep.svelte`, so nothing it is built of
  // may lead to the component that sends, or make a request.
  const reach = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, next] of read("lib", file).matchAll(/from "\.\/([\w./-]+\.(?:js|svelte))"/g)) {
      reach(next, seen);
    }
    return seen;
  };
  const built = [...reach("Keep.svelte")].filter((file) => !file.startsWith("view/"));
  assert.ok(built.includes("photo.js") && built.includes("saved.js"), built.join(", "));
  assert.ok(!built.includes("Send.svelte"), "Keep.svelte can reach Send.svelte");
  for (const file of built) {
    assert.doesNotMatch(read("lib", file), /fetch\(|sendBeacon|XMLHttpRequest|WebSocket/, file);
  }
});

test("an example goes out with its page's address, in the reader's language", () => {
  const what = {
    path: "/credit/",
    says: "Изречение.",
    sheet: { title: "Въпрос", value: "1 €", says: "", sources: [] },
  };
  for (const [lang, address] of [
    ["bg", "vyarno.bg/credit/"],
    ["en", "vyarno.bg/en/credit/"],
  ]) {
    const out = sendable({ ...what, lang });
    assert.equal(out.url, `https://${address}`);
    assert.equal(out.message, `Изречение. https://${address}`);
    assert.equal(out.sheet.address, address);
    assert.equal(out.file, "vyarno-credit");
    assert.equal(sheetOf({ path: "/credit/", lang, ...what.sheet }).address, address);
  }
  const opened = sendable({ ...what, lang: "bg", hash: "#2005" });
  assert.equal(opened.url, "https://vyarno.bg/credit/#2005");
  assert.equal(opened.sheet.address, "vyarno.bg/credit/", "a picture carries a page to type");
  const front = sendable({ ...what, path: "/", lang: "bg" });
  assert.deepEqual([front.file, front.sheet.address], ["vyarno", "vyarno.bg"]);
  assert.ok(MESSAGE_MAX <= 200, "Viber cuts a longer one, and the address goes with it");
});

test("a line a page has no figure for is not drawn", () => {
  const row = ["Кредит", "1 €"];
  assert.deepEqual(linesOf(null, row, false, undefined), [row]);
});

test("a sheet says which side of the payslip its amount is", async () => {
  const { taxRules: rules, payroll, cityPrice } = await readPayloads();
  const law = contractRules({ rules, payroll, today: cityPrice.as_of });
  for (const lang of ["bg", "en"]) {
    const [gross, cost] = ["gross", "cost"].map((basis) => {
      const answers = contractAnswers(1700, law, basis);
      return contractsSheet({ answers, amount: 1700, basis, example: false, law, rules }, lang);
    });
    const word = lang === "bg" ? /бруто/ : /gross/;
    for (const at of ["title", "label"]) {
      assert.match(gross[at], word);
      assert.doesNotMatch(cost[at], word);
    }
    // What the company pays is the reader's own figure or a span worked out from it.
    assert.deepEqual(
      [gross, cost].map((sheet) => sheet.asked.length),
      [2, 1]
    );
    assert.notEqual(gross.asked[1][1], cost.asked[0][1]);
    assert.notEqual(gross.value, cost.value);
  }
});

test("a deal's sheet says whether a broker is in its sum", () => {
  const day = "2026-12-28";
  const buying = { price: 150000, transferPct: 3, withLoan: false, mortgage: null, day };
  const selling = {
    ...{ price: 150000, how: "bought", acquisitionPrice: 60000, home: true },
    ...{ acquired: "2024-05-05", sold: day, homesUsed: 0, anyUsed: 0 },
  };
  for (const [lang, none] of [
    ["bg", /без комисиона/],
    ["en", /no broker/],
  ]) {
    for (const commissionPct of [null, 3]) {
      const sale = { ...selling, commissionPct };
      const a = { day, sale, example: false, valuation: null, netSalary: null, term: null };
      for (const side of [
        { buyer: buyerPanel({ ...buying, commissionPct }), seller: null },
        { buyer: null, seller: sellerPanel(sale) },
      ]) {
        const { says, lines } = dealSheet({ ...a, ...side }, lang);
        const charged = lines.some(([label]) => /Комисиона|commission/.test(label));
        assert.equal(charged, commissionPct !== null);
        assert.equal(none.test(says), !charged, says);
      }
    }
  }
});

test("whatever lays the reader's figure over a chart marks it for the camera", () => {
  // `photo.js` knows such a chart by this class and by nothing else.
  const src = new URL("../src/", import.meta.url);
  const laying = readdirSync(src, { recursive: true })
    .filter((file) => file.endsWith(".svelte"))
    .map((file) => [file, readFileSync(new URL(file, src), "utf8")])
    .filter(([, text]) => /\bwithLevel\(/.test(text));
  assert.ok(laying.length > 1, "no chart takes the reader's figure");
  for (const [file, text] of laying) assert.match(text, /class="plot-own"/, file);
});
