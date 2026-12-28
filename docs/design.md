# The look — tokens, the type scale, and the stylesheets pages share

Everything that decides how the SPA looks, and the constraints each rule is
holding. `tokens.css` is the palette and the type scale; the others are
treatments more than one page draws, which is why they are stylesheets rather
than components — Svelte scopes a component's `<style>` to its own markup, and
these rules span files by construction.

[`site.md`](./site.md) is the SPA's map: the layers, the modules and what each
owns. Change a colour and `verify_contrast.mjs` is the suite; change a chart's
geometry and it is `verify_plot.mjs`.

## `src/lib/fig-table.css` — the table treatment the pages share

What every table of figures looks like: the scroll box, its focus ring, the
table's metrics, the cell padding and rule, the row-header weight, the cell
colour, the numeric column, the marked row.

A stylesheet rather than a component because Svelte scopes a component's styles
to it, so a shared LOOK cannot be shared as one — and the tables agree on the
furniture and on nothing else. The cost is global selectors with no
unused-selector warning behind them; only the entries that draw a table import
it, and every page-specific rule stays in its own component, one specificity
step above.

**One rule in a table is heavier than the others, and it is the one under the
column heads.** It takes `--line`, the token that rules a page, and the rules
between data rows take the faint `--rule`. At one weight for both, nothing says
where the head stops.

**A long table of short rows is `.abreast`, and it never scrolls in a box of its
own height.** Every city, every member state, every област: a box cut to a
height shows half a row at its edge and hides the rest behind a second
scrollbar. One table and one set of rows are laid out for the width the box has,
by a container query. From 40rem the rows run down two columns under a repeated
head, so thirty rows take the height of fifteen. Under that the rows the page
marks `.far` fold behind one button, and the page keeps on screen the first
few, the last, the averages and the rows its sentence is about. The fold asks
for `scripting: enabled` and for a screen, so a reader without scripts and a
sheet of paper get every row. The page hands it `--rows` and `--cols`.

**A marked row's tint goes 10px past its words on both sides**, so the words
keep the column of every other row and still do not touch the tint's edge. On the
left it is a shadow and not a positioned box: a positioned cell paints over the
collapsed rule under it. The scroll box is 10px wider for it and pulled back by
as much, or it would cut the shadow off. On a phone that is the page's own
margin, so the table's first column is set in by 6px instead.

## `src/lib/chart.css` — the chart frame the pages share

The same argument one section up, for pictures instead of tables. Every page
with a chart draws inline SVG with the tick labels as HTML in a gutter beside
the box, and they agree on the frame and on nothing else: columns with a
seasonal tint on `/market/`, crossing levels over two decades on `/credit/`.

What is shared is the grid that makes a percentage `top` land on its own
gridline, the box that holds marks and no text, the two gutters of HTML text
either side of it, and what a gridline, a year rule, a zero axis and a base rule
look like. **Every mark is `.plot-*`, and the prefix is load-bearing**: these
selectors are global wherever the file is loaded and the pages carry their own
`.cap`, `.num`, `.scroll` and `.stat`, so a mark sharing one of those names would
take its rule and draw a chart that renders, looks plausible and is not the data.
Page-specific marks — `/market/`'s bars and break rules, `/credit/`'s columns of
two parts — stay in their own component, one specificity step above.

These are decisions rather than defaults.

- **The line a chart is about is solid, in its subject's colour, and what it is
  read against is the ink, dashed.** `.second` is that one and `.third`, muted
  and dotted, is context for the two. The ink has no hue, so the pair is told
  apart whatever the first line's is: against the blue it measures ΔE 24 or more
  (OKLab ×100) in both themes, in normal vision and under each colour blindness.
  In a row of columns the solid ones are the ones to compare and the rest are
  pale: the newest on a card, the same quarter of every year on
  `/market/#volume`, the same months of every year on `#supply`.
- **A map is five shades of the neutral blue, `--map-1` to `--map-5`, and every figure is
  printed on it.** A dear city is good news to a seller and bad to a buyer, so the
  ramp may not borrow either meaning. It runs away from the ground in both themes
  and each step is 1.2:1 or more from the last, which is all a reader without
  colour has. The palest is close to the page on purpose, so dark ink reads on
  three of the five, and a hairline round the coast is what ends the country
  there. The shades change at round numbers in the gaps between the figures
  (`plot.js#naturalCuts`): equal steps spend the ramp on София, which asks a
  quarter more than the next city, and leave twenty others in one shade.
- **`/kvadrati/`'s shades do not follow the sum typed, and its key does.** Twice
  the money is twice the metres everywhere, so the map keeps the shades of its
  example, and each figure in the key is a round one between the two shades at
  the sum on the page.
- **A fill is an област and a price is a town's.** The words over the price map say
  «в областния град», each price has its town's dot, and Софийска област, which has
  no town of its own, is left the colour of paper. Its neighbour's price there would
  be a figure about nobody.
