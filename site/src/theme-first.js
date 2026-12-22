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
