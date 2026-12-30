/**
 * `/how/` — the country's figures on a page of their own.
 *
 * The page is prerendered in full and then mounted over, which makes it the
 * one route where "the bundle never ran" is invisible to an element check: the
 * frozen copy is still standing and still says the right thing. So these hold
 * both ends — that the live table replaced the prerendered one, that every
 * figure names a source and a period, and that the page answers in the
 * reader's language whichever way they arrived.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY } from "./render-dist.mjs";
import { READY, shutdown, skip, withApp } from "./render-harness.mjs";
import { chartsRead, filesOffered } from "./render-figures.mjs";
import { dateLong } from "../src/lib/format.js";
import { countryFirstScreen, payLadder } from "../src/lib/view/country.js";
import { oldMoneyYears, openingYear } from "../src/lib/view/oldmoney.js";
import { priceGroups, priceRows, startGroup } from "../src/lib/view/prices.js";
import { payrollToday, published } from "./published-payload.mjs";

/**
 * A `before` hook that serves one payload with an `as_of` far in the past.
 *
 * The freshness verdict is the one thing on this page no committed file can
 * produce: it is computed against the reader's own clock, so a suite running on
 * green data only ever sees the state where nothing is late. Ageing the file on
 * its way to the tab is what puts the other state on screen, and that state is
 * the whole point of the line under test. Everything else in the payload is
 * served verbatim, so the page under measurement is the real page.
 */
const servedStale = (stem) => async (page) => {
  const aged = { ...published(stem), as_of: "2019-01-01" };
  await page.route(`**/data/published/${stem}.json`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(aged) })
  );
};

/** Opens every note, for a check on what is drawn inside them: a closed
    `<details>` has no text, no boxes and nothing a pointer can reach. */
const openNotes = (page) =>
  page.evaluate(() => {
    for (const note of document.querySelectorAll("main.national details.method")) note.open = true;
  });

