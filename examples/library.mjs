/**
 * Library usage (no MCP): profile, compare, look up FIPS codes, and search
 * variable codes directly from Node.
 *
 * Usage:
 *   node examples/library.mjs
 *
 * No API key is required; set CENSUS_API_KEY for higher rate limits.
 */
import { createClient } from "../src/index.js";

const census = createClient();

const profile = await census.acsProfile({ geography: "Pittsburgh, PA" });
console.log(profile.headline);
console.log("Median household income:", profile.metrics.median_household_income);
console.log("Poverty rate (%):", profile.derived.poverty_rate_pct.value);
console.log("Owner-occupied (%):", profile.derived.owner_occupied_pct.value);

const versus = await census.acsCompare({
  geography_a: "Pittsburgh, PA",
  geography_b: "Philadelphia, PA",
  categories: ["income", "poverty", "housing"],
});
console.log(`\n${versus.headline}`);
for (const row of versus.comparison) {
  console.log(
    `${row.label}: ${row.a} -> ${row.b} (${row.percent_difference ?? "n/a"}%)`,
  );
}

const fips = await census.geographyLookup({ query: "Allegheny", type: "county" });
console.log("\nAllegheny County GEOID:", fips.results[0].geoid);

const vars = await census.acsVariablesSearch({ query: "median rent" });
console.log("Variable search:", vars.results.map((r) => r.code).join(", "));
