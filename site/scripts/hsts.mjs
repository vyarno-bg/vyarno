/**
 * What the live `Strict-Transport-Security` header has to say.
 *
 * The edge sends it and `_headers` deliberately does not (that file says why),
 * so a live request is the only place it can be checked, and the rule lives
 * here as a pure function that `check-live-headers.mjs` runs and
 * `verify_static_assets.mjs` can hold without a network.
 *
 * **A year, and nothing that reaches past this host.** A month is renewed only
 * by a visit within the month, so a reader who comes back after six weeks
 * makes their first request over plain HTTP again. `includeSubDomains` would
 * bind hosts this repository does not describe, and `preload` is a request to
 * browser vendors that takes months to withdraw; both are the owner's decision.
 */
export const HSTS_MIN_AGE = 31_536_000;

/**
 * @param {string|null} value  the header as `fetch` returns it; two headers
 *                             arrive joined by a comma
 * @returns {string[]}         one line per problem, empty when it is right
 */
export function hstsProblems(value) {
  if (!value) return ["no Strict-Transport-Security header at all"];
  const problems = [];
  const ages = [...value.matchAll(/max-age\s*=\s*"?(\d+)/gi)].map((m) => Number(m[1]));
  if (ages.length !== 1) {
    problems.push(`${ages.length} max-age directives, so two answers to one question: ${value}`);
  }
  if (ages.length && Math.min(...ages) < HSTS_MIN_AGE) {
    problems.push(`max-age=${Math.min(...ages)} is under a year (${HSTS_MIN_AGE})`);
  }
  if (/\bincludesubdomains\b/i.test(value)) problems.push("includeSubDomains is set");
  if (/\bpreload\b/i.test(value)) problems.push("preload is set");
  return problems;
}
