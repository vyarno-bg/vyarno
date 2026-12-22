/* The reader's dark or light, before the first paint. The page is served light
   and its script is a module, which runs after that paint: a reader in the dark
   got a white flash on every page. The rule is `stores.js#initialTheme`'s. */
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
})();

/* Around a release a page can be of one build and its files of another, and the
   one missing is the calculator or its style. The page is asked for again, unless
   it stopped coming too or already works for somebody typing in it. Once only,
   since a file held back by a blocker is missing the next time as well. */
addEventListener(
  "error",
  function lost({ target }) {
    const file = target.src || target.href;
    if (document.readyState === "complete" || !/\/assets\/[^/]+\.(js|css)$/.test(file)) return;
    removeEventListener("error", lost, true);
    if (performance.getEntriesByType("navigation")[0].type === "reload") return;
    setTimeout(async () => {
      const works = document.querySelector("#app[data-live]");
      const busy = document.activeElement !== document.body;
      if (works && (busy || target.localName === "script")) return;
      const page = await fetch(location.href, { cache: "no-store" }).catch(() => null);
      if (page && page.ok) location.reload();
    }, 2000);
  },
  true
);
