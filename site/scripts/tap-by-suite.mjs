/**
 * node:test's TAP report, with one comment per suite file under it.
 *
 * The built-in report is one flat list of tests with no file beside any of
 * them, so a suite emptied of its tests leaves no trace: the total drops by a
 * handful and the floor's slack absorbs it. `check-test-floors.mjs` reads the
 * `# file` lines this adds and fails a file that passed nothing. The TAP above
 * them is the built-in reporter's own, untouched.
 */
import { tap } from "node:test/reporters";
import { relative, resolve } from "node:path";

export default async function* tapBySuite(source) {
  const passed = new Map();
  async function* counted() {
    for await (const event of source) {
      const { type, data } = event;
      // A skip, a todo and an empty `describe` all arrive as a pass, and so
      // does a file holding no test at all, as one test named after the file.
      // None of them asserted anything.
      const asserted =
        type === "test:pass" &&
        data.file &&
        data.skip === undefined &&
        data.todo === undefined &&
        data.details?.type !== "suite" &&
        resolve(data.name) !== data.file;
      if (asserted) passed.set(data.file, (passed.get(data.file) ?? 0) + 1);
      yield event;
    }
  }
  yield* tap(counted());
  for (const [file, n] of [...passed].sort()) {
    yield `# file ${relative(process.cwd(), file).replaceAll("\\", "/")} pass ${n}\n`;
  }
}
