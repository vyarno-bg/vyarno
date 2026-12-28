/**
 * «Сподели» and «Запази сметката», the two buttons under every answer.
 *
 * What a page sends is its own example, so the same bytes have to leave it
 * whatever a reader typed: the buttons are pressed here, on every calculator,
 * and the message and the picture compared (P2). What a reader keeps is their
 * own result, and it may say everything, so what is held there is where it can
 * go: to a file, to paper, and on this device once they ask (P1).
 *
 * A phone's share sheet is stood in for; whether Viber takes the picture is a
 * question for a phone.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { MESSAGE_MAX } from "../src/lib/view/sheet.js";
import { shutdown, skip, withApp } from "./render-harness.mjs";

/**
 * Every page with the two buttons. `typed` is two readers' figures, none of which
 * may change what is sent; `lines` is the receipt under the answer, whose words
 * and figures the sheet owes, `ends` where only its first and last cells are.
 * `health` marks an answer that says something about somebody's health.
 */
const PAGES = [
  {
    path: "/",
    typed: [
      { "#inSalary": "1789", "#inRent": "433" },
      { "#inSalary": "2987", "#inRent": "651", "#inCash": "45678" },
    ],
    lines: ".rankrow:not(.rankrest)",
  },
  {
    path: "/salary/",
    typed: [{ "#salPay": "2345" }, { "#salPay": "3987", "#telk": true }],
    lines: "#payslip tbody tr",
    ends: true,
  },
  {
    path: "/credit/",
    typed: [
      { "#crAmount": "123456", "#crYears": "17", "#crNet": "1789", "#crPrice": "167890" },
      { "#crAmount": "45678", "#crRate": "3,37", "#crNet": "2987", "#crPrice": "57123" },
    ],
    lines: ".answer .tally tbody tr",
  },
  {
    path: "/sdelka/",
    typed: [
      {
        ...{ "#dealPrice": "123456", "#dealDay-d": "14", "#dealLoan": true, "#dealOwn": "45678" },
        ...{ "#dealBroker": true, "#dealCommission": "3" },
      },
      { "#dealPrice": "98765", "#dealValuation": "101234", "#dealCommission": "2,5" },
    ],
    lines: ".tally tbody tr",
    ends: true,
  },
  {
    path: "/kvadrati/",
    typed: [{ "#sqrSum": "87654" }, { "#sqrSum": "234567", "#sqrTown": "varna" }],
    lines: "ol.towns li",
  },
  {
    path: "/naem-ili-pokupka/",
    typed: [
      { "#rbRent": "457", "#rbPrice": "145678", "#rbOwn": "43210", "#rbYears": "12" },
      { "#rbRent": "890", "#rbPrice": "223344", "#rbOwn": "98765", "#rbYears": "7" },
    ],
    lines: ".two-paths tbody tr",
  },
  {
    path: "/inflacia/",
    typed: [{ "#omSum": "7341" }, { "#omSum": "829" }],
    lines: ".answer .figure strong",
  },
  {
    path: "/obezshteteniya/",
    typed: [{ "#benPay": "2345", "#benDays": "9" }, { "#benPay": "1789" }],
    lines: ".parts li",
    health: true,
  },
  {
    path: "/obezshteteniya/#unemployment",
    typed: [
      { "#benPay": "2345", "#benYears": { index: 3 } },
      { "#benPay": "1789", "#benEnd": true },
    ],
    lines: ".answer .figure strong",
  },
  {
    path: "/za-decata/",
    typed: [
      { "button.kid:nth-child(2)": true, ".ask summary": true, "#tbkPay": "2345" },
      { "button.kid:nth-child(3)": true, "#tbkPay": "1789", ".ask .segbtn:nth-child(2)": true },
    ],
    lines: ".result strong",
  },
  {
    path: "/honorar/",
    // The company's cost, which is the half the page does not open on: a result
    // that came back under the other one would be another answer.
    typed: [
      { ".side .segbtn:nth-child(2)": true, "#ctrCost": "2345" },
      { ".side .segbtn:nth-child(1)": true, "#ctrCost": "1789" },
    ],
    lines: '.three :is([data-answer], [data-row="pension"] dd)',
  },
];

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** A phone's share sheet that takes whatever it is given, or none at all. */
const sharing = (takes) => (page) =>
  page.addInitScript((takes) => {
    window.sent = [];
    window.takes = takes;
    Navigator.prototype.canShare = () => true;
    Navigator.prototype.share = async (what) => {
      if (!window.takes) throw new DOMException("no sheet in this browser", "NotAllowedError");
      const [file] = what.files ?? [];
      const bytes = file && new Uint8Array(await file.arrayBuffer());
      window.sent.push({
        text: what.text,
        url: what.url,
        name: file?.name,
        bytes: [...(bytes ?? [])],
      });
    };
  }, takes);