- **`.plot-base` is the datum a series is measured against** — the base year on an
  index — and it is drawn as furniture in `--muted`, told apart from the zero axis
  by its dash. In `--erode` it is the loudest mark on every plot, a line carrying
  no measurement, and says in the one colour reserved for a loss that a
  publisher's choice of base year is bad news.
  **There is no threshold mark in the shared frame**, and adding one is not this
  rule recoloured: a threshold is a claim about what a figure ought to be, which
  is why the 30%-of-net affordability line in `PayGauge` gets the accent this one
  gave up.
- **`--grid` is one step up from `--rule`.** A hairline between rows of text has
  the rows themselves to be found by; a gridline has to be findable across an
  empty plot, or a reader cannot carry a column down onto its value. 0.11 light
  and 0.13 dark, because a light rule on a dark ground reads fainter at the same
  alpha.
- **`.plot-last` marks the newest reading and `.slabels` writes its value beside
  it.** Every figure on these pages is the last point of some series, and on a
  plot of two decades of quarters that point is a seven-pixel stub with nothing
  to say it is the one the prose just quoted. The value goes in a third grid
  column of HTML rather than a `<text>` at the line's end, for the reason the
  tick labels do: inside an SVG scaled to the viewport an 11px label reaches a
  phone at 6.2px. The column is opt-in (`.plot.labelled`) so a single-series
  plot gives up no width to it, and it closes below 760px, where the line over
  the plot has the names and the figures. Two lines that end close together have
  their labels moved apart (`plot.js#spreadLabels`).
- **The line over a plot is its key.** `.reads` names every line of a chart beside
  a `.stroke` of its own colour and dash, with its figure at the point being read,
  so a key under the plot is left only for what is not a line: a break, the year
  still running, the columns a tint marks. A line's colour and dash are set once,
  on its class (`--mark`, `--dash`), for the line, the mark on its newest point,
  the dot on the point being read and the stroke beside its name.
- **A dashed outline or a hollow point is the newest period, drawn before its
  usual source has it**: a quarter carried forward from НСИ's change on
  `/market/`, the year still running on `/how/`. A chart that waited for the
  finished figure would end a quarter or a year behind the news; one drawn like
  the others would pass it off as counted. A line's last stretch is dotted into
  the point (`plot.js#pathParts`), and words under or over the plot name the
  period. The permits' running year is solid as far as it has got, and every
  earlier column is solid for the same months and tinted for the rest.
- **`.ctitle` says what the axis is in, over the plot.** «В евро, за всеки 100 €
  от 2015 г.» in a line of its own: an axis of bare numbers says neither the unit
  nor what is counted. `.side` is the same chart in a desk's 20rem column of
  words, with fewer years marked.

## `src/lib/tokens.css` — palette, type, contrast floor

The palette is defined twice — `:root` for light, `html[data-theme="dark"]` for
dark — and `stores.js` flips `data-theme` on `<html>`. Same token names in both
blocks; nothing outside this file hardcodes a colour.

**The dark block is wrapped in `@media screen`, and that is how paper gets a
light ground with no second copy of the palette.** A dark theme printed is a
full-bleed black rectangle per sheet. Gating the selector leaves `:root`'s light
values in effect for print, so `verify_contrast.mjs` still measures one palette
and a retune cannot drift between two.

**The focus ring is a bare `:focus-visible`, deliberately not a list.** It had
named `button`, `.pill`, `a` and `.chip`, which left every disclosure summary
and every range slider on Chrome's own `1px auto rgb(16, 16, 16)` — a near-black
hairline in _both_ themes, so on the dark ground a keyboard reader had no
visible focus across thirteen disclosures on `/market/` and the whole basket.
A list has to be kept level with the markup and this one was not.
`verify_render_layout.mjs` walks every stop with the real Tab key, on every
kind of page in both themes.

**The ring is the keyboard's alone.** `:focus:not(:focus-visible)` draws none,
which has to be said: the browser's own sheet rings anything in an SVG on plain
`:focus`, so a chart or an област pressed with a finger kept 5px of near-black
round it.

**What can be pressed answers a pointer resting on it.** Every link in a page
draws its line at 2px, which shows whatever colour a component gives the link; a
box, a switch's other half and a head that sorts take `--wash`, an edge or an
underline of their own. None of it changes a size or a weight, so nothing moves,
and it is under `(hover: hover)`, because a finger leaves its hover behind.

**High contrast keeps what a ground says.** In `forced-colors` the browser
paints every ground in the reader's own colour, so a bar, a swatch, a slider's
rail and a mask vanish, and so does the fill on what is current or chosen. Parts
with no words in them keep our colours (`forced-color-adjust: none`), and what a
tint marks is outlined in `Highlight`. A new mark drawn as a `::before` joins the
list in that block of `tokens.css`; an empty `i`, `span` or `div` is in it
already.

**Every ink token must clear WCAG AA (4.5:1) against every surface it is painted
on, in both themes.** `verify_contrast.mjs` parses `tokens.css`, computes the
relative luminance of each `--ink*` / `--muted` / `--real*` / `--erode` against
`--paper`, `--paper-2` and `--surface`, and fails below 4.5. There is no
large-text exemption on purpose: every role checked is small text — source
captions, hints, the wordmark tagline. If a design change needs a lighter muted,
the captions have to get bigger first.

