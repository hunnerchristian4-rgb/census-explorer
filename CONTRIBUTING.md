# Contributing to census-explorer

Thanks for your interest! This is a small, zero-dependency ACS tools
library + MCP server; the bar for contributing is intentionally low.

## Ground rules

- **Zero runtime dependencies.** The server implements the MCP stdio
  transport directly and uses Node's built-in `fetch`. Please keep it that
  way — it makes the package trivial to audit and install.
- **Read-only.** Every tool wraps the public, read-only Census API. No
  scraping, no logins.
- **Keys from the environment only.** `CENSUS_API_KEY` is optional; never
  commit a key, and keep credentials redacted from error messages (see
  `redactUrl` in `src/tools.js`).
- **Honest numbers.** Estimates ship with margins of error, derived values
  say how they were computed, and ambiguous geography names error instead
  of guessing. Keep it that way.
- **Graceful failures.** Bad arguments and upstream errors should produce
  a clear, actionable `ToolError`, never a crash or stack trace.

## Development setup

Requires Node.js 18+.

```bash
git clone <this-repo-url>
cd census-explorer
npm test
```

There is no install or build step. Tests mock `fetch`, so they run fully
offline and need no API key.

## Easy ways to contribute

1. **Extend the bundled geography tables** (`src/geography.js`): more
   counties and places mean more name lookups resolve offline without an
   API round-trip. Double-check FIPS codes against the Census gazetteer —
   a wrong code is worse than a missing one, because the API fallback
   would have found the right answer.
2. **Grow the bundled variable catalog** (`EXTRA_CATALOG` in
   `src/variables.js`): common ACS variables with accurate labels and
   concepts, so offline `acs_variables_search` finds more.
3. **Add a preset category** (e.g. education, employment, commuting):
   add it to `PRESET_VARIABLES` + `CATEGORIES`, add derived metrics in
   `derivedMetrics` if the category implies rates/shares, update the
   README table, and add mocked tests. Mind the request chunking — it is
   automatic, but every metric doubles with its margin of error.
4. **New geography types** (block groups, congressional districts, school
   districts): extend `resolveGeography` and the Census `for`/`in`
   clauses, with tests for both string and object input forms.

## Adding or changing a tool

1. Add the tool's name, description, and JSON Schema to `TOOL_DEFINITIONS`
   in `src/tools.js`. Descriptions matter: they are what the model reads
   when deciding whether to call the tool.
2. Write a handler that validates arguments (see the `requireString` /
   `optionalInt` / `optionalEnum` helpers), builds Census URLs with
   `URLSearchParams`, fetches via `fetchJson`/`fetchAcsRecords`, and
   returns normalized JSON.
3. Register the handler in the `HANDLERS` map and expose a camelCase
   method on `createClient`.
4. Add mocked tests in `test/tools.test.js` covering the success path, the
   request shape (URL, geography clauses), and validation errors.
5. Update the tool table and examples in `README.md`.

## Pull requests

- Keep changes focused; one feature or fix per PR.
- `npm test` must pass.
- Match the existing code style (ES modules, two-space indent, semicolons).
- Describe what you changed and why, and link the relevant Census API or
  ACS documentation. If you add FIPS codes or variable codes, cite the
  source you verified them against.

## Reporting bugs

Open an issue with the tool name, the arguments you passed (with keys
removed), what you expected, and what came back. If the Census API changed
its response shape, a trimmed sample of the new payload is extremely helpful.
