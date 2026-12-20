/**
 * The order a table's rows are shown in, under a column-head button.
 *
 * Pure, so the order a reader gets is testable without a browser, and the
 * same for every sortable table: the cross-city table on `/market/#m2` and
 * whichever comes after it.
 */

/**
 * A table's rows in the order a column-head button asks for.
 *
 * A row with no figure in the column goes last in either direction: a city НСИ
 * do not publish is not the cheapest one, and sorted ascending it would lead
 * the table. Ties keep the order the rows arrived in, so the table does not
 * reshuffle under a reader who sorts the same column twice.
 *
 * @template T
 * @param {T[]} rows
 * @param {(row: T) => number|string|null|undefined} value
 * @param {"asc"|"desc"} dir
 * @param {string} [locale]  the language the names in a text column are compared in
 * @returns {T[]}
 */
export function sortedBy(rows, value, dir = "desc", locale = "bg") {
  const sign = dir === "asc" ? 1 : -1;
  const key = (row) => {
    const v = value(row);
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    return typeof v === "string" && v ? v : null;
  };
  return (rows ?? [])
    .map((row, i) => ({ row, i, v: key(row) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) {
        if (a.v === b.v) return a.i - b.i;
        return a.v === null ? 1 : -1;
      }
      const d =
        typeof a.v === "string" ? a.v.localeCompare(String(b.v), locale) : a.v - Number(b.v);
      return d === 0 ? a.i - b.i : sign * d;
    })
    .map(({ row }) => row);
}

/**
 * What a press on a column head does to the sort.
 *
 * The same column again turns it round; another column starts in that
 * column's own first direction, which is A to Я for a name and the largest
 * figure first for a number, because the largest is what a reader sorting by
 * it came to find.
 *
 * @param {{key: string, dir: "asc"|"desc"}} now
 * @param {string} key
 * @param {"asc"|"desc"} first
 * @returns {{key: string, dir: "asc"|"desc"}}
 */
export function nextSort(now, key, first = "desc") {
  if (now?.key === key) return { key, dir: now.dir === "asc" ? "desc" : "asc" };
  return { key, dir: first };
}