/**
 * Everything «Сподели» can send off the page as it stands: what the phone's own
 * sheet is handed, and the chat links of the panel a phone without one opens,
 * whose words are not the same ones.
 */
async function allSent(page) {
  const button = page.locator(".hand .send");
  await button.tap();
  await page.waitForFunction(() => window.sent.length);
  const { bytes, ...sheet } = await page.evaluate(() => {
    window.takes = false;
    return window.sent.pop();
  });
  assert.equal(await page.locator(".hand .panel:visible").count(), 0, "one tap, no panel");
  await button.tap();
  const links = page.locator(".hand .panel .chats a");
  await links.first().waitFor();
  const chats = await links.evaluateAll((all) => all.map((a) => a.href));
  await button.tap();
  await page.evaluate(() => (window.takes = true));
  return {
    ...sheet,
    chats,
    picture: createHash("sha256").update(Buffer.from(bytes)).digest("hex"),
  };
}

/** What a reader types and picks, box by box. */
async function type(page, boxes) {
  for (const [box, value] of Object.entries(boxes)) {
    const at = page.locator(box).first();
    const kind = await at.evaluate((el) => (el.localName === "select" ? "select" : el.type));
    if (kind === "select") await at.selectOption(value);
    else if (kind === "radio") await at.check();
    else if (kind === undefined) await at.evaluate((el) => (el.parentElement.open = true));
    else if (kind === "checkbox") await at.setChecked(value);
    else if (kind === "button") await at.click();
    else await at.fill(value);
  }
  await page.waitForTimeout(200);
}

/** The figures typed, as bare digits: «123 456 €» and «€123,456» are one sum. */
const digits = (text) => text.replace(/[^\d]/g, "");
const amounts = (boxes) =>
  Object.values(boxes).filter((v) => typeof v === "string" && /^\d{3,}$/.test(v));

const kept = (page) => page.evaluate(() => Object.keys(localStorage));
/**
 * What the page asks for from here on. A letter's font file is the same one for
 * every reader and names nothing of theirs, so it is not in the list.
 */
const asking = (page) => {
  const asked = [];
  page.on("request", (r) => {
    const { protocol, host } = new URL(r.url());
    const ours = host === new URL(page.url()).host;
    if (/^http/.test(protocol) && !(ours && r.resourceType() === "font")) asked.push(r.url());
  });
  return asked;
};
const words = (text) => text.replace(/\s+/g, " ").trim();
const openSheet = async (page) => {
  await page.locator(".hand .keep").click();
  await page.waitForSelector(".hand .paper .sheet");
};
const press = (page, words) => page.locator(".hand button", { hasText: words }).first().click();