**4.5 is where the suite fails, and it is not where a token should sit.**
`--muted` is the case that shows why: it paints 94 call sites at 11–13px, and
a value ON the floor passes the check while the page still reads thin, because
what a reader receives is the token's ratio minus whatever is composited on top
of it. It is held at 5.47 / 5.72 / 6.15 in the light theme and 6.36 / 5.98 /
5.61 in the dark one, against `--paper` / `--paper-2` / `--surface`.

**`opacity` on text spends that headroom immediately, so it is checked
separately.** Nothing under 0.89 light or 0.83 dark still clears 4.5:1 on
`--paper-2` — the alphas anyone reaches for are all below the floor.
`verify_contrast.mjs` parses `SiteFooter`'s `.support` rule and recomputes the
ratio that rule actually renders at, because the palette cannot see a fade
declared in a component.

**That covers one rule, and the class is wider than one rule.**
`verify_render_contrast.mjs` opens the built page and walks it: for every
element carrying visible text it multiplies the `opacity` of the whole ancestor
chain into the text's alpha, composites each background layer up that chain —
the rgba ones included, since `--rule`, `--track`, `--wash` and the two
`-soft` tokens all let their backdrop through — and asserts 4.5:1, or 3:1 where
the **computed** size is ≥24px or ≥18.66px at weight ≥700. Both themes, both
languages. It is the guard; the `.support` recompute stays because the render
suite skips without a browser and `verify_contrast.mjs` never does.

### A scroll box fades at the edge it hides columns behind

Every `overflow-x: auto` box around a table carries `.scroll`, and so does
`/ceni/`'s menu on a phone. `tokens.css` fades the edge that has
hidden width behind it: the right edge at rest, both in the middle, the left at
the end, and neither where the table fits. It is there
and not in `fig-table.css` because the calculator draws two such boxes and does
not load that sheet.

**A mask, because nothing painted works on this palette.** A shadow or a cover
layer is drawn in the colour of the ground, and these boxes sit on `--paper`, on
`--surface` and over `.mark` rows tinted `--real-soft`. A mask thins whatever is
under it and names no colour.

It is driven by the box's own scroll position through a scroll timeline. A
browser without one (Firefox, Safari before 26) gets the same two lengths from
`scrollCue.js`, an action on every `.scroll` box that sets them from the same
position and does nothing where the timeline exists; without it those readers
got the clipped column and nothing to say so. Two things in the rule are
load-bearing: the `!important` on both animation declarations, which outranks
the reduced-motion reset for a fade that only moves under the reader's own
finger, and `:not(:focus-visible)`, because a mask is clipped to the border box
and the keyboard's ring is drawn outside it, so a masked box has no ring. On
paper the mask comes off, since nothing is past the edge.
`verify_render_market.mjs` §"a table or a menu wider than its box says so"
measures it on every page that has one, with the timeline and without.

### A thumb gets 44px

Every control on every page takes a tap over at least 44×44 CSS px, which is
WCAG 2.5.5, and there are two ways it gets there.

**A control with neighbours keeps its size and grows a hit area.** `.tap` in
`tokens.css` centres a transparent `::after` of 44px on a control drawn smaller:
the «+» that opens a division is 16px because thirteen of them share a column
with thirteen names, and a 44px box there is a different table. The
pseudo-element sits behind the control's own content (`isolation` on the control,
`z-index: -1` on the area), so a checkbox inside a label still receives its own
taps. `.tap-up` grows upward only, for a control with a link directly under it.

**A number box has no arrows.** A browser draws them over the last digit when a
pointer enters, and a step of one is no use on a salary; the arrow keys still
step it.

**A control with nothing beside it grows its box**, under `(pointer: coarse)` so
a desk keeps its density: fields, selects, the two segments, the share buttons,
the remember row. A slider's rail grows the same way with the track left where
it was: the box starts at the foot of the line above and its padding draws the
groove where the 24px box drew it.

A hit area is only as large as the room it has. Where two of them would sit less
than 44px apart the later one answers for part of the earlier, so those rows are
pitched apart under the same media query: the preset chips, the footer's link
rows, the ranked rows, the contents lists at the top of the other pages. Where a
mouse is the pointer and the rows stay close, the basket's one-line rows on a
desk, the area is cut to the row's own pitch instead, and
`verify_render_layout.mjs` §"every control on the calculator answers a click on
its own middle" is what notices one that is not.

**A source link standing alone is a chain link, never an arrow, and it is a
control.** `tokens.css`'s `.src-mark` draws it. An arrow pointing up beside
«−3,2%» says the price rose, and one pointing down after «Транспорт и гориво»
says fuel got cheaper, so an arrow stands only after a link's own words, where
it can point nowhere but out. In a column or beside a name, the column is a
thumb wide and the link a block that wide (`card.css`'s `.vlink`, `tokens.css`'s
`td.lnk`), so its hit area is its column and never spills onto the name.

