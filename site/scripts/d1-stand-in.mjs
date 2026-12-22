/**
 * D1 for a test: the calls the counter makes, over SQLite in memory.
 *
 * D1 is SQLite behind an asynchronous wrapper, so the SQL a test runs here is
 * the SQL that runs there. `node:sqlite` ships with the pinned Node, which is
 * why this is not a dependency.
 */
import { DatabaseSync } from "node:sqlite";

/**
 * @returns {{prepare: Function, batch: Function, rows: (sql: string) => object[],
 *            written: number, down: boolean}}
 *   `rows` reads past the wrapper, `written` is the rows the free plan would
 *   charge for, and `down = true` makes every call fail.
 */
export function d1() {
  const sqlite = new DatabaseSync(":memory:");
  const run = (sql, params) => {
    if (stand.down) throw new Error("D1_ERROR: stand-in told to be down");
    if (params.includes(undefined)) throw new Error("D1_TYPE_ERROR: undefined is not a value");
    const statement = sqlite.prepare(sql);
    if (/^\s*(SELECT|WITH)/i.test(sql)) return { results: statement.all(...params), meta: {} };
    const changes = Number(statement.run(...params).changes);
    stand.written += changes;
    return { results: [], meta: { changes, rows_written: changes } };
  };
  const prepared = (sql, params = []) => ({
    sql,
    params,
    bind: (...bound) => prepared(sql, bound),
    all: async () => run(sql, params),
    run: async () => run(sql, params),
    first: async () => run(sql, params).results[0] ?? null,
  });
  const stand = {
    written: 0,
    down: false,
    prepare: (sql) => prepared(sql),
    // All of it or none of it, as D1 promises.
    batch: async (statements) => {
      sqlite.exec("BEGIN");
      try {
        const done = statements.map(({ sql, params }) => run(sql, params));
        sqlite.exec("COMMIT");
        return done;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    rows: (sql) => sqlite.prepare(sql).all(),
  };
  return stand;
}
