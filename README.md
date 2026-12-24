# census-explorer

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org)
[![Tools: 4](https://img.shields.io/badge/tools-4-blue.svg)](#tools)
[![Dependencies: none](https://img.shields.io/badge/dependencies-none-success.svg)](package.json)
[![API key: not required](https://img.shields.io/badge/API%20key-not%20required-success.svg)](#api-key-optional)
[![MCP](https://img.shields.io/badge/Model%20Context%20Protocol-compatible-blue.svg)](https://modelcontextprotocol.io)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**Ask Claude "compare Pittsburgh and Philadelphia" and get a real American
Community Survey answer — population, income, poverty, age, race, housing,
with margins of error — in one tool call. Zero dependencies, no API key.**

The Census API is powerful and miserable: you need FIPS codes, variable
codes like `B19013_001E`, a 50-variable-per-request limit, and you have to
compute every rate yourself. census-explorer wraps all of that into four
tools an LLM (or your Node code) can actually use:

```text
You:    "How do Pittsburgh and Philadelphia compare on income, poverty, and rent?"
Claude: → acs_compare { "geography_a": "Pittsburgh, PA",
                        "geography_b": "Philadelphia, PA" }
        → side-by-side rows per metric: a · b · difference · % difference
          (median household income, poverty rate, median rent, home value, …)
```

## Zero-config quick start

**No API key, no signup, no `npm install`.** The Census API works keyless,
and this package has zero dependencies — Node.js 18+ is the only requirement.

```sh
npx -y github:hunnerchristian4-rgb/census-explorer
```

That runs the stdio MCP server straight from GitHub — nothing to clone.
(Once the package is published to npm, the shorter `npx -y census-explorer`
will work too; it is not on the registry yet, so use the `github:` form today.)

Prefer a clone? `git clone https://github.com/hunnerchristian4-rgb/census-explorer && cd census-explorer && npm test` — tests mock the Census API, so they run fully offline.

### Claude Desktop (zero-config)

Add this to `claude_desktop_config.json` and restart Claude Desktop —
no `env` block, no keys:

```json
{
  "mcpServers": {
    "census-explorer": {
      "command": "npx",
      "args": ["-y", "github:hunnerchristian4-rgb/census-explorer"]
    }
  }
}
```

Claude Code equivalent:

```sh
claude mcp add census-explorer -- npx -y github:hunnerchristian4-rgb/census-explorer
```

Then just ask:

- “Profile Allegheny County, PA — population, income, poverty, housing.”
- “Compare ZIP 15213 with Pittsburgh as a whole. Where does the neighborhood differ most?”
- “What's the FIPS code for Chester County, South Carolina?”
- “Find me the ACS variable for median gross rent.”

Sample prompts: [`examples/prompts.md`](examples/prompts.md) ·
programmatic MCP client: [`examples/node-client.mjs`](examples/node-client.mjs) ·
library usage: [`examples/library.mjs`](examples/library.mjs) ·
Claude Desktop config: [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json)

> **Companion server:** [public-records-mcp](https://github.com/hunnerchristian4-rgb/public-records-mcp)
> adds 18 more public-records tools (Library of Congress, NARA, CourtListener,
> FRED, SEC EDGAR, …) in the same zero-dependency style.

## Tools

| Tool | What it does | Key? |
| --- | --- | --- |
| `acs_profile` | One-call ACS profile for a state, county, place, tract, or ZCTA: 25 preset variables across population / income / poverty / age / race / housing, each with its margin of error, plus derived poverty rate, race/ethnicity shares, tenure split, and vacancy rate | No |
| `acs_compare` | Two geographies side by side on the same presets, with absolute difference and **percent difference** per metric (percentage points for rate rows) | No |
| `acs_variables_search` | Find variable codes by keyword (“median rent”, “bachelor”, `B25064`). Searches a bundled 82-variable catalog offline; `live: true` searches the full official catalog for a year/dataset | No |
| `geography_lookup` | Name → FIPS/GEOID (and reverse). Bundled tables cover all 52 states/DC/PR, 158 major counties, 43 large places; give a state to search **every** county/place in it via the Census API | No |

### Geographies, the friendly way

You never have to know a FIPS code — but you can use one if you do:

| You pass | You get |
| --- | --- |
| `"PA"`, `"Pennsylvania"`, `"state:42"` | State |
| `"Allegheny County, PA"`, `"county:42003"`, `{type:"county",state:"PA",county:"003"}` | County (names resolve via bundled table, then the Census API) |
| `"Pittsburgh, PA"`, `"place:4261000"` | Place (city/town/CDP) |
| `"tract:42003020100"` | Census tract (11-digit GEOID) |
| `"15213"`, `"zcta:15213"` | ZIP Code Tabulation Area |
| `"us"` | United States |

Ambiguous names fail helpfully instead of guessing: `"Washington County"`
tells you which states match and asks for one.

### Preset variables

| Category | Variables (ACS codes) |
| --- | --- |
| Population | Total population (`B01003_001E`) |
| Income | Median household income (`B19013_001E`), per capita income (`B19301_001E`) |
| Poverty | Poverty universe + below poverty (`B17001_001E/002E`) → derived **poverty rate** |
| Age | Median age (`B01002_001E`), male/female population (`B01001_002E/026E`) → derived sex shares |
| Race | White / Black / AIAN / Asian / NHPI / other / two-or-more alone (`B02001_002E–008E`), Hispanic or Latino (`B03003_003E`) → derived shares |
| Housing | Total/occupied/owner/renter units (`B25001_001E`, `B25003_001E–003E`), median gross rent (`B25064_001E`), median home value (`B25077_001E`), average household size (`B25010_001E`) → derived tenure split + vacancy rate |

Pick a subset with `categories: ["income", "housing"]`. Every estimate comes
with its 90%-confidence margin of error unless you pass `include_moe: false`.
Requests are automatically chunked under the Census API's
50-variables-per-request limit, and ACS missing-data sentinels
(`-666666666` etc.) become `null` instead of poisoning your math.

### Years and datasets

`year` defaults to **2023**; `dataset` defaults to `"acs5"` (5-year
estimates — the only vintage with tract and ZCTA data, and the right choice
for small places). `dataset: "acs1"` gives 1-year estimates for larger
areas (65,000+ population) and rejects tract/ZCTA requests with a clear
error instead of an empty table.

## Who it's for

### Journalists & researchers

Background a city, a district, or a neighborhood from the primary source in
one conversation — and cite it, because every metric carries its ACS
variable code, vintage, and margin of error.

- “Compare Chester County, SC with South Carolina overall on poverty and median income.”
- “Profile tract 42003020100 and tell me how its rent burden context differs from Allegheny County.”

### Students & policy folks

Class projects, briefs, and memos without the Census Reporter / data.census.gov
click-marathon: ask the question, get the table, keep the receipts.

- “Compare Pittsburgh, PA and Cleveland, OH on population, median age, and home values for my urban policy paper.”

### Genealogists & local historians

Modern ACS context for the places your people lived — how big, how diverse,
how expensive a county or town is today, next to the historical record.

- “Profile Chester County, South Carolina today: population, race breakdown, poverty rate.”

### Builders

It's also a plain library (below) — drop ACS profiles into a dashboard, a
ranking site, a Discord bot, or a data pipeline with no dependency tree to audit.

## Library usage (no MCP required)

```js
import { createClient } from "census-explorer";

const census = createClient(); // optional: { env: { CENSUS_API_KEY: "..." } }

const profile = await census.acsProfile({ geography: "Pittsburgh, PA" });
console.log(profile.headline);
console.log(profile.metrics.median_household_income); // { value, margin_of_error, ... }
console.log(profile.derived.poverty_rate_pct);

const versus = await census.acsCompare({
  geography_a: "Pittsburgh, PA",
  geography_b: "Philadelphia, PA",
  categories: ["income", "poverty", "housing"],
});
for (const row of versus.comparison) {
  console.log(row.label, row.a, row.b, `${row.percent_difference}%`);
}

const fips = await census.geographyLookup({ query: "Allegheny", type: "county" });
const vars = await census.acsVariablesSearch({ query: "median rent", live: true });
```

`fetch` and `env` are injectable (`createClient({ fetchImpl, env })`), which
is how the test suite runs fully offline — and how you can too.
Lower-level exports: `callTool`, `resolveGeography`, `STATES`, `COUNTIES`,
`PLACES`, `PRESET_VARIABLES`, `BUNDLED_CATALOG`, `TOOL_DEFINITIONS`.

## API key (optional)

Everything works without a key. A free Census API key raises rate limits —
get one at <https://api.census.gov/data/key_signup.html> and set it in your
MCP config's `env` block (see [`.env.example`](.env.example)):

```json
{
  "mcpServers": {
    "census-explorer": {
      "command": "npx",
      "args": ["-y", "github:hunnerchristian4-rgb/census-explorer"],
      "env": { "CENSUS_API_KEY": "your-free-key" }
    }
  }
}
```

Keys are only ever read from the environment and are redacted from error
messages.

## Reading ACS numbers honestly

- ACS figures are **survey estimates**, not counts. That's why margins of
  error ride along with every metric — a difference smaller than the MOE
  isn't a finding.
- **5-year estimates** pool 60 months of data. They're period estimates,
  great for small geographies, not a snapshot of a single year.
- Derived rates/shares are computed from point estimates; their MOEs are
  not propagated (the output says so).
- **ZCTAs** approximate ZIP Code areas; they don't match USPS ZIP
  boundaries exactly.
- Race shares use the race-alone table (`B02001`); Hispanic/Latino is an
  ethnicity counted across races (`B03003`), so don't add it to the race shares.

## Development

```sh
git clone https://github.com/hunnerchristian4-rgb/census-explorer
cd census-explorer
npm test          # node --test, fully mocked, no network, no keys
node bin/census-explorer.js --help
```

Zero runtime dependencies, ES modules, Node.js 18+. The MCP stdio transport
(newline-delimited JSON-RPC 2.0: `initialize`, `ping`, `tools/list`,
`tools/call`) is implemented directly against the spec — no SDK install.
See [`CONTRIBUTING.md`](CONTRIBUTING.md) for how to add a preset category,
extend the bundled geography tables, or grow the variable catalog.

## License

[MIT](LICENSE) © 2026 Hunter Christian Smith. Data: U.S. Census Bureau,
American Community Survey (public domain). This project is not affiliated
with or endorsed by the U.S. Census Bureau.

If census-explorer saved you a data.census.gov session, a ⭐ helps other
people find it.