**A link in words answers over at least 24px**, which is WCAG 2.5.8. Its letters
are 14px tall and most of ours stand alone under a figure, so under a finger
`tokens.css` puts `--over-link` over every link's words: padding on words in a
line moves nothing. A link that is a small box takes it back in its margin, and
two of them on lines under each other are pitched 24px apart or they share taps.

Out of the 44px: a link in words, a mark closing a paragraph included, and a
rail's width, since it is seized along its length. `verify_render_layout.mjs`
§"every control on every page takes a thumb" measures both where a finger lands,
on every route in both languages.

### An answer stays over the keyboard

A phone's keyboard takes two fifths of the window, so on a page that asks for
one number the answer is the next thing under the box, and what fills the box,
qualifies the figure or keeps it on the device comes after that. `typing.js`
brings the box to the top of the window with its name over it, which leaves the
answer in the part that shows. `/`'s pay card is kept whole between the two:
the second salary belongs to the box, and so does the promise, which gives its
place to the switch that keeps the pay once there is one. The tab bar and the row
under the masthead go for as long as a box has the focus, and a finger drawn
over the page anywhere else puts the keyboard away and brings them back.

Where several boxes decide the answer it cannot be over the keyboard with all of
them, so Enter puts the keyboard away and brings the answer. Nothing is pinned
and nothing watches the keyboard: a strip pinned over it covers the box on a
short phone, and the browsers do not agree on when one is up.
`verify_render_layout.mjs` §"a phone's keyboard does not hide the answer" types
into every calculator.

### `--line` rules a page; `--control-line` bounds something you operate

Two tokens because WCAG 1.4.11 asks 3:1 of one of them and nothing of the
other, and one token cannot be both. A field's `--paper-2` fill differs from
the card's `--surface` by 1.08:1, so **the 1px border is the control's entire
visible extent** — at a hairline's ratio the input has no edge at all for a
reader with reduced contrast sensitivity, on a page whose number boxes carry no
placeholder to give them away.

`--control-line` is 3.16 / 3.31 / 3.56 light and 3.81 / 3.58 / 3.36 dark
against `--paper` / `--paper-2` / `--surface`, and it paints the edges of
fields, selects, pills, chips, segmented buttons, the disclosure summaries and
the two buttons under an answer. **Card borders, table rules, the footer
separators, the frame of the picture sent and the mortgage bar's outline stay on
`--line`**: they identify no control and carry no state, and darkening them buys
nothing 1.4.11 asked for while making every ledger hairline heavier.

The second test in `verify_render_contrast.mjs` holds the split — **where a
control draws a border, that border clears 3:1**, measured in the browser
against the fill inside it and the surface behind it. It does not require a
control to have one: `.act` is identified by its text and underline, and
a native checkbox is the user agent's to draw. Sliders are outside both — their
track edge is an inset `box-shadow` on a pseudo-element no `getComputedStyle`
call reaches, and what identifies them is the thumb's `2px solid var(--real)`.

### The type scale

Twelve steps, `--fs-micro` (11px) through `--fs-hero` (40→56px), and **every
`font-size` in the app is one of them** — component styles, inline styles, both
other pages. Three properties of it are load-bearing rather than cosmetic:

- **The steps are `rem`, and `html` carries no `font-size`.** A reader who has
  raised the default size in their browser gets a proportionally bigger page.
  That is the accessibility setting the web actually honours and the first thing
  someone with weak eyesight reaches for; a hand-tuned `px` ladder ignores it
  outright, however carefully its steps are chosen. **A step that tracks the
  viewport keeps a `rem` term inside its `clamp()` for the same reason**, and
  that is where the rule leaks: in `clamp(1.5625rem, 4vw, 2rem)` the middle term
  is pure viewport, so between the two bounds the heading ignores the reader's
  setting exactly as a `px` size would. `--fs-title` is that curve with the
  setting inside it, one token for every page's `h1`.
- **The bottom seven steps and the top four are spaced differently on purpose.**
  11–17px moves in single pixels because what it separates is a caption from a
  label from a hint, distinctions a reader resolves by position and colour; a
  bigger step there just makes the small print big. Above `--fs-lead` the job
  changes — a heading has to outrank its own body copy across a paragraph break,
  and `--fs-h3` at 19px over 16px body was 1.19x, which is a bold sentence rather
  than a section title. The top is geometric at roughly 1.25 a step, `--fs-h2`
  sits half again over body, and the three document pages moved their section
  headings onto it. `--fs-figure` is separate from `--fs-h2` because a stat card's
  number has to outrank the heading of a section carrying twenty of them, so the
  two sizes move in opposite directions the moment either is tuned.
- **The floor is 11px, and 16px is a floor for form controls.** The ledger look
  puts a caption under every figure and should, but the floor is what decides
  whether source lines, unit suffixes and the "≈ €128" column stay inside what
  ordinary middle-aged eyesight reads comfortably — on a page whose whole
  subject is what a person's groceries cost. A floor below 11px puts them
  outside it. The scale is compressed rather than uniformly enlarged, so the
  hierarchy survives while nothing is tiny. Separately, every `<input>` sits at `--fs-lead` (16px) because iOS
  Safari zooms the viewport when a focused field is smaller, which throws the
  layout sideways mid-typing. The measurement-window `<select>` in the results
  card's heading row is the one control set below it, and a `<select>` is what
  the zoom rule does not touch.