for (const { path, typed, lines, ends, health } of PAGES) {
  const typing = Object.entries(typed[0]).filter(([, v]) => typeof v === "string");

  test(`${path} sends its example, the same bytes whatever was typed`, { skip }, async () => {
    for (const at of [path, `/en${path}`]) {
      await withApp(
        async (page, errors) => {
          await page.waitForSelector(".hand .send");
          await page.waitForLoadState("networkidle");
          const asked = asking(page);
          const first = await allSent(page);
          assert.equal(first.chats.length, 4);
          assert.ok(first.text.length <= MESSAGE_MAX, `${first.text.length}: ${first.text}`);
          // `/inflacia/` sends the year on the page with it, which nobody typed.
          const [said, address] = first.text.split(" https://vyarno.bg");
          assert.equal(address.replace(/#\d{4}$/, "") || "/", at, first.text);
          assert.doesNotMatch(said, /[{}]|undefined|NaN/, said);
          assert.equal(first.url, undefined, "the address goes in the words, once");
          assert.match(first.name, /^vyarno(-[\w-]+)?\.png$/);

          for (const boxes of at === path ? typed : [typed[0]]) {
            await type(page, boxes);
            const before = await kept(page);
            const again = await allSent(page);
            assert.deepEqual(await kept(page), before, "sharing left something on the device");
            assert.equal(again.text, first.text, "a figure typed is in the sentence");
            assert.deepEqual(again.chats, first.chats, "a figure typed is in a chat's link");
            assert.equal(again.picture, first.picture, "a figure typed is in the picture");
          }
          assert.deepEqual(asked, [], "sharing made a request");

          await openSheet(page);
          for (const width of [390, 360, 320]) {
            await page.setViewportSize({ width, height: 844 });
            const wide = await page.evaluate(() => {
              const right = (el) => el.getBoundingClientRect().right;
              const past = [...document.querySelectorAll(".hand .sheet *")].filter(
                (el) => right(el) > right(el.parentElement) + 1
              );
              return [document.documentElement.scrollWidth, past.map((el) => el.innerText)];
            });
            assert.deepEqual(wide, [width, []], "the sheet is wider than the phone");
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        at,
        PHONE,
        sharing(true)
      );
    }
  });

  test(`${path} puts the reader's result on one sheet, whole`, { skip }, async () => {
    for (const at of [path, `/en${path}`]) {
      await withApp(async (page, errors) => {
        await page.waitForSelector(".hand .keep");
        await type(page, typed[0]);
        await page.waitForLoadState("networkidle");
        const asked = asking(page);
        await openSheet(page);
        const sheet = words(await page.locator(".hand .paper .sheet").innerText());
        assert.doesNotMatch(sheet, /[{}]|undefined|NaN/, sheet);
        assert.ok(sheet.endsWith(`vyarno.bg${at.replace(/^\/$|#.*/, "")}`), sheet);
        const today = new Date().toLocaleDateString(at === path ? "bg-BG" : "en-GB", {
          timeZone: "Europe/Sofia",
          day: "numeric",
          month: "long",
          year: "numeric",
        });
        assert.ok(sheet.includes(words(today)), `no date like «${today}»: ${sheet}`);
        for (const sum of amounts(typed[0])) {
          assert.ok(
            digits(sheet).includes(sum),
            `${sum} was typed and is not on the sheet: ${sheet}`
          );
        }
        const rows = await page
          .locator(lines)
          .evaluateAll((all) =>
            all.filter((row) => row.checkVisibility()).map((row) => row.innerText)
          );
        assert.ok(rows.length, `no receipt at ${lines}`);
        // The sheet starts a label with a capital, wherever the page had it.
        const small = sheet.toLowerCase();
        for (const row of rows) {
          const cells = row.split(/[\n\t]+/).filter((cell) => /[\p{L}\d]/u.test(cell));
          for (const cell of ends ? [cells[0], cells.at(-1)] : cells) {
            assert.ok(small.includes(words(cell).toLowerCase()), `«${cell}» is not on: ${sheet}`);
          }
        }

        const [file] = await Promise.all([
          page.waitForEvent("download"),
          press(page, /Свали картинката|Download the picture/),
        ]);
        assert.match(file.suggestedFilename(), /^vyarno-[\w-]+-\d{4}-\d\d-\d\d\.png$/);

        await page.evaluate(() => (window.print = () => {}));
        await press(page, /Отпечатай|Print/);
        const pdf = await page.pdf({ format: "A4", margin: { top: "12mm", bottom: "12mm" } });
        const sheets = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g).length;
        assert.equal(sheets, 1, `the result prints on ${sheets} sheets`);
        await page.keyboard.press("Tab");
        assert.equal(await page.locator(".on-paper").count(), 0, "the next print is the page's");

        assert.deepEqual(asked, [], "saving made a request");
        assert.deepEqual(await kept(page), [], "saving left something on the device");
        assert.deepEqual(errors, [], errors.join(" | "));
      }, at);
    }
  });

  if (health) {
    test(`${path} does not offer to keep what it says about health`, { skip }, async () => {
      await withApp(async (page) => {
        await type(page, typed[0]);
        await openSheet(page);
        assert.match(await page.locator(".hand .panel").last().innerText(), /за здравето/);
        assert.equal(await page.locator(".hand button", { hasText: "Дръж я" }).count(), 0);
        assert.deepEqual(await kept(page), []);
      }, path);
    });
    continue;
  }

  test(`${path} keeps a result once asked, and opens it as it was`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.waitForSelector(".hand .keep");
      await openSheet(page);
      const here = /Дръж я на това устройство/;
      const button = page.locator(".hand button", { hasText: here });
      assert.equal(await button.count(), 0, "an example was offered as somebody's result");
      await type(page, typed[0]);
      const answer = await page.locator(".hand .paper .a").innerText();
      await press(page, here);
      assert.deepEqual(await kept(page), ["vyarno_saved"]);

      await page.reload();
      await page.waitForSelector(".hand .held");
      await press(page, "Отвори");
      await page.waitForTimeout(200);
      await openSheet(page);
      assert.equal(await page.locator(".hand .paper .a").innerText(), answer);
      assert.equal(await button.count(), 0, "a result already kept is offered again");
      for (const [box, value] of typing) {
        const at = page.locator(box).first();
        assert.equal(digits(await at.inputValue()), digits(value), `${box} came back changed`);
      }
      await press(page, "Изтрий запазеното от това устройство");
      assert.deepEqual(await kept(page), []);
      assert.equal(await page.locator(".hand .held").count(), 0);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  });
}

/** The pay another page was asked to keep, as `stores.js#keepPay` writes it. */
const RECALLED = {
  ...{ v: 1, only: "pay", earnersDirty: true, payBasis: "net" },
  earners: [{ amount: 2345, raiseText: "" }],
};

test("a pay another page kept is on the reader's sheet and in nothing sent", { skip }, async () => {
  const given = (pay) => async (page) => {
    await sharing(true)(page);
    if (pay) await page.addInitScript((pay) => (localStorage.vyarno_inputs = pay), pay);
  };
  // `/credit/` and `/sdelka/` read it into a box beside the example's own sum.
  for (const [path, owns] of [
    ["/salary/", true],
    ["/credit/", false],
    ["/sdelka/", false],
    ["/obezshteteniya/#unemployment", true],
    ["/za-decata/", true],
    ["/honorar/", true],
  ]) {
    const sent = [];
    for (const pay of ["", JSON.stringify(RECALLED)]) {
      await withApp(
        async (page) => {
          await page.waitForLoadState("networkidle");
          sent.push(await allSent(page));
          await openSheet(page);
          const own = page.locator(".hand button", { hasText: "Дръж я" });
          assert.equal(await own.count(), pay && owns ? 1 : 0, `${path}, kept: ${pay}`);
          const title = await page.locator(".hand .paper .q").innerText();
          if (owns && pay) assert.doesNotMatch(title, /пример/, path);
        },
        path,
        PHONE,
        given(pay)
      );
    }
    assert.deepEqual(sent[1], sent[0], `${path} sends something else to who keeps a pay`);
  }
});

test("a sheet with the ТЕЛК tick in it says so, and stays off the device", { skip }, async () => {
  await withApp(async (page) => {
    await type(page, { "#salPay": "2345" });
    await openSheet(page);
    const [says, figure] = [page.locator(".hand .paper .k"), page.locator(".hand .paper .a")];
    const offer = page.locator(".hand button", { hasText: "Дръж я" });
    const plain = await figure.innerText();
    assert.doesNotMatch(await page.locator(".hand .paper").innerText(), /ТЕЛК/);
    assert.equal(await offer.count(), 1);

    await page.locator("#telk").check();
    assert.notEqual(await figure.innerText(), plain);
    assert.match(await says.innerText(), /ТЕЛК/, "a higher net, and no word of why");
    assert.match(await page.locator(".hand .panel").last().innerText(), /казва нещо за здравето/);
    assert.equal(await offer.count(), 0);
    assert.deepEqual(await kept(page), []);

    // Taken off, the result is anybody's again, and what is kept has no trace of it.
    await page.locator("#telk").uncheck();
    await press(page, "Дръж я");
    const record = await page.evaluate(() => localStorage.vyarno_saved);
    assert.doesNotMatch(record, /telk|relief|ТЕЛК/i);
    assert.ok(record.includes(plain), record);
  }, "/salary/");
});

/** The picture in the open panel: its first pixel, and how many colours it has. */
const drawn = (page) =>
  page.evaluate(async () => {
    const img = document.querySelector(".hand .panel img");
    await img.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
    const pen = canvas.getContext("2d");
    pen.drawImage(img, 0, 0);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(`${data.slice(i, i + 3)}`);
    return { ground: `${data.slice(0, 3)}`, colours: seen.size, src: img.src };
  });

test("the calculator sends the reader's basket, and no sum of theirs", { skip }, async () => {
  const send = async (page) => {
    const [button, panel] = [page.locator(".hand .send"), page.locator(".hand .panel:visible")];
    if (await panel.count()) await button.click();
    await button.click();
    await page.waitForSelector(".hand .panel img");
    return { shown: await panel.innerText(), alt: await panel.locator("img").getAttribute("alt") };
  };
  await withApp(async (page, errors) => {
    await type(page, { "#inSalary": "2400" });
    const average = await send(page);
    const [plain, note] = [await drawn(page), await page.locator(".hand .sends").innerText()];

    // A weight moved onto transport, so the basket is no longer the country's.
    await page.locator("#sliders .cat > input[type=range]").nth(6).fill("40");
    const own = await send(page);
    const picture = await drawn(page);
    assert.notEqual(own.shown, average.shown, "a basket described and the message never moved");
    assert.notEqual(picture.src, plain.src);
    assert.notEqual(await page.locator(".hand .sends").innerText(), note, "whose figure goes");
    // A rate alone is a claim nobody can place, so the country's goes beside it.
    assert.equal(own.shown.match(/\d+,\d%/g).length, 2, own.shown);
    // `extraPerMonth` is pay × r/(100+r) and inverts, so a sum beside the rate
    // publishes the 2,400.
    for (const text of [own.shown, own.alt]) {
      assert.doesNotMatch(text, /€|(?<!\p{L})(EUR|евро|лв)(?!\p{L})|2\s?400/iu, text);
    }
    assert.ok(picture.colours > 2, "one flat colour, so nothing was drawn");

    await page.locator("header.site .controls button").first().click();
    await send(page);
    assert.notEqual((await drawn(page)).ground, picture.ground, "the light sheet, in the dark");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("without a script neither button is drawn", { skip }, async () => {
  for (const { path } of PAGES) {
    await withApp(
      async (page) => assert.equal(await page.locator(".hand:visible").count(), 0, path),
      path,
      { javaScriptEnabled: false }
    );
  }
});

test("a figure that moved since it was kept says both", { skip }, async () => {
  await withApp(async (page) => {
    await type(page, { "#crAmount": "120000" });
    await openSheet(page);
    await press(page, "Дръж я на това устройство");
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.vyarno_saved);
      record.kept[0].value = { bg: "545,10 €", en: "€545.10" };
      localStorage.vyarno_saved = JSON.stringify(record);
    });
    await page.reload();
    await page.waitForSelector(".hand .held");
    assert.equal(await page.locator(".held .moved").count(), 0, "said of boxes nobody filled yet");
    await press(page, "Отвори");
    const moved = page.locator(".held .moved");
    await moved.waitFor();
    await openSheet(page);
    const now = await page.locator(".hand .paper .a").innerText();
    assert.equal(
      (await moved.innerText()).replace(/\s+/g, " "),
      `Тогава 545,10 €, сега ${now}`.replace(/\s+/g, " ")
    );
  }, "/credit/");
});

test("the ninth result asks which to delete, and then goes in", { skip }, async () => {
  await withApp(async (page) => {
    await openSheet(page);
    for (let n = 1; n <= 9; n++) {
      await type(page, { "#crAmount": `${n}1000` });
      await press(page, "Дръж я на това устройство");
    }
    const held = () => page.evaluate(() => JSON.parse(localStorage.vyarno_saved).kept);
    assert.deepEqual(
      (await held()).map((one) => one.state.amountText[0]),
      [..."87654321"],
      "a result was dropped without asking"
    );
    await page
      .locator(".hand .panel li", { hasText: /31\s000/ })
      .locator("button")
      .last()
      .click();
    assert.deepEqual(
      (await held()).map((one) => one.state.amountText[0]),
      [..."98765421"]
    );
  }, "/credit/");
});

test(
  "with a mouse, or with no share sheet, a panel carries the picture and the words",
  { skip },
  async () => {
    const look = async (page) => {
      await page.waitForSelector(".hand .panel img");
      return page.evaluate(() => {
        const panel = document.querySelector(".hand .panel");
        const img = panel.querySelector("img");
        return {
          words: panel.querySelector(".words").innerText,
          picture: [img.naturalWidth, img.src.slice(0, 15), img.alt],
          links: [...panel.querySelectorAll("a")].map((a) => a.href),
          calls: window.sent.length,
        };
      });
    };
    // Chrome on a desk has `navigator.share` too, and it is not what is opened.
    for (const [context, takes] of [
      [{}, true],
      [PHONE, false],
    ]) {
      await withApp(
        async (page, errors) => {
          await page.waitForSelector(".hand .send");
          await page.locator(".hand .send").click();
          const { words, picture, links, calls } = await look(page);
          assert.equal(calls, 0);
          assert.deepEqual(picture.slice(0, 2), [1200, "data:image/png;"]);
          assert.match(picture[2], /\d/, "the picture says nothing to a reader who cannot see it");
          const url = "https://vyarno.bg/credit/";
          assert.ok(words.endsWith(url));
          // Decoded by the parser a chat would use, so a «%» in the words counts.
          const sends = links.map((href) => {
            const { protocol, host, pathname, searchParams } = new URL(href);
            return [`${protocol}//${host}${pathname}`, Object.fromEntries(searchParams)];
          });
          assert.deepEqual(sends, [
            ["viber://forward", { text: words }],
            ["https://www.facebook.com/sharer/sharer.php", { u: url }],
            ["https://wa.me/", { text: words }],
            ["https://t.me/share/url", { url, text: words.slice(0, -url.length - 1) }],
          ]);
          const [file] = await Promise.all([
            page.waitForEvent("download"),
            press(page, "Свали картинката"),
          ]);
          assert.equal(file.suggestedFilename(), "vyarno-credit.png");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/credit/",
        context,
        sharing(takes)
      );
    }
  }
);

test("the buttons beside a picture stand in whole rows on any phone", { skip }, async () => {
  for (const at of ["/credit/", "/en/credit/"]) {
    await withApp(
      async (page) => {
        await type(page, { "#crAmount": "120000" });
        for (const [open, panel] of [
          [".send", "Копирай|Copy"],
          [".keep", "Отпечатай|Print"],
        ]) {
          await page.locator(`.hand ${open}`).click();
          await page.locator(".hand .ways", { hasText: new RegExp(panel) }).waitFor();
          for (const width of [390, 360, 320]) {
            await page.setViewportSize({ width, height: 844 });
            const lines = await page.evaluate(() => {
              const ways = [...document.querySelectorAll(".hand .ways")].at(-1);
              const { left, right } = ways.getBoundingClientRect();
              const rows = {};
              for (const el of ways.querySelectorAll(".btn")) {
                const box = el.getBoundingClientRect();
                const words = document.createRange();
                words.selectNodeContents(el);
                const spare = (box.width - words.getBoundingClientRect().width) / 2;
                (rows[Math.round(box.top)] ??= []).push({ box, spare, says: el.innerText });
              }
              return Object.values(rows).map((row) => ({
                says: row.map((b) => b.says).join(", "),
                off: [row[0].box.left - left, right - row.at(-1).box.right].map(Math.round),
                uneven: Math.round(row[0].box.width - row.at(-1).box.width),
                tight: row.some((b) => b.spare < 5),
              }));
            });
            for (const { says, off, uneven, tight } of lines) {
              assert.deepEqual([off, uneven, tight], [[0, 0], 0, false], `${says} at ${width}`);
            }
          }
          await page.locator(`.hand ${open}`).click();
        }
      },
      at,
      PHONE
    );
  }
});

test(
  "every new figure goes in one tap, with its picture where its publisher lets one",
  {
    skip,
  },
  async () => {
    for (const at of ["/kalendar/", "/en/kalendar/"]) {
      await withApp(
        async (page, errors) => {
          await page.locator(".card .send:enabled").first().waitFor();
          await page.waitForLoadState("networkidle");
          const asked = asking(page);
          const cards = await page.locator(".card").all();
          assert.ok(cards.length > 8, `${cards.length} cards`);
          const wordless = [];
          for (const card of cards) {
            const id = await card.getAttribute("data-figure");
            await card.locator(".send").tap();
            await page.waitForFunction(() => window.sent.length);
            const sent = await page.evaluate(() => window.sent.pop());
            const figure = words(await card.locator(".reads b").innerText());
            assert.ok(words(sent.text).includes(figure), `${id}: ${figure} is not in ${sent.text}`);
            const { pathname, hash } = new URL(
              await card.locator("h2 a:visible").evaluate((a) => a.href)
            );
            assert.ok(sent.text.endsWith(`https://vyarno.bg${pathname}${hash}`), sent.text);
            if (!sent.bytes?.length) wordless.push(id);
          }
          // No term of имот.bg's lets a picture of their prices go (`reuse.js`).
          assert.deepEqual(wordless, ["cities"]);

          // A phone with no sheet of its own: the panel, whole and under a thumb.
          // Every way out is on the smallest screen with nothing scrolled.
          await page.evaluate(() => (window.takes = false));
          await page.setViewportSize({ width: 320, height: 640 });
          const panel = page.locator(".panel:popover-open");
          for (const card of cards) {
            await card.locator(".send").tap();
            await panel.waitFor();
            const small = await panel.evaluate((el) => {
              const all = [...el.querySelectorAll("a, button")].map((b) =>
                b.getBoundingClientRect()
              );
              const { bottom } = el.getBoundingClientRect();
              return {
                off: all.filter((b) => b.top < 0 || b.bottom > Math.min(bottom, innerHeight))
                  .length,
                tight: all.filter((b) => b.width < 44 || b.height < 44).length,
                ways: all.length - el.querySelectorAll("img").length * 2,
              };
            });
            const id = await card.getAttribute("data-figure");
            assert.deepEqual(small, { off: 0, tight: 0, ways: 6 }, id);
            const out = panel.getByRole("button", {
              name: at === "/kalendar/" ? "Затвори" : "Close",
            });
            await out.tap();
            await panel.waitFor({ state: "detached" });
          }
          assert.deepEqual(asked, [], "sharing made a request");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        at,
        PHONE,
        sharing(true)
      );
    }
  }
);

test(
  "/market/ sends the figures that are their publisher's own, and no other",
  { skip },
  async () => {
    for (const at of ["/market/", "/en/market/"]) {
      await withApp(
        async (page, errors) => {
          await page.locator(".send:enabled").first().waitFor();
          await page.waitForLoadState("networkidle");
          const asked = asking(page);
          // A quarter worked out from НСИ's change is not ours to hand on, so the
          // sections that draw one have no button (`Market.svelte#src`).
          const of = await page
            .locator(".send")
            .evaluateAll((all) => all.map((el) => el.closest("section[id]")?.id ?? ""));
          assert.deepEqual(of, ["", "credit", "eu"]);
          const send = async (where) => {
            await page.locator(`${where} .send`).first().tap();
            await page.waitForFunction(() => window.sent.length);
            return page.evaluate(() => window.sent.pop());
          };
          const figure = async (where) =>
            words(await page.locator(`${where} .reads b`).first().innerText());
          for (const [where, hash] of [
            ["main", "#prices"],
            ["#credit", "#credit"],
          ]) {
            const { text, bytes } = await send(where);
            const value = await figure(where);
            assert.ok(words(text).includes(value), `${value} is not in ${text}`);
            assert.ok(text.endsWith(`https://vyarno.bg${at}${hash}`), text);
            assert.ok(bytes?.length, `${where} goes without its picture`);
          }
          // The ranking sends the side and the years it is showing.
          const before = await send("#eu");
          await page.locator("#eu .segbtn[aria-pressed='false']").first().tap();
          const after = await send("#eu");
          assert.notEqual(before.text, after.text);
          assert.notDeepEqual(before.bytes, after.bytes);
          assert.deepEqual(asked, [], "sharing made a request");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        at,
        PHONE,
        sharing(true)
      );
    }
  }
);

/** Where a page's figures are sent from, and what each prints that the message has to say. */
const SENDS = {
  "/how/": { "#inflation": ".reads b", "#basket": ".reads b", "#work": ".reads b" },
  "/evropa/": {
    main: "h1 + p b",
    "#pay": ".reads b",
    "#gdp": ".reads b",
    "#min-wage": ".reads b",
    "#prices": ".reads b",
    "#inflation": ".reads b",
    "#unemployment": ".reads b",
  },
  "/market/sofiya/": { main: ".reads b", "#nsi": ".reads b" },
  "/credit/": { "#glance .stats": ".sv", "#stock-history": ".reads b" },
};

for (const [path, places] of Object.entries(SENDS))
  test(`${path} sends each figure as it prints it, and nothing else`, { skip }, async () => {
    for (const at of [path, `/en${path}`]) {
      await withApp(
        async (page, errors) => {
          await page.locator(".send:enabled").first().waitFor();
          await page.waitForLoadState("networkidle");
          const asked = asking(page);
          let pressed = 0;
          for (const [where, figure] of Object.entries(places)) {
            const buttons = await page.locator(`${where} .send`).all();
            const figures = await page.locator(`${where} ${figure}:visible`).allInnerTexts();
            // `main` has every button of the page in it, and only its own is pressed here.
            for (const [i, button] of buttons.slice(0, where === "main" ? 1 : 9).entries()) {
              await button.tap();
              await page.waitForFunction(() => window.sent.length);
              const { text, bytes } = await page.evaluate(() => window.sent.pop());
              // A page may sign the change whose name already says which way it goes.
              const value = words(figures[i]).replace(/^\+/, "");
              assert.ok(words(text).includes(value), `${where}: ${value} is not in ${text}`);
              const hash = where === "main" ? "" : where.split(" ")[0];
              assert.ok(text.endsWith(`https://vyarno.bg${at}${hash}`), text);
              // No term of имот.bg's lets a picture of their prices go (`reuse.js`).
              const wordless = path === "/market/sofiya/" && where === "main";
              assert.equal(Boolean(bytes?.length), !wordless, `${where}, its picture`);
              pressed += 1;
            }
          }
          // A calculator's own answer is sent beside «Запази сметката», and tested there.
          const all = await page.locator(".send:not(.hand *)").count();
          assert.equal(pressed, all, "a button nobody pressed");
          assert.deepEqual(asked, [], "sharing made a request");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        at,
        PHONE,
        sharing(true)
      );
    }
  });

test("an item of /ceni/ is sent over the window the list is on", { skip }, async () => {
  await withApp(
    async (page, errors) => {
      await page.waitForLoadState("networkidle");
      const rows = page.locator(".plist tbody:not(.ref) tr");
      const row = rows.filter({ has: page.locator("[aria-expanded]") }).first();
      await row.locator("[aria-expanded]").click();
      const send = page.locator(".send:enabled");
      await send.waitFor();
      const sent = async () => {
        await send.tap();
        await page.waitForFunction(() => window.sent.length);
        const { text } = await page.evaluate(() => window.sent.pop());
        const shown = await row.locator("td.num:visible").first().innerText();
        assert.ok(words(text).includes(words(shown).split(" ")[0]), `${shown} is not in ${text}`);
        return text;
      };
      const year = await sent();
      await page.locator(".seg button[aria-pressed='false']:visible").first().click();
      assert.notEqual(await sent(), year);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/ceni/",
    PHONE,
    sharing(true)
  );
});

test(
  "a card's panel stands over the page, and leaves by the key, a button or a press beside it",
  {
    skip,
  },
  async () => {
    await withApp(async (page, errors) => {
      const card = page.locator(".card").first();
      const button = card.locator(".send:enabled");
      await button.waitFor();
      const tall = () => page.evaluate(() => document.documentElement.scrollHeight);
      const before = await tall();
      const open = page.locator(".panel:popover-open");
      for (const leave of [
        () => page.keyboard.press("Escape"),
        () => button.click(),
        () => open.locator(".top button").click(),
        () => page.mouse.click(4, 400),
      ]) {
        await button.click();
        await open.locator("img").waitFor();
        assert.equal(await tall(), before, "the panel pushed the cards apart");
        // The newest bar, which is the coloured one, ends the picture's own width:
        // the first card lays its chart beside its figure, and the picture does not.
        const reach = await open.locator("img").evaluate((img) => {
          const { naturalWidth: w, naturalHeight: h } = img;
          const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
          const pen = canvas.getContext("2d");
          pen.drawImage(img, 0, 0);
          const { data } = pen.getImageData(0, 0, w, h);
          let far = 0;
          for (let i = 0; i < data.length; i += 4) {
            const [r, g, b] = data.subarray(i, i + 3);
            if (Math.max(r, g, b) - Math.min(r, g, b) > 90) far = Math.max(far, (i / 4) % w);
          }
          return far / w;
        });
        assert.ok(reach > 0.85, `the chart ends at ${Math.round(reach * 100)}% of the picture`);
        await leave();
        await open.waitFor({ state: "detached" });
        // The browser tells the page in a task of its own, once the panel has gone.
        await card.locator('.send[aria-expanded="false"]').waitFor();
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/kalendar/");
  }
);

test("no picture is made of a chart with the reader's figure on it", { skip }, async () => {
  const module = readFileSync(new URL("../src/lib/photo.js", import.meta.url), "utf8");
  for (const [path, chart, boxes] of [
    ["/salary/", "#over-time .chart", { "#salPay": "4321" }],
    ["/credit/", "#stock-history .chart", { "#crRate": "11" }],
  ]) {
    await withApp(async (page) => {
      await page.evaluate(`${module.replaceAll("export ", "")}; window.pictureOf = pictureOf;`);
      const el = page.locator(chart);
      await el.waitFor();
      const taken = () =>
        el.evaluate((el) =>
          window.pictureOf(el, "chart").then(
            () => "a picture",
            (refused) => refused.message
          )
        );
      assert.equal(await taken(), "a picture", `${path}, before anything is typed`);
      await type(page, boxes);
      await el.locator(".plot-own").waitFor({ state: "attached" });
      assert.match(await taken(), /the reader's figure/, path);
    }, path);
  }
});

test("a picture of a chart is the chart the page draws", { skip }, async () => {
  // Two lines told apart by a dash, their keys, a hollow dot past the last
  // reading, a paler column: each of them is a word of the chart, and a picture
  // that drops one says something else. So the two are laid over each other, a
  // square of twelve pixels at a time. Under `desk.css`'s width, where every
  // chart is a box of its own to photograph.
  const module = readFileSync(new URL("../src/lib/photo.js", import.meta.url), "utf8");
  await withApp(
    async (page) => {
      await page.evaluate(`${module.replaceAll("export ", "")}; window.pictureOf = pictureOf;`);
      // What is pinned over the page would be on a screenshot, and is on no picture.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll("body *")) {
          if (/sticky|fixed/.test(getComputedStyle(el).position)) el.style.visibility = "hidden";
        }
      });
      const charts = await page.locator("main .chart:visible").all();
      assert.ok(charts.length > 5, `${charts.length} charts, so nearly nothing was compared`);
      for (const chart of charts) {
        const shot = `data:image/png;base64,${(await chart.screenshot()).toString("base64")}`;
        const { said, worst } = await chart.evaluate(async (el, shot) => {
          const { src } = await window.pictureOf(el, "chart");
          const [w, h] = [Math.floor(el.clientWidth), Math.floor(el.clientHeight)];
          const read = async (from) => {
            const img = new Image();
            img.src = from;
            await img.decode();
            const canvas = document.createElement("canvas");
            [canvas.width, canvas.height] = [w, h];
            const pen = canvas.getContext("2d");
            pen.imageSmoothingQuality = "high";
            pen.fillStyle = getComputedStyle(document.body).backgroundColor;
            pen.fillRect(0, 0, w, h);
            pen.drawImage(img, 0, 0, w, (img.naturalHeight * w) / img.naturalWidth);
            return pen.getImageData(0, 0, w, h).data;
          };
          const [page, picture] = [await read(shot), await read(src)];
          const SQUARE = 12;
          let worst = { off: 0 };
          for (let y = 0; y + SQUARE <= h; y += SQUARE) {
            for (let x = 0; x + SQUARE <= w; x += SQUARE) {
              const sum = [0, 0, 0];
              for (let i = 0; i < SQUARE ** 2; i++) {
                const at = 4 * ((y + Math.floor(i / SQUARE)) * w + x + (i % SQUARE));
                for (const c of [0, 1, 2]) sum[c] += page[at + c] - picture[at + c];
              }
              const off = Math.max(...sum.map(Math.abs)) / SQUARE ** 2;
              if (off > worst.off) worst = { off, x, y };
            }
          }
          return { said: el.innerText.slice(0, 60), worst };
        }, shot);
        assert.ok(worst.off < 32, `«${said}» differs by ${JSON.stringify(worst)}`);
      }
    },
    "/market/",
    { viewport: { width: 1000, height: 900 } }
  );
});

test.after(shutdown);
