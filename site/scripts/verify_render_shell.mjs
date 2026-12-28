/**
 * The page as a whole: that it mounts, that it logs nothing, and the parts
 * every route shares.
 *
 * What lands here is what belongs to no single region — the client replacing
 * the prerendered shell rather than appearing beside it, the console staying
 * empty, the footer's route to donating, the language and theme toggles, the
 * two documentary pages, and the accessibility guarantees that hold across
 * routes rather than inside one component.
 *
 * The console assertion is the point of the whole render suite and every test
 * in it repeats it: a component that throws during render leaves the
 * surrounding markup standing, so asserting on elements alone passes on a page
 * the visitor sees as half-drawn.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { DIST, SITE, attribution } from "./render-dist.mjs";
import { READY, searchPrices, shutdown, skip, withApp } from "./render-harness.mjs";
import { payrollToday, published } from "./published-payload.mjs";
import { bgNetSalary, payrollParams, wageGap } from "../src/lib/mirror.js";
import { COPY } from "../src/lib/content.js";
import { amountText } from "../src/lib/format.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { PRERENDERED } from "./prerender.mjs";

test("the built page mounts over the shell rather than beside it", { skip }, async () => {
  await withApp(async (page, errors) => {
    // One of each landmark. `mount()` appends, so a build that stopped
    // emptying #app would draw the header, the explainer and the footer twice
    // — with the second copy live and the first one frozen at build time.
    for (const [what, selector] of [
      ["header", "header.site"],
      ["h1", "main h1"],
      ["explainer band", ".explain-band"],
      ["footer", "footer.site"],
    ]) {
      assert.equal(await page.locator(selector).count(), 1, `${what} appears twice`);
    }
    const [build, named] = await page.evaluate(() => [
      document.querySelector("footer.site .build").textContent,
      document.documentElement.dataset.build,
    ]);
    assert.equal(build, named, "the live footer names another build than the page does");
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  });
});

/**
 * Record what the served page looked like, in the page, before the bundle
 * replaced it. `DOMContentLoaded` is after the stylesheet and before the
 * payloads the mount waits for, so this is the reader's first paint.
 */
const FIRST_PAINT = (page) =>
  page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const top = (sel) => {
        const el = document.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().top + scrollY) : null;
      };
      const wait = document.querySelector(".wait");
      window.__first = {
        live: document.querySelector("#app").hasAttribute("data-live"),
        promise: top(".keeps"),
        card: top(".wait .m-card"),
        strip: top("section.strip"),
        said: wait ? wait.innerText.replace(/\s+/g, " ").trim() : null,
        bare: wait
          ? [...wait.querySelectorAll(".shape")].filter((e) => !e.closest("[aria-hidden=true]"))
              .length
          : null,
      };
      if (window.__goToStrip) {
        document.querySelector("section.strip").scrollIntoView();
        window.__first.stripInWindow = Math.round(
          document.querySelector("section.strip").getBoundingClientRect().top
        );
      }
    });
  });

test(
  "a calculator that is slow to arrive says so, and a printed one does not",
  { skip },
  async () => {
    // A stalled file the page is about leaves grey boxes on the screen for as
    // long as a request may take, and a script that never came for ever.
    await withApp(
      async (page) => {
        let release;
        const stalled = new Promise((resolve) => (release = resolve));
        await page.route("**/data/published/hicp_headline.json", async (route) => {
          await stalled;
          await route.continue();
        });
        await page.goto(new URL("/", page.url()).href, { waitUntil: "domcontentloaded" });
        const late = page.locator(".wait .late");
        const wordsOf = () =>
          late.evaluate((el) =>
            [...el.children]
              .filter((one) => one.getClientRects().length)
              .map((one) => getComputedStyle(one, "::before").content)
              .join()
          );
        assert.equal(await late.isVisible(), false, "said before there is anything to say");
        await late.waitFor({ state: "visible", timeout: 6000 });
        assert.equal(await wordsOf(), `"${COPY.calcLate.bg}"`);
        assert.ok((await late.boundingBox()).height > 10, "drawn with no height");
        await page.emulateMedia({ media: "print" });
        assert.equal(await late.isVisible(), false, "on paper it never arrives");
        await page.emulateMedia({ media: "screen" });
        release();
        await page.waitForSelector("#app[data-live]", { state: "attached" });
        assert.equal(await late.count(), 0, "still there under the calculator");
      },
      "/legal/",
      // The stylesheet switches every animation off for these readers.
      { reducedMotion: "reduce" }
    );
  }
);