- **A heading and a big figure stop at a share of the window.** At 200% text on
  a 320px phone the longest word of a title is wider than the page, so from
  `--fs-h3` up each step is held under a `vw` cap. Only raised text meets it.

A new size is a new token or an existing one — never a fresh `px` value.

### Which face a figure takes

A figure a reader is meant to read is in the sans face with tabular numerals:
the answer, a tile, a field, a table's column, the value on a bar, a switch.
Tabular digits line up down a column as well as mono's do, and in mono a space is
a whole digit wide, so «175 350 €» reads as two numbers. Mono is left for the
scale round a picture, an axis tick or a map's label, and for the addresses paper
prints: what is read for its place and not for its amount.

An answer is `--fs-hero` on every page and a tile's figure is `--fs-figure`.

### Only one of the two families declares a `unicode-range`

IBM's files are its own **split** builds, so each weight is declared twice — its
Cyrillic file and its Latin1 file, 16–22 kB each, over IBM's own range for that
split copied out of `css/ibm-plex-*-all.css`. Adobe ships Source Serif 4 as one
face per weight covering Latin, Greek and Cyrillic together, which is why those
files are 60–82 kB. A Cyrillic range over them threw away glyphs that were
already in the file: **every heading in the `/en/` tree rendered in Georgia while
its Bulgarian counterpart rendered in Source Serif** — two designs of one page,
at the size a reader notices first. The range is gone from the serif faces and
the font's own cmap decides, which is what a font that was never subsetted is
entitled to.

**A digit is Latin, so Latin1 is not an English-only concern.** Without those
faces `0-9`, `€`, `%` and every ASCII fragment fall to the system stack in
both languages, which put the ledger's own numerals in Consolas, Menlo or DejaVu
depending on the reader's operating system — three designs of the headline
figure, none of them chosen, beside Cyrillic set in Plex. Every weight is
declared in both, because «≈ €46 повече» is one line with both scripts in it and a
weight present on one side only renders that line in two fonts.

**Sans has three weights, 400, 600 and 700, and Mono two, 400 and 600.** Each is
two files a reader waits for, so a fourth has to say what the three cannot: a rule
asking for 500 draws 400. `✓`, `≈` and `№` live in IBM's `Pi` split and stay on
the system stack, a file a weight for three glyphs, where `⚠` is in no Plex build
at all. A symbol drawn by the
system is still that symbol; a letterform drawn by the system is a different
typeface.

**The serif's Bold is the one face every entry preloads, and it is
`font-display: optional`.** It draws every page's title at first paint, and a
swap after paint re-wraps a balanced title and moves the page under it. The
cost of `optional` is that a cold, slow first view keeps the fallback for that
one view; the file is cached for the next. Every other face stays `swap`.
The preload is `fetchpriority="low"`: ahead of the scripts, its 82 kB kept a
slow phone about half a second longer from a page that answers.
It is also the one weight the serif is set in: another for one sentence is a
file as large as a page's own code.

**This is not a licence question and must not become one**: every file is
byte-for-byte its publisher's, and writing a `unicode-range` modifies a
stylesheet rather than a font. Re-subsetting is still the thing that would
breach OFL condition 3 (`tokens.css` header).

### A wide screen puts the words beside the figure

`--maxw` (77rem) is one frame for the masthead, every page and the footer, so
the logo, the headline and the figures share a left edge and nothing shifts
between two pages. `--measure` (38rem) caps every `p` inside it at 66–70
Cyrillic characters to the line, because a chart wants width and a line of prose
does not. Both are `rem`: in `px` a reader who raised their font size gets a
longer line rather than the same one bigger.

A single column inside that frame leaves half a desk empty and puts a chart a
screen below the sentence it proves. So a section carries `.desk`
(`src/lib/desk.css`) and three parts, written in the order a phone reads them:

- **`.say`**: the heading, and the answer where a table and not a chart shows it;
- **`.show`**: the table or the chart, with its source line;
- **`.more`**: how it is worked out and what it leaves out.

From `64em` the words take a 20rem column on the left and the figure the rest,
with `.more` directly under `.say`. `.pair` sets two figures of one weight side
by side. The query is `screen`, so paper keeps the phone's order.

**A section's figure is under its heading, whatever it opens on.** `Plot.svelte`
writes the figure over its plot, which is where a phone wants it, so in a section
that opens on a chart `desk.css` lifts it into the words' column and starts the
plot level with the heading. It is one rule on the markup every such section
shares; a chart in a `.pair` or under a row of tiles keeps its figure over it.

**A fold that holds a table goes under both columns.** The words' 20rem cuts a
table of cities with an empty page beside it. Its button stays at the left edge,
the table opens to `--col`, and since the row it is in is the section's last,
nothing over it moves. A `.more` with a chart in it stays beside the figure: a
chart fills whatever width it is given. Where the words and that chart run on
past the figure, as beside `/market/`'s ranking of the EU, `.across` sends it
under both, or the wider half of the row stands empty.