test("a payload that stopped refreshing says so on the country page", { skip }, async () => {
  // `/how/` is the page that argues its numbers are checkable, and it could not
  // tell a reader one of them was late. A payload whose workflow stops firing
  // shows an old period caption — which is correct, it is what the figure
  // describes — and the page otherwise looks exactly as it does the day of a
  // refresh. `DataBanner` was on the calculator and nowhere else.
  //
  // It NAMES the payload rather than counting it, which is the difference from
  // the calculator's banner: there the count sits above a disclosure listing
  // every payload with its own date, and this page has no panel to open.
  if (!published("hicp_categories")) return; // no refresh in this checkout

  await withApp(
    async (page, errors) => {
      const note = page.locator(".late");
      assert.equal(await note.count(), 1, "an overdue payload raises no warning on /how/");
      const text = (await note.innerText()).trim();
      // The manifest's own name for it, so a row renamed there renames this.
      assert.ok(
        text.includes("Инфлация по групи"),
        `the warning does not name the late payload: "${text}"`
      );
      assert.match(text, /\d+/, `the warning does not say how late it is: "${text}"`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/how/",
    {},
    servedStale("hicp_categories")
  );

  // Nothing at all while every payload is inside its own cadence, which is the
  // ordinary state. A warning that is always up is one nobody reads on the day
  // it means something.
  await withApp(
    async (page, errors) => {
      assert.equal(
        await page.locator(".late").count(),
        0,
        "the overdue warning is up on /how/ with every committed payload inside its own " +
          "cadence. Either a payload has genuinely gone stale — refresh it — or the verdict " +
          "is being computed against something other than `as_of` and the manifest."
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/how/",
    {}
  );
});

test("the country page mounts over its prerender rather than beside it", { skip }, async () => {
  // The failure `lib/swap.js`'s `replaceChildren()` prevents, checked on the
  // page rather than on the file: `mount()` appends, and this entry arrives
  // with the whole prerendered page already in `#app`. Left in place a reader
  // gets every heading and every table twice — the second copy live and the
  // first frozen at build time, which is the version that would be wrong first.
  await withApp(async (page, errors) => {
    for (const [what, selector] of [
      ["header", "header.site"],
      ["h1", "main h1"],
      ["footer", "footer.site"],
    ]) {
      assert.equal(await page.locator(selector).count(), 1, `${what} appears twice on /how/`);
    }
    // Every section the row under the figures promises, drawn, in its order.
    const ids = await page
      .locator("main.national section[id]")
      .evaluateAll((els) => els.map((el) => `#${el.id}`));
    assert.ok(ids.length >= 7, `/how/ rendered ${ids.length} sections`);
    assert.deepEqual(
      await page
        .locator("main.national nav.move a")
        .evaluateAll((els) => els.map((el) => el.getAttribute("href"))),
      ids,
      "the section row and the sections have parted company: one of them names " +
        "something that is not there, or names them in another order"
    );
    assert.ok(
      (await page.locator("main.national table tbody tr").count()) >= 20,
      "the tables on /how/ drew almost no rows, so a payload is not reaching them"
    );
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

/**
 * Where the first screen ends, measured in the tab: the three figures, the
 * section row, the first answer, the way to old money and the chart, each by its
 * bottom edge, against the top of the tab bar a phone keeps over the window's
 * foot. The way to old money is any link a finger can reach, the page's own or
 * the row of tabs over it.
 *
 * Self-contained, because `page.evaluate` ships it to the browser as source.
 */
const firstScreen = () => {
  const main = document.querySelector("main.national");
  const bottom = (el) => (el ? el.getBoundingClientRect().bottom : Infinity);
  const first = main.querySelector("section");
  const bar = [...document.querySelectorAll(".routes")].find(
    (el) => getComputedStyle(el).position === "fixed"
  );
  return {
    screen: bar ? bar.getBoundingClientRect().top : window.innerHeight,
    width: document.documentElement.scrollWidth,
    values: [...main.querySelectorAll(":scope > .glance .val")].map((val) => ({
      who: val.querySelector(".who")?.innerText.trim() ?? "",
      text: val.querySelector("b").innerText.trim(),
    })),
    glance: bottom(main.querySelector(":scope > .glance")),
    chips: bottom(main.querySelector(":scope > nav.move")),
    first: first.id,
    answer: bottom(first.querySelector(".figure")),
    oldMoney: Math.min(
      ...[...document.querySelectorAll('a[href$="/inflacia/"]')]
        .filter((a) => a.checkVisibility() && a.getBoundingClientRect().right <= window.innerWidth)
        .map(bottom)
    ),
    chart: bottom(first.querySelector("svg.pane")),
  };
};

test(
  "inflation, now and by year, is on the first screen under the three figures the page opens on",
  { skip },
  async () => {
    // The menu's word for this page is «Инфлация», so that is the section it
    // opens on: answered above a phone's tab bar, and drawn by year as well on a
    // desk. The figures over it are what prices did, what people earn and who
    // has no work, and the row of sections is one tap to the rest. A paragraph
    // added above is the edit that undoes this, and it reads as an improvement
    // while making it. Coarse pointer on the phone, because it pitches the
    // section links apart and makes the row longest.
    const phone = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
    const desk = { viewport: { width: 1440, height: 900 } };
    for (const [path, options] of [
      ["/how/", phone],
      ["/en/how/", phone],
      ["/how/", desk],
      ["/en/how/", desk],
    ]) {
      await withApp(
        async (page, errors) => {
          const probe = await page.evaluate(firstScreen);
          assert.equal(probe.values.length, 3, `${path} opens on ${JSON.stringify(probe.values)}`);
          for (const { who, text } of probe.values) {
            assert.match(text, /\d/, `${path}: «${who}» is "${text}" with no digit in it`);
            assert.ok(who, `${path}: nothing says what ${text} is`);
          }
          assert.equal(probe.first, "inflation", `${path} opens on another section`);
          for (const [part, edge] of [
            ["the row of figures", probe.glance],
            ["the section row", probe.chips],
            ["inflation's answer", probe.answer],
            ["the way to what old money is worth", probe.oldMoney],
            ...(options === desk ? [["inflation by year", probe.chart]] : []),
          ]) {
            assert.ok(
              edge <= probe.screen,
              `${path}: ${part} ends ${Math.round(edge)}px down, under the tab bar at ` +
                `${Math.round(probe.screen)}px. Whatever pushed it down costs more than it gives.`
            );
          }
          const { width } = options.viewport;
          assert.equal(probe.width, width, `${path} scrolls sideways at ${width}px`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        options
      );
    }
  }
);

test("a link to a method note opens it, on arrival and from the page", { skip }, async () => {
  // How a figure was made sits behind a disclosure, and a fragment naming one
  // landed on a closed `<details>`: one line of summary under the address the
  // reader was sent to, and none of the note. `lib/fragment.js` opens it, and
  // it must do so after the bundle replaces the prerendered page and again for
  // a fragment followed later, where the browser's own jump is all there is.
  await withApp(
    async (page, errors) => {
      // `READY` is keyed by route, and this address carries a fragment.
      await page.waitForFunction(READY["/how/"]);
      const ids = await page
        .locator("main.national details.method[id]")
        .evaluateAll((els) => els.map((el) => el.id));
      assert.ok(ids.includes("ladder-how") && ids.length >= 4, `named notes: ${ids.join(", ")}`);
      // On screen and on top: a note scrolled to the window's edge sits under
      // the stuck masthead, which is in view by every measure but the reader's.
      // Two frames first, the time the page takes to re-seat it.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      );
      const landed = await page.evaluate(() => {
        const note = document.getElementById("ladder-how");
        const box = note.querySelector("summary").getBoundingClientRect();
        const x = box.left + 8;
        const y = box.top + box.height / 2;
        const seen = y > 0 && y < innerHeight && note.contains(document.elementFromPoint(x, y));
        return { open: note.open, top: Math.round(box.top), seen };
      });
      assert.ok(landed.open, "the note the address names is closed on arrival");
      assert.ok(
        landed.seen,
        `the reader is not on the note: its summary is under something at ${landed.top}px`
      );
      // Every other note is left as it was: opening one is not opening all.
      const others = await page.evaluate(() =>
        [...document.querySelectorAll("main.national details.method")]
          .filter((d) => d.id !== "ladder-how")
          .some((d) => d.open)
      );
      assert.equal(others, false, "a fragment opened notes it does not name");

      await page.evaluate(() => {
        location.hash = "#work-how";
      });
      await page.waitForFunction(() => document.getElementById("work-how").open, null, {
        timeout: 2000,
      });
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/how/#ladder-how",
    // Wide, where the masthead and the section row both stay stuck.
    { viewport: { width: 1280, height: 800 } }
  );
});

test("every figure on the country page names a source and a period", { skip }, async () => {
  // P3, on the page whose whole claim is that it holds. A stat block with no
  // caption is a number a reader cannot check; a caption with no period is a
  // number they cannot date, which is also the only thing that would make a
  // page outliving its data visibly behind rather than silently wrong (P4).
  await withApp(async (page, errors) => {
    const blocks = await page.locator("main.national .stat").evaluateAll((els) =>
      els.map((el) => ({
        label: (el.querySelector(".sl")?.textContent ?? "").trim(),
        caption: (el.querySelector(".src")?.textContent ?? "").trim(),
        href: el.querySelector(".src a")?.getAttribute("href") ?? "",
      }))
    );
    assert.ok(blocks.length >= 8, `/how/ rendered ${blocks.length} figures`);
    for (const block of blocks) {
      assert.ok(block.label, "a figure on /how/ carries no label saying what it is");
      assert.match(
        block.href,
        /^https:\/\//,
        `«${block.label.slice(0, 40)}» links to "${block.href}" rather than out to its publisher`
      );
      assert.match(
        block.caption,
        /\d{4}/,
        `«${block.label.slice(0, 40)}» carries no year in its caption, so the ` +
          "figure is undated (P3, P4)"
      );
    }

    // The figure a section opens on says its period beside it, and the first
    // caption under it is where that figure is checked. A figure that is the law
    // and not a month's has its year there.
    const answers = await page.locator("main.national section:has(.figure)").evaluateAll((els) =>
      els.map((el) => {
        const cite = [...el.querySelectorAll("p.src")].find((cap) => cap.querySelector("a"));
        return {
          id: el.id,
          dated: el.querySelector(".figure .when")?.textContent ?? cite?.textContent ?? "",
          href: cite?.querySelector("a").getAttribute("href") ?? "",
        };
      })
    );
    assert.ok(answers.length >= 5, `/how/ opens ${answers.length} sections on a figure`);
    for (const { id, dated, href } of answers) {
      assert.match(href, /^https:\/\//, `#${id}'s first figure links to «${href}»`);
      assert.match(dated, /\d{4}/, `#${id}'s first figure is undated: «${dated}»`);
    }

    // **And the имот.bg captions say WHICH date they carry.** The payload holds
    // two facts: `snapshot_date` is имот.bg's own newest published snapshot,
    // `as_of` is the day we fetched it, and the read leaves the first null when
    // the page serves no parseable date list — the case shipped today. A
    // bare «имот.bg · 23.07.2026 г.» therefore lets our download date read as
    // their publication date, on a page whose whole claim is provenance. The
    // calculator has qualified it since the case first turned up.
    for (const block of blocks.filter((b) => b.caption.includes("имот.bg"))) {
      assert.match(
        block.caption,
        /(обновена на|свалена от нас|updated|we fetched it)/,
        `«${block.label.slice(0, 40)}» dates an имот.bg figure without saying whether ` +
          `that is their date or ours: ${block.caption}`
      );
    }

    // The publishers THIS page names, each reachable from it. The footer's
    // attribution line is a licence condition; these are the links that make it
    // checkable. The bank is whichever has the home-loan rate's newest month,
    // and for some days of every month that is БНБ (`view/lending.js`).
    const hrefs = await page
      .locator("main.national a[href^='https://']")
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")).join(" "));
    const bank = { ecb: "ecb.europa.eu", bnb: "bnb.bg" }[published("mortgage").new_business.source];
    assert.ok(bank, "the home-loan rate is from a bank this does not know");
    for (const host of ["ec.europa.eu", "nsi.bg", "imot.bg", bank]) {
      assert.ok(
        hrefs.includes(host),
        `/how/ renders figures from ${host} and links to none of them`
      );
    }
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

test(
  "the wedge curve is drawn on the country page, with nobody standing on it",
  { skip },
  async () => {
    // The section says what is left of 100 €, and its note draws the shape
    // behind «до {таван}»: flat to the insurance ceiling, falling above it. The
    // table beside it is the exact figures, because a picture is not its own
    // text alternative.
    //
    // **And the marker count is the assertion that matters.** `WedgeChart` draws
    // whatever markers it is handed and cannot tell whose gross they are, so the
    // page with no input is one wrong prop away from plotting a personal
    // effective rate — which inverts to the salary above the ceiling (P2). The
    // wiring keeps that unexpressible (`view/country.js#wedgeCurve` has no `pay`
    // parameter) and this is the same fact read off the drawing, because the
    // failure would be visible on screen and in served HTML.
    await withApp(async (page, errors) => {
      const chart = page.locator("#pay svg.wedge");
      assert.equal(await chart.count(), 1, "the wedge section draws no curve");
      assert.ok(
        (await chart.locator("path.wedge-effective").getAttribute("d"))?.startsWith("M"),
        "the effective-rate line is drawn with no path"
      );
      assert.equal(
        await chart.locator("circle.wedge-you").count(),
        0,
        "somebody is marked on the country page's wedge curve — that marker is a " +
          "reader's own gross, and this page has no reader in it (P2)"
      );
      // A rate holds until the next begins, so the wash is all level and upright
      // edges: joined point to point, the fall at the ceiling began before it.
      const wash = (await chart.locator("path.wedge-marginal").getAttribute("d")) ?? "";
      assert.match(
        wash,
        /^M[\d.]+,[\d.]+(?: [HV][\d.]+)+ Z$/,
        "the marginal rate is drawn sloping"
      );
      const cap = Number(await chart.locator("line.wedge-cap").getAttribute("x1")).toFixed(1);
      const [, before, after] = new RegExp(`V([\\d.]+) H${cap} V([\\d.]+)`).exec(wash) ?? [];
      assert.ok(Number(after) > Number(before), `the rate does not fall at the ceiling: ${wash}`);
      // The key names both series and the threshold, so the picture is readable
      // without the description a pointer never hears.
      assert.equal(await page.locator("#pay .wedge-key .wk").count(), 3);
      assert.match(
        (await chart.getAttribute("aria-label")) ?? "",
        /\d/,
        "the curve's description carries no figure, so it says a chart is there and " +
          "nothing that is in it"
      );
      // The exact figures stay on the page rather than moving behind the picture.
      assert.ok(
        (await page.locator("#pay table tbody tr").count()) >= 4,
        "the wedge table went away when the chart arrived"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/how/");
  }
);

test("the country page says which of its figures is not its publisher's", { skip }, async () => {
  // Σ over the thirteen divisions is ours — Eurostat publish the shares and
  // the rates and never that sum — and it stands beside their own all-items
  // rate, 1.3 pp away during their flash. Captioned «Евростат» it is their
  // figure, in their voice, contradicting their published one, on the page
  // whose whole claim is that a reader can tell whose number is whose.
  //
  // The disclosure has to be able to be RE-RUN, not merely made: Eurostat
  // permit derivation on condition it is stated, and a sceptic needs the rates
  // back. `view/basket.js#basketSumQuery` is the query, and it is asserted here
  // as a link because the licence is discharged on the page rather than in the
  // module.
  await withApp(async (page, errors) => {
    const captions = await page
      .locator("#inflation .stat .src")
      .evaluateAll((els) => els.map((el) => el.textContent.replace(/\s+/g, " ").trim()));
    assert.equal(captions.length, 2, `§инфлацията rendered ${captions.length} figures`);
    const ours = captions.filter((c) => c.includes("наша сметка"));
    assert.equal(
      ours.length,
      1,
      `exactly one of the two inflation figures is ours; ${ours.length} say so: ${captions.join(" / ")}`
    );
    // And the other one is still Eurostat's own, plainly. A section where both
    // cards disclaim the publisher is the same failure pointing the other way.
    assert.ok(
      captions.some((c) => c.includes("Евростат") && !c.includes("наша сметка")),
      `no figure in §инфлацията is attributed to Eurostat at all: ${captions.join(" / ")}`
    );

    // The sum's own disclosure, directly under the row it qualifies: the
    // section also discloses its yearly rates, under their chart.
    const disclosure = page.locator("#inflation .stats + p.ours");
    assert.equal(await disclosure.count(), 1, "the sum carries no derivation disclosure");
    // One per language span, because both ship in the DOM and `tokens.css`
    // hides the one the entry does not declare — a link written into one side
    // only is a blank where the other reader's «провери» goes, which is
    // invisible to whoever edited it.
    const check = disclosure.locator('a[href*="coicop18"]');
    assert.equal(
      await check.count(),
      2,
      "the disclosure's re-run query is missing from one of the two languages"
    );
    const hrefs = await check.evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    assert.equal(hrefs[0], hrefs[1], "the two languages check the sum against different queries");
    const href = hrefs[0] ?? "";
    assert.ok(
      (href.match(/coicop18=/g) ?? []).length >= 13,
      `the re-run query asks for ${(href.match(/coicop18=/g) ?? []).length} divisions, and the ` +
        "figure over it is a sum across all of them"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("whose figure it is can be read without reading the caption", { skip }, async () => {
  // Figures from several publishers, one of which is us. Set at one weight in one colour the answer to «whose is this» is only reachable by
  // reading every caption in turn, and the reader who wants it — somebody
  // deciding what to attribute a number to — is the one least likely to.
  //
  // Asserted as the painted effect rather than as the declaration: the
  // publisher has to be a distinct element AND come out heavier and darker
  // than the period beside it, which survives the same result reached another
  // way.
  await withApp(async (page, errors) => {
    const seen = await page.locator("main.national .stat .src").evaluateAll((els) =>
      els.map((el) => {
        const pub = el.querySelector(".pub");
        const per = el.querySelector(".per");
        if (!pub || !per) return null;
        const a = getComputedStyle(pub);
        const b = getComputedStyle(per);
        return {
          name: pub.textContent.replace(/\s+/g, " ").trim(),
          weight: Number(a.fontWeight),
          otherWeight: Number(b.fontWeight),
          colour: a.color,
          otherColour: b.color,
        };
      })
    );
    assert.ok(seen.length >= 8, `/how/ rendered ${seen.length} figure captions`);
    for (const row of seen) {
      assert.ok(row, "a figure's caption does not separate its publisher from its period");
      assert.ok(row.name, "a figure's caption names no publisher");
      assert.ok(
        row.weight > row.otherWeight || row.colour !== row.otherColour,
        `«${row.name}» is painted exactly like the date beside it, so the publisher ` +
          "column cannot be scanned"
      );
    }
    // Every publisher on the page, each spelled one way. Two spellings of one
    // upstream read as two upstreams down one page.
    const names = new Set(seen.map((r) => r.name));
    assert.ok(
      names.size >= 5,
      `only ${names.size} distinct publishers across ${seen.length} figures: ${[...names].join(" / ")}`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("the country page ends somewhere, and names both places", { skip }, async () => {
  // A reference page that ends is a reader with nowhere to go: the calculator
  // puts their own numbers against these, and the homes are the other subject.
  await withApp(async (page, errors) => {
    const links = await page
      .locator("main.national nav.onward a")
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    assert.deepEqual(links, ["/", "/market/"], `the page's routes out are ${links.join(", ")}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("no figure on the country page is drawn as an em dash", { skip }, async () => {
  // **An em dash where a number goes is what a missed READ looks like**, and
  // it is indistinguishable from a payload that has not loaded. The
  // cheapest-and-dearest-district card reached for `eur_per_m2_min` on the
  // envelope after those fields moved onto each city's row, so it rendered
  // «— – — €» on the one page whose whole claim is that every figure comes
  // from the data — and it did it in served HTML, where a crawler reads it.
  //
  // Over every stat on the page rather than that one card: the payload is
  // reshaped by the pipeline and this is the failure mode a reshape has.
  //
  // The text as served, not as painted: the headline-and-sum pair sits in a
  // closed method note, where `innerText` is empty whatever the read did.
  await withApp(async (page, errors) => {
    const values = await page.locator("main.national .stats .sv").allTextContents();
    assert.ok(values.length > 4, "the country page's stat cards are missing");
    for (const v of values) {
      assert.ok(
        /\d/.test(v),
        `a country-page figure carries no digits, which is what a missed payload read looks like: ${v.replace(/\s+/g, " ")}`
      );
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("the country page marks a figure its publisher has not finalised", { skip }, async () => {
  // НСИ star a whole year until they settle it, and `region_salary.json` carries
  // `is_preliminary` for the quarter this page reads. Telling a reader more
  // certainty than exists is P4, and it lands hardest on the page they came to
  // for provenance.
  //
  // Driven off the payload rather than pinned to today's data: when НСИ
  // finalise the quarter the flag clears, the marker goes with it, and this
  // asserts the absence instead. Either way the page and the payload agree.
  const preliminary = Boolean(published("region_salary").is_preliminary);
  await withApp(async (page, errors) => {
    const captions = await page
      .locator("main.national .src")
      .evaluateAll((els) =>
        els.map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim()).filter(Boolean)
      );
    const nsi = captions.filter((c) => c.includes("НСИ"));
    assert.ok(nsi.length >= 2, `/how/ renders ${nsi.length} НСИ captions, expected at least two`);
    for (const caption of nsi) {
      assert.equal(
        caption.includes("предварителни данни"),
        preliminary,
        preliminary
          ? `an НСИ figure is shown as settled while the payload calls it provisional: ${caption}`
          : `the quarter is final at НСИ and the page still calls it provisional: ${caption}`
      );
    }
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

test("each payroll figure is cited to the act that prints it", { skip }, async () => {
  // Three acts under four tiles: ЗБДОО's issue holds the ceiling, the minimum
  // wage is a decree's and the tax is ЗДДФЛ's, so one issue under all four sends
  // a reader to a document without the figure. The caption carries the issue and
  // its date, because ДВ's archive is searched by both (P9).
  //
  // Read off the payload under the law the page shows, so the assertion is the
  // identity rather than a constant that goes stale at the next amendment and
  // gets "fixed" by copying whatever the page shows.
  const payroll = payrollToday();
  assert.ok(payroll?.gazette_issue > 0, "payroll.json carries no ДВ issue for the caption to name");
  // No issue prints the contributions, so the payload names none and the caption
  // links the two laws where the tax rules cite the same articles.
  assert.equal(payroll.employee_contrib_rates_source, undefined);
  const codes = ["КСО чл. 4", "ЗЗО чл. 40"].map(
    (act) =>
      published("payroll_tax_rules").sources.find((s) => s.provision.startsWith(act)).source_url
  );
  const acts = {
    howKContrib: null,
    howKTax: payroll.income_tax_rate_source,
    howKCeiling: payroll.max_insurable_income_source,
    howKMinWage: payroll.min_wage_gross_source,
  };
  const { howKTax: tax, howKCeiling: ceiling } = acts;

  for (const [path, lang] of [
    ["/how/", "bg"],
    ["/en/how/", "en"],
  ]) {
    await withApp(async (page, errors) => {
      await openNotes(page);
      const read = (sel) =>
        page.locator(sel).evaluateAll((els) =>
          els.map((el) => ({
            label: el.querySelector(".sl")?.innerText.trim() ?? null,
            links: [...el.querySelectorAll(".src a, :scope > a, :scope > span > a")].map((a) => ({
              href: a.href,
              said: a.innerText.trim(),
              // The labour-cost caption dates its act after the link.
              line: a.closest(".src").innerText.trim(),
            })),
          }))
        );
      const statutes = (links, names, what) => {
        const words = links.map((link) => link.said.replace(/\s+/g, " "));
        assert.deepEqual(
          links.map((link) => link.href),
          codes,
          `${what} links another document`
        );
        assert.deepEqual(words, [names[0][lang], `${names[1][lang]} · ${payroll.effective_year}`]);
      };
      const cites = (link, act, what) => {
        assert.equal(link?.href, act.source_url, `${what} links another document`);
        const [year, month, day] = act.gazette_date.split("-");
        const date =
          lang === "bg" ? `${Number(day)}\\.${month}\\.${year}` : `${Number(day)} \\w+ ${year}`;
        assert.match(
          link.line,
          new RegExp(`(бр\\.|issue)\\s*${act.gazette_issue}\\D+${date}`),
          `${what} is cited as «${link.line}», which is not the act that prints it`
        );
        assert.doesNotMatch(
          link.line,
          /\d{4}-\d{2}/,
          `«${link.line}» is dated in the payload's key`
        );
      };

      const tiles = await read("#pay .stat");
      assert.equal(tiles.length, 4);
      // The day a wage starts may follow its name.
      for (const [i, key] of Object.keys(acts).entries()) {
        assert.ok(tiles[i].label.startsWith(COPY[key][lang]), `«${tiles[i].label}» is not ${key}`);
      }
      for (const [i, act] of Object.values(acts).entries()) {
        const { links, label } = tiles[i];
        assert.equal(links.length, act ? 1 : 2);
        if (act) cites(links[0], act, `«${label}»`);
        else statutes(links, [COPY.howSrcKso, COPY.howSrcZzo], `«${label}»`);
      }
      const [said] = await read("#ladder .least + .src");
      cites(said.links[0], acts.howKMinWage, "the minimum wage beside the average");

      // The 100 € and the wedge table are worked from the contributions, the
      // ceiling and the tax, so all three are named; the labour cost from the appendix it is read out of.
      const caps = await read("#pay p.src");
      assert.equal(caps.length, 3, `the payroll section rendered ${caps.length} captions`);
      for (const { links } of caps.slice(0, 2)) {
        assert.equal(links.length, 4);
        const [kso, zzo, ...issues] = links;
        const short = [COPY.howSrcKsoShort, COPY.howSrcZzoShort];
        statutes([kso, zzo], short, "a sum over the rates");
        for (const [i, act] of [ceiling, tax].entries())
          cites({ ...issues[i], line: issues[i].said }, act, "a sum over the rates");
      }
      cites(caps[2].links[0], payroll.work_accident, "the cost of the job");
      assert.ok(
        caps[2].links[0].said.includes(String(payroll.effective_year)),
        `«${caps[2].links[0].said}» names another year's act`
      );
      assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
    }, path);
  }
});

test("a minimum wage nobody is owed yet says its first day, until it comes", { skip }, async () => {
  // For two weeks in December the pages count under the printed rules of the
  // next year, and a bare «660 €» is then next year's wage read as this one's.
  const { next: _next, ...now } = published("payroll");
  const from = `${now.effective_year + 1}-01-01`;
  const next = { ...now, effective_year: now.effective_year + 1, effective_from: from };
  const eve = `${now.effective_year}-12-31T21:30:00Z`;
  const day = `${now.effective_year}-12-31T22:30:00Z`;
  for (const [path, lang, clock, wage, value, ahead] of [
    ["/how/", "bg", eve, 777, "777 €", true],
    ["/en/how/", "en", eve, 777.5, "€777.50", true],
    ["/how/", "bg", day, 777.5, "777,50 €", false],
  ]) {
    const body = JSON.stringify({
      ...now,
      scheduled_changes: [],
      next: { ...next, min_wage_gross_eur: wage },
    });
    const said = (s) => s.replace(/\s+/g, " ").trim();
    const first = said(dateLong(from, lang));
    await withApp(
      async (page, errors) => {
        const least = said(await page.locator("#ladder .least").innerText());
        assert.ok(least.includes(value), least);
        assert.equal(least.includes(first), ahead, `${clock}: ${least}`);
        // And once in a sentence, over the sums that are only sums of the law.
        const notes = page.locator("main .payroll-note");
        assert.equal(await notes.count(), ahead ? 1 : 0, `${clock}: the page's one note`);
        if (ahead)
          assert.ok(
            said(await page.locator("#pay .show .payroll-note").innerText()).includes(first)
          );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      {},
      async (page) => {
        await page.clock.setFixedTime(new Date(clock));
        await page.route("**/data/published/payroll.json", (route) =>
          route.fulfill({ contentType: "application/json", body })
        );
      }
    );
  }
});

test("the way to /inflacia/ names the year that page will open on", { skip }, async () => {
  // It opens twenty years before the newest whole one, so the year moves on
  // the day January's index lands, and a typed one asks about a year the
  // reader does not then meet.
  const headline = published("hicp_headline");
  const last = Math.max(...Object.keys(headline.index_by_year).map(Number));
  const later = {
    ...headline,
    index_by_year: { ...headline.index_by_year, [last + 1]: headline.latest_index.value },
    latest_index: { ...headline.latest_index, time: `${last + 2}-01` },
  };
  const opens = openingYear(oldMoneyYears(later));
  assert.notEqual(opens, openingYear(oldMoneyYears(headline)), "the later world is not later");
  await withApp(
    async (page) => {
      const link = page.locator('#inflation a[href^="/inflacia/"]');
      const said = (await link.innerText()).replace(/\s+/g, " ");
      assert.match(said, new RegExp(`100 € от ${opens}\\sг\\.`));
    },
    "/how/",
    {},
    (page) => page.route("**/data/published/hicp_headline.json", (r) => r.fulfill({ json: later }))
  );
});

test(
  "a link to a source says what it opens, and small print is not a warning",
  { skip },
  async () => {
    // Three documents under «провери 1», «2» and «3» are three with one name.
    // What the prices since the euro and the pay in the middle are worked from
    // is a link each (P3).
    const { sinceEuro } = countryFirstScreen({ hicpHeadline: published("hicp_headline") });
    const { shapeUrl, anchorUrl } = payLadder({
      sectorSalary: published("sector_salary"),
      salaryDist: published("salary_dist"),
      payroll: payrollToday(),
    });
    for (const path of ["/how/", "/en/how/"]) {
      await withApp(async (page, errors) => {
        await openNotes(page);
        const seen = await page.evaluate(() => ({
          links: [...document.querySelectorAll('main.national a[href^="http"]')]
            .filter((a) => a.checkVisibility())
            .map((a) => a.innerText.replace(/\s+/g, " ").trim()),
          ours: [...document.querySelectorAll("#inflation .src a, #ladder .show .src a")]
            .filter((a) => a.checkVisibility())
            .map((a) => a.getAttribute("href")),
          barred: [...document.querySelectorAll("main.national .ours")].filter(
            (p) => getComputedStyle(p).borderLeftWidth !== "0px"
          ).length,
        }));
        assert.deepEqual(
          seen.links.filter(
            (said) => /^(провери|check)?\s*\d+$/.test(said) || /\bMIR\b/.test(said)
          ),
          [],
          `${path}: links told apart by a number, or by a dataset's code`
        );
        const wages = anchorUrl[path.startsWith("/en/") ? "en" : "bg"];
        for (const input of [sinceEuro.apiUrl, shapeUrl, wages]) {
          assert.ok(seen.ours.includes(input), `${path}: no link to ${input} by our figure`);
        }
        assert.equal(seen.barred, 0, `${path}: small print drawn as a warning`);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, path);
    }
  }
);

test("the country page answers in the reader's language, both ways", { skip }, async () => {
  // Both languages ship in the DOM at once and one is hidden by CSS, which is
  // exactly why a missing string is invisible in review: the person editing
  // only ever sees one of the two. Here the page is read in both.
  //
  // The English half is read at its OWN URL rather than by switching this page,
  // because that is where a reader meets it: `/how/` and `/en/how/` are two
  // documents mounting one component, and each is served with the other
  // language stripped out of its markup. Reading both is also what catches the
  // entry pair going wrong — a second entry declaring `bg` renders the same
  // heading at both addresses and every count on this page stays right.
  const headings = {};
  for (const [path, where] of [
    ["/how/", "main.national .l-bg, main.national .l-en"],
    ["/en/how/", "main.national .l-bg, main.national .l-en"],
  ]) {
    await withApp(async (page, errors) => {
      const empty = await page.evaluate(
        (sel) =>
          [...document.querySelectorAll(sel)]
            .filter((el) => !el.textContent.trim())
            .map((el) => el.className),
        where
      );
      assert.deepEqual(empty, [], `blank language spans on ${path}: ${empty.join(", ")}`);
      headings[path] = (await page.locator("main.national h1").innerText()).trim();
      assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
    }, path);
  }
  assert.ok(
    headings["/how/"] && headings["/en/how/"],
    "the country page's heading is empty in one language"
  );
  assert.notEqual(
    headings["/en/how/"],
    headings["/how/"],
    "/en/how/ renders the same heading as /how/ — the two entries declare the " +
      "same language, so the English tree is the Bulgarian one at a second URL"
  );
});

test("the country page fits a phone, and its wide tables scroll inside it", { skip }, async () => {
  // Five columns do not fit 360px, so each table sits in an `overflow-x: auto`
  // box. The failure that box exists to prevent is the PAGE scrolling sideways
  // instead — which puts the sticky header, the contents list and every
  // paragraph on a horizontal ride at the width most Bulgarian readers arrive
  // at. The two halves are asserted together because dropping the box fixes
  // neither and passes the second on its own.
  for (const width of [360, 390]) {
    await withApp(
      async (page, errors) => {
        await openNotes(page);
        const seen = await page.evaluate(() => ({
          docScroll: document.documentElement.scrollWidth,
          docClient: document.documentElement.clientWidth,
          boxes: [...document.querySelectorAll("main.national .scroll")].map((el) => ({
            over: el.scrollWidth - el.clientWidth,
            inViewport:
              el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1,
          })),
        }));
        assert.ok(
          seen.docScroll <= seen.docClient + 1,
          `/how/ scrolls sideways at ${width}px (${seen.docScroll} against ${seen.docClient})`
        );
        assert.ok(seen.boxes.length >= 4, `/how/ rendered ${seen.boxes.length} scroll boxes`);
        for (const box of seen.boxes) {
          assert.ok(box.inViewport, `a table box reaches past the ${width}px viewport`);
        }
        assert.ok(
          seen.boxes.some((b) => b.over > 0),
          `no table on /how/ overflows its box at ${width}px, so either the ` +
            "tables shrank out of the shape this protects or the box stopped " +
            "clipping and the page is about to scroll instead"
        );
        assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
      },
      "/how/",
      { viewport: { width, height: 780 } }
    );
  }
});

test("a keyboard reader can reach every column of every table", { skip }, async () => {
  // A scroll container is not focusable on its own, and most of these contain
  // no link either, so at a phone width the wedge table's last two columns are
  // unreachable by any keyboard means at all. The box is a tab stop AND carries
  // a name, because a tab stop that announces nothing is its own defect.
  await withApp(
    async (page, errors) => {
      await openNotes(page);
      const boxes = await page.locator("main.national .scroll").evaluateAll((els) =>
        els.map((el) => ({
          tabIndex: el.tabIndex,
          role: el.getAttribute("role"),
          label: (el.getAttribute("aria-label") ?? "").trim(),
        }))
      );
      assert.ok(boxes.length >= 4, `/how/ rendered ${boxes.length} scroll boxes`);
      const names = new Set();
      for (const box of boxes) {
        assert.equal(box.tabIndex, 0, "a table's scroll box is not a tab stop");
        assert.equal(box.role, "region", "a focusable scroll box announces no role");
        assert.ok(box.label, "a focusable scroll box has no accessible name");
        names.add(box.label);
      }
      assert.equal(
        names.size,
        boxes.length,
        `two scroll boxes share a name (${[...names].join(" / ")}) — a landmark ` +
          "list that repeats one label tells a reader which tables exist and not " +
          "which is which"
      );

      // And it actually scrolls once focused, which is the whole point of the
      // attribute rather than a property of having it. One a reader can reach:
      // a chart's own table is in a second `<details>`, still closed.
      const moved = await page.evaluate(async () => {
        const box = [...document.querySelectorAll("main.national .scroll")].find(
          (el) => el.scrollWidth > el.clientWidth && !el.closest("details:not([open])")
        );
        if (!box) return null;
        box.focus();
        const before = box.scrollLeft;
        box.scrollLeft = before + 40;
        return { focused: document.activeElement === box, before, after: box.scrollLeft };
      });
      assert.ok(moved, "no table overflows at this width, so the box under test is the wrong one");
      assert.ok(moved.focused, "the scroll box refused focus");
      assert.ok(moved.after > moved.before, "the focused box did not scroll");
      assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
    },
    "/how/",
    { viewport: { width: 360, height: 780 } }
  );
});

test("mounting adds no second title or description to the head", { skip }, async () => {
  // `<svelte:head>` APPENDS to the real head rather than replacing what the
  // entry file put there, so a component that declares a `<meta
  // name="description">` leaves the reader's page carrying two — and a crawler
  // that DOES run the bundle takes the first, which is no longer the one
  // somebody edited.
  //
  // `head > title` and not `title`: a `<title>` inside an SVG is the accessible
  // name of a shape, and a chart hangs one on every point it lets a pointer
  // find, and a bare selector counts those too. `App.svelte` and `How.svelte`
  // each carry a comment saying the description belongs in the entry file; this
  // is the check behind it, and it needs a browser because the tag never exists
  // until the bundle mounts.
  for (const path of ["/", "/how/"]) {
    await withApp(
      async (page, errors) => {
        const head = await page.evaluate(() => ({
          titles: [...document.querySelectorAll("head > title")].map((el) => el.textContent),
          descriptions: document.querySelectorAll('meta[name="description"]').length,
          canonicals: document.querySelectorAll('link[rel="canonical"]').length,
        }));
        assert.equal(head.titles.length, 1, `${path} has titles: ${head.titles.join(" | ")}`);
        assert.ok(head.titles[0]?.trim(), `${path} mounted an empty title`);
        assert.equal(
          head.descriptions,
          1,
          `${path} carries ${head.descriptions} descriptions once mounted — see ` +
            "docs/seo.md §'Why not hydration'. The description belongs in the " +
            "entry file, never in <svelte:head>."
        );
        assert.equal(head.canonicals, 1, `${path} carries ${head.canonicals} canonical links`);
        assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
      },
      path,
      {}
    );
  }
});

test("the country page's stat rows leave no orphaned cell", { skip }, async () => {
  // The rule the national strip is already held to, on the page that repeats
  // the shape seven times with one to four cards per row. `flex: 1 1 190px` in
  // a wrapping row is what makes a lone last card fill its row instead of
  // sitting at a third of the width beside two empty cells; a fixed column
  // count would look identical at one width and leave the hole at another.
  for (const width of [1280, 768, 390]) {
    await withApp(
      async (page, errors) => {
        await openNotes(page);
        const groups = await page.locator("main.national .stats").evaluateAll((els) =>
          els.map((el) =>
            [...el.children].map((k) => {
              const r = k.getBoundingClientRect();
              return { top: Math.round(r.top), right: Math.round(r.right) };
            })
          )
        );
        assert.ok(groups.length >= 4, `/how/ rendered ${groups.length} stat rows`);
        for (const [i, cards] of groups.entries()) {
          const rows = new Map();
          for (const c of cards) {
            const key = [...rows.keys()].find((t) => Math.abs(t - c.top) < 4) ?? c.top;
            rows.set(key, [...(rows.get(key) ?? []), c]);
          }
          const full = Math.max(...cards.map((c) => c.right));
          for (const [top, row] of rows) {
            const reached = Math.max(...row.map((c) => c.right));
            assert.ok(
              full - reached < 8,
              `at ${width}px, stat group ${i}'s row at y=${top} stops ` +
                `${full - reached}px short of the others — its last card is ` +
                "followed by an empty cell"
            );
          }
        }
        assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
      },
      "/how/",
      { viewport: { width, height: 900 } }
    );
  }
});

test("the labour-cost chart draws a partition rather than three washes", { skip }, async () => {
  // The one suite that runs the app, and the only thing that would notice this
  // chart rendering blank. Three properties, and each fails as a picture that
  // still looks like a chart:
  //
  //  - the three bands are all painted. An unfilled one leaves a gap the eye
  //    reads as a fourth category nobody named.
  //  - they meet. The bands are a partition in `mirror.js#bgLabourCost`, and a
  //    geometry bug that left daylight between two of them would draw the wedge
  //    as bigger or smaller than it is while every number on the page stayed
  //    right.
  //  - the top of the stack is the top of the plot. The employer's band is the
  //    part a reader has never seen, so a stack that stopped short would drop
  //    exactly the series this chart was added for.
  await withApp(async (page, errors) => {
    await openNotes(page);
    const svg = page.locator("svg.lc").first();
    assert.ok(await svg.count(), "the labour-cost chart is not on /how/ at all");

    for (const cls of ["lc-net", "lc-employee", "lc-employer"]) {
      const fill = await page
        .locator(`.${cls}`)
        .first()
        .evaluate((el) => getComputedStyle(el).fill);
      assert.ok(fill && fill !== "none", `.${cls} is unfilled (fill: ${fill})`);
    }

    // Sampled down one column of the plot: every y from the top of the frame to
    // the baseline has to be inside exactly one band.
    const gaps = await svg.evaluate((el) => {
      const bands = ["lc-net", "lc-employee", "lc-employer"].map((c) =>
        el.querySelector(`path.${c}`)
      );
      const baseY = Number(el.querySelector("line.lc-base").getAttribute("y1"));
      const x = Number(el.querySelector("line.lc-cap").getAttribute("x1")) - 20;
      const out = [];
      for (let y = 11; y < baseY - 1; y += 0.5) {
        const hits = bands.filter((b) => b.isPointInFill(new DOMPoint(x, y))).length;
        if (hits === 0) out.push(y);
      }
      return { gaps: out.length, baseY };
    });
    assert.equal(
      gaps.gaps,
      0,
      `${gaps.gaps} sampled heights fall in no band at all — the stack has holes, ` +
        "so the wedge it draws is not the wedge it computes"
    );

    // The key names every band that is drawn, and nothing that is not.
    assert.equal(await page.locator("svg.lc").count(), await page.locator(".lc-key").count());
    const keyText = await page.locator(".lc-key").first().innerText();
    assert.ok(keyText.trim().length > 0, "the chart's key rendered empty");

    // The denominator is stated under the picture. Every percentage on this
    // chart is a share of the labour cost, and the other chart on this page is
    // the same euros over the gross — a figure ten points lower and as true.
    const denom = await page.locator(".lc-denom").first().innerText();
    assert.match(denom, /всичко, което фирмата плаща|everything the (firm|company) pays/);

    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

test("the two wedge charts state different denominators and share no axis", { skip }, async () => {
  // `docs/math.md` §"Which rate goes into the annuity" refuses this blur for
  // the three mortgage rates. Here it is two charts on one page measuring the
  // same euros: 22.4% of gross and 34.7% of labour cost. Drawn on one axis, or
  // captioned without their bases, a reader cannot say which they are reading.
  await withApp(async (page, errors) => {
    await openNotes(page);
    assert.ok(await page.locator("svg.wedge").count(), "the gross-side chart is missing");
    assert.ok(await page.locator("svg.lc").count(), "the labour-cost chart is missing");

    const gross = await page.locator(".wedge-key").first().innerText();
    const cost = await page.locator(".lc-key").first().innerText();
    assert.notEqual(
      gross.trim(),
      cost.trim(),
      "both charts carry the same key, so nothing on screen says they are measured " +
        "against different denominators"
    );

    // Both mark the ceiling, which is what lets a reader line them up, and
    // that is the ONLY thing they are allowed to share.
    assert.ok(await page.locator("line.wedge-cap").count());
    assert.ok(await page.locator("line.lc-cap").count());

    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

test("the unemployment curve is drawn, from zero, with the survey's caveat", { skip }, async () => {
  // The figure above it is 3,0% and the series behind it runs from a 6,7%
  // lockdown month, so a cropped axis would draw the fall as unemployment
  // ending. And the caveat is what stops the number being read as the one in
  // the news: this is the labour force survey's count, not the people
  // registered at the labour offices, which is a different and larger figure.
  await withApp(async (page, errors) => {
    const chart = page.locator("main #work .chart");
    assert.equal(await chart.locator("svg.pane .plot-line").count(), 1, "no line was drawn");
    const labels = await chart
      .locator(".yaxis .plot-tick")
      .evaluateAll((els) => els.map((el) => el.textContent.trim()));
    assert.ok(labels.length >= 4, `the unemployment axis drew ${labels.length} ticks`);
    const values = labels.map((label) => Number(label.replace(/[^\d]/g, "")));
    assert.equal(Math.min(...values), 0, `the axis floors at ${Math.min(...values)}%`);
    const steps = values.slice(1).map((v, i) => v - values[i]);
    for (const step of steps) {
      assert.ok(
        Math.abs(step - steps[0]) < 1e-9,
        `the axis labels ${labels.join(" \u00b7 ")} are not evenly spaced`
      );
    }
    // The years under the plot, so a reader can say WHEN the peak was.
    assert.ok(
      (await chart.locator(".xyears .plot-tick").count()) >= 3,
      "the plot has no time axis"
    );
    const caveat = await page.locator("main #work .note").first().innerText();
    assert.match(caveat, /бюрата по труда|labour offices/);
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  }, "/how/");
});

test(
  "each chart on the country page is read by pointer, finger and key, and published",
  {
    skip,
  },
  async () => {
    // The same reading `/market/` gives its charts (`render-figures.mjs`), and
    // the same table under each: a `<title>` reaches a mouse and nothing else,
    // and the table is the text alternative and the way to one exact cell.
    for (const width of [1280, 360]) {
      await withApp(
        async (page, errors) => {
          await openNotes(page);
          const plots = await page.locator("main.national figure.chart .plot").count();
          const tables = page.locator("main.national details.numbers");
          assert.equal(await tables.count(), plots, `${plots} charts and their tables`);
          for (let i = 0; i < plots; i += 1) {
            assert.ok((await tables.nth(i).locator("tbody tr").count()) > 4, `table ${i}`);
            assert.match(await tables.nth(i).locator("summary").innerText(), /\d/, `table ${i}`);
          }
          // A year prices rose in is drawn as what it is to the reader, money
          // lost, and one they fell in as money kept. In green, 14,3% read as
          // the good year. A rect with no rule at all is black.
          const paint = await page.evaluate(() => {
            const probe = document.createElement("span");
            document.body.append(probe);
            const token = (name) => {
              probe.style.color = `var(${name})`;
              return getComputedStyle(probe).color;
            };
            const [rose, fell] = [token("--erode"), token("--real")];
            const bars = [...document.querySelectorAll("main.national .plot-bar")].map((bar) => {
              const says = bar.querySelector("title").textContent;
              // The year still running is an outline, so its line has the hue.
              const { fill, stroke } = getComputedStyle(bar);
              return { says, hue: bar.classList.contains("open") ? stroke : fill };
            });
            probe.remove();
            return { rose, fell, bars };
          });
          for (const { says, hue } of paint.bars)
            assert.equal(hue, / [−-]/.test(says) ? paint.fell : paint.rose, says);
          // The inflation years, unemployment, and the two pay curves.
          await chartsRead(page, { main: "main.national", width, charts: 4 });
          // The pay curves are read on their own scale (`readout.js#nearest`),
          // and below the ceiling every sample has the same rates, so the pay
          // is what says which sample the readout took.
          for (const plot of await page
            .locator("main.national .plot:has(svg.wedge, svg.lc)")
            .all()) {
            const marks = plot.locator("rect.plot-hit");
            const count = await marks.count();
            await plot.scrollIntoViewIfNeeded();
            for (const j of [1, Math.floor(count / 2), count - 2]) {
              const mark = await marks.nth(j).boundingBox();
              await page.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2);
              const pay = (await marks.nth(j).locator("title").textContent()).split(": ")[0];
              const read = await plot.locator("p.readout").innerText();
              assert.ok(
                read.startsWith(`${pay} · `),
                `the pointer is on ${pay}, the readout «${read}»`
              );
            }
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/how/",
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test(
  "a figure written on the yearly columns names its year and lies on none, and the newest is over them",
  { skip },
  async () => {
    // Over a phone's columns a figure is as wide as three of them, so one that
    // stands on another year's column is read as that year's.
    for (const width of [360, 390, 1440]) {
      await withApp(
        async (page, errors) => {
          const seen = await page.evaluate(() => {
            const figure = document
              .querySelector("main.national svg.pane .plot-bar")
              .closest("figure");
            const bars = [...figure.querySelectorAll(".plot-bar")].map((el) => ({
              year: el.querySelector("title").textContent.slice(0, 4),
              box: el.getBoundingClientRect(),
            }));
            const over = (a, b) =>
              a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            const labels = [...figure.querySelectorAll(".marks span")].map((el) => ({
              text: el.textContent.trim(),
              // A line of the grid through the figure, with no ground to stop it.
              struck:
                getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)" &&
                [...figure.querySelectorAll(".plot-grid")].some((line) =>
                  over(el.getBoundingClientRect(), line.getBoundingClientRect())
                ),
              on: bars.filter((b) => over(el.getBoundingClientRect(), b.box)).map((b) => b.year),
            }));
            const when = figure.querySelector(".figure .when").textContent;
            return { labels, when, newest: bars.at(-1).year };
          });
          assert.ok(seen.labels.length, "the plot has no figure of its own written on it");
          assert.ok(seen.when.includes(seen.newest), JSON.stringify(seen));
          for (const { text, on, struck } of seen.labels) {
            assert.match(text, /^\d{4}: [+−-]/, `«${text}» names no year`);
            assert.deepEqual(on, [], `at ${width}px «${text}» lies on the column of ${on}`);
            assert.equal(struck, false, `at ${width}px a gridline runs through «${text}»`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/how/",
        { viewport: { width, height: 844 } }
      );
    }
  }
);

test("a chart's own words stay apart when its series turns", { skip }, async () => {
  // Today the peaks are years back and the newest year rose. With a peak a few
  // months ago its label can run past the edge, and a year of falling prices has
  // to be said with its sign by the figure over the columns.
  const prices = structuredClone(published("hicp_headline"));
  const [before, newest] = Object.keys(prices.index_by_year).slice(-2);
  prices.index_by_year[newest] = prices.index_by_year[before] * 0.98;
  prices.headline_rate_pct = -2;
  const last = prices.ref_period.slice(0, 4) > newest ? prices.ref_period.slice(0, 4) : newest;
  const jobless = structuredClone(published("unemployment"));
  const months = Object.keys(jobless.series_by_period);
  const values = Object.values(jobless.series_by_period).reverse();
  jobless.series_by_period = Object.fromEntries(months.map((month, i) => [month, values[i]]));
  jobless.value = values.at(-1);
  for (const width of [360, 1280]) {
    await withApp(
      async (page, errors) => {
        const charts = await page.locator(".plot > .marks").evaluateAll((all) =>
          all.map((marks) => {
            const plot = marks.parentElement.getBoundingClientRect();
            const labels = [...marks.children].map((el) => ({
              text: el.textContent,
              box: el.getBoundingClientRect(),
            }));
            const over = (a, b) =>
              a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            return {
              said: labels.map(({ text }) => text),
              figure: (marks.closest("figure").querySelector(".figure")?.innerText ?? "").replace(
                /\s+/g,
                " "
              ),
              crossed: labels
                .filter(({ box }, i) => labels.some((b, j) => j !== i && over(box, b.box)))
                .map(({ text }) => text),
              out: labels
                .filter(({ box }) => box.left < plot.left - 1 || box.right > plot.right + 1)
                .map(({ text }) => text),
            };
          })
        );
        for (const { said, crossed, out } of charts) {
          assert.deepEqual(crossed, [], `${width}px: one over another in ${said}`);
          assert.deepEqual(out, [], `${width}px: past the plot's edge in ${said}`);
        }
        assert.ok(
          charts.some(({ figure }) => figure.startsWith("−2,0%") && figure.includes(last)),
          JSON.stringify(charts)
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/how/",
      { viewport: { width, height: 844 } },
      async (page) => {
        await page.route("**/data/published/hicp_headline.json", (r) =>
          r.fulfill({ json: prices })
        );
        await page.route("**/data/published/unemployment.json", (r) =>
          r.fulfill({ json: jobless })
        );
      }
    );
  }
});

test(
  "the country page offers Eurostat's tables as files, and nobody else's",
  { skip },
  async () => {
    // НСИ forbid a derived or composite work and БНБ permit their figures only
    // unaltered, so the wage grid, the ladder and the payroll table are not
    // offered; ДВ is a law, not a dataset. What remains is Eurostat's three: the
    // yearly rates over their index, the basket and unemployment.
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          await openNotes(page);
          const anchors = await filesOffered(page, { main: "main.national", route: "/how/", lang });
          assert.deepEqual(anchors, ["inflation", "basket", "work"]);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        lang === "en" ? "/en/how/" : "/how/"
      );
    }
  }
);

test("each basket group opens its own list on /ceni/", { skip }, async () => {
  // The basket table names thirteen groups and /ceni/ lists every item in
  // them, narrowed by its menu (`view/prices.js#startGroup`). A link naming a
  // group that menu does not know opens the whole list, which reads as a link
  // to nothing in particular.
  const rows = priceRows(published("hicp_items"));
  const known = new Set(priceGroups(rows).map((g) => g.code));
  for (const lang of ["bg", "en"]) {
    await withApp(
      async (page, errors) => {
        const hrefs = await page
          .locator("#basket table tbody th a")
          .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
        assert.equal(hrefs.length, 13, hrefs.join(" "));
        for (const href of hrefs) {
          const url = new URL(href, "https://vyarno.bg");
          assert.equal(url.pathname, lang === "en" ? "/en/ceni/" : "/ceni/", href);
          const group = startGroup(rows, url.searchParams.get("g"));
          assert.ok(known.has(group), `${href} names no group /ceni/'s menu offers`);
        }
        assert.equal(new Set(hrefs).size, 13, "two groups open the same list");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      lang === "en" ? "/en/how/" : "/how/"
    );
  }
});

test("every section answers its heading with one figure, then draws it", { skip }, async () => {
  // The page's own order: a question, the figure that answers it, then the
  // picture. A section that opens on its chart, or puts a paragraph before the
  // figure, leaves a reader to work the answer out, which is what the notes
  // under it are for.
  for (const path of ["/how/", "/en/how/"]) {
    await withApp(async (page, errors) => {
      const said = await page.locator("main.national section.desk").evaluateAll((els) =>
        els.map((el) => {
          const figure = el.querySelector(".figure");
          const between = document.createRange();
          between.setStartAfter(el.querySelector(".say > h2"));
          between.setEndBefore(figure);
          return {
            id: el.id,
            answer: figure.querySelector("b").innerText.trim(),
            what: figure.querySelector(".what").innerText.trim(),
            before: between.toString().trim(),
            drawn: Boolean(el.querySelector(".show :is(.chart, table, .ten, .hundred)")),
            open: el.querySelectorAll("details[open]").length,
          };
        })
      );
      assert.deepEqual(
        said.map((s) => s.id),
        ["inflation", "basket", "ladder", "pay", "work"]
      );
      for (const { id, answer, what, before, drawn, open } of said) {
        assert.match(answer, /\d/, `${path}#${id} answers «${answer}»`);
        assert.ok(what, `${path}#${id} never says what ${answer} is`);
        assert.equal(before, "", `${path}#${id} puts words between its question and its figure`);
        assert.ok(drawn, `${path}#${id} draws nothing beside its answer`);
        assert.equal(open, 0, `${path}#${id} opens on its working`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test(
  "the row of ten is drawn to the pay under it, with the average across it",
  { skip },
  async () => {
    // The picture carries two claims: the people grow with their pay, and
    // whoever stands under the line earns less than the average. Both are read
    // off the drawing, because the words on the line are right either way.
    for (const width of [1280, 360]) {
      await withApp(
        async (page, errors) => {
          const seen = await page.evaluate(() => {
            const box = (el) => el.getBoundingClientRect();
            const row = document.querySelector("#ladder .ten");
            return {
              line: box(row.querySelector(".line")).bottom,
              people: [...row.querySelectorAll("li")].map((li) => ({
                top: box(li.querySelector(".body")).top,
                tall: box(li.querySelector(".body")).height,
                pay: Number(li.querySelector(".pay").innerText.replace(/\D/g, "")),
                said: box(li.querySelector(".pay")),
              })),
              words: row.querySelector(".line").innerText,
            };
          });
          assert.equal(seen.people.length, 10);
          const [first] = seen.people;
          for (const [i, person] of seen.people.slice(0, 9).entries()) {
            const scale = person.tall / person.pay / (first.tall / first.pay);
            assert.ok(
              Math.abs(scale - 1) < 0.03,
              `person ${i + 1} is drawn at ${scale} of the scale`
            );
          }
          // The last tenth has no top pay: the same figure as the ninth, said as
          // «над», and taller than everybody.
          assert.equal(seen.people[9].pay, seen.people[8].pay);
          assert.ok(seen.people[9].tall > seen.people[8].tall);
          const under = seen.people.filter((p) => p.top >= seen.line).length;
          assert.match(seen.words, new RegExp(`поне ${under}$`), `${under} are under it`);
          // Ten figures of four digits on a phone, none running into the next.
          for (const [i, person] of seen.people.slice(1).entries()) {
            assert.ok(
              person.said.left >= seen.people[i].said.right - 0.5,
              `labels ${i + 1} and next`
            );
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/how/",
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test("the 100 € and the basket are drawn to the figures beside them", { skip }, async () => {
  await withApp(async (page, errors) => {
    const drawn = await page.evaluate(() => {
      const wide = (el) => el.getBoundingClientRect().width;
      const figure = (el) => Number(el.innerText.replace(",", ".").replace(/[^\d.]/g, ""));
      return {
        parts: ["pay-net", "pay-ins", "pay-tax"].map((c) => ({
          wide: wide(document.querySelector(`#pay .pay-bar .${c}`)),
          euro: figure(document.querySelector(`#pay .pay-key .${c} b`)),
        })),
        rows: [...document.querySelectorAll("#basket tbody tr")].map((tr) => ({
          bar: wide(tr.querySelector(".track i")),
          fell: tr.querySelector(".track i").classList.contains("fell"),
          said: tr.querySelector(".rise .by").innerText.trim(),
          rate: figure(tr.querySelector(".rise .by")),
        })),
      };
    });
    const whole = drawn.parts.reduce((s, p) => s + p.euro, 0);
    assert.equal(Math.round(100 * whole), 10000, "the parts of 100 € do not add up to 100 €");
    const per = drawn.parts[0].wide / drawn.parts[0].euro;
    for (const part of drawn.parts) {
      assert.ok(Math.abs(part.wide - per * part.euro) < 1.5, `${part.euro} € is ${part.wide}px`);
    }
    // The biggest rise first, and a fall under every rise.
    const rates = drawn.rows.map((r) => (r.fell ? -r.rate : r.rate));
    assert.deepEqual(
      rates,
      [...rates].sort((a, b) => b - a),
      "the rises are out of order"
    );
    for (const row of drawn.rows) {
      assert.equal(row.fell, /^[−-]/.test(row.said), `«${row.said}» is drawn the other way`);
      const share = row.bar / row.rate / (drawn.rows[0].bar / drawn.rows[0].rate);
      if (row.rate >= 1) assert.ok(Math.abs(share - 1) < 0.08, `«${row.said}» is off the scale`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("at 320px and 200% text, every note open, nothing scrolls sideways", { skip }, async () => {
  // And with the web font held back, when the page is drawn in the wider spare.
  const held = (page) => page.route("**/*.woff2", () => {});
  for (const [path, before] of [
    ["/how/", null],
    ["/en/how/", null],
    ["/how/", held],
    ["/en/how/", held],
  ]) {
    await withApp(
      async (page, errors) => {
        await page.addStyleTag({ content: "html { font-size: 200% }" });
        await openNotes(page);
        await page.waitForTimeout(300);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.equal(wide, 320, `${path} is ${wide}px wide at 320px`);
        // Ten figures on one line, at the size a reader with weak eyesight set.
        const run = await page.evaluate(() => {
          const at = [...document.querySelectorAll("#ladder .pay")].map((el) => {
            const range = document.createRange();
            range.selectNodeContents(el.lastChild.nodeType === 3 ? el.lastChild : el);
            return range.getBoundingClientRect();
          });
          return at.slice(1).filter((r, i) => r.left < at[i].right - 0.5).length;
        });
        const where = `${path}${before ? " before its font" : ""}`;
        assert.equal(run, 0, `${where}: ${run} of the ten figures run into the next`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true },
      before
    );
  }
});

test("on paper a row of the basket stays a row", { skip }, async () => {
  // Each group's link prints its address, which in a column a thumb wide ran 21
  // lines.
  await withApp(
    async (page, errors) => {
      await page.emulateMedia({ media: "print" });
      const rows = await page
        .locator("#basket tbody tr")
        .evaluateAll((all) => all.map((tr) => Math.round(tr.getBoundingClientRect().height)));
      assert.equal(rows.length, 13);
      assert.ok(Math.max(...rows) < 110, `a printed row is ${Math.max(...rows)}px tall`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/how/",
    { viewport: { width: 794, height: 1123 } }
  );
});

test.after(shutdown);
