/**
 * Hand a file made in this tab to the browser to save.
 *
 * The browser reads it after the press returns, and on a busy machine an
 * address taken back on the next tick is gone before it is read: no file
 * arrives. So it stands for a minute.
 *
 * @param {Blob} blob
 * @param {string} name  with its extension
 */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
