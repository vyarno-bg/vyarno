/* The reader's dark or light, before the first paint. The page is served light
   and its script is a module, which runs after that paint: a reader in the dark
   got a white flash on every page. The rule is `stores.js#initialTheme`'s.
   The bar a phone draws over the page is the page's own colour too: a browser
   takes the first tag that names one, and this is ahead of the light one. */
(function () {
  let theme;
  try {
    theme = localStorage.getItem("vyarno_theme");
  } catch {
    /* private mode */
  }
  if (theme !== "dark" && theme !== "light") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-theme", theme);
  if (theme === "light") return;
  const bar = document.createElement("meta");
  bar.name = "theme-color";
  bar.content = "#10140f";
  document.head.append(bar);
})();

/* Whether the reader has put a hand on the page before its script is here. An
   address with a fragment lands them on it once the live page is in, unless the
   place they are at is one they went to themselves (`lib/fragment.js`). */
["wheel", "touchmove", "keydown"].forEach(function (hand) {
  const touched = () => (document.documentElement.dataset.hands = "");
  addEventListener(hand, touched, { capture: true, passive: true, once: true });
});

/* Around a release a page can be of one build and its files of another, and the
   one missing is the calculator or its style. The page is asked for again, once,
   where the host said a file is not there: with the line down, the page already
   here beats the browser's error. Some browsers do not tell the two apart. */
addEventListener(
  "error",
  function lost({ target }) {
    const file = target.src || target.href;
    if (document.readyState === "complete" || !/\/assets\/[^/]+\.(js|css)$/.test(file)) return;
    removeEventListener("error", lost, true);
    if (performance.getEntriesByType("navigation")[0].type === "reload") return;
    setTimeout(() => {
      const works = document.querySelector("#app[data-live]");
      const busy = document.activeElement !== document.body;
      if (works && (busy || target.localName === "script")) return;
      const files = performance.getEntriesByType("resource");
      const told = files.some((f) => f.responseStatus !== undefined);
      const gone = files.some((f) => f.responseStatus >= 400);
      if (navigator.onLine && (gone || !told)) location.reload();
    }, 2000);
  },
  true
);