A list worth its height on a desk and not on a phone is a `<details>` the phone
folds and the desk forces open through `::details-content`, `/evropa/`'s six
rankings being the case, and so is a folded section that is half of a `.pair`:
its heading is written again as `h2.spread`, for the desk alone. The rules sit
inside `@supports`, so a browser without the pseudo-element keeps the summary
rather than a heading over nothing.

The calculator is the one page that is not sections of `.desk`: it is boxes on
the left and their answer on the right (`card.css`'s `.m-grid`), with the answer
stuck under the masthead, and under both the question cards in two stacks. The
basket is taller than a window: on its last rows the answer may have gone, and
the basket's own strip prints it (`BasketReadout.svelte`).

`--col` (48rem) holds a list of names and values with nothing beside it, `/legal/`'s
identity rows being the case. The page itself keeps the frame, so its title
stands where every other page's does.

**A source caption is not prose and is exempt** (`.src`): holding it to the
reading measure wraps a reference period away from the publisher it belongs to.
It takes the width of the figure it dates.

### What is chosen is pale green, and black is where the reader is

A page asks for a choice in two shapes, both in `pick.css`: `.seg` for two or
three answers to one question, joined, and `.chip` for one of several ready
values. The chosen one is a green tint, a heavier word and an edge at 3:1, in
every page and in both. A pale fill is never the only sign, and a filled black
one is never on a control: black is the current page in the menu, and on a switch
it was the darkest thing on the screen, over the answer it was there to refine.
`/ceni/`'s list of groups and `/naem-ili-pokupka/`'s four prices take the same
state on their own boxes.

The rules are in a file of their own because a scoped copy reaches one
component. `PayField` wrote `BasketEditor`'s class names and rendered the browser
default, two outset Arial boxes alike whichever was pressed, on the switch that
says whether a pay is net or gross.
`every_segmented_control_on_the_calculator_shows_which_half_is_pressed` in
`verify_render_layout.mjs` holds the state and the typeface over all of them.

`.seg.side` is a card-wide pair (`/sdelka/`, `/credit/`). Its labels are single
words that cannot break, so it stacks once the two no longer fit side by side;
the 200% text case in `verify_render_nav.mjs` walks every page at 320px for it.

### One number over one picture

A section answers its heading with a figure at `--fs-figure` and not with a
sentence that has one in it (`Reading.svelte`): the number, what it is, the
period in bold, at most one more line. Over a chart that figure is the chart's
newest point, so it is printed once. The line under the picture credits its
publishers and drops the periods the figure and the hollow mark have said; a
tile and a table keep them. A comparison is a sentence after the picture, and
only where the picture cannot show it.

### One box asks and one figure answers

Every calculator opens on the same box (`.first` in `card.css`) and answers at
`--fs-hero`, the title stands at one height over them and the menu in one place,
so what a reader learned on the first page holds on the next. `tokens.css`
carries the title and the sentence under it; a page sets its own only where it
opens with something else. `/naem-ili-pokupka/` asks three figures of one weight
and has no such box. `verify_render_layout.mjs` and `verify_render_nav.mjs` hold
both.

**On a desk the title is at one distance from the top of the window**, whether
or not the page has a row of its group over it: a page without the row leaves
its height empty, or the title jumps between two pages a reader goes back and
forth on. A phone has no height to leave, so there it follows what is over it,
12px under: with a browser's bars showing, the answer starts where the window
ends.

**The box, the answer and the rest are `.ask-grid`** (`card.css`), three
children in the order a phone reads them: `.ask`, `.answer`, `.more`. From
`64em` the box takes the 20rem that `.desk` gives a section's words, so the box
and the sections under it share an edge, with `.more` under it and the answer
beside both, stuck under the masthead while they last. `/` is the exception, since its basket is wider than its answer.

**An answer worked from a figure nobody typed says so first**, in `.eg` over the
figure: the word «Пример», what it is an example of, and the way to the box. It
is one line in one place because it is the difference between our number and
theirs. On paper the way to the box goes.

### Two headings in a card

A card's own name is in the serif at `--fs-h3`, and the name of a part inside it
is a step down in the sans. Neither is in capitals and neither is letter-spaced:
a sentence in capitals loses the shapes of its words, which is what a reader
scanning a page goes by, and Bulgarian ones run long.

### Red costs, green is yours

`--erode` is what a reader pays or loses and `--real` is what they keep, gain or
save. That holds for their own money, in a bar and in a word. `--real` is also
the colour of what can be pressed; a figure is never in it for emphasis, which is
what weight is for.

### One subject, one colour

A chart of the country is coloured by what it is of, the same on every page:

| Subject                                                        | Colour      | How                     |
| -------------------------------------------------------------- | ----------- | ----------------------- |
| Consumer prices going up: inflation, a good, a group of them   | red         | `.of-prices` round it   |
| Pay, the average one and the minimum                           | green       | `.of-pay` round it      |
| Homes: their price, how many were sold, how many are permitted | blue        | `--tone`, with no class |
| Loans and deposits, and the rates on them                      | blue        | the same                |
| Unemployment, GDP, how dear a country is, people, visits       | blue        | the same                |
| Rent beside the price of a home                                | ink, dashed | `.second`               |

A dearer home is good news for whoever has one and bad for whoever wants one, and
so with a rate, a permit and a job. Drawn green or red, each would be this site's
opinion of it, and it has none. Prices in shops go up for everybody and pay is
everybody's own, so those two keep the colours above; a year in which prices fell
is green on `/how/` and `/ceni/`.

A mark is painted in `--tone`, or in the `--mark` that takes it, and never in
`--real` or `--erode` by name. `verify_contrast.mjs` reads every stylesheet for
one that is, with the two exceptions and their reasons beside it: `/how/`'s years
of prices, and the part of a payment on `/credit/` that pays the debt off.

**Where a pay goes is four parts with one paint each**: `.pay-net`, `.pay-ins`,
`.pay-tax` and `.pay-boss` in `tokens.css`, on a `.pay-bar` and on the squares
of its `.pay-key`. Three of them are red because three of them do not reach the
reader, so what tells those apart is a pale fill, a full one and a hatch, which
is also what survives a grey printer and a reader who does not see red. Each has
an edge or a fill at 3:1 on its card; `verify_contrast.mjs` holds that.

### Three links

Each has one look, so what a link does is known before it is read:

| Class       | What it does                                | Look                                           |
| ----------- | ------------------------------------------- | ---------------------------------------------- |
| `.onward a` | goes to another of our pages, ends in « →»  | body size, green, a solid line under it        |
| `.src a`    | shows where the figure over it comes from   | caption size, grey, a dotted line              |
| `.act`      | does something here: a file, a copy, a jump | small, green, a solid line; a link or a button |

A source line is one line: «Източник:», the publisher and the period as the
link's own words, parts joined by « · », and «наша сметка» where the figure is
worked out here.

### What opens

Three shapes in `disclosure.css`, by what is inside, and `tokens.css` brings the
sheet so no page has to:

- **`summary.disclose`**, a pill with a caret, for anything that opens inside a
  section: how a chart is read, every year in a table. What it opens onto is
  `.opened`.
- **`details.how`**, a dashed box with a «+», for how the page's figures are
  worked out. One a page, at its foot, so a reader who looked for it once knows
  where it is.
- **`details.fold`**, a caret before a heading, where the whole section is what
  folds.

The sign stands before the words in all three, since after them it lands at a
different place on every line.

### A figure is hung from a rule, not drawn in a box

The `.stat` tile (`tokens.css`) is what `/market/`, `/credit/`, `/how/` and the
calculator's «Страната накратко» strip are built from: a 2px `--ink` rule across
the top, the figure in `.sv` hung under it, its label in `.sl`, and its `.src`
last. A calculator's answer is hung the same way, `.figure` inside `.answer`.

A box round each would do no work. `--line` against `--paper` is 1.40:1 and
`--surface` against `--paper` is 1.08:1, so six tiles in a row are six
rectangles a reader can only just find. The rules across a row read as one
broken line, which is what a table of figures looks like in print, and the
tile's own extent is given by the rule plus the gap. The row gap is 22px: with
no box, it is the only thing keeping two tiles' labels from reading as one
paragraph.

**On a phone `/credit/` lays the tile on its side**: what it is on the left, how
much on the right, a hairline between rows. Hung, five rates are five screens of
one number each; laid down they are a list a reader compares by eye. The full
size and the rule come back from `48em`.

**What this may not cost.** The figure, its label and its source line stay in
that order, the caption keeps its rule and stays the last element, and nothing
moves behind an interaction — `verify_render_strip.mjs` holds the caption to
within 16px of the content it dates and holds each row flush to the widest, and
both still pass because neither is a claim about the border.

### Two corners

`--radius` (3px) is the corner of everything that holds a figure or takes one:
a field, a card, a picker, a table's box. **The way between pages is round, and
nothing else is**, so a reader sorts "go there" from "read this" by shape before
reading a word:

| Token           | Where                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `--radius-pill` | the bar's words, the tab bar's current mark, the row of answers, the two switches, city chips, `/ceni/`'s menu below a desk |
| `--radius-tile` | an icon's badge, `/ceni/`'s menu on a desk, a column                                                                        |
| `--radius-card` | a tab's sheet on `/vsichko/`, an open masthead menu                                                                         |

**The current page is a filled shape and hover is a tint** (`--wash`), so a
pointer resting on a link never looks like the page a reader is on. On the tab
bar the fill is `--real-soft` behind the icon, with the word in `--real-ink` and
heavier: three marks, because the tab bar is the one place the current state is
read at arm's length. Its words get as much air beside each as beside every
other, rather than five equal cells: «Болнични и деца» is three words among single
ones, and in a cell of its own width it touches its neighbours while «Цени»
floats. `--lift` is the site's one shadow, under the masthead's menus.
`--wash` and `--lift` paint no text, so `verify_contrast.mjs` does not read them
and `verify_render_contrast.mjs` measures the text drawn over them.

**One set of icons, drawn by hand in `Icon.svelte`**: a 24 grid, a 1.75 stroke
in `currentColor`, round caps and joins, no fill. One module so every glyph has
the same weight, and an icon from a second set beside them is the inconsistency
a reader sees first. `/ceni/`'s menu is drawn to the same rules
in `Prices.svelte`, the one page that shows them, and each is an address
(`?g=cp07`), which is why its menu is round. An icon is never a control's only
name: every one sits beside its word, or inside a control named in words.

**From `64em` the footer is seven columns**, the menu's five groups, the
documents and the project, each with its entries under its name in the menu's
order. Under that a group is a row of words. The current entry is
`nav.js#currentness`'s, the menu's own rule, so the two mark one answer on a page
that holds several.

**The row under the masthead is one line on a phone**, since a second is a line
less of the answer. It holds five words at 14, 13 or 12px, whichever keeps 10px
between them, and where the text is raised or the phone is under 357px it is two
lines of two or three. The steps are container queries in `rem`: a media query
does not see raised text. A label too long for it has a `short` in `nav.js`, the
same words on two lines before a shorter one: «Разходи» for «Моите разходи» sent
readers to «Преди и сега».

## `src/lib/print.css` — the format P9 already anticipated

A page of sourced official statistics is what somebody prints or saves to PDF
for a meeting, and **the links are the product**: on paper every verify link was
underlined text with its address gone, so the printed sheet carried no way to
check a single figure. P9 says verifiability scales down and never away, and its
fallback — the source name, the date and the domain — is written for a format
that _physically cannot_ carry a link. Paper can. So every external address
prints in full, in mono at the caption size, on its own line under the first
link to it; `break-all`, because a 104-character Eurostat dissemination query
has no break opportunity in it and one that leaves the page box loses the end a
reader has to type. A later link to the same address keeps its words and drops
the address, the way a citation is given once: the calculator links each
division's query from its basket row, its ranked row and the method table.
Which link is first is read off the print layout, so `print.js` marks the
repeats as the page turns to print; without it every copy prints.

Loaded last by every entry, through `print.js`, after `tokens.css` and any
shared sheet, so its `@media print` block wins on cascade order rather than on
selector weight.

| On paper                                                         | Why                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The dark theme comes out light                                   | Gated in `tokens.css` with `@media screen`; the three grounds go white here, because browsers drop backgrounds by default and half of readers would otherwise get a green-grey wash and half would not                                                                                         |
| «Отпечатай» prints one result on one sheet and nothing else      | `Keep.svelte` puts a copy of its sheet at the end of the document for as long as the print takes, and the rest of the page is off the paper while it is there. The page printed from the browser's own menu is the whole page                                                                   |
| The masthead keeps its wordmark, loses its nav and switches      | Sticky prints over the first page break; links that do nothing are the top of the sheet a reader looks at most, and the tab bar and the row under it go with them                                                                                                                              |
| The row of cities and sections under the masthead goes           | Its lists print open like any disclosure, and twenty-seven links are a first sheet with no figure on it                                                                                                                                                                                        |
| The footer keeps its credit, loses its lists of pages            | Thirty names of other pages answer nothing on paper. «Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg» is a licence condition of the figures above it, whatever carries them                                                                                                                     |
| Buttons go, and a choice nobody made goes with its label         | Nothing acts on paper, and «избери дейност» printed under «Твоят сектор» reads as the answer. A button whose words are content carries `data-prints`: the ranked list's group names. The pressed half of a switch prints as its words, on every page: it is the answer to the question over it |
| Disclosures print open, except `.numbers`                        | The `.method` ones hold the derivations, which is the method this project publishes. A `.numbers` one holds the upstream's own series — hundreds of rows on `/market/` — which the printed URL beside it fetches                                                                               |
| `white-space`, `overflow` and `max-height` are released together | An element past the page box is LOST, not scrolled. Releasing the overflow of a scroll box without its height prints its rows **on top of** the prose under it                                                                                                                                 |
| `break-inside: avoid` only on things that fit a sheet            | On a block taller than the page box the browser cannot satisfy it: it ejects the block, overflows it anyway, and leaves the previous sheet blank. The calculator's cards run to three sheets each                                                                                              |

`verify_render_print.mjs` drives all of it under
`emulateMedia({media: "print"})`, which measures what a printer receives rather
than what the stylesheet declares. It is not a second design and must not become
one: no running heads, no rearranged layout, nothing that needs maintaining
against a medium nobody looks at.

**`/sdelka/` is the one page with print rules of its own, in `Deal.svelte`.**
Its receipt is what a reader takes to a notary or a bank, so the first sheet is
the answer, each line with its citation beside it and every cited text with an
address a person can type, and the method starts on the second sheet, still
printed. `verify_render_deal.mjs` prints the longest receipt the page draws and
fails if it needs a second A4 sheet or if the method is missing.