for (const [width, height] of [
  [360, 740],
  [1280, 900],
]) {
  test(
    `at ${width}px the calculator mounts into a place already kept for it`,
    { skip },
    async () => {
      // The build cannot serve the cards, and with nothing in their place the
      // country strip opened directly under the heading: the mount then put
      // several screens of cards above it, and the reader watched one page become
      // another. So the first paint is asserted against the mounted page — what
      // was on the first screen stays, and what was under it is still under it.
      await withApp(
        async (page, errors) => {
          const first = await page.evaluate(() => window.__first);
          assert.ok(first && !first.live, "the first paint was not read before the mount");
          assert.ok(first.card !== null, "the served page keeps no place for the calculator");
          assert.ok(
            first.strip >= height,
            `the strip opens at y=${first.strip} on a ${height}px first screen, and the mount moves it`
          );
          // The question, its switch and the promise, in the language served,
          // and nothing worked out. A «зареждане» here is what a crawler
          // indexes as the page.
          const { netPay, basisNet, basisGross, privacy } = COPY;
          const asks = [netPay, basisNet, basisGross, privacy].map((copy) => copy.bg);
          assert.equal(first.said, asks.join(" "));
          assert.equal(first.bare, 0, "an empty shape is exposed to a screen reader");

          const now = await page.evaluate(() => {
            const top = (sel) =>
              Math.round(document.querySelector(sel).getBoundingClientRect().top + scrollY);
            return {
              promise: top(".m-pay .keeps"),
              card: top(".m-pay"),
              strip: top("section.strip"),
            };
          });
          assert.equal(now.card, first.card, "the pay card does not open where its place was kept");
          assert.ok(
            Math.abs(now.promise - first.promise) <= 2,
            `the privacy promise moved from y=${first.promise} to y=${now.promise} at the mount`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/",
        { viewport: { width, height } },
        FIRST_PAINT
      );
    }
  );
}

test(
  "a reader already past the calculator keeps their place when it mounts",
  { skip },
  async () => {
    // On a slow connection the strip and the explainer are readable long before
    // the bundle lands, and the cards then arrive ABOVE whoever is reading them.
    // Nothing under the calculator changes at the mount, so the same distance
    // from the end of the page is the same sentence.
    await withApp(
      async (page, errors) => {
        const first = await page.evaluate(() => window.__first);
        assert.ok(first && !first.live, "the first paint was not read before the mount");
        const now = await page.evaluate(() =>
          Math.round(document.querySelector("section.strip").getBoundingClientRect().top)
        );
        assert.ok(
          Math.abs(now - first.stripInWindow) <= 2,
          `the strip was at y=${first.stripInWindow} in the window and the mount left it at y=${now}`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width: 360, height: 740 } },
      async (page) => {
        await page.addInitScript(() => {
          window.__goToStrip = true;
        });
        await FIRST_PAINT(page);
      }
    );
  }
);

test("a link to one of the calculator's cards opens the page on it", { skip }, async () => {
  // The menus link to these five. The browser jumps to the served heading and
  // the mount then draws screens of cards above it, so a heading that only the
  // script writes, or one nobody holds in place, leaves the reader on the title
  // or past the footer of what they asked for.
  const ids = ["q-raise-h", "q-place-h", "q-cash-h", "q-rent-h", "q-home-h"];
  for (const file of ["index.html", join("en", "index.html")]) {
    const html = readFileSync(join(DIST, file), "utf8");
    for (const id of ids) assert.match(html, new RegExp(`<h3 id="${id}"`), `${file}: no #${id}`);
  }
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    for (const id of ids) {
      await withApp(
        async (page, errors) => {
          const at = await page.locator(`#${id}`).evaluate((el) => {
            const bar = getComputedStyle(document.documentElement).getPropertyValue("--masthead-h");
            return { top: el.getBoundingClientRect().top, bar: parseFloat(bar) || 0 };
          });
          assert.ok(
            at.top >= at.bar && at.top < at.bar + 120,
            `/#${id} at ${viewport.width}px: the heading is at ${at.top}, under a bar of ${at.bar}`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        `/#${id}`,
        { viewport }
      );
    }
  }
});

test(
  "what dates the page is under the answer on a phone and over the calculator on a desk",
  {
    skip,
  },
  async () => {
    // Never over the title, which stands where every other page's does.
    for (const [width, under, over] of [
      [390, ".m-results", ".m-inputs"],
      [1440, ".lede", ".m-pay"],
    ]) {
      await withApp(
        async (page) => {
          const strip = page.locator(".data-strip");
          assert.equal(
            await strip.count(),
            1,
            `${width}px draws the strip ${await strip.count()}x`
          );
          const box = await strip.boundingBox();
          const before = await page.locator(under).first().boundingBox();
          const after = await page.locator(over).boundingBox();
          assert.ok(
            box.y >= before.y + before.height - 1,
            `${width}px: the strip is over ${under}`
          );
          assert.ok(box.y + box.height <= after.y, `${width}px: the strip is under ${over}`);
        },
        "/",
        { viewport: { width, height: 844 } }
      );
    }
  }
);

test("the calculator keeps its place as the strip's bold face arrives", { skip }, async () => {
  // A face still on its way is drawn in the stack's fallback, and a line holding
  // Plex and the fallback at once is as tall as the taller of the two: with
  // Courier New's metrics, the strip's rate in bold moves the calculator a pixel
  // as the file lands. The stand-in is a Plex face given Courier New's ascent and
  // descent, so the widths stay Plex's and every runner draws it.
  let release;
  const arrived = new Promise((done) => (release = done));
  await withApp(
    async (page, errors) => {
      try {
        const standIns = await page.evaluate(async () => {
          const semibold = [...document.styleSheets]
            .flatMap((sheet) => [...sheet.cssRules])
            .filter((rule) => rule instanceof CSSFontFaceRule)
            .filter((rule) => rule.style.fontFamily.includes("IBM Plex Sans"))
            .filter((rule) => rule.style.fontWeight === "600");
          for (const rule of semibold) {
            const face = new FontFace("Courier stand-in", rule.style.getPropertyValue("src"), {
              unicodeRange: rule.style.getPropertyValue("unicode-range"),
              weight: "100 900",
              ascentOverride: "83.25%",
              descentOverride: "30.03%",
              lineGapOverride: "0%",
            });
            document.fonts.add(await face.load());
          }
          document.documentElement.style.setProperty(
            "--sans",
            '"IBM Plex Sans", "Courier stand-in", sans-serif'
          );
          return semibold.length;
        });
        assert.ok(standIns > 0, "no Plex Sans 600 face to build the stand-in from");
        const inBold = () =>
          page.evaluate(() => document.fonts.check('700 12px "IBM Plex Sans"', "1"));
        assert.equal(await inBold(), false, "the bold face arrived before the test let it");
        const card = () =>
          page.evaluate(async () => {
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            return document.querySelector(".m-pay").getBoundingClientRect().top + scrollY;
          });
        const before = await card();
        release();
        await page.evaluate(() => document.fonts.load('700 12px "IBM Plex Sans"', "Д1 "));
        assert.equal(await inBold(), true, "the bold face never arrived");
        assert.equal(await card(), before, "the pay card moves as the strip's bold face arrives");
        assert.deepEqual(errors, [], errors.join(" | "));
      } finally {
        release();
      }
    },
    "/",
    {},
    (page) =>
      page.route(/IBMPlexSans-Bold-/, async (route) => {
        await arrived;
        await route.continue().catch(() => {});
      })
  );
});

test("the calculator renders with no console errors", { skip }, async () => {
  await withApp(async (page, errors) => {
    // Every region, so a component that silently rendered nothing is caught.
    // `header.site` and `.explain-band` are not on this list, and the test
    // above is why: it counts both to EXACTLY one on this same route, which is
    // the same claim with the duplicate case closed as well. A second entry
    // that cannot go red while a broader one stays green is a second thing to
    // update rather than a second guard (docs/testing-strategy.md §"What does
    // NOT get a test").
    for (const [what, selector] of [
      ["skip link", "a.skip"],
      ["as-of strip", ".data-strip"],
      ["pay field", ".m-grid .m-pay"],
      ["inputs card", ".m-grid .m-inputs"],
      ["results card shell", ".m-grid .m-results"],
      ["basket sliders", "#sliders .cat"],
      ["results card", ".r-big"],
      ["result rows", ".r-row"],
      ["method drawer", "details.how"],
      ["national strip", ".strip .stat"],
      ["footer", "footer"],
    ]) {
      assert.ok(await page.locator(selector).first().count(), `${what} (${selector}) is missing`);
    }
    assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
  });
});

test("the sticky masthead paints a ground of its own, in both themes", { skip }, async () => {
  // The bar is `position: sticky` over scrolling prose, so its background is
  // the whole of what separates the two. Pointing it at a custom property that
  // does not exist is not an error anywhere in the toolchain: the declaration
  // becomes invalid at computed-value time, `background-color` resolves to
  // transparent, and every route on the site scrolls THROUGH its own header in
  // both themes with the render suites green.
  //
  // `verify_render_contrast.mjs` cannot stand in for this. It composites the
  // ancestor layers behind a piece of text and SKIPS any layer at alpha 0, so a
  // header with no ground is measured against the body ground it assumes is
  // behind — the reading it would give if the defect were not there.
  //
  // Both themes, through the control a reader presses, because `--hdr` is
  // declared once per theme block and one of them can lose it alone. The
  // grounds have to differ for the same reason: a light ground carried into the
  // dark theme is a bar that cannot be read, not a bar with no bar.
  await withApp(async (page, errors) => {
    const ground = () =>
      page.evaluate(() => {
        const bg = getComputedStyle(document.querySelector("header.site")).backgroundColor;
        const parts = bg.match(/[\d.]+/g) ?? [];
        return {
          theme: document.documentElement.getAttribute("data-theme"),
          bg,
          alpha: parts.length === 4 ? Number(parts[3]) : 1,
        };
      });

    const first = await ground();
    await page.locator("header.site .controls button").first().click();
    await page.waitForTimeout(200);
    const second = await ground();

    for (const seen of [first, second]) {
      assert.ok(
        seen.alpha > 0,
        `the ${seen.theme} masthead has no background of its own (${seen.bg}), so the ` +
          "page scrolls through the one bar that stays on screen"
      );
    }
    assert.notEqual(
      first.bg,
      second.bg,
      `both themes paint the masthead ${first.bg}, so one of them is drawing a bar ` +
        "in the other theme's ground"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test(
  "the upstream attribution is on screen, in the language the page serves",
  { skip },
  async () => {
    // Every other guard on this line reads it as TEXT — `verify_legal.mjs` over
    // `COPY.footerNote`, `verify_render_prerender.mjs` over the served HTML — and
    // a string in the markup is not a credit. `display: none` on the rule that
    // carries it leaves both of those green while «Данни от Евростат / ЕЦБ / НСИ
    // / БНБ / имот.bg» reaches nobody at any address, and several of those five
    // publishers ask for it as a licence condition rather than as a courtesy
    // (docs/legal.md).
    //
    // Both languages: the pair is two elements, one hidden by the rule that
    // decides which document a reader is on, and that is the same mechanism a
    // hidden credit would arrive through.
    for (const [path, lang] of [
      ["/", "bg"],
      ["/en/", "en"],
    ]) {
      await withApp(async (page, errors) => {
        const seen = await page.evaluate((text) => {
          const carrying = [...document.querySelectorAll("footer.site *")].filter(
            (el) => el.textContent.trim() === text
          );
          return {
            inDom: carrying.length,
            drawn: carrying
              .map((el) => el.getBoundingClientRect())
              .filter((r) => r.width > 0 && r.height > 0).length,
          };
        }, attribution(lang));
        assert.ok(
          seen.inDom >= 1,
          `${path} carries no element holding the ${lang} attribution at all`
        );
        assert.equal(
          seen.drawn,
          1,
          `${path} draws ${seen.drawn} of the ${seen.inDom} elements holding the ${lang} ` +
            "attribution. The five publishers have to be credited where a reader can " +
            "read them, and exactly once."
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      }, path);
    }
  }
);

test("the as-of strip writes both its dates the same way", { skip }, async () => {
  // The bar carries two months and they are not always the same one: the page
  // is dated by the basket's period and the headline by its own, which runs up
  // to a month ahead during Eurostat's flash. Saying so is the bar's whole job.
  //
  // It could not do it while one date went through `periodLong` and the other
  // was interpolated raw — «ЧИСЛАТА СА КЪМ ЮНИ 2026 Г. · ОФИЦИАЛНА ИНФЛАЦИЯ:
  // 4,1% ЗА 2026-07» asks a reader to convert an ISO period before they can
  // even see that the two differ.
  //
  // Asserted as the absence of an ISO period rather than the presence of a
  // month name, so it holds for whatever month the payloads carry and for the
  // English bar too.
  await withApp(async (page, errors) => {
    const strip = await page.locator(".data-strip .data-strip-inner").innerText();
    const iso = [...strip.matchAll(/\d{4}-\d{2}(?!-)/g)].map((m) => m[0]);
    assert.deepEqual(iso, [], `the as-of strip states a raw period: ${strip.replace(/\s+/g, " ")}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the page that could not load says so and states no date", { skip }, async () => {
  // The third state a reader actually reaches, and the one nothing opened
  // before: `loadAll` turns a failed fetch into a null payload rather than
  // throwing, so `dataReady` flips either way and the calculator is replaced by
  // its failure card.
  //
  // The as-of line was drawn over that with no month to name and read «ЧИСЛАТА
  // СА КЪМ —» — a half-written sentence above a card that had just explained
  // the failure properly. `periodLong("")` returns the em dash it returns for
  // any value it cannot render, which is right in a table cell and is not a
  // date.
  //
  // What the card itself must keep saying is the other half: a reader who has
  // typed a salary into a page that then failed needs to know nothing of theirs
  // was lost or sent anywhere. That is a privacy claim (P1) and it is asserted
  // here rather than assumed.
  await withApp(
    async (page) => {
      assert.ok(await page.locator(".load-fail").count(), "the failure card was never reached");
      assert.doesNotMatch(
        await page
          .locator(".data-strip")
          .innerText()
          .catch(() => ""),
        /Данните са към/i,
        "the as-of line is drawn over a page with no figures on it"
      );
      const card = await page.locator(".load-fail").innerText();
      assert.match(card, /Данните не се заредиха/i, `the failure card lost its heading: ${card}`);
      assert.match(
        card,
        /нищо не е изпращано никъде/i,
        `the failure card stopped saying nothing was sent: ${card}`
      );
    },
    "/",
    {},
    // Aborted rather than 404'd: a reader with no connection is the case, and a
    // 404 would exercise the server's fallback instead of the fetch's failure.
    (page) => page.route("**/data/published/*.json", (r) => r.abort())
  );
});

test("a page downloads each of its data files once", { skip }, async () => {
  // The preload and the fetch are one request only while the fetch asks for the
  // address the head names, and a page that asks twice draws the same.
  for (const path of ["/", "/market/varna/"]) {
    await withApp(async (page) => {
      const { asked, preloaded } = await page.evaluate(() => ({
        asked: performance
          .getEntriesByType("resource")
          .map(({ name }) => new URL(name))
          .filter(({ pathname }) => pathname.startsWith("/data/published/"))
          .map(({ pathname, search }) => pathname + search),
        preloaded: [...document.querySelectorAll("link[data-payload]")].map((link) =>
          link.getAttribute("href")
        ),
      }));
      assert.ok(preloaded.length, `${path} preloads nothing`);
      assert.deepEqual(asked.sort(), preloaded.sort(), path);
    }, path);
  }
});

/**
 * Age every payload on the wire, so the reader's own clock makes them overdue.
 *
 * The verdict is a function of `as_of` against `Date.now()`
 * (`view/freshness.js`), so this is the only way to reach the late states from
 * outside — and until it existed no screenshot or test in the repository had
 * ever contained one, on the components built for the day the figures stop
 * refreshing.
 */
const aged =
  (days, only = null) =>
  (page) =>
    page.route("**/data/published/*.json", async (route) => {
      const res = await route.fetch();
      const stem = route
        .request()
        .url()
        .split("/")
        .pop()
        .replace(/\.json.*/, "");
      let body;
      try {
        body = JSON.parse(await res.text());
      } catch {
        return route.fulfill({ response: res });
      }
      if (only && !only.includes(stem)) return route.fulfill({ response: res });
      body.as_of = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      return route.fulfill({ response: res, body: JSON.stringify(body) });
    });

test("the overdue warning comes before the panel that answers it", { skip }, async () => {
  // The banner counts the late payloads and the panel names them, so the panel
  // is the answer to the banner — and it was drawn above it. A reader met «7 от
  // числата са закъснели» with the control that says which seven already behind
  // them, and opening it put a thousand pixels of table between the warning and
  // the rows it is about.
  //
  // Asserted on the rendered order rather than on a selector: the two are
  // siblings in one component, and the failure is which of them comes first.
  await withApp(
    async (page, errors) => {
      const order = await page.evaluate(() => {
        const banner = document.querySelector(".stale-banner");
        const panel = document.querySelector("details.datapanel");
        if (!banner || !panel) return null;
        return banner.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING
          ? "banner first"
          : "panel first";
      });
      assert.equal(
        order,
        "banner first",
        "the overdue warning is drawn after the panel, or one of the two never rendered"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    {},
    aged(400)
  );
});

test("the data panel names every publisher in the page's language", { skip }, async () => {
  // The panel exists to say whose each figure is, and its source column
  // printed each payload's pipeline id: «nsi», «legislation» and «ecb+bnb» as
  // the only English in a Bulgarian table. Every row in both languages, so a
  // publisher the manifest gains without a name here is red.
  for (const [path, cyrillic] of [
    ["/", true],
    ["/en/", false],
  ]) {
    await withApp(async (page, errors) => {
      await page.waitForFunction(() => document.querySelector("details.datapanel tbody tr"));
      const cells = await page.evaluate(() =>
        [...document.querySelectorAll("details.datapanel tbody tr")].map((tr) =>
          tr.lastElementChild.textContent.trim()
        )
      );
      assert.ok(cells.length >= 5, `${path} lists ${cells.length} payloads in the panel`);
      const wrong = cells.filter((cell) => /[Ѐ-ӿ]/.test(cell) !== cyrillic);
      assert.deepEqual(wrong, [], `${path} names a publisher in the other language`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("a headline nobody refreshed is marked, not stamped", { skip }, async () => {
  // The strip's tick is an "on the record" mark, and a rate can be Eurostat's
  // own AND 400 days unfetched at the same time — so it sat above a band saying
  // seven figures were late, reassuring a reader about one of the seven. P4 is
  // "never silently stale", and this line is the one place the figure is read
  // without opening anything.
  //
  // Both directions, because a mark that is always the warning is the same
  // defect pointing the other way.
  await withApp(
    async (page) => {
      const marked = await page.evaluate(() => !!document.querySelector(".off-fig.off-late"));
      assert.ok(marked, "the headline is stamped as verified while it is itself overdue");
    },
    "/",
    {},
    aged(400, ["hicp_headline"])
  );
  await withApp(async (page) => {
    const stamped = await page.evaluate(
      () => !!document.querySelector(".off-fig") && !document.querySelector(".off-fig.off-late")
    );
    assert.ok(stamped, "a headline inside its own cadence lost its stamp");
  });
});

test("on a phone the data panel dates every row without a sideways scroll", { skip }, async () => {
  // Four columns need about 630px. At 360px «Период» read «ноември 20», and
  // the day each figure was fetched and the link to its publisher were
  // off-screen, on the surface whose whole job is to date the page. Stacked,
  // the column heads are gone, so each value has to carry its own.
  await withApp(
    async (page, errors) => {
      await page.locator(".datapanel summary").click();
      await page.waitForTimeout(300);
      const panel = await page.evaluate(() => {
        const box = document.querySelector(".datapanel .scroll");
        const cells = [...box.querySelectorAll("tbody td")];
        return {
          hidden: box.scrollWidth - box.clientWidth,
          cells: cells.length,
          outside: cells.filter((td) => td.getBoundingClientRect().right > innerWidth).length,
          unnamed: cells.filter((td) => !/\p{L}/u.test(getComputedStyle(td, "::before").content))
            .length,
        };
      });
      assert.ok(panel.cells >= 9, `the panel drew ${panel.cells} dated cells, so nothing was read`);
      assert.ok(panel.hidden <= 1, `the panel hides ${panel.hidden}px of its table at 360px`);
      assert.equal(panel.outside, 0, `${panel.outside} of the panel's cells end off-screen`);
      assert.equal(
        panel.unnamed,
        0,
        `${panel.unnamed} stacked values say nothing about which column they came from`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 360, height: 780 } }
  );
});

test("the pages that name their late payloads say which, not how many", { skip }, async () => {
  // `/how/` and `/market/` carry the overdue line with no panel to open, so a
  // count there is a warning a reader can do nothing with. `DataLate` names
  // them; this is the assertion that it still does, on the one day it renders.
  for (const route of ["/how/", "/market/"]) {
    await withApp(
      async (page) => {
        const band = page.locator(".late");
        assert.ok(
          await band.count(),
          `${route} drew no overdue warning with every payload 400 days old`
        );
        const text = (await band.innerText()).replace(/\s+/g, " ");
        assert.match(text, /преди 400 дни/, `${route}'s warning states no age: ${text}`);
        // The mark keeps its own size rather than the band's, and sits on the
        // first line: `⚠` comes from the system stack whatever else is loaded
        // (no IBM Plex build carries it), so at the band's 13px it is a speck,
        // and centred across a flex row it landed beside neither line of the
        // commonest wording.
        const mark = await page.evaluate(() => {
          const m = document.querySelector(".late .mark");
          if (!m) return null;
          const said = m.parentElement.querySelector(".said");
          return {
            size: parseFloat(getComputedStyle(m).fontSize),
            band: parseFloat(getComputedStyle(m.closest(".late")).fontSize),
            onFirstLine:
              Math.abs(m.getBoundingClientRect().top - said.getBoundingClientRect().top) < 8,
          };
        });
        assert.ok(mark, `${route}'s warning has no mark`);
        assert.ok(mark.size > mark.band, `the mark is set at the band's own size (${mark.size}px)`);
        assert.ok(mark.onFirstLine, "the mark does not sit on the first line of what it marks");
      },
      route,
      {},
      aged(400)
    );
  }
});

test("the footer's route to donating is a link, on every page", { skip }, async () => {
  // The footer is shared, so this is the ask as a reader meets it on the
  // calculator — not on `/legal/`, where they already went looking for it.
  //
  // The shape depends on how many channels are open, and the suite asserts
  // whichever one `support.js` currently produces rather than pinning the
  // single-channel case: a direct outbound link while exactly one channel is
  // open, and `/support/` once the destination is a choice the footer is the
  // wrong width to explain. Pinning "exactly one `a.donate`" would go red the
  // day a second account opens — on a change that broke nothing — which is how
  // a suite teaches people to edit it rather than read it.
  //
  // The computed-background assertion is the one that needs a browser, and it
  // is the rule this suite exists to hold: `support.js` rule 1 forbids the ask
  // growing into a component, and "a donate button" is what every donation
  // guide recommends adding next. A CSS rule filling it in reads as a tidy
  // style tweak in a diff and lands as the thing the module forbids by name.
  const { livePlatforms, footerDonateLink } = await import(
    pathToFileURL(join(SITE, "src", "lib", "support.js")).href
  );
  const direct = footerDonateLink();

  await withApp(async (page, errors) => {
    const donate = page.locator("footer a.donate");
    assert.equal(
      await donate.count(),
      direct ? 1 : 0,
      direct
        ? "one channel is open, so the footer prints one direct donate link"
        : `${livePlatforms().length} channels are open, so the footer must not ` +
            "pick one for the reader — the route is the Подкрепа item, which " +
            "leads to the page where each platform carries its note"
    );

    // Whichever shape it took, there is a route out of the footer and it is a
    // link. A support line with nothing to follow is a statement about money
    // with no answer to it.
    const route = direct ? donate : page.locator("footer a[href^='/support/']");
    assert.ok(await route.count(), "the footer offers no route to supporting the project");

    const href = await route.first().getAttribute("href");
    assert.match(
      href ?? "",
      direct ? /^https:\/\// : /^\/support\//,
      `the footer's support route points at ${href}`
    );
    if (direct) {
      assert.equal(
        await donate.getAttribute("rel"),
        "noopener",
        "an outbound link opened in a new tab needs rel=noopener"
      );
    }
    assert.ok(
      (await route.first().innerText()).trim().length > 0,
      "the support route renders no text — a missing string is a blank line, not a fallback"
    );

    const bg = await route.first().evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.match(
      bg,
      /rgba\(0, 0, 0, 0\)|transparent/,
      `the footer's support link is drawn with a filled background (${bg}), which ` +
        "makes it a button. support.js rule 1: the ask is one quiet line and one link."
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("typing a salary moves the euro figures", { skip }, async () => {
  await withApp(async (page, errors) => {
    const salary = page.locator("#inSalary");
    // Over the longest window: a year in which prices stood still has no euro.
    const years = page.locator("#inAnchor option");
    await page.locator("#inAnchor").selectOption({ index: (await years.count()) - 1 });
    await salary.fill("1200");
    await page.waitForTimeout(300);
    const low = await page.locator(".r-eur").innerText();
    await salary.fill("4000");
    await page.waitForTimeout(300);
    const high = await page.locator(".r-eur").innerText();
    assert.notEqual(low, high, "the euro figure did not follow the salary input");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the home block draws its mortgage bar", { skip }, async () => {
  await withApp(async (page, errors) => {
    // The home block prices nothing until a €/m² comes from somewhere, and
    // there is no default област (P7) — so picking one is part of the
    // scenario rather than setup around it. Without it the row renders what
    // it is waiting for, and every assertion below would be about that.
    await page.selectOption("#region-select", "sofiya");
    await page.locator("#inSalary").fill("2500");
    await page.waitForTimeout(300);
    const homeToggle = page.locator(".homeTog input[type=checkbox]").first();
    if (await homeToggle.count()) await homeToggle.check();
    await page.waitForTimeout(300);
    assert.ok(await page.locator(".q-home .gauge").count(), "the mortgage cap bar is not drawn");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

// The euro is computed from the rate and the term; the sentence beside it is
// written from two more props, and nothing made them the same two numbers. A
// call site that forgets them leaves `HomeRow`'s own `= 0` defaults in the
// slots, so the row reads «0 години, 0,0% лихва» beside a payment that moves
// correctly whenever the reader edits either field — every figure right, the
// sentence describing them wrong, and no gate upstream able to see it because
// nothing published is at fault (docs/site.md §"A correct formula fed the wrong
// number"). Reading the two back off the rendered sentence is what closes it:
// the assertion fails the moment the row stops being handed what it describes.
test(
  "the mortgage sentence states the rate and the term the payment was built from",
  {
    skip,
  },
  async () => {
    await withApp(async (page, errors) => {
      // The home block prices nothing until a €/m² comes from somewhere, and
      // there is no default област (P7) — so picking one is part of the
      // scenario rather than setup around it. Without it the row renders what
      // it is waiting for, and every assertion below would be about that.
      await page.selectOption("#region-select", "sofiya");
      await page.locator("#inSalary").fill("2500");
      const homeToggle = page.locator(".homeTog input[type=checkbox]").first();
      if (await homeToggle.count()) await homeToggle.check();
      await page.waitForTimeout(300);

      // Typed rather than read off the defaults: a rate that happened to match
      // whatever `HomeRow` falls back to would pass without the props arriving.
      await page.locator("#inRate").fill("3.5");
      await page.locator("#inTerm").fill("20");
      await page.waitForTimeout(300);

      const how = page.locator(".m-more .q-home details");
      await how.locator("summary").click();
      const said = await how.innerText();
      assert.match(said, /лихва 3,50%/, `the rate is not in the working: ${said}`);
      assert.match(said, /за 20\sг\./, `the term is not in the working: ${said}`);
      // Ticked off and on again, the box still holds the rate the sentence says.
      await homeToggle.uncheck();
      await homeToggle.check();
      await page.waitForTimeout(300);
      assert.equal(await page.locator("#inRate").inputValue(), "3,5");
      await how.locator("summary").click();
      assert.match(await how.innerText(), /лихва 3,50%/);
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("the home row quotes no payment while the term box holds no term", { skip }, async () => {
  // `view/home.js#termIsUsable` decides it; this is that the row was handed the
  // answer. Worked through, a cleared box is an infinite payment and «-5» a
  // negative one, with «под границата» beside it.
  await withApp(async (page, errors) => {
    await page.selectOption("#region-select", "sofiya");
    await page.locator("#inSalary").fill("2500");
    const homeToggle = page.locator(".homeTog input[type=checkbox]").first();
    if (await homeToggle.count()) await homeToggle.check();
    await page.waitForTimeout(300);
    const row = page.locator(".m-more .q-home .r-row");
    assert.match(await row.innerText(), /на месец, \d+% от/, "the scenario priced no payment");

    for (const typed of ["", "0", "-5"]) {
      await page.locator("#inTerm").fill(typed);
      await page.waitForTimeout(300);
      const text = await row.innerText();
      assert.match(text, /Въведи срок на кредита/, `term «${typed}»: the row does not ask for one`);
      assert.doesNotMatch(text, /на месец,|граница|∞|Infinity|NaN/i, `term «${typed}»: ${text}`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the home block prices nothing before a €/m² has a source", { skip }, async () => {
  // With no place chosen there is no €/m², and a sum worked without one looks
  // exactly like a working card: a price, a payment and a share of the pay, all
  // consistent with each other, and an empty <b> where the city goes. The
  // second half is the carve-out sentence, which has to be absent too.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2500");
    const homeToggle = page.locator(".homeTog input[type=checkbox]").first();
    assert.ok(await homeToggle.count(), "the home toggle is missing");
    await homeToggle.check();
    await page.waitForTimeout(400);

    const row = page.locator(".m-more .q-home .r-row");
    assert.ok(await row.count(), "the home row is not on the card");
    const text = (await row.innerText()).replace(/\s+/g, " ");
    assert.doesNotMatch(
      text,
      /€\s?\d|\d\s?€/,
      `the row priced a home with no €/m² behind it: ${text}`
    );
    assert.ok(!(await row.locator(".gauge").count()), "the affordability bar was drawn");
    assert.match(text, /къде живееш|where you live/i, `the row says nothing: ${text}`);

    // The basket's € column is computed from take-home less housing. A
    // mortgage that does not exist may not be carved out of it.
    const basket = (await page.locator(".m-inputs").innerText()).replace(/\s+/g, " ");
    assert.doesNotMatch(
      basket,
      /вноската|the payment/i,
      `the basket carved out a mortgage the home row refused to state: ${basket}`
    );

    // And it recovers: pick a place with a published €/m² and the row prices.
    await page.selectOption("#region-select", "sofiya");
    await page.waitForTimeout(400);
    const priced = (await row.innerText()).replace(/\s+/g, " ");
    assert.match(
      priced,
      /€\s?\d|\d\s?€/,
      `the row stayed empty after a place was picked: ${priced}`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every decimal field takes the separator this page writes", { skip }, async () => {
  // `<input type="number">` sanitises its value to a valid floating-point
  // number, and the comma is not part of one. A reader typing «2,75» into the
  // mortgage rate — the notation of the hint directly under that field, and of
  // every figure on the page — got 275, `validity.valid` true, and the row
  // below stating a 34 102 € payment at 275,0% as their answer.
  // The raise field turned «3,5» into 35 the same way. Neither showed a reader
  // anything was wrong, and a bg-BG browser locale did not change it.
  //
  // Keystrokes, not `fill()`: `fill()` assigns `.value`, which on a number
  // input the browser rejects outright rather than mangling, so the failing
  // path is the one only typing reaches.
  //
  // Over every field marked as decimal rather than over the two that broke.
  // The next one added is the case this is for, and the check costs a
  // keystroke each.
  await withApp(async (page, errors) => {
    const home = page.locator(".homeTog input[type=checkbox]").first();
    if (await home.count()) await home.check();
    await page.waitForTimeout(300);

    const fields = page.locator("input[inputmode=decimal]");
    const n = await fields.count();
    assert.ok(n >= 2, `the page offers ${n} decimal fields, so this checks nothing`);

    // From the last: the home card's pay box goes once a pay is typed.
    for (let i = n - 1; i >= 0; i--) {
      const field = fields.nth(i);
      const id = (await field.getAttribute("id")) ?? `decimal field ${i}`;
      await field.fill("");
      await field.pressSequentially("2,75", { delay: 15 });
      await page.waitForTimeout(200);
      assert.equal(
        await field.inputValue(),
        "2,75",
        `#${id} did not keep «2,75». A field that silently drops the comma ` +
          "reads the number a hundred times too large and says so in a sentence"
      );
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every decimal field says so when it cannot read what was typed", { skip }, async () => {
  // «abc» in the salary box drew the same page as an empty one: the rows went
  // back to asking for a salary, nothing said the box was the reason, and a
  // screen reader was told nothing at all. Over every decimal field, with a
  // second income and the manual price opened, so the next box added is held
  // to the same sentence without being listed here.
  await withApp(async (page, errors) => {
    await page.locator(".homeTog input[type=checkbox]").first().check();
    await page.locator('input[name="priceMode"][value="manual"]').check();
    await page.locator(".earner-add").first().click();
    await page.waitForTimeout(300);

    const fields = page.locator("input[inputmode=decimal]");
    const n = await fields.count();
    assert.ok(n >= 8, `the page offers ${n} decimal fields, so some box is not being checked`);

    const state = (field) =>
      field.evaluate((el) => {
        const note = document.getElementById(el.getAttribute("aria-describedby") ?? "");
        return {
          invalid: el.getAttribute("aria-invalid"),
          note: note?.innerText.trim() ?? "",
          live: note?.getAttribute("aria-live") ?? "",
        };
      });

    for (let i = n - 1; i >= 0; i--) {
      const field = fields.nth(i);
      const id = (await field.getAttribute("id")) ?? `decimal field ${i}`;
      await field.fill("abc");
      await page.waitForTimeout(100);
      const bad = await state(field);
      assert.equal(bad.invalid, "true", `#${id} holds «abc» and is not marked invalid`);
      assert.ok(bad.note, `#${id} holds «abc» and no sentence under it says so`);
      assert.equal(bad.live, "polite", `#${id}'s note is not announced when it appears`);

      // Less than the pay beside it, or a raise in euros is the whole of it.
      const fine = /raise/i.test(id) ? "3" : "12";
      await field.fill(fine);
      await page.waitForTimeout(100);
      const good = await state(field);
      assert.equal(good.invalid, null, `#${id} holds «${fine}» and is still marked invalid`);
      assert.equal(good.note, "", `#${id} holds «${fine}» and still carries «${good.note}»`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a money field reads «1,500» as the thousands the English page writes", { skip }, async () => {
  // The page prints «€1,164», so that is how a reader types a figure back,
  // and it reached the model as a decimal: €2 net, savings of €10. Typed key
  // by key, because the box is re-seeded off its own parse after each one and
  // a re-seed reading it differently from the handler rewrites it mid-word.
  await withApp(async (page, errors) => {
    for (const id of ["#inSalary", "#inRent", "#inCash"]) {
      const field = page.locator(id);
      await field.fill("");
      await field.pressSequentially("1,500", { delay: 15 });
      await page.waitForTimeout(200);
      assert.equal(await field.inputValue(), "1,500", `${id} was rewritten as it was typed`);
    }
    const text = await page.locator("main").innerText();
    assert.match(text, /€1,500 take-home/, "the salary was not read as €1,500");
    assert.match(text, /€1,500 a month in rent/, "the rent was not read as €1,500");
    assert.match(text, /€1,500 kept since the end of 2020/, "the savings were not read as €1,500");
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/en/");
});

// --------------------------------------------------------------------------
// Remembering the reader's figures — the three states, in a real browser
//
// `verify_stores.mjs` holds what the module does when it is called. What it
// cannot see is whether anything CALLS it: the write-through is an `$effect` in
// `App.svelte`, so a page that persisted a salary nobody asked it to persist —
// or one that quietly stopped — would pass every case in that file. This is the
// only suite that runs the app.
// --------------------------------------------------------------------------

/** Reload and wait for the calculator to come back up, restore included. */
async function reopen(page) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(READY["/"]);
  await page.waitForTimeout(300);
}

const rememberBox = (page) => page.locator(".remember input[type=checkbox]");

test("a first visit leaves nothing on this device", { skip }, async () => {
  // ЗЕТ чл. 4а, ал. 4, т. 2 exempts storage for a service «изрично поискана» by
  // the recipient, and the switch is what asking looks like. So a visitor who
  // types a salary and never touches it has to leave no trace at all — not a
  // preference, and above all not the salary.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("1234");
    await page.locator("#inRent").fill("700");
    await page.waitForTimeout(300);

    assert.equal(await rememberBox(page).isChecked(), false, "the switch arrives ticked");
    assert.deepEqual(
      await page.evaluate(() => Object.keys(localStorage)),
      [],
      "the page wrote something the reader never asked it to keep"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("switched on, the figures survive a reload", { skip }, async () => {
  await withApp(async (page, errors) => {
    const salary = page.locator("#inSalary");
    const firstWeight = page.locator("#sliders .cat input[type=range]").first();
    await salary.fill("1234");
    await firstWeight.fill("40");
    await rememberBox(page).check();
    await page.waitForTimeout(300);

    await reopen(page);

    assert.equal(await rememberBox(page).isChecked(), true, "the switch came back off");
    assert.equal(await salary.inputValue(), "1234", "the salary did not come back");
    assert.equal(await firstWeight.inputValue(), "40", "the basket did not come back");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a remembered official basket comes back as the one published today", { skip }, async () => {
  // A device saved the official basket's weights on the day it was ticked.
  // Restored verbatim after Eurostat's annual reweighting, the page goes on
  // calling last year's basket «средно за България». A basket the reader
  // moved a slider on is theirs and comes back as they left it.
  await withApp(async (page, errors) => {
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("vyarno_inputs")));
    const store = (blob) =>
      page.evaluate((b) => localStorage.setItem("vyarno_inputs", JSON.stringify(b)), blob);
    const firstWeight = page.locator("#sliders .cat input[type=range]").first();
    await page.locator("#inSalary").fill("1234");
    await rememberBox(page).check();
    await page.waitForTimeout(300);
    const today = await stored();
    assert.equal(today.activePreset, "official", "the untouched basket was not saved as official");
    const n = today.weights.length;
    const lastYear = today.weights.map((w, i) => (i === 0 ? w + 5 : w - 5 / (n - 1)));

    await store({ ...today, weights: lastYear });
    await reopen(page);
    assert.deepEqual((await stored()).weights, today.weights, "last year's weights came back");
    assert.equal(await firstWeight.inputValue(), String(Math.round(today.weights[0])));

    await store({ ...today, weights: lastYear, activePreset: null });
    await reopen(page);
    assert.deepEqual((await stored()).weights, lastYear, "the reader's own basket was replaced");
    assert.equal(await firstWeight.inputValue(), String(Math.round(lastYear[0])));
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a remembered rate comes back only when the reader typed it", { skip }, async () => {
  // БНБ publish a rate every month. A saved one nobody typed is the month the
  // box was ticked in, and the row would call it today's.
  await withApp(async (page, errors) => {
    const box = page.locator("#inRate");
    await page.locator("#inSalary").fill("1234");
    await page.locator(".homeTog input[type=checkbox]").first().check();
    await rememberBox(page).check();
    await page.waitForTimeout(300);
    const published = await box.inputValue();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("vyarno_inputs")));
    assert.equal(saved.rateTouched, false, "the untouched rate was saved as the reader's");

    for (const [rateTouched, expected] of [
      [false, published],
      [true, "7,77"],
    ]) {
      await page.evaluate((blob) => localStorage.setItem("vyarno_inputs", JSON.stringify(blob)), {
        ...saved,
        rate: 7.77,
        rateTouched,
      });
      await reopen(page);
      assert.equal(await box.inputValue(), expected, `rateTouched ${rateTouched}`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("switched off, the figures are gone from the device at once", { skip }, async () => {
  // Not «stops writing»: the key goes in the same action. A switch that reads
  // off over yesterday's salary is the one state this feature must not have.
  await withApp(async (page, errors) => {
    const salary = page.locator("#inSalary");
    await salary.fill("1234");
    await rememberBox(page).check();
    await page.waitForTimeout(300);
    assert.ok(
      await page.evaluate(() => localStorage.getItem("vyarno_inputs")),
      "switching it on kept nothing"
    );

    await rememberBox(page).uncheck();
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("vyarno_inputs")),
      null,
      "the figures are still on the device"
    );

    await reopen(page);
    assert.notEqual(await salary.inputValue(), "1234", "a reload brought the salary back");
    // The switch is drawn once there is a pay to keep.
    await salary.fill("1234");
    assert.equal(await rememberBox(page).isChecked(), false);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a payload that will not load does not empty the device", { skip }, async () => {
  // The restore judges a saved basket by the divisions published today, and a
  // failed fetch leaves the page with none — so a restore gated on
  // `dataReady` rather than on the divisions refuses every snapshot and
  // clears the device, erasing the reader's own figures to report our network
  // problem. The snapshot waits for the retry instead. Swap the guard in
  // `App.svelte` and this goes red; nothing else in the suite would notice.
  await withApp(async (page) => {
    await page.locator("#inSalary").fill("1234");
    await rememberBox(page).check();
    await page.waitForTimeout(300);
    const stored = await page.evaluate(() => localStorage.getItem("vyarno_inputs"));
    assert.ok(stored, "switching it on kept nothing");

    await page.route("**/data/published/*.json", (r) => r.abort());
    await reopen(page);

    assert.ok(await page.locator(".load-fail").count(), "the failure state was never reached");
    assert.equal(
      await page.evaluate(() => localStorage.getItem("vyarno_inputs")),
      stored,
      "a failed fetch threw the reader's own figures away"
    );
  });
});

test(
  "the forget button empties the device without being switched off first",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      // Absent rather than disabled: a bordered button that answers a tap with
      // nothing, on a device the switch beside it says is empty, is a control
      // a reader presses twice.
      const forget = page.locator(".remember button.forget");
      assert.equal(await forget.count(), 0, "it offers to clear a device with nothing on it");

      await page.locator("#inSalary").fill("1234");
      await rememberBox(page).check();
      await page.waitForTimeout(300);
      assert.equal(await forget.count(), 1, "nothing offers to clear a device that is keeping");

      await forget.click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => localStorage.getItem("vyarno_inputs")), null);
      assert.equal(
        await rememberBox(page).isChecked(),
        false,
        "it wiped the device and kept writing"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("a pay typed once is read wherever a pay is asked for", { skip }, async () => {
  // Ticked on any page that asks for a pay, it is one record: the others open
  // on it, on the side of the payslip it was typed on, and unticking on one
  // empties the device for all. The loan and the deal read it and write nothing.
  await withApp(async (page, errors) => {
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("vyarno_inputs")));
    const open = async (path) => {
      await page.goto(new URL(path, page.url()).href, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(READY[path]);
      await page.waitForTimeout(300);
    };
    const pressed = () =>
      page.locator(".seg .segbtn[aria-pressed=true]", { hasText: /^\s*(на ръка|бруто)/ });
    const says = async (box, amount, side) => {
      assert.equal(await page.locator(box).inputValue(), amount, `${box} asks again`);
      assert.match(await pressed().first().innerText(), side, `${box} reads it on the other side`);
      // A thumb that learnt the switch on one page taps the same place on the next.
      const sides = await page.locator(".seg", { hasText: "бруто" }).first().innerText();
      assert.deepEqual(sides.split(/\s*\n\s*/), ["на ръка", "бруто"], `${box}: another order`);
    };

    // Typed with no tick, it stays where it was typed.
    assert.equal(await rememberBox(page).count(), 0, "it offers to keep an empty box");
    await page.locator("#salPay").fill("2000");
    await open("/obezshteteniya/");
    assert.equal(await page.locator("#benPay").inputValue(), "");
    assert.equal(await kept(), null);

    await page.locator("#benPay").fill("1500");
    await rememberBox(page).check();
    assert.deepEqual(Object.keys(await kept()).sort(), [
      "earners",
      "earnersDirty",
      "only",
      "payBasis",
      "v",
    ]);
    await open("/salary/");
    await says("#salPay", "1500", /на ръка/);
    // A figure off the page is not the reader's pay.
    await page.locator(".preset").first().click();
    assert.equal((await kept()).earners[0].amount, 1500, "a published wage was kept as theirs");
    await page.locator(".basis .segbtn", { hasText: "бруто" }).click();
    await page.locator("#salPay").fill("2100");

    await open("/za-decata/");
    await says("#tbkPay", "2100", /бруто/);
    await open("/");
    await says("#inSalary", "2100", /бруто/);
    const weight = page.locator("#sliders .cat input[type=range]").first();
    await weight.evaluate((el) => {
      el.value = "40";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(300);
    assert.equal((await kept()).only, undefined, "the calculator kept the pay alone");

    // A page that asks what comes in on hand opens on the gross, taxed, and
    // leaves the record as it was typed.
    const before = await kept();
    const { net } = bgNetSalary(2100, payrollParams(payrollToday()));
    await open("/credit/");
    assert.equal(
      await page.locator("#crNet").inputValue(),
      amountText(Math.round(net * 100) / 100, "bg")
    );
    await open("/sdelka/");
    await page.locator(".homeTog input").first().check();
    await page.waitForFunction(() => document.querySelector("#dealNet")?.value);
    assert.equal(
      await page.locator("#dealNet").inputValue(),
      amountText(Math.round(net * 100) / 100, "bg")
    );
    // A couple tries their joint income there, and it is nobody's salary.
    await page.locator("#dealNet").fill("3900");
    await open("/credit/");
    assert.equal(await rememberBox(page).count(), 0, "it offers to keep a household's income");
    await page.locator("#crNet").fill("3900");
    assert.deepEqual(await kept(), before, "the loan or the deal rewrote the kept pay");

    // Two incomes arrive as their sum.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("vyarno_inputs"));
      saved.payBasis = "net";
      saved.earners = [1500, 900].map((amount) => ({ amount, raiseText: "" }));
      localStorage.setItem("vyarno_inputs", JSON.stringify(saved));
    });
    await open("/credit/");
    assert.equal(await page.locator("#crNet").inputValue(), "2400");
    await page.locator("#crNet").fill("2500");
    assert.deepEqual(
      (await kept()).earners.map((e) => e.amount),
      [1500, 900]
    );

    // Back on a pay page, only the pay in the calculator's record moves.
    await open("/obezshteteniya/");
    await page.locator("#benPay").fill("2300");
    const both = await kept();
    assert.deepEqual([both.earners[0].amount, both.weights[0]], [2300, 40]);

    await rememberBox(page).uncheck();
    assert.equal(await kept(), null, "unticked, and the record is still on the device");
    await open("/salary/");
    assert.equal(await page.locator("#salPay").inputValue(), "");
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/salary/");
});

/** The one language control a reader can see, whichever half of the pair it is. */
test("the figures' own year stays in the title once the page mounts", { skip }, async () => {
  // The entry's title is filled by the build and the mounted page sets its own.
  // Two answers would be two titles for one address. The pages titled by a law
  // are held to it in their own suites, on the reader's day.
  // «кв. м» is one word on the page, so a no-break space counts as a space.
  const plain = (title) => title.replaceAll("&amp;", "&").replace(/\s+/g, " ");
  for (const path of ["/how/", "/en/how/", "/market/", "/en/market/"]) {
    const served = readFileSync(join(DIST, path, "index.html"), "utf8");
    const title = plain(/<title>([^<]*)<\/title>/.exec(served)[1]);
    assert.match(title, /\b20\d{2}\b/, `${path} is served with no year in its title`);
    await withApp(async (page) => {
      await page.waitForFunction(() => document.querySelector("#app[data-live]") !== null);
      assert.equal(plain(await page.title()), title, path);
    }, path);
  }
});

const langLink = (page) =>
  page.locator("header.site .controls a.pill[hreflang]").locator("visible=true");

test("the language control navigates, and the path survives it", { skip }, async () => {
  // **The toggle is a navigation now, and that is the whole of this change.**
  // A CSS switch could only ever serve one document in two languages: the
  // prerender writes the language the entry declares and drops the other, so
  // the English half reached no crawler at any URL, and an `hreflang` pair had
  // no second address to point at (docs/seo.md).
  //
  // Asserted as a round trip because a one-way check passes on a control that
  // sends every page to `/en/`. The path is what has to survive: a reader who
  // came for the country's figures and pressed EN wants the country's figures
  // in English, not the calculator, and one reading Varna wants Varna.
  const live = () => document.querySelector("#app[data-live]") !== null;
  for (const [from, to] of [
    ["/", "/en/"],
    ["/how/", "/en/how/"],
    ["/salary/", "/en/salary/"],
    ["/obezshteteniya/", "/en/obezshteteniya/"],
    ["/sdelka/", "/en/sdelka/"],
    ["/naem-ili-pokupka/", "/en/naem-ili-pokupka/"],
    ["/kvadrati/", "/en/kvadrati/"],
    ["/ceni/", "/en/ceni/"],
    ["/evropa/", "/en/evropa/"],
    ["/inflacia/", "/en/inflacia/"],
    ["/za-decata/", "/en/za-decata/"],
    ["/honorar/", "/en/honorar/"],
    ["/market/varna/", "/en/market/varna/"],
    ["/vsichko/", "/en/vsichko/"],
    ["/kalendar/", "/en/kalendar/"],
    ["/posetiteli/", "/en/posetiteli/"],
  ]) {
    await withApp(async (page, errors) => {
      assert.equal(
        await page.locator("html").getAttribute("data-lang"),
        "bg",
        `${from} is not served in Bulgarian`
      );
      // An anchor, not a button: with JavaScript off nothing on this page can
      // change `data-lang`, so a handler would leave a reader on the one
      // language their document declares with no way out. `href` is what
      // degrades, and this is the assertion that fails if it goes back to
      // being a control that only scripts can operate.
      assert.equal(
        await langLink(page).getAttribute("href"),
        to,
        `the language control on ${from} does not point at ${to}`
      );

      await langLink(page).click();
      await page.waitForURL((url) => url.pathname === to);
      await page.waitForFunction(READY[to] ?? live);
      assert.equal(
        await page.locator("html").getAttribute("data-lang"),
        "en",
        `${to} was served in Bulgarian — the URL is what decides the language`
      );
      // And navigating IS choosing, so the preference is on the device: the
      // ЗЕТ чл. 4а argument in stores.js turns on storage the visitor asked
      // for, and pressing this is the asking.
      assert.equal(await page.evaluate(() => localStorage.getItem("vyarno_lang")), "en");

      await langLink(page).click();
      await page.waitForURL((url) => url.pathname === from);
      await page.waitForFunction(READY[from] ?? live);
      assert.equal(
        await page.locator("html").getAttribute("data-lang"),
        "bg",
        `the way back from ${to} did not land on a Bulgarian document`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, from);
  }
});

test("a mistaken «EN» is undone by going back, and stays undone", { skip }, async () => {
  // The choice stays stored after the reader goes back, and the root is the one
  // address that asks what is stored: it came back in English, and so did a tap
  // on the wordmark from a Bulgarian page a reader had gone back to.
  const live = () => document.querySelector("#app[data-live]") !== null;
  for (const from of ["/", "/how/"]) {
    await withApp(async (page, errors) => {
      const read = () => page.locator("html").getAttribute("data-lang");
      await langLink(page).click();
      await page.waitForURL((url) => url.pathname === `/en${from}`);
      await page.waitForFunction(READY[`/en${from}`] ?? live);
      await page.goBack();
      await page.waitForURL((url) => url.pathname === from);
      await page.waitForFunction(READY[from] ?? live);
      assert.equal(await read(), "bg", `back to ${from}, and it is in English`);
      if (from !== "/") {
        await page.locator('header.site a.l-bg[href="/"], header.site a[href="/"]').first().click();
        await page.waitForURL((url) => url.pathname === "/");
        await page.waitForFunction(READY["/"]);
        assert.equal(await read(), "bg", `home from a Bulgarian ${from}, and it is in English`);
      }
      // And the control still turns the root itself: a pressed «EN» answers.
      await langLink(page).click();
      await page.waitForURL((url) => url.pathname === "/en/");
      await page.waitForFunction(READY["/en/"] ?? live);
      assert.equal(await read(), "en");
      assert.deepEqual(errors, [], errors.join(" | "));
    }, from);
  }
});

test("the figures go with the reader to the other language, and no further", { skip }, async () => {
  // The language control is a navigation, so with remember off the figures a
  // reader typed would stay on the page they left and the other language would
  // open on empty boxes. They ride across in this tab's sessionStorage
  // (`stores.js#carryAcrossLanguage`), which the arriving page empties as it
  // reads, and nothing reaches localStorage. Both ways, because the two
  // documents are two builds of the entry. The amount on `/salary/` goes across
  // as a net, by the year, as typed; the deal's price with its loan ticked; the
  // loan page's question, with the reader's own rate still theirs.
  // Not `/ceni/`: its search and its window are a tap to set again, and the
  // row a reader was sent to goes across in the address (`verify_render_prices`).
  const CALC = [
    ["#inSalary", "1234"],
    ["#sliders .cat input[type=range] >> nth=0", "40"],
  ];
  const PAY = [["#salPay", "1234,5"]];
  const DEAL = [
    ["#dealPrice", "150000"],
    ["#dealNet", "2100"],
  ];
  const LOAN = [
    ["#crPayment", "600"],
    ["#crRate", "3,1"],
    ["#crNet", "2100"],
    ["#crPrice", "150000"],
  ];
  const PATHS = [
    ["#rbRent", "700"],
    ["#rbPrice", "150000"],
    ["#rbOwn", "40000"],
    ["#rbRate", "3,1"],
  ];
  const borrow = (page) => page.locator("main.credit .ask .segbtn").nth(1);
  const loan = (page) =>
    page.locator("main.deal label.homeTog", { hasText: /ипотечен|mortgage/ }).locator("input");
  for (const [from, to, fields] of [
    ["/", "/en/", CALC],
    ["/en/", "/", CALC],
    ["/salary/", "/en/salary/", PAY],
    ["/en/salary/", "/salary/", PAY],
    ["/sdelka/", "/en/sdelka/", DEAL],
    ["/en/sdelka/", "/sdelka/", DEAL],
    ["/credit/", "/en/credit/", LOAN],
    ["/en/credit/", "/credit/", LOAN],
    ["/naem-ili-pokupka/", "/en/naem-ili-pokupka/", PATHS],
    ["/en/kvadrati/", "/kvadrati/", [["#sqrSum", "90000"]]],
    ["/obezshteteniya/", "/en/obezshteteniya/", [["#benPay", "2345"]]],
  ]) {
    await withApp(async (page, errors) => {
      const pay = fields === PAY;
      const deal = fields === DEAL;
      const credit = fields === LOAN;
      if (pay) await page.locator(".seg.basis .segbtn").nth(1).click();
      if (deal) await loan(page).check();
      if (credit) await borrow(page).click();
      for (const [field, value] of fields) await page.locator(field).fill(value);
      if (pay) await page.locator(".seg.period .segbtn").nth(1).click();
      await page.waitForTimeout(300);

      await langLink(page).click();
      await page.waitForURL((url) => url.pathname === to);
      await page.waitForFunction(READY[to]);
      await page.waitForTimeout(300);

      const comma = to.startsWith("/en/") ? "." : ",";
      for (const [field, value] of fields) {
        assert.equal(
          await page.locator(field).inputValue(),
          pay ? `1234${comma}50` : value,
          `${from} to ${to} lost ${field}`
        );
      }
      if (pay) {
        assert.equal(
          await page.locator(".seg.basis .segbtn").nth(1).getAttribute("aria-pressed"),
          "true",
          `${from} to ${to} turned the net it was given into a gross`
        );
        assert.equal(
          await page.locator(".seg.period .segbtn").nth(1).getAttribute("aria-pressed"),
          "true",
          `${from} to ${to} put the year back to a month`
        );
      } else if (deal) {
        assert.equal(await loan(page).isChecked(), true, `${from} to ${to} dropped the loan`);
      } else if (credit) {
        assert.equal(
          await borrow(page).getAttribute("aria-pressed"),
          "true",
          `${from} to ${to} turned «how much can I borrow» back into «what will I pay»`
        );
        assert.equal(
          await page.locator("main.credit .ask button.back").count(),
          1,
          `${from} to ${to} took the reader's own rate for the published one`
        );
      } else if (fields === CALC) {
        assert.equal(await rememberBox(page).isChecked(), false, "carrying switched remember on");
      }
      assert.deepEqual(
        await page.evaluate(() => [
          sessionStorage.getItem("vyarno_carry"),
          localStorage.getItem("vyarno_inputs"),
        ]),
        [null, null],
        "a copy of the figures outlived the switch"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, from);
  }
});

test(
  "a language switch carries nothing the device keeps, and a new tab finds nothing",
  { skip },
  async () => {
    // The click is let through to the handler and the navigation is stopped, so
    // what the click wrote can be read on the page that wrote it.
    const switchInPlace = async (page) => {
      await page.evaluate(() =>
        document.addEventListener("click", (e) => e.preventDefault(), { capture: true, once: true })
      );
      await langLink(page).click();
      return page.evaluate(() => sessionStorage.getItem("vyarno_carry"));
    };

    // Remember on: the figures are on disk already, and a second copy in the tab
    // is a second place they live.
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("1234");
      await rememberBox(page).check();
      await page.waitForTimeout(300);
      assert.equal(await switchInPlace(page), null, "carried what the device already keeps");
      assert.deepEqual(errors, [], errors.join(" | "));
    });

    // Remember off: the copy is the tab's, so a tab opened beside it, or by a
    // modified click on the control itself, starts empty.
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("1234");
      await page.waitForTimeout(300);
      assert.ok(await switchInPlace(page), "the switch carried nothing, so this proves nothing");

      const [opened] = await Promise.all([
        page.context().waitForEvent("page"),
        langLink(page).click({ modifiers: ["Control"] }),
      ]);
      await opened.waitForFunction(READY["/en/"]);
      await opened.waitForTimeout(300);
      assert.notEqual(
        await opened.locator("#inSalary").inputValue(),
        "1234",
        "a new tab opened with the figures of the one beside it"
      );
      assert.equal(await opened.evaluate(() => sessionStorage.getItem("vyarno_carry")), null);
      await opened.close();
      assert.deepEqual(errors, [], errors.join(" | "));
    });

    // Which benefit and how many days off sick say something about a person's
    // health, and the privacy notice says only the pay goes across.
    await withApp(async (page, errors) => {
      await page.locator("#benPay").fill("2345");
      await page.locator("#benDays").fill("37");
      await page.waitForTimeout(300);
      const handed = Object.keys(JSON.parse(await switchInPlace(page)));
      assert.deepEqual(handed.sort(), ["basis", "page", "typed", "v"]);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/obezshteteniya/");
  }
);

test("a stored language decides the root, and no other address", { skip }, async () => {
  // The two halves of the rule, in a browser, because neither is visible from
  // `stores.js` alone: what a document DECLARES is written into the entry file
  // and read off `<html data-lang>` at runtime.
  //
  // `/how/` with `en` on the device is the case that matters. It was served as
  // a Bulgarian document — its `lang`, its canonical and its `hreflang` set all
  // say so — and rendering it in English because this device once stored a
  // preference makes the page contradict the document a crawler and a reader
  // were both handed. The root is the exception because it is the one address
  // that names no language: it is what a person types.
  await withApp(async (page, errors) => {
    await page.evaluate(() => localStorage.setItem("vyarno_lang", "en"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(READY["/"]);
    assert.equal(
      await page.locator("html").getAttribute("data-lang"),
      "en",
      "a stored choice no longer decides the root, which is the one URL a " +
        "reader reaches without naming a language"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });

  await withApp(async (page, errors) => {
    await page.evaluate(() => localStorage.setItem("vyarno_lang", "en"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(READY["/how/"]);
    assert.equal(
      await page.locator("html").getAttribute("data-lang"),
      "bg",
      "a stored preference overrode the language /how/ was served as. The " +
        "English half of this page has its own URL now, and the reader is one " +
        "link from it."
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/how/");
});

test("a reader in the dark is never shown the light page first", { skip }, async () => {
  // With the page's own scripts held back, which on a slow phone is seconds: the
  // served page is light, and a white screen came first every time.
  for (const [device, chosen, shown] of [
    ["dark", null, "dark"],
    ["light", "dark", "dark"],
    ["dark", "light", "light"],
  ]) {
    await withApp(
      async (page) => {
        await page.evaluate(
          (theme) => theme && localStorage.setItem("vyarno_theme", theme),
          chosen
        );
        await page.route(/assets\/(?!theme-)[^/]+\.js$/, (route) => route.abort());
        await page.goto(new URL("/how/", page.url()).href, { waitUntil: "load" });
        assert.equal(
          await page.evaluate(() => document.documentElement.dataset.theme),
          shown,
          `a ${device} device where ${chosen ?? "nothing"} was chosen`
        );
      },
      "/legal/",
      { colorScheme: device }
    );
  }
});

test("the theme toggle changes the page", { skip }, async () => {
  await withApp(async (page, errors) => {
    const root = page.locator("html");
    const before = await root.getAttribute("data-theme");
    await page.locator("header.site .controls button").first().click();
    await page.waitForTimeout(200);
    assert.notEqual(await root.getAttribute("data-theme"), before, "the theme toggle did nothing");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the legal page renders every published document", { skip }, async () => {
  await withApp(async (page, errors) => {
    // `h2, h3` because the four documents sit under one page-level heading:
    // `<h1>` names the page, each document is an `<h2>` and its sections are
    // `<h3>`. Following the selector down a level is the whole edit — what is
    // being counted is still that every document reached the page.
    const headings = await page.locator("h2, h3").allInnerTexts();
    assert.ok(headings.length > 3, `the legal page rendered ${headings.length} headings`);

    // Exactly one of each, not merely present. `mount()` appends and this page
    // arrives prerendered, so a bootstrap that stopped emptying `#app` draws
    // the whole page twice — the frozen build-time copy above the live one —
    // and every assertion written as "there is at least one" passes on it.
    for (const [what, selector] of [
      ["page heading", "main.legal h1"],
      ["header", "header.site"],
      ["footer", "footer.site"],
    ]) {
      assert.equal(await page.locator(selector).count(), 1, `the legal page draws ${what} twice`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/legal/");
});

test("the support page resolves as its own URL and carries the whole ask", { skip }, async () => {
  // `/support/` exists so the funding answer has an address a person can be
  // given, which means the thing to assert is that the address resolves — a
  // static host serves `support/index.html` for it or it does not, and there
  // is no router to fall back on. A mistyped Vite entry ships a 404 at the one
  // URL the footer and the explainer both point at, with every other suite
  // green.
  //
  // The counts are exact for the same reason the legal page's are: the page is
  // prerendered, `mount()` appends, and a bootstrap that stopped emptying `#app`
  // serves the ask twice with every "at least one" assertion still green.
  await withApp(async (page, errors) => {
    assert.equal(
      await page.locator("main.support h1").count(),
      1,
      "the support page does not carry exactly one heading"
    );
    assert.ok(
      (await page.locator("main.support a[href^='https://']").count()) > 0,
      "the support page offers no outbound link — a page about how to give " +
        "that gives no route is worse than the footer line it replaced"
    );
    for (const [what, selector] of [
      ["header", "header.site"],
      ["footer", "footer.site"],
    ]) {
      assert.equal(await page.locator(selector).count(), 1, `the support page draws ${what} twice`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/support/");
});

for (const [route, counterpart, stopAbove, settle] of [
  ["/market/", "/en/market/", "#credit", null],
  // `#lc-hatch` is the SVG `<pattern>` the labour-cost chart defines, and it
  // arrives with that chart's own chunk. Waited for rather than assumed: it is
  // the element this case exists to prove is skipped, so clicking before it
  // lands tests a page it is not on.
  ["/how/", "/en/how/", "#pay", "#lc-hatch"],
]) {
  test(`the language control keeps the reader's place on ${route}`, { skip }, async () => {
    // `/legal/` is twenty-four screens and `/market/` sixteen, and switching
    // language is a navigation to another document — so a reader two-thirds of
    // the way down one of them started it again. Both trees are the same
    // components, so the section under them here exists there, and a fragment
    // carries it across without storing anything or putting a figure in a URL.
    //
    // Asserted on where the reader ENDS UP, never on the href: the fragment is
    // read off the DOM at click time, and the rule that reads it has one
    // failure that produces a perfectly-shaped URL and still lands them at the
    // top — naming an element with no box. `/how/` is in this list for that
    // reason and not for coverage: its labour-cost chart defines an SVG
    // `<pattern>` whose id reports a top of zero, so it beats every real
    // section on the page and the reader arrives at the beginning of it.
    await withApp(async (page, errors) => {
      if (settle) await page.waitForSelector(settle, { state: "attached" });
      // Parked just inside the section BEFORE `stopAbove`, read off the page
      // rather than written here: the boxless id reports its top as the
      // reader's own scroll position, so it only outranks a real section while
      // the reader is above the next one — and a hard-coded y sits at a
      // different section on the wide viewport this harness opens.
      const before = await page.evaluate((sel) => {
        const next = document.querySelector(sel).getBoundingClientRect().top + scrollY;
        scrollTo(0, Math.round(next) - 300);
        return Math.round(scrollY);
      }, stopAbove);
      await page.waitForTimeout(150);
      assert.ok(before > 900, `${route} did not scroll: ${before}`);

      await page.locator('a.pill[hreflang="en"]').first().click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);

      const after = await page.evaluate(() => ({
        path: location.pathname,
        hash: location.hash,
        y: Math.round(scrollY),
      }));
      assert.equal(after.path, counterpart, "the language control left its own route");
      assert.match(after.hash, /^#[a-z-]+$/, "no section travelled with the reader");
      // A screen down is the floor, not the goal: the sections are long, so
      // landing at the start of the right one is up to two screens above
      // where they were. What this refuses is arriving at the top wearing a
      // fragment that says otherwise.
      assert.ok(
        after.y > 900,
        `the reader was ${before}px down and arrived at ${after.y}px — ` +
          `${after.hash} names something with no place on the page`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });
}

test(
  "a malformed fragment is a page with no section to land on, not an error",
  { skip },
  async () => {
    // «#%» is not a valid escape, and `decodeURIComponent` throws on it after
    // the live page has mounted: an uncaught error on every entry that lands a
    // fragment, for a link somebody else wrote.
    for (const route of [
      "/en/how/",
      "/en/market/",
      "/en/credit/",
      "/en/sdelka/",
      "/en/naem-ili-pokupka/",
      "/en/kvadrati/",
      "/en/ceni/",
      "/en/evropa/",
      "/en/inflacia/",
      "/en/za-decata/",
      "/en/honorar/",
      "/en/kalendar/",
    ]) {
      await withApp(async (page, errors) => {
        await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
        await page.waitForTimeout(150);
        assert.deepEqual(errors, [], `${route}#%: ${errors.join(" | ")}`);
      }, `${route}#%`);
    }
  }
);

for (const [route, id, context = {}] of [
  ["/en/how/", "pay"],
  ["/en/market/", "afford"],
  ["/en/credit/", "owed"],
  ["/en/salary/", "averages"],
  ["/en/ceni/", "cp07"],
  ["/en/evropa/", "unemployment"],
  // On a phone, where the two below have their section far enough down to be
  // lost: a desk has the calendar's lists side by side at the top.
  ["/en/inflacia/", "how", { viewport: { width: 390, height: 844 } }],
  ["/en/kalendar/", "cal-latest", { viewport: { width: 390, height: 844 } }],
]) {
  test(
    `an arrival at ${route}#${id} is on that section once the live page is in`,
    { skip },
    async () => {
      // Whether the swap over the prerendered markup loses the browser's fragment
      // scroll depends on timing: the cases above landed at 0px on some Windows
      // runs only. Here the swap loses it every time, so what is asserted is that
      // the entry puts the reader back (lib/fragment.js), on any machine.
      const loseItAtTheSwap = (page) =>
        page.addInitScript(() => {
          const swap = Element.prototype.replaceChildren;
          Element.prototype.replaceChildren = function (...nodes) {
            const done = swap.apply(this, nodes);
            if (this.id === "app") scrollTo(0, 0);
            return done;
          };
        });
      await withApp(
        async (page, errors) => {
          // The prerendered markup already counts as mounted for a path READY
          // has no entry for; the live page is what this is about.
          await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
          await page.waitForTimeout(150);
          // Measured from the foot of whatever stays stuck over the page, not
          // the window's edge: a section parked at the edge is under the bars.
          const at = await page.evaluate((target) => {
            const el = document.getElementById(target);
            const root = getComputedStyle(document.documentElement);
            const bars = ["--masthead-h", "--move-h"]
              .map((name) => parseFloat(root.getPropertyValue(name)) || 0)
              .reduce((a, b) => a + b);
            const top = el.getBoundingClientRect().top;
            return { y: Math.round(scrollY), top: Math.round(top - bars), bars: Math.round(bars) };
          }, id);
          assert.ok(at.y > 900, `${route}#${id} left the reader at ${at.y}px`);
          assert.ok(
            at.top >= -1 && at.top < 200,
            `#${id} is ${at.top}px below the ${at.bars}px that stay stuck over the page`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        `${route}#${id}`,
        context,
        loseItAtTheSwap
      );
    }
  );
}

test("near the top the language control carries no fragment", { skip }, async () => {
  // The reader has not moved, so there is nothing to keep, and a fragment
  // would be URL noise on the address most likely to be shared.
  await withApp(async (page, errors) => {
    await page.locator('a.pill[hreflang="en"]').first().click();
    await page.waitForLoadState("networkidle");
    const after = await page.evaluate(() => location.pathname + location.hash);
    assert.equal(after, "/en/market/");
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/market/");
});

// Every page carries the skip link, because every page carries the same
// masthead — four tab stops before a word of prose, on every entry. The
// list is written out rather than derived so that adding an entry is a visible
// decision here too; Варна stands for the city pages, which share one template.
const SKIP_LINK_PAGES = [
  "/",
  "/how/",
  "/market/",
  "/market/varna/",
  "/credit/",
  "/salary/",
  "/obezshteteniya/",
  "/sdelka/",
  "/naem-ili-pokupka/",
  "/kvadrati/",
  "/ceni/",
  "/evropa/",
  "/inflacia/",
  "/za-decata/",
  "/honorar/",
  "/legal/",
  "/support/",
  "/vsichko/",
  "/kalendar/",
  "/posetiteli/",
  "/404.html",
];

for (const path of SKIP_LINK_PAGES) {
  test(
    `the skip link on ${path} is the first tab stop and lands clear of the header`,
    { skip },
    async () => {
      // `.skip` had styles and no element wearing them once. It is the first thing
      // a keyboard user meets, and it has to clear the sticky header when it lands
      // — otherwise it moves focus to a heading drawn underneath the header, which
      // is worse than not having it, because the reader is told they arrived.
      //
      // The clearance is measured against the header's own rendered height rather
      // than asserted to be merely positive: a scroll offset of 8px under a 64px
      // header satisfies `> 0` and lands the reader in exactly the place this is
      // for. /how/ has the most to lose — eleven controls, the header's four and
      // the section row's seven, sit before its first section — but the two
      // pages share the pattern and the failure, so they share the assertion.
      await withApp(async (page, errors) => {
        const link = page.locator("a.skip");
        assert.equal(await link.count(), 1, `${path} has no skip link`);
        assert.equal(await link.first().getAttribute("href"), "#main");

        await page.keyboard.press("Tab");
        const focused = await page.evaluate(() => document.activeElement?.className ?? "");
        assert.ok(focused.includes("skip"), `the first tab stop on ${path} is "${focused}"`);

        const clearance = await page.evaluate(() => {
          const main = document.querySelector("#main");
          return (
            (parseFloat(getComputedStyle(main).scrollMarginTop) || 0) -
            document.querySelector("header.site").getBoundingClientRect().height
          );
        });
        assert.ok(
          clearance > 0,
          `on ${path}, #main's scroll offset is ${clearance}px short of the sticky header, ` +
            "so the skip link lands the reader underneath it"
        );
        assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
      }, path);
    }
  );
}

test("the calculator asks in two places and neither interrupts", { skip }, async () => {
  // `support.js` rule 1 permits exactly two surfaces on this page, and the
  // second one — «Кой плаща за това?» — is permitted BECAUSE it sits inside a
  // disclosure the reader chose to open. Rendering it open by default, or
  // lifting it out of the band, converts an answer into an interruption
  // without changing a word of the copy, which is precisely the change no
  // string check can see.
  await withApp(async (page, errors) => {
    // Counted by PLACE, not by anchor: both language variants sit in the DOM
    // at once (`.l-bg` / `.l-en`, hidden with `display:none`), so a link
    // written inside a sentence is two `<a>` elements and a link beside one is
    // a single element wrapping both spans. Anchors would therefore measure
    // how the copy is assembled; what rule 1 caps is how many parts of the
    // page ask.
    const total = await page.locator("a[href^='/support/']").count();
    const footer = await page.locator("footer a[href^='/support/']").count();
    const explainer = await page.locator(".explain-band a[href^='/support/']").count();
    assert.ok(footer > 0, "the footer no longer routes to /support/");
    assert.ok(explainer > 0, "the explainer's support item is missing");
    assert.equal(
      footer + explainer,
      total,
      "the calculator points at /support/ from a third place. Rule 1 allows " +
        "the footer line and the explainer's answer; a third surface means " +
        "amending the rule, not adding the link."
    );

    const item = page.locator(".explain-band a[href^='/support/']").first();
    assert.equal(
      await item.isVisible(),
      false,
      "the explainer's support answer is visible before the reader opened the " +
        "band. Inside a closed disclosure is the whole reason rule 1 allows it."
    );

    const bg = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.match(
      bg,
      /rgba\(0, 0, 0, 0\)|transparent/,
      `the explainer's support link is drawn with a filled background (${bg}), ` +
        "which makes it a button — the same thing rule 1 forbids the footer's."
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test(
  "the controls that carry no words name themselves in the reader's language",
  { skip },
  async () => {
    // A glyph button's accessible name is the only thing that says what it does,
    // and BG is the primary language here — an English label leaves a Bulgarian
    // screen-reader user with the controls they cannot guess at from content.
    // The basket's chip row is the same case: five buttons after thirteen
    // sliders, announced as a group or as nothing.
    //
    // Counted over what a reader can SEE. The language control is a pair of
    // anchors, one per language, and the hidden half carries the other
    // language's label by design — a count over the DOM would report the
    // English name as a Bulgarian control's, on the page where it is
    // `display: none`.
    const names = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll("header .controls [aria-label], .presets")]
          .filter((el) => el.offsetParent !== null)
          .map((el) => el.getAttribute("aria-label") ?? "")
      );

    await withApp(async (page, errors) => {
      const bg = await names(page);
      assert.equal(
        bg.length,
        3,
        `${bg.length} of the three unlabelled controls carry an aria-label`
      );
      for (const name of bg) {
        assert.match(name, /[Ѐ-ӿ]/, `"${name}" reaches a Bulgarian reader in English`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    });

    // The English page rather than the same page after a click, because that
    // is what a reader gets: the two languages are two documents now.
    await withApp(async (page, errors) => {
      const en = await names(page);
      assert.equal(en.length, 3, `${en.length} controls carry an aria-label on /en/`);
      for (const name of en) {
        assert.ok(name.trim(), "a control lost its accessible name in English");
        assert.doesNotMatch(name, /[Ѐ-ӿ]/, `"${name}" reaches an English reader in Bulgarian`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/en/");
  }
);

test(
  "every name a screen reader is given is in the page's language, and holds the control's own words",
  { skip },
  async () => {
    // The test above holds the header's glyph buttons; a landmark is named the
    // same way. A literal `aria-label="legal"` reads a BG footer out in English,
    // and a label fixed to `"bg"` reads an EN one in Bulgarian, on every route.
    // Drawn elements only: the language link's hidden twin carries the other
    // language's name by design.
    //
    // The second half is WCAG 2.5.3. The language pill showed «EN» under the
    // name «смени езика», so "click EN" said to voice control matched nothing.
    // Where a control draws words and is also given a name, the name contains
    // them. A control that draws no word at all needs a name that has one: the
    // basket's thirteen «+» were announced as "plus" and the country page's
    // thirteen source links as an arrow, with nothing saying which group or which row.
    for (const path of [
      "/",
      "/how/",
      "/market/",
      "/market/varna/",
      "/credit/",
      "/salary/",
      "/obezshteteniya/",
      "/sdelka/",
      "/naem-ili-pokupka/",
      "/kvadrati/",
      "/ceni/",
      "/evropa/",
      "/inflacia/",
      "/za-decata/",
      "/honorar/",
      "/legal/",
      "/support/",
      "/vsichko/",
      "/kalendar/",
      "/posetiteli/",
      "/404.html",
    ]) {
      for (const prefix of ["", "/en"]) {
        if (path === "/404.html" && prefix) continue;
        await withApp(async (page, errors) => {
          // A search, so the button that clears it is drawn.
          if (path === "/ceni/") await searchPrices(page, "хляб");
          // A price and a loan, so the receipt's rate line and its link are drawn.
          if (path === "/sdelka/") {
            await page.locator("#dealPrice").fill("150000");
            await page
              .locator("main.deal label.homeTog", { hasText: /ипотечен|mortgage/ })
              .locator("input")
              .check();
            await page.waitForTimeout(300);
          }
          // A loan, a pay and a price, so the answer, its chart and the
          // published rate's link are all drawn.
          if (path === "/credit/") {
            await page.locator("#crAmount").fill("100000");
            await page.locator("#crNet").fill("1200");
            await page.locator("#crPrice").fill("110000");
            await page.waitForTimeout(300);
          }
          const { wrong, unsaid, nameless, arrows } = await page.evaluate(() => {
            const en = document.documentElement.dataset.lang === "en";
            const drawn = [...document.querySelectorAll("[aria-label]")].filter(
              (el) => el.getClientRects().length && !el.closest('[aria-hidden="true"]')
            );
            const flat = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();
            // What a sighted reader reads off the control: its text without the
            // hidden language twin, the visually hidden spans and the glyphs
            // marked as decoration.
            const written = (el) => {
              const copy = el.cloneNode(true);
              const twins = [...copy.querySelectorAll("*")];
              [...el.querySelectorAll("*")].forEach((node, i) => {
                const gone =
                  node.getAttribute("aria-hidden") === "true" ||
                  node.classList.contains("sr") ||
                  getComputedStyle(node).display === "none";
                if (gone) twins[i].textContent = "";
              });
              return flat(copy.textContent);
            };
            return {
              wrong: drawn
                .map((el) => el.getAttribute("aria-label"))
                .filter((name) => /\p{L}/u.test(name) && /[Ѐ-ӿ]/.test(name) === en),
              unsaid: drawn
                .filter((el) => el.matches("a, button, summary, [role=button]"))
                .map((el) => ({ name: flat(el.getAttribute("aria-label")), text: written(el) }))
                .filter(({ name, text }) => /\p{L}/u.test(text) && !name.includes(text))
                .map(({ name, text }) => `«${text}» is named «${name}»`),
              nameless: [...document.querySelectorAll("a[href], button, summary, [role=button]")]
                .filter((el) => el.getClientRects().length && !el.closest('[aria-hidden="true"]'))
                .filter((el) => !/\p{L}/u.test(written(el)))
                .filter((el) => !/\p{L}/u.test(el.getAttribute("aria-label") ?? ""))
                .map((el) => `<${el.tagName.toLowerCase()}> «${written(el)}»`),
              // «Прясно мляко −3,2% ↗»: a link that is only an arrow, beside a
              // figure, is the figure's direction to whoever reads it.
              arrows: [...document.querySelectorAll("main a[href]")]
                .filter((el) => el.getClientRects().length && /^[←-⇿]$/.test(written(el)))
                .map((el) => el.getAttribute("aria-label")),
            };
          });
          assert.deepEqual(arrows, [], `${prefix}${path}: a link drawn as an arrow alone`);
          assert.deepEqual(
            wrong,
            [],
            `${prefix}${path} names ${wrong.length} element(s) in the other language`
          );
          assert.deepEqual(
            unsaid,
            [],
            `${prefix}${path}: a control's name leaves out the words drawn on it: ${unsaid}`
          );
          assert.deepEqual(
            [...new Set(nameless)],
            [],
            `${prefix}${path}: ${nameless.length} control(s) drawn without a word and named by none`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        }, `${prefix}${path}`);
      }
    }
  }
);

test("a chart says in words every figure it draws", { skip }, async () => {
  // Inside `role="img"` a chart's own labels are presentational, so a screen
  // reader hears the name and nothing drawn: the wedge chart's 22,4% and 14,8%
  // and the strip's two prices were on screen and nowhere in what was read
  // out. So every figure a chart prints inside itself is in its name too, a
  // drawing that is not hidden is an image with a name, and nothing in one
  // takes a tab stop that would be announced as nothing. A chart labelled in
  // HTML rather than in `<text>` is held to the same: every figure in its text.
  // Not `/sdelka/`, `/za-decata/` or `/honorar/`, which draw no chart, nor
  // `/kvadrati/`, whose map is links (`verify_render_map.mjs`); `/ceni/` with the all-items row's
  // story open, whose bars are the one chart there.
  for (const path of [
    "/",
    "/how/",
    "/market/",
    "/credit/",
    "/market/varna/",
    "/salary/",
    "/obezshteteniya/",
    "/naem-ili-pokupka/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
  ]) {
    for (const prefix of ["", "/en"]) {
      await withApp(async (page, errors) => {
        if (path === "/") {
          await page.locator("#inSalary").fill("1850");
          await page.selectOption("#region-select", "sofiya");
        }
        if (path === "/salary/") await page.locator("#salPay").fill("1850");
        if (path === "/ceni/") {
          await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
          await page.locator("table.plist tbody.ref button.opens").click();
        }
        // The reader's own loan draws two pictures of its own: the split of
        // each year and the share of pay against its two lines.
        if (path === "/credit/") {
          await page.locator("#crAmount").fill("100000");
          await page.locator("#crNet").fill("1200");
        }
        await page.evaluate(() => {
          for (const fold of document.querySelectorAll("details")) fold.open = true;
        });
        await page.waitForTimeout(400);
        const { charts, bare, unsaid, stops } = await page.evaluate(() => {
          const drawn = (el) => el.getClientRects().length && !el.closest('[aria-hidden="true"]');
          const nameOf = (el) =>
            (el.getAttribute("aria-labelledby") ?? "")
              .split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent ?? "")
              .join(" ") + (el.getAttribute("aria-label") ?? "");
          const tight = (text) => text.replace(/\s+/g, "");
          const images = [...document.querySelectorAll('[role="img"]')].filter(drawn);
          return {
            charts: images.length,
            bare: [...document.querySelectorAll("svg:not([role])")]
              .filter(drawn)
              .filter(
                (svg) => svg.getBoundingClientRect().width > 24 && !svg.closest('[role="img"]')
              )
              .map((svg) => svg.getAttribute("class") ?? "svg"),
            unsaid: images.flatMap((img) => {
              const said = nameOf(img).trim();
              const name = tight(said);
              if (!/\d/.test(name)) return [`«${said.slice(0, 60)}» states no figure`];
              const labels =
                img instanceof SVGElement
                  ? [...img.querySelectorAll("text")]
                  : [...img.querySelectorAll("*")].filter((el) => !el.childElementCount);
              return labels
                .flatMap((label) => tight(label.textContent).match(/[+\u2212-]?\d[\d.,]*/g) ?? [])
                .filter((figure) => !name.includes(figure))
                .map((figure) => `${figure} is drawn in «${said.slice(0, 60)}…» and not said`);
            }),
            stops: images.flatMap((img) =>
              [...img.querySelectorAll("a[href], button, input, select, [tabindex]")].map(
                (el) => el.tagName
              )
            ),
          };
        });
        const where = `${prefix}${path}`;
        assert.ok(charts > 0, `${where} draws no chart, so nothing here was tested`);
        assert.deepEqual(bare, [], `${where} draws a picture no screen reader is told of`);
        assert.deepEqual(unsaid, [], `${where}: ${unsaid[0]}`);
        assert.deepEqual(stops, [], `${where}: a chart holds a tab stop it hides`);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, `${prefix}${path}`);
    }
  }
});

test("nothing a page draws sits outside a landmark", { skip }, async () => {
  // A reader moving by landmark goes masthead, main, footer. The as-of strip
  // sat between the first two as a bare `div`, so the dates every figure is
  // measured to were on a part of the page that route never visits. The skip
  // link is the one exception: it exists to come before every landmark.
  const LANDMARKS =
    "header, nav, main, footer, aside, section[aria-label], section[aria-labelledby], " +
    '[role="region"][aria-label]';
  for (const path of [
    "/",
    "/how/",
    "/market/",
    "/credit/",
    "/salary/",
    "/obezshteteniya/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/legal/",
    "/support/",
    "/vsichko/",
    "/kalendar/",
    "/posetiteli/",
    "/404.html",
  ]) {
    for (const prefix of ["", "/en"]) {
      if (path === "/404.html" && prefix) continue;
      await withApp(async (page, errors) => {
        const stray = await page.evaluate((landmarks) => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const found = new Set();
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const el = node.parentElement;
            if (!node.textContent.trim() || !el.getClientRects().length) continue;
            if (el.closest(`script, style, noscript, a.skip, ${landmarks}`)) continue;
            found.add(node.textContent.trim().slice(0, 50));
          }
          return [...found];
        }, LANDMARKS);
        assert.deepEqual(
          stray,
          [],
          `${prefix}${path} draws ${stray.length} piece(s) of text outside every landmark`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      }, `${prefix}${path}`);
    }
  }
});

test("a link the mounted page shows stays in the page's language", { skip }, async () => {
  // `verify_render_prerender.mjs` holds this over the served HTML. The
  // calculator's cards are mounted by the bundle and are in no served file, so
  // their links are read here, where the pair's other half is hidden.
  for (const path of [
    "/",
    "/how/",
    "/market/",
    "/credit/",
    "/salary/",
    "/obezshteteniya/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/legal/",
    "/support/",
    "/vsichko/",
    "/kalendar/",
    "/posetiteli/",
  ]) {
    for (const prefix of ["", "/en"]) {
      await withApp(async (page) => {
        const crossing = await page.evaluate(
          (english) =>
            [...document.querySelectorAll("a[href]:not([hreflang])")]
              .filter((a) => a.getClientRects().length)
              .map((a) => a.getAttribute("href"))
              .filter((href) => /^\/(?!\/)/.test(href) && !/\.[a-z0-9]+(?:[?#]|$)/i.test(href))
              .filter((href) => /^\/en(?:\/|$)/.test(href) !== english),
          Boolean(prefix)
        );
        assert.deepEqual(crossing, [], `${prefix}${path} shows links into the other tree`);
      }, `${prefix}${path}`);
    }
  }
});

test("the figures are drawn in the face the page chose, in both languages", { skip }, async () => {
  // A digit is Latin, so shipping only IBM's Cyrillic splits put `0-9`, `€` and
  // `%` on the system stack in BOTH languages — the ledger's own numerals in
  // Consolas, Menlo or DejaVu depending on the reader's operating system, three
  // designs of the headline figure and none of them chosen. The `/en/` tree had
  // the same failure over its whole body copy.
  //
  // **Read off the renderer.** A `font-family` line naming a face the browser
  // never loaded reports exactly the same string as one it did, and a width
  // cannot tell either: Plex Mono's digits and Courier New's are both 0.6em, so
  // on a Windows Chromium that falls back to Courier New the two measure within
  // 0.2px. Chromium names the face that drew each node (DevTools' Rendered Fonts).
  const SAMPLES = [
    ["mono digits", "0123456789 0123456789", "--mono"],
    ["sans digits", "0123456789 0123456789", "--sans"],
    ["sans latin", "the quick brown fox", "--sans"],
  ];
  for (const route of ["/", "/en/"]) {
    await withApp(async (page) => {
      const chosen = await page.evaluate(async (samples) => {
        await document.fonts.ready;
        const css = getComputedStyle(document.documentElement);
        const first = samples.map(([, text, token], i) => {
          const el = document.createElement("span");
          el.id = `face-${i}`;
          el.style.cssText = `position:absolute;left:-9999px;font-family:var(${token})`;
          el.textContent = text;
          document.body.append(el);
          return css.getPropertyValue(token).split(",")[0].trim().replace(/^"|"$/g, "");
        });
        // A face nothing on the page has drawn yet starts loading at this layout.
        document.body.getBoundingClientRect();
        await document.fonts.ready;
        return first;
      }, SAMPLES);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
      for (const [i, [what]] of SAMPLES.entries()) {
        const { nodeId } = await cdp.send("DOM.querySelector", {
          nodeId: root.nodeId,
          selector: `#face-${i}`,
        });
        const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
        const drew = fonts.map((f) => f.familyName + (f.isCustomFont ? "" : " (installed)"));
        assert.deepEqual(drew, [chosen[i]], `${route}: ${what} are drawn in ${drew.join(" + ")}`);
      }
      await cdp.detach();
    }, route);
  }
});

/** What a screen reader is told a heading, a table or a control is. */
const NAMED = "heading table textbox spinbutton combobox checkbox radio slider button".split(" ");

async function namesOf(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  return nodes.filter((n) => NAMED.includes(n.role?.value)).map((n) => n.name?.value ?? "");
}

test("no page prints a double stop or fuses two sentences", { skip }, async () => {
  // «г..» and "2022.Rates" are one seam showing through twice: a sentence a
  // template closes with its own «.» after a formatted period that already ends
  // in the abbreviation's dot, and a follow-on sentence inside an {#if} whose
  // leading whitespace Svelte strips at the block boundary. Both survive every
  // string-level suite because neither exists in any COPY string — they are
  // made at render time, where the formatter's output meets the template's
  // punctuation. So the rule is read off the rendered text, over every route,
  // and cannot go stale as sentences move: any new site of either class fails
  // here by name.
  for (const path of [
    "/",
    "/how/",
    "/market/",
    "/market/varna/",
    "/credit/",
    "/salary/",
    "/obezshteteniya/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/legal/",
    "/support/",
    "/vsichko/",
    "/kalendar/",
    "/posetiteli/",
  ]) {
    for (const prefix of ["", "/en"]) {
      await withApp(async (page, errors) => {
        // The loan page's answer is sentences built round the reader's figures.
        if (path === "/credit/") {
          await page.locator("#crAmount").fill("100000");
          await page.locator("#crNet").fill("1200");
          await page.locator("#crPrice").fill("110000");
        }
        // Every disclosure open first: `innerText` skips a closed one, and the
        // explainer and the method drawer are where most of the prose is. A
        // chart's sentence is its `aria-label`, read aloud and never drawn.
        const text = await page.evaluate(() => {
          for (const d of document.querySelectorAll("details")) d.open = true;
          const said = [...document.querySelectorAll("[aria-label]")].map((el) =>
            el.getAttribute("aria-label")
          );
          return [document.body.innerText, ...said].join("\n");
        });
        // «Срокдо 30 г.» is on no screen: a browser leaves the space beside a
        // hidden half out of a name, and every space of a heading printed a word
        // to a node. So each word of a name has to be one the page writes.
        const written = new Set(text.split(/[\s,]+/));
        const words = (await namesOf(page)).flatMap((name) => name.split(/[\s,]+/));
        const run = words.filter((word) => word && !written.has(word));
        assert.deepEqual(run, [], `${prefix}${path} is read aloud with words run together`);
        const doubled = text.match(/г\.\./g);
        assert.equal(
          doubled,
          null,
          `${prefix}${path} prints «г..» — a sentence adds its own stop after a ` +
            "period label that already ends in the abbreviation's dot"
        );
        // A stop followed directly by a capital is two sentences fused — the
        // stripped-whitespace half of the seam. Letters only on the left, so
        // decimals ("84.0%") and file names stay out of it.
        const fused = text.match(/[a-zа-я]\.[А-ЯA-Z][a-zа-яa-z]/g);
        assert.equal(
          fused,
          null,
          `${prefix}${path} fuses two sentences: ${JSON.stringify(fused)} — the ` +
            "follow-on sentence lost its space at a block boundary"
        );
        // The same seam the other way round: a line break between two spans
        // is a space, and before a string that opens with its own comma it
        // prints «гориво , най-бързо».
        const loose = text.match(/\p{L} +[,.;:](?=\s|$)/gu);
        assert.equal(
          loose,
          null,
          `${prefix}${path} spaces a word off its own punctuation: ${JSON.stringify(loose)}`
        );
        // The quote marks `verify_copy.mjs` holds in the copy modules, held here
        // for prose inlined in a template, where `"bg"` in every expression keeps
        // a source scan from telling markup from a sentence.
        // One side for the euro sign per language, `format.js#euro`: after
        // the figure in Bulgarian, before it in English. Two amounts side by
        // side are allowed to look like either; a sign touching no figure on
        // the language's side is the failure.
        const euroWrong = prefix
          ? text.match(/\d\s?€(?!\s?[−-]?\d)/g)
          : text.match(/(?<!\d\s?)€\s?[−-]?\d/g);
        assert.equal(
          euroWrong,
          null,
          `${prefix}${path} writes the euro sign on the other language's side: ${JSON.stringify(euroWrong)}`
        );
        // A period as `format.js#periodLong` says it: never the pipeline's
        // «2026-10» or «2026-Q3», never «2025.10», and never "Q3 2026" in
        // Bulgarian. A full ISO day, the build stamp, is not a period.
        const rawPeriod = text.match(
          prefix
            ? /\b\d{4}(?:-(?:\d{2}|Q[1-4])|\.\d{2})\b(?!-\d)/g
            : /\b\d{4}(?:-(?:\d{2}|Q[1-4])|\.\d{2})\b(?!-\d)|\bQ[1-4]\s?\d{4}\b/g
        );
        assert.equal(
          rawPeriod,
          null,
          `${prefix}${path} prints a period raw: ${JSON.stringify(rawPeriod)}`
        );
        const straight = text.match(/"[^"\n]{1,60}"/g);
        assert.equal(
          straight,
          null,
          `${prefix}${path} quotes with straight marks: ${JSON.stringify(straight)}. ` +
            "Bulgarian takes „…“ and English “…”"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      }, `${prefix}${path}`);
    }
  }
});

test("a page asks for each of its payloads once, from its head", { skip }, async () => {
  // The served page preloads its payloads (`prerender.mjs#preloadPayloads`)
  // and the bundle's fetch takes each response over. Were the two different
  // requests, the network would see every file twice, the second only once
  // the script had arrived: the round trip the preload exists to save.
  for (const path of [
    "/",
    "/how/",
    "/market/",
    "/market/varna/",
    "/credit/",
    "/salary/",
    "/obezshteteniya/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/vsichko/",
  ]) {
    const asked = [];
    await withApp(
      async (page, errors) => {
        const preloaded = await page.$$eval('link[rel="preload"][as="fetch"]', (links) =>
          links.map((link) => new URL(link.href).pathname)
        );
        assert.ok(preloaded.length > 0, `${path} preloads no payload`);
        assert.deepEqual(
          asked.sort(),
          preloaded.sort(),
          `${path} asked for its payloads twice, or others`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      {},
      (page) =>
        page.on("request", (request) => {
          const { pathname } = new URL(request.url());
          if (pathname.startsWith("/data/published/")) asked.push(pathname);
        })
    );
  }
});

test("a page that cannot be drawn over leaves the served one standing", { skip }, async () => {
  // Every entry empties `#app` and then mounts, so a browser without one method
  // the page calls was shown a blank page in place of a whole one. The method
  // taken away here is the one every component starts with.
  const paths = [...new Set(Object.keys(READY).filter((path) => !path.startsWith("/en/")))];
  await withApp(async (page) => {
    await page.addInitScript(() => {
      Node.prototype.cloneNode = document.importNode = () => {
        throw new TypeError("not in this browser");
      };
    });
    for (const path of paths) {
      const threw = page.waitForEvent("pageerror");
      await page.goto(new URL(path, page.url()).href, { waitUntil: "domcontentloaded" });
      await threw;
      const said = (await page.locator("#app").innerText()).trim();
      assert.ok(said.length > 200, `${path} went blank: «${said}»`);
    }
  }, "/legal/");
});

test("a page on a set clock still knows how it was opened", { skip }, async () => {
  // Every suite runs on one from the day a payload is late (`render-clock.mjs`),
  // and the two tests that need the answer went red on that day alone.
  await withApp(
    async (page) => {
      const [opened, files] = await page.evaluate(() => [
        performance.getEntriesByType("navigation")[0]?.type,
        performance.getEntriesByType("resource").length,
      ]);
      assert.equal(opened, "navigate");
      assert.ok(files > 0, "the page cannot tell which of its files came");
    },
    "/credit/",
    {},
    (page) => page.clock.setFixedTime(new Date("2027-02-20T10:00:00Z"))
  );
});

test("a page whose files are not there yet asks for itself again, once", { skip }, async () => {
  // Around a release a page can be of one build and its files of another. What
  // is missing is the calculator or its style, and both are there on the next
  // try.
  await withApp(async (page) => {
    const url = new URL("/credit/", page.url()).href;
    const open = async (files, times) => {
      await page.unrouteAll();
      let opened = 0;
      let missed = 0;
      await page.route(files, (route) =>
        missed++ < times ? route.fulfill({ status: 404, body: "" }) : route.continue()
      );
      const count = (frame) => frame === page.mainFrame() && opened++;
      page.on("framenavigated", count);
      await page.goto(url, { waitUntil: "domcontentloaded" });
      return { opened: () => opened, done: () => page.off("framenavigated", count) };
    };
    const live = () => page.waitForSelector("#app[data-live]", { state: "attached" });

    const script = await open("**/assets/credit-main-*.js", 1);
    await live();
    assert.equal(script.opened(), 2, "the calculator was missing and the page stayed as it was");
    script.done();

    const style = await open("**/assets/card-*.css", 1);
    await page.waitForEvent("framenavigated");
    await live();
    assert.equal(style.opened(), 2, "a page without its style stayed as it was");
    style.done();

    // A file that never comes, as with a blocker: no going round and round.
    const never = await open("**/assets/credit-main-*.js", Infinity);
    await page.waitForEvent("framenavigated");
    await page.waitForTimeout(3000);
    assert.equal(never.opened(), 2, "a page that will not come was asked for again and again");
    assert.match(await page.locator("#app").innerText(), /€/);
    never.done();

    // With the line down, the page already here beats the browser's own error in
    // its place: whether the file was lost with it, or was missing just before.
    const cut = await open("**/assets/credit-main-*.js", 0);
    await page.unrouteAll();
    await page.route("**/assets/credit-main-*.js", (route) => route.abort());
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
    assert.equal(cut.opened(), 2, "a reader whose line dropped lost the page they had");
    assert.match(await page.locator("#app").innerText(), /€/);
    cut.done();

    const down = await open("**/assets/credit-main-*.js", Infinity);
    await page.context().setOffline(true);
    try {
      await page.waitForTimeout(3000);
      assert.equal(down.opened(), 1, "a reader who went offline lost the page they had");
      assert.match(await page.locator("#app").innerText(), /€/);
    } finally {
      await page.context().setOffline(false);
      down.done();
    }
  }, "/legal/");
});

test("a page without a file it is about keeps the served one", { skip }, async () => {
  // Drawn without the file, a city's page said there is no such city, the price
  // list counted nought goods and `/market/` «средното за null г.», each over a
  // page that had the figures and the day they are from.
  const home = { home: "/how/", city: "/market/varna/" };
  const pathOf = (route) =>
    home[route] ?? `/${PRERENDERED.find(({ loads }) => loads === route).pages[0][0]}/`;
  const pairs = PAYLOADS.flatMap(({ file, essential }) =>
    (essential ?? []).map((route) => [pathOf(route), file])
  );
  assert.ok(pairs.length > 0, "no page is about any file");
  // On these a reader types, so the page itself has to say why nothing answers.
  const typedInto = ["salary", "contracts", "benefits", "taxback", "oldmoney", "credit", "squares"];
  const calculators = typedInto.map(pathOf);
  for (const path of calculators)
    assert.ok(
      pairs.some(([at]) => at === path),
      path
    );
  // What the page says, and whether the notes it holds for this case are shown.
  const read = (app) => {
    const notes = [...app.querySelectorAll("[data-unloaded]")];
    const shown = notes.map((note) => !note.hidden);
    notes.forEach((note) => (note.hidden = true));
    const text = app.innerText;
    notes.forEach((note, i) => (note.hidden = !shown[i]));
    return { text, shown };
  };
  await withApp(async (page) => {
    for (const [path, file] of pairs) {
      const calculator = calculators.includes(path);
      await page.route(`**${path}`, async (route) => {
        const response = await route.fetch();
        const note = '<div id="app"><p data-unloaded hidden>The controls did not load.</p>';
        const body = await response.text();
        await route.fulfill({
          response,
          body: calculator ? body : body.replace('<div id="app">', note),
        });
      });
      await page.route(`**/${file}.json*`, (route) => route.abort());
      const lost = page.waitForEvent("console", (m) => m.text().includes(`[vyarno] ${file}`));
      await page.goto(new URL(path, page.url()).href, { waitUntil: "domcontentloaded" });
      const served = await page.locator("#app").evaluate(read);
      await lost;
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator("#app[data-live]").count(), 0, `${path} drawn over`);
      const kept = await page.locator("#app").evaluate(read);
      assert.equal(kept.text, served.text, `${path} without ${file}`);
      assert.ok(kept.shown.length && kept.shown.every(Boolean), `${path} says nothing of it`);
      if (calculator) {
        // In a region that stood there silent, or a screen reader is not told.
        const said = page.locator('main [role="status"] [data-unloaded]');
        assert.equal((await said.innerText()).trim(), COPY.calcUnloaded.bg, path);
      }

      // The tool on it is dead until then, so it is not left at that.
      await page.unrouteAll();
      await page.evaluate(() => dispatchEvent(new Event("online")));
      await page.waitForSelector("#app[data-live]", { state: "attached" });
    }
  }, "/legal/");
});

test("a control reached backwards is not left under the masthead", { skip }, async () => {
  // Tabbing back up, the browser parks each control at the window's top edge,
  // where the bars that stay stuck cover it: the ring is drawn and nobody sees it.
  for (const path of ["/credit/", "/market/varna/", "/ceni/"]) {
    await withApp(
      async (page) => {
        await page.waitForSelector("#app[data-live]", { state: "attached" });
        await page.locator("footer a").first().focus();
        for (let i = 0; i < 25; i++) {
          await page.keyboard.press("Shift+Tab");
          const under = await page.evaluate(() => {
            const el = document.activeElement;
            if (!el || el === document.body || el.closest("header.site, nav")) return null;
            const box = el.getClientRects()[0];
            const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
            const over = document.elementFromPoint(x, y);
            return over?.closest("header.site") ? el.innerText || el.id : null;
          });
          assert.equal(under, null, `${path}: focus is under the masthead`);
        }
      },
      path,
      { reducedMotion: "reduce" }
    );
  }
});

test.after(shutdown);

test(
  "picking a sector shows НСИ's average with the sentence that qualifies it",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("2100");
      await page.waitForTimeout(300);

      const picker = page.locator("#sector-pick");
      assert.ok(await picker.count(), "the sector picker is not on the page");
      // НСИ's nineteen sections and the placeholder. Their all-activities row is
      // the twentieth in the payload and is not an activity anybody works in, so
      // a list labelled «Сектор» must not carry it.
      const options = await picker.locator("option").allInnerTexts();
      assert.equal(
        options.length,
        20,
        `the picker offers ${options.length} rows, expected 19 sections + the placeholder`
      );
      assert.ok(
        !options.some((o) => ["Total", "Общо"].includes(o.trim())),
        "the all-activities row is offered as somebody's sector"
      );
      assert.ok(
        options.every((o) => o.trim().length > 0),
        "an option renders blank — a missing label is a blank line, not a fallback"
      );

      // Nothing is asserted about anybody's industry until they name one.
      const place = page.locator(".m-more .q-place");
      assert.equal(await place.locator(".caveat").count(), 0);
      assert.equal(await place.locator(".gap").count(), 0);

      await picker.selectOption("Information and communication");
      await page.waitForTimeout(300);

      const card = await place.innerText();
      // The credit line and the claim on their own: a figure matched against
      // the whole card can be satisfied by one of the reader's own numbers a
      // few rows up.
      const credit = await place.locator(".src").innerText();
      const claim = await place.locator(".gap").innerText();
      // НСИ's own Bulgarian name for section J, INSIDE the claim rather than
      // anywhere on the card. The picker's own option carries that name too —
      // it leads with «ИТ и софтуер…» and ends with НСИ's label — so a match
      // against the whole card is satisfied by the control the reader just
      // used, and would stay green if the sentence itself started saying «ИТ».
      // The quoted slot is the claim.
      assert.match(
        claim,
        /„[^„“]*далекосъобщения[^„“]*“ в цялата страна: средната/,
        "the sector claim does not name the section in НСИ's own words"
      );
      // Every figure below comes out of the payload through the page's own
      // payroll function, so a quarterly refresh moves the expectation with the
      // cell. Frozen here, each is an assertion that fails on the data being
      // current rather than on the card being wrong.
      const sectorGross = published("sector_salary").sectors.find(
        (s) => s.en_name === "Information and communication"
      ).value_eur;
      const sectorNet = Math.round(bgNetSalary(sectorGross, payrollParams(payrollToday())).net);
      const spaced = (n) => new RegExp(String(n).replace(/^(\d)(\d{3})$/, "$1\\s?$2"));

      // The lookbehind, so that `8%` cannot be found inside a `20,8%`.
      const gapPct = wageGap(2100, sectorNet).magnitudePct;
      assert.match(
        claim,
        new RegExp(`(?<![\\d,])${gapPct}%`),
        `€2,100 net against a sector net of ${sectorNet} is ${gapPct}%, ` +
          `and the card shows something else`
      );
      // **НСИ's own figure, on screen, beside the one we derived from it.** The
      // gross is the cell in their workbook; the net is our payroll conversion.
      // Showing only the net over an «НСИ» credit puts their name over our
      // arithmetic and leaves a reader who opens the file with nothing to match
      // the row against.
      assert.match(
        credit,
        spaced(sectorGross),
        "НСИ's published gross for the section is not on the card — only our net conversion is"
      );
      // **The net slot, by value.** The gross above and the attribution below
      // are both satisfied by a template that renders the gross into both
      // slots, and the card then claims НСИ's section average takes home all of
      // itself — a reference net a fifth too high, which tells a reader
      // they are twice as far behind their industry as they are.
      assert.match(
        claim,
        spaced(sectorNet),
        `our conversion of НСИ's ${sectorGross} gross is ${sectorNet} net and the sentence ` +
          `shows neither — its net slot is carrying something else: ${claim}`
      );
      assert.match(
        credit,
        /(сметнахме ние|our conversion)/,
        "the gross-to-net step is not attributed to us"
      );
      assert.match(
        credit,
        /(предварителни данни|preliminary)/,
        "2026 is preliminary at НСИ and the card shows the figure as settled"
      );

      // **The number never renders alone, and this one never folds.** Most
      // people are paid under an average, so «с 28% по-ниска» without it tells a
      // reader they are behind their whole trade. `innerText` returns what a
      // reader sees, so a sentence moved inside a closed `<details>` fails here,
      // and the scope with it: a gap to a national figure that does not say it
      // is national charges Sofia's pay to the reader's industry.
      assert.match(
        card,
        /повечето хора в страната взимат по-малко/,
        "the average's own caveat is folded or gone"
      );

      // **The other two are one tap down, and the tap is on the page.** Why
      // there is no rank, and who НСИ count, are method: behind the chip and
      // gone are different things, and only one of them is a shorter card.
      const more = place.locator("details.rr-more").last();
      assert.ok(await more.count(), "the method has no control to open it");
      assert.doesNotMatch(card, /как са разпределени|на трудов договор/, "the method is unfolded");
      await more.locator("summary").click();
      const opened = await more.innerText();
      assert.match(
        opened,
        /как са разпределени заплатите в един бранш/,
        "nothing says why there is a comparison here and not a rank"
      );
      assert.match(opened, /на трудов договор и на държавна служба/, "the coverage line is absent");
      // Both languages inside the disclosure too. A missing string renders as a
      // blank line rather than a fallback, and a folded one is a blank line
      // nobody meets in review.
      const blank = await more.evaluate(
        (el) => [...el.querySelectorAll(".l-bg, .l-en")].filter((n) => !n.textContent.trim()).length
      );
      assert.equal(blank, 0, "a language span inside the sector disclosure is empty");

      // **And the colour agrees with the sentence above.** Colour is a claim
      // (P6) and it is read before any sentence: a gap in `--erode`, the red of
      // «изядено от инфлацията», gives a verdict the caveat then denies. Asserted
      // as "not the erode red" in both directions rather than as one hex, so a
      // palette change moves with it.
      // Resolved through a probe element rather than read off the custom
      // property: `getComputedStyle().color` answers in `rgb(...)` and the
      // token is a hex, so comparing the two directly is an assertion that can
      // never match — it would pass whatever the gap is painted.
      const erode = await page.evaluate(() => {
        const probe = document.createElement("span");
        probe.style.color = "var(--erode)";
        document.body.append(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      });
      // Selected by `.gap`, the class that names what the line IS.
      const gapColour = () => place.locator(".gap").evaluate((el) => getComputedStyle(el).color);
      const below = await gapColour();
      await page.locator("#inSalary").fill("4200");
      await page.waitForTimeout(300);
      const above = await gapColour();
      assert.equal(below, above, "the sector gap changes colour with its direction");
      for (const c of [below, above]) {
        assert.notEqual(
          c,
          erode,
          `the sector gap is painted the erode red (${c}), which grades a comparison`
        );
      }

      // **Each language gets its own edition's label.** НСИ print the section
      // twice — «Създаване и разпространение на информация и творчески
      // продукти; далекосъобщения» and "Information and communication" — and
      // the card renders both spans whatever the reader picked, so handing the
      // English one the Bulgarian name is a one-character edit that leaves the
      // Bulgarian card word-perfect. `format.js#label` admits any letter,
      // Cyrillic included, so nothing below this catches it either.
      const english = (
        await place.locator(".gap .l-en, .src.l-en, .src .l-en").allTextContents()
      ).join(" ");
      assert.match(
        english,
        /Information and communication/,
        "the English sector sentence does not carry НСИ's own English section name"
      );
      assert.doesNotMatch(
        english,
        /[Ѐ-ӿ]/,
        `a Bulgarian string reaches the English card: ${english.replace(/\s+/g, " ")}`
      );

      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);
