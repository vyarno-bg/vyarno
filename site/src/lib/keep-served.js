/**
 * The served page comes back if ours cannot be drawn over it.
 *
 * Every entry empties `#app` before it mounts, because `mount()` appends. A
 * browser that lacks one method the page calls then shows nothing at all, in
 * place of a page that was already there, whole and dated. Both events, since
 * an entry that waits for its payloads mounts inside a promise.
 */
const app = document.getElementById("app");
const served = [...app.childNodes];

const back = () => {
  if (!app.textContent.trim()) app.replaceChildren(...served);
};
addEventListener("error", back);
addEventListener("unhandledrejection", back);
